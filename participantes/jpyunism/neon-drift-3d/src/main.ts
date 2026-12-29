import "./ui/ui.css";
import { Game } from "./game/Game";
import { installMobileBootstrap } from "./systems/MobileBootstrap";

declare global {
  interface Window {
    __NEON_DRIFT_READY__?: boolean;
  }
}

const container = document.getElementById("app");
if (!container) throw new Error("Falta el nodo #app en index.html");

const game = await Game.create(container);
game.start();

// Despues del Game: en escritorio es un no-op, y en tactil pide pantalla completa y
// bloqueo en horizontal si el motor lo permite. Vertical tambien se juega (ADR 0024).
installMobileBootstrap();

window.__NEON_DRIFT_READY__ = true;
