import * as THREE from "three";
import { COLORS, LOOT } from "../core/Constants";

/** Que hay adentro de una pieza de Botin. */
export type LootKind = "credits" | "repair" | "overdrive";

/** Una pieza ya recogida, para que Game aplique su efecto. */
export interface LootPickup {
  kind: LootKind;
  /** Creditos que trae (solo para `credits`). */
  amount: number;
}

/** Numeros de presentacion del Botin: tamano, giro y altura. */
const LOOT_LOOK = {
  creditsRadius: 0.16,
  repairRadius: 0.2,
  overdriveRadius: 0.26,
  flightHeight: 0.45,
  spinSpeed: 2.4,
  bobSpeed: 3,
  bobAmplitude: 0.08,
  blinkRate: 8,
} as const;

interface Piece {
  kind: LootKind;
  amount: number;
  mesh: THREE.Mesh;
  /** Segundos que le quedan antes de desvanecerse. */
  life: number;
  /** Altura base, para el vaiven. */
  floor: number;
}

/**
 * Botin de Arena: objetos fisicos que caen donde muere un Hostil.
 *
 * Se atraen a corta distancia y se recogen al pisarlos, asi que ir a buscarlos es una
 * decision. No conoce la Racha ni la vida del Jugador: solo devuelve lo que se recogio y
 * Game decide cuanto vale.
 */
export class Loot {
  private readonly pieces: Piece[] = [];
  private readonly geometries: Record<LootKind, THREE.BufferGeometry>;
  private readonly materials: Record<LootKind, THREE.MeshBasicMaterial>;

  constructor(private readonly scene: THREE.Scene) {
    this.geometries = {
      credits: new THREE.OctahedronGeometry(LOOT_LOOK.creditsRadius, 0),
      repair: new THREE.BoxGeometry(LOOT_LOOK.repairRadius * 1.4, LOOT_LOOK.repairRadius * 1.4, LOOT_LOOK.repairRadius * 1.4),
      overdrive: new THREE.IcosahedronGeometry(LOOT_LOOK.overdriveRadius, 0),
    };
    this.materials = {
      credits: new THREE.MeshBasicMaterial({ color: COLORS.gold }),
      repair: new THREE.MeshBasicMaterial({ color: COLORS.repair }),
      overdrive: new THREE.MeshBasicMaterial({ color: COLORS.overdrive }),
    };
  }

  /** Suelta una pieza en el piso. Respeta el tope para que una horda no llene la escena. */
  spawn(kind: LootKind, position: THREE.Vector3, amount = 0): void {
    if (this.pieces.length >= LOOT.maxActive) return;
    const mesh = new THREE.Mesh(this.geometries[kind], this.materials[kind]);
    mesh.position.set(position.x, LOOT_LOOK.flightHeight, position.z);
    this.scene.add(mesh);
    this.pieces.push({
      kind,
      amount,
      mesh,
      life: LOOT.lifetime,
      floor: LOOT_LOOK.flightHeight,
    });
  }

  /**
   * Atrae, recoge y envejece. Devuelve lo recogido en este frame: el efecto lo aplica Game.
   * Una pieza fuera del iman se queda quieta; adentro, vuela hacia el Jugador y se junta.
   */
  update(dt: number, player: THREE.Vector3, age: number): LootPickup[] {
    const picked: LootPickup[] = [];
    for (let index = this.pieces.length - 1; index >= 0; index -= 1) {
      const piece = this.pieces[index];
      piece.life -= dt;
      const dx = player.x - piece.mesh.position.x;
      const dz = player.z - piece.mesh.position.z;
      const distance = Math.hypot(dx, dz);

      if (distance <= LOOT.pickupRadius) {
        picked.push({ kind: piece.kind, amount: piece.amount });
        this.remove(index);
        continue;
      }

      if (distance <= LOOT.magnetRadius && distance > 1e-4) {
        const step = Math.min(distance, LOOT.magnetSpeed * dt);
        piece.mesh.position.x += (dx / distance) * step;
        piece.mesh.position.z += (dz / distance) * step;
      }

      piece.mesh.rotation.y += dt * LOOT_LOOK.spinSpeed;
      piece.mesh.position.y =
        piece.floor + Math.sin(age * LOOT_LOOK.bobSpeed + index) * LOOT_LOOK.bobAmplitude;

      if (piece.life <= 0) {
        this.remove(index);
        continue;
      }
      // Parpadeo de aviso: se apaga y se prende para que se note que se va.
      if (piece.life < LOOT.lifetime - LOOT.blinkAt) {
        piece.mesh.visible = Math.sin(age * LOOT_LOOK.blinkRate) > 0;
      }
    }
    return picked;
  }

  clear(): void {
    for (let index = this.pieces.length - 1; index >= 0; index -= 1) this.remove(index);
  }

  get count(): number {
    return this.pieces.length;
  }

  /** Cuantas piezas de un tipo hay en el piso: lo usa el gate. */
  countOf(kind: LootKind): number {
    return this.pieces.filter((piece) => piece.kind === kind).length;
  }

  private remove(index: number): void {
    const piece = this.pieces[index];
    this.scene.remove(piece.mesh);
    this.pieces.splice(index, 1);
  }
}
