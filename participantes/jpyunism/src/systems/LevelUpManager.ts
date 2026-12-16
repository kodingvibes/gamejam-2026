import Phaser from "phaser";
import { Player } from "../entities/Player";
import { PowerUpSelect } from "../ui/PowerUpSelect";
import { LEVEL_UP } from "../core/Constants";
import {
  pruneExpiredPowerUps,
  refreshTimedPowerUp,
  selectPowerUpOffers,
  type PowerUpActivity,
} from "./PowerUpStacking";

// Augment Player with power-up-only fields. The base Player class doesn't
// know about power-ups — the manager is the source of truth for these.
declare module "../entities/Player" {
  interface Player {
    bouncingShots?: boolean;
    tempShieldActive?: boolean;
  }
}

/**
 * One row in the power-up catalogue. Stat effects are recomputed from the
 * player's post-meta bases; non-stat effects use apply/remove flags.
 */
export interface PowerUpOption {
  id: string;
  name: string;
  description: string;
  /** Duration in ms, or -1 for "rest of run" (permanent-run). */
  duration: number;
  apply: (player: Player, scene: Phaser.Scene) => void;
  remove?: (player: Player, scene: Phaser.Scene) => void;
}

export interface ActivePowerUpView extends PowerUpActivity {
  name: string;
  remainingMs: number | null;
}

/**
 * Drives the level-up loop: every N kills, pause the scene, let the player
 * pick one of three random power-ups, then resume.
 */
export class LevelUpManager {
  public level: number = 1;
  public killsThisLevel: number = 0;
  public killsRequired: number = LEVEL_UP.KILLS_REQUIRED_BASE;
  public isChoosing: boolean = false;

  /** Single entry per effect; refreshes replace expiry instead of stacking. */
  private activePowerUps: PowerUpActivity[] = [];
  /** Cache of the catalog so we don't rebuild it on every offer. */
  private powerUpPool: PowerUpOption[] | null = null;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly player: Player,
  ) {
    this.scene.events.once(Phaser.Scenes.Events.SHUTDOWN, this.shutdown, this);
  }

  /**
   * Bumps the kill counter and triggers the level-up prompt when the
   * threshold is reached.
   */
  public onEnemyKilled(): void {
    this.killsThisLevel += 1;
    if (this.killsThisLevel >= this.killsRequired) {
      this.offerPowerUp();
    }
  }

  /**
   * Pause the scene, present up to three useful options via PowerUpSelect,
   * and apply the chosen one when the promise resolves.
   */
  public offerPowerUp(): void {
    if (this.isChoosing) {
      return;
    }

    const choices = selectPowerUpOffers(
      this.getPowerUpPool(),
      this.activePowerUps,
      LEVEL_UP.OFFER_COUNT,
    );
    if (choices.length === 0) {
      this.completeLevel();
      return;
    }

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

  /** Read-only state for the HUD, including display names and expiry. */
  public getActivePowerUps(time: number): ActivePowerUpView[] {
    const pool = this.getPowerUpPool();
    return this.activePowerUps.map((entry) => {
      const definition = pool.find((option) => option.id === entry.id);
      return {
        ...entry,
        name: definition?.name ?? entry.id,
        remainingMs:
          entry.expiresAt === null
            ? null
            : Math.max(0, entry.expiresAt - time),
      };
    });
  }

  /** Backwards-compatible timed snapshot used by the E2E bridge. */
  public getActiveTimedPowerUps(
    time: number,
  ): Array<{ id: string; remainingMs: number | null }> {
    return this.getActivePowerUps(time)
      .filter((entry) => !entry.permanent)
      .map((entry) => ({ id: entry.id, remainingMs: entry.remainingMs }));
  }

  /**
   * Returns the full catalog. Built lazily and cached.
   */
  public getPowerUpPool(): PowerUpOption[] {
    if (this.powerUpPool) {
      return this.powerUpPool;
    }

    this.powerUpPool = [
      {
        id: "speed-boost",
        name: "Sobrecarga",
        description: `+${Math.round(LEVEL_UP.SPEED_BOOST_PCT * 100)}% velocidad de movimiento (${Math.round(LEVEL_UP.TIMED_DURATION_MS / 1000)}s)`,
        duration: LEVEL_UP.TIMED_DURATION_MS,
        apply: () => undefined,
      },
      {
        id: "damage-boost",
        name: "Amplificador de Daño",
        description: `+${Math.round(LEVEL_UP.DAMAGE_BOOST_PCT * 100)}% daño a todas las armas (${Math.round(LEVEL_UP.TIMED_DURATION_MS / 1000)}s)`,
        duration: LEVEL_UP.TIMED_DURATION_MS,
        apply: () => undefined,
      },
      {
        id: "cadence-boost",
        name: "Cadencia Veloz",
        description: `+${Math.round(LEVEL_UP.CADENCE_BOOST_PCT * 100)}% cadencia de disparo (${Math.round(LEVEL_UP.TIMED_DURATION_MS / 1000)}s)`,
        duration: LEVEL_UP.TIMED_DURATION_MS,
        apply: () => undefined,
      },
      {
        id: "shield-boost",
        name: "Escudo Surge",
        description: `+${LEVEL_UP.SHIELD_SURGE_AMOUNT} escudo máximo (lleno) por ${Math.round(LEVEL_UP.TIMED_DURATION_MS / 1000)}s`,
        duration: LEVEL_UP.TIMED_DURATION_MS,
        apply: () => undefined,
      },
      {
        id: "bouncing-shots",
        name: "Rebote",
        description: "Los proyectiles rebotan una vez al impactar",
        duration: -1,
        apply: (player) => {
          player.bouncingShots = true;
        },
      },
      {
        id: "triple-shot",
        name: "Triple Disparo",
        description: `Dispara 3 proyectiles en abanico (${Math.round(LEVEL_UP.SHORT_DURATION_MS / 1000)}s)`,
        duration: LEVEL_UP.SHORT_DURATION_MS,
        apply: (_player, scene) => {
          scene.data.set("triple-shot-active", true);
        },
        remove: (_player, scene) => {
          scene.data.set("triple-shot-active", false);
        },
      },
      {
        id: "temp-shield",
        name: "Escudo Temporal",
        description: "Absorbe 1 impacto y se rompe",
        duration: LEVEL_UP.TIMED_DURATION_MS,
        apply: (player) => {
          player.tempShieldActive = true;
        },
        remove: (player) => {
          player.tempShieldActive = false;
        },
      },
      {
        id: "explosion-on-kill",
        name: "Explosión en Cadena",
        description: `Los enemigos explotan al morir (${LEVEL_UP.EXPLOSION_RADIUS}px, ${LEVEL_UP.EXPLOSION_DAMAGE} de daño)`,
        duration: LEVEL_UP.TIMED_DURATION_MS,
        apply: (_player, scene) => {
          scene.data.set("explosion-on-kill-active", true);
        },
        remove: (_player, scene) => {
          scene.data.set("explosion-on-kill-active", false);
        },
      },
      {
        id: "piercing-shots",
        name: "Balas Perforantes",
        description: `Las balas atraviesan enemigos (${Math.round(LEVEL_UP.SHORT_DURATION_MS / 1000)}s)`,
        duration: LEVEL_UP.SHORT_DURATION_MS,
        apply: (_player, scene) => {
          scene.data.set("piercing-shots-active", true);
        },
        remove: (_player, scene) => {
          scene.data.set("piercing-shots-active", false);
        },
      },
    ];

    return this.powerUpPool;
  }

  /**
   * Applies a new effect or refreshes an already-active timed one. Every
   * stat modifier is then rebuilt from the player's immutable bases.
   */
  public applyPowerUp(id: string): void {
    const option = this.getPowerUpPool().find((entry) => entry.id === id);
    if (!option) {
      return;
    }

    if (option.duration === -1) {
      const alreadyOwned = this.activePowerUps.some(
        (entry) => entry.id === id && entry.permanent,
      );
      if (alreadyOwned) {
        return;
      }
      this.activePowerUps = [
        ...this.activePowerUps,
        { id, permanent: true, expiresAt: null, stacks: 1 },
      ];
      option.apply(this.player, this.scene);
      this.recomputeModifiers();
      return;
    }

    const wasActive = this.activePowerUps.some(
      (entry) => entry.id === id && !entry.permanent,
    );
    this.activePowerUps = refreshTimedPowerUp(
      this.activePowerUps,
      id,
      option.duration,
      this.scene.time.now,
    );

    if (!wasActive) {
      option.apply(this.player, this.scene);
    }
    this.recomputeModifiers();
    if (!wasActive && id === "shield-boost") {
      this.player.shield = this.player.maxShield;
    }
  }

  /** Per-frame check for expired timed buffs. Call from GameScene.update(). */
  public update(time: number): void {
    const expired = this.activePowerUps.filter(
      (entry) => entry.expiresAt !== null && time >= entry.expiresAt,
    );
    if (expired.length === 0) {
      return;
    }

    this.activePowerUps = pruneExpiredPowerUps(this.activePowerUps, time);
    for (const entry of expired) {
      const option = this.getPowerUpPool().find((item) => item.id === entry.id);
      option?.remove?.(this.player, this.scene);
    }
    this.recomputeModifiers();
  }

  /** Resets run-scoped effects when the scene shuts down or restarts. */
  public shutdown(): void {
    for (const entry of this.activePowerUps) {
      const option = this.getPowerUpPool().find((item) => item.id === entry.id);
      option?.remove?.(this.player, this.scene);
    }
    this.activePowerUps = [];
    this.isChoosing = false;
  }

  private recomputeModifiers(): void {
    const pool = this.getPowerUpPool();
    const activeDefinitions = this.activePowerUps
      .map((entry) => pool.find((option) => option.id === entry.id))
      .filter((option): option is PowerUpOption => option !== undefined);
    this.player.recomputePowerUpModifiers(activeDefinitions);
  }

  private completeLevel(): void {
    this.level += 1;
    this.killsThisLevel = 0;
    this.killsRequired += LEVEL_UP.KILLS_INCREMENT;
  }
}
