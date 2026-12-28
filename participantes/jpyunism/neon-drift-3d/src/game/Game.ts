import * as THREE from "three";
import {
  ARENA,
  COLORS,
  CONTROLS,
  DEFAULT_LOADOUT,
  ELEMENTAL,
  ENEMY,
  EVOLUTIONS,
  EVOLUTION_MIN_LEVEL,
  GAME,
  LOOP,
  LOOT,
  PLAYER,
  POWERUP_TUNING,
  RUNTIME,
  TUTORIAL,
  WAVES,
  WEAPONS,
} from "../core/Constants";
import type { ElementKind, EliteKind, EnemyKind, PowerUpId, WeaponId } from "../core/Constants";
import type { PowerUpOffer } from "../systems/LevelUp";
import { RunState } from "../core/RunState";
import type { RunSnapshot } from "../core/RunState";
import { viewportSize } from "../core/viewport";
import { AudioEngine } from "../audio/AudioEngine";
import { Arsenal } from "../systems/Arsenal";
import { Bullets } from "../systems/Bullets";
import type { ProjectileSpec, SweepTest } from "../systems/Bullets";
import { Effects } from "../systems/Effects";
import { EnemyProjectiles } from "../systems/EnemyProjectiles";
import { clearPath, firstBlockedFraction } from "../systems/LineOfSight";
import { applyElement, isBurning, isShocked, tickElement } from "../core/Elemental";
import { COMBO } from "../core/Constants";
import { separateEnemies } from "../systems/EnemySteering";
import { Loot } from "../systems/Loot";
import type { BlockerTest } from "../systems/Bullets";
import { Input } from "../systems/Input";
import { LevelUp } from "../systems/LevelUp";
import { Physics } from "../systems/Physics";
import { WaveManager } from "../systems/WaveManager";
import type { SpawnOrder } from "../systems/WaveManager";
import { Player } from "../entities/Player";
import { createEnemy } from "../entities/Enemy";
import type { Enemy, EnemyStepContext } from "../entities/Enemy";
import { MetaProgress } from "../store/MetaProgress";
import { ControlSettings } from "../store/ControlSettings";
import type { RunBonuses } from "../store/MetaProgress";
import { Hud } from "../ui/Hud";
import { GameOverOverlay } from "../ui/GameOverOverlay";
import type { RunSummary } from "../ui/GameOverOverlay";
import { LevelUpOverlay } from "../ui/LevelUpOverlay";
import { MenuOverlay } from "../ui/MenuOverlay";
import { PauseOverlay } from "../ui/PauseOverlay";
import { KeyHints } from "../ui/KeyHints";
import { ThreatArrows } from "../ui/ThreatArrows";
import type { Threat } from "../ui/ThreatArrows";
import { TutorialOverlay } from "../ui/TutorialOverlay";
import { SettingsOverlay } from "../ui/SettingsOverlay";
import { ShopOverlay } from "../ui/ShopOverlay";
import { TouchControls } from "../ui/TouchControls";
import { Arena } from "../world/Arena";
import { CameraRig } from "../world/CameraRig";
import { PillarField } from "../world/Pillars";
import { cloneActorModel, loadActorModels, type ActorModels } from "../world/Models";
import { configureRenderer, createRenderLayer, type RenderLayer } from "../world/Environment";
import { Reticle } from "../world/Reticle";

export type Screen = "menu" | "run" | "gameover";

declare global {
  interface Window {
    __NEON_DRIFT__?: RunSnapshot;
    __NEON_DRIFT_DEBUG__?: GameDebug;
  }
}

/** Aparicion avisada y todavia no creada: el anillo ya esta, el Hostil todavia no. */
interface PendingSpawn {
  kind: EnemyKind;
  statScale: number;
  elite: EliteKind | null;
  x: number;
  z: number;
  /** Instante en que el Hostil entra de verdad. */
  at: number;
}

/** Radio con el que el gancho de gate busca al Hostil a encenderle un estado. */
const STATUS_PICK_RADIUS = 2;

/** Ganchos de verificacion: el gate de Playwright los usa, y solo existen en DEV. */
export interface GameDebug {
  screen(): Screen;
  state(): RunSnapshot;
  start(loadout?: [WeaponId, WeaponId]): void;
  spawnEnemy(kind: EnemyKind, distance?: number): void;
  enemyKinds(): EnemyKind[];
  renderNow(): void;
  enemyRimPoint(kind?: EnemyKind): { x: number; y: number } | null;
  /** Monta la capa tactil aunque el navegador diga que no hay dedo. */
  enableTouch(): void;
  /** Direccion de apuntado actual en el plano (x, z), normalizada. */
  aimDirection(): { x: number; z: number };
  /** Posiciones dibujadas de los proyectiles vivos. */
  bulletPositions(): { x: number; z: number }[];
  /** Arte cargado: si el Jugador y cuantos Enemigos dibujan la nave del pack. */
  artStatus(): { player: boolean; enemies: number; enemiesWithModel: number };
  /** Interruptor del auto-fire: sin argumento lo consulta, con argumento lo fija. */
  autoFire(on?: boolean): boolean;
  /** true si el iman engancho un objetivo en este frame. */
  aimLocked(): boolean;
  /** Estado del dash: listo, en curso y cuanto falta para volver a estar listo. */
  dashState(): { ready: boolean; active: boolean; remaining: number };
  /** Cuantos Esquives al Limite se cobraron en esta Run. */
  nearMisses(): number;
  /** Planta un Hostil y devuelve su id: el gate lo sigue aunque se mueva. */
  spawnEnemyAt(kind: EnemyKind, x: number, z: number, elite?: EliteKind | null): number;
  grantCoins(amount: number): void;
  hurtPlayer(amount: number): void;
  forceLevelUp(): void;
  setWave(wave: number): void;
  swapWeapon(): void;
  loadout(): [WeaponId, WeaponId];
  weaponIds(): [WeaponId, WeaponId];
  /** Rectangulos de los Pilares generados: el gate arma escenarios de cobertura. */
  pillars(): { x: number; z: number; halfX: number; halfZ: number }[];
  /** Verdadero si el tramo entre dos puntos del plano no lo corta ningun Pilar. */
  hasLineOfSight(ax: number, az: number, bx: number, bz: number, radius?: number): boolean;
  /** Apunta a un punto del plano y dispara una vez, sin pasar por el mouse. */
  fireAt(x: number, z: number): void;
  /** Avisa una aparicion con el mismo camino que la Oleada: el Hostil entra 0,5 s despues. */
  spawnTelegraphed(kind: EnemyKind): void;
  /** Fuerza una Horda y devuelve el perfil que le toco. */
  forceHorde(): string;
  /** Avisos de aparicion todavia sin resolver. */
  pendingSpawns(): number;
  /** Hostiles vivos con su vida y su estado elemental: el gate mide dano y sinergias. */
  enemies(): {
    id: number;
    kind: EnemyKind;
    /** Variante de Elite, o null. */
    elite: EliteKind | null;
    hp: number;
    maxHp: number;
    x: number;
    z: number;
    burning: boolean;
    shocked: boolean;
  }[];
  /** Fija el nivel del Run: el gate prueba las cartas de Evolucion. */
  setLevel(level: number): void;
  /** Cartas que se ofrecerian ahora mismo. */
  offer(): { id: string; name: string }[];
  /** Estado de las dos Armas del Loadout: la Evolucion es por Arma, no del Jugador. */
  weapons(): { id: string; damage: number; cooldown: number; evolution: string | null }[];
  /** Piezas de Botin en el piso. */
  lootCount(): number;
  /** Suelta una pieza de Botin a mano, para medir la recogida. */
  spawnLoot(kind: string, x: number, z: number): void;
  /** Aplica dano a un Hostil por id: el gate arma cadenas de bajas sin apuntar. */
  hurtEnemy(id: number, amount: number): boolean;
  /** Enciende un estado en el Hostil mas cercano a un punto. Devuelve si encontro alguno. */
  applyStatus(kind: ElementKind, x: number, z: number): boolean;
  /** Dispara un proyectil enemigo sin Tirador, para medir la cobertura. */
  enemyProjectile(fromX: number, fromZ: number, dirX: number, dirZ: number, damage: number): void;
  /** Retira a todos los Hostiles sin contar bajas: el gate mide sin ruido de Oleada. */
  clearEnemies(): void;
  /** Disparos enemigos vivos en este frame. */
  enemyShots(): number;
  /** Aplica una Mejora de Nivel por id, sin pasar por la oferta. */
  pickPowerUp(id: PowerUpId): void;
}

interface DyingEnemy {
  enemy: Enemy;
  elapsed: number;
}

/**
 * Orquesta el Port: menu, Run, level-up, pausa y game over.
 * La autoridad es de este archivo: los sistemas no se conocen entre si.
 */
export class Game {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly cameraRig = new CameraRig();
  private readonly arena = new Arena();
  private readonly pillars = new PillarField();
  private readonly physics: Physics;
  private readonly player: Player;
  private readonly input: Input;
  private readonly audio = new AudioEngine();
  private readonly state = new RunState();
  private readonly levelUp = new LevelUp();
  private readonly meta = new MetaProgress();
  private readonly controls = new ControlSettings();
  private readonly tutorial = new TutorialOverlay();
  private readonly keyHints = new KeyHints();
  private tutorialShown = false;
  private tutorialSwapped = false;
  private readonly tutorialSpawn = new THREE.Vector3();
  private readonly threats = new ThreatArrows();
  private readonly loot: Loot = new Loot(this.scene);
  /** Fin del estado Overdrive que da una Capsula: dispara mas seguido y pega mas. */
  private overdriveUntil = 0;
  /** Avisos de aparicion en curso: la Oleada llega anunciada, no de sorpresa. */
  private readonly pendingSpawns: PendingSpawn[] = [];
  private readonly hud: Hud;
  private readonly menuOverlay: MenuOverlay;
  private readonly levelUpOverlay = new LevelUpOverlay();
  private readonly gameOverOverlay: GameOverOverlay;
  private readonly shopOverlay: ShopOverlay;
  private readonly settingsOverlay: SettingsOverlay;
  private readonly pauseOverlay = new PauseOverlay();
  private readonly bullets: Bullets;
  private readonly effects: Effects;
  private readonly enemyProjectiles: EnemyProjectiles;
  private readonly waves: WaveManager;
  private readonly enemies: Enemy[] = [];
  private readonly dying: DyingEnemy[] = [];
  private readonly enemiesByHandle = new Map<number, Enemy>();
  private readonly raycaster = new THREE.Raycaster();
  private readonly aimPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private readonly aimPoint = new THREE.Vector3();
  private readonly aimOffset = new THREE.Vector3();
  private readonly moveVector = new THREE.Vector2();
  private readonly enemyContext: EnemyStepContext;
  private touch: TouchControls | null = null;
  private renderLayer: RenderLayer | null = null;
  private models: ActorModels = { player: null, chaser: null, shooter: null, tank: null };
  private touchAiming = false;
  private aimLocked = false;
  private readonly assistPoint = new THREE.Vector3();
  private readonly rayHit = new THREE.Vector3();
  private readonly dashDirection = new THREE.Vector2();
  private readonly reticle: Reticle;
  private dashUntil = 0;
  private dashReadyAt = 0;
  /** Instantes en que vuelven a estar listas la Combustion y el Arco en Cadena. */
  /** Esquive al Limite: ya se cobro en esta Esquiva. */
  private nearMissUsed = false;
  /** Esquives al Limite cobrados: instrumento del gate, no gameplay. */
  private nearMisses = 0;
  /** Hot-Swap: ventana del disparo potenciado y su espera. */
  private hotSwapUntil = 0;
  private hotSwapReadyAt = 0;
  /** Multiplicador del disparo en curso: solo el inaugural del Hot-Swap lo usa. */
  private shotBonus = 1;
  private combustionReadyAt = 0;
  private chainReadyAt = 0;

  private arsenal: Arsenal;
  private loadout: [WeaponId, WeaponId] = [...DEFAULT_LOADOUT];
  private bonuses: RunBonuses;
  private screen: Screen = "menu";
  private frozen = false;
  private time = 0;
  private lastNow = 0;
  private invulnerableUntil = 0;
  /** Ventana de gracia del arranque: no es lo mismo que los i-frames de un golpe. */
  private graceUntil = 0;
  private tempShield = false;
  private lastSummary: RunSummary | null = null;
  private settingsReturn: (() => void) | null = null;

  private constructor(container: HTMLElement, physics: Physics) {
    this.physics = physics;
    this.bonuses = this.meta.bonuses();
    this.arsenal = new Arsenal(this.loadout);

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    configureRenderer(this.renderer);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setClearColor(COLORS.background, 1);
    container.appendChild(this.renderer.domElement);

    this.scene.background = new THREE.Color(COLORS.background);
    this.scene.add(this.arena.group);
    this.scene.add(this.pillars.group);
    this.reticle = new Reticle(this.scene);

    this.player = new Player(this.scene, this.physics);
    this.bullets = new Bullets(this.scene, this.physics);
    this.effects = new Effects(this.scene);
    this.enemyProjectiles = new EnemyProjectiles(this.scene, this.physics);
    this.waves = new WaveManager((order: SpawnOrder) => this.spawnFromWave(order));

    this.bullets.setSweepTest(this.sweepTest);
    // La cobertura vale para los dos bandos: el mismo test corta el tramo de las balas
    // del Jugador y el de los disparos enemigos.
    this.bullets.setBlockerTest(this.blockerTest);
    this.enemyProjectiles.setBlockerTest(this.blockerTest);
    this.bullets.setZoneSink((zone, center) => {
      this.effects.spawnFireZone(
        center,
        zone.radius,
        zone.duration,
        zone.tickDamage,
        zone.tickInterval,
        zone.element,
      );
    });

    this.input = new Input(this.renderer.domElement);
    this.hud = new Hud({
      onSwapWeapon: () => this.swapWeapon(),
      onToggleMute: () => this.toggleMute(),
    });
    this.menuOverlay = new MenuOverlay(this.meta);
    this.gameOverOverlay = new GameOverOverlay(this.meta);
    this.shopOverlay = new ShopOverlay(this.meta);
    this.settingsOverlay = new SettingsOverlay(this.audio, this.controls);
    if (TouchControls.shouldMount()) this.mountTouch();

    this.enemyContext = {
      player: this.player.position,
      dt: 0,
      physics: this.physics,
      pillars: this.pillars,
      fire: (from, direction, damage) => {
        this.enemyProjectiles.spawn(from, direction, damage);
        this.audio.enemyShot();
      },
      hasLineOfSight: (ax, az, bx, bz, radius) =>
        clearPath(ax, az, bx, bz, this.pillars.pillars, radius ?? 0),
    };

    this.input.onGesture = () => this.audio.unlock();
    // El cierre de los chips es una decision del jugador: se persiste desde aca.
    this.keyHints.onDismiss = () => this.controls.set("hintsDismissed", true);
    this.input.onDash = () => this.tryDash();
    this.input.onSwap = () => this.swapWeapon();
    this.input.onMute = () => this.toggleMute();
    this.input.onPause = () => this.togglePause();
    this.input.onRestart = () => {
      if (this.screen === "gameover") this.startRun(this.loadout);
    };

    window.addEventListener("resize", this.handleResize);
    this.handleResize();
    this.hud.setAudio(this.audio.isMuted);
  }

  static async create(container: HTMLElement): Promise<Game> {
    const physics = await Physics.create();
    const game = new Game(container, physics);
    game.renderLayer = await createRenderLayer(game.renderer, game.scene);
    await game.loadArt();
    return game;
  }

  private async loadArt(): Promise<void> {
    this.models = await loadActorModels();
    this.player.attachModel(cloneActorModel(this.models.player));
  }

  /** Capa tactil: sticks de marcha y apuntado, disparo, cambio de Arma y Pausa. */
  private mountTouch(): void {
    if (this.touch !== null) return;
    this.touch = new TouchControls(this.input, {
      onSwapWeapon: () => this.swapWeapon(),
      onPause: () => this.togglePause(),
      onDash: () => this.tryDash(),
      onGesture: () => this.audio.unlock(),
    });
  }

  start(): void {
    this.showMenu();
    this.renderer.setAnimationLoop(this.tick);
    if (import.meta.env.DEV) window.__NEON_DRIFT_DEBUG__ = this.debug();
  }

  private handleResize = (): void => {
    const { width, height } = viewportSize();
    this.renderer.setSize(width, height, false);
    this.cameraRig.resize(width, height);
    this.renderLayer?.setSize(width, height);
  };

  // ---------------------------------------------------------------- bucle

  private tick = (): void => {
    const now = performance.now() / 1000;
    const delta = this.lastNow === 0 ? 0 : now - this.lastNow;
    this.lastNow = now;
    const dt = Math.min(LOOP.maxDelta, Math.max(0, delta));
    this.time += dt;

    if (this.screen === "run" && !this.frozen) this.simulate(dt);
    this.renderFrame();
  };

  /** Todo frame sale por la capa de render (composer con bloom); sin ella, directo. */
  private renderFrame(): void {
    if (this.renderLayer) this.renderLayer.render(this.scene, this.cameraRig.camera);
    else this.renderer.render(this.scene, this.cameraRig.camera);
  }

  private simulate(dt: number): void {
    const state = this.state;
    state.elapsed += dt;
    // Relojes de las Mejoras temporizadas: sin esto, todo lo que el Jugador elige dura
    // la Run entera y la curva de dificultad deja de existir.
    this.levelUp.update(dt);
    this.updateAim();

    const speed = this.bonuses.speedMultiplier * this.levelUp.speedMultiplier;
    this.input.moveVector(this.moveVector);
    // Durante el dash manda la direccion capturada y la velocidad es fija: es una esquiva,
    // no una mejora de movimiento, asi que no hereda las Mejoras de velocidad.
    if (this.time < this.dashUntil) {
      this.moveVector.copy(this.dashDirection);
      this.player.move(this.moveVector, dt, this.physics, this.pillars, PLAYER.dashSpeed / PLAYER.speed);
    } else {
      this.player.move(this.moveVector, dt, this.physics, this.pillars, speed);
    }
    this.player.faceTowards(this.aimPoint);
    if (this.time < this.dashUntil) this.resolveNearMiss();

    this.enemyContext.dt = dt;
    // Los Hostiles se abren antes de decidir su movimiento; los pilares los resuelve advance.
    separateEnemies(this.enemies, dt);
    for (const enemy of [...this.enemies]) {
      if (enemy.dead) continue;
      enemy.step(this.enemyContext);
    }

    this.physics.step();

    // El click siempre dispara; el auto-fire solo cuando hay un Enemigo dentro de la forma
    // del arma, asi apuntar al vacio no llena la pantalla de balas ni de ruido.
    // En tactil el stick derecho es el gatillo: apuntar ya dispara, y FIRE queda para
    // disparar sin mover el stick. En escritorio el click sigue mandando.
    const stickAiming = this.input.touchAimDirection() !== null;
    const autoFire = this.controls.current.autoFire && (this.aimLocked || stickAiming);
    if (this.input.isFiring() || autoFire) this.fire();
    this.bullets.update(dt);
    this.resolveBulletHits();

    const ticks = this.effects.update(dt);
    for (const tick of ticks) this.damageRadius(tick.center, tick.radius, tick.damage, tick.element);

    for (const enemy of [...this.enemies]) {
      if (enemy.dead) continue;
      if (this.physics.touching(this.player.body, enemy.body)) this.hurtPlayer(enemy.damage);
    }
    this.state.updateChain(dt);
    this.collectLoot(dt);
    this.applyMultipliers();
    // La Quemadura tickea sola: el Hostil pierde vida aunque nadie lo vuelva a tocar.
    for (const enemy of [...this.enemies]) {
      if (enemy.dead) continue;
      const burn = tickElement(enemy.status, this.time);
      if (burn > 0) this.damageEnemy(enemy, burn);
    }
    this.updateDying(dt);

    const projectileDamage = this.enemyProjectiles.update(dt, this.player.position, PLAYER.radius);
    if (projectileDamage > 0) this.hurtPlayer(projectileDamage);

    this.flushPendingSpawns();
    this.waves.update(dt, this.enemies.length);
    if (this.waves.waveChanged) {
      state.wave = this.waves.wave;
      this.audio.wave();
    }

    const maxShield = PLAYER.shield + this.bonuses.shieldBonus + this.levelUp.shieldBonus;
    state.updateShield(
      dt,
      maxShield,
      PLAYER.shieldRegenRate,
      PLAYER.shieldRegenDelay * this.bonuses.regenMultiplier,
    );
    this.player.setShield(maxShield > 0 ? state.shield / maxShield : 0);
    this.player.setInvulnerable(this.time < this.invulnerableUntil || this.time < this.graceUntil);
    this.player.syncVisual(this.time);
    this.cameraRig.follow(this.player.position, dt);
    this.reticle.update(dt);
    this.updateTutorial();
    this.updateThreats();
    this.touch?.setDashCooling(this.time < this.dashReadyAt);
    this.syncHudState();
  }

  private syncHudState(): void {
    const state = this.state;
    state.enemies = this.enemies.length;
    state.bullets = this.bullets.count;
    state.playerX = this.player.position.x;
    state.playerZ = this.player.position.z;
    state.activeWeapon = this.arsenal.activeIndex;
    const [first, second] = this.arsenal.weapons;
    state.weapons = [
      { name: first.name, cooldown: first.cooldownLeft(this.time) },
      { name: second.name, cooldown: second.cooldownLeft(this.time) },
    ];
    // Lo visible se calcula antes de publicar: el snapshot es lo que leen HUD y gate.
    const buffs: Array<{ id: string; name: string; remaining: number; duration: number }> =
      this.levelUp.activeTimed();
    if (this.time < this.overdriveUntil) {
      buffs.push({
        id: "overdrive",
        name: "Overdrive",
        remaining: this.overdriveUntil - this.time,
        duration: LOOT.overdriveDuration,
      });
    }
    state.buffs = buffs;
    state.horde = this.waves.hordeActive ? this.waves.hordeLabel : null;
    this.publish();
    this.hud.update(state.snapshot());
  }

  private publish(): void {
    window.__NEON_DRIFT__ = this.state.snapshot();
  }

  private updateAim(): void {
    this.grabAimPoint();

    // Iman: el apuntado se pega al objetivo dentro del cono y la reticula lo muestra.
    // Mueve el punto de apuntado, nunca la trayectoria del proyectil.
    this.aimLocked = this.assistTarget();
    // El objetivo tambien decide el auto-fire (es tener algo a tiro), pero el iman que mueve
    // el apuntado se puede apagar en Ajustes: son dos ayudas distintas.
    if (this.aimLocked && this.controls.current.aimAssist) this.aimPoint.copy(this.assistPoint);
    this.reticle.setAim(this.aimPoint, this.aimLocked);
  }

  /** Punto de apuntado crudo: el mouse por raycast, o el stick tactil con caida a la marcha. */
  private grabAimPoint(): void {
    // El mouse recupera el mando apenas se mueve: en un portatil con pantalla tactil, tocar
    // el stick de apuntado dejaba el apuntado por stick hasta el proximo Run.
    if (this.input.consumeMouseMoved()) this.touchAiming = false;

    const stick = this.input.touchAimDirection();
    if (stick) {
      this.aimOffset.set(stick.x, 0, stick.y).normalize();
      this.touchAiming = true;
    } else if (this.touchAiming) {
      // Sin dedo en el stick de apuntado el tiro sigue la marcha; si el Jugador
      // esta quieto conserva la ultima direccion. Asi se juega con un pulgar.
      const walk = this.input.touchMoveDirection();
      if (walk) this.aimOffset.set(walk.x, 0, walk.y).normalize();
    }

    if (this.touchAiming) {
      this.aimPoint.copy(this.player.position).addScaledVector(this.aimOffset, RUNTIME.aimDistance);
      return;
    }
    this.raycaster.setFromCamera(this.input.pointer, this.cameraRig.camera);
    if (this.raycaster.ray.intersectPlane(this.aimPlane, this.rayHit)) this.aimPoint.copy(this.rayHit);
  }

  /**
   * Busca el objetivo del iman y lo deja en `assistPoint`. Devuelve false si no hay nadie
   * dentro del cono y del alcance del arma: en ese caso no se dispara solo ni se engancha.
   *
   * En armas de cono o de area no alcanza con el mas cercano: apuntar al centro del grupo es
   * lo que hace que Electric y Flame se sientan generosas.
   */
  private assistTarget(): boolean {
    const spec = WEAPONS[this.arsenal.active.id];
    const origin = this.player.position;
    const aim = this.player.aimDirection(this.aimPoint);
    const coneHalf = "halfAngle" in spec ? spec.halfAngle : 0;
    const half = Math.max((CONTROLS.assistHalfAngleDegrees * Math.PI) / 180, coneHalf);
    const cosLimit = Math.cos(half);
    const range = spec.range + CONTROLS.assistRadiusMargin;
    const grouped = "halfAngle" in spec || "blastRadius" in spec || "zoneRadius" in spec;

    let best: Enemy | null = null;
    let bestDistance = Infinity;
    let centreX = 0;
    let centreZ = 0;
    let count = 0;
    for (const enemy of this.enemies) {
      if (enemy.dead) continue;
      const dx = enemy.position.x - origin.x;
      const dz = enemy.position.z - origin.z;
      const distance = Math.hypot(dx, dz);
      if (distance > range || distance < 1e-3) continue;
      if ((dx * aim.x + dz * aim.z) / distance < cosLimit) continue;
      if (distance < bestDistance) {
        bestDistance = distance;
        best = enemy;
      }
      centreX += enemy.position.x;
      centreZ += enemy.position.z;
      count += 1;
    }
    if (best === null) return false;
    if (grouped && count > 1) this.assistPoint.set(centreX / count, 0, centreZ / count);
    else this.assistPoint.set(best.position.x, 0, best.position.z);
    return true;
  }

  // ---------------------------------------------------------------- combate
  /**
   * Primera Run: tres objetivos que se tildan solos. Si el jugador cierra la tarjeta se da
   * por vista y no vuelve; si los cumple todos, desaparece sola.
   */
  private updateTutorial(): void {
    if (!this.tutorialShown) return;
    if (!this.tutorial.isVisible()) {
      this.tutorialShown = false;
      this.controls.set("tutorialDone", true);
      return;
    }
    const goals = {
      move: this.player.position.distanceTo(this.tutorialSpawn) > TUTORIAL.moveDistance,
      kills: this.state.kills >= TUTORIAL.kills,
      swap: this.tutorialSwapped,
    };
    this.tutorial.setGoals(goals);
    if (!goals.move || !goals.kills || !goals.swap) return;
    this.tutorialShown = false;
    this.tutorial.hide();
    this.controls.set("tutorialDone", true);
  }

  /**
   * Aviso de lo que quedo fuera de cuadro: la camara muestra un tercio de la Arena y los
   * Enemigos aparecen lejos, asi que sin flechas la amenaza llega sin anuncio.
   */
  private updateThreats(): void {
    if (!this.controls.current.threatArrows) {
      this.threats.hide();
      return;
    }
    const halfWidth = this.cameraRig.viewHalfWidth;
    const halfDepth = this.cameraRig.viewHalfDepth;
    const camera = this.cameraRig.camera.position;
    const list: Threat[] = [];
    for (const enemy of this.enemies) {
      if (enemy.dead) continue;
      const x = (enemy.position.x - camera.x) / halfWidth;
      const z = (enemy.position.z - camera.z) / halfDepth;
      // Adentro del encuadre no hace falta aviso: ya se ve.
      if (Math.abs(x) <= 1 && Math.abs(z) <= 1) continue;
      // En pantalla +z cae hacia abajo, porque la camara mira con el arriba en -z.
      list.push({ x, y: z, kind: enemy.kind });
      if (list.length >= 8) break;
    }
    this.threats.update(list);
  }

  private fire(): void {
    // Hot-Swap: el primer disparo tras el relevo pega mas. Se lee y se limpia aca, asi el
    // bonus no sobrevive al disparo que lo uso.
    this.shotBonus = this.time < this.hotSwapUntil ? COMBO.hotSwapDamage : 1;
    const weapon = this.arsenal.active;
    const spec = WEAPONS[weapon.id];
    const direction = this.player.aimDirection(this.aimPoint);
    const origin = this.player.position.clone();
    origin.y = RUNTIME.projectileHeight;
    origin.addScaledVector(direction, PLAYER.radius + spec.radius + RUNTIME.spawnMargin);
    const fan = this.levelUp.has("triple-shot")
      ? [-RUNTIME.tripleSpread, 0, RUNTIME.tripleSpread]
      : [0];
    if (fan.length > 1) this.arsenal.fireFan(this, origin, direction, fan, this.time);
    else this.arsenal.fire(this, origin, direction, this.time);
    this.shotBonus = 1;
  }

  spawnProjectile(spec: ProjectileSpec): void {
    if (this.bullets.count >= GAME.maxProjectiles) return;
    if (this.shotBonus !== 1) spec.damage *= this.shotBonus;
    // La Evolucion regala propiedades de proyectil; el dano ya viaja en los multiplicadores.
    const evolution = this.arsenal.active.evolution;
    if (evolution !== null) {
      if (evolution.pierce === true) spec.pierce = true;
      if (evolution.bounce === true) spec.bounce = true;
      if (evolution.blastRadius !== undefined) spec.blastRadius = evolution.blastRadius;
      if (evolution.rangeMul !== undefined) spec.range *= evolution.rangeMul;
    }
    if (!spec.pierce) spec.pierce = this.levelUp.has("piercing-shots");
    if (!spec.bounce) spec.bounce = this.levelUp.has("bouncing-shots");
    this.bullets.spawn(spec);
  }

  damageCone(
    origin: THREE.Vector3,
    direction: THREE.Vector3,
    range: number,
    halfAngle: number,
    damage: number,
    element?: ElementKind,
  ): number {
    const cosLimit = Math.cos(halfAngle);
    const evolution = this.arsenal.active.evolution;
    const reach = range * (evolution?.rangeMul ?? 1);
    let hits = 0;
    for (const enemy of [...this.enemies]) {
      if (enemy.dead) continue;
      const dx = enemy.position.x - origin.x;
      const dz = enemy.position.z - origin.z;
      const distance = Math.hypot(dx, dz);
      if (distance > reach + enemy.radius) continue;
      if (distance >= 1e-4 && (dx * direction.x + dz * direction.z) / distance < cosLimit) continue;
      this.damageEnemy(enemy, damage * this.shotBonus);
      // El estado se aplica despues: el golpe que electrifica no cobra su propia vulnerabilidad.
      if (element && !enemy.dead) applyElement(enemy.status, element, this.time);
      hits += 1;
    }
    return hits;
  }

  damageRadius(
    center: THREE.Vector3,
    radius: number,
    damage: number,
    element?: ElementKind,
  ): number {
    let hits = 0;
    for (const enemy of [...this.enemies]) {
      if (enemy.dead) continue;
      if (Math.hypot(enemy.position.x - center.x, enemy.position.z - center.z) > radius + enemy.radius) continue;
      this.damageEnemy(enemy, damage);
      if (element && !enemy.dead) applyElement(enemy.status, element, this.time);
      hits += 1;
    }
    return hits;
  }

  onFire(id: WeaponId): void {
    this.audio.weapon(id);
  }

  private readonly sweepTest: SweepTest = (from, to, radius, ignore) =>
    this.physics.castBall(from, to, radius, (collider) => {
      const enemy = this.enemiesByHandle.get(collider.handle);
      return enemy !== undefined && !ignore.has(collider.handle);
    });

  /**
   * Donde un Pilar corta el tramo, como fraccion. Es la misma respuesta para las balas
   * del Jugador y para los disparos enemigos: la cobertura no elige bando.
   */
  private readonly blockerTest: BlockerTest = (from, to, radius) =>
    firstBlockedFraction(from.x, from.z, to.x, to.z, this.pillars.pillars, radius ?? 0);

  private resolveBulletHits(): void {
    const hits = this.bullets.drainHits();
    for (const hit of hits) {
      if (hit.blastRadius) {
        const direct = this.enemiesByHandle.get(hit.handle);
        // La granada es armamento explosivo: si el impacto directo cae sobre un estado,
        // lo cobra antes de repartir el area.
        if (direct && !hit.element) this.detonateStatuses(direct, hit.damage);
        this.effects.spawnBlast(hit.position, hit.blastRadius);
        this.damageRadius(hit.position, hit.blastRadius, hit.damage);
        this.audio.kill();
        continue;
      }
      const enemy = this.enemiesByHandle.get(hit.handle);
      if (!enemy) continue;
      // Se lee el estado ANTES del golpe: si este lo mata, la detonacion igual ocurre.
      if (!hit.element) this.detonateStatuses(enemy, hit.damage);
      this.damageEnemy(enemy, hit.damage);
      if (hit.element && !enemy.dead) applyElement(enemy.status, hit.element, this.time);
    }
  }

  /**
   * Lo que un detonador cobra al pegarle a un Hostil con estado encendido:
   * Combustion si arde, Arco en Cadena si esta electrificado. Los aplicadores
   * (Lanzallamas, Electrico) no pasan por aca: ellos dejan el estado, no lo cobran.
   */
  private detonateStatuses(enemy: Enemy, hitDamage: number): void {
    if (isBurning(enemy.status, this.time)) this.combust(enemy.position);
    if (isShocked(enemy.status, this.time)) this.chainArc(enemy, hitDamage);
  }

  /** Combustion: detonacion termica en area sobre un Hostil que arde. */
  private combust(position: THREE.Vector3): void {
    if (this.time < this.combustionReadyAt) return;
    this.combustionReadyAt = this.time + ELEMENTAL.combustionCooldown;
    this.effects.spawnBlast(position, ELEMENTAL.combustionRadius);
    this.damageRadius(position, ELEMENTAL.combustionRadius, ELEMENTAL.combustionDamage);
    this.audio.kill();
  }

  /** Arco en Cadena: desde un electrificado hacia los Hostiles mas cercanos. */
  private chainArc(source: Enemy, hitDamage: number): void {
    if (this.time < this.chainReadyAt) return;
    const targets = this.enemies
      .filter(
        (candidate) =>
          !candidate.dead &&
          candidate !== source &&
          Math.hypot(
            candidate.position.x - source.position.x,
            candidate.position.z - source.position.z,
          ) <= ELEMENTAL.chainRadius,
      )
      .slice(0, ELEMENTAL.chainTargets);
    if (targets.length === 0) return;
    this.chainReadyAt = this.time + ELEMENTAL.chainCooldown;
    const damage = hitDamage * ELEMENTAL.chainDamageRatio;
    for (const target of targets) {
      this.effects.spawnArc(source.position, target.position);
      this.damageEnemy(target, damage);
    }
  }

  private damageEnemy(enemy: Enemy, amount: number): void {
    if (enemy.dead) return;
    const position = enemy.position.clone();
    // Electrificado vuelve vulnerable a todo lo que recibe, sin importar la fuente.
    const scaled = isShocked(enemy.status, this.time)
      ? amount * ELEMENTAL.shockVulnerability
      : amount;
    const killed = enemy.hit(scaled);
    if (!killed) {
      this.audio.hit();
      return;
    }
    this.enemiesByHandle.delete(enemy.colliderHandle);
    const index = this.enemies.indexOf(enemy);
    if (index >= 0) this.enemies.splice(index, 1);
    this.dying.push({ enemy, elapsed: 0 });
    this.onKill(position, enemy);
  }

  private onKill(position: THREE.Vector3, enemy: Enemy): void {
    this.audio.kill();
    // La Racha se cuenta al matar pero se COBRA al recoger: hay que ir a buscarlo.
    this.state.registerChainKill();
    this.dropLoot(position, enemy);
    if (this.levelUp.has("explosion-on-kill")) {
      this.damageRadius(position, POWERUP_TUNING.explosionRadius, POWERUP_TUNING.explosionDamage);
      this.effects.spawnBlast(position, POWERUP_TUNING.explosionRadius);
    }
    if (this.state.registerKill()) this.openLevelUp();
  }

  /** Suelta el Botin de un Hostil: Creditos, y con suerte Reparacion o Overdrive. */
  private dropLoot(position: THREE.Vector3, enemy: Enemy): void {
    const elite = enemy.elite !== null;
    const tank = enemy.kind === "tank";
    const min = elite ? LOOT.eliteCoinsMin : tank ? LOOT.tankCoinsMin : LOOT.coinsMin;
    const max = elite ? LOOT.eliteCoinsMax : tank ? LOOT.tankCoinsMax : LOOT.coinsMax;
    const amount = min + Math.floor(Math.random() * (max - min + 1));
    // Se abre en abanico para que se vea que hay varias piezas, no un punto.
    const spread = RUNTIME.lootSpread;
    for (let index = 0; index < amount; index += 1) {
      const angle = (index / Math.max(1, amount)) * Math.PI * 2;
      this.loot.spawn(
        "credits",
        new THREE.Vector3(
          position.x + Math.cos(angle) * spread,
          0,
          position.z + Math.sin(angle) * spread,
        ),
        1,
      );
    }
    const hurt = this.state.hp < this.state.maxHp * 0.5;
    if (Math.random() < (hurt ? LOOT.repairChanceHurt : LOOT.repairChance)) {
      this.loot.spawn("repair", position, 1);
    }
    const capsule = elite ? 1 : tank ? LOOT.overdriveTankChance : LOOT.overdriveChance;
    if (Math.random() < capsule) this.loot.spawn("overdrive", position, 1);
  }

  /** Lo que el Jugador acaba de pisar: aca se cobra la Racha y se aplican los efectos. */
  private collectLoot(dt: number): void {
    for (const picked of this.loot.update(dt, this.player.position, this.time)) {
      if (picked.kind === "credits") {
        this.state.coins += Math.round(picked.amount * this.state.comboMultiplier);
        this.audio.coin();
        continue;
      }
      if (picked.kind === "repair") {
        this.state.heal(LOOT.repairAmount);
        continue;
      }
      // Capsula Overdrive: estado corto, escudo lleno y un aviso en el HUD.
      this.overdriveUntil = this.time + LOOT.overdriveDuration;
      this.state.shield = this.maxShield();
      this.audio.levelUp();
    }
  }

  private updateDying(dt: number): void {
    for (const entry of [...this.dying]) {
      entry.elapsed += dt;
      entry.enemy.step(this.enemyContext);
      if (entry.elapsed < RUNTIME.deathFade) continue;
      entry.enemy.dispose(this.scene, this.physics);
      const index = this.dying.indexOf(entry);
      if (index >= 0) this.dying.splice(index, 1);
    }
  }

  /**
   * Dano al Jugador. `ignoreGrace` lo usa solo el gancho de test: mide las reglas de dano y
   * de escudo sin esperar la ventana de gracia del arranque. Los i-frames se respetan igual.
   */
  private hurtPlayer(amount: number, ignoreGrace = false): void {
    if (!this.state.alive) return;
    if (this.time < this.invulnerableUntil) return;
    if (!ignoreGrace && this.time < this.graceUntil) return;
    if (this.tempShield) {
      this.tempShield = false;
      this.invulnerableUntil = this.time + PLAYER.iFrames;
      this.audio.hit();
      return;
    }
    const hpBefore = this.state.hp;
    const dealt = this.state.damage(amount);
    // Si el Escudo lo absorbio, la Racha baja un escalon; si toco la Vida, se pierde entera.
    if (dealt > 0) this.state.breakChain(this.state.hp < hpBefore);
    this.invulnerableUntil = this.time + PLAYER.iFrames;
    if (dealt > 0) this.audio.damage();
    if (!this.state.alive) this.endRun();
  }

  // ---------------------------------------------------------------- oleadas

  private spawnFromWave(order: SpawnOrder): void {
    // Los primeros segundos el goteo entra al encuadre: el que recien empieza tiene que VER
    // de donde viene la amenaza, no adivinarla.
    const early = this.state.elapsed < CONTROLS.visibleSpawnWindow;
    const point = this.spawnPoint(early ? RUNTIME.visibleSpawnDistance : undefined);
    // El aviso se planta YA en el punto definitivo: el anillo no miente sobre donde entra.
    this.effects.spawnTelegraph(point, ENEMY.tank.radius, WAVES.spawnTelegraph);
    this.pendingSpawns.push({
      kind: order.kind,
      statScale: order.statScale,
      elite: order.elite,
      x: point.x,
      z: point.z,
      at: this.time + WAVES.spawnTelegraph,
    });
  }

  /** Cierra los avisos cuyo momento llego: recien aca existe el Hostil. */
  private flushPendingSpawns(): void {
    for (let index = this.pendingSpawns.length - 1; index >= 0; index -= 1) {
      const pending = this.pendingSpawns[index];
      if (this.time < pending.at) continue;
      this.pendingSpawns.splice(index, 1);
      this.addEnemy(pending.kind, pending.x, pending.z, pending.statScale, pending.elite);
    }
  }

  /** Punto de aparicion: fuera del encuadre salvo que se pida una distancia. */
  private spawnPoint(distance?: number): THREE.Vector3 {
    const reach =
      distance ??
      Math.max(
        this.cameraRig.viewRadius() + RUNTIME.enemySpawnMargin,
        ENEMY.shooter.preferredDistance + RUNTIME.enemySpawnMargin,
      );
    const angle = Math.random() * Math.PI * 2;
    const limitX = ARENA.width / 2 - ENEMY.tank.radius;
    const limitZ = ARENA.depth / 2 - ENEMY.tank.radius;
    return new THREE.Vector3(
      Math.max(-limitX, Math.min(limitX, this.player.position.x + Math.cos(angle) * reach)),
      0,
      Math.max(-limitZ, Math.min(limitZ, this.player.position.z + Math.sin(angle) * reach)),
    );
  }

  private spawnEnemy(kind: EnemyKind, distance?: number, statScale = this.waves.statScale): void {
    const point = this.spawnPoint(distance);
    this.addEnemy(kind, point.x, point.z, statScale, null);
  }


  /** Crea un Enemigo en un punto del plano, ya fuera de los Pilares. */
  private addEnemy(
    kind: EnemyKind,
    x: number,
    z: number,
    statScale: number,
    elite: EliteKind | null = null,
  ): Enemy | null {
    if (this.enemies.length >= GAME.maxEnemies) return null;
    const enemy = createEnemy(kind, this.scene, this.physics, x, z, statScale);
    if (elite) enemy.setElite(elite);
    // Siempre un clon: un mismo Object3D no puede estar en dos lugares, y el acento
    // emisivo de faccion se copia por instancia (el flash de golpe es de cada Enemigo).
    enemy.setModel(cloneActorModel(this.models[enemy.kind]));
    this.pillars.resolve(enemy.position, enemy.radius);
    this.physics.move(enemy.body, enemy.position.x, enemy.radius, enemy.position.z);
    this.enemies.push(enemy);
    this.enemiesByHandle.set(enemy.colliderHandle, enemy);
    return enemy;
  }

  // ---------------------------------------------------------------- power-ups

  private openLevelUp(): void {
    if (!this.state.alive || this.state.levelingUp) return;
    this.state.levelingUp = true;
    this.frozen = true;
    this.threats.hide();
    this.touch?.release();
    this.audio.levelUp();
    document.body.dataset.screen = "levelup";
    this.levelUpOverlay.show(this.state.level, this.buildOffer(), (id: PowerUpId) =>
      this.pickPowerUp(id),
    );
    this.publish();
  }

  /**
   * Tres cartas: las Mejoras de siempre y, cuando toca, una Evolucion de las Armas
   * equipadas en lugar de la ultima. No se ofrecen dos veces ni por un Arma que no
   * esta en el Loadout.
   */
  private buildOffer(): PowerUpOffer[] {
    const offers = this.levelUp.offer();
    if (this.state.level < EVOLUTION_MIN_LEVEL) return offers;
    const eligible = EVOLUTIONS.filter(
      (evolution) =>
        this.arsenal.weapons.some(
          (weapon) => weapon.id === evolution.weapon && weapon.evolution === null,
        ),
    );
    if (eligible.length === 0) return offers;
    const chosen = eligible[Math.floor(Math.random() * eligible.length)];
    const replaced = offers.slice(0, Math.max(0, offers.length - 1));
    replaced.push({
      id: ("evo:" + chosen.id) as PowerUpId,
      name: chosen.name,
      blurb: chosen.blurb,
    });
    return replaced;
  }

  private pickPowerUp(id: PowerUpId): void {
    const raw = String(id);
    if (raw.startsWith("evo:")) {
      this.applyEvolution(raw.slice(4));
      this.state.completeLevel();
      this.state.levelingUp = false;
      this.levelUpOverlay.hide();
      this.frozen = false;
      document.body.dataset.screen = "run";
      this.syncHudState();
      return;
    }
    this.levelUp.pick(id);
    if (id === "shield-boost") this.state.shield = this.maxShield();
    if (id === "temp-shield") this.tempShield = true;
    this.applyMultipliers();
    this.state.completeLevel();
    this.state.levelingUp = false;
    this.levelUpOverlay.hide();
    this.frozen = false;
    document.body.dataset.screen = "run";
    this.syncHudState();
  }

  /** Aplica una Evolucion a su Arma si esta en el Loadout. */
  private applyEvolution(evolutionId: string): void {
    const evolution = EVOLUTIONS.find((entry) => entry.id === evolutionId);
    if (evolution === undefined) return;
    const weapon = this.arsenal.weapons.find((entry) => entry.id === evolution.weapon);
    if (weapon === undefined) return;
    weapon.applyEvolution(evolution);
    this.applyMultipliers();
  }

  private maxShield(): number {
    return PLAYER.shield + this.bonuses.shieldBonus + this.levelUp.shieldBonus;
  }

  private applyMultipliers(): void {
    // El Overdrive se lee del reloj: cuando vence, los multiplicadores vuelven solos.
    const overdrive = this.time < this.overdriveUntil;
    const damage = overdrive ? LOOT.overdriveDamage : 1;
    const cadence = overdrive ? LOOT.overdriveCadence : 1;
    // Los multiplicadores son POR ARMA: solo la Evolucion de esa Arma la cambia.
    const damageBase = this.bonuses.damageMultiplier * this.levelUp.damageMultiplier * damage;
    const cadenceBase = this.bonuses.cadenceMultiplier * this.levelUp.cadenceMultiplier * cadence;
    for (const weapon of this.arsenal.weapons) {
      weapon.setDamageMultiplier(damageBase * (weapon.evolution?.damageMul ?? 1));
      weapon.setCadenceMultiplier(cadenceBase * (weapon.evolution?.cadenceMul ?? 1));
    }
  }

  // ---------------------------------------------------------------- flujo

  private showMenu(): void {
    this.screen = "menu";
    this.frozen = false;
    this.reticle.setVisible(false);
    this.tutorial.hide();
    this.keyHints.hide();
    this.threats.hide();
    this.setHudVisible(false);
    this.menuOverlay.hide();
    this.menuOverlay.show(
      (loadout: [WeaponId, WeaponId]) => this.startRun(loadout),
      () => this.openSettings(() => this.showMenu()),
    );
    this.audio.playMenu();
    document.body.dataset.screen = "menu";
  }

  startRun(loadout?: [WeaponId, WeaponId]): void {
    this.loadout = loadout ? [...loadout] : this.loadout;
    this.screen = "run";
    this.frozen = false;
    this.touchAiming = false;
    this.touch?.release();
    this.controls.countRun();
    // Onboarding: la tarjeta de objetivos en la primera Run y los chips de teclas en las
    // primeras tres, hasta que el jugador los cierre.
    this.tutorialSwapped = false;
    this.tutorialShown = !this.controls.current.tutorialDone;
    if (this.tutorialShown) this.tutorial.show();
    if (this.controls.showHints) this.keyHints.show();
    else this.keyHints.hide();
    this.threats.setEnabled(this.controls.current.threatArrows);
    this.tempShield = false;
    // Arranque amable: unos segundos sin dano para leer la pantalla antes de que apriete.
    this.graceUntil = this.time + PLAYER.spawnIFrames;
    this.invulnerableUntil = 0;
    this.dashUntil = 0;
    this.dashReadyAt = 0;
    this.combustionReadyAt = 0;
    this.chainReadyAt = 0;
    // Los avisos de la Run anterior no sobreviven al reinicio.
    this.pendingSpawns.length = 0;
    this.nearMissUsed = false;
    this.nearMisses = 0;
    this.hotSwapUntil = 0;
    this.hotSwapReadyAt = 0;
    this.shotBonus = 1;
    this.overdriveUntil = 0;
    this.loot.clear();
    this.state.reset();
    this.levelUp.reset();
    this.bonuses = this.meta.bonuses();
    this.arsenal = new Arsenal(this.loadout);
    this.applyMultipliers();
    this.state.maxShield = this.maxShield();
    this.state.shield = this.state.maxShield;
    this.clearWorld();
    this.pillars.generate();
    this.player.reset();
    this.tutorialSpawn.copy(this.player.position);
    this.cameraRig.snap(this.player.position);
    this.waves.reset();
    this.bullets.clear();
    this.effects.clear();
    this.enemyProjectiles.clear();
    this.menuOverlay.hide();
    this.gameOverOverlay.hide();
    this.levelUpOverlay.hide();
    this.pauseOverlay.hide();
    this.setHudVisible(true);
    this.audio.playBattle();
    this.input.clear();
    document.body.dataset.screen = "run";
    this.publish();
    this.syncHudState();
  }

  private clearWorld(): void {
    for (const enemy of this.enemies) enemy.dispose(this.scene, this.physics);
    for (const entry of this.dying) entry.enemy.dispose(this.scene, this.physics);
    this.enemies.length = 0;
    this.dying.length = 0;
    this.enemiesByHandle.clear();
  }

  private endRun(): void {
    this.reticle.setVisible(false);
    this.loot.clear();
    this.tutorial.hide();
    this.keyHints.hide();
    this.threats.hide();
    this.screen = "gameover";
    this.frozen = false;
    this.touchAiming = false;
    this.touch?.release();
    this.state.paused = false;
    this.meta.addCoins(this.state.coins);
    this.setHudVisible(false);
    this.pauseOverlay.hide();
    this.levelUpOverlay.hide();
    this.lastSummary = {
      wave: this.state.wave,
      level: this.state.level,
      kills: this.state.kills,
      runCoins: this.state.coins,
      totalCoins: this.meta.coins,
    };
    this.showGameOver();
    document.body.dataset.screen = "gameover";
    this.input.clear();
    this.publish();
  }

  private showGameOver(): void {
    if (!this.lastSummary) return;
    this.gameOverOverlay.show(this.lastSummary, {
      restart: () => this.startRun(this.loadout),
      menu: () => this.showMenu(),
      shop: () => this.openShop(),
    });
  }

  private openShop(): void {
    this.gameOverOverlay.hide();
    document.body.dataset.screen = "shop";
    this.shopOverlay.show(() => {
      this.shopOverlay.hide();
      this.showGameOver();
      document.body.dataset.screen = "gameover";
    });
  }

  private openSettings(returnTo: () => void): void {
    this.settingsReturn = returnTo;
    this.settingsOverlay.show(() => {
      this.settingsOverlay.hide();
      const back = this.settingsReturn;
      this.settingsReturn = null;
      back?.();
    });
  }

  private togglePause(): void {
    if (this.screen !== "run" || this.state.levelingUp) return;
    this.frozen = !this.frozen;
    this.state.paused = this.frozen;
    if (this.frozen) this.threats.hide();
    this.touch?.release();
    this.input.clear();
    if (this.frozen) {
      document.body.dataset.screen = "pause";
      this.pauseOverlay.show({
        resume: () => this.togglePause(),
        menu: () => {
          this.pauseOverlay.hide();
          this.showMenu();
        },
        settings: () => this.openSettings(() => {
          this.pauseOverlay.show({
            resume: () => this.togglePause(),
            menu: () => {
              this.pauseOverlay.hide();
              this.showMenu();
            },
            settings: () => undefined,
          });
        }),
      });
    } else {
      this.pauseOverlay.hide();
      document.body.dataset.screen = "run";
    }
    this.publish();
  }

  private swapWeapon(): void {
    if (this.screen !== "run" || this.frozen) return;
    this.tutorialSwapped = true;
    this.arsenal.swap();
    this.state.activeWeapon = this.arsenal.activeIndex;
    // Hot-Swap: el relevo arma la ventana del disparo potenciado, si ya se enfrio.
    if (this.time >= this.hotSwapReadyAt) {
      this.hotSwapUntil = this.time + COMBO.hotSwapWindow;
      this.hotSwapReadyAt = this.time + COMBO.hotSwapCooldown;
    }
    this.syncHudState();
  }

  /**
   * Esquive al Limite: pasar rozando a un Hostil durante la Esquiva devuelve movilidad,
   * escudo y ventana de Racha. Se cobra una sola vez por Esquiva; si no, atravesar una
   * horda seria una fuente infinita de escudo.
   */
  private resolveNearMiss(): void {
    if (this.nearMissUsed) return;
    for (const enemy of this.enemies) {
      if (enemy.dead) continue;
      const distance = Math.hypot(
        enemy.position.x - this.player.position.x,
        enemy.position.z - this.player.position.z,
      );
      if (distance > COMBO.nearMissRadius + enemy.radius) continue;
      this.nearMissUsed = true;
      this.nearMisses += 1;
      this.dashReadyAt = Math.max(0, this.dashReadyAt - COMBO.nearMissCooldownRefund);
      this.state.shield = Math.min(this.maxShield(), this.state.shield + COMBO.nearMissShield);
      this.state.extendChain(COMBO.nearMissExtension);
      this.effects.spawnBlast(this.player.position, COMBO.nearMissRadius);
      return;
    }
  }

  private toggleMute(): void {
    const muted = this.audio.toggleMute();
    this.hud.setAudio(muted);
  }

  /**
   * Esquiva: impulso corto en la direccion de la marcha, o retroceso respecto del apuntado
   * si el Jugador esta quieto. Nunca embiste: el dash es una salida, no un ataque gratis.
   */
  private tryDash(): void {
    if (this.screen !== "run" || this.frozen) return;
    if (this.time < this.dashReadyAt) return;
    this.input.moveVector(this.moveVector);
    if (this.moveVector.lengthSq() > 0) {
      this.dashDirection.copy(this.moveVector).normalize();
    } else {
      const aim = this.player.aimDirection(this.aimPoint);
      this.dashDirection.set(-aim.x, -aim.z);
    }
    this.dashUntil = this.time + PLAYER.dashDuration;
    this.dashReadyAt = this.time + PLAYER.dashCooldown;
    this.nearMissUsed = false;
    // La invulnerabilidad es la gracia del dash: es la unica forma de salir de un cerco sin dano.
    this.invulnerableUntil = Math.max(this.invulnerableUntil, this.time + PLAYER.dashIFrames);
  }

  private setHudVisible(visible: boolean): void {
    const root = document.getElementById("hud");
    if (root) root.hidden = !visible;
  }

  // ---------------------------------------------------------------- debug

  private debug(): GameDebug {
    return {
      screen: () => this.screen,
      state: () => this.state.snapshot(),
      start: (loadout) => this.startRun(loadout),
      spawnEnemy: (kind, distance) => this.spawnEnemy(kind, distance),
      enemyKinds: () => this.enemies.filter((enemy) => !enemy.dead).map((enemy) => enemy.kind),
      renderNow: () => this.renderFrame(),
      enableTouch: () => this.mountTouch(),
      aimDirection: () => {
        const direction = this.aimPoint.clone().sub(this.player.position);
        direction.y = 0;
        direction.normalize();
        return { x: direction.x, z: direction.z };
      },
      spawnEnemyAt: (kind, x, z, elite) =>
        this.addEnemy(kind, x, z, this.waves.statScale, elite ?? null)?.id ?? -1,
      bulletPositions: () => this.bullets.positions(),
      autoFire: (on?: boolean) => {
        if (on !== undefined) this.controls.set("autoFire", on);
        return this.controls.current.autoFire;
      },
      aimLocked: () => this.aimLocked,
      dashState: () => ({
        ready: this.time >= this.dashReadyAt,
        active: this.time < this.dashUntil,
        remaining: Math.max(0, this.dashReadyAt - this.time),
      }),
      nearMisses: () => this.nearMisses,
      artStatus: () => ({
        player: this.player.hasModel(),
        enemies: this.enemies.length,
        enemiesWithModel: this.enemies.filter((enemy) => enemy.usesShipModel()).length,
      }),
      enemyRimPoint: (kind) => {
        const candidates = this.enemies.filter((enemy) => !enemy.dead && (kind ? enemy.kind === kind : true));
        if (candidates.length === 0) return null;
        const target = candidates.reduce((closest, enemy) =>
          enemy.position.distanceTo(this.player.position) < closest.position.distanceTo(this.player.position)
            ? enemy
            : closest,
        );
        const point = target.position.clone();
        point.y = RUNTIME.enemyScreenHeight;
        point.x += target.radius;
        const projected = point.project(this.cameraRig.camera);
        if (Math.abs(projected.x) > 0.9 || Math.abs(projected.y) > 0.9) return null;
        return {
      x: ((projected.x + 1) / 2) * viewportSize().width,
      y: ((1 - projected.y) / 2) * viewportSize().height,
        };
      },
      grantCoins: (amount) => {
        this.state.coins += amount;
      },
      hurtPlayer: (amount) => this.hurtPlayer(amount, true),
      forceLevelUp: () => this.openLevelUp(),
      setWave: (wave) => {
        this.waves.wave = Math.max(1, Math.floor(wave));
        this.state.wave = this.waves.wave;
      },
      swapWeapon: () => this.swapWeapon(),
      pillars: () =>
        this.pillars.pillars.map((pillar) => ({
          x: pillar.x,
          z: pillar.z,
          halfX: pillar.halfX,
          halfZ: pillar.halfZ,
        })),
      hasLineOfSight: (ax, az, bx, bz, radius) =>
        clearPath(ax, az, bx, bz, this.pillars.pillars, radius ?? 0),
      fireAt: (x, z) => {
        // El apuntado del mouse se pisa solo cada frame, asi que el disparo sale en el
        // mismo instante en que se fija el punto: asi el escenario es exacto.
        this.aimPoint.set(x, 0, z);
        this.player.faceTowards(this.aimPoint);
        this.fire();
      },
      enemies: () =>
        this.enemies
          .filter((enemy) => !enemy.dead)
          .map((enemy) => ({
            id: enemy.id,
            kind: enemy.kind,
            hp: enemy.hp,
            maxHp: enemy.maxHp,
            x: enemy.position.x,
            z: enemy.position.z,
            elite: enemy.elite,
            burning: isBurning(enemy.status, this.time),
            shocked: isShocked(enemy.status, this.time),
          })),
      spawnTelegraphed: (kind) => this.spawnFromWave({ kind, statScale: this.waves.statScale, elite: null }),
      forceHorde: () => {
        this.waves.beginHorde();
        return this.waves.hordeId ?? "";
      },
      pendingSpawns: () => this.pendingSpawns.length,
      setLevel: (level) => {
        this.state.level = Math.max(1, Math.floor(level));
      },
      offer: () => this.buildOffer().map((card) => ({ id: String(card.id), name: card.name })),
      weapons: () =>
        this.arsenal.weapons.map((weapon) => ({
          id: weapon.id,
          damage: weapon.damage,
          cooldown: weapon.cooldown,
          evolution: weapon.evolution?.id ?? null,
        })),
      lootCount: () => this.loot.count,
      spawnLoot: (kind, x, z) =>
        this.loot.spawn(kind as "credits" | "repair" | "overdrive", new THREE.Vector3(x, 0, z), 1),
      hurtEnemy: (id, amount) => {
        const target = this.enemies.find((enemy) => enemy.id === id && !enemy.dead);
        if (target === undefined) return false;
        this.damageEnemy(target, amount);
        return true;
      },
      applyStatus: (kind, x, z) => {
        let closest: Enemy | undefined;
        let bestDistance = STATUS_PICK_RADIUS;
        for (const enemy of this.enemies) {
          if (enemy.dead) continue;
          const distance = Math.hypot(enemy.position.x - x, enemy.position.z - z);
          if (distance > bestDistance) continue;
          bestDistance = distance;
          closest = enemy;
        }
        if (closest === undefined) return false;
        applyElement(closest.status, kind, this.time);
        return true;
      },
      enemyProjectile: (fromX, fromZ, dirX, dirZ, damage) =>
        this.enemyProjectiles.spawn(
          new THREE.Vector3(fromX, 0, fromZ),
          new THREE.Vector3(dirX, 0, dirZ),
          damage,
        ),
      // Los Hostiles de la Oleada golpean al Jugador y le dejan i-frames abiertos: medir
      // cobertura con ese ruido encima da un resultado que depende del reloj.
      clearEnemies: () => {
        for (const enemy of this.enemies) {
          enemy.hp = 0;
          enemy.dead = true;
        }
      },
      enemyShots: () => this.enemyProjectiles.count,
      pickPowerUp: (id) => this.pickPowerUp(id),
      loadout: () => this.loadout,
      weaponIds: () => [this.arsenal.weapons[0].id, this.arsenal.weapons[1].id],
    };
  }
}
