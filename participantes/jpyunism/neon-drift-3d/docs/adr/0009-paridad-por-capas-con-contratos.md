# Paridad construida por capas con contratos fijos

La **Paridad** no se escribió de una sola pasada: primero se cerró `src/core/Constants.ts` con todo el tuning y `Game.ts` con las firmas que iba a consumir, y recién entonces se repartió el trabajo en tres frentes disjuntos —**Enemigos**, **Armas** y **Progresión con interfaz**— que no se tocan entre sí ni se importan entre sí. Sorprende porque tres personas escribiendo a la vez en el mismo proyecto suele terminar en conflictos; acá el precio fue otro: cada frente tuvo que aceptar firmas decididas antes de ver su código.

## Considered Options

- **Una sola pasada secuencial.** Descartado: el trabajo se encadena y cada capa espera a la anterior para compilar.
- **Repartir por archivos sin contratos previos.** Descartado: los sistemas se llaman entre sí y las firmas inventadas por cada frente no habrían encajado en `Game.ts`.
- **Contratos primero, frentes disjuntos después.** Elegido: `Game.ts` compiló contra firmas que todavía no existían, y los tres frentes se integraron con `npx tsc --noEmit` en un solo paso.

## Consequences

- `Game` es el único punto de integración: los sistemas reciben lo que necesitan por parámetro (o por un `sink` inyectado) y no se conocen entre sí. `Weapon` no importa `Arsenal`; `Bullets` no importa `Game`.
- La base de los **Enemigos** vive en `src/entities/EnemyBase.ts` y `Enemy.ts` la reexporta: si `Enemy.ts` declarara la base e importara los arquetipos, `Chaser extends Enemy` caería en `TDZ` por el ciclo de módulos.
- Todo comportamiento jugable nuevo necesita su caso en el **Gate**; los tres frentes dejaron sus verificaciones propias, pero el caso de repo lo escribe quien integra.
