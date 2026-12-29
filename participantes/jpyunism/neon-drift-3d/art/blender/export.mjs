#!/usr/bin/env node
/*
 * Exporta el arte de un Arma: `npm run art:export -- plasma`.
 *
 * Existe para que el color del acento tenga una sola fuente. El emisivo de un Arma vive en
 * WEAPONS[].color (src/core/Constants.ts) y no en el binario, asi que este script lo lee de
 * ahi y se lo pasa a Blender como argumento (ADR 0022). Si no lo encuentra, falla: es mejor
 * un export roto que un icono con el color equivocado.
 */
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const ICON = "256";

const id = process.argv[2];
if (!id) {
  console.error("uso: npm run art:export -- <arma>   (plasma, pulse, grenade, electric, flame)");
  process.exit(1);
}

/** Color del Arma tal como esta en el catalogo: unica fuente del emisivo. */
function weaponColor(weapon) {
  const source = readFileSync(resolve(ROOT, "src/core/Constants.ts"), "utf8");
  const entry = new RegExp("\\b" + weapon + ": \\{([\\s\\S]*?)\\n  \\}", "m").exec(source);
  if (entry === null) return null;
  const color = /color:\s*0x([0-9a-fA-F]{6})/.exec(entry[1]);
  return color === null ? null : color[1].toLowerCase();
}

const color = weaponColor(id);
if (color === null) {
  console.error(`no se pudo leer el color de ${id} en src/core/Constants.ts`);
  process.exit(1);
}

const blend = resolve(ROOT, "art/blender", id + ".blend");
if (!existsSync(blend)) {
  console.error(`no existe ${blend}; primero hay que modelarlo`);
  process.exit(1);
}

const blender = process.env.BLENDER ?? "blender";
const args = [
  "-b",
  "-P",
  resolve(ROOT, "art/blender/export.py"),
  "--",
  "--id",
  id,
  "--color",
  color,
  "--icon",
  ICON,
];
const result = spawnSync(blender, args, { stdio: "inherit", cwd: ROOT });
if (result.error) {
  console.error(`no se pudo ejecutar Blender (${blender}); se puede apuntar otro con BLENDER`);
  process.exit(1);
}
process.exit(result.status ?? 1);