# El Iman marca el objetivo, no mueve el apuntado

El ADR 0013 le dio al control un **Iman**: si un Enemigo vivo caia dentro de un cono de 12
grados y del alcance del Arma, el punto de apuntado se **pegaba** a el. La idea era que el
tiro no se desviara solo, y que la Reticula lo mostrara.

En la mano salio mal por dos motivos que solo se ven jugando. El primero es de propiedad: el
puntero deja de ser la verdad. Con el **Auto-fire** prendido el Iman engancha casi todo el
tiempo, asi que la mira **salta** al Hostil mas cercano mientras el Jugador esta mirando otro
lado; el apuntado que ve no es el que dejo. El segundo es de lectura: la Reticula vive a ras
del piso, y pegada al objetivo quedaba **debajo del casco** del Hostil, justo cuando el
Auto-fire la volvia mas necesaria. Desaparecia en el unico momento en que servia.

## Considered Options

- **Dejar el pegado y un interruptor para apagarlo.** Es lo que habia: un ajuste llamado
  asistencia de apuntado. Se descarta porque un valor persistido en `localStorage` sigue
  ganando al default, y porque un control que **mueve tu apuntado** a escondidas es peor que
  no tenerlo: el Jugador no sabe si el tiro salio de su puntero o del iman.
- **Pegar solo el disparo, con la Reticula en el puntero.** El tiro entraria al centro del
  Hostil y la mira quedaria donde el Jugador la dejo. Se descarta por honestidad: la Reticula
  diria una cosa y el proyectil haria otra, y no habria forma de aprender a apuntar.
- **El Iman marca y no mueve (elegido).** El punto de apuntado es siempre el del puntero. Lo
  que el Iman responde es *hay algo a tiro*, y eso tiene dos consecuencias visibles: la
  Reticula pasa a ambar y el Auto-fire dispara.

## Como queda

`Game.updateAim` ya no copia ningun punto de asistencia: `aimPoint` es el del mouse o el del
stick y se queda ahi. `targetInReach()` reemplaza a `assistTarget()` y devuelve un booleano.

En las **Armas de punto** (Plasma, Pulse) el Auto-fire exige que el tiro **entre**: el limite
angular sale de la silueta del Hostil mas el radio del proyectil, `asin((radioHostil +
radioProyectil) / distancia)`. Antes el cono era de 12 grados fijos, que a 6 m son 1,25 m de
error: con el pegado tapaba el error, y sin el pegado habria sido un disparo que pasa de largo.
El ambar promete un golpe que entra. En las **Armas de cono y de area** manda la forma del
Arma, que es la que reparte el dano.

La **Reticula** no cambia de tamano ni se corre: solo de color. Se dibuja **por encima de todo**
(`depthTest: false` + `renderOrder`) y lleva un **respaldo oscuro** debajo, porque el brillo
aditivo solo no contrasta sobre un casco claro.

## Consecuencias

El apuntado es del Jugador y la Reticula siempre dice la verdad: se queda donde apunta y se ve
siempre. El Auto-fire dispara **menos** que antes y solo cuando el tiro entra, asi que gasta
menos balas y no gasta ninguna al vacio.

El ajuste **Asistencia de apuntado** desaparece de Ajustes y de `ControlSettings`: su unica
tarea era mover el punto, y eso ya no pasa. La clave persistida se ignora sin migracion.

El cono de 12 grados sobrevive como tolerancia de las formas de area (`CONTROLS.
assistHalfAngleDegrees`), no como asistencia de punteria.

## Numeros

Limite de las Armas de punto: `asin(min(1, (radioHostil + radioProyectil) / distancia))`, con
`CONTROLS.assistRadiusMargin` de 0,6 m sumado al alcance. A 6 m, contra un Chaser (r 0,6) con
Plasma (r 0,22), el limite es de 7,9 grados; contra un Tanque (r 1,33), de 17,8.
