# La amenaza se anuncia y se distingue: Elites, Hordas y telegrafo

Las Oleadas del Port subian numeros pero no sorprendian: el jugador no podia decir en que se diferenciaba el minuto tres del minuto ocho, y los Hostiles aparecian de golpe encima suyo. Con las sinergias elementales y la cobertura ya puestas, la pieza que faltaba era **leer la amenaza antes de que llegue**.

Tres cambios, una misma idea: que el asalto se pueda anticipar.

## Telégrafo de aparicion

Cada aparicion de la Oleada se anuncia con un anillo que crece en el punto exacto donde va a entrar el Hostil, medio segundo antes (`WAVES.spawnTelegraph`). El orden importa: el aviso se planta en el punto **definitivo**, no en uno provisorio, asi que el anillo no miente.

El Hostil todavia no existe cuando el anillo aparece, y eso es una decision de juego, no de rendimiento: un spawn pendiente no puede golpear al Jugador. Para lograrlo la Oleada no crea Enemigos, encola `PendingSpawn` y `Game` los cierra cuando llega la hora.

## Hordas con perfil

Cada Horda rota entre tres perfiles (Enjambre, Fuego Cruzado, Escolta) con reparto de arquetipos y tanques propios. Antes todas eran la misma formula con distinto numero: ahora el jugador aprende que una Horda de Tiradores pide cobertura y una de Perseguidores pide moverse, y el HUD lo dice en una linea mientras dura.

El perfil rota por indice y no por azar, para que nunca salgan dos iguales seguidas y el ciclo se aprenda.

## Elites

Desde la tercera Oleada, la Horda encabeza con una **Elite**: 2,4x de vida, 1,3x de dano, 1,22x de tamano y un anillo ambar en el piso, que es el unico color calido del campo.

La variante cambia como se juega contra ella: `swift` se mueve un 35% mas, `burst` dispara un abanico de tres y `armored` recibe un 25% menos mientras esta por encima de la mitad de su vida. La asignacion es una sola por Hostil y no se acumula.

La Elite **no cambia de radio fisico**: recrear el collider a mitad de vuelo seria un bug esperando suceder, asi que el tamano es visual y el anillo es lo que la hace legible.

## Consecuencias

El pico de dificultad de una Run deja de ser un numero: es una Elite concreta con una variante concreta, que hay que reconocer y responder. El coste es que una Oleada ahora tarda medio segundo mas en entrar, y ese medio segundo es exactamente el que necesita el jugador para girar la nave.
