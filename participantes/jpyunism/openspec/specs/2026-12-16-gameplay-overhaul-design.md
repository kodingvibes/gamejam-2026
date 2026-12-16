# Neon Drift — Especificación de Jugabilidad v2

**Fecha:** 2026-12-16
**Rama:** `feat/neon-drift-jugabilidad`
**Alcance:** `participantes/jpyunism/`
**Documentos relacionados:** [GLOSSARY.md](../../GLOSSARY.md), [ADR-0001](../../docs/adr/0001-cobertura-solida-y-rebote-dual.md), [ADR-0002](../../docs/adr/0002-mejoras-permanentes-vs-botin-espacial.md), [ADR-0003](../../docs/adr/0003-drift-dash-sinergias-elementales-y-auto-disparo-movil.md)

---

## 1. Objetivo

Transformar *Neon Drift* de un prototipo funcional con techos tempranos de dificultad y armas desbalanceadas en un *twin-stick arena survival roguelite* táctico, expresivo y rejugable. Conserva el motor Phaser 4.2, el arsenal de cinco armas, los tres temas visuales (*Synthwave*, *Neon Noir*, *Comic Juice*) y la **Tienda de Meta-Progresión** de cinco líneas, mientras resuelve bugs de combate activos e introduce **Drift Dash**, sinergias elementales + **Hot-Swap**, **Mejoras de Nivel** permanentes con **Evoluciones de Arma**, **Botín de Arena** físico, **Racha**, escalado continuo de **Oleadas**, **Élites** y controles móviles *twin-stick* sin conflictos táctiles.

Todos los valores numéricos, tiempos, radios y colores se definen en `src/core/Constants.ts`.

---

## 2. Pilar 0 — Integridad de Combate, Cobertura en Pilares, Audio y Paridad de UI

### 2.1 Reparación del Lanzallamas y Zona Ígnea
- **Daño escalado**: El proyectil de `Flamethrower` utiliza `this.damage` (afectado por la **Tienda de Meta-Progresión**, **Mejoras de Nivel** y **Hot-Swap**) y su **Zona Ígnea** calcula el daño por pulso de forma proporcional: `Math.max(1, Math.round(weaponDamage * FLAMETHROWER.ZONE_TICK_RATIO))` (`0.45`).
- **Despliegue fiable**: La **Zona Ígnea** se genera tanto cuando el proyectil impacta contra un **Hostil** como cuando alcanza su alcance máximo o colisiona contra un **Pilar** o muro (una sola vez por proyectil mediante marca `zoneSpawned`).
- **Estado**: Cada impacto directo o pulso de **Zona Ígnea** aplica **Quemadura** al **Hostil**.

### 2.2 Deduplicación de impactos y Rebote dual (ADR-0001)
- **Identificador de impacto por proyectil**: Cada instancia de proyectil mantiene un `Set<Enemy>` (o conjunto por ID interno de **Hostil**) de objetivos ya dañados en ese tramo.
  - Con **Perforación**, el proyectil atraviesa hasta `maxPierces` **Hostiles** distintos sin aplicar daño en *frames* consecutivos mientras cruza la hitbox de un mismo objetivo.
- **Rebote dual**:
  - **Contra Hostil**: al impactar un enemigo con cargas de **Rebote** disponibles (`bouncesRemaining > 0`), el proyectil busca al **Hostil** vivo no contenido en `hitEnemies` más cercano dentro de `REBOUND.SEEK_RADIUS_PX = 220`, reorienta su velocidad hacia él, reinicia `originX`/`originY` para no morir por alcance en el siguiente *frame* y decrementa `bouncesRemaining`. Si no hay objetivo válido en rango, continúa con reflexión tangencial/inversa o termina.
  - **Contra Pilar o muro**: al colisionar contra un cuerpo estático de `obstacles` con `bouncesRemaining > 0`, invierte la componente normal de velocidad (`blocked.left`/`right` → `vx = -vx`; `blocked.up`/`down` → `vy = -vy`), separa 2 px fuera del borde para evitar doble choque inmediato, reinicia `originX`/`originY` y decrementa `bouncesRemaining`. Si `bouncesRemaining === 0`, el proyectil se destruye (o detona si es granada / despliega **Zona Ígnea** si es lanzallamas).

### 2.3 Cobertura sólida en Pilares y Spawns válidos
- **Colisión proyectiles ↔ Pilares**: Tanto `projectiles` como `enemyProjectiles` colisionan contra `obstacles` en `GameScene`. Los **Pilares** y muros detienen proyectiles aliados y enemigos (salvo **Rebote** en disparos aliados).
- **Spawns libres de obstáculos**: `WaveManager.pickSpawnPosition()` valida cada punto candidato contra los rectángulos AABB de los **Pilares** y el margen de muros de la **Arena** (mínimo `28 px` de despeje radial, hasta 12 reintentos antes de usar un punto seguro del borde interior). Ningún **Telégrafo** aparece incrustado dentro de un **Pilar**.

### 2.4 Audio, Teclado, Resize y Catálogo del Menú
- **Claves estables en `WeaponSfx`**: El diccionario de tonos y throttle se indexa por `weapon.id` estable (`"PlasmaGun"`, `"PulseRifle"`, `"GrenadeLauncher"`, `"ElectricBeam"`, `"Flamethrower"`) en vez del nombre traducido, restaurando el timbre propio de cada arma y el límite de `120 ms` de `ElectricBeam`.
- **Variación y SFX complementarios**: Todo disparo aplica una variación de *pitch* aleatoria de `±7%` (`0.93`–`1.07`) para evitar fatiga auditiva, y se agregan síntesis Web Audio ligeras y acotadas para impacto, baja, **Drift Dash**, **Esquive al Límite**, **Hot-Swap**, recogida de **Crédito**/**Célula de Reparación**/**Cápsula Overdrive** y detonación elemental.
- **Cambio de arma ampliado**: Además de `Q` y tocar los slots del HUD, las teclas `1`, `2` y la rueda del ratón (`wheel`) alternan entre **Arma Activa** y **Arma en Reserva**.
- **Resize seguro**: `GameScene.handleResize()` actualiza límites de física, cámara, **Pilares**, cuadrícula y overlay sin reiniciar `runStartedAt` ni `totalKills`.
- **Estadísticas fieles en `MenuScene`**: Las tarjetas de armas calculan y muestran el DPS efectivo real de cada arma (corrigiendo `PulseRifle` de `24` al valor real según `3 × damage / cooldown`) junto con sus barras visuales.

---

## 3. Pilar 1 — Movilidad Firma (*Drift Dash*) y Sinergia Dual de Armas

### 3.1 Drift Dash y Esquive al Límite (ADR-0003)
- **Activación**: `SPACE` o `SHIFT` en escritorio; botón táctil dedicado `DRIFT` en móvil.
- **Parámetros base** (`DRIFT` en `Constants.ts`):
  - `DURATION_MS`: `180`
  - `SPEED_PX_S`: `560` (~`100 px` de desplazamiento en 180 ms)
  - `IFRAMES_MS`: `200` (inmunidad frente a contacto con **Hostiles** y proyectiles enemigos)
  - `COOLDOWN_MS`: `3000`
  - `NEAR_MISS_RADIUS_PX`: `38`
  - `NEAR_MISS_CD_REFUND_MS`: `900`
  - `NEAR_MISS_SHIELD_GAIN`: `6`
  - `NEAR_MISS_COMBO_EXTEND_MS`: `2500`
- **Dirección y física**: Toma el vector de movimiento normalizado del jugador; si está quieto, usa `lastAimDirection`. Mantiene colisión física con `obstacles` y límites de la **Arena** (desliza sobre **Pilares** y muros sin atravesarlos). Emite una estela de 4–5 fantasmas/trazos en los colores del tema activo.
- **Esquive al Límite**: Si durante la ventana activa de **Drift Dash** el jugador cruza a `<= 38 px` del borde de algún **Hostil** vivo o proyectil enemigo (máximo 1 activación por dash), reduce el enfriamiento restante en `900 ms`, recupera `+6` de **Escudo** (sin exceder el máximo), extiende `+2500 ms` el temporizador de **Racha** y dispara un destello/pulso sonoro distintivo.

### 3.2 Rebalanceo de las 5 Armas
| Arma (`id`) | Rol táctico | Daño base | Cooldown | DPS base | Alcance | Velocidad / Cono | Knockback | Efecto elemental / especial |
|---|---|---:|---:|---:|---:|---|---:|---|
| `PlasmaGun` | Precisión medio-largo alcance | `26` | `260 ms` | `100` | `460 px` | `620 px/s` | `70` | Detona **Combustión** y **Arco en Cadena** |
| `PulseRifle` | Ráfaga corta distancia (`3` perdigones, `±11°`) | `5` ×3 (`15`) | `135 ms` | `111` (a quemarropa) | `270 px` | `580 px/s` / `11°` | `45` | Detona **Arco en Cadena** y **Combustión** (en corta distancia) |
| `GrenadeLauncher` | Artillería AoE pesada | `58` | `1200 ms` | `48` (mono) / `190+` (grupo) | `340 px` | `380 px/s` · radio `78 px` · mecha `650 ms` | `180` | Gran detonación de **Combustión** y **Arco en Cadena** |
| `ElectricBeam` | Control continuo en cono y amplificador | `4` / tick | `55 ms` | `73` (multi-objetivo) | `290 px` | Cono `±12°` | `18` | Aplica **Electrificado** (`2500 ms`: `+20%` daño recibido) |
| `Flamethrower` | Negación de área y daño sostenido | `18` impacto + `8` / `400 ms` zona | `650 ms` | `~48` directo + DoT AoE | `250 px` | `340 px/s` · **Zona Ígnea** `48 px` (`2400 ms`) | `30` | Aplica **Quemadura** (`3000 ms`: `4` daño cada `500 ms`) |

### 3.3 Reacciones Elementales Cruzadas y Hot-Swap
- **Quemadura**: Inflige `4` de daño cada `500 ms` durante `3000 ms` (escalado con multiplicadores globales de daño).
  - **Combustión**: Al impactar a un **Hostil** bajo **Quemadura** con `PlasmaGun`, `GrenadeLauncher` o `PulseRifle`, detona una onda térmica de `56 px` que inflige `22` de daño en área (con *cooldown* interno de `600 ms` por objetivo para evitar bucles infinitos).
- **Electrificado**: Dura `2500 ms` y aumenta un `+20%` todo el daño recibido por el **Hostil**.
  - **Arco en Cadena**: Al impactar a un **Hostil** **Electrificado** con `PlasmaGun`, `PulseRifle` o `GrenadeLauncher`, saltan hasta `2` descargas hacia **Hostiles** vivos a `<= 150 px` por `55%` del daño del impacto disparador (con *cooldown* interno de `450 ms` por objetivo).
- **Hot-Swap**:
  - Enfriamiento interno entre relevos potenciados: `2500 ms` (`HOT_SWAP.COOLDOWN_MS`).
  - Al cambiar entre **Arma Activa** y **Arma en Reserva** con **Hot-Swap** disponible, se activa una ventana de `1500 ms` (`HOT_SWAP.WINDOW_MS`): el siguiente disparo (o los primeros `600 ms` continuos en `ElectricBeam`) inflige `+35%` de daño y `+50%` de *knockback*.
  - Todas las combinaciones de 2 armas obtienen valor claro: pareja elemental + detonador activa **Combustión**/**Arco en Cadena**; pareja de armas de proyectil/AoE alterna ráfagas potenciadas por **Hot-Swap** cubriendo corta y larga distancia.

---

## 4. Pilar 2 — Progresión en Incursión, Evoluciones de Arma, Botín de Arena y Racha

### 4.1 Subida de Nivel: Mejoras de Nivel 100% Permanentes y Evoluciones de Arma (ADR-0002)
- Todo lo ofrecido en `PowerUpSelect` dura el resto de la **Incursión** (`duration: -1`).
- Cada **Mejora de Nivel** define `maxStacks` explícito y nunca aparece por encima de su tope.
- Las **Evoluciones de Arma** solo forman parte del mazo elegible si:
  1. `level >= 3`, y
  2. Su `weaponId` está equipado en `player.weapons` (**Arma Activa** o **Arma en Reserva**).
- En la interfaz de `PowerUpSelect` (adaptada a *Synthwave*, *Neon Noir* y *Comic Juice*), las **Evoluciones de Arma** muestran una etiqueta/borde destacado (`EVOLUCIÓN · <ARMA>`) y cada carta indica sus rangos actuales (`Nv. 1/3`) o estado único.

#### Catálogo de 12 Mejoras de Nivel Universales
1. **`kinetic-amp` — Amplificador Cinético** (`maxStacks: 3`): `+18%` daño global a todas las armas y reacciones elementales por rango.
2. **`cadence-servos` — Servos de Cadencia** (`maxStacks: 3`): `-14%` enfriamiento de disparo por rango (piso `50 ms`).
3. **`neon-thrusters` — Propulsores Neón** (`maxStacks: 3`): `+12%` velocidad de desplazamiento base por rango.
4. **`aegis-capacitor` — Condensador Aegis** (`maxStacks: 3`): `+30` **Escudo** máximo y `+20%` velocidad de regeneración de **Escudo** por rango (llena el **Escudo** añadido al tomarla).
5. **`magnet-field` — Campo Magnético** (`maxStacks: 2`): `+55 px` radio de atracción de **Botín de Arena** y `+15%` valor de **Créditos** por rango.
6. **`vector-bounce` — Rebote Vectorial** (`maxStacks: 2`): `+1` **Rebote** dual por proyectil por rango (inteligente en **Hostil**, geométrico en **Pilar** y muro).
7. **`piercing-core` — Núcleo Perforante** (`maxStacks: 2`): `+1` **Perforación** por proyectil por rango con deduplicación por objetivo.
8. **`split-prism` — Prisma de Disparo** (`maxStacks: 1`): Añade `+2` proyectiles laterales a `±8°` con `65%` del daño base por proyectil (mantiene ángulo amplio en `ElectricBeam`).
9. **`chain-detonation` — Reacción en Cadena** (`maxStacks: 1`): Los **Hostiles** explotan al morir en `48 px` infligiendo `14` de daño escalado.
10. **`phase-wake` — Estela de Fase** (`maxStacks: 1`): **Drift Dash** deja 3 nodos de energía tras la nave (`1400 ms`) que infligen `10` de daño y aplican **Electrificado**.
11. **`swap-turbine` — Turbina de Relevo** (`maxStacks: 2`): `-25%` enfriamiento de **Drift Dash** por rango y cada **Hot-Swap** restaura `+10` de **Escudo** (`+18` en rango 2).
12. **`elemental-catalyst` — Catalizador Elemental** (`maxStacks: 1`): `+35%` daño y radio en **Combustión**, `+1` salto en **Arco en Cadena** y `+30%` duración de **Quemadura**/**Electrificado**.

#### Catálogo de 10 Evoluciones de Arma (2 por arma, `maxStacks: 1`, `minLevel: 3`)
- **`PlasmaGun`**:
  - `evo-plasma-photonic` (**Lanza Fotónica**): velocidad de proyectil `+40%`, `+1` **Perforación** inherente y `+25%` daño contra **Escudos**/Élites y Tanques.
  - `evo-plasma-nova` (**Núcleo Nova**): cada 3er disparo de Plasma genera un pulso explosivo de `65 px` al primer impacto por `80%` del daño.
- **`PulseRifle`**:
  - `evo-pulse-saturation` (**Ráfaga Saturada**): dispara `5` proyectiles en vez de `3` y duplica el *knockback*.
  - `evo-pulse-choke` (**Choke Magnético**): cierra la dispersión a `±5°`, incrementa el alcance `+35%` y la velocidad de proyectil `+25%`.
- **`GrenadeLauncher`**:
  - `evo-grenade-cluster` (**Carga de Racimo**): tras detonar libera `3` micro-granadas radiales (`radius: 42 px`, `50%` del daño).
  - `evo-grenade-gravity` (**Pozo Gravitatorio**): al impactar o expirar la mecha, atrae **Hostiles** en `110 px` hacia el epicentro durante `180 ms` antes de explotar.
- **`ElectricBeam`**:
  - `evo-electric-fork` (**Arco Bifurcado**): amplía el cono a `±18°` y dispara automáticamente un rayo secundario desde el primer objetivo hacia otro **Hostil** cercano (`<= 120 px`).
  - `evo-electric-surge` (**Sobretensión Crítica**): cada `6` impactos continuos sobre un mismo objetivo descargan un rayo crítico de `32` de daño con *knockback*.
- **`Flamethrower`**:
  - `evo-flame-napalm` (**Napalm Cian**): las **Zonas Ígneas** crecen `+45%` en radio, duran `+1500 ms` y ralentizan `-30%` a los **Hostiles** que las pisan.
  - `evo-flame-jet` (**Chorro Presurizado**): los proyectiles de fuego atraviesan **Hostiles** hasta alcanzar su límite, dejando hasta `3` **Zonas Ígneas** menores en su trayectoria.

### 4.2 Botín de Arena Físico y Cápsulas Overdrive
- **Presupuesto acotado**: Límite `PICKUP.MAX_ACTIVE = 60`. Al caer un **Crédito** cerca de otro existente (`<= 36 px`), se fusionan sumando su valor y actualizando su escala visual. Los objetos sin recoger parpadean a los `16 s` y desaparecen a los `20 s` (las **Cápsulas Overdrive** duran `28 s`).
- **Imán de recolección**: Radio magnético base `90 px` (ampliable con `Campo Magnético`). Al entrar al radio, el objeto acelera suavemente hacia la nave (`420 px/s`).
- **Tipos de Botín de Arena**:
  1. **Crédito**: `1–3` base por **Hostil** (`5–9` en Tanques, `10–16` en **Élites**), multiplicado por el multiplicador de **Racha** al recogerse.
  2. **Célula de Reparación**: Restaura `+15` de **Vida**. Probabilidad base `10%`, sube automáticamente a `22%` cuando `player.hp < player.maxHp * 0.5`.
  3. **Cápsula Overdrive** (duración `15 s` salvo instantánea; caída `100%` en **Élites**, `35%` en Tanques, `3%` en **Hostiles** de **Horda**):
     - `overdrive-frenzy` (**Hipercadencia**): `-45%` cooldown de armas y `+20%` velocidad por `15 s`.
     - `overdrive-triple` (**Triple Abanico**): dispara `3` copias en abanico por `15 s`.
     - `overdrive-aegis` (**Escudo Aegis**): recarga **Escudo** al 100% y otorga una carga protectora que anula por completo el próximo golpe recibido dentro de `15 s`.
     - `overdrive-magnet` (**Pulso Imán**): instantáneo; atrae inmediatamente todos los **Créditos** y **Células de Reparación** presentes en la **Arena**.
- **Tienda de Meta-Progresión**: Conserva exactamente las 5 mejoras actuales (`damage`, `speed`, `shield`, `regen`, `cadence`) y sus precios/niveles máximos.

### 4.3 Racha
- **Duración de ventana**: `4000 ms` renovada con cada baja; **Esquive al Límite** suma `+2500 ms` (tope `4000 ms`).
- **Escalones de multiplicador**:
  - `0–4` bajas → `×1.0`
  - `5–11` bajas → `×1.5`
  - `12–21` bajas → `×2.0`
  - `22–34` bajas → `×2.5`
  - `35+` bajas → `×3.0`
- **Penalización por daño**:
  - Daño absorbido completamente por **Escudo** (`hp` intacta) reduce un escalón (sin caer por debajo de `×1.0`).
  - Cualquier daño que reduzca **Vida** reinicia inmediatamente la **Racha** a `0` (`×1.0`).

---

## 5. Pilar 3 — Oleadas, Hordas Temáticas, Élites, IA, Controles Móviles y Game Feel

### 5.1 Escalado Continuo de Oleadas y Hordas Temáticas
- **Sin meseta en Oleada 7**:
  - Cadencia de aparición continua (`getSpawnIntervalForWave(wave)`): baja de `2800 ms` (Oleada 1) hasta `1150 ms` en Oleada 7, y continúa apretando suavemente mediante decaimiento asintótico hasta un piso de `720 ms` en oleadas altas.
  - Resistencia (`getEnemyHealthMultiplier(wave)`): `+12%` por oleada hasta Oleada 7 (`1.72×`), luego crecimiento asintótico de `+8%` compuesto/lineal suavizado por oleada sin techo duro.
  - Velocidad (`getEnemySpeedMultiplier(wave)`): desde Oleada 4 en adelante suma `+2%` por oleada hasta un tope de `1.20×`.
- **Hordas temáticas** (cada `25 s`, **Telégrafo** de `3 s` en HUD indicando nombre de **Horda**):
  - Rotan o alternan entre tres composiciones:
    1. **Enjambre Coral**: `80%` Perseguidores + `20%` Tiradores (`+2` unidades adicionales).
    2. **Fuego Cruzado**: `55%` Tiradores + `45%` Perseguidores flanqueando desde bordes opuestos.
    3. **Escolta Acorazada**: `2` Tanques (escalando con oleada) + soporte mixto.
  - Volumen de **Horda**: `6–9` base + `+1` cada 2 oleadas (respetando `enemies.maxSize`).

### 5.2 Enemigos Élite
- Desde la **Oleada 3**, cada **Horda** incluye al menos `1` **Élite** (en oleadas `>= 7`, `2` **Élites**).
- Características:
  - Escala visual `1.22×`, aura/corona pulsante en color del tema y barra de **Vida** sobre su sprite.
  - `2.4×` la **Vida** base de su arquetipo (además del multiplicador de **Oleada**).
  - Un modificador aleatorio de tres:
    - **Veloz**: `+35%` velocidad de desplazamiento.
    - **Ráfaga** (principalmente en Tiradores o Perseguidores adaptados): dispara abanico de `3` proyectiles tras su **Telégrafo**.
    - **Blindado**: `-25%` daño recibido hasta romper su carga inicial y mayor *knockback* de resistencia.
  - Botín garantizado: `10–16` **Créditos** + `1` **Cápsula Overdrive**.

### 5.3 Inteligencia Artificial: Separación y Línea de Visión
- **Separación (*boids* ligera)**: Cada `update`, los **Hostiles** vivos aplican un vector de repulsión suave respecto a vecinos dentro de `28 px` (fuerza acotada), evitando que múltiples Perseguidores colapsen sobre un único píxel y mejorando la legibilidad del combate.
- **Deslizamiento en Pilares**: Si un Perseguidor o Tanque reduce su avance al chocar contra un **Pilar**, aplica una componente tangencial perpendicular al obstáculo para rodearlo sin quedarse atascado.
- **Línea de Visión en Tirador** (`LineOfSight.ts`): Antes de avanzar su reloj de carga (`ShooterAttack`), el Tirador comprueba intersección segmento–AABB entre su posición, la nave y los rectángulos de **Pilares**. Si un **Pilar** obstruye la **Línea de Visión**, cancela la carga en curso y rodea lateralmente (`strafe`) en lugar de disparar contra la piedra.

### 5.4 Controles Móviles Twin-Stick y HUD en 3 Temas
- **Esquema móvil (`844×390`)** (ADR-0003):
  - Stick izquierdo: desplazamiento analógico normalizado.
  - Stick derecho: apuntado + **auto-disparo continuo** cuando su deflexión normalizada es `>= 0.35` (`AIM_AUTOFIRE_THRESHOLD`), con zona muerta radial `0.15` (`STICK_DEADZONE`). Al soltarlo conserva `lastAimDirection` y deja de disparar.
  - Botón `DRIFT`: ubicado en la esquina inferior derecha (`>= 56×56 px`), con anillo de progreso de recarga.
  - **Aislamiento de punteros**: `VirtualJoystick` rechaza `pointerdown` si ya tiene un `touchId` activo o si las coordenadas caen dentro de zonas interactivas prioritarias (`DRIFT`, `PAUSE`, slots de armas). Se elimina el botón `FIRE` en pantalla.
- **HUD de Combate en 3 Temas** (*Synthwave*, *Neon Noir*, *Comic Juice*):
  - Mantiene la geometría interactiva en `HUDLayout.ts` (y zonas de toque `>= 48 px`).
  - Añade sin solapamientos en escritorio (`1280×720`) y móvil (`844×390`):
    - Indicador de estado **Drift Dash** (`LISTO` / barra o arco de recarga).
    - Indicador de **Hot-Swap** (`RELEVO LISTO` / activo).
    - Contador y multiplicador de **Racha** (`×1.5`, `×2.0`, etc. con barra temporal de `4 s`).
    - Bandeja de **Mejoras de Nivel** / **Evoluciones de Arma** obtenidas y barra de **Cápsula Overdrive** activa (`15 s`).

### 5.5 Game Feel (*Juice* Acotado)
- **Hit-Stop**: Micro-pausa física/de escena de `28–35 ms` al abatir un Tanque o **Élite**, al detonar **Combustión** sobre múltiples objetivos o al activar **Esquive al Límite**. Desactivado automáticamente si `screenShake === false` o `prefers-reduced-motion: reduce`.
- **Knockback**: Cada arma aplica un desplazamiento de retroceso breve amortiguado (`100 ms`) sobre los **Hostiles** impactados (resistido parcialmente por Tanques y **Élites Blindados**).
- **Camera Look-Ahead**: La cámara interpola un desplazamiento suave de hasta `20 px` (`CAMERA.LOOK_AHEAD_PX`) en la dirección de mira (`lastAimDirection`), respetando los límites de la **Arena** y sin interferir con `shake()`.
- **Números flotantes / avisos breves**: Indicadores concisos y acotados (en un pool máximo) para **Combustión**, **Esquive al Límite**, **Hot-Swap** y **Cápsula Overdrive** recogida.

---

## 6. Criterios de Aceptación Globales

1. **Integridad**: Lanzallamas escala daño y despliega **Zona Ígnea** al impactar o llegar a rango; **Rebote** y **Perforación** nunca golpean al mismo objetivo dos veces en un mismo cruce; **Pilares** bloquean proyectiles de ambos bandos; Tiradores no cargan ni disparan sin **Línea de Visión**; `WeaponSfx` diferencia las 5 armas con throttling en `Eléctrico`.
2. **Movilidad y Controles**: **Drift Dash** otorga `i-frames` y dispara **Esquive al Límite**; móvil permite moverse con el pulgar izquierdo, apuntar y disparar con el stick derecho (`>= 0.35`) y activar `DRIFT` sin pérdida de `touchId`; teclas `1`/`2`/rueda/`Q` alternan armas.
3. **Arsenal y Sinergias**: **Combustión**, **Arco en Cadena** y **Hot-Swap** son observables y testeables de forma determinista tanto en unit tests como mediante el puente de pruebas E2E (`TestBridge`).
4. **Progresión y Botín**: Todas las cartas de **Subida de Nivel** son permanentes, las **Evoluciones de Arma** solo se ofrecen para armas equipadas desde Nivel 3+, los **Créditos**, **Células de Reparación** y **Cápsulas Overdrive** caen en la **Arena** con límite de entidades y fusión, y la **Racha** multiplica **Créditos**.
5. **Oleadas, Temas y Calidad**: Las oleadas escalan pasada la Oleada 7 con **Élites** desde Oleada 3 y **Hordas** temáticas; los 3 temas visuales renderizan los nuevos indicadores del HUD sin solapamientos; `npm run build`, `npm run test:unit` y `npx playwright test` pasan con cero errores de consola ni referencias al puente de test en el bundle de producción.
