// Catálogo de accesorios. Son capas independientes que se pintan sobre el gato sin
// modificarlo. Hay una ranura por zona: sólo un accesorio activo por ranura, pero las
// ranuras se combinan entre sí (sombrero + gafas + collar...).
//
// Todos se dibujan con la misma técnica que el gato (ver kit.js): siluetas Bézier,
// contorno de unión, degradados suaves de tela/metal, pespuntes, brillos y una sombra
// de contacto sobre la cabeza para que no parezcan flotar.
//
// Cada accesorio:
//   id        único
//   name      nombre visible
//   slot      'head' | 'ears' | 'face' | 'neck'
//   layer     'front' (por defecto) o 'back' (detrás de la cabeza)
//   hidesEars true si tapa las orejas del gato (p. ej. la ranita)
//   draw(ctx, anchors, pose, cat)   dibujo vectorial en el espacio de la cabeza
//   — o bien, sin código —
//   image, anchor, width, height?, offset?: [x, y], rotation? (grados)
//
// Espacio de la cabeza: origen en el centro de la cabeza (±74 de ancho), y = -60 es la
// coronilla. Anclajes en src/shared/engine/geometry.js; anchors.headPath es la silueta
// de la cabeza (para recortar sombras). Ver docs/PERSONALIZAR.md.

import {
  LINE, path, smooth, mix, shade, withAlpha, union, vgrad, hgrad, rgrad, softShadow, headShadow,
  sheen, stitches, line, fluffyBall, softStar, heart,
} from './kit.js';
import { drawFrogHat } from './frogHat.js';

export const SLOTS = [
  { id: 'head', name: 'Sombrero' },
  { id: 'ears', name: 'Orejas' },
  { id: 'face', name: 'Cara' },
  { id: 'neck', name: 'Cuello' },
];

// ------------------------------------------------------------------ sombreros clásicos

function topHat(ctx, A) {
  headShadow(ctx, A, -6, -50, 46, 10, 0.26);
  ctx.translate(-6, -52);
  ctx.rotate(-0.12);
  const base = '#2b2a34';
  const out = '#0f0e14';
  const brim = path('M-50 -5 C-47 -12 -30 -13 0 -13 C30 -13 47 -12 50 -5 C52 3 34 10 0 10 C-34 10 -52 3 -50 -5 Z');
  const crown = path('M-26 -4 C-27 -24 -29 -44 -31 -60 C-28 -65 -14 -66 0 -66 C14 -66 28 -65 31 -60 C29 -44 27 -24 26 -4 C14 -1 -14 -1 -26 -4 Z');
  union(ctx, [
    { path: brim, fill: vgrad(ctx, -13, 10, base, 0.12, 0.25) },
    { path: crown, fill: hgrad(ctx, -31, 31, base, 0.2, 0.25) },
  ], out);
  const top = path('M-30.5 -60 C-25 -56 25 -56 30.5 -60 C25 -64 -25 -64 -30.5 -60 Z');
  ctx.fillStyle = mix(base, '#ffffff', 0.14);
  ctx.fill(top);
  // Cinta de raso con lacito
  const band = path('M-27 -18 C-14 -15 14 -15 27 -18 L26.4 -7 C14 -4 -14 -4 -26.4 -7 Z');
  ctx.fillStyle = vgrad(ctx, -18, -5, '#c8324a', 0.18, 0.2);
  ctx.fill(band);
  line(ctx, 'M-26.6 -16.5 C-14 -13.5 14 -13.5 26.6 -16.5', 'rgba(255,255,255,0.3)', 1);
  const bow = path('M17 -12 C13 -18 7 -18 7 -12 C7 -6 13 -6 17 -12 C21 -18 27 -18 27 -12 C27 -6 21 -6 17 -12 Z');
  ctx.fillStyle = shade('#c8324a', 0.1);
  ctx.fill(bow);
  line(ctx, bow, shade('#c8324a', 0.5), 1.1);
  sheen(ctx, 'M-19 -56 C-20 -42 -20 -30 -19 -21', 4.5, 0.2, crown);
  line(ctx, 'M-42 4 C-22 9 22 9 42 4', 'rgba(255,255,255,0.16)', 2);
}

function bowler(ctx, A) {
  headShadow(ctx, A, 4, -50, 46, 10, 0.26);
  ctx.translate(4, -52);
  ctx.rotate(0.08);
  const base = '#7a5236';
  const out = '#3a2416';
  const brim = path('M-47 2 C-48 -6 -38 -8 -31 -5 C-18 -1 18 -1 31 -5 C38 -8 48 -6 47 2 C45 9 26 11 0 11 C-26 11 -45 9 -47 2 Z');
  const dome = path('M-32 -1 C-35 -26 -22 -45 0 -45 C22 -45 35 -26 32 -1 C18 2 -18 2 -32 -1 Z');
  union(ctx, [
    { path: brim, fill: vgrad(ctx, -8, 11, base, 0.1, 0.24) },
    { path: dome, fill: rgrad(ctx, -6, -26, 38, base, 0.24, 0.24) },
  ], out);
  const band = path('M-32.6 -11 C-18 -7 18 -7 32.6 -11 L32.2 -2 C18 2 -18 2 -32.2 -2 Z');
  ctx.fillStyle = vgrad(ctx, -11, 0, '#3b2618', 0.15, 0.1);
  ctx.fill(band);
  sheen(ctx, 'M-21 -33 C-15 -40 -6 -42 3 -42', 4, 0.28, dome);
  line(ctx, 'M-44 1 C-40 -4 -34 -4 -31 -2', 'rgba(255,255,255,0.22)', 1.6);
  line(ctx, 'M44 1 C40 -4 34 -4 31 -2', 'rgba(255,255,255,0.22)', 1.6);
}

// ------------------------------------------------------------------ gorros de lana

function makeBeanie(main, cuffColor, pom) {
  return (ctx, A) => {
    headShadow(ctx, A, 0, -18, 70, 12, 0.28);
    const out = shade(main, 0.5);
    const dome = path('M-55 -24 C-60 -60 -32 -83 0 -84 C32 -83 60 -60 55 -24 Z');
    const cuff = path('M-60 -36 C-30 -46 30 -46 60 -36 C62 -30 62 -22 60 -16 C30 -26 -30 -26 -60 -16 C-62 -22 -62 -30 -60 -36 Z');
    const ball = fluffyBall(0, -86, 13, 13);
    union(ctx, [
      { path: dome, fill: rgrad(ctx, -12, -64, 64, main, 0.2, 0.22) },
      { path: cuff, fill: vgrad(ctx, -46, -16, cuffColor, 0.14, 0.2) },
      { path: ball, fill: rgrad(ctx, 0, -86, 14, pom, 0.25, 0.2) },
    ], out);
    // Punto de la lana: filas de "uves" en la copa
    ctx.save();
    ctx.clip(dome);
    ctx.strokeStyle = withAlpha(shade(main, 0.35), 0.35);
    ctx.lineWidth = 1;
    for (let y = -78; y < -36; y += 6) {
      for (let x = -60; x <= 60; x += 6) {
        const yy = y + (x / 60) ** 2 * 6;
        ctx.beginPath();
        ctx.moveTo(x - 2.4, yy - 2);
        ctx.lineTo(x, yy + 1.6);
        ctx.lineTo(x + 2.4, yy - 2);
        ctx.stroke();
      }
    }
    sheen(ctx, 'M-38 -60 C-30 -72 -18 -78 -4 -80', 5, 0.25);
    ctx.restore();
    // Elástico del puño: canalé vertical que sigue la curva
    ctx.save();
    ctx.clip(cuff);
    for (let x = -62; x <= 62; x += 5) {
      const k = (x / 60) ** 2;
      const y0 = -44 + k * 8;
      const y1 = -24 + k * 8;
      line(ctx, `M${x} ${y0} C${x * 1.02} ${y0 + 6} ${x * 1.02} ${y1 - 6} ${x} ${y1}`, withAlpha(shade(cuffColor, 0.3), 0.4), 1.3);
    }
    ctx.restore();
    // Pompón: rizos de lana
    ctx.save();
    ctx.clip(ball);
    for (const [x, y] of [[-5, -90], [4, -92], [6, -83], [-6, -82], [0, -86]]) {
      line(ctx, `M${x - 3} ${y} q3 -3 6 0`, withAlpha(shade(pom, 0.25), 0.5), 1);
    }
    ctx.restore();
  };
}

// ------------------------------------------------------------------ gorrito de Navidad

/** Banda de pelo blanco: borde ondulado arriba y abajo, curvada como un aro alrededor de la cabeza. */
function furBand(x0, x1, yTop, yBot, bend, bump = 2.3) {
  const pts = [];
  const n = 22;
  const half = (x1 - x0) / 2;
  const mid = (x0 + x1) / 2;
  const curve = (x) => bend * ((x - mid) / half) ** 2;
  for (let i = 0; i <= n; i++) {
    const x = x0 + ((x1 - x0) * i) / n;
    pts.push([x, yTop + curve(x) - (i % 2 ? bump : 0)]);
  }
  pts.push([x1 + 3.5, (yTop + yBot) / 2 + bend]);
  for (let i = n; i >= 0; i--) {
    const x = x0 + ((x1 - x0) * i) / n;
    pts.push([x, yBot + curve(x) + (i % 2 ? bump : 0)]);
  }
  pts.push([x0 - 3.5, (yTop + yBot) / 2 + bend]);
  return smooth(pts);
}

/** Hoja de acebo: punta a punta con bordes festoneados. */
function hollyLeaf(ctx, x, y, angle, len, w) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  const l = len;
  const leaf = path(
    `M0 0 C${l * 0.12} ${-w * 0.9} ${l * 0.22} ${-w * 0.55} ${l * 0.33} ${-w * 1.05} `
    + `C${l * 0.45} ${-w * 0.6} ${l * 0.56} ${-w * 0.7} ${l * 0.66} ${-w * 1.02} `
    + `C${l * 0.74} ${-w * 0.55} ${l * 0.86} ${-w * 0.5} ${l} 0 `
    + `C${l * 0.86} ${w * 0.5} ${l * 0.74} ${w * 0.55} ${l * 0.66} ${w * 1.02} `
    + `C${l * 0.56} ${w * 0.7} ${l * 0.45} ${w * 0.6} ${l * 0.33} ${w * 1.05} `
    + `C${l * 0.22} ${w * 0.55} ${l * 0.12} ${w * 0.9} 0 0 Z`,
  );
  union(ctx, [{ path: leaf, fill: vgrad(ctx, -w, w, '#2f9a52', 0.22, 0.25) }], '#16502a', 1.3);
  line(ctx, `M${l * 0.08} 0 C${l * 0.4} ${-w * 0.12} ${l * 0.7} ${-w * 0.08} ${l * 0.92} 0`, 'rgba(10,60,28,0.55)', 0.9);
  ctx.restore();
}

/** Gorro de Navidad: copa de terciopelo rojo cuya punta cae a un lado, pelo blanco y acebo. */
function santaHat(ctx, A) {
  headShadow(ctx, A, 0, -18, 70, 12, 0.3);
  const red = '#d8313f';
  const out = shade(red, 0.55);
  const fur = '#fbfbfd';
  const furOut = '#9aa3b5';
  // Copa: cúpula sobre la cabeza; la punta cae hacia la derecha.
  const body = path(
    'M-56 -30 C-62 -62 -38 -88 -4 -92 C26 -95 54 -87 70 -69 '
    + 'C80 -58 86 -45 85 -31 C80 -39 72 -49 62 -55 C60 -47 58 -38 56 -30 Z',
  );
  union(ctx, [{ path: body, fill: rgrad(ctx, -16, -68, 74, red, 0.22, 0.28) }], out);
  ctx.save();
  ctx.clip(body);
  // Pliegue donde cae la punta y la sombra de su cara interior.
  softShadow(ctx, 62, -56, 20, 13, 0.32, '90,10,20');
  line(ctx, 'M44 -84 C54 -78 60 -68 62 -56', withAlpha(shade(red, 0.45), 0.55), 2);
  line(ctx, 'M-30 -40 C-26 -56 -20 -70 -12 -80', withAlpha(shade(red, 0.4), 0.28), 1.6);
  line(ctx, 'M8 -40 C12 -58 18 -72 26 -82', withAlpha(shade(red, 0.4), 0.22), 1.5);
  sheen(ctx, 'M-42 -56 C-34 -72 -20 -82 -4 -86', 6, 0.22);
  sheen(ctx, 'M54 -80 C64 -72 72 -60 76 -48', 2.4, 0.18);
  ctx.restore();
  // Pompón de la punta.
  const ball = fluffyBall(83, -25, 13.5, 13);
  union(ctx, [{ path: ball, fill: rgrad(ctx, 83, -25, 14, fur, 0.2, 0.16) }], furOut, 2);
  ctx.save();
  ctx.clip(ball);
  for (const [x, y] of [[78, -29], [86, -31], [89, -23], [79, -20], [84, -25]]) {
    line(ctx, `M${x - 3} ${y} q3 -3 6 0`, 'rgba(150,160,182,0.55)', 1);
  }
  ctx.restore();
  // Pelo blanco del borde: mullido, con rizos y algo más oscuro por abajo.
  const band = furBand(-60, 60, -46, -22, 8);
  union(ctx, [{ path: band, fill: vgrad(ctx, -50, -12, fur, 0.1, 0.17) }], furOut, 2);
  ctx.save();
  ctx.clip(band);
  for (const [row, dy] of [[0, -38], [1, -29]]) {
    for (let x = -56 + row * 4.5; x <= 56; x += 9) {
      const y = dy + 8 * (x / 60) ** 2;
      line(ctx, `M${x - 3.2} ${y} q3.2 -3.4 6.4 0`, 'rgba(150,160,182,0.5)', 1.05);
    }
  }
  sheen(ctx, 'M-48 -42 C-24 -48 12 -48 34 -45', 3.2, 0.5);
  ctx.restore();
  // Ramita de acebo con bayas.
  hollyLeaf(ctx, -36, -36, -2.6, 22, 7.5);
  hollyLeaf(ctx, -36, -36, -0.55, 21, 7);
  for (const [x, y] of [[-39, -38.5], [-33.5, -39.5], [-36.5, -33.5]]) {
    const berry = new Path2D();
    berry.arc(x, y, 3.6, 0, Math.PI * 2);
    union(ctx, [{ path: berry, fill: rgrad(ctx, x, y, 3.8, '#e0283a', 0.35, 0.25) }], '#7a1019', 1.1);
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath();
    ctx.arc(x - 1.2, y - 1.3, 0.95, 0, Math.PI * 2);
    ctx.fill();
  }
}

// ------------------------------------------------------------------ divertidos

function partyHat(ctx, A) {
  headShadow(ctx, A, 10, -52, 28, 7, 0.24);
  ctx.translate(14, -54);
  ctx.rotate(0.22);
  const base = '#ffd36b';
  const cone = path('M-23 3 C-16 -18 -7 -44 0 -66 C7 -44 16 -18 23 3 C12 8 -12 8 -23 3 Z');
  const ball = fluffyBall(0, -68, 9, 11);
  union(ctx, [
    { path: cone, fill: hgrad(ctx, -23, 23, base, 0.25, 0.22) },
    { path: ball, fill: rgrad(ctx, 0, -68, 10, '#a69bff', 0.3, 0.2) },
  ], shade(base, 0.5));
  ctx.save();
  ctx.clip(cone);
  for (let i = 0; i < 4; i++) {
    const y = -4 - i * 17;
    const stripeP = path(`M-30 ${y} C-10 ${y - 5} 10 ${y - 9} 30 ${y - 15} L30 ${y - 22} C10 ${y - 16} -10 ${y - 12} -30 ${y - 7} Z`);
    ctx.fillStyle = hgrad(ctx, -23, 23, '#ff7aa2', 0.2, 0.2);
    ctx.fill(stripeP);
  }
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  for (const [x, y, r] of [[-8, -20, 2.2], [8, -36, 2], [-2, -52, 1.6], [12, -10, 1.8], [-12, -4, 1.6]]) {
    ctx.fill(softStar(x, y, r * 1.6, 0.5));
  }
  sheen(ctx, 'M-9 -4 C-6 -24 -3 -42 -1 -56', 3, 0.3);
  ctx.restore();
  line(ctx, 'M-22 3 C-10 7 10 7 22 3', 'rgba(255,255,255,0.6)', 2.4);
}

function crown(ctx, A) {
  headShadow(ctx, A, 0, -52, 42, 8, 0.25);
  ctx.translate(0, -56);
  const gold = '#f5c445';
  const out = '#8a5a12';
  const body = path(
    'M-36 6 C-37 -6 -38 -18 -40 -29 C-34 -22 -28 -17 -23 -14 C-21 -22 -20 -30 -20 -36 '
    + 'C-14 -28 -9 -22 -5 -19 C-3 -27 -1 -35 0 -42 C1 -35 3 -27 5 -19 C9 -22 14 -28 20 -36 '
    + 'C20 -30 21 -22 23 -14 C28 -17 34 -22 40 -29 C38 -18 37 -6 36 6 C18 10 -18 10 -36 6 Z',
  );
  const pearls = [[-40, -30], [-20, -37], [0, -43], [20, -37], [40, -30]].map(([x, y]) => {
    const p = new Path2D();
    p.ellipse(x, y, 3.6, 3.4, 0, 0, Math.PI * 2);
    return { x, y, p };
  });
  union(ctx, [
    { path: body, fill: vgrad(ctx, -42, 8, gold, 0.35, 0.28) },
    ...pearls.map(({ x, y, p }) => ({ path: p, fill: rgrad(ctx, x, y, 4, '#fff6dc', 0.4, 0.18) })),
  ], out, 1.8);
  const band = path('M-36.6 -3 C-18 1 18 1 36.6 -3 L36 6 C18 10 -18 10 -36 6 Z');
  ctx.fillStyle = vgrad(ctx, -3, 8, shade(gold, 0.12), 0.2, 0.2);
  ctx.fill(band);
  for (const [x, c] of [[-22, '#3f8ef2'], [0, '#e8455d'], [22, '#3fce86']]) {
    const gem = path(`M${x - 5} 2 C${x - 5} -1 ${x - 3} -3 ${x} -3 C${x + 3} -3 ${x + 5} -1 ${x + 5} 2 C${x + 5} 5 ${x + 3} 7 ${x} 7 C${x - 3} 7 ${x - 5} 5 ${x - 5} 2 Z`);
    ctx.fillStyle = rgrad(ctx, x, 2, 6, c, 0.35, 0.3);
    ctx.fill(gem);
    line(ctx, gem, shade(c, 0.5), 1);
    line(ctx, `M${x - 2.4} 0 L${x - 0.6} -1.4`, 'rgba(255,255,255,0.85)', 1.2);
  }
  sheen(ctx, 'M-31 -2 C-32 -10 -33 -18 -35 -24', 2.6, 0.55, body);
  sheen(ctx, 'M-3 -14 C-2 -22 -1 -30 -0.5 -36', 2, 0.5, body);
}

function wizardHat(ctx, A) {
  headShadow(ctx, A, -4, -48, 54, 10, 0.26);
  ctx.translate(-4, -50);
  ctx.rotate(-0.1);
  const base = '#5b46c9';
  const out = '#241a66';
  const brim = smooth([[-57, 2], [-48, -8], [-24, -12], [0, -11], [24, -12], [48, -8], [57, 2], [44, 11], [18, 14], [-16, 13], [-44, 11]]);
  const cone = path('M-30 -2 C-24 -24 -16 -52 -8 -76 C-2 -94 14 -104 33 -98 C24 -95 15 -88 10 -76 C14 -54 22 -28 30 -2 C16 2 -16 2 -30 -2 Z');
  union(ctx, [
    { path: brim, fill: vgrad(ctx, -12, 14, base, 0.15, 0.25) },
    { path: cone, fill: hgrad(ctx, -30, 30, base, 0.22, 0.25) },
  ], out);
  const band = path('M-29.4 -13 C-14 -9 14 -9 29.4 -13 L30 -3 C14 1 -14 1 -30 -3 Z');
  ctx.fillStyle = vgrad(ctx, -13, -1, '#f2c14e', 0.25, 0.2);
  ctx.fill(band);
  const buckle = path('M-5 -12 C-5 -13 5 -13 5 -12 L5 -3 C5 -2 -5 -2 -5 -3 Z');
  line(ctx, buckle, '#8a6516', 1.6);
  ctx.save();
  ctx.clip(cone);
  for (const [x, y, r] of [[-10, -40, 6.5], [6, -62, 5], [14, -24, 4], [-2, -82, 3.4]]) {
    softShadow(ctx, x, y, r * 2.4, r * 2.4, 0.35, '255,230,120');
    ctx.fillStyle = rgrad(ctx, x, y, r, '#ffe27a', 0.4, 0.15);
    ctx.fill(softStar(x, y, r, 0.48));
  }
  sheen(ctx, 'M-17 -10 C-12 -32 -8 -52 -3 -72', 4, 0.22);
  ctx.restore();
}

function chefHat(ctx, A) {
  headShadow(ctx, A, 0, -46, 38, 8, 0.24);
  ctx.translate(0, -50);
  const out = '#8e98ad';
  const puff = smooth([
    [-30, -24], [-46, -32], [-51, -50], [-40, -67], [-22, -70], [-12, -87], [6, -91],
    [21, -81], [39, -75], [51, -58], [47, -38], [30, -24],
  ]);
  const band = path('M-31 -30 C-14 -26 14 -26 31 -30 L30 2 C14 6 -14 6 -30 2 Z');
  union(ctx, [
    { path: puff, fill: rgrad(ctx, -8, -60, 52, '#ffffff', 0.1, 0.12) },
    { path: band, fill: vgrad(ctx, -30, 4, '#f6f7fb', 0.1, 0.1) },
  ], out);
  ctx.save();
  ctx.clip(puff);
  for (const d of ['M-36 -36 C-30 -46 -22 -50 -14 -50', 'M-6 -58 C0 -66 8 -70 16 -70', 'M20 -40 C26 -48 34 -52 42 -52']) {
    line(ctx, d, 'rgba(120,135,160,0.35)', 1.6);
  }
  ctx.restore();
  ctx.save();
  ctx.clip(band);
  for (const x of [-20, -10, 0, 10, 20]) line(ctx, `M${x} -27 C${x - 1} -16 ${x - 1} -6 ${x} 3`, 'rgba(120,135,160,0.35)', 1.3);
  ctx.restore();
}

// ------------------------------------------------------------------ orejas

function makeBow(color) {
  return (ctx, A) => {
    const e = A.rightEar;
    ctx.translate(e.x + 10, e.y + 8);
    ctx.rotate(e.angle + 0.35);
    const out = shade(color, 0.5);
    const loopL = path('M-3 -1 C-10 -15 -27 -16 -27 -4 C-27 6 -14 9 -3 3 Z');
    const loopR = path('M3 -1 C10 -15 27 -16 27 -4 C27 6 14 9 3 3 Z');
    const tailL = path('M-2 3 C-6 10 -10 17 -14 24 L-8 22 L-4 27 C-1 19 1 10 1 4 Z');
    const tailR = path('M2 3 C5 10 8 16 10 23 L4 22 L2 27 C0 19 -1 10 -1 4 Z');
    const knot = path('M-5 -5 C-2 -7 2 -7 5 -5 C6 -1 6 3 5 6 C2 8 -2 8 -5 6 C-6 3 -6 -1 -5 -5 Z');
    union(ctx, [
      { path: tailL, fill: vgrad(ctx, 3, 27, shade(color, 0.08), 0.1, 0.2) },
      { path: tailR, fill: vgrad(ctx, 3, 27, shade(color, 0.08), 0.1, 0.2) },
      { path: loopL, fill: rgrad(ctx, -14, -5, 15, color, 0.3, 0.22) },
      { path: loopR, fill: rgrad(ctx, 14, -5, 15, color, 0.3, 0.22) },
      { path: knot, fill: vgrad(ctx, -6, 7, shade(color, 0.05), 0.2, 0.2) },
    ], out, 1.8);
    const fold = withAlpha(shade(color, 0.45), 0.55);
    line(ctx, 'M-6 0 C-12 -6 -18 -8 -22 -5', fold, 1.2);
    line(ctx, 'M-6 2 C-12 4 -18 4 -22 1', fold, 1.2);
    line(ctx, 'M6 0 C12 -6 18 -8 22 -5', fold, 1.2);
    line(ctx, 'M6 2 C12 4 18 4 22 1', fold, 1.2);
    sheen(ctx, 'M-22 -8 C-19 -12 -14 -12 -10 -9', 2, 0.5);
    sheen(ctx, 'M10 -9 C14 -12 19 -12 22 -8', 2, 0.5);
  };
}

function flower(ctx, A) {
  const e = A.rightEar;
  ctx.translate(e.x + 12, e.y + 10);
  ctx.rotate(e.angle);
  const pink = '#ffb3cf';
  const out = '#c95b86';
  const leaf = path('M0 2 C8 7 17 7 24 1 C17 -3 8 -3 0 2 Z');
  ctx.save();
  ctx.rotate(0.6);
  ctx.translate(4, 2);
  union(ctx, [{ path: leaf, fill: vgrad(ctx, -3, 7, '#7cc96a', 0.2, 0.2) }], '#3d7d35', 1.6);
  line(ctx, 'M2 2 C10 3 16 2 22 1', 'rgba(40,90,30,0.6)', 0.9);
  ctx.restore();
  const petal = path('M0 0 C-7 -4 -9 -12 -5 -17 C-2 -19 2 -19 5 -17 C9 -12 7 -4 0 0 Z');
  const draw = (stroke) => {
    for (let i = 0; i < 5; i++) {
      ctx.save();
      ctx.rotate((i * Math.PI * 2) / 5);
      if (stroke) {
        ctx.lineWidth = 3.6;
        ctx.strokeStyle = out;
        ctx.stroke(petal);
      } else {
        const g = ctx.createRadialGradient(0, -4, 1, 0, -10, 12);
        g.addColorStop(0, '#fff0f6');
        g.addColorStop(0.5, pink);
        g.addColorStop(1, shade(pink, 0.12));
        ctx.fillStyle = g;
        ctx.fill(petal);
        line(ctx, 'M0 -3 L0 -13', 'rgba(200,90,130,0.35)', 0.9);
      }
      ctx.restore();
    }
  };
  draw(true);
  draw(false);
  const center = fluffyBall(0, 0, 5.5, 9);
  union(ctx, [{ path: center, fill: rgrad(ctx, 0, 0, 6, '#ffd45c', 0.3, 0.2) }], '#b88812', 1.4);
  ctx.fillStyle = 'rgba(150,100,10,0.6)';
  for (const [x, y] of [[-1.5, -1], [1.8, 0.6], [0, 2]]) ctx.fillRect(x - 0.6, y - 0.6, 1.2, 1.2);
}

function bunnyEars(ctx, A) {
  const out = '#9fa6b6';
  const earL = path('M-9 4 C-15 -22 -16 -58 -8 -84 C-5 -92 5 -92 8 -84 C14 -58 13 -22 9 4 Z');
  const innerL = path('M-4 -6 C-8 -28 -8 -58 -3 -76 C-1 -80 1 -80 3 -76 C7 -58 7 -28 4 -6 Z');
  const earR = path('M-9 4 C-14 -22 -14 -48 -10 -62 C-8 -71 -2 -73 5 -71 C13 -69 21 -62 25 -54 C17 -58 11 -58 8 -55 C12 -36 12 -14 9 4 Z');
  const innerR = path('M-4 -6 C-8 -26 -8 -46 -5 -58 C-3 -64 2 -64 5 -61 C4 -44 6 -24 4 -6 Z');
  const band = path('M-63 -18 C-53 -51 -27 -65 0 -65 C27 -65 53 -51 63 -18 L56 -15 C48 -44 25 -57 0 -57 C-25 -57 -48 -44 -56 -15 Z');
  const ears = [
    { tx: -20, rot: -0.18, outer: earL, inner: innerL },
    { tx: 20, rot: 0.18, outer: earR, inner: innerR },
  ];
  headShadow(ctx, A, 0, -55, 60, 8, 0.2);
  ctx.lineJoin = 'round';
  for (const pass of ['stroke', 'fill']) {
    for (const ear of ears) {
      ctx.save();
      ctx.translate(ear.tx, -58);
      ctx.rotate(ear.rot);
      if (pass === 'stroke') {
        ctx.lineWidth = LINE * 2;
        ctx.strokeStyle = out;
        ctx.stroke(ear.outer);
      } else {
        ctx.fillStyle = vgrad(ctx, -90, 4, '#ffffff', 0, 0.1);
        ctx.fill(ear.outer);
        const g = ctx.createLinearGradient(0, -80, 0, -4);
        g.addColorStop(0, '#ffd0de');
        g.addColorStop(1, 'rgba(255,170,195,0.7)');
        ctx.fillStyle = g;
        ctx.fill(ear.inner);
      }
      ctx.restore();
    }
  }
  union(ctx, [{ path: band, fill: vgrad(ctx, -65, -15, '#ff8fb6', 0.2, 0.15) }], '#c34e7b', 1.8);
  sheen(ctx, 'M-48 -40 C-38 -53 -22 -60 -6 -61', 2, 0.5);
}

function devilHorns(ctx, A) {
  for (const s of [-1, 1]) {
    ctx.save();
    ctx.scale(s, 1);
    headShadow(ctx, A, 20, -54, 12, 4, 0.22);
    const horn = path('M10 -53 C7 -66 13 -81 30 -90 C26 -79 26 -67 33 -55 C25 -50 17 -50 10 -53 Z');
    union(ctx, [{ path: horn, fill: hgrad(ctx, 8, 33, '#e5484d', 0.28, 0.3) }], '#7d1a1e', 1.9);
    ctx.save();
    ctx.clip(horn);
    for (const y of [-58, -66, -74]) line(ctx, `M8 ${y} C16 ${y - 3} 24 ${y - 3} 34 ${y + 1}`, 'rgba(120,20,25,0.4)', 1.2);
    ctx.restore();
    sheen(ctx, 'M15 -56 C14 -66 18 -76 25 -83', 2, 0.5);
    ctx.restore();
  }
}

// ------------------------------------------------------------------ cara

function ring(cx, cy, r, w) {
  const p = new Path2D();
  p.ellipse(cx, cy, r + w / 2, r + w / 2, 0, 0, Math.PI * 2);
  p.ellipse(cx, cy, r - w / 2, r - w / 2, 0, 0, Math.PI * 2);
  return p;
}

function roundGlasses(ctx, A) {
  const { leftEye: l, rightEye: r } = A;
  const R = 19.5;
  const gold = '#d6a93c';
  const dark = '#7f5a14';
  for (const e of [l, r]) {
    const lens = new Path2D();
    lens.ellipse(e.x, e.y, R, R, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(205,232,255,0.16)';
    ctx.fill(lens);
    ctx.save();
    ctx.clip(lens);
    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    ctx.fill(path(`M${e.x - 16} ${e.y + 2} L${e.x + 2} ${e.y - 18} L${e.x + 9} ${e.y - 18} L${e.x - 10} ${e.y + 4} Z`));
    ctx.restore();
  }
  const temples = `M${l.x - R} ${l.y - 2} C-66 -6 -72 -8 -76 -8 M${r.x + R} ${r.y - 2} C66 -6 72 -8 76 -8`;
  const bridge = `M${l.x + R - 1} ${l.y - 3} C-6 -9 6 -9 ${r.x - R + 1} ${r.y - 3}`;
  line(ctx, temples, dark, 4.2);
  line(ctx, bridge, dark, 4.6);
  line(ctx, temples, gold, 2.4);
  line(ctx, bridge, gold, 2.8);
  for (const e of [l, r]) {
    const frame = ring(e.x, e.y, R, 3);
    ctx.lineWidth = 1.2;
    ctx.strokeStyle = dark;
    ctx.stroke(frame);
    ctx.fillStyle = rgrad(ctx, e.x, e.y, R + 2, gold, 0.4, 0.25);
    ctx.fill(frame, 'evenodd');
    sheen(ctx, `M${e.x - 13} ${e.y - 13} A18.5 18.5 0 0 1 ${e.x + 2} ${e.y - 19}`, 1.2, 0.85);
  }
}

function sunglasses(ctx, A) {
  const { leftEye: l, rightEye: r } = A;
  const lensAt = (x, y) => path(
    `M${x - 21} ${y - 11} C${x - 12} ${y - 15} ${x + 12} ${y - 15} ${x + 21} ${y - 11} `
    + `C${x + 23} ${y - 1} ${x + 17} ${y + 12} ${x + 4} ${y + 13} C${x - 7} ${y + 14} ${x - 19} ${y + 9} ${x - 21} ${y - 1} Z`,
  );
  const frameColor = '#1c1b22';
  line(ctx, `M${l.x - 21} ${l.y - 9} C-66 -10 -72 -11 -76 -11 M${r.x + 21} ${r.y - 9} C66 -10 72 -11 76 -11`, frameColor, 3.4);
  line(ctx, `M${l.x + 19} ${l.y - 9} C-6 -14 6 -14 ${r.x - 19} ${r.y - 9}`, frameColor, 3.6);
  for (const e of [l, r]) {
    const lens = lensAt(e.x, e.y);
    const g = ctx.createLinearGradient(0, e.y - 14, 0, e.y + 13);
    g.addColorStop(0, '#151520');
    g.addColorStop(0.6, '#2b2440');
    g.addColorStop(1, '#4a3a6e');
    union(ctx, [{ path: lens, fill: g }], frameColor, 1.8);
    ctx.save();
    ctx.clip(lens);
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    ctx.fill(path(`M${e.x - 18} ${e.y + 6} L${e.x - 4} ${e.y - 14} L${e.x + 3} ${e.y - 14} L${e.x - 11} ${e.y + 8} Z`));
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.fill(path(`M${e.x - 1} ${e.y + 10} L${e.x + 12} ${e.y - 10} L${e.x + 15} ${e.y - 9} L${e.x + 2} ${e.y + 11} Z`));
    ctx.restore();
    line(ctx, `M${e.x - 20} ${e.y - 11} C${e.x - 12} ${e.y - 14.5} ${e.x + 12} ${e.y - 14.5} ${e.x + 20} ${e.y - 11}`, frameColor, 3.2);
  }
}

function heartGlasses(ctx, A) {
  const out = '#a81f52';
  line(ctx, `M${A.leftEye.x - 20} ${A.leftEye.y - 4} C-66 -6 -72 -8 -76 -8 M${A.rightEye.x + 20} ${A.rightEye.y - 4} C66 -6 72 -8 76 -8`, out, 2.6);
  line(ctx, 'M-10 -4 C-4 -9 4 -9 10 -4', out, 3);
  for (const e of [A.leftEye, A.rightEye]) {
    const h = heart(e.x, e.y + 1, 22);
    const g = ctx.createLinearGradient(0, e.y - 20, 0, e.y + 16);
    g.addColorStop(0, 'rgba(255,140,180,0.82)');
    g.addColorStop(1, 'rgba(220,40,100,0.82)');
    union(ctx, [{ path: h, fill: g }], out, 2);
    sheen(ctx, `M${e.x - 14} ${e.y - 8} C${e.x - 13} ${e.y - 13} ${e.x - 9} ${e.y - 16} ${e.x - 5} ${e.y - 15}`, 2.4, 0.75);
  }
}

// ------------------------------------------------------------------ cuello

function bellCollar(ctx, A, pose) {
  const n = A.neck.y;
  const band = path(`M-46 ${n - 8} C-24 ${n + 6} 24 ${n + 6} 46 ${n - 8} L44 ${n + 3} C24 ${n + 17} -24 ${n + 17} -44 ${n + 3} Z`);
  union(ctx, [{ path: band, fill: vgrad(ctx, n - 6, n + 16, '#d9434c', 0.16, 0.2) }], '#7a1a22', 1.8);
  stitches(ctx, `M-42 ${n - 2.5} C-22 ${n + 10} 22 ${n + 10} 42 ${n - 2.5}`, 'rgba(255,220,210,0.65)', 1, [2.4, 2.2]);
  const swing = Math.sin(pose.t * 2.2) * 0.12;
  ctx.translate(0, n + 10);
  ctx.rotate(swing);
  const loop = new Path2D();
  loop.ellipse(0, 2, 3.4, 3, 0, 0, Math.PI * 2);
  line(ctx, loop, '#a8780f', 1.6);
  const bell = path('M-9.5 12 C-9.5 4 -5.5 1 0 1 C5.5 1 9.5 4 9.5 12 C9.5 18 6 21.5 0 21.5 C-6 21.5 -9.5 18 -9.5 12 Z');
  union(ctx, [{ path: bell, fill: rgrad(ctx, 0, 11, 11, '#ffd24a', 0.4, 0.25) }], '#8c630a', 1.6);
  line(ctx, 'M-8.6 14 C-4 16.5 4 16.5 8.6 14', '#8c630a', 1.4);
  ctx.fillStyle = '#5c3f06';
  ctx.beginPath();
  ctx.ellipse(0, 17.6, 1.8, 1.4, 0, 0, Math.PI * 2);
  ctx.fill();
  sheen(ctx, 'M-5 5.5 C-6.5 7.5 -7 9.5 -7 11.5', 1.8, 0.7);
}

function bowTie(ctx, A) {
  ctx.translate(0, A.neck.y + 12);
  const base = '#3d7be0';
  const out = '#1a3d7c';
  const wingL = path('M-4 -3 C-12 -12 -24 -14 -27 -6 C-29 0 -28 8 -24 12 C-18 14 -10 8 -4 4 Z');
  const wingR = path('M4 -3 C12 -12 24 -14 27 -6 C29 0 28 8 24 12 C18 14 10 8 4 4 Z');
  const knot = path('M-5.5 -5 C-2 -7 2 -7 5.5 -5 C6.5 -1 6.5 3 5.5 6 C2 8 -2 8 -5.5 6 C-6.5 3 -6.5 -1 -5.5 -5 Z');
  union(ctx, [
    { path: wingL, fill: rgrad(ctx, -16, -2, 16, base, 0.28, 0.22) },
    { path: wingR, fill: rgrad(ctx, 16, -2, 16, base, 0.28, 0.22) },
    { path: knot, fill: vgrad(ctx, -6, 7, shade(base, 0.1), 0.2, 0.2) },
  ], out, 1.8);
  const fold = withAlpha(out, 0.5);
  for (const s of [-1, 1]) {
    line(ctx, `M${s * 6} -1 C${s * 12} -5 ${s * 18} -6 ${s * 23} -4`, fold, 1.1);
    line(ctx, `M${s * 6} 2 C${s * 12} 5 ${s * 18} 7 ${s * 22} 8`, fold, 1.1);
  }
  sheen(ctx, 'M-23 -6 C-20 -10 -15 -11 -10 -9', 1.8, 0.45);
}

function scarf(ctx, A) {
  const n = A.neck.y;
  const red = '#e5505f';
  const out = '#8f1f2c';
  const cream = '#fff1e6';
  const wrap = path(`M-54 ${n - 14} C-28 ${n + 2} 28 ${n + 2} 54 ${n - 14} C57 ${n - 6} 56 ${n + 2} 52 ${n + 6} C28 ${n + 22} -28 ${n + 22} -52 ${n + 6} C-56 ${n + 2} -57 ${n - 6} -54 ${n - 14} Z`);
  const tail = path(`M16 ${n + 8} C22 ${n + 20} 29 ${n + 36} 34 ${n + 50} L48 ${n + 45} C44 ${n + 30} 38 ${n + 16} 34 ${n + 6} Z`);
  const knot = smooth([[16, n + 2], [26, n - 2], [36, n + 3], [36, n + 13], [26, n + 17], [16, n + 12]]);
  union(ctx, [
    { path: tail, fill: hgrad(ctx, 16, 48, red, 0.2, 0.22) },
    { path: wrap, fill: vgrad(ctx, n - 12, n + 20, red, 0.18, 0.22) },
    { path: knot, fill: rgrad(ctx, 26, n + 7, 12, red, 0.25, 0.2) },
  ], out, 1.9);
  // Rayas de punto
  ctx.save();
  ctx.clip(wrap);
  for (const x of [-40, -12, 16, 44]) {
    ctx.fillStyle = withAlpha(cream, 0.92);
    ctx.fill(path(`M${x - 4} ${n - 14} C${x - 3} ${n} ${x - 2} ${n + 10} ${x - 1} ${n + 24} L${x + 6} ${n + 24} C${x + 5} ${n + 10} ${x + 4} ${n} ${x + 3} ${n - 14} Z`));
  }
  ctx.restore();
  ctx.save();
  ctx.clip(tail);
  for (const y of [n + 20, n + 32]) {
    ctx.fillStyle = withAlpha(cream, 0.92);
    ctx.fill(path(`M10 ${y} L60 ${y - 6} L60 ${y} L10 ${y + 6} Z`));
  }
  ctx.restore();
  // Flecos
  for (let i = 0; i < 5; i++) {
    const x0 = 35 + i * 3;
    const y0 = n + 49 - i * 1.2;
    line(ctx, `M${x0} ${y0} C${x0 + 0.5} ${y0 + 3} ${x0 - 0.5} ${y0 + 5} ${x0} ${y0 + 7}`, out, 1.4);
  }
  // Sombra de la cabeza sobre la bufanda
  ctx.save();
  ctx.clip(wrap);
  softShadow(ctx, 0, n - 10, 50, 8, 0.25);
  ctx.restore();
}

// ------------------------------------------------------------------ catálogo

export const ACCESSORIES = [
  // Sombreros clásicos
  { id: 'sombrero-copa', name: 'Sombrero de copa', slot: 'head', draw: topHat },
  { id: 'bombin', name: 'Bombín', slot: 'head', draw: bowler },
  // Gorros de lana de colores
  { id: 'gorro-rojo', name: 'Gorro rojo', slot: 'head', draw: makeBeanie('#e5484d', '#c9363d', '#fff6f2') },
  { id: 'gorro-azul', name: 'Gorro azul', slot: 'head', draw: makeBeanie('#3f83e8', '#2f6ccc', '#f4f8ff') },
  { id: 'gorro-amarillo', name: 'Gorro amarillo', slot: 'head', draw: makeBeanie('#f6c445', '#e0a826', '#fffaea') },
  { id: 'gorro-rosa', name: 'Gorro rosa', slot: 'head', draw: makeBeanie('#ff8fb6', '#ef739f', '#ffffff') },
  // Navidad
  { id: 'gorro-navidad', name: 'Gorrito de Navidad', slot: 'head', draw: santaHat },
  // Divertidos
  { id: 'ranita', name: 'Gorrito de ranita', slot: 'head', hidesEars: true, draw: drawFrogHat },
  { id: 'fiesta', name: 'Gorro de fiesta', slot: 'head', draw: partyHat },
  { id: 'corona', name: 'Corona', slot: 'head', draw: crown },
  { id: 'mago', name: 'Sombrero de mago', slot: 'head', draw: wizardHat },
  { id: 'chef', name: 'Gorro de chef', slot: 'head', draw: chefHat },
  // Orejas y decoración
  { id: 'lazo-rosa', name: 'Lazo rosa', slot: 'ears', draw: makeBow('#ff8fb6') },
  { id: 'lazo-rojo', name: 'Lazo rojo', slot: 'ears', draw: makeBow('#e5484d') },
  { id: 'flor', name: 'Flor', slot: 'ears', draw: flower },
  { id: 'orejas-conejo', name: 'Diadema de conejo', slot: 'ears', draw: bunnyEars },
  { id: 'cuernitos', name: 'Cuernitos', slot: 'ears', draw: devilHorns },
  // Ejemplo de accesorio basado en imagen (sin código): ver assets/accessories/estrella.svg
  {
    id: 'estrella', name: 'Pinza de estrella', slot: 'ears',
    image: 'assets/accessories/estrella.svg', anchor: 'rightEar', width: 36, offset: [8, 12], rotation: 12,
  },
  // Cara
  { id: 'gafas-redondas', name: 'Gafas redondas', slot: 'face', draw: roundGlasses },
  { id: 'gafas-sol', name: 'Gafas de sol', slot: 'face', draw: sunglasses },
  { id: 'gafas-corazon', name: 'Gafas de corazón', slot: 'face', draw: heartGlasses },
  // Cuello (detrás de la barbilla)
  { id: 'collar-cascabel', name: 'Collar con cascabel', slot: 'neck', layer: 'back', draw: bellCollar },
  { id: 'pajarita', name: 'Pajarita', slot: 'neck', layer: 'back', draw: bowTie },
  { id: 'bufanda', name: 'Bufanda', slot: 'neck', layer: 'back', draw: scarf },
];

export function getAccessory(id) {
  return ACCESSORIES.find((a) => a.id === id) || null;
}

/** Convierte { head: 'ranita', face: null, ... } en la lista de accesorios válidos. */
export function resolveAccessories(selection = {}) {
  const out = [];
  for (const slot of SLOTS) {
    const acc = getAccessory(selection[slot.id]);
    if (acc && acc.slot === slot.id) out.push(acc);
  }
  return out;
}
