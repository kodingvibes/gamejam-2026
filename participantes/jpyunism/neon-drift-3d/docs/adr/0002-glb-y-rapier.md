# GLB más Rapier en lugar de geometría procedural y colisión propia

El **Port** importa modelos GLB y resuelve la física con Rapier 0.21.0. Sorprende porque **Neon Drift** dibuja todo con primitivas y colisiona con círculos: añadir un motor de física y un pipeline de assets a un juego diminuto es lo contrario de lo que haría cualquiera. Se elige porque el arte del **Port** es 3D de verdad y el choque contra arena y asteroides deja de ser trivial.

## Considered Options

- **Geometría procedural y colisión propia.** Descartado: sin assets importados no hay rediseño visual 3D.
- **cannon-es.** Descartado: sin step determinista en WASM y con mantenimiento más errático que Rapier.
- **Rapier 0.21.0 (build compat).** Elegido: WASM determinista, mantenido, y la variante `compat` evita configurar carga de módulos.

## Consequences

- El build carga WASM además del bundle de three.js; hay que vigilar el primer render en móvil.
- El movimiento sigue siendo **kinematic** con lógica propia: la autoridad es el juego y Rapier solo detecta y resuelve.
- Cualquier modelo nuevo pasa por el pipeline de importación (escala, color space, Draco).
