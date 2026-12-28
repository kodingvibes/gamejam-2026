# El arte de las Armas se modela en código y se captura a textura

Las cinco **Armas** del **Port** no tienen arte: se distinguen por nombre y por tres números. Pasan a tener un prop 3D construido en código —primitivas más los materiales emisivos que ya usa `HullMaterials`—, y ese prop se captura una sola vez a textura para usarse en los slots del **HUD** y en las cartas del **Level-up**. El **Menú** lo dibuja vivo sobre los **Pedestales**; el resto del juego consume la captura.

La alternativa cómoda era un ícono vectorial dibujado aparte. Se descartó porque la silueta del **Menú** y la del **HUD** habrían quedado a cargo de dos fuentes distintas, y la primera vez que alguien retoque un cañón la contradicción es invisible hasta que el jugador la ve.

## Considered Options

- **Un GLB CC0 de un pack de armas.** Descartado por ahora: suma licencia y normalización de cinco mallas para que se lean a la misma escala, y el **Port** ya tiene un pipeline de **Modelos** que no conviene bifurcar por cinco props chicos.
- **Modelar en Blender.** Descartado para esta entrega: da el mejor acabado, pero queda fuera del alcance; el contrato del prop (anclajes, escala, emisivo) se deja escrito para que un modelo externo lo pueda reemplazar sin tocar nada más.
- **Un canvas WebGL por slot del HUD.** Descartado: varios contextos compitiendo con el del juego, costo por frame y un riesgo alto en móvil.
- **Silueta SVG dibujada aparte.** Descartado: barata y nítida, pero deja dos siluetas del mismo **Arma** que pueden divergir sin que nadie lo note.
- **Prop procedural más captura cacheada.** Elegido: una sola fuente de verdad, sin binarios, y cada **Arma** puede exhibir su mecánica —tres cañones, cono eléctrico, tubo de llama— porque el prop se construye con el mismo tuning que la dibuja.

## Consequences

- El prop y el ícono no pueden divergir: el segundo sale del primero.
- La captura corre una vez por **Arma** y se cachea; si el prop cambia, el cache se invalida por versión, no por tiempo.
- Cada prop lleva el color del **Arma** en `WEAPONS` (`color`), el mismo con el que viaja su **Proyectil** o con el que se dibuja su cono: el jugador asocia color y **Arma** en la **Armería**, en el **HUD** y en el campo de batalla sin leer un nombre.
- El prop vive junto al **Modelo** de los actores en cuanto a escala: la **Armería**, el **HUD** y las cartas muestran la misma silueta, así que reconocer el **Loadout** de un vistazo deja de depender de leer el nombre.
- Sin GPU no hay prop ni captura: los slots vuelven a mostrar el nombre, como hoy.
