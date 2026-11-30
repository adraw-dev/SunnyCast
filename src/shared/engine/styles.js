// Estilos de dibujo disponibles. Todos usan los mismos gatos (datos) y la misma configuración.
//  · '2d' y '3d': los dibuja el motor de vendor/engine (engineView.js).
//  · 'cuerpo' (clásico) y 'chibi': los dibujan nuestros renderers (draw/hit).
// Si cambias width/height/top, actualiza también STYLE_SIZES en src/main/main.js.

import { HEAD, hitTest } from './geometry.js';
import { drawScene } from './renderer.js';
import { FULL, drawFullBodyScene, fullBodyHit } from './fullBodyRenderer.js';

const ENGINE_SIZE = { top: 0, width: 420, height: 440, head: { x: 210, y: 150 } };

const cuerpo = {
  id: 'cuerpo',
  name: 'Clásico',
  description: 'Nuestro dibujo anterior: teclado RGB y todos los accesorios.',
  // Margen superior para sombreros altos: la escena visible empieza en y = top.
  top: -24,
  width: FULL.width,
  height: FULL.height + 24,
  head: FULL.head,
  headCrop: { x: 96, y: -16, w: 168, h: 168 },
  draw: drawFullBodyScene,
  hit: fullBodyHit,
};

const chibi = {
  id: 'chibi',
  name: 'Chibi',
  description: 'Cabezón y redondito, sobre un teclado plano.',
  top: -22,
  width: 260,
  height: 322,
  head: { x: HEAD.x, y: HEAD.y },
  headCrop: { x: 26, y: -14, w: 208, h: 208 },
  draw: drawScene,
  hit: (x, y, opts) => {
    const dx = (x - HEAD.x) / HEAD.rx;
    const dy = (y - HEAD.y) / HEAD.ry;
    if (dx * dx + dy * dy <= 1) return 'head';
    return hitTest(x, y, opts) ? 'body' : null;
  },
};

export const STYLES = {
  '2d': {
    id: '2d',
    name: '2D',
    description: 'Plano y expresivo: teclea la tecla exacta, usa su ratón y reacciona a todo.',
    engine: '2d',
    ...ENGINE_SIZE,
    headCrop: cuerpo.headCrop,
    draw: null,
    hit: null,
  },
  '3d': {
    id: '3d',
    name: '3D',
    description: 'Gato en 3D con pelaje, teclado y ratón 3D.',
    engine: '3d',
    ...ENGINE_SIZE,
    headCrop: cuerpo.headCrop,
    draw: null,
    hit: null,
  },
  cuerpo,
  chibi,
};

export const DEFAULT_STYLE = '2d';

export function getStyle(id) {
  return STYLES[id] || STYLES[DEFAULT_STYLE];
}
