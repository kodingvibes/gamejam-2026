import * as THREE from "three";
import { ENEMY, PLAYER } from "../core/Constants";
import { loadNormalizedModel } from "./AssetLoader";
import { prepareActorModel } from "./HullMaterials";

export type ActorKind = "player" | "chaser" | "shooter" | "tank";

export interface ActorModels {
  player: THREE.Object3D | null;
  chaser: THREE.Object3D | null;
  shooter: THREE.Object3D | null;
  tank: THREE.Object3D | null;
}

/**
 * Arte de los actores: Kenney Space Kit (CC0), un craft por arquetipo. El pack mira a -Z
 * y la normalizacion lo gira media vuelta para que la proa quede en +Z, como espera el
 * resto del juego.
 *
 * `fit` es cuantas veces el diametro del collider mide el casco de punta a punta. Los GLB
 * se normalizan por su dimension mayor, asi que un fit de 1.2 deja la nave 20% mas larga
 * que el circulo de su radio; el Tank va justo a 1.0 porque ya es el actor mas grande.
 */
const MODEL_YAW = Math.PI;

const ACTOR_ART: Record<ActorKind, { file: string; radius: number; fit: number }> = {
  player: { file: "craft_speederA.glb", radius: PLAYER.radius, fit: 1.2 },
  chaser: { file: "craft_racer.glb", radius: ENEMY.chaser.radius, fit: 1.2 },
  shooter: { file: "craft_speederD.glb", radius: ENEMY.shooter.radius, fit: 1.15 },
  tank: { file: "craft_cargoA.glb", radius: ENEMY.tank.radius, fit: 1 },
};

/** Carpeta publica del pack: Vite la sirve tal cual, sin empaquetar. */
const MODELS_BASE = `${import.meta.env.BASE_URL}models/kenney/`;

/**
 * Carga en paralelo los cuatro actores. Es resiliente: si un archivo falta o esta roto,
 * ese actor queda en null y su entidad se queda con la geometria procedural. Nunca tira.
 */
export async function loadActorModels(): Promise<ActorModels> {
  const kinds: readonly ActorKind[] = ["player", "chaser", "shooter", "tank"];
  const loaded = await Promise.all(kinds.map((kind) => loadOne(kind)));
  const models: ActorModels = { player: null, chaser: null, shooter: null, tank: null };
  kinds.forEach((kind, index) => {
    models[kind] = loaded[index];
  });
  return models;
}

async function loadOne(kind: ActorKind): Promise<THREE.Object3D | null> {
  const art = ACTOR_ART[kind];
  const model = await loadNormalizedModel(
    MODELS_BASE + art.file,
    art.radius * 2 * art.fit,
    { yaw: MODEL_YAW },
  );
  if (model === null) {
    // Un aviso, no un error: el gate exige consola limpia y el juego sigue sin el modelo.
    console.warn(`[art] no se pudo cargar ${art.file}; ${kind} usa geometria procedural`);
    return null;
  }
  const prepared = prepareActorModel(model, kind);
  // El modelo fuente ya no usa los materiales del GLB: se liberan una sola vez, antes de
  // clonar. Los clones heredan la familia de casco cacheada.
  for (const material of prepared.replaced) material.dispose();
  return model;
}

/**
 * Clon profundo para poblar la Arena. Los GLB del pack no traen huesos ni skins, asi que
 * `Object3D.clone()` alcanza (no hace falta SkeletonUtils) y comparte geometria y
 * materiales: cada enemigo solo se queda con su acento emisivo propio.
 */
export function cloneActorModel(source: THREE.Object3D | null): THREE.Object3D | null {
  return source === null ? null : source.clone(true);
}
