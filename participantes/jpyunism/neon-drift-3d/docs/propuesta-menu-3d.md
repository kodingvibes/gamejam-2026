# Propuesta — Menú 3D con Armería orbital y arte de Armas

Documento de trabajo de la Fase 2 sobre el **Port**. Recoge lo decidido en la entrevista de diseño; los ADR [0020](./adr/0020-menu-3d-con-armeria-orbital.md) y [0021](./adr/0021-arte-de-armas-procedural-capturado.md) son la parte normativa.

## Qué se decidió

| Tema | Decisión |
|---|---|
| Pantalla | El **Menú** se rehace como escena propia, no como panel de texto. |
| Escena | **Armería** orbital: cinco **Pedestales** en arco, nave del **Jugador** al centro, **Arena** al fondo. |
| Interacción | Híbrida con una sola fuente de verdad: raycast sobre los **Pedestales** y tarjetas DOM accesibles. |
| Selección | Dos slots fijos con slot activo; la tercera **Arma** reemplaza, no bloquea. |
| Ficha | Rol del **Arma** más barras normalizadas de daño, cadencia y alcance; vive en un panel lateral. |
| Demo | Ráfaga corta contra drones holográficos al enfocar o equipar, con las clases de **Arma** reales. |
| Arte de Armas | Props procedurales con captura única a textura, reusados en **HUD** y **Level-up**. |
| Nave | Monta el **Loadout** equipado en sus anclajes. |
| Evoluciones | Ocultas, con un candado que insinúa que existen. |
| Tienda | Botón en el **Menú**, junto a Ajustes y Arrancar. |
| Audio | Disparos de la demo con volumen bajo, sujetos al mute compartido. |
| Copia | Bilingüe con switch, español neutro e inglés; el switch vive en el **Menú** y en Ajustes. |
| Móvil | Carrusel de **Pedestales**; en vertical manda el aviso de rotación que ya existe. |
| Entrega | Por fases, cada una con el **Gate** verde. |

## Composición de la pantalla

**Escritorio (ancho mayor a 900 px).** El título DOM ancla arriba a la izquierda de un bloque de marca; debajo, la escena ocupa el centro con el arco de cinco **Pedestales** y la nave montando el **Loadout**. A la derecha, un panel de detalle con el **Arma** enfocada —nombre, rol, cuatro barras (daño, cadencia, alcance y DPS), una línea de efecto— y, agrupados al pie, el aviso de la **Demo de Arma**, el candado de las Evoluciones y los dos slots con la acción de equipar. La nave monta el **Loadout** sobre el arco, a menos de un palmo de los **Pedestales**, para que la escena se lea como un solo grupo y no como dos bandas. La barra inferior concentra Monedas, récords, el chip ES/EN, Ajustes, Tienda y Arrancar.

**Pantalla angosta.** El arco se convierte en carrusel: el **Arma** enfocada al centro y las vecinas asomando a los lados, con swipe, flechas y teclado. El panel de detalle se convierte en hoja inferior plegable, y la barra de acciones se parte en dos filas.

**Sin GPU.** El diorama no se dibuja: la pantalla cae a las tarjetas DOM con la ficha completa, y todo lo demás funciona igual. Es el mismo camino que ya toma la **Capa de render**.

## Fases

### Fase 1 — Menú 3D

Escena de **Menú** con la **Armería**, los cinco **Pedestales**, la nave con el **Loadout** montado, la interacción híbrida y los dos slots fijos. Incluye el esqueleto de la **Demo de Arma** con el `AttackSink` de demostración y los drones holográficos, y el acceso a la Tienda desde el **Menú**.

**Se acepta cuando** el **Gate** pasa entero, la pantalla se opera con teclado y mouse, las ids históricas siguen respondiendo, y el caso táctil conserva el carrusel legible en horizontal.

### Fase 2 — Arte de Armas

Los cinco props procedurales, la captura a textura cacheada y su consumo en los slots del **HUD** y en las cartas del **Level-up**, incluidas las de Evolución. Las cartas del **Level-up** siguen mostrando **Power-ups**, no **Armas**; el prop aparece en las de Evolución.

**Se acepta cuando** un **Arma** equipada se reconoce por su silueta en el **Menú**, en el **HUD** y en su carta de Evolución, y el frame del **Run** no cambia de costo por dibujarla.

### Fase 3 — i18n

Catálogo de cadenas con español neutro e inglés, switch persistido en el **Menú** y en Ajustes, y migración de la copia del **Menú**.

**Se acepta cuando** cambiar de idioma no exige recargar, la preferencia sobrevive a la recarga, y ninguna cadena del **Menú** queda escrita a mano en un componente.

## Riesgos

- **La escena compite con la lectura.** El arco de cinco **Pedestales** y un panel lateral es mucho para una jam. Se mitiga manteniendo la escena en segundo plano, con la demo solo bajo foco y un velo que se intensifica cuando hay una hoja inferior abierta.
- **Un contexto WebGL más.** La escena del **Menú** y la del **Run** comparten renderer; si no se comparte, el costo de memoria en móvil es real. Se mitiga con una sola instancia de renderer y escenas separadas.
- **El gate actual se apoya en texto.** Los casos buscan «PARTIDAS» y el DPS de cada **Arma**; con i18n y ficha nueva hay que reescribirlos para que lean del catálogo, no de literales.
- **La demo invita a tocar el tuning.** Reusar las clases reales implica que un cambio de números se ve en el **Menú**. Es una ventaja, pero hay que aceptar que el **Menú** también se rompe cuando el **Arma** se rompe.

## Queda fuera

- Colección de Evoluciones como pantalla de logros.
- Tienda accesible desde la **Pausa**.
- Migración del bilingüe al resto de las **Pantallas** y al **HUD**.
- Modelos de **Arma** hechos en Blender; queda el contrato del prop para que entren sin tocar el resto.
