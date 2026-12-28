# Arena grande con cámara de seguimiento

El **Port** agranda la **Arena** a 64×48 metros —cuatro veces el área del original— y deja de mostrarla entera: una cámara ortográfica que sigue al **Jugador** con amortiguación encuadra unos 40×25 metros y nunca muestra el vacío de afuera. Sorprende porque el original cabía completo en una pantalla y porque [ADR 0004](./0004-forma-visual-2-5d-ortografica.md) fijaba la escala sin zoom; se cambia porque el mapa se midió, jugándolo, como demasiado chico, y agrandarlo sin seguir al **Jugador** solo habría achicado las naves.

## Considered Options

- **Arena 48×36 mostrada entera.** Descartado: duplica y media el área pero empeora la legibilidad, que es el problema de fondo.
- **Arena 64×48 sin tocar la cámara.** Descartado: las naves se habrían visto a la mitad de tamaño.
- **Arena 64×48 con seguimiento ortográfico.** Elegido: el área crece, el encuadre se mantiene denso y la proyección sigue sin deformar distancias.

## Consequences

- El borde de la **Arena** ya no está siempre a la vista: la cámara se detiene en los límites, así que el muro aparece solo cuando el **Jugador** se le acerca.
- El **Chaser** aparece fuera de cuadro y a unos 23 metros del **Jugador**, de modo que la **Oleada** llega en segundos en vez de cruzar el mapa caminando.
- El encuadre es fijo en tamaño: no hay zoom por distancia, y la escala métrica de [ADR 0003](./0003-escala-metrica-y-tuning-reescrito.md) no cambia.
- El apuntado sigue siendo puntero contra el plano XZ, independiente de dónde esté la cámara.
