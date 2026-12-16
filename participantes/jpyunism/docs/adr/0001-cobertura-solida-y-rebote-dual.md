# Cobertura sólida en Pilares, Línea de Visión y Rebote dual

Los **Pilares** y muros de la **Arena** bloquean proyectiles tanto de la nave como de los Tiradores; los Tiradores exigen **Línea de Visión** despejada antes de iniciar su carga de disparo (rodeando lateralmente si un **Pilar** los obstruye); y la **Mejora de Nivel** de **Rebote** utiliza resolución dual: rebote dirigido hacia el **Hostil** no golpeado más cercano al impactar un enemigo, y reflexión geométrica por normal al impactar un **Pilar** o muro. El diseño original dejaba que los proyectiles atravesaran obstáculos y que un proyectil rebotado o con **Perforación** volviera a dañar al mismo objetivo en *frames* consecutivos.

## Opciones consideradas

- **Pilares permeables a proyectiles (estado anterior)**: anulaba el valor táctico de la **Arena** y permitía que los Tiradores dispararan a través de bloques sólidos sin contra-juego.
- **Bloquear solo disparos enemigos dejando pasar los del jugador**: descartado porque genera posicionamiento pasivo (*cheese*) detrás de un **Pilar** disparando impunemente.
- **Rebote puramente geométrico también sobre enemigos**: descartado porque en espacio abierto la mayoría de los rebotes se pierden hacia los bordes sin aportar valor táctico.

## Consecuencias

- Todo proyectil con **Perforación** o **Rebote** debe registrar el conjunto de **Hostiles** ya impactados en ese disparo para evitar múltiples golpes durante el solapamiento físico de un mismo cruce.
- La selección de coordenadas de aparición en oleadas y **Hordas** debe rechazar posiciones que intersecten **Pilares** o muros para impedir **Hostiles** atascados fuera de juego.
