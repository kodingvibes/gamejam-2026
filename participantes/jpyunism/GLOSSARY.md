# Neon Drift — Glosario de Dominio

Vocabulario canónico de diseño, jugabilidad y arquitectura para *Neon Drift* (`participantes/jpyunism/`). Todo documento de especificación, código, prueba o interfaz debe utilizar estos términos y evitar los sinónimos listados.

## Estructura de Partida

**Incursión**:
Una partida completa desde que la nave entra en la **Arena** con dos armas elegidas hasta que pierde toda su **Vida**.
_Evitar_: sesión, nivel, intento

**Arena**:
El recinto cerrado de combate delimitado por muros perimetrales y poblado por **Pilares** donde transcurre una **Incursión**.
_Evitar_: mapa, escenario, tablero

**Pilar**:
Obstáculo sólido dentro de la **Arena** que bloquea tanto el desplazamiento como los proyectiles, ofreciendo cobertura y superficies de **Rebote**.
_Evitar_: columna, bloque, pared interna

**Oleada**:
Etapa de dificultad creciente de la **Incursión** que avanza con cada nueva **Horda** y escala de forma continua la presión enemiga.
_Evitar_: ronda, fase, nivel de mundo

**Horda**:
Asalto periódico masivo anunciado con anticipación que irrumpe desde los bordes de la **Arena** e incrementa la **Oleada** actual.
_Evitar_: emboscada, enjambre, boss wave

**Crédito**:
Divisa obtenida en la **Arena** al derrotar amenazas, multiplicada por la **Racha** y persistida al finalizar la **Incursión** para comprar mejoras en la **Tienda de Meta-Progresión**.
_Evitar_: moneda, oro, punto

**Tienda de Meta-Progresión**:
Mercado entre **Incursiones** donde se invierten **Créditos** acumulados en cinco mejoras permanentes de estadísticas base.
_Evitar_: armería, árbol de talentos, mercado

## Supervivencia, Movilidad y Ritmo

**Vida**:
Reserva vital no regenerativa de la nave cuya pérdida total termina la **Incursión** y reinicia la **Racha**.
_Evitar_: salud, energía, corazones

**Escudo**:
Barrera regenerativa que absorbe daño antes que la **Vida** y amortigua el impacto sobre la **Racha** sin romperla por completo.
_Evitar_: armadura, blindaje, barrera

**Drift Dash**:
Impulso evasivo corto con invulnerabilidad frente a **Hostiles** que permite romper cercos sin atravesar **Pilares** ni muros perimetrales.
_Evitar_: esquive, roll, teletransporte, sprint

**Esquive al Límite**:
Maniobra de ejecutar un **Drift Dash** rozando un **Hostil** o proyectil enemigo, recompensada con recuperación de movilidad o defensa y extensión de la **Racha**.
_Evitar_: parry, perfect dodge, graze

**Racha**:
Multiplicador temporal de **Créditos** alimentado por bajas consecutivas, extendido mediante **Esquive al Límite**, degradado parcialmente si golpea el **Escudo** y reiniciado al perder **Vida**.
_Evitar_: combo, cadena de bajas, multiplicador de score

## Arsenal y Sinergias Elementales

**Arma Activa**:
El arma del par equipado que dispara actualmente.
_Evitar_: arma primaria, slot principal

**Arma en Reserva**:
La segunda arma equipada que permanece enfundada lista para relevar al **Arma Activa**.
_Evitar_: arma secundaria, arma pasiva, inventario

**Hot-Swap**:
Relevo táctico entre **Arma Activa** y **Arma en Reserva** que potencia el disparo inaugural tras cumplirse su ventana de enfriamiento.
_Evitar_: recarga rápida, quick-switch, cambio simple

**Quemadura**:
Estado elemental aplicado por fuego que inflige daño periódico sobre un **Hostil** y lo deja preparado para **Combustión**.
_Evitar_: ignición, fuego activo, sangrado

**Zona Ígnea**:
Área persistente de llamas en el suelo de la **Arena** que daña y aplica **Quemadura** a todo **Hostil** que la pise.
_Evitar_: charco, trampa de fuego, lava

**Combustión**:
Detonación térmica en área provocada al impactar a un **Hostil** bajo **Quemadura** con armamento cinético o explosivo.
_Evitar_: explosión ígnea, sobrecarga térmica

**Electrificado**:
Estado elemental aplicado por descarga eléctrica que vuelve más vulnerable a un **Hostil** y habilita **Arco en Cadena**.
_Evitar_: paralizado, electrocutado, shockeado

**Arco en Cadena**:
Descarga secundaria que salta hacia **Hostiles** cercanos cuando un objetivo **Electrificado** recibe impactos de proyectil o explosión.
_Evitar_: rayo rebotante, chispa

## Amenazas y Cobertura

**Hostil**:
Entidad enemiga en la **Arena**, clasificada en tres arquetipos base: Perseguidor (acoso cuerpo a cuerpo veloz), Tirador (ataque a distancia con **Línea de Visión**) y Tanque (ariete pesado de alta resistencia).
_Evitar_: monstruo, mob, bicho, alien

**Élite**:
Variante superior de un **Hostil** con modificador táctico propio, aura distintiva y caída garantizada de **Cápsula Overdrive**.
_Evitar_: mini-jefe, campeón, jefe

**Línea de Visión**:
Trayectoria despejada sin **Pilares** entre un Tirador y la nave, requerida para cargar y efectuar un disparo enemigo.
_Evitar_: rango visual, aggro, rayo de mira

**Telégrafo**:
Señal visual previa e inequívoca que advierte la aparición de un **Hostil**, la carga de un Tirador o la inminencia de una **Horda**.
_Evitar_: aviso, indicador, alerta

## Progresión en Incursión y Botín

**Subida de Nivel**:
Hito alcanzado al acumular bajas en una **Incursión** que pausa la acción para elegir una **Mejora de Nivel** o una **Evolución de Arma**.
_Evitar_: ascenso, perk screen, tienda de nivel

**Mejora de Nivel**:
Modificador permanente durante el resto de la **Incursión** (acumulable por rangos o mutación única) que potencia estadísticas, proyectiles, **Drift Dash** o **Hot-Swap**.
_Evitar_: buff temporal, power-up, consumible

**Evolución de Arma**:
Transformación permanente exclusiva de una de las dos armas equipadas, elegible en la **Subida de Nivel** a partir del tramo medio-temprano de la **Incursión**.
_Evitar_: mejora suprema, despertar, tier 2

**Rebote**:
Propiedad permanente de proyectil que redirige el disparo hacia otro **Hostil** cercano tras impactar un enemigo o lo refleja geométricamente al chocar contra un **Pilar** o muro.
_Evitar_: ricochet aleatorio, eco

**Perforación**:
Propiedad permanente de proyectil que permite atravesar un número acotado de **Hostiles** distintos sin golpear dos veces al mismo objetivo en un mismo cruce.
_Evitar_: penetración infinita, fantasma

**Botín de Arena**:
Objeto físico que cae en la posición donde muere un **Hostil** y es atraído a corta distancia (**Créditos**, **Célula de Reparación** y **Cápsula Overdrive**).
_Evitar_: loot automático, drop invisible

**Célula de Reparación**:
Pieza de **Botín de Arena** que restaura **Vida** al recogerla, con mayor probabilidad de aparición cuando la nave está gravemente dañada.
_Evitar_: poción, botiquín, corazón

**Cápsula Overdrive**:
Pieza rara de **Botín de Arena** (garantizada al abatir Tanques y **Élites**) que otorga un estado explosivo temporal de corta duración, incluido el imán de toda la **Arena**.
_Evitar_: power-up de nivel, buff permanente
