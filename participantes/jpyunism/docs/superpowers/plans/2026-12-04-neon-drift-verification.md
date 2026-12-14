# Neon Drift — Verificación final

Fecha: 2026-12-04

Plan: `docs/superpowers/plans/2026-12-04-neon-drift-gameplay-visual-polish.md`

## Alcance verificado

- Flujo completo de escritorio y táctil: menú, selección de loadout, partida, pausa, level-up, Game Over, mejoras, reinicio y conservación del loadout.
- Controles: movimiento analógico, apuntado estable, FIRE sostenido, cancelación de toque, cambio de arma con Q y con tap.
- Oleadas: Wave 1 inmediata, intervalo actualizado por oleada, escalado de vida, aviso de horda de 3 s y telegráfico de spawn de 500 ms.
- Power-ups: refresco temporal sin acumular estadísticas, filtrado de permanentes y expiración repetida.
- Legibilidad: HUD, menú, level-up, Game Over y tienda en 1280×720 y 844×390.
- Robustez: storage corrupto, reduced motion, saturación de efectos y ciclo de vida de escenas.

## Comandos y resultados

| Comando | Resultado |
|---------|-----------|
| `npm run test:unit` | PASS |
| `npm run build` | PASS; advertencia no bloqueante por chunk de ~1.46 MB |
| `npx playwright test` | PASS |
| `npx playwright test test-run-lifecycle.spec.ts --repeat-each=3` | 21/21 PASS |
| `npx playwright test test-effects.spec.ts` | 4/4 PASS, sin errores de consola |

La suite final quedó en 38 tests unitarios y 29 tests Playwright. Los tests de navegador no registraron errores de página ni de consola.

La revisión final del branch detectó y corrigió tres defectos Important: Shield Surge no llenaba el escudo máximo ampliado, los flags de buffs temporales sobrevivían al reinicio de escena, y Triple Shot no tenía efecto. Quedaron cubiertos por `test-final-fixes.spec.ts` y `tests/unit/shotPattern.test.ts`. Dos hallazgos menores quedaron diferidos: daño de proyectil enemigo hardcodeado y re-anclaje de un segundo toque en un joystick ya activo.

## Evidencia del soak de ciclo de vida

`test-run-lifecycle.spec.ts` ejecuta dos loops completos (escritorio 1280×720 y táctil 844×390) y verifica:

- una sola GameScene activa después de cada transición;
- loadout idéntico después de reiniciar;
- cero efectos de la escena anterior;
- Wave 1 y spawns posteriores sin errores;
- pausa durante el aviso de horda congela la cuenta regresiva;
- muerte mientras hay un marcador de spawn pendiente no deja enemigos colisionando;
- FIRE y joysticks cancelados dejan de producir entrada;
- meta corrupta cae en defaults seguros sin borrar monedas válidas guardadas.

El único fallo reproducible del soak fue del propio test: una pulsación corta de Escape podía perderse. Se cambió a keydown/keyup con espera; no se debilitó ninguna aserción. Resultado: 21/21 repeticiones verdes.

## Playtest manual

Script: `/private/var/folders/kd/n19_sdm53fj6b37wk4pg0c380000gn/T/opencode/neon-playtest.mjs`

Duración de escritorio: 185 segundos. Flujo táctil completo: 844×390. Resultado: `ERRORS []`.

El bot de escritorio murió varias veces al inicio de la primera horda y reinició automáticamente; por eso los logs periódicos muestran Wave 1. La cadencia y el cambio a Wave 2 se verificaron aparte con el hook determinístico: warning Wave 1 con `nextHordeInMs=1435`, luego Wave 2 con `spawnIntervalMs=2700` y 8 enemigos.

### Capturas revisadas

- `/private/var/.../T/opencode/neon-final-menu.png` — menú real, sin IDs internos, tarjetas legibles.
- `/private/var/.../T/opencode/neon-final-desktop-end.png` — HUD de escritorio limpio, barras separadas de sus labels.
- `/private/var/.../T/opencode/neon-final-horde-warning.png` — aviso ámbar `HORDE INCOMING` visible.
- `/private/var/.../T/opencode/neon-final-horde-active.png` — Wave 2 activa.
- `/private/var/.../T/opencode/neon-final-mobile-game.png` — controles táctiles y HUD legibles en landscape.
- `/private/var/.../T/opencode/neon-final-mobile-levelup.png` — cartas debajo del HUD, sin solapamiento.
- `/private/var/.../T/opencode/neon-final-mobile-gameover.png` — tres acciones táctiles de 48 px o más.
- `/private/var/.../T/opencode/neon-final-mobile-pause.png` — pausa y ajustes utilizables por toque.

La ruta completa de las capturas es `/private/var/folders/kd/n19_sdm53fj6b37wk4pg0c380000gn/T/opencode/`.

## Defecto encontrado y corregido durante la verificación manual

Phaser 4 emite un error de consola si se llama `setTintFill(color)`. El flash de impacto usaba esa API. Se reprodujo primero con un test que fallaba por el error de consola, y se corrigió a:

```ts
enemy.setTint(COLOR.WHITE_HEX);
enemy.setTintMode(Phaser.TintModes.FILL);
```

Al restaurar: `setTintMode(Phaser.TintModes.MULTIPLY)` y `setTint(enemy.tintColor)`. El test de fuego sostenido quedó verde y la consola limpia.

## Seguimiento de balance (no bloqueante)

El bot sin habilidades humanas muere en la primera horda cuando se queda sin espacio. Es esperable, pero conviene una prueba con jugadores reales para decidir si la primera horda necesita menos presión o más aviso. No se retuneó el balance durante esta verificación.
