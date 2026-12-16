# Neon Drift — Plan de Implementación TDD v2 (Jugabilidad)

**Fecha:** 2026-12-16
**Rama:** `feat/neon-drift-jugabilidad` (apilada sobre `feat/neon-drift-temas-visuales`)
**Spec:** [2026-12-16-gameplay-overhaul-design.md](../../../openspec/specs/2026-12-16-gameplay-overhaul-design.md)
**Glosario y ADRs:** [GLOSSARY.md](../../../GLOSSARY.md), [ADR-0001](../../adr/0001-cobertura-solida-y-rebote-dual.md), [ADR-0002](../../adr/0002-mejoras-permanentes-vs-botin-espacial.md), [ADR-0003](../../adr/0003-drift-dash-sinergias-elementales-y-auto-disparo-movil.md)

---

## Convenciones y Reglas de Ejecución

- **Directorio de trabajo para comandos**: `participantes/jpyunism/` (la raíz del repositorio no tiene `package.json`).
- **Baseline inicial antes de editar `src/`**: correr `npm install` (si falta `node_modules`), seguido de `npm run build && npm run test:unit && npx playwright test`.
- **TDD estricto por fase**: escribir primero las pruebas unitarias (`tests/unit/*.test.ts`) y/o pruebas E2E (`test-*.spec.ts`), verificar que fallan por la ausencia del comportamiento, implementar lo necesario en `src/`, y verificar que `npm run build`, `npm run test:unit` y `npx playwright test` pasan con **cero errores de consola**.
- **Reglas de código y Phaser 4**:
  - Todo número de balance, radio, duración, límite y color va en `src/core/Constants.ts`.
  - No usar `setTintFill()` (error en Phaser 4); usar `setTint(...)` + `setTintMode(Phaser.TintModes.FILL)` y restaurar `Phaser.TintModes.MULTIPLY`.
  - Limpiar todos los timers, gráficos, tweens y listeners en `shutdown()`.
  - Respetar el vocabulario canónico de `GLOSSARY.md` en símbolos nuevos, comentarios, tests y UI en español.
  - Verificar ausencia de `window.__NEON_DRIFT_TEST__` en el bundle `dist/` tras `npm run build`.
  - No reajustar balance de **Oleadas** basándose solo en bots automáticos; validar con *playtest* manual.

---

## Fase 1 — Integridad de Combate, Cobertura en Pilares, Audio y Paridad de Controles

**Objetivo:** Eliminar los bugs mecánicos activos en armas, proyectiles, spawns y controles antes de agregar mecánicas nuevas, asegurando cobertura sólida en **Pilares** y audio diferenciado para las 5 armas.

### Archivos
- **Crear:**
  - `src/systems/ProjectileBounce.ts` (lógica pura: resolución de rebote dirigido hacia **Hostil** no golpeado más cercano vs. reflexión geométrica contra **Pilar**/muro, más seguimiento de `hitEnemyIds`)
  - `src/systems/LineOfSight.ts` (lógica pura: intersección segmento–AABB contra **Pilares** y validación de spawns fuera de obstáculos)
  - `tests/unit/projectileBounce.test.ts`
  - `tests/unit/lineOfSight.test.ts`
- **Modificar:**
  - `src/core/Constants.ts` (parámetros de `REBOUND`, `FLAMETHROWER`, despeje de spawn, tolerancia de `LineOfSight`)
  - `src/weapons/Weapon.ts` (añadir campo `id` estable además de `name` visible)
  - `src/weapons/PlasmaGun.ts`, `src/weapons/PulseRifle.ts`, `src/weapons/GrenadeLauncher.ts`, `src/weapons/ElectricBeam.ts`, `src/weapons/Flamethrower.ts` (`Flamethrower` usa `this.damage` y escala **Zona Ígnea**; todos exponen `id`)
  - `src/audio/WeaponSfx.ts` (indexar por `weapon.id`, activar throttle real de `120 ms` en `ElectricBeam`, añadir variación de *pitch* `±7%` y eventos ligeros de impacto/baja/cobertura)
  - `src/entities/ShooterEnemy.ts` (chequear **Línea de Visión** antes de cargar con `ShooterAttack`; rodear lateralmente cuando un **Pilar** obstruye)
  - `src/systems/WaveManager.ts` (filtrar coordenadas candidatas con `LineOfSight` / `isPointClearOfObstacles`)
  - `src/scenes/MenuScene.ts` (corregir cálculo/display de DPS real de `PulseRifle` y las 5 armas)
  - `src/scenes/GameScene.ts`:
    - Colisión de `projectiles` y `enemyProjectiles` contra `obstacles`
    - Despliegue de **Zona Ígnea** de `Flamethrower` también en impacto directo contra **Hostil** o al chocar con `obstacles`
    - Deduplicación de golpes por proyectil (`hitEnemyIds: Set<Enemy>`) en `Perforación` y `Rebote` dual
    - Soporte de teclas `1`, `2` y rueda del mouse (`wheel`) además de `Q`
    - Conservar `runStartedAt` y `totalKills` en `handleResize()`
  - `test-combat-readability.spec.ts`, `test-final-fixes.spec.ts`

### Secuencia TDD
1. **Tests rojos:**
   - En `tests/unit/projectileBounce.test.ts`: probar que `Rebote` dirigido elige el **Hostil** vivo no golpeado más cercano dentro del radio, que `Rebote` contra AABB invierte solo la componente normal de velocidad, y que un mismo **Hostil** nunca se registra dos veces en un cruce de `Perforación`.
   - En `tests/unit/lineOfSight.test.ts`: probar bloqueo de segmento por AABB de **Pilar**, vector `strafe` perpendicular y rechazo de spawns dentro de **Pilares**.
   - En `test-combat-readability.spec.ts`: verificar con puente de test que un proyectil de Tirador o aliado se detiene al interponer un **Pilar**, y que un Tirador bloqueado no inicia carga.
   - En `test-final-fixes.spec.ts`: verificar que `Flamethrower` crea **Zona Ígnea** al golpear directamente a un **Hostil** y escala con daño, y que cambiar armas con `1`/`2` funciona igual que `Q`.
2. **Implementación:** crear `ProjectileBounce.ts` y `LineOfSight.ts`; actualizar armas, `WeaponSfx.ts`, `ShooterEnemy.ts`, `WaveManager.ts`, `MenuScene.ts` y `GameScene.ts`.
3. **Gate de fase:** `npm run build && npm run test:unit && npx playwright test test-combat-readability.spec.ts test-final-fixes.spec.ts`.

---

## Fase 2 — Drift Dash, Esquive al Límite y Controles Móviles Twin-Stick Auto-Fire + DRIFT

**Objetivo:** Incorporar **Drift Dash** + **Esquive al Límite** desde nivel 1 en escritorio y móvil, y migrar móvil (`844×390`) a twin-stick con auto-disparo en el stick derecho (`>= 0.35`) y botón táctil `DRIFT` aislado sin robo de `touchId`.

### Archivos
- **Crear:**
  - `src/systems/DriftDash.ts` (máquina de estados pura: `tryActivate`, `update`, detección de ventana `i-frames`, enfriamiento y disparo único de **Esquive al Límite**)
  - `src/systems/DriftButton.ts` (botón táctil circular `DRIFT` con anillo de progreso de recarga y captura aislada de `pointer.id`, mínimo `56×56 px`)
  - `tests/unit/driftDash.test.ts`
- **Modificar:**
  - `src/core/Constants.ts` (bloque `DRIFT` y umbrales `STICK_DEADZONE`, `AIM_AUTOFIRE_THRESHOLD` en `INPUT`)
  - `src/core/InputVector.ts` (aplicar zona muerta radial `0.15` al stick derecho y helper `shouldAutoFire(aimVec)`)
  - `src/systems/VirtualJoystick.ts` (ignorar `pointerdown` si ya está activo un `touchId` o si el punto cae dentro de zonas de exclusión como `DRIFT`, `PAUSE` y slots de armas; soportar `getMagnitude()`)
  - `src/systems/FireButton.ts` (retirar de la UI activa en `GameScene`, o mantener deprecado sin montaje en escena si algún import legado lo requiere hasta limpiar)
  - `src/entities/Player.ts` (integrar `DriftDash`, velocidad de impulso, `i-frames`, estela visual y callback de **Esquive al Límite**)
  - `src/scenes/GameScene.ts` (teclas `SPACE`/`SHIFT`, `DriftButton` en móvil, auto-disparo por stick derecho `>= 0.35`, chequeo de proximidad `<= 38 px` contra `enemies` y `enemyProjectiles` durante el dash)
  - `src/testing/TestBridge.ts` y `src/types/testing.d.ts` (exponer estado de `driftDash`: `active`, `cooldownRemainingMs`, `nearMissCount`, e input auxiliar `triggerDrift()` si hace falta para E2E)
  - **Tests a actualizar/migrar:** `tests/unit/inputVector.test.ts`, `test-controls.spec.ts`, `test-mobile-flow.spec.ts`, `test-touch-input.spec.ts`

### Secuencia TDD
1. **Tests rojos:**
   - En `tests/unit/driftDash.test.ts`: validar dirección desde movimiento vs. fallback a `lastAimDirection`, bloqueo durante enfriamiento, expiración a `180 ms`, inmunidad `200 ms`, y activación única de **Esquive al Límite** (`-900 ms` cooldown, `+6` **Escudo**).
   - En `tests/unit/inputVector.test.ts`: validar zona muerta `0.15` y `shouldAutoFire` en `< 0.35` vs `>= 0.35`.
   - Migrar `test-controls.spec.ts`, `test-mobile-flow.spec.ts` y `test-touch-input.spec.ts`: reemplazar pruebas de botón `FIRE` por auto-disparo al deflectar el stick derecho `>= 0.35`, activación simultánea de stick izquierdo + stick derecho + `DRIFT` con 3 punteros sin robo de `touchId`, y validación en escritorio de `SPACE`/`SHIFT` para **Drift Dash**.
2. **Implementación:** crear `DriftDash.ts` y `DriftButton.ts`; actualizar `InputVector.ts`, `VirtualJoystick.ts`, `Player.ts`, `GameScene.ts`, `TestBridge.ts`.
3. **Gate de fase:** `npm run build && npm run test:unit && npx playwright test test-controls.spec.ts test-mobile-flow.spec.ts test-touch-input.spec.ts`.

---

## Fase 3 — Rebalanceo de las 5 Armas, Estados Elementales y Hot-Swap

**Objetivo:** Dar identidad táctica a las 5 armas, introducir **Quemadura** / **Combustión** y **Electrificado** / **Arco en Cadena**, y activar **Hot-Swap** para que las 10 parejas posibles tengan sinergia clara.

### Archivos
- **Crear:**
  - `src/systems/ElementalStatus.ts` (máquina de estados pura por **Hostil**: ticks de **Quemadura**, vulnerabilidad `+20%` de **Electrificado**, cooldowns internos de **Combustión** y **Arco en Cadena**, y selección de saltos de arco)
  - `src/systems/HotSwap.ts` (máquina pura: ventana de enfriamiento `2500 ms`, ventana activa `1500 ms` tras relevar arma, bono `+35%` daño y `+50%` knockback al consumir primer disparo o `600 ms` de emisión continua)
  - `tests/unit/elementalStatus.test.ts`
  - `tests/unit/hotSwap.test.ts`
- **Modificar:**
  - `src/core/Constants.ts` (nuevas tablas `WEAPON`, `ELEMENTAL`, `HOT_SWAP`)
  - `src/weapons/PlasmaGun.ts`, `src/weapons/PulseRifle.ts`, `src/weapons/GrenadeLauncher.ts`, `src/weapons/ElectricBeam.ts`, `src/weapons/Flamethrower.ts` (estadísticas rebalanceadas de la spec v2 y etiquetas de perfil elemental/detonador)
  - `src/entities/Enemy.ts` (estado elemental por instancia, tinte/indicador sutil de **Quemadura** / **Electrificado** respetando `Phaser.TintModes.MULTIPLY`, aplicación de multiplicador de vulnerabilidad y ticks de DoT)
  - `src/entities/Player.ts` (integrar `HotSwap` en `switchWeapon()` y `tryFire()`)
  - `src/scenes/GameScene.ts` (resolver **Combustión** AoE y **Arco en Cadena** con visuales acotados en `CombatVfx`)
  - `src/scenes/MenuScene.ts` (actualizar tabla `WEAPON_CATALOG` con daños, cadencias, DPS reales, descripciones y barras sincronizadas con `Constants.ts`)
  - `src/testing/TestBridge.ts` (`hotSwapReady`, `hotSwapBuffActive`, contadores de reacciones `combustionCount` y `arcChainCount` para E2E determinista)

### Secuencia TDD
1. **Tests rojos:**
   - `tests/unit/elementalStatus.test.ts`: verificar tick DoT de **Quemadura**, `+20%` vulnerabilidad de **Electrificado**, disparo de **Combustión** y cooldown interno anti-bucle (`600 ms`), y selección de hasta `2` objetivos para **Arco en Cadena** dentro de `150 px`.
   - `tests/unit/hotSwap.test.ts`: validar que relevar antes de `2500 ms` no otorga bono, que hacerlo después activa `+35%` de daño por 1 disparo dentro de `1500 ms`, y que expira limpiamente al disparar o vencer la ventana.
   - Nuevo E2E en `test-combat-readability.spec.ts`: probar que un **Hostil** quemado detona **Combustión** al recibir `PlasmaGun` y que uno electrificado encadena **Arco en Cadena**.
2. **Implementación:** construir `ElementalStatus.ts` y `HotSwap.ts`; actualizar `Weapon`s, `Enemy.ts`, `Player.ts`, `GameScene.ts` y `MenuScene.ts`.
3. **Gate de fase:** `npm run build && npm run test:unit && npx playwright test test-combat-readability.spec.ts test-state-bridge.spec.ts`.

---

## Fase 4 — Catálogo Permanente (~22 Cartas + Evoluciones), Botín de Arena y Racha

**Objetivo:** Convertir la **Subida de Nivel** en construcción de *build* 100% permanente (12 **Mejoras de Nivel** + 10 **Evoluciones de Arma** filtradas por equipamiento desde Nivel 3+), trasladar los efectos de 15 s junto con **Créditos** y **Células de Reparación** a **Botín de Arena** físico con imán corto, y activar la **Racha**.

### Archivos
- **Crear:**
  - `src/systems/RunBuildCatalog.ts` (catálogo completo de 12 **Mejoras de Nivel** universales con `maxStacks` + 10 **Evoluciones de Arma** con `weaponId` y `minLevel: 3`, filtrado elegible y cálculo puro de stats)
  - `src/systems/ArenaLootManager.ts` (spawning, fusión de **Créditos** a `<= 36 px`, tope `60` pickups, imán `90 px`, *pity drop* de **Célula de Reparación** al `< 50%` **Vida**, y los 4 tipos de **Cápsula Overdrive**)
  - `src/systems/ComboTracker.ts` (lógica pura de **Racha**: ventana `4000 ms`, escalones `×1.0`..`×3.0`, extensión `+2500 ms` por **Esquive al Límite**, `-1` escalón al golpear **Escudo**, reset al golpear **Vida**)
  - `tests/unit/runBuildCatalog.test.ts`
  - `tests/unit/arenaLoot.test.ts`
  - `tests/unit/comboTracker.test.ts`
- **Modificar:**
  - `src/core/Constants.ts` (bloques `LEVEL_UP`, `EVOLUTION`, `PICKUP`, `OVERDRIVE`, `COMBO`)
  - `src/systems/PowerUpStacking.ts` (adaptar o delegar al modelo de stacks permanentes y separar tabla de estados **Overdrive** temporales de 15 s)
  - `src/systems/LevelUpManager.ts` (usar `RunBuildCatalog`, pasar armas equipadas y `level` al muestreo, aplicar rangos permanentes y **Evoluciones de Arma**, y manejar **Overdrives** activos en paralelo o en `OverdriveManager` ligado)
  - `src/ui/PowerUpSelect.ts` (mostrar badge/borde de `EVOLUCIÓN` y contador de rango `Nv. X/Y` manteniendo geometría táctil y soporte para los 3 temas)
  - `src/entities/Player.ts` y `src/weapons/*` (leer flags/rangos de evoluciones: `Lanza Fotónica`, `Núcleo Nova`, `Ráfaga Saturada`, `Choke Magnético`, `Carga de Racimo`, `Pozo Gravitatorio`, `Arco Bifurcado`, `Sobretensión Crítica`, `Napalm Cian`, `Chorro Presurizado`)
  - `src/scenes/GameScene.ts` (reemplazar acreditación instantánea en `dropLoot` por `ArenaLootManager`, conectar `ComboTracker` con bajas, **Esquive al Límite** y daño a **Escudo**/**Vida**, mantener la **Tienda de Meta-Progresión** de `GameOverScene.ts` sin cambios de filas)
  - `src/testing/TestBridge.ts` (`combo`, `overdrives`, `buildUpgrades`, `arenaPickups`, más `grantOverdrive(id)`)
  - **Tests a actualizar/migrar:** `tests/unit/powerUpStacking.test.ts`, `test-final-fixes.spec.ts`, `test-effects.spec.ts`, `test-run-lifecycle.spec.ts`

### Secuencia TDD
1. **Tests rojos:**
   - `tests/unit/runBuildCatalog.test.ts`: verificar que **Evoluciones de Arma** no salen en `level < 3`, que solo entran las de armas equipadas, y que las cartas con `maxStacks` completo dejan de ofrecerse.
   - `tests/unit/arenaLoot.test.ts`: probar fusión de **Créditos** cercanos, límite máximo de `60` objetos, *pity drop* al `< 50%` **Vida**, y recolección magnética con `Overdrive: Pulso Imán`.
   - `tests/unit/comboTracker.test.ts`: probar escalones `×1.0`..`×3.0`, reducción parcial por **Escudo**, reset total por **Vida**, y extensión por **Esquive al Límite**.
   - Actualizar `tests/unit/powerUpStacking.test.ts` (para permanentes acumulables + expiración de **Cápsulas Overdrive**), `test-final-fixes.spec.ts` (migrado a `grantPowerUp` permanente + `grantOverdrive("overdrive-triple")`) y `test-run-lifecycle.spec.ts` (verificando acumulación de stacks permanentes y limpieza completa al reiniciar **Incursión**).
2. **Implementación:** crear `RunBuildCatalog.ts`, `ArenaLootManager.ts`, `ComboTracker.ts`; actualizar `LevelUpManager.ts`, `PowerUpSelect.ts`, armas, `Player.ts`, `GameScene.ts`, `TestBridge.ts`.
3. **Gate de fase:** `npm run build && npm run test:unit && npx playwright test test-final-fixes.spec.ts test-effects.spec.ts test-run-lifecycle.spec.ts`.

---

## Fase 5 — Escalado Infinito, Hordas Temáticas, Élites, Steering de IA, HUD en 3 Temas y Game Feel

**Objetivo:** Completar el ciclo largo con escalado post-Oleada 7, composiciones de **Horda**, enemigos **Élite**, separación de IA, integración visual completa en los 3 temas del HUD y *game feel* acotado.

### Archivos
- **Crear:**
  - `src/systems/EnemySteering.ts` (lógica pura: fuerza de separación entre **Hostiles** dentro de `28 px` y componente tangencial alrededor de **Pilares**)
  - `src/entities/EliteModifier.ts` (configuración y comportamiento de modificadores **Élite**: `Veloz`, `Ráfaga`, `Blindado`, aura y escala)
  - `tests/unit/enemySteering.test.ts`
- **Modificar:**
  - `src/core/Constants.ts` (curva infinita de `WAVE`, configuraciones de **Hordas** temáticas, `ELITE`, `STEERING`, `CAMERA.LOOK_AHEAD_PX`, `FX.HIT_STOP_MS`)
  - `src/systems/WaveSchedule.ts` (escalado continuo post-Oleada 7 sin techo duro, multiplicador de velocidad y composición de **Horda** por número de **Oleada**)
  - `src/systems/WaveManager.ts` (rotación de **Hordas** temáticas —*Enjambre Coral*, *Fuego Cruzado*, *Escolta Acorazada*— con nombre en el **Telégrafo** del HUD y aparición garantizada de **Élites** desde **Oleada** 3)
  - `src/entities/Enemy.ts`, `src/entities/ChaserEnemy.ts`, `src/entities/ShooterEnemy.ts`, `src/entities/TankEnemy.ts` (consumir `EnemySteering`, modificadores **Élite**, retroceso amortiguado por *knockback*)
  - `src/systems/CombatVfx.ts` (micro *hit-stop* de `30 ms` respetando `screenShake` / *Reduced Motion*, efectos de **Combustión**, **Arco en Cadena**, estela de **Drift Dash** y textos flotantes acotados)
  - `src/ui/HUDLayout.ts` y `src/ui/HUD.ts` (mostrar en *Synthwave*, *Neon Noir* y *Comic Juice*: enfriamiento de **Drift Dash**, estado **Hot-Swap**, medidor de **Racha**, bandeja de **Mejoras de Nivel** / **Evoluciones de Arma**, y barra de **Cápsula Overdrive** activa sin solapamientos en `1280×720` ni `844×390`)
  - `src/scenes/GameScene.ts` (aplicar *camera look-ahead* suave de `20 px` sin romper `shake()` y cablear `CombatVfx`)
  - **Tests a actualizar/ampliar:** `tests/unit/waveSchedule.test.ts` (validar escalado continuo post-Oleada 7), `test-theme.spec.ts` (comprobar el HUD actualizado en los 3 temas y en pausa), `test-visual-layout.spec.ts` (capturas y verificación de no solapamiento en escritorio `1280×720` y móvil `844×390`).

### Secuencia TDD
1. **Tests rojos:**
   - Actualizar `tests/unit/waveSchedule.test.ts`: verificar que `Oleada 15 > Oleada 7` en presión (intervalo menor, HP mayor) y que respeta el piso de seguridad.
   - `tests/unit/enemySteering.test.ts`: probar que dos **Hostiles** superpuestos reciben vectores de separación opuestos y acotados.
   - Ampliar `test-theme.spec.ts` y `test-visual-layout.spec.ts` para verificar que los nuevos elementos del HUD (**Racha**, **Drift Dash**, **Overdrive**, **Mejoras de Nivel**) son visibles, legibles (`>= 11-12 px`), no solapan barras ni controles en `1280×720` ni `844×390`, y sobreviven al cambio de tema en vivo desde pausa.
2. **Implementación:** crear `EnemySteering.ts` y `EliteModifier.ts`; actualizar `WaveSchedule.ts`, `WaveManager.ts`, enemigos, `CombatVfx.ts`, `HUDLayout.ts`, `HUD.ts` y `GameScene.ts`.
3. **Verificación final global (al cerrar la Fase 5):**
   - `npm run build` y confirmar `! grep -R "__NEON_DRIFT_TEST__" dist/assets/*.js`
   - `npm run test:unit` (toda la suite Vitest verde)
   - `npx playwright test` (toda la suite Playwright verde con 0 `pageerror` y 0 `console.error`)
   - Revisión visual de capturas en escritorio y móvil `844×390` para los tres temas (*Synthwave*, *Neon Noir*, *Comic Juice*), más *playtest* manual del feel de combate antes de fusionar.
