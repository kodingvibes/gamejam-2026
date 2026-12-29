# El balance de las Armas es un presupuesto por situacion, no un DPS parejo

El catalogo de `WEAPONS` se fue alejando de la intencion del original sin que nadie lo decidiera.
Medido con la formula que el propio Port publica en la Armeria, el abanico de DPS paso de **2,3x**
en el 2D (111 / 48) a **16x** aca (240 / 15). Y hay un dato que no es casualidad: las dos unicas
Armas cuyo DPS subio respecto del original son exactamente **Pulse** (2,16x) y **Electric** (1,64x),
que son las dos que el jugador reporto como desbalanceadas.

El problema no se explica con un numero. `damageCone` y `damageRadius` pegan el dano **integro a
cada Hostil** dentro de la forma, asi que el dano de area escala **lineal con la cantidad**, sin
falloff, y ademas **atraviesa los Pilares** que si frenan las balas. Electric contra tres Hostiles
rendia 360 por segundo. Ningun DPS nominal podia describir eso, y ningun retune de una sola cifra
lo iba a arreglar.

## Considered Options

- **Igualar el DPS de las cinco.** Es la lectura literal de igualar la potencia, y es una trampa:
  un Arma que pega a todos los de un cono y otra que pega a uno no pueden medirse con la misma
  cifra, y si se igualan, Pulse queda con tres perlas que no significan nada. Ademas mata la razon
  para cambiar de Arma, que es de lo que vive el **Loadout**.
- **Copiar la tabla del original 2D.** El ADR 0014 ya decidio que los numeros se deciden contra la
  escala del Port y no se copian. Ademas copiar no es disenar: que el techo del 2D fuera 111 no lo
  convierte en el techo correcto de aca.
- **Un presupuesto por situacion, con techo por Hostil y piso de total (elegido).** Cada Arma gana
  un escenario y pierde otro. El techo evita que ninguna se vuelva la respuesta a todo; el piso de
  total es lo unico que puede demostrar el rol de un Arma de area, porque por Hostil siempre empata
  con las de un solo blanco.

## Como queda el presupuesto

La unidad es el **dano por Hostil golpeado**. El **techo** es 120 en el escenario que el Arma gana,
y cada Arma declara ademas un **piso de total** contra tres Hostiles. El abanico aceptable entre la
mejor y la peor cifra del mismo escenario es **2x a 3x**: ni un DPS parejo ni la loteria de hoy.

| Arma | Gana | Pierde |
|---|---|---|
| Plasma | distancia, 60,0 sostenidos a 16,7 m | grupo, 60 de total |
| Pulse | un Hostil cerca, 117,9 con las tres perlas | distancia, 39,3 |
| Electric | grupo, 129,0 de total | un Hostil, 51,3 |
| Grenade | estallido, 55 en un golpe | sostenido, 45,8 |
| Flame | zona, 80,6 de total sin apuntar | distancia, 10,4 m de alcance y nada mas alla |

## Como queda el area

El dano de area **mengua** con la distancia al epicentro: `f(t) = 1 - 0,6 * smoothstep(t)`, con
`t` medido entre el epicentro y el borde de la forma. El centro pega integro y el borde conserva el
40%, asi que el area deja de ser un interruptor y apuntar al medio del grupo vale mas que rozarlo.

La **Cobertura** se consulta **por objetivo**: cada Hostil pregunta si un Pilar le tapa el epicentro,
con el radio de la forma, por el mismo `clearPath` que ya usan las balas y el Tirador. Antes el
rayo y la explosion pasaban paredes que detenian un proyectil del mismo juego.

Las **zonas de fuego dejan de apilarse**: hoy cada disparo empuja una zona y cada una tickea por su
cuenta, asi que un Jugador quieto mantenia dos o tres superpuestas y bajarle la cadencia al
Lanzallamas **multiplicaba** su area en vez de sumarla. Queda **una zona viva por posicion**, y la
zona nace tambien cuando el chorro **impacta** a un Hostil, no solo al vencer el alcance o al chocar
un Pilar.

El fusible de la **Grenade** pasa a 0,90 s. Con 0,5 s estallaba a 7,3 m y el arma nunca llegaba a
los 12,5 m que prometia su tarjeta: no era debil, estaba rota.

## Como queda la cadencia

El disparo deja de tener techo de **uno por frame**. Un **carrito de deficit** acumula el sobrante,
asi que la cadencia del catalogo es la que ocurre y los buffs de cadencia hacen lo que prometen:
hoy los dos primeros rangos de Servos de Cadencia no le hacian nada a Electric y Sobrecarga no
ganaba nada.

El **piso de cadencia** pasa a ser **uno solo**, aplicado al final sobre el cooldown ya multiplicado
por build, meta y Overdrive. Hoy cubria solo el build, asi que la meta y el Overdrive lo esquivaban
y el minimo real era 0,117x el del catalogo.

## Como quedan los estados y las Evoluciones

Los tres estados elementales **escalan con el Arma** que los aplica, como ya hacia la zona de fuego.
Antes la Quemadura tickeaba un 4 plano y la Combustion pegaba 22 plano, asi que subir el dano del
Lanzallamas no subia su Quemadura y nadie podia predecir el sistema leyendo el catalogo.

El presupuesto se mide **con la Evolucion puesta**: ninguna puede sacar al Arma de los 120 por
Hostil. Las dos de Pulse se pasaban (141,5 y 151,6 con los multiplicadores de hoy) y ahora se pagan
con cadencia y con menos dano; las otras ocho ya entraban.

## Numeros

Catalogo: Plasma 18 / 0,30 s - Pulse 5,5 x3 / 0,14 s - Electric 3,5 / 0,07 s - Grenade 55 / 1,20 s -
Flame 18 / 0,65 s. Techo 120 por Hostil, abanico 2x a 3x, falloff con piso 0,40, fusible 0,90 s,
piso de cadencia 0,3x. La tabla escenario por escenario esta en `docs/balance-de-armas.md`.

## Consecuencias

**El Gate pasa a vigilar el balance.** Una metrica pura en `weapons/dps.ts` calcula las cifras por
escenario y un caso de Playwright la corre contra Hostiles plantados: una Arma que se salga de su
banda rompe el Gate en el mismo commit que la desbalanceo. Hoy no hay ninguna prueba que fije el
balance: solo dos ventanas que clavan `plasma.damage` en 15, y hay que reescribirlas.

**La Oleada se vuelve mas exigente contra grupos.** Electric pasa de 360 de total a 129 y el area
respeta Pilares, mientras el dano de un solo blanco sube en tres de las cinco Armas. Si queda
castigadora, la perilla es `WAVES.hpGrowth` y el goteo, no el catalogo.

**La Armeria deja de publicar el desbalance.** Su tarjeta normaliza el DPS contra el maximo, asi
que hoy le dice al jugador que Pulse vale 100% y Flame 6%. Pasa a mostrar el rol y la cifra del
escenario que el Arma gana, y el texto de los blurbs sale de `ui/i18n.ts` y de un solo lugar.
