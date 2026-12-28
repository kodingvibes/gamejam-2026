import * as THREE from "three";
import { ARENA, COLORS } from "../core/Constants";

/**
 * Ajustes de presentacion de la Arena. No son gameplay (por eso no viven en `Constants.ts`),
 * pero estan todos juntos y documentados aca. Escala metrica: 1 unidad = 1 metro.
 */
const ARENA_RENDER = {
  /** Metros que cubre una repeticion de la textura de paneles. */
  tileMetres: 4,
  /** Lado del canvas procedural en pixeles (no es una medida del mundo). */
  textureSize: 512,
  /** Paneles por repeticion: con tileMetres 4 da paneles de 1 m. */
  panelsPerTile: 4,
  /** Resolucion del shadow map de la luz clave: 1024 alcanza para 64x48 m y no mata al telefono. */
  shadowMapSize: 1024,
  /** Bias chico + normalBias en metros: evita el acne sin despegar la sombra del piso. */
  shadowBias: -0.0004,
  shadowNormalBias: 0.06,
  /** Altura de la caja que tiene que entrar en el frustum de la sombra (pilares incluidos). */
  shadowFitHeight: 8,
  keyIntensity: 3,
  /** El ambiente baja porque ahora el IBL aporta la luz difusa de rebote. */
  ambientIntensity: 0.55,
  cyanIntensity: 150,
  cyanDistance: 40,
  magentaIntensity: 130,
  magentaDistance: 38,
  /** Color base del piso: la textura trae los grises, este tinte la lleva al azul-acero. */
  floorColor: 0x6f7a8b,
  floorMetalness: 0.55,
  floorRoughness: 0.9,
  floorAnisotropy: 8,
} as const;

/** Suelo, grilla neon y borde luminoso de la Arena. Sin logica de juego. */
export class Arena {
  readonly group = new THREE.Group();

  constructor() {
    this.group.add(this.buildFloor());
    this.group.add(this.buildGrid());
    this.group.add(this.buildBorder());
    this.group.add(this.buildLights());
  }

  /**
   * Piso de placas metalicas: un CanvasTexture repetido en tiles de 4 m mas un mapa de rugosidad.
   * Con metalness alto y el HDRI detras, la luz de la Arena se refleja y deja de leerse como plastico.
   */
  private buildFloor(): THREE.Mesh {
    const texture = buildPanelTextures(ARENA_RENDER.textureSize, ARENA_RENDER.panelsPerTile);
    const repeatX = ARENA.width / ARENA_RENDER.tileMetres;
    const repeatY = ARENA.depth / ARENA_RENDER.tileMetres;
    for (const item of [texture.color, texture.roughness]) {
      item.wrapS = THREE.RepeatWrapping;
      item.wrapT = THREE.RepeatWrapping;
      item.repeat.set(repeatX, repeatY);
      item.anisotropy = ARENA_RENDER.floorAnisotropy;
      item.needsUpdate = true;
    }

    const geometry = new THREE.PlaneGeometry(ARENA.width, ARENA.depth);
    const material = new THREE.MeshStandardMaterial({
      color: ARENA_RENDER.floorColor,
      map: texture.color,
      roughnessMap: texture.roughness,
      roughness: ARENA_RENDER.floorRoughness,
      metalness: ARENA_RENDER.floorMetalness,
      envMapIntensity: 1.15,
    });
    const floor = new THREE.Mesh(geometry, material);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    return floor;
  }

  private buildGrid(): THREE.Group {
    const grid = new THREE.Group();
    const minor = new THREE.GridHelper(
      Math.max(ARENA.width, ARENA.depth),
      Math.max(ARENA.width, ARENA.depth) / 2,
      COLORS.grid,
      COLORS.grid,
    );
    minor.position.y = 0.01;
    const material = minor.material as THREE.Material | THREE.Material[];
    const list = Array.isArray(material) ? material : [material];
    for (const item of list) {
      item.transparent = true;
      item.opacity = 0.35;
    }
    grid.add(minor);

    const major = new THREE.GridHelper(Math.max(ARENA.width, ARENA.depth), 8, COLORS.gridMajor, COLORS.gridMajor);
    major.position.y = 0.02;
    const majorMaterial = major.material as THREE.Material | THREE.Material[];
    const majorList = Array.isArray(majorMaterial) ? majorMaterial : [majorMaterial];
    for (const item of majorList) {
      item.transparent = true;
      item.opacity = 0.5;
    }
    grid.add(major);
    return grid;
  }

  private buildBorder(): THREE.LineSegments {
    const points: number[] = [];
    const halfW = ARENA.width / 2;
    const halfD = ARENA.depth / 2;
    const height = ARENA.wallHeight;
    const corners: Array<[number, number]> = [
      [-halfW, -halfD],
      [halfW, -halfD],
      [halfW, halfD],
      [-halfW, halfD],
    ];
    for (let i = 0; i < corners.length; i += 1) {
      const next = corners[(i + 1) % corners.length];
      const [x, z] = corners[i];
      points.push(x, 0, z, next[0], 0, next[1]);
      points.push(x, 0, z, x, height, z);
      points.push(x, height, z, next[0], height, next[1]);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(points, 3));
    const material = new THREE.LineBasicMaterial({ color: COLORS.border, transparent: true, opacity: 0.85 });
    return new THREE.LineSegments(geometry, material);
  }

  /**
   * Luces de la Arena: un ambiente bajo (el IBL rellena), una clave direccional que proyecta
   * la unica sombra de la escena y las dos luces de color que llevan el humor neon.
   * Las de color NO proyectan sombra a proposito: serian seis shadow passes mas por frame.
   */
  private buildLights(): THREE.Group {
    const lights = new THREE.Group();
    lights.add(new THREE.AmbientLight(0x263445, ARENA_RENDER.ambientIntensity));

    const key = new THREE.DirectionalLight(0xbfe9ff, ARENA_RENDER.keyIntensity);
    key.position.copy(new THREE.Vector3(0.42, 0.82, 0.38).normalize().multiplyScalar(70));
    key.target.position.set(0, 0, 0);
    lights.add(key.target);
    key.castShadow = true;
    key.shadow.mapSize.set(ARENA_RENDER.shadowMapSize, ARENA_RENDER.shadowMapSize);
    key.shadow.bias = ARENA_RENDER.shadowBias;
    key.shadow.normalBias = ARENA_RENDER.shadowNormalBias;
    fitShadowCamera(key);
    lights.add(key);

    const cyan = new THREE.PointLight(COLORS.player, ARENA_RENDER.cyanIntensity, ARENA_RENDER.cyanDistance, 2);
    cyan.position.set(-ARENA.width / 2.6, 6, -ARENA.depth / 2.6);
    lights.add(cyan);

    const magenta = new THREE.PointLight(COLORS.explosion, ARENA_RENDER.magentaIntensity, ARENA_RENDER.magentaDistance, 2);
    magenta.position.set(ARENA.width / 2.6, 6, ARENA.depth / 2.6);
    lights.add(magenta);

    return lights;
  }
}

/**
 * Ajusta la camara ortografica de la sombra a la huella real de la Arena vista desde la luz,
 * en vez de un cuadrado fijo: 64x48 m proyectados necesitan ~80 m de lado como mucho, pero
 * ajustado cada texel cuesta lo mismo en una 1024 y el acne baja un monton.
 */
function fitShadowCamera(key: THREE.DirectionalLight): void {
  const eye = key.position;
  // lookAt devuelve solo rotacion: para pasar a espacio de la camara hay que restar la posicion de la luz.
  const rotation = new THREE.Matrix4().lookAt(eye, key.target.position, new THREE.Vector3(0, 1, 0));
  rotation.invert();

  const halfW = ARENA.width / 2;
  const halfD = ARENA.depth / 2;
  const height = ARENA_RENDER.shadowFitHeight;
  const point = new THREE.Vector3();
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  let minDepth = Infinity;
  let maxDepth = -Infinity;
  for (const signX of [-1, 1]) {
    for (const signZ of [-1, 1]) {
      for (const y of [0, height]) {
        point.set(signX * halfW, y, signZ * halfD).sub(eye).applyMatrix4(rotation);
        minX = Math.min(minX, point.x);
        maxX = Math.max(maxX, point.x);
        minY = Math.min(minY, point.y);
        maxY = Math.max(maxY, point.y);
        // La camara mira hacia -Z: la profundidad positiva es -point.z.
        minDepth = Math.min(minDepth, -point.z);
        maxDepth = Math.max(maxDepth, -point.z);
      }
    }
  }

  const margin = 1;
  const camera = key.shadow.camera;
  camera.left = minX - margin;
  camera.right = maxX + margin;
  camera.bottom = minY - margin;
  camera.top = maxY + margin;
  camera.near = Math.max(0.1, minDepth - margin);
  camera.far = maxDepth + margin;
  camera.updateProjectionMatrix();
}

/**
 * Genera el par de texturas procedurales del piso (color y rugosidad) en un canvas, con un
 * generador determinista para que la Arena se vea igual en cada recarga y en el gate.
 * No usa assets: son ~4 KB de codigo contra un PNG que nadie mantiene.
 */
function buildPanelTextures(size: number, panels: number): {
  color: THREE.CanvasTexture;
  roughness: THREE.CanvasTexture;
} {
  const colorCanvas = document.createElement("canvas");
  const roughnessCanvas = document.createElement("canvas");
  for (const canvas of [colorCanvas, roughnessCanvas]) {
    canvas.width = size;
    canvas.height = size;
  }
  const colorContext = colorCanvas.getContext("2d") as CanvasRenderingContext2D;
  const roughnessContext = roughnessCanvas.getContext("2d") as CanvasRenderingContext2D;
  const random = seededRandom(0x5eed);
  const cell = size / panels;

  colorContext.fillStyle = "#3d4552";
  colorContext.fillRect(0, 0, size, size);
  roughnessContext.fillStyle = "#b4b4b4";
  roughnessContext.fillRect(0, 0, size, size);

  // Placas: tono propio, bisel claro arriba a la izquierda y sombra abajo a la derecha.
  for (let row = 0; row < panels; row += 1) {
    for (let column = 0; column < panels; column += 1) {
      const x = column * cell;
      const y = row * cell;
      const tone = 0.82 + random() * 0.24;
      colorContext.fillStyle = `rgb(${Math.round(61 * tone)}, ${Math.round(69 * tone)}, ${Math.round(82 * tone)})`;
      colorContext.fillRect(x, y, cell, cell);
      colorContext.fillStyle = "rgba(190, 210, 240, 0.10)";
      colorContext.fillRect(x, y, cell, 1.5);
      colorContext.fillRect(x, y, 1.5, cell);
      colorContext.fillStyle = "rgba(0, 0, 0, 0.28)";
      colorContext.fillRect(x, y + cell - 2, cell, 2);
      colorContext.fillRect(x + cell - 2, y, 2, cell);

      const roughTone = 165 + Math.round(random() * 70);
      roughnessContext.fillStyle = `rgb(${roughTone}, ${roughTone}, ${roughTone})`;
      roughnessContext.fillRect(x, y, cell, cell);
    }
  }

  // Juntas entre placas: mas oscuras y un poco mas lisas.
  colorContext.strokeStyle = "rgba(8, 10, 14, 0.85)";
  colorContext.lineWidth = 3;
  roughnessContext.strokeStyle = "rgba(70, 70, 70, 0.9)";
  roughnessContext.lineWidth = 3;
  for (let index = 0; index <= panels; index += 1) {
    const offset = index * cell;
    for (const context of [colorContext, roughnessContext]) {
      context.beginPath();
      context.moveTo(offset, 0);
      context.lineTo(offset, size);
      context.moveTo(0, offset);
      context.lineTo(size, offset);
      context.stroke();
    }
  }

  // Rayones: lineas finas claras y oscuras, siempre en diagonal corta.
  for (let index = 0; index < 220; index += 1) {
    const x = random() * size;
    const y = random() * size;
    const length = 6 + random() * 46;
    const angle = (random() - 0.5) * 0.9;
    const bright = random() > 0.42;
    colorContext.strokeStyle = bright
      ? `rgba(206, 224, 255, ${0.03 + random() * 0.07})`
      : `rgba(0, 0, 0, ${0.04 + random() * 0.1})`;
    colorContext.lineWidth = random() > 0.8 ? 1.6 : 0.8;
    colorContext.beginPath();
    colorContext.moveTo(x, y);
    colorContext.lineTo(x + Math.cos(angle) * length, y + Math.sin(angle) * length);
    colorContext.stroke();
  }

  // Manchas: grasa y desgaste, con degradado radial para que no se lean como circulos.
  for (let index = 0; index < 18; index += 1) {
    const x = random() * size;
    const y = random() * size;
    const radius = 18 + random() * 62;
    const stain = colorContext.createRadialGradient(x, y, radius * 0.1, x, y, radius);
    stain.addColorStop(0, `rgba(6, 8, 12, ${0.1 + random() * 0.16})`);
    stain.addColorStop(1, "rgba(6, 8, 12, 0)");
    colorContext.fillStyle = stain;
    colorContext.fillRect(x - radius, y - radius, radius * 2, radius * 2);

    const polish = roughnessContext.createRadialGradient(x, y, radius * 0.1, x, y, radius);
    polish.addColorStop(0, "rgba(60, 60, 60, 0.35)");
    polish.addColorStop(1, "rgba(60, 60, 60, 0)");
    roughnessContext.fillStyle = polish;
    roughnessContext.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  }

  // Remaches en las esquinas de cada placa y virutas claras sueltas.
  for (let index = 0; index < 900; index += 1) {
    const x = random() * size;
    const y = random() * size;
    colorContext.fillStyle = `rgba(198, 214, 240, ${random() * 0.05})`;
    colorContext.fillRect(x, y, 1, 1);
  }

  const color = new THREE.CanvasTexture(colorCanvas);
  color.colorSpace = THREE.SRGBColorSpace;
  const roughness = new THREE.CanvasTexture(roughnessCanvas);
  return { color, roughness };
}

/** Congruencial lineal minimo: la textura del piso tiene que ser identica en cada carga. */
function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}
