# VIBES — Balance por presupuesto, Reticula legible y un Iman que no mueve

Cambio de jugabilidad sobre el **Port**. Las decisiones están en los ADR
[0022](docs/adr/0022-balance-de-armas-por-presupuesto.md) y
[0023](docs/adr/0023-aiman-marca-no-mueve.md), y la tabla aprobada en
[balance-de-armas.md](docs/balance-de-armas.md).

## Qué cambió

- **Las cinco Armas se balancean por presupuesto, no por DPS.** Cada una gana un escenario y
  pierde otro: Plasma la distancia, Pulse el Hostil cerca, Electric el grupo, Grenade el
  estallido, Flame la zona sostenida. Techo de 120 por Hostil en el escenario que gana, abanico
  del catálogo entre **2,57x** por Hostil y **2,15x** en totales; antes era 10,4x.
- **El daño de área ya no es un interruptor.** `damageCone` y `damageRadius` aplican `areaFalloff`
  del epicentro (100%) al borde (40%) y preguntan **Cobertura por objetivo**: un Pilar corta el
  rayo y la explosión igual que corta una bala. Antes el área escalaba lineal con la cantidad de
  Hostiles y atravesaba paredes.
- **Una sola zona de fuego por posición**, y nace también al impactar a un Hostil. Apiladas,
  sostener el chorro multiplicaba el daño de área y ninguna métrica lo podía medir.
- **La cadencia del catálogo es la que ocurre.** Un carrito de déficit recupera el frame perdido
  (Electric disparaba cada 5 frames por la cuantización, no cada 4,2) y el piso de cadencia se
  aplica al final sobre build, meta y Overdrive, que antes lo esquivaban.
- **Los estados elementales escalan con el Arma**: la Quemadura lleva su tick en el estado y la
  Combustión pega el golpe que la dispara. Antes eran un 4 y un 22 planos.
- **Las Evoluciones no salen de la banda.** Las dos de Pulse se pasaban (141,5 y 151,6 por Hostil)
  y ahora se pagan con cadencia y con menos daño.
- **La Armería publica Poder**, no un DPS crudo: el total del escenario que el Arma gana. Antes
  la tarjeta le decía al jugador que Pulse valía 100% y Flame 6%.
- **La Reticula se ve siempre.** Se dibuja por encima de todo (`depthTest: false`), con respaldo
  oscuro debajo, halo, cuatro marcas de eje y radio 0,8 m. Antes vivía a ras del piso y el propio
  Hostil enganchado la tapaba.
- **El Iman marca y no mueve.** El apuntado es siempre el del puntero: la Reticula no salta al
  Enemigo más cercano, no se encoge y solo cambia a ámbar. El **Auto-fire** pasa a exigir que el
  tiro entre en la silueta, así que dispara menos y no gasta disparos al vacío. El ajuste
  «Asistencia de apuntado» desapareció: su única tarea era mover el punto.

## Qué quedó frágil

- **El techo del arsenal no se jugó.** Los números cumplen la banda en la métrica, pero que la
  Oleada no quede castigadora es una pregunta abierta: la perilla es `WAVES.hpGrowth` y el goteo,
  no el catálogo.
- **`weapons/dps.ts` replica el modelo de `Game`.** Los tres escenarios (un Hostil a 4 m, grupo a
  4/6/8 m, borde del alcance) están escritos dos veces, en la métrica y en el combate. Si un día
  cambia la forma del área, la banda del Gate sigue diciendo que todo está bien.
- **El cono de Electric paga falloff por distancia al Jugador.** Es la decisión (apuntar lejos
  castiga), pero con la Evolución Tormenta el borde se corre y el mismo Hostil recibe más: el
  +35% de alcance vale más que su número de daño.
- **La Termita sigue sin conectar su Quemadura.** Anuncia el estado desde el ADR 0016 y la ruta
  del estallido pasa `element` en `undefined`. Conectarla sacaría a la Granada de los Detonadores.
- **La Reticula se ve a través de los Pilares.** Es el precio de dibujarla sin prueba de
  profundidad; para una mira se leyó como lo correcto, pero no está probado en partida larga.
- **El caso del Chaser del gate quedó al límite.** Tarda 41 s contra un presupuesto de 45; con dos
  workers y la máquina cargada se cae por reloj, no por lógica.

## Qué no alcancé

- **Jugar la Oleada nueva** y ajustar el techo dentro de la banda de 2x a 3x, que es lo único que
  el Feel puede decidir.
- **Termita**, que necesita su propia decisión de sinergia.
- **Sacar los blurbs muertos de `Constants.ts`**: el Menú lee `ui/i18n.ts` y quedaron duplicados
  sin uso.
- **Un caso del gate para el falloff del área.** Hoy la métrica es pura y el Gate la corre, pero
  ningún caso dispara contra un Pilar para exigir que el área no lo atraviese.
