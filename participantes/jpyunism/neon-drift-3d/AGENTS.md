# Neon Drift 3D — Agent Instructions

## Package Manager
Use **npm**: `npm install`, `npm run dev`, `npm run build`, `npm test`.

## Commands
| Task | Command |
|------|---------|
| Typecheck | `npx tsc --noEmit` |
| Build | `npm run build` |
| Test (all) | `npm test` |
| Test (single) | `npx playwright test test-parity.spec.ts` |

Playwright necesita `PLAYWRIGHT_BROWSERS_PATH` apuntando al cache del workspace cuando el sandbox bloquea el cache global.

## Estructura
```
src/
├── core/        Constants (único tuning), RunState, RunSnapshot, Elemental (estado puro), viewport
├── entities/    Player, EnemyBase, Enemy (fábrica), Chaser, Shooter, Tank
├── weapons/     Weapon + Plasma, Pulse, Grenade, Electric, Flame
├── systems/     Physics, Bullets, Arsenal, Effects, EnemyProjectiles, LevelUp, Input, LineOfSight,
│                EnemySteering, Loot y WaveManager (goteo, Hordas con perfil y Élites)
├── store/       MetaProgress (monedas y Mejoras) y ControlSettings (ayudas en localStorage)
├── audio/       AudioEngine
├── world/       Arena, Pillars, CameraRig, Reticle, AssetLoader, Models, HullMaterials, Environment
├── ui/          Hud, TouchControls, TutorialOverlay, KeyHints, ThreatArrows, dom, ui.css y un archivo por overlay
└── game/        Game
```

## Convenciones
- Todo número de gameplay vive en `src/core/Constants.ts`. Nunca valores mágicos en la lógica.
- Escala métrica: 1 unidad = 1 metro, Arena 64×48. No introducir unidades en píxeles.
- Cámara ortográfica cenital que sigue al Jugador; el plano de juego es XZ con Y arriba. La posición de la cámara se toca **solo** en `CameraRig`.
- Física: cuerpos kinematic **sensores**. La lógica mueve, Rapier detecta con `intersectionPair`; no usar eventos de contacto.
- Los proyectiles se resuelven con **barrido** (`Physics.castBall`), nunca con intersección por frame, y el barrido **siempre** lleva filtro: sin filtro encuentra el collider del propio proyectil y el disparo muere al nacer.
- Los sistemas no se importan entre sí: `Game` es el único punto de integración y les pasa lo que necesitan (o un `sink`). Eso evita los ciclos ESM que ya rompieron `Weapon`/`Arsenal` y `Enemy`/`Chaser`. La excepción es `systems/LineOfSight.ts`, geometría pura sin estado que comparten balas, disparos enemigos y el Tirador.
- **Cobertura**: los **Pilares** frenan balas, para los dos bandos. El tramo se recorta al punto de impacto *antes* del barrido (con `setBlockerTest`), así que la granada estalla en la cara del pilar y no adentro. Los muros exteriores no bloquean: solo rebotan al proyectil con `bounce`.
- La **Línea de Visión** se pregunta con el **radio del proyectil** (`clearPath(..., radius)`), no con un rayo fino: si la bala no pasa, no hay línea. El Tirador no dispara sin línea y rodea alternando el sentido para no quedar orbitando; su reloj de disparo se congela detrás de la cobertura, así que asomarse no come una bala instantánea.
- Los **Hostiles** se separan antes de decidir su movimiento (`separateEnemies`), con espacio por arquetipo en `Constants.STEERING` (Tanque 0,7 m, Chaser 1,4 m, Tirador 2 m) y techo de empuje por frame. Los pilares los resuelve `Enemy.advance` después, así que la separación nunca empuja a nadie dentro de un pilar.
- La **Oleada no crea Enemigos de golpe**: `spawnFromWave` encola un `PendingSpawn` y planta el **Telégrafo** en el punto *definitivo*; `flushPendingSpawns` los cierra `WAVES.spawnTelegraph` después. Mientras el anillo se ve, el Hostil no existe y por lo tanto no golpea. `spawnEnemy` (el del gate) sigue siendo inmediato a propósito.
- **Hordas y Élites**: `WaveManager` rota tres perfiles (Enjambre / Fuego Cruzado / Escolta) por índice y desde `ELITE.fromWave` la Horda encabeza con una Élite. La variante (`swift`, `burst`, `armored`) vive en `EnemyBase.elite` y se aplica con `setElite`, que sube vida, daño y **escala visual**: el radio físico no se toca, recrear el collider a mitad de vuelo es un bug esperando suceder.
- **Racha**: se cuenta al matar (`state.registerChainKill`) y se **cobra al recoger**, no en `onKill`. Los multiplicadores se recalculan **por frame** en `applyMultipliers()`, así que el Overdrive y las Evoluciones vencen o cambian solos, sin código de limpieza. Un golpe a la Vida rompe la cadena; uno absorbido por el Escudo baja un escalón.
- **Evoluciones de Arma**: `Weapon.evolution` guarda la suya y se expresa como modificadores, no como ramas nuevas en cada arma: los multiplicadores entran por `applyMultipliers()` (que ya es por Arma) y las propiedades de proyectil por `spawnProjectile`. `buildOffer()` reemplaza la tercera carta del Level-up, nunca agrega una cuarta.
- **Sinergias elementales**: el estado vive en el **Hostil** (`EnemyBase.status`) y la lógica es pura en `core/Elemental.ts`; no hay un sistema con un `Map` de handles que haya que limpiar en cada muerte. El **Arma** solo declara qué deja (`element` en el proyectil, en la zona o en el cono) y `Game` decide: si el golpe trae elemento lo **aplica**, si no lo trae es un **Detonador** y **cobra** el que ya tenía. El estado se aplica **después** del daño, o el golpe que electrifica cobraría su propia vulnerabilidad.
- **Balance por presupuesto**: cada Arma gana un escenario y pierde otro (`docs/balance-de-armas.md`, ADR 0022). El techo es `BUDGET.perTargetCeiling` por Hostil en el escenario que el Arma gana, y el abanico del catalogo se queda entre `spreadMin` y `spreadMax`. El presupuesto se mide con la Evolucion puesta y la metrica vive en `weapons/dps.ts`: `test-weapon-budget.spec.ts` rompe si un retune se sale de la banda.
- **Dano de area**: `damageCone` y `damageRadius` aplican `areaFalloff` (`core/AreaDamage.ts`) del epicentro al borde de la forma, y preguntan **Cobertura por objetivo** con `clearPath`: un Pilar corta el rayo y la explosion igual que corta una bala. Sin falloff el area escala lineal con la cantidad de Hostiles, y sin Cobertura atraviesa paredes que detienen un proyectil.
- **Una sola zona de fuego por posicion**: `Effects.spawnFireZone` refresca la zona existente en vez de apilar otra. Apiladas, sostener el chorro multiplicaba el dano de area y ninguna banda lo podia medir.
- **Cadencia**: el Arma agenda su proximo disparo contra el reloj (`Weapon.schedule`), asi que el sobrante de un frame largo se recupera y la cadencia del catalogo es la que ocurre. El piso `RUNBUILD_FLOORS.cadence` se aplica **al final**, en `applyMultipliers`, sobre el producto de build, meta y Overdrive: antes vivia dentro del build y las otras dos fuentes lo esquivaban.
- **Estados elementales**: escalan con el Arma que los aplica. La Quemadura lleva su tick en el estado (`burnTick`) y un golpe mas debil no lo baja; la Combustion pega el golpe que la dispara, con piso en `ELEMENTAL.combustionDamage`.
- Las **Mejoras temporizadas** corren su reloj en `simulate` (`levelUp.update(dt)`) y se publican en `RunSnapshot.buffs`; el HUD las pinta como ficha con barra que se agota. Sin ese aviso, que el daño o la cadencia se apaguen parecen un bug.
- Audio: música de Neon Drift copiada de `../public/assets/music` y efectos sintetizados en `AudioEngine`. No agregar assets de sonido nuevos sin decidirlo; mute y volumen persisten en `localStorage`.
- **Arte de Armas** (ADR 0022): el prop sale de `art/blender/<arma>.blend` y se exporta con `npm run art:export -- <arma>`, que en una sola corrida emite el GLB, el icono y la fila del manifiesto con los hashes. No reexportar a mano uno solo de los dos: `test-arte-armas.spec.ts` compara los hashes y un GLB nuevo con un icono viejo lo rompe.
- Los materiales del `.blend` se llaman `plate`, `trim`, `dark` y `accent`: ese nombre es el Contrato de material (`materialRole`). Un material fuera del contrato hace fallar el export, no el juego.
- El color del acento de un Arma sale de `WEAPONS[].color` (`Constants.ts`), nunca del binario: el export lo recibe de `art/blender/export.mjs` y el juego lo inyecta al cargar el modelo.
- El prop procedural de `WeaponProps` no se borra: es el respaldo cuando falta el GLB, y el `.glb` de un Arma solo reemplaza su propia figura.
- El icono del HUD y de las cartas sale siempre del PNG de Blender compuesto sobre el fondo del juego (`WeaponArt.loadWeaponIcons`). La captura runtime de ADR 0021 ya no existe: no reintroducir un camino WebGL por ranura.
- El estado del Run se publica en `window.__NEON_DRIFT__` (`RunSnapshot`): es lo que lee el gate y el HUD. Si agregás un dato visible, sumala ahí.
- Toda transición que congele el bucle (Pausa, Level-up, Game Over, reinicio) termina publicando el snapshot; si no, el HUD y el gate se quedan con el último frame jugado.
- Las Pantallas son capas de DOM; `document.body.dataset.screen` dice cuál manda (prioridad levelup > shop > gameover > pause > menu > run) y los overlays toman sus teclas en fase de captura, o se las roban a `Input`.
- Táctil es una capa de DOM más (`src/ui/TouchControls.ts`): no conoce `Game` ni los sistemas, solo `Input` y un `TouchActions` con cuatro callbacks (cambio de Arma, Pausa, **Esquiva** y gesto de audio). Los botones actúan en **`pointerdown`**, nunca en `click`: iOS no sintetiza `click` para un segundo dedo, así que cambiar de Arma con el pulgar izquierdo apoyado no hacía nada (ADR 0024).
- **Tamaños de la capa táctil**: `--nd-stick`, `--nd-fire` y `--nd-swap` viven en `ui.css`. No los escribas en línea desde el JS: un estilo inline en `#touch` le gana a la media query de alto y en un teléfono los sticks no se achican. El recorrido del Stick se mide del tamaño ya renderizado.
- **HUD compacto** (ADR 0024): `Hud` se arma con `{ compact: true }` cuando hay dedo **o** la ventana mide menos de `HUD.compactMaxWidth` (720): columna fina arriba a la izquierda y las ranuras como dos iconos arriba a la derecha. Abajo no hay HUD: esas esquinas son de los pulgares. La **Esquiva** y el **Relevo** se leen en sus botones, así que la bandeja de movilidad no existe en compacto. El armado es otra estructura de DOM: `Game.buildHud` la construye y `handleResize` la rehace si la ventana cruza el quiebre. `{ touch: true }` (solo ranuras de lectura, sin botón de audio) es aparte de `compact`: una ventana angosta con mouse conserva los botones.
- **Geometría del HUD**: `hudReport` (`test-helpers.ts`) mide área ocupada, solapes con los controles, tamaño de cada blanco y qué elemento toma el centro. Lo usan `test-touch.spec.ts` (con dedo) y `test-narrow.spec.ts` (ventana angosta sin dedo, que también se arma compacta). Un HUD que crece o un botón tapado rompen el gate aunque ninguna conducta falle. Todo blanco táctil mide 44 px o más.
- **Vertical jugable** (ADR 0024): `CameraRig` mantiene constante el eje corto, así que vertical y horizontal dan la misma dificultad; el aviso de girar el dispositivo se retiró y su caso de gate se reemplazó por uno que juega en portrait.
- El tamaño del área de juego se lee con `viewportSize()` (`documentElement.clientWidth`), nunca con `window.innerWidth`: en la emulación móvil devuelve píxeles de dispositivo y todo queda tres veces más grande.
- El apuntado táctil sobrevive al dedo: `touchAiming` queda en true y el `Input` conserva la última dirección. Si agregás una transición que congele el bucle, llamá a `touch.release()`, como ya hacen Pausa, Level-up, Game Over y el reinicio.
- El mouse recupera el apuntado con solo moverse (`Input.consumeMouseMoved`): en un equipo híbrido, tocar el stick no puede dejar el apuntado en modo táctil hasta el próximo Run. El `pointermove` escucha en `window`, no en el canvas, porque la capa táctil lo tapa.
- Ayudas de control: los números viven en `CONTROLS` y `TUTORIAL` (`core/Constants.ts`) y el encendido persistido en `ControlSettings` (`localStorage`, clave `…:controls`). El **Iman** **no** mueve el apuntado (ADR 0023): solo marca que hay un Enemigo a tiro, con el ámbar de la Reticula, y habilita el **Auto-fire**, que en las Armas de punto exige que el tiro entre en la silueta; la **Esquiva** nunca hace daño.
- La **Reticula** (`src/world/Reticle.ts`) no conoce el juego: `Game` le pasa el punto de apuntado y si hay algo a tiro. **No se mueve ni se encoge** con el enganche: se queda en el puntero y solo cambia de color (ADR 0023). Se actualiza una vez por frame en `simulate`, después de la cámara. Se dibuja **por encima de todo** (`depthTest: false` + `renderOrder`): vive a ras del piso y con prueba de profundidad la tapaba el propio Hostil enganchado, justo cuando el **Auto-fire** la necesita. El brillo aditivo solo no contrasta sobre un casco claro, así que el anillo lleva un **respaldo oscuro** debajo.
- Onboarding: `TutorialOverlay` y `KeyHints` son piezas de DOM sin lógica, no son Pantallas y no escriben `dataset.screen`. Cerrarlas es una decisión del jugador y se persiste en `ControlSettings`.
- Las flechas de **Amenaza** (`src/ui/ThreatArrows.ts`) reciben la dirección en coordenadas de pantalla con Y hacia abajo, que es `(dx, dz)` del Enemigo respecto del centro de la cámara: la cámara tiene `up = (0,0,-1)`, así que no se invierte nada. El tope es 8 y el pool se crea una sola vez.
- Arte: los **Modelo** GLB viven en `public/models/kenney/` (Kenney Space Kit, CC0) y se cargan una sola vez con `loadActorModels`. Para cada Enemigo se pasa un clon (`cloneActorModel`): un mismo `Object3D` no puede estar en dos lugares y el acento emisivo es por instancia. `setModel` se llama después de construir, tolera `null` y el procedural queda como fallback.
- Render: todo frame sale por `RenderLayer.render(scene, camera)`; nunca llamar `renderer.render` directo, porque se saltearía el composer (bloom y tone mapping final). Sin GPU la capa se apaga sola y el juego dibuja directo: eso es intencional, no un bug.
- El **Gate** corre con dos workers (cada uno levanta su propio contexto WebGL) y ningún caso puede depender del reloj: se espera con `waitForFunction` y, cuando hace falta un Enemigo, se planta con `spawnEnemy` en vez de esperar al goteo de la Oleada.
- Nada de lógica nueva sin gate: todo comportamiento jugable necesita un caso en `test-core-loop.spec.ts` o `test-parity.spec.ts`.
- `test-smoke.spec.ts` es el único caso que deja correr el juego: apunta moviendo el mouse, hace kiting con WASD y exige que el estado no se rompa. Un jugador quieto no prueba nada: sin mover el apuntado, el **Auto-fire** no engancha a nadie.
- El gate táctil (`test-touch.spec.ts`) usa Chromium con el descriptor de iPhone 13 y manda toques reales por CDP; para probar la capa en escritorio, abrir `/?touch=1`.
- Tests con prefijo `test-*.spec.ts` en la raíz del proyecto, puerto 5173.

## Referencias
- `GLOSSARY.md` — lenguaje del juego (Run, Arena, Chaser, Oleada, Loadout, Experiencia, Gate, Reticula, Iman, Auto-fire, Esquiva, Amenaza, Objetivo, Cobertura, Línea de Visión, Mejora temporizada, Quemadura, Electrificado, Combustión, Arco en Cadena, Detonador, Élite, Horda, Telégrafo, Racha, Esquive al Límite, Hot-Swap, Botín de Arena, Célula de Reparación, Cápsula Overdrive, Evolución de Arma, Botón de Arma, HUD compacto, Radio visible).
- `docs/adr/` — por qué three.js, por qué GLB + Rapier, por qué escala métrica, por qué 2.5D ortográfico, por qué la cámara sigue al Jugador, por qué el impacto es por barrido, por qué las Pantallas son DOM, por qué el estado se publica al congelar, por qué la Paridad se construyó por capas, por qué Táctil es una capa de DOM con apuntado persistente, por qué el arte es un GLB CC0 con materiales PBR, por qué la Capa de render se apaga sin GPU, por qué el control tiene Iman, Auto-fire y Esquiva, por qué la brecha con el original se cierra por mecánicas y no por números, por qué la cobertura de los Pilares no usa el motor de física y por qué las sinergias elementales viven en el Hostil, por qué la amenaza se anuncia y se distingue, por qué el bucle de recompensa cobra la Racha al recoger y por qué el arte de las Armas se modela en Blender y se exporta con su icono, por qué el HUD táctil es compacto y el Run se juega en vertical.
- `docs/reference-original.md` — sistemas y números del original 2D.
- `docs/balance-de-armas.md` — el catálogo propuesto Arma por Arma, sus cifras por escenario, el reparto de roles y la banda que exige el Gate.
- `docs/skills-selection.md` — set de skills instalado y cómo reinstalarlo.
