/**
 * Menu principal: la capa DOM de la Armeria orbital (ADR 0020).
 *
 * La escena 3D dibuja los Pedestales y la nave; esta capa pone encima los hotspots
 * que se clickean, la ficha del Arma enfocada, los dos slots del Loadout y la barra
 * de acciones. La seleccion tiene una sola fuente de verdad —los dos slots— asi que
 * el click en 3D, el numero del teclado y el boton de equipar escriben lo mismo.
 */
import "./ui.css";
import "./menu.css";
import { DEFAULT_LOADOUT, WEAPON_ORDER, WEAPONS } from "../core/Constants";
import type { WeaponId } from "../core/Constants";
import { viewportSize } from "../core/viewport";
import { weaponPower, weaponPowerLabel } from "../weapons/dps";
import { getLang, LANGS, onLangChange, setLang, t } from "./i18n";
import type { Lang } from "./i18n";
import { META_CHANGED_EVENT } from "./dom";
import type { MetaProgress } from "../store/MetaProgress";
import { el, mount, ownKeys, refreshScreen, registerScreenLayer, setText, stack, withId } from "./dom";
import type { MenuScene } from "./MenuScene";

/** Prioridad de la capa: el menu queda debajo de cualquier otra pantalla. */
const LAYER_PRIORITY = 10;

/** Rol de cada Arma: como se juega, no cuanto pega. */
const ROLE: Record<WeaponId, string> = {
  plasma: "menu.role.equilibrio",
  pulse: "menu.role.precision",
  grenade: "menu.role.area",
  electric: "menu.role.control",
  flame: "menu.role.rafaga",
};

/** Denominadores de las barras, derivados del catalogo: si se retunea, se mueven solos. */
const MAX_DAMAGE = Math.max(...WEAPON_ORDER.map((id) => WEAPONS[id].damage));
const MAX_COOLDOWN = Math.max(...WEAPON_ORDER.map((id) => WEAPONS[id].cooldown));
const MAX_RANGE = Math.max(...WEAPON_ORDER.map((id) => WEAPONS[id].range));
const MAX_POWER = Math.max(...WEAPON_ORDER.map((id) => weaponPower(id)));

interface StatRow {
  key: string;
  label: HTMLElement;
  value: HTMLElement;
  fill: HTMLElement;
}

export class MenuOverlay {
  private readonly root: HTMLElement;
  private readonly meta: MetaProgress;
  private readonly scene: MenuScene;
  private readonly hotspots = new Map<WeaponId, HTMLButtonElement>();
  private readonly labels = new Map<WeaponId, HTMLElement>();
  private readonly rows: StatRow[] = [];
  private readonly slots: [WeaponId, WeaponId] = [DEFAULT_LOADOUT[0], DEFAULT_LOADOUT[1]];
  private readonly slotButtons: [HTMLButtonElement, HTMLButtonElement];
  private readonly slotNames: [HTMLElement, HTMLElement];
  private readonly coins: HTMLElement;
  private readonly records: HTMLElement;
  private readonly subtitle: HTMLElement;
  private readonly hint: HTMLElement;
  private readonly eyebrow: HTMLElement;
  private readonly weaponName: HTMLElement;
  private readonly weaponRole: HTMLElement;
  private readonly weaponBlurb: HTMLElement;
  private readonly demoTitle: HTMLElement;
  private readonly demoBody: HTMLElement;
  private readonly lock: HTMLElement;
  private readonly equipButton: HTMLButtonElement;
  private readonly langButtons = new Map<Lang, HTMLButtonElement>();
  private readonly audioHint: HTMLElement;
  private readonly coinsLabel: HTMLElement;
  private readonly settingsText: HTMLElement;
  private readonly shopText: HTMLElement;
  private readonly startText: HTMLElement;
  private active: 0 | 1 = 0;
  private focused: WeaponId = WEAPON_ORDER[0];
  private onStart: ((loadout: [WeaponId, WeaponId]) => void) | null = null;
  private onSettings: (() => void) | null = null;
  private onShop: (() => void) | null = null;
  private release: (() => void) | null = null;
  private releaseLang: (() => void) | null = null;

  constructor(meta: MetaProgress, scene: MenuScene) {
    this.meta = meta;
    this.scene = scene;
    const root = withId("div", "menu", "overlay overlay--menu");
    root.hidden = true;

    const subtitle = el("p", "menu-subtitle");
    const hint = el("p", "menu-hint");
    const brand = stack("menu-brand", el("h1", "menu-title", "Neon Drift"), subtitle, hint);

    // --- hotspots sobre los Pedestales ---
    const hotspots = el("div", "menu-hotspots");
    for (const id of WEAPON_ORDER) {
      const label = el("span", "menu-hotspot-label");
      const meta2 = el("span", "menu-hotspot-meta");
      // El nombre accesible ya lo pone el label visible; aca solo va el poder, una vez: el
      // total del escenario que el Arma gana, no un DPS crudo que castiga al area.
      const power = el("span", "weapon-stat--power", weaponPowerLabel(id));
      meta2.append(power);
      const button = withId("button", "menu-weapon-" + id, "menu-hotspot");
      button.type = "button";
      button.dataset["weapon"] = id;
      button.append(label, meta2);
      button.addEventListener("click", () => {
        this.focus(id);
        this.equip(id);
      });
      button.addEventListener("mouseenter", () => {
        this.focus(id);
        this.preview(id);
      });
      button.addEventListener("focus", () => this.focus(id));
      this.hotspots.set(id, button);
      this.labels.set(id, label);
      hotspots.append(button);
    }

    // --- panel de detalle ---
    const eyebrow = el("p", "menu-eyebrow");
    const weaponName = el("h2", "menu-weapon");
    const weaponRole = el("p", "menu-role");
    const weaponBlurb = el("p", "menu-blurb");
    const stats = el("div", "menu-stats");
    for (const key of ["damage", "cadence", "range", "power"]) {
      const value = el("span", "menu-stat-value");
      const fill = el("i");
      const meter = el("div", "menu-meter");
      meter.append(fill);
      const label = el("span", "menu-stat-label");
      const row = stack("menu-stat", stack("menu-stat-top", label, value), meter);
      this.rows.push({ key, label, value, fill });
      stats.append(row);
    }
    const demoTitle = el("strong");
    const demoBody = el("span");
    const demo = stack("menu-demo", el("span", "menu-demo-key", "▷"), stack("menu-demo-copy", demoTitle, demoBody));
    const lock = el("div", "menu-lock");
    const slotNames: HTMLElement[] = [];
    const slotButtons: HTMLButtonElement[] = [];
    const slotsRow = el("div", "menu-slots");
    for (let index = 0; index < 2; index++) {
      const key = el("span", "menu-slot-key");
      const name = el("span", "menu-slot-name");
      const button = withId("button", "menu-slot-" + (index === 0 ? "a" : "b"), "menu-slot");
      button.type = "button";
      button.append(key, name);
      button.addEventListener("click", () => this.setActive(index === 0 ? 0 : 1));
      slotNames.push(name);
      slotButtons.push(button);
      slotsRow.append(button);
    }
    const equip = withId("button", "menu-equip", "menu-equip");
    equip.type = "button";
    equip.addEventListener("click", () => this.equip(this.focused));
    const panel = stack(
      "menu-panel",
      eyebrow,
      weaponName,
      weaponRole,
      weaponBlurb,
      stats,
      demo,
      lock,
      slotsRow,
      equip,
    );

    // --- barra de acciones ---
    const coins = withId("strong", "menu-coins-value", "menu-coins-value");
    const coinsLabel = el("span", "menu-coins-label");
    const records = withId("p", "menu-records", "menu-records");
    const lang = el("div", "menu-lang");
    for (const code of LANGS) {
      const button = withId("button", "menu-lang-" + code, "menu-lang-button");
      button.type = "button";
      button.textContent = code.toUpperCase();
      button.addEventListener("click", () => setLang(code));
      this.langButtons.set(code, button);
      lang.append(button);
    }
    const settingsText = el("span", "menu-button-label");
    const settings = withId("button", "menu-settings", "nd-button nd-button--ghost");
    settings.type = "button";
    settings.append(settingsText);
    settings.addEventListener("click", () => this.onSettings?.());
    const shopText = el("span", "menu-button-label");
    const shop = withId("button", "menu-shop", "nd-button nd-button--ghost");
    shop.type = "button";
    shop.append(shopText);
    shop.addEventListener("click", () => this.onShop?.());
    const startText = el("span", "menu-button-label");
    const start = withId("button", "menu-start", "nd-button nd-button--primary");
    start.type = "button";
    start.append(startText);
    start.addEventListener("click", () => this.startRun());
    const audioHint = withId("p", "menu-audio-hint", "menu-audio-hint");
    audioHint.hidden = true;
    const actions = stack("menu-actions", audioHint, lang, settings, shop, start);
    const actionbar = stack(
      "menu-actionbar",
      stack("menu-coins", coinsLabel, coins),
      records,
      el("div", "menu-spacer"),
      actions,
    );

    root.append(stack("menu-shell", brand, hotspots, panel, actionbar));
    mount(root);
    registerScreenLayer("menu", "menu", LAYER_PRIORITY);

    this.root = root;
    this.audioHint = audioHint;
    this.subtitle = subtitle;
    this.hint = hint;
    this.eyebrow = eyebrow;
    this.weaponName = weaponName;
    this.weaponRole = weaponRole;
    this.weaponBlurb = weaponBlurb;
    this.demoTitle = demoTitle;
    this.demoBody = demoBody;
    this.lock = lock;
    this.equipButton = equip;
    this.coins = coins;
    this.coinsLabel = coinsLabel;
    this.records = records;
    this.startText = startText;
    this.settingsText = settingsText;
    this.shopText = shopText;
    this.slotButtons = [slotButtons[0], slotButtons[1]];
    this.slotNames = [slotNames[0], slotNames[1]];

    document.addEventListener(META_CHANGED_EVENT, this.syncMeta);
    this.scene.setLoadout(this.slots);
    this.releaseLang = onLangChange(() => this.applyLang());
    this.applyLang();
  }

  get visible(): boolean {
    return !this.root.hidden;
  }

  /** El navegador todavia no dejo sonar: el Menu lo dice en vez de quedarse mudo sin avisar. */
  setAudioLocked(locked: boolean): void {
    this.audioHint.hidden = !locked;
    setText(this.audioHint, t("menu.audio.locked"));
  }

  /** Suelta las teclas sin ocultarse: lo usa un modal que se abre encima (Ajustes). */
  suspend(): void {
    this.release?.();
    this.release = null;
  }

  /** Suelta lo que quedo escuchando fuera del DOM: el Menu vive lo que vive Game. */
  dispose(): void {
    this.releaseLang?.();
    this.releaseLang = null;
    document.removeEventListener(META_CHANGED_EVENT, this.syncMeta);
  }

  /** El Loadout elegido, para Game. */
  get loadout(): [WeaponId, WeaponId] {
    return [this.slots[0], this.slots[1]];
  }

  show(
    onStart: (loadout: [WeaponId, WeaponId]) => void,
    onSettings: () => void,
    onShop: () => void,
  ): void {
    this.onStart = onStart;
    this.onSettings = onSettings;
    this.onShop = onShop;
    this.scene.setDrift(!prefersReducedMotion());
    this.scene.setLoadout(this.slots);
    this.refresh();
    this.root.hidden = false;
    refreshScreen();
    this.syncAnchors();
    this.release?.();
    this.release = ownKeys((event) => this.handleKey(event));
  }

  hide(): void {
    this.root.hidden = true;
    this.release?.();
    this.release = null;
    this.onStart = null;
    this.onSettings = null;
    this.onShop = null;
    refreshScreen();
  }

  /** Cada frame del Menu: los hotspots siguen al Pedestal proyectado. */
  syncAnchors(): void {
    if (this.root.hidden) return;
    const { width, height } = viewportSize();
    for (const anchor of this.scene.anchors(width, height)) {
      const button = this.hotspots.get(anchor.id);
      if (button === undefined) continue;
      const size = Math.round(anchor.radius * 2);
      button.style.left = Math.round(anchor.x) + "px";
      button.style.top = Math.round(anchor.y) + "px";
      button.style.width = size + "px";
      button.style.height = size + "px";
    }
  }

  /** Enfoca un Arma: cambia la ficha y enciende su Pedestal. */
  focus(id: WeaponId): void {
    this.focused = id;
    this.scene.focus(id);
    this.refresh();
  }

  /** Dispara la Demo de Arma sin equipar: lo usa el hover y el gate. */
  preview(id: WeaponId): void {
    this.scene.preview(id);
  }

  private setActive(slot: 0 | 1): void {
    this.active = slot;
    this.refresh();
  }

  /**
   * Equipa un Arma en el slot activo. Si ya vive en el otro slot, se intercambian:
   * el Loadout nunca lleva dos veces la misma Arma y nunca queda incompleto.
   */
  private equip(id: WeaponId): void {
    const other: 0 | 1 = this.active === 0 ? 1 : 0;
    if (this.slots[this.active] !== id) {
      if (this.slots[other] === id) {
        const previous = this.slots[this.active];
        this.slots[this.active] = id;
        this.slots[other] = previous;
      } else {
        this.slots[this.active] = id;
      }
      this.scene.setLoadout(this.slots);
    }
    this.preview(id);
    this.refresh();
  }

  private startRun(): void {
    const onStart = this.onStart;
    const loadout: [WeaponId, WeaponId] = [this.slots[0], this.slots[1]];
    this.hide();
    onStart?.(loadout);
  }

  private refresh(): void {
    const weapon = WEAPONS[this.focused];
    setText(
      this.eyebrow,
      t("menu.focused", {
        index: WEAPON_ORDER.indexOf(this.focused) + 1,
        total: WEAPON_ORDER.length,
      }),
    );
    setText(this.weaponName, weapon.name);
    setText(this.weaponRole, t(ROLE[this.focused]));
    setText(this.weaponBlurb, t("menu.weapon." + this.focused + ".blurb"));
    setText(this.demoTitle, t("menu.demo.title"));
    setText(this.demoBody, t("menu.demo.body"));
    setText(this.lock, "◆ " + t("menu.evolution.locked"));

    const values: Record<string, { value: string; percent: number }> = {
      damage: { value: String(weapon.damage), percent: (weapon.damage / MAX_DAMAGE) * 100 },
      cadence: { value: weapon.cooldown.toFixed(2) + " s", percent: (1 - weapon.cooldown / MAX_COOLDOWN) * 100 },
      range: { value: weapon.range.toFixed(1) + " m", percent: (weapon.range / MAX_RANGE) * 100 },
      power: { value: weaponPowerLabel(this.focused), percent: (weaponPower(this.focused) / MAX_POWER) * 100 },
    };
    for (const row of this.rows) {
      setText(row.label, t("menu.stat." + row.key));
      const entry = values[row.key];
      if (entry === undefined) continue;
      setText(row.value, entry.value);
      row.fill.style.width = Math.max(4, Math.min(100, entry.percent)).toFixed(1) + "%";
    }

    for (const id of WEAPON_ORDER) {
      const hotspot = this.hotspots.get(id);
      const label = this.labels.get(id);
      if (hotspot === undefined || label === undefined) continue;
      const inSlot = this.slots.indexOf(id);
      const suffix = inSlot >= 0 ? " · " + (inSlot === 0 ? t("menu.slot.a") : t("menu.slot.b")) : "";
      setText(label, WEAPONS[id].name + " · " + (WEAPON_ORDER.indexOf(id) + 1) + suffix);
      hotspot.classList.toggle("is-focused", id === this.focused);
      hotspot.setAttribute("aria-pressed", inSlot >= 0 ? "true" : "false");
    }

    for (const index of [0, 1] as const) {
      const button = this.slotButtons[index];
      const name = this.slotNames[index];
      const key = button.querySelector(".menu-slot-key");
      if (key !== null) {
        const label = index === 0 ? t("menu.slot.a") : t("menu.slot.b");
        setText(key as HTMLElement, this.active === index ? label + " · " + t("menu.slot.active") : label);
      }
      setText(name, WEAPONS[this.slots[index]].name);
      button.classList.toggle("is-active", this.active === index);
      button.setAttribute("aria-pressed", this.active === index ? "true" : "false");
    }

    setText(this.equipButton, t("menu.equip", { slot: this.active === 0 ? t("menu.slot.a") : t("menu.slot.b") }));
    setText(this.coins, String(this.meta.coins));
    this.syncRecords();
  }

  /** Pie de records: la cuenta, no la partida. */
  private syncRecords(): void {
    // Tres claves, una linea: el catalogo no compone frases, las compone la Pantalla.
    setText(
      this.records,
      [
        t("menu.records.bestWave") + " " + this.meta.bestWave,
        this.meta.bestTimeSec + " s",
        t("menu.records.runs") + " " + this.meta.runsPlayed,
      ].join(" · "),
    );
  }

  private readonly syncMeta = (): void => {
    setText(this.coins, String(this.meta.coins));
    this.syncRecords();
  };

  /** Relee el catalogo cuando cambia el idioma: no hay texto escrito a mano. */
  private applyLang(): void {
    setText(this.subtitle, t("menu.subtitle"));
    setText(this.hint, t("menu.hint"));
    setText(this.coinsLabel, t("menu.coins"));
    setText(this.settingsText, t("menu.actions.settings"));
    setText(this.shopText, t("menu.actions.shop"));
    setText(this.startText, t("menu.actions.start"));
    for (const [code, button] of this.langButtons) {
      button.classList.toggle("is-active", code === getLang());
      button.setAttribute("aria-pressed", code === getLang() ? "true" : "false");
      button.setAttribute("aria-label", t("settings.lang") + ": " + code.toUpperCase());
    }
    for (const [key, button] of this.hotspots) {
      const power = button.querySelector(".weapon-stat--power");
      if (power !== null) setText(power as HTMLElement, weaponPowerLabel(key));
    }
    this.refresh();
  }

  private handleKey(event: KeyboardEvent): boolean {
    if (event.key === "Enter") {
      // Con un control enfocado, Enter es de ese control: el atajo solo vale en el lienzo.
      const active = document.activeElement;
      if (active instanceof HTMLElement && active !== this.root && this.root.contains(active)) {
        if (active.tagName === "BUTTON" || active.tagName === "INPUT") return false;
      }
      this.startRun();
      return true;
    }
    if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
      const step = event.key === "ArrowLeft" ? -1 : 1;
      const index = (WEAPON_ORDER.indexOf(this.focused) + step + WEAPON_ORDER.length) % WEAPON_ORDER.length;
      const next = WEAPON_ORDER[index];
      if (next !== undefined) {
        this.focus(next);
        this.preview(next);
      }
      return true;
    }
    if (event.key === "ArrowUp" || event.key === "ArrowDown") {
      this.setActive(this.active === 0 ? 1 : 0);
      return true;
    }
    const slot = Number.parseInt(event.key, 10);
    if (!Number.isInteger(slot) || slot < 1 || slot > WEAPON_ORDER.length) return false;
    const id = WEAPON_ORDER[slot - 1];
    if (id !== undefined) {
      this.focus(id);
      this.equip(id);
    }
    return true;
  }
}

function prefersReducedMotion(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}
