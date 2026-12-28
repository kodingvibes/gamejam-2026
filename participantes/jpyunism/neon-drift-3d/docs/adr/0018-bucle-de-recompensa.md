# El bucle de recompensa: Racha, Botin de Arena y Evoluciones

Con cobertura, sinergias y variedad ya puestas, el juego tenia como pelear pero no tenia **por que** pelear de una manera: matar pagaba lo mismo que matar rapido, el Credito aparecia en un contador sin existir en la Arena, y las Mejoras de Nivel eran las mismas nueve cartas para siempre. Esta tanda cierra el bucle de recompensa con tres piezas que se sostienen entre si.

## Racha

Una cadena de bajas con ventana de 4 s y cinco escalones (x1, x1.5, x2, x2.5, x3 a las 0, 5, 12, 22 y 35 bajas). Se pierde entera si el dano llega a la **Vida** y baja **un solo escalon** si lo absorbio el **Escudo**: esa asimetria es lo que hace que cubrirse valga la pena.

Se cuenta al matar y se **cobra al recoger**. No es un detalle: si se pagara al matar, la Racha premia estar quieto disparando; cobrandola al recoger, premia ir a buscar el Botin con la cadena viva.

**Esquive al Limite**: rozar un Hostil durante la Esquiva devuelve 0,9 s del cooldown, 6 de Escudo y 2,5 s de ventana. Se cobra una sola vez por Esquiva, porque si no atravesar una horda seria una fuente infinita de Escudo.

**Hot-Swap**: el primer disparo tras el relevo pega +35%. El multiplicador se lee en `fire()` y se limpia ahi mismo, asi no sobrevive al disparo que lo uso, y entra igual en el cono del Electrico.

## Botin de Arena

Los Creditos, las Celulas de Reparacion y las Capsulas Overdrive caen como objetos fisicos con iman a 3,75 m y 20 s de vida. Antes el Credito era un numero en `onKill`.

El reparto es por arquetipo y por estado: un Tanque suelta 4-7, una Elite 8-13, la Reparacion es mas probable si el Jugador esta malherido y la Capsula es garantizada en Elites. El Overdrive da 15 s con mas cadencia y mas dano, y se muestra como una **ficha mas** en el HUD: no hizo falta un sistema de avisos nuevo porque las Mejoras temporizadas ya tenian el suyo.

Los multiplicadores se recalculan **por frame** en `applyMultipliers()`, asi que cuando el Overdrive vence vuelven solos sin codigo de limpieza.

## Evoluciones de Arma

Diez transformaciones, dos por Arma, exclusivas del Loadout equipado y ofrecidas desde el nivel 3. Reemplazan la tercera carta del Level-up en vez de sumar una cuarta: el Level-up sigue siendo una eleccion entre tres, no un catalogo.

La decision tecnica importante: **no se toco ninguna de las cinco Armas**. La Evolucion se expresa como modificadores (`damageMul`, `cadenceMul`, `pierce`, `bounce`, `blastRadius`, `rangeMul`) que `Weapon` guarda y que se aplican en dos lugares: los multiplicadores en `applyMultipliers()` —que ya son por Arma— y las propiedades de proyectil en `spawnProjectile`. Diez comportamientos nuevos sin diez ramas nuevas en las armas.

## Consecuencias

El Run ahora tiene una curva de decisiones: pelear rapido para la Racha, ir a buscar el Botin sin romperla, relevar el Arma para el Hot-Swap y elegir una Evolucion que cambia el resto de la partida. Lo que falta despues es playtest: todos estos numeros se eligieron con la escala del Port, no copiados del original.
