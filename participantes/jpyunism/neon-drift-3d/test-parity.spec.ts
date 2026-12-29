import { test, expect } from "@playwright/test";
import type { Page } from "@playwright/test";
import { bootGame, readState, startRun } from "./test-helpers";

// El navegador del gate habla ingles; el Menu tiene que leerse igual en espanol neutro.
test.use({ locale: "es-AR" });

/**
 * Dispara hasta que el golpe entra. El reloj del juego avanza por frames y el delta se
 * clampea, asi que a pocos fps esperar milisegundos no alcanza para cumplir un cooldown:
 * se insiste con el disparo y se lee el empuje que quedo registrado.
 */
const shootUntilPushed = async (page: Page, kind: string): Promise<number> => {
  let push = 0;
  for (let attempt = 0; attempt < 40 && push === 0; attempt += 1) {
    push = await page.evaluate((wanted) => {
      const debug = window.__NEON_DRIFT_DEBUG__!;
      const target = debug.enemies().find((enemy) => enemy.kind === wanted);
      if (target === undefined) return 0;
      debug.fireAt(target.x, target.z);
      return debug.enemyPush(target.id);
    }, kind);
    if (push === 0) await page.waitForTimeout(150);
  }
  return push;
};

test("los tres arquetipos aparecen y el Shooter hace dano a distancia", async ({ page }) => {
  await startRun(page);

  await page.evaluate(() => {
    window.__NEON_DRIFT_DEBUG__?.spawnEnemy("shooter", 7);
    window.__NEON_DRIFT_DEBUG__?.spawnEnemy("tank", 8);
  });

  await page.waitForFunction(
    () => {
      const kinds = window.__NEON_DRIFT_DEBUG__?.enemyKinds() ?? [];
      return kinds.includes("shooter") && kinds.includes("tank");
    },
    null,
    { timeout: 10000 },
  );

  const before = await readState(page);
  await page.waitForFunction(
    (start) => {
      const state = window.__NEON_DRIFT__;
      if (!state) return false;
      return state.shield + state.hp < start;
    },
    before.shield + before.hp,
    { timeout: 30000 },
  );

  expect((await readState(page)).alive).toBe(true);
});

test("Q cambia de Arma y el HUD marca el slot activo", async ({ page }) => {
  await startRun(page);

  const before = await readState(page);
  expect(before.activeWeapon).toBe(0);
  await expect(page.locator("#hud-slot-0")).toHaveClass(/active/);

  await page.keyboard.press("KeyQ");
  const after = await readState(page);
  expect(after.activeWeapon).toBe(1);
  await expect(page.locator("#hud-slot-1")).toHaveClass(/active/);
  await expect(page.locator("#hud-slot-0")).not.toHaveClass(/active/);
});

test("la Experiencia abre el level-up y la opcion elegida se aplica", async ({ page }) => {
  await startRun(page);

  await page.evaluate(() => window.__NEON_DRIFT_DEBUG__?.forceLevelUp());
  await expect(page.locator("#levelup")).toBeVisible();
  expect(await page.evaluate(() => document.body.dataset.screen)).toBe("levelup");
  await expect(page.locator("#levelup-option-0")).toBeVisible();

  const level = (await readState(page)).level;
  await page.click("#levelup-option-0");
  await expect(page.locator("#levelup")).toBeHidden();
  expect(await page.evaluate(() => document.body.dataset.screen)).toBe("run");

  const after = await readState(page);
  expect(after.level).toBeGreaterThan(level);
  expect(after.levelingUp).toBe(false);
});

test("el Escudo absorbe antes que la vida y respeta los i-frames", async ({ page }) => {
  await startRun(page);

  const before = await readState(page);
  expect(before.shield).toBe(before.maxShield);

  await page.evaluate(() => window.__NEON_DRIFT_DEBUG__?.hurtPlayer(10));
  // El snapshot se publica en el frame siguiente: hay que esperarlo, no leerlo al toque.
  await page.waitForFunction(
    (start) => (window.__NEON_DRIFT__?.shield ?? start) < start,
    before.shield,
    { timeout: 5000 },
  );
  const hit = await readState(page);
  expect(hit.hp).toBe(before.hp);
  expect(hit.shield).toBe(before.shield - 10);

  await page.evaluate(() => window.__NEON_DRIFT_DEBUG__?.hurtPlayer(10));
  await page.waitForTimeout(150);
  const ignored = await readState(page);
  expect(ignored.shield).toBe(hit.shield);

  await page.waitForTimeout(700);
  await page.evaluate(() => window.__NEON_DRIFT_DEBUG__?.hurtPlayer(10));
  await page.waitForFunction(
    (start) => (window.__NEON_DRIFT__?.shield ?? start) < start,
    hit.shield,
    { timeout: 5000 },
  );
  const again = await readState(page);
  expect(again.shield).toBe(hit.shield - 10);
});

test("la muerte va al Game Over y la Tienda compra una Mejora", async ({ page }) => {
  await startRun(page);

  await page.evaluate(() => {
    window.__NEON_DRIFT_DEBUG__?.grantCoins(1000);
    window.__NEON_DRIFT_DEBUG__?.hurtPlayer(500);
  });
  await page.waitForFunction(() => window.__NEON_DRIFT__?.alive === false, null, { timeout: 10000 });
  await expect(page.locator("#gameover")).toBeVisible();
  await expect(page.locator("#gameover-coins")).toBeVisible();

  await page.click("#gameover-shop");
  await expect(page.locator("#shop")).toBeVisible();
  expect(await page.evaluate(() => document.body.dataset.screen)).toBe("shop");

  const coinsBefore = await page.locator("#shop-coins").innerText();
  await page.click("#shop-buy-damage");
  await page.waitForFunction(
    (previous) => document.querySelector("#shop-coins")?.textContent !== previous,
    coinsBefore,
    { timeout: 5000 },
  );

  const meta = await page.evaluate(() => localStorage.getItem("neon-drift-3d:meta"));
  expect(meta ?? "").toContain("damage");

  await page.click("#shop-close");
  await expect(page.locator("#gameover")).toBeVisible();
});

test("Escape pausa la Run y reanudar la devuelve", async ({ page }) => {
  await startRun(page);

  await page.keyboard.press("Escape");
  await expect(page.locator("#pause")).toBeVisible();
  expect((await readState(page)).paused).toBe(true);
  expect(await page.evaluate(() => document.body.dataset.screen)).toBe("pause");

  await page.click("#pause-resume");
  await expect(page.locator("#pause")).toBeHidden();
  expect((await readState(page)).paused).toBe(false);
});
// ------------------------------------------------------------------ brecha
// Paridad por mecanica observable (ADR 0014): cada caso mide lo que el Jugador ve o
// siente, no una constante igual.

test("el hit-stop pesa en las bajas grandes y lo apaga el ajuste de sacudida", async ({ page }) => {
  await startRun(page);

  // Un Chaser no pesa: no hay hit-stop.
  const chaser = await page.evaluate(() => {
    const debug = window.__NEON_DRIFT_DEBUG__;
    debug?.clearEnemies();
    return debug?.spawnEnemyAt("chaser", 5, 0) ?? -1;
  });
  await page.evaluate((id) => window.__NEON_DRIFT_DEBUG__?.hurtEnemy(id, 9999), chaser);
  expect(await page.evaluate(() => window.__NEON_DRIFT_DEBUG__?.hitStops() ?? 0)).toBe(0);

  // Con la sacudida apagada tampoco: son el mismo gesto de impacto.
  await page.evaluate(() => {
    const debug = window.__NEON_DRIFT_DEBUG__;
    debug?.setScreenShake(false);
    const tank = debug?.spawnEnemyAt("tank", 5, 0) ?? -1;
    if (tank > 0) debug?.hurtEnemy(tank, 9999);
  });
  expect(await page.evaluate(() => window.__NEON_DRIFT_DEBUG__?.hitStops() ?? 0)).toBe(0);

  // Encendida, matar un Tanque congela el bucle.
  await page.evaluate(() => {
    const debug = window.__NEON_DRIFT_DEBUG__;
    debug?.setScreenShake(true);
    const tank = debug?.spawnEnemyAt("tank", -5, 0) ?? -1;
    if (tank > 0) debug?.hurtEnemy(tank, 9999);
  });
  expect(await page.evaluate(() => window.__NEON_DRIFT_DEBUG__?.hitStops() ?? 0)).toBe(1);
});

test("la segunda Elite entra desde la Oleada 7", async ({ page }) => {
  await startRun(page);

  await page.evaluate(() => {
    const debug = window.__NEON_DRIFT_DEBUG__;
    debug?.clearEnemies();
    debug?.setWave(7);
    debug?.forceHorde();
  });

  // La Horda entra telegrafiada: se espera a que las dos Elites existan de verdad.
  await page.waitForFunction(
    () => (window.__NEON_DRIFT_DEBUG__?.enemies() ?? []).filter((e) => e.elite !== null).length >= 2,
    null,
    { timeout: 25000 },
  );
});

test("la velocidad de los Hostiles escala por Oleada con tope", async ({ page }) => {
  await startRun(page);

  const atOne = await page.evaluate(() => {
    window.__NEON_DRIFT_DEBUG__?.setWave(1);
    return window.__NEON_DRIFT_DEBUG__?.waveSpeedScale() ?? -1;
  });
  const atTwenty = await page.evaluate(() => {
    window.__NEON_DRIFT_DEBUG__?.setWave(20);
    return window.__NEON_DRIFT_DEBUG__?.waveSpeedScale() ?? -1;
  });

  expect(atOne).toBe(1);
  expect(atTwenty).toBeCloseTo(1.2, 5);
});

test("el empuje mueve al Chaser y el Tanque lo resiste", async ({ page }) => {
  await startRun(page);

  await page.evaluate(() => {
    const debug = window.__NEON_DRIFT_DEBUG__!;
    debug.clearEnemies();
    debug.spawnEnemyAt("tank", 4, 0);
  });
  const tankPush = await shootUntilPushed(page, "tank");

  await page.evaluate(() => {
    const debug = window.__NEON_DRIFT_DEBUG__!;
    debug.clearEnemies();
    debug.spawnEnemyAt("chaser", 4, 0);
  });
  const chaserPush = await shootUntilPushed(page, "chaser");

  expect(chaserPush).toBeGreaterThan(2);
  expect(tankPush).toBeGreaterThan(0.4);
  // El Tanque es un ariete: el mismo disparo lo mueve bastante menos.
  expect(tankPush).toBeLessThan(chaserPush);
});

test("el golpe dibuja el numero de dano y la barra del Tanque herido", async ({ page }) => {
  await startRun(page);

  await page.evaluate(() => {
    const debug = window.__NEON_DRIFT_DEBUG__;
    debug?.clearEnemies();
    debug?.spawnEnemyAt("tank", 3, 0);
  });

  // Se golpea en cada sondeo: el numero vive menos que un frame de espera.
  await expect
    .poll(() =>
      page.evaluate(() => {
        const debug = window.__NEON_DRIFT_DEBUG__;
        const tank = debug?.enemies().find((enemy) => enemy.kind === "tank");
        if (tank !== undefined) debug?.hurtEnemy(tank.id, 3);
        return debug?.damageNumbers() ?? 0;
      }),
    )
    .toBeGreaterThan(0);

  await expect
    .poll(() => page.evaluate(() => window.__NEON_DRIFT_DEBUG__?.enemyBars() ?? 0))
    .toBeGreaterThan(0);
});

test("las Mejoras de Nivel son permanentes con rangos y tope", async ({ page }) => {
  await startRun(page);

  const rank = await page.evaluate(() => {
    const debug = window.__NEON_DRIFT_DEBUG__;
    if (!debug) return null;
    // Cuatro veces la misma: el tope de la Mejora es tres.
    debug.pickPowerUp("kinetic-amp");
    debug.pickPowerUp("kinetic-amp");
    debug.pickPowerUp("kinetic-amp");
    debug.pickPowerUp("kinetic-amp");
    return debug.ranks().find((entry) => entry.id === "kinetic-amp") ?? null;
  });
  expect(rank).toEqual({ id: "kinetic-amp", rank: 3, max: 3 });

  // Y el rango se nota en el Arma: plasma parte de 15 de dano.
  const damage = await page.evaluate(() => window.__NEON_DRIFT_DEBUG__?.weapons()[0].damage ?? 0);
  expect(damage).toBeGreaterThan(20);

  // El HUD lo muestra como rango, no como reloj.
  await expect(page.locator("#hud-buffs")).toContainText("x3");
});

test("Nucleo Perforante y Rebote Vectorial cambian el presupuesto del disparo", async ({ page }) => {
  await startRun(page);

  const before = await page.evaluate(() => {
    const debug = window.__NEON_DRIFT_DEBUG__!;
    debug.fireAt(0, -12);
    return debug.lastShot();
  });
  expect(before).not.toBeNull();
  expect(before?.pierce).toBe(0);
  expect(before?.bounce).toBe(0);

  await page.evaluate(() => {
    const debug = window.__NEON_DRIFT_DEBUG__!;
    debug.pickPowerUp("piercing-core");
    debug.pickPowerUp("piercing-core");
    debug.pickPowerUp("vector-bounce");
  });

  // Se insiste con el disparo: el cooldown corre en tiempo de juego, no de pared.
  await expect
    .poll(() =>
      page.evaluate(() => {
        const debug = window.__NEON_DRIFT_DEBUG__!;
        debug.fireAt(0, -12);
        return debug.lastShot()?.pierce ?? -1;
      }),
    )
    .toBe(2);

  const after = await page.evaluate(() => window.__NEON_DRIFT_DEBUG__!.lastShot());
  expect(after?.bounce).toBe(1);
});

test("los Creditos cercanos se fusionan en una sola pieza", async ({ page }) => {
  await startRun(page);

  const before = await page.evaluate(() => window.__NEON_DRIFT_DEBUG__?.lootCount() ?? 0);
  const after = await page.evaluate(() => {
    const debug = window.__NEON_DRIFT_DEBUG__;
    if (!debug) return -1;
    debug.spawnLoot("credits", 20, 20);
    debug.spawnLoot("credits", 20.2, 20.1);
    debug.spawnLoot("credits", 20.4, 20.2);
    return debug.lootCount();
  });

  expect(after).toBe(before + 1);
});

test("las cuatro Capsulas Overdrive hacen cosas distintas", async ({ page }) => {
  await startRun(page);

  const kinds = await page.evaluate(async () => {
    const debug = window.__NEON_DRIFT_DEBUG__;
    if (!debug) return null;
    debug.clearEnemies();
    const seen: Record<string, string | null> = {};
    const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
    for (const kind of ["cadence", "triple", "aegis", "magnet"]) {
      // Encima del Jugador: se recoge en el frame siguiente.
      debug.spawnLoot("overdrive", 0, 0, kind);
      await wait(150);
      seen[kind] = debug.overdriveKind();
    }
    return seen;
  });

  expect(kinds).not.toBeNull();
  expect(kinds?.cadence).toBe("cadence");
  expect(kinds?.triple).toBe("triple");
  // Aegis y Pulso Iman son instantaneos: no dejan estado de Overdrive colgando.
  expect(kinds?.aegis).toBe("triple");
  expect(kinds?.magnet).toBe("triple");
});

test("el Menu muestra el poder de cada Arma y los records", async ({ page }) => {
  await page.goto("/");
  await page.waitForFunction(() => window.__NEON_DRIFT_READY__ === true, null, { timeout: 30000 });

  await expect(page.locator(".weapon-stat--power")).toHaveCount(5);
  await expect(page.locator("#menu-records")).toContainText(/partidas/i);
});

test("la Reticula se queda en el puntero, siempre visible y por encima del Hostil", async ({ page }) => {
  await startRun(page);
  await page.evaluate(() => window.__NEON_DRIFT_DEBUG__!.clearEnemies());
  await page.evaluate(() => window.__NEON_DRIFT_DEBUG__!.autoFire(true));

  // El puntero no se mueve en todo el caso: si la Reticula se corriera, se veria en su posicion.
  const before = await page.evaluate(() => window.__NEON_DRIFT_DEBUG__!.reticle());

  // Un Tanque SEIS GRADOS fuera del eje: entra en su silueta y engancha, pero no esta en la
  // linea de tiro. Es el caso que reporto el Jugador: la mira se le iba al Hostil mas cercano.
  const aim = await page.evaluate(() => window.__NEON_DRIFT__ && window.__NEON_DRIFT_DEBUG__!.aimDirection());
  const state = await readState(page);
  const angle = (6 * Math.PI) / 180;
  const offset = {
    x: state.playerX + (aim!.x * Math.cos(angle) - aim!.z * Math.sin(angle)) * 5,
    z: state.playerZ + (aim!.x * Math.sin(angle) + aim!.z * Math.cos(angle)) * 5,
  };
  await page.evaluate(({ x, z }) => window.__NEON_DRIFT_DEBUG__!.spawnEnemyAt("tank", x, z), offset);

  await page.waitForFunction(() => window.__NEON_DRIFT_DEBUG__?.aimLocked() === true, null, {
    timeout: 10000,
  });
  await page.waitForFunction(
    () => (window.__NEON_DRIFT_DEBUG__?.bulletPositions().length ?? 0) > 0,
    null,
    { timeout: 10000 },
  );

  const after = await page.evaluate(() => window.__NEON_DRIFT_DEBUG__!.reticle());
  expect(after.visible).toBe(true);
  expect(after.locked).toBe(true);
  // El anillo vive a ras del piso: con prueba de profundidad lo tapaba el propio Hostil.
  expect(after.onTop).toBe(true);
  // Y no se movio: el Iman enciende el ambar, no corre el apuntado.
  expect(Math.hypot(after.x - before.x, after.z - before.z)).toBeLessThan(0.02);
});

test("el record de Oleada se persiste al morir", async ({ page }) => {
  await startRun(page);

  await page.evaluate(() => {
    const debug = window.__NEON_DRIFT_DEBUG__;
    debug?.setWave(9);
    debug?.hurtPlayer(9999);
  });
  await expect
    .poll(() => page.evaluate(() => window.__NEON_DRIFT_DEBUG__?.screen() ?? "menu"))
    .toBe("gameover");

  const record = await page.evaluate(() => {
    const raw = localStorage.getItem("neon-drift-3d:meta");
    return raw === null ? null : (JSON.parse(raw) as { bestWave?: number; runsPlayed?: number });
  });
  expect(record?.bestWave ?? 0).toBeGreaterThanOrEqual(9);
  expect(record?.runsPlayed ?? 0).toBeGreaterThanOrEqual(1);
});
test("el Electrico dibuja el cono y el rayo en la Arena", async ({ page }) => {
  await bootGame(page);
  await page.evaluate(() => window.__NEON_DRIFT_DEBUG__?.start(["electric", "pulse"]));
  await page.waitForFunction(() => window.__NEON_DRIFT__?.alive === true, null, { timeout: 10000 });
  await page.evaluate(() => window.__NEON_DRIFT_DEBUG__?.spawnEnemy("chaser", 4));
  // Sin mover el mouse no hay apuntado y el Auto-fire no engancha: se dispara a mano.
  await page.mouse.move(760, 300);
  await page.mouse.down();
  await page.mouse.up();
  await expect
    .poll(() => page.evaluate(() => window.__NEON_DRIFT_DEBUG__?.cones() ?? 0), { timeout: 6000 })
    .toBeGreaterThan(0);
});

test("el puntero del mouse se esconde en el Run y vuelve en el Menu", async ({ page }) => {
  await page.goto("/");
  await page.waitForFunction(() => window.__NEON_DRIFT_READY__ === true, null, { timeout: 30000 });

  // En el Menu hay cosas que clickear, asi que el puntero tiene que estar.
  const inMenu = await page.evaluate(() => {
    const canvas = document.querySelector("#app canvas");
    return canvas === null ? "sin canvas" : getComputedStyle(canvas).cursor;
  });
  expect(inMenu).not.toBe("none");

  await page.evaluate(() => window.__NEON_DRIFT_DEBUG__?.start());
  await expect
    .poll(() =>
      page.evaluate(() => {
        const canvas = document.querySelector("#app canvas");
        return canvas === null ? "sin canvas" : getComputedStyle(canvas).cursor;
      }),
    )
    .toBe("none");
});

test("la musica se enciende, apaga y regula aparte, y persiste", async ({ page }) => {
  await startRun(page);
  await page.keyboard.press("Escape");
  await page.click("#pause-settings");

  // Arranca prendida, y su interruptor es independiente del silencio general.
  await expect(page.locator("#settings-music")).toHaveText("On");
  await page.click("#settings-music");
  await expect(page.locator("#settings-music")).toHaveText("Off");

  const generalBefore = await page.locator("#settings-volume").inputValue();
  await page.locator("#settings-music-volume").evaluate((node) => {
    const input = node as HTMLInputElement;
    input.value = "0.35";
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await expect(page.locator("#settings-music-volume")).toHaveValue("0.35");

  const prefs = await page.evaluate(() => {
    const raw = localStorage.getItem("neon-drift-3d:audio");
    return raw === null ? null : (JSON.parse(raw) as { volume?: number; musicVolume?: number; musicEnabled?: boolean });
  });
  expect(prefs?.musicEnabled).toBe(false);
  expect(prefs?.musicVolume ?? 0).toBeCloseTo(0.35, 5);
  // El volumen general no se movio: son dos controles distintos.
  expect(String(prefs?.volume)).toBe(generalBefore);
});
test("cada Oleada trae mas Enemigos y con mas vida", async ({ page }) => {
  await startRun(page);

  const atOne = await page.evaluate(() => {
    const debug = window.__NEON_DRIFT_DEBUG__!;
    debug.clearEnemies();
    debug.setWave(1);
    debug.spawnEnemyAt("chaser", 6, 0);
    return debug.enemies().find((enemy) => enemy.kind === "chaser")?.maxHp ?? 0;
  });
  const atTen = await page.evaluate(() => {
    const debug = window.__NEON_DRIFT_DEBUG__!;
    debug.clearEnemies();
    debug.setWave(10);
    debug.spawnEnemyAt("chaser", 6, 0);
    return debug.enemies().find((enemy) => enemy.kind === "chaser")?.maxHp ?? 0;
  });

  // La vida escala compuesta: a la Oleada 10 un Chaser aguanta mas del doble.
  expect(atOne).toBeGreaterThan(0);
  expect(atTen).toBeGreaterThan(atOne * 2);
});

test("la Horda crece con la dificultad", async ({ page }) => {
  await startRun(page);

  const size = await page.evaluate(() => {
    const debug = window.__NEON_DRIFT_DEBUG__!;
    debug.clearEnemies();
    debug.setWave(1);
    debug.forceHorde();
    // Lo encolado por la Horda mas lo que ya espera su telegrafo.
    return debug.queued() + debug.pendingSpawns();
  });

  // hordeMin es 9; una Horda de la primera Oleada ya no baja de ahi.
  expect(size).toBeGreaterThanOrEqual(9);
});

test("el jefe de la Horda aguanta y pega mas que un Hostil comun", async ({ page }) => {
  await startRun(page);

  const stats = await page.evaluate(() => {
    const debug = window.__NEON_DRIFT_DEBUG__!;
    debug.clearEnemies();
    debug.setWave(5);
    debug.spawnEnemyAt("chaser", 8, 0);
    debug.spawnEnemyAt("chaser", 8, 4, "armored");
    const list = debug.enemies();
    return {
      normal: list.find((enemy) => enemy.kind === "chaser" && enemy.elite === null) ?? null,
      boss: list.find((enemy) => enemy.kind === "chaser" && enemy.elite !== null) ?? null,
    };
  });

  expect(stats.normal).not.toBeNull();
  expect(stats.boss).not.toBeNull();
  // hpMul 3.2 y damageMul 1.7 sobre el arquetipo ya escalado por la Oleada.
  expect(stats.boss!.maxHp).toBeGreaterThan(stats.normal!.maxHp * 3);
  expect(stats.boss!.damage).toBeGreaterThan(stats.normal!.damage);
});

