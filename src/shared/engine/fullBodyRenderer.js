// Estilo "cuerpo completo": ilustración del gato sentado detrás de su teclado y su ratón.
//
// Técnica de ilustración:
//  · Siluetas orgánicas con curvas de Bézier (Path2D), nada de círculos/rectángulos sueltos.
//  · Contorno de UNIÓN: primero se traza el contorno de todas las piezas del cuerpo y luego
//    se rellenan encima, así cabeza, cuerpo, orejas, cola y patas comparten un solo borde
//    limpio y no aparecen costuras entre piezas.
//  · Las patas delanteras son tubos que se estrechan del hombro a la muñeca. Dentro del
//    cuerpo no tienen contorno (sólo dos líneas suaves de musculatura que se desvanecen
//    hacia el hombro); fuera del cuerpo sí, como parte de la silueta.
//  · Degradados suaves para el volumen y sombras de contacto difuminadas.
//
// Coordenadas: lienzo de 360 x 330 (deskRig.js). La cabeza se dibuja en "unidades de
// cabeza" (±74 de ancho, coronilla en y = -60) igual que en el estilo chibi: así los
// accesorios encajan en ambos estilos.

import { mix, shade, withAlpha } from './color.js';
import { LIGHT_MODES, lightAt } from './rgb.js';
import { resolveColors, drawParticles } from './renderer.js';
import { drawAccessory } from './accessoryRenderer.js';
import { HEAD_ANCHORS } from './geometry.js';
import {
  SCENE, RIG, KEYBOARD, LAYOUTS, keyPartQuad, findKey, bodyTransform, applyTx,
} from './deskRig.js';

const OUTLINE = 1.5; // grosor del contorno (unidades de diseño)
const SLOT_ORDER_FRONT = ['face', 'ears', 'head'];
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// ------------------------------------------------------------------ utilidades de trazado

/** Curva suave cerrada que pasa por los puntos (Catmull-Rom → Bézier cúbica). */
function smoothClosed(path, pts) {
  const n = pts.length;
  path.moveTo(pts[0].x, pts[0].y);
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const p3 = pts[(i + 2) % n];
    path.bezierCurveTo(
      p1.x + (p2.x - p0.x) / 6, p1.y + (p2.y - p0.y) / 6,
      p2.x - (p3.x - p1.x) / 6, p2.y - (p3.y - p1.y) / 6,
      p2.x, p2.y,
    );
  }
  path.closePath();
}

/** Curva suave abierta a través de puntos. */
function smoothOpen(path, pts, move = true) {
  if (move) path.moveTo(pts[0].x, pts[0].y);
  else path.lineTo(pts[0].x, pts[0].y);
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[Math.min(pts.length - 1, i + 2)];
    path.bezierCurveTo(
      p1.x + (p2.x - p0.x) / 6, p1.y + (p2.y - p0.y) / 6,
      p2.x - (p3.x - p1.x) / 6, p2.y - (p3.y - p1.y) / 6,
      p2.x, p2.y,
    );
  }
}

/** Mancha orgánica determinista (manchas de calicó, acentos de color…). */
function blob(cx, cy, rx, ry, seed = 1) {
  const pts = [];
  let s = seed * 9301 + 49297;
  const rnd = () => {
    s = (s * 9301 + 49297) % 233280;
    return s / 233280;
  };
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const k = 0.84 + rnd() * 0.3;
    pts.push({ x: cx + Math.cos(a) * rx * k, y: cy + Math.sin(a) * ry * k });
  }
  const p = new Path2D();
  smoothClosed(p, pts);
  return p;
}

/**
 * Tubo de grosor variable a lo largo de una línea central (cola y patas), con extremos
 * redondeados. Devuelve el contorno y los bordes (para las líneas de musculatura).
 */
function tube(center, widths, { startCap = true } = {}) {
  const left = [];
  const right = [];
  for (let i = 0; i < center.length; i++) {
    const a = center[Math.max(0, i - 1)];
    const b = center[Math.min(center.length - 1, i + 1)];
    let nx = -(b.y - a.y);
    let ny = b.x - a.x;
    const len = Math.hypot(nx, ny) || 1;
    nx /= len;
    ny /= len;
    const w = widths[i] / 2;
    left.push({ x: center[i].x + nx * w, y: center[i].y + ny * w });
    right.push({ x: center[i].x - nx * w, y: center[i].y - ny * w });
  }
  const path = new Path2D();
  smoothOpen(path, left);
  const end = center[center.length - 1];
  const prev = center[center.length - 2];
  const ang = Math.atan2(end.y - prev.y, end.x - prev.x);
  path.arc(end.x, end.y, widths[widths.length - 1] / 2, ang + Math.PI / 2, ang - Math.PI / 2, true);
  smoothOpen(path, [...right].reverse(), false);
  if (startCap) {
    const start = center[0];
    const next = center[1];
    const angS = Math.atan2(start.y - next.y, start.x - next.x);
    path.arc(start.x, start.y, widths[0] / 2, angS + Math.PI / 2, angS - Math.PI / 2, true);
  }
  path.closePath();
  return { path, left, right };
}

function quadBezierPoint(a, c, b, t) {
  const u = 1 - t;
  return { x: u * u * a.x + 2 * u * t * c.x + t * t * b.x, y: u * u * a.y + 2 * u * t * c.y + t * t * b.y };
}

// ------------------------------------------------------------------ formas base (Path2D)

// Cuerpo sentado, en forma de pera: hombros que nacen del cuello y caderas anchas.
const BODY_PATH = new Path2D(
  'M180 124 C158 124 146 138 141 156 C135 176 124 200 121 222 C118 240 124 252 140 256 '
  + 'C154 258 168 258 180 258 C192 258 206 258 220 256 C236 252 242 240 239 222 '
  + 'C236 200 225 176 219 156 C214 138 202 124 180 124 Z',
);

// Cabeza (unidades de cabeza): mejillas anchas, frente algo plana, barbilla suave.
const HEAD_PATH = new Path2D(
  'M0 -58 C32 -60 58 -50 68 -28 C77 -8 78 16 68 34 C56 52 30 60 0 60 '
  + 'C-30 60 -56 52 -68 34 C-78 16 -77 -8 -68 -28 C-58 -50 -32 -60 0 -58 Z',
);

const EAR_PATHS = {
  pointy: {
    outer: new Path2D('M-71 -12 C-75 -44 -71 -78 -61 -98 C-58 -103 -52 -103 -48 -99 C-37 -87 -26 -71 -16 -54 Z'),
    inner: new Path2D('M-61 -40 C-64 -62 -61 -80 -56 -90 C-48 -82 -40 -70 -32 -58 C-41 -52 -52 -46 -61 -40 Z'),
  },
  round: {
    outer: new Path2D('M-72 -12 C-80 -46 -74 -84 -58 -90 C-46 -94 -32 -76 -18 -54 Z'),
    inner: new Path2D('M-62 -38 C-66 -60 -62 -76 -55 -79 C-47 -80 -40 -68 -32 -57 C-42 -50 -52 -44 -62 -38 Z'),
  },
  folded: {
    outer: new Path2D('M-66 -30 C-70 -58 -52 -74 -28 -62 C-36 -54 -50 -44 -66 -30 Z'),
    inner: null,
  },
};

/** Pata (mano) vista de frente: almohadilla redondeada, más plana por arriba. */
function pawPath(w, h) {
  const p = new Path2D();
  const hw = w / 2;
  const hh = h / 2;
  p.moveTo(-hw, -hh * 0.1);
  p.bezierCurveTo(-hw, -hh * 1.05, -hw * 0.45, -hh * 1.2, 0, -hh * 1.2);
  p.bezierCurveTo(hw * 0.45, -hh * 1.2, hw, -hh * 1.05, hw, -hh * 0.1);
  p.bezierCurveTo(hw, hh * 0.8, hw * 0.55, hh * 1.05, 0, hh * 1.05);
  p.bezierCurveTo(-hw * 0.55, hh * 1.05, -hw, hh * 0.8, -hw, -hh * 0.1);
  p.closePath();
  return p;
}
const FRONT_PAW = pawPath(17, 11);
const HIND_PAW = pawPath(21, 10);

// ------------------------------------------------------------------ colores

function luminance(hex) {
  const h = String(hex).replace('#', '');
  if (h.length !== 6) return 0.5;
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function palette(cat, eyes) {
  const c = resolveColors(cat);
  const p = cat.pattern || {};
  const lum = luminance(c.fur);
  return {
    ...c,
    iris: eyes?.color || c.iris,
    edge: cat.colors.outline || (lum < 0.25 ? '#0d0d11' : shade(c.fur, 0.42)),
    legLine: lum < 0.25 ? withAlpha('#000000', 0.6) : withAlpha(shade(c.fur, 0.42), 0.85),
    limb: p.type === 'points' ? p.color : c.fur,
    pawColor: c.paw || c.fur,
    ear: p.type === 'points' || p.type === 'patched' ? p.color : c.fur,
    lid: p.type === 'patched' ? p.color : p.type === 'points' ? mix(c.fur, p.color, 0.6) : c.fur,
    tail: cat.tail?.color || (p.type === 'points' || p.type === 'patched' ? p.color : c.fur),
    tailRings: cat.tail?.rings || (p.type === 'tabby' ? p.color : p.type === 'patched' ? p.stripes : null),
    tailTip: cat.tail?.tip || null,
  };
}

// ------------------------------------------------------------------ sombras de contacto

function softShadow(ctx, x, y, rx, ry, alpha) {
  if (alpha <= 0.005) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(1, ry / rx);
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
  g.addColorStop(0, `rgba(20,16,12,${alpha})`);
  g.addColorStop(0.6, `rgba(20,16,12,${alpha * 0.45})`);
  g.addColorStop(1, 'rgba(20,16,12,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, 0, rx, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

// ------------------------------------------------------------------ cola

function tailCenterline(pose, tx, cat) {
  const style = cat.tail?.style || 'normal';
  const n = style === 'short' ? 6 : 16;
  const seg = style === 'short' ? 6.5 : 7;
  const base = applyTx(tx, RIG.tailBase);
  const s = pose.sleep || 0;
  const amp = pose.tailAmp * 0.3;
  const pts = [base];
  // Sentado: sale hacia la derecha, sube y la punta vuelve a curvarse (forma de S).
  // Dormido: se apoya en la mesa y se enrosca.
  let a = lerp(-0.08, 0.42, s);
  for (let i = 1; i <= n; i++) {
    const k = i / n;
    const curlSit = k < 0.55 ? -0.2 : 0.13;
    const curlSleep = k < 0.5 ? -0.05 : -0.16;
    const wave = Math.sin(pose.tailPhase * 2 - i * 0.42) * amp * (0.2 + k);
    const flick = pose.tailFlick * Math.sin(pose.t * 16 - i * 0.6) * k * k * 0.35;
    a += lerp(curlSit, curlSleep, s) + (wave + flick) * 0.3;
    const prev = pts[i - 1];
    pts.push({ x: prev.x + Math.cos(a) * seg, y: prev.y + Math.sin(a) * seg });
  }
  const w0 = style === 'fluffy' ? 17 : 13;
  const w1 = style === 'fluffy' ? 15 : 11;
  const widths = pts.map((_, i) => lerp(w0, w1, i / n));
  return { pts, widths };
}

// ------------------------------------------------------------------ cabeza

function headPlacement(pose, tx) {
  const h0 = applyTx(tx, RIG.head);
  return { x: h0.x + pose.headX, y: h0.y + pose.headY, angle: pose.headTilt + tx.angle * 0.5, s: RIG.headScale };
}

function withHead(ctx, hp, fn) {
  ctx.save();
  ctx.translate(hp.x, hp.y);
  ctx.rotate(hp.angle);
  ctx.scale(hp.s, hp.s);
  fn();
  ctx.restore();
}

function withEar(ctx, side, angle, fn) {
  ctx.save();
  if (side > 0) ctx.scale(-1, 1);
  ctx.translate(-44, -48);
  ctx.rotate(angle);
  ctx.translate(44, 48);
  fn();
  ctx.restore();
}

/** Trazo de pincel que se afina en los extremos (rayas atigradas). */
function stripe(ctx, x0, y0, x1, y1, w, color) {
  const mx = (x0 + x1) / 2;
  const my = (y0 + y1) / 2;
  const nx = -(y1 - y0);
  const ny = x1 - x0;
  const len = Math.hypot(nx, ny) || 1;
  const k = w / len;
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.quadraticCurveTo(mx + nx * k, my + ny * k, x1, y1);
  ctx.quadraticCurveTo(mx - nx * k, my - ny * k, x0, y0);
  ctx.fillStyle = color;
  ctx.fill();
}

function drawHeadPattern(ctx, cat, col, fx) {
  const p = cat.pattern || { type: 'solid' };
  ctx.save();
  ctx.clip(HEAD_PATH);
  if (p.type === 'patched') {
    // Gorro atigrado sobre la frente y alrededor de los ojos, con lista blanca central.
    const cap = new Path2D(
      `M-84 -4 C-86 -46 -50 -72 0 -72 C50 -72 86 -46 84 -4 C78 14 62 22 ${46 + fx} 20 `
      + `C${34 + fx} 18 ${24 + fx} 10 ${16 + fx} -2 C${10 + fx} -12 ${6 + fx} -22 ${fx} -26 `
      + `C${-6 + fx} -22 ${-10 + fx} -12 ${-16 + fx} -2 C${-24 + fx} 10 ${-34 + fx} 18 ${-46 + fx} 20 `
      + 'C-62 22 -78 14 -84 -4 Z',
    );
    const g = ctx.createLinearGradient(0, -70, 0, 20);
    g.addColorStop(0, shade(p.color, 0.06));
    g.addColorStop(1, mix(p.color, '#ffffff', 0.08));
    ctx.fillStyle = g;
    ctx.fill(cap);
    if (p.accent) {
      ctx.fillStyle = withAlpha(p.accent, 0.85);
      ctx.fill(blob(50, -38, 17, 11, 3));
    }
    for (const [x0, y0, x1, y1, w] of [
      [-15, -62, -10, -42, 2.2], [fx * 0.3, -66, fx * 0.3, -40, 2.4], [15, -62, 10, -42, 2.2],
      [-70, -22, -55, -16, 1.8], [-73, -8, -58, -4, 1.7], [70, -22, 55, -16, 1.8], [73, -8, 58, -4, 1.7],
    ]) stripe(ctx, x0, y0, x1, y1, w, p.stripes);
  } else if (p.type === 'tabby') {
    for (const [x0, y0, x1, y1, w] of [
      [-15, -60, -10, -40, 2.4], [fx * 0.3, -64, fx * 0.3, -38, 2.6], [15, -60, 10, -40, 2.4],
      [-76, -6, -58, 0, 2], [-76, 8, -60, 10, 1.8], [76, -6, 58, 0, 2], [76, 8, 60, 10, 1.8],
    ]) stripe(ctx, x0, y0, x1, y1, w, p.color);
  } else if (p.type === 'tuxedo') {
    const muzzle = new Path2D(
      `M${-32 + fx} 8 C${-20 + fx} -4 ${-7 + fx} -10 ${fx} -22 C${7 + fx} -10 ${20 + fx} -4 ${32 + fx} 8 `
      + `C${42 + fx} 26 ${30 + fx} 54 ${fx} 62 C${-30 + fx} 54 ${-42 + fx} 26 ${-32 + fx} 8 Z`,
    );
    ctx.fillStyle = p.color;
    ctx.fill(muzzle);
  } else if (p.type === 'calico') {
    (p.patches || []).forEach((patch, i) => {
      if (patch.space !== 'head') return;
      ctx.fillStyle = patch.color;
      ctx.fill(blob(patch.x, patch.y, patch.rx * 1.05, patch.ry * 1.05, i + 1));
    });
  } else if (p.type === 'points') {
    const g = ctx.createRadialGradient(fx, 24, 4, fx, 20, 56);
    g.addColorStop(0, withAlpha(p.color, 0.95));
    g.addColorStop(0.5, withAlpha(p.color, 0.65));
    g.addColorStop(1, withAlpha(p.color, 0));
    ctx.fillStyle = g;
    ctx.fillRect(-80, -70, 160, 140);
  }
  ctx.restore();
}

function eyePath(x, y, rx, ry, side, shape) {
  const p = new Path2D();
  if (shape === 'almond') {
    const lift = ry * 0.22 * side;
    p.moveTo(x - rx, y + (side < 0 ? -lift : 0));
    p.bezierCurveTo(x - rx * 0.55, y - ry * 1.3, x + rx * 0.55, y - ry * 1.3, x + rx, y - (side > 0 ? lift : 0));
    p.bezierCurveTo(x + rx * 0.55, y + ry * 1.15, x - rx * 0.55, y + ry * 1.15, x - rx, y + (side < 0 ? -lift : 0));
    p.closePath();
  } else {
    // Ovalado e inclinado levemente hacia fuera (más tierno).
    p.ellipse(x, y, rx, ry, side * 0.12, 0, Math.PI * 2);
  }
  return p;
}

function drawEye(ctx, col, x, y, side, pose, shape) {
  const rx = shape === 'almond' ? 16 : 14.5;
  const ry = shape === 'almond' ? 11.5 : 14;
  const closedColor = shade(col.iris, 0.3);
  ctx.lineCap = 'round';
  if (pose.eyeMode === 'happy') {
    ctx.beginPath();
    ctx.moveTo(x - rx * 0.85, y + 3);
    ctx.quadraticCurveTo(x, y - 9, x + rx * 0.85, y + 3);
    ctx.strokeStyle = closedColor;
    ctx.lineWidth = 3.6;
    ctx.stroke();
    return;
  }
  const open = pose.eyeMode === 'closed' ? 0 : 1 - pose.blink;
  if (open < 0.12) {
    ctx.beginPath();
    ctx.moveTo(x - rx * 0.9, y - 1);
    ctx.quadraticCurveTo(x, y + 7, x + rx * 0.9, y - 1);
    ctx.strokeStyle = closedColor;
    ctx.lineWidth = 3.6;
    ctx.stroke();
    return;
  }
  const wide = pose.eyeMode === 'wide' ? 1.08 : 1;
  const eye = eyePath(x, y, rx * wide, ry * wide, side, shape);
  ctx.save();
  ctx.clip(eye);
  const g = ctx.createRadialGradient(x, y + ry * 0.45, 1, x, y, rx * 1.15);
  g.addColorStop(0, mix(col.iris, '#ffffff', 0.35));
  g.addColorStop(0.65, col.iris);
  g.addColorStop(1, shade(col.iris, 0.3));
  ctx.fillStyle = g;
  ctx.fillRect(x - rx * 1.3, y - ry * 1.5, rx * 2.6, ry * 3);
  // Pupila: rendija que se redondea y dilata; recortada dentro del ojo (no sobresale nunca).
  const round = clamp(pose.pupilRound, 0, 1);
  const prx = Math.min(rx * 0.62, 3.8 * pose.pupil + round * 5);
  const pry = Math.min(ry * 0.92, ry * 0.78 + round * 2);
  const px = x + pose.lookX * (rx - prx - 2.5);
  const py = y + pose.lookY * Math.max(0, ry - pry - 1);
  ctx.beginPath();
  ctx.ellipse(px, py, prx, pry, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#141114';
  ctx.fill();
  // Sombra del párpado superior y brillos
  const lidShade = ctx.createLinearGradient(0, y - ry, 0, y - ry * 0.2);
  lidShade.addColorStop(0, 'rgba(0,0,0,0.28)');
  lidShade.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = lidShade;
  ctx.fillRect(x - rx * 1.3, y - ry * 1.4, rx * 2.6, ry * 1.3);
  ctx.beginPath();
  ctx.ellipse(x - rx * 0.32, y - ry * 0.4, 2.7, 2.4, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255,255,255,0.88)';
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(x + rx * 0.3, y + ry * 0.38, 1.3, 1.2, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255,255,255,0.6)';
  ctx.fill();
  // Párpado al parpadear
  if (pose.blink > 0.02 && pose.eyeMode !== 'wide') {
    const lidY = y - ry * 1.2 + ry * 2.4 * pose.blink;
    ctx.fillStyle = col.lid;
    ctx.fillRect(x - rx * 1.3, y - ry * 1.5, rx * 2.6, lidY - (y - ry * 1.5));
    ctx.beginPath();
    ctx.moveTo(x - rx * 1.2, lidY);
    ctx.lineTo(x + rx * 1.2, lidY);
    ctx.strokeStyle = withAlpha(shade(col.lid, 0.45), 0.9);
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  ctx.restore();
  ctx.strokeStyle = withAlpha(shade(col.iris, 0.55), 0.85);
  ctx.lineWidth = 1.6;
  ctx.stroke(eye);
}

function drawFace(ctx, cat, col, pose, fx, eyeShape) {
  const fy = pose.lookY * 2;
  // Almohadillas de los bigotes con un leve volumen y rubor muy suave
  for (const s of [-1, 1]) {
    const g = ctx.createRadialGradient(fx + s * 10, 27 + fy, 1, fx + s * 10, 27 + fy, 14);
    g.addColorStop(0, withAlpha('#ffffff', 0.22));
    g.addColorStop(1, withAlpha('#ffffff', 0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(fx + s * 10, 27 + fy, 14, 10, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,135,160,0.16)';
    ctx.beginPath();
    ctx.ellipse(fx + s * 46, 24 + fy, 11, 6.5, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  drawEye(ctx, col, -29 + fx, 3 + fy, -1, pose, eyeShape);
  drawEye(ctx, col, 29 + fx, 3 + fy, 1, pose, eyeShape);
  // Nariz
  const nose = new Path2D(
    `M${fx - 6.5} ${15 + fy} C${fx - 3} ${12.5 + fy} ${fx + 3} ${12.5 + fy} ${fx + 6.5} ${15 + fy} `
    + `C${fx + 5.5} ${18.5 + fy} ${fx + 2.5} ${21.5 + fy} ${fx} ${22.5 + fy} `
    + `C${fx - 2.5} ${21.5 + fy} ${fx - 5.5} ${18.5 + fy} ${fx - 6.5} ${15 + fy} Z`,
  );
  const ng = ctx.createLinearGradient(0, 13 + fy, 0, 23 + fy);
  ng.addColorStop(0, mix(col.nose, '#ffffff', 0.2));
  ng.addColorStop(1, shade(col.nose, 0.12));
  ctx.fillStyle = ng;
  ctx.fill(nose);
  // Boca
  ctx.strokeStyle = withAlpha(col.line, 0.75);
  ctx.lineWidth = 1.9;
  ctx.lineCap = 'round';
  if (pose.yawn > 0.05 || pose.eyeMode === 'wide') {
    const yv = Math.max(pose.yawn, pose.eyeMode === 'wide' ? 0.25 : 0);
    ctx.fillStyle = '#6e2a35';
    ctx.beginPath();
    ctx.ellipse(fx, 31 + fy + yv * 4, 5 + yv * 4, 2.5 + yv * 9, 0, 0, Math.PI * 2);
    ctx.fill();
    if (yv > 0.3) {
      ctx.fillStyle = '#ef8fa2';
      ctx.beginPath();
      ctx.ellipse(fx, 31 + fy + yv * 9, 4 + yv * 2, 2.5 + yv * 2, 0, 0, Math.PI);
      ctx.fill();
    }
  } else {
    ctx.beginPath();
    ctx.moveTo(fx, 22.5 + fy);
    ctx.lineTo(fx, 25.5 + fy);
    ctx.moveTo(fx - 9, 25 + fy);
    ctx.quadraticCurveTo(fx - 4.5, 30.5 + fy, fx, 25.5 + fy);
    ctx.quadraticCurveTo(fx + 4.5, 30.5 + fy, fx + 9, 25 + fy);
    ctx.stroke();
    if (pose.tongue > 0.05) {
      ctx.fillStyle = '#ef8fa2';
      ctx.beginPath();
      ctx.ellipse(fx, 30 + fy, 3.5, 2 + pose.tongue * 2.5, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // Bigotes: finos, alternando claros y oscuros
  const wv = Math.sin(pose.t * 1.6) * 1.2;
  for (const s of [-1, 1]) {
    [[20, 12, 0], [25, 26, 1], [30, 40, 0]].forEach(([dy, ey, dark]) => {
      ctx.beginPath();
      ctx.moveTo(fx + s * 26, dy + fy);
      ctx.quadraticCurveTo(fx + s * 58, (dy + ey) / 2 + fy - 2 + wv * 0.4, fx + s * 88, ey + fy + wv);
      ctx.strokeStyle = dark ? withAlpha(col.edge, 0.55) : 'rgba(255,255,255,0.85)';
      ctx.lineWidth = 1.1;
      ctx.stroke();
    });
  }
}

// ------------------------------------------------------------------ cuerpo

function drawBodyPattern(ctx, cat, col) {
  const p = cat.pattern || { type: 'solid' };
  ctx.save();
  ctx.clip(BODY_PATH);
  if (p.type === 'patched') {
    const saddle = new Path2D(
      'M141 150 C154 170 157 206 152 236 C149 250 142 258 131 258 C121 252 117 238 120 220 C124 194 131 168 141 150 Z',
    );
    ctx.fillStyle = p.color;
    ctx.fill(saddle);
    for (const [x0, y0, x1, y1] of [[121, 196, 150, 190], [119, 216, 152, 210], [121, 236, 150, 232]]) {
      stripe(ctx, x0, y0, x1, y1, 2.2, p.stripes);
    }
    if (p.haunch) {
      ctx.fillStyle = p.color;
      ctx.fill(blob(234, 236, 13, 16, 5));
    }
  } else if (p.type === 'tabby') {
    for (const s of [-1, 1]) {
      for (const [y, len] of [[178, 18], [198, 22], [218, 24], [238, 20]]) {
        const xe = 180 + s * 62;
        stripe(ctx, xe, y, xe - s * len, y + 6, 2.4, p.color);
      }
    }
  } else if (p.type === 'tuxedo') {
    const bib = new Path2D('M180 128 C164 138 157 168 159 200 C161 228 170 248 180 256 C190 248 199 228 201 200 C203 168 196 138 180 128 Z');
    ctx.fillStyle = p.color;
    ctx.fill(bib);
  } else if (p.type === 'calico') {
    (p.patches || []).forEach((patch, i) => {
      if (patch.space !== 'body') return;
      ctx.fillStyle = patch.color;
      ctx.fill(blob(180 + patch.x * 1.15, 205 + patch.y * 1.7, patch.rx * 1.15, patch.ry * 1.6, i + 7));
    });
  } else if (col.belly) {
    // Pecho más claro, fundido con el pelaje (sin bordes duros).
    ctx.save();
    ctx.translate(180, 200);
    ctx.scale(1, 1.7);
    const bg = ctx.createRadialGradient(0, 0, 4, 0, 0, 34);
    bg.addColorStop(0, withAlpha(col.belly, 0.95));
    bg.addColorStop(0.6, withAlpha(col.belly, 0.55));
    bg.addColorStop(1, withAlpha(col.belly, 0));
    ctx.fillStyle = bg;
    ctx.fillRect(-40, -40, 80, 80);
    ctx.restore();
  }
  bodyShading(ctx);
  ctx.restore();
}

/** Degradado vertical del tronco (también lo usan los brazos para fundirse con él). */
function bodyGradient(ctx, color) {
  const g = ctx.createLinearGradient(0, 124, 0, 258);
  g.addColorStop(0, mix(color, '#ffffff', 0.05));
  g.addColorStop(1, shade(color, 0.05));
  return g;
}

/** Volumen del tronco: luz suave en el pecho y sombra ligera en los costados y bajo la barbilla. */
function bodyShading(ctx) {
  const rim = ctx.createRadialGradient(176, 188, 20, 180, 200, 92);
  rim.addColorStop(0, 'rgba(255,255,255,0.06)');
  rim.addColorStop(0.7, 'rgba(0,0,0,0)');
  rim.addColorStop(1, 'rgba(0,0,0,0.07)');
  ctx.fillStyle = rim;
  ctx.fillRect(100, 110, 160, 160);
  softShadow(ctx, 180, 142, 40, 10, 0.12);
}

// ------------------------------------------------------------------ patas delanteras

function txMatrix(tx) {
  const { pivot } = RIG;
  // Mismo orden que applyTx(): escala vertical → cizalla → rotación → desplazamiento.
  return new DOMMatrix()
    .translate(pivot.x + tx.dx, pivot.y + tx.dy)
    .rotate((tx.angle * 180) / Math.PI)
    .multiply(new DOMMatrix([1, 0, -(tx.shx || 0), 1, 0, 0]))
    .scale(1, tx.sy)
    .translate(-pivot.x, -pivot.y);
}

function armGeometry(shoulder, paw, side) {
  const dx = paw.x - shoulder.x;
  const dy = paw.y - shoulder.y;
  const len = Math.hypot(dx, dy) || 1;
  // La muñeca queda un poco antes del centro de la mano.
  const wrist = { x: paw.x - (dx / len) * 4, y: paw.y - (dy / len) * 4 };
  // Codo: el brazo se curva levemente hacia fuera (lado de la pantalla de esa pata).
  const outward = side === 'R' ? -1 : 1;
  const bend = 3 + Math.min(6, len * 0.04);
  const ctrl = { x: (shoulder.x + wrist.x) / 2 + outward * bend, y: (shoulder.y + wrist.y) / 2 };
  const center = [];
  const widths = [];
  const n = 12;
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    center.push(quadBezierPoint(shoulder, ctrl, wrist, t));
    widths.push(lerp(24, 14.5, t ** 0.75));
  }
  // Sin remate en el hombro: el brazo nace dentro del cuerpo, sin bulto.
  return tube(center, widths, { startCap: false });
}

function pawTransform(ctx, paw, press, angle) {
  ctx.translate(paw.x, paw.y + press * 1.2);
  ctx.rotate(angle);
  ctx.scale(1 + press * 0.05, 1 - press * 0.1);
}

/**
 * Hombro: al estirar la pata hacia un lado, el arranque del brazo se desplaza hacia el borde
 * de la silueta, así el brazo sale del costado del cuerpo en vez de cruzar el pecho.
 */
function shoulderFor(tx, side, paw) {
  const base = RIG.shoulder[side];
  const edge = { x: side === 'R' ? 149 : 211, y: 182 };
  const local = applyTx(tx, base);
  const out = side === 'R' ? local.x - paw.x : paw.x - local.x;
  const k = clamp((out - 12) / 70, 0, 1);
  const p = { x: lerp(base.x, edge.x, k), y: lerp(base.y, edge.y, k) };
  return applyTx(tx, p);
}

function drawArm(ctx, col, tx, side, pawPose, bodyOutside, bodyMatrix) {
  const paw = { x: pawPose.x, y: pawPose.y };
  const shoulder = shoulderFor(tx, side, paw);
  const arm = armGeometry(shoulder, paw, side);
  const angle = clamp(-(paw.x - shoulder.x) / 260, -0.5, 0.5);

  // 1) Contorno del brazo sólo FUERA del cuerpo: la unión con el tronco queda limpia.
  ctx.save();
  ctx.clip(bodyOutside, 'evenodd');
  ctx.lineWidth = OUTLINE * 2;
  ctx.strokeStyle = col.edge;
  ctx.lineJoin = 'round';
  ctx.stroke(arm.path);
  ctx.restore();
  // Contorno de la mano (siempre visible: está delante del cuerpo)
  ctx.save();
  pawTransform(ctx, paw, pawPose.press, angle);
  ctx.lineWidth = OUTLINE * 2;
  ctx.strokeStyle = col.edge;
  ctx.stroke(FRONT_PAW);
  ctx.restore();

  // 2) Relleno del brazo. Arranca TRANSPARENTE en el hombro y se vuelve opaco a lo largo de
  //    ~13 unidades (con curva suave): así nace del pecho fundiéndose con lo que haya debajo (manto atigrado,
  //    pechera, puntas de siamés…) en vez de mostrar un corte recto. Además lleva el mismo
  //    degradado vertical que el tronco.
  const screen = ctx.getTransform();
  const len = Math.hypot(paw.x - shoulder.x, paw.y - shoulder.y) || 1;
  const fadeEnd = clamp(13 / len, 0.1, 0.32);
  const bodyAt = (y) => mix(mix(col.limb, '#ffffff', 0.05), shade(col.limb, 0.05), clamp((y - 124) / 134, 0, 1));
  const yAt = (t) => shoulder.y + (paw.y - shoulder.y) * t;
  const lg = ctx.createLinearGradient(shoulder.x, shoulder.y, paw.x, paw.y);
  if (col.limb !== col.fur) {
    // Patas que se oscurecen hacia la mano (siamés).
    lg.addColorStop(0, withAlpha(col.fur, 0));
    lg.addColorStop(fadeEnd * 0.55, withAlpha(mix(col.fur, col.limb, 0.15), 0.3));
    lg.addColorStop(fadeEnd, withAlpha(mix(col.fur, col.limb, 0.3), 1));
    lg.addColorStop(Math.max(fadeEnd, 0.55), mix(col.fur, col.limb, 0.65));
    lg.addColorStop(1, col.limb);
  } else {
    lg.addColorStop(0, withAlpha(bodyAt(yAt(0)), 0));
    lg.addColorStop(fadeEnd * 0.55, withAlpha(bodyAt(yAt(fadeEnd * 0.55)), 0.3));
    lg.addColorStop(fadeEnd, withAlpha(bodyAt(yAt(fadeEnd)), 1));
    lg.addColorStop(1, bodyAt(Math.min(paw.y, 258)));
  }
  ctx.fillStyle = lg;
  ctx.fill(arm.path);
  ctx.save();
  ctx.clip(arm.path);
  ctx.setTransform(bodyMatrix);
  ctx.clip(BODY_PATH);
  bodyShading(ctx);
  ctx.setTransform(screen);
  // 3) Líneas de musculatura (sólo dentro del cuerpo): se desvanecen hacia el hombro.
  const fade = ctx.createLinearGradient(shoulder.x, shoulder.y, paw.x, paw.y);
  fade.addColorStop(0, withAlpha('#000000', 0));
  fade.addColorStop(0.35, col.legLine);
  fade.addColorStop(1, col.legLine);
  ctx.restore();
  ctx.save();
  ctx.setTransform(bodyMatrix);
  ctx.clip(BODY_PATH);
  ctx.setTransform(screen);
  ctx.strokeStyle = fade;
  ctx.lineWidth = 1.25;
  ctx.lineCap = 'round';
  for (const edge of [arm.left, arm.right]) {
    const p = new Path2D();
    smoothOpen(p, edge.slice(2, -1));
    ctx.stroke(p);
  }
  ctx.restore();

  // 4) Mano: almohadilla con media luna de sombra y dos dedos.
  ctx.save();
  pawTransform(ctx, paw, pawPose.press, angle);
  ctx.fillStyle = col.pawColor;
  ctx.fill(FRONT_PAW);
  ctx.save();
  ctx.clip(FRONT_PAW);
  ctx.beginPath();
  ctx.ellipse(0, 6.5, 10, 4, 0, 0, Math.PI * 2);
  ctx.fillStyle = withAlpha(shade(col.pawColor, 0.35), 0.45);
  ctx.fill();
  ctx.restore();
  ctx.strokeStyle = withAlpha(col.edge, 0.7);
  ctx.lineWidth = 1;
  ctx.lineCap = 'round';
  for (const x of [-2.8, 2.8]) {
    ctx.beginPath();
    ctx.moveTo(x, 2.2);
    ctx.lineTo(x * 1.05, 5.6);
    ctx.stroke();
  }
  ctx.restore();
}

// ------------------------------------------------------------------ teclado

const KEY_COLORS = { alpha: '#f6f2e9', mod: '#dcd7cb', accent: '#f0a65c', glow: '#ffd36e' };
const MODS = new Set([
  'Tab', 'CapsLock', 'ShiftLeft', 'ShiftRight', 'ControlLeft', 'ControlRight', 'MetaLeft', 'MetaRight',
  'AltLeft', 'AltRight', 'ContextMenu', 'Backspace', 'Backslash', 'IntlBackslash',
]);

function keyBaseColor(code) {
  if (code === 'Backquote' || code === 'Enter') return KEY_COLORS.accent;
  if (MODS.has(code)) return KEY_COLORS.mod;
  return KEY_COLORS.alpha;
}

function roundedQuad(q, r) {
  const pts = [q.tl, q.tr, q.br, q.bl];
  const p = new Path2D();
  const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
  const start = mid(pts[0], pts[1]);
  p.moveTo(start.x, start.y);
  for (let i = 1; i <= 4; i++) {
    const b = pts[i % 4];
    const c = pts[(i + 1) % 4];
    const m = mid(b, c);
    p.arcTo(b.x, b.y, m.x, m.y, r);
  }
  p.closePath();
  return p;
}

const raise = (q, h) => ({
  tl: { x: q.tl.x, y: q.tl.y - h }, tr: { x: q.tr.x, y: q.tr.y - h },
  br: { x: q.br.x, y: q.br.y - h }, bl: { x: q.bl.x, y: q.bl.y - h },
});

function glowSpot(ctx, x, y, r, color, alpha) {
  if (alpha <= 0.01) return;
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, withAlpha(color, alpha));
  g.addColorStop(1, withAlpha(color, 0));
  ctx.fillStyle = g;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
}

function quadCenter(q) {
  return { x: (q.tl.x + q.tr.x + q.br.x + q.bl.x) / 4, y: (q.tl.y + q.tr.y + q.br.y + q.bl.y) / 4 };
}

function drawKeyboard(ctx, pose, lightMode = 'wave') {
  const c = KEYBOARD.caseQuad;
  const P = (a) => ({ x: a[0], y: a[1] });
  const T = KEYBOARD.thickness;
  const lit = LIGHT_MODES.includes(lightMode) && lightMode !== 'off';
  const t = pose.t || 0;
  const kx = (x) => clamp((x - c.bl[0]) / (c.br[0] - c.bl[0]), 0, 1); // x de pantalla → u
  const ky = (y) => clamp((y - c.tl[1]) / (c.bl[1] - c.tl[1]), 0, 1); // y de pantalla → v

  softShadow(ctx, (c.bl[0] + c.br[0]) / 2, c.bl[1] + T + 1, (c.br[0] - c.bl[0]) / 2 + 12, 9, 0.24);
  // Reflejo de colores sobre la mesa, bajo el borde delantero.
  if (lit) {
    for (let i = 0; i < 8; i++) {
      const u = (i + 0.5) / 8;
      const l = lightAt(lightMode, u, 1, t);
      glowSpot(ctx, lerp(c.bl[0], c.br[0], u), c.bl[1] + T + 2, 24, l.color, 0.3 * l.k);
    }
  }

  // Grosor frontal de la carcasa
  const front = new Path2D();
  front.moveTo(c.bl[0] + 1, c.bl[1] - 5);
  front.lineTo(c.br[0] - 1, c.br[1] - 5);
  front.lineTo(c.br[0] - 1.5, c.br[1] + T - 5);
  front.quadraticCurveTo(c.br[0] - 2, c.br[1] + T, c.br[0] - 8, c.br[1] + T);
  front.lineTo(c.bl[0] + 8, c.bl[1] + T);
  front.quadraticCurveTo(c.bl[0] + 2, c.bl[1] + T, c.bl[0] + 1.5, c.bl[1] + T - 5);
  front.closePath();
  ctx.fillStyle = '#1b1c21';
  ctx.fill(front);
  ctx.lineWidth = 1.2;
  ctx.strokeStyle = '#0d0e11';
  ctx.stroke(front);
  // Tira LED en el frontal de la carcasa
  if (lit) {
    const y = c.bl[1] + T * 0.5;
    const x0 = c.bl[0] + 9;
    const x1 = c.br[0] - 9;
    const strip = ctx.createLinearGradient(x0, 0, x1, 0);
    let kSum = 0;
    for (let i = 0; i <= 8; i++) {
      const l = lightAt(lightMode, kx(lerp(x0, x1, i / 8)), 1, t);
      strip.addColorStop(i / 8, l.color);
      kSum += l.k;
    }
    const k = kSum / 9;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.strokeStyle = strip;
    ctx.globalAlpha = 0.28 * k;
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(x0, y);
    ctx.lineTo(x1, y);
    ctx.stroke();
    ctx.globalAlpha = 0.95 * k;
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.restore();
  }
  const top = roundedQuad({ tl: P(c.tl), tr: P(c.tr), br: P(c.br), bl: P(c.bl) }, 7);
  const tg = ctx.createLinearGradient(0, c.tl[1], 0, c.bl[1]);
  tg.addColorStop(0, lit ? '#2c2e36' : '#363840');
  tg.addColorStop(1, lit ? '#22242a' : '#2b2d34');
  ctx.fillStyle = tg;
  ctx.fill(top);
  ctx.stroke(top);

  const keys = LAYOUTS[pose.layout] || LAYOUTS.iso;
  const glow = new Map();
  for (const kk of pose.keys) {
    const key = findKey(kk.code, pose.layout);
    if (key) glow.set(key.code, kk);
  }
  const ordered = [...keys].sort((a, b) => b.parts[0].row - a.parts[0].row);
  const info = ordered.map((key) => {
    const g = glow.get(key.code);
    const pressed = g ? (g.down ? 1 : Math.min(1, g.alpha)) : 0;
    const multi = key.parts.length > 1;
    const quads = key.parts.map((part, i) => keyPartQuad(part, 0.07, multi ? (i === 0 ? { far: 0 } : { near: 0 }) : {}));
    const ctr = quadCenter(quads[0]);
    const light = lit ? lightAt(lightMode, kx(ctr.x), ky(ctr.y), t, pressed) : null;
    return { key, g, pressed, quads, light };
  });

  // Pasada 1: retroiluminación que asoma entre las teclas.
  if (lit) {
    for (const { key, quads, light, pressed } of info) {
      for (const part of key.parts) {
        const q = keyPartQuad(part, -0.05);
        ctx.fillStyle = withAlpha(light.color, Math.min(1, 0.55 * light.k + 0.35 * pressed));
        ctx.fill(roundedQuad(q, 2));
      }
      if (pressed > 0.05) {
        const ctr = quadCenter(quads[0]);
        glowSpot(ctx, ctr.x, ctr.y, 16, light.color, 0.5 * pressed);
      }
    }
  }

  // Pasada 2: teclas, de atrás (lado del gato) hacia delante.
  for (const { key, g, pressed, quads, light } of info) {
    const depth = g ? (g.down ? 1 : g.alpha * 0.4) : 0;
    const h = KEYBOARD.keyHeight * (1 - depth * 0.65);
    const base = keyBaseColor(key.code);
    let topColor = base;
    if (pressed > 0) topColor = mix(base, light ? light.color : KEY_COLORS.glow, pressed * (light ? 0.7 : 0.85));
    else if (light) topColor = mix(base, light.color, 0.06 * light.k);
    const skirtColor = light ? mix(shade(base, 0.22), light.color, 0.38 * light.k) : shade(base, 0.22);
    for (const q of quads) {
      const tq = raise(q, h);
      const skirt = new Path2D();
      skirt.moveTo(tq.bl.x, tq.bl.y);
      skirt.lineTo(tq.br.x, tq.br.y);
      skirt.lineTo(q.br.x, q.br.y + 0.4);
      skirt.lineTo(q.bl.x, q.bl.y + 0.4);
      skirt.closePath();
      ctx.fillStyle = skirtColor;
      ctx.fill(skirt);
    }
    for (const q of quads) {
      const tq = raise(q, h);
      const face = roundedQuad(tq, 1.5);
      const fg = ctx.createLinearGradient(0, tq.tl.y, 0, tq.bl.y);
      fg.addColorStop(0, mix(topColor, '#ffffff', 0.2));
      fg.addColorStop(1, topColor);
      ctx.fillStyle = fg;
      ctx.fill(face);
    }
  }
}

// ------------------------------------------------------------------ ratón

// Local: y negativo = parte trasera (palma, del lado del gato); y positivo = botones (hacia nosotros).
const MOUSE_PATH = new Path2D(
  'M0 -15 C10 -15 13.5 -7 13 1 C12.6 9 8 15 0 15 C-8 15 -12.6 9 -13 1 C-13.5 -7 -10 -15 0 -15 Z',
);

function drawMouse(ctx, pose, lightMode = 'wave') {
  const m = pose.mouse;
  const rot = m.hand === 'left' ? -0.14 : 0.14;
  const light = lightMode !== 'off' && LIGHT_MODES.includes(lightMode)
    ? lightAt(lightMode, m.hand === 'left' ? 1 : 0, 1, pose.t || 0, m.click)
    : null;
  softShadow(ctx, m.x + 1, m.y + 17, 24, 7, 0.26);
  if (light) glowSpot(ctx, m.x, m.y + 15, 26, light.color, 0.32 * light.k);
  ctx.save();
  ctx.translate(m.x, m.y);
  ctx.rotate(rot);
  ctx.scale(1.35, 1.35);
  // Grosor (lateral visible)
  ctx.save();
  ctx.translate(0, 3.2);
  ctx.fillStyle = '#d2ccbf';
  ctx.fill(MOUSE_PATH);
  ctx.lineWidth = 1.2;
  ctx.strokeStyle = '#26262b';
  ctx.stroke(MOUSE_PATH);
  ctx.restore();
  const g = ctx.createRadialGradient(-3, -6, 2, 0, 0, 18);
  g.addColorStop(0, '#fffdf8');
  g.addColorStop(1, '#ebe5d8');
  ctx.fillStyle = g;
  ctx.fill(MOUSE_PATH);
  // Botones: el ratón mira al gato, así que SU botón izquierdo queda a la derecha de la pantalla.
  if (m.click > 0.02) {
    ctx.save();
    ctx.clip(MOUSE_PATH);
    ctx.fillStyle = withAlpha(KEY_COLORS.accent, 0.8 * m.click);
    ctx.fillRect(m.button !== 'right' ? 0 : -15, 1, 15, 16);
    ctx.restore();
  }
  ctx.lineWidth = 1.2;
  ctx.strokeStyle = '#26262b';
  ctx.stroke(MOUSE_PATH);
  ctx.beginPath();
  ctx.moveTo(-12.5, 1.5);
  ctx.quadraticCurveTo(0, -1.5, 12.5, 1.5);
  ctx.moveTo(0, 0.5);
  ctx.lineTo(0, 15);
  ctx.strokeStyle = 'rgba(60,58,54,0.5)';
  ctx.lineWidth = 0.9;
  ctx.stroke();
  // Rueda (gira con el scroll)
  ctx.beginPath();
  ctx.roundRect(-1.8, 4, 3.6, 7, 1.8);
  ctx.fillStyle = light ? light.color : KEY_COLORS.accent;
  ctx.fill();
  const off = ((m.wheelSpin % 1) + 1) % 1;
  ctx.strokeStyle = 'rgba(120,60,10,0.5)';
  ctx.lineWidth = 0.7;
  for (let i = 0; i < 3; i++) {
    const yy = 4.8 + ((i / 3 + off) % 1) * 5.6;
    ctx.beginPath();
    ctx.moveTo(-1.5, yy);
    ctx.lineTo(1.5, yy);
    ctx.stroke();
  }
  ctx.restore();
}

// ------------------------------------------------------------------ escena completa

export function drawFullBodyScene(ctx, {
  cat, pose, accessories = [], showKeyboard = true, images, eyes, keyboardLight = 'wave',
}) {
  const col = palette(cat, eyes);
  const eyeShape = eyes?.shape === 'almond' ? 'almond' : 'round';
  const tx = bodyTransform({
    lean: pose.lean, crouch: pose.crouch, breath: pose.breath, squash: pose.squash,
    reach: pose.reach || 0, reachDir: pose.mouse?.hand === 'left' ? 1 : -1,
  });
  const M = txMatrix(tx);
  const hp = headPlacement(pose, tx);
  const fx = pose.lookX * 6; // giro de la cara hacia donde mira
  const hidesEars = accessories.some((a) => a.hidesEars);
  const ears = EAR_PATHS[cat.ears] || EAR_PATHS.pointy;
  const tail = tailCenterline(pose, tx, cat);
  const tailTube = tube(tail.pts, tail.widths);
  const anchors = {
    ...HEAD_ANCHORS,
    leftEar: { ...HEAD_ANCHORS.leftEar, angle: pose.earL },
    rightEar: { ...HEAD_ANCHORS.rightEar, angle: -pose.earR },
    headPath: HEAD_PATH, // para que los accesorios proyecten sombra sobre la cabeza
    earType: EAR_PATHS[cat.ears] ? cat.ears : 'pointy',
    // Dibuja una oreja del gato (con su color y su animación) en el espacio de la cabeza.
    // La usan los accesorios que dejan asomar las orejas (p. ej. el gorrito de ranita).
    drawEar: (c, side) => withEar(c, side, side < 0 ? pose.earL : pose.earR, () => {
      c.lineJoin = 'round';
      c.lineWidth = (OUTLINE * 2) / RIG.headScale;
      c.strokeStyle = col.edge;
      c.stroke(ears.outer);
      c.fillStyle = col.ear;
      c.fill(ears.outer);
      if (ears.inner) {
        const ig = c.createLinearGradient(-56, -90, -42, -42);
        ig.addColorStop(0, col.innerEar);
        ig.addColorStop(1, withAlpha(col.innerEar, 0.35));
        c.fillStyle = ig;
        c.fill(ears.inner);
      }
    }),
  };
  const hind = [{ x: 141, y: 256, r: -0.15 }, { x: 219, y: 256, r: 0.15 }];
  const base = ctx.getTransform();
  const bodyMatrix = base.multiply(M);

  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  softShadow(ctx, 180 + tx.dx, 261, 80, 9, 0.2);

  // ---- Pasada 1: contorno de unión (cola, cuerpo, patas traseras, orejas, cabeza).
  ctx.lineWidth = OUTLINE * 2;
  ctx.strokeStyle = col.edge;
  ctx.stroke(tailTube.path);
  ctx.save();
  ctx.setTransform(bodyMatrix);
  ctx.stroke(BODY_PATH);
  for (const h of hind) {
    ctx.save();
    ctx.translate(h.x, h.y);
    ctx.rotate(h.r);
    ctx.stroke(HIND_PAW);
    ctx.restore();
  }
  ctx.restore();
  withHead(ctx, hp, () => {
    ctx.lineWidth = (OUTLINE * 2) / hp.s;
    if (!hidesEars) {
      for (const side of [-1, 1]) withEar(ctx, side, side < 0 ? pose.earL : pose.earR, () => ctx.stroke(ears.outer));
    }
    ctx.stroke(HEAD_PATH);
  });

  // ---- Pasada 2: rellenos.
  // Cola
  ctx.fillStyle = col.tail;
  ctx.fill(tailTube.path);
  if (col.tailRings || col.tailTip) {
    ctx.save();
    ctx.clip(tailTube.path);
    ctx.lineCap = 'butt';
    const n = tail.pts.length - 1;
    for (let i = 0; i < n; i++) {
      let color = null;
      if (col.tailRings && i % 3 === 2 && i > 2) color = col.tailRings;
      if (col.tailTip && i >= n - 2) color = col.tailTip;
      if (!color) continue;
      ctx.beginPath();
      ctx.moveTo(tail.pts[i].x, tail.pts[i].y);
      ctx.lineTo(tail.pts[i + 1].x, tail.pts[i + 1].y);
      ctx.strokeStyle = color;
      ctx.lineWidth = 26;
      ctx.stroke();
    }
    if (col.tailTip) {
      const end = tail.pts[n];
      ctx.beginPath();
      ctx.arc(end.x, end.y, 12, 0, Math.PI * 2);
      ctx.fillStyle = col.tailTip;
      ctx.fill();
    }
    ctx.restore();
  }

  // Cuerpo (inclinado)
  ctx.save();
  ctx.setTransform(bodyMatrix);
  ctx.fillStyle = bodyGradient(ctx, col.fur);
  ctx.fill(BODY_PATH);
  drawBodyPattern(ctx, cat, col);
  for (const h of hind) {
    ctx.save();
    ctx.translate(h.x, h.y);
    ctx.rotate(h.r);
    ctx.fillStyle = col.pawColor;
    ctx.fill(HIND_PAW);
    ctx.clip(HIND_PAW);
    ctx.beginPath();
    ctx.ellipse(0, 5.5, 12, 3.5, 0, 0, Math.PI * 2);
    ctx.fillStyle = withAlpha(shade(col.pawColor, 0.35), 0.4);
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();

  // Cabeza: accesorios traseros, orejas, cabeza, patrón, cara y accesorios delanteros.
  withHead(ctx, hp, () => {
    for (const acc of accessories) if (acc.layer === 'back') drawAccessory(ctx, acc, anchors, pose, cat, images);
    if (!hidesEars) {
      for (const side of [-1, 1]) {
        withEar(ctx, side, side < 0 ? pose.earL : pose.earR, () => {
          ctx.fillStyle = col.ear;
          ctx.fill(ears.outer);
          if (ears.inner) {
            const ig = ctx.createLinearGradient(-56, -90, -42, -42);
            ig.addColorStop(0, col.innerEar);
            ig.addColorStop(1, withAlpha(col.innerEar, 0.35));
            ctx.fillStyle = ig;
            ctx.fill(ears.inner);
          }
        });
      }
    }
    const hg = ctx.createRadialGradient(-10, -10, 10, 0, 6, 82);
    hg.addColorStop(0, mix(col.fur, '#ffffff', 0.06));
    hg.addColorStop(0.75, col.fur);
    hg.addColorStop(1, shade(col.fur, 0.07));
    ctx.fillStyle = hg;
    ctx.fill(HEAD_PATH);
    drawHeadPattern(ctx, cat, col, fx);
    drawFace(ctx, cat, col, pose, fx, eyeShape);
    const front = accessories.filter((a) => a.layer !== 'back');
    front.sort((a, b) => SLOT_ORDER_FRONT.indexOf(a.slot) - SLOT_ORDER_FRONT.indexOf(b.slot));
    for (const acc of front) drawAccessory(ctx, acc, anchors, pose, cat, images);
  });

  // ---- Dispositivos y patas delanteras (por delante del cuerpo).
  if (showKeyboard) {
    drawKeyboard(ctx, pose, keyboardLight);
    drawMouse(ctx, pose, keyboardLight);
  }
  const bodyOutside = new Path2D();
  bodyOutside.rect(-100, -100, SCENE.width + 200, SCENE.height + 200);
  bodyOutside.addPath(BODY_PATH, M);
  for (const side of ['R', 'L']) {
    let pp = pose.paws[side];
    if (!showKeyboard) pp = { ...pp, y: Math.min(pp.y, 254) };
    if (showKeyboard && (pp.mode === 'key' || pp.mode === 'hover' || pp.mode === 'rest')) {
      softShadow(ctx, pp.x, pp.y + 6, 9, 3, 0.2 * (1 - Math.min(1, Math.max(0, 262 - pp.y) / 20)));
    }
    drawArm(ctx, col, tx, side, pp, bodyOutside, bodyMatrix);
  }

  // Partículas (corazones, notas, zZz) junto a la cabeza.
  ctx.translate(hp.x - 130, hp.y - 142 + 20);
  drawParticles(ctx, pose);
  ctx.restore();
}

/** Zona interactiva (unidades de diseño): 'head', 'body' o null. */
export function fullBodyHit(x, y, { showKeyboard = true } = {}) {
  if ((x - RIG.head.x) ** 2 + (y - (RIG.head.y - 8)) ** 2 <= 58 ** 2) return 'head';
  if (x > 116 && x < 244 && y > 124 && y < 262) return 'body';
  if (showKeyboard && x > 66 && x < 294 && y > 252 && y < 324) return 'body';
  if (showKeyboard && (x < 66 || x > 294) && y > 262 && y < 312) return 'body'; // ratón
  if (x > 226 && x < 320 && y > 150 && y < 262) return 'body'; // cola
  return null;
}

export const FULL = { width: SCENE.width, height: SCENE.height, head: RIG.head };
