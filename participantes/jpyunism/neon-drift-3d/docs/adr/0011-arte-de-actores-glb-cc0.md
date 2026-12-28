# Arte de actores: GLB CC0 con materiales PBR propios

La nave del **Jugador** y los tres **Enemigos** usan un modelo GLB distinto cada uno, sacado del Kenney Space Kit (CC0): la nave rapida para el **Jugador**, el racer para el **Chaser**, el caza con morro para el **Shooter** y el carguero para el **Tank**. Los archivos viven en `public/models/kenney/` con su licencia al lado. Sorprende que un juego neon use un kit low-poly de 2020, y la razon es de disponibilidad: los catalogos CC0 accesibles no tienen naves realistas (Poly Haven no hace vehiculos; poly.pizza y Sketchfab piden API key o sesion) y lo unico descargable sin cuenta es justamente este kit. El realismo no lo pone la malla: lo ponen los materiales PBR, el IBL y el post-proceso.

## Considered Options

- **Mallas hard-surface generadas en codigo.** Descartado por decision del usuario en la ronda de arte: preferia assets reales descargados antes que geometria procedural.
- **GLB realistas de Sketchfab o un pack pago.** Descartado: requieren cuenta o compra, y este repo no puede pedir credenciales para arrancar.
- **Kit CC0 + materiales PBR propios.** Elegido: cero friccion de licencia, modelos distintos por arquetipo y todo el look realista concentrado en lo que si se puede controlar.

## Consequences

- Los GLB se normalizan a la escala metrica (1 unidad = 1 metro) y se giran media vuelta para que la proa quede en +Z, que es la convencion de `faceTowards`.
- Los materiales del kit (metalness 1, roughness 1) se reemplazan por una fabrica compartida: casco metalico con normal map de paneles generado por canvas, trim mas rugoso y cabina oscura. Ningun material del kit queda en escena.
- Cada faccion lleva un acento emisivo propio (cian el **Jugador**, magenta el **Chaser**, ambar el **Shooter**, violeta el **Tank**) porque en cenital la silueta sola no alcanza para distinguir quien es quien. El acento se clona por instancia: el flash de golpe de un **Enemigo** no enciende a los demas.
- El casco se comparte entre clones para no duplicar materiales; por eso la muerte de un **Enemigo** escala y no funde el color. Si algun dia hace falta el fundido, hay que clonar el casco y pagar el costo.
- `loadActorModels` es resiliente: si un GLB falta o esta roto ese actor queda en null y la entidad se queda con su geometria procedural. El juego nunca depende de que el arte haya cargado.
