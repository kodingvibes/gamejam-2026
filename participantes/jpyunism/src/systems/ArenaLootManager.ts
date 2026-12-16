import Phaser from "phaser";
import { MAP, PICKUP } from "../core/Constants";
import { col, theme } from "../core/Theme";
import {
  ArenaLootStore,
  computeRepairDropChance,
  type ArenaPickup,
} from "./ArenaLoot";
import { OVERDRIVE_DEFS, type OverdriveId } from "./RunBuildCatalog";

export type EnemyLootRole = "normal" | "tank" | "elite";

/**
 * Phaser scene controller for physical arena pickups (Créditos, Células de
 * Reparación, and Cápsulas Overdrive). Synchronizes pooled Graphics visuals
 * with the pure ArenaLootStore state.
 */
export class ArenaLootManager {
  private readonly store = new ArenaLootStore();
  private readonly visuals = new Map<number, Phaser.GameObjects.Graphics>();

  constructor(private readonly scene: Phaser.Scene) {}

  public getCounts(): {
    total: number;
    credits: number;
    repairs: number;
    overdrives: number;
  } {
    let credits = 0;
    let repairs = 0;
    let overdrives = 0;
    for (const p of this.store.pickups) {
      if (p.kind === "credit") credits += 1;
      else if (p.kind === "repair") repairs += 1;
      else overdrives += 1;
    }
    return { total: this.store.count, credits, repairs, overdrives };
  }

  public spawnCredit(x: number, y: number, value: number, nowMs: number): void {
    const pos = this.clampToArena(x, y);
    this.store.spawnCredit(pos.x, pos.y, value, nowMs);
    this.syncVisuals(nowMs);
  }

  public spawnRepair(
    x: number,
    y: number,
    nowMs: number,
    healAmount: number = PICKUP.REPAIR_HEAL_HP,
  ): void {
    const pos = this.clampToArena(x, y);
    this.store.spawnRepair(pos.x, pos.y, nowMs, healAmount);
    this.syncVisuals(nowMs);
  }

  public spawnOverdrive(
    x: number,
    y: number,
    overdriveId: OverdriveId,
    nowMs: number,
  ): void {
    const pos = this.clampToArena(x, y);
    this.store.spawnOverdrive(pos.x, pos.y, overdriveId, nowMs);
    this.syncVisuals(nowMs);
  }

  public spawnDropsForEnemy(
    x: number,
    y: number,
    role: EnemyLootRole,
    inHorde: boolean,
    playerHp: number,
    playerMaxHp: number,
    nowMs: number,
  ): void {
    const creditValue =
      role === "elite"
        ? Phaser.Math.Between(PICKUP.CREDIT_ELITE_MIN, PICKUP.CREDIT_ELITE_MAX)
        : role === "tank"
          ? Phaser.Math.Between(PICKUP.CREDIT_TANK_MIN, PICKUP.CREDIT_TANK_MAX)
          : Phaser.Math.Between(PICKUP.CREDIT_BASE_MIN, PICKUP.CREDIT_BASE_MAX);
    this.spawnCredit(x, y, creditValue, nowMs);

    if (Math.random() < computeRepairDropChance(playerHp, playerMaxHp)) {
      this.spawnRepair(x + 14, y - 10, nowMs);
    }

    const overdriveChance =
      role === "elite"
        ? PICKUP.OVERDRIVE_CHANCE_ELITE
        : role === "tank"
          ? PICKUP.OVERDRIVE_CHANCE_TANK
          : inHorde
            ? PICKUP.OVERDRIVE_CHANCE_HORDE
            : 0;

    if (Math.random() < overdriveChance) {
      const idx = Phaser.Math.Between(0, OVERDRIVE_DEFS.length - 1);
      const picked = OVERDRIVE_DEFS[idx]!;
      this.spawnOverdrive(x - 14, y + 12, picked.id, nowMs);
    }
  }

  public triggerPulseMagnet(): void {
    this.store.triggerPulseMagnet();
  }

  public update(
    nowMs: number,
    deltaMs: number,
    playerX: number,
    playerY: number,
    magnetRadiusPx: number,
  ): ArenaPickup[] {
    const result = this.store.step(
      nowMs,
      deltaMs,
      playerX,
      playerY,
      magnetRadiusPx,
    );
    this.syncVisuals(nowMs);
    return result.collected;
  }

  public redrawTheme(nowMs: number): void {
    for (const [id, gfx] of this.visuals.entries()) {
      const pickup = this.store.pickups.find((p) => p.id === id);
      if (pickup) {
        this.drawPickup(gfx, pickup);
        gfx.setData("renderedValue", pickup.value);
      }
    }
    this.syncVisuals(nowMs);
  }

  public destroy(): void {
    for (const gfx of this.visuals.values()) {
      if (gfx.active) {
        gfx.destroy();
      }
    }
    this.visuals.clear();
    this.store.reset();
  }

  private clampToArena(x: number, y: number): { x: number; y: number } {
    const bounds = this.scene.physics.world.bounds;
    const pad = MAP.WALL_THICKNESS + 16;
    const maxX = Math.max(pad + 1, bounds.width - pad);
    const maxY = Math.max(pad + 1, bounds.height - pad);
    return {
      x: Phaser.Math.Clamp(x, pad, maxX),
      y: Phaser.Math.Clamp(y, pad, maxY),
    };
  }

  private syncVisuals(nowMs: number): void {
    const activeIds = new Set(this.store.pickups.map((p) => p.id));
    for (const [id, gfx] of this.visuals.entries()) {
      if (!activeIds.has(id)) {
        if (gfx.active) {
          gfx.destroy();
        }
        this.visuals.delete(id);
      }
    }

    for (const pickup of this.store.pickups) {
      let gfx = this.visuals.get(pickup.id);
      if (!gfx) {
        gfx = this.scene.add.graphics();
        gfx.setDepth(7);
        this.visuals.set(pickup.id, gfx);
        this.drawPickup(gfx, pickup);
        gfx.setData("renderedValue", pickup.value);
      } else if (gfx.getData("renderedValue") !== pickup.value) {
        this.drawPickup(gfx, pickup);
        gfx.setData("renderedValue", pickup.value);
      }

      gfx.setPosition(pickup.x, pickup.y);
      const remaining = pickup.expiresAtMs - nowMs;
      const blinkWindow = PICKUP.LIFETIME_MS - PICKUP.BLINK_AT_MS;
      if (remaining > 0 && remaining <= blinkWindow) {
        const pulse = Math.sin(nowMs * 0.025) > 0 ? 1 : 0.35;
        gfx.setAlpha(pulse);
      } else {
        gfx.setAlpha(1);
      }
    }
  }

  private drawPickup(gfx: Phaser.GameObjects.Graphics, pickup: ArenaPickup): void {
    const t = theme();
    gfx.clear();

    if (pickup.kind === "credit") {
      const radius = Math.min(10, 4.5 + Math.floor(pickup.value / 4));
      const color = col(t.coinDrop);
      gfx.fillStyle(color, 0.95);
      gfx.beginPath();
      gfx.moveTo(0, -radius);
      gfx.lineTo(radius, 0);
      gfx.lineTo(0, radius);
      gfx.lineTo(-radius, 0);
      gfx.closePath();
      gfx.fillPath();
      gfx.lineStyle(1.2, 0xffffff, 0.75);
      gfx.strokePath();
      return;
    }

    if (pickup.kind === "repair") {
      gfx.fillStyle(col(t.success), 0.92);
      gfx.fillCircle(0, 0, 8);
      gfx.lineStyle(1.5, 0xffffff, 0.9);
      gfx.strokeCircle(0, 0, 8);
      gfx.fillStyle(0xffffff, 1);
      gfx.fillRect(-4, -1.5, 8, 3);
      gfx.fillRect(-1.5, -4, 3, 8);
      return;
    }

    // Cápsula Overdrive
    const accent =
      pickup.overdriveId === "overdrive-aegis"
        ? col(t.shield)
        : pickup.overdriveId === "overdrive-magnet"
          ? col(t.coinDrop)
          : col(t.accent2);
    gfx.fillStyle(accent, 0.25);
    gfx.fillCircle(0, 0, 14);
    gfx.lineStyle(2, accent, 0.95);
    gfx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3;
      const px = Math.cos(a) * 10;
      const py = Math.sin(a) * 10;
      if (i === 0) gfx.moveTo(px, py);
      else gfx.lineTo(px, py);
    }
    gfx.closePath();
    gfx.strokePath();
    gfx.fillStyle(0xffffff, 0.95);
    gfx.fillCircle(0, 0, 3.5);
  }
}
