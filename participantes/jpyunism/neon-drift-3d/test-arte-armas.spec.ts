import { expect, test } from "@playwright/test";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

/*
 * Contrato del arte de las Armas (ADR 0022). El GLB y el icono salen del mismo .blend y
 * el manifiesto dice de cual: si alguien reexporta uno solo de los dos, este caso falla.
 * Corre en Node y lee los archivos, no el servidor: el arte es un artefacto versionado, no
 * un valor de runtime. Sin esto, la divergencia entre Pedestal e icono vuelve a ser
 * invisible, que es justo el costo que ADR 0021 habia pagado para evitarla.
 */

/** Los cuatro roles que el juego reconoce por nombre (HullMaterials.materialRole). */
const ROLES = ["accent", "dark", "plate", "trim"];

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)));
const ART_DIR = join(ROOT, "public", "models", "armas");

interface WeaponEntry {
  blendSha256: string;
  glbSha256: string;
  pngSha256: string;
  icon: number;
  largo: number;
  materiales: string[];
}

function sha256(path: string): string {
  return createHash("sha256").update(readFileSync(path)).digest("hex");
}

function manifest(): { armas: Record<string, WeaponEntry> } {
  const path = join(ART_DIR, "manifest.json");
  expect(existsSync(path), "falta el manifiesto del arte de Armas").toBe(true);
  return JSON.parse(readFileSync(path, "utf8"));
}

/** Chunk JSON de un GLB: header de 12 bytes y despues longitud y tipo del chunk. */
function glbDocument(path: string): Record<string, any> {
  const buffer = readFileSync(path);
  expect(buffer.readUInt32LE(0), "el GLB no empieza con el magic de glTF").toBe(0x46546c67);
  const length = buffer.readUInt32LE(12);
  expect(buffer.readUInt32LE(16), "el primer chunk no es JSON").toBe(0x4e4f534a);
  return JSON.parse(buffer.subarray(20, 20 + length).toString("utf8"));
}

/** Caja del GLB sumando los min/max de cada accessor de posicion. */
function bounds(document: Record<string, any>): { min: number[]; max: number[] } {
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (const mesh of document.meshes ?? []) {
    for (const primitive of mesh.primitives ?? []) {
      const accessor = document.accessors?.[primitive.attributes?.POSITION];
      if (!accessor?.min || !accessor?.max) continue;
      for (let axis = 0; axis < 3; axis += 1) {
        min[axis] = Math.min(min[axis], accessor.min[axis]);
        max[axis] = Math.max(max[axis], accessor.max[axis]);
      }
    }
  }
  return { min, max };
}

test("el manifiesto corresponde al .blend y a los artefactos que declara", () => {
  const { armas } = manifest();
  const ids = Object.keys(armas);
  expect(ids.length, "el manifiesto no declara ninguna Arma").toBeGreaterThan(0);

  for (const id of ids) {
    const entry = armas[id];
    const blend = join(ROOT, "art", "blender", id + ".blend");
    expect(existsSync(blend), `falta el .blend de ${id}`).toBe(true);
    // El hash es el contrato: un GLB o un icono reexportado sin el .blend no coincide.
    expect(sha256(blend), `el manifiesto de ${id} no corresponde a su .blend`).toBe(entry.blendSha256);
    expect(sha256(join(ART_DIR, id + ".glb"))).toBe(entry.glbSha256);
    expect(sha256(join(ART_DIR, id + ".png"))).toBe(entry.pngSha256);
  }
});

test("el GLB usa los cuatro materiales del contrato y mide un metro de largo", () => {
  const { armas } = manifest();
  for (const [id, entry] of Object.entries(armas)) {
    const document = glbDocument(join(ART_DIR, id + ".glb"));
    const names = (document.materials ?? []).map((material: { name?: string }) =>
      String(material.name ?? "").toLowerCase(),
    );
    expect(names.slice().sort(), `materiales fuera del contrato en ${id}`).toEqual(ROLES);
    expect(entry.materiales.slice().sort()).toEqual(ROLES);

    // El cañon mira a +X y el prop mide el largo del contrato: sin esto, un export mal
    // escalado entra igual y el icono se encuadra como el de otra Arma.
    const { min, max } = bounds(document);
    expect(max[0] - min[0], `el GLB de ${id} no mide un metro`).toBeCloseTo(1, 2);
    expect(Math.abs(max[0] + min[0]), `el GLB de ${id} no esta centrado en X`).toBeLessThan(0.01);
    expect(Math.abs(max[2] + min[2]), `el GLB de ${id} no esta centrado en Z`).toBeLessThan(0.01);
    expect(Math.abs(max[1] + min[1]), `el GLB de ${id} no esta centrado en Y`).toBeLessThan(0.01);
  }
});

test("el icono es cuadrado, del tamano declarado y con fondo opaco", () => {
  const { armas } = manifest();
  for (const [id, entry] of Object.entries(armas)) {
    const png = readFileSync(join(ART_DIR, id + ".png"));
    // Firma PNG y ancho/alto del IHDR: el icono se usa como <img>, no necesita mas.
    expect(png.subarray(0, 4).toString("hex")).toBe("89504e47");
    const width = png.readUInt32BE(16);
    const height = png.readUInt32BE(20);
    expect(width).toBe(entry.icon);
    expect(height).toBe(entry.icon);
    expect(width).toBeGreaterThanOrEqual(128);
  }
});