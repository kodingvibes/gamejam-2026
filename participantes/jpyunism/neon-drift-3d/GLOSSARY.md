# Neon Drift 3D

Juego de arena espacial en 3D que continúa **Neon Drift**, el juego 2D de la jam. Este glosario fija el lenguaje del juego y de su linaje; no describe cómo está implementado.

## El juego y su linaje

**Neon Drift**:
Videojuego 2D de arena espacial y supervivencia por oleadas, escrito para la game jam y alojado en `participantes/jpyunism`. Es el entregable histórico y la referencia de diseño del **Port**.
_Avoid_: el juego viejo, la versión 2D, el original

**Port**:
La versión 3D de **Neon Drift**, que vive en la carpeta hermana `neon-drift-3d` y lo continúa sin reemplazarlo. Replica sus sistemas: tres **Enemigos**, cinco **Armas**, **Power-ups**, **Tienda** y **Meta-progresión**.
_Avoid_: remake, clon, versión nueva, Neon Drift 2

**Core loop**:
El ciclo mínimo que hace jugable al **Port**: el **Jugador** dispara, un **Chaser** muere, la **Experiencia** abre el **Level-up**, la **Oleada** avanza, el **Jugador** muere y el **Run** reinicia. Es la primera rebanada que se construyó; los demás sistemas se apoyan en ella.
_Avoid_: gameplay básico, MVP, loop principal

**Paridad**:
El grado en que el **Port** reproduce los sistemas de **Neon Drift**, no sus números ni sus píxeles. La paridad por mecánica está cerrada; el inventario y sus evidencias viven en `docs/brecha-con-el-original.md`.
_Avoid_: feature complete, igualdad, 1:1

**Brecha**:
La distancia entre **Neon Drift** y el **Port** medida por mecánica que el jugador percibe, con evidencia en las dos bases de código. Lo que un ADR descartó a propósito no es **Brecha**; el inventario vivo está en `docs/brecha-con-el-original.md`.
_Avoid_: deuda técnica, paridad pendiente, backlog

## Controles

**Controles**:
La forma de darle intención al **Jugador**: teclado y mouse en escritorio, **Táctil** en teléfono. Las dos vías escriben en el mismo sitio, así que un **Run** se juega igual con dedo o con WASD.
_Avoid_: input, mandos, esquema de control

**Táctil**:
La capa de sticks y botones que aparece sobre el **Run** cuando el dispositivo tiene dedo: **Stick** de marcha a la izquierda, **Stick** de **Apuntado** a la derecha, **FIRE**, **Esquiva**, **Botón de Arma** y **Pausa**. Un **Run** se juega igual de bien en horizontal y en vertical.
_Avoid_: controles móviles, joystick virtual, mobile

**Botón de Arma**:
El único control del cambio de **Arma** en **Táctil**: un botón redondo junto a **FIRE**, con el arte del **Arma** que entra y el anillo del **Hot-Swap**. Responde al apoyar el dedo, no al soltarlo, porque el pulgar izquierdo ya está ocupado moviendo.
_Avoid_: botón de cambio, swap, alternar arma

**Stick**:
Círculo que toma el dedo donde apoya y mide el arrastre desde ahí, sin base fija en la pantalla; devuelve una dirección normalizada y se suelta al levantar el dedo.
_Avoid_: joystick, pad, cruceta

**Apuntado**:
La dirección hacia donde mira el **Jugador**. En escritorio la fija el puntero; en **Táctil** la fija el **Stick** derecho y **sobrevive** al dedo hasta el siguiente arrastre.
_Avoid_: aim, mira, dirección de tiro

## Dentro de una partida

**Run**:
Una partida completa, desde que el **Jugador** aparece en la **Arena** hasta su muerte.
_Avoid_: partida, sesión, intento, game

**Arena**:
El espacio cerrado de 64×48 donde transcurre un **Run**; el **Port** cuadruplica el área del original y la puebla de **Pilares**.
_Avoid_: mapa, escenario, nivel

**Pilar**:
Obstáculo sólido y cuadrado de la **Arena** que bloquea el paso del **Jugador** y de los **Enemigos**, y detiene los **Proyectiles** de los dos bandos: es **Cobertura**. Deja una zona segura en el centro.
_Avoid_: columna, obstáculo, roca, muro

**Cámara**:
La vista ortográfica cenital que sigue al **Jugador** y se detiene en los bordes de la **Arena**. Su encuadre conserva el **Radio visible** en las dos orientaciones.
_Avoid_: vista, viewport, zoom

**Radio visible**:
La distancia alrededor del **Jugador** que la **Cámara** garantiza ver en cualquier dirección. Es el mismo en horizontal y en vertical, así que girar el teléfono no cambia cuánto aviso hay de lo que llega.
_Avoid_: campo de visión, rango de cámara, distancia

**Jugador**:
La nave que controla la persona y la única fuente de daño hacia los **Enemigos**.
_Avoid_: avatar, héroe, player

**Escudo**:
Reserva de daño del **Jugador** que se consume antes que la vida, se recarga sola tras unos segundos sin recibir golpes y se repone con la **Mejora** y con algún **Power-up**.
_Avoid_: armadura, barrera, HP extra

**Enemigo**:
Cualquiera de los tres arquetipos que entran a la **Arena**: **Chaser**, **Shooter** y **Tank**. Todos persiguen o presionan al **Jugador**, hacen daño por contacto y escalan con la **Oleada**.
_Avoid_: mob, monstruo, NPC, bicho

**Chaser**:
**Enemigo** veloz y frágil que persigue al **Jugador** en línea recta y se detiene al tocarlo.
_Avoid_: perseguidor, enemigo básico, mob

**Shooter**:
**Enemigo** que mantiene una distancia de tiro, orbita al **Jugador** y le dispara **Proyectiles**.
_Avoid_: tirador, francotirador, ranged

**Tank**:
**Enemigo** lento, enorme y muy resistente que hace el mayor daño por contacto.
_Avoid_: tanque blindado, bruto, gordo

**Oleada**:
El pulso de presión de un **Run**: un goteo continuo de **Enemigos** más una horda periódica que sube el número y la fuerza. El contador de **Oleada** avanza con cada horda.
_Avoid_: wave, ronda, tanda, nivel

**Arma**:
Dispositivo del **Jugador** que fija cadencia, daño, alcance y forma del ataque. Hay cinco: Plasma, Pulse, Grenade, Electric y Flame.
_Avoid_: pistola, gun, weapon class

**Loadout**:
El par de **Armas** que el **Jugador** lleva en un **Run**; se elige en el **Menú** y se alterna con una tecla, cada una con su propia recarga.
_Avoid_: inventario, equipamiento, set

**Proyectil**:
Lo que viaja por la **Arena** tras un disparo, del **Jugador** o del **Shooter**. Se resuelve por barrido: cuenta cualquier punto de la silueta del **Enemigo**.
_Avoid_: bala, misil, disparo

**Experiencia**:
El contador que abre un **Level-up** cada cierto número de bajas.
_Avoid_: XP, puntos, progreso

**Level-up**:
La pausa del **Run** en la que el **Jugador** elige uno de tres **Power-ups**.
_Avoid_: subida de nivel, upgrade, mejora temporal

**Power-up**:
Mejora elegida en un **Level-up**; puede durar un tiempo, ser permanente dentro del **Run** o cambiar una regla del combate.
_Avoid_: buff, ítem, bonus

**Botín**:
Lo que deja un **Enemigo** al morir: unas **Monedas** y, a veces, curación.
_Avoid_: drop, loot, recompensa

**Monedas**:
La moneda del **Run**, que entra a la **Meta-progresión** cuando el **Run** termina.
_Avoid_: oro, dinero, coins

**HUD**:
La capa de información de un **Run**: vida, **Escudo**, **Monedas**, **Oleada**, bajas, **Experiencia** y los dos slots de **Arma**.
_Avoid_: interfaz, UI, overlay

**HUD compacto**:
El armado del **HUD** que se usa en **Táctil**: una columna fina con la vida, el **Escudo**, los contadores y el nivel, y las dos ranuras como iconos de lectura. Deja libres las esquinas de abajo, que son de los pulgares.
_Avoid_: HUD móvil, HUD chico, HUD responsive

**Feel**:
La cualidad de un **Run** que la persona percibe como peso, respuesta y feedback, y que se valida jugando, no midiendo.
_Avoid_: juice, game feel, sensación

**Audio**:
La música de **Neon Drift** que suena durante un **Run** más los efectos que genera el **Port**. La música se apaga y se regula por su cuenta, aparte del silencio general: las dos preferencias sobreviven al **Run**.
_Avoid_: sonido, sfx, soundtrack

## Alrededor de la partida

**Menú**:
La pantalla de entrada donde se elige el **Loadout** en la **Armería** y se arranca un **Run**.
_Avoid_: pantalla de inicio, lobby, title screen

**Pausa**:
El estado en que el **Run** se congela y se puede reanudar, volver al **Menú** o abrir los ajustes.
_Avoid_: stop, freeze, break

**Game Over**:
La pantalla que cierra un **Run** con su resumen y las salidas al **Menú**, a la **Tienda** o a otro **Run**.
_Avoid_: fin, derrota, muerte

**Pantalla**:
Cada una de las capas de interfaz que dominan la escena: **Menú**, **Run**, **Pausa**, **Level-up**, **Game Over** y **Tienda**. Solo una está activa a la vez.
_Avoid_: escena, vista, escena de Phaser

**Tienda**:
La pantalla, entre **Runs**, donde se gastan **Monedas** en **Mejoras** permanentes.
_Avoid_: store, mercado, bazar

**Mejora**:
Compra permanente de la **Tienda** sobre daño, velocidad, **Escudo**, recarga del **Escudo** o cadencia. Cada una tiene niveles y su precio se duplica por nivel.
_Avoid_: upgrade permanente, perk, talento

**Meta-progresión**:
El avance que sobrevive a un **Run**: las **Monedas** guardadas y las **Mejoras** compradas. No cambia el **Core loop**, lo modula.
_Avoid_: progresión, upgrades, save

**Gate**:
El conjunto de casos de Playwright que debe pasar para dar por bueno un cambio. Es la definición operativa de "funciona".
_Avoid_: tests, CI, suite
## Arte y presentación

**Modelo**:

El GLB que dibuja un actor —nave del **Jugador** o de un **Enemigo**— normalizado a la escala métrica y con la proa hacia +Z. Sale del Kenney Space Kit (CC0) y vive en `public/models/kenney/`.
_Avoid_: mesh, sprite, prefab

**Prop de Arma**:

La pieza 3D que representa un **Arma** fuera del combate: gira sobre su **Pedestal** y es la que se captura para el **HUD**. Cañón hacia +X, origen en el centro y un metro de largo.
_Avoid_: modelo de arma, arma 3D, mesh

**Captura**:

El PNG de un **Prop de Arma** que el **HUD** y las cartas del **Level-up** muestran en lugar de un contexto 3D por ranura. Se produce junto al GLB, desde el mismo `.blend`, para que su silueta no pueda divergir de la del **Pedestal**.
_Avoid_: ícono, sprite, thumbnail

**Contrato de material**:

Los cuatro roles que el juego reconoce por el nombre del material de un modelo: chapa, trim, pieza oscura y acento emisivo. Un material que no cae en ninguno se dibuja como chapa, así que el contrato se valida al exportar y no al mirar.
_Avoid_: slots, paleta, UV set

**Acento de facción**:

La franja emisiva que distingue a cada bando en cámara cenital: cian el **Jugador**, magenta el **Chaser**, ámbar el **Shooter**, violeta el **Tank**. Se copia por instancia para que el flash de un golpe no encienda a los demás.
_Avoid_: color de equipo, glow, tinte

**Capa de render**:

Lo que pasa después de la escena: IBL del HDRI, sombras, tone mapping ACES y bloom. Sin GPU se apaga sola y el juego dibuja directo, más feo pero jugable.
_Avoid_: post-proceso, pipeline, efectos
## Controles y ensenanza

**Reticula**:

El anillo con marcas de eje dibujado sobre el piso en el punto de apuntado. Cambia a ámbar cuando el **Iman** marca un **Enemigo** a tiro, sin moverse ni encogerse, y se dibuja **por encima** de él: el **Hostil** al que apunta no puede taparla.
_Avoid_: crosshair, cursor, mira

**Iman**:

La marca de objetivo a tiro: si un **Enemigo** cae dentro de la forma del **Arma**, la **Reticula** pasa a ámbar y el **Auto-fire** dispara solo. **No** mueve el apuntado: el punto es del **Jugador**, y pegarle al enemigo más cercano le corría la mira bajo el dedo.
_Avoid_: auto-aim, lock-on, aim assist, imán de apuntado

**Auto-fire**:

El disparo que sale sin apretar nada cuando hay un **Enemigo** a tiro. El click sigue forzando un disparo al vacio. Se apaga en Ajustes.
_Avoid_: disparo automatico, trigger

**Esquiva**:

El impulso corto de **Espacio**: va en la direccion de la marcha, retrocede respecto del apuntado si el **Jugador** esta quieto y da 0.25 s de invulnerabilidad con cooldown. Nunca hace dano.
_Avoid_: dash, dodge, roll

**Amenaza**:

Un **Enemigo** fuera de cuadro. La camara muestra un tercio de la **Arena**, asi que el borde anuncia por donde viene cada una.
_Avoid_: indicador, off-screen marker

**Objetivo**:

Una de las tres misiones de la primera **Run** —moverse, matar tres, cambiar de **Arma**— que se tilda sola y no bloquea el bucle. No es una **Pantalla**.
_Avoid_: tutorial, mision, quest
**Cobertura:**

La proteccion que da un **Pilar**: la bala muere contra el, para el **Jugador** y para los **Enemigos**. Sin esto el **Pilar** es decoracion y el Tirador pega a traves de la pared.
_Avoid_: refugio, escudo de escenario, cover

**Linea de Vision:**

La trayectoria libre de **Pilares** entre un Tirador y el **Jugador**. Sin ella el Tirador no dispara: rodea buscando angulo. Se consulta con el radio del proyectil, no con un rayo fino.
_Avoid_: visibilidad, aggro, rango visual

**Mejora Permanente:**

La carta que se elige en un **Level-up**: dura el resto del **Run**, se acumula por rangos y cada una tiene un tope. El **HUD** la muestra como rango, no como reloj; lo que se agota son las **Cápsulas Overdrive**.
_Avoid_: buff, mejora temporal, perk, talento

**Empuje:**

Lo que un golpe desplaza a un **Hostil**, en metros y hacia donde iba el **Proyectil**. Decae solo, y el **Tank** lo resiste: es lo que separa sentirlo pesado de sentirlo inmune.
_Avoid_: knockback, retroceso, empujon
**Quemadura:**

Estado que deja el **Lanzallamas** —su proyectil y su zona de fuego—: 3 s de dano por tick cada medio segundo. Deja al **Hostil** preparado para la **Combustion**.
_Avoid_: ignicion, fuego activo, sangrado

**Electrificado:**

Estado que deja el arma **Eléctrico**: 2,5 s en los que todo el dano que recibe el **Hostil** sube un 20%. Habilita el **Arco en Cadena**.
_Avoid_: shockeado, paralizado, electrocutado

**Combustion:**

Detonacion en area (2,3 m) que dispara un **detonador** —Plasma, Pulse o Granada— al pegarle a un **Hostil** con **Quemadura**. Tiene cooldown propio.
_Avoid_: explosion ignea, sobrecarga termica

**Arco en Cadena:**

Descarga que salta desde un **Hostil** **Electrificado** hacia los dos mas cercanos dentro de 6 m, con el 55% del dano del golpe. Se ve como un rayo.
_Avoid_: rayo rebotante, chispa

**Detonador:**

Un **Arma** que no deja estado y cobra el que ya tiene el **Hostil**: Plasma, Pulse y Granada.
_Avoid_: arma cinetica, arma secundaria
**Elite:**

Variante superior de un **Hostil** que encabeza cada **Horda** desde la tercera **Oleada**: 3,2x de vida, 1,7x de daño, más grande y con un anillo ámbar en el piso. Su variante —veloz, ráfaga o blindada— cambia cómo se juega contra ella.
_Avoid_: mini-jefe, campeón, jefe

**Horda:**

El asalto periódico de la **Oleada**, con un perfil propio por ciclo: Enjambre (casi todos Perseguidores), Fuego Cruzado (Tiradores) o Escolta (con Tanque). El HUD lo anuncia mientras dura.
_Avoid_: emboscada, enjambre, boss wave

**Telégrafo:**

El anillo que crece en el punto exacto donde va a entrar un **Hostil**, medio segundo antes. Mientras se ve, el enemigo todavía no existe: un aviso pendiente no puede golpear.
_Avoid_: aviso, indicador, alerta
**Racha:**

Cadena de bajas con ventana de 4 s que multiplica los Creditos recogidos (×1 a ×3 según el escalón). Se pierde entera si el daño llega a la **Vida** y baja un solo escalón si lo absorbe el **Escudo**.
_Avoid_: combo, cadena de bajas, multiplicador de score

**Esquive al Límite:**

Rozar un **Hostil** durante la **Esquiva**: devuelve parte del cooldown, da 6 de **Escudo** y estira la ventana de la **Racha**. Se cobra una sola vez por Esquiva.
_Avoid_: parry, perfect dodge, graze

**Hot-Swap:**

El relevo de **Arma**: el primer disparo después de cambiar pega un 35% más. Tiene su propia espera, así que no se puede abusar del cambio.
_Avoid_: quick-switch, recarga rápida

**Botín de Arena:**

Objeto físico que cae donde muere un **Hostil** —**Créditos**, **Célula de Reparación** o **Cápsula Overdrive**—, se atrae desde 3,75 m y se recoge al pisarlo. Los **Créditos** se multiplican por la **Racha** al recogerse.
_Avoid_: loot automático, drop invisible

**Célula de Reparación:**

Pieza del **Botín de Arena** que devuelve 15 de **Vida**, más probable cuando el **Jugador** está por debajo de la mitad.
_Avoid_: poción, botiquín, corazón

**Cápsula Overdrive:**

Pieza rara del **Botín de Arena** (garantizada en **Élites**) con uno de cuatro efectos: Hipercadencia, Triple Abanico, Escudo Aegis o Pulso Imán. Las tres primeras duran 15 s; el Pulso Imán arrastra todo el **Botín** al instante.
_Avoid_: power-up de nivel, buff permanente

**Evolución de Arma:**

Transformación permanente y exclusiva de un **Arma** del **Loadout**, ofrecida en la **Subida de Nivel** desde el nivel 3 en lugar de una carta. Hay dos por Arma y no se repiten.
_Avoid_: mejora suprema, despertar, tier 2

## La Armería del Menú

**Armería:**

La escena del **Menú** donde las cinco **Armas** esperan sobre **Pedestales** y el **Jugador** ve su nave armada antes de arrancar un **Run**. Se recorre, se prueba y se equipa ahí; no es una **Pantalla** aparte del **Menú**.
_Avoid_: armory, vitrina, escaparate, galería

**Pedestal:**

El soporte sobre el que flota un **Arma** en la **Armería**. Se enciende cuando el **Arma** está enfocada y es lo que se señala para equiparla, tanto con el puntero como con las flechas.
_Avoid_: plataforma, podio, base, stand

**Demo de Arma:**

La ráfaga corta que dispara un **Arma** de la **Armería** contra drones holográficos cuando se la enfoca o se la equipa. Muestra la forma real del ataque, no una versión de fantasía.
_Avoid_: preview, tráiler, prueba, test

**Slot de Loadout:**

Cada una de las dos posiciones del **Loadout**. Una está activa, y equipar una tercera **Arma** reemplaza el contenido de la activa.
_Avoid_: ranura, hueco, puesto

## El balance de las Armas

**Escenario:**

Una situación de combate con la que se mide un **Arma**: un solo **Hostil**, un **Grupo** de
varios, la **Distancia** y la **Cobertura**. Ningún **Arma** gana todos los **Escenarios**; si los
ganara todos, no habría razón para cambiar de **Arma**.
_Avoid_: caso, situación de test, matchup

**Grupo:**

El **Escenario** de varios **Hostiles** dentro de la forma de un **Arma**. Es el único
**Escenario** donde una **Arma** de área puede diferenciarse de una de un solo blanco.
_Avoid_: horda, enjambre, multi-target

**Banda:**

El presupuesto de poder que un **Arma** declara: un **Techo** de daño por **Hostil** en el
**Escenario** que gana, y un **Piso de total** contra un **Grupo**. La **Banda** es el contrato que
el **Gate** verifica cuando alguien retunea una **Arma**.
_Avoid_: rango, balance, tier

**Techo:**

El máximo de daño por segundo que un **Arma** puede infligir a un **Hostil** en el **Escenario** que
gana. Ninguna **Arma**, con o sin **Evolución de Arma**, lo pasa.
_Avoid_: cap, máximo, límite

**Piso de total:**

El mínimo de daño por segundo que un **Arma** debe producir contra un **Grupo**, contando a todos
los **Hostiles** golpeados. Es lo que demuestra el rol de las **Armas** de área, que por **Hostil**
siempre empatan con las de un solo blanco.
_Avoid_: DPS total, umbral

**Caída:**

Lo que un área pierde con la distancia a su epicentro: pega entero en el centro y menos en el borde,
nunca cero. Sin **Caída** el área es un interruptor y el borde vale lo mismo que el centro.
_Avoid_: falloff, atenuación, declive

**Zona de fuego:**

El disco ardiente que deja el **Lanzallamas** al vencer su alcance, al chocar un **Pilar** o al
pegarle a un **Hostil**, y que quema sola mientras dure. Hay una sola **Zona de fuego** viva en cada
punto: disparar otra encima reemplaza la anterior en vez de sumarse.
_Avoid_: charco, fuego, AoE
