/**
 * Efectos de espectaculo del Port: explosiones y zonas de fuego.
 *
 * Es puro render mas reporte de ticks: Effects no conoce a los enemigos ni
 * aplica dano. Cada tick de una zona sale por update() y Game decide a quien
 * pega con damageRadius.
 */
import * as THREE from "three";
import { COLORS } from "../core/Constants";
import type { ElementKind } from "../core/Constants";

/** Un tick de dano de una zona de fuego, listo para que Game lo aplique. */
export interface ZoneTick {
  center: THREE.Vector3;
  radius: number;
  damage: number;
  /** Estado que deja la zona a quien toca. El piso en llamas quema. */
  element?: ElementKind;
}

/** Numeros de presentacion que no viven en Constants. */
export const EFFECTS_TUNING = {
  /** Cuanto dura la explosion visual, en segundos. */
  blastDuration: 0.35,
  /** La explosion arranca en esta fraccion del radio final. */
  blastStartScale: 0.3,
  blastOpacity: 0.9,
  /** Cono del Electrico: es un rayo instantaneo, la unica prueba visual es esta cuña. */
  coneDuration: 0.18,
  /** El relleno apenas se insinua: la descarga la lee el borde. */
  coneOpacity: 0.14,
  coneEdgeOpacity: 0.62,
  coneEdgeInner: 0.9,
  coneSegments: 26,
  coneHeight: 0.16,
  /** Altura del anillo de la explosion sobre el piso. */
  blastHeight: 0.25,
  /** Anillo del aviso de aparicion: arranca chico, llega al radio y se apaga. */
  telegraphInner: 0.72,
  telegraphStartScale: 0.25,
  telegraphOpacity: 0.8,
  blastRingSegments: 32,
  /** Grosor del anillo: fraccion interior del radio. */
  ringInnerFactor: 0.82,
  /** Altura del disco de fuego sobre el piso. */
  zoneHeight: 0.07,
  zoneOpacity: 0.42,
  zoneOutlineOpacity: 0.85,
  /** El contorno queda apenas mas grande que el disco. */
  zoneOutlineFactor: 1.05,
  zoneDiscSegments: 40,
  /** Latido del disco de fuego. */
  zonePulseSpeed: 7,
  zonePulseAmount: 0.07,
  /** Apagado suave al final de la vida de la zona. */
  zoneFadeTime: 0.3,
} as const;

interface Blast {
  group: THREE.Group;
  materials: THREE.MeshBasicMaterial[];
  radius: number;
  age: number;
}

interface Telegraph {
  mesh: THREE.Mesh;
  material: THREE.MeshBasicMaterial;
  geometry: THREE.RingGeometry;
  radius: number;
  duration: number;
  age: number;
}

interface Cone {
  group: THREE.Group;
  materials: THREE.MeshBasicMaterial[];
  age: number;
}

interface Arc {
  mesh: THREE.Mesh;
  material: THREE.MeshBasicMaterial;
  geometry: THREE.PlaneGeometry;
  age: number;
}

/** Presentacion del Arco en Cadena: no vive en Constants porque es puro dibujo. */
const ARC_TUNING = {
  /** Cuanto dura el rayo en pantalla. */
  duration: 0.18,
  width: 0.16,
  height: 0.6,
  opacity: 0.9,
  /** Debajo de esto los dos Hostiles estan practicamente encimados. */
  minLength: 0.05,
} as const;

interface FireZone {
  group: THREE.Group;
  disc: THREE.Mesh;
  outline: THREE.Mesh;
  discMaterial: THREE.MeshBasicMaterial;
  outlineMaterial: THREE.MeshBasicMaterial;
  center: THREE.Vector3;
  radius: number;
  duration: number;
  tickDamage: number;
  tickInterval: number;
  element?: ElementKind;
  age: number;
  sinceTick: number;
}

export class Effects {
  private readonly blasts: Blast[] = [];
  private readonly zones: FireZone[] = [];
  private readonly arcs: Arc[] = [];
  private readonly cones: Cone[] = [];

  /** Cuñas vivas: el gate comprueba que el rayo dejo rastro. */
  get liveCones(): number {
    return this.cones.length;
  }
  private readonly telegraphs: Telegraph[] = [];
  private readonly ringGeometry: THREE.RingGeometry;
  private readonly discGeometry: THREE.CircleGeometry;
  private readonly zoneRingGeometry: THREE.RingGeometry;

  constructor(private readonly scene: THREE.Scene) {
    this.ringGeometry = new THREE.RingGeometry(
      EFFECTS_TUNING.ringInnerFactor,
      1,
      EFFECTS_TUNING.blastRingSegments,
    );
    this.discGeometry = new THREE.CircleGeometry(1, EFFECTS_TUNING.zoneDiscSegments);
    this.zoneRingGeometry = new THREE.RingGeometry(
      EFFECTS_TUNING.ringInnerFactor,
      1,
      EFFECTS_TUNING.zoneDiscSegments,
    );
  }

  /** Onda expansiva de una explosion: solo visual. */
  spawnBlast(center: THREE.Vector3, radius: number): void {
    const group = new THREE.Group();
    group.position.set(center.x, EFFECTS_TUNING.blastHeight, center.z);

    const ringMaterial = this.glowMaterial(COLORS.explosion, EFFECTS_TUNING.blastOpacity);
    const ring = new THREE.Mesh(this.ringGeometry, ringMaterial);
    ring.rotation.x = -Math.PI / 2;
    const discMaterial = this.glowMaterial(COLORS.explosion, EFFECTS_TUNING.blastOpacity * 0.5);
    const disc = new THREE.Mesh(this.discGeometry, discMaterial);
    disc.rotation.x = -Math.PI / 2;

    group.add(ring, disc);
    group.scale.setScalar(Math.max(radius, 0.01) * EFFECTS_TUNING.blastStartScale);
    this.scene.add(group);
    this.blasts.push({ group, materials: [ringMaterial, discMaterial], radius, age: 0 });
  }

  /** Disco de fuego persistente que tickea dano a intervalo fijo. */
  spawnFireZone(
    center: THREE.Vector3,
    radius: number,
    duration: number,
    tickDamage: number,
    tickInterval: number,
    element?: ElementKind,
  ): void {
    // Una sola zona viva por posicion: la nueva REEMPLAZA a la vieja en vez de sumarse.
    // Sin esto, sostener el chorro apilaba dos o tres discos y bajar la cadencia MULTIPLICABA
    // el dano de area en vez de sumarlo, que es lo que ninguna banda puede medir.
    for (const zone of this.zones) {
      const dx = zone.center.x - center.x;
      const dz = zone.center.z - center.z;
      if (Math.hypot(dx, dz) > radius) continue;
      zone.center.set(center.x, EFFECTS_TUNING.zoneHeight, center.z);
      zone.group.position.copy(zone.center);
      zone.radius = radius;
      zone.duration = duration;
      zone.tickDamage = tickDamage;
      zone.tickInterval = tickInterval;
      zone.element = element;
      zone.age = 0;
      zone.sinceTick = 0;
      this.paintZone(zone, 1);
      return;
    }

    const group = new THREE.Group();
    group.position.set(center.x, EFFECTS_TUNING.zoneHeight, center.z);

    const discMaterial = this.glowMaterial(COLORS.fire, EFFECTS_TUNING.zoneOpacity);
    const disc = new THREE.Mesh(this.discGeometry, discMaterial);
    disc.rotation.x = -Math.PI / 2;
    const outlineMaterial = this.glowMaterial(COLORS.fire, EFFECTS_TUNING.zoneOutlineOpacity);
    const outline = new THREE.Mesh(this.zoneRingGeometry, outlineMaterial);
    outline.rotation.x = -Math.PI / 2;
    outline.scale.setScalar(EFFECTS_TUNING.zoneOutlineFactor);

    group.add(disc, outline);
    this.scene.add(group);
    this.zones.push({
      group,
      disc,
      outline,
      discMaterial,
      outlineMaterial,
      center: center.clone().setY(EFFECTS_TUNING.zoneHeight),
      radius,
      duration,
      tickDamage,
      tickInterval,
      element,
      age: 0,
      sinceTick: 0,
    });
    this.paintZone(this.zones[this.zones.length - 1], 1);
  }

  /**
   * Aviso de aparicion: un anillo que crece desde el centro hasta el radio del Hostil y se
   * apaga justo cuando entra. Es la promesa de que la Oleada no aparece encima sin avisar.
   */
  spawnTelegraph(center: THREE.Vector3, radius: number, duration: number): void {
    const geometry = new THREE.RingGeometry(EFFECTS_TUNING.telegraphInner, 1, EFFECTS_TUNING.blastRingSegments);
    const material = new THREE.MeshBasicMaterial({
      color: COLORS.elite,
      transparent: true,
      opacity: EFFECTS_TUNING.telegraphOpacity,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(center.x, EFFECTS_TUNING.zoneHeight, center.z);
    mesh.scale.setScalar(Math.max(radius, 0.01) * EFFECTS_TUNING.telegraphStartScale);
    this.scene.add(mesh);
    this.telegraphs.push({ mesh, material, geometry, radius, duration, age: 0 });
  }

  /**
   * Cono del Electrico: una cuña plana desde el origen hasta el alcance.
   *
   * El Arma no dispara proyectiles —pega en cono al instante— asi que sin esto el
   * jugador no ve nada: solo los numeros de dano. La cuña se apaga sola en un par de
   * frames y es la prueba visual de que el rayo salio y hasta donde llego.
   */
  spawnCone(
    origin: THREE.Vector3,
    direction: THREE.Vector3,
    range: number,
    halfAngle: number,
    color: number = COLORS.arc,
  ): void {
    if (range <= 0 || halfAngle <= 0) return;
    const group = new THREE.Group();
    group.position.set(origin.x, EFFECTS_TUNING.coneHeight, origin.z);
    group.rotation.y = -Math.atan2(direction.z, direction.x);

    // Relleno tenue y arco del borde: juntos leen como descarga, no como una losa.
    const fillGeometry = new THREE.CircleGeometry(range, EFFECTS_TUNING.coneSegments, -halfAngle, halfAngle * 2);
    fillGeometry.rotateX(-Math.PI / 2);
    const fillMaterial = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: EFFECTS_TUNING.coneOpacity,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    group.add(new THREE.Mesh(fillGeometry, fillMaterial));

    const edgeGeometry = new THREE.RingGeometry(
      range * EFFECTS_TUNING.coneEdgeInner,
      range,
      EFFECTS_TUNING.coneSegments,
      1,
      -halfAngle,
      halfAngle * 2,
    );
    edgeGeometry.rotateX(-Math.PI / 2);
    const edgeMaterial = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: EFFECTS_TUNING.coneEdgeOpacity,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    group.add(new THREE.Mesh(edgeGeometry, edgeMaterial));

    this.scene.add(group);
    fillMaterial.userData["base"] = EFFECTS_TUNING.coneOpacity;
    edgeMaterial.userData["base"] = EFFECTS_TUNING.coneEdgeOpacity;
    this.cones.push({ group, materials: [fillMaterial, edgeMaterial], age: 0 });
  }

  /**
   * Rayo del Arco en Cadena: una linea entre dos Hostiles que se apaga sola.
   * Es el unico aviso de que el arco paso, asi que va por encima de la arena y con el
   * color de la descarga electrica.
   */
  spawnArc(from: THREE.Vector3, to: THREE.Vector3): void {
    const dx = to.x - from.x;
    const dz = to.z - from.z;
    const length = Math.hypot(dx, dz);
    if (length < ARC_TUNING.minLength) return;
    const geometry = new THREE.PlaneGeometry(length, ARC_TUNING.width);
    const material = new THREE.MeshBasicMaterial({
      color: COLORS.arc,
      transparent: true,
      opacity: ARC_TUNING.opacity,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const mesh = new THREE.Mesh(geometry, material);
    const midX = (from.x + to.x) / 2;
    const midZ = (from.z + to.z) / 2;
    mesh.position.set(midX, ARC_TUNING.height, midZ);
    // El plano nace acostado en el piso: se lo gira para que una los dos puntos.
    mesh.rotation.x = -Math.PI / 2;
    mesh.rotation.z = -Math.atan2(dz, dx);
    this.scene.add(mesh);
    this.arcs.push({ mesh, material, geometry, age: 0 });
  }

  /** Avanza las animaciones y devuelve los ticks de dano de este frame. */
  update(dt: number): ZoneTick[] {
    const delta = Math.max(0, dt);
    const ticks: ZoneTick[] = [];

    for (let index = this.cones.length - 1; index >= 0; index -= 1) {
      const cone = this.cones[index];
      cone.age += delta;
      const progress = Math.min(1, cone.age / EFFECTS_TUNING.coneDuration);
      const fade = 1 - progress;
      for (const material of cone.materials) material.opacity = material.userData["base"] * fade;
      if (progress < 1) continue;
      this.scene.remove(cone.group);
      cone.group.traverse((node) => {
        if (node instanceof THREE.Mesh) node.geometry.dispose();
      });
      for (const material of cone.materials) material.dispose();
      this.cones.splice(index, 1);
    }

    for (let index = this.blasts.length - 1; index >= 0; index -= 1) {
      const blast = this.blasts[index];
      blast.age += delta;
      const progress = Math.min(1, blast.age / EFFECTS_TUNING.blastDuration);
      const eased = 1 - Math.pow(1 - progress, 3);
      const scale =
        blast.radius *
        (EFFECTS_TUNING.blastStartScale + (1 - EFFECTS_TUNING.blastStartScale) * eased);
      blast.group.scale.setScalar(Math.max(scale, 0.01));
      const opacity = EFFECTS_TUNING.blastOpacity * (1 - progress);
      for (const material of blast.materials) material.opacity = opacity;
      if (progress >= 1) {
        this.scene.remove(blast.group);
        for (const material of blast.materials) material.dispose();
        this.blasts.splice(index, 1);
      }
    }

    for (let index = this.telegraphs.length - 1; index >= 0; index -= 1) {
      const mark = this.telegraphs[index];
      mark.age += delta;
      const progress = Math.min(1, mark.age / Math.max(mark.duration, 1e-4));
      const scale =
        mark.radius *
        (EFFECTS_TUNING.telegraphStartScale + (1 - EFFECTS_TUNING.telegraphStartScale) * progress);
      mark.mesh.scale.setScalar(Math.max(scale, 0.01));
      mark.material.opacity = EFFECTS_TUNING.telegraphOpacity * (1 - progress * 0.35);
      if (progress >= 1) {
        this.scene.remove(mark.mesh);
        mark.geometry.dispose();
        mark.material.dispose();
        this.telegraphs.splice(index, 1);
      }
    }

    for (let index = this.arcs.length - 1; index >= 0; index -= 1) {
      const arc = this.arcs[index];
      arc.age += delta;
      arc.material.opacity =
        ARC_TUNING.opacity * Math.max(0, 1 - arc.age / ARC_TUNING.duration);
      if (arc.age >= ARC_TUNING.duration) {
        this.scene.remove(arc.mesh);
        arc.geometry.dispose();
        arc.material.dispose();
        this.arcs.splice(index, 1);
      }
    }

    for (let index = this.zones.length - 1; index >= 0; index -= 1) {
      const zone = this.zones[index];
      zone.age += delta;
      if (zone.tickInterval > 0) {
        zone.sinceTick += delta;
        while (zone.sinceTick >= zone.tickInterval) {
          zone.sinceTick -= zone.tickInterval;
          ticks.push({
            center: zone.center.clone(),
            radius: zone.radius,
            damage: zone.tickDamage,
            element: zone.element,
          });
        }
      }
      const remaining = Math.max(0, zone.duration - zone.age);
      const fade = Math.min(1, remaining / EFFECTS_TUNING.zoneFadeTime);
      this.paintZone(zone, fade);
      if (zone.age >= zone.duration) {
        this.scene.remove(zone.group);
        zone.discMaterial.dispose();
        zone.outlineMaterial.dispose();
        this.zones.splice(index, 1);
      }
    }

    return ticks;
  }

  clear(): void {
    for (const blast of this.blasts) {
      this.scene.remove(blast.group);
      for (const material of blast.materials) material.dispose();
    }
    this.blasts.length = 0;
    for (const mark of this.telegraphs) {
      this.scene.remove(mark.mesh);
      mark.geometry.dispose();
      mark.material.dispose();
    }
    this.telegraphs.length = 0;
    for (const arc of this.arcs) {
      this.scene.remove(arc.mesh);
      arc.geometry.dispose();
      arc.material.dispose();
    }
    this.arcs.length = 0;
    for (const zone of this.zones) {
      this.scene.remove(zone.group);
      zone.discMaterial.dispose();
      zone.outlineMaterial.dispose();
    }
    this.zones.length = 0;
  }

  /** Latido y apagado del disco de fuego. */
  private paintZone(zone: FireZone, fade: number): void {
    const pulse = 1 + Math.sin(zone.age * EFFECTS_TUNING.zonePulseSpeed) * EFFECTS_TUNING.zonePulseAmount;
    zone.disc.scale.setScalar(Math.max(zone.radius * pulse, 0.01));
    zone.outline.scale.setScalar(
      Math.max(zone.radius * EFFECTS_TUNING.zoneOutlineFactor * pulse, 0.01),
    );
    zone.discMaterial.opacity = EFFECTS_TUNING.zoneOpacity * fade;
    zone.outlineMaterial.opacity = EFFECTS_TUNING.zoneOutlineOpacity * fade;
  }

  private glowMaterial(color: number, opacity: number): THREE.MeshBasicMaterial {
    return new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
  }
}
