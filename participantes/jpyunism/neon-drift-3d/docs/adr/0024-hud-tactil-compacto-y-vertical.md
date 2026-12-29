# HUD táctil compacto y Run jugable en vertical

En un iPhone el **Run** era injugable, y no por un solo motivo. El HUD usaba las medidas de escritorio: la media query que lo achicaba entraba por `max-width: 720px`, y un iPhone horizontal mide 844, así que los paneles quedaban en tamaño de monitor sobre 390 px de alto. Las ranuras de **Arma** —que también cambian de **Arma**— estaban ancladas al lado del **Stick** izquierdo, justo donde apoya el pulgar que mueve. Y los botones de la capa **Táctil** escuchaban `click`: iOS no sintetiza ese evento para un segundo dedo, así que cambiar de **Arma** mientras se movía no hacía nada. La medición encontró una tercera capa del problema: la fila de chips de teclado (`#key-hints`, `z-index: 12`) quedaba por encima de los botones del pulgar y se comía entre el 20 % y el 40 % del cambio de **Arma** y de la **Esquiva**, más todavía con los márgenes del notch.

Se elige tres cosas. Primero, un **HUD compacto** que se arma al construir y no se reacomoda por CSS: una columna fina arriba a la izquierda con vida, escudo, contadores, nivel y hasta tres fichas de **Mejora temporizada**, y las ranuras como dos iconos de lectura arriba a la derecha. Las esquinas de abajo quedan para los pulgares, y como la **Esquiva** y el **Relevo** se leen en sus propios botones, la bandeja de movilidad no existe en **Táctil**. Segundo, un solo **Botón de Arma** de 64 px junto a **FIRE** que responde en `pointerdown` y muestra el arte del **Arma** que entra con el anillo del **Hot-Swap**. Tercero, el **Run** se juega en vertical: la **Cámara** mantiene constante el radio visible alrededor del **Jugador**, y el aviso de "girá el dispositivo" se retira porque contradice la función.

## Considered Options

- **Escalar el HUD entero con `transform` o `clamp()`.** Descartado: es barato, pero deja texto de 9 px ilegible en un teléfono y no resuelve el problema real, que es cuántas piezas hay, no cuánto miden.
- **Reordenar el HUD por zonas seguras sin compactar.** Descartado: mover los paneles no gana un píxel de campo; el **Run** seguía con la mitad de la pantalla ocupada.
- **Una tira superior con todo y sin fichas de Mejora.** Descartado: esconde el reloj de las **Mejoras temporizadas**, y que el daño o la cadencia se apaguen sin aviso vuelve a parecer un bug.
- **Dos botones de Arma (1 y 2) sobre FIRE.** Descartado por ahora: elige el **Arma** concreta, pero duplica blancos chicos y obliga a mirar cuál es cuál en una pantalla de 375 px de alto.
- **Cambiar de Arma con un gesto en el stick derecho.** Descartado: descubre mal y compite con apuntar, que es la acción constante.
- **Mantener el aviso de rotación y jugar solo en horizontal.** Descartado: pedirle al jugador que gire mientras el juego dice ser jugable en vertical es la peor forma de fallar.
- **Vertical con el ancho de Arena constante o con la escala constante.** Descartado: el primero regala aviso de lo que llega (juego más fácil en vertical) y el segundo lo quita (más difícil). El radio visible constante es el único que da la misma dificultad e invalida nada de lo ya calibrado.
- **Escuchar los botones en `click`.** Descartado: en iOS el `click` de compatibilidad no existe para un segundo dedo, y era exactamente el síntoma reportado.

## Consequences

- Los tamaños de los controles viven en el CSS (`--nd-stick`, `--nd-fire`, `--nd-swap`). Antes los escribía el JS en línea sobre `#touch` y le ganaban a la media query de alto: en un teléfono los sticks nunca se achicaban. El recorrido del **Stick** se mide del tamaño ya renderizado, así que el CSS manda sin desincronizarse.
- La capa **Táctil** sube a `z-index: 15`, por encima del HUD: los botones del pulgar no se negocian con una capa de información.
- Las ranuras del HUD en **Táctil** son de lectura y no reciben puntero. El cambio de **Arma** tiene un solo dueño.
- Los chips de teclado no se muestran en **Táctil**: WASD y Q no existen con dedos, y además tapaban **Esquiva** y el **Botón de Arma**. La tarjeta de **Objetivos** cambia de texto y de lugar: abajo al centro en horizontal, bajo el HUD en vertical.
- El **HUD compacto** ocupa entre 6 % y 9 % del área de pantalla en 844×390, 812×375, 667×375 y 390×844; ningún blanco táctil mide menos de 44 px y el centro de la pantalla queda libre. El gate lo mide: área, solapes, tamaño de blanco y qué elemento toma el centro.
- `CameraRig` mantiene constante el eje corto en las dos orientaciones: en horizontal manda el alto (25 m visibles) y en vertical manda el ancho mínimo (26 m), con la misma escala de píxeles por metro.
- `RotateOverlay` y su caso de gate se retiran. El `RotateOverlay` avisaba algo que ya no es cierto.
- En vertical la **Armería** cambia de encuadre, no solo de tamaño: el carrusel se apaga —deslizar el arco para centrar un **Pedestal** recortaría los de los extremos—, la cámara baja a la altura de los props para no gastar el encuadre en piso, y el panel se queda con el tercio de abajo con las cifras en tres columnas. La niebla y el piso se compensan por distancia, porque el encuadre vertical mira el diorama desde mucho más cerca y con los valores de escritorio la escena quedaba negra.
- El gate táctil suma el caso de dos dedos a la vez sobre el **Botón de Arma**, que es el que rompía. Un caso de conducta sola no alcanzaba: el bug vivía en la geometría (un botón tapado) y en el evento (un `click` que no llega), así que se miden las dos.
