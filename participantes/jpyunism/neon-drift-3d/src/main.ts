import "./ui/ui.css";
import { Game } from "./game/Game";
import { installMobileBootstrap } from "./systems/MobileBootstrap";
import { RotateOverlay } from "./ui/RotateOverlay";

declare global {
  interface Window {
    __NEON_DRIFT_READY__?: boolean;
  }
}

const container = document.getElementById("app");
if (!container) throw new Error("Falta el nodo #app en index.html");

const game = await Game.create(container);
game.start();

// Van despues del Game: en escritorio los dos son no-op, y en tactil el aviso de
// rotacion tiene que quedar encima de todo lo que el Game ya monto.
new RotateOverlay().mount();
installMobileBootstrap();

window.__NEON_DRIFT_READY__ = true;
