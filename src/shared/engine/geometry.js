// Geometría del "esqueleto" del gato en el espacio de diseño (unidades lógicas).
// Todo se dibuja en este espacio y luego se escala al tamaño real del lienzo.
// Renderer, detección de clics y accesorios usan estos mismos valores.

export const DESIGN = { width: 260, height: 300 };

export const HEAD = { x: 130, y: 142, rx: 74, ry: 60 };
export const BODY = { x: 130, y: 226, rx: 64, ry: 52 };
export const KEYBOARD = { x: 24, y: 254, w: 212, h: 38, r: 10 };
export const PAWS = { left: { x: 100, y: 262 }, right: { x: 160, y: 262 }, rx: 18, ry: 12 };
export const TAIL_BASE = { x: 176, y: 246 };

/**
 * Anclajes en el espacio de la cabeza (origen = centro de la cabeza, ya rotada).
 * Los accesorios se dibujan relativos a estos puntos.
 */
export const HEAD_ANCHORS = {
  top: { x: 0, y: -60 },
  width: HEAD.rx * 2,
  leftEye: { x: -30, y: 2 },
  rightEye: { x: 30, y: 2 },
  nose: { x: 0, y: 18 },
  chin: { x: 0, y: 52 },
  neck: { x: 0, y: 58 },
  leftEar: { x: -44, y: -58 },
  rightEar: { x: 44, y: -58 },
};

/** Prueba de impacto aproximada: ¿el punto (en unidades de diseño) toca al gato? */
export function hitTest(x, y, { showKeyboard = true } = {}) {
  const inEllipse = (e, px, py, pad = 0) => {
    const dx = (px - e.x) / (e.rx + pad);
    const dy = (py - e.y) / (e.ry + pad);
    return dx * dx + dy * dy <= 1;
  };
  if (inEllipse(HEAD, x, y, 6)) return true;
  if (inEllipse(BODY, x, y, 4)) return true;
  // Orejas y sombreros: franja sobre la cabeza.
  if (y > HEAD.y - HEAD.ry - 70 && y < HEAD.y && Math.abs(x - HEAD.x) < 60) return true;
  if (showKeyboard) {
    const k = KEYBOARD;
    if (x >= k.x && x <= k.x + k.w && y >= k.y && y <= k.y + k.h) return true;
  }
  // Cola.
  if (x > TAIL_BASE.x && x < TAIL_BASE.x + 60 && y > 150 && y < TAIL_BASE.y + 10) return true;
  return false;
}
