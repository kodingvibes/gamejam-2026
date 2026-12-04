import Phaser from "phaser";
import { Player } from "../entities/Player";
import { Weapon } from "../weapons/Weapon";
import { WaveManager } from "../systems/WaveManager";
import { LevelUpManager } from "../systems/LevelUpManager";
import { HUD as HUD_CONST } from "../core/Constants";
import { getHUDLayout, type HUDLayout, type Rect } from "./HUDLayout";
import { VISUAL_HEX, VISUAL_TOKENS } from "./VisualTokens";

/** A horizontal fill bar with no label; labels are laid out separately. */
class Bar {
  public readonly bg: Phaser.GameObjects.Graphics;
  public readonly fill: Phaser.GameObjects.Graphics;

  constructor(
    scene: Phaser.Scene,
    private readonly rect: Rect,
    bgColor: number,
    private fillColor: number,
    depth: number,
  ) {
    this.bg = scene.add.graphics();
    this.bg.fillStyle(bgColor, 1);
    this.bg.fillRect(rect.x, rect.y, rect.w, rect.h);
    this.bg.setScrollFactor(0);
    this.bg.setDepth(depth);

    this.fill = scene.add.graphics();
    this.fill.setScrollFactor(0);
    this.fill.setDepth(depth + 1);
  }

  public setPercent(pct: number): void {
    this.fill.clear();
    if (pct <= 0) return;
    this.fill.fillStyle(this.fillColor, 1);
    this.fill.fillRect(
      this.rect.x,
      this.rect.y,
      Math.max(1, Math.floor(this.rect.w * Math.min(1, pct))),
      this.rect.h,
    );
  }

  public setColor(color: number): void {
    this.fillColor = color;
  }

  public destroy(): void {
    this.bg.destroy();
    this.fill.destroy();
  }
}

class WeaponSlot {
  private bg!: Phaser.GameObjects.Graphics;
  private border!: Phaser.GameObjects.Graphics;
  private nameLabel!: Phaser.GameObjects.Text;
  private hintLabel!: Phaser.GameObjects.Text;
  private cooldownBar!: Bar;
  private lastWeaponName = "";
  private lastCooldownPct = -1;
  private lastActive: boolean | null = null;
  private readonly hit: Phaser.GameObjects.Zone;

  constructor(
    scene: Phaser.Scene,
    private readonly rect: Rect,
    fontSize: number,
    private readonly index: number,
    onSelect: (index: number) => void,
  ) {
    this.bg = scene.add.graphics();
    this.bg.fillStyle(VISUAL_HEX.panel, VISUAL_TOKENS.panelAlpha);
    this.bg.fillRect(rect.x, rect.y, rect.w, rect.h);
    this.bg.setScrollFactor(0);
    this.bg.setDepth(900);

    this.border = scene.add.graphics();
    this.border.setScrollFactor(0);
    this.border.setDepth(901);

    this.nameLabel = scene.add
      .text(rect.x + rect.w / 2, rect.y + rect.h * 0.38, "", {
        fontFamily: VISUAL_TOKENS.fontMono,
        fontSize: fontSize + "px",
        color: VISUAL_TOKENS.text,
      })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(903);

    this.hintLabel = scene.add
      .text(rect.x + rect.w / 2, rect.y + rect.h * 0.68, "", {
        fontFamily: VISUAL_TOKENS.fontMono,
        fontSize: Math.max(12, fontSize - 1) + "px",
        color: VISUAL_TOKENS.mutedText,
      })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(903);

    this.cooldownBar = new Bar(
      scene,
      {
        x: rect.x + 8,
        y: rect.y + rect.h - 6,
        w: rect.w - 16,
        h: Math.max(3, Math.round(HUD_CONST.COOLDOWN_BAR_H)),
      },
      HUD_CONST.COOLDOWN_BAR_BG,
      VISUAL_HEX.cyan,
      902,
    );

    this.hit = scene.add
      .zone(rect.x + rect.w / 2, rect.y + rect.h / 2, rect.w, rect.h)
      .setScrollFactor(0)
      .setDepth(904)
      .setInteractive({ useHandCursor: true });
    this.hit.on("pointerdown", () => {
      if (this.lastActive !== true) onSelect(this.index);
    });
  }

  public update(
    weapon: Weapon | undefined,
    active: boolean,
    time: number,
    forceRefresh: boolean,
  ): void {
    if (active !== this.lastActive || forceRefresh) {
      this.lastActive = active;
      this.border.clear();
      this.border.lineStyle(active ? 3 : 1, active ? VISUAL_HEX.cyan : VISUAL_HEX.muted, active ? 1 : 0.7);
      this.border.strokeRect(this.rect.x, this.rect.y, this.rect.w, this.rect.h);
      this.hintLabel.setText(active ? "ACTIVE" : "TAP TO SWITCH");
      this.hintLabel.setColor(active ? VISUAL_TOKENS.cyan : VISUAL_TOKENS.mutedText);
    }

    if (!weapon) {
      if (this.lastWeaponName !== "") {
        this.lastWeaponName = "";
        this.nameLabel.setText("EMPTY");
        this.hintLabel.setText("");
        this.cooldownBar.setPercent(0);
        this.lastCooldownPct = -1;
      }
      return;
    }

    const displayName = weapon.getDisplayName().toUpperCase();
    if (displayName !== this.lastWeaponName) {
      this.lastWeaponName = displayName;
      this.nameLabel.setText(displayName);
      this.nameLabel.setColor(active ? VISUAL_TOKENS.text : VISUAL_TOKENS.mutedText);
    }

    let pct = 1;
    if (weapon.cooldown > 0) {
      pct = Math.max(0, Math.min(1, (time - weapon.lastFiredAt) / weapon.cooldown));
    }
    if (Math.abs(pct - this.lastCooldownPct) > 0.01 || forceRefresh) {
      this.lastCooldownPct = pct;
      this.cooldownBar.setColor(active ? VISUAL_HEX.cyan : VISUAL_HEX.muted);
      this.cooldownBar.setPercent(pct);
    }
  }

  public destroy(): void {
    this.hit.destroy();
    this.bg.destroy();
    this.border.destroy();
    this.nameLabel.destroy();
    this.hintLabel.destroy();
    this.cooldownBar.destroy();
  }
}

export interface HUDOptions {
  onWeaponSlot?: (index: number) => void;
  onPauseRequested?: () => void;
}

export class HUD {
  private scene: Phaser.Scene;
  private readonly options: HUDOptions;
  private layout!: HUDLayout;

  private leftPanel!: Phaser.GameObjects.Graphics;
  private rightPanel!: Phaser.GameObjects.Graphics;
  private weaponPanel!: Phaser.GameObjects.Graphics;
  private hpText!: Phaser.GameObjects.Text;
  private shieldText!: Phaser.GameObjects.Text;
  private hpBar!: Bar;
  private shieldBar!: Bar;
  private coinsLabel!: Phaser.GameObjects.Text;
  private waveLabel!: Phaser.GameObjects.Text;
  private levelLabel!: Phaser.GameObjects.Text;
  private hordeLabel!: Phaser.GameObjects.Text;
  private xpBar!: Bar;
  private muteBg!: Phaser.GameObjects.Graphics;
  private muteLabel!: Phaser.GameObjects.Text;
  private muteHit!: Phaser.GameObjects.Zone;
  private pauseBg!: Phaser.GameObjects.Graphics;
  private pauseLabel!: Phaser.GameObjects.Text;
  private pauseHit!: Phaser.GameObjects.Zone;
  private weaponSlots: WeaponSlot[] = [];
  private buffLabels: Phaser.GameObjects.Text[] = [];

  private lastHp = -1;
  private lastShield = -1;
  private lastCoins = -1;
  private lastWave = -1;
  private lastLevel = -1;
  private lastXpPct = -1;
  private lastActiveWeaponIndex = -1;
  private lastBuffSignature = "";
  private lastHordeText = "";

  public coins = 0;
  private resizeHandler: ((gameSize: Phaser.Structs.Size) => void) | null = null;

  constructor(scene: Phaser.Scene, options: HUDOptions = {}) {
    this.scene = scene;
    this.options = options;
    this.buildLayout(scene.scale.width, scene.scale.height);
    this.resizeHandler = (gameSize) => this.buildLayout(gameSize.width, gameSize.height);
    scene.scale.on("resize", this.resizeHandler);
  }

  private button(
    rect: Rect,
    label: string,
    fontSize: number,
    depth: number,
  ): { bg: Phaser.GameObjects.Graphics; text: Phaser.GameObjects.Text; hit: Phaser.GameObjects.Zone } {
    const bg = this.scene.add.graphics();
    bg.fillStyle(VISUAL_HEX.panel, 0.9);
    bg.fillRect(rect.x, rect.y, rect.w, rect.h);
    bg.lineStyle(1, VISUAL_HEX.cyan, 0.55);
    bg.strokeRect(rect.x, rect.y, rect.w, rect.h);
    bg.setScrollFactor(0);
    bg.setDepth(depth);

    const text = this.scene.add
      .text(rect.x + rect.w / 2, rect.y + rect.h / 2, label, {
        fontFamily: VISUAL_TOKENS.fontMono,
        fontSize: fontSize + "px",
        color: VISUAL_TOKENS.mutedText,
      })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(depth + 1);

    const hit = this.scene.add
      .zone(rect.x + rect.w / 2, rect.y + rect.h / 2, rect.w, rect.h)
      .setScrollFactor(0)
      .setDepth(depth + 2)
      .setInteractive({ useHandCursor: true });
    return { bg, text, hit };
  }

  private destroyBuilt(): void {
    this.leftPanel?.destroy();
    this.rightPanel?.destroy();
    this.weaponPanel?.destroy();
    this.hpText?.destroy();
    this.shieldText?.destroy();
    this.hpBar?.destroy();
    this.shieldBar?.destroy();
    this.coinsLabel?.destroy();
    this.waveLabel?.destroy();
    this.levelLabel?.destroy();
    this.hordeLabel?.destroy();
    this.xpBar?.destroy();
    this.muteBg?.destroy();
    this.muteLabel?.destroy();
    this.muteHit?.destroy();
    this.pauseBg?.destroy();
    this.pauseLabel?.destroy();
    this.pauseHit?.destroy();
    for (const label of this.buffLabels) label.destroy();
    this.buffLabels = [];
    for (const slot of this.weaponSlots) slot.destroy();
    this.weaponSlots = [];
  }

  private buildLayout(width: number, height: number): void {
    this.destroyBuilt();
    const layout = getHUDLayout(width, height);
    this.layout = layout;
    const { fonts } = layout;

    const panelStyle = (rect: Rect): Phaser.GameObjects.Graphics => {
      const g = this.scene.add.graphics();
      g.fillStyle(VISUAL_HEX.panel, VISUAL_TOKENS.panelAlpha);
      g.fillRect(rect.x, rect.y, rect.w, rect.h);
      g.lineStyle(1, VISUAL_HEX.cyan, VISUAL_TOKENS.borderAlpha);
      g.strokeRect(rect.x, rect.y, rect.w, rect.h);
      g.setScrollFactor(0);
      g.setDepth(HUD_CONST.DEPTH_BG);
      return g;
    };

    this.leftPanel = panelStyle(layout.leftPanel);
    this.rightPanel = panelStyle(layout.rightPanel);
    this.weaponPanel = panelStyle(layout.weaponPanel);

    this.hpText = this.scene.add
      .text(layout.hpLabel.x, layout.hpLabel.y, "HP 100/100", {
        fontFamily: VISUAL_TOKENS.fontMono,
        fontSize: fonts.hud + "px",
        color: VISUAL_TOKENS.text,
      })
      .setScrollFactor(0)
      .setDepth(HUD_CONST.DEPTH_LABEL);
    this.shieldText = this.scene.add
      .text(layout.shieldLabel.x, layout.shieldLabel.y, "SHIELD 50/50", {
        fontFamily: VISUAL_TOKENS.fontMono,
        fontSize: fonts.hud + "px",
        color: VISUAL_TOKENS.cyan,
      })
      .setScrollFactor(0)
      .setDepth(HUD_CONST.DEPTH_LABEL);

    this.hpBar = new Bar(this.scene, layout.hpBar, 0x2a1118, VISUAL_HEX.coral, 901);
    this.shieldBar = new Bar(this.scene, layout.shieldBar, 0x0c2433, VISUAL_HEX.cyan, 901);
    this.hpBar.setPercent(1);
    this.shieldBar.setPercent(1);

    this.coinsLabel = this.scene.add
      .text(layout.coinsText.x + layout.coinsText.w / 2, layout.coinsText.y, "COINS 0", {
        fontFamily: VISUAL_TOKENS.fontMono,
        fontSize: fonts.hud + "px",
        color: "#ffd700",
      })
      .setOrigin(0.5, 0)
      .setScrollFactor(0)
      .setDepth(HUD_CONST.DEPTH_LABEL);

    this.waveLabel = this.scene.add
      .text(layout.waveText.x, layout.waveText.y, "WAVE 1", {
        fontFamily: VISUAL_TOKENS.fontMono,
        fontSize: fonts.wave + "px",
        color: VISUAL_TOKENS.text,
      })
      .setScrollFactor(0)
      .setDepth(HUD_CONST.DEPTH_LABEL);
    this.levelLabel = this.scene.add
      .text(layout.waveText.x + layout.waveText.w, layout.waveText.y, "LV 1", {
        fontFamily: VISUAL_TOKENS.fontMono,
        fontSize: fonts.wave + "px",
        color: VISUAL_TOKENS.cyan,
      })
      .setOrigin(1, 0)
      .setScrollFactor(0)
      .setDepth(HUD_CONST.DEPTH_LABEL);
    this.hordeLabel = this.scene.add
      .text(layout.hordeText.x, layout.hordeText.y, "HORDE 25s", {
        fontFamily: VISUAL_TOKENS.fontMono,
        fontSize: fonts.small + "px",
        color: VISUAL_TOKENS.mutedText,
      })
      .setScrollFactor(0)
      .setDepth(HUD_CONST.DEPTH_LABEL);

    this.xpBar = new Bar(
      this.scene,
      layout.xpBar,
      HUD_CONST.XP_BAR_BG,
      HUD_CONST.XP_BAR_FILL,
      903,
    );
    this.xpBar.setPercent(0);

    const pause = this.button(layout.pause, "PAUSE", fonts.pause, HUD_CONST.DEPTH_LABEL);
    this.pauseBg = pause.bg;
    this.pauseLabel = pause.text;
    this.pauseHit = pause.hit;
    this.pauseLabel.setColor(VISUAL_TOKENS.cyan);
    this.pauseHit.on("pointerdown", () => this.options.onPauseRequested?.());

    const mute = this.button(
      layout.mute,
      this.scene.sound.mute ? "ON" : "MUTE",
      fonts.small,
      HUD_CONST.DEPTH_LABEL,
    );
    this.muteBg = mute.bg;
    this.muteLabel = mute.text;
    this.muteHit = mute.hit;
    this.muteHit.on("pointerdown", () => {
      this.scene.sound.mute = !this.scene.sound.mute;
      this.muteLabel.setText(this.scene.sound.mute ? "ON" : "MUTE");
      this.muteLabel.setColor(this.scene.sound.mute ? VISUAL_TOKENS.mutedText : VISUAL_TOKENS.text);
    });

    for (let i = 0; i < 2; i++) {
      this.weaponSlots.push(
        new WeaponSlot(
          this.scene,
          layout.weaponSlots[i],
          fonts.slot,
          i,
          (index) => this.options.onWeaponSlot?.(index),
        ),
      );
    }
  }

  public update(
    player: Player,
    waveManager: WaveManager,
    levelUpManager: LevelUpManager,
    time: number,
  ): void {
    const hpInt = Math.round(player.hp);
    if (hpInt !== this.lastHp) {
      this.lastHp = hpInt;
      this.hpBar.setPercent(player.hpPercent);
      this.hpText.setText("HP " + hpInt + "/" + player.maxHp);
    }

    const shieldInt = Math.round(player.shield);
    if (shieldInt !== this.lastShield) {
      this.lastShield = shieldInt;
      this.shieldBar.setPercent(player.shieldPercent);
      this.shieldText.setText("SHIELD " + shieldInt + "/" + player.maxShield);
    }

    if (this.coins !== this.lastCoins) {
      this.lastCoins = this.coins;
      this.coinsLabel.setText("COINS " + this.coins);
    }

    if (waveManager.currentWave !== this.lastWave) {
      this.lastWave = waveManager.currentWave;
      this.waveLabel.setText("WAVE " + waveManager.currentWave);
    }
    if (levelUpManager.level !== this.lastLevel) {
      this.lastLevel = levelUpManager.level;
      this.levelLabel.setText("LV " + levelUpManager.level);
    }

    const seconds = Math.max(0, Math.ceil(waveManager.nextHordeInMs / 1000));
    const hordeText = waveManager.isHordeActive
      ? "HORDE ACTIVE"
      : waveManager.isHordeWarningActive
        ? "HORDE INCOMING " + seconds + "s"
        : "HORDE " + seconds + "s";
    if (hordeText !== this.lastHordeText) {
      this.lastHordeText = hordeText;
      this.hordeLabel.setText(hordeText);
      this.hordeLabel.setColor(
        waveManager.isHordeWarningActive || waveManager.isHordeActive
          ? VISUAL_TOKENS.amber
          : VISUAL_TOKENS.mutedText,
      );
    }

    const xpPct =
      levelUpManager.killsRequired > 0
        ? Math.min(1, levelUpManager.killsThisLevel / levelUpManager.killsRequired)
        : 0;
    if (Math.abs(xpPct - this.lastXpPct) > 0.005) {
      this.lastXpPct = xpPct;
      this.xpBar.setPercent(xpPct);
    }

    const activeBuffs = levelUpManager
      .getActivePowerUps(time)
      .slice(0, HUD_CONST.BUFF_MAX_VISIBLE);
    const buffSignature = activeBuffs
      .map((buff) => {
        const clock = buff.permanent
          ? "permanent"
          : String(Math.ceil((buff.remainingMs ?? 0) / 1000));
        return buff.id + ":" + clock;
      })
      .join("|");
    if (buffSignature !== this.lastBuffSignature) {
      this.lastBuffSignature = buffSignature;
      const rowH = Math.max(16, Math.round(HUD_CONST.BUFF_ROW_H * this.layout.scale));
      while (this.buffLabels.length < activeBuffs.length) {
        this.buffLabels.push(
          this.scene.add
            .text(
              this.layout.buffOrigin.x,
              this.layout.buffOrigin.y + this.buffLabels.length * rowH,
              "",
              {
                fontFamily: VISUAL_TOKENS.fontMono,
                fontSize: this.layout.fonts.buff + "px",
                color: VISUAL_TOKENS.cyan,
              },
            )
            .setScrollFactor(0)
            .setDepth(HUD_CONST.DEPTH_LABEL),
        );
      }
      for (let i = 0; i < this.buffLabels.length; i++) {
        const label = this.buffLabels[i];
        const buff = activeBuffs[i];
        if (!buff) {
          label.setVisible(false);
          continue;
        }
        label.setVisible(true);
        label.setColor(buff.permanent ? VISUAL_TOKENS.cyan : VISUAL_TOKENS.amber);
        label.setText(
          buff.permanent
            ? buff.name + "  ∞"
            : buff.name + "  " + Math.ceil((buff.remainingMs ?? 0) / 1000) + "s",
        );
      }
    }

    const activeIdx = player.activeWeaponIndex;
    const activeChanged = activeIdx !== this.lastActiveWeaponIndex;
    if (activeChanged) this.lastActiveWeaponIndex = activeIdx;
    for (let i = 0; i < this.weaponSlots.length; i++) {
      this.weaponSlots[i].update(player.weapons[i], i === activeIdx, time, activeChanged);
    }
  }

  public destroy(): void {
    if (this.resizeHandler) {
      this.scene.scale.off("resize", this.resizeHandler);
      this.resizeHandler = null;
    }
    this.destroyBuilt();
  }
}
