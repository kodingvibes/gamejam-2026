import Phaser from "phaser";
import { MetaProgress } from "../store/MetaProgress";
import { AudioManager } from "../audio/AudioManager";
import { SettingsPanel } from "../ui/SettingsPanel";
import { scaleFactor } from "../core/layout";
import { MobileBootstrap } from "../systems/MobileBootstrap";
import { RotateOverlay } from "../systems/RotateOverlay";
import { MENU } from "../core/Constants";
import { VISUAL_TOKENS } from "../ui/VisualTokens";

/**
 * Catalog of weapons the player can pick from in the menu. Keep the IDs in
 * sync with the class names — GameScene's factory keys off these strings.
 */
interface WeaponCardData {
  id: string;
  name: string;
  damage: number;
  description: string;
}

const WEAPON_CATALOG: WeaponCardData[] = [
  {
    id: "PlasmaGun",
    name: "Plasma",
    damage: 15,
    description: "Single mid-range cyan shot",
  },
  {
    id: "GrenadeLauncher",
    name: "Grenade",
    damage: 40,
    description: "Slow AoE magenta burst",
  },
  {
    id: "PulseRifle",
    name: "Pulse",
    damage: 8,
    description: "Fast 3-pellet spread",
  },
  {
    id: "ElectricBeam",
    name: "Electric",
    damage: 5,
    description: "Continuous beam, 10° cone",
  },
  {
    id: "Flamethrower",
    name: "Flamethrower",
    damage: 12,
    description: "Short-range fire zones",
  },
];

const REQUIRED_PICKS = 2;
const CARD_WIDTH = 180;
const CARD_HEIGHT = 160;
const CARD_GAP = 18;
const CARD_BORDER_COLOR_DEFAULT = 0x17304a;
const CARD_BORDER_COLOR_SELECTED = 0x35f2ff;
const CARD_BG_COLOR = 0x10182b;
const CARD_TEXT_NAME = VISUAL_TOKENS.text;
const CARD_TEXT_DAMAGE = VISUAL_TOKENS.amber;
const CARD_TEXT_DESC = VISUAL_TOKENS.mutedText;
const CARD_TEXT_NAME_SELECTED = VISUAL_TOKENS.cyan;

export class MenuScene extends Phaser.Scene {
  /** Cards currently flipped to "selected" — grows up to REQUIRED_PICKS. */
  private selectedIds: string[] = [];

  /** UI labels that need to be redrawn when the selection changes. */
  private instructionText!: Phaser.GameObjects.Text;
  private startHint!: Phaser.GameObjects.Text;
  private cardsByWeaponId: Map<string, WeaponCardRefs> = new Map();

  /** Per-scene audio wrapper. Owns the menu-music BaseSound. */
  private audio!: AudioManager;
  /** Settings overlay. Created lazily on first click. */
  private settingsPanel: SettingsPanel | null = null;

  /** Track keyboard handlers so we can detach them in shutdown(). */
  private keydownEnterHandler!: (event: KeyboardEvent) => void;
  private keydownEscHandler!: (event: KeyboardEvent) => void;

  /** Mobile bootstrap (fullscreen latch, orientation lock). */
  private mobileBootstrap: MobileBootstrap | null = null;
  /** Rotate overlay for portrait orientation. */
  private rotateOverlay: RotateOverlay | null = null;

  /** Resize handler reference for cleanup. */
  private resizeHandler: ((gameSize: Phaser.Structs.Size) => void) | null = null;

  constructor() {
    super("MenuScene");
  }

  /**
   * Preload runs before create(). The menu track is loaded here so it
   * queues behind any menu-scene UI assets. Phaser caches by key, so a
   * re-enter in the same session is a no-op.
   */
  preload(): void {
    this.load.audio("menu-music", "assets/music/neon_drift_menu.mp3");
  }

  create(): void {
    const { width, height } = this.scale;

    // Background music — starts on first user interaction (gated by
    // `this.sound.locked` inside AudioManager). Cross-fades from whatever
    // was playing (e.g. battle music when returning from GameOverScene),
    // fading it out and fading the menu theme in over 1000 ms.
    this.audio = new AudioManager(this);
    this.audio.crossFadeTo("menu-music", { loop: true, fadeInMs: 1000 });

    this.buildLayout(width, height);
    this.bindInput();

    // Mobile bootstrap + rotate overlay
    this.mobileBootstrap = new MobileBootstrap(this);
    this.rotateOverlay = new RotateOverlay(this);

    // Subscribe to resize events
    this.resizeHandler = (gameSize: Phaser.Structs.Size) => {
      this.buildLayout(gameSize.width, gameSize.height);
    };
    this.scale.on("resize", this.resizeHandler);
  }

  private buildLayout(width: number, height: number): void {
    const s = scaleFactor(width);

    // Clear existing elements
    this.children.removeAll(true);
    this.cardsByWeaponId.clear();

    this.drawTitle(width, height, s);
    this.drawWeaponRow(width, height, s);
    this.drawInstruction(width, height, s);
    this.drawStartHint(width, height, s);
    this.drawTotalCoins(width, height, s);
    this.drawSettingsButton(width, height, s);
  }

  private drawSettingsButton(width: number, height: number, s: number): void {
    const btn = this.add
      .text(width - Math.round(90 * s), height - Math.round(30 * s), "Settings", {
        fontFamily: VISUAL_TOKENS.fontMono,
        fontSize: `${Math.max(12, Math.round(14 * s))}px`,
        color: VISUAL_TOKENS.cyan,
      })
      .setOrigin(0.5)
      .setInteractive({ useHandCursor: true });

    btn.on("pointerover", () => btn.setColor("#66ddff"));
    btn.on("pointerout", () => btn.setColor("#00ffff"));
    btn.on("pointerdown", () => this.openSettings());
  }

  private openSettings(): void {
    if (this.settingsPanel && this.settingsPanel.isVisible()) {
      return;
    }
    if (!this.settingsPanel) {
      this.settingsPanel = new SettingsPanel(this, this.audio);
    }
    this.settingsPanel.show();
  }

  private closeSettings(): void {
    if (this.settingsPanel) {
      this.settingsPanel.hide();
    }
  }

  private drawTitle(width: number, height: number, s: number): void {
    const titleStyle: Phaser.Types.GameObjects.Text.TextStyle = {
      fontFamily: VISUAL_TOKENS.fontHeading,
      fontSize: `${Math.max(28, Math.round(48 * s))}px`,
      fontStyle: "bold",
      color: VISUAL_TOKENS.text,
      align: "center",
    };

    const title = this.add
      .text(width / 2, height * 0.18, "NEON DRIFT", titleStyle)
      .setOrigin(0.5);

    title.setShadow(0, 0, VISUAL_TOKENS.cyan, Math.round(16 * s), true, true);

    this.add
      .text(
        width / 2,
        height * 0.18 + Math.round(32 * s),
        "Choose two weapons",
        {
          fontFamily: VISUAL_TOKENS.fontMono,
          fontSize: `${Math.max(12, Math.round(14 * s))}px`,
          color: VISUAL_TOKENS.mutedText,
          align: "center",
        },
      )
      .setOrigin(0.5);
  }

  private drawWeaponRow(width: number, height: number, s: number): void {
    const cardW = Math.round(CARD_WIDTH * s);
    const cardGap = Math.round(CARD_GAP * s);

    // Total span of the row so we can center the cards as a group.
    const totalWidth =
      WEAPON_CATALOG.length * cardW +
      (WEAPON_CATALOG.length - 1) * cardGap;
    const startX = width / 2 - totalWidth / 2 + cardW / 2;
    const rowY = height * 0.55;

    for (let i = 0; i < WEAPON_CATALOG.length; i++) {
      const data = WEAPON_CATALOG[i];
      const x = startX + i * (cardW + cardGap);
      const refs = this.createWeaponCard(x, rowY, data, s);
      this.cardsByWeaponId.set(data.id, refs);
    }
  }

  private createWeaponCard(
    x: number,
    y: number,
    data: WeaponCardData,
    s: number,
  ): WeaponCardRefs {
    const cardW = Math.round(CARD_WIDTH * s);
    const cardH = Math.round(CARD_HEIGHT * s);

    // Hit area is the full card — clicking anywhere inside toggles the card.
    const hit = this.add
      .rectangle(x, y, cardW, cardH, CARD_BG_COLOR, 0.9)
      .setStrokeStyle(2, CARD_BORDER_COLOR_DEFAULT, 1)
      .setInteractive({ useHandCursor: true });

    // Keep DOM-stable position so the hit zone doesn't drift.
    hit.setOrigin(0.5);

    const nameText = this.add
      .text(x, y - Math.round(46 * s), data.name, {
        fontFamily: VISUAL_TOKENS.fontHeading,
        fontSize: `${Math.max(15, Math.round(19 * s))}px`,
        fontStyle: "bold",
        color: CARD_TEXT_NAME,
        align: "center",
      })
      .setOrigin(0.5);

    const damageText = this.add
      .text(x, y - Math.round(16 * s), `DMG ${data.damage}`, {
        fontFamily: VISUAL_TOKENS.fontMono,
        fontSize: `${Math.max(12, Math.round(13 * s))}px`,
        color: CARD_TEXT_DAMAGE,
        align: "center",
      })
      .setOrigin(0.5);

    const descText = this.add
      .text(x, y + Math.round(18 * s), data.description, {
        fontFamily: VISUAL_TOKENS.fontHeading,
        fontSize: `${Math.max(12, Math.round(12 * s))}px`,
        color: CARD_TEXT_DESC,
        align: "center",
        wordWrap: { width: cardW - Math.round(16 * s) },
      })
      .setOrigin(0.5);

    const stateLabel = this.add
      .text(x, y + Math.round(52 * s), "SELECT", {
        fontFamily: VISUAL_TOKENS.fontMono,
        fontSize: `${Math.max(12, Math.round(11 * s))}px`,
        color: VISUAL_TOKENS.mutedText,
        align: "center",
      })
      .setOrigin(0.5);

    hit.on("pointerdown", () => {
      this.toggleWeapon(data.id);
    });

    // Hover affordance — brightens the border so the player knows it's clickable.
    hit.on("pointerover", () => {
      if (!this.selectedIds.includes(data.id)) {
        hit.setStrokeStyle(2, 0x66ddff, 1);
      }
    });
    hit.on("pointerout", () => {
      this.applyCardVisual(data.id);
    });

    return { hit, nameText, damageText, descText, stateLabel };
  }

  private drawInstruction(width: number, height: number, s: number): void {
    this.instructionText = this.add
      .text(width / 2, height * 0.78, "", {
        fontFamily: VISUAL_TOKENS.fontHeading,
        fontSize: `${Math.max(12, Math.round(14 * s))}px`,
        color: VISUAL_TOKENS.amber,
        align: "center",
      })
      .setOrigin(0.5);

    this.refreshInstruction();
  }

  private drawStartHint(width: number, height: number, s: number): void {
    this.startHint = this.add
      .text(width / 2, height * 0.85, "", {
        fontFamily: VISUAL_TOKENS.fontHeading,
        fontSize: `${Math.max(MENU.START_HINT_MIN_FONT_PX, Math.round(20 * s))}px`,
        fontStyle: "bold",
        color: VISUAL_TOKENS.text,
        backgroundColor: VISUAL_TOKENS.panel,
        padding: { x: 24, y: 16 },
        align: "center",
      })
      .setOrigin(0.5);

    this.startHint.setShadow(0, 0, VISUAL_TOKENS.cyan, Math.round(8 * s), true, true);
    this.startHint.setInteractive({ useHandCursor: true });
    this.startHint.on("pointerdown", () => this.tryStartRun());
    this.refreshStartHint();
  }

  private drawTotalCoins(width: number, height: number, s: number): void {
    const totalCoins = MetaProgress.load().coins;
    this.add
      .text(width / 2, height - Math.round(40 * s), `Total coins: ${totalCoins}`, {
        fontFamily: VISUAL_TOKENS.fontMono,
        fontSize: `${Math.max(12, Math.round(14 * s))}px`,
        color: "#ffd700",
        align: "center",
      })
      .setOrigin(0.5);
  }

  private bindInput(): void {
    this.keydownEnterHandler = (): void => {
      this.tryStartRun();
    };
    this.input.keyboard?.on("keydown-ENTER", this.keydownEnterHandler);

    this.keydownEscHandler = (): void => {
      if (this.settingsPanel && this.settingsPanel.isVisible()) {
        this.closeSettings();
      }
    };
    this.input.keyboard?.on("keydown-ESC", this.keydownEscHandler);
  }

  shutdown(): void {
    this.input.keyboard?.off("keydown-ENTER", this.keydownEnterHandler);
    this.input.keyboard?.off("keydown-ESC", this.keydownEscHandler);
    this.audio?.destroy();
    this.settingsPanel?.destroy();
    this.settingsPanel = null;
    this.mobileBootstrap?.destroy();
    this.rotateOverlay?.destroy();
    if (this.resizeHandler) {
      this.scale.off("resize", this.resizeHandler);
      this.resizeHandler = null;
    }
  }

  private toggleWeapon(id: string): void {
    const idx = this.selectedIds.indexOf(id);
    if (idx >= 0) {
      // Already selected — deselect.
      this.selectedIds.splice(idx, 1);
    } else {
      // Not selected — only allow up to REQUIRED_PICKS selections.
      if (this.selectedIds.length >= REQUIRED_PICKS) {
        // Silently ignore extra clicks; the instruction text already warns.
        return;
      }
      this.selectedIds.push(id);
    }

    this.applyCardVisual(id);
    this.refreshInstruction();
    this.refreshStartHint();
  }

  /**
   * Applies the visual style for a single card based on whether its ID is
   * currently in `selectedIds`.
   */
  private applyCardVisual(id: string): void {
    const refs = this.cardsByWeaponId.get(id);
    if (!refs) {
      return;
    }
    const isSelected = this.selectedIds.includes(id);
    const borderColor = isSelected
      ? CARD_BORDER_COLOR_SELECTED
      : CARD_BORDER_COLOR_DEFAULT;
    refs.hit.setStrokeStyle(2, borderColor, 1);

    if (isSelected) {
      refs.hit.setFillStyle(CARD_BG_COLOR, 1);
      refs.nameText.setColor(CARD_TEXT_NAME_SELECTED);
      refs.stateLabel.setText("SELECTED").setColor(VISUAL_TOKENS.cyan);
    } else {
      refs.hit.setFillStyle(CARD_BG_COLOR, 0.9);
      refs.nameText.setColor(CARD_TEXT_NAME);
      refs.stateLabel.setText("SELECT").setColor(VISUAL_TOKENS.mutedText);
    }
  }

  private refreshInstruction(): void {
    const remaining = REQUIRED_PICKS - this.selectedIds.length;
    if (remaining === 0) {
      const names = this.selectedIds.map((id) =>
        WEAPON_CATALOG.find((weapon) => weapon.id === id)?.name ?? id,
      );
      this.instructionText.setText("Ready: " + names.join(" + "));
      this.instructionText.setColor(VISUAL_TOKENS.cyan);
    } else if (remaining === 1) {
      this.instructionText.setText("Pick 1 more weapon");
      this.instructionText.setColor(VISUAL_TOKENS.amber);
    } else {
      this.instructionText.setText(`Pick ${remaining} weapons`);
      this.instructionText.setColor(VISUAL_TOKENS.amber);
    }
  }

  private refreshStartHint(): void {
    if (this.selectedIds.length === REQUIRED_PICKS) {
      this.startHint.setText("Start run  [ENTER]");
      this.startHint.setAlpha(1);
      this.startHint.setVisible(true);
    } else {
      this.startHint.setText("");
      this.startHint.setVisible(false);
    }
  }

  private tryStartRun(): void {
    if (this.selectedIds.length !== REQUIRED_PICKS) {
      return;
    }
    this.scene.start("GameScene", { weaponIds: [...this.selectedIds] });
  }
}

/**
 * Group of GameObjects that make up a single selectable weapon card. Kept
 * in a typed bag so we don't depend on Phaser's getByName magic.
 */
interface WeaponCardRefs {
  hit: Phaser.GameObjects.Rectangle;
  nameText: Phaser.GameObjects.Text;
  damageText: Phaser.GameObjects.Text;
  descText: Phaser.GameObjects.Text;
  stateLabel: Phaser.GameObjects.Text;
}
