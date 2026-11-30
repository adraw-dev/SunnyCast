// Iluminación RGB del teclado, compartida por todos los estilos (clásico, 2D y 3D).
// u: 0..1 de izquierda a derecha de la pantalla · v: 0..1 del lado del gato hacia nosotros
// t: segundos · pressed: 0..1 si la tecla (o el teclado, en modo reactivo) acaba de pulsarse.

import { hsl } from './color.js';

export const LIGHT_MODES = ['wave', 'breathe', 'reactive', 'off'];

export function lightAt(mode, u, v, t, pressed = 0) {
  if (mode === 'breathe') {
    const k = 0.3 + 0.7 * (0.5 + 0.5 * Math.sin(t * 2.1));
    return { color: hsl(t * 22 + u * 50, 95, 60), k: Math.max(k, pressed) };
  }
  if (mode === 'reactive') {
    // Base tenue y la tecla pulsada se enciende con fuerza.
    return { color: hsl(195 + u * 140 + pressed * 40, 95, 60), k: 0.14 + pressed * 0.86 };
  }
  // 'wave': arcoíris que recorre el teclado de lado a lado.
  return { color: hsl(u * 320 + v * 50 - t * 110, 95, 58), k: Math.max(0.85, pressed) };
}

export const isLit = (mode) => LIGHT_MODES.includes(mode) && mode !== 'off';
