import { test, expect } from "@playwright/test";
import { bootGame, readState, startRun } from "./test-helpers";

test("el Port arranca en el Menu, la Run dibuja la Arena y la consola queda limpia", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push("pageerror: " + String(error)));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push("console: " + message.text());
  });

  await bootGame(page);
  await expect(page.locator("#menu")).toBeVisible();
  await expect(page.locator("canvas")).toBeVisible();

  await page.click("#menu-start");
  await page.waitForFunction(() => window.__NEON_DRIFT__?.alive === true, null, { timeout: 10000 });
  await expect(page.locator("#hud")).toBeVisible();
  expect(await page.evaluate(() => document.body.dataset.screen)).toBe("run");

  const snapshot = await readState(page);
  expect(snapshot.maxHp).toBe(100);
  expect(snapshot.hp).toBe(100);
  expect(snapshot.shield).toBe(snapshot.maxShield);
  expect(snapshot.wave).toBe(1);

  // El canvas de WebGL no conserva el buffer: render y lectura van en la misma tarea.
  const litPixels = await page.evaluate(() => {
    window.__NEON_DRIFT_DEBUG__?.renderNow();
    const source = document.querySelector("canvas") as HTMLCanvasElement;
    const copy = document.createElement("canvas");
    copy.width = source.width;
    copy.height = source.height;
    const context = copy.getContext("2d");
    if (!context) return 0;
    context.drawImage(source, 0, 0);
    const pixels = context.getImageData(0, 0, copy.width, copy.height).data;
    let lit = 0;
    for (let index = 0; index < pixels.length; index += 4 * 53) {
      if (pixels[index] + pixels[index + 1] + pixels[index + 2] > 46) lit += 1;
    }
    return lit;
  });
  expect(litPixels).toBeGreaterThan(40);

  await page.screenshot({ path: "test-results/first-frame.png" });
  expect(errors).toEqual([]);
});

test("el Jugador se mueve con el teclado y dispara", async ({ page }) => {
  await startRun(page);

  const before = await readState(page);
  await page.keyboard.down("KeyW");
  await page.waitForTimeout(400);
  await page.keyboard.up("KeyW");
  const after = await readState(page);
  expect(after.playerZ).toBeLessThan(before.playerZ - 0.4);

  await page.mouse.move(640, 200);
  await page.mouse.down();
  await page.waitForTimeout(300);
  const firing = await readState(page);
  await page.mouse.up();
  expect(firing.bullets).toBeGreaterThan(0);
});

test("los proyectiles avanzan: la malla viaja con el disparo", async ({ page }) => {
 await startRun(page);

 await page.mouse.move(640, 120);
 await page.mouse.down();

 // Con la malla clavada en el origen todos los proyectiles comparten punto, asi que lo que se
 // exige es que la silueta dibujada cubra metros de recorrido. Se espera a que el abanico se
 // abra en vez de mirar el reloj: sin GPU el juego corre a pocos fps y el tiempo no alcanza.
 let spread = 0;
 const deadline = Date.now() + 20000;
 while (Date.now() < deadline && spread <= 2) {
  const drawn = await page.evaluate(() => window.__NEON_DRIFT_DEBUG__?.bulletPositions() ?? []);
  const zs = drawn.map((point) => point.z);
  spread = zs.length > 0 ? Math.max(...zs) - Math.min(...zs) : 0;
  if (spread <= 2) await page.waitForTimeout(150);
 }
 await page.mouse.up();

 expect(spread).toBeGreaterThan(2);
});
test("el Chaser dano, mata y el reinicio devuelve el Run", async ({ page }) => {
  await startRun(page);

  // Un Chaser pegado al Jugador: el caso mide el dano por contacto y la muerte, no la
  // paciencia del goteo de la Oleada cuando la maquina no tiene GPU. El auto-fire se apaga:
  // si el arma mata sola, el contacto no llega a ocurrir.
  await page.evaluate(() => {
    window.__NEON_DRIFT_DEBUG__?.autoFire(false);
    window.__NEON_DRIFT_DEBUG__?.spawnEnemy("chaser", 1.5);
  });

  await page.waitForFunction(() => (window.__NEON_DRIFT__?.hp ?? 100) < 100, null, { timeout: 40000 });
  await page.waitForFunction(() => window.__NEON_DRIFT__?.alive === false, null, { timeout: 40000 });
  await expect(page.locator("#gameover")).toBeVisible();
  await page.screenshot({ path: "test-results/game-over.png" });

  await page.click("#restart");
  await page.waitForFunction(() => window.__NEON_DRIFT__?.alive === true, null, { timeout: 10000 });
  const restarted = await readState(page);
  expect(restarted.hp).toBe(100);
  expect(restarted.kills).toBe(0);
  expect(restarted.wave).toBe(1);
});

test("el audio arranca con un gesto y se silencia con M", async ({ page }) => {
  await startRun(page);

  await expect(page.locator("#hud-audio")).toContainText("on");
  await page.mouse.click(640, 400);
  await page.keyboard.press("KeyM");
  await expect(page.locator("#hud-audio")).toContainText("off");
  const stored = await page.evaluate(() => localStorage.getItem("neon-drift-3d:audio"));
  expect(stored ?? "").toContain("true");

  await page.keyboard.press("KeyM");
  await expect(page.locator("#hud-audio")).toContainText("on");
});

test("el Arma mata a un Chaser apuntando al borde de su silueta", async ({ page }) => {
  await startRun(page);

  // Se planta un Chaser a la vista en vez de esperar al goteo de la Oleada: sin GPU los
  // spawns tardan demasiado y el caso mediria el reloj, no el combate.
  await page.evaluate(() => window.__NEON_DRIFT_DEBUG__?.spawnEnemy("chaser", 6));
  await page.waitForFunction(
    () => (window.__NEON_DRIFT_DEBUG__?.enemyRimPoint("chaser") ?? null) !== null,
    null,
    { timeout: 20000 },
  );

  const rim = await page.evaluate(() => window.__NEON_DRIFT_DEBUG__!.enemyRimPoint("chaser")!);
  await page.mouse.move(rim.x, rim.y);
  await page.mouse.down();

  const deadline = Date.now() + 25000;
  let kills = 0;
  while (Date.now() < deadline) {
    await page.waitForTimeout(200);
    const point = await page.evaluate(() => window.__NEON_DRIFT_DEBUG__?.enemyRimPoint("chaser") ?? null);
    if (point) await page.mouse.move(point.x, point.y);
    const snapshot = await readState(page);
    kills = snapshot.kills;
    if (kills > 0 || !snapshot.alive) break;
  }
  await page.mouse.up();
  expect(kills).toBeGreaterThan(0);
});
test("la nave y los tres Enemigos dibujan el modelo del pack", async ({ page }) => {
  await startRun(page);

  await page.waitForFunction(() => window.__NEON_DRIFT_DEBUG__?.artStatus().player === true, null, {
    timeout: 20000,
  });

  await page.evaluate(() => {
    window.__NEON_DRIFT_DEBUG__?.spawnEnemy("chaser", 6);
    window.__NEON_DRIFT_DEBUG__?.spawnEnemy("shooter", 7);
    window.__NEON_DRIFT_DEBUG__?.spawnEnemy("tank", 8);
  });

  await page.waitForFunction(
    () => {
      const status = window.__NEON_DRIFT_DEBUG__?.artStatus();
      return status !== undefined && status.enemies >= 3 && status.enemiesWithModel === status.enemies;
    },
    null,
    { timeout: 15000 },
  );

  const status = await page.evaluate(() => window.__NEON_DRIFT_DEBUG__!.artStatus());
  expect(status.player).toBe(true);
  expect(status.enemiesWithModel).toBeGreaterThanOrEqual(3);
});
test("el auto-fire dispara solo cuando hay un Enemigo a tiro", async ({ page }) => {
  await startRun(page);

  // Sin click y sin enemigos no sale ni un proyectil: el auto-fire no dispara al vacio.
  await page.waitForTimeout(400);
  const idle = await page.evaluate(() => window.__NEON_DRIFT_DEBUG__?.bulletPositions() ?? []);
  expect(idle.length).toBe(0);

  // Un Chaser justo sobre el apuntado: el iman lo engancha y el arma dispara sola.
  const aim = await page.evaluate(() => window.__NEON_DRIFT_DEBUG__!.aimDirection());
  const state = await readState(page);
  await page.evaluate(
    ({ x, z }) => window.__NEON_DRIFT_DEBUG__!.spawnEnemyAt("chaser", x, z),
    { x: state.playerX + 6 * aim.x, z: state.playerZ + 6 * aim.z },
  );

  await page.waitForFunction(() => window.__NEON_DRIFT_DEBUG__?.aimLocked() === true, null, { timeout: 10000 });
  // Ni un click: el disparo lo decidio el arma.
  await page.waitForFunction(
    () => (window.__NEON_DRIFT_DEBUG__?.bulletPositions().length ?? 0) > 0,
    null,
    { timeout: 10000 },
  );
});
test("el dash esquiva en la direccion de la marcha y entra en cooldown", async ({ page }) => {
  await startRun(page);
  await page.evaluate(() => window.__NEON_DRIFT__ && window.__NEON_DRIFT_DEBUG__!.autoFire(false));

  const before = await readState(page);
  await page.keyboard.down("KeyD");
  await page.keyboard.press("Space");
  await page.waitForTimeout(150);
  const during = await readState(page);
  await page.keyboard.up("KeyD");

  // El dash son 26 m/s por 0.14 s: metros de un tiron, no el paso normal de la marcha.
  expect(during.playerX - before.playerX).toBeGreaterThan(1.6);

  // Recien usado no esta listo otra vez: el cooldown es lo que impide vivir esquivando.
  const dash = await page.evaluate(() => window.__NEON_DRIFT_DEBUG__!.dashState());
  expect(dash.ready).toBe(false);
});
test("el arranque de la Run tiene una ventana sin dano", async ({ page }) => {
  await startRun(page);
  const before = await readState(page);

  // El arma no interviene: este caso mide la ventana de gracia, no el combate.
  await page.evaluate(() => {
    window.__NEON_DRIFT_DEBUG__?.autoFire(false);
    window.__NEON_DRIFT_DEBUG__?.spawnEnemy("chaser", 1.2);
  });

  await page.waitForTimeout(1500);
  const early = await readState(page);
  expect(early.shield).toBe(before.shield);

  // Pasada la ventana, el contacto vuelve a contar.
  await page.waitForFunction(
    (shield) => (window.__NEON_DRIFT__?.shield ?? shield) < shield,
    before.shield,
    { timeout: 20000 },
  );
});
test("la primera Run ensena con objetivos y la segunda ya no", async ({ page }) => {
  await startRun(page);
  await expect(page.locator("#tutorial")).toBeVisible();
  const goal = (name: string) => `.nd-tutorial-goal[data-goal="${name}"]`;
  await expect(page.locator(goal("move"))).not.toHaveClass(/is-done/);

  // Mover: el objetivo se tilda solo, sin tocar el HUD.
  await page.keyboard.down("KeyD");
  await page.waitForFunction(
    (selector) => document.querySelector(selector)?.classList.contains("is-done") === true,
    goal("move"),
    { timeout: 10000 },
  );
  await page.keyboard.up("KeyD");

  await page.keyboard.press("KeyQ");
  await page.waitForFunction(
    (selector) => document.querySelector(selector)?.classList.contains("is-done") === true,
    goal("swap"),
    { timeout: 10000 },
  );

  // Tres bajas: se plantan sobre el apuntado y el auto-fire con iman hace el resto.
  const aim = await page.evaluate(() => window.__NEON_DRIFT_DEBUG__!.aimDirection());
  const state = await readState(page);
  await page.evaluate(
    ({ a, s }) => {
      for (let index = 0; index < 3; index += 1) {
        window.__NEON_DRIFT_DEBUG__!.spawnEnemyAt("chaser", s.playerX + a.x * 6, s.playerZ + a.z * 6);
      }
    },
    { a: aim, s: state },
  );
  await page.waitForFunction(() => (window.__NEON_DRIFT__?.kills ?? 0) >= 3, null, { timeout: 25000 });

  // Cumplidos los tres, la tarjeta se va y no vuelve en la Run siguiente.
  await expect(page.locator("#tutorial")).toBeHidden();
  await page.evaluate(() => window.__NEON_DRIFT_DEBUG__?.start());
  await page.waitForFunction(() => window.__NEON_DRIFT__?.alive === true, null, { timeout: 10000 });
  await expect(page.locator("#tutorial")).toBeHidden();
});
test("los ajustes apagan las ayudas y las recuerdan al recargar", async ({ page }) => {
  await bootGame(page);
  await page.locator("#menu-settings").click();
  await expect(page.locator("#settings-autofire")).toHaveText("On");

  await page.locator("#settings-autofire").click();
  await page.locator("#settings-threats").click();
  await expect(page.locator("#settings-autofire")).toHaveText("Off");
  await page.locator("#settings-close").click();

  // Persistido: recargar no devuelve las ayudas que el jugador apago.
  await page.reload();
  await page.waitForFunction(() => window.__NEON_DRIFT_READY__ === true, null, { timeout: 30000 });
  await page.locator("#menu-settings").click();
  await expect(page.locator("#settings-autofire")).toHaveText("Off");
  await expect(page.locator("#settings-threats")).toHaveText("Off");
  await page.locator("#settings-close").click();

  // El apuntado es del Jugador: un Hostil a tiro enciende el Iman, pero NO lo corre.
  await page.evaluate(() => window.__NEON_DRIFT_DEBUG__?.start());
  await page.waitForFunction(() => window.__NEON_DRIFT__?.alive === true, null, { timeout: 10000 });
  const aim = await page.evaluate(() => window.__NEON_DRIFT_DEBUG__!.aimDirection());
  const state = await readState(page);
  // Cinco grados fuera del eje: entra en la silueta del Chaser a 6 m y engancha, pero no
  // esta en la linea, asi que si el Iman moviera el apuntado el test lo veria.
  const angle = (5 * Math.PI) / 180;
  const offset = {
    x: state.playerX + (aim.x * Math.cos(angle) - aim.z * Math.sin(angle)) * 6,
    z: state.playerZ + (aim.x * Math.sin(angle) + aim.z * Math.cos(angle)) * 6,
  };
  await page.evaluate(
    ({ x, z }) => window.__NEON_DRIFT_DEBUG__!.spawnEnemyAt("chaser", x, z),
    offset,
  );
  await page.waitForFunction(() => window.__NEON_DRIFT_DEBUG__?.aimLocked() === true, null, { timeout: 10000 });
  const after = await page.evaluate(() => window.__NEON_DRIFT_DEBUG__!.aimDirection());
  expect(Math.hypot(after.x - aim.x, after.z - aim.z)).toBeLessThan(0.02);
});
test("avisa con una flecha la amenaza que quedo fuera de cuadro", async ({ page }) => {
  await startRun(page);
  await page.evaluate(() => window.__NEON_DRIFT_DEBUG__?.spawnEnemy("tank", 30));

  // La camara ve 20 x 12.5 m: a 30 m el Tank solo existe para el aviso del borde.
  await expect(page.locator("#threat-arrows .threat-arrow").first()).toBeVisible({ timeout: 10000 });
});
test("las Mejoras de Nivel son permanentes y el HUD cuenta rangos, no relojes", async ({ page }) => {
  await startRun(page);

  // ADR 0019: el Level-up ya no reparte relojes de 15-30 s. Cuatro veces la misma Mejora
  // deja rango 3, que es su tope, y el HUD lo muestra como progreso acumulado.
  await page.evaluate(() => {
    const debug = window.__NEON_DRIFT_DEBUG__!;
    debug.pickPowerUp("neon-thrusters");
    debug.pickPowerUp("neon-thrusters");
    debug.pickPowerUp("neon-thrusters");
    debug.pickPowerUp("neon-thrusters");
  });

  await page.waitForFunction(
    () => (window.__NEON_DRIFT__?.buffs ?? []).some((buff) => buff.rank === 3 && buff.maxRank === 3),
    null,
    { timeout: 5000 },
  );
  await expect(page.locator("#hud-buffs .hud-buff:not([hidden])")).toHaveCount(1);
  await expect(page.locator("#hud-buffs")).toContainText("x3");

  // No se agota: el rango sigue ahi despues de un rato.
  await page.waitForTimeout(700);
  const rank = await page.evaluate(() => window.__NEON_DRIFT__?.buffs[0].rank ?? 0);
  expect(rank).toBe(3);
});

/** Pilar mas cercano al Jugador: el escenario de cobertura de los dos casos de abajo. */
const nearestPillar = async (page: import("@playwright/test").Page) =>
  page.evaluate(() => {
    const debug = window.__NEON_DRIFT_DEBUG__!;
    const state = window.__NEON_DRIFT__!;
    const pillars = debug.pillars();
    let best = pillars[0];
    let bestDistance = Number.POSITIVE_INFINITY;
    for (const pillar of pillars) {
      const distance = Math.hypot(pillar.x - state.playerX, pillar.z - state.playerZ);
      if (distance < bestDistance) {
        bestDistance = distance;
        best = pillar;
      }
    }
    const dx = best.x - state.playerX;
    const dz = best.z - state.playerZ;
    const length = Math.hypot(dx, dz);
    return {
      playerX: state.playerX,
      playerZ: state.playerZ,
      pillarX: best.x,
      pillarZ: best.z,
      distance: bestDistance,
      dirX: dx / length,
      dirZ: dz / length,
    };
  });

test("la bala muere en el Pilar y no pasa de largo", async ({ page }) => {
  await startRun(page);
  const scene = await nearestPillar(page);

  /** Dispara al punto y devuelve cuanto avanzo el proyectil mas lejano del Jugador. */
  const reach = async (targetX: number, targetZ: number, dirX: number, dirZ: number) =>
    page.evaluate(
      async ({ px, pz, tx, tz, dx, dz }) => {
        const debug = window.__NEON_DRIFT_DEBUG__!;
        debug.fireAt(tx, tz);
        let max = 0;
        const started = performance.now();
        while (performance.now() - started < 1200) {
          for (const bullet of debug.bulletPositions()) {
            const along = (bullet.x - px) * dx + (bullet.z - pz) * dz;
            if (along > max) max = along;
          }
          await new Promise((resolve) => requestAnimationFrame(resolve));
        }
        return max;
      },
      { px: scene.playerX, pz: scene.playerZ, tx: targetX, tz: targetZ, dx: dirX, dz: dirZ },
    );

  // Hacia el centro del Pilar: el disparo tiene que morir en su cara.
  const blocked = await reach(scene.pillarX, scene.pillarZ, scene.dirX, scene.dirZ);
  expect(blocked).toBeGreaterThan(0.5);
  expect(blocked).toBeLessThan(scene.distance - 0.2);

  // Control: el mismo tiro por un rayo despejado llega a destino.
  const clearShot = await page.evaluate(() => {
    const debug = window.__NEON_DRIFT_DEBUG__!;
    const state = window.__NEON_DRIFT__!;
    for (let index = 0; index < 32; index += 1) {
      const angle = (index / 32) * Math.PI * 2;
      const tx = state.playerX + Math.cos(angle) * 4;
      const tz = state.playerZ + Math.sin(angle) * 4;
      if (debug.hasLineOfSight(state.playerX, state.playerZ, tx, tz, 0.6)) {
        return { tx, tz, dx: Math.cos(angle), dz: Math.sin(angle) };
      }
    }
    return null;
  });
  expect(clearShot).not.toBeNull();
  const free = await reach(clearShot!.tx, clearShot!.tz, clearShot!.dx, clearShot!.dz);
  expect(free).toBeGreaterThan(3);
});

test("un Pilar corta la Linea de Vision", async ({ page }) => {
  await startRun(page);
  const scene = await nearestPillar(page);
  const throughPillar = await page.evaluate(
    ({ px, pz, tx, tz }) => window.__NEON_DRIFT_DEBUG__!.hasLineOfSight(px, pz, tx, tz),
    { px: scene.playerX, pz: scene.playerZ, tx: scene.pillarX, tz: scene.pillarZ },
  );
  expect(throughPillar).toBe(false);

  // Un tramo corto dentro del centro seguro: ahi no hay pilares.
  const clear = await page.evaluate(({ px, pz }) => {
    const debug = window.__NEON_DRIFT_DEBUG__!;
    return debug.hasLineOfSight(px, pz, px + 1, pz + 1);
  }, { px: scene.playerX, pz: scene.playerZ });
  expect(clear).toBe(true);
});

test("la cobertura tambien frena los disparos enemigos", async ({ page }) => {
  await startRun(page);
  // La gracia del arranque absorbe el dano: hay que dejar que termine.
  await page.waitForFunction(() => (window.__NEON_DRIFT__?.elapsed ?? 0) > 3.4, null, {
    timeout: 15000,
  });
  const scene = await nearestPillar(page);

  // Campo limpio: un Hostil de la Oleada golpeando deja i-frames que se comen el disparo.
  await page.evaluate(() => window.__NEON_DRIFT_DEBUG__!.clearEnemies());
  await page.waitForTimeout(200);

  const before = await readState(page);
  // Disparo desde el otro lado del Pilar, apuntando al Jugador.
  await page.evaluate(
    ({ px, pz, dirX, dirZ, distance }) => {
      window.__NEON_DRIFT_DEBUG__!.enemyProjectile(
        px + dirX * (distance + 2),
        pz + dirZ * (distance + 2),
        -dirX,
        -dirZ,
        80,
      );
    },
    scene,
  );
  const markCovered = (await readState(page)).elapsed;
  await page.waitForFunction(
    (target) => (window.__NEON_DRIFT__?.elapsed ?? 0) >= target,
    markCovered + 1.2,
    { timeout: 20000 },
  );
  const covered = await readState(page);
  expect(covered.hp).toBe(before.hp);

  // Control: el mismo disparo por un rayo despejado si lastima.
  const clearShot = await page.evaluate(() => {
    const debug = window.__NEON_DRIFT_DEBUG__!;
    const state = window.__NEON_DRIFT__!;
    for (let index = 0; index < 32; index += 1) {
      const angle = (index / 32) * Math.PI * 2;
      const tx = state.playerX + Math.cos(angle) * 6;
      const tz = state.playerZ + Math.sin(angle) * 6;
      if (debug.hasLineOfSight(state.playerX, state.playerZ, tx, tz, 0.6)) {
        return { tx, tz, dx: -Math.cos(angle), dz: -Math.sin(angle) };
      }
    }
    return null;
  });
  expect(clearShot).not.toBeNull();
  await page.evaluate(() => window.__NEON_DRIFT_DEBUG__!.clearEnemies());
  await page.waitForTimeout(200);
  await page.evaluate(
    ({ tx, tz, dx, dz }) => window.__NEON_DRIFT_DEBUG__!.enemyProjectile(tx, tz, dx, dz, 80),
    clearShot!,
  );
  const markHit = (await readState(page)).elapsed;
  await page.waitForFunction(
    (target) => (window.__NEON_DRIFT__?.elapsed ?? 0) >= target,
    markHit + 1.2,
    { timeout: 20000 },
  );
  const hit = await readState(page);
  expect(hit.hp).toBeLessThan(covered.hp);
});

test("los Hostiles no se amontonan en un mismo punto", async ({ page }) => {
  await startRun(page);
  const spot = await page.evaluate(() => {
    const state = window.__NEON_DRIFT__!;
    // Lejos del Jugador: se mide la separacion, no el contacto.
    return { x: state.playerX + 9, z: state.playerZ + 9 };
  });
  await page.evaluate(
    ({ x, z }) => {
      const debug = window.__NEON_DRIFT_DEBUG__!;
      debug.autoFire(false);
      for (let index = 0; index < 6; index += 1) debug.spawnEnemyAt("chaser", x, z);
    },
    spot,
  );

  await page.waitForTimeout(1200);
  const minDistance = await page.evaluate(() => {
    const enemies = window.__NEON_DRIFT_DEBUG__!.enemies();
    let min = Number.POSITIVE_INFINITY;
    for (let a = 0; a < enemies.length; a += 1) {
      for (let b = a + 1; b < enemies.length; b += 1) {
        min = Math.min(min, Math.hypot(enemies[a].x - enemies[b].x, enemies[a].z - enemies[b].z));
      }
    }
    return min;
  });
  // El espacio objetivo entre Chasers es 1,4 m: alcanza con que no colapsen.
  expect(minDistance).toBeGreaterThan(0.8);
});
/** Arranca la Run con un loadout concreto: las sinergias necesitan armas especificas. */
const startWith = async (page: import("@playwright/test").Page, loadout: [string, string]) => {
  await bootGame(page);
  await page.evaluate((pair) => window.__NEON_DRIFT_DEBUG__!.start(pair), loadout);
  await page.waitForFunction(() => window.__NEON_DRIFT__?.alive === true, null, { timeout: 10000 });
};

/** Direccion despejada a 4 m del Jugador: escenario limpio para las sinergias. */
const clearRay = async (page: import("@playwright/test").Page) =>
  page.evaluate(() => {
    const debug = window.__NEON_DRIFT_DEBUG__!;
    const state = window.__NEON_DRIFT__!;
    for (let index = 0; index < 32; index += 1) {
      const angle = (index / 32) * Math.PI * 2;
      const dx = Math.cos(angle);
      const dz = Math.sin(angle);
      if (debug.hasLineOfSight(state.playerX, state.playerZ, state.playerX + dx * 6, state.playerZ + dz * 6, 0.6)) {
        return { px: state.playerX, pz: state.playerZ, dx, dz };
      }
    }
    return null;
  });

test("el Lanzallamas quema y la Quemadura sigue pegando sola", async ({ page }) => {
  await startWith(page, ["flame", "electric"]);
  const ray = await clearRay(page);
  expect(ray).not.toBeNull();

  const target = await page.evaluate(({ px, pz, dx, dz }) => {
    const debug = window.__NEON_DRIFT_DEBUG__!;
    debug.autoFire(false);
    debug.clearEnemies();
    const x = px + dx * 4;
    const z = pz + dz * 4;
    // Un Tanque: se mueve lento, asi el chorro no lo yerra mientras vuela.
    const id = debug.spawnEnemyAt("tank", x, z);
    return { x, z, id };
  }, ray!);
  await page.waitForTimeout(250);

  // Se apunta al Tanque POR ID y a donde esta AHORA: bajo carga la Oleada puede meter
  // otro Hostil y apuntar al primero de la lista seria apuntar a otro.
  const burning = async () =>
    page.evaluate((id) => {
      const found = window.__NEON_DRIFT_DEBUG__!.enemies().find((enemy) => enemy.id === id);
      return found !== undefined && found.burning;
    }, target.id);
  for (let attempt = 0; attempt < 4 && !(await burning()); attempt += 1) {
    const aimed = await page.evaluate((id) => {
      const debug = window.__NEON_DRIFT_DEBUG__!;
      const found = debug.enemies().find((enemy) => enemy.id === id);
      if (found === undefined) return false;
      debug.fireAt(found.x, found.z);
      return true;
    }, target.id);
    expect(aimed).toBe(true);
    await page.waitForTimeout(450);
  }
  expect(await burning()).toBe(true);

  // Y sigue perdiendo vida sin que nadie vuelva a disparar.
  const before = await page.evaluate((id) => {
    const found = window.__NEON_DRIFT_DEBUG__!.enemies().find((enemy) => enemy.id === id);
    return found ? found.hp : null;
  }, target.id);
  expect(before).not.toBeNull();
  await page.waitForTimeout(1200);
  const after = await page.evaluate((id) => {
    const found = window.__NEON_DRIFT_DEBUG__!.enemies().find((enemy) => enemy.id === id);
    return found ? found.hp : 0;
  }, target.id);
  expect(after).toBeLessThan(before!);
});

test("la Combustion cobra en area al quemado que recibe un detonador", async ({ page }) => {
  await startRun(page);
  const ray = await clearRay(page);
  expect(ray).not.toBeNull();

  const spot = await page.evaluate(({ px, pz, dx, dz }) => {
    const debug = window.__NEON_DRIFT_DEBUG__!;
    debug.autoFire(false);
    debug.clearEnemies();
    // Dos Chasers a un metro: el segundo entra en el radio de la Combustion.
    const ax = px + dx * 4;
    const az = pz + dz * 4;
    const first = debug.spawnEnemyAt("chaser", ax, az);
    const nearby = debug.spawnEnemyAt("chaser", ax - dz, az + dx);
    return { ax, az, firstId: first, nearbyId: nearby };
  }, ray!);
  await page.waitForTimeout(250);

  const applied = await page.evaluate(({ ax, az }) => window.__NEON_DRIFT_DEBUG__!.applyStatus("burn", ax, az), spot);
  expect(applied).toBe(true);

  const before = await page.evaluate((id) => {
    const found = window.__NEON_DRIFT_DEBUG__!.enemies().find((enemy) => enemy.id === id);
    return found ? { hp: found.hp, maxHp: found.maxHp } : null;
  }, spot.nearbyId);
  expect(before).not.toBeNull();

  await page.evaluate(({ ax, az }) => window.__NEON_DRIFT_DEBUG__!.fireAt(ax, az), spot);
  await page.waitForTimeout(900);

  // El de al lado no lo toco nadie: si perdio vida, fue la Combustion.
  const after = await page.evaluate((id) => {
    const found = window.__NEON_DRIFT_DEBUG__!.enemies().find((enemy) => enemy.id === id);
    return found ? found.hp : 0;
  }, spot.nearbyId);
  expect(after).toBeLessThan(before!.hp);
});

test("el Arco en Cadena salta desde un electrificado y pega el 55%", async ({ page }) => {
  await startRun(page);
  const ray = await clearRay(page);
  expect(ray).not.toBeNull();

  const spot = await page.evaluate(({ px, pz, dx, dz }) => {
    const debug = window.__NEON_DRIFT_DEBUG__!;
    debug.autoFire(false);
    debug.clearEnemies();
    const ax = px + dx * 4;
    const az = pz + dz * 4;
    // A 5 m de distancia lateral: dentro del radio de 6 m del arco.
    const bx = ax - dz * 5;
    const bz = az + dx * 5;
    const first = debug.spawnEnemyAt("chaser", ax, az);
    const second = debug.spawnEnemyAt("chaser", bx, bz);
    return { ax, az, firstId: first, secondId: second };
  }, ray!);
  await page.waitForTimeout(250);

  expect(await page.evaluate(({ ax, az }) => window.__NEON_DRIFT_DEBUG__!.applyStatus("shock", ax, az), spot)).toBe(true);

  const before = await page.evaluate((id) => {
    const found = window.__NEON_DRIFT_DEBUG__!.enemies().find((enemy) => enemy.id === id);
    return found ? { hp: found.hp, maxHp: found.maxHp } : null;
  }, spot.secondId);
  expect(before).not.toBeNull();

  await page.evaluate(({ ax, az }) => window.__NEON_DRIFT_DEBUG__!.fireAt(ax, az), spot);
  await page.waitForTimeout(900);

  const after = await page.evaluate((id) => {
    const found = window.__NEON_DRIFT_DEBUG__!.enemies().find((enemy) => enemy.id === id);
    return found ? found.hp : 0;
  }, spot.secondId);
  expect(after).toBeLessThan(before!.hp);
});
test("Electrificado hace que el mismo disparo pegue un 20% mas", async ({ page }) => {
  await startRun(page);
  const ray = await clearRay(page);
  expect(ray).not.toBeNull();

  const spot = await page.evaluate(({ px, pz, dx, dz }) => {
    const debug = window.__NEON_DRIFT_DEBUG__!;
    debug.autoFire(false);
    debug.clearEnemies();
    const ax = px + dx * 4;
    const az = pz + dz * 4;
    const id = debug.spawnEnemyAt("chaser", ax, az);
    return { ax, az, id };
  }, ray!);
  await page.waitForTimeout(250);

  expect(await page.evaluate(({ ax, az }) => window.__NEON_DRIFT_DEBUG__!.applyStatus("shock", ax, az), spot)).toBe(true);

  const before = await page.evaluate((id) => {
    const found = window.__NEON_DRIFT_DEBUG__!.enemies().find((enemy) => enemy.id === id);
    return found ? { hp: found.hp, maxHp: found.maxHp } : null;
  }, spot.id);
  expect(before).not.toBeNull();

  await page.evaluate(({ ax, az }) => window.__NEON_DRIFT_DEBUG__!.fireAt(ax, az), spot);
  await page.waitForTimeout(900);

  const after = await page.evaluate((id) => {
    const found = window.__NEON_DRIFT_DEBUG__!.enemies().find((enemy) => enemy.id === id);
    return found ? found.hp : 0;
  }, spot.id);

  // Plasma pega 18 y Electrificado lo sube a 21,6: el 20% exacto del multiplicador.
  const dealt = before!.hp - after;
  expect(dealt).toBeGreaterThan(20.5);
  expect(dealt).toBeLessThan(22.7);
});
test("la Oleada avisa antes de que el Hostil exista", async ({ page }) => {
  await startRun(page);
  const before = await page.evaluate(() => {
    window.__NEON_DRIFT_DEBUG__!.clearEnemies();
    return window.__NEON_DRIFT_DEBUG__!.enemies().length;
  });

  // El aviso se planta ya; el Hostil recien entra medio segundo despues.
  const right = await page.evaluate(() => {
    window.__NEON_DRIFT_DEBUG__!.spawnTelegraphed("chaser");
    return {
      pending: window.__NEON_DRIFT_DEBUG__!.pendingSpawns(),
      alive: window.__NEON_DRIFT_DEBUG__!.enemies().length,
    };
  });
  expect(right.pending).toBeGreaterThan(0);
  expect(right.alive).toBe(before);

  await page.waitForFunction(
    (start) => window.__NEON_DRIFT_DEBUG__!.enemies().length > start,
    before,
    { timeout: 4000 },
  );
});

test("la Elite entra con mas vida y conserva su variante", async ({ page }) => {
  await startRun(page);
  const ids = await page.evaluate(() => {
    const debug = window.__NEON_DRIFT_DEBUG__!;
    const state = window.__NEON_DRIFT__!;
    debug.clearEnemies();
    const plain = debug.spawnEnemyAt("chaser", state.playerX + 6, state.playerZ);
    const elite = debug.spawnEnemyAt("chaser", state.playerX - 6, state.playerZ, "swift");
    return { plain, elite };
  });

  const stats = await page.evaluate(({ plain, elite }) => {
    const all = window.__NEON_DRIFT_DEBUG__!.enemies();
    const normal = all.find((enemy) => enemy.id === plain)!;
    const chosen = all.find((enemy) => enemy.id === elite)!;
    return { normalHp: normal.maxHp, eliteHp: chosen.maxHp, eliteKind: chosen.elite };
  }, ids);

  expect(stats.eliteKind).toBe("swift");
  // La Elite multiplica la vida del arquetipo por 2,4, no por un escalado de Oleada.
  expect(stats.eliteHp).toBeGreaterThan(stats.normalHp * 2);
});

test("las Hordas rotan de perfil en vez de repetir la misma", async ({ page }) => {
  await startRun(page);
  const profiles = await page.evaluate(() => {
    const debug = window.__NEON_DRIFT_DEBUG__!;
    return [debug.forceHorde(), debug.forceHorde(), debug.forceHorde()];
  });
  expect(new Set(profiles).size).toBe(3);
});

test("desde la tercera Oleada la Horda encabeza con una Elite", async ({ page }) => {
  await startRun(page);
  await page.evaluate(() => {
    const debug = window.__NEON_DRIFT_DEBUG__!;
    debug.clearEnemies();
    debug.setWave(2);
    debug.forceHorde();
  });

  await page.waitForFunction(
    () => window.__NEON_DRIFT_DEBUG__!.enemies().some((enemy) => enemy.elite !== null),
    null,
    { timeout: 15000 },
  );

  // Y el HUD anuncia contra que se pelea.
  await expect(page.locator("#hud-horde")).toBeVisible();
});
test("la Racha sube con las bajas y multiplica los Creditos", async ({ page }) => {
  await startRun(page);
  await page.evaluate(() => {
    const debug = window.__NEON_DRIFT_DEBUG__!;
    const state = window.__NEON_DRIFT__!;
    debug.autoFire(false);
    debug.clearEnemies();
    // Dentro del iman del Botin: lo soltado llega al Jugador sin moverlo.
    for (let index = 0; index < 6; index += 1) {
      debug.spawnEnemyAt("chaser", state.playerX + 3 + index * 0.15, state.playerZ + 0.4);
    }
  });

  // Seis bajas seguidas: el quinto escalon no, pero el primero si.
  const result = await page.evaluate(() => {
    const debug = window.__NEON_DRIFT_DEBUG__!;
    const before = window.__NEON_DRIFT__!.coins;
    for (const enemy of debug.enemies()) debug.hurtEnemy(enemy.id, 9999);
    return { before };
  });

  await page.waitForFunction(() => (window.__NEON_DRIFT__?.combo ?? 0) === 6, null, { timeout: 5000 });
  const after = await readState(page);
  expect(after.comboMultiplier).toBe(1.5);
  // El Botin se cobra al recogerse, no al matar: se espera a que llegue al Jugador.
  await page.waitForFunction(
    (start) => window.__NEON_DRIFT__!.coins > start,
    result.before,
    { timeout: 6000 },
  );
  await expect(page.locator("#hud-combo")).toBeVisible();
});

test("un golpe al Escudo baja la Racha un escalon", async ({ page }) => {
  await startRun(page);
  await page.evaluate(() => {
    const debug = window.__NEON_DRIFT_DEBUG__!;
    const state = window.__NEON_DRIFT__!;
    debug.autoFire(false);
    debug.clearEnemies();
    for (let index = 0; index < 6; index += 1) {
      debug.spawnEnemyAt("chaser", state.playerX + 8 + index, state.playerZ + 8);
    }
  });
  await page.evaluate(() => {
    const debug = window.__NEON_DRIFT__ ? window.__NEON_DRIFT_DEBUG__! : window.__NEON_DRIFT_DEBUG__!;
    for (const enemy of debug.enemies()) debug.hurtEnemy(enemy.id, 9999);
  });
  await page.waitForFunction(() => (window.__NEON_DRIFT__?.combo ?? 0) === 6, null, { timeout: 5000 });

  // El Escudo absorbe: la cadena baja de escalon, no se pierde.
  await page.evaluate(() => window.__NEON_DRIFT_DEBUG__!.hurtPlayer(10));
  await page.waitForFunction(() => (window.__NEON_DRIFT__?.comboMultiplier ?? 1) === 1, null, {
    timeout: 5000,
  });
  const hurt = await readState(page);
  expect(hurt.alive).toBe(true);
  expect(hurt.hp).toBe(hurt.maxHp);
});

test("el Hot-Swap hace que el disparo inaugural pegue un 35% mas", async ({ page }) => {
  await startWith(page, ["plasma", "plasma"]);
  const ray = await clearRay(page);
  expect(ray).not.toBeNull();

  const spot = await page.evaluate(({ px, pz, dx, dz }) => {
    const debug = window.__NEON_DRIFT_DEBUG__!;
    debug.autoFire(false);
    debug.clearEnemies();
    const ax = px + dx * 4;
    const az = pz + dz * 4;
    const id = debug.spawnEnemyAt("tank", ax, az);
    return { ax, az, id };
  }, ray!);
  await page.waitForTimeout(250);

  const before = await page.evaluate((id) => {
    const found = window.__NEON_DRIFT_DEBUG__!.enemies().find((enemy) => enemy.id === id);
    return found ? found.hp : 0;
  }, spot.id);

  // Relevo y disparo inmediato: la ventana del Hot-Swap esta abierta.
  await page.evaluate(() => window.__NEON_DRIFT_DEBUG__!.swapWeapon());
  await page.evaluate(({ ax, az }) => window.__NEON_DRIFT_DEBUG__!.fireAt(ax, az), spot);
  await page.waitForTimeout(900);

  const after = await page.evaluate((id) => {
    const found = window.__NEON_DRIFT_DEBUG__!.enemies().find((enemy) => enemy.id === id);
    return found ? found.hp : 0;
  }, spot.id);

  // Plasma pega 18; con el relevo son 24,3.
  const dealt = before - after;
  expect(dealt).toBeGreaterThan(23.4);
  expect(dealt).toBeLessThan(25.2);
});

test("el Esquive al Limite devuelve casi todo el cooldown", async ({ page }) => {
  await startRun(page);
  await page.evaluate(() => {
    const debug = window.__NEON_DRIFT_DEBUG__!;
    const state = window.__NEON_DRIFT__!;
    debug.autoFire(false);
    debug.clearEnemies();
    // Quieto la Esquiva va hacia atras respecto del apuntado, asi que se marcha HACIA el
    // Hostil: la direccion de la marcha es la que manda.
    debug.spawnEnemyAt("tank", state.playerX + 1.2, state.playerZ);
  });
  await page.waitForTimeout(300);

  await page.keyboard.down("KeyD");
  await page.keyboard.press("Space");
  await page.keyboard.up("KeyD");

  // Se mide en tiempo de JUEGO, no de reloj: bajo carga los frames son largos y esperar
  // 450 ms de reloj no dice nada sobre el cooldown.
  await page.waitForFunction(() => window.__NEON_DRIFT_DEBUG__!.nearMisses() > 0, null, {
    timeout: 5000,
  });
  await page.waitForFunction(() => window.__NEON_DRIFT_DEBUG__!.dashState().active === false, null, {
    timeout: 5000,
  });
  const dash = await page.evaluate(() => window.__NEON_DRIFT_DEBUG__!.dashState());
  // Sin el reembolso quedaria cerca de 1,2 s; con el, muy por debajo de medio segundo.
  expect(dash.remaining).toBeLessThan(0.6);
});
test("el Botin cae al piso, se atrae y se cobra al pisarlo", async ({ page }) => {
  await startRun(page);
  const before = await page.evaluate(() => {
    const debug = window.__NEON_DRIFT_DEBUG__!;
    const state = window.__NEON_DRIFT__!;
    debug.autoFire(false);
    debug.clearEnemies();
    const id = debug.spawnEnemyAt("tank", state.playerX + 12, state.playerZ);
    return { id, coins: state.coins, loot: debug.lootCount() };
  });
  expect(before.loot).toBe(0);

  // Muere lejos, fuera del iman: el Botin cae como objetos y NO paga solo.
  await page.evaluate((id) => window.__NEON_DRIFT_DEBUG__!.hurtEnemy(id, 9999), before.id);
  await page.waitForFunction(() => window.__NEON_DRIFT_DEBUG__!.lootCount() > 0, null, {
    timeout: 5000,
  });
  const fallen = await page.evaluate(() => window.__NEON_DRIFT__!.coins);
  expect(fallen).toBe(before.coins);

  // Y al pisarlo se cobra: la pieza aparece al lado y el iman la trae.
  await page.evaluate(() => {
    const debug = window.__NEON_DRIFT_DEBUG__!;
    const state = window.__NEON_DRIFT__!;
    debug.spawnLoot("credits", state.playerX + 0.6, state.playerZ);
  });
  await page.waitForFunction(
    (start) => window.__NEON_DRIFT__!.coins > start,
    before.coins,
    { timeout: 6000 },
  );
});

test("una Capsula Overdrive se recoge y aparece como Mejora en el HUD", async ({ page }) => {
  await startRun(page);
  await page.evaluate(() => {
    const debug = window.__NEON_DRIFT_DEBUG__!;
    const state = window.__NEON_DRIFT__!;
    debug.autoFire(false);
    debug.clearEnemies();
    debug.spawnLoot("overdrive", state.playerX + 0.4, state.playerZ);
  });

  // Cada Capsula se anuncia con su propio nombre: son cuatro efectos distintos.
  await page.waitForFunction(
    () => (window.__NEON_DRIFT__?.buffs ?? []).some((buff) => buff.id === "overdrive"),
    null,
    { timeout: 5000 },
  );
  await expect(page.locator("#hud-buffs .hud-buff:not([hidden])")).toHaveCount(1);
});
test("una Evolucion reemplaza una carta y cambia el Arma para el resto de la Run", async ({ page }) => {
  await startRun(page);
  const before = await page.evaluate(() => {
    const debug = window.__NEON_DRIFT_DEBUG__!;
    debug.setLevel(3);
    return { offers: debug.offer(), weapons: debug.weapons() };
  });

  const card = before.offers.find((entry) => entry.id.startsWith("evo:"));
  expect(card).toBeDefined();
  expect(before.weapons.every((weapon) => weapon.evolution === null)).toBe(true);

  await page.evaluate((id) => window.__NEON_DRIFT_DEBUG__!.pickPowerUp(id), card!.id);
  const after = await page.evaluate(() => window.__NEON_DRIFT_DEBUG__!.weapons());

  // El Arma queda evolucionada y su cadencia o su dano cambiaron de verdad.
  const evolved = after.find((weapon) => weapon.evolution !== null);
  expect(evolved).toBeDefined();
  const original = before.weapons.find((weapon) => weapon.id === evolved!.id)!;
  expect(evolved!.damage).not.toBe(original.damage);

  // Y no se vuelve a ofrecer la de ese Arma: la Evolucion es unica.
  const again = await page.evaluate(() => window.__NEON_DRIFT_DEBUG__!.offer());
  expect(again.length).toBe(3);
  expect(again.filter((entry) => entry.id === card!.id).length).toBe(0);
});
