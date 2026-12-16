import Phaser from "phaser";
import { Player, MovementKeys } from "../entities/Player";
import { Enemy } from "../entities/Enemy";
import { ShooterEnemy } from "../entities/ShooterEnemy";
import { ChaserEnemy } from "../entities/ChaserEnemy";
import { TankEnemy } from "../entities/TankEnemy";
import { Weapon } from "../weapons/Weapon";
import { PlasmaGun } from "../weapons/PlasmaGun";
import { PulseRifle } from "../weapons/PulseRifle";
import { Flamethrower } from "../weapons/Flamethrower";
import { GrenadeLauncher } from "../weapons/GrenadeLauncher";
import { ElectricBeam } from "../weapons/ElectricBeam";
import { MapGenerator } from "../systems/MapGenerator";
import { WaveManager } from "../systems/WaveManager";
import { LevelUpManager } from "../systems/LevelUpManager";
import { MetaProgress, applyMetaBonuses } from "../store/MetaProgress";
import { HUD } from "../ui/HUD";
import { addScreenOverlay } from "../ui/ScreenFx";
import { AudioManager } from "../audio/AudioManager";
import { SettingsPanel } from "../ui/SettingsPanel";
import { EventBus, SPECTACLE_ENTRANCE, SPECTACLE_ACTION, SPECTACLE_HIT } from "../core/EventBus";
import { CAMERA, ENEMY, GAME, PAUSE } from "../core/Constants";
import { VirtualJoystick } from "../systems/VirtualJoystick";
import { FireButton } from "../systems/FireButton";
import { MobileBootstrap } from "../systems/MobileBootstrap";
import { RotateOverlay } from "../systems/RotateOverlay";

import type { TestSceneSnapshot } from "../testing/TestBridge";
import { CombatVfx } from "../systems/CombatVfx";
import { loadSettings } from "../systems/SettingsStore";
import { col, font, texKey, theme } from "../core/Theme";

/** Battle-track pool. Keys are mirrored in the preload() loader below. */
const BATTLE_TRACK_KEYS = [
  "battle-1",
  "battle-2",
  "battle-3",
  "battle-4",
] as const;

export class GameScene extends Phaser.Scene {
  private player!: Player;
  private enemies!: Phaser.Physics.Arcade.Group;
  private projectiles!: Phaser.Physics.Arcade.Group;
  private enemyProjectiles!: Phaser.Physics.Arcade.Group;
  private obstacles!: Phaser.Physics.Arcade.StaticGroup;
  private cursors!: MovementKeys;
  private keyW!: Phaser.Input.Keyboard.Key;
  private keyA!: Phaser.Input.Keyboard.Key;
  private keyS!: Phaser.Input.Keyboard.Key;
  private keyD!: Phaser.Input.Keyboard.Key;
  private waveManager!: WaveManager;
  private levelUpManager!: LevelUpManager;
  private hud!: HUD;
  private screenFx: Phaser.GameObjects.Image | null = null;
  private pauseOverlay: Phaser.GameObjects.Container | null = null;
  private pauseText: Phaser.GameObjects.Text | null = null;
  private runStartedAt = 0;
  private totalKills = 0;
  private pauseActions: Phaser.GameObjects.GameObject[] = [];
  private isPaused: boolean = false;
  private runCoins: number = 0;
  /** Per-scene audio wrapper. Owns the active battle-music BaseSound. */
  private audio!: AudioManager;
  /** Settings overlay. Created lazily on first pause. */
  private settingsPanel: SettingsPanel | null = null;
  /** Virtual joystick for mobile movement (left side). */
  private moveJoystick: VirtualJoystick | null = null;
  /** Virtual joystick for mobile aim (right side). */
  private aimJoystick: VirtualJoystick | null = null;
  /** Fire button for mobile. */
  private fireButton: FireButton | null = null;
  /** Mobile bootstrap (fullscreen latch, orientation lock). */
  private mobileBootstrap: MobileBootstrap | null = null;
  /** Rotate overlay for portrait orientation. */
  private rotateOverlay: RotateOverlay | null = null;
  /**
   * Weapon IDs chosen by the player in MenuScene. Defaults to Plasma + Pulse
   * if MenuScene didn't pass any (e.g. restart from GameOverScene with no
   * selection).
   */
  private selectedWeaponIds: string[] = ["PlasmaGun", "PulseRifle"];

  /**
   * Pulsing cyan glow behind the player. Created once in `create()` and
   * repositioned each frame so it follows the sprite without allocating.
   */
  private playerGlow: Phaser.GameObjects.Arc | null = null;
  private combatVfx!: CombatVfx;
  private cameraShakeUntilMs: number = 0;

  /** Track keyboard handlers for cleanup in shutdown(). */
  private keydownQHandler!: (event: KeyboardEvent) => void;
  private keydownEscHandler!: (event: KeyboardEvent) => void;

  /** Resize handler reference for cleanup. */
  private resizeHandler: ((gameSize: Phaser.Structs.Size) => void) | null = null;

  /**
   * Current arena dimensions (world bounds). Grown dynamically to fill the
   * viewport on wide screens so the play area never leaves empty margins.
   * Rebuilt on every resize.
   */
  private arenaWidth: number = GAME.WIDTH;
  /** Touch devices use only the virtual controls; desktop uses pointer fire. */
  private readonly hasTouchInput: boolean =
    typeof window !== "undefined" &&
    ("ontouchstart" in window || navigator.maxTouchPoints > 0);
  private arenaHeight: number = GAME.HEIGHT;

  /** Colliders tied to the current obstacles group, recreated on rebuild. */
  private obstacleColliders: Phaser.Physics.Arcade.Collider[] = [];

  /** Screen-space background grid, redrawn when the viewport resizes. */
  private bgGrid: Phaser.GameObjects.Graphics | null = null;

  constructor() {
    super("GameScene");
  }

  /**
   * Preload battle tracks. Each entry maps to `assets/music/neon_drift_battle_N.mp3`.
   * All four are queued up-front so the random pick below never blocks on
   * a fresh load.
   */
  preload(): void {
    for (let i = 0; i < BATTLE_TRACK_KEYS.length; i++) {
      const key = BATTLE_TRACK_KEYS[i];
      this.load.audio(key, `assets/music/neon_drift_battle_${i + 1}.mp3`);
    }
  }

  /**
   * Receives the weapon selection from MenuScene. Phaser calls this BEFORE
   * `create()`, so the values are available when entities are built.
   */
  init(data: { weaponIds?: string[] }): void {
    if (data && Array.isArray(data.weaponIds) && data.weaponIds.length > 0) {
      this.selectedWeaponIds = data.weaponIds;
    }
  }

  /**
   * Maps a weapon ID string (matching the class name) to a fresh Weapon
   * instance. Unknown IDs fall back to PlasmaGun so we never end up with
   * an empty loadout.
   */
  private createWeaponFromId(id: string): Weapon {
    switch (id) {
      case "PlasmaGun":
        return new PlasmaGun();
      case "GrenadeLauncher":
        return new GrenadeLauncher();
      case "PulseRifle":
        return new PulseRifle();
      case "ElectricBeam":
        return new ElectricBeam();
      case "Flamethrower":
        return new Flamethrower();
      default:
        return new PlasmaGun();
    }
  }

  create(): void {
    const { width, height } = this.scale;

    // World bounds: grow beyond the 1280x960 baseline so the play area
    // fills the viewport (no empty side margins on wide screens).
    this.arenaWidth = Math.max(GAME.WIDTH, Math.ceil(width));
    this.arenaHeight = Math.max(GAME.HEIGHT, Math.ceil(height));
    this.physics.world.setBounds(0, 0, this.arenaWidth, this.arenaHeight);
    this.cameras.main.setBounds(0, 0, this.arenaWidth, this.arenaHeight);
    this.cameras.main.setBackgroundColor(col(theme().bg));
    this.runStartedAt = this.time.now;
    this.totalKills = 0;

    // Generate textures before creating any sprite that needs them
    this.generatePlayerTexture();
    this.generateEnemyTextures();
    this.generateProjectileTextures();

    // Map (border walls + pillars) — must exist before we spawn anything
    // that needs to collide with it.
    this.obstacles = MapGenerator.generate(this, this.arenaWidth, this.arenaHeight);

    // Subtle background grid (drawn first so everything else sits on top).
    this.drawBackgroundGrid();

    // Player
    this.player = new Player(this, width / 2, height / 2);

    // Pulsing cyan glow behind the player. Sits at a depth below the player
    // so the sprite stays crisp on top.
    this.playerGlow = this.add.circle(
      this.player.x,
      this.player.y,
      18,
      col(theme().playerGlow),
      0.16,
    );
    this.playerGlow.setDepth(this.player.depth - 1);
    this.tweens.add({
      targets: this.playerGlow,
      alpha: 0.25,
      scale: 1.15,
      duration: 900,
      yoyo: true,
      repeat: -1,
      ease: "Sine.easeInOut",
    });

    // Camera follows the player so the arena feels bigger than the viewport.
    this.cameras.main.startFollow(this.player, true, 0.1, 0.1);

    // Battle music — randomly pick one track per run. AudioManager's
    // `crossFadeTo` fades out whatever was playing (e.g. menu music) and
    // fades the new track in over 1000 ms.
    this.audio = new AudioManager(this);
    const pick = BATTLE_TRACK_KEYS[
      Math.floor(Math.random() * BATTLE_TRACK_KEYS.length)
    ];
    this.audio.crossFadeTo(pick, { loop: true, fadeInMs: 1000 });

    // Enemy group
    this.enemies = this.physics.add.group({ maxSize: 80 });
    this.data.set("enemyGroup", this.enemies);

    // Projectile group (used by every weapon that emits a physics bullet)
    this.projectiles = this.physics.add.group({ maxSize: 60 });
    this.data.set("projectileGroup", this.projectiles);

    // Enemy projectile group (ShooterEnemy projectiles)
    this.enemyProjectiles = this.physics.add.group({ maxSize: 30 });
    this.data.set("enemyProjectiles", this.enemyProjectiles);

    // Player-enemy contact damage (real damage now, not just a log)
    this.physics.add.overlap(this.player, this.enemies, (_player, enemy) => {
      const p = _player as Player;
      const e = enemy as Enemy;
      if (p.isAlive && e.isAlive) {
        if (p.tempShieldActive === true) {
          // Temp shield absorbs one hit then breaks.
          p.tempShieldActive = false;
          return;
        }
        p.takeDamage(e.damage, this.time.now);
      }
    });

    // Enemy projectile-on-player collision
    this.physics.add.overlap(this.player, this.enemyProjectiles, (_player, proj) => {
      const p = _player as Player;
      if (!p.isAlive) return;
      p.takeDamage(8, this.time.now);
      const body = (proj as Phaser.GameObjects.Arc).body as Phaser.Physics.Arcade.Body;
      if (body) body.enable = false;
      (proj as Phaser.GameObjects.Arc).destroy();
    });

    // Projectile-on-enemy collision
    this.physics.add.overlap(
      this.projectiles,
      this.enemies,
      this.onProjectileHitEnemy,
      undefined,
      this,
    );

    // Static world collision: player & enemies bounce off walls and pillars
    this.obstacleColliders.push(
      this.physics.add.collider(this.player, this.obstacles),
      this.physics.add.collider(this.enemies, this.obstacles),
    );

    // Listen for enemy deaths so we can drive wave/level progress and drop
    // loot. We attach a listener to the scene so it fires regardless of
    // which enemy subtype emits the event.
    this.events.on("enemy-killed", this.onEnemyKilled, this);

    // Bounded cosmetic feedback. VFX only read state; they never change combat.
    this.combatVfx = new CombatVfx(this);
    this.events.on("enemy-damaged", this.onEnemyDamaged, this);
    this.player.on("player-damaged", this.onPlayerDamaged, this);
    this.player.on("weapon-fired", this.onWeaponFired, this);

    // Persist this run's coins when the player dies, then hand off to the
    // game-over scene with a snapshot of the run summary.
    this.player.on("player-died", this.onPlayerDied, this);

    // Systems
    this.waveManager = new WaveManager(this, this.enemies);
    this.waveManager.start();

    this.levelUpManager = new LevelUpManager(this, this.player);

    // Equip the player with the weapons selected in MenuScene (Q to switch).
    // The factory falls back to PlasmaGun on unknown IDs so an empty/garbled
    // payload still produces a playable loadout.
    const weapons = this.selectedWeaponIds.map((id) =>
      this.createWeaponFromId(id),
    );
    this.player.equip(weapons);

    // Apply persistent meta-progression bonuses (damage/speed/shield/regen/cadence)
    applyMetaBonuses(this.player, MetaProgress.load());

    // Input
    this.keyW = this.input.keyboard!.addKey(Phaser.Input.Keyboard.KeyCodes.W);
    this.keyA = this.input.keyboard!.addKey(Phaser.Input.Keyboard.KeyCodes.A);
    this.keyS = this.input.keyboard!.addKey(Phaser.Input.Keyboard.KeyCodes.S);
    this.keyD = this.input.keyboard!.addKey(Phaser.Input.Keyboard.KeyCodes.D);
    this.keydownQHandler = (): void => {
      this.player.switchWeapon();
    };
    this.input.keyboard!.on("keydown-Q", this.keydownQHandler);

    this.keydownEscHandler = (): void => {
      this.togglePause();
    };
    this.input.keyboard!.on("keydown-ESC", this.keydownEscHandler);

    // Mobile controls
    this.moveJoystick = new VirtualJoystick(this, 120, height - 120, 50, { side: "left" });
    this.aimJoystick = new VirtualJoystick(this, width - 120, height - 120, 50, { side: "right" });
    this.fireButton = new FireButton(this, width - 60, height - 200, 40);
    this.mobileBootstrap = new MobileBootstrap(this);
    this.rotateOverlay = new RotateOverlay(this);

    // HUD (replaces the old debug text labels). Both touch actions route
    // through the same handlers as the keyboard controls.
    this.hud = new HUD(this, {
      onWeaponSlot: (index) => {
        if (index !== this.player.activeWeaponIndex) {
          this.player.switchWeapon();
        }
      },
      onPauseRequested: () => this.togglePause(),
      getHostiles: () =>
        (this.enemies.getChildren() as Enemy[]).filter((e) => e.active).length,
    });
    this.hud.coins = this.runCoins;
    this.refreshScreenFx();

    // Spectacle: entrance — player and enemies are now in the arena
    EventBus.emit(SPECTACLE_ENTRANCE, { x: this.player.x, y: this.player.y });

    // Subscribe to resize events
    this.resizeHandler = (gameSize: Phaser.Structs.Size) => {
      this.handleResize(gameSize.width, gameSize.height);
    };
    this.scale.on("resize", this.resizeHandler);
  }

  /**
   * Reposition mobile controls when the canvas resizes.
   */
  private handleResize(w: number, h: number): void {
    this.moveJoystick?.setPosition(120, h - 120);
    this.aimJoystick?.setPosition(w - 120, h - 120);
    this.fireButton?.setPosition(w - 60, h - 200);

    // Rebuild the arena when the viewport grows beyond the current world so
    // the play area keeps filling the whole window (no empty margins).
    const nextW = Math.max(GAME.WIDTH, Math.ceil(w));
    const nextH = Math.max(GAME.HEIGHT, Math.ceil(h));
    if (nextW === this.arenaWidth && nextH === this.arenaHeight) {
      return;
    }
    this.arenaWidth = nextW;
    this.arenaHeight = nextH;
    this.physics.world.setBounds(0, 0, this.arenaWidth, this.arenaHeight);
    this.cameras.main.setBounds(0, 0, this.arenaWidth, this.arenaHeight);
    this.cameras.main.setBackgroundColor(col(theme().bg));
    this.runStartedAt = this.time.now;
    this.totalKills = 0;

    // Rebuild walls + pillars and rewire the colliders.
    for (const c of this.obstacleColliders) {
      c.destroy();
    }
    this.obstacleColliders = [];
    this.obstacles?.destroy(true);
    this.obstacles = MapGenerator.generate(this, this.arenaWidth, this.arenaHeight);
    this.obstacleColliders.push(
      this.physics.add.collider(this.player, this.obstacles),
      this.physics.add.collider(this.enemies, this.obstacles),
    );

    // Redraw the fixed background grid to span the new viewport.
    this.drawBackgroundGrid();
    this.refreshScreenFx();
  }

  private refreshScreenFx(): void {
    this.screenFx?.destroy();
    this.screenFx = null;
    const { width, height } = this.scale;
    this.screenFx = addScreenOverlay(this, width, height, 1940);
  }

  /** Development/E2E snapshot. Reads state only; never mutates the run. */
  public getTestSnapshot(): Omit<TestSceneSnapshot, "scene"> {
    return {
      player: {
        x: this.player.x,
        y: this.player.y,
        hp: this.player.hp,
        shield: this.player.shield,
        maxShield: this.player.maxShield,
        aimAngle: this.player.aimAngle,
        weaponIndex: this.player.activeWeaponIndex,
        weaponIds: this.player.weapons.map((weapon) => weapon.constructor.name),
        shotsFired: this.player.shotsFired,
      },
      wave: {
        current: this.waveManager.waveNumber,
        nextHordeInMs: this.waveManager.nextHordeInMs,
        spawnIntervalMs: this.waveManager.currentSpawnIntervalMs,
      },
      powerUps: this.levelUpManager.getActivePowerUps(this.time.now),
      activeCombatFx: this.combatVfx.activeCount,
      combatFxSpawned: this.combatVfx.totalSpawned,
      cameraShakeActive: this.time.now < this.cameraShakeUntilMs,
      screenShake: loadSettings().screenShake,
      paused: this.isPaused || this.levelUpManager.isChoosing,
      enemyCount: (this.enemies.getChildren() as Enemy[]).filter(
        (enemy) => enemy.isAlive,
      ).length,
      enemyProjectiles: (this.enemyProjectiles.getChildren() as Phaser.GameObjects.GameObject[]).filter(
        (projectile) => projectile.active,
      ).length,
      chargingShooters: (this.enemies.getChildren() as Enemy[]).filter(
        (enemy) => enemy instanceof ShooterEnemy && enemy.isCharging(),
      ).length,
      pendingSpawns: this.waveManager.pendingSpawnCount,
      projectiles: (this.projectiles.getChildren() as Phaser.GameObjects.GameObject[]).filter(
        (projectile) => projectile.active,
      ).length,
    };
  }

  /**
   * Dev-only setup for deterministic combat-readability E2E coverage.
   * Stops background spawning and clears the arena without loot/XP events.
   */
  public prepareCombatReadabilityForTest(): void {
    this.waveManager.stop();
    for (const enemy of this.enemies.getChildren() as Enemy[]) {
      enemy.isAlive = false;
      if (enemy.glow) {
        enemy.glow.destroy();
        enemy.glow = null;
      }
      enemy.destroy();
    }
    this.enemyProjectiles.clear(true, true);
  }

  /** Dev-only: places one Shooter at the edge of its preferred range. */
  public spawnShooterForTest(): void {
    this.spawnEnemyTypeForTest("shooter");
  }

  /** Dev-only: places one readable enemy specimen near the player. */
  public spawnEnemyTypeForTest(kind: "chaser" | "shooter" | "tank"): void {
    const enemy =
      kind === "chaser"
        ? new ChaserEnemy(this, this.player.x - 190, this.player.y - 90)
        : kind === "tank"
          ? new TankEnemy(this, this.player.x, this.player.y - 190)
          : new ShooterEnemy(this, this.player.x + 160, this.player.y);
    this.enemies.add(enemy);
    enemy.applyDifficulty(this.waveManager.difficultyMultiplier);
  }

  /** Dev-only: applies one real hit so camera/settings integration is observable. */
  public forcePlayerDamageForTest(): void {
    this.player.takeDamage(1, this.time.now);
  }

  /** Dev-only: applies a real power-up without opening the selection modal. */
  public grantPowerUpForTest(id: string): void {
    this.levelUpManager.applyPowerUp(id);
  }

  /** Dev-only: reads a run-scoped scene data flag for lifecycle assertions. */
  public getSceneDataFlagForTest(key: string): boolean {
    return this.data.get(key) === true;
  }

  /** Dev-only: fires the active weapon once through the normal trigger path. */
  public fireOnceForTest(): void {
    this.player.tryFire(this.time.now);
  }

  /** Dev-only: shortens the next horde timer for deterministic warning tests. */
  public scheduleHordeWarningForTest(): void {
    this.waveManager.scheduleHordeForTest();
  }

  /** Dev-only: kills every live enemy through the normal damage path. */
  public killAllEnemiesForTest(): void {
    for (const enemy of this.enemies.getChildren() as Enemy[]) {
      if (enemy.isAlive) {
        enemy.takeDamage(999_999);
      }
    }
  }

  /** Routes through the normal death path so coins are committed exactly once. */
  public forceGameOverForTest(): void {
    if (this.player.isAlive) {
      this.onPlayerDied();
    }
  }

  /** Opens the real level-up choice once, for deterministic UI tests. */
  public forceLevelUpForTest(): void {
    if (this.scene.isActive() && !this.levelUpManager.isChoosing) {
      this.levelUpManager.offerPowerUp();
    }
  }

  shutdown(): void {
    this.fireButton?.reset();
    this.moveJoystick?.reset();
    this.aimJoystick?.reset();
    this.input.keyboard?.off("keydown-Q", this.keydownQHandler);
    this.input.keyboard?.off("keydown-ESC", this.keydownEscHandler);
    this.events.off("enemy-killed", this.onEnemyKilled, this);
    this.events.off("enemy-damaged", this.onEnemyDamaged, this);
    this.player.off("player-died", this.onPlayerDied, this);
    this.player.off("player-damaged", this.onPlayerDamaged, this);
    this.player.off("weapon-fired", this.onWeaponFired, this);
    this.combatVfx?.destroy();
    this.waveManager?.stop();
    this.audio?.destroy();
    this.settingsPanel?.destroy();
    this.settingsPanel = null;
    this.hud?.destroy();
    this.moveJoystick?.destroy();
    this.aimJoystick?.destroy();
    this.fireButton?.destroy();
    this.mobileBootstrap?.destroy();
    this.rotateOverlay?.destroy();
    if (this.resizeHandler) {
      this.scale.off("resize", this.resizeHandler);
      this.resizeHandler = null;
    }
    // Clean up persistent electric beam graphics
    const beamGfx = this.data.get("electricBeamGraphics") as Phaser.GameObjects.Graphics | undefined;
    if (beamGfx) {
      beamGfx.destroy();
      this.data.set("electricBeamGraphics", undefined);
    }
    // Clean up any active fire zone timers
    const fireTimers: Phaser.Time.TimerEvent[] = this.data.get("fireZoneTimers") ?? [];
    for (const t of fireTimers) {
      t.remove(false);
    }
    this.data.set("fireZoneTimers", []);
  }

  /**
   * Draws a faint fixed grid in screen space. Thin lines every 40px at
   * very low alpha — just enough to give the floor a tech feel without
   * competing with foreground elements. `setScrollFactor(0)` keeps it
   * pinned to the camera while the world scrolls underneath.
   */
  private drawBackgroundGrid(): void {
    if (this.bgGrid) {
      this.bgGrid.destroy();
      this.bgGrid = null;
    }

    const t = theme();
    const { width, height } = this.scale;
    const grid = this.add.graphics();
    this.bgGrid = grid;
    grid.setScrollFactor(0);
    grid.setDepth(-10);

    if (t.gridStyle === "grid") {
      // Synthwave arena: cyan verticals, magenta horizontals, intersection dots.
      const step = 48;
      for (let x = 0; x <= width; x += step) {
        grid.lineStyle(
          1,
          x % 96 === 0 ? col(t.accent) : col(t.accent2),
          x % 96 === 0 ? 0.16 : 0.07,
        );
        grid.lineBetween(x, 0, x, height);
      }
      for (let y = 0; y <= height; y += step) {
        grid.lineStyle(
          1,
          y % 96 === 0 ? col(t.accent2) : col(t.accent),
          y % 96 === 0 ? 0.14 : 0.06,
        );
        grid.lineBetween(0, y, width, y);
      }
      grid.fillStyle(col(t.accent), 0.3);
      for (let x = 96; x < width; x += 192) {
        for (let y = 96; y < height; y += 192) {
          grid.fillRect(x - 1, y - 1, 2, 2);
        }
      }
      // Glowing magenta arena frame + inner line + yellow corner brackets.
      grid.lineStyle(Math.max(4, Math.round(8 * this.scale.width / 1280)), col(t.accent2), 0.22);
      grid.strokeRect(4, 4, width - 8, height - 8);
      grid.lineStyle(Math.max(2, Math.round(4 * this.scale.width / 1280)), col(t.accent2), 0.95);
      grid.strokeRect(4, 4, width - 8, height - 8);
      grid.lineStyle(1, 0xffb4ff, 0.85);
      grid.strokeRect(8, 8, width - 16, height - 16);
      grid.lineStyle(Math.max(2, 3 * (this.scale.width / 1280)), col(t.accent3), 0.5);
      const c = 18;
      const d = 40;
      grid.lineBetween(c, c, d, c);
      grid.lineBetween(c, c, c, d);
      grid.lineBetween(width - c, c, width - d, c);
      grid.lineBetween(width - c, c, width - c, d);
      grid.lineBetween(c, height - c, d, height - c);
      grid.lineBetween(c, height - c, c, height - d);
      grid.lineBetween(width - c, height - c, width - d, height - c);
      grid.lineBetween(width - c, height - c, width - c, height - d);
    } else if (t.gridStyle === "hex") {
      grid.lineStyle(1, col(t.grid), t.gridAlpha);
      const R = 34;
      const hx = R * 1.5;
      const hy = R * Math.sqrt(3);
      for (let c = -1; c < width / hx + 2; c++) {
        for (let r = -1; r < height / hy + 2; r++) {
          const cx = c * hx;
          const cy = r * hy + (c % 2 ? hy / 2 : 0);
          grid.beginPath();
          for (let i = 0; i < 6; i++) {
            const a = (i * Math.PI) / 3;
            const px = cx + Math.cos(a) * R * 0.94;
            const py = cy + Math.sin(a) * R * 0.94;
            if (i === 0) grid.moveTo(px, py);
            else grid.lineTo(px, py);
          }
          grid.closePath();
          grid.strokePath();
        }
      }
      // Thin cyan frame with corner brackets.
      grid.lineStyle(1, col(t.accent), 0.35);
      grid.strokeRect(4, 4, width - 8, height - 8);
      grid.lineStyle(2, col(t.accent), 0.8);
      const b = 22;
      grid.lineBetween(4, 4 + b, 4, 4);
      grid.lineBetween(4, 4, 4 + b, 4);
      grid.lineBetween(width - 4 - b, 4, width - 4, 4);
      grid.lineBetween(width - 4, 4, width - 4, 4 + b);
      grid.lineBetween(4, height - 4 - b, 4, height - 4);
      grid.lineBetween(4, height - 4, 4 + b, height - 4);
      grid.lineBetween(width - 4 - b, height - 4, width - 4, height - 4);
      grid.lineBetween(width - 4, height - 4 - b, width - 4, height - 4);
    } else {
      grid.fillStyle(col(t.grid), t.gridAlpha * 0.45);
      for (let y = 0; y <= height; y += 40) {
        for (let x = 0; x <= width; x += 40) {
          grid.fillCircle(x, y, 2.4);
        }
      }
      grid.lineStyle(2, col(t.grid), t.gridAlpha * 0.55);
      for (let x = 0; x <= width; x += 80) grid.lineBetween(x, 0, x, height);
      for (let y = 0; y <= height; y += 80) grid.lineBetween(0, y, width, y);
      // Dashed yellow arena border.
      const dash = 18;
      const gap = 12;
      const yw = Math.max(3, Math.round(4 * this.scale.width / 1280));
      grid.fillStyle(col(t.accent), 0.95);
      for (let x = 0; x < width; x += dash + gap) {
        grid.fillRect(x, 3, Math.min(dash, width - x), yw);
        grid.fillRect(x, height - 3 - yw, Math.min(dash, width - x), yw);
      }
      for (let y = 0; y < height; y += dash + gap) {
        grid.fillRect(3, y, yw, Math.min(dash, height - y));
        grid.fillRect(width - 3 - yw, y, yw, Math.min(dash, height - y));
      }
    }
  }

  /**
   * Adds a quick fading cyan circle behind a newly spawned projectile so
   * the trail reads as motion without spawning a real particle system.
   * Cheap: one circle + one tween per shot, auto-destroyed on completion.
   */
  public static spawnProjectileTrail(
    scene: Phaser.Scene,
    proj: Phaser.Physics.Arcade.Image,
  ): void {
    const trail = scene.add.circle(proj.x, proj.y, 4, col(theme().projPulse), 0.5);
    scene.tweens.add({
      targets: trail,
      alpha: 0,
      scale: 2,
      duration: 180,
      onComplete: () => {
        if (trail.active) {
          trail.destroy();
        }
      },
    });
  }

  private generatePlayerTexture(): void {
    const t = theme();
    const key = texKey("player");
    if (this.textures.exists(key)) return;
    const g = this.make.graphics({ x: 0, y: 0 }, false);
    const ink = col(t.border);

    if (t.spriteStyle === "noir") {
      const kite = [
        new Phaser.Math.Vector2(23, 12),
        new Phaser.Math.Vector2(11, 4),
        new Phaser.Math.Vector2(3, 12),
        new Phaser.Math.Vector2(11, 20),
      ];
      g.fillStyle(col(t.player), 1);
      g.fillPoints(kite, true);
      g.lineStyle(1.5, col(t.playerCore), 1);
      g.strokePoints(kite, true);
      g.fillStyle(col(t.bg), 1);
      g.fillCircle(12, 12, 2.6);
      g.lineStyle(1, col(t.accent), 1);
      g.strokeCircle(12, 12, 2.6);
      g.fillStyle(col(t.accent2), 1);
      g.fillCircle(8, 8, 1.2);
      g.fillCircle(8, 16, 1.2);
    } else if (t.spriteStyle === "comic") {
      const hull = [
        new Phaser.Math.Vector2(22, 12),
        new Phaser.Math.Vector2(10, 4),
        new Phaser.Math.Vector2(4, 6),
        new Phaser.Math.Vector2(7, 12),
        new Phaser.Math.Vector2(4, 18),
        new Phaser.Math.Vector2(10, 20),
      ];
      g.fillStyle(ink, 1);
      g.fillPoints(
        hull.map((v) => new Phaser.Math.Vector2(v.x + 0.6, v.y + 0.6)),
        true,
      );
      g.fillStyle(col(t.player), 1);
      g.fillPoints(hull, true);
      g.lineStyle(2, ink, 1);
      g.strokePoints(hull, true);
      g.fillStyle(ink, 1);
      g.fillCircle(9.5, 12, 2.6);
      g.fillStyle(col(t.accent), 1);
      g.fillCircle(9.5, 12, 1.1);
    } else {
      // Synthwave chevron ship with cockpit and magenta wing accents.
      const hull = [
        new Phaser.Math.Vector2(22, 12),
        new Phaser.Math.Vector2(10, 4),
        new Phaser.Math.Vector2(4, 6),
        new Phaser.Math.Vector2(7, 12),
        new Phaser.Math.Vector2(4, 18),
        new Phaser.Math.Vector2(10, 20),
      ];
      g.fillStyle(col(t.player), 1);
      g.fillPoints(hull, true);
      g.lineStyle(1.2, col(t.playerCore), 0.95);
      g.strokePoints(hull, true);
      g.fillStyle(col(t.playerCore), 1);
      g.fillTriangle(20, 12, 12, 7, 12, 17);
      g.fillStyle(col(t.bg), 1);
      g.fillCircle(10, 12, 2.7);
      g.lineStyle(1.2, col(t.accent), 1);
      g.strokeCircle(10, 12, 2.7);
      g.fillStyle(col(t.accent2), 1);
      g.fillTriangle(5, 5, 10, 8, 7, 9);
      g.fillTriangle(5, 19, 10, 16, 7, 15);
    }
    g.generateTexture(key, 24, 24);
    g.destroy();
  }

  private generateEnemyTextures(): void {
    const t = theme();
    const comic = t.spriteStyle === "comic";
    const ink = 0x0b0518;

    // Chaser — dart pointing right. White silhouette so Enemy can tint it.
    if (!this.textures.exists(texKey("enemy-chaser"))) {
      const chaser = this.make.graphics({ x: 0, y: 0 }, false);
      if (comic) {
        chaser.fillStyle(ink, 1);
        chaser.fillTriangle(20, 10, 0, 0, 0, 20);
      }
      chaser.fillStyle(0xffffff, 1);
      chaser.fillTriangle(19, 10, 2, 2, 2, 18);
      chaser.fillStyle(0xdddddd, 1);
      chaser.fillTriangle(12, 10, 5, 5, 5, 15);
      if (comic) {
        chaser.fillStyle(0xdddddd, 1);
        chaser.fillCircle(8, 7, 1.6);
        chaser.fillCircle(8, 13, 1.6);
      }
      chaser.generateTexture(
        texKey("enemy-chaser"),
        ENEMY.CHASER.textureSize,
        ENEMY.CHASER.textureSize,
      );
      chaser.destroy();
    }

    // Shooter — diamond with a short barrel marking its facing.
    if (!this.textures.exists(texKey("enemy-shooter"))) {
      const shooter = this.make.graphics({ x: 0, y: 0 }, false);
      const diamond = [
        new Phaser.Math.Vector2(10, 1),
        new Phaser.Math.Vector2(19, 10),
        new Phaser.Math.Vector2(10, 19),
        new Phaser.Math.Vector2(1, 10),
      ];
      if (comic) {
        shooter.fillStyle(ink, 1);
        shooter.fillPoints(
          [
            new Phaser.Math.Vector2(10, 0),
            new Phaser.Math.Vector2(20, 10),
            new Phaser.Math.Vector2(10, 20),
            new Phaser.Math.Vector2(0, 10),
          ],
          true,
        );
      }
      shooter.fillStyle(0xffffff, 1);
      shooter.fillPoints(diamond, true);
      shooter.fillStyle(0xdddddd, 1);
      shooter.fillRect(13, 9, 5, 2);
      if (comic) {
        shooter.fillStyle(ink, 1);
        shooter.fillCircle(9, 10, 2.4);
      }
      shooter.generateTexture(
        texKey("enemy-shooter"),
        ENEMY.SHOOTER.textureSize,
        ENEMY.SHOOTER.textureSize,
      );
      shooter.destroy();
    }

    // Tank — hexagon with a heavier front notch.
    if (!this.textures.exists(texKey("enemy-tank"))) {
      const tank = this.make.graphics({ x: 0, y: 0 }, false);
      const cx = 16;
      const cy = 16;
      const radius = comic ? 12 : 14;
      const points = Array.from({ length: 6 }, (_, i) => {
        const angle = (Math.PI * 2 * i) / 6;
        return new Phaser.Math.Vector2(
          cx + Math.cos(angle) * radius,
          cy + Math.sin(angle) * radius,
        );
      });
      if (comic) {
        tank.fillStyle(ink, 1);
        tank.fillCircle(16, 16, 15.5);
      }
      tank.fillStyle(0xffffff, 1);
      tank.fillPoints(points, true);
      tank.fillStyle(0xcccccc, 1);
      tank.fillRect(22, 13, 6, 6);
      if (comic) {
        tank.fillStyle(ink, 1);
        tank.fillCircle(16, 16, 4.5);
      }
      tank.generateTexture(
        texKey("enemy-tank"),
        ENEMY.TANK.textureSize,
        ENEMY.TANK.textureSize,
      );
      tank.destroy();
    }
  }

  private generateProjectileTextures(): void {
    const t = theme();
    const ink = col(t.border);
    const comic = t.spriteStyle === "comic";
    const bullet = (name: string, size: number, color: string, radius: number): void => {
      const key = texKey(name);
      if (this.textures.exists(key)) return;
      const g = this.make.graphics({ x: 0, y: 0 }, false);
      if (comic) {
        g.fillStyle(ink, 1);
        g.fillCircle(size / 2, size / 2, radius + 1.5);
      }
      g.fillStyle(col(color), 1);
      g.fillCircle(size / 2, size / 2, radius);
      if (!comic) {
        g.fillStyle(col(t.playerCore), 1);
        g.fillCircle(size / 2, size / 2, Math.max(1, radius * 0.45));
      }
      g.generateTexture(key, size, size);
      g.destroy();
    };

    bullet("projectile-plasma", 12, t.projPlasma, 5);
    bullet("projectile-grenade", 16, t.projGrenade, 7);
    bullet("projectile-pulse", 8, t.projPulse, 3);
    bullet("projectile-fire", 16, t.projFire, 7);
  }

  /**
   * Repaints the live, paused scene with the active theme without restarting
   * the run: regenerates themed textures, swaps them on every live sprite,
   * updates arena floor/pillars/glows and rebuilds the HUD.
   */
  private applyThemeLive(): void {
    const t = theme();
    this.cameras.main.setBackgroundColor(col(t.bg));
    this.generatePlayerTexture();
    this.generateEnemyTextures();
    this.generateProjectileTextures();

    this.player.setTexture(texKey("player"));
    this.playerGlow?.setFillStyle(col(t.playerGlow), 0.16);

    const enemyColorFor = (key: string): string => {
      if (key.includes("chaser")) return t.chaser;
      if (key.includes("shooter")) return t.shooter;
      return t.tank;
    };
    for (const child of this.enemies.getChildren() as Enemy[]) {
      const key = child.texture.key;
      if (key.includes("chaser")) child.setTexture(texKey("enemy-chaser"));
      else if (key.includes("shooter")) child.setTexture(texKey("enemy-shooter"));
      else if (key.includes("tank")) child.setTexture(texKey("enemy-tank"));
      const c = col(enemyColorFor(key));
      child.tintColor = c;
      child.setTintMode(Phaser.TintModes.MULTIPLY);
      child.setTint(c);
      child.glow?.setFillStyle(c, 0.18);
    }

    for (const proj of this.projectiles.getChildren() as Phaser.Physics.Arcade.Image[]) {
      const key = proj.texture?.key ?? "";
      if (key.includes("projectile-plasma")) proj.setTexture(texKey("projectile-plasma"));
      else if (key.includes("projectile-grenade")) proj.setTexture(texKey("projectile-grenade"));
      else if (key.includes("projectile-pulse")) proj.setTexture(texKey("projectile-pulse"));
      else if (key.includes("projectile-fire")) proj.setTexture(texKey("projectile-fire"));
    }

    const wallKey = texKey("wall");
    const pillarKey = texKey("pillar");
    this.obstacles?.getChildren().forEach((child) => {
      const img = child as Phaser.GameObjects.Image;
      const key = img.texture?.key ?? "";
      if (key.includes("wall")) img.setTexture(wallKey);
      else if (key.includes("pillar")) img.setTexture(pillarKey);
    });

    const glowColor = col(t.id === "comic" ? t.accent2 : t.grid);
    for (const obj of this.children.list) {
      if (obj.getData?.("themeGlow")) {
        (obj as Phaser.GameObjects.Arc).setFillStyle(glowColor, 0.06);
      }
    }

    this.drawBackgroundGrid();

    // Rebuild the HUD with the new palette and re-bind its callbacks.
    this.hud?.destroy();
    this.hud = new HUD(this, {
      onWeaponSlot: (index) => {
        if (index !== this.player.activeWeaponIndex) {
          this.player.switchWeapon();
        }
      },
      onPauseRequested: () => this.togglePause(),
      getHostiles: () =>
        (this.enemies.getChildren() as Enemy[]).filter((e) => e.active).length,
    });
    this.hud.coins = this.runCoins;
    this.refreshScreenFx();

    if (this.pauseText) {
      this.pauseText.setFontFamily(font("title"));
      this.pauseText.setColor(t.accent);
    }
  }

  private onProjectileHitEnemy(
    _projectile: unknown,
    enemy: unknown,
  ): void {
    const e = enemy as Enemy;
    if (!e.isAlive) {
      return;
    }
    const proj = _projectile as Phaser.Physics.Arcade.Image;

    // Grenades explode on direct contact (overrides the fuse timer).
    const kind = proj.getData("kind") as string | undefined;
    if (kind === "grenade") {
      GrenadeLauncher.explode(this, proj);
      return;
    }

    const damage = (proj.getData("damage") as number | undefined) ?? 0;
    e.takeDamage(damage);
    EventBus.emit(SPECTACLE_HIT, { x: proj.x, y: proj.y, enemy: e });

    const piercing = this.data.get("piercing-shots-active") === true;
    const bouncing = this.player.bouncingShots === true;

    if (proj.active) {
      if (bouncing) {
        // Bounce: bump the projectile's expiry by re-arming origin so range
        // culling doesn't immediately kill it, and flip a "bounced" flag so
        // it dies at the second hit.
        if (proj.getData("bounced") === true) {
          proj.disableBody(true, false);
          proj.setActive(false);
          proj.setVisible(false);
          proj.destroy();
        } else {
          proj.setData("bounced", true);
          proj.setData("originX", proj.x);
          proj.setData("originY", proj.y);
        }
      } else if (!piercing) {
        proj.disableBody(true, false);
        proj.setActive(false);
        proj.setVisible(false);
        proj.destroy();
      }
      // Piercing: leave the projectile alone so it can hit the next enemy.
    }
  }

  /**
   * Listens to the scene-level `enemy-killed` event so every enemy subtype
   * counts. Drives wave progress, level-up progress, loot drops, and the
   * optional explosion-on-kill chain reaction.
   */
  private onEnemyKilled(payload: {
    x: number;
    y: number;
    enemy: Enemy;
  }): void {
    const { x, y, enemy } = payload;

    this.combatVfx.enemyDeath(enemy);
    if (enemy instanceof TankEnemy) {
      this.shakeScreen(CAMERA.TANK_DEATH_SHAKE_MS, CAMERA.TANK_DEATH_SHAKE_INTENSITY);
    }

    this.totalKills += 1;
    this.waveManager.onEnemyKilled(x, y);
    this.levelUpManager.onEnemyKilled();

    this.dropLoot(x, y, enemy);
    this.maybeExplode(x, y);
  }

  private onEnemyDamaged(payload: { enemy: Enemy }): void {
    this.combatVfx.enemyHit(payload.enemy);
  }

  private onPlayerDamaged(): void {
    this.shakeScreen(CAMERA.PLAYER_HURT_SHAKE_MS, CAMERA.PLAYER_HURT_SHAKE_INTENSITY);
  }

  private onWeaponFired(angle: number): void {
    this.combatVfx.muzzle(this.player, angle);
  }

  private shakeScreen(durationMs: number, intensity: number): void {
    if (!loadSettings().screenShake) {
      return;
    }
    this.cameraShakeUntilMs = this.time.now + durationMs;
    this.cameras.main.shake(durationMs, intensity);
  }

  private dropLoot(x: number, y: number, enemy: Enemy): void {
    const loot = enemy.dropLoot();

    // Track coins earned this run; they're committed to MetaProgress when the
    // player dies (see onPlayerDied).
    if (loot.coins > 0) {
      this.runCoins += loot.coins;

      // Brief floating visual so the player can see they picked something up.
      const coin = this.add.circle(x, y, 4, col(theme().coinDrop));
      this.tweens.add({
        targets: coin,
        y: y - 20,
        alpha: 0,
        duration: 600,
        onComplete: () => {
          if (coin.active) {
            coin.destroy();
          }
        },
      });
    }

    if (Math.random() < loot.healChance && this.player.hp < this.player.maxHp) {
      this.player.hp = Math.min(this.player.maxHp, this.player.hp + 10);
    }
  }

  private onPlayerDied(): void {
    // Persist coins earned this run before leaving the scene.
    if (this.runCoins > 0) {
      MetaProgress.addCoins(this.runCoins);
    }
    MetaProgress.recordRun(
      this.waveManager.waveNumber,
      Math.max(0, Math.round((this.time.now - this.runStartedAt) / 1000)),
    );

    // Let the battle music keep playing in the background on the game-over
    // screen — detach instead of destroying it. MenuScene's cross-fade will
    // fade it out when the player returns to the menu.
    this.audio?.detach();

    const weaponIds: [string, string] = [
      this.selectedWeaponIds[0] ?? "PlasmaGun",
      this.selectedWeaponIds[1] ?? "PulseRifle",
    ];
    this.scene.start("GameOverScene", {
      runCoins: this.runCoins,
      waveReached: this.waveManager.waveNumber,
      levelReached: this.levelUpManager.level,
      weaponIds,
      timeSec: Math.max(0, Math.round((this.time.now - this.runStartedAt) / 1000)),
      kills: this.totalKills,
    });
  }

  private maybeExplode(x: number, y: number): void {
    if (this.data.get("explosion-on-kill-active") !== true) {
      return;
    }
    const RADIUS = 40;
    const DAMAGE = 10;
    const fx = this.add.circle(x, y, RADIUS, col(theme().explosion), 0.6);
    fx.setStrokeStyle(2, col(theme().explosionRing), 1);
    this.tweens.add({
      targets: fx,
      radius: RADIUS * 1.2,
      alpha: 0,
      duration: 250,
      onComplete: () => {
        if (fx.active) {
          fx.destroy();
        }
      },
    });

    const children = this.enemies.getChildren() as Enemy[];
    for (const enemy of children) {
      if (!enemy.isAlive) {
        continue;
      }
      const dx = enemy.x - x;
      const dy = enemy.y - y;
      if (dx * dx + dy * dy <= RADIUS * RADIUS) {
        enemy.takeDamage(DAMAGE);
      }
    }
  }

  private togglePause(): void {
    if (this.isPaused) {
      this.isPaused = false;
      this.time.paused = false;
      this.anims.paused = false;
      this.physics.world.isPaused = false;
      if (this.pauseOverlay) {
        this.pauseOverlay.destroy(true);
        this.pauseOverlay = null;
      }
      for (const action of this.pauseActions) {
        action.destroy();
      }
      this.pauseActions = [];
      if (this.settingsPanel) {
        this.settingsPanel.hide();
      }
    } else {
      this.isPaused = true;
      this.fireButton?.reset();
      this.moveJoystick?.reset();
      this.aimJoystick?.reset();
      this.time.paused = true;
      this.anims.paused = true;
      this.physics.world.isPaused = true;

      // Build a container so the PAUSED text and the SettingsPanel share
      // one depth and one scroll factor. Container sits above the HUD.
      const overlay = this.add.container(0, 0);
      overlay.setDepth(2000);
      overlay.setScrollFactor(0);

      const { width, height } = this.scale;

      const th = theme();
      // Semi-transparent backdrop to dim the scene while paused.
      const backdrop = this.add.rectangle(
        width / 2,
        height / 2,
        width,
        height,
        col(th.bg),
        0.72,
      );
      backdrop.setScrollFactor(0);
      overlay.add(backdrop);

      const pauseText = this.add
        .text(
          width / 2,
          height / 2 - Math.round(235 * (width / 1280)),
          "PAUSED\nESC or Resume to continue",
          {
            fontFamily: font("title"),
            fontSize: PAUSE.TEXT_FONT_SIZE,
            color: th.accent,
            align: "center",
          },
        )
        .setOrigin(0.5)
        .setScrollFactor(0);
      overlay.add(pauseText);
      this.pauseText = pauseText;

      // Touch equivalent of ESC, clear of the centered settings panel.
      const resumeY = height - PAUSE.RESUME_BOTTOM_MARGIN;
      const resumeBg = this.add
        .rectangle(
          width / 2,
          resumeY,
          PAUSE.RESUME_W,
          PAUSE.RESUME_H,
          col(th.surface),
          0.95,
        )
        .setStrokeStyle(2, col(th.border), 1)
        .setScrollFactor(0)
        .setDepth(PAUSE.DEPTH + 350)
        .setInteractive({ useHandCursor: true });
      const resumeText = this.add
        .text(width / 2, resumeY, "Resume", {
          fontFamily: font("ui"),
          fontSize: "18px",
          color: th.accent,
        })
        .setOrigin(0.5)
        .setScrollFactor(0)
        .setDepth(PAUSE.DEPTH + 351);
      resumeBg.on("pointerdown", () => {
        this.togglePause();
      });
      this.pauseActions.push(resumeBg, resumeText);

      this.pauseOverlay = overlay;

      // Mount the settings panel — it lives inside the pause overlay's
      // visual hierarchy so it shares the depth/scale. ESC closes both.
      this.showSettingsPanel();
    }
  }

  /**
   * Lazily builds and shows the settings panel. After a theme switch the
   * panel is rebuilt with the new theme and re-opened, while the paused scene
   * behind it is repainted live.
   */
  private showSettingsPanel(): void {
    if (!this.settingsPanel) {
      this.settingsPanel = new SettingsPanel(this, this.audio, {
        onThemeChange: () => {
          this.applyThemeLive();
          this.settingsPanel = null;
          this.showSettingsPanel();
        },
      });
    }
    this.settingsPanel.show();
  }

  update(time: number, delta: number): void {
    if (this.isPaused) {
      return;
    }

    this.cursors = {
      up: this.keyW.isDown,
      down: this.keyS.isDown,
      left: this.keyA.isDown,
      right: this.keyD.isDown,
    };

    const moveVec = this.moveJoystick?.getDirection();
    const aimVec = this.aimJoystick?.getDirection() ?? null;

    this.player.update(
      time,
      delta,
      this.cursors,
      this.input.activePointer,
      aimVec,
      moveVec,
      this.hasTouchInput,
    );

    // Keep the player glow anchored to the player (the tween handles alpha
    // and scale, we only need to follow position).
    if (this.playerGlow && this.player.isAlive) {
      this.playerGlow.setPosition(this.player.x, this.player.y);
    }

    // Drive every enemy in the group toward the player and follow their glow
    const children = this.enemies.getChildren() as Enemy[];
    for (const enemy of children) {
      enemy.update(time, delta, this.player.x, this.player.y);
      const glow = enemy.glow as Phaser.GameObjects.Arc | null;
      if (glow) {
        if (enemy.isAlive) {
          glow.setPosition(enemy.x, enemy.y);
        } else if (glow.active) {
          glow.destroy();
          enemy.glow = null;
        }
      }
    }

    // Clear the ElectricBeam graphics from the previous frame so the beam
    // doesn't leave a permanent line when not firing.
    const beamGfx = this.data.get("electricBeamGraphics") as Phaser.GameObjects.Graphics | undefined;
    if (beamGfx) {
      beamGfx.clear();
    }

    // Touch devices fire only through the dedicated button; desktop holds
    // the gameplay pointer. Weapon cooldowns remain the rate limiter.
    if (this.fireButton?.isHeld()) {
      this.player.tryFire(time);
    } else if (!this.hasTouchInput && this.input.activePointer.isDown) {
      this.player.tryFire(time);
    }

    // Cull projectiles that have flown past their weapon's range.
    this.cullOutOfRangeProjectiles();

    this.waveManager.update(time, delta);
    this.levelUpManager.update(time);

    // Emit spectacle:action on every frame the player is firing
    if (this.input.activePointer.isDown) {
      EventBus.emit(SPECTACLE_ACTION, { x: this.player.x, y: this.player.y });
    }

    // HUD last — it reads the latest state from the systems.
    this.hud.coins = this.runCoins;
    this.hud.update(this.player, this.waveManager, this.levelUpManager, time);
  }

  private cullOutOfRangeProjectiles(): void {
    const children = this.projectiles.getChildren() as Phaser.Physics.Arcade.Image[];
    for (const proj of children) {
      if (!proj.active) {
        continue;
      }
      const originX = proj.getData("originX") as number | undefined;
      const originY = proj.getData("originY") as number | undefined;
      const range = proj.getData("range") as number | undefined;
      if (originX === undefined || originY === undefined || range === undefined) {
        continue;
      }
      const dx = proj.x - originX;
      const dy = proj.y - originY;
      if (dx * dx + dy * dy > range * range) {
        const kind = proj.getData("kind") as string | undefined;
        if (kind === "fire") {
          // Land the fire zone at the projectile's current position
          Flamethrower.spawnFireZone(this, proj.x, proj.y);
        }
        proj.disableBody(true, false);
        proj.setActive(false);
        proj.setVisible(false);
        proj.destroy();
      }
    }
  }
}
