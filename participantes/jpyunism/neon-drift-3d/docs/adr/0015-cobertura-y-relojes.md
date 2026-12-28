# La cobertura son los Pilares, y se resuelve sin el motor de fisica

Los **Pilares** del Port eran decoracion: frenaban cuerpos pero ninguna bala. El codigo lo justificaba con una premisa falsa —que en el original las balas tampoco chocaban con ellos— que dejo de ser cierta cuando el original sumo el rebote en pilares. En un juego de arena con cobertura, poder disparar a traves de una pared es una regla rota, no una simplificacion.

Se decidio que **la bala muere contra el Pilar, para los dos bandos**, y que el Rebote sera una propiedad del proyectil, no el comportamiento base. La cobertura no elige bando: si el Jugador se cubre, el Tirador tampoco le pega.

## Considered Options

- **Colliders estaticos de Rapier en cada Pilar.** Reusa el motor, pero mete dos sistemas de colision en el mismo juego y cuesta un collider por pilar para una pregunta que es puro plano XZ.
- **Test de segmento contra los rectangulos que ya existen (elegido).** `PillarField` ya guarda AABB y el barrido de balas ya lleva un filtro; cortar el tramo antes del barrido es una operacion de geometria, no de fisica.
- **AABB ahora y Rapier si hace falta.** Agrega una decision pendiente sin un caso que la pida.

## Consecuencias

La geometria vive en `systems/LineOfSight.ts` y la comparten tres consumidores: el frenado de las balas del Jugador, el de los disparos enemigos y la **Linea de Vision** del Tirador. Un solo lugar que arreglar si el cruce esta mal.

La Linea de Vision se consulta con el **radio del proyectil**, no con un rayo fino: si la bala no pasa, no hay linea. Sin eso, el Tirador dispara a un Pilar que roza y la cobertura parece fallar al azar.

El tramo se recorta al punto de impacto antes del barrido, asi que la granada estalla en la cara del Pilar y no adentro, y detras de la cobertura no hay nada que golpear.

## Los relojes de las Mejoras

En la misma tanda se conecto `LevelUp.update(dt)`, que existia y nadie llamaba: ocho de las nueve **Mejoras de Nivel** tienen reloj de 15 a 30 s y duraban la **Run** entera, con lo que la curva de dificultad era ficticia. El HUD muestra cada una con una barra que se agota, porque una Mejora que se apaga sin aviso se lee como que el arma fallo.
