# Las Mejoras de Nivel vuelven a ser permanentes y con rangos

Las nueve Mejoras de Nivel del **Port** son temporizadas de 15 a 30 s, que es la forma que **Neon Drift** tenía antes de su PR #87. El original las reemplazó por doce **Mejoras Permanentes** de uno a tres rangos porque el build que se compone entre **Oleadas** es la profundidad del juego, y una **Mejora temporizada** no compone: vence. Decidimos portar las doce, con los números reescritos contra la escala de este **Port** y no copiados, y que los efectos cortos sobrevivan como **Cápsulas Overdrive**.

## Considered Options

- **Mantener las temporizadas.** Es lo que hay y funciona: el reloj hace que cada Mejora se note en el momento. Descartado porque es la versión vieja del sistema, y dejar al **Port** sin la capa de build del original es una brecha estructural, no de números ([brecha-con-el-original.md](../brecha-con-el-original.md)).
- **Permanentes encima de las temporizadas.** Descartado: dos sistemas de build compitiendo por las mismas tres cartas, y el **Jugador** sin saber si está construyendo o esperando.
- **Reciclar las nueve temporizadas como Cápsulas.** Descartado como norma: la mayoría son multiplicadores planos que se pisarían con las permanentes. Sobrevive el efecto explosivo corto, que es justo lo que una **Cápsula Overdrive** ya hace.

## Consequences

- El **HUD** deja de mostrar reloj en las fichas de **Mejora** y pasa a mostrar rangos; `RunSnapshot.buffs` cambia de forma y con eso el dato que lee el **Gate**.
- El rebote y la perforación se vuelven portables como contadores: sin rangos no hay quién los suba, y hoy los dos son booleanos.
- La parte de **Mejora temporizada** del [ADR 0018](./0018-bucle-de-recompensa.md) queda superada por este. El 0018 no se borra porque también registra la **Racha**, el **Botín de Arena** y el **Hot-Swap**, pero su recompensa por nivel ya no describe el juego.
- Nada de esto entra al **Gate** sin un caso nuevo: la paridad se verifica por mecánica observable, no comparando constantes ([ADR 0014](./0014-brecha-con-el-original.md)).