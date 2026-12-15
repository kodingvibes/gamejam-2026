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
| R | Reintentar (Game Over) |
| M | Menú principal (Game Over) |
| S | Mejoras (Game Over) |

En Game Over también se puede hacer clic en **REINTENTAR [R]**, **MENÚ [M]** y **MEJORAS [S]**.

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

El panel de pausa incluye volumen, mute, **Screen Shake** y el **selector de tema visual**. El toggle de shake responde a clic, toque o la tecla T. Las preferencias se guardan en `localStorage` (`neon-drift:settings`, `neon-drift:audio`, `neon-drift:theme`). Si el sistema pide movimiento reducido, el shake arranca desactivado.

## Temas visuales

El juego tiene tres direcciones artísticas inspiradas en los mockups de propuesta, conmutables en caliente desde **AJUSTES** (tanto en el menú como en la pausa) sin reiniciar la partida:

| Tema | Identidad | Tipografías | Detalles |
|------|-----------|-------------|----------|
| **Synthwave** | Neón 80s, sol rayado, grilla de perspectiva, cian/magenta/amarillo | Orbitron + Rajdhani | Tarjetas con esquinas cortadas, barras DAÑO/CADENCIA/ALCANCE, botón degradado cian→violeta |
| **Neon Noir** | Holo-HUD táctico, radar, panel de preview y arena hexagonal | Chakra Petch | Lista de arsenal con columnas DPS/CAD, marco cian, acentos coral/ámbar |
| **Comic Juice** | Cómic pop-art, burst naranja, trama halftone, contornos negros | Bangers + Rubik | Tarjetas inclinadas con sticker ¡ELEGIDA!, botón amarillo estilo pegatina |

Los sprites, fondos, HUD, pantallas de subir nivel y game over son procedurales (Graphics → texturas) y toman su paleta del tema activo; las fuentes se cargan desde Google Fonts en `index.html`. El tema activo persiste en `localStorage` bajo `neon-drift:theme` (JSON `{"theme":"synthwave"|"noir"|"comic"}`, con fallback a Synthwave).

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
