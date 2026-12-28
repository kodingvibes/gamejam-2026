import "./ui.css";
import { META } from "../core/Constants";
import type { UpgradeId } from "../core/Constants";
import { UPGRADE_ORDER } from "../store/MetaProgress";
import type { MetaProgress } from "../store/MetaProgress";
import {
  announceMetaChange,
  el,
  mount,
  ownKeys,
  refreshScreen,
  registerScreenLayer,
  setText,
  stack,
  withId,
} from "./dom";

/** Prioridad de la capa: la tienda tapa el game over del que sale. */
const LAYER_PRIORITY = 40;

/** Texto del efecto al nivel dado, armado desde el step de cada eje. */
function effectText(id: UpgradeId, level: number): string {
  const step = META.upgrades[id].step;
  const total = Math.abs(step * level);
  switch (id) {
    case "damage":
      return "+" + Math.round(total * 100) + "% de dano";
    case "speed":
      return "+" + Math.round(total * 100) + "% de velocidad";
    case "shield":
      return "+" + Math.round(total) + " de escudo maximo";
    case "regen":
      return "-" + Math.round(total * 100) + "% de espera de recarga";
    case "cadence":
      return "-" + Math.round(total * 100) + "% de cooldown";
  }
}

/**
 * Tienda de mejoras permanentes. Una fila por eje de META.upgrades con el
 * nivel actual, el efecto acumulado y el costo (o MAX); la fila se apaga
 * cuando no alcanza. Se compra con clic o con las teclas 1-5.
 */
export class ShopOverlay {
  private readonly root: HTMLElement;
  private readonly meta: MetaProgress;
  private readonly coins: HTMLElement;
  private readonly rows = new Map<UpgradeId, HTMLElement>();
  private readonly levels = new Map<UpgradeId, HTMLElement>();
  private readonly effects = new Map<UpgradeId, HTMLElement>();
  private readonly buttons = new Map<UpgradeId, HTMLButtonElement>();
  private onClose: (() => void) | null = null;
  private release: (() => void) | null = null;

  constructor(meta: MetaProgress) {
    this.meta = meta;
    const root = withId("div", "shop", "overlay overlay--shop");
    root.hidden = true;

    const coins = withId("strong", "shop-coins", "shop-coins-value");
    const head = stack(
      "shop-head",
      stack("shop-head-copy", el("h2", "overlay-title", "Tienda"), el("p", "overlay-kicker", "Mejoras permanentes")),
      stack("shop-wallet", el("span", "shop-wallet-label", "Monedas"), coins),
    );

    const list = el("div", "shop-list");
    UPGRADE_ORDER.forEach((id, index) => {
      const upgrade = META.upgrades[id];
      const level = el("span", "shop-level");
      const effect = el("span", "shop-effect");
      const button = withId("button", "shop-buy-" + id, "nd-button shop-buy");
      button.type = "button";
      button.addEventListener("click", () => this.buy(id));
      const info = stack(
        "shop-info",
        el("span", "shop-name", upgrade.label),
        el("span", "shop-blurb", upgrade.blurb),
        effect,
      );
      const row = el("div", "shop-row");
      row.dataset["upgrade"] = id;
      row.append(el("span", "shop-key", String(index + 1)), info, level, button);
      list.append(row);
      this.rows.set(id, row);
      this.levels.set(id, level);
      this.effects.set(id, effect);
      this.buttons.set(id, button);
    });

    const close = withId("button", "shop-close", "nd-button nd-button--ghost");
    close.type = "button";
    close.textContent = "Cerrar";
    close.addEventListener("click", () => this.close());

    const panel = stack(
      "overlay-panel shop-panel",
      head,
      list,
      stack("shop-foot", close, el("p", "overlay-hint", "1-5 compra · ESC cierra")),
    );
    root.append(panel);
    mount(root);
    registerScreenLayer("shop", "shop", LAYER_PRIORITY);

    this.root = root;
    this.coins = coins;
  }

  get visible(): boolean {
    return !this.root.hidden;
  }

  show(onClose: () => void): void {
    this.onClose = onClose;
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
    this.onClose = null;
    refreshScreen();
  }

  private close(): void {
    const onClose = this.onClose;
    this.hide();
    onClose?.();
  }

  private buy(id: UpgradeId): void {
    if (!this.meta.buy(id)) return;
    announceMetaChange();
    this.refresh();
  }

  private handleKey(event: KeyboardEvent): boolean {
    if (event.key === "Escape") {
      this.close();
      return true;
    }
    const slot = Number.parseInt(event.key, 10);
    if (!Number.isInteger(slot) || slot < 1 || slot > UPGRADE_ORDER.length) return false;
    const id = UPGRADE_ORDER[slot - 1];
    if (id !== undefined) this.buy(id);
    return true;
  }

  private refresh(): void {
    const coins = this.meta.coins;
    setText(this.coins, String(coins));
    for (const id of UPGRADE_ORDER) {
      const upgrade = META.upgrades[id];
      const level = this.meta.levelOf(id);
      const cost = this.meta.costOf(id);
      const maxed = cost < 0;
      const button = this.buttons.get(id);
      const levelNode = this.levels.get(id);
      const effect = this.effects.get(id);
      const row = this.rows.get(id);
      if (levelNode !== undefined) setText(levelNode, "Nv " + level + "/" + upgrade.maxLevel);
      if (effect !== undefined) setText(effect, effectText(id, level));
      if (button !== undefined) {
        setText(button, maxed ? "MAX" : String(cost));
        button.disabled = maxed || cost > coins;
      }
      if (row !== undefined) row.classList.toggle("is-unaffordable", !maxed && cost > coins);
    }
  }
}
