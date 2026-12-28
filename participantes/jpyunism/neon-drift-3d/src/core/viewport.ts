/** Tamano del area de juego en pixeles CSS. */
export interface ViewportSize {
  width: number;
  height: number;
}

/**
 * Viewport de maquetado, no `window.innerWidth`: en la emulacion movil de
 * Chromium `innerWidth` devuelve el tamano en pixeles de dispositivo (390 CSS
 * pasan a 1224), y el lienzo, las zonas tactiles y la camara quedarian tres
 * veces mas grandes que la pantalla. `clientWidth` respeta el meta viewport.
 */
export function viewportSize(): ViewportSize {
  return {
    width: document.documentElement.clientWidth || window.innerWidth,
    height: document.documentElement.clientHeight || window.innerHeight,
  };
}
