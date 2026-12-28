# La brecha con el original se cierra por mecanicas, no por numeros

El original 2D recibio dos PRs de jugabilidad (#85 pulido, #87 Drift Dash, sinergias elementales, botin y oleadas infinitas) y el Port 3D quedo en paridad con el Neon Drift anterior. Este ADR fija **que** de esa brecha se porta y **como**, porque el Port ya se habia divorciado a proposito del tuning del original ([ADR 0003](./0003-escala-metrica-y-tuning-reescrito.md)).

La regla: se porta el **comportamiento** que el jugador percibe, y los numeros se reescriben en metros y contra la vida que ya tiene este Port. Copiar los valores del 2D romperia la escala metrica y el balance que se ajusto jugando en 3D; no copiar las mecanicas dejaria al Port como una version vieja del juego.

## Considered Options

- **Clonar tambien los numeros.** Descartado: la escala del original es en pixeles sobre 1280x960 y sus HP suponen un dano por arma distinto. Un clon de numeros obliga a re-tunear todo igual, pero desde una base que no se penso para esto.
- **Portar solo lo que se nota.** Descartado: lo que no se nota tambien importa cuando compone (el escalado por Oleada, la cadencia), y dejarlo afuera crea dos juegos que se parecen en la superficie.
- **Mecanicas si, numeros propios (elegido).** Se replica la sensacion y cada cifra se decide en `Constants.ts` contra la escala de este Port.

## Consecuencias

La paridad se verifica por **mecanica observable**, no comparando constantes: un caso de gate que demuestra que la cobertura existe vale mas que una tabla de numeros iguales.

Queda **fuera** de la paridad el sistema de tres temas visuales del original (Synthwave, Neon Noir, Comic Juice): es arte procedural 2D con tipografias y sprites propios, y en 3D seria otro sistema entero, no una traduccion. El screen shake **no** se porto, al contrario de lo que decia este ADR: la auditoria de [brecha-con-el-original.md](../brecha-con-el-original.md) lo cuenta entre lo que falta.

La brecha se cierra por tandas: arreglos y cobertura (este ADR y el [0015](./0015-cobertura-y-relojes.md)), sinergias elementales, recompensa, variedad de amenaza, progresion y game feel.
