# Neon Drift (2D) — referencia para el Port 3D

Inventario del juego original terminado, leído del código fuente en `participantes/jpyunism/src` (**59 archivos TypeScript, 17 437 líneas**, Phaser 4.2.1 + Arcade Physics, Vite 8, Vitest + Playwright). Todas las rutas de este documento son relativas a `participantes/jpyunism/` y las referencias son `archivo:línea`. El conteo sale de `find src -name '*.ts' | wc -l` y `find src -name '*.ts' -exec cat {} + | wc -l`.

El objetivo es replicar el contenido en el Port 3D (`neon-drift-3d`), no copiar la implementación: el original es 2D en píxeles y el Port es cenital en metros.

El juego creció mucho desde la versión anterior de este documento (30 archivos, 5 972 líneas). Lo marcado con **#85** o **#87** cambió en esas dos PRs — commits `4f45a71` y `150b742` —; lo no marcado sigue como estaba. Los ADR de `docs/adr/` (`0001` cobertura y rebote, `0002` mejoras permanentes vs botín, `0003` Drift Dash y sinergias) son la justificación de esos cambios y conviene leerlos antes de proponer alternativas.

> **Aviso transversal (corregido) — `src/core/Constants.ts` sí es hoy la fuente del tuning de gameplay.** El archivo pasó de 366 a **678 líneas y 35 bloques**, y lo importan **38 archivos** de `src/`. De esos bloques, 28 tienen consumidores reales (`GAME`, `LAYOUT`, `PLAYER`, `INPUT`, `DRIFT`, `ENEMY`, `WEAPON`, `ELEMENTAL`, `HOT_SWAP`, `KNOCKBACK`, `REBOUND`, `LOS`, `MAP`, `WAVE`, `ELITE`, `STEERING`, `LEVEL_UP`, `EVOLUTION`, `PICKUP`, `OVERDRIVE`, `COMBO`, `META`, `GAME_OVER`, `SETTINGS`, `PAUSE`, `CAMERA`, `FX`, `COLOR`). Lo que **sigue sin usarse** son los bloques de presentación y audio —`AUDIO` (`:392`), `HUD` (`:402`), `MENU` (`:455`), `POWERUP_SELECT` (`:524`), `GRID` (`:580`), `COIN_DROP` (`:588`), `TRAIL` (`:596`)— y algunas claves sueltas dentro de bloques usados: `WAVE.DIFFICULTY_WAVE_CAP`, `WAVE.DIFFICULTY_MULTIPLIER_PER_WAVE`, `WAVE.HORDE_MIXED_MIN/MAX`, `WAVE.HORDE_TANK_COUNT`, `WAVE.SPAWN_INTERVAL_MIN_MS`, `REBOUND.BASE_BOUNCES` y `REBOUND.BASE_PIERCES`. La UI sigue con números propios por tema. Regla para el Port: tomar los números de este informe (salen de la lógica ejecutable), no de un bloque marcado como muerto.

---

## Qué cambió con #85 y #87

| Sistema | Antes de las PRs | Ahora | PR | Ref |
|---|---|---|---|---|
| Cobertura | Los proyectiles atravesaban Pilares y muros | Los Pilares y muros bloquean; el rebote y la Línea de Visión los usan | **#87** | `src/systems/LineOfSight.ts`, `src/systems/ProjectileBounce.ts` |
| Dificultad | `difficultyMultiplier` se calculaba y nadie lo leía | HP/velocidad reales por oleada, goteo que se acelera y oleadas infinitas | **#87** | `src/systems/WaveSchedule.ts` |
| Subida de Nivel | 9 power-ups temporizados (15-30 s) | 12 Mejoras permanentes + 10 Evoluciones de Arma | **#87** | `src/systems/RunBuildCatalog.ts` |
| Botín | Monedas y curación acreditadas a distancia | Botín de Arena físico con imán, fusión y expiración | **#87** | `src/systems/ArenaLoot.ts` |
| Movilidad | Nada más que caminar y esquivar a pie | Drift Dash con i-frames, buffer y Esquive al Límite | **#87** | `src/systems/DriftDash.ts` |
| Arsenal dual | Cambiar de arma no daba nada | Hot-Swap con ventana de daño/empuje extra | **#87** | `src/systems/HotSwap.ts` |
| Elementos | No existían | Quemadura, Electrificado, Combustión y Arco en Cadena | **#87** | `src/systems/ElementalStatus.ts` |
| Élites | No existían | VELOZ, RÁFAGA y BLINDADO desde la oleada 3 | **#87** | `src/entities/EliteModifier.ts` |
| Aparición | El enemigo nacía ya activo | Telégrafo de 500 ms y aparición validada contra Pilares | **#85** | `src/systems/SpawnTelegraph.ts` |
| Racha | No existía | Multiplicador de Créditos por bajas consecutivas | **#87** | `src/systems/ComboTracker.ts` |
| Móvil | `FireButton` de radio 40 + zona muerta 0.2 | `DriftButton` + auto-disparo por stick derecho (zona muerta radial 0.15) | **#85/#87** | `src/systems/DriftButton.ts`, `src/core/InputVector.ts` |
| Presentación | Glow por objeto | 3 temas visuales, VFX acotados, sacudida y hit-stop | **#85/#87** | `src/core/Theme.ts`, `src/systems/CombatVfx.ts` |
| Reinicio | El loadout elegido se perdía | `GameOverScene` devuelve `weaponIds` a `GameScene` | **#85** | `src/scenes/GameOverScene.ts:798` |

---

## 1. Entidades enemigas y Élites

Tres arquetipos sobre una base común `Enemy` (`src/entities/Enemy.ts:31`), que aporta HP, velocidad, daño, cuerpo de física, glow, knockback, estados elementales, muerte y botín. La base fija el cuerpo en 20×20 (`src/entities/Enemy.ts:81`); Tank lo agranda a 32×32 (`src/entities/TankEnemy.ts:26`). El color de cada enemigo **no** sale de `Constants.ts` sino del tema activo (`col(theme().chaser)`, `src/entities/ChaserEnemy.ts:19`); `ENEMY.CHASER.tint` y compañía solo pintan el telégrafo de aparición (`src/systems/WaveManager.ts:18-22`).

**Muerte y recompensa (común).** `takeDamage()` escala el daño por Electrificado (`+20 %`) y por la resistencia BLINDADO de los Élites, resta HP y llama a `die()` al llegar a 0 (`src/entities/Enemy.ts:142-164`). `die()` deshabilita el cuerpo, emite `enemy-killed` con `{x, y, enemy}` y hace un tween de `alpha 0` / `scale 0.5` de 200 ms antes de destruirse (`:380-405`). `Enemy.dropLoot()` (1-3 monedas, 15 % de curar) **quedó muerto**: el botín real lo emite `ArenaLootManager` (ver §5), y `GameScene.dropLoot()` solo decide el rol del enemigo (`src/scenes/GameScene.ts:1914-1929`).

**Chaser** (`src/entities/ChaserEnemy.ts`): melee puro. Se lanza en línea recta con `physics.moveTo(...)` a su velocidad efectiva y rota hacia su vector (`:33-38`). Es el único sin comportamiento de distancia.

**Shooter** (`src/entities/ShooterEnemy.ts`): mantiene 200 px con banda muerta de ±20 (`:92-98`), siempre mira al jugador y **solo dispara con Línea de Visión** sobre los Pilares; si está obstruido cancela la carga y rodea en strafe (`:62-89`). Dispara cada 2500 ms, pero antes muestra un telégrafo de 400 ms: anillo de carga y línea de mira (`src/entities/ShooterAttack.ts:19-34`, `src/entities/ShooterEnemy.ts:114-144`). El proyectil va a 200 px/s, radio 5, y **se destruye al tocar muros o Pilares** (`:176-178`). El daño al jugador ya no está hardcodeado: sale de `ENEMY.SHOOTER_PROJECTILE_DAMAGE` (`src/scenes/GameScene.ts:343`).

**Tank** (`src/entities/TankEnemy.ts`): melee lento y pesado, cuerpo 32×32, resistencia a knockback 0.35 (`:27`) y barra de HP que aparece tras el primer golpe (`:48-73`). No tiene ataque a distancia.

**Élites (#87).** `Enemy.promoteToElite()` sube HP, escala el sprite, engorda el cuerpo, agranda el aura y dibuja anillo + barra compacta (`src/entities/Enemy.ts:110-136`, `:284-321`). Los tres modificadores viven en `src/entities/EliteModifier.ts:16-46`; el daño reducido del BLINDADO se aplica por encima del 50 % de HP (`:48-62`) y el Tirador RÁFAGA dispara tres proyectiles en abanico de 12° (`:64-74`). `WaveManager` garantiza 1 Élite desde la oleada 3 y 2 desde la 7, y nunca promueve un Tank a RÁFAGA: lo convierte a BLINDADO (`src/systems/WaveManager.ts:160-184`).

**Contacto con el jugador.** La colisión jugador-enemigo aplica `e.damage` (`src/scenes/GameScene.ts:328-333`); el jugador tiene 500 ms de invulnerabilidad tras cada golpe y el Drift Dash añade 200 ms propios (`src/entities/Player.ts:169-171,201`). El daño melee sigue siendo discreto por golpe, no continuo.

### Tabla — enemigos

| Tipo | HP | Velocidad | Daño | Cuerpo | Ataque | Cadencia | Tinte | Ref |
|---|---|---|---|---|---|---|---|---|
| Chaser | 15 | 110 px/s | 10 | 20×20 | melee (contacto) | — | tema (`chaser`) | `src/core/Constants.ts:69` |
| Shooter | 12 | 60 px/s | 8 | 20×20 | proyectil 200 px/s, r=5 | 2500 ms + 400 ms de carga | tema (`shooter`) | `:70`, `src/entities/ShooterEnemy.ts:102` |
| Tank | 80 | 40 px/s | 20 | 32×32 | melee (contacto) | — | tema (`tank`) | `:71`, `src/entities/TankEnemy.ts:26` |
| Shooter (distancia) | — | — | — | — | 200 px ± 20 | — | — | `src/entities/ShooterEnemy.ts:92-98` |

### Tabla — Élites (#87)

| Modificador | Etiqueta | HP | Velocidad | Escala | Knockback | Extra | Ref |
|---|---|---|---|---|---|---|---|
| `swift` | VELOZ | ×2.4 | ×1.35 | 1.22 | ×1 | — | `src/entities/EliteModifier.ts:18-26` |
| `burst` | RÁFAGA | ×2.4 | ×1 | 1.22 | ×1 | 3 proyectiles a 12° | `:27-35`, `:64-74` |
| `armored` | BLINDADO | ×2.4 | ×1 | 1.22 | ×0.5 | −25 % daño recibido sobre 50 % HP | `:36-45`, `:48-62` |

**Qué los distingue, en una frase:** Chaser presiona, Shooter controla espacio a 200 px con Línea de Visión, Tank absorbe; el Élite cambia cómo se mata, no cuánto pega.

---

## 2. Armas y Evoluciones

Base `Weapon` (`src/weapons/Weapon.ts:151-195`): `id`, `name`, `defaultDamage`, `damage`, `cooldown`, `range`, `knockback`, `lastFiredAt`; `canFire(time)` compara contra `cooldown` (`:180-182`); `fire(scene, x, y, angle, modifiers)` es abstracto (`:184-190`). Daño y cadencia son mutables: la meta-progresión y las Mejoras los recalculan en runtime desde una base inmutable capturada con `capturePowerUpBases()` (`src/entities/Player.ts:262-308`). El daño mostrado en el menú se deriva de `Constants.ts` con `computeWeaponDisplayDps()` (`src/weapons/Weapon.ts:45-68`).

El jugador lleva **exactamente dos armas** y alterna con Q, con 1/2 o con la rueda (`src/scenes/GameScene.ts:405-432`). La invariante de dos vive en `MenuScene.REQUIRED_PICKS` y en el payload del Game Over: `GameScene.init()` y `Player.equip()` aceptan cualquier array, y `switchWeapon()` solo alterna los índices 0 y 1. `tryFire()` dispara el arma activa si `canFire`, aplica los modificadores de Hot-Swap, el flag de Triple Abanico y Prisma de Disparo, y sintetiza el SFX (`src/entities/Player.ts:371-405`). No hay munición, recarga ni sobrecalentamiento: solo cadencia.

**Plasma** (`src/weapons/PlasmaGun.ts`): proyectil cyan rápido, daño 26, 260 ms, 620 px/s, alcance 460. Es el arma de referencia y el fallback del factory (`src/scenes/GameScene.ts:207-222`).

**Pulse** (`src/weapons/PulseRifle.ts`): tres perlas en abanico de ±11°, 5 de daño cada una, 135 ms, 580 px/s, alcance 270 (`:40-92`). DPS teórico alto solo si las tres impactan.

**Grenade** (`src/weapons/GrenadeLauncher.ts`): proyectil magenta a 380 px/s, daño 58, 1200 ms, alcance 340; explota al contacto o al fusible de 650 ms (`:72-74`). La explosión tiene radio 78 px, daña a **todos** los enemigos dentro del círculo y es idempotente por el flag `exploded` (`:81-170`); pasa por `resolveDetonatorHit` para detonar estados (`:229-251`).

**Electric** (`src/weapons/ElectricBeam.ts`): rayo instantáneo, sin proyectil. Dibuja la línea y daña a todo enemigo dentro de un cono de 12° y 290 px cada 55 ms, 4 de daño, aplicando Electrificado y knockback leve (`:51-134`). Usa un `Graphics` persistente en `scene.data` que `GameScene` limpia cada frame (`src/scenes/GameScene.ts:2193-2196`).

**Flamethrower** (`src/weapons/Flamethrower.ts`): proyectil naranja corto (340 px/s, alcance 250, 650 ms, daño 18) que al terminar —por impacto, por obstáculo o por alcance— deja una **Zona Ígnea** de radio 48 que dura 2400 ms y tickea cada 400 ms daño equivalente al 45 % del arma más Quemadura (`:105-200`; el cierre lo dispara `GameScene.terminateProjectile`, `src/scenes/GameScene.ts:1390-1417`). `Flamethrower.spawnFireZone` acepta `radiusScale`, `napalm` y `durationMultiplier`, que es lo que usan Napalm Cian y Chorro Presurizado.

**Resolución compartida.** El impacto proyectil-enemigo deduplica con un `Set` por proyectil (`registerProjectileHit`, `src/systems/ProjectileBounce.ts:14-23`), aplica daño, empuje y estados, y luego decide si el proyectil muere, busca un rebote dirigido (objetivo vivo no golpeado a ≤220 px con Línea de Visión), gasta una perforación o muere (`src/scenes/GameScene.ts:1494-1624`). El alcance se mide por distancia recorrida desde el origen, no por lifetime (`:2314-2362`). **Los proyectiles sí chocan con Pilares y muros** (§9), al contrario de lo que decía la versión anterior de este documento.

**Requisitos y desbloqueo:** no existen. Las cinco armas están disponibles desde la primera Incursión; el menú obliga a elegir dos (`src/scenes/MenuScene.ts:92`) y esa elección **sí** se conserva al reiniciar desde el Game Over (`src/scenes/GameOverScene.ts:798`).

### Tabla — armas

| Arma | Daño | Cadencia | Alcance | Vel. proyectil | Comportamiento | Empuje | Ref |
|---|---|---|---|---|---|---|---|
| Plasma | 26 | 260 ms | 460 px | 620 px/s | 1 proyectil recto | 70 | `src/core/Constants.ts:99` |
| Pulse | 5 ×3 | 135 ms | 270 px | 580 px/s | 3 perlas, ±11° | 45 | `:100-108` |
| Grenade | 58 | 1200 ms | 340 px | 380 px/s | AoE r=78, fusible 650 ms | 180 | `:109-117` |
| Electric | 4 | 55 ms | 290 px | instantáneo | cono ±12°, golpea a todos | 18 | `:118` |
| Flamethrower | 18 | 650 ms | 250 px | 340 px/s | zona r=48, 2400 ms, tick 400 ms al 45 % | 30 | `:119-130` |

### Tabla — Evoluciones de Arma (#87, `src/systems/RunBuildCatalog.ts:155-244`)

| Evolución | Arma | Efecto | Ref |
|---|---|---|---|
| Lanza Fotónica | Plasma | +40 % velocidad, +1 perforación, +25 % daño a Tanques y Élites | `src/core/Constants.ts:293-295` |
| Núcleo Nova | Plasma | Cada 3.er disparo genera pulso de 65 px al 80 % del daño | `:295-297` |
| Ráfaga Saturada | Pulse | 5 perdigones y knockback ×2 | `:298-299` |
| Choke Magnético | Pulse | Dispersión a ±5°, +35 % alcance, +25 % velocidad | `:300-302` |
| Carga de Racimo | Grenade | 3 micro-granadas de 42 px al 50 % del daño | `:303-306` |
| Pozo Gravitatorio | Grenade | Atrae Hostiles en 110 px (38 px por pull) antes de detonar | `:307-309` |
| Arco Bifurcado | Electric | Cono a ±18° y rayo secundario a 120 px al 65 % | `:310-312` |
| Sobretensión Crítica | Electric | Cada 6 impactos sobre el mismo Hostil: 32 de daño crítico | `:313-315` |
| Napalm Cian | Flamethrower | +45 % radio, +1500 ms de duración, ralentiza al 70 % | `:316-319` |
| Chorro Presurizado | Flamethrower | +3 perforaciones y hasta 3 Zonas Ígneas en vuelo | `:320-322` |

Cada Evolución ocupa **un solo rango** (`maxStacks: 1`), exige nivel 3 y solo aparece si esa arma está equipada (`src/systems/RunBuildCatalog.ts:309-326`).

---

## 3. Subida de Nivel: Mejoras permanentes

`LevelUpManager` (`src/systems/LevelUpManager.ts:61`) arranca en nivel 1 con 8 bajas (`src/core/Constants.ts:252-254`). Cada muerte suma 1; al alcanzar el umbral **pausa la escena**, ofrece hasta 3 cartas y, al resolverse, reanuda, sube el nivel, resetea el contador y suma 4 al requisito (`:85-124`, `:288-292`). La curva queda 8 → 12 → 16 → 20 … sin tope. Si el jugador cancela, igual sube de nivel pero no recibe nada (`:116-123`).

**Catálogo: 12 Mejoras permanentes (#87)** en `src/systems/RunBuildCatalog.ts:55-152`. Todas duran lo que dure la Incursión y se acumulan por rangos; `computeRunBuildStats()` recalcula todo desde bases inmutables para que ningún buff se componga dos veces (`:348-426`).

**UI de selección** (`src/ui/PowerUpSelect.ts`): overlay a pantalla completa con tres tarjetas lado a lado, título `SUBE NIVEL` / `¡SUBISTE DE NIVEL!` / `NIVEL nn` según el tema, teclas 1/2/3 y clic; también acepta las coordenadas del antiguo apilado vertical para no romper los E2E (`:18-24`, `:91-190`). Como la escena está pausada, escucha en `window`.

### Tabla — Mejoras permanentes

| ID | Nombre | Efecto por rango | Rangos | Ref |
|---|---|---|---|---|
| `kinetic-amp` | Amplificador Cinético | +18 % daño global | 3 | `src/systems/RunBuildCatalog.ts:57-64` |
| `cadence-servos` | Servos de Cadencia | −14 % enfriamiento | 3 | `:65-72` |
| `neon-thrusters` | Propulsores Neón | +12 % velocidad | 3 | `:73-80` |
| `aegis-capacitor` | Condensador Aegis | +30 Escudo máximo y +20 % recarga | 3 | `:81-88` |
| `magnet-field` | Campo Magnético | +55 px de imán y +15 % valor de Créditos | 2 | `:89-96` |
| `vector-bounce` | Rebote Vectorial | +1 rebote por proyectil | 2 | `:97-104` |
| `piercing-core` | Núcleo Perforante | +1 perforación por proyectil | 2 | `:105-112` |
| `split-prism` | Prisma de Disparo | +2 proyectiles laterales a ±8° al 65 % | 1 | `:113-120` |
| `chain-detonation` | Reacción en Cadena | Explosión al morir de 48 px y 14 de daño | 1 | `:121-128` |
| `phase-wake` | Estela de Fase | El Drift Dash deja 3 nodos eléctricos (1400 ms) | 1 | `:129-136` |
| `swap-turbine` | Turbina de Relevo | −25 % enfriamiento de Drift y Escudo al relevar | 2 | `:137-144` |
| `elemental-catalyst` | Catalizador Elemental | +35 % Combustión, +1 objetivo de Arco, +30 % duración | 1 | `:145-152` |

**Techos que aplica el motor:** el multiplicador de enfriamiento no baja de 0.3 (`src/systems/RunBuildCatalog.ts:366-369`), el del Drift no baja de 0.25 (`:383-386`), el enfriamiento de cada arma no baja de 50 ms (`:405-408`) y la Turbina de Relevo devuelve 10 de Escudo con 1 rango y 18 con 2 (`:387-392`).

---

## 4. Cápsulas Overdrive (#87)

Los efectos explosivos cortos ya no viven en la Subida de Nivel: son cápsulas físicas del Botín de Arena (§5) con 15 s de duración. `LevelUpManager.activateOverdrive()` las registra de forma apilable-no-multiplicativa (`src/systems/LevelUpManager.ts:222-242`) y el HUD muestra las activas.

### Tabla — cápsulas

| ID | Nombre | Efecto | Duración | Ref |
|---|---|---|---|---|
| `overdrive-frenzy` | Hipercadencia | −45 % enfriamiento y +20 % velocidad | 15 s | `src/systems/RunBuildCatalog.ts:248-253` |
| `overdrive-triple` | Triple Abanico | Dispara 3 copias en abanico de ±0.14 rad | 15 s | `:254-259`, `src/weapons/ShotPattern.ts:13-33` |
| `overdrive-aegis` | Escudo Aegis | Recarga el Escudo al 100 % y anula el próximo golpe | 15 s | `:260-265` |
| `overdrive-magnet` | Pulso Imán | Atrae todo el Botín de Arena al instante | instantáneo | `:266-271` |

---

## 5. Botín de Arena y Racha (#87)

**Botín físico.** `ArenaLootStore` mantiene el estado puro y `ArenaLootManager` sincroniza los `Graphics` (`src/systems/ArenaLoot.ts:45-227`, `src/systems/ArenaLootManager.ts:18-250`). Hay tres clases: Créditos, Células de Reparación y Cápsulas Overdrive. Los Créditos cercanos se **fusionan** a 36 px, el tope es 60 objetos activos y, al reciclar uno, su valor se pliega en el Crédito más cercano para no perder monedas (`src/systems/ArenaLoot.ts:57-90`, `:200-226`). La recogida es por radio de 20 px, con imán base de 90 px que se amplía con el Campo Magnético y con el Pulso Imán a 720 px/s (`:143-193`, `src/core/Constants.ts:326-349`). Los objetos expiran a los 20 s (28 s las cápsulas) y parpadean al final (`src/systems/ArenaLootManager.ts:184-193`).

**Racha.** `ComboTracker` (`src/systems/ComboTracker.ts:25`) sube un contador por baja con ventana de 4000 ms, lo extiende 2500 ms con cada Esquive al Límite y lo degrada si el golpe lo come el Escudo: si la Racha estaba en el primer o segundo tramo se reinicia, si estaba más arriba cae al tramo anterior (`:64-84`). El multiplicador se aplica al crédito recogido: `round(valor × racha × multiplicador de imán)` (`src/scenes/GameScene.ts:2218-2227`, `src/systems/ArenaLoot.ts:30-39`).

### Tabla — botín

| Clase | Valor | Aparición | Vida | Ref |
|---|---|---|---|---|
| Crédito | 1-3 normal, 5-9 Tanque, 10-16 Élite | siempre al morir | 20 s | `src/systems/ArenaLootManager.ts:78-84` |
| Célula de Reparación | +15 Vida | 10 % normal, 22 % bajo el 50 % de Vida | 20 s | `src/systems/ArenaLoot.ts:23-28` |
| Cápsula Overdrive | 1 cápsula aleatoria | 3 % en Horda, 35 % de Tanque, 100 % de Élite | 28 s | `src/systems/ArenaLootManager.ts:90-103` |

### Tabla — tramos de Racha

| Bajas | Multiplicador |
|---|---|
| 0 | ×1.0 |
| 5 | ×1.5 |
| 12 | ×2.0 |
| 22 | ×2.5 |
| 35 | ×3.0 |

Ref: `src/core/Constants.ts:360-370` (ventana 4000 ms, extensión 2500 ms).

---

## 6. Movilidad: Drift Dash, Esquive al Límite y Hot-Swap (#87)

**Drift Dash.** Máquina de estados pura (`src/systems/DriftDash.ts:47-204`): 180 ms de impulso a 560 px/s, i-frames de 200 ms, enfriamiento de 3000 ms y **buffer de 140 ms** para que pulsar la dirección y el dash en el mismo frame funcione (`:83-129`, `src/core/Constants.ts:55-65`). La dirección sale del vector de movimiento y, si la nave está quieta, de la última mira (`:28-41`). Se activa con SPACE o SHIFT y en táctil con el botón DRIFT (`src/scenes/GameScene.ts:434-457`). Durante el dash la nave deja estelas cada 45 ms y no puede atravesar Pilares ni muros: la colisión sigue siendo la de Arcade.

**Esquive al Límite.** Al pasar a ≤38 px de un Hostil o proyectil enemigo durante el dash (el radio del threat se suma al del enemigo), se cobra **una vez por dash**: devuelve 900 ms de enfriamiento, suma 6 de Escudo y extiende la Racha 2500 ms (`src/systems/DriftDash.ts:141-172`, `src/scenes/GameScene.ts:2296-2311`). Es la fuente de sustain de la movilidad, no un bono de daño.

**Hot-Swap.** Cambiar de arma con el enfriamiento listo abre una ventana de 1500 ms en la que el disparo inaugural pega **+35 % de daño y +50 % de empuje**; con el Eléctrico, que es continuo, la ventana se extiende 600 ms de ráfaga (`src/systems/HotSwap.ts:47-85`). El enfriamiento es de 2500 ms y la Turbina de Relevo lo reduce junto al del Drift. Con 1 rango restaura 10 de Escudo, con 2 restaura 18 (`src/entities/Player.ts:347-365`).

### Tabla — movilidad

| Parámetro | Valor | Ref |
|---|---|---|
| Duración / velocidad del dash | 180 ms / 560 px/s | `src/core/Constants.ts:56-57` |
| I-frames del dash | 200 ms | `:58` |
| Enfriamiento / buffer | 3000 ms / 140 ms | `:59`, `:51` |
| Radio de Esquive al Límite | 38 px + radio del threat | `:60` |
| Devolución de enfriamiento | 900 ms | `:61` |
| Escudo por Esquive | +6 | `:62` |
| Extensión de Racha | 2500 ms | `:63` |
| Ventana Hot-Swap | 1500 ms (2500 ms de enfriamiento) | `:155-156` |
| Bono Hot-Swap | +35 % daño, +50 % empuje | `:158-159` |

---

## 7. Sinergias elementales (#87)

Dos estados imprimen y el resto detona. `getWeaponElementalRole()` clasifica Lanzallamas como `burn`, Eléctrico como `shock` y todo lo demás como `detonator` (`src/systems/ElementalStatus.ts:13-21`).

**Quemadura** se aplica al impacto del Lanzallamas y en cada tick de Zona Ígnea; tickea 4 de daño cada 500 ms durante 3000 ms, escalado por el daño del arma y por el Catalizador (`src/systems/ElementalStatus.ts:66-109`, `:111-132`).

**Electrificado** se aplica con el Eléctrico, la Estela de Fase y el Arco: sube un 20 % el daño recibido durante 2500 ms (`:84-103`).

**Combustión** salta cuando un arma detonadora golpea a un Hostil **que está ardiendo**: 22 de daño en radio 56 px, con enfriamiento interno de 600 ms para que no entre en bucle (`:134-140`, `src/scenes/GameScene.ts:1852-1887`). Si alcanza a dos o más Hostiles dispara hit-stop.

**Arco en Cadena** salta cuando un detonador golpea a un Hostil **electrificado**: elige hasta 2 objetivos vivos y distintos a 150 px, ordenados por cercanía, y les pasa el 55 % del daño del impacto; enfriamiento interno de 450 ms (`src/systems/ElementalStatus.ts:27-52`, `:142-148`, `src/scenes/GameScene.ts:1889-1903`). El Catalizador suma un objetivo extra y +30 % de duración.

### Tabla — estados y reacciones

| Elemento | Imprime | Detona con | Duración | Daño / radio | Enfriamiento | Ref |
|---|---|---|---|---|---|---|
| Quemadura | Lanzallamas, Zona Ígnea | — | 3000 ms (tick 500 ms) | 4 por tick | — | `src/core/Constants.ts:139-141` |
| Electrificado | Eléctrico, Estela de Fase | — | 2500 ms | +20 % daño recibido | — | `:142-143` |
| Combustión | — | cualquier detonador sobre un Hostil ardiendo | — | 22 en 56 px | 600 ms | `:144-146` |
| Arco en Cadena | — | cualquier detonador sobre un Hostil electrificado | — | 55 % del impacto, 2 objetivos a 150 px | 450 ms | `:147-150` |

---

## 8. Oleadas, Hordas y dificultad (#87)

`WaveManager` (`src/systems/WaveManager.ts:36`) combina un **goteo** continuo con una **Horda** temática cada 25 s, y ahora **sí escala**.

**Goteo.** Cada aparición se reprograma con el intervalo de la oleada en curso (`:104-117`), que baja linealmente de 2800 ms (oleada 1) a 1150 ms (oleada 7) y después decae asintóticamente hacia un piso de 720 ms (`src/systems/WaveSchedule.ts:26-40`). Cada spawn es 60 % Chaser / 40 % Shooter, se sortea 100 px fuera de la cámara y se valida contra los Pilares (`isPointClearOfObstacles`, 12 intentos, 22 px de holgura) con barrido de borde como último recurso (`src/systems/WaveManager.ts:120-129`, `:260-360`).

**Telégrafo (#85).** Ningún enemigo nace activo: primero aparece un círculo del color del arquetipo que crece durante 500 ms; al completarse se crea la entidad y se le aplica la dificultad de la oleada en la que se **programó** (`src/systems/SpawnTelegraph.ts:22-56`, `src/systems/WaveManager.ts:231-254`). Así un spawn pendiente no puede colisionar ni hacer daño.

**Horda.** Cada 25 s sube la oleada, activa el perfil temático durante 10 s y avisa 3 s antes con `isHordeWarningActive` (`:70-77`, `:140-210`). Los perfiles rotan: ENJAMBRE CORAL, FUEGO CRUZADO y ESCOLTA ACORAZADA, con distinto número de unidades, proporción de Tiradores, Tanques y flanqueo por bordes (`src/systems/WaveSchedule.ts:70-112`).

**Dificultad.** `getEnemyHealthMultiplier()` da +12 % por oleada hasta la 7 (1.72×) y sigue sumando +10 % por oleada **sin techo**; `getEnemySpeedMultiplier()` empieza en la oleada 4, +2 % por oleada, con tope 1.20× (`src/systems/WaveSchedule.ts:46-68`). Ambas se aplican una sola vez por enemigo con `applyDifficulty()`, protegido contra doble aplicación al reanudar (`src/entities/Enemy.ts:97-107`).

### Tabla — oleadas

| Parámetro | Valor | Ref |
|---|---|---|
| Horda cada | 25 s | `src/core/Constants.ts:202` |
| Duración de la ventana de Horda | 10 s | `:201` |
| Aviso previo | 3 s | `:203` |
| Telégrafo de aparición | 500 ms, radio 18 px | `:204-205` |
| Intervalo de goteo | 2800 → 1150 ms (oleada 7) → piso 720 ms | `:206-210` |
| Mezcla del goteo | 60 % Chaser / 40 % Shooter | `:212` |
| Escalado de HP | +12 %/oleada hasta la 7, luego +10 %/oleada sin techo | `:219-220` |
| Escalado de velocidad | desde la oleada 4, +2 %/oleada, tope 1.20× | `:221-223` |
| Tope de enemigos vivos | 80 | `src/scenes/GameScene.ts:316` |
| Margen de aparición | 100 px fuera de cámara | `src/core/Constants.ts:211` |

### Tabla — perfiles de Horda

| Perfil | Unidades | Tanques | Proporción de Tiradores | Flanqueo | Ref |
|---|---|---|---|---|---|
| ENJAMBRE CORAL | 7 + 2 + ⌊(oleada−1)/2⌋ | 1 | 20 % | no | `src/systems/WaveSchedule.ts:84-92` |
| FUEGO CRUZADO | 7 + ⌊(oleada−1)/2⌋ | 1 | 55 % | sí | `:93-101` |
| ESCOLTA ACORAZADA | 7 + ⌊(oleada−1)/2⌋ | 2 + ⌊oleada/5⌋ | 40 % | no | `:102-110` |

Élites garantizados: 1 desde la oleada 3, 2 desde la 7 (`src/systems/WaveSchedule.ts:115-121`).

---

## 9. Arena, cobertura y trayectoria de proyectiles (#85/#87)

**Mapa** (`src/systems/MapGenerator.ts`): arena mínima de 1280×960 que **crece con el viewport** — `max(1280, ancho) × max(960, alto)` — y se reconstruye con colisionadores y grilla al redimensionar (`src/scenes/GameScene.ts:229-232`, `:511-551`). Cuatro muros de borde de 8 px y 15-25 Pilares de 24-32 px, con 60 px de separación entre sí, fuera del cuadrado central seguro de 400×400, por rechazo con hasta 30 intentos por Pilar (`src/systems/MapGenerator.ts:89-169`). Los Pilares llevan un glow con tween desfasado (`:151-166`).

**Cobertura.** Los Pilares y muros ahora **bloquean** a los tres bandos: la nave y los Hostiles colisionan, los proyectiles del jugador rebotan o terminan y los del Tirador se destruyen (`src/scenes/GameScene.ts:639-658`, `:1419-1492`). `LineOfSight` resuelve segmento contra AABB con Liang-Barsky (`src/systems/LineOfSight.ts:15-74`) y es lo que usan el Tirador para decidir si puede cargar y el rebote dirigido para no elegir un objetivo tapado.

**Rebote y perforación.** El rebote es dual: contra un Hostil busca el enemigo vivo no golpeado más cercano dentro de 220 px con Línea de Visión; contra un Pilar o muro refleja la velocidad por el eje de menor penetración y separa 2 px para no quedar dentro (`src/systems/ProjectileBounce.ts:29-137`, `src/scenes/GameScene.ts:1435-1492`). El número de rebotes y perforaciones sale solo de las Mejoras (`:1369-1388`), y un rebote limpia el `Set` de impactos para que el proyectil pueda volver a herir (`:1472`).

**Steering de Hostiles.** Separación tipo boids de radio 28 px y 55 px/s de empuje máximo, y deslizamiento tangencial alrededor de Pilares al 65 % de la velocidad (`src/systems/EnemySteering.ts:18-126`, `:66-126`). El Chaser y el Tank lo usan a través de `Enemy.stepFrame()`, que también aplica knockback con decaimiento y los ticks de Quemadura (`src/entities/Enemy.ts:215-282`).

### Tabla — mapa

| Parámetro | Valor | Ref |
|---|---|---|
| Arena base | 1280×960 px, crece al viewport | `src/scenes/GameScene.ts:229-232` |
| Grosor de muro | 8 px | `src/core/Constants.ts:184` |
| Pilares | 15-25 | `:188-189` |
| Tamaño de Pilar | 24-32 px | `:185-186` |
| Separación mínima | 60 px | `:187` |
| Zona segura central | 400×400 px | `:190` |
| Intentos máximos | 30 × cantidad de Pilares | `src/systems/MapGenerator.ts:100` |
| Holgura de aparición | 22 px, 12 intentos | `src/core/Constants.ts:224-225` |
| Grilla de fondo | por tema: rejilla de 48 px en Synthwave, hexágonos de radio 34 en Noir y puntos de 40 px en Comic | `src/scenes/GameScene.ts:943-1043` |

---

## 10. Tienda y meta-progresión

`MetaProgress` (`src/store/MetaProgress.ts`) persiste en `localStorage` bajo **`neon-drift:meta`** (`:20`) un objeto `{ coins, upgrades: { damage, speed, shield, regen, cadence }, bestWave, bestTimeSec, runsPlayed }`. Cada lectura valida y clampea (`:147-179`); los fallos de almacenamiento se tragan en silencio (`:34-53`).

**Moneda.** Los Créditos se recogen del Botín de Arena durante la Incursión y se **persisten solo al morir**, junto al récord de oleada y tiempo (`src/scenes/GameScene.ts:1931-1939`): salir por otra vía pierde lo del run.

**Precios.** Costo `100 · 2^nivel` y `-1` si ya está al máximo (`src/store/MetaProgress.ts:88-98`): 100, 200, 400, 800, 1600.

**Efectos** (`:189-224`, aplicados multiplicando sobre la instancia): daño +10 %/nivel (5), velocidad +8 %/nivel (3), Escudo +20/nivel (5), regen −15 % al delay con piso de 1000 ms (3), cadencia −8 % de enfriamiento con piso de 50 ms (5).

**Tienda.** Vive únicamente en la pantalla de Game Over: se abre con S, lista las cinco líneas con `[1]..[5]`, nivel, efecto y costo, compra con 1-5 y ESC cierra (`src/scenes/GameOverScene.ts:869-961`). No hay tienda en el menú ni desbloqueos de armas.

### Tabla — tienda

| Mejora | Niveles | Costos | Efecto por nivel | Tope | Ref |
|---|---|---|---|---|---|
| Damage | 5 | 100/200/400/800/1600 | +10 % daño | +50 % | `src/store/MetaProgress.ts:192-196` |
| Speed | 3 | 100/200/400 | +8 % velocidad | +24 % | `:198-201` |
| Shield | 5 | 100/200/400/800/1600 | +20 Escudo máx. | +100 | `:203-208` |
| Regen | 3 | 100/200/400 | −15 % delay de recarga | piso 1000 ms | `:210-216` |
| Cadence | 5 | 100/200/400/800/1600 | −8 % enfriamiento | piso 50 ms | `:218-223` |
| Clave | — | `neon-drift:meta` | `{coins, upgrades, bestWave, bestTimeSec, runsPlayed}` | — | `:20` |

---

## 11. Escenas y flujo

`src/main.ts:9-38` registra `[MenuScene, GameScene, GameOverScene]` con `Phaser.AUTO`, `Phaser.Scale.RESIZE`, `pixelArt`/`roundPixels`, física arcade sin gravedad y hasta 4 punteros. Antes de crear el juego carga el tema persistido y después calienta las webfonts y repinta todos los textos para que el arranque no se bloquee (`:37-102`). `installTestBridge()` solo se monta en desarrollo (`:40-42`). No hay escena de ajustes: `SettingsPanel` es un overlay reutilizable que se monta en el menú y en la pausa.

**MenuScene** (`src/scenes/MenuScene.ts`): música de menú en cross-fade de 1000 ms (`:134`), cinco tarjetas de arma con DPS calculado de `Constants.ts` (`:30-82`), selección de exactamente dos (`REQUIRED_PICKS = 2`, `:92`) con Enter o clic arrancando `GameScene` con `{weaponIds}` (`:1964-1965`), panel de ajustes con ESC (`:1742-1762`) y pie `MEJOR RACHA: OLEADA n · s · PARTIDAS: n` (`:636`).

**GameScene** (`src/scenes/GameScene.ts`): `init()` recibe `weaponIds` antes de `create()` (`:196-200`), con default Plasma+Pulse (`:127`). `create()` genera texturas por tema, construye mapa y grilla, crea al jugador con glow, arranca la cámara con `startFollow(player, true, 0.1, 0.1)`, elige una de las cuatro pistas de música de batalla, crea los grupos (80 enemigos / 60 proyectiles / 30 enemigos), cablea colisiones, `WaveManager`, `LevelUpManager`, botín, input de teclado y ratón, controles táctiles, HUD y overlays (`:224-506`). `update()` resuelve movimiento y mira, dash, disparo (auto en táctil por deflexión del stick derecho, puntero en escritorio), enemigos, culling de proyectiles, botín, look-ahead de cámara y HUD (`:2118-2269`). ESC congela `time`, `anims` y `physics.world` y monta el overlay de pausa con botón Resume y el panel de ajustes (`:1998-2116`).

**GameOverScene** (`src/scenes/GameOverScene.ts`): recibe `{runCoins, waveReached, levelReached, weaponIds, timeSec, kills}` (`:16-19`, `src/scenes/GameScene.ts:1950-1957`), muestra TIEMPO / OLEADA / NIVEL / ABATIDOS, el récord personal y los atajos `[R]`, `[M]`, `[S]` (`:248-312`). R reinicia **con el mismo loadout** (`:798`), M vuelve al menú, S abre la tienda. La música de batalla sobrevive porque `GameScene` la suelta con `detach()` antes de cambiar de escena (`src/scenes/GameScene.ts:1944`).

### Tabla — escenas

| Escena | Contenido | Entradas | Salidas | Ref |
|---|---|---|---|---|
| MenuScene | Título, 5 tarjetas, instrucción, récord, ajustes | clic, Enter, ESC | `GameScene{weaponIds}` | `src/scenes/MenuScene.ts:134-1965` |
| GameScene | Arena, nave, Hordas, botín, HUD, pausa | WASD, mouse, Q/1/2, SPACE/SHIFT, ESC | `GameOverScene{…}` | `src/scenes/GameScene.ts:224-1958` |
| GameOverScene | Resumen, récord, atajos, tienda | R, M, S, 1-5, ESC | `GameScene`, `MenuScene` | `src/scenes/GameOverScene.ts:71-1051` |
| SettingsPanel (overlay) | Volumen, mute, tema visual, sacudida | arrastre, clic, T | `hide()` | `src/ui/SettingsPanel.ts:91-511` |

---

## 12. Controles táctiles (#85/#87)

Todo se instancia siempre en `GameScene.create()` y se muestra solo si hay touch (`'ontouchstart' in window || navigator.maxTouchPoints > 0`, `src/scenes/GameScene.ts:165-167`). El `FireButton` **desapareció**: lo reemplazan el auto-disparo por stick derecho y un `DriftButton` dedicado (`src/systems/DriftButton.ts`, borrado de `FireButton.ts` en #87).

**Joysticks** (`src/systems/VirtualJoystick.ts`): dos, de radio 50, el izquierdo mueve y el derecho apunta; cada uno responde solo a su mitad de pantalla, se recentra en el dedo y clampéa el thumb al radio (`:70-125`). Ambos ignoran los puntos que ocupa la UI táctil (pausa, panel de armas y botón DRIFT) mediante `isExcludedPoint` (`src/scenes/GameScene.ts:458`, `:624-632`).

**Mezcla con teclado.** La zona muerta es **radial** de 0.15 y se reescala suavemente, sin recortar diagonales (`src/core/InputVector.ts:24-37`); el stick analógico gana al teclado cuando está activo (`:50-62`). El apuntado conserva la última dirección no nula, así que soltar el stick no gira el arma (`:65-79`). El auto-disparo salta cuando el stick derecho supera 0.35 (`:42-47`, `src/scenes/GameScene.ts:2200-2205`).

**Botón DRIFT** (`src/systems/DriftButton.ts`): círculo de radio 36 con etiqueta `DRIFT`, captura su propio `pointer.id` para no robar toques al stick y dibuja el anillo de enfriamiento; `consumePressed()` devuelve `true` una sola vez por presión (`:73-134`).

**Fullscreen y orientación.** `MobileBootstrap` fija `landscape`, trata `FULLSCREEN_FAILED` como no-op y pide fullscreen en el primer `pointerup` táctil, ocultando el cartel `#fs-prompt` (`src/systems/MobileBootstrap.ts:18-55`; el cartel está en `index.html:61-64`). `RotateOverlay` tapa todo en portrait con profundidad 9999 y el mensaje `Please rotate your device` / `Landscape mode required` (`src/systems/RotateOverlay.ts:38-89`).

### Tabla — controles táctiles

| Elemento | Posición | Tamaño | Activación | Ref |
|---|---|---|---|---|
| Joystick mover | `(120, h−120)` | radio 50 | mitad izquierda | `src/core/Constants.ts:45-47` |
| Joystick apuntar | `(w−120, h−120)` | radio 50 | mitad derecha | `:45-47` |
| Botón DRIFT | `(w−60, h−200)` | radio 36 | toque dentro del círculo | `:48-50` |
| Zona muerta | — | 0.15 radial | — | `:43` |
| Umbral de auto-disparo | — | 0.35 | — | `:44` |
| Buffer de dash | — | 140 ms | — | `:51` |
| Detección touch | — | — | `ontouchstart` / `maxTouchPoints` | `src/scenes/GameScene.ts:165-167` |
| Orientación | — | — | portrait → overlay | `src/systems/RotateOverlay.ts:30-36` |

---

## 13. Audio

Dos capas independientes: **música** con `AudioManager` sobre el `SoundManager` compartido de Phaser, y **SFX** sintetizados por WebAudio.

**Música.** `AudioManager` es un wrapper por escena (`src/audio/AudioManager.ts:68`). `play()` respeta el bloqueo de autoplay esperando `unlocked` y hace fade-in opcional (`:86-126`). `crossFadeTo()` es el camino normal: 1000 ms lineales por defecto, bajando el tema anterior y subiendo el nuevo (`:150-188`). `detach()` suelta el tema sin cortarlo para que sobreviva al cambio de escena — así la música de batalla sigue en el game over (`:242-251`, usado en `src/scenes/GameScene.ts:1944`). Temas: `menu-music` y `battle-1..4` al azar por Incursión (`src/core/Constants.ts:397-398`, `src/scenes/GameScene.ts:185-190`).

**Volumen y mute.** `AudioSettings` persiste `{volume, muted}` en `localStorage` bajo **`neon-drift:audio`**, con volumen clampeado a [0,1] y defaults `0.5` / `false` (`src/store/AudioSettings.ts:21-26`). El mute se aplica a `scene.sound.mute`, que es global (`src/audio/AudioManager.ts:80-82`, `:215-218`). El slider del panel va en pasos de 0.05, aplica el volumen en vivo y **debouncea el guardado 100 ms** (`src/core/Constants.ts:563-564`, `src/ui/SettingsPanel.ts`). Ya **no** hay botón `[MUTE]` en el HUD: el mute vive solo en el panel de ajustes y sí persiste. Los cuatro valores de `AUDIO` en `Constants.ts` no se importan: los números reales están duplicados en `AudioSettings` y `AudioManager`.

**SFX.** `playWeaponSfx()` sintetiza un blip con pitch por arma, jitter de ±7 %, decaimiento exponencial y ruteo por `sound.destination` (`src/audio/WeaponSfx.ts:80-129`). El Eléctrico está limitado a un blip cada 120 ms (`:94-103`). `playCombatCue()` agrega 11 señales de combate (`hit`, `kill`, `ricochet`, `obstacle`, `drift`, `nearMiss`, `hotSwap`, `combustion`, `arcChain`, `pickup`, `overdrive`) con recorte a 45 ms salvo las de movilidad (`:131-200`).

### Tabla — audio

| Parámetro | Valor | Ref |
|---|---|---|
| Clave persistida | `neon-drift:audio` | `src/store/AudioSettings.ts:21` |
| Defaults | volumen 0.5, mute off | `:23-26` |
| Pasos del slider | 0.05 | `src/core/Constants.ts:563` |
| Debounce de guardado | 100 ms | `:564` |
| Cross-fade | 1000 ms lineal | `src/audio/AudioManager.ts:153` |
| Tracks | 1 menú + 4 batalla | `src/core/Constants.ts:397-398` |
| Pitch Plasma / Pulse / Grenade / Flame / Electric | 520 / 880 / 200 / 160 / 1100 Hz | `src/audio/WeaponSfx.ts:43-49` |
| Duración del blip | 0.07 s (0.12 s el Lanzallamas) | `:108` |
| Ganancia del blip | 0.18 | `:121` |
| Jitter de pitch | ±7 % | `src/core/Constants.ts:647` |
| Recorte de señales de combate | 45 ms | `:648` |

---

## 14. Presentación: temas, VFX y ajustes (#85/#87)

**Tres temas visuales** — Synthwave, Neon Noir y Comic Juice — en `src/core/Theme.ts:98-288`, persistidos en `localStorage` bajo **`neon-drift:theme`** (`:290`). Cambiar de tema repinta la escena en vivo, sin reiniciar la Incursión: texturas, tintes, grilla, HUD y botín se reconstruyen (`src/scenes/GameScene.ts:1277-1358`). `VISUAL_TOKENS` expone los roles de color/tipografía del tema activo para que la UI no cablee colores (`src/ui/VisualTokens.ts:12-52`).

**Overlay de pantalla.** `ScreenFx` dibuja un único `Image` con CanvasTexture por tema: scanlines + viñeta en Synthwave, grano fino en Noir, halftone en Comic (`src/ui/ScreenFx.ts:10-65`).

**Feedback de combate.** `CombatVfx` acumula partículas, destellos y etiquetas flotantes con **techos duros** para que el disparo sostenido no infle la lista de objetos: 80 partículas, 8 etiquetas, flash de 60 ms (`src/systems/CombatVfx.ts:12-302`, `src/core/Constants.ts:627-649`). El juego agrega hit-stop de 30 ms con recorte de 220 ms y sacudida de cámara, ambos **desactivables** (`src/scenes/GameScene.ts:1773-1788`, `:1906-1912`). El mismo ajuste de sacudida apaga además el hit-stop y el look-ahead de la cámara (`:1777`, `:2239`): no es solo sacudida.

**Ajustes.** `SettingsStore` persiste `{screenShake}` en **`neon-drift:settings`** y arranca apagado si el sistema pide movimiento reducido (`src/systems/SettingsStore.ts:24-41`, `src/core/Constants.ts:549-551`). El panel lo togglea con clic o con la tecla T (`src/ui/SettingsPanel.ts:285-315`).

### Tabla — presentación

| Elemento | Valor | Ref |
|---|---|---|
| Temas | 3 (synthwave, noir, comic) | `src/core/Theme.ts:98-288` |
| Clave del tema | `neon-drift:theme` | `:290` |
| Clave de ajustes | `neon-drift:settings` | `src/core/Constants.ts:550` |
| Sacudida por defecto | sí, salvo `prefers-reduced-motion` | `src/systems/SettingsStore.ts:35-41` |
| Techo de partículas | 80 | `src/core/Constants.ts:628` |
| Techo de etiquetas flotantes | 8 | `:631` |
| Hit-stop | 30 ms, recorte 220 ms | `:629-630` |

---

## 15. Port a 3D

- **Se porta tal cual (como diseño, no como código):** los tres arquetipos y su IA (perseguir, mantener 200 px con Línea de Visión, avanzar), la tabla de las cinco armas con sus relaciones daño/cadencia/alcance, la curva 8/+4 con 3 cartas de 12 Mejoras y 10 Evoluciones, las cuatro Cápsulas Overdrive, el Botín de Arena con sus tres clases y la Racha, los cinco ejes de la tienda, el flujo Menú → Incursión → Game Over con tienda, y el esquema de audio (música por escena, cross-fade, mute persistido).
- **Factor de escala:** el cuerpo del Jugador 2D mide 24 px (`src/core/Constants.ts:33`) y en el Port mide 1 m de diámetro, así que **1 m ≈ 24 px** (1 px ≈ 0.042 m). Aplicado: velocidades de Hostiles 40-110 px/s → 1.7-4.6 m/s; la nave 200 px/s → 8.3 m/s y el Drift 560 px/s → 23.3 m/s; proyectiles 340-620 px/s → 14.2-25.8 m/s; alcances 250-460 px → 10.4-19.2 m; explosión de granada 78 px → 3.25 m; Zona Ígnea 48 px → 2 m; Combustión 56 px → 2.3 m; Arco 150 px → 6.25 m; Núcleo Nova 65 px → 2.7 m; Pilares 24-32 px → 1.0-1.3 m; arena 1280×960 px → 53.3×40 m (la Arena del Port, 64×48, es un 44 % más grande en área).
- **Cámara cenital:** todo lo que en 2D era un sprite plano necesita volumen legible desde arriba. El cono de Eléctrico (±12°, ±18° con Arco Bifurcado) pasa a ser una cuña sobre el piso, la Zona Ígnea un disco, la granada una esfera/columna de 3.25 m, el Pozo Gravitatorio un vórtice de 4.6 m y los Pilares deben leerse por silueta o contorno porque tapan lo que está detrás — y ahora **también bloquean proyectiles**, así que la cobertura es contenido, no decorado.
- **Apuntado:** el original apunta con mouse o stick derecho en 360° y dispara por frame; en 3D el mismo gesto requiere un plano de apuntado (`y=0`) y barrido de proyectiles, así que el *feel* de precisión se revalida, no se traduce.
- **Cambia de comportamiento, no de número:** el daño melee sigue siendo discreto por golpe con 500 ms de i-frames más empuje (`src/entities/Player.ts:169-201`); el Port usa DPS de contacto continuo, que hay que reemplazar o justificar añadiendo knockback, o Chaser y Tank no se van a sentir distintos.
- **Requiere rediseño:** la aparición por borde de cámara depende de un viewport fijo; con cámara de seguimiento y Arena de 64×48 el spawn debe ser por distancia al Jugador y las Oleadas por limpieza, como ya hace el Port. La Racha y el Botín de Arena sí son portables tal cual porque solo dependen de distancias y tiempos.
- **No portar:** la UI en píxeles y el escalado por `scaleFactor` (reemplazados por HUD DOM), los tweens de glow por objeto, el canvas que crece con el viewport, y las tarjetas de selección de armas si el Port mantiene un loadout fijo.
- **Dejar afuera hasta que haya razón:** hit-stop y sacudida de cámara ya existen en el original y son baratos de portar; lo que conviene postergar es el esquema de tres temas visuales, que en 3D implica duplicar materiales y luces. Táctil y `RotateOverlay` solo cuando exista decisión de soportar móvil.
- **Bugs del original que siguen vivos (no heredar):** `Enemy.dropLoot()` y el singleton `gameState` son código muerto; `tempShieldActive` se lee pero ya nadie lo activa; los bloques de UI de `Constants.ts` y ocho claves sueltas no tienen consumidores.

---

## 16. Contradicciones doc ↔ código (gana el código)

| Lo que decía este documento | Lo que hace el código hoy | Ref |
|---|---|---|
| 30 archivos / 5 972 líneas | 59 archivos / 17 437 líneas | `find` + `wc -l` |
| `Constants.ts` no es la fuente real de tuning; solo se importan `GAME` y `LAYOUT` | 678 líneas, 35 bloques, importado por 38 archivos; la UI sí queda fuera | §Aviso |
| Los proyectiles no colisionan con Pilares ni muros | Rebotan o terminan; los del Tirador se destruyen | `src/scenes/GameScene.ts:639-658` |
| El daño del proyectil enemigo está hardcodeado en 8 | Sale de `ENEMY.SHOOTER_PROJECTILE_DAMAGE` | `src/scenes/GameScene.ts:343` |
| `difficultyMultiplier` se calcula y nadie lo lee; el goteo nunca se acelera | Se aplican HP y velocidad por enemigo y el intervalo se reprograma en cada spawn | `src/systems/WaveManager.ts:104-117`, `:246-249` |
| Triple Shot es código muerto | Es la Cápsula Triple Abanico y `Player.tryFire` la lee | `src/entities/Player.ts:383`, `src/weapons/ShotPattern.ts:13-33` |
| El botón `[MUTE]` del HUD no persiste | No existe en el HUD; el mute vive en el panel y persiste | `src/ui/SettingsPanel.ts:248-278` |
| Reiniciar desde Game Over pierde el loadout | Se devuelve `weaponIds` | `src/scenes/GameOverScene.ts:798` |
| 9 power-ups de 15-30 s | 12 Mejoras permanentes + 10 Evoluciones + 4 Cápsulas | `src/systems/RunBuildCatalog.ts:55-272` |
| `FireButton` de radio 40 y zona muerta 0.2 | Botón DRIFT de radio 36, zona muerta radial 0.15 y auto-disparo a 0.35 | `src/systems/DriftButton.ts`, `src/core/InputVector.ts:24-47` |
| Granada: fusible 500 ms, explosión de 60 px | Fusible 650 ms, explosión de 78 px | `src/core/Constants.ts:114-115` |
| Eléctrico: 5 de daño, 50 ms, 300 px | 4 de daño, 55 ms, 290 px | `:118` |
| El jugador solo tenía velocidad y escudo | Además Drift Dash, Hot-Swap, Racha, imán y valor de Crédito | `src/entities/Player.ts:48-52` |

