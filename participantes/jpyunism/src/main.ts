import { MenuScene } from "./scenes/MenuScene";
import { GameScene } from "./scenes/GameScene";
import { GameOverScene } from "./scenes/GameOverScene";
import { GAME } from "./core/Constants";
import { ThemeSettings, theme, col } from "./core/Theme";
import Phaser from "phaser";
import { installTestBridge } from "./testing/TestBridge";

const config: Phaser.Types.Core.GameConfig = {
  type: Phaser.AUTO,
  parent: "game",
  width: GAME.WIDTH,
  height: GAME.HEIGHT,
  backgroundColor: GAME.BG_COLOR,
  pixelArt: true,
  roundPixels: true,
  scene: [MenuScene, GameScene, GameOverScene],
  scale: {
    mode: Phaser.Scale.RESIZE,
    width: "100%",
    height: "100%",
    autoCenter: Phaser.Scale.CENTER_BOTH,
    expandParent: true,
  },
  input: {
    activePointers: 4,
  },
  physics: {
    default: "arcade",
    arcade: {
      gravity: { x: 0, y: 0 },
      debug: false,
    },
  },
};

ThemeSettings.load();
const game = new Phaser.Game({ ...config, backgroundColor: col(theme().bg) });

if (import.meta.env.DEV) {
  installTestBridge(game);
}
// Test seam for the visual theme E2E suite; nothing in src/ reads it.
(window as unknown as { __game?: Phaser.Game }).__game = game;

/**
 * Phaser renders text once to a canvas. Webfonts arrive asynchronously, so
 * once the three theme families are ready we ask every live Text object to
 * re-rasterize — the game boots immediately (no startup delay) and the first
 * frame simply shows the fallback face until the fonts land.
 */
function refreshAllTexts(g: Phaser.Game): void {
  const visit = (obj: Phaser.GameObjects.GameObject): void => {
    if (obj.type === "Text") {
      const t = obj as unknown as { updateText?: () => void };
      t.updateText?.();
    }
    const container = obj as unknown as { list?: Phaser.GameObjects.GameObject[] };
    if (Array.isArray(container.list)) {
      container.list.forEach(visit);
    }
  };
  for (const scene of g.scene.getScenes(false)) {
    if (scene.scene.isActive()) {
      scene.children?.list?.forEach(visit);
    }
  }
}

async function warmFonts(): Promise<void> {
  if (!("fonts" in document)) return;
  const families = [
    '"Orbitron"',
    '"Rajdhani"',
    '"Chakra Petch"',
    '"Share Tech Mono"',
    '"Bangers"',
    '"Rubik"',
  ];
  const specs: string[] = [];
  for (const family of families) {
    for (const weight of ["400", "500", "600", "700", "800", "900"]) {
      specs.push(`${weight} 24px ${family}`);
    }
  }
  const loads = specs.map((f) => document.fonts.load(f).catch(() => []));
  try {
    await Promise.race([
      Promise.all(loads),
      new Promise((resolve) => setTimeout(resolve, 1500)),
    ]);
    await document.fonts.ready;
  } catch {
    // Offline / blocked fonts: fall back silently.
  }
  refreshAllTexts(game);
  // Second pass after layout settles: wrapped paragraphs re-measure with the
  // real faces so line breaks match the CSS mockups.
  refreshAllTexts(game);
}

void warmFonts();
