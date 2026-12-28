# El Menú pasa a ser una escena 3D con Armería orbital

El **Menú** del **Port** es hoy un panel de texto: cinco tarjetas con daño, cadencia y DPS sobre la **Arena** congelada. Deja de serlo. Pasa a tener escena propia —una **Armería** de cinco **Pedestales** en arco con la nave del **Jugador** al centro— que monta el **Loadout** elegido y dispara una **Demo de Arma** contra drones holográficos cuando el jugador enfoca o equipa un **Arma**. Sorprende porque la decisión anterior sobre pantallas (ADR 0007) mandaba estas capas al DOM justamente para no dibujar información dentro de la escena; el trade-off se resuelve separando las dos cosas: la escena sostiene la presentación y la elección se sigue leyendo y disparando desde DOM accesible.

Lo que cambia no es solo el dibujo: hoy elegir una tercera **Arma** responde con un aviso que no deja avanzar. Con slots fijos y slot activo, la tercera **Arma** reemplaza en vez de bloquear.

## Considered Options

- **Pulir el panel de texto.** Descartado: con un prop 3D al lado la ficha puede ceder peso, pero cinco tarjetas de texto no usan nada de lo que el **Port** ya sabe hacer —cámara, materiales emisivos, bloom— y las cinco **Armas** se siguen leyendo como una tabla.
- **Menú enteramente en 3D, sin DOM.** Descartado: la selección por raycast deja sin foco de teclado, sin scroll y sin las ids que el **Gate** ya usa (`#menu`, `#menu-start`, `#menu-settings`, `#menu-records`); el DOM volvería igual, como espejo, con el doble de superficie.
- **Escena decorativa con las tarjetas intactas.** Descartado: la escena no respondería a la elección, y una **Armería** que no reacciona es un fondo caro.
- **Escena propia más capas de DOM encima.** Elegido: el **Menú** gana una escena que se dibuja y se recorre, y la elección, la ficha del **Arma**, los dos slots y las acciones siguen siendo DOM.

## Consequences

- `Game` mantiene una escena de **Menú** aparte de la escena del **Run** y la dibuja con la misma **Capa de render**; `document.body.dataset.screen` sigue diciendo qué pantalla manda, y el **Menú** sigue siendo una **Pantalla** más.
- La elección no usa raycast: `MenuScene` proyecta cada **Pedestal** a píxeles y el DOM clava ahí un `<button>` de tamaño real. Es la misma interacción híbrida con una diferencia que importa: el foco de teclado, el `aria-pressed` y las ids del **Gate** existen sin un espejo que mantener, y el hotspot no desaparece cuando la escena se apaga sin GPU.
- El **Loadout** pasa de alternancia a dos slots fijos con un slot activo: equipar una tercera **Arma** reemplaza el contenido del slot activo y desaparece el aviso que antes bloqueaba el tercer clic.
- La **Demo de Arma** reusa las clases de `src/weapons` con un `AttackSink` propio del **Menú**: cadencia, cono del Eléctrico y rastro de fuego son los reales, así que la demostración no puede mentir sobre lo que se juega.
- El arte de las **Armas** se resuelve en un ADR aparte ([0021](./0021-arte-de-armas-procedural-capturado.md)); el **Menú** es su primer consumidor, no su dueño.
- Sin GPU la escena se apaga como ya hace la **Capa de render**, y las tarjetas DOM sostienen la pantalla entera: la degradación es incompleta a propósito, no un bug.
- Extiende el [ADR 0007](./0007-pantallas-como-capas-de-dom.md) sin contradecirlo: las pantallas siguen siendo DOM, y el **Menú** además pide escena porque es la única que presenta el juego antes de jugarlo.
