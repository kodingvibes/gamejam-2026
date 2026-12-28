# Escala métrica con tuning reescrito y playtest como validación

1 unidad equivale a 1 metro, la **Arena** mide 32×24 y los valores de gameplay se reescriben para esa escala en lugar de traducirse desde `Constants.ts`. La validación es jugar: no se fijan métricas de feel. Sorprende porque el original tiene un tuning afinado y aquí se descarta como referencia numérica; se acepta porque con cámara ortográfica y física métrica los números en píxeles no significan nada, y el rediseño visual cambia las proporciones de todos modos.

## Considered Options

- **1 unidad = 1 píxel del original.** Descartado: las naves GLB de ~2 unidades quedarían invisibles en una **Arena** de 1280×960 y cada modelo necesitaría un factor de escala a mano.
- **Unidades comprimidas (~1 unidad = 40 px).** Descartado: obliga a escalar cada GLB a mano y deja valores sin sentido físico.
- **Escala métrica.** Elegido: los modelos entran a escala natural y la física funciona con magnitudes reales.

## Consequences

- Ningún número del **Port** es comparable con el original; se pierde la paridad numérica y con ella la posibilidad de decir "se siente igual".
- El feel se juzga en playtest subjetivo y puede desviarse sin que nadie lo detecte; cada modelo nuevo obliga a revisar radios y velocidades.
