import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { HDRLoader } from "three/examples/jsm/loaders/HDRLoader.js";

/**
 * Capa de render del Port: tone mapping, sombras, IBL y bloom sobre la escena de three.js.
 *
 * `Game` es el unico que la conoce: construye el renderer, llama a `configureRenderer` una vez,
 * espera a `createRenderLayer` y desde ahi dibuja siempre con `layer.render(scene, camera)`.
 * Nunca se llama a `renderer.render` directamente, porque se saltearia el composer (y con el,
 * el bloom y el tone mapping final).
 */
export interface RenderLayer {
  render(scene: THREE.Scene, camera: THREE.Camera): void;
  setSize(width: number, height: number): void;
}

/**
 * Numeros de presentacion del render. No son gameplay (por eso no viven en `Constants.ts`),
 * pero estan todos aca, documentados y en un solo lugar, para poder afinarlos sin buscarlos
 * por la escena. Escala metrica: 1 unidad = 1 metro.
 */
const RENDER = {
  /** Exposicion de ACES. Sube el brillo general sin recortar los emissives. */
  exposure: 1.05,
  /** Techo de devicePixelRatio: 2 en escritorio, 1.5 en telefono (pantalla de ~1.5 Mpx). */
  maxPixelRatioDesktop: 2,
  maxPixelRatioTouch: 1.5,
  /** Intensidad del environment (IBL). Baja a proposito: la Arena es oscura y el HDRI solo debe leerse en metales. */
  environmentIntensity: 0.9,
  /**
   * Bloom: se mide sobre el buffer lineal antes del tone mapping. Con 0.45 florecen los emissives
   * magenta (luminancia ~0.45-0.6) y el piso queda afuera (su maximo medido es 0.21).
   */
  bloomThreshold: 0.45,
  bloomStrength: 0.55,
  bloomRadius: 0.45,
  /** Divisor de resolucion del bloom: 2 = el bright-pass arranca a 1/4 de los pixeles reales. */
  bloomDivisor: 2,
  /** Cada cuantos frames se revisa que malla nueva puede proyectar sombra (2 Hz a 60 fps). */
  shadowSweepFrames: 30,
  /** Radio minimo de silueta para proyectar sombra: deja afuera los proyectiles. */
  minShadowCasterRadius: 0.35,
} as const;

/** HDRI CC0 de Poly Haven. Detalle de licencia en `public/assets/env/CREDITS.md`. */
const HDRI_URL = `${import.meta.env.BASE_URL}assets/env/neon_photostudio_1k.hdr`;

/**
 * Deja el renderer listo para mirar como un juego moderno: ACES, sRGB, shadow map PCF suave y
 * un techo de pixel ratio. Se llama una sola vez, apenas se crea el `WebGLRenderer`.
 */
export function configureRenderer(renderer: THREE.WebGLRenderer): void {
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = RENDER.exposure;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  // Sin GPU (SwiftShader/llvmpipe: headless, CI, maquinas viejas) las sombras y el bloom
  // cuestan mas de lo que aportan y el juego cae a menos de 10 fps: se apagan solos.
  renderer.shadowMap.enabled = !isSoftwareRenderer(renderer);
  // three r188 elimino PCFSoftShadowMap (avisa y cae a PCF). Se pide PCF directo: filtrado suave
  // con shadow.radius, sin el warning en consola.
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.setPixelRatio(isSoftwareRenderer(renderer) ? 1 : Math.min(window.devicePixelRatio || 1, maxPixelRatio()));
}

/** Detecta rasterizado por software: sin GPU no hay presupuesto para post-proceso ni sombras. */
function isSoftwareRenderer(renderer: THREE.WebGLRenderer): boolean {
  try {
    const context = renderer.getContext();
    const info = context.getExtension("WEBGL_debug_renderer_info");
    const name = info === null ? "" : String(context.getParameter(info.UNMASKED_RENDERER_WEBGL));
    return /swiftshader|llvmpipe|softwarerasterizer|software/i.test(name);
  } catch {
    return false;
  }
}

/**
 * Arma el composer (RenderPass + bloom + OutputPass) y el environment del HDRI.
 * El fondo de la escena sigue siendo el color plano de `COLORS.background`: el HDRI ilumina y
 * se refleja, pero no se ve como cielo. Asi la Arena conserva su look de interior neon y no se
 * cuela un estudio fotografico de fondo.
 */
export async function createRenderLayer(renderer: THREE.WebGLRenderer, scene: THREE.Scene): Promise<RenderLayer> {
  await applyEnvironment(renderer, scene);

  // Camino sin GPU: dibujo directo, sin composer. El tone mapping sigue, porque es del renderer.
  if (isSoftwareRenderer(renderer)) {
    console.info("Neon Drift 3D: render por software detectado, se apaga bloom y sombras.");
    return {
      render(targetScene: THREE.Scene, camera: THREE.Camera): void {
        renderer.render(targetScene, camera);
      },
      setSize(width: number, height: number): void {
        renderer.setSize(width, height, false);
      },
    };
  }

  const size = renderer.getSize(new THREE.Vector2());
  const composer = new EffectComposer(renderer);
  composer.setPixelRatio(renderer.getPixelRatio());

  const renderPass = new RenderPass(scene, new THREE.PerspectiveCamera());
  const bloom = new UnrealBloomPass(
    new THREE.Vector2(1, 1),
    RENDER.bloomStrength,
    RENDER.bloomRadius,
    RENDER.bloomThreshold,
  );
  composer.addPass(renderPass);
  composer.addPass(bloom);
  // OutputPass aplica el tone mapping y la conversion a sRGB una sola vez, al final de la cadena.
  composer.addPass(new OutputPass());

  let framesToSweep = 0;
  const layer: RenderLayer = {
    render(targetScene: THREE.Scene, camera: THREE.Camera): void {
      // La camara llega por parametro en cada frame: el rig puede reconstruirla al redimensionar.
      renderPass.scene = targetScene;
      renderPass.camera = camera;
      framesToSweep -= 1;
      if (framesToSweep <= 0) {
        targetScene.traverse(markShadowCaster);
        framesToSweep = RENDER.shadowSweepFrames;
      }
      composer.render();
    },
    setSize(width: number, height: number): void {
      if (width <= 0 || height <= 0) return;
      const ratio = renderer.getPixelRatio();
      composer.setPixelRatio(ratio);
      composer.setSize(width, height);
      // El composer ya paso el tamaño completo a los passes; el bloom se achica para que sea barato.
      bloom.setSize((width * ratio) / RENDER.bloomDivisor, (height * ratio) / RENDER.bloomDivisor);
    },
  };

  // Si todavia no hubo resize el renderer mide 0: el composer necesita al menos 1 px.
  layer.setSize(Math.max(1, size.x), Math.max(1, size.y));
  return layer;
}

/**
 * El HDRI es solo reflection probe: PMREM lo prefiltra a roughness y queda en `scene.environment`.
 * `HDRLoader` es el RGBE de three r188 (el viejo `RGBELoader` quedo deprecado).
 * Si el archivo no carga (sin red, build sin assets) el juego sigue andando sin IBL en vez de
 * romper el arranque: las sombras y el bloom no dependen de esto.
 */
async function applyEnvironment(renderer: THREE.WebGLRenderer, scene: THREE.Scene): Promise<void> {
  const loader = new HDRLoader();
  try {
    const equirect = await loader.loadAsync(HDRI_URL);
    equirect.mapping = THREE.EquirectangularReflectionMapping;
    const pmrem = new THREE.PMREMGenerator(renderer);
    pmrem.compileEquirectangularShader();
    const target = pmrem.fromEquirectangular(equirect);
    scene.environment = target.texture;
    scene.environmentIntensity = RENDER.environmentIntensity;
    // El fondo NO se toca: queda el color plano de la Arena.
    equirect.dispose();
    pmrem.dispose();
  } catch (error) {
    console.warn("No se pudo cargar el HDRI del environment, se sigue sin IBL:", error);
  }
}

/**
 * Habilita la sombra de las mallas que valen la pena (Jugador, Enemigos, Pilares) y deja afuera
 * los halos transparentes y los proyectiles, que solo agregarian draw calls al shadow pass.
 * Corre cada `shadowSweepFrames` frames porque los enemigos y las balas se crean durante el Run;
 * asi nadie tiene que acordarse de tocar `castShadow` en las entidades.
 */
function markShadowCaster(object: THREE.Object3D): void {
  const mesh = object as THREE.Mesh;
  if (mesh.isMesh !== true || mesh.castShadow) return;
  if (!castsOpaqueShadow(mesh.material)) return;
  const geometry = mesh.geometry;
  if (geometry.boundingSphere === null) geometry.computeBoundingSphere();
  const sphere = geometry.boundingSphere;
  if (sphere === null || sphere.radius < RENDER.minShadowCasterRadius) return;
  mesh.castShadow = true;
}

/** Un material transparente no proyecta sombra: el halo y el escudo quedan afuera del shadow pass. */
function castsOpaqueShadow(material: THREE.Material | THREE.Material[]): boolean {
  if (Array.isArray(material)) {
    for (const item of material) {
      if (item.transparent || item.opacity < 1) return false;
    }
    return true;
  }
  return !material.transparent && material.opacity >= 1;
}

/** Techo de densidad de pixeles: los telefonos no aguantan bloom + IBL + sombras a 3x. */
function maxPixelRatio(): number {
  const touch = typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches;
  return touch ? RENDER.maxPixelRatioTouch : RENDER.maxPixelRatioDesktop;
}
