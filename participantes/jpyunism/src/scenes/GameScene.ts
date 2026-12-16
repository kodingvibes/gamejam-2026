import Phaser from "phaser";
import { Player, type MovementKeys, type PlayerDamageOutcome } from "../entities/Player";
import { Enemy } from "../entities/Enemy";
import { ShooterEnemy } from "../entities/ShooterEnemy";
import { ChaserEnemy } from "../entities/ChaserEnemy";
import { TankEnemy } from "../entities/TankEnemy";
import { Weapon, type WeaponId } from "../weapons/Weapon";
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
import {
  CAMERA,
  DRIFT,
  ELEMENTAL,
  ENEMY,
  EVOLUTION,
  FX,
  GAME,
  INPUT,
  LEVEL_UP,
  MAP,
  PAUSE,
  PICKUP,
  REBOUND,
} from "../core/Constants";
import { shouldAutoFire, type Vec2 } from "../core/InputVector";
import { playCombatCue } from "../audio/WeaponSfx";
import {
  getWeaponElementalRole,
  selectArcChainTargets,
} from "../systems/ElementalStatus";
import { ArenaLootManager } from "../systems/ArenaLootManager";
import { computeCollectedCredits } from "../systems/ArenaLoot";
import { ComboTracker } from "../systems/ComboTracker";
import type { OverdriveId } from "../systems/RunBuildCatalog";
import type { EliteKind } from "../entities/EliteModifier";
import type { Aabb } from "../systems/LineOfSight";
import type { ThreatFootprint } from "../systems/DriftDash";
import {
  computeVelocityToward,
  findSmartRicochetTarget,
  reflectOffAabb,
  registerProjectileHit,
} from "../systems/ProjectileBounce";
import { VirtualJoystick } from "../systems/VirtualJoystick";
import { DriftButton } from "../systems/DriftButton";
import { getHUDLayout } from "../ui/HUDLayout";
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
  private combustionCount = 0;
  private arcChainCount = 0;
  private arenaLoot!: ArenaLootManager;
  private readonly combo: ComboTracker = new ComboTracker();
  private phaseWakeNodes: Array<{
    x: number;
    y: number;
    expiresAtMs: number;
    nextTickAtMs: number;
    gfx: Phaser.GameObjects.Arc;
  }> = [];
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
  /** Touch DRIFT button for mobile. */
  private driftButton: DriftButton | null = null;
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
  private hitStopUntilMs: number = -Infinity;
  private nextHitStopReadyAtMs: number = -Infinity;
  private lookAheadOffsetX: number = 0;
  private lookAheadOffsetY: number = 0;

  /** Track keyboard & mouse-wheel handlers for cleanup in shutdown(). */
  private keydownQHandler!: (event: KeyboardEvent) => void;
  private keydownOneHandler!: (event: KeyboardEvent) => void;
  private keydownTwoHandler!: (event: KeyboardEvent) => void;
  private keydownSpaceHandler!: (event: KeyboardEvent) => void;
  private keydownShiftHandler!: (event: KeyboardEvent) => void;
  private keydownEscHandler!: (event: KeyboardEvent) => void;
  private wheelWeaponHandler!: (
    pointer: Phaser.Input.Pointer,
    gameObjects: Phaser.GameObjects.GameObject[],
    deltaX: number,
    deltaY: number,
  ) => void;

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
    this.runCoins = 0;
    this.totalKills = 0;
    this.combustionCount = 0;
    this.arcChainCount = 0;
    this.hitStopUntilMs = -Infinity;
    this.nextHitStopReadyAtMs = -Infinity;
    this.lookAheadOffsetX = 0;
    this.lookAheadOffsetY = 0;
    this.combo.reset();
    this.phaseWakeNodes = [];
    this.data.set("activeFireZones", 0);
    this.data.set("triple-shot-active", false);
    this.data.set(
      "resolveDetonatorHit",
      (
        enemy: Enemy,
        damage: number,
        knockback: number,
        impactAngle: number,
        heavyMultiplier?: number,
        novaPulse?: boolean,
      ) =>
        this.resolveDetonatorImpact(
          enemy,
          damage,
          knockback,
          impactAngle,
          heavyMultiplier,
          novaPulse,
        ),
    );

    // Generate textures before creating any sprite that needs them
    this.generatePlayerTexture();
    this.generateEnemyTextures();
    this.generateProjectileTextures();

    // Map (border walls + pillars) — must exist before we spawn anything
    // that needs to collide with it.
    this.obstacles = MapGenerator.generate(this, this.arenaWidth, this.arenaHeight);
    this.refreshObstacleAabbs();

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

    // Player-enemy contact damage (i-frames, Drift Dash and Aegis barrier handled inside Player.takeDamage)
    this.physics.add.overlap(this.player, this.enemies, (_player, enemy) => {
      const p = _player as Player;
      const e = enemy as Enemy;
      if (!p.isAlive || !e.isAlive) return;
      p.takeDamage(e.damage, this.time.now);
    });

    // Enemy projectile-on-player collision (i-frames / Drift Dash pass through safely)
    this.physics.add.overlap(this.player, this.enemyProjectiles, (_player, proj) => {
      const p = _player as Player;
      if (!p.isAlive) return;
      const now = this.time.now;
      if (now < p.invulnerableUntil || p.driftDash.isInvulnerable(now)) {
        return;
      }
      p.takeDamage(ENEMY.SHOOTER_PROJECTILE_DAMAGE, now);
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

    // Static world collision: player & enemies collide; projectiles overlap so
    // bounce resolution can read pre-impact velocity before separating.
    this.registerObstacleInteractions();

    // Listen for enemy deaths so we can drive wave/level progress and drop
    // loot. We attach a listener to the scene so it fires regardless of
    // which enemy subtype emits the event.
    this.events.on("enemy-killed", this.onEnemyKilled, this);

    // Bounded cosmetic feedback. VFX only read state; they never change combat.
    this.combatVfx = new CombatVfx(this);
    this.events.on("enemy-damaged", this.onEnemyDamaged, this);
    this.player.on("player-damaged", this.onPlayerDamaged, this);
    this.player.on("weapon-fired", this.onWeaponFired, this);
    this.player.on("player-drift-trail", this.onPlayerDriftTrail, this);
    this.player.on("player-hot-swap", this.onPlayerHotSwap, this);
    this.player.on("player-drifted", this.onPlayerDrifted, this);
    this.events.on("overdrive-pulse-magnet", this.onOverdrivePulseMagnet, this);

    this.arenaLoot = new ArenaLootManager(this);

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
      if (this.isPaused || this.levelUpManager.isChoosing) return;
      this.player.switchWeapon();
    };
    this.input.keyboard!.on("keydown-Q", this.keydownQHandler);

    this.keydownOneHandler = (): void => {
      if (this.isPaused || this.levelUpManager.isChoosing) return;
      this.player.selectWeapon(0);
    };
    this.input.keyboard!.on("keydown-ONE", this.keydownOneHandler);

    this.keydownTwoHandler = (): void => {
      if (this.isPaused || this.levelUpManager.isChoosing) return;
      this.player.selectWeapon(1);
    };
    this.input.keyboard!.on("keydown-TWO", this.keydownTwoHandler);

    this.wheelWeaponHandler = (
      _pointer: Phaser.Input.Pointer,
      _gameObjects: Phaser.GameObjects.GameObject[],
      _deltaX: number,
      deltaY: number,
    ): void => {
      if (this.isPaused || this.levelUpManager.isChoosing || deltaY === 0) return;
      this.player.switchWeapon();
    };
    this.input.on("wheel", this.wheelWeaponHandler);

    this.keydownSpaceHandler = (): void => {
      if (this.isPaused || this.levelUpManager.isChoosing) return;
      this.player.tryDriftDash(this.time.now);
    };
    this.input.keyboard!.on("keydown-SPACE", this.keydownSpaceHandler);

    this.keydownShiftHandler = (): void => {
      if (this.isPaused || this.levelUpManager.isChoosing) return;
      this.player.tryDriftDash(this.time.now);
    };
    this.input.keyboard!.on("keydown-SHIFT", this.keydownShiftHandler);

    this.keydownEscHandler = (): void => {
      this.togglePause();
    };
    this.input.keyboard!.on("keydown-ESC", this.keydownEscHandler);

    // Mobile controls (twin-stick auto-fire + isolated DRIFT button)
    this.driftButton = new DriftButton(
      this,
      width - INPUT.DRIFT_BUTTON_OFFSET_X,
      height - INPUT.DRIFT_BUTTON_OFFSET_Y,
      INPUT.DRIFT_BUTTON_RADIUS,
    );
    const excludeUi = (x: number, y: number): boolean => this.isTouchUiPoint(x, y);
    this.moveJoystick = new VirtualJoystick(
      this,
      INPUT.JOYSTICK_OFFSET_X,
      height - INPUT.JOYSTICK_OFFSET_Y,
      INPUT.JOYSTICK_RADIUS,
      { side: "left", isExcludedPoint: excludeUi },
    );
    this.aimJoystick = new VirtualJoystick(
      this,
      width - INPUT.JOYSTICK_OFFSET_X,
      height - INPUT.JOYSTICK_OFFSET_Y,
      INPUT.JOYSTICK_RADIUS,
      { side: "right", isExcludedPoint: excludeUi },
    );
    this.mobileBootstrap = new MobileBootstrap(this);
    this.rotateOverlay = new RotateOverlay(this);

    // HUD (replaces the old debug text labels). Both touch actions route
    // through the same handlers as the keyboard controls.
    this.hud = new HUD(this, {
      onWeaponSlot: (index) => {
        if (this.isPaused || this.levelUpManager.isChoosing) return;
        this.player.selectWeapon(index);
      },
      onPauseRequested: () => this.togglePause(),
      getHostiles: () =>
        (this.enemies.getChildren() as Enemy[]).filter((e) => e.active).length,
    });
    this.hud.coins = this.runCoins;
    this.hud.update(
      this.player,
      this.waveManager,
      this.levelUpManager,
      this.time.now,
      this.combo.getState(this.time.now),
    );
    this.refreshScreenFx();
    this.driftButton?.applyTheme();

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
    this.moveJoystick?.setPosition(
      INPUT.JOYSTICK_OFFSET_X,
      h - INPUT.JOYSTICK_OFFSET_Y,
    );
    this.aimJoystick?.setPosition(
      w - INPUT.JOYSTICK_OFFSET_X,
      h - INPUT.JOYSTICK_OFFSET_Y,
    );
    this.driftButton?.setPosition(
      w - INPUT.DRIFT_BUTTON_OFFSET_X,
      h - INPUT.DRIFT_BUTTON_OFFSET_Y,
    );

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

    // Rebuild walls + pillars and rewire colliders & projectile overlaps.
    for (const c of this.obstacleColliders) {
      c.destroy();
    }
    this.obstacleColliders = [];
    this.obstacles?.destroy(true);
    this.obstacles = MapGenerator.generate(this, this.arenaWidth, this.arenaHeight);
    this.refreshObstacleAabbs();
    this.registerObstacleInteractions();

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
      eliteCount: (this.enemies.getChildren() as Enemy[]).filter(
        (enemy) => enemy.isAlive && enemy.isElite,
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
      activeFireZones: (this.data.get("activeFireZones") as number | undefined) ?? 0,
      totalKills: this.totalKills,
      driftDash: {
        active: this.player.driftDash.isActive(this.time.now),
        invulnerable: this.player.driftDash.isInvulnerable(this.time.now),
        cooldownRemainingMs: this.player.driftDash.getCooldownRemainingMs(this.time.now),
        totalActivations: this.player.driftDash.totalActivations,
        nearMissCount: this.player.driftDash.nearMissCount,
      },
      hotSwap: {
        ready: this.player.hotSwap.isReady(this.time.now),
        buffActive: this.player.hotSwap.isBuffActive(this.time.now),
        cooldownRemainingMs: this.player.hotSwap.getCooldownRemainingMs(this.time.now),
        totalActivations: this.player.hotSwap.totalActivations,
      },
      combustionCount: this.combustionCount,
      arcChainCount: this.arcChainCount,
      overdrives: this.levelUpManager.getActiveOverdrives(this.time.now),
      combo: this.combo.getState(this.time.now),
      arenaPickups: this.arenaLoot.getCounts(),
    };
  }

  private isTouchUiPoint(x: number, y: number): boolean {
    if (this.driftButton?.containsPoint(x, y, 8)) {
      return true;
    }
    const layout = getHUDLayout(this.scale.width, this.scale.height);
    const inRect = (r: { x: number; y: number; w: number; h: number }): boolean =>
      x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
    return inRect(layout.pause) || inRect(layout.mute) || inRect(layout.weaponPanel);
  }

  private refreshObstacleAabbs(): void {
    this.data.set("pillarAabbs", MapGenerator.extractObstacleAabbs(this.obstacles, "pillar"));
    this.data.set("allObstacleAabbs", MapGenerator.extractObstacleAabbs(this.obstacles));
  }

  private registerObstacleInteractions(): void {
    this.obstacleColliders.push(
      this.physics.add.collider(this.player, this.obstacles),
      this.physics.add.collider(this.enemies, this.obstacles),
      this.physics.add.overlap(
        this.projectiles,
        this.obstacles,
        this.onProjectileHitObstacle,
        undefined,
        this,
      ),
      this.physics.add.overlap(
        this.enemyProjectiles,
        this.obstacles,
        this.onEnemyProjectileHitObstacle,
        undefined,
        this,
      ),
    );
  }

  /**
   * Dev-only setup for deterministic combat-readability E2E coverage.
   * Stops background spawning and clears the arena without loot/XP events.
   */
  public prepareCombatReadabilityForTest(): void {
    this.waveManager.stop();
    this.combustionCount = 0;
    this.arcChainCount = 0;
    this.combo.reset();
    this.arenaLoot.destroy();
    this.clearPhaseWakeNodes();
    this.player.hotSwap.reset();
    for (const enemy of this.enemies.getChildren() as Enemy[]) {
      enemy.isAlive = false;
      if (enemy.glow) {
        enemy.glow.destroy();
        enemy.glow = null;
      }
      enemy.destroy();
    }
    this.enemyProjectiles.clear(true, true);
    this.projectiles.clear(true, true);
  }

  /** Dev-only: places one Shooter at the edge of its preferred range. */
  public spawnShooterForTest(): void {
    this.spawnEnemyTypeForTest("shooter");
  }

  /** Dev-only: places one readable enemy specimen near the player. */
  public spawnEnemyTypeForTest(kind: "chaser" | "shooter" | "tank"): void {
    const x =
      kind === "chaser"
        ? this.player.x - 190
        : kind === "tank"
          ? this.player.x
          : this.player.x + 160;
    const y =
      kind === "chaser"
        ? this.player.y - 90
        : kind === "tank"
          ? this.player.y - 190
          : this.player.y;
    this.spawnEnemyAtForTest(kind, x, y);
  }

  /** Dev-only: places an enemy specimen at explicit world coordinates. */
  public spawnEnemyAtForTest(
    kind: "chaser" | "shooter" | "tank",
    x: number,
    y: number,
  ): void {
    const enemy =
      kind === "chaser"
        ? new ChaserEnemy(this, x, y)
        : kind === "tank"
          ? new TankEnemy(this, x, y)
          : new ShooterEnemy(this, x, y);
    this.enemies.add(enemy);
    enemy.applyDifficulty(this.waveManager.difficultyMultiplier);
  }

  /** Dev-only: places an Elite specimen at explicit world coordinates. */
  public spawnEliteAtForTest(
    kind: "chaser" | "shooter" | "tank",
    eliteKind: EliteKind,
    x: number,
    y: number,
  ): void {
    const enemy =
      kind === "chaser"
        ? new ChaserEnemy(this, x, y)
        : kind === "tank"
          ? new TankEnemy(this, x, y)
          : new ShooterEnemy(this, x, y);
    this.enemies.add(enemy);
    enemy.applyDifficulty(this.waveManager.difficultyMultiplier);
    enemy.promoteToElite(eliteKind);
  }

  /** Dev-only: inserts a solid pillar at world coordinates for LoS/cover tests. */
  public spawnPillarAtForTest(
    x: number,
    y: number,
    size: number = MAP.PILLAR_MAX_SIZE,
  ): void {
    const pillar = this.add.image(x, y, texKey("pillar"));
    pillar.setDisplaySize(size, size);
    pillar.setData("obstacleKind", "pillar");
    this.obstacles.add(pillar);
    (pillar.body as Phaser.Physics.Arcade.StaticBody | null)?.updateFromGameObject();
    this.refreshObstacleAabbs();
  }

  /** Dev-only: re-equips the player with explicit weapon IDs mid-run. */
  public equipWeaponsForTest(weaponIds: [string, string]): void {
    this.selectedWeaponIds = [...weaponIds];
    this.combustionCount = 0;
    this.arcChainCount = 0;
    const weapons = this.selectedWeaponIds.map((id) => this.createWeaponFromId(id));
    this.player.equip(weapons);
    applyMetaBonuses(this.player, MetaProgress.load());
    this.player.capturePowerUpBases();
    this.levelUpManager.recomputeModifiers();
  }

  /** Dev-only: applies one real hit so camera/settings integration is observable. */
  public forcePlayerDamageForTest(): void {
    this.player.takeDamage(1, this.time.now);
  }

  /** Dev-only: applies a real power-up without opening the selection modal. */
  public grantPowerUpForTest(id: string): void {
    this.levelUpManager.applyPowerUp(id);
  }

  /** Dev-only: activates a 15 s or instant Overdrive capsule effect. */
  public grantOverdriveForTest(id: OverdriveId): void {
    this.levelUpManager.activateOverdrive(id, this.time.now);
  }

  /** Dev-only: spawns a physical ArenaLoot pickup at explicit coordinates. */
  public spawnPickupAtForTest(
    kind: "credit" | "repair" | "overdrive",
    x: number,
    y: number,
    valueOrId?: number | OverdriveId,
  ): void {
    const now = this.time.now;
    if (kind === "credit") {
      this.arenaLoot.spawnCredit(
        x,
        y,
        typeof valueOrId === "number" ? valueOrId : 5,
        now,
      );
    } else if (kind === "repair") {
      this.arenaLoot.spawnRepair(
        x,
        y,
        now,
        typeof valueOrId === "number" ? valueOrId : PICKUP.REPAIR_HEAL_HP,
      );
    } else {
      this.arenaLoot.spawnOverdrive(
        x,
        y,
        typeof valueOrId === "string" ? valueOrId : "overdrive-frenzy",
        now,
      );
    }
  }

  /** Dev-only: sets player HP safely for repair pity/healing tests. */
  public setPlayerHpForTest(hp: number): void {
    this.player.hp = Math.max(1, Math.min(this.player.maxHp, hp));
  }

  /** Dev-only: reads a run-scoped scene data flag for lifecycle assertions. */
  public getSceneDataFlagForTest(key: string): boolean {
    return this.data.get(key) === true;
  }

  /** Dev-only: fires the active weapon once through the normal trigger path. */
  public fireOnceForTest(): void {
    this.player.tryFire(this.time.now);
  }

  /** Dev-only: activates Drift Dash through the normal player trigger path. */
  public triggerDriftForTest(): boolean {
    return this.player.tryDriftDash(this.time.now);
  }

  /** Dev-only: overrides player shield for deterministic Near-Miss tests. */
  public setPlayerShieldForTest(value: number): void {
    this.player.shield = Math.max(0, Math.min(this.player.maxShield, value));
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
    this.driftButton?.reset();
    this.moveJoystick?.reset();
    this.aimJoystick?.reset();
    this.player.driftDash.reset();
    this.player.hotSwap.reset();
    this.hitStopUntilMs = -Infinity;
    this.physics.world.isPaused = false;
    this.data.set("resolveDetonatorHit", undefined);
    this.input.keyboard?.off("keydown-Q", this.keydownQHandler);
    this.input.keyboard?.off("keydown-ONE", this.keydownOneHandler);
    this.input.keyboard?.off("keydown-TWO", this.keydownTwoHandler);
    this.input.keyboard?.off("keydown-SPACE", this.keydownSpaceHandler);
    this.input.keyboard?.off("keydown-SHIFT", this.keydownShiftHandler);
    this.input.keyboard?.off("keydown-ESC", this.keydownEscHandler);
    this.input.off("wheel", this.wheelWeaponHandler);
    this.events.off("enemy-killed", this.onEnemyKilled, this);
    this.events.off("enemy-damaged", this.onEnemyDamaged, this);
    this.player.off("player-died", this.onPlayerDied, this);
    this.player.off("player-damaged", this.onPlayerDamaged, this);
    this.player.off("weapon-fired", this.onWeaponFired, this);
    this.player.off("player-drift-trail", this.onPlayerDriftTrail, this);
    this.player.off("player-hot-swap", this.onPlayerHotSwap, this);
    this.player.off("player-drifted", this.onPlayerDrifted, this);
    this.events.off("overdrive-pulse-magnet", this.onOverdrivePulseMagnet, this);
    this.arenaLoot?.destroy();
    this.clearPhaseWakeNodes();
    this.combo.reset();
    this.combatVfx?.destroy();
    this.waveManager?.stop();
    this.audio?.destroy();
    this.settingsPanel?.destroy();
    this.settingsPanel = null;
    this.hud?.destroy();
    this.moveJoystick?.destroy();
    this.aimJoystick?.destroy();
    this.driftButton?.destroy();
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
    this.data.set("activeFireZones", 0);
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
        if (this.isPaused || this.levelUpManager.isChoosing) return;
        this.player.selectWeapon(index);
      },
      onPauseRequested: () => this.togglePause(),
      getHostiles: () =>
        (this.enemies.getChildren() as Enemy[]).filter((e) => e.active).length,
    });
    this.hud.coins = this.runCoins;
    this.hud.update(
      this.player,
      this.waveManager,
      this.levelUpManager,
      this.time.now,
      this.combo.getState(this.time.now),
    );
    this.refreshScreenFx();
    this.driftButton?.applyTheme();

    this.arenaLoot?.redrawTheme(this.time.now);

    if (this.pauseText) {
      this.pauseText.setFontFamily(font("title"));
      this.pauseText.setColor(t.accent);
    }
  }

  private getProjectileHitSet(proj: Phaser.Physics.Arcade.Image): Set<object> {
    let hitSet = proj.getData("hitEnemies") as Set<object> | undefined;
    if (!hitSet) {
      hitSet = new Set<object>();
      proj.setData("hitEnemies", hitSet);
    }
    return hitSet;
  }

  private getProjectileBouncesRemaining(proj: Phaser.Physics.Arcade.Image): number {
    const stored = proj.getData("bouncesRemaining") as number | undefined;
    if (stored !== undefined) {
      return stored;
    }
    const initial = this.player.buildStats?.bonusBounces ?? 0;
    proj.setData("bouncesRemaining", initial);
    return initial;
  }

  private getProjectilePiercesRemaining(proj: Phaser.Physics.Arcade.Image): number {
    const stored = proj.getData("piercesRemaining") as number | undefined;
    if (stored !== undefined) {
      return stored;
    }
    const inherent = (proj.getData("inherentPierces") as number | undefined) ?? 0;
    const initial = inherent + (this.player.buildStats?.bonusPierces ?? 0);
    proj.setData("piercesRemaining", initial);
    return initial;
  }

  private terminateProjectile(proj: Phaser.Physics.Arcade.Image): void {
    if (!proj.active) {
      return;
    }
    const kind = proj.getData("kind") as string | undefined;
    if (kind === "fire" && proj.getData("zoneSpawned") !== true) {
      proj.setData("zoneSpawned", true);
      const tickDamage = proj.getData("zoneTickDamage") as number | undefined;
      const burnTickDamage = proj.getData("burnTickDamage") as number | undefined;
      Flamethrower.spawnFireZone(
        this,
        proj.x,
        proj.y,
        tickDamage,
        burnTickDamage,
        {
          napalm: proj.getData("napalmEvolution") === true,
          durationMultiplier:
            (proj.getData("elementalDurationMultiplier") as number | undefined) ??
            1,
        },
      );
    }
    proj.disableBody(true, false);
    proj.setActive(false);
    proj.setVisible(false);
    proj.destroy();
  }

  private onEnemyProjectileHitObstacle(
    _projectile: unknown,
    _obstacle: unknown,
  ): void {
    const proj = _projectile as Phaser.GameObjects.Arc;
    if (!proj.active) {
      return;
    }
    const body = proj.body as Phaser.Physics.Arcade.Body | undefined;
    if (body) body.enable = false;
    proj.setActive(false);
    proj.setVisible(false);
    proj.destroy();
    playCombatCue(this, "obstacle");
  }

  private onProjectileHitObstacle(
    _projectile: unknown,
    _obstacle: unknown,
  ): void {
    const proj = _projectile as Phaser.Physics.Arcade.Image;
    const obstacle = _obstacle as Phaser.GameObjects.Image;
    if (!proj.active || !obstacle.active) {
      return;
    }

    const bouncesRemaining = this.getProjectileBouncesRemaining(proj);
    if (bouncesRemaining > 0) {
      proj.setData("bouncesRemaining", bouncesRemaining - 1);
      const obsBody = obstacle.body as Phaser.Physics.Arcade.StaticBody | undefined;
      const rect: Aabb = obsBody
        ? { x: obsBody.x, y: obsBody.y, w: obsBody.width, h: obsBody.height }
        : {
            x: obstacle.x - obstacle.displayWidth / 2,
            y: obstacle.y - obstacle.displayHeight / 2,
            w: obstacle.displayWidth,
            h: obstacle.displayHeight,
          };

      const body = proj.body as Phaser.Physics.Arcade.Body;
      const vx = (proj.getData("vx") as number | undefined) ?? body.velocity.x;
      const vy = (proj.getData("vy") as number | undefined) ?? body.velocity.y;
      const radius = (proj.getData("radius") as number | undefined) ?? 5;
      const next = reflectOffAabb(
        proj.x,
        proj.y,
        radius,
        vx,
        vy,
        rect,
        REBOUND.WALL_SEPARATION_PX,
      );

      this.getProjectileHitSet(proj).clear();
      proj.setPosition(next.x, next.y);
      body.reset(next.x, next.y);
      body.setVelocity(next.vx, next.vy);
      proj.setData("vx", next.vx);
      proj.setData("vy", next.vy);
      proj.setData("originX", next.x);
      proj.setData("originY", next.y);
      playCombatCue(this, "ricochet");
      return;
    }

    const kind = proj.getData("kind") as string | undefined;
    if (kind === "grenade") {
      GrenadeLauncher.explode(this, proj);
      return;
    }

    playCombatCue(this, "obstacle");
    this.terminateProjectile(proj);
  }

  private onProjectileHitEnemy(
    _projectile: unknown,
    enemy: unknown,
  ): void {
    const e = enemy as Enemy;
    const proj = _projectile as Phaser.Physics.Arcade.Image;
    if (!e.isAlive || !proj.active) {
      return;
    }

    const hitSet = this.getProjectileHitSet(proj);
    if (!registerProjectileHit(hitSet, e)) {
      return;
    }

    // Grenades explode on direct contact (overrides the fuse timer).
    const kind = proj.getData("kind") as string | undefined;
    if (kind === "grenade") {
      GrenadeLauncher.explode(this, proj);
      return;
    }

    const damage = (proj.getData("damage") as number | undefined) ?? 0;
    const knockback = (proj.getData("knockback") as number | undefined) ?? 0;
    const projBody = proj.body as Phaser.Physics.Arcade.Body | undefined;
    const vx = (proj.getData("vx") as number | undefined) ?? projBody?.velocity.x ?? 1;
    const vy = (proj.getData("vy") as number | undefined) ?? projBody?.velocity.y ?? 0;
    const impactAngle = Math.atan2(vy, vx);
    const weaponId = proj.getData("weaponId") as WeaponId | undefined;
    const role = weaponId ? getWeaponElementalRole(weaponId) : "detonator";
    const heavyMultiplier =
      (proj.getData("heavyMultiplier") as number | undefined) ?? 1;
    const novaPulse = proj.getData("novaPulse") === true;
    if (novaPulse) {
      proj.setData("novaPulse", false);
    }

    if (role === "detonator") {
      this.resolveDetonatorImpact(
        e,
        damage,
        knockback,
        impactAngle,
        heavyMultiplier,
        novaPulse,
      );
    } else {
      e.takeDamage(damage);
      if (e.isAlive) {
        if (role === "burn") {
          const burnTickDamage =
            (proj.getData("burnTickDamage") as number | undefined) ??
            ELEMENTAL.BURN_TICK_DAMAGE;
          const durMult =
            (proj.getData("elementalDurationMultiplier") as number | undefined) ??
            this.player.getElementalDurationMultiplier();
          e.applyBurn(this.time.now, burnTickDamage, durMult);
        }
        if (knockback > 0) {
          e.applyKnockback(impactAngle, knockback, this.time.now);
        }
      }
    }
    EventBus.emit(SPECTACLE_HIT, { x: proj.x, y: proj.y, enemy: e });
    playCombatCue(this, "hit");

    if (!proj.active) {
      return;
    }

    const bouncesRemaining = this.getProjectileBouncesRemaining(proj);
    const piercesRemaining = this.getProjectilePiercesRemaining(proj);

    if (bouncesRemaining > 0) {
      proj.setData("bouncesRemaining", bouncesRemaining - 1);
      const pillarAabbs =
        (this.data.get("pillarAabbs") as Aabb[] | undefined) ?? [];
      const nextTarget = findSmartRicochetTarget(
        proj.x,
        proj.y,
        this.enemies.getChildren() as Enemy[],
        hitSet,
        REBOUND.SEEK_RADIUS_PX,
        pillarAabbs,
      );

      const body = proj.body as Phaser.Physics.Arcade.Body;
      const oldVx = (proj.getData("vx") as number | undefined) ?? body.velocity.x;
      const oldVy = (proj.getData("vy") as number | undefined) ?? body.velocity.y;
      const speed =
        (proj.getData("speed") as number | undefined) ??
        (Math.hypot(oldVx, oldVy) || 400);

      if (nextTarget) {
        const vel = computeVelocityToward(
          proj.x,
          proj.y,
          nextTarget.x,
          nextTarget.y,
          speed,
        );
        body.setVelocity(vel.vx, vel.vy);
        proj.setData("vx", vel.vx);
        proj.setData("vy", vel.vy);
        proj.setData("originX", proj.x);
        proj.setData("originY", proj.y);
        playCombatCue(this, "ricochet");
        return;
      }

      if (piercesRemaining > 0) {
        proj.setData("piercesRemaining", piercesRemaining - 1);
        return;
      }

      body.setVelocity(-oldVx, -oldVy);
      proj.setData("vx", -oldVx);
      proj.setData("vy", -oldVy);
      proj.setData("originX", proj.x);
      proj.setData("originY", proj.y);
      playCombatCue(this, "ricochet");
      return;
    }

    if (piercesRemaining > 0) {
      proj.setData("piercesRemaining", piercesRemaining - 1);
      return;
    }

    this.terminateProjectile(proj);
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
    playCombatCue(this, "kill");
    if (enemy instanceof TankEnemy || enemy.isElite) {
      this.shakeScreen(CAMERA.TANK_DEATH_SHAKE_MS, CAMERA.TANK_DEATH_SHAKE_INTENSITY);
      this.triggerHitStop();
    }

    this.totalKills += 1;
    this.combo.onKill(this.time.now);
    this.waveManager.onEnemyKilled(x, y);
    this.levelUpManager.onEnemyKilled();

    this.dropLoot(x, y, enemy);
    this.maybeExplode(x, y);
  }

  private onEnemyDamaged(payload: { enemy: Enemy }): void {
    this.combatVfx.enemyHit(payload.enemy);
  }

  private onPlayerDamaged(outcome?: PlayerDamageOutcome): void {
    if (outcome) {
      this.combo.onPlayerDamaged(outcome.hpLost, outcome.shieldAbsorbed, this.time.now);
      if (outcome.absorbedByAegis) {
        this.combatVfx.nearMissBurst(this.player.x, this.player.y);
        return;
      }
    }
    this.shakeScreen(CAMERA.PLAYER_HURT_SHAKE_MS, CAMERA.PLAYER_HURT_SHAKE_INTENSITY);
  }

  private onOverdrivePulseMagnet(): void {
    this.arenaLoot.triggerPulseMagnet();
    this.combatVfx.nearMissBurst(this.player.x, this.player.y);
    playCombatCue(this, "overdrive");
  }

  private onPlayerDrifted(direction: Vec2): void {
    if (!this.player.buildStats?.phaseWake) {
      return;
    }
    const now = this.time.now;
    const spacing = 26;
    for (let i = 0; i < LEVEL_UP.PHASE_WAKE_NODES; i++) {
      const nx = this.player.x - direction.x * spacing * i;
      const ny = this.player.y - direction.y * spacing * i;
      const gfx = this.add.circle(
        nx,
        ny,
        LEVEL_UP.PHASE_WAKE_RADIUS_PX,
        col(theme().projPulse),
        0.25,
      );
      gfx.setStrokeStyle(2, col(theme().accent), 0.85);
      gfx.setDepth(6);
      this.phaseWakeNodes.push({
        x: nx,
        y: ny,
        expiresAtMs: now + LEVEL_UP.PHASE_WAKE_DURATION_MS,
        nextTickAtMs: now,
        gfx,
      });
    }
  }

  private clearPhaseWakeNodes(): void {
    for (const node of this.phaseWakeNodes) {
      if (node.gfx.active) {
        node.gfx.destroy();
      }
    }
    this.phaseWakeNodes = [];
  }

  private stepPhaseWakeNodes(nowMs: number): void {
    if (this.phaseWakeNodes.length === 0) {
      return;
    }
    const durMult = this.player.getElementalDurationMultiplier();
    const damage =
      Math.round(
        LEVEL_UP.PHASE_WAKE_DAMAGE *
          this.player.getGlobalDamageMultiplier() *
          100,
      ) / 100;
    const radiusSq =
      LEVEL_UP.PHASE_WAKE_RADIUS_PX * LEVEL_UP.PHASE_WAKE_RADIUS_PX;
    const enemies = (this.enemies.getChildren() as Enemy[]).filter(
      (enemy) => enemy.isAlive,
    );

    const aliveNodes: typeof this.phaseWakeNodes = [];
    for (const node of this.phaseWakeNodes) {
      if (nowMs >= node.expiresAtMs || !node.gfx.active) {
        if (node.gfx.active) {
          node.gfx.destroy();
        }
        continue;
      }
      const lifePct =
        (node.expiresAtMs - nowMs) / LEVEL_UP.PHASE_WAKE_DURATION_MS;
      node.gfx.setAlpha(Math.max(0.15, lifePct * 0.7));

      if (nowMs >= node.nextTickAtMs) {
        node.nextTickAtMs = nowMs + 350;
        for (const enemy of enemies) {
          if (!enemy.isAlive) continue;
          const dx = enemy.x - node.x;
          const dy = enemy.y - node.y;
          if (dx * dx + dy * dy <= radiusSq) {
            enemy.takeDamage(damage);
            if (enemy.isAlive) {
              enemy.applyElectrified(nowMs, durMult);
            }
          }
        }
      }
      aliveNodes.push(node);
    }
    this.phaseWakeNodes = aliveNodes;
  }

  private onWeaponFired(angle: number): void {
    this.combatVfx.muzzle(this.player, angle);
  }

  private onPlayerDriftTrail(x: number, y: number, moveAngle: number): void {
    this.combatVfx.driftTrail(x, y, moveAngle);
  }

  private onPlayerHotSwap(): void {
    this.combatVfx.hotSwapFlash(this.player);
    this.combatVfx.floatingTag(this.player.x, this.player.y, "RELEVO +35%", theme().accent2);
  }

  private triggerHitStop(): void {
    if (
      this.isPaused ||
      this.levelUpManager.isChoosing ||
      !loadSettings().screenShake
    ) {
      return;
    }
    const nowWall = performance.now();
    if (nowWall < this.nextHitStopReadyAtMs) {
      return;
    }
    this.hitStopUntilMs = nowWall + FX.HIT_STOP_MS;
    this.nextHitStopReadyAtMs = nowWall + FX.HIT_STOP_COOLDOWN_MS;
    this.physics.world.isPaused = true;
  }

  private resolveDetonatorImpact(
    e: Enemy,
    damage: number,
    knockback: number,
    impactAngle: number,
    heavyMultiplier: number = 1,
    novaPulse: boolean = false,
  ): void {
    if (!e.isAlive) {
      return;
    }

    const now = this.time.now;
    const impactX = e.x;
    const impactY = e.y;
    const catalyst = this.player.buildStats?.elementalCatalyst === true;
    const effectiveHitDamage =
      heavyMultiplier > 1 && (e instanceof TankEnemy || e.isElite)
        ? Math.round(damage * heavyMultiplier * 100) / 100
        : damage;

    const triggerCombustion = e.elemental.tryTriggerCombustion(now);
    const maxArcTargets =
      ELEMENTAL.ARC_CHAIN_MAX_TARGETS +
      (catalyst ? LEVEL_UP.CATALYST_ARC_EXTRA_TARGETS : 0);
    const arcTargets = e.elemental.isElectrified(now)
      ? selectArcChainTargets(
          impactX,
          impactY,
          e,
          this.enemies.getChildren() as Enemy[],
          maxArcTargets,
        )
      : [];
    const triggerArc =
      arcTargets.length > 0 && e.elemental.tryTriggerArcChain(now);

    e.takeDamage(effectiveHitDamage);
    if (e.isAlive && knockback > 0) {
      e.applyKnockback(impactAngle, knockback, now);
    }

    if (novaPulse) {
      const novaRadius = EVOLUTION.PLASMA_NOVA_RADIUS_PX;
      const novaRadiusSq = novaRadius * novaRadius;
      const novaDamage =
        Math.round(
          effectiveHitDamage * EVOLUTION.PLASMA_NOVA_DAMAGE_RATIO * 100,
        ) / 100;
      for (const target of (this.enemies.getChildren() as Enemy[]).filter(
        (enemy) => enemy.isAlive && enemy !== e,
      )) {
        if (!target.isAlive) continue;
        const dx = target.x - impactX;
        const dy = target.y - impactY;
        if (dx * dx + dy * dy <= novaRadiusSq) {
          target.takeDamage(novaDamage);
        }
      }
      this.combatVfx.combustionBurst(impactX, impactY, novaRadius);
    }

    if (triggerCombustion) {
      this.combustionCount += 1;
      const catalystMult = catalyst
        ? 1 + LEVEL_UP.CATALYST_COMBUSTION_BONUS
        : 1;
      const radius = ELEMENTAL.COMBUSTION_RADIUS_PX * catalystMult;
      const radiusSq = radius * radius;
      const aoeDamage =
        Math.round(
          ELEMENTAL.COMBUSTION_DAMAGE *
            this.player.getGlobalDamageMultiplier() *
            catalystMult *
            100,
        ) / 100;
      const targets = (this.enemies.getChildren() as Enemy[]).filter(
        (enemy) => enemy.isAlive,
      );
      let combustionHits = 0;
      for (const target of targets) {
        if (!target.isAlive) {
          continue;
        }
        const dx = target.x - impactX;
        const dy = target.y - impactY;
        if (dx * dx + dy * dy <= radiusSq) {
          target.takeDamage(aoeDamage);
          combustionHits += 1;
        }
      }
      this.combatVfx.combustionBurst(impactX, impactY, radius);
      this.combatVfx.floatingTag(impactX, impactY, "COMBUSTIÓN", theme().projFire);
      if (combustionHits >= 2) {
        this.triggerHitStop();
      }
      playCombatCue(this, "combustion");
    }

    if (triggerArc) {
      this.arcChainCount += 1;
      const arcDamage =
        Math.round(
          effectiveHitDamage * ELEMENTAL.ARC_CHAIN_DAMAGE_RATIO * 100,
        ) / 100;
      for (const target of arcTargets) {
        if (!target.isAlive) {
          continue;
        }
        this.combatVfx.arcChain(impactX, impactY, target.x, target.y);
        target.takeDamage(arcDamage);
      }
      playCombatCue(this, "arcChain");
    }
  }

  private shakeScreen(durationMs: number, intensity: number): void {
    if (!loadSettings().screenShake) {
      return;
    }
    this.cameraShakeUntilMs = this.time.now + durationMs;
    this.cameras.main.shake(durationMs, intensity);
  }

  private dropLoot(x: number, y: number, enemy: Enemy): void {
    const role = enemy.isElite
      ? "elite"
      : enemy instanceof TankEnemy
        ? "tank"
        : "normal";
    this.arenaLoot.spawnDropsForEnemy(
      x,
      y,
      role,
      this.waveManager.isHordeActive,
      this.player.hp,
      this.player.maxHp,
      this.time.now,
    );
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
    if (!this.player.buildStats?.chainDetonation) {
      return;
    }
    const radius = LEVEL_UP.CHAIN_DETONATION_RADIUS_PX;
    const damage =
      Math.round(
        LEVEL_UP.CHAIN_DETONATION_DAMAGE *
          this.player.getGlobalDamageMultiplier() *
          100,
      ) / 100;
    const fx = this.add.circle(x, y, radius, col(theme().explosion), 0.6);
    fx.setStrokeStyle(2, col(theme().explosionRing), 1);
    this.tweens.add({
      targets: fx,
      radius: radius * 1.2,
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
      if (dx * dx + dy * dy <= radius * radius) {
        enemy.takeDamage(damage);
      }
    }
  }

  private togglePause(): void {
    this.hitStopUntilMs = -Infinity;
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
      this.driftButton?.reset();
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
    if (Number.isFinite(this.hitStopUntilMs)) {
      if (performance.now() < this.hitStopUntilMs) {
        return;
      }
      this.hitStopUntilMs = -Infinity;
      this.physics.world.isPaused = false;
    }

    this.cursors = {
      up: this.keyW.isDown,
      down: this.keyS.isDown,
      left: this.keyA.isDown,
      right: this.keyD.isDown,
    };

    const moveVec = this.moveJoystick?.getDirection();
    const aimVec = this.aimJoystick?.getDirection() ?? null;

    if (this.driftButton?.consumePressed()) {
      this.player.tryDriftDash(time);
    }

    this.player.update(
      time,
      delta,
      this.cursors,
      this.input.activePointer,
      aimVec,
      moveVec,
      this.hasTouchInput,
    );

    this.driftButton?.updateCooldown(this.player.driftDash.getCooldownProgress(time));

    if (this.player.driftDash.isActive(time)) {
      this.evaluateDriftNearMiss(time);
    }

    // Keep the player glow anchored to the player (the tween handles alpha
    // and scale, we only need to follow position).
    if (this.playerGlow && this.player.isAlive) {
      this.playerGlow.setPosition(this.player.x, this.player.y);
    }

    // Drive every enemy in the group toward the player with boids separation and Pillar steering
    const children = this.enemies.getChildren() as Enemy[];
    const livingEnemies = children.filter((enemy) => enemy.isAlive);
    const pillarAabbs =
      (this.data.get("pillarAabbs") as Aabb[] | undefined) ?? [];
    for (const enemy of children) {
      enemy.stepFrame(
        time,
        delta,
        this.player.x,
        this.player.y,
        livingEnemies,
        pillarAabbs,
      );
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

    // Touch auto-fires when the right stick deflects past 35%; desktop holds
    // the gameplay pointer. Weapon cooldowns remain the rate limiter.
    const mobileAutoFiring = this.hasTouchInput && !!aimVec && shouldAutoFire(aimVec);
    const desktopFiring = !this.hasTouchInput && this.input.activePointer.isDown;
    if (mobileAutoFiring || desktopFiring) {
      this.player.tryFire(time);
      EventBus.emit(SPECTACLE_ACTION, { x: this.player.x, y: this.player.y });
    }

    // Cull projectiles that have flown past their weapon's range.
    this.cullOutOfRangeProjectiles();
    this.stepPhaseWakeNodes(time);

    const collectedPickups = this.arenaLoot.update(
      time,
      delta,
      this.player.x,
      this.player.y,
      this.player.getMagnetRadiusPx(),
    );
    for (const item of collectedPickups) {
      if (item.kind === "credit") {
        const multiplier = this.combo.getState(time).multiplier;
        const gained = computeCollectedCredits(
          item.value,
          multiplier,
          this.player.getCreditValueMultiplier(),
        );
        this.runCoins += gained;
        playCombatCue(this, "pickup");
      } else if (item.kind === "repair") {
        this.player.hp = Math.min(this.player.maxHp, this.player.hp + item.value);
        playCombatCue(this, "pickup");
      } else if (item.kind === "overdrive" && item.overdriveId) {
        this.levelUpManager.activateOverdrive(item.overdriveId, time);
        this.combatVfx.floatingTag(this.player.x, this.player.y, "OVERDRIVE", theme().accent2);
        playCombatCue(this, "overdrive");
      }
    }

    // Bounded camera look-ahead along aim vector (respects Reduced Motion).
    const lookEnabled = loadSettings().screenShake;
    const targetLookX = lookEnabled
      ? -this.player.lastAimDirection.x * CAMERA.LOOK_AHEAD_PX
      : 0;
    const targetLookY = lookEnabled
      ? -this.player.lastAimDirection.y * CAMERA.LOOK_AHEAD_PX
      : 0;
    const lookLerp = Math.min(
      1,
      CAMERA.LOOK_AHEAD_LERP * Math.max(0.25, delta / 16.67),
    );
    this.lookAheadOffsetX += (targetLookX - this.lookAheadOffsetX) * lookLerp;
    this.lookAheadOffsetY += (targetLookY - this.lookAheadOffsetY) * lookLerp;
    this.cameras.main.setFollowOffset(
      this.lookAheadOffsetX,
      this.lookAheadOffsetY,
    );

    this.waveManager.update(time, delta);
    this.levelUpManager.update(time);

    // HUD last — it reads the latest state from the systems.
    this.hud.coins = this.runCoins;
    this.hud.update(
      this.player,
      this.waveManager,
      this.levelUpManager,
      time,
      this.combo.getState(time),
    );
  }

  private evaluateDriftNearMiss(time: number): void {
    const threats: ThreatFootprint[] = [];
    for (const enemy of this.enemies.getChildren() as Enemy[]) {
      if (!enemy.isAlive) continue;
      threats.push({
        x: enemy.x,
        y: enemy.y,
        radius: enemy instanceof TankEnemy ? ENEMY.TANK.textureSize / 2 : ENEMY.DEFAULT_BODY_SIZE / 2,
      });
    }
    for (const proj of this.enemyProjectiles.getChildren() as Phaser.GameObjects.Arc[]) {
      if (!proj.active) continue;
      threats.push({
        x: proj.x,
        y: proj.y,
        radius: ENEMY.SHOOTER_PROJECTILE_RADIUS,
      });
    }

    const nearMiss = this.player.driftDash.tryTriggerNearMiss(
      time,
      this.player.x,
      this.player.y,
      threats,
    );
    if (nearMiss.triggered) {
      this.player.shield = Math.min(
        this.player.maxShield,
        this.player.shield + nearMiss.shieldGain,
      );
      this.combo.onNearMiss(time, nearMiss.comboExtendMs);
      this.combatVfx.nearMissBurst(this.player.x, this.player.y);
      this.combatVfx.floatingTag(this.player.x, this.player.y, "AL LÍMITE", theme().accent3);
      this.triggerHitStop();
      playCombatCue(this, "nearMiss");
      this.events.emit("player-near-miss", {
        ...nearMiss,
        nearMissCount: this.player.driftDash.nearMissCount,
        cooldownMs: DRIFT.COOLDOWN_MS,
      });
    }
  }

  private cullOutOfRangeProjectiles(): void {
    const children = this.projectiles.getChildren() as Phaser.Physics.Arcade.Image[];
    for (const proj of children) {
      if (!proj.active) {
        continue;
      }
      if (proj.getData("jetEvolution") === true) {
        const spawned = (proj.getData("jetZonesSpawned") as number | undefined) ?? 0;
        const lastX = (proj.getData("lastJetZoneX") as number | undefined) ?? proj.x;
        const lastY = (proj.getData("lastJetZoneY") as number | undefined) ?? proj.y;
        const jdx = proj.x - lastX;
        const jdy = proj.y - lastY;
        if (
          spawned < EVOLUTION.FLAME_JET_MAX_TRAIL_ZONES &&
          jdx * jdx + jdy * jdy >= 72 * 72
        ) {
          proj.setData("jetZonesSpawned", spawned + 1);
          proj.setData("lastJetZoneX", proj.x);
          proj.setData("lastJetZoneY", proj.y);
          Flamethrower.spawnFireZone(
            this,
            proj.x,
            proj.y,
            proj.getData("zoneTickDamage") as number | undefined,
            proj.getData("burnTickDamage") as number | undefined,
            {
              radiusScale: EVOLUTION.FLAME_JET_TRAIL_RADIUS_RATIO,
              napalm: proj.getData("napalmEvolution") === true,
              durationMultiplier:
                (proj.getData("elementalDurationMultiplier") as
                  | number
                  | undefined) ?? 1,
            },
          );
        }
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
        this.terminateProjectile(proj);
      }
    }
  }
}
