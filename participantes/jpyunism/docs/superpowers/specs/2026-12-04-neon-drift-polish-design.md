# Neon Drift — Gameplay and Visual Polish Design

**Date:** 2026-12-04
**Project:** `participantes/jpyunism`
**Status:** Approved scope for implementation planning; no product code has been changed.

## Intent

Make the existing survival roguelite easier to control, fairer to read, and more satisfying to play on desktop and mobile. Preserve the current Phaser architecture and weapon roster. Spend effort on game feel, pacing, build reliability, and visual hierarchy rather than a rewrite.

## Verified baseline

- Desktop playthrough at 1280×720 with Pulse + Grenade lasted about 26 seconds; movement, held mouse fire, damage, drops, and wave transition worked without browser errors.
- `npm run build` passes. Vite reports a non-blocking 1,439.91 kB main-chunk warning.
- All 5 existing Playwright smoke tests pass with Chromium installed and the Vite server running.
- The game already has five distinct weapons, three enemy behaviors, power-ups, permanent upgrades, procedural visuals, music/SFX, and dual-stick mobile controls.

## Problems to solve

1. **Mobile progression breaks:** FIRE only fires once per tap; there is no weapon-switch or pause action; Game Over actions are keyboard-only; restart drops the selected loadout.
2. **Input loses information:** the analog left stick becomes four digital directions; releasing the right stick can snap aim to a stale pointer.
3. **Difficulty does not match its presentation:** Wave displays 0 initially; the repeating spawn timer retains its initial delay; the difficulty multiplier is not applied; shooter and horde attacks lack readable anticipation.
4. **Build choices can be misleading:** owned permanent power-ups can be offered again; reselecting a timed power-up can multiply stats without retaining all expiry/cleanup operations; active effects have poor HUD explanations.
5. **Combat lacks hierarchy:** enemy silhouettes are mostly circles, hits have little confirmation, large magenta walls dominate the arena, and small HUD labels collide with bars at reduced scale.
6. **Menu and results are functional but unclear:** internal weapon IDs are visible, text instructions substitute for buttons, and the type/color system does not establish a strong visual identity.

## Goals

- A complete run is playable with touch only, including loadout, combat, pause, upgrades, death, shop, and restart.
- Movement remains analog, diagonal keyboard movement stays normalized, and aim never jumps when the aim stick is released.
- Spawn cadence and health scaling change at defined waves; dangerous actions have anticipation; Wave starts at 1.
- Power-up effects are deterministic under reselection, expiry, scene restart, and mixed permanent/timed builds.
- Enemy type, damage, projectile ownership, current weapon, cooldown, health, shield, wave timing, and active effects are readable during play.
- Visual effects remain bounded under Electric/Flamethrower fire rates and respect reduced-motion preferences.
- Desktop and landscape-mobile smoke tests become semantic regression tests instead of screenshot-only checks.

## Non-goals

- No engine, language, scene-flow, or storage-format rewrite.
- No new weapons, enemy classes, bosses, maps, backend, accounts, multiplayer, or external art pipeline.
- No redesign of meta-upgrade prices before obtaining longer-run balancing data.
- No photorealistic art, heavy bloom, full-screen flashes, or continuous camera shake.
- No production debug cheats. Test access is development-only.

## Approaches considered

### A. Incremental systems polish — selected

Keep the existing scenes/entities and extract only pure logic needed for reliable tests. Add focused UI/VFX helpers and semantic tests. Lowest risk; every task produces a playable improvement.

### B. Large combat/content expansion

Add bosses, elites, more weapons, and a new wave state machine before correcting input and cleanup bugs. Rejected: increases balancing and test surface while current mobile runs cannot be completed reliably.

### C. Visual rewrite with external assets

Replace procedural art with a sprite pack and add post-processing. Rejected: asset licensing, loading, sizing, and performance work would displace gameplay fixes and could make the game less visually coherent.

## Design decisions

### Controls and run flow

- Left stick supplies a normalized analog vector; keyboard remains digital input normalized on diagonals.
- Right stick supplies aim while deflected; its last nonzero direction persists after release. Desktop pointer aim remains unchanged.
- FIRE fires continuously while held and releases on pointer up/cancel/outside.
- HUD weapon slots are touch targets; tapping the inactive slot switches weapons. A pause button mirrors Escape.
- Game Over uses real pointer-enabled buttons for Restart, Menu, and Shop. Restart passes both original weapon IDs back to GameScene.
- Pause, level-up, resize, and shutdown must not leave duplicate timers or stuck input.

### Pacing and fairness

- Display Wave 1 from the beginning. First horde remains at 25 seconds.
- Replace the fixed repeating trickle timer with a self-scheduling one-shot timer so each spawn uses the current wave interval.
- Preserve the current 3000→1200 ms cadence range and cap health scaling at wave 7. Apply the existing multiplier to enemy current/max HP when spawning.
- Show a 3-second horde warning and a 500 ms spawn marker. Spawned enemies become active only after the marker completes.
- Shooters show a 400 ms charge ring/aim line before firing; death or shutdown cancels the pending shot.
- No additional stat scaling until playtests show the new cadence and HP scaling are too easy or hard.

### Power-ups

- Reselecting the same timed effect refreshes its expiry to `now + duration`; it does not multiply its stat modifier again.
- Distinct active effects still combine once each. Removing any effect recomputes modifiers from the player's post-meta base stats rather than reversing one historical multiplication.
- Owned permanent effects are excluded from offers. Each offer contains three unique, currently useful choices when the catalog permits.
- HUD lists active effect names and remaining seconds; permanent effects use a persistent marker rather than a fake countdown.

### Combat feedback

- Chaser = coral triangle; Shooter = amber diamond; Tank = magenta hexagon. The cyan player arrow remains the brightest friendly shape.
- Enemy hit flash lasts 60 ms; death uses a short shape-colored burst; muzzle flash/recoil stays within a few pixels.
- Camera shake is limited to player damage and tank death: 80 ms, intensity 0.002, disabled by the Screen Shake setting or OS reduced-motion preference.
- Cap short-lived combat particles at 80 and throttle Electric SFX to one oscillator per 120 ms.
- All timings, caps, sizes, and colors live in `src/core/Constants.ts`.

### Visual system

- Palette: background `#070B18`, panel `#10182B`, grid `#17304A`, primary text `#EAF6FF`, cyan `#35F2FF`, coral `#FF5577`, amber `#FFC857`, tank magenta `#D65CFF`.
- Keep neon as a semantic accent, not a full-screen wash. Reduce wall saturation/visual weight and keep the grid subtle.
- Use a system sans-serif for titles and readable system monospace for numbers/body; no runtime font or art downloads.
- Minimum HUD text is 12 CSS px; primary touch targets are at least 48×48 CSS px; weapon slots target 64×64 where space permits.
- Remove internal weapon IDs from player-facing cards. Use explicit actions: “Start run”, “Restart run”, “Main menu”, and “Upgrades”.
- Preserve landscape orientation policy and existing storage keys. New settings use `neon-drift:settings` with a safe fallback.

## Acceptance criteria

1. A touch-only run can start with two chosen weapons, hold FIRE, switch weapons, pause/resume, choose an upgrade, die, open/close upgrades, and restart with the same loadout.
2. Unit tests pin analog normalization, last-aim behavior, wave interval/HP scaling, timed refresh, permanent filtering, and settings fallback.
3. Playwright covers desktop held fire and mobile multi-touch plus the Game Over actions, with zero page/console errors.
4. At 1280×720 and 844×390, HP/shield labels do not overlap bars; current wave and weapon are readable; touch controls do not cover critical HUD text.
5. Repeating one timed power-up for several selections leaves exactly one effect and restores the exact base stat on expiry.
6. `npm run build`, `npm run test:unit`, and `npx playwright test` pass.
7. Production build contains no `__NEON_DRIFT_TEST__` bridge; development tests can inspect semantic state.

## Effort and sequencing

Approximately 3–4 focused days for one implementer: controls/run flow first, correctness second, visuals third, cross-device verification last. Each task is independently reviewable and committable.
