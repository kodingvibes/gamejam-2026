/**
 * Arte de las Armas: el prop sale de Blender (ADR 0022).
 *
 * El `.blend` es la fuente de verdad y un comando emite el GLB, el icono y el manifiesto
 * con los hashes; este modulo solo sabe consumirlos. Es resiliente como el arte de los
 * actores: sin manifiesto, sin archivo o con un GLB roto, el Arma se queda con su prop
 * procedural de `WeaponProps` y el juego no depende de que el arte haya cargado.
 */
import * as THREE from "three";
import { WEAPONS } from "../core/Constants";
import type { WeaponId } from "../core/Constants";
import { loadNormalizedModel } from "./AssetLoader";
import { materialRole } from "./HullMaterials";

/** Largo con el que el `.blend` se exporta y con el que se encuadra el icono. */
export const WEAPON_CONTRACT_LENGTH = 1;

/**
 * Largo con el que el prop cuelga del Pedestal y de los anclajes de la nave. El archivo
 * mide un metro porque es el contrato del arte; la Armeria lo normaliza para que las cinco
 * Armas se lean al mismo tamano, que es presentacion y no escala de mundo.
 */
export const WEAPON_PROP_DISPLAY_LENGTH = 0.62;

/** Una fila del manifiesto: lo que el export dejo escrito sobre un Arma. */
export interface WeaponArtEntry {
  blend: string;
  blendSha256: string;
  glb: string;
  glbSha256: string;
  png: string;
  pngSha256: string;
  icon: number;
  largo: number;
  materiales: string[];
  color: string;
  blender: string;
}

export interface WeaponManifest {
  armas: Partial<Record<WeaponId, WeaponArtEntry>>;
}

/** Carpeta publica de los artefactos: el GLB, el icono, el manifiesto y el CREDITS. */
const ART_BASE = `${import.meta.env.BASE_URL}models/armas/`;

const manifest: WeaponManifest = { armas: {} };
const models = new Map<WeaponId, THREE.Group>();

/** URL publica de un artefacto del Arma: el GLB o el icono. */
export function weaponArtFile(id: WeaponId, extension: "glb" | "png"): string {
  return `${ART_BASE}${id}.${extension}`;
}

/** Manifiesto crudo: lo leen el cargador de iconos y el gate. */
export function weaponManifest(): WeaponManifest {
  return manifest;
}

/** Si el Arma tiene prop propio cargado. El procedural es el que no. */
export function hasWeaponModel(id: WeaponId): boolean {
  return models.has(id);
}

/**
 * Casco oscuro y acento emisivo del color del Arma. Se crean por prop y no se comparten:
 * `disposeWeaponProp` libera los materiales del prop, y un material compartido moriria dos
 * veces. El color sale de `WEAPONS[].color`, nunca del GLB (ADR 0022).
 */
export function createWeaponMaterials(id: WeaponId): {
  hull: THREE.MeshStandardMaterial;
  trim: THREE.MeshStandardMaterial;
  dark: THREE.MeshStandardMaterial;
  accent: THREE.MeshStandardMaterial;
} {
  const hull = new THREE.MeshStandardMaterial({
    color: 0x4a627a,
    emissive: new THREE.Color(0x0b1520),
    emissiveIntensity: 1,
    metalness: 0.45,
    roughness: 0.45,
  });
  // Las tres variantes del casco son lo que hace legible un prop modelado: si `trim` y
  // `dark` cayeran en la chapa, el despiece del .blend se perderia en el Pedestal.
  const trim = new THREE.MeshStandardMaterial({
    color: 0x35485c,
    emissive: new THREE.Color(0x070d14),
    emissiveIntensity: 1,
    metalness: 0.52,
    roughness: 0.52,
  });
  const dark = new THREE.MeshStandardMaterial({
    color: 0x171f29,
    emissive: new THREE.Color(0x000000),
    emissiveIntensity: 1,
    metalness: 0.35,
    roughness: 0.68,
  });
  const accent = new THREE.MeshStandardMaterial({
    color: 0x0d1620,
    emissive: new THREE.Color(WEAPONS[id].color),
    emissiveIntensity: 2.4,
    metalness: 0.2,
    roughness: 0.5,
  });
  return { hull, trim, dark, accent };
}

/**
 * Cambia la paleta del GLB por la del juego, respetando el Contrato de material: la malla
 * marca que parte es y el color del acento lo pone el catalogo. Las mallas quedan marcadas
 * como arte compartido, asi los clones no liberan geometria ni materiales.
 */
function prepareWeaponModel(root: THREE.Object3D, id: WeaponId): void {
  const { hull, trim, dark, accent } = createWeaponMaterials(id);
  const replaced: THREE.Material[] = [];
  root.traverse((child) => {
    if (!(child instanceof THREE.Mesh)) return;
    child.castShadow = true;
    child.userData.sharedArt = true;
    const current = child.material;
    const sources = Array.isArray(current) ? current : [current];
    const swapped = sources.map((material) => {
      if (!replaced.includes(material)) replaced.push(material);
      const role = materialRole(material);
      if (role === "accent") return accent;
      if (role === "dark") return dark;
      if (role === "trim") return trim;
      return hull;
    });
    child.material = Array.isArray(current) ? swapped : swapped[0];
  });
  // Un solo material de casco y uno de acento por prop: los otros del GLB no se usan.
  for (const material of replaced) material.dispose();
}

/**
 * Lee el manifiesto y carga el GLB de cada Arma que tenga uno. Si falta el manifiesto no
 * es un error: es un juego sin ese arte, y el procedural ya lo cubre.
 */
export async function loadWeaponModels(): Promise<void> {
  let entries: WeaponArtEntry[] = [];
  try {
    const response = await fetch(`${ART_BASE}manifest.json`);
    if (!response.ok) {
      console.info(`[arte] sin manifiesto de Armas (${response.status}); todas usan prop procedural`);
      return;
    }
    const parsed = (await response.json()) as WeaponManifest;
    for (const [id, entry] of Object.entries(parsed.armas ?? {})) {
      if (!isWeaponId(id) || entry === undefined) continue;
      manifest.armas[id] = entry;
      entries.push(entry);
    }
  } catch (error) {
    console.warn("[arte] no se pudo leer el manifiesto de Armas", error);
    return;
  }

  const ids = Object.keys(manifest.armas) as WeaponId[];
  await Promise.all(ids.map((id) => loadOne(id)));
}

async function loadOne(id: WeaponId): Promise<void> {
  const model = await loadNormalizedModel(weaponArtFile(id, "glb"), WEAPON_CONTRACT_LENGTH, {
    anchor: "center",
  });
  if (model === null) {
    // Un aviso, no un error: el gate exige consola limpia y el Arma sigue con su prop.
    console.warn(`[arte] no se pudo cargar ${id}.glb; el Arma usa prop procedural`);
    return;
  }
  prepareWeaponModel(model, id);
  models.set(id, model);
}

/**
 * Prop del Arma desde el GLB, o null si no hay. Devuelve un clon ya normalizado al tamano
 * de la Armeria: un mismo `Object3D` no puede estar en dos lugares a la vez.
 */
export function createWeaponModel(id: WeaponId): THREE.Group | null {
  const source = models.get(id);
  if (source === undefined) return null;
  const clone = source.clone(true);
  clone.scale.setScalar(WEAPON_PROP_DISPLAY_LENGTH / WEAPON_CONTRACT_LENGTH);
  return clone;
}

function isWeaponId(value: string): value is WeaponId {
  return value in WEAPONS;
}