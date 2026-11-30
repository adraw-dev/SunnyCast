// Gorrito de ranita: sombrero de tela tipo "bucket" con ala blanda y ondulada, dos ojos de
// rana que miran al cursor y parpadean con el gato, boquita ω y rubor. Las orejas del gato
// salen por dos aberturas de la copa rematadas con un dobladillo cosido, como un gorro
// hecho para gatos. Es el accesorio estrella: textura de manchas, pespunte en el ala,
// pliegue entre copa y ala, brillo de tela y sombra de contacto sobre la cabeza.
//
// Coordenadas: espacio de la cabeza (±74 de ancho, coronilla en y = -60).

import {
  LINE, path, smooth, withAlpha, rgrad, vgrad, softShadow, headShadow, sheen, stitches, line, blush,
} from './kit.js';

const C = {
  base: '#86c45a',
  light: '#b4e08a',
  dark: '#558f3b',
  outline: '#2d5626',
  brim: '#94cf68',
  hem: '#a3d877',
  hole: '#24401c',
  spot: '#5c9e3f',
  eyeWhite: '#fbfdf8',
  pupil: '#141712',
};

// Ala: borde inferior ondulado que cae a los lados, como una tela blanda.
const BRIM = 'M-62 -22 C-82 -25 -101 -15 -101 0 C-100 12 -89 16 -77 9 C-66 3 -56 -8 -44 -12 '
  + 'C-32 -16 -16 -14 0 -12 C16 -14 32 -16 44 -12 C56 -8 66 3 77 9 C89 16 100 12 101 0 '
  + 'C101 -15 82 -25 62 -22 C40 -31 -40 -31 -62 -22 Z';
// Sólo el borde de abajo del ala (para el ribete claro y el pespunte).
const BRIM_EDGE = 'M-98 4 C-96 12 -88 14 -77 8 C-66 2 -56 -9 -44 -13 C-32 -17 -16 -15 0 -13 '
  + 'C16 -15 32 -17 44 -13 C56 -9 66 2 77 8 C88 14 96 12 98 4';
const SEAM = 'M-63 -22 C-40 -31 40 -31 63 -22';
const CROWN = 'M-67 -18 C-71 -56 -43 -81 0 -81 C43 -81 71 -56 67 -18 Z';

// Ojos de rana (más juntos para dejar sitio a las orejas) y aberturas para las orejas.
const EYE = { x: 33, y: -80, bulbRx: 21, bulbRy: 19.5, r: 13.5 };
const HOLE = { x: 44, y: -59, rx: 16.5, ry: 5.4, angle: 0.48 };
// Oreja: punta y centro de la base en el espacio de la cabeza (oreja izquierda). Se coloca
// de modo que entre en la abertura por su parte estrecha y salga perpendicular a ella.
const EAR = { tip: [-58, -100], base: [-43, -33], depth: 41, scale: 0.94 };

function bulb(cx, cy) {
  const { bulbRx: rx, bulbRy: ry } = EYE;
  return smooth([
    [cx + rx, cy + 2], [cx + rx * 0.72, cy - ry * 0.68], [cx, cy - ry], [cx - rx * 0.72, cy - ry * 0.68],
    [cx - rx, cy + 2], [cx - rx * 0.67, cy + ry * 0.68], [cx, cy + ry * 0.8], [cx + rx * 0.67, cy + ry * 0.68],
  ]);
}

function drawEye(ctx, cx, cy, pose) {
  const r = EYE.r;
  const sclera = path(
    `M${cx - r} ${cy} C${cx - r} ${cy - r * 0.6} ${cx - r * 0.56} ${cy - r} ${cx} ${cy - r} `
    + `C${cx + r * 0.56} ${cy - r} ${cx + r} ${cy - r * 0.6} ${cx + r} ${cy} `
    + `C${cx + r} ${cy + r * 0.6} ${cx + r * 0.56} ${cy + r * 0.93} ${cx} ${cy + r * 0.93} `
    + `C${cx - r * 0.56} ${cy + r * 0.93} ${cx - r} ${cy + r * 0.6} ${cx - r} ${cy} Z`,
  );
  const g = ctx.createLinearGradient(0, cy - r, 0, cy + r);
  g.addColorStop(0, C.eyeWhite);
  g.addColorStop(1, '#dfe9d6');
  ctx.fillStyle = g;
  ctx.fill(sclera);
  ctx.save();
  ctx.clip(sclera);
  // Pupila grande que mira hacia donde mira el gato
  const px = cx + pose.lookX * 3;
  const py = cy + 0.5 + pose.lookY * 2.5;
  const pr = r * 0.66;
  ctx.beginPath();
  ctx.ellipse(px, py, pr, pr * 1.08, 0, 0, Math.PI * 2);
  const pg = ctx.createRadialGradient(px - 2, py - 2, 1, px, py, pr);
  pg.addColorStop(0, '#2b2f2a');
  pg.addColorStop(1, C.pupil);
  ctx.fillStyle = pg;
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.95)';
  ctx.beginPath();
  ctx.ellipse(px - pr * 0.4, py - pr * 0.45, pr * 0.38, pr * 0.34, -0.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(px + pr * 0.4, py + pr * 0.42, pr * 0.17, pr * 0.16, 0, 0, Math.PI * 2);
  ctx.fill();
  // Párpado de tela verde (parpadea con el gato)
  const blink = pose.eyeMode === 'closed' ? 1 : pose.eyeMode === 'happy' ? 0.62 : pose.blink;
  if (blink > 0.02) {
    const lidY = cy - r - 0.5 + (2 * r + 1) * blink;
    ctx.fillStyle = vgrad(ctx, cy - r, lidY, C.base, 0.1, 0.05);
    ctx.fillRect(cx - r - 1, cy - r - 1, 2 * r + 2, lidY - (cy - r - 1));
    line(ctx, `M${cx - r} ${lidY} Q${cx} ${lidY + 2.2} ${cx + r} ${lidY}`, C.outline, 1.7);
  }
  ctx.restore();
  ctx.lineWidth = 1.9;
  ctx.strokeStyle = C.outline;
  ctx.stroke(sclera);
}

/** Matriz que coloca la abertura de una oreja (side -1 izquierda, 1 derecha). */
function holeMatrix(side) {
  return new DOMMatrix().translate(side * HOLE.x, HOLE.y).rotate((side * HOLE.angle * 180) / Math.PI);
}

function ellipsePath(rx, ry, from = 0, to = Math.PI * 2) {
  const p = new Path2D();
  p.ellipse(0, 0, rx, ry, 0, from, to);
  return p;
}

/** Abertura en la copa: fondo oscuro y borde trasero (queda detrás de la oreja). */
function drawHoleBack(ctx, side) {
  ctx.save();
  ctx.setTransform(ctx.getTransform().multiply(holeMatrix(side)));
  const hole = ellipsePath(HOLE.rx, HOLE.ry);
  const g = ctx.createRadialGradient(0, -1, 1, 0, 0, HOLE.rx);
  g.addColorStop(0, C.hole);
  g.addColorStop(1, '#3d6a2f');
  ctx.fillStyle = g;
  ctx.fill(hole);
  // Borde trasero del dobladillo (mitad de arriba de la elipse)
  ctx.lineCap = 'round';
  ctx.lineWidth = 5.2;
  ctx.strokeStyle = C.outline;
  ctx.stroke(ellipsePath(HOLE.rx, HOLE.ry, Math.PI * 1.02, Math.PI * 1.98));
  ctx.lineWidth = 3;
  ctx.strokeStyle = C.dark;
  ctx.stroke(ellipsePath(HOLE.rx, HOLE.ry, Math.PI * 1.04, Math.PI * 1.96));
  ctx.restore();
}

/** Oreja del gato asomando por la abertura: sólo se ve la parte que sale del gorro. */
function drawEarThrough(ctx, A, side) {
  const m = holeMatrix(side);
  // Semiplano por encima del eje de la abertura (lo que queda fuera del gorro).
  const above = new Path2D();
  above.addPath(path('M-70 0 L70 0 L70 -150 L-70 -150 Z'), m);
  ctx.save();
  ctx.clip(above);
  // Alinear la oreja con la normal de la abertura: el punto de la oreja que está a
  // `depth` unidades de la punta queda en el centro del agujero.
  // EAR describe la oreja izquierda (x negativa): la derecha es su reflejo.
  const tip = { x: -side * EAR.tip[0], y: EAR.tip[1] };
  const base = { x: -side * EAR.base[0], y: EAR.base[1] };
  const axisLen = Math.hypot(base.x - tip.x, base.y - tip.y);
  const ux = (base.x - tip.x) / axisLen;
  const uy = (base.y - tip.y) / axisLen;
  const anchor = { x: tip.x + ux * EAR.depth, y: tip.y + uy * EAR.depth };
  const earAngle = Math.atan2(tip.y - base.y, tip.x - base.x); // hacia la punta
  const a = side * HOLE.angle;
  const normalAngle = Math.atan2(-Math.cos(a), Math.sin(a)); // perpendicular al agujero, hacia fuera
  ctx.translate(side * HOLE.x, HOLE.y);
  ctx.rotate(normalAngle - earAngle);
  ctx.scale(EAR.scale, EAR.scale);
  ctx.translate(-anchor.x, -anchor.y);
  A.drawEar(ctx, side);
  ctx.restore();
}

/** Dobladillo delantero (mitad de abajo de la elipse) cosido sobre la base de la oreja. */
function drawHoleFront(ctx, side) {
  ctx.save();
  ctx.setTransform(ctx.getTransform().multiply(holeMatrix(side)));
  const lip = ellipsePath(HOLE.rx, HOLE.ry, 0, Math.PI);
  ctx.lineCap = 'round';
  ctx.lineWidth = 7.2;
  ctx.strokeStyle = C.outline;
  ctx.stroke(lip);
  ctx.lineWidth = 4.4;
  const g = ctx.createLinearGradient(0, -2, 0, HOLE.ry + 4);
  g.addColorStop(0, C.hem);
  g.addColorStop(1, C.base);
  ctx.strokeStyle = g;
  ctx.stroke(lip);
  // Brillo del dobladillo y pespunte
  ctx.lineWidth = 1.4;
  ctx.strokeStyle = 'rgba(255,255,255,0.55)';
  ctx.stroke(ellipsePath(HOLE.rx, HOLE.ry - 0.8, Math.PI * 0.15, Math.PI * 0.55));
  ctx.setLineDash([2.2, 2]);
  ctx.lineWidth = 1;
  ctx.strokeStyle = withAlpha(C.outline, 0.6);
  ctx.stroke(ellipsePath(HOLE.rx + 2.6, HOLE.ry + 2.6, Math.PI * 0.08, Math.PI * 0.92));
  ctx.restore();
}

export function drawFrogHat(ctx, A, pose) {
  ctx.translate(0, -4);
  // Sombra que proyecta el ala sobre la frente
  headShadow(ctx, A, 0, -6, 82, 13, 0.28);

  const crown = path(CROWN);
  const eyeL = bulb(-EYE.x, EYE.y);
  const eyeR = bulb(EYE.x, EYE.y);
  const brim = path(BRIM);
  // Las aberturas para las orejas quedan desactivadas: el gorro cubre las orejas (versión cerrada).
  const showEars = false;

  // 1) Contorno de unión de copa y ala
  ctx.lineJoin = 'round';
  ctx.lineWidth = LINE * 2;
  ctx.strokeStyle = C.outline;
  for (const p of [crown, eyeL, eyeR, brim]) ctx.stroke(p);

  // 2) Copa con volumen, manchitas de rana, boquita y rubor
  ctx.fillStyle = rgrad(ctx, -12, -62, 78, C.base, 0.22, 0.18);
  ctx.fill(crown);
  ctx.save();
  ctx.clip(crown);
  for (const [x, y, r] of [[-56, -40, 4.5], [56, -42, 4], [-8, -72, 2.4], [10, -74, 2], [-30, -50, 2.6], [32, -52, 2.4]]) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, withAlpha(C.spot, 0.42));
    g.addColorStop(0.7, withAlpha(C.spot, 0.3));
    g.addColorStop(1, withAlpha(C.spot, 0));
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  const ao = ctx.createLinearGradient(0, -40, 0, -22);
  ao.addColorStop(0, 'rgba(30,60,20,0)');
  ao.addColorStop(1, 'rgba(30,60,20,0.35)');
  ctx.fillStyle = ao;
  ctx.fillRect(-80, -42, 160, 24);
  sheen(ctx, 'M-56 -40 C-52 -52 -46 -60 -38 -66', 4, 0.28);
  ctx.restore();
  blush(ctx, -36, -40, 10, 6, '255,128,160', 0.75);
  blush(ctx, 36, -40, 10, 6, '255,128,160', 0.75);
  line(ctx, 'M-9 -47 C-7.5 -41.5 -3 -41.5 0 -45.5 C3 -41.5 7.5 -41.5 9 -47', C.outline, 2.4);

  // 3) Orejas del gato saliendo por las aberturas
  if (showEars) {
    for (const side of [-1, 1]) {
      drawHoleBack(ctx, side);
      drawEarThrough(ctx, A, side);
      drawHoleFront(ctx, side);
    }
  }

  // 4) Bultos de los ojos (su contorno sólo fuera de la copa, para que nazcan de ella)
  const outsideCrown = new Path2D();
  outsideCrown.rect(-200, -200, 400, 400);
  outsideCrown.addPath(crown);
  ctx.save();
  ctx.clip(outsideCrown, 'evenodd');
  ctx.lineWidth = LINE * 2;
  ctx.strokeStyle = C.outline;
  ctx.stroke(eyeL);
  ctx.stroke(eyeR);
  ctx.restore();
  for (const [p, cx] of [[eyeL, -EYE.x], [eyeR, EYE.x]]) {
    ctx.fillStyle = rgrad(ctx, cx, EYE.y - 2, 19, C.base, 0.28, 0.16);
    ctx.fill(p);
  }

  // 5) Ala blanda: degradado, ribete claro, pespunte y pliegue con la copa
  ctx.fillStyle = vgrad(ctx, -30, 10, C.brim, 0.16, 0.14);
  ctx.fill(brim);
  ctx.save();
  ctx.clip(brim);
  const crease = ctx.createLinearGradient(0, -30, 0, -18);
  crease.addColorStop(0, 'rgba(30,60,20,0.32)');
  crease.addColorStop(1, 'rgba(30,60,20,0)');
  ctx.fillStyle = crease;
  ctx.fillRect(-102, -32, 204, 16);
  line(ctx, BRIM_EDGE, withAlpha(C.light, 0.95), 3);
  ctx.translate(0, -4.5);
  stitches(ctx, BRIM_EDGE, withAlpha(C.outline, 0.55), 1.2, [3.2, 2.8]);
  ctx.restore();
  line(ctx, SEAM, withAlpha(C.outline, 0.7), 1.8);
  softShadow(ctx, -88, 9, 11, 4, 0.14);
  softShadow(ctx, 88, 9, 11, 4, 0.14);

  // 6) Ojos de rana
  drawEye(ctx, -EYE.x, EYE.y - 1, pose);
  drawEye(ctx, EYE.x, EYE.y - 1, pose);
  sheen(ctx, `M${-EYE.x - 12} ${EYE.y - 10} C${-EYE.x - 9} ${EYE.y - 15} ${-EYE.x - 4} ${EYE.y - 17} ${-EYE.x + 1} ${EYE.y - 17}`, 2.4, 0.45);
  sheen(ctx, `M${EYE.x - 9} ${EYE.y - 13} C${EYE.x - 6} ${EYE.y - 16} ${EYE.x - 1} ${EYE.y - 17} ${EYE.x + 4} ${EYE.y - 17}`, 2.4, 0.45);
}

export const frogColors = C;
