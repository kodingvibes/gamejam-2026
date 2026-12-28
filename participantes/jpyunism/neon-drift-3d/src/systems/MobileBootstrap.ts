/**
 * Lo que un navegador tactil necesita para parecer una app: pantalla completa y,
 * si el motor lo permite, bloqueo en horizontal.
 *
 * Las dos cosas fallan seguido —iOS no abre fullscreen desde un gesto sintetico y
 * el lock existe sobre todo en Chrome Android con fullscreen activo— y ninguna es
 * requisito para jugar. Por eso el fallo es silencioso: el RotateOverlay avisa y
 * el juego sigue igual, en vez de pelear con el navegador del jugador.
 */

/** true con dedo de verdad. El override ?touch=1 no entra: en escritorio nunca. */
export function isTouchDevice(): boolean {
  return window.matchMedia("(pointer: coarse)").matches || navigator.maxTouchPoints > 0;
}

let installed = false;

/** Instala el bootstrap una sola vez; en escritorio no hace nada. */
export function installMobileBootstrap(): void {
  if (installed || !isTouchDevice()) return;
  installed = true;
  // El primer pointerup es el primer gesto con el que el navegador ya acepta
  // fullscreen; pedirlo antes lo rechaza sin preguntar.
  const onFirstPointerUp = (): void => {
    window.removeEventListener("pointerup", onFirstPointerUp, true);
    requestFullscreen();
    lockLandscape();
  };
  window.addEventListener("pointerup", onFirstPointerUp, true);
}

function requestFullscreen(): void {
  try {
    const result = document.documentElement.requestFullscreen();
    // Algunos motores viejos devuelven undefined en vez de promesa.
    void result?.catch(() => {
      /* el navegador lo niega: se juega dentro de la pestana */
    });
  } catch {
    /* sin fullscreen: no-op */
  }
}

function lockLandscape(): void {
  try {
    // El lock no esta en todas las libs ni en todos los motores: se pide por forma.
    const orientation = (screen as Screen & { orientation?: LockableOrientation }).orientation;
    if (orientation === undefined || typeof orientation.lock !== "function") return;
    void orientation.lock("landscape").catch(() => {
      /* no soportado: la rotacion queda a cargo del jugador */
    });
  } catch {
    /* iOS tira al pedir el lock: no-op */
  }
}

/** La parte de la Screen Orientation API que existe en Android y no en iOS. */
interface LockableOrientation {
  lock?: (orientation: string) => Promise<void>;
}
