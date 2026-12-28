# Portar Neon Drift a three.js como juego hermano

**Neon Drift** funciona y está cerrado desde la jam, pero su arena es plana: no hay profundidad 3D que ganar sin cambiar de motor. Decidimos no tocarlo y construir el **Port** en `participantes/jpyunism/neon-drift-3d/`, un juego nuevo con three.js que continúa el mismo lenguaje de juego. Es difícil de revertir —motor y física nuevos, arte nuevo—, sorprende porque el original ya funciona, y hubo alternativas reales.

## Considered Options

- **Quedarse en Phaser.** Descartado: Phaser dibuja sprites y primitivas; el objetivo del trabajo era geometría 3D real.
- **Reescribir el original en su sitio.** Descartado: borra el entregable histórico de la jam y choca con la regla de no tocar el trabajo del autor.
- **Port en carpeta hermana.** Elegido: el original sigue jugable como referencia y el **Port** puede romperse sin coste.

## Consequences

- Dos bases de código conviven y el tuning no se comparte: ningún valor del **Port** se deduce del original.
- Las 30 skills de Phaser se quedan solo en el original; el **Port** trae su propio set y su propio `skills-lock.json`.
