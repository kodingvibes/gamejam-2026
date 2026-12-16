# Drift Dash base, sinergias elementales con Hot-Swap y auto-disparo twin-stick en móvil

La movilidad, el arsenal dual y el esquema táctil quedan fijados bajo tres decisiones acopladas: (1) la nave cuenta desde nivel 1 con **Drift Dash** (orientado al vector de movimiento o a la mira si está quieta, invulnerable frente a **Hostiles** pero frenado por **Pilares** y muros, y con bonificación de **Esquive al Límite**); (2) las 2 armas equipadas se articulan sin munición ni barra de sobrecalentamiento punitiva mediante 2 estados elementales (**Quemadura** → **Combustión**, **Electrificado** → **Arco en Cadena**) más un bono **Hot-Swap** con enfriamiento interno para que cualquiera de las 10 parejas posibles tenga incentivo de relevo; y (3) en móvil el stick derecho auto-dispara al superar su umbral de inclinación y el botón táctil `FIRE` se sustituye por un botón dedicado `DRIFT` con puntero aislado.

## Opciones consideradas

- **Física de derrape continuo con inercia en todo el movimiento**: descartado porque reduce la precisión de esquive entre los 15–25 **Pilares** de la **Arena**.
- **Barra de calor / sobrecalentamiento por arma**: descartado porque penaliza disparar sostenido en lugar de premiar positivamente el cambio de arma en un shooter arcade.
- **Conservar botón `FIRE` separado junto a `DRIFT` y stick derecho en móvil**: descartado porque obligaba a usar tres dedos simultáneos y provocaba conflictos de captura táctil en la mitad derecha de la pantalla.

## Consecuencias

- Los tests E2E móviles en Playwright deben migrarse en la etapa de implementación para validar el disparo automático por deflexión del stick derecho y la activación independiente del botón `DRIFT`.
- Los tres temas del HUD en combate deben exponer enfriamiento de **Drift Dash**, estado **Hot-Swap**, medidor de **Racha** y **Cápsula Overdrive** activa tanto en escritorio como en paisaje móvil (`844×390`).
