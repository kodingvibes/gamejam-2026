# Las sinergias elementales viven en el Hostil, no en un sistema aparte

El original v2 agrego dos estados elementales y dos detonaciones cruzadas: el Lanzallamas deja **Quemadura**, el Electrico deja **Electrificado**, y los detonadores (Plasma, Pulse, Granada) cobran esa deuda con **Combustion** o **Arco en Cadena**. Sin eso, las cinco Armas son cinco formas de restar vida y no hay ninguna razon para cambiar de arma salvo el ritmo.

La decision de fondo no es el efecto, es **donde vive el estado**. El Port tiene una regla fuerte: los sistemas no se conocen y `Game` los integra. Un `ElementalStatus` con un `Map` de handles habria sido un cuarto registro paralelo de quién es quién, otro lugar donde limpiar cuando un Hostil muere.

## Considered Options

- **Un sistema con un `Map` handle -> estado.** Aísla la logica, pero duplica el ciclo de vida de los Enemigos: hay que acordarse de borrar la entrada en cada muerte, reinicio y purga, y el dia que se olvide queda un mapa que crece.
- **Estado en el Hostil, logica pura en `core` (elegido).** `EnemyBase` gana un `status` y `core/Elemental.ts` expone funciones puras sobre el. El estado muere con el Hostil porque es parte de el, y las funciones se pueden razonar sin escena.
- **Aplicar el estado desde las armas.** Cada arma tendria que conocer a los Enemigos, que es justo lo que el contrato `AttackSink` evita.

## Como queda el reparto

El Arma solo declara **que deja** (`element` en el proyectil, en la zona de fuego o en el cono). El golpe viaja con esa marca hasta `Game`, que decide: si trae elemento, lo aplica; si no lo trae, es un **detonador** y cobra el estado que el Hostil ya tenia.

El estado se aplica **despues** del dano. Si se aplicara antes, el golpe que electrifica cobraria su propia vulnerabilidad y el Electrico quedaria un 20% mas fuerte que su numero por el solo hecho de existir.

La Quemadura tickea sola desde `simulate`, no desde el sistema que la aplico: un Hostil que arde pierde vida aunque nadie lo vuelva a tocar, y el tick pasa por el mismo `damageEnemy` que todo lo demas, asi que mata, da monedas y abre level-up igual que un disparo.

## Numeros

Los metros salen de la escala del Port (1 m ~ 24 px del original) y el dano de la vida que ya tienen los Hostiles de aca, no de los pixeles del 2D: radio de Combustion 2,3 m, alcance del Arco 6 m, Quemadura de 4 por tick cada medio segundo durante 3 s, Electrificado de 2,5 s con +20% de dano recibido.

## Consecuencias

El Lanzallamas y el Electrico dejan de ser dano plano: pasan a ser los que preparan el golpe. Eso cambia el Loadout: dos detonadores juntos no tienen sinergia entre si.

Las detonaciones tienen cooldown propio y global (0,6 s la Combustion, 0,45 s el Arco), asi que una horda no se convierte en una reaccion en cadena infinita.
