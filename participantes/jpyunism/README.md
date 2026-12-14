# Neon Drift

Roguelite cyberpunk de supervivencia con oleadas de enemigos.

**Stack:** Phaser 4 + TypeScript + Vite

## Cómo jugar

```bash
npm install
npm run dev
```

Abrir http://localhost:5173 en el navegador. El splash inicial pide un toque o clic; después aparece el menú para elegir dos armas.

## Controles de escritorio

| Entrada | Acción |
|---------|--------|
| WASD | Moverse |
| Mouse | Apuntar |
| Clic izquierdo sostenido | Disparar |
| Q | Cambiar de arma |
| Escape | Pausa / reanudar |
| R | Reiniciar (Game Over) |
| M | Menú principal (Game Over) |
| S | Mejoras (Game Over) |

En Game Over también se puede hacer clic en **Restart run**, **Main menu** y **Upgrades**.

## Controles táctiles

Los controles aparecen automáticamente al tocar la pantalla:

| Control | Acción |
|---------|--------|
| Joystick izquierdo | Moverse |
| Joystick derecho | Apuntar |
| FIRE sostenido | Disparar mientras se mantiene presionado |
| Tocar el slot inactivo | Cambiar de arma |
| PAUSE / Resume | Pausar y reanudar |
| Botones de Game Over | Reiniciar, menú o mejoras |

El juego funciona en landscape. En vertical aparece un overlay para rotar el dispositivo.

## Ajustes

El panel de pausa incluye volumen, mute y **Screen Shake**. El toggle responde a clic, toque o la tecla T. La preferencia se guarda en `localStorage` (`neon-drift:settings`). Si el sistema pide movimiento reducido, el shake arranca desactivado.

## Cómo se juega

1. Elegí dos armas entre las cinco disponibles.
2. Sobreviví oleadas en una arena procedural.
3. Matá enemigos para juntar monedas y experiencia.
4. Al subir de nivel, elegí un power-up. Los temporales se refrescan al volver a elegirlos; los permanentes no se repiten.
5. Cada 25 segundos aparece una horda, anunciada 3 segundos antes.
6. Al morir, gastá monedas en mejoras permanentes.
7. Reiniciá conservando el loadout con el que moriste.

## Build

```bash
npm run build
```

Los archivos compilados quedan en `dist/`.

## Tests

```bash
npm run test:unit          # Vitest, lógica pura
npm test                   # Vitest + Playwright
npx playwright test        # solo E2E
npx playwright test test-run-lifecycle.spec.ts --repeat-each=3
```

Playwright levanta y administra Vite automáticamente en `http://127.0.0.1:5173`. No hace falta tener `npm run dev` corriendo. Los tests E2E son headless y cubren escritorio y landscape móvil.

El build puede mostrar una advertencia por el tamaño del chunk de Phaser; es no bloqueante y no afecta la jugabilidad.
