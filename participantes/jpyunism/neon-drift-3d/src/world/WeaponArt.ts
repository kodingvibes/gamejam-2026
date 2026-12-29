/**
 * Icono de cada Arma para el HUD y las cartas del Level-up (ADR 0021 y ADR 0022).
 *
 * El Menu dibuja el prop vivo sobre los Pedestales; el HUD y las cartas no pueden pagar un
 * contexto 3D por ranura, asi que consumen un PNG. Ese PNG sale de Blender junto al GLB
 * (`loadWeaponIcons`), y aca se le compone encima el fondo del juego y el halo del color del
 * Arma: el render llega con fondo transparente y el color sigue viviendo en Constants.
 *
 * La captura runtime de ADR 0021 se retiro cuando la quinta Arma tuvo su PNG. Sin icono
 * cargado `weaponArtUrl` devuelve null y la ranura se queda con el nombre del Arma, que es el
 * mismo degradar de siempre.
 */
import { COLORS, WEAPON_ART, WEAPONS } from "../core/Constants";
import type { WeaponId } from "../core/Constants";
import { weaponArtFile, weaponManifest } from "./WeaponModels";

/** Icono ya compuesto, por Arma. Se arma una vez y el HUD lo lee en cada refresco. */
const icons = new Map<WeaponId, string>();

/**
 * Compone el icono de cada Arma que tenga PNG en el manifiesto. Corre una vez en el arranque:
 * el HUD lee `weaponArtUrl` en cada refresco, asi que un icono que llega tarde aparece solo,
 * sin que nadie tenga que avisar que el arte cargo.
 */
export async function loadWeaponIcons(): Promise<void> {
  const ids = Object.keys(weaponManifest().armas) as WeaponId[];
  await Promise.all(
    ids.map(async (id) => {
      try {
        const image = await decodeImage(weaponArtFile(id, "png"));
        const composed = composeStatic(id, image);
        if (composed === null) throw new Error("sin canvas 2D");
        icons.set(id, composed);
      } catch (error) {
        // Sin icono propio la ranura se queda con el nombre: el HUD degrada, no se rompe.
        console.warn(`[arte] sin icono para ${id}; la ranura muestra el nombre`, error);
      }
    }),
  );
}

/** Data URL del icono del Arma, o null si su PNG todavia no llego o no cargo. */
export function weaponArtUrl(id: WeaponId): string | null {
  return icons.get(id) ?? null;
}

/**
 * Icono compuesto desde el PNG de Blender: el render ya viene iluminado y con el emisivo
 * resuelto, asi que aca solo se le pone el fondo y el halo del catalogo.
 */
function composeStatic(id: WeaponId, image: HTMLImageElement): string | null {
  const edge = WEAPON_ART.iconSize;
  const canvas = document.createElement("canvas");
  canvas.width = edge;
  canvas.height = edge;
  const context = canvas.getContext("2d");
  if (context === null) return null;
  paintBackdrop(context, edge, id);
  context.drawImage(image, 0, 0, edge, edge);
  return canvas.toDataURL("image/png");
}

/** Decodifica un PNG a `HTMLImageElement`: sin `naturalWidth` no se puede componer. */
function decodeImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("no cargo " + url));
    image.src = url;
  });
}

/** Fondo del juego y halo del color del Arma: el icono se reconoce sin leer el nombre. */
function paintBackdrop(context: CanvasRenderingContext2D, edge: number, id: WeaponId): void {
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