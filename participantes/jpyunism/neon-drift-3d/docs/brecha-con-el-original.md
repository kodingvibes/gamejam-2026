# La brecha con Neon Drift

**Neon Drift** sigue siendo la referencia de diseño del **Port**, y su código creció hasta las 17 437 líneas en dos PR de jugabilidad. Este documento compara las dos bases de código y lista, con evidencia en los dos lados, lo que el **Port** todavía no implementa. La decisión de cerrar la brecha se registra en el [ADR 0019](./adr/0019-mejoras-permanentes-con-rangos.md); acá está el inventario y el orden de trabajo.

**Estado: cerrada.** Las veinte filas de abajo están implementadas y el **Gate** las cubre una por una —`test-parity.spec.ts` y `test-core-loop.spec.ts`—. Lo que queda es playtest de balance, no implementación.

## Cómo se hizo

- Se leyeron las dos bases de código, no los documentos: **Neon Drift** 59 archivos y 17 437 líneas, el **Port** 53 archivos y 9 414 líneas.
- Rutas del original relativas a `participantes/jpyunism/`; rutas del **Port** relativas a `neon-drift-3d/`.
- Se compara **mecánica observable**, no números ([ADR 0014](./adr/0014-brecha-con-el-original.md)): el **Port** tiene escala métrica y HP propios ([ADR 0003](./adr/0003-escala-metrica-y-tuning-reescrito.md)), así que una tabla de constantes iguales no diría nada.
- Una fila entra acá si el jugador la percibe: mecánica, **Feel** o persistencia visible. No entran la infraestructura de desarrollo ni lo que un ADR ya descartó.
- Cada fila dice cómo se verifica. Sin eso el backlog no se puede cerrar, solo se puede creer.

## Lo que no se porta, y por qué

| Sistema | Razón registrada |
|---|---|
| Los tres temas visuales (Synthwave, Neon Noir, Comic Juice) y su overlay de pantalla —scanlines, grano y halftone— | Es arte procedural 2D con tipografías y sprites propios; en 3D sería un sistema nuevo con materiales y luces duplicados ([ADR 0014](./adr/0014-brecha-con-el-original.md)) |
| La **Arena** que crece con el viewport | El **Port** fija 64×48 metros y resuelve el encuadre con **Cámara** de seguimiento ([ADR 0005](./adr/0005-arena-grande-con-camara-de-seguimiento.md)) |
| Los números del original | 1 m ≈ 24 px y el daño se re-tuneó contra la vida de acá ([ADR 0003](./adr/0003-escala-metrica-y-tuning-reescrito.md)) |
| Guardar las **Monedas** solo al morir | Es un bug del original que el **Port** no hereda: persiste en el acto (`src/store/MetaProgress.ts:64-72`) |
| El `TestBridge` de desarrollo | El **Port** tiene el suyo: `window.__NEON_DRIFT_DEBUG__`, solo en DEV |

## El backlog, por tandas (cerrado)

El orden es impacto en lo que se siente, ajustado por costo: primero lo barato que el jugador nota en el próximo **Run**, al final lo caro que cambia el bucle. `S` es una tarde, `M` una tanda de trabajo, `L` un sistema nuevo con su **Gate**.

### Tanda 1 — Feedback que se siente ya

| # | Falta | Neon Drift | Port hoy | Evidencia | Tam | Cómo se verifica |
|---|---|---|---|---|---|---|
| 1 | **Hit-stop** de impacto | Congela 30 ms al morir **Tank** o **Élite**, en **Combustión** múltiple y en **Esquive al Límite**; cooldown 220 ms; se apaga con el ajuste de sacudida | No existe | `src/core/Constants.ts:629-630`, `src/scenes/GameScene.ts:1773-1788` · 0 coincidencias de `hitStop`/`timeScale` en `src/` | S | Matar un **Tank** congela el reloj de simulación 30 ms y no vuelve a congelar antes de 220 ms |
| 2 | **Sacudida** de cámara y su ajuste | 80 ms/0,002 al recibir daño y 140 ms/0,004 al morir **Tank** o **Élite**; se persiste en `neon-drift:settings` y arranca apagada con `prefers-reduced-motion` | No existe: 0 coincidencias de `shake`; `CameraRig` solo interpola | `src/scenes/GameScene.ts:1906-1912`, `src/core/Constants.ts:620-623`, `src/systems/SettingsStore.ts:24-41` · `src/world/CameraRig.ts:32-41` | S | El ajuste aparece en Ajustes, sobrevive a la recarga y con `prefers-reduced-motion` llega apagado |
| 3 | Señales de **Audio** de combate | 11 señales: `hit`, `kill`, `ricochet`, `obstacle`, `drift`, `nearMiss`, `hotSwap`, `combustion`, `arcChain`, `pickup`, `overdrive` | 7 sonidos: los cinco **Armas** más `enemyShot` y `damage` | `src/audio/WeaponSfx.ts:131-200` · `src/audio/AudioEngine.ts:171-236` | S | Ricochar en un **Pilar** y rozar un **Hostil** en la **Esquiva** suenan distinto y no saturan el disparo sostenido |
| 4 | Segunda **Élite** desde la **Oleada** 7 | 0 **Élites** antes de la 3, una desde la 3, dos desde la 7 | Una sola, desde la 3 | `src/systems/WaveSchedule.ts:115-121`, `src/systems/WaveManager.ts:160-184` · `src/core/Constants.ts:269-271`, `src/systems/WaveManager.ts:105-107` | S | Con la **Oleada** forzada a 7, la **Horda** trae dos **Hostiles** con `elite` y variantes distintas |
| 5 | Velocidad de **Enemigo** escalada por **Oleada** | +2 % por **Oleada** desde la 4, tope ×1,20 | La vida y el daño escalan ×(1+0,1·(oleada−1)); la velocidad es fija | `src/systems/WaveSchedule.ts:26-68`, `src/entities/Enemy.ts:97-107` · `src/core/Constants.ts:227`, `src/entities/EnemyBase.ts:93-94` | S | A la misma **Oleada**, la velocidad declarada del **Chaser** sube y se corta en ×1,20 |

### Tanda 2 — La lectura del golpe

| # | Falta | Neon Drift | Port hoy | Evidencia | Tam | Cómo se verifica |
|---|---|---|---|---|---|---|
| 6 | Empuje de los golpes | Cada **Arma** declara empuje —Plasma 70 a Granada 180—, el **Enemigo** lo decae por frame y el **Tank** lo resiste a 0,35; el **Hot-Swap** suma +50 % | No existe: 0 coincidencias de `knockback`; el impacto solo resta vida | `src/core/Constants.ts:99-130`, `src/entities/Enemy.ts:215-282`, `src/entities/TankEnemy.ts:27` · `src/systems/Bullets.ts:251-262` | M | Un disparo empuja al **Chaser** y casi no mueve al **Tank**; el empuje decae y nunca atraviesa un **Pilar** |
| 7 | Números de daño flotantes | Etiquetas con techo de 8 y partículas con techo de 80, flash de 60 ms | No existen | `src/systems/CombatVfx.ts:12-302`, `src/core/Constants.ts:627-649` · 0 coincidencias en `src/` | S | Un impacto dibuja una etiqueta con el daño real y las etiquetas nunca pasan de 8 |
| 8 | Barra de vida del **Tank** herido | Aparece tras el primer golpe | No hay barras de vida sobre **Enemigos** | `src/entities/TankEnemy.ts:48-73` · 0 coincidencias de `hpBar`/`healthBar` en `src/entities` | S | El **Tank** muestra barra solo después de recibir daño y la barra acompaña a la vida |
| 9 | Barra de cooldown de **Esquiva** y **Relevo** en el HUD | Bandeja de movilidad con las dos barras | El **HUD** solo pinta el cooldown de las dos **Armas** | `src/ui/HUD.ts:200-267` · `src/ui/Hud.ts:115-127`, `205-208` | S | La **Esquiva** en cooldown se ve en el **HUD** y vuelve a lleno al terminar |

### Tanda 3 — El golpe como sistema

| # | Falta | Neon Drift | Port hoy | Evidencia | Tam | Cómo se verifica |
|---|---|---|---|---|---|---|
| 10 | **Rebote** como contador y rebote dirigido | Base 0 más +1 por rango; contra **Pilar** o muro refleja por el eje de menor penetración y separa 2 px; contra un **Hostil** busca uno vivo no golpeado a ≤220 px con **Línea de Visión** | Rebote booleano y fijo, solo espeja contra los muros exteriores; el **Pilar** mata el **Proyectil** | `src/systems/ProjectileBounce.ts:29-137`, `src/scenes/GameScene.ts:1435-1492`, `1567-1602` · `src/systems/Bullets.ts:299-319` | M | Un rebote contra **Pilar** redirige hacia un **Hostil** con **Línea de Visión** y el contador decrece por disparo |
| 11 | **Perforación** como contador | Inherente de la **Evolución** más +1 por rango, y se gasta uno por **Enemigo** extra | `pierce` es booleano e ilimitado | `src/scenes/GameScene.ts:1379-1388`, `1604-1621`, `src/systems/RunBuildCatalog.ts:105-112` · `src/weapons/Weapon.ts:22`, `src/systems/Bullets.ts:251-262` | M | Con un rango puesto, el disparo hiere a un segundo **Enemigo** y muere en el tercero |
| 12 | Estela de la **Esquiva** y **Estela de Fase** | La **Esquiva** deja estelas cada 45 ms y, con la **Mejora**, tres nodos eléctricos de 1400 ms que **Electrifican** | La **Esquiva** no deja rastro ni estado | `src/systems/DriftDash.ts`, `src/systems/RunBuildCatalog.ts:129-136` · `src/game/Game.ts:1313-1328` | M | Esquivar deja tres nodos que **Electrifican** al **Hostil** que los toca y se apagan a los 1400 ms |
| 13 | **Hot-Swap** completo | El relevo baja 25 % el cooldown de la **Esquiva** y devuelve 10 o 18 de **Escudo**; el disparo inaugural suma +50 % de empuje | Solo da +35 % de daño | `src/systems/HotSwap.ts:47-85`, `src/entities/Player.ts:347-365` · `src/game/Game.ts:1272-1276`, `src/core/Constants.ts:256-259` | M | Cambiar de **Arma** devuelve **Escudo** y baja el cooldown visible de la **Esquiva** |
| 14 | **Catalizador Elemental** | +35 % de **Combustión**, +1 objetivo de **Arco en Cadena** y +30 % de duración | `ELEMENTAL` es fijo: ninguna **Mejora** lo toca | `src/systems/ElementalStatus.ts`, `src/systems/RunBuildCatalog.ts:145-152` · `src/core/Constants.ts:489-506` | S | Con el rango puesto, el **Arco en Cadena** salta a un tercer **Hostil** y la **Combustión** pega 35 % más |

### Tanda 4 — El bucle de recompensa

| # | Falta | Neon Drift | Port hoy | Evidencia | Tam | Cómo se verifica |
|---|---|---|---|---|---|---|
| 15 | Las 12 **Mejoras Permanentes** con rangos | 12 **Mejoras** que duran la **Run**, de 1 a 3 rangos, con techos de motor: cadencia ≥0,3, **Esquiva** ≥0,25 y **Arma** ≥50 ms | 9 **Power-ups** temporizadas de 15 a 30 s, más una permanente ([ADR 0019](./adr/0019-mejoras-permanentes-con-rangos.md)) | `src/systems/RunBuildCatalog.ts:57-152`, `src/core/Constants.ts:266-288`, `366-408` · `src/core/Constants.ts:166-206`, `src/systems/LevelUp.ts:72-98` | L | La carta ofrece rangos, el rango se apila, el tope corta el multiplicador y el **HUD** deja de mostrar reloj |
| 16 | Las cuatro **Cápsulas Overdrive** | Hipercadencia, Triple Abanico a ±0,14 rad, Escudo Aegis y Pulso Imán; renovar mueve el vencimiento, nunca apila | Una sola: −35 % de cadencia, +20 % de daño y **Escudo** lleno durante 15 s | `src/systems/RunBuildCatalog.ts:247-272`, `src/systems/PowerUpStacking.ts:54-72` · `src/core/Constants.ts:421-426`, `src/game/Game.ts:883-885` | M | Recoger cada **Cápsula** cambia el estado publicado y dos iguales no duplican el multiplicador |
| 17 | Pulso Imán y fusión del **Botín** | El imán crece con la **Mejora** y la **Cápsula** Pulso Imán arrastra todo el **Botín** al instante; a menos de 36 px los **Créditos** se fusionan y al reciclar por el tope se pliegan en el más cercano | Imán fijo de 3,75 m, sin pulso y sin fusión | `src/systems/ArenaLoot.ts:57-90`, `143-193`, `200-226` · `src/systems/Loot.ts`, `src/core/Constants.ts:428-436` | M | Un Pulso Imán vacía la **Arena** y 20 **Créditos** a menos de 36 px se cuentan como uno sin perder valor |

### Tanda 5 — Alrededor del combate

| # | Falta | Neon Drift | Port hoy | Evidencia | Tam | Cómo se verifica |
|---|---|---|---|---|---|---|
| 18 | Overlay de rotación y fullscreen móvil | En portrait una capa tapa la pantalla con el mensaje; el primer toque pide fullscreen y el fallo es silencioso | No existe: 0 coincidencias de `orientation`/`portrait`/`fullscreen` | `src/systems/MobileBootstrap.ts:18-55`, `src/systems/RotateOverlay.ts:30-89` · `index.html`, `src/ui/ui.css` | S | Con viewport 390×844 y dedo, la capa de rotación aparece y el bucle está congelado |
| 19 | Récords persistidos y visibles | `{bestWave, bestTimeSec, runsPlayed}` en `neon-drift:meta`, en el pie del **Menú** y en el **Game Over** | La meta guarda solo monedas y niveles | `src/store/MetaProgress.ts:3-20`, `src/scenes/MenuScene.ts:636` · `src/store/MetaProgress.ts:19-30` | S | Al morir el récord sube y el pie del **Menú** lo muestra después de recargar |
| 20 | DPS en las tarjetas del **Menú** | Cada tarjeta muestra el DPS derivado de las constantes: 100, 111, 48, 73 y 48 | Muestra `DMG` y `CD` por separado | `src/weapons/Weapon.ts:45-68`, `src/scenes/MenuScene.ts:28-90` · `src/ui/MenuOverlay.ts:58-65` | S | Las cinco tarjetas muestran el DPS de la fórmula y cambian si cambia la constante |

## Lo que este documento corrige

La documentación del **Port** se contradecía a sí misma, así que la auditoría también arregla lo que estaba vencido.

| Documento | Decía | Dice ahora |
|---|---|---|
| `README.md` | **Paridad** completa, y un **Siguiente paso** que todavía pedía **Racha**, **Botín** y **Evoluciones**, ya implementadas | Paridad por mecánica con la brecha registrada acá, y el siguiente paso es esta lista |
| `docs/adr/0014-brecha-con-el-original.md` | Que la sacudida de cámara sí se portó | Que no se portó: 0 coincidencias en `src/` |
| `docs/reference-original.md` | 40 importadores de `Constants.ts` y 26 bloques con consumidores; «4 temas» de batalla | 38 importadores y 28 bloques —faltaban `GAME` y `LAYOUT`— y cuatro pistas de música, no cuatro temas visuales |
| `GLOSSARY.md` | **Paridad** completa, y un **Pilar** que no bloquea **Proyectiles**, contra su propia entrada de **Cobertura** | La brecha vive acá y el **Pilar** detiene **Proyectiles** de los dos bandos |

## Qué no dice este documento

- No re-tunea nada: los números se deciden en `Constants.ts` contra la escala del **Port**, no copiando los del original.
- No es un plan de implementación con tareas: es el inventario con orden y criterio de cierre.
- No validó **Feel** en runtime. La ausencia de cada mecánica está probada en el código; si una se siente distinto con la misma mecánica, eso pide playtest, que sigue siendo el pendiente abierto del **Port**.