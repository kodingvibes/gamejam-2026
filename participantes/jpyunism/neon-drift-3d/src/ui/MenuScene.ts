/**
 * Escena del Menu: la Armeria orbital (ADR 0020).
 *
 * Cinco Pedestales en arco, la nave del Jugador al centro y drones holograficos
 * como blanco de la Demo de Arma. La escena no sabe nada de pantallas ni de DOM:
 * expone anclas proyectadas para que el overlay clave sus hotspots encima, y una
 * rafaga de demostracion que dispara con las clases de Arma reales (ver ADR 0020).
 */
import * as THREE from "three";
import { COLORS, DEFAULT_LOADOUT, WEAPONS, WEAPON_ORDER } from "../core/Constants";
import type { WeaponId } from "../core/Constants";
import { createWeaponProp, disposeWeaponProp } from "../world/WeaponProps";
import { hasWeaponModel } from "../world/WeaponModels";
import { createWeapon } from "../systems/Arsenal";
import type { AttackSink, ProjectileSpec, Weapon } from "../weapons/Weapon";

/** Distancia en metros entre Pedestales, y cuanto se adelanta el arco hacia la camara. */
const ARC_SPACING = 1.62;
const ARC_BOW = 0.5;
/** Altura del prop sobre la base del Pedestal. */
const PROP_HEIGHT = 0.52;
/** Duracion de la rafaga de demostracion, en segundos, y su tope de disparos. */
const BURST_SECONDS = 1.5;
const BURST_SHOTS = 6;
/** Cian del anillo de los Pedestales: el mismo de la reticula y del HUD. */
const NEON_CYAN = 0x39e6ff;

/** Encuadre vertical (aspect < 1): el diorama arriba y el panel de DOM abajo. */
const VERTICAL = {
  /** Fraccion del ancho que usa el diorama: el arco entero, con un margen fino. */
  usable: 0.96,
  /** Altura de la camara: casi a la altura de los props, para no gastar el encuadre en piso. */
  cameraY: 2.6,
  /** Altura del diorama que se centra en la franja libre. */
  focusY: 1,
  /** Alto de la marca, en pixeles: la franja libre empieza debajo. */
  brandReserve: 53,
  /** Alto que el panel y la barra de acciones se quedan abajo, en pixeles. */
  uiReserve: 350,
  /** Limites de la fraccion del alto donde puede caer el centro del diorama. */
  aimMin: 0.2,
  aimMax: 0.38,
  /** Tope del radio de un ancla, en fraccion del ancho que le toca a cada Pedestal. */
  anchorRatio: 0.42,
  /** Piso: cuanto se agranda y cuanto se corre para que su borde no corte el encuadre. */
  gridScale: 2,
  gridShift: -5,
  /** El piso se apaga en vertical: las lineas largas se comen el diorama. */
  gridOpacity: 0.1,
};

/**
 * Donde cae el centro del diorama en vertical, como fraccion del alto: la mitad de la
 * franja que deja libre el panel. En un telefono corto la franja se angosta y el
 * diorama tiene que subir, o el panel se lo come.
 */
function verticalAim(height: number): number {
  const free = height - VERTICAL.uiReserve - VERTICAL.brandReserve;
  const aim = (VERTICAL.brandReserve + free / 2) / height;
  return Math.min(VERTICAL.aimMax, Math.max(VERTICAL.aimMin, aim));
}

/** Radio minimo de un ancla en pixeles de CSS: debajo de eso el hotspot no se acierta. */
const ANCHOR_MIN_RADIUS = 46;

/** Densidad de la niebla y distancia a la que se calibro: en vertical se abre para compensar. */
const FOG_DENSITY = 0.055;
/** Opacidad del piso en escritorio. */
const GRID_OPACITY = 0.18;
const FOG_REFERENCE = 12;

/** Donde cae un Pedestal en la pantalla: el overlay lo usa para ubicar su hotspot. */
export interface PedestalAnchor {
  id: WeaponId;
  /** Centro del ancla, en pixeles de CSS. */
  x: number;
  y: number;
  /** Radio aparente del Pedestal, en pixeles de CSS. */
  radius: number;
}

interface Pedestal {
  id: WeaponId;
  prop: THREE.Group;
  ring: THREE.Mesh;
  halo: THREE.Mesh;
  pivot: THREE.Vector3;
}

interface Drone {
  mesh: THREE.Mesh;
  base: THREE.Vector3;
  phase: number;
  hitUntil: number;
}

interface Flying {
  mesh: THREE.Mesh;
  velocity: THREE.Vector3;
  life: number;
}

/** Lo que se ve de la Demo de Arma: el Arma en curso y su ventana de fuego. */
interface Demo {
  weapon: Weapon | null;
  until: number;
  shots: number;
  origin: THREE.Vector3;
}

export class MenuScene {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(38, 1, 0.1, 60);

  /** Todo el diorama cuelga del cluster: encuadrarlo es mover un solo nodo. */
  private readonly cluster = new THREE.Group();
  /** Solo los Pedestales: el carrusel angosto desliza el arco, no la nave. */
  private readonly arc = new THREE.Group();
  /** Piso: en vertical se agranda para que su borde no aparezca como una linea cortada. */
  private grid: THREE.GridHelper | null = null;
  private readonly pedestals = new Map<WeaponId, Pedestal>();
  private readonly drones: Drone[] = [];
  private readonly flying: Flying[] = [];
  private readonly rings: { mesh: THREE.Mesh; life: number }[] = [];
  private readonly cones: { mesh: THREE.Mesh; material: THREE.MeshBasicMaterial; life: number }[] = [];
  private readonly ship = new THREE.Group();
  private readonly shipSlot = new THREE.Group();
  private readonly demo: Demo = { weapon: null, until: 0, shots: 0, origin: new THREE.Vector3() };
  private readonly sink: AttackSink;
  private readonly scratch = new THREE.Vector3();
  private readonly target = new THREE.Vector3();
  private readonly anchorCache: PedestalAnchor[] = [];
  private ownShip: THREE.Object3D | null = null;
  private focused: WeaponId = WEAPON_ORDER[0];
  private slots: readonly [WeaponId, WeaponId] = DEFAULT_LOADOUT;
  private time = 0;
  private drift = 1;
  /** Disparos de demostracion resueltos: instrumento del gate, no gameplay. */
  private shotsFired = 0;
  /** Fraccion del ancho que el diorama puede usar sin quedar debajo del panel. */
  private usable = 0.7;
  /** En pantalla angosta el arco se corre para dejar el Pedestal enfocado al centro. */
  private narrow = false;
  /** En vertical el panel es una hoja abajo: el diorama se encuadra en la franja de arriba. */
  private vertical = false;
  /** El carrusel solo corre cuando hay ancho para deslizar el arco; en vertical no. */
  private carousel = false;
  private ready = false;

  /** SFX del disparo de la demo: lo pone Game, que es el dueno del Audio. */
  onFire: ((id: WeaponId) => void) | null = null;

  constructor() {
    this.scene.background = new THREE.Color(COLORS.background);
    this.scene.fog = new THREE.FogExp2(COLORS.background, FOG_DENSITY);
    this.camera.position.set(0, 2.4, 7.6);
    this.camera.lookAt(0, 0.9, 0.1);

    this.scene.add(new THREE.AmbientLight(0x33465f, 2.1));
    const key = new THREE.DirectionalLight(0xcdefff, 2.1);
    key.position.set(3.2, 6.4, 4.2);
    this.scene.add(key);
    // Relleno desde la camara: sin el, los props se leen como siluetas negras.
    const fill = new THREE.DirectionalLight(0x8fd8ff, 0.7);
    fill.position.set(0, 2.2, 9);
    this.scene.add(fill);
    const cool = new THREE.PointLight(0x39e6ff, 14, 14, 2);
    cool.position.set(-3.4, 2.1, 3.2);
    this.scene.add(cool);
    const warm = new THREE.PointLight(0xff3ec8, 11, 14, 2);
    warm.position.set(3.6, 1.6, 2.6);
    this.scene.add(warm);

    this.scene.add(this.starfield());
    const grid = this.floor();
    this.grid = grid;
    this.scene.add(grid);
    this.scene.add(this.cluster);
    this.cluster.add(this.arc);

    WEAPON_ORDER.forEach((id, index) => {
      const offset = index - (WEAPON_ORDER.length - 1) / 2;
      const group = new THREE.Group();
      group.position.set(offset * ARC_SPACING, 0, ARC_BOW * Math.abs(offset) - 0.4);
      this.arc.add(group);

      const base = new THREE.Mesh(
        new THREE.CylinderGeometry(0.62, 0.72, 0.12, 24),
        new THREE.MeshStandardMaterial({ color: 0x0d1620, metalness: 0.6, roughness: 0.45 }),
      );
      base.position.y = 0.06;
      group.add(base);

      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(0.58, 0.022, 8, 48),
        new THREE.MeshStandardMaterial({
          color: 0x0c1722,
          emissive: new THREE.Color(NEON_CYAN),
          emissiveIntensity: 0.8,
        }),
      );
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 0.13;
      group.add(ring);

      const halo = new THREE.Mesh(
        new THREE.CircleGeometry(0.58, 40),
        new THREE.MeshBasicMaterial({ color: 0x39e6ff, transparent: true, opacity: 0.07 }),
      );
      halo.rotation.x = -Math.PI / 2;
      halo.position.y = 0.14;
      group.add(halo);

      // Haz del Pedestal: sin el el prop flota sin explicacion sobre el anillo.
      const beam = new THREE.Mesh(
        new THREE.CylinderGeometry(0.05, 0.12, PROP_HEIGHT, 14, 1, true),
        new THREE.MeshBasicMaterial({
          color: WEAPONS[id].color,
          transparent: true,
          opacity: 0.1,
          side: THREE.DoubleSide,
          depthWrite: false,
        }),
      );
      beam.position.y = PROP_HEIGHT / 2 + 0.12;
      group.add(beam);

      const prop = createWeaponProp(id);
      prop.position.set(0, PROP_HEIGHT, 0);
      prop.scale.setScalar(1.15);
      prop.rotation.y = -0.35;
      group.add(prop);

      this.pedestals.set(id, { id, prop, ring, halo, pivot: group.position.clone() });
    });

    this.buildShipPlaceholder();
    this.ship.position.set(0, 1.55, -1.55);
    this.ship.scale.setScalar(0.75);
    this.cluster.add(this.ship);
    this.cluster.add(this.shipSlot);

    const droneGeometry = new THREE.BoxGeometry(0.26, 0.14, 0.14);
    for (let index = 0; index < 3; index++) {
      const mesh = new THREE.Mesh(
        droneGeometry,
        new THREE.MeshStandardMaterial({
          color: 0x1a0e18,
          emissive: new THREE.Color(0xff3ec8),
          emissiveIntensity: 0.7,
          wireframe: true,
        }),
      );
      const base = new THREE.Vector3(-1.4 + index * 1.4, 1.5 + (index % 2) * 0.5, -0.55 + index * 0.15);
      mesh.position.copy(base);
      this.cluster.add(mesh);
      this.drones.push({ mesh, base, phase: index * 1.7, hitUntil: 0 });
    }

    this.sink = {
      spawnProjectile: (spec: ProjectileSpec) => this.spawnProjectile(spec),
      damageCone: (origin, direction, range, halfAngle) => {
        return this.flashCone(origin, direction, range, halfAngle);
      },
      damageRadius: (center, radius) => this.flashRadius(center, radius),
      onFire: (id: WeaponId) => this.onFire?.(id),
    };
  }

  /** La nave real del Jugador entra cuando Game termina de cargar los GLB. */
  setShipModel(model: THREE.Object3D | null): void {
    if (this.ownShip !== null) this.ship.remove(this.ownShip);
    this.ownShip = model;
    if (model === null) return;
    model.position.set(0, 0, 0);
    model.scale.setScalar(1.15);
    this.ship.add(model);
  }

  setLoadout(slots: readonly [WeaponId, WeaponId]): void {
    this.slots = slots;
    this.refreshShipMounts();
  }

  /** El Pedestal enfocado se enciende; los demas bajan. */
  focus(id: WeaponId): void {
    if (this.focused === id) return;
    this.focused = id;
    for (const pedestal of this.pedestals.values()) this.paint(pedestal);
    if (this.carousel && this.ready) this.arc.position.x = -this.focusedLocalX();
  }

  /** Rafaga corta contra los drones, con el Arma real. */
  preview(id: WeaponId): void {
    this.demo.weapon = createWeapon(id);
    this.demo.until = this.time + BURST_SECONDS;
    this.demo.shots = 0;
    const pedestal = this.pedestals.get(id);
    if (pedestal !== undefined) this.demo.origin.copy(pedestal.pivot);
    this.focus(id);
  }

  /** Posicion local del Pedestal enfocado: el carrusel angosto lo lleva al centro. */
  private focusedLocalX(): number {
    const index = WEAPON_ORDER.indexOf(this.focused);
    return (index - (WEAPON_ORDER.length - 1) / 2) * ARC_SPACING;
  }

  /** En angosto el cluster se desliza hasta centrar el Arma enfocada, como un carrusel. */
  private centerFocused(dt: number): void {
    const target = -this.focusedLocalX();
    this.arc.position.x += (target - this.arc.position.x) * Math.min(1, dt * 7);
  }

  private stepRings(dt: number): void {
    for (let index = this.rings.length - 1; index >= 0; index--) {
      const ring = this.rings[index];
      ring.life -= dt;
      const material = ring.mesh.material as THREE.MeshBasicMaterial;
      material.opacity = Math.max(0, ring.life * 2.2);
      if (ring.life > 0) continue;
      this.scene.remove(ring.mesh);
      ring.mesh.geometry.dispose();
      material.dispose();
      this.rings.splice(index, 1);
    }
  }

  /** Cuñas y rayos vivos del diorama: el gate comprueba que el Electrico dejo rastro. */
  get liveShapes(): number {
    return this.cones.length;
  }


  /** Disparos que salieron desde que arranco el Menu: lo lee el gate. */
  get demoShots(): number {
    return this.shotsFired;
  }

  /** Sin GPU o con movimiento reducido: la escena queda quieta pero sigue dibujando. */
  setDrift(on: boolean): void {
    this.drift = on ? 1 : 0;
  }

  /**
   * Encuadre: el arco entero tiene que entrar en la franja que el panel no tapa.
   * Con panel (escritorio) se usa el 70% del ancho y el cluster se corre a la
   * izquierda; sin panel (pantalla angosta) usa todo el ancho y la camara se aleja
   * lo suficiente para que los cinco Pedestales entren juntos.
   *
   * En vertical el panel se queda con el tercio de abajo: la nave y el arco entero
   * se encuadran en la franja de arriba, asi que el carrusel se apaga —deslizar el
   * arco lo recortaria por los lados— y la camara baja a la altura de los props.
   */
  resize(width: number, height: number): void {
    if (width <= 0 || height <= 0) return;
    const aspect = width / height;
    this.vertical = aspect < 1;
    this.narrow = aspect < 1.25 || width < 900;
    this.carousel = this.narrow && !this.vertical;
    this.usable = this.vertical ? VERTICAL.usable : this.narrow ? 0.94 : 0.7;
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();

    const spanX = (WEAPON_ORDER.length - 1) * ARC_SPACING + 2.4;
    const fovY = (this.camera.fov * Math.PI) / 180;
    const distance = (spanX / (2 * Math.tan(fovY / 2) * aspect * this.usable));
    const visibleWidth = spanX / this.usable;
    // La camara se corre al centro de la franja que el panel no tapa; el diorama queda en 0.
    const shift = ((1 - this.usable) / 2) * visibleWidth;
    if (this.vertical) {
      this.frameVertical(fovY, distance, shift, verticalAim(height));
    } else {
      // En angosto la hoja del panel se queda con el tercio de abajo: la camara mira mas
      // abajo para que el arco viva en la franja de arriba en vez de detras del panel.
      const visibleHeight = 2 * distance * Math.tan(fovY / 2);
      const targetY = this.narrow ? 0.5 - 0.12 * visibleHeight : 0.45;
      const cameraY = this.narrow ? Math.max(2.2, distance * 0.32) : Math.max(3.4, distance * 0.42);
      this.camera.position.set(shift, cameraY, distance);
      this.camera.lookAt(shift, targetY, 0);
    }
    this.camera.updateProjectionMatrix();
    this.fitFog(distance);
    this.fitFloor();
    // El carrusel angosto desliza solo el arco: la nave del centro no se mueve.
    this.cluster.position.x = 0;
    this.arc.position.x = this.carousel ? -this.focusedLocalX() : 0;
    this.ready = true;
  }

  /**
   * Encuadre vertical: la camara se queda a la altura de los props y baja la mirada
   * justo lo necesario para que el centro del diorama caiga en la franja de arriba,
   * la que el panel no tapa.
   */
  private frameVertical(fovY: number, distance: number, shift: number, aim: number): void {
    const cameraY = VERTICAL.cameraY;
    // Angulo con que la camara ve el centro del diorama.
    const alCentro = Math.atan((cameraY - VERTICAL.focusY) / distance);
    // Cuanto tiene que subir ese centro en pantalla para quedar en la franja.
    const aLaFranja = Math.atan((1 - 2 * aim) * Math.tan(fovY / 2));
    const picada = alCentro + aLaFranja;
    this.camera.position.set(shift, cameraY, distance);
    this.camera.lookAt(shift, cameraY - distance * Math.tan(picada), 0);
  }

  /**
   * En vertical el piso se agranda y se corre hacia atras: asi su borde de adelante queda
   * fuera de cuadro en vez de cortar el encuadre con una linea recta.
   */
  private fitFloor(): void {
    if (this.grid === null) return;
    const scale = this.vertical ? VERTICAL.gridScale : 1;
    this.grid.scale.set(scale, 1, scale);
    this.grid.position.z = this.vertical ? VERTICAL.gridShift : 0;
    // Media celda de costado: la linea que se aleja justo por el centro se lee como una
    // raya en medio del diorama; corrida, el piso se lee como piso.
    this.grid.position.x = this.vertical ? scale / 2 : 0;
    (this.grid.material as THREE.Material).opacity = this.vertical ? VERTICAL.gridOpacity : GRID_OPACITY;
  }

  /** La niebla se calibro a la distancia de escritorio: en vertical se abre para no apagar el diorama. */
  private fitFog(distance: number): void {
    const fog = this.scene.fog;
    if (!(fog instanceof THREE.FogExp2)) return;
    fog.density = this.vertical ? (FOG_DENSITY * FOG_REFERENCE) / Math.max(FOG_REFERENCE, distance) : FOG_DENSITY;
  }

  /** Anclas de los Pedestales en pixeles de CSS, para los hotspots del overlay. */
  anchors(width: number, height: number): readonly PedestalAnchor[] {
    this.anchorCache.length = 0;
    if (!this.ready) return this.anchorCache;
    for (const pedestal of this.pedestals.values()) {
      this.scratch.copy(pedestal.pivot).setY(0.4);
      this.scratch.x += this.arc.position.x + this.cluster.position.x;
      this.scratch.project(this.camera);
      const x = (this.scratch.x * 0.5 + 0.5) * width;
      const y = (-this.scratch.y * 0.5 + 0.5) * height;
      this.scratch.copy(pedestal.pivot).setY(0.4);
      this.scratch.x += this.arc.position.x + this.cluster.position.x + 0.62;
      this.scratch.project(this.camera);
      const edge = (this.scratch.x * 0.5 + 0.5) * width;
      const ancho = Math.abs(edge - x);
      // En vertical cinco anclas tienen que caber en el ancho: el tope evita que dos
      // cajas se pisen y que el toque caiga en el Pedestal de al lado.
      const radius = this.vertical
        ? Math.min(Math.max(ancho, ANCHOR_MIN_RADIUS), (width / WEAPON_ORDER.length) * VERTICAL.anchorRatio)
        : Math.max(ANCHOR_MIN_RADIUS, ancho);
      this.anchorCache.push({ id: pedestal.id, x, y, radius });
    }
    return this.anchorCache;
  }

  update(delta: number): void {
    const dt = Math.min(0.05, Math.max(0, delta));
    this.time += dt;
    const motion = this.drift;

    for (const pedestal of this.pedestals.values()) {
      if (motion > 0) pedestal.prop.rotation.y += dt * 0.35;
      const focused = pedestal.id === this.focused;
      const target = focused ? 1.5 : 0.55;
      const material = pedestal.ring.material as THREE.MeshStandardMaterial;
      material.emissiveIntensity += (target - material.emissiveIntensity) * Math.min(1, dt * 6);
      const halo = pedestal.halo.material as THREE.MeshBasicMaterial;
      halo.opacity += ((focused ? 0.16 : 0.05) - halo.opacity) * Math.min(1, dt * 6);
      pedestal.prop.scale.setScalar(1.15 * (focused ? 1.1 : 1));
    }

    if (motion > 0) {
      this.ship.position.y = 1.55 + Math.sin(this.time * 0.7) * 0.07;
      this.ship.rotation.y = Math.sin(this.time * 0.25) * 0.16;
    }
    for (const drone of this.drones) {
      drone.mesh.position.y = drone.base.y + Math.sin(this.time * 0.9 + drone.phase) * 0.12;
      drone.mesh.rotation.y += dt * 0.6;
      const material = drone.mesh.material as THREE.MeshStandardMaterial;
      const fresh = this.time < drone.hitUntil;
      material.emissiveIntensity += ((fresh ? 2.6 : 0.7) - material.emissiveIntensity) * Math.min(1, dt * 10);
      drone.mesh.scale.setScalar(1 + (fresh ? 0.35 : 0));
    }

    this.stepDemo(dt);
    this.stepFlying(dt);
    this.stepRings(dt);
    this.stepCones(dt);
    if (this.carousel) this.centerFocused(dt);
  }

  dispose(): void {
    for (const pedestal of this.pedestals.values()) disposeWeaponProp(pedestal.prop);
    for (const drone of this.drones) drone.mesh.geometry.dispose();
    for (const item of this.flying) item.mesh.geometry.dispose();
  }

  // ------------------------------------------------------------- internos

  /** Rafaga: dispara el Arma real mientras dure la ventana y le cuenta los tiros. */
  private stepDemo(dt: number): void {
    const weapon = this.demo.weapon;
    if (weapon === null) return;
    if (this.time >= this.demo.until || this.demo.shots >= BURST_SHOTS) {
      this.demo.weapon = null;
      return;
    }
    const drone = this.drones[Math.floor(this.time * 3) % Math.max(1, this.drones.length)];
    this.target.copy(drone.mesh.position).sub(this.demo.origin).normalize();
    if (weapon.fire(this.sink, this.demo.origin, this.target, this.time)) {
      this.demo.shots += 1;
      this.shotsFired += 1;
    }
    void dt;
  }

  private spawnProjectile(spec: ProjectileSpec): void {
    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(Math.max(0.03, spec.radius * 0.5), 8, 6),
      new THREE.MeshBasicMaterial({ color: spec.color }),
    );
    mesh.position.copy(spec.origin);
    this.scene.add(mesh);
    const speed = spec.speed > 0 ? spec.speed : 14;
    this.flying.push({
      mesh,
      velocity: spec.direction.clone().multiplyScalar(speed),
      life: 1.4,
    });
  }

  private stepFlying(dt: number): void {
    for (let index = this.flying.length - 1; index >= 0; index--) {
      const item = this.flying[index];
      item.mesh.position.addScaledVector(item.velocity, dt);
      item.life -= dt;
      const hit = this.drones.some((drone) => {
        if (drone.mesh.position.distanceTo(item.mesh.position) > 0.26) return false;
        drone.hitUntil = this.time + 0.2;
        return true;
      });
      if (!hit && item.life > 0) continue;
      this.scene.remove(item.mesh);
      item.mesh.geometry.dispose();
      (item.mesh.material as THREE.Material).dispose();
      this.flying.splice(index, 1);
    }
  }

  private flashCone(
    origin: THREE.Vector3,
    direction: THREE.Vector3,
    range: number,
    halfAngle: number,
  ): number {
    // La cuña del rayo: sin ella el Electrico pega sin dejar rastro ni en el Menu.
    // En el diorama el alcance real (12,5 m) se sale de cuadro: la cuña se recorta.
    this.spawnCone(origin, direction, Math.min(range, 7), halfAngle);
    let hits = 0;
    for (const drone of this.drones) {
      this.scratch.copy(drone.mesh.position).sub(origin);
      const distance = this.scratch.length();
      if (distance > range || distance < 1e-4) continue;
      const angle = this.scratch.normalize().angleTo(direction);
      if (angle > halfAngle) continue;
      drone.hitUntil = this.time + 0.2;
      this.spawnBeam(origin, drone.mesh.position);
      hits += 1;
    }
    return hits;
  }

  /** Cuña plana del rayo, con la misma forma que dibuja Effects en la Run. */
  private spawnCone(
    origin: THREE.Vector3,
    direction: THREE.Vector3,
    range: number,
    halfAngle: number,
  ): void {
    if (range <= 0 || halfAngle <= 0) return;
    const geometry = new THREE.CircleGeometry(range, 26, -halfAngle, halfAngle * 2);
    geometry.rotateX(-Math.PI / 2);
    const material = new THREE.MeshBasicMaterial({
      color: 0x9fe8ff,
      transparent: true,
      opacity: 0.16,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(origin.x, 0.18, origin.z);
    mesh.rotation.y = -Math.atan2(direction.z, direction.x);
    this.arc.add(mesh);
    this.cones.push({ mesh, material, life: 0.18 });
  }

  /** Rayo entre el Arma y el drone alcanzado: el mismo lenguaje que el Arco en Cadena. */
  private spawnBeam(from: THREE.Vector3, to: THREE.Vector3): void {
    const dx = to.x - from.x;
    const dz = to.z - from.z;
    const length = Math.hypot(dx, dz);
    if (length < 0.05) return;
    const geometry = new THREE.PlaneGeometry(length, 0.06);
    const material = new THREE.MeshBasicMaterial({
      color: 0x9fe8ff,
      transparent: true,
      opacity: 0.7,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set((from.x + to.x) / 2, Math.max(0.35, (from.y + to.y) / 2), (from.z + to.z) / 2);
    mesh.rotation.x = -Math.PI / 2;
    mesh.rotation.z = -Math.atan2(dz, dx);
    this.arc.add(mesh);
    this.cones.push({ mesh, material, life: 0.22 });
  }

  private stepCones(dt: number): void {
    for (let index = this.cones.length - 1; index >= 0; index--) {
      const cone = this.cones[index];
      cone.life -= dt;
      cone.material.opacity = Math.max(0, cone.life * 1.9);
      if (cone.life > 0) continue;
      cone.mesh.removeFromParent();
      cone.mesh.geometry.dispose();
      cone.material.dispose();
      this.cones.splice(index, 1);
    }
  }

  private flashRadius(center: THREE.Vector3, radius: number): number {
    let hits = 0;
    for (const drone of this.drones) {
      if (drone.mesh.position.distanceTo(center) > radius) continue;
      drone.hitUntil = this.time + 0.2;
      hits += 1;
    }
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(radius * 0.35, radius, 32),
      new THREE.MeshBasicMaterial({ color: 0xff8a3d, transparent: true, opacity: 0.5 }),
    );
    ring.position.copy(center);
    ring.rotation.x = -Math.PI / 2;
    this.scene.add(ring);
    // Sin setTimeout: el anillo muere en el proximo update, no despues de un desmontaje.
    this.rings.push({ mesh: ring, life: 0.22 });
    return hits;
  }

  /** Las Armas equipadas se montan en los anclajes de la nave. */
  /**
   * El arte de las Armas llega en el arranque, cuando la Armeria ya esta armada: se cambia
   * el prop de cada Pedestal cuyo Arma tenga GLB y se rehacen los anclajes de la nave.
   * El prop vive dentro del mismo Group, asi posicion, escala y giro del Pedestal no se
   * tocan. Las que no tienen GLB conservan su procedural, que nunca se saco.
   */
  adoptWeaponModels(): void {
    for (const pedestal of this.pedestals.values()) {
      if (!hasWeaponModel(pedestal.id)) continue;
      const art = createWeaponProp(pedestal.id);
      while (pedestal.prop.children.length > 0) {
        const child = pedestal.prop.children[0];
        pedestal.prop.remove(child);
        disposeWeaponProp(child);
      }
      pedestal.prop.add(art);
    }
    this.refreshShipMounts();
  }

  private refreshShipMounts(): void {
    while (this.shipSlot.children.length > 0) {
      const child = this.shipSlot.children[0];
      this.shipSlot.remove(child);
      disposeWeaponProp(child);
    }
    this.slots.forEach((id, index) => {
      const prop = createWeaponProp(id);
      prop.scale.setScalar(0.5);
      prop.position.set(index === 0 ? -0.42 : 0.42, -0.02, 0.02);
      prop.rotation.y = Math.PI / 2;
      this.shipSlot.add(prop);
    });
  }

  private paint(pedestal: Pedestal): void {
    const focused = pedestal.id === this.focused;
    const ring = pedestal.ring.material as THREE.MeshStandardMaterial;
    ring.emissiveIntensity = focused ? 1.5 : 0.55;
    const halo = pedestal.halo.material as THREE.MeshBasicMaterial;
    halo.opacity = focused ? 0.16 : 0.05;
  }

  private buildShipPlaceholder(): void {
    const hull = new THREE.MeshStandardMaterial({ color: 0x121a24, metalness: 0.6, roughness: 0.4 });
    const accent = new THREE.MeshStandardMaterial({
      color: 0x0d1620,
      emissive: new THREE.Color(0x39e6ff),
      emissiveIntensity: 1.4,
    });
    const body = new THREE.Mesh(new THREE.ConeGeometry(0.44, 0.9, 5), hull);
    body.rotation.x = Math.PI / 2;
    body.rotation.y = Math.PI / 5;
    const core = new THREE.Mesh(new THREE.SphereGeometry(0.1, 12, 10), accent);
    core.position.set(0, 0.02, 0.16);
    this.ship.add(body, core);
    // El placeholder se reemplaza cuando llega el GLB; queda hijo de la nave.
    this.ownShip = null;
  }

  private starfield(): THREE.Points {
    const count = 420;
    const positions = new Float32Array(count * 3);
    for (let index = 0; index < count; index++) {
      const radius = 9 + Math.random() * 12;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      positions[index * 3] = radius * Math.sin(phi) * Math.cos(theta);
      positions[index * 3 + 1] = Math.abs(radius * Math.cos(phi)) * 0.7 + 0.5;
      positions[index * 3 + 2] = radius * Math.sin(phi) * Math.sin(theta) - 4;
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    return new THREE.Points(
      geometry,
      new THREE.PointsMaterial({ color: 0xcdefff, size: 0.035, transparent: true, opacity: 0.55 }),
    );
  }

  private floor(): THREE.GridHelper {
    const grid = new THREE.GridHelper(30, 30, NEON_CYAN, 0x1b3540);
    grid.position.y = -0.01;
    const material = grid.material as THREE.Material;
    material.transparent = true;
    material.opacity = GRID_OPACITY;
    return grid;
  }
}
