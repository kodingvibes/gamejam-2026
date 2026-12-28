# Creditos de assets de entorno

## HDRI del environment (IBL)

| Campo | Valor |
|---|---|
| Asset | **Neon Photostudio** |
| Slug de Poly Haven | `neon_photostudio` |
| Autor | Sergej Majboroda |
| Resolucion | 1k HDR (`neon_photostudio_1k.hdr`) |
| Archivo | `public/assets/env/neon_photostudio_1k.hdr` (1.618.638 bytes, ~1,6 MB) |
| MD5 | `df19f0735e91abfb02558d898114efd3` |
| Licencia | **CC0 1.0 Universal** (dominio publico, sin atribucion obligatoria) |
| Pagina del asset | https://polyhaven.com/a/neon_photostudio |
| Descarga usada | https://dl.polyhaven.org/file/ph-assets/HDRIs/hdr/1k/neon_photostudio_1k.hdr |

Se eligio esta foto porque es un estudio **oscuro con luz neon**: ventana calida de un lado y
tubos fluorescentes frios del otro. Un cielo de dia habria lavado la Arena con luz blanca y
habria dejado el metal sin lectura; aca el reflejo ya viene con la paleta cian/magenta del juego.

Se bajo la 1k y no la 2k (6,3 MB) para no castigar el arranque en telefono. El 1k entra de sobra
porque solo se usa como reflection probe: el `PMREMGenerator` lo prefiltra a 256 px por cara.

### El fondo NO usa el HDRI

`scene.background` sigue siendo el color plano `COLORS.background` (`0x0a0a0f`). El HDRI se
carga con `HDRLoader`, se prefiltra con `PMREMGenerator` y se asigna **solo** a
`scene.environment`: ilumina y se refleja, pero no se ve como cielo. Asi la Arena conserva su
look de interior neon y no aparece un estudio fotografico de fondo cuando la camara se mueve.

## Texturas del piso

El piso no usa assets: `src/world/Arena.ts` genera un `CanvasTexture` procedural de placas
metalicas (color + mapa de rugosidad) con un generador determinista. No hay licencia de terceros
que arrastrar.
