# Balance de armas: un presupuesto de poder por situacion

Estado: **aprobada e implementada**. Las cifras viven en `src/core/Constants.ts` y las vigila
`test-weapon-budget.spec.ts`; el porque de cada decision esta en
`docs/adr/0022-balance-de-armas-por-presupuesto.md`.

## 1. El problema, medido

El catalogo del Port se fue alejando de la intencion del original sin que nadie lo decidiera.
El abanico de DPS paso de **2,3x** en el 2D a **16x** aca, y las dos unicas Armas que subieron
respecto del original son exactamente las dos que se sienten rotas. El 16x se mide con el DPS que
publica la Armeria (240 / 15), que no cuenta estados: con su Quemadura, Flame no hace 15 sino 23.
Las dos cifras dicen lo mismo que el jugador: hay dos Armas fuera de escala.

| Arma | DPS en el 2D | DPS hoy en el Port | ratio |
|---|---|---|---|
| Plasma | 100 | 50 | 0,50x |
| Pulse | 111 | **240** | **2,16x** |
| Grenade | 48 | 26,7 | 0,55x |
| Electric | 73 | **120** sostenido | **1,64x** |
| Flame | 48 (con zona) | 23 | 0,48x |

El DPS nominal no alcanza para describir la diferencia: `damageRadius` y `damageCone` pegan el
dano integro a cada Hostil dentro de la forma, escalando **lineal** con la cantidad, y ademas
**atravesaban los Pilares** que si frenan las balas. Electric contra tres Hostiles rendia 360.

## 2. El presupuesto

- **Unidad**: por **Hostil golpeado**, no por rafaga total. Un Arma de area puede pegar a diez
  sin romper nada, porque cada uno recibe lo que su banda permite.
- **Techo**: **120** de dano por Hostil en el escenario que el Arma gana.
- **Piso de total**: lo minimo que debe salir contra tres Hostiles. Es lo que demuestra el rol
  de las Armas de area, que por Hostil empatan con las de un solo blanco.
- **Abanico objetivo**: entre **2x y 3x** entre la mejor y la peor cifra del catalogo, en el
  mismo escenario. La banda que exige el Gate es esa, no un DPS parejo.

## 3. Los escenarios

| Id | Escenario | Como se planta |
|---|---|---|
| S1 | Un Hostil | Chaser a 4 m, sin cobertura |
| S2 | Grupo | Tres Hostiles a 4, 6 y 8 m dentro de la forma |
| S3 | Distancia | Un Hostil en el borde del alcance del Arma |
| S4 | Cobertura | Un Hostil con un Pilar entre el y el epicentro |

## 4. El catalogo propuesto

| Arma | dano | cadencia | alcance | forma | nominal | cambio |
|---|---|---|---|---|---|---|
| Plasma | 18 | 0,30 s | 16,7 m | 1 proyectil | 60 | dano 15 -> 18 |
| Pulse | 5,5 x3 | 0,14 s | 14,6 m | 3 perlas, abanico 0,087 rad | 117,9 | dano 8 -> 5,5 y cadencia 0,10 -> 0,14 |
| Electric | 3,5 | 0,07 s | 12,5 m | cono +-10 grados | 50 | dano 5 -> 3,5 y cadencia 0,05 -> 0,07 |
| Grenade | 55 | 1,20 s | 12,5 m | explosion 2,5 m, fusible 0,90 s | 45,8 | dano 40 -> 55 y cadencia 1,5 -> 1,2 |
| Flame | 18 | 0,65 s | 10,4 m | zona 2,0 m, 2,5 s, 7,2 por tick | 27,7 | dano 12 -> 18, cadencia 0,8 -> 0,65, zona 1,7 -> 2,0 m, 2,0 -> 2,5 s y tick 5 -> 7,2 |

El fusible de la Grenade pasa de 0,5 s a **0,90 s**: a 14,6 m/s el proyectil tarda 0,856 s en
recorrer los 12,5 m de alcance, asi que con el fusible viejo estallaba a 7,3 m y la tarjeta
prometia un alcance que el arma nunca alcanzaba.

## 5. Las cifras por escenario

Con el falloff de la seccion 7 y la Cobertura por objetivo:

| Arma | S1 un Hostil | S2 por Hostil | S2 total | S3 distancia |
|---|---|---|---|---|
| Plasma | 60,0 | 60,0 | 60,0 | 60,0 |
| Pulse | **117,9** | 39,3 | 117,9 | 39,3 |
| Electric | 51,3 | 43,0 | **129,0** | 24,0 |
| Grenade | 45,8 | 32,1 | 96,3 | 45,8 |
| Flame | 52,9 | 26,9 | 80,6 | 25,2 |

**Criterio**: cada Arma cobra en todas las columnas el estado que ella misma aplica, asi que
Electric lleva su Electrificado (+20%) en S1, S2 y S3, y Flame lleva su Quemadura. Sin un criterio
unico, la cifra por Hostil y el total se contradicen entre si.

Abanico en S1: **2,57x** (117,9 / 45,8). Abanico de totales: **2,15x** (129,0 / 60,0).

Para las formas radiales los tres Hostiles de S2 quedan a 0, 1,25 y 2,5 m (Granada) y a 0, 0,95 y
1,9 m (zona de fuego de 2,0 m), no a 4, 6 y 8 m: esa separacion es la del cono.

Pulse vale 117,9 solo si las tres perlas entran al mismo Hostil, y eso deja de pasar cerca de
los 9 m contra un Chaser: por eso su escenario perdido es la distancia, donde le queda la perla
central. Electric rinde 129 de total contra tres y 51,3 contra uno: su rol es el grupo y su
banda lo dice.

## 6. El reparto de roles

Cada Arma gana un escenario y pierde otro. Esa es la definicion de "igual de poderosas": no que
midan lo mismo, sino que ninguna gane siempre.

| Arma | Gana | Pierde |
|---|---|---|
| Plasma | **Distancia**: 60,0 sostenidos a 16,7 m, el unico que llega | Grupo: 60 de total contra 129 de Electric |
| Pulse | **Un Hostil cerca**: 117,9 con las tres perlas | Distancia: 39,3, y el total no crece con la cantidad |
| Electric | **Grupo**: 129 de total contra tres, sin tiempo de vuelo | Un Hostil: 51,3, la peor forma de usarlo: su dano esta atado a la cantidad |
| Grenade | **Estallido**: 55 en un golpe y 96,3 de total en 2,5 m | Sostenido: 45,8 y una recarga de 1,2 s |
| Flame | **Zona**: 80,6 de total sin apuntar, y el dano sigue solo | Distancia: 10,4 m de alcance, el mas corto; fuera de el no pega nada |

## 7. El area: falloff y Cobertura

El falloff corre desde el epicentro hasta el borde de la forma, con piso en el borde:

```
f(t) = 1 - 0,6 * smoothstep(t)      t = distancia desde el epicentro / borde de la forma
```

| t | 0 | 0,25 | 0,5 | 0,75 | 1 |
|---|---|---|---|---|---|
| f | 1,00 | 0,91 | 0,70 | 0,49 | 0,40 |

Para el cono de Electric el epicentro es el Jugador y el borde es el alcance, asi que apuntar
lejos castiga. La **Cobertura** se consulta **por objetivo**: cada Hostil pregunta si un Pilar le
tapa el epicentro, con el radio de la forma, igual que ya hacen las balas y el Tirador. Un Pilar
en el medio ya no deja pasar una explosion.

## 8. Los estados elementales

Los tres estados escalan con el Arma que los aplica. Hoy solo la zona escalaba: Quemadura
tickeaba un 4 plano y Combustion pegaba 22 plano, asi que subirle el dano al Lanzallamas no
subia su Quemadura.

| Estado | Con que escala | Valores |
|---|---|---|
| Quemadura | 30% del dano del Arma que la aplica (12% para la Termita, que pega mucho por golpe) | 3 s, un tick cada 0,5 s |
| Electrificado | No cambia | 2,5 s, +20% de dano recibido |
| Combustion | el golpe que la dispara, con piso en `ELEMENTAL.combustionDamage` | radio 2,3 m, cooldown 0,6 s, con falloff y Cobertura |
| Arco en Cadena | 55% del golpe | 6 m, 2 Hostiles, cooldown 0,45 s, con Cobertura |

## 9. Las Evoluciones dentro de su banda

El presupuesto se mide **con la Evolucion puesta**: ninguna puede sacar al Arma de los 120 por
Hostil. Las dos de Pulse se pasaban y ahora se pagan con cadencia.

| Evolucion | Cambio respecto de hoy | Por Hostil |
|---|---|---|
| Lanza de Fase (plasma) | igual | 84,0 |
| Nucleo Inestable (plasma) | igual | 51,0 |
| Rebote Tactico (pulse) | dano +20% -> +5%, cadencia x1,15 | 107,6 |
| Enjambre (pulse) | cadencia x0,7 -> x0,85, dano x0,9 -> x0,75 | 104,0 |
| Racimo (grenade) | igual | 45,8 con mas cobertura |
| Termita (grenade) | sin cambio: su Quemadura sigue sin conectarse (ver 13) | 45,8 con mas area |
| Tormenta (electric) | igual | 68,6 |
| Sobrecarga (electric) | igual | 75,2 |
| Horno (flame) | igual | 74,0 sostenido |
| Ceniza (flame) | igual | 50,2 |

Las dos de Electric cobran tambien su Electrificado, y Tormenta sube mas de lo que parece porque su
+35% de alcance aleja el borde del cono y el falloff pega mas alto sobre el mismo Hostil.

## 10. Cadencia

- El disparo deja de perderse a **uno por frame**: un **carrito de deficit** acumula el sobrante
  y el Arma recupera el tiempo perdido. Sin esto, los dos primeros rangos de Servos de Cadencia
  no le hacian nada a Electric y Sobrecarga no ganaba nada.
- **Un solo piso**, aplicado al final sobre el cooldown ya multiplicado por build, meta y
  Overdrive: **0,3 x** el cooldown del catalogo. Hoy el piso solo cubria el build, asi que meta
  y Overdrive lo esquivaban y el minimo real era 0,117x.
- Cooldown minimo por Arma: Plasma 0,090 s - Pulse 0,042 s - Electric 0,021 s - Grenade 0,360 s
  - Flame 0,195 s.

## 11. Donde toca el codigo

| Archivo | Cambio |
|---|---|
| `src/core/Constants.ts` | catalogo, fusible, zona, bandas, porcentajes de estado |
| `src/game/Game.ts` | falloff en `damageCone` y `damageRadius`, Cobertura por objetivo, Combustion y Arco que escalan |
| `src/systems/Bullets.ts` | la zona nace tambien al impactar a un Hostil |
| `src/systems/Effects.ts` | una sola zona viva por posicion |
| `src/weapons/Weapon.ts` | carrito de deficit |
| `src/core/RunBuild.ts` | piso unico aplicado al final |
| `src/weapons/dps.ts` | metrica por escenario, no un solo numero |
| `src/ui/MenuOverlay.ts`, `src/ui/i18n.ts` | rol y cifra del escenario; una sola fuente de texto |
| `test-core-loop.spec.ts`, `test-parity.spec.ts` | ventanas que clavan `plasma.damage` en 15, y casos nuevos de banda |

## 12. Consecuencias que no son numeros

1. **La Oleada se vuelve mas exigente contra grupos.** Electric pasa de 360 de total a 129, y el
   area ahora respeta Pilares. El dano de un solo blanco sube en Plasma, Grenade y Flame. Si la
   Oleada queda castigadora, la perilla es `WAVES.hpGrowth` y el goteo, no el catalogo.
2. **Dos casos del Gate dejan de valer.** `test-core-loop.spec.ts:730-731` exige 17-19 con
   Electrificado y `:901-902` exige 19,5-21 con Hot-Swap: con Plasma en 18 pasan a 21,6 y 24,3.
   `test-parity.spec.ts:301` sigue bien (18 x 1,643 = 29,6 > 20).
3. **La tarjeta de la Armeria miente si no cambia.** Hoy normaliza el DPS contra el maximo y
   publica el desbalance: Pulse marcaba 100% y Flame 6%. Pasa a mostrar el rol y la cifra de su
   escenario ganador.
4. **El texto tiene que salir de un solo lugar.** Los blurbs estan duplicados en `Constants.ts`
   (`:99`, `:112`, `:126`, `:138`, `:153`) y en `ui/i18n.ts` (es y en); el Menu lee solo los de
   `i18n` y `MenuOverlay` guarda nada mas que el mapa Arma -> clave, asi que los de `Constants` ya
   son texto muerto. Con una sola fuente, un retune que cambie el rol toca un archivo.
5. **El comentario de cabecera del catalogo miente.** `Constants.ts:8` dice que el original pega
   8-40 por disparo; el catalogo de hoy va de 5 a 40 y el del original, de 4 a 58
   (`docs/reference-original.md:94-98`).

## 13. Lo que queda sin decidir

Nada del modelo: las veintisiete decisiones estan cerradas y su porque en el ADR 0022.

Queda jugar la Oleada nueva para ajustar lo que solo el Feel puede decir: el valor exacto del
techo dentro de la banda de 2x a 3x, y si el escalado de la Oleada necesita una mano.

Hallazgo aparte, sin tocar: la evolucion **Termita** anuncia desde el ADR 0016 que su explosion
deja Quemadura, y el codigo nunca la conecto: la ruta del estallido pasa `element` en `undefined`.
No entra en este cambio porque conectarla sacaria a la Granada de los **Detonadores**, que es una
decision de sinergia, no de balance.
