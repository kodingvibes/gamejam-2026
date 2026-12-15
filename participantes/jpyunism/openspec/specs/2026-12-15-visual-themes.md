# Spec: Temas visuales seleccionables

**Fecha:** 2026-12-15
**Alcance:** `participantes/jpyunism/` (Neon Drift)

## Objetivo

Llevar al juego las tres direcciones visuales presentadas como propuestas —
Synthwave Arcade, Neon Noir/Holo-HUD y Comic Juice— como temas conmutables
desde el panel de ajustes, fieles a los mockups de referencia (menú, combate,
subir nivel y game over).

## Requisitos

1. **Tres temas disponibles.** `src/core/Theme.ts` define `synthwave`, `noir` y
   `comic` con paleta, tipografías, estilos de panel y estilo de sprites.
2. **Selector en ajustes.** El panel de ajustes (menú y pausa) muestra botones
   para los tres temas con muestra de colores. Cambiar de tema:
   - en el menú: guarda la preferencia y reinicia la escena reabriendo ajustes;
   - en pausa: repinta la arena, HUD, entidades y obstáculos en vivo sin
     reiniciar la partida.
3. **Persistencia.** La preferencia se guarda en `localStorage`
   (`neon-drift:theme` como JSON `{"theme":"..."}`) y tolera JSON inválido o
   almacenamiento no disponible cayendo a Synthwave.
4. **Fidelidad a los mockups.**
   - *Synthwave:* sol rayado en el horizonte, grilla de perspectiva, título con
     glitch cromático, tarjetas con esquinas cortadas e iconos vectoriales,
     barras DAÑO/CADENCIA/ALCANCE, check circular, botón degradado cian→violeta,
     marco magenta de arena con esquinas amarillas, HUD con bordes cortados.
   - *Neon Noir:* header editorial con título NEON/DRIFT, lista de arsenal con
     iconos en caja y columnas DPS/CAD, panel de preview con radar y nave,
     fondo de hexágonos, HUD de filetes finos con barras laterales.
   - *Comic Juice:* burst naranja tras el título, trama halftone, tarjetas
     inclinadas con borde negro y sticker ¡ELEGIDA!, botón amarillo con sombra
     de tinta, arena con borde amarillo discontinuo y HUD tipo pegatina.
5. **Pantallas auxiliares.** Subir nivel y Game Over usan el lenguaje del tema
   activo (kicker, título, panel de stats y botones) preservando la geometría
   interactiva existente (tarjetas apiladas, botones y tienda).
6. **Textos en español.** Nombres de armas, mejoras, etiquetas del HUD y
   mensajes de estado se muestran en español.
7. **Contenido procedural.** Sin assets externos de sprite: texturas generadas
   por tema con claves `texKey(...)`; solo las fuentes web se cargan por
   Google Fonts y se re-rasterizan al estar disponibles.

## Criterios de aceptación

- Cambiar el tema desde el menú persiste en `localStorage` y actualiza la UI.
- Cambiar el tema en pausa actualiza `player.texture.key` al tema nuevo, el HUD
  sigue activo y la pausa continúa hasta reanudar.
- `npm run test:unit` (38 tests) y la suite Playwright funcional pasan.
