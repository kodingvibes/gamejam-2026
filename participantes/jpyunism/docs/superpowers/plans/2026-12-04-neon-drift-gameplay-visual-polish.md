# Neon Drift Gameplay and Visual Polish Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make Neon Drift fully touch-playable, mechanically reliable, and visually readable while preserving its current Phaser game and content.

**Architecture:** Keep the existing scenes, entities, managers, EventBus, GameState, and procedural textures. Extract small pure modules for input math, wave calculations, power-up stacking, shooter windup, and HUD geometry so Vitest can pin behavior without a browser; use a development-only Phaser test bridge for semantic Playwright checks.

**Tech Stack:** TypeScript 5, Phaser 4.2.1, Vite 8.2, Arcade Physics, Vitest, Playwright 1.62.

**Spec:** `docs/superpowers/specs/2026-12-04-neon-drift-polish-design.md`

## Global Constraints

- Work in `participantes/jpyunism`; follow its `AGENTS.md` except do not add AI attribution or `Co-Authored-By` trailers.
- Use Phaser 4 APIs, not copied Phaser 3 particle examples. Clean timers/listeners on `shutdown`; scene restart emits shutdown but not destroy.
- Put every new tuning number, dimension, duration, cap, and color in `src/core/Constants.ts`; no unexplained literals in gameplay/rendering code.
- Preserve existing weapon IDs, localStorage keys `neon-drift:meta` and `neon-drift:audio`, two-weapon loadouts, and landscape-mobile policy.
- New UI/player-facing copy is English. Do not show internal weapon IDs as player-facing labels.
- No runtime external art/font requests, no new weapons/enemies/maps, and no production debug bridge.
- Touch targets are at least 48×48 CSS px; minimum HUD text is 12 CSS px. No HP/shield label may overlap its bar.
- Respect OS reduced motion and the persisted Screen Shake setting. Cap combat particles at 80; Electric SFX triggers at most once per 120 ms.
- Run focused tests after each step and the full build/unit/E2E suite before marking a task complete.
- Commit each completed task with a conventional commit and no AI attribution.

## Review Focus

1. **Multi-touch cancellation:** releasing FIRE or a stick outside its original bounds must clear that control without releasing another active pointer; covered by Tasks 2 and 3 E2E tests.
2. **Lifecycle interruption:** pause, level-up, death, resize, and restart during a windup/spawn marker must not fire late or duplicate timers; covered by Tasks 4, 6, and 9.
3. **Power-up history:** repeated reselection and scene restart must restore exact post-meta base stats and leave no old timed callbacks; covered by Tasks 5 and 9.
4. **Effect saturation:** sustained Electric/Flamethrower use must not create unbounded oscillators, particles, camera shake, or per-frame allocations; covered by Tasks 7 and 9.
5. **Unavailable/corrupt storage and reduced motion:** settings must fall back safely, reduced motion must disable shake, and a storage failure must not block starting a run; covered by Tasks 7 and 9.

---

### Task 1: Add deterministic unit and semantic browser test harnesses

**Files:**
- Create: `vitest.config.ts`
- Create: `src/testing/TestBridge.ts`
- Create: `src/types/testing.d.ts`
- Modify: `package.json`
- Modify: `playwright.config.ts`
- Modify: `src/main.ts`
- Modify: `src/scenes/GameScene.ts`
- Modify: `src/systems/WaveManager.ts`
- Modify: `src/ui/HUD.ts`
- Test: `test-state-bridge.spec.ts`

**Interfaces:**
- Produces:
  ```ts
  type TestSceneSnapshot = {
    scene: string;
    player: null | {
      x: number; y: number; hp: number; shield: number;
      aimAngle: number; weaponIndex: number; weaponIds: string[];
      shotsFired: number;
    };
    wave: null | { current: number; nextHordeInMs: number; spawnIntervalMs: number };
    powerUps: Array<{ id: string; remainingMs: number | null }>;
    activeCombatFx: number;
    paused: boolean;
  };
  interface NeonDriftTestApi {
    getSnapshot(): TestSceneSnapshot;
    forceGameOver(): void;
    forceLevelUp(): void;
  }
  // Development only:
  window.__NEON_DRIFT_TEST__: NeonDriftTestApi;
  ```
  `GameScene.getTestSnapshot(): Omit<TestSceneSnapshot, "scene">`, `GameScene.forceGameOverForTest(): void`, `GameScene.forceLevelUpForTest(): void` (delegates to the existing public `LevelUpManager.offerPowerUp()`), and read-only snapshot methods on WaveManager/HUD as needed. `forceGameOverForTest` routes through the normal death path; it must not award extra coins.

- [ ] **Step 1: Install and verify the unit runner**

Run `npm install -D vitest`. Add `"test:unit": "vitest run"` and `"test": "npm run test:unit && playwright test"`. Configure Vitest to include only `tests/unit/**/*.test.ts`, then run `npm run test:unit -- --passWithNoTests`. Expected: PASS with no test files; Tasks 2 and 4–8 add the real unit suites.

- [ ] **Step 2: Add failing semantic browser coverage**

Create `test-state-bridge.spec.ts`: start a run through the existing UI, call `window.__NEON_DRIFT_TEST__.getSnapshot()`, assert `scene === "GameScene"`, two `weaponIds`, `player.hp > 0`, and `wave.current === 1`. The wave assertion belongs to Task 4; until then assert `wave !== null`.

- [ ] **Step 3: Run the browser test and verify it fails**

Run: `npx playwright test test-state-bridge.spec.ts`
Expected: FAIL because the development bridge is absent. If Chromium is missing, run `npx playwright install chromium`.

- [ ] **Step 4: Implement the development-only bridge and managed Playwright server**

Instantiate the game into a `const game`; call `installTestBridge(game)` only when `import.meta.env.DEV`. The bridge reads the active scene and delegates to `GameScene.getTestSnapshot()`; `forceGameOver()` and `forceLevelUp()` delegate only when GameScene is active and the latter is not already offering a choice. Configure Playwright `webServer` with `npm run dev -- --host 127.0.0.1`, URL `http://127.0.0.1:5173`, and `reuseExistingServer: !process.env.CI`.

- [ ] **Step 5: Verify bridge, production exclusion, and baseline**

Run: `npx playwright test test-state-bridge.spec.ts`
Expected: PASS.

Run: `npm run build && ! grep -R "__NEON_DRIFT_TEST__" dist/assets/*.js`
Expected: build PASS and no production bridge string.

Run: `npx playwright test`
Expected: existing 5 tests plus bridge test PASS.

- [ ] **Step 6: Commit**

```bash
git add package.json package-lock.json vitest.config.ts playwright.config.ts src/main.ts src/testing/TestBridge.ts src/types/testing.d.ts src/scenes/GameScene.ts src/systems/WaveManager.ts src/ui/HUD.ts test-state-bridge.spec.ts
git commit -m "test: add semantic game test harness"
```

### Task 2: Preserve analog movement, stable aim, and held FIRE

**Files:**
- Create: `src/core/InputVector.ts`
- Create: `tests/unit/inputVector.test.ts`
- Modify: `src/entities/Player.ts`
- Modify: `src/scenes/GameScene.ts`
- Modify: `src/systems/FireButton.ts`
- Modify: `src/core/Constants.ts`
- Test: `test-controls.spec.ts`

**Interfaces:**
- Produces:
  ```ts
  export type Vec2 = { x: number; y: number };
  export function resolveMovement(keyboard: Vec2, analog?: Vec2): Vec2;
  export function resolveAim(pointer: Vec2, rightStick: Vec2, previous: Vec2, mobile: boolean): Vec2;
  ```
  `resolveMovement` uses a nonzero analog vector when supplied, clamps its magnitude to 1, otherwise normalizes nonzero keyboard input. On mobile, `resolveAim` uses nonzero right-stick input or `previous`; on desktop it uses nonzero pointer input or `previous`. Zero vectors return the previous normalized vector; initial previous is `{x: 1, y: 0}`.
  `FireButton.isHeld(): boolean` returns the current held state; `consumePressed()` remains available for compatibility.

- [ ] **Step 1: Write failing input-math tests**

Cover: keyboard `{x:1,y:1}` → magnitude 1; analog `{x:0.5,y:0}` → unchanged magnitude 0.5; analog `{x:2,y:0}` → `{x:1,y:0}`; mobile released stick preserves previous `{x:0,y:-1}`; zero initial input aims right; desktop nonzero pointer overrides previous.

- [ ] **Step 2: Verify the math tests fail**

Run: `npm run test:unit -- inputVector`
Expected: FAIL because `InputVector.ts` is absent.

- [ ] **Step 3: Implement math and integrate player/scene input**

Replace GameScene's ±0.2 digital conversion with `leftJoystick.getDirection()` passed to `resolveMovement`. Store the last normalized aim on Player. Only the active gameplay pointer may drive desktop fire; mobile FIRE uses `isHeld()` every update, subject to the existing weapon cooldown.

- [ ] **Step 4: Handle all FIRE release paths**

Track the FIRE pointer ID. Clear held state on `pointerup`, `pointerupoutside`, and `pointercancel` only when the ID matches. Ignore additional pointers while held. Remove listeners and clear state on shutdown.

- [ ] **Step 5: Verify unit and desktop/mobile behavior**

Add Playwright coverage: keyboard diagonal displacement has equal X/Y magnitude; holding mouse FIRE for 450 ms increases `shotsFired` by more than one; mobile pointer held on FIRE for 450 ms does the same; right-stick release preserves `aimAngle` within 0.001 radians.

Run: `npm run test:unit -- inputVector && npx playwright test test-controls.spec.ts`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add src/core/InputVector.ts src/core/Constants.ts src/entities/Player.ts src/scenes/GameScene.ts src/systems/FireButton.ts tests/unit/inputVector.test.ts test-controls.spec.ts
git commit -m "fix: make dual-stick and held-fire controls reliable"
```

### Task 3: Complete the touch-only run and restart flow

**Files:**
- Modify: `src/scenes/GameScene.ts`
- Modify: `src/scenes/GameOverScene.ts`
- Modify: `src/scenes/MenuScene.ts`
- Modify: `src/ui/HUD.ts`
- Modify: `src/systems/VirtualJoystick.ts`
- Modify: `src/core/Constants.ts`
- Test: `test-mobile-flow.spec.ts`

**Interfaces:**
- Produces `GameOverData.weaponIds: [string, string]` (optional at the boundary for compatibility, normalized to the default loadout when absent).
- HUD exposes `switchWeaponRequested: EventEmitter` or a constructor callback `onWeaponSlot(index: number): void`; choose one and use it consistently. Recommended constructor callback to avoid another global event.
- HUD exposes `onPauseRequested?: () => void`; GameScene supplies its existing pause toggle.

- [ ] **Step 1: Write failing mobile-flow E2E coverage**

Using touch contexts, select Pulse + Grenade, start by tapping the visible Start action, tap the inactive weapon slot and assert `weaponIndex === 1`, tap Pause and assert `paused === true`, resume, call `forceLevelUp()`, tap a visible power-up card and assert selection resumes play, then call `forceGameOver()`, tap Upgrades and close it, then tap Restart. Assert GameScene returns with `["PulseRifle", "GrenadeLauncher"]` and the same selected index semantics as a fresh run.

- [ ] **Step 2: Verify the flow fails at the missing touch actions**

Run: `npx playwright test test-mobile-flow.spec.ts`
Expected: FAIL on weapon switch/pause or noninteractive Game Over actions, not on server startup.

- [ ] **Step 3: Add HUD and Game Over actions**

Make each weapon slot interactive with a ≥48 px hit area and call the switch callback only for the inactive slot. Add a pause target clear of mute/settings controls. Replace Game Over instruction-only text with pointer-enabled “Restart run”, “Main menu”, and “Upgrades” buttons while retaining R/M/S shortcuts. Ensure rebuilds destroy old interactive objects.

- [ ] **Step 4: Preserve loadout and clear all touch state**

Pass `weaponIds` through `GameScene.onPlayerDied` → `GameOverData` → `scene.start("GameScene", { weaponIds })`. Menu start copy must say “Start run” and remain keyboard accessible. On shutdown/pause clear FIRE held state and both joystick active pointer IDs without affecting unrelated pointers.

- [ ] **Step 5: Verify the entire touch-only path**

Run: `npx playwright test test-mobile-flow.spec.ts test-touch-controls.spec.ts`
Expected: PASS, including pointer release outside a control and no page errors.

- [ ] **Step 6: Commit**

```bash
git add src/scenes/GameScene.ts src/scenes/GameOverScene.ts src/scenes/MenuScene.ts src/ui/HUD.ts src/systems/VirtualJoystick.ts src/core/Constants.ts test-mobile-flow.spec.ts
git commit -m "fix: support complete touch-only runs"
```

### Task 4: Correct wave numbering, cadence, scaling, and warning

**Files:**
- Create: `src/systems/WaveSchedule.ts`
- Create: `tests/unit/waveSchedule.test.ts`
- Modify: `src/systems/WaveManager.ts`
- Modify: `src/entities/Enemy.ts`
- Modify: `src/scenes/GameScene.ts`
- Modify: `src/ui/HUD.ts`
- Modify: `src/core/Constants.ts`
- Modify: `test-state-bridge.spec.ts`

**Interfaces:**
- Produces:
  ```ts
  export function getSpawnIntervalForWave(wave: number): number;
  export function getEnemyHealthMultiplier(wave: number): number;
  ```
  Both treat Wave 1 as base difficulty. Spawn cadence preserves current linear progression and clamps to `SPAWN_INTERVAL_MIN_MS/MAX_MS`. HP multiplier is `1 + min(max(wave - 1, 0), DIFFICULTY_WAVE_CAP) * DIFFICULTY_MULTIPLIER_PER_WAVE`.
- WaveManager exposes read-only `currentWave`, `nextHordeInMs`, and `currentSpawnIntervalMs` for HUD/test snapshots.
- `Enemy.applyDifficulty(multiplier: number): void` scales max/current HP once at spawn, before collisions or damage.

- [ ] **Step 1: Write failing schedule tests**

Assert Wave 1 = 3000 ms and multiplier 1; intervals strictly decrease before the cap; late waves = 1200 ms; Wave 7 and Wave 100 both have multiplier 1.6; Wave 0/negative input is clamped to base values.

- [ ] **Step 2: Verify schedule tests fail**

Run: `npm run test:unit -- waveSchedule`
Expected: FAIL because the module is absent (the temporary Task 1 smoke test may now be deleted).

- [ ] **Step 3: Implement calculations and one-shot spawn scheduling**

Set the initial displayed/current wave to 1. Replace the fixed `loop: true` trickle timer with `scheduleNextSpawn()`: after each spawn, calculate delay from the current wave and create one `time.delayedCall`. Store and cancel the pending timer on shutdown. The horde schedule remains at 25 seconds.

- [ ] **Step 4: Apply HP scaling and add the 3-second warning**

Call `applyDifficulty(getEnemyHealthMultiplier(currentWave))` for every enemy, including horde enemies. Add `HORDE_WARNING_MS = 3000`. Emit a local HUD warning during the final 3 seconds, then remove it when the horde starts or the scene shuts down. Do not apply the HP multiplier a second time on scene resume.

- [ ] **Step 5: Verify time-based behavior and lifecycle**

Unit tests verify all boundary values. Extend the bridge test to assert Wave 1 initially. Use Playwright fake clock only if it can drive Phaser reliably; otherwise keep the E2E assertion semantic and manually observe the 25-second transition once. Pause for 500 ms and confirm `nextHordeInMs` does not decrease; restart and confirm only one spawn occurs per scheduled interval.

Run: `npm run test:unit -- waveSchedule && npx playwright test test-state-bridge.spec.ts`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add src/systems/WaveSchedule.ts src/systems/WaveManager.ts src/entities/Enemy.ts src/scenes/GameScene.ts src/ui/HUD.ts src/core/Constants.ts tests/unit/waveSchedule.test.ts test-state-bridge.spec.ts
git commit -m "fix: scale wave pacing and enemy health"
```

### Task 5: Make power-up stacking and offers deterministic

**Files:**
- Create: `src/systems/PowerUpStacking.ts`
- Create: `tests/unit/powerUpStacking.test.ts`
- Modify: `src/systems/LevelUpManager.ts`
- Modify: `src/entities/Player.ts`
- Modify: `src/ui/PowerUpSelect.ts`
- Modify: `src/ui/HUD.ts`
- Modify: `src/core/Constants.ts`

**Interfaces:**
- Produces:
  ```ts
  export type PowerUpActivity = {
    id: string; permanent: boolean;
    expiresAt: number | null; stacks: number;
  };
  export function refreshTimedPowerUp(
    active: PowerUpActivity[], id: string, durationMs: number, nowMs: number
  ): PowerUpActivity[];
  export function getEligiblePowerUps<T extends { id: string; duration: number }>(
    catalog: T[], active: PowerUpActivity[]
  ): T[];
  ```
  Timed reselection updates only `expiresAt = nowMs + durationMs` and leaves one entry. Permanent owned IDs are ineligible. Offer selection samples without replacement from eligible entries and returns at most `LEVEL_UP.OFFER_COUNT`.
- Player captures post-meta base move speed, max shield, and each weapon's base damage/cooldown at creation. `recomputePowerUpModifiers(activeDefinitions: readonly PowerUpOption[]): void` recalculates speed, max shield, and weapon damage/cooldown from those bases using the active option IDs; expiry/removal calls the same recompute method.

- [ ] **Step 1: Write failing stacking and offer tests**

Cover: same timed ID at `now=1000`, duration 30,000 → one entry expiring at 31,000; reselect at `now=5000` → one entry expiring at 35,000 with unchanged stacks; two different timed IDs remain independent; owned Bouncing Rounds is excluded; catalog sampling has no duplicate IDs and returns three when at least three are eligible.

- [ ] **Step 2: Verify stacking tests fail**

Run: `npm run test:unit -- powerUpStacking`
Expected: FAIL because the pure module is absent.

- [ ] **Step 3: Implement refresh/filter and stat recomputation**

Integrate the pure functions into LevelUpManager. If the selected timed ID is already active, refresh and return before calling its `apply` closure. Never reverse a single old multiplier. On each addition, refresh, or expiry, map active IDs to `PowerUpOption` definitions and recompute from post-meta bases. Permanent Bouncing Rounds remains idempotent. Clear active effects and pending timers on scene shutdown; Player construction establishes fresh base stats on restart.

- [ ] **Step 4: Make choices and active effects understandable**

Do not show owned permanent cards. Active HUD entries show localized player-facing name and `Math.ceil(remainingMs / 1000)` seconds; permanent effects show a dot/∞ marker, not a countdown. If fewer than three useful options exist, show only those and keep selection/resume functional.

- [ ] **Step 5: Add regression proof for exact stat restoration**

Add a unit/integration test around the modifier recomputation: base speed 200, Overclock +15% → 230; reselect → still 230; expiry → exactly 200. Base cooldown multiplier 1 with Cadence → 0.7; reselect → 0.7; expiry → 1. Meta upgrades remain in the captured base and are not erased.

Run: `npm run test:unit -- powerUpStacking`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add src/systems/PowerUpStacking.ts src/systems/LevelUpManager.ts src/entities/Player.ts src/ui/PowerUpSelect.ts src/ui/HUD.ts src/core/Constants.ts tests/unit/powerUpStacking.test.ts
git commit -m "fix: make power-up stacking deterministic"
```

### Task 6: Give enemy types and attacks readable silhouettes and anticipation

**Files:**
- Create: `src/entities/ShooterAttack.ts`
- Create: `src/systems/SpawnTelegraph.ts`
- Create: `tests/unit/shooterAttack.test.ts`
- Modify: `src/entities/Enemy.ts`
- Modify: `src/entities/ChaserEnemy.ts`
- Modify: `src/entities/ShooterEnemy.ts`
- Modify: `src/entities/TankEnemy.ts`
- Modify: `src/systems/WaveManager.ts`
- Modify: `src/scenes/GameScene.ts`
- Modify: `src/core/Constants.ts`
- Test: `test-combat-readability.spec.ts`

**Interfaces:**
- Produces `ShooterAttack.update(deltaMs: number, canAttack: boolean): "idle" | "charging" | "fire"`. Accumulates charge only while `canAttack`; returns `fire` once after `SHOOTER_WINDUP_MS = 400`, then starts the existing 2500 ms cooldown; `cancel()` returns to idle and clears charge.
- `SpawnTelegraph.show(x, y, color, onComplete): void` displays for `SPAWN_TELEGRAPH_MS = 500`; `cancelAll()` removes markers and callbacks.
- Enemy texture keys remain stable or are registered idempotently before use: `enemy-chaser`, `enemy-shooter`, `enemy-tank`.

- [ ] **Step 1: Write failing windup tests**

Assert 399 accumulated ms does not fire, the next 1 ms emits `fire` once, subsequent zero-delta updates do not emit again, `canAttack=false` does not advance charge, and `cancel()` suppresses a pending shot.

- [ ] **Step 2: Verify windup tests fail**

Run: `npm run test:unit -- shooterAttack`
Expected: FAIL because `ShooterAttack.ts` is absent.

- [ ] **Step 3: Generate distinct procedural silhouettes**

Chaser uses a coral directional triangle, Shooter an amber diamond, Tank a magenta hexagon. Preserve body sizes/collision behavior unless a small texture-body alignment correction is required. Tank shows an HP bar only after first damage. Use palette constants from the spec; do not rely on tint alone to distinguish types.

- [ ] **Step 4: Integrate charge and spawn markers**

Shooter shows a 400 ms charge ring and thin aim line before spawning its existing projectile. On death/shutdown call `cancel()` and destroy the graphics. WaveManager first shows a 500 ms marker at the final clamped position, then creates/activates the enemy; inactive pending enemies do not collide or deal damage. Cancel all pending spawns on shutdown and pause their timers with the scene clock.

- [ ] **Step 5: Verify fairness and interruption**

Run: `npm run test:unit -- shooterAttack && npx playwright test test-combat-readability.spec.ts`
Expected: PASS. E2E asserts no page errors during horde/windup/restart and zero enemy projectiles added after a shooter dies during charge. Capture desktop and mobile screenshots for visual review: type and charge must be recognizable without reading text.

- [ ] **Step 6: Commit**

```bash
git add src/entities/ShooterAttack.ts src/entities/Enemy.ts src/entities/ChaserEnemy.ts src/entities/ShooterEnemy.ts src/entities/TankEnemy.ts src/systems/SpawnTelegraph.ts src/systems/WaveManager.ts src/scenes/GameScene.ts src/core/Constants.ts tests/unit/shooterAttack.test.ts test-combat-readability.spec.ts
git commit -m "feat: telegraph enemy attacks and spawns"
```

### Task 7: Add bounded impact feedback and accessibility settings

**Files:**
- Create: `src/systems/CombatVfx.ts`
- Create: `src/systems/SettingsStore.ts`
- Create: `tests/unit/settingsStore.test.ts`
- Modify: `src/entities/Enemy.ts`
- Modify: `src/entities/Player.ts`
- Modify: `src/audio/WeaponSfx.ts`
- Modify: `src/scenes/GameScene.ts`
- Modify: `src/ui/SettingsPanel.ts`
- Modify: `src/core/Constants.ts`
- Test: `test-effects.spec.ts`

**Interfaces:**
- Produces `CombatVfx.enemyHit(enemy)`, `CombatVfx.enemyDeath(enemy)`, `CombatVfx.muzzle(player, angle)`, `CombatVfx.activeCount`, and `CombatVfx.destroy()`. It owns every timer/object it creates and enforces `FX.MAX_PARTICLES = 80`.
- Produces `loadSettings(storage?: Storage): { screenShake: boolean }` and `saveSettings(settings, storage?): void`. Storage key is `neon-drift:settings`; malformed JSON, wrong types, reads that throw, and writes that throw fall back without crashing.
- Default Screen Shake is false when `matchMedia("(prefers-reduced-motion: reduce)").matches`, otherwise true unless explicitly saved false.

- [ ] **Step 1: Write failing settings tests**

Cover missing storage, malformed JSON, `{screenShake:false}`, wrong property types, and throwing getItem/setItem. Expected fallback is deterministic and no exception escapes.

- [ ] **Step 2: Verify settings tests fail**

Run: `npm run test:unit -- settingsStore`
Expected: FAIL because `SettingsStore.ts` is absent.

- [ ] **Step 3: Implement settings and bounded VFX**

Add constants `HIT_FLASH_MS = 60`, `PLAYER_HURT_SHAKE_MS = 80`, `CAMERA_SHAKE_INTENSITY = 0.002`, `ELECTRIC_SFX_MIN_INTERVAL_MS = 120`, and particle cap 80. Use short generated sprites/Graphics and tweens already supported by the project. When the cap is reached, skip new decorative particles rather than growing the pool.

- [ ] **Step 4: Integrate feedback without changing combat math**

Enemy hit flash does not permanently alter its type color. Death burst follows the enemy palette. Player hurt and tank death are the only camera-shake triggers. Electric SFX checks the last trigger time before creating an oscillator; damage/cooldown remain unchanged. SettingsPanel adds a pointer/keyboard Screen Shake toggle.

- [ ] **Step 5: Verify caps, cleanup, and reduced motion**

E2E holds Electric fire long enough to exceed 80 attempted particles and asserts `activeCombatFx <= 80`; OS reduced motion plus default settings produces zero camera shake; saved false remains false without OS reduction. Restart during active tweens leaves zero old-scene effects and no console errors.

Run: `npm run test:unit -- settingsStore && npx playwright test test-effects.spec.ts`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add src/systems/CombatVfx.ts src/systems/SettingsStore.ts src/entities/Enemy.ts src/entities/Player.ts src/audio/WeaponSfx.ts src/scenes/GameScene.ts src/ui/SettingsPanel.ts src/core/Constants.ts tests/unit/settingsStore.test.ts test-effects.spec.ts
git commit -m "feat: add bounded combat feedback"
```

### Task 8: Establish the visual hierarchy and responsive HUD/menu layout

**Files:**
- Create: `src/ui/HUDLayout.ts`
- Create: `src/ui/VisualTokens.ts`
- Create: `tests/unit/hudLayout.test.ts`
- Modify: `src/core/Constants.ts`
- Modify: `src/ui/HUD.ts`
- Modify: `src/scenes/MenuScene.ts`
- Modify: `src/scenes/GameOverScene.ts`
- Modify: `src/ui/PowerUpSelect.ts`
- Modify: `src/ui/SettingsPanel.ts`
- Modify: `src/scenes/GameScene.ts`
- Test: `test-visual-layout.spec.ts`

**Interfaces:**
- Produces `getHUDLayout(width: number, height: number): HUDLayout`, where `HUDLayout` contains numeric rectangles for HP label/bar, shield label/bar, wave panel, weapon slots, pause, and mute plus `fontSize` values. It has no Phaser dependency.
- Produces visual token constants referencing `Constants.ts`; rendering files consume tokens instead of repeating hex strings.
- Consumes the Task 3 callbacks and Task 5 active-effect data without changing their behavior.

- [ ] **Step 1: Write failing geometry tests**

At 1280×720 and 844×390 assert every font ≥12 px, every actionable rectangle ≥48×48 px, HP/shield labels do not intersect their bars, weapon slots do not intersect joysticks' reserved bottom corners, and pause/mute do not intersect. Include 1920×1080 and a repeated resize to ensure calculations are stateless.

- [ ] **Step 2: Verify layout tests fail**

Run: `npm run test:unit -- hudLayout`
Expected: FAIL because `HUDLayout.ts` is absent.

- [ ] **Step 3: Implement geometry and apply the visual tokens**

Use the exact spec palette. Background `#070B18`, panels `#10182B`, primary text `#EAF6FF`; cyan marks player/selection, amber warnings, coral immediate damage, magenta tank/horde only. Reduce wall glow/alpha so walls no longer dominate enemies. Keep grid below actors and preserve collision geometry.

- [ ] **Step 4: Rebuild HUD and screen hierarchy from the layout**

Place HP/shield text outside bars with consistent spacing. Show `Wave N`, next-horde countdown/warning, two readable weapon slots with cooldown, and named active effects. Use system sans for major headings and system monospace for stats. Remove internal IDs from weapon cards; show name, role/description, and selection state. Replace bracket-only labels with clear action buttons from the spec.

- [ ] **Step 5: Verify desktop/mobile readability and repeated resize**

Playwright captures 1280×720 and 844×390 menu, gameplay, level-up, and Game Over screenshots after real interactions. Assert semantic state remains correct after three alternating resizes and no listeners/actions duplicate. Review screenshots specifically for label/bar overlap, wall dominance, hidden controls, and effects covering the player.

Run: `npm run test:unit -- hudLayout && npx playwright test test-visual-layout.spec.ts`
Expected: PASS; reviewed screenshots show all required controls and readable HUD.

- [ ] **Step 6: Commit**

```bash
git add src/ui/HUDLayout.ts src/ui/VisualTokens.ts src/core/Constants.ts src/ui/HUD.ts src/scenes/MenuScene.ts src/scenes/GameOverScene.ts src/ui/PowerUpSelect.ts src/ui/SettingsPanel.ts src/scenes/GameScene.ts tests/unit/hudLayout.test.ts test-visual-layout.spec.ts
git commit -m "feat: clarify combat and menu visual hierarchy"
```

### Task 9: Run full regression, lifecycle soak, and document controls

**Files:**
- Modify: `README.md`
- Create: `test-run-lifecycle.spec.ts`
- Create: `docs/superpowers/plans/2026-12-04-neon-drift-verification.md`

**Interfaces:**
- Consumes all previous public behavior and `NeonDriftTestApi`; no new gameplay interfaces.

- [ ] **Step 1: Add the failing lifecycle soak**

Automate two complete loops of start → move/fire → switch → pause/resume → level-up selection (use normal play or existing deterministic hooks) → force Game Over → Upgrades open/close → restart. Repeat one loop with 844×390 touch and one at 1280×720. Assert one active GameScene, stable listener effects, same restart loadout, zero old-scene FX, and no page/console errors.

- [ ] **Step 2: Run the soak and fix only reproduced lifecycle defects**

Run: `npx playwright test test-run-lifecycle.spec.ts --repeat-each=3`
Expected: PASS after fixing any reproduced duplicate timer/listener or stale-input defect. Do not weaken assertions to hide intermittent failures.

- [ ] **Step 3: Verify every global failure mode**

Run separate checks for FIRE release outside, stick cancel, pause during horde warning, death during shooter charge/spawn marker, repeated timed power-up expiry, corrupt settings/meta storage, OS reduced motion, and effect saturation. Corrupt meta storage must retain the existing safe-default behavior; do not reset valid saved coins.

- [ ] **Step 4: Run the complete verification suite**

```bash
npm run test:unit
npm run build
npx playwright test
```

Expected: all PASS, zero browser page/console errors. The existing large-chunk warning may remain; do not attempt an unrelated Phaser bundle split in this plan.

- [ ] **Step 5: Perform the final manual playtest and record evidence**

Play at least 3 minutes on desktop and complete the touch flow at 844×390. Confirm Wave 1 appears immediately, cadence increases, horde/shooter warnings are visible, both weapons remain available, repeated buffs do not drift stats, HUD remains legible, and reduced motion disables shake. Save before/after screenshots and commands/results in the verification document; record any balance concern as follow-up rather than silently retuning.

- [ ] **Step 6: Update player/developer documentation**

README lists WASD/arrows if already supported, mouse aim/fire, Q weapon switch, Escape pause, dual sticks, held FIRE, slot-tap switching, touch pause, Game Over buttons, Screen Shake setting, and exact test commands. Note that Playwright now manages Vite automatically.

- [ ] **Step 7: Commit**

```bash
git add README.md test-run-lifecycle.spec.ts docs/superpowers/plans/2026-12-04-neon-drift-verification.md
git commit -m "test: verify complete run lifecycle"
```

## Completion Checklist

- [ ] Touch-only run and same-loadout restart work end to end.
- [ ] Analog movement, stable aim, and held FIRE have regression coverage.
- [ ] Wave 1, current-wave spawn cadence, HP scaling, and warnings are correct.
- [ ] Timed reselection and permanent filtering cannot corrupt builds.
- [ ] Enemy shapes, windups, hits, deaths, and weapon ownership are visually readable.
- [ ] HUD/menu/results meet minimum font/target geometry at desktop and landscape-mobile sizes.
- [ ] Effects/audio are bounded, reduced motion is respected, and storage failures are safe.
- [ ] Build, unit tests, full Playwright suite, lifecycle soak, and manual playtest evidence pass.
