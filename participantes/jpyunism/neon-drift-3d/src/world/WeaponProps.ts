/**
 * Props de las cinco Armas: el GLB de Blender si existe, si no el procedural (ADR 0021 y
 * ADR 0022).
 *
 * Un prop es un Group con la forma del Arma en espacio local: el canon mira
 * hacia +X y el origen queda en el centro del arma, asi que el consumidor lo
 * escala, lo gira y lo cuelga donde quiera. Las dos fuentes respetan esa convencion: es
 * lo que permite reemplazar una por la otra sin tocar Pedestales ni anclajes. Cada Arma
 * lleva el color de WEAPONS[id].color en el material emisivo, el mismo con el que viaja
 * su Proyectil, para que el jugador la reconozca sin leer el nombre.
 */
import * as THREE from "three";
import type { WeaponId } from "../core/Constants";
import { createWeaponMaterials, createWeaponModel } from "./WeaponModels";

/** Largo de referencia del prop: 1 metro, para que la escala sea predecible. */
export const WEAPON_PROP_LENGTH = 1;

/**
 * Prop de un Arma: el GLB de Blender si esta cargado, el procedural si no. El respaldo
 * no es ceremonia: es lo que mantiene la Armeria en pie cuando falta el arte (ADR 0022,
 * misma resiliencia que el Modelo de un actor).
 */

function box(
  width: number,
  height: number,
  depth: number,
  material: THREE.Material,
  x = 0,
  y = 0,
  z = 0,
): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), material);
  mesh.position.set(x, y, z);
  return mesh;
}

/** Toro del cañon: el anillo que se lee como boca del arma. */
function muzzle(radius: number, material: THREE.Material, x: number): THREE.Mesh {
  const ring = new THREE.Mesh(new THREE.TorusGeometry(radius, radius * 0.22, 8, 18), material);
  ring.position.set(x, 0, 0);
  ring.rotation.y = Math.PI / 2;
  return ring;
}

/** Construye el prop de un Arma. Devuelve un Group listo para colgar. */
export function createWeaponProp(id: WeaponId): THREE.Group {
  const loaded = createWeaponModel(id);
  if (loaded !== null) return loaded;

  const group = new THREE.Group();
  group.name = "weapon-prop:" + id;
  // El procedural solo usa chapa y acento: `trim` y `dark` son del prop modelado y aca
  // no se usan, asi que se liberan. `disposeWeaponProp` solo ve lo que entro al grupo.
  const materials = createWeaponMaterials(id);
  const { hull, accent } = materials;
  materials.trim.dispose();
  materials.dark.dispose();

  switch (id) {
    case "plasma": {
      group.add(box(0.62, 0.14, 0.13, hull));
      group.add(box(0.28, 0.05, 0.05, hull, 0.44));
      group.add(box(0.2, 0.06, 0.1, accent, 0.02, 0.1));
      group.add(muzzle(0.055, accent, 0.58));
      break;
    }
    case "pulse": {
      group.add(box(0.44, 0.2, 0.14, hull));
      group.add(box(0.34, 0.035, 0.035, hull, 0.38, 0.06));
      group.add(box(0.34, 0.035, 0.035, hull, 0.38, 0));
      group.add(box(0.34, 0.035, 0.035, hull, 0.38, -0.06));
      group.add(box(0.1, 0.04, 0.12, accent, -0.16, 0.1));
      break;
    }
    case "grenade": {
      group.add(box(0.4, 0.24, 0.18, hull));
      const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.24, 14), accent);
      drum.rotation.z = Math.PI / 2;
      drum.position.set(-0.02, 0.02, 0);
      group.add(drum);
      group.add(box(0.26, 0.13, 0.13, hull, 0.32));
      group.add(muzzle(0.075, accent, 0.45));
      break;
    }
    case "electric": {
      group.add(box(0.42, 0.17, 0.14, hull));
      for (const dy of [0.07, 0, -0.07]) {
        group.add(box(0.26, 0.022, 0.022, hull, 0.34, dy));
        const tip = new THREE.Mesh(new THREE.SphereGeometry(0.028, 10, 8), accent);
        tip.position.set(0.48, dy, 0);
        group.add(tip);
      }
      group.add(box(0.1, 0.05, 0.11, accent, -0.14, 0.09));
      break;
    }
    case "flame": {
      group.add(box(0.5, 0.18, 0.15, hull));
      const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 0.2, 12), hull);
      nozzle.rotation.z = Math.PI / 2;
      nozzle.position.set(0.34, 0, 0);
      group.add(nozzle);
      group.add(muzzle(0.07, accent, 0.45));
      const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.24, 12), accent);
      tank.rotation.z = Math.PI / 2;
      tank.position.set(-0.12, 0.11, 0);
      group.add(tank);
      break;
    }
    default:
      return assertNever(id);
  }

  group.traverse((node) => {
    if (node instanceof THREE.Mesh) node.castShadow = true;
  });
  return group;
}

function assertNever(id: never): never {
  throw new Error(`Arma sin prop: ${String(id)}`);
}

/**
 * Libera geometrias y materiales del prop. El prop procedural es dueno de los suyos; el
 * que viene de un GLB los comparte entre clones, asi que se saltea (misma marca que usan
 * los Modelos de los actores).
 */
export function disposeWeaponProp(prop: THREE.Object3D): void {
  prop.traverse((node) => {
    if (!(node instanceof THREE.Mesh)) return;
    if (node.userData.sharedArt === true) return;
    node.geometry.dispose();
    const material = node.material;
    if (Array.isArray(material)) material.forEach((entry) => entry.dispose());
    else material.dispose();
  });
}