import { PICKUP } from "../core/Constants";
import type { OverdriveId } from "./RunBuildCatalog";

export type ArenaPickupKind = "credit" | "repair" | "overdrive";

export interface ArenaPickup {
  id: number;
  kind: ArenaPickupKind;
  x: number;
  y: number;
  value: number;
  overdriveId?: OverdriveId;
  spawnedAtMs: number;
  expiresAtMs: number;
  magnetized: boolean;
}

export interface ArenaLootStepResult {
  expiredIds: number[];
  collected: ArenaPickup[];
}

export function computeRepairDropChance(hp: number, maxHp: number): number {
  if (maxHp > 0 && hp < maxHp * PICKUP.LOW_HP_RATIO) {
    return PICKUP.REPAIR_CHANCE_LOW_HP;
  }
  return PICKUP.REPAIR_CHANCE_BASE;
}

export function computeCollectedCredits(
  baseValue: number,
  comboMultiplier: number,
  creditValueMultiplier: number,
): number {
  return Math.max(
    1,
    Math.round(baseValue * comboMultiplier * creditValueMultiplier),
  );
}

/**
 * Pure spatial loot store enforcing PICKUP.MAX_ACTIVE (60), credit merging
 * within PICKUP.MERGE_RADIUS_PX, short magnet attraction, and Overdrive pulls.
 */
export class ArenaLootStore {
  private nextId = 1;
  private items: ArenaPickup[] = [];

  public get pickups(): readonly ArenaPickup[] {
    return this.items;
  }

  public get count(): number {
    return this.items.length;
  }

  public spawnCredit(
    x: number,
    y: number,
    value: number,
    nowMs: number,
  ): ArenaPickup {
    const mergeRadiusSq = PICKUP.MERGE_RADIUS_PX * PICKUP.MERGE_RADIUS_PX;
    for (const item of this.items) {
      if (item.kind !== "credit") {
        continue;
      }
      const dx = item.x - x;
      const dy = item.y - y;
      if (dx * dx + dy * dy <= mergeRadiusSq) {
        item.value += value;
        item.expiresAtMs = Math.max(item.expiresAtMs, nowMs + PICKUP.LIFETIME_MS);
        return item;
      }
    }

    this.enforceCap();
    const created: ArenaPickup = {
      id: this.nextId++,
      kind: "credit",
      x,
      y,
      value,
      spawnedAtMs: nowMs,
      expiresAtMs: nowMs + PICKUP.LIFETIME_MS,
      magnetized: false,
    };
    this.items.push(created);
    return created;
  }

  public spawnRepair(
    x: number,
    y: number,
    nowMs: number,
    healAmount: number = PICKUP.REPAIR_HEAL_HP,
  ): ArenaPickup {
    this.enforceCap();
    const created: ArenaPickup = {
      id: this.nextId++,
      kind: "repair",
      x,
      y,
      value: healAmount,
      spawnedAtMs: nowMs,
      expiresAtMs: nowMs + PICKUP.LIFETIME_MS,
      magnetized: false,
    };
    this.items.push(created);
    return created;
  }

  public spawnOverdrive(
    x: number,
    y: number,
    overdriveId: OverdriveId,
    nowMs: number,
  ): ArenaPickup {
    this.enforceCap();
    const created: ArenaPickup = {
      id: this.nextId++,
      kind: "overdrive",
      x,
      y,
      value: 1,
      overdriveId,
      spawnedAtMs: nowMs,
      expiresAtMs: nowMs + PICKUP.OVERDRIVE_LIFETIME_MS,
      magnetized: false,
    };
    this.items.push(created);
    return created;
  }

  public triggerPulseMagnet(): void {
    for (const item of this.items) {
      if (item.kind === "credit" || item.kind === "repair") {
        item.magnetized = true;
      }
    }
  }

  public step(
    nowMs: number,
    deltaMs: number,
    playerX: number,
    playerY: number,
    magnetRadiusPx: number,
  ): ArenaLootStepResult {
    const expiredIds: number[] = [];
    const collected: ArenaPickup[] = [];
    const magnetSq = magnetRadiusPx * magnetRadiusPx;
    const collectSq = PICKUP.COLLECT_RADIUS_PX * PICKUP.COLLECT_RADIUS_PX;
    const dtSec = Math.max(0, deltaMs) / 1000;

    const kept: ArenaPickup[] = [];
    for (const item of this.items) {
      if (nowMs >= item.expiresAtMs) {
        expiredIds.push(item.id);
        continue;
      }

      const dx = playerX - item.x;
      const dy = playerY - item.y;
      const distSq = dx * dx + dy * dy;

      if (distSq <= collectSq) {
        collected.push(item);
        continue;
      }

      if (item.magnetized || distSq <= magnetSq) {
        const dist = Math.sqrt(distSq);
        const speed = item.magnetized
          ? PICKUP.PULSE_MAGNET_SPEED_PX_S
          : PICKUP.MAGNET_SPEED_PX_S;
        const moveDist = speed * dtSec;
        if (moveDist >= dist - PICKUP.COLLECT_RADIUS_PX) {
          item.x = playerX;
          item.y = playerY;
          collected.push(item);
          continue;
        }
        item.x += (dx / dist) * moveDist;
        item.y += (dy / dist) * moveDist;
      }

      kept.push(item);
    }

    this.items = kept;
    return { expiredIds, collected };
  }

  public reset(): void {
    this.items = [];
    this.nextId = 1;
  }

  private enforceCap(): void {
    while (this.items.length >= PICKUP.MAX_ACTIVE) {
      const idx = this.items.findIndex((item) => item.kind !== "overdrive");
      const removeAt = idx >= 0 ? idx : 0;
      const [removed] = this.items.splice(removeAt, 1);
      if (removed && removed.kind === "credit") {
        // Fold recycled credit value into the nearest surviving credit so coins aren't lost.
        let nearest: ArenaPickup | null = null;
        let bestSq = Infinity;
        for (const candidate of this.items) {
          if (candidate.kind !== "credit") {
            continue;
          }
          const dx = candidate.x - removed.x;
          const dy = candidate.y - removed.y;
          const sq = dx * dx + dy * dy;
          if (sq < bestSq) {
            bestSq = sq;
            nearest = candidate;
          }
        }
        if (nearest) {
          nearest.value += removed.value;
        }
      }
    }
  }
}
