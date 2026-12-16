import Phaser from "phaser";
import { Player } from "../entities/Player";
import { PowerUpSelect } from "../ui/PowerUpSelect";
import { LEVEL_UP, OVERDRIVE } from "../core/Constants";
import type { WeaponId } from "../weapons/Weapon";
import {
  pruneExpiredPowerUps,
  refreshTimedPowerUp,
  type PowerUpActivity,
} from "./PowerUpStacking";
import {
  RUN_BUILD_CARDS,
  getBuildCardDef,
  getOverdriveDef,
  resolveBuildCardId,
  sampleBuildOffers,
  type BuildCardCategory,
  type OverdriveId,
} from "./RunBuildCatalog";

// Augment Player with legacy compatibility fields if inspected dynamically.
declare module "../entities/Player" {
  interface Player {
    bouncingShots?: boolean;
    tempShieldActive?: boolean;
  }
}

export interface PowerUpOption {
  id: string;
  name: string;
  description: string;
  /** Duration in ms, or -1 for "rest of run" (permanent-run). */
  duration: number;
  category?: BuildCardCategory;
  weaponId?: WeaponId;
  maxStacks?: number;
  currentStacks?: number;
  apply: (player: Player, scene: Phaser.Scene) => void;
  remove?: (player: Player, scene: Phaser.Scene) => void;
}

export interface ActivePowerUpView extends PowerUpActivity {
  name: string;
  category: BuildCardCategory;
  maxStacks: number;
  remainingMs: number | null;
}

export interface ActiveOverdriveView {
  id: OverdriveId;
  name: string;
  remainingMs: number;
}

/**
 * Drives the run progression loop: every N kills, pause the scene, offer up to
 * three permanent RunBuildCatalog cards (or equipped Weapon Evolutions from level 3+),
 * and track 15 s Overdrive capsules separately from permanent build upgrades.
 */
export class LevelUpManager {
  public level: number = 1;
  public killsThisLevel: number = 0;
  public killsRequired: number = LEVEL_UP.KILLS_REQUIRED_BASE;
  public isChoosing: boolean = false;

  private readonly ownedStacks: Map<string, number> = new Map();
  private activeOverdrives: PowerUpActivity[] = [];
  private powerUpPool: PowerUpOption[] | null = null;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly player: Player,
  ) {
    this.scene.events.once(Phaser.Scenes.Events.SHUTDOWN, this.shutdown, this);
  }

  public onEnemyKilled(): void {
    this.killsThisLevel += 1;
    if (this.killsThisLevel >= this.killsRequired) {
      this.offerPowerUp();
    }
  }

  public offerPowerUp(): void {
    if (this.isChoosing) {
      return;
    }

    const offeredDefs = sampleBuildOffers(
      this.level,
      this.player.getEquippedWeaponIds(),
      this.ownedStacks,
      LEVEL_UP.OFFER_COUNT,
    );
    if (offeredDefs.length === 0) {
      this.completeLevel();
      return;
    }

    const choices: PowerUpOption[] = offeredDefs.map((card) => ({
      id: card.id,
      name: card.name,
      description: card.description,
      duration: -1,
      category: card.category,
      weaponId: card.weaponId,
      maxStacks: card.maxStacks,
      currentStacks: this.ownedStacks.get(card.id) ?? 0,
      apply: () => undefined,
    }));

    this.isChoosing = true;
    this.scene.scene.pause();

    PowerUpSelect.show(this.scene, choices, this.level).then((selected) => {
      if (selected) {
        this.applyPowerUp(selected.id);
      }
      this.scene.scene.resume();
      this.isChoosing = false;
      this.completeLevel();
    });
  }

  public getOwnedStack(id: string): number {
    return this.ownedStacks.get(resolveBuildCardId(id)) ?? 0;
  }

  public getActivePowerUps(_time: number): ActivePowerUpView[] {
    const out: ActivePowerUpView[] = [];
    for (const [id, stacks] of this.ownedStacks.entries()) {
      if (stacks <= 0) continue;
      const def = getBuildCardDef(id);
      out.push({
        id,
        name: def?.name ?? id,
        category: def?.category ?? "universal",
        maxStacks: def?.maxStacks ?? 1,
        permanent: true,
        expiresAt: null,
        stacks,
        remainingMs: null,
      });
    }
    return out;
  }

  public getActiveOverdrives(time: number): ActiveOverdriveView[] {
    const out: ActiveOverdriveView[] = [];
    for (const entry of this.activeOverdrives) {
      const remainingMs =
        entry.expiresAt === null ? 0 : Math.max(0, entry.expiresAt - time);
      if (remainingMs <= 0) continue;
      const def = getOverdriveDef(entry.id);
      out.push({
        id: entry.id as OverdriveId,
        name: def?.name ?? entry.id,
        remainingMs,
      });
    }
    return out;
  }

  /** Legacy helper aligned with TestBridge: returns active timed Overdrives. */
  public getActiveTimedPowerUps(
    time: number,
  ): Array<{ id: string; remainingMs: number | null }> {
    return this.getActiveOverdrives(time).map((entry) => ({
      id: entry.id,
      remainingMs: entry.remainingMs,
    }));
  }

  public getPowerUpPool(): PowerUpOption[] {
    if (this.powerUpPool) {
      return this.powerUpPool;
    }

    this.powerUpPool = RUN_BUILD_CARDS.map((card) => ({
      id: card.id,
      name: card.name,
      description: card.description,
      duration: -1,
      category: card.category,
      weaponId: card.weaponId,
      maxStacks: card.maxStacks,
      currentStacks: this.ownedStacks.get(card.id) ?? 0,
      apply: () => undefined,
    }));

    return this.powerUpPool;
  }

  public applyPowerUp(id: string): void {
    const canonical = resolveBuildCardId(id);
    if (canonical.startsWith("overdrive-")) {
      this.activateOverdrive(canonical as OverdriveId, this.scene.time.now);
      return;
    }

    const card = getBuildCardDef(canonical);
    if (!card) {
      return;
    }

    const current = this.ownedStacks.get(canonical) ?? 0;
    if (current >= card.maxStacks) {
      return;
    }
    this.ownedStacks.set(canonical, current + 1);

    this.recomputeModifiers();
    if (canonical === "aegis-capacitor") {
      this.player.shield = Math.min(
        this.player.maxShield,
        this.player.shield + LEVEL_UP.AEGIS_SHIELD_PER_STACK,
      );
    }
  }

  public activateOverdrive(id: OverdriveId, nowMs: number): void {
    if (id === "overdrive-magnet") {
      this.scene.events.emit("overdrive-pulse-magnet");
      return;
    }

    this.activeOverdrives = refreshTimedPowerUp(
      this.activeOverdrives,
      id,
      OVERDRIVE.DURATION_MS,
      nowMs,
    );

    if (id === "overdrive-triple") {
      this.scene.data.set("triple-shot-active", true);
    } else if (id === "overdrive-aegis") {
      this.player.aegisChargeActive = true;
      this.player.shield = this.player.maxShield;
    }
    this.recomputeModifiers();
  }

  public update(time: number): void {
    if (
      this.player.aegisChargeActive === false &&
      this.activeOverdrives.some((entry) => entry.id === "overdrive-aegis")
    ) {
      // One-hit Aegis protection was consumed by an enemy hit; remove its timer pill.
      this.activeOverdrives = this.activeOverdrives.filter(
        (entry) => entry.id !== "overdrive-aegis",
      );
    }

    const expired = this.activeOverdrives.filter(
      (entry) => entry.expiresAt !== null && time >= entry.expiresAt,
    );
    if (expired.length === 0) {
      return;
    }

    this.activeOverdrives = pruneExpiredPowerUps(this.activeOverdrives, time);
    for (const entry of expired) {
      if (entry.id === "overdrive-triple") {
        this.scene.data.set("triple-shot-active", false);
      } else if (entry.id === "overdrive-aegis") {
        this.player.aegisChargeActive = false;
      }
    }
    this.recomputeModifiers();
  }

  public shutdown(): void {
    this.ownedStacks.clear();
    this.activeOverdrives = [];
    this.scene.data.set("triple-shot-active", false);
    this.player.aegisChargeActive = false;
    this.isChoosing = false;
  }

  public recomputeModifiers(): void {
    this.player.recomputeBuildModifiers(
      this.ownedStacks,
      this.activeOverdrives.map((entry) => entry.id),
    );
  }

  private completeLevel(): void {
    this.level += 1;
    this.killsThisLevel = 0;
    this.killsRequired += LEVEL_UP.KILLS_INCREMENT;
  }
}
