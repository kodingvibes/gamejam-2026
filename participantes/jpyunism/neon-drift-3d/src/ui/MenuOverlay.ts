import "./ui.css";
import { DEFAULT_LOADOUT, WEAPONS, WEAPON_ORDER } from "../core/Constants";
import type { WeaponId } from "../core/Constants";
import { META_CHANGED_EVENT } from "./dom";
import type { MetaProgress } from "../store/MetaProgress";
import { el, mount, ownKeys, refreshScreen, registerScreenLayer, setText, stack, withId } from "./dom";
import { weaponDpsLabel } from "../weapons/dps";

/** Prioridad de la capa: el menu queda debajo de cualquier otra pantalla. */
const LAYER_PRIORITY = 10;

/** Armas que lleva un Run. */
const LOADOUT_SIZE = 2;

/**
 * Menu principal: titulo, las cinco armas y el contador de monedas persistidas.
 * Arranca con las manos vacias y obliga a elegir exactamente dos, como el
 * original; la eleccion se mantiene entre visitas para no perderla al volver
 * desde el game over (el original reiniciaba con el loadout por defecto).
 */
export class MenuOverlay {
  private readonly root: HTMLElement;
  private readonly meta: MetaProgress;
  private readonly cards = new Map<WeaponId, HTMLButtonElement>();
  private readonly states = new Map<WeaponId, HTMLElement>();
  private readonly coins: HTMLElement;
  private readonly hint: HTMLElement;
  private readonly records: HTMLElement;
  private readonly start: HTMLButtonElement;
  /** Arranca con el loadout por defecto ya elegido: dos armas y Arrancar activo. */
  private selected: WeaponId[] = [DEFAULT_LOADOUT[0], DEFAULT_LOADOUT[1]];
  private onStart: ((loadout: [WeaponId, WeaponId]) => void) | null = null;
  private onSettings: (() => void) | null = null;
  private release: (() => void) | null = null;

  constructor(meta: MetaProgress) {
    this.meta = meta;
    const root = withId("div", "menu", "overlay overlay--menu");
    root.hidden = true;

    const brand = stack(
      "menu-brand",
      el("h1", "menu-title", "Neon Drift"),
      el("p", "menu-subtitle", "Select 2 weapons"),
    );

    const grid = el("div", "menu-weapons");
    WEAPON_ORDER.forEach((id, index) => {
      const weapon = WEAPONS[id];
      const state = el("span", "weapon-state", "Elegir");
      const card = el("button", "weapon-card");
      card.type = "button";
      card.dataset["weapon"] = id;
      card.append(
        stack(
          "weapon-head",
          el("span", "weapon-key", String(index + 1)),
          el("span", "weapon-tag", id),
        ),
        el("span", "weapon-name", weapon.name),
        stack(
          "weapon-stats",
          el("span", "weapon-stat", "DMG " + weapon.damage),
          el("span", "weapon-stat", "CD " + weapon.cooldown.toFixed(2) + "s"),
          el("span", "weapon-stat weapon-stat--dps", weaponDpsLabel(id)),
        ),
        el("span", "weapon-blurb", weapon.blurb),
        state,
      );
      card.addEventListener("click", () => this.toggle(id));
      this.cards.set(id, card);
      this.states.set(id, state);
      grid.append(card);
    });

    const coins = withId("strong", "menu-coins", "menu-coins-value");
    const hint = withId("p", "menu-hint", "menu-hint");
    const settings = withId("button", "menu-settings", "nd-button nd-button--ghost");
    settings.type = "button";
    settings.textContent = "Ajustes";
    settings.addEventListener("click", () => this.onSettings?.());
    const start = withId("button", "menu-start", "nd-button nd-button--primary");
    start.type = "button";
    start.textContent = "Arrancar";
    start.disabled = true;
    start.addEventListener("click", () => this.startRun());

    const footer = stack(
      "menu-footer",
      stack("menu-coins", el("span", "menu-coins-label", "Monedas"), coins),
      hint,
      stack("menu-actions", settings, start),
    );
    const controls = el(
      "p",
      "menu-controls",
      "WASD mover · mouse apuntar · click disparar · Q cambia de arma · ESC pausa",
    );
    const records = withId("p", "menu-records", "menu-records");

    const panel = stack("overlay-panel menu-panel", brand, grid, footer, controls, records);
    root.append(panel);
    mount(root);
    registerScreenLayer("menu", "menu", LAYER_PRIORITY);

    this.root = root;
    this.coins = coins;
    this.hint = hint;
    this.records = records;
    this.start = start;
    document.addEventListener(META_CHANGED_EVENT, this.syncMeta);
  }

  get visible(): boolean {
    return !this.root.hidden;
  }

  show(onStart: (loadout: [WeaponId, WeaponId]) => void, onSettings: () => void): void {
    this.onStart = onStart;
    this.onSettings = onSettings;
    this.refresh();
    this.root.hidden = false;
    refreshScreen();
    this.release?.();
    this.release = ownKeys((event) => this.handleKey(event));
  }

  hide(): void {
    this.root.hidden = true;
    this.release?.();
    this.release = null;
    this.onStart = null;
    this.onSettings = null;
    refreshScreen();
  }

  /** Monedas y records cambian fuera del Menu (tienda, Game Over): se releen juntos. */
  private readonly syncMeta = (): void => {
    setText(this.coins, String(this.meta.coins));
    this.syncRecords();
  };

  /**
   * Pie de records: la cuenta, no la partida. Se lee del MetaProgress que el
   * Menu ya recibe, asi que un Run cerrado aparece sin recargar la pagina.
   */
  private syncRecords(): void {
    setText(
      this.records,
      "MEJOR OLEADA: " +
        this.meta.bestWave +
        " · " +
        this.meta.bestTimeSec +
        " s · PARTIDAS: " +
        this.meta.runsPlayed,
    );
  }

  private toggle(id: WeaponId): void {
    const picked = this.selected.indexOf(id);
    if (picked >= 0) {
      this.selected.splice(picked, 1);
      this.refresh();
      return;
    }
    if (this.selected.length >= LOADOUT_SIZE) {
      // Tercera tarjeta: se avisa en vez de sacar una al azar.
      setText(this.hint, "Ya hay dos armas: saca una para cambiar.");
      return;
    }
    this.selected.push(id);
    this.refresh();
  }

  private refresh(): void {
    for (const [id, card] of this.cards) {
      const picked = this.selected.includes(id);
      card.classList.toggle("selected", picked);
      card.setAttribute("aria-pressed", picked ? "true" : "false");
      const state = this.states.get(id);
      if (state !== undefined) setText(state, picked ? "Equipada" : "Elegir");
    }
    setText(this.coins, String(this.meta.coins));
    this.syncRecords();
    const missing = LOADOUT_SIZE - this.selected.length;
    this.start.disabled = missing !== 0;
    if (missing === 2) setText(this.hint, "Elegi dos armas para arrancar.");
    else if (missing === 1) setText(this.hint, "Falta una.");
    else setText(this.hint, "ENTER o clic en Arrancar.");
  }

  private handleKey(event: KeyboardEvent): boolean {
    if (event.key === "Enter") {
      this.startRun();
      return true;
    }
    const slot = Number.parseInt(event.key, 10);
    if (!Number.isInteger(slot) || slot < 1 || slot > WEAPON_ORDER.length) return false;
    const id = WEAPON_ORDER[slot - 1];
    if (id !== undefined) this.toggle(id);
    return true;
  }

  private startRun(): void {
    if (this.selected.length !== LOADOUT_SIZE) return;
    const onStart = this.onStart;
    const loadout: [WeaponId, WeaponId] = [this.selected[0], this.selected[1]];
    this.hide();
    onStart?.(loadout);
  }
}
