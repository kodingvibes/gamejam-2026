# Neon Drift 3D

Port 3D de **Neon Drift**, el juego de arena de la jam. Cámara ortográfica cenital sobre geometría real, física en Rapier y la misma progresión del original: mover, apuntar, disparar, elegir **Power-ups**, sobrevivir a las **Oleadas**, morir y gastar las **Monedas** en la **Tienda**.

El original 2D vive en `../` (Phaser 4) y no se toca: este proyecto es hermano, no un reemplazo. El lenguaje del juego está en [GLOSSARY.md](./GLOSSARY.md) y las decisiones en [docs/adr](./docs/adr/).

## Estado

**Paridad** por mecánica, cerrada. El inventario de la brecha, fila por fila y con evidencia en las dos bases de código, vive en [docs/brecha-con-el-original.md](./docs/brecha-con-el-original.md).

- Tres **Enemigos** —**Chaser**, **Shooter** y **Tank**— con vida, daño **y velocidad** escalados por **Oleada**.
- Cinco **Armas** con **Loadout** de dos: el rebote y la perforación son presupuesto apilable, y un rebote busca antes a un **Hostil** con **Línea de Visión**.
- **Doce Mejoras Permanentes** con rangos y tope, más diez **Evoluciones de Arma** ([ADR 0019](./docs/adr/0019-mejoras-permanentes-con-rangos.md)). Ya no hay Mejoras con reloj: lo corto vive en las **Cápsulas Overdrive**.
- **Botín de Arena** físico —Créditos que se fusionan, Células de Reparación y las cuatro **Cápsulas Overdrive**— con imán ampliable y **Pulso Imán**.
- **Racha** con **Esquive al Límite** y **Hot-Swap**; **Turbina de Relevo** devuelve **Escudo** y adelanta la **Esquiva** al relevar ([ADR 0018](./docs/adr/0018-bucle-de-recompensa.md)).
- **Oleadas** por tiempo: goteo continuo más horda periódica con **Tank**.
- **Arena** de 64×48 con **Pilares** como **Cobertura** y zona segura central.
- **Impacto legible**: **Hit-stop** y **Sacudida** en las bajas grandes, empuje que decae —y que el **Tank** resiste—, números de daño flotantes y barra de vida del **Tank** herido. Se apagan en Ajustes.
- **Amenaza legible**: **Telégrafo** en cada aparición, **Hordas** de tres perfiles, una **Élite** desde la tercera **Oleada** y dos desde la séptima ([ADR 0017](./docs/adr/0017-variedad-de-amenaza.md)).
- **Sinergias elementales**: el Lanzallamas deja **Quemadura** y el Eléctrico **Electrificado**; los **Detonadores** cobran ese estado con **Combustión** o **Arco en Cadena** ([ADR 0016](./docs/adr/0016-sinergias-elementales.md)).
- **Menú** con el DPS calculado de cada **Arma** y los récords, **Pausa**, **Game Over** con el récord, **Tienda** y ajustes; **Meta-progresión** en `localStorage`.
- **Audio** del original más efectos sintetizados —once señales de combate— con silencio persistente.
- **Controles táctiles** con dos sticks flotantes, disparo y **Pausa**, más una capa que pide el teléfono en horizontal y fullscreen al primer toque.
- **Arte realista**: un **Modelo** del pack CC0 por actor, materiales PBR, IBL, sombras y bloom.
- **Arte de Armas propio**: las cinco **Armas** modeladas en Blender, con el GLB del **Pedestal** y el icono del **HUD** salidos del mismo `.blend` en cada una ([ADR 0022](./docs/adr/0022-arte-de-armas-en-blender.md)).
- **Ayudas de control**: **Reticula** con **Iman**, **Auto-fire**, **Esquiva** y aviso de **Amenaza** fuera de cuadro, todo apagable en Ajustes.
- **Onboarding**: tres **Objetivos** que se tildan solos en la primera **Run** y chips de teclas en las tres primeras.

Fuera todavía: el playtest de balance del tuning nuevo.

## Uso

```sh
npm install
npm run dev        # http://localhost:5173
npm run build      # typecheck + build
npm test           # gate de Playwright
ND_PORT=5174 npm test   # si otro servidor ya ocupa el 5173
```

WASD o flechas para mover, mouse para apuntar y **Espacio** para la **Esquiva**. Con **Auto-fire** encendido el arma dispara sola cuando hay un **Enemigo** a tiro; el click siempre dispara. **Q** cambia de **Arma**, **M** silencia, **Esc** abre la **Pausa** y **R** reinicia en el **Game Over**. En el **Level-up** se elige con 1, 2, 3 o con el mouse. El audio necesita un primer gesto (click o tecla): los navegadores no dejan sonar antes.

En un teléfono la capa **Táctil** aparece sola: **Stick** izquierdo para mover, **Stick** derecho para apuntar y disparar —el **Apuntado** queda fijado al soltar—, **DASH** para esquivar, **FIRE** para disparar sin mover el stick, **⇄** para cambiar de **Arma** y **II** para la **Pausa**. Para probarla en el escritorio, abrir `http://localhost:5173/?touch=1`.

## Estructura

```
src/
├── core/        Constants (única fuente de tuning), RunState, viewport
├── entities/    Player, EnemyBase, Chaser, Shooter, Tank
├── weapons/     Weapon y las cinco Armas
├── systems/     Physics, Bullets, Arsenal, Effects, EnemyProjectiles, WaveManager, LevelUp, Input
├── store/       MetaProgress (monedas y Mejoras) y ControlSettings (ayudas)
├── audio/       AudioEngine (música del original + efectos sintetizados)
├── world/       Arena, Pillars, CameraRig, Reticle, AssetLoader, Models, HullMaterials, Environment
├── ui/          Hud, TouchControls, Reticula de objetivos, chips de teclas, flechas de Amenaza y los overlays
└── game/        Game: orquesta el loop y las Pantallas
```

## Escala y física

1 unidad = 1 metro y la **Arena** mide 64×48 ([ADR 0003](./docs/adr/0003-escala-metrica-y-tuning-reescrito.md)). Todos los cuerpos son kinematic y sensores: la lógica decide dónde está cada cosa y Rapier solo reporta intersecciones ([ADR 0002](./docs/adr/0002-glb-y-rapier.md)); por eso el contacto usa `intersectionPair`, no eventos.

La cámara es ortográfica pero sigue al **Jugador** y se detiene en los bordes: el encuadre muestra unos 40×25 metros de una **Arena** de 64×48 ([ADR 0005](./docs/adr/0005-arena-grande-con-camara-de-seguimiento.md)).

Los proyectiles se resuelven por barrido: cada frame se barre una bola desde la posición anterior a la nueva y se acepta el primer **Enemigo** tocado. Contar cualquier punto del proyectil contra cualquier punto de la silueta es lo que hace que apuntar no exija darle al centro, y el barrido evita que un tiro rápido atraviese en un frame lento ([ADR 0006](./docs/adr/0006-impacto-de-proyectiles-por-barrido.md)).

## Combate

El daño es discreto: cada golpe entra una vez y abre medio segundo de invulnerabilidad. El **Escudo** se consume antes que la vida y se recarga solo tras cinco segundos sin recibir daño, así que cubrirse es una decisión y no un colchón infinito. Los **Pilares** bloquean cuerpos **y** proyectiles: son **Cobertura** de verdad. La bala muere contra el pilar para los dos bandos, así que el **Tirador** no dispara sin **Línea de Visión** y rodea buscando ángulo ([ADR 0015](./docs/adr/0015-cobertura-y-relojes.md)).

## Ayudas de control

El esquema sigue siendo el del original —WASD y mouse— pero el juego apunta y dispara un poco por ti ([ADR 0013](./docs/adr/0013-asistencia-de-control.md)). La **Reticula** es un anillo en el piso que se cierra cuando el **Iman** engancha un **Enemigo** dentro de un cono de 12 grados; en Plasma, Pulse y Grenade se pega al más cercano, y en Electric y Flame apunta al centro del grupo porque son cono y radio. El **Iman** mueve el punto de apuntado, nunca la trayectoria del proyectil.

El **Auto-fire** dispara solo cuando hay un **Enemigo** dentro del alcance del arma: apuntar al vacío no llena la pantalla de balas, y el click sigue forzando un disparo. La **Esquiva** de **Espacio** va en la dirección de la marcha —retrocede respecto del apuntado si estás quieto— con 1,2 s de cooldown y 0,25 s de invulnerabilidad, y nunca hace daño.

El borde de la pantalla avisa las **Amenazas** que quedaron fuera de cuadro, porque la cámara ve un tercio de la **Arena**. Las tres ayudas se apagan en Ajustes y la decisión persiste en `localStorage`, junto con la lista completa de teclas.

La primera **Run** arranca con tres **Objetivos** —moverse, matar tres, cambiar de **Arma**— que se tildan solos y no bloquean el bucle; cumplidos o cerrados, no vuelven. Además, la **Run** empieza con tres segundos de gracia, el primer **Enemigo** aparece dentro del encuadre y la primera horda llega a los cuarenta segundos en vez de veinticinco.

## Pantallas

Las pantallas son capas de DOM sobre el lienzo y `document.body.dataset.screen` dice cuál manda ([ADR 0007](./docs/adr/0007-pantallas-como-capas-de-dom.md)). El estado publicado en `window.__NEON_DRIFT__` se refresca también al congelarse el bucle —**Pausa**, **Level-up**, **Game Over**—, porque si no el **HUD** y el **Gate** se quedan con el último frame jugado ([ADR 0008](./docs/adr/0008-publicar-el-estado-en-transiciones.md)).

## Audio

La música es la de **Neon Drift** (cuatro temas de batalla y uno de **Menú**, copiados desde `../public/assets/music`): misma identidad sonora, cero assets nuevos que descargar. Los efectos —disparo por **Arma**, impacto, muerte, daño, **Moneda**, **Oleada**, **Level-up**, rebote, cobertura, **Esquiva**, **Esquive al Límite**, relevo, **Combustión** y **Arco en Cadena**— se sintetizan con WebAudio en `src/audio/AudioEngine.ts`. El silencio general, su volumen y —por separado— el encendido y el volumen de la música se tocan en Ajustes y se guardan en `localStorage` bajo `neon-drift-3d:audio`: apagar la música para oír los efectos no es lo mismo que silenciar el juego.

## Táctil

En un dispositivo con dedo se monta una capa de DOM con dos **Sticks** flotantes —la base viaja al dedo, así que no hay que buscar la esquina—, **FIRE**, cambio de **Arma** y **Pausa** ([ADR 0010](./docs/adr/0010-controles-tactiles-como-capa-dom.md)). El **Stick** derecho fija el **Apuntado** y lo conserva al soltarlo, de modo que con un pulgar el flujo es apuntar, soltar y mantener **FIRE**. La capa escribe en el mismo `Input` que el teclado: un **Run** se juega igual con dedo o con WASD, y `Game` no distingue.

El área de juego se mide con el viewport de maquetado (`documentElement.clientWidth`) y no con `window.innerWidth`, que en la emulación móvil de Chromium devuelve píxeles de dispositivo.


## Arte y render

La nave del **Jugador** y los tres **Enemigos** usan un **Modelo** GLB distinto cada uno, del Kenney Space Kit (CC0) en `public/models/kenney/` con su licencia al lado ([ADR 0011](./docs/adr/0011-arte-de-actores-glb-cc0.md)). El kit es low-poly y estilizado; el realismo lo ponen los materiales: casco metálico con normal map de paneles generado por canvas, trim más rugoso y cabina oscura, más un **Acento de facción** emisivo —cian, magenta, ámbar y violeta— para que en cenital se distinga quién es quién. Cada **Enemigo** clona el modelo y su acento, así el flash de un golpe no enciende a los demás.

Los **Props de Arma** ya no son primitivas armadas en código: cada uno tiene su `.blend` en `art/blender/` y `npm run art:export -- <arma>` emite en una sola corrida el GLB, el icono del **HUD** y la fila del manifiesto con los hashes de los tres ([ADR 0022](./docs/adr/0022-arte-de-armas-en-blender.md)).

El **Menú** dibuja ese GLB vivo sobre el **Pedestal** —lo gira, lo escala por foco y lo enciende— y el **HUD** consume la **Captura** ya compuesta: el render de Blender llega con fondo transparente y el canvas le pone el mismo fondo y el mismo halo de color que a las capturas de siempre, así los cinco iconos se leen igual aunque no todos vengan del mismo lado. El color del acento no viaja en el binario: sale de `WEAPONS[].color` y lo inyecta el juego al cargar el modelo.

Las cinco **Armas** tienen su `.blend`, así que el **HUD** ya no captura nada en runtime: el icono es siempre el PNG de Blender compuesto sobre el fondo del juego. Falta un archivo del arte, o está roto, y esa **Arma** vuelve al prop procedural y al nombre en la ranura: el juego nunca depende de que el arte haya cargado.

Todo frame pasa por la **Capa de render** ([ADR 0012](./docs/adr/0012-capa-de-render-ibl-sombras-bloom.md)): IBL desde un HDRI CC0 de Poly Haven (`neon_photostudio`, crédito en `public/assets/env/CREDITS.md`), sombra de la luz clave, tone mapping ACES y bloom calibrado para que florezcan los emisivos y no el piso. El fondo sigue siendo el color plano de la **Arena**. Sin GPU (headless, CI, máquinas viejas) la capa se apaga sola y el juego dibuja directo: más feo, pero jugable.

## Gate

`npm test` corre sesenta y tres casos contra el dev server, con dos workers porque cada uno levanta su propio contexto WebGL: que el **Menú** arranque la **Run** y el canvas dibuje píxeles, que el **Jugador** se mueva y dispare, que un **Chaser** dañe y el reinicio devuelva el **Run**, que el audio se silencie con M y persista, que un disparo al borde de la silueta mate, que los tres **Enemigos** aparezcan y el **Shooter** haga daño a distancia, que Q cambie de **Arma**, que la **Experiencia** abra el **Level-up** y la opción elegida se aplique, que el **Escudo** absorba antes que la vida y respete los invulnerables, que la muerte lleve al **Game Over** y la **Tienda** compre, y que **Esc** pause y reanude. Los cuatro últimos son táctiles: un iPhone 13 emulado con toques reales por CDP verifica que la capa aparezca, que el **Stick** de marcha mueva, que el **Apuntado** sobreviva al dedo y **FIRE** mate, y que la **Pausa** congele. Otros cubren que la nave y los tres **Enemigos** dibujen el **Modelo** del pack, que los **Proyectiles** avancen en pantalla, el **Auto-fire** con objetivo, la **Esquiva** con su cooldown, la gracia del arranque, los **Objetivos** de la primera **Run**, los ajustes persistidos, la flecha de **Amenaza** y el disparo táctil con **DASH**. Los cinco de **Cobertura** y **Relojes** cubren que una **Mejora temporizada** corra su reloj y el HUD la muestre, que la bala muera en el **Pilar** sin pasar de largo, que un **Pilar** corte la **Línea de Visión**, que la **Cobertura** frene también los disparos enemigos, y que los **Hostiles** no se amontonen en un punto. Los cuatro de **Sinergias**: que el **Lanzallamas** queme y la **Quemadura** siga pegando sola, que la **Combustión** cobre en área al quemado, que el **Arco en Cadena** salte al 55% y que **Electrificado** suba el daño un 20%. Los cuatro de **Amenaza** verifican que la aparición se anuncie antes de existir, que la **Élite** entre con más vida y conserve su variante, que las **Hordas** roten de perfil y que desde la tercera **Oleada** encabecen con una. Los siete de **Recompensa** cubren que la **Racha** suba y multiplique, que un golpe al **Escudo** la baje un escalón, que el **Hot-Swap** pegue un 35% más, que el **Esquive al Límite** devuelva el cooldown, que el **Botín** caiga como objeto y se cobre al pisarlo, que la **Cápsula Overdrive** se vea en el HUD y que una **Evolución de Arma** cambie el arma para el resto de la Run. El último es una **partida larga** (`test-smoke.spec.ts`): veinte segundos de **Oleada** real con apuntado y kiting, comprobando que ningún número se vuelva `NaN`, que el **Run** sobreviva, que haya bajas y que la consola quede limpia. Falla si aparece cualquier error de consola.

## Siguiente paso

Playtest del balance. La brecha de mecánicas quedó cerrada con las cinco tandas de [docs/brecha-con-el-original.md](./docs/brecha-con-el-original.md), pero el tuning sigue siendo nuevo y no una traducción del original ([ADR 0003](./docs/adr/0003-escala-metrica-y-tuning-reescrito.md)): lo que falta es jugarlo y mover números, no implementar sistemas ([ADR 0009](./docs/adr/0009-paridad-por-capas-con-contratos.md)).
