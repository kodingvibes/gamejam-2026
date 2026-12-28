# Forma visual 2.5D con cámara ortográfica

El **Port** usa cámara ortográfica cenital sobre geometría 3D real: las naves y el escenario tienen volumen, pero el plano de juego es el mismo de siempre. Sorprende porque "port a 3D" sugiere perspectiva y libertad de cámara; se elige orto porque **Neon Drift** es un juego de arena plana donde la lectura de distancias y el apuntado dependen de que lejos no se vea más chico.

## Considered Options

- **Perspectiva con cámara de seguimiento.** Descartado: la fuga de la perspectiva rompe la lectura de distancias del apuntado. El seguimiento en sí no está descartado: lo ortográfico es la proyección, no el encuadre (ver [ADR 0005](./0005-arena-grande-con-camara-de-seguimiento.md)).
- **3D completo con eje vertical.** Descartado: cambia la mecánica central, que las reglas de la jam prohíben.
- **Ortográfica cenital con volumen real.** Elegido: conserva el plano de juego y la profundidad se usa como arte, no como mecánica.

## Consequences

- La silueta cenital manda en el diseño de naves: se lee desde arriba, no de perfil.
- El encuadre no está fijado acá: qué porción de la **Arena** se ve (y si la cámara sigue al **Jugador**) lo decide [ADR 0005](./0005-arena-grande-con-camara-de-seguimiento.md).
- La iluminación y los emisivos se juzgan desde arriba; el post-proceso hace el trabajo de atmósfera neón.
