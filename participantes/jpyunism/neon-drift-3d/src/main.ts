import "./ui/ui.css";
import { Game } from "./game/Game";

declare global {
  interface Window {
    __NEON_DRIFT_READY__?: boolean;
  }
}

const container = document.getElementById("app");
if (!container) throw new Error("Falta el nodo #app en index.html");

const game = await Game.create(container);
game.start();

window.__NEON_DRIFT_READY__ = true;
