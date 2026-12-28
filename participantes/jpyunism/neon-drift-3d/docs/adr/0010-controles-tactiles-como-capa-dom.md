# Controles táctiles como capa de DOM

El **Port** se juega en el teléfono con la misma intención que en el escritorio: un **Stick** flotante por mitad de pantalla —el izquierdo mueve, el derecho apunta— y botones de disparo, cambio de **Arma** y **Pausa**. La capa es DOM como el resto de la interfaz ([ADR 0007](./0007-pantallas-como-capas-de-dom.md)) y escribe en el mismo `Input` que el teclado, así que `Game` no sabe si el **Run** lo juega un dedo o una mano en WASD. Sorprende que el apuntado **sobreviva** al dedo: se arrastra, se suelta, y la nave sigue apuntando ahí hasta el siguiente arrastre o hasta que el stick de marcha marque una dirección nueva. Se elige así porque con un pulgar no se puede apuntar y disparar a la vez, y el original separaba **Apuntado** de disparo por la misma razón: primero se apunta, después se aprieta.

## Considered Options

- **Auto-disparo mientras el stick de apuntado está activo.** Descartado: es lo cómodo en twin-stick, pero cambia la regla del original, donde disparar era una decisión aparte.
- **Una cruceta fija en cada esquina.** Descartado: obliga a mirar el borde de la pantalla, que es justo lo que el original evitaba con el stick flotante.
- **Controles táctiles en canvas dentro de three.js.** Descartado: repetiría el HUD y los overlays, que ya son DOM, y no se podrían consultar desde Playwright.
- **Stick flotante + botón de disparo + apuntado persistente en DOM.** Elegido: una sola fuente de intención por lado, gateable con toques sintéticos y sin código nuevo en los sistemas.

## Consequences

- La capa solo se monta si el dispositivo reporta dedo (`pointer: coarse`, `maxTouchPoints > 0`) o si la URL trae `?touch=1`; el gate usa la segunda vía para no depender de la emulación.
- Los toques se escuchan en la ventana en fase de captura y solo con `pointerType === "touch"`, así que una notebook con pantalla táctil conserva el mouse.
- El stick no dispara solo: el flujo con un pulgar es apuntar, soltar y mantener **FIRE**. La ventaja es que la intención queda fijada y el pulgar libre dispara hacia donde ya se apuntaba.
- En **Táctil** el HUD cede las esquinas de los pulgares: las ranuras de **Arma** suben bajo la vida y el estado de **Audio** se consulta en **Pausa** > Ajustes.
- El tamaño del área de juego se lee del viewport de maquetado (`documentElement.clientWidth`) y no de `window.innerWidth`: en la emulación móvil de Chromium `innerWidth` devuelve píxeles de dispositivo y el lienzo quedaba tres veces más grande que la pantalla.
- El gate táctil (`test-touch.spec.ts`) manda toques reales por CDP (`Input.dispatchTouchEvent`) sobre un iPhone 13 emulado y verifica capa montada, movimiento, apuntado persistente con su baja, y **Pausa** desde el botón.
