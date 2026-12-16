import { test, expect, type Page } from "@playwright/test";

type Snapshot = {
  scene: string;
  paused: boolean;
  player: null | {
    x: number;
    y: number;
    weaponIndex: number;
    weaponIds: string[];
    shotsFired: number;
  };
  wave: null | { current: number; nextHordeInMs: number };
  powerUps: Array<{ id: string }>;
  activeCombatFx: number;
  enemyCount: number;
  pendingSpawns: number;
  driftDash: null | { totalActivations: number };
};

type TestApi = {
  getSnapshot(): Snapshot;
  forceLevelUp(): void;
  forceGameOver(): void;
  forcePlayerDamage(): void;
};

async function snapshot(page: Page): Promise<Snapshot> {
  return page.evaluate(() => {
    const api = (window as unknown as { __NEON_DRIFT_TEST__: TestApi })
      .__NEON_DRIFT_TEST__;
    return api.getSnapshot();
  });
}

async function command(
  page: Page,
  name: "forceLevelUp" | "forceGameOver" | "scheduleHordeWarning",
): Promise<void> {
  await page.evaluate((method) => {
    const api = (window as unknown as {
      __NEON_DRIFT_TEST__: Record<string, () => void>;
    }).__NEON_DRIFT_TEST__;
    api[method]();
  }, name);
}

async function touch(
  page: Page,
  x: number,
  y: number,
  id: number,
  holdMs = 80,
): Promise<void> {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: [{ x, y, id }],
  });
  await page.waitForTimeout(holdMs);
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
}

async function cancelTouch(page: Page, id: number): Promise<void> {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Input.dispatchTouchEvent", { type: "touchCancel", touchPoints: [] });
}

async function startRun(
  page: Page,
  width: number,
  height: number,
  mobile: boolean,
): Promise<string[]> {
  const s = Math.max(0.45, width / 1280);
  const cardW = 180 * s;
  const gap = 18 * s;
  const total = 5 * cardW + 4 * gap;
  const startX = width / 2 - total / 2 + cardW / 2;
  const rowY = height * 0.55;

  await page.goto("/");
  await expect(page.locator("canvas")).toBeAttached({ timeout: 10000 });
  await page.waitForTimeout(1000);

  const choices = mobile
    ? [2, 1] // Pulse Rifle + Grenade Launcher
    : [0, 3]; // Plasma Gun + Electric Beam
  for (const index of choices) {
    await page.mouse.click(startX + index * (cardW + gap), rowY);
  }
  await page.waitForTimeout(120);
  await page.mouse.click(width / 2, height * 0.85);
  await expect
    .poll(async () => {
      const current = await snapshot(page).catch(() => null);
      return current?.scene === "GameScene" && current.player ? "ready" : "missing";
    }, { timeout: 5000 })
    .toBe("ready");
  return choices.map((index) =>
    index === 0
      ? "PlasmaGun"
      : index === 1
        ? "GrenadeLauncher"
        : index === 2
          ? "PulseRifle"
          : "ElectricBeam",
  );
}

async function runLoop(
  page: Page,
  width: number,
  height: number,
  mobile: boolean,
): Promise<void> {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });

  const loadout = await startRun(page, width, height, mobile);
  const s = Math.max(0.45, width / 1280);
  const margin = Math.max(10, Math.round(12 * s));

  // Move with the same input style a player would use.
  if (mobile) {
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchStart",
      touchPoints: [{ x: 120, y: height - 120, id: 31 }],
    });
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchMove",
      touchPoints: [{ x: 120, y: height - 175, id: 31 }],
    });
    await page.waitForTimeout(220);
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchEnd",
      touchPoints: [],
    });
  } else {
    await page.keyboard.down("d");
    await page.waitForTimeout(220);
    await page.keyboard.up("d");
  }

  // Fire long enough to hit at least one cooldown cycle.
  const before = await snapshot(page);
  if (mobile) {
    const cdp = await page.context().newCDPSession(page);
    const stickX = width - 120;
    const stickY = height - 120;
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchStart",
      touchPoints: [{ x: stickX, y: stickY, id: 32 }],
    });
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchMove",
      touchPoints: [{ x: stickX + 45, y: stickY, id: 32 }],
    });
    await page.waitForTimeout(600);
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchEnd",
      touchPoints: [],
    });
    await touch(page, width - 60, height - 200, 34);
    expect((await snapshot(page)).driftDash!.totalActivations).toBeGreaterThanOrEqual(1);
  } else {
    await page.mouse.move(width / 2 + 220, height / 2);
    await page.mouse.down();
    await page.waitForTimeout(600);
    await page.mouse.up();
  }
  const fired = await snapshot(page);
  expect(fired.player!.shotsFired).toBeGreaterThan(before.player!.shotsFired);

  // Switch to the second weapon.
  if (mobile) {
    const slotW = Math.max(96, Math.round(120 * s));
    const slotGap = Math.max(8, Math.round(10 * s));
    const totalW = slotW * 2 + slotGap;
    const slotsX = Math.round(width / 2 - totalW / 2);
    await page.mouse.click(
      slotsX + slotW + slotGap + slotW / 2,
      height - margin - 48 / 2,
    );
  } else {
    await page.keyboard.press("q");
  }
  await expect.poll(async () => (await snapshot(page)).player!.weaponIndex).toBe(1);

  // Pause and resume.
  await page.mouse.click(width / 2, margin + 24);
  await expect.poll(async () => (await snapshot(page)).paused).toBe(true);
  if (mobile) {
    await touch(page, width / 2, height - 36, 33);
  } else {
    await page.waitForTimeout(150);
    await page.keyboard.down("Escape");
    await page.waitForTimeout(80);
    await page.keyboard.up("Escape");
  }
  await expect.poll(async () => (await snapshot(page)).paused).toBe(false);

  // Level up through the deterministic hook, then select the first card.
  await command(page, "forceLevelUp");
  await expect.poll(async () => (await snapshot(page)).paused).toBe(true);
  const cardH = 90 * s;
  const cardGap = 18 * s;
  const totalH = 3 * cardH + 2 * cardGap;
  const top = height / 2 - totalH / 2 + 20 * s + (height < 520 ? 60 : 0);
  await page.mouse.click(width / 2, top + cardH / 2);
  await expect.poll(async () => (await snapshot(page)).paused).toBe(false);
  expect((await snapshot(page)).powerUps.length).toBeGreaterThan(0);

  // Results -> shop -> close -> restart with the same loadout.
  await command(page, "forceGameOver");
  await expect
    .poll(async () => (await snapshot(page).catch(() => null))?.scene ?? "missing", {
      timeout: 5000,
    })
    .toBe("GameOverScene");

  const actionH = Math.max(48, Math.round(44 * s));
  const actionStep = Math.max(actionH + 8, Math.round(56 * s));
  const upgradesY = Math.round(360 * s) + actionStep * 2;
  await page.mouse.click(width / 2, upgradesY);
  await page.waitForTimeout(150);
  await page.mouse.click(width / 2, height / 2 + 20 * s + 150 * s);
  await page.waitForTimeout(150);

  await page.mouse.click(width / 2, Math.round(360 * s));
  await expect
    .poll(async () => (await snapshot(page).catch(() => null))?.scene ?? "missing", {
      timeout: 5000,
    })
    .toBe("GameScene");
  await page.waitForTimeout(150);

  const restarted = await snapshot(page);
  expect(restarted.player!.weaponIds).toEqual(loadout);
  expect(restarted.player!.weaponIndex).toBe(0);
  expect(restarted.paused).toBe(false);
  expect(restarted.activeCombatFx).toBe(0);
  expect(restarted.wave!.current).toBe(1);

  // A duplicate spawn timer after restart would create more than one enemy.
  await page.waitForTimeout(4100);
  const settled = await snapshot(page);
  expect(settled.pendingSpawns).toBeLessThanOrEqual(1);
  expect(settled.enemyCount).toBeGreaterThanOrEqual(1);
  expect(settled.enemyCount).toBeLessThanOrEqual(2);
  expect(errors).toEqual([]);
}


test.describe("edge input and storage failure modes", () => {
  test.use({ hasTouch: true, viewport: { width: 844, height: 390 } });

  test("cancelled right-stick auto-fire and movement sticks stop producing input", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await startRun(page, 844, 390, true);
    const cdp = await page.context().newCDPSession(page);

    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchStart",
      touchPoints: [{ x: 724, y: 270, id: 41 }],
    });
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchMove",
      touchPoints: [{ x: 769, y: 270, id: 41 }],
    });
    await page.waitForTimeout(360);
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchCancel",
      touchPoints: [],
    });
    await page.waitForTimeout(80);
    const shotsStopped = await snapshot(page);
    expect(shotsStopped.player!.shotsFired).toBeGreaterThan(0);
    await page.waitForTimeout(500);
    expect((await snapshot(page)).player!.shotsFired).toBe(
      shotsStopped.player!.shotsFired,
    );

    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchStart",
      touchPoints: [{ x: 120, y: 270, id: 42 }],
    });
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchMove",
      touchPoints: [{ x: 120, y: 215, id: 42 }],
    });
    await page.waitForTimeout(180);
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchCancel",
      touchPoints: [],
    });
    await page.waitForTimeout(80);
    const stopped = await snapshot(page);
    await page.waitForTimeout(400);
    const settled = await snapshot(page);
    const drift = Math.hypot(
      settled.player!.x - stopped.player!.x,
      settled.player!.y - stopped.player!.y,
    );
    expect(drift).toBeLessThan(4);
    expect(errors).toEqual([]);
  });
});

test("pausing during the horde warning freezes the countdown", async ({ page }) => {
  test.setTimeout(40_000);
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await startRun(page, 1280, 720, false);
  await command(page, "scheduleHordeWarning");
  await expect
    .poll(async () => (await snapshot(page)).wave!.nextHordeInMs, {
      timeout: 5000,
      intervals: [50],
    })
    .toBeGreaterThan(1000);
  expect((await snapshot(page)).wave!.nextHordeInMs).toBeLessThanOrEqual(3000);

  await page.mouse.click(640, 36);
  await expect.poll(async () => (await snapshot(page)).paused).toBe(true);
  const pausedAt = (await snapshot(page)).wave!.nextHordeInMs;
  await page.waitForTimeout(600);
  expect((await snapshot(page)).wave!.nextHordeInMs).toBeCloseTo(pausedAt, -1);
  await page.keyboard.press("Escape");
  await expect.poll(async () => (await snapshot(page)).paused).toBe(false);
  await page.waitForTimeout(200);
  expect((await snapshot(page)).wave!.nextHordeInMs).toBeLessThan(pausedAt);
  expect(errors).toEqual([]);
});

test("dying while a spawn marker is pending leaves no stale marker after restart", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await startRun(page, 1280, 720, false);
  await expect
    .poll(async () => (await snapshot(page)).pendingSpawns, {
      timeout: 6_000,
      intervals: [25],
    })
    .toBeGreaterThan(0);

  await command(page, "forceGameOver");
  await expect
    .poll(async () => (await snapshot(page).catch(() => null))?.scene ?? "missing", {
      timeout: 5000,
    })
    .toBe("GameOverScene");
  await page.keyboard.press("r");
  await expect
    .poll(async () => (await snapshot(page).catch(() => null))?.scene ?? "missing", {
      timeout: 5000,
    })
    .toBe("GameScene");
  await page.waitForTimeout(150);
  expect((await snapshot(page)).pendingSpawns).toBe(0);
  expect(errors).toEqual([]);
});

test("corrupt meta storage falls back safely", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  await page.addInitScript(() => {
    localStorage.setItem("neon-drift:meta", "{not-json");
  });
  await startRun(page, 1280, 720, false);
  await command(page, "forceGameOver");
  await expect
    .poll(async () => (await snapshot(page).catch(() => null))?.scene ?? "missing", {
      timeout: 5000,
    })
    .toBe("GameOverScene");
  expect(errors).toEqual([]);
});

test("valid saved meta coins survive a run", async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem(
      "neon-drift:meta",
      JSON.stringify({
        coins: 37,
        upgrades: { damage: 1, speed: 0, shield: 0, regen: 0, cadence: 0 },
      }),
    );
  });
  await startRun(page, 1280, 720, false);
  await command(page, "forceGameOver");
  await expect
    .poll(async () => (await snapshot(page).catch(() => null))?.scene ?? "missing", {
      timeout: 5000,
    })
    .toBe("GameOverScene");
  const saved = await page.evaluate(() =>
    JSON.parse(localStorage.getItem("neon-drift:meta") ?? "{}"),
  );
  expect(saved.coins).toBe(37);
});

test.describe("complete run lifecycle", () => {
  test("desktop lifecycle restarts cleanly with the same loadout", async ({ page }) => {
    await runLoop(page, 1280, 720, false);
  });

  test.describe("touch lifecycle", () => {
    test.use({ hasTouch: true, viewport: { width: 844, height: 390 } });

    test("mobile lifecycle restarts cleanly with the same loadout", async ({ page }) => {
      await runLoop(page, 844, 390, true);
    });
  });
});
