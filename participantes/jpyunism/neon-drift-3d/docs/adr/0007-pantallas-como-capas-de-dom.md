# Pantallas como capas de DOM sobre el lienzo

El **Menú**, la **Pausa**, el **Level-up**, el **Game Over**, la **Tienda** y los ajustes son DOM con CSS, no objetos dentro de la escena 3D: cada uno construye su propio subárbol y se cuelga de `#ui`, y `document.body.dataset.screen` dice cuál manda. Sorprende porque el resto del **Port** es three.js, y el reflejo sería dibujar los menús con planos y texto en la escena. El trade-off se resuelve a favor del DOM porque estas pantallas son información y decisiones, no juego: no necesitan la **Cámara** ni la iluminación, y sí necesitan selección por id, foco, scroll y adaptarse a cualquier tamaño de ventana.

## Considered Options

- **Texto 3D dentro de la escena.** Descartado: escalar tipografía con el encuadre, resolver el foco de teclado y probar todo eso en el gate cuesta más que dibujar HTML.
- **Un canvas 2D superpuesto con las pantallas dibujadas a mano.** Descartado: repite el trabajo de layout y deja la Tienda y los ajustes sin scroll ni inputs nativos.
- **DOM con CSS sobre el lienzo.** Elegido: el gate selecciona por id, los atajos de teclado viven en el overlay que está visible, y el estilo del HUD y las pantallas se cambia sin tocar el bucle de render.

## Consequences

- La verdad de qué pantalla está activa es una sola: `document.body.dataset.screen`, con prioridad `levelup > shop > gameover > pause > menu > run`. El bucle de juego y el gate leen ese atributo, no el estado interno de cada overlay.
- Los overlays registran sus teclas en fase de captura y cortan la propagación; si no, la `M` del **HUD**, la `Q` del **Loadout** o el `Escape` de la **Pausa** llegarían al `Input` del juego mientras se elige un **Power-up**.
- El **HUD** vive en el DOM y se actualiza desde el `RunSnapshot`; el lienzo solo dibuja **Arena**, **Pilares**, **Jugador**, **Enemigos** y **Proyectiles**.
- Lo que la persona pulsa en una pantalla vuelve al juego por callbacks (`onSwapWeapon`, `onToggleMute`), así que el DOM nunca llama métodos internos de `Game`.
