import * as THREE from "three";
import { COLORS, ENEMY } from "../core/Constants";

/**
 * Materiales del casco de los actores. Los GLB del pack Kenney traen su paleta en
 * metalness 1 / roughness 1 y sin relieve, que en la camara cenital se lee como plastico
 * mate. Aca se reemplazan por una familia de MeshStandardMaterial con panelado procedural
 * (normal map generado en runtime, sin archivos nuevos) y un acento emisivo por faccion.
 *
 * Los materiales de casco se cachean a nivel de modulo: cientos de enemigos comparten las
 * mismas tres recetas. Lo unico que se clona por instancia es el acento emisivo, porque es
 * lo unico que anima (flash de impacto); ver `instanceAccentMaterials`.
 */

export type Faction = "player" | "chaser" | "shooter" | "tank";

/** Numeros de presentacion del casco: no son gameplay, por eso no viven en Constants. */
const HULL = {
  /** Chapa principal: metal pulido con un reflejo claro del IBL. */
  plate: { color: 0xb8c5d8, metalness: 0.9, roughness: 0.37 },
  /** Chapa secundaria: un punto mas oscura y rugosa para separar planos. */
  trim: { color: 0x7d8aa0, metalness: 0.86, roughness: 0.45 },
  /** Piezas oscuras (cabina, toberas): mate, casi sin reflejo. */
  dark: { color: 0x171c24, metalness: 0.45, roughness: 0.64 },
  /** Acento de faccion: el color manda el emisivo, el metal lo mantiene creible. */
  accent: { metalness: 0.72, roughness: 0.28 },
  /** Panelado procedural: tamano del tile, repeticion y fuerza del relieve. */
  panel: { size: 128, repeat: 1.5, scale: 0.55, line: 2, grain: 18, anisotropy: 4 },
  /** Franja emisiva del casco, en fracciones de su propia huella. */
  strip: { width: 0.52, depth: 0.07, height: 0.06, rear: 0.2, lift: 0.01 },
  /** Cuanto sube la emision con el flash de impacto al maximo. */
  flashBoost: 2.4,
} as const;

/** Color e intensidad base del acento de cada faccion: sale del catalogo, no se inventa. */
const ACCENT: Record<Faction, { color: number; intensity: number }> = {
  player: { color: COLORS.player, intensity: 1.5 },
  chaser: { color: ENEMY.chaser.accent, intensity: 1.35 },
  shooter: { color: ENEMY.shooter.accent, intensity: 1.25 },
  tank: { color: ENEMY.tank.accent, intensity: 1.05 },
};

/** Material emisivo que anima en una instancia concreta. */
export interface EmissiveTarget {
  material: THREE.MeshStandardMaterial;
  /** Intensidad base de emision, la que se restaura al terminar el flash. */
  base: number;
}

export interface HullSet {
  plate: THREE.MeshStandardMaterial;
  trim: THREE.MeshStandardMaterial;
  dark: THREE.MeshStandardMaterial;
}

let cachedHull: HullSet | null = null;
let cachedPanel: THREE.CanvasTexture | null = null;
let cachedStrip: THREE.BoxGeometry | null = null;

/**
 * Normal map de panelado: juntas remachadas en una textura chica que se repite. Se
 * arma una sola vez con un canvas 2D, asi el pack no suma archivos ni descargas.
 * Devuelve null fuera del navegador, y entonces el casco queda liso pero usable.
 */
function panelNormalMap(): THREE.CanvasTexture | null {
  if (cachedPanel !== null) return cachedPanel;
  if (typeof document === "undefined") return null;
  const size = HULL.panel.size;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext("2d");
  if (context === null) return null;

  // Base plana: el azul apunta a +Z, que es la normal de una superficie lisa.
  context.fillStyle = "rgb(128,128,255)";
  context.fillRect(0, 0, size, size);

  // Micro-relieve: ruido de baja amplitud para que el reflejo no sea un espejo perfecto.
  const grain = context.getImageData(0, 0, size, size);
  for (let index = 0; index < grain.data.length; index += 4) {
    const delta = Math.round((Math.random() - 0.5) * HULL.panel.grain);
    grain.data[index] += delta;
    grain.data[index + 1] += delta;
  }
  context.putImageData(grain, 0, 0);

  // Cada junta son dos surcos encontrados: una cara del bisel inclina la normal a un lado y
  // la otra al opuesto. El tile queda simetrico, asi que se repite sin costuras.
  const line = HULL.panel.line;
  const half = size / 2;
  for (const x of [0, half]) {
    context.fillStyle = "rgb(96,128,255)";
    context.fillRect(x, 0, line, size);
    context.fillStyle = "rgb(160,128,255)";
    context.fillRect(x + line, 0, line, size);
  }
  for (const y of [0, half]) {
    context.fillStyle = "rgb(128,96,255)";
    context.fillRect(0, y, size, line);
    context.fillStyle = "rgb(128,160,255)";
    context.fillRect(0, y + line, size, line);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(HULL.panel.repeat, HULL.panel.repeat);
  // Un normal map guarda direcciones, no color: no se le aplica la conversion sRGB.
  texture.colorSpace = THREE.NoColorSpace;
  texture.anisotropy = HULL.panel.anisotropy;
  cachedPanel = texture;
  return texture;
}

/** Las tres recetas de casco, compartidas por todos los actores. */
export function hullSet(): HullSet {
  if (cachedHull !== null) return cachedHull;
  const panel = panelNormalMap();
  cachedHull = {
    plate: new THREE.MeshStandardMaterial({
      name: "hull-plate",
      color: HULL.plate.color,
      metalness: HULL.plate.metalness,
      roughness: HULL.plate.roughness,
      normalMap: panel,
      normalScale: new THREE.Vector2(HULL.panel.scale, HULL.panel.scale),
    }),
    trim: new THREE.MeshStandardMaterial({
      name: "hull-trim",
      color: HULL.trim.color,
      metalness: HULL.trim.metalness,
      roughness: HULL.trim.roughness,
      normalMap: panel,
      normalScale: new THREE.Vector2(HULL.panel.scale * 0.7, HULL.panel.scale * 0.7),
    }),
    dark: new THREE.MeshStandardMaterial({
      name: "hull-dark",
      color: HULL.dark.color,
      metalness: HULL.dark.metalness,
      roughness: HULL.dark.roughness,
    }),
  };
  return cachedHull;
}

/** Material de acento de una faccion. Cada instancia pide el suyo: es el que anima. */
function accentMaterial(faction: Faction): THREE.MeshStandardMaterial {
  const accent = ACCENT[faction];
  const material = new THREE.MeshStandardMaterial({
    name: `accent-${faction}`,
    color: accent.color,
    emissive: accent.color,
    emissiveIntensity: accent.intensity,
    metalness: HULL.accent.metalness,
    roughness: HULL.accent.roughness,
  });
  // Marca para que dispose sepa que este material si es de la instancia.
  material.userData.instanceAccent = true;
  material.userData.baseEmissive = accent.intensity;
  return material;
}

/** Los cuatro roles del Contrato de material: que parte del casco es cada malla. */
export type MaterialRole = "plate" | "trim" | "dark" | "accent";

/**
 * Que parte es cada material, por nombre. Kenney usa metal, metalDark, dark y metalRed;
 * el metalRed es la franja que lleva el color de la faccion. El arte propio usa el
 * vocabulario del Contrato de material: plate, trim, dark y accent (ADR 0022). Un material
 * que no cae en ninguno se dibuja como chapa, asi que el export lo valida antes de que
 * este codigo lo vea.
 */
export function materialRole(material: THREE.Material): MaterialRole {
  const name = (material.name || "").toLowerCase();
  if (name.includes("accent") || name.includes("red")) return "accent";
  if (name === "dark" || name.includes("glass") || name.includes("black")) return "dark";
  if (name.includes("dark") || name.includes("trim")) return "trim";
  return "plate";
}

/** Caja de la geometria en el espacio local de `root`, sin su propia transformada. */
function localBox(root: THREE.Object3D): THREE.Box3 {
  root.updateWorldMatrix(true, true);
  const box = new THREE.Box3().setFromObject(root);
  return box.applyMatrix4(root.matrixWorld.clone().invert());
}

/**
 * Franja emisiva: una barra fina sobre la cubierta, cerca de la popa. Es el acento de
 * faccion que se lee desde arriba aunque el casco sea gris, y la que florece con el bloom.
 */
function addAccentStrip(root: THREE.Object3D, material: THREE.MeshStandardMaterial): void {
  const box = localBox(root);
  if (box.isEmpty()) return;
  const size = box.getSize(new THREE.Vector3());
  if (cachedStrip === null) cachedStrip = new THREE.BoxGeometry(1, 1, 1);
  const strip = new THREE.Mesh(cachedStrip, material);
  strip.scale.set(
    size.x * HULL.strip.width,
    Math.max(size.y * HULL.strip.height, 0.01),
    Math.max(size.z * HULL.strip.depth, 0.01),
  );
  strip.position.set(0, box.max.y + size.y * HULL.strip.lift, box.min.z + size.z * HULL.strip.rear);
  strip.castShadow = false;
  strip.receiveShadow = false;
  strip.userData.sharedArt = true;
  strip.userData.accent = true;
  root.add(strip);
}

export interface PreparedModel {
  /** Materiales del GLB que quedaron sin uso: el modelo fuente puede liberarlos. */
  replaced: THREE.Material[];
}

/**
 * Deja un modelo del pack listo para el juego: cambia la paleta por la familia de casco,
 * agrega la franja emisiva de la faccion y marca el arte como compartido (la geometria del
 * GLB y los materiales cacheados no se liberan por instancia). Se llama una sola vez por
 * modelo fuente, antes de clonarlo para cada actor.
 */
export function prepareActorModel(root: THREE.Object3D, faction: Faction): PreparedModel {
  if (root.userData.artPrepared === true) return { replaced: [] };
  root.userData.artPrepared = true;

  const hull = hullSet();
  const accent = accentMaterial(faction);
  const replaced: THREE.Material[] = [];

  root.traverse((child) => {
    if (!(child instanceof THREE.Mesh)) return;
    child.castShadow = true;
    child.receiveShadow = false;
    child.userData.sharedArt = true;

    const current = child.material;
    const sources = Array.isArray(current) ? current : [current];
    const swapped = sources.map((material) => {
      const role = materialRole(material);
      if (!replaced.includes(material)) replaced.push(material);
      if (role === "accent") {
        child.userData.accent = true;
        return accent;
      }
      if (role === "dark") return hull.dark;
      if (role === "trim") return hull.trim;
      return hull.plate;
    });
    child.material = Array.isArray(current) ? swapped : swapped[0];
  });

  addAccentStrip(root, accent);
  return { replaced };
}

/**
 * Prepara una instancia: reemplaza el acento compartido por uno propio de esta nave,
 * para que el flash de impacto de un enemigo no encienda a los demas. Devuelve los
 * materiales que animan; el casco sigue compartido.
 */
export function instanceAccentMaterials(
  root: THREE.Object3D,
  faction: Faction,
): EmissiveTarget[] {
  let material: THREE.MeshStandardMaterial | null = null;
  let used = false;

  root.traverse((child) => {
    if (!(child instanceof THREE.Mesh) || child.userData.accent !== true) return;
    if (material === null) material = accentMaterial(faction);
    child.material = material;
    used = true;
  });

  if (!used || material === null) return [];
  const accent = material as THREE.MeshStandardMaterial;
  return [{ material: accent, base: ACCENT[faction].intensity }];
}

/** Sube (o apaga) la emision de los acentos: `amount` va de 0 a 1. */
export function setEmissiveFlash(targets: readonly EmissiveTarget[], amount: number): void {
  const boost = 1 + HULL.flashBoost * Math.max(0, Math.min(1, amount));
  for (const target of targets) {
    target.material.emissiveIntensity = target.base * boost;
  }
}

/** Libera los materiales que clono una instancia (nunca los cacheados). */
export function disposeInstanceMaterials(targets: readonly EmissiveTarget[]): void {
  for (const target of targets) {
    if (target.material.userData.instanceAccent === true) target.material.dispose();
  }
}
