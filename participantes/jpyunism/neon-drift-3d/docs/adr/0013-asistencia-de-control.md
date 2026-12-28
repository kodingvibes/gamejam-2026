# Asistencia de control: iman de reticula, auto-fire y esquiva

El Port mantiene el esquema del original —WASD para mover, mouse para apuntar, click para disparar— pero suma tres ayudas: un **Iman** que pega el apuntado al Enemigo dentro de un cono de 12 grados, **auto-fire** que dispara solo cuando hay un Enemigo dentro de la forma del arma, y una **Esquiva** en Espacio con 0.25 s de invulnerabilidad. La decision incomoda porque el juego deja de ser estrictamente _twin-stick_ y se acerca a los shooters de arena modernos, donde apuntar es una intencion y no una prueba de pulso.

El disparador fue el playtest: la gente no se acostumbraba a coordinar el mouse con el movimiento y a mantener el boton apretado, y abandonaba antes de descubrir las cinco Armas. El diagnostico se sostiene en el codigo: no habia reticula dibujada —se apuntaba con la flecha del sistema operativo—, la rotacion de la nave era instantanea, el primer Enemigo aparecia fuera de cuadro a los tres segundos y la primera horda caia a los veinticinco.

## Considered Options

- **Nada: el esquema del original tal cual.** Descartado por decision del jugador en la ronda de controles: conservar la dificultad de manejo era el problema, no la solucion.
- **Apuntado automatico total al mas cercano** (estilo _Vampire Survivors_). Descartado: el mouse dejaria de decidir y el juego perderia su identidad de punteria; ademas el gate que mata apuntando al borde de una silueta dejaria de medir nada.
- **Iman suave + auto-fire con objetivo + Esquiva.** Elegido: se puede apagar por separado desde Ajustes y el click sigue forzando un disparo, asi que quien quiera jugar a pulso puede.

## Consequences

- La asistencia es **visible**: la Reticula es un anillo en el piso que se cierra y cambia de color al enganchar. Sin ella el tiro se desviaria solo y pareceria un bug.
- El Iman mueve el **punto de apuntado**, nunca la trayectoria del proyectil: los proyectiles siguen siendo barridos rectos y el impacto no cambia de reglas.
- En armas de cono o de area (**Electric**, **Flame**) el objetivo es el **centro del grupo** y no el Enemigo mas cercano: con un solo rayo en el borde del cono el arma se sentiria rota.
- `autoFire` solo dispara con un Enemigo dentro del alcance del arma. Apuntar al vacio no llena la pantalla de balas ni de ruido.
- La **Esquiva** nunca embiste: va en la direccion de la marcha y, quieto, retrocede respecto del apuntado. Sin esa regla el dash seria dano gratis.
- Las tres ayudas viven en `ControlSettings` (`localStorage`) y se apagan en Ajustes, donde ademas esta la lista completa de teclas.
- El gate cubre cada ayuda por separado: auto-fire sin click, iman que engancha, apuntado que **no** se mueve con la asistencia apagada, y esquiva con su cooldown.
