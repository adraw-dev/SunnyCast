// Dibuja un gato completo a partir de su definición (datos) y una "pose" (animación).
// Es una función pura respecto al estado: no guarda nada entre fotogramas.
// Orden de capas: cola → cuerpo → accesorios traseros (cuello, diademas) → orejas →
// cabeza y cara → accesorios delanteros (cara, orejas, cabeza) → teclado → patas → partículas.

import { shade, mix, withAlpha } from './color.js';
import { HEAD, BODY, KEYBOARD, PAWS, TAIL_BASE, HEAD_ANCHORS } from './geometry.js';
import { drawAccessory } from './accessoryRenderer.js';

const LINE = 3.5;
const SLOT_ORDER_FRONT = ['face', 'ears', 'head'];

/** Rellena los colores que falten con valores derivados del pelaje. */
export function resolveColors(cat) {
  const c = { ...cat.colors };
  c.outline = c.outline || shade(c.fur, 0.45);
  c.innerEar = c.innerEar || mix(c.fur, '#f4a3b5', 0.6);
  c.iris = c.iris || '#f2c94c';
  c.nose = c.nose || '#e88fa3';
  c.paw = c.paw || c.fur;
  c.pawPad = c.pawPad || c.nose;
  c.whisker = c.whisker || withAlpha(c.outline, 0.5);
  c.blush = c.blush || 'rgba(255,120,150,0.30)';
  // Línea de rasgos (ojos cerrados, boca): clara si el pelaje es muy oscuro.
  c.line = c.line || (luminance(c.fur) < 0.25 ? mix(c.fur, '#ffffff', 0.5) : c.outline);
  return c;
}

function luminance(hex) {
  const h = String(hex).replace('#', '');
  if (h.length !== 6) return 0.5;
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function ellipsePath(ctx, x, y, rx, ry, rot = 0) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2);
}

function fillStroke(ctx, fill, stroke, width = LINE) {
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.lineWidth = width;
    ctx.strokeStyle = stroke;
    ctx.stroke();
  }
}

// ---------------------------------------------------------------- cola

function bezierPoint(p0, p1, p2, p3, t) {
  const u = 1 - t;
  return {
    x: u * u * u * p0.x + 3 * u * u * t * p1.x + 3 * u * t * t * p2.x + t * t * t * p3.x,
    y: u * u * u * p0.y + 3 * u * u * t * p1.y + 3 * u * t * t * p2.y + t * t * t * p3.y,
  };
}

function drawTail(ctx, cat, colors, pose) {
  const style = cat.tail?.style || 'normal';
  const sway = Math.sin(pose.tailPhase) * pose.tailAmp + pose.tailFlick;
  const p0 = { x: TAIL_BASE.x, y: TAIL_BASE.y };
  let p1, p2, p3, width;
  if (style === 'short') {
    p1 = { x: 196, y: 250 };
    p2 = { x: 206 + sway * 4, y: 236 };
    p3 = { x: 206 + sway * 8, y: 218 - Math.abs(sway) * 2 };
    width = 18;
  } else {
    p1 = { x: 214, y: 252 };
    p2 = { x: 228 + sway * 10, y: 214 };
    p3 = { x: 214 + sway * 18, y: 166 + Math.abs(sway) * 6 };
    width = style === 'fluffy' ? 24 : 15;
  }
  const curve = (from = 0, to = 1) => {
    ctx.beginPath();
    const steps = 24;
    for (let i = 0; i <= steps; i++) {
      const pt = bezierPoint(p0, p1, p2, p3, from + ((to - from) * i) / steps);
      if (i === 0) ctx.moveTo(pt.x, pt.y);
      else ctx.lineTo(pt.x, pt.y);
    }
  };
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  curve();
  ctx.strokeStyle = colors.outline;
  ctx.lineWidth = width + LINE * 2;
  ctx.stroke();
  const pt = cat.pattern?.type;
  ctx.strokeStyle = cat.tail?.color || (pt === 'points' || pt === 'patched' ? cat.pattern.color : colors.fur);
  ctx.lineWidth = width;
  ctx.stroke();
  if (cat.tail?.tip) {
    curve(0.72, 1);
    ctx.strokeStyle = cat.tail.tip;
    ctx.lineWidth = width;
    ctx.stroke();
  }
  const ringColor = cat.tail?.rings || (pt === 'tabby' ? cat.pattern.color : pt === 'patched' ? cat.pattern.stripes : null);
  if (ringColor && style !== 'short') {
    ctx.strokeStyle = ringColor;
    ctx.lineWidth = 4;
    for (const t of [0.45, 0.62, 0.8]) {
      const a = bezierPoint(p0, p1, p2, p3, t);
      const b = bezierPoint(p0, p1, p2, p3, t + 0.02);
      const nx = -(b.y - a.y);
      const ny = b.x - a.x;
      const len = Math.hypot(nx, ny) || 1;
      const k = (width / 2 - 1) / len;
      ctx.beginPath();
      ctx.moveTo(a.x - nx * k, a.y - ny * k);
      ctx.lineTo(a.x + nx * k, a.y + ny * k);
      ctx.stroke();
    }
  }
  ctx.restore();
}

// ---------------------------------------------------------------- cuerpo

function drawBody(ctx, cat, colors, pose) {
  const sy = 1 + pose.breath * 0.018 - pose.squash * 0.06;
  ctx.save();
  ctx.translate(BODY.x, BODY.y + BODY.ry);
  ctx.scale(1 + pose.squash * 0.04, sy);
  ctx.translate(-BODY.x, -(BODY.y + BODY.ry));
  ellipsePath(ctx, BODY.x, BODY.y, BODY.rx, BODY.ry);
  fillStroke(ctx, colors.fur, colors.outline);

  ctx.save();
  ellipsePath(ctx, BODY.x, BODY.y, BODY.rx - LINE / 2, BODY.ry - LINE / 2);
  ctx.clip();
  const p = cat.pattern || { type: 'solid' };
  if (p.type === 'tuxedo') {
    ellipsePath(ctx, BODY.x, BODY.y + 6, 34, 46);
    ctx.fillStyle = p.color;
    ctx.fill();
  } else if (colors.belly) {
    ellipsePath(ctx, BODY.x, BODY.y + 10, 36, 40);
    ctx.fillStyle = colors.belly;
    ctx.fill();
  }
  if (p.type === 'tabby') {
    ctx.strokeStyle = p.color;
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    for (const side of [-1, 1]) {
      for (const [dy, len] of [[-18, 16], [-2, 20], [14, 16]]) {
        ctx.beginPath();
        ctx.moveTo(BODY.x + side * (BODY.rx + 2), BODY.y + dy);
        ctx.lineTo(BODY.x + side * (BODY.rx - len), BODY.y + dy + 4);
        ctx.stroke();
      }
    }
  }
  if (p.type === 'calico') {
    for (const patch of p.patches || []) {
      if (patch.space !== 'body') continue;
      ellipsePath(ctx, BODY.x + patch.x, BODY.y + patch.y, patch.rx, patch.ry);
      ctx.fillStyle = patch.color;
      ctx.fill();
    }
  }
  if (p.type === 'patched') {
    ellipsePath(ctx, BODY.x - 50, BODY.y + 4, 30, 52, 0.15);
    ctx.fillStyle = p.color;
    ctx.fill();
  }
  ctx.restore();
  ctx.restore();
}

// ---------------------------------------------------------------- orejas

function earPath(ctx, type) {
  ctx.beginPath();
  if (type === 'round') {
    ctx.moveTo(-64, -22);
    ctx.bezierCurveTo(-78, -58, -66, -80, -52, -78);
    ctx.bezierCurveTo(-38, -76, -24, -62, -16, -50);
  } else if (type === 'folded') {
    ctx.moveTo(-58, -40);
    ctx.bezierCurveTo(-60, -62, -42, -70, -22, -58);
    ctx.bezierCurveTo(-30, -52, -44, -46, -58, -40);
  } else {
    ctx.moveTo(-64, -22);
    ctx.quadraticCurveTo(-72, -60, -60, -86);
    ctx.quadraticCurveTo(-54, -90, -48, -84);
    ctx.quadraticCurveTo(-30, -66, -16, -52);
  }
  ctx.closePath();
}

function innerEarPath(ctx, type) {
  ctx.beginPath();
  if (type === 'round') {
    ctx.moveTo(-56, -36);
    ctx.bezierCurveTo(-64, -60, -58, -70, -50, -70);
    ctx.bezierCurveTo(-40, -66, -32, -58, -28, -50);
  } else if (type === 'folded') {
    ctx.moveTo(-50, -46);
    ctx.bezierCurveTo(-50, -58, -40, -62, -30, -58);
    ctx.closePath();
    return;
  } else {
    ctx.moveTo(-56, -38);
    ctx.quadraticCurveTo(-60, -62, -55, -76);
    ctx.quadraticCurveTo(-40, -62, -30, -52);
  }
  ctx.closePath();
}

function drawEar(ctx, cat, colors, side, angle) {
  const type = cat.ears || 'pointy';
  ctx.save();
  if (side > 0) ctx.scale(-1, 1);
  ctx.translate(-40, -44);
  ctx.rotate(angle);
  ctx.translate(40, 44);
  const earColor = cat.pattern?.type === 'points' || cat.pattern?.type === 'patched' ? cat.pattern.color : colors.fur;
  earPath(ctx, type);
  fillStroke(ctx, earColor, colors.outline);
  innerEarPath(ctx, type);
  ctx.fillStyle = colors.innerEar;
  ctx.fill();
  ctx.restore();
}

// ---------------------------------------------------------------- cabeza

function drawHeadPattern(ctx, cat, colors) {
  const p = cat.pattern || { type: 'solid' };
  ctx.save();
  ellipsePath(ctx, 0, 0, HEAD.rx - LINE / 2, HEAD.ry - LINE / 2);
  ctx.clip();
  if (p.type === 'tabby') {
    ctx.strokeStyle = p.color;
    ctx.lineCap = 'round';
    ctx.lineWidth = 6;
    for (const [x0, y0, x1, y1] of [[0, -60, 0, -40], [-16, -58, -12, -42], [16, -58, 12, -42]]) {
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      ctx.stroke();
    }
    ctx.lineWidth = 5;
    for (const s of [-1, 1]) {
      for (const dy of [-4, 10]) {
        ctx.beginPath();
        ctx.moveTo(s * 76, dy - 2);
        ctx.lineTo(s * 58, dy + 2);
        ctx.stroke();
      }
    }
  } else if (p.type === 'tuxedo') {
    ctx.fillStyle = p.color;
    ellipsePath(ctx, 0, 34, 36, 28);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(0, -14);
    ctx.quadraticCurveTo(-8, 4, -22, 18);
    ctx.lineTo(22, 18);
    ctx.quadraticCurveTo(8, 4, 0, -14);
    ctx.fill();
  } else if (p.type === 'calico') {
    for (const patch of p.patches || []) {
      if (patch.space !== 'head') continue;
      ellipsePath(ctx, patch.x, patch.y, patch.rx, patch.ry);
      ctx.fillStyle = patch.color;
      ctx.fill();
    }
  } else if (p.type === 'patched') {
    ctx.fillStyle = p.color;
    ellipsePath(ctx, 0, -46, 82, 32);
    ctx.fill();
    for (const s of [-1, 1]) {
      ellipsePath(ctx, s * 46, -4, 28, 24, s * 0.3);
      ctx.fill();
    }
    ctx.strokeStyle = p.stripes;
    ctx.lineCap = 'round';
    ctx.lineWidth = 4;
    for (const [x0, y0, x1, y1] of [[0, -60, 0, -42], [-14, -58, -10, -42], [14, -58, 10, -42]]) {
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(0, -30);
    ctx.quadraticCurveTo(-12, -4, -24, 26);
    ctx.lineTo(24, 26);
    ctx.quadraticCurveTo(12, -4, 0, -30);
    ctx.fillStyle = colors.fur;
    ctx.fill();
  } else if (p.type === 'points') {
    const g = ctx.createRadialGradient(0, 20, 6, 0, 16, 50);
    g.addColorStop(0, withAlpha(p.color, 0.92));
    g.addColorStop(0.55, withAlpha(p.color, 0.55));
    g.addColorStop(1, withAlpha(p.color, 0));
    ctx.fillStyle = g;
    ellipsePath(ctx, 0, 16, 56, 46);
    ctx.fill();
  }
  ctx.restore();
}

function drawEye(ctx, colors, eye, pose, lidColor) {
  const r = 15;
  const { x, y } = eye;
  const mode = pose.eyeMode;
  ctx.lineCap = 'round';
  if (mode === 'happy') {
    ctx.beginPath();
    ctx.arc(x, y + 6, 11, Math.PI * 1.15, Math.PI * 1.85);
    ctx.strokeStyle = colors.line;
    ctx.lineWidth = 4;
    ctx.stroke();
    return;
  }
  if (mode === 'closed' || pose.blink > 0.92) {
    ctx.beginPath();
    ctx.arc(x, y - 4, 11, Math.PI * 0.18, Math.PI * 0.82);
    ctx.strokeStyle = colors.line;
    ctx.lineWidth = 4;
    ctx.stroke();
    return;
  }
  // Ojo abierto: iris, pupila que sigue al cursor y brillos.
  ellipsePath(ctx, x, y, r, r);
  ctx.fillStyle = colors.iris;
  ctx.fill();
  const g = ctx.createRadialGradient(x, y + 6, 2, x, y, r);
  g.addColorStop(0, 'rgba(255,255,255,0.25)');
  g.addColorStop(1, 'rgba(0,0,0,0.12)');
  ctx.fillStyle = g;
  ctx.fill();
  const wide = mode === 'wide' ? 1.45 : 1;
  const prx = Math.min(10, 5.6 * pose.pupil * wide);
  const pry = Math.min(12, 11 * (mode === 'wide' ? 1.05 : 1));
  const px = x + pose.lookX * (r - prx - 1.5);
  const py = y + pose.lookY * (r - pry * 0.6 - 1);
  ellipsePath(ctx, px, py, prx, pry);
  ctx.fillStyle = '#111118';
  ctx.fill();
  ellipsePath(ctx, x - 5, y - 6, 4.6, 4.6);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ellipsePath(ctx, x + 5, y + 6, 2, 2);
  ctx.fill();
  ellipsePath(ctx, x, y, r, r);
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = colors.outline;
  ctx.stroke();
  if (pose.blink > 0.02) {
    ctx.save();
    ellipsePath(ctx, x, y, r + 1.5, r + 1.5);
    ctx.clip();
    ctx.fillStyle = lidColor;
    ctx.fillRect(x - r - 2, y - r - 2, 2 * r + 4, (2 * r + 4) * pose.blink);
    ctx.restore();
  }
}

function drawMouth(ctx, colors, pose) {
  ctx.strokeStyle = colors.line;
  ctx.lineWidth = 2.6;
  ctx.lineCap = 'round';
  if (pose.yawn > 0.05) {
    const y = pose.yawn;
    ellipsePath(ctx, 0, 30 + y * 4, 7 + y * 4, 3 + y * 10);
    ctx.fillStyle = '#7d2a3a';
    ctx.fill();
    ctx.stroke();
    ellipsePath(ctx, 0, 30 + y * 10, 4 + y * 3, 2 + y * 3);
    ctx.fillStyle = '#ef8fa2';
    ctx.fill();
    return;
  }
  if (pose.mouth === 'open') {
    ellipsePath(ctx, 0, 29, 5, 6);
    ctx.fillStyle = '#7d2a3a';
    ctx.fill();
    ctx.stroke();
    return;
  }
  ctx.beginPath();
  ctx.moveTo(0, 21);
  ctx.lineTo(0, 25);
  ctx.stroke();
  const smile = pose.mouth === 'smile' ? 1.25 : 1;
  ctx.beginPath();
  ctx.arc(-5.5, 24, 5.5 * smile, Math.PI * 0.05, Math.PI * 0.95);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(5.5, 24, 5.5 * smile, Math.PI * 0.05, Math.PI * 0.95);
  ctx.stroke();
  if (pose.tongue > 0.05) {
    ellipsePath(ctx, 0, 30 + pose.tongue * 2, 4, 3 + pose.tongue * 2);
    ctx.fillStyle = '#ef8fa2';
    ctx.fill();
  }
}

function drawFace(ctx, cat, colors, pose) {
  // Rubor
  for (const s of [-1, 1]) {
    ellipsePath(ctx, s * 48, 24, 10, 6);
    ctx.fillStyle = colors.blush;
    ctx.fill();
  }
  // El párpado usa el color del pelaje (en siameses, el de las puntas, que rodea los ojos).
  const lid = cat.pattern?.type === 'points' ? mix(colors.fur, cat.pattern.color, 0.55) : colors.fur;
  drawEye(ctx, colors, HEAD_ANCHORS.leftEye, pose, lid);
  drawEye(ctx, colors, HEAD_ANCHORS.rightEye, pose, lid);
  // Nariz
  ctx.beginPath();
  ctx.moveTo(-6.5, 14);
  ctx.quadraticCurveTo(0, 12, 6.5, 14);
  ctx.quadraticCurveTo(2, 21, 0, 21);
  ctx.quadraticCurveTo(-2, 21, -6.5, 14);
  ctx.fillStyle = colors.nose;
  ctx.fill();
  drawMouth(ctx, colors, pose);
  // Bigotes
  const w = Math.sin(pose.t * 1.7) * 1.2;
  ctx.strokeStyle = colors.whisker;
  ctx.lineWidth = 1.8;
  for (const s of [-1, 1]) {
    for (const [dy, ey] of [[14, 6], [20, 20], [26, 33]]) {
      ctx.beginPath();
      ctx.moveTo(s * 44, dy);
      ctx.quadraticCurveTo(s * 66, (dy + ey) / 2 + w * 0.5, s * 86, ey + w);
      ctx.stroke();
    }
  }
}

function drawHead(ctx, cat, colors, pose, accessories, images) {
  const hidesEars = accessories.some((a) => a.hidesEars);
  const anchors = makeAnchors(pose, cat, colors);
  ctx.save();
  ctx.translate(HEAD.x + pose.headX, HEAD.y + pose.headY - pose.hop);
  ctx.rotate(pose.headTilt);

  for (const acc of accessories) {
    if (acc.layer === 'back') drawAccessory(ctx, acc, anchors, pose, cat, images);
  }
  const folded = cat.ears === 'folded';
  if (!hidesEars && !folded) {
    drawEar(ctx, cat, colors, -1, pose.earL);
    drawEar(ctx, cat, colors, 1, pose.earR);
  }
  ellipsePath(ctx, 0, 0, HEAD.rx, HEAD.ry);
  fillStroke(ctx, colors.fur, colors.outline);
  drawHeadPattern(ctx, cat, colors);
  if (!hidesEars && folded) {
    drawEar(ctx, cat, colors, -1, pose.earL * 0.5);
    drawEar(ctx, cat, colors, 1, pose.earR * 0.5);
  }
  drawFace(ctx, cat, colors, pose);

  const front = accessories.filter((a) => a.layer !== 'back');
  front.sort((a, b) => SLOT_ORDER_FRONT.indexOf(a.slot) - SLOT_ORDER_FRONT.indexOf(b.slot));
  for (const acc of front) drawAccessory(ctx, acc, anchors, pose, cat, images);
  ctx.restore();
}

let chibiHeadPath = null;

function makeAnchors(pose, cat, colors) {
  if (!chibiHeadPath) {
    chibiHeadPath = new Path2D();
    chibiHeadPath.ellipse(0, 0, HEAD.rx, HEAD.ry, 0, 0, Math.PI * 2);
  }
  return {
    ...HEAD_ANCHORS,
    leftEar: { ...HEAD_ANCHORS.leftEar, angle: pose.earL },
    rightEar: { ...HEAD_ANCHORS.rightEar, angle: -pose.earR },
    headPath: chibiHeadPath,
    earType: cat.ears || 'pointy',
    drawEar: (c, side) => drawEar(c, cat, colors, side, side < 0 ? pose.earL : pose.earR),
  };
}

// ---------------------------------------------------------------- teclado y patas

const KEY_ROWS = 3;
const KEY_COLS = 12;

export function keyRect(row, col) {
  const k = KEYBOARD;
  const pad = 7;
  const kw = (k.w - pad * 2) / KEY_COLS;
  const kh = (k.h - pad * 2) / KEY_ROWS;
  return { x: k.x + pad + col * kw + 1, y: k.y + pad + row * kh + 1, w: kw - 2, h: kh - 2 };
}

export const KEYBOARD_GRID = { rows: KEY_ROWS, cols: KEY_COLS };

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

function drawKeyboard(ctx, pose) {
  const k = KEYBOARD;
  roundRect(ctx, k.x, k.y, k.w, k.h, k.r);
  fillStroke(ctx, '#3a3f4f', '#1f222c');
  for (let row = 0; row < KEY_ROWS; row++) {
    for (let col = 0; col < KEY_COLS; col++) {
      if (row === 2 && col > 3 && col < 8) continue; // hueco de la barra espaciadora
      const r = keyRect(row, col);
      roundRect(ctx, r.x, r.y, r.w, r.h, 2.5);
      ctx.fillStyle = '#5a6074';
      ctx.fill();
    }
  }
  const sp0 = keyRect(2, 4);
  const sp1 = keyRect(2, 7);
  roundRect(ctx, sp0.x, sp0.y, sp1.x + sp1.w - sp0.x, sp0.h, 2.5);
  ctx.fillStyle = '#5a6074';
  ctx.fill();
  for (const hl of pose.keys) {
    let r = keyRect(hl.row, hl.col);
    if (hl.row === 2 && hl.col > 3 && hl.col < 8) r = { ...sp0, w: sp1.x + sp1.w - sp0.x };
    roundRect(ctx, r.x, r.y, r.w, r.h, 2.5);
    ctx.fillStyle = `rgba(150, 215, 255, ${hl.alpha.toFixed(3)})`;
    ctx.fill();
  }
}

function drawPaw(ctx, colors, base, lift, side, pose) {
  let x = base.x;
  let y = base.y - lift * 16;
  if (side < 0 && pose.groom > 0) {
    // Acicalarse: la pata izquierda sube hasta la boca.
    const g = pose.groom;
    x += (HEAD.x - 18 + pose.headX - x) * g;
    y += (HEAD.y + 46 + pose.headY - y) * g;
  }
  const s = 1 + lift * 0.08;
  ellipsePath(ctx, x, y, PAWS.rx * s, PAWS.ry * s);
  fillStroke(ctx, colors.paw, colors.outline);
  ctx.strokeStyle = colors.outline;
  ctx.lineWidth = 2;
  ctx.lineCap = 'round';
  for (const dx of [-5.5, 5.5]) {
    ctx.beginPath();
    ctx.moveTo(x + dx, y + 4 * s);
    ctx.lineTo(x + dx, y + 9 * s);
    ctx.stroke();
  }
}

// ---------------------------------------------------------------- partículas

function drawHeart(ctx, x, y, size) {
  ctx.beginPath();
  ctx.moveTo(x, y + size * 0.35);
  ctx.bezierCurveTo(x - size, y - size * 0.4, x - size * 0.4, y - size, x, y - size * 0.35);
  ctx.bezierCurveTo(x + size * 0.4, y - size, x + size, y - size * 0.4, x, y + size * 0.35);
  ctx.closePath();
}

export function drawParticles(ctx, pose) {
  for (const p of pose.particles) {
    const a = Math.max(0, Math.min(1, 1 - p.age / p.life)) * Math.min(1, p.age * 6);
    ctx.save();
    ctx.globalAlpha = a;
    if (p.kind === 'heart') {
      drawHeart(ctx, p.x, p.y, 11 * p.size);
      fillStroke(ctx, '#ff7aa2', '#c23c66', 2.5);
    } else {
      const glyph = { zzz: 'z', note: '♪', question: '?', spark: '!' }[p.kind] || '•';
      ctx.font = `bold ${Math.round(20 * p.size)}px "Segoe UI", system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(30,30,40,0.85)';
      ctx.strokeText(glyph, p.x, p.y);
      ctx.fillStyle = p.kind === 'zzz' ? '#cfe3ff' : '#ffffff';
      ctx.fillText(glyph, p.x, p.y);
    }
    ctx.restore();
  }
}

// ---------------------------------------------------------------- escena

/**
 * Dibuja la escena en coordenadas de diseño (el llamador aplica la escala).
 * @param {CanvasRenderingContext2D} ctx
 * @param {{cat: object, pose: object, accessories: object[], showKeyboard: boolean, images?: Map}} scene
 */
export function drawScene(ctx, { cat, pose, accessories = [], showKeyboard = true, images }) {
  const colors = resolveColors(cat);
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.translate(0, -pose.hop * 0.5);
  drawTail(ctx, cat, colors, pose);
  drawBody(ctx, cat, colors, pose);
  ctx.restore();

  drawHead(ctx, cat, colors, pose, accessories, images);

  ctx.save();
  ctx.lineJoin = 'round';
  if (showKeyboard) drawKeyboard(ctx, pose);
  drawPaw(ctx, colors, PAWS.left, pose.pawL, -1, pose);
  drawPaw(ctx, colors, PAWS.right, pose.pawR, 1, pose);
  drawParticles(ctx, pose);
  ctx.restore();
}
