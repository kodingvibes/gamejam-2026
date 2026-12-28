# Set de skills del Port

Quince skills, instaladas en scope de proyecto para que el **Port** no herede el set de Phaser de **Neon Drift**. El criterio fue cubrir los huecos reales del trabajo —importar GLB, física, look neón, feel, diseño de run y verificación jugable— y dejar fuera todo lo que no se va a cargar nunca.

## three.js (11)

`threejs-fundamentals`, `threejs-materials`, `threejs-lighting`, `threejs-shaders`, `threejs-postprocessing`, `threejs-textures`, `threejs-loaders`, `threejs-asset-pipeline`, `threejs-physics`, `threejs-performance`, `threejs-animation` — fuente `cloudai-x/threejs-skills` (MIT, r188).

Descartadas: `threejs-react-three-fiber` (trae R3F y React, stack ajeno), `threejs-webxr`, `threejs-exporters`, `threejs-labels`, `threejs-interaction` y `threejs-audio` (el apuntado del **Port** es propio, el audio ya lo resuelve `Neon Drift` y WebXR/exportado no están en el alcance).

## Diseño y verificación (3)

- `game-feel` — `gamedev-skills/awesome-gamedev-agent-skills`: el **Port** reescribe el tuning, y el feel se valida jugando.
- `roguelike` — misma fuente: estructura de **Oleada** y escalado de dificultad del **Run**.
- `web-game-playtest` — misma fuente: gate de Playwright con screenshot y dump de estado, porque un canvas no tiene DOM que testear.

Del repo de gamedev se descartaron `phaser-core` y `phaser-arcade-physics` (duplican skills de Phaser ya instaladas) y `router` (elige entre decenas de motores cuando el stack ya está decidido).

## Reinstalar

```sh
cd participantes/jpyunism/neon-drift-3d
npx skills add cloudai-x/threejs-skills -s threejs-fundamentals threejs-materials ... --project -y
npx skills add gamedev-skills/awesome-gamedev-agent-skills -s game-feel roguelike web-game-playtest --project -y
```

`skills-lock.json` en la raíz del **Port** registra fuente, ruta y hash de cada skill: es la garantía de que el set se puede reproducir y auditar.
