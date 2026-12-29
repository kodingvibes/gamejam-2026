# Arte de las Armas

Los props de las Armas son arte propio del proyecto: no vienen de ningún pack de terceros
y no arrastran licencia externa. El pack Kenney (CC0) sigue cubriendo a los Actores y su
licencia vive, intacta, en `public/models/kenney/LICENSE.txt`.

| Artefacto | Origen |
|---|---|
| `plasma.glb`, `plasma.png` | `art/blender/plasma.blend` |
| `pulse.glb`, `pulse.png` | `art/blender/pulse.blend` |
| `grenade.glb`, `grenade.png` | `art/blender/grenade.blend` |
| `electric.glb`, `electric.png` | `art/blender/electric.blend` |
| `flame.glb`, `flame.png` | `art/blender/flame.blend` |
| `manifest.json` | Lo escriben los cinco exports, con los hashes de cada `.blend` |

Todo el arte de Armas se exportó con Blender 5.3.1.

## Regenerar

Con Blender en el `PATH` (o `BLENDER=/ruta/a/blender`):

```sh
npm run art:export -- plasma
```

Cambiá `plasma` por cualquiera de las cinco. Ese comando emite el GLB, el icono del HUD y la fila del manifiesto con los hashes del
`.blend` y de los dos artefactos, todo en la misma corrida: un GLB nuevo no puede convivir
con un icono viejo. Si el `.blend` cambia y el export no se corre, `test-arte-armas.spec.ts`
falla y lo dice.

El color del acento no se modela. Sale de `WEAPONS[].color` en `src/core/Constants.ts`, el
export se lo pasa a Blender para el render y el juego se lo inyecta al props al cargarlo: el
binario no guarda color propio.
