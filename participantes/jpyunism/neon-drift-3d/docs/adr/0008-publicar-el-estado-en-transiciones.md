# El estado del Run se publica también cuando el bucle está congelado

`window.__NEON_DRIFT__` recibe el `RunSnapshot` en cada frame simulado **y** en cada transición que congela el bucle: **Pausa**, **Level-up**, **Game Over** y el reinicio. Sorprende porque publicar una vez por frame parecía suficiente, y no lo es: `frozen` corta `simulate()`, así que el snapshot se quedaba con el último frame jugado. El gate lo cazó dos veces —al pausar leía `paused: false` y al morir seguía leyendo `alive: true`— porque el **HUD** deja de refrescarse justo cuando el estado cambia.

## Considered Options

- **Leer el estado desde el debug hook en vez del snapshot.** Descartado: el gate dejaría de verificar lo que ve la persona; el snapshot es la superficie publicada, no un atajo de prueba.
- **Seguir simulando aunque el bucle esté congelado.** Descartado: movería **Enemigos** y **Proyectiles** durante una elección de **Power-up**.
- **Publicar en cada transición de pantalla.** Elegido: el snapshot nunca describe un estado que ya no existe, y el gate puede esperar la transición en vez de dormir.

## Consequences

- Toda transición que toque `frozen`, la vida o la pantalla termina con `publish()` (o con `syncHudState()`, que además refresca el **HUD**). Es una regla de estilo, no un detalle: está en `AGENTS.md`.
- El snapshot se publica al final del frame, así que leerlo justo después de una acción devuelve el frame anterior. El gate espera con `waitForFunction` a que el valor cambie; nunca compara contra una lectura inmediata.
