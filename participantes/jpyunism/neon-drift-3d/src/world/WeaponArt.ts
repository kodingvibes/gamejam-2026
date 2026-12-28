/**
 * Captura del prop de cada Arma a un PNG (ADR 0021).
 *
 * El Menu dibuja el prop vivo sobre los Pedestales; el HUD y las cartas del Level-up no
 * pueden pagar un contexto WebGL por slot, asi que consumen una captura. Esta captura sale
 * del MISMO prop (`createWeaponProp`), asi que la silueta del icono no puede divergir de la
 * del Menu: la primera vez que alguien retoque un canon, las dos cambian juntas.
 *
 * Se renderiza una sola vez por (Arma, lado) a un `WebGLRenderTarget`, se leen los pixeles,
 * se revelan y se guardan como `data:image/png`. Sin renderer, sin GPU o con cualquier
 * fallo la funcion devuelve null y el consumidor se queda con el texto que ya tenia.
 */
import * as THREE from "three";
import { COLORS, WEAPON_ART, WEAPONS } from "../core/Constants";
import type { WeaponId } from "../core/Constants";
import { createWeaponProp, disposeWeaponProp } from "./WeaponProps";

/** Renderer del juego: lo presta Game con `initWeaponArt`. Sin el no hay captura. */
let renderer: THREE.WebGLRenderer | null = null;

/** PNG por Arma y lado. null es un intento fallido: no se repite en cada frame del HUD. */
const cache = new Map<string, string | null>();

/** Tope y piso del lado pedido: un icono de 3 px no se lee y uno de 4096 es desperdicio. */
const MIN_SIZE = 16;

/**
 * Revelado lineal -> pantalla. Un render target NO pasa por el tone mapping del composer
 * ni por la transferencia sRGB del lienzo (three los aplica solo al framebuffer por defecto),
 * asi que la conversion se hace aca: Reinhard por canal, que no recorta el emisivo a blanco,
 * y despues la curva sRGB. Con los valores crudos el icono saldria casi negro.
 */
const EXPOSED = (() => {
  const table = new Uint8Array(256);
  for (let index = 0; index < 256; index += 1) {
    const linear = (index / 255) * WEAPON_ART.exposure;
    const mapped = linear / (1 + linear);
    const encoded =
      mapped <= 0.0031308 ? 12.92 * mapped : 1.055 * Math.pow(mapped, 1 / 2.4) - 0.055;
    table[index] = Math.round(Math.min(1, Math.max(0, encoded)) * 255);
  }
  return table;
})();

/**
 * Guarda el renderer del juego. Idempotente: llamarla en cada reinicio no cuesta nada y
 * el cache sobrevive, porque un data URL no depende del contexto que lo genero.
 */
export function initWeaponArt(next: THREE.WebGLRenderer): void {
  if (renderer === next) return;
  renderer = next;
  // Un renderer nuevo es un contexto nuevo: los fallos se reintentan, los PNG hechos sirven.
  for (const [key, url] of cache) {
    if (url === null) cache.delete(key);
  }
}

/**
 * PNG del Arma, o null si todavia no hay renderer o la captura fallo. Cachea por (Arma,
 * lado): la primera llamada paga el render, las siguientes son un lookup.
 */
export function weaponArtUrl(id: WeaponId, size: number = WEAPON_ART.size): string | null {
  const active = renderer;
  if (active === null) return null;
  const edge = clampSize(size);
  // La version entra en la clave: retocar un prop exige subir WEAPON_ART.version, no acordarse.
  const key = id + "@" + edge + "@v" + WEAPON_ART.version;
  const cached = cache.get(key);
  if (cached !== undefined) return cached;
  let url: string | null = null;
  try {
    url = capture(active, id, edge);
  } catch {
    // Una captura rota no puede romper el HUD: el slot se queda con el nombre.
    url = null;
  }
  cache.set(key, url);
  return url;
}

function clampSize(size: number): number {
  if (!Number.isFinite(size)) return WEAPON_ART.size;
  return Math.min(WEAPON_ART.maxSize, Math.max(MIN_SIZE, Math.round(size)));
}

/**
 * Un render de la escena temporal, y el renderer devuelto a como estaba. El target, el
 * viewport, el scissor y el clear color se restauran siempre: si no, el primer frame
 * despues de la captura sale con el encuadre del icono.
 */
function capture(active: THREE.WebGLRenderer, id: WeaponId, edge: number): string | null {
  const previousTarget = active.getRenderTarget();
  const previousClear = active.getClearColor(new THREE.Color());
  const previousClearAlpha = active.getClearAlpha();
  const previousViewport = active.getViewport(new THREE.Vector4());
  const previousScissor = active.getScissor(new THREE.Vector4());
  const previousScissorTest = active.getScissorTest();

  const scene = new THREE.Scene();
  // Fondo transparente: el halo lo compone el canvas, no la escena.
  scene.background = null;
  const camera = new THREE.PerspectiveCamera(WEAPON_ART.fov, 1, 0.05, 20);
  camera.position.set(WEAPON_ART.cameraX, WEAPON_ART.cameraY, WEAPON_ART.cameraZ);
  camera.lookAt(0, WEAPON_ART.targetY, 0);
  const key = new THREE.DirectionalLight(0xffffff, WEAPON_ART.keyIntensity);
  key.position.set(WEAPON_ART.keyX, WEAPON_ART.keyY, WEAPON_ART.keyZ);
  const fill = new THREE.PointLight(WEAPONS[id].color, WEAPON_ART.fillIntensity, 6, 1.5);
  fill.position.set(WEAPON_ART.fillX, WEAPON_ART.fillY, WEAPON_ART.fillZ);
  scene.add(key, fill);

  const prop = createWeaponProp(id);
  scene.add(prop);
  const target = new THREE.WebGLRenderTarget(edge, edge, {
    depthBuffer: true,
    stencilBuffer: false,
  });
  try {
    active.setRenderTarget(target);
    active.setViewport(0, 0, edge, edge);
    active.setScissorTest(false);
    active.setClearColor(0x000000, 0);
    active.clear();
    active.render(scene, camera);
    const pixels = new Uint8Array(edge * edge * 4);
    active.readRenderTargetPixels(target, 0, 0, edge, edge, pixels);
    return compose(pixels, edge, id);
  } finally {
    disposeWeaponProp(prop);
    target.dispose();
    active.setRenderTarget(previousTarget);
    active.setScissorTest(previousScissorTest);
    active.setScissor(previousScissor);
    active.setViewport(previousViewport);
    active.setClearColor(previousClear, previousClearAlpha);
  }
}

/**
 * Pixeles del target a PNG. `readRenderTargetPixels` entrega las filas de abajo hacia
 * arriba, asi que se invierte el orden; los valores vienen premultiplicados por el alfa
 * del framebuffer, asi que se desmultiplican antes de componer sobre el halo.
 */
function compose(pixels: Uint8Array, edge: number, id: WeaponId): string | null {
  const canvas = document.createElement("canvas");
  canvas.width = edge;
  canvas.height = edge;
  const context = canvas.getContext("2d");
  if (context === null) return null;

  // Fondo del juego y halo del color del Arma: el icono se reconoce sin leer el nombre.
  context.fillStyle = hex(COLORS.background);
  context.fillRect(0, 0, edge, edge);
  const glow = context.createRadialGradient(
    edge / 2,
    edge / 2,
    0,
    edge / 2,
    edge / 2,
    edge * WEAPON_ART.glowRadius,
  );
  glow.addColorStop(0, rgba(WEAPONS[id].color, WEAPON_ART.glowAlpha));
  glow.addColorStop(1, rgba(WEAPONS[id].color, 0));
  context.fillStyle = glow;
  context.fillRect(0, 0, edge, edge);

  const image = context.createImageData(edge, edge);
  const out = image.data;
  const rowBytes = edge * 4;
  for (let row = 0; row < edge; row += 1) {
    const source = (edge - 1 - row) * rowBytes;
    const destination = row * rowBytes;
    for (let offset = 0; offset < rowBytes; offset += 4) {
      const alpha = pixels[source + offset + 3];
      const scale = alpha > 0 ? 255 / alpha : 0;
      for (let channel = 0; channel < 3; channel += 1) {
        const linear = Math.min(255, Math.round(pixels[source + offset + channel] * scale));
        out[destination + offset + channel] = EXPOSED[linear];
      }
      out[destination + offset + 3] = alpha;
    }
  }

  // El prop se compone sobre el halo con su alfa: putImageData lo pisaria entero.
  const layer = document.createElement("canvas");
  layer.width = edge;
  layer.height = edge;
  const layerContext = layer.getContext("2d");
  if (layerContext === null) return null;
  layerContext.putImageData(image, 0, 0);
  context.drawImage(layer, 0, 0);
  return canvas.toDataURL("image/png");
}

/** Color numerico de Constants a CSS: el canvas no entiende 0xRRGGBB. */
function hex(color: number): string {
  return "#" + color.toString(16).padStart(6, "0");
}

/** Mismo color, con alfa: el halo del Arma sobre el fondo del juego. */
function rgba(color: number, alpha: number): string {
  const red = (color >> 16) & 0xff;
  const green = (color >> 8) & 0xff;
  const blue = color & 0xff;
  return "rgba(" + red + ", " + green + ", " + blue + ", " + alpha + ")";
}
