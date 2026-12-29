import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

export interface NormalizeOptions {
  /**
   * Giro en Y aplicado antes de medir, en radianes. Los craft del pack Kenney miran a -Z
   * y el juego asume +Z (las entidades usan atan2(dx, dz)), asi que llegan con Math.PI.
   */
  yaw?: number;
  /**
   * Donde queda el origen. `ground` apoya la base en Y=0, que es lo que necesita un actor
   * sobre la Arena. `center` deja el centro geometrico en el origen, que es lo que necesita
   * un Prop de Arma: lo cuelga un Pedestal o lo encuadra una camara, nunca lo posa.
   */
  anchor?: "ground" | "center";
}

/**
 * Carga un GLB y lo normaliza a un tamano de mundo concreto, centrado y mirando +Z.
 * Devuelve un grupo con transformada identidad que envuelve la escena del GLB: asi lo que
 * se mide o se cuelga de el (materiales, franjas, sombras) vive en el mismo espacio metrico.
 * Si el archivo falta o falla, devuelve null: el juego cae a geometria procedural.
 */
export async function loadNormalizedModel(
  url: string,
  targetSize: number,
  options: NormalizeOptions = {},
): Promise<THREE.Group | null> {
  const loader = new GLTFLoader();
  try {
    const gltf = await loader.loadAsync(url);
    const model = gltf.scene;
    model.rotation.y = options.yaw ?? 0;

    const box = new THREE.Box3().setFromObject(model);
    const size = box.getSize(new THREE.Vector3());
    const longest = Math.max(size.x, size.z, size.y) || 1;
    const scale = targetSize / longest;
    model.scale.setScalar(scale);

    const scaledBox = new THREE.Box3().setFromObject(model);
    const center = scaledBox.getCenter(new THREE.Vector3());
    model.position.sub(center);
    if ((options.anchor ?? "ground") === "ground") {
      model.position.y += scaledBox.getSize(new THREE.Vector3()).y / 2;
    }

    model.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        child.castShadow = true;
        // La capa de render enciende las sombras; el casco no recibe sombra propia.
        child.receiveShadow = false;
      }
    });

    const wrapper = new THREE.Group();
    wrapper.name = model.name || "model";
    wrapper.add(model);
    return wrapper;
  } catch {
    return null;
  }
}
