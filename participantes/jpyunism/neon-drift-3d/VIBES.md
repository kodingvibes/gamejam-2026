# VIBES — Menú 3D, arte de las Armas e idiomas

Mejora de la Fase 2 sobre el **Port**. Las decisiones están en los ADR
[0020](docs/adr/0020-menu-3d-con-armeria-orbital.md) y
[0021](docs/adr/0021-arte-de-armas-procedural-capturado.md), y el plan en
[propuesta-menu-3d.md](docs/propuesta-menu-3d.md).

## Qué cambió

- **El Menú dejó de ser un panel de texto.** Ahora es una escena 3D propia: una Armería con cinco
  Pedestales en arco, la nave del Jugador al centro montando el Loadout y drones holográficos de
  blanco. La escena comparte renderer y Capa de render con el Run, y se apaga a las tarjetas DOM si
  no hay GPU.
- **La elección es híbrida de verdad.** `MenuScene` proyecta cada Pedestal a píxeles y el DOM clava
  ahí un botón del tamaño real del anillo: se clickea el Pedestal o su hotspot, y hay foco de
  teclado y `aria-pressed` sin mantener un espejo aparte. Las ids históricas (`#menu`,
  `#menu-start`, `#menu-settings`, `#menu-records`) siguen respondiendo.
- **Dos slots fijos con slot activo.** Equipar una tercera Arma reemplaza el slot activo, y si el
  Arma ya vive en el otro slot se intercambian. Se acabó el aviso que bloqueaba el tercer clic.
- **Demo de Arma.** Enfocar o equipar dispara una ráfaga corta contra los drones usando las clases
  de Arma reales, con su cadencia, su cono y su sonido.
- **El sonido avisa cuando el navegador lo bloquea.** El juego intenta arrancar el audio al cargar y reintenta con cualquier gesto (clic, tecla, rueda o toque); mientras el navegador no lo permita, el Menu muestra «Toca para activar el sonido» en vez de quedarse mudo sin explicacion.
- **La musica del Menu se apaga al arrancar.** El motor tenia un solo timer de fade: el fade-in del tema de batalla cancelaba el fade-out del tema del Menu, que quedaba sonando debajo para siempre. Ahora cada pista tiene su timer y su vida.
- **El Eléctrico tiene rastro.** Era el único Arma sin nada visual: pega un cono instantáneo y sin proyectil, así que el jugador solo veía números de daño. Ahora dibuja un pulso — relleno tenue, arco del borde y una descarga al Hostil alcanzado — en la Arena y en la demo del Menú.
- **Arte procedural de las Armas.** Cada Arma tiene un prop construido en código con su color de
  catálogo; se captura una vez a textura y esa captura alimenta los slots del HUD y las cartas de
  Evolución del Level-up.
- **Copia bilingüe.** Español neutro e inglés con switch en el Menú y en Ajustes, preferencia
  persistida y ninguna cadena del Menú escrita a mano.
- **Tienda desde el Menú**, junto a Ajustes y Arrancar.

## Qué quedó frágil

- **El encuadre del Menú es aritmética de fracciones.** `usable` (0,7 con panel, 0,94 sin él) y el
  corrimiento de cámara dependen del aspecto; en ventanas raras el arco puede quedar chico o pegado
  a un borde. Se arregla mirando, no leyendo.
- **Los hotspots se reproyectan cada frame.** Si el overlay no sincroniza (un resize en medio de
  una transición) quedan un frame corridos respecto del Pedestal.
- **El cache de capturas es por Arma, lado y versión.** Retocar un prop sin subir
  `WEAPON_ART.version` deja los íconos viejos en el HUD y en el Level-up.
- **El Menú comparte renderer con el Run.** Cualquier cosa que deje un render target colgado se ve
  como Arena negra al arrancar; por eso `WeaponArt` restaura target, viewport y clear color.
- **El desbloqueo de audio no se puede probar en headless.** El Chromium del gate permite autoplay, así que el caso del aviso fuerza el estado con un gancho de DEV; en un navegador real el aviso depende de la política de autoplay.
- **El pulso del Eléctrico es un número de presentación.** Dura 0,18 s y su relleno se calibró a ojo contra el piso de la Arena; si se sube la opacidad vuelve a leerse como una losa gris y si se baja desaparece.
- **En pantalla angosta la hoja tapa los Pedestales.** El carrusel centra el Arma enfocada y la
  ficha manda, pero no queda etiqueta visible sobre cada Pedestal.

## Qué no alcancé

- **Carrusel con swipe táctil**: hoy el arco se centra solo al enfocar, y se navega con flechas,
  con 1–5 y tocando el hotspot. Falta el gesto de arrastre.
- **Migrar el resto de las Pantallas al catálogo**: Pausa, Game Over, Tienda, HUD y Level-up siguen
  con su copia en español escrita a mano; el sistema ya está listo para recibirlas.
- **El panel de detalle del Menú no usa la captura del prop**: muestra el 3D vivo, que es más
  honesto, pero deja la API de `weaponArtUrl` sin aprovechar ahí.
- **Colección de Evoluciones** como pantalla de logros: la Armería insinúa que existen y ahí se
  queda.
