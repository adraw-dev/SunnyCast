// Geometría compartida de la escena "cuerpo completo": esqueleto del gato, teclado y ratón.
// La usan el animador (para saber a dónde tiene que ir cada pata) y el renderer (para
// dibujar), así lo que se ve y lo que se anima coinciden siempre.
//
// ORIENTACIÓN: el gato está sentado DETRÁS de sus dispositivos y nos mira. Por eso el
// teclado está girado 180° respecto a nosotros: la barra espaciadora queda del lado del
// gato (arriba en pantalla) y la fila de números del nuestro (abajo). La tecla A del gato
// está a SU izquierda, que en pantalla es la derecha. Su ratón está a su mano derecha
// (pantalla izquierda) si es diestro, o al revés si es zurdo, y también apunta hacia él.
//
// Las teclas se identifican por KeyboardEvent.code ('KeyA', 'Enter', 'ShiftLeft'...),
// que describe la POSICIÓN física y no depende del idioma del teclado.

export const SCENE = { width: 360, height: 330, cx: 180 };

// ---------------------------------------------------------------- esqueleto del gato

export const RIG = {
  pivot: { x: 180, y: 252 }, // la cadera: el cuerpo se inclina alrededor de este punto
  head: { x: 180, y: 98 }, // centro de la cabeza (en reposo)
  headScale: 0.72, // la cabeza se dibuja en "unidades de cabeza" (±74 de ancho)
  shoulder: { R: { x: 162, y: 170 }, L: { x: 198, y: 170 } }, // R = derecha del gato = izquierda en pantalla
  ready: { R: { x: 161, y: 208 }, L: { x: 199, y: 208 } }, // patas recogidas en el pecho
  tailBase: { x: 228, y: 238 },
};

/**
 * Transformación del cuerpo.
 *  lean   -1..1  inclinación hacia donde van las patas al teclear (negativo = izquierda de la pantalla)
 *  reach   0..1  cuánto se estira hacia su ratón; reachDir = -1 (ratón a la izquierda de la
 *                pantalla, diestro) o 1 (zurdo)
 * Al estirarse hacia el ratón el tronco no sólo rota: se "cizalla" (las caderas quedan
 * apoyadas y los hombros y la cabeza se desplazan hacia el ratón), baja un poco y se alarga
 * hacia ese lado, como un gato que se estira para alcanzar algo.
 */
export function bodyTransform({ lean = 0, crouch = 0, breath = 0, squash = 0, reach = 0, reachDir = -1 } = {}) {
  const r = reach * reachDir;
  return {
    angle: lean * 0.12 + r * 0.13,
    shx: lean * 0.05 + r * 0.2,
    dx: lean * 3 + r * 4,
    dy: crouch * 8 + Math.abs(lean) * 3 + reach * 6,
    sy: 1 + breath * 0.012 - squash * 0.035 - reach * 0.05,
  };
}

/** Aplica la transformación del cuerpo a un punto (mismo orden que la matriz del renderer). */
export function applyTx(tx, p) {
  const { pivot } = RIG;
  const y = (p.y - pivot.y) * tx.sy;
  const x = p.x - pivot.x - (tx.shx || 0) * y; // cizalla: cuanto más arriba, más se desplaza
  const c = Math.cos(tx.angle);
  const s = Math.sin(tx.angle);
  return { x: pivot.x + tx.dx + x * c - y * s, y: pivot.y + tx.dy + x * s + y * c };
}

// ---------------------------------------------------------------- distribución del teclado

const k = (code, row, x, w = 1) => ({ code, parts: [{ row, x, w }] });

function commonRows() {
  const row0 = [k('Backquote', 0, 0)];
  'Digit1 Digit2 Digit3 Digit4 Digit5 Digit6 Digit7 Digit8 Digit9 Digit0 Minus Equal'
    .split(' ').forEach((c, i) => row0.push(k(c, 0, 1 + i)));
  row0.push(k('Backspace', 0, 13, 2));
  const row1 = [k('Tab', 1, 0, 1.5)];
  'KeyQ KeyW KeyE KeyR KeyT KeyY KeyU KeyI KeyO KeyP BracketLeft BracketRight'
    .split(' ').forEach((c, i) => row1.push(k(c, 1, 1.5 + i)));
  const row2 = [k('CapsLock', 2, 0, 1.75)];
  'KeyA KeyS KeyD KeyF KeyG KeyH KeyJ KeyK KeyL Semicolon Quote'
    .split(' ').forEach((c, i) => row2.push(k(c, 2, 1.75 + i)));
  const row4 = [
    k('ControlLeft', 4, 0, 1.25), k('MetaLeft', 4, 1.25, 1.25), k('AltLeft', 4, 2.5, 1.25),
    k('Space', 4, 3.75, 6.25),
    k('AltRight', 4, 10, 1.25), k('MetaRight', 4, 11.25, 1.25), k('ContextMenu', 4, 12.5, 1.25),
    k('ControlRight', 4, 13.75, 1.25),
  ];
  return { row0, row1, row2, row4 };
}

function buildLayout(type) {
  const { row0, row1, row2, row4 } = commonRows();
  const letters3 = 'KeyZ KeyX KeyC KeyV KeyB KeyN KeyM Comma Period Slash'.split(' ');
  let row3;
  if (type === 'iso') {
    // ISO (español, latinoamericano…): Enter alto en forma de L y tecla < > junto a Mayús.
    row1.push({ code: 'Enter', parts: [{ row: 1, x: 13.5, w: 1.5 }, { row: 2, x: 13.75, w: 1.25 }] });
    row2.push(k('Backslash', 2, 12.75));
    row3 = [k('ShiftLeft', 3, 0, 1.25), k('IntlBackslash', 3, 1.25)];
    letters3.forEach((c, i) => row3.push(k(c, 3, 2.25 + i)));
  } else {
    row1.push(k('Backslash', 1, 13.5, 1.5));
    row2.push(k('Enter', 2, 12.75, 2.25));
    row3 = [k('ShiftLeft', 3, 0, 2.25)];
    letters3.forEach((c, i) => row3.push(k(c, 3, 2.25 + i)));
  }
  row3.push(k('ShiftRight', 3, 12.25, 2.75));
  return [...row0, ...row1, ...row2, ...row3, ...row4];
}

export const LAYOUTS = { iso: buildLayout('iso'), ansi: buildLayout('ansi') };
export const KB_COLS = 15;
export const KB_ROWS = 5;

/** Teclas que este teclado de 60 % no tiene: se iluminan en la posición más cercana. */
const ALIASES = {
  Escape: 'Backquote',
  F1: 'Digit1', F2: 'Digit2', F3: 'Digit3', F4: 'Digit4', F5: 'Digit5', F6: 'Digit6',
  F7: 'Digit7', F8: 'Digit8', F9: 'Digit9', F10: 'Digit0', F11: 'Minus', F12: 'Equal',
  Delete: 'Backspace', Insert: 'Backspace', Home: 'Backspace', End: 'Backspace',
  PageUp: 'Backspace', PageDown: 'Backspace', PrintScreen: 'Backspace', ScrollLock: 'Backspace',
  Pause: 'Backspace', NumLock: 'Backspace',
  ArrowUp: 'ShiftRight', ArrowLeft: 'AltRight', ArrowDown: 'ContextMenu', ArrowRight: 'ControlRight',
  NumpadEnter: 'Enter', NumpadAdd: 'Equal', NumpadSubtract: 'Minus', NumpadMultiply: 'Digit8',
  NumpadDivide: 'Slash', NumpadDecimal: 'Period',
  Numpad0: 'Digit0', Numpad1: 'Digit1', Numpad2: 'Digit2', Numpad3: 'Digit3', Numpad4: 'Digit4',
  Numpad5: 'Digit5', Numpad6: 'Digit6', Numpad7: 'Digit7', Numpad8: 'Digit8', Numpad9: 'Digit9',
};

/** Devuelve la tecla del teclado del gato para un KeyboardEvent.code (o null si no existe). */
export function findKey(code, layout = 'iso') {
  const keys = LAYOUTS[layout] || LAYOUTS.iso;
  let key = keys.find((kk) => kk.code === code);
  if (!key && ALIASES[code]) key = keys.find((kk) => kk.code === ALIASES[code]);
  if (!key && layout === 'ansi' && code === 'IntlBackslash') key = keys.find((kk) => kk.code === 'ShiftLeft');
  return key || null;
}

// ---------------------------------------------------------------- geometría del teclado

// Cara superior del teclado (trapecio: el lado del gato, más lejano, es más estrecho).
export const KEYBOARD = {
  caseQuad: { tl: [82, 256], tr: [278, 256], br: [289, 311], bl: [71, 311] },
  keysQuad: { tl: [89, 261], tr: [271, 261], br: [281, 305], bl: [79, 305] },
  thickness: 11,
  keyHeight: 3.4, // altura visible del lateral de cada tecla
};

function quadPoint(q, u, v) {
  const top = [q.tl[0] + (q.tr[0] - q.tl[0]) * u, q.tl[1] + (q.tr[1] - q.tl[1]) * u];
  const bot = [q.bl[0] + (q.br[0] - q.bl[0]) * u, q.bl[1] + (q.br[1] - q.bl[1]) * u];
  return { x: top[0] + (bot[0] - top[0]) * v, y: top[1] + (bot[1] - top[1]) * v };
}

/**
 * Esquinas de una parte de tecla en pantalla. Se aplica el giro de 180°:
 * columna x del usuario → u = 1 - x/15 (espejo), fila r → v = 1 - r/5 (la fila 4 queda arriba).
 */
export function keyPartQuad(part, inset = 0.07, { far = inset, near = inset } = {}) {
  // far = margen del lado del gato (arriba en pantalla), near = del nuestro (abajo).
  const u0 = 1 - (part.x + part.w - inset) / KB_COLS;
  const u1 = 1 - (part.x + inset) / KB_COLS;
  const v0 = 1 - (part.row + 1 - far) / KB_ROWS;
  const v1 = 1 - (part.row + near) / KB_ROWS;
  const q = KEYBOARD.keysQuad;
  return { tl: quadPoint(q, u0, v0), tr: quadPoint(q, u1, v0), br: quadPoint(q, u1, v1), bl: quadPoint(q, u0, v1) };
}

/** Centro de la cara superior de una tecla (donde se apoya la pata). */
export function keyCenter(key) {
  let sx = 0;
  let sy = 0;
  let sw = 0;
  for (const part of key.parts) {
    const q = keyPartQuad(part, 0);
    const cx = (q.tl.x + q.tr.x + q.br.x + q.bl.x) / 4;
    const cy = (q.tl.y + q.tr.y + q.br.y + q.bl.y) / 4;
    sx += cx * part.w;
    sy += cy * part.w;
    sw += part.w;
  }
  return { x: sx / sw, y: sy / sw - KEYBOARD.keyHeight };
}

/** Qué pata pulsa una tecla: lo que queda a la derecha de la pantalla, la izquierda del gato (L). */
export function pawForKey(key) {
  return keyCenter(key).x >= SCENE.cx ? 'L' : 'R';
}

/** Fila y columna aproximadas en una rejilla de 3x12 (teclado plano del estilo chibi, de cara a nosotros). */
export function chibiGrid(key) {
  const p = key.parts[0];
  const row = Math.max(0, Math.min(2, p.row - 1));
  const col = Math.max(0, Math.min(11, Math.floor(((p.x + p.w / 2) / KB_COLS) * 12)));
  if (key.code === 'Space') return { row: 2, col: 5 };
  return { row, col };
}

// ---------------------------------------------------------------- ratón

/** Posición del ratón del gato. hand: 'right' (pantalla izquierda) o 'left'. nx, ny: cursor 0..1. */
export function mousePosition(hand = 'right', nx = 0.5, ny = 0.5) {
  const baseX = hand === 'left' ? 312 : 48;
  // El ratón mira al gato, así que su movimiento se ve reflejado desde nuestro lado.
  return { x: baseX + (0.5 - nx) * 16, y: 289 + (0.5 - ny) * 10 };
}

/** Qué pata usa el ratón: la derecha del gato (R) si es diestro. */
export function mousePaw(hand = 'right') {
  return hand === 'left' ? 'L' : 'R';
}

/** Punto donde la pata se apoya en el ratón (sobre la parte trasera, la del lado del gato). */
export function mouseGrip(pos) {
  return { x: pos.x, y: pos.y - 8 };
}

/** Posición de descanso de cada pata: sobre el borde del teclado, junto a la barra espaciadora. */
export const REST = { R: { x: 165, y: 266 }, L: { x: 195, y: 266 } };
