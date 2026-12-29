# Arte de las Armas: Blender produce el prop y su captura

[ADR 0021](./0021-arte-de-armas-procedural-capturado.md) descartó modelar en Blender **para esa entrega** y dejó escrito el contrato del prop justamente para que un modelo externo lo reemplazara sin tocar nada más. Este ADR cobra esa deuda: las cinco **Armas** pasan a modelo propio, con el `.blend` como fuente de verdad y un comando que emite en la misma corrida el GLB, el PNG del **HUD** y un manifiesto con el hash del `.blend`. El piloto modela **Plasma** completo antes de comprometer las otras cuatro.

Blender corre headless en esta máquina (`blender -b -P script.py`) con el exporter glTF habilitado, así que el arte no necesita una sesión abierta ni un puente vivo: necesita un script que se pueda volver a correr.

## Considered Options

- **Quedarse con el prop procedural de ADR 0021.** Descartado: las cajas y toros dan silueta, pero tienen el techo de lo que se arma con primitivas, y eran el único arte del **Port** sin original contra el que medirse.
- **Blender solo para la geometría, con la captura en runtime como hoy.** Descartado por decisión del usuario: el render de Blender da luz y composición que el render target no alcanza, y la captura es la cara del **Arma** en el **HUD**.
- **Blender para geometría y captura, con un comando que emita ambos artefactos.** Elegido: la garantía que ADR 0021 ponía en el runtime pasa al origen, porque un solo `.blend` regenera las dos cosas a la vez, y el manifiesto la vuelve comprobable.

## Consequences

- La garantía de que el ícono del **HUD** y la silueta del **Pedestal** no divergen se mueve del runtime al manifiesto: el gate verifica que el hash del `.blend` coincida con el que se exportó. Un GLB nuevo con un PNG viejo deja de ser un accidente invisible.
- Las cinco **Armas** tienen `.blend` propio en `art/blender/` y salen por el mismo comando: Plasma primero, como piloto, y las otras cuatro después. Un **Arma** sin `.blend` sigue cayendo en su prop procedural, así que el pipeline se puede ampliar sin dejar el juego a medias.
- `src/world/WeaponArt.ts` quedó reducido a componer el PNG de Blender sobre el fondo y el halo del catálogo: la captura runtime de [ADR 0021](./0021-arte-de-armas-procedural-capturado.md) se retiró cuando la quinta **Arma** tuvo su icono, que es el retiro que este ADR dejó fechado. Sin icono, la ranura muestra el nombre del **Arma**; el gate exige que los dos iconos del **Loadout** midan 256 px, que es lo que delata de dónde salieron.
- El menú sigue dibujando el **Prop de Arma** vivo desde el GLB, porque el **Pedestal** lo gira, lo escala por foco y lo enciende. El **HUD** y las cartas del **Level-up** consumen el PNG. Los dos salen del mismo `.blend`.
- El contrato de materiales se amplía: además de los nombres del pack Kenney, se reconocen `plate`, `trim`, `dark` y `accent`. El script de export falla si un material no cae en un rol, así que un acento mal nombrado deja de degradarse a chapa en silencio.
- El halo del ícono se sigue componiendo en el canvas del **HUD** con el color de `WEAPONS[].color`: el PNG llega con fondo transparente y el color no queda dentro de un binario.
- El prop conserva cañón en +X, origen en el centro y un metro de largo; la forma es libre siempre que muestre la mecánica del **Arma**. La convención del **Modelo** del actor —+Z y apoyo en Y=0— es otra y no se unifica: son objetos con encuadres distintos.
- Los **Actores** siguen en el pack Kenney y ADR 0011 no se toca. La segunda fase, si existe, llega con el pipeline ya probado y su propia decisión.
- El arte propio se atribuye en `public/models/armas/CREDITS.md`, junto a los artefactos, declarando el pipeline y la versión de Blender con la que se regenera. El pack Kenney conserva su licencia al lado.
