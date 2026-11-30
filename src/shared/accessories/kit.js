// Herramientas de ilustración para los accesorios: las mismas técnicas que el gato
// (siluetas Bézier, contorno de unión, degradados suaves, sombras de contacto).
// Todo se crea dentro de las funciones de dibujo (Path2D sólo existe en el navegador).

import { mix, shade, withAlpha } from '../engine/color.js';

export { mix, shade, withAlpha };

/** Grosor del contorno en unidades de cabeza (≈ el del gato una vez escalado). */
export const LINE = 2.3;

export const path = (d) => new Path2D(d);

/** Curva suave cerrada que pasa por los puntos (Catmull-Rom → Bézier cúbica). */
export function smooth(points, closed = true) {
  const p = new Path2D();
  const n = points.length;
  const at = (i) => points[closed ? (i + n) % n : Math.max(0, Math.min(n - 1, i))];
  p.moveTo(points[0][0], points[0][1]);
  const last = closed ? n : n - 1;
  for (let i = 0; i < last; i++) {
    const p0 = at(i - 1);
    const p1 = at(i);
    const p2 = at(i + 1);
    const p3 = at(i + 2);
    p.bezierCurveTo(
      p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6,
      p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6,
      p2[0], p2[1],
    );
  }
  if (closed) p.closePath();
  return p;
}

/**
 * Dibuja varias piezas con un único contorno exterior: primero se trazan todos los bordes
 * y luego se rellenan encima (las uniones internas quedan limpias, sin costuras).
 * parts: [{ path, fill }]  (fill: color o degradado)
 */
export function union(ctx, parts, outline, width = LINE) {
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineWidth = width * 2;
  ctx.strokeStyle = outline;
  for (const part of parts) ctx.stroke(part.path);
  for (const part of parts) {
    ctx.fillStyle = part.fill;
    ctx.fill(part.path);
  }
  ctx.restore();
}

/** Degradado vertical "de tela": algo más claro arriba y más oscuro abajo. */
export function vgrad(ctx, y0, y1, base, light = 0.14, dark = 0.16) {
  const g = ctx.createLinearGradient(0, y0, 0, y1);
  g.addColorStop(0, mix(base, '#ffffff', light));
  g.addColorStop(0.55, base);
  g.addColorStop(1, shade(base, dark));
  return g;
}

/** Degradado horizontal para volúmenes cilíndricos/cónicos (luz a la izquierda). */
export function hgrad(ctx, x0, x1, base, light = 0.2, dark = 0.22) {
  const g = ctx.createLinearGradient(x0, 0, x1, 0);
  g.addColorStop(0, shade(base, dark * 0.6));
  g.addColorStop(0.3, mix(base, '#ffffff', light));
  g.addColorStop(0.65, base);
  g.addColorStop(1, shade(base, dark));
  return g;
}

/** Degradado radial para volúmenes redondeados (luz arriba a la izquierda). */
export function rgrad(ctx, cx, cy, r, base, light = 0.25, dark = 0.2) {
  const g = ctx.createRadialGradient(cx - r * 0.35, cy - r * 0.4, r * 0.1, cx, cy, r * 1.15);
  g.addColorStop(0, mix(base, '#ffffff', light));
  g.addColorStop(0.6, base);
  g.addColorStop(1, shade(base, dark));
  return g;
}

/** Sombra suave difusa (elipse con degradado radial). */
export function softShadow(ctx, x, y, rx, ry, alpha, color = '20,16,12') {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(1, ry / rx);
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
  g.addColorStop(0, `rgba(${color},${alpha})`);
  g.addColorStop(0.55, `rgba(${color},${alpha * 0.5})`);
  g.addColorStop(1, `rgba(${color},0)`);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, 0, rx, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/** Sombra de contacto sobre la cabeza (recortada a su silueta): el accesorio "apoya". */
export function headShadow(ctx, A, x, y, rx, ry, alpha = 0.22) {
  ctx.save();
  if (A.headPath) ctx.clip(A.headPath);
  softShadow(ctx, x, y, rx, ry, alpha);
  ctx.restore();
}

/** Brillo suave (trazo claro con extremos redondeados), recortado a una forma si se indica. */
export function sheen(ctx, d, width, alpha = 0.5, clip = null) {
  ctx.save();
  if (clip) ctx.clip(clip);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = `rgba(255,255,255,${alpha})`;
  ctx.lineWidth = width;
  ctx.stroke(typeof d === 'string' ? new Path2D(d) : d);
  ctx.restore();
}

/** Pespunte (costura discontinua). */
export function stitches(ctx, d, color, width = 1.2, dash = [3, 2.6]) {
  ctx.save();
  ctx.setLineDash(dash);
  ctx.lineCap = 'round';
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.stroke(typeof d === 'string' ? new Path2D(d) : d);
  ctx.restore();
}

/** Trazo fino (pliegues, costuras, detalles). */
export function line(ctx, d, color, width = 1.4) {
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.stroke(typeof d === 'string' ? new Path2D(d) : d);
  ctx.restore();
}

/** Pompón esponjoso: contorno con pequeñas ondulaciones de lana. */
export function fluffyBall(cx, cy, r, bumps = 14) {
  const pts = [];
  for (let i = 0; i < bumps * 2; i++) {
    const a = (i / (bumps * 2)) * Math.PI * 2;
    const rr = r * (i % 2 ? 0.9 : 1.04);
    pts.push([cx + Math.cos(a) * rr, cy + Math.sin(a) * rr]);
  }
  return smooth(pts);
}

/** Estrella de puntas redondeadas. */
export function softStar(cx, cy, r, inner = 0.48, rot = -Math.PI / 2) {
  const p = new Path2D();
  const pts = [];
  for (let i = 0; i < 10; i++) {
    const a = rot + (i * Math.PI) / 5;
    const rr = i % 2 ? r * inner : r;
    pts.push([cx + Math.cos(a) * rr, cy + Math.sin(a) * rr]);
  }
  // Puntas suavizadas con curvas cuadráticas que pasan cerca de cada vértice
  const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const start = mid(pts[9], pts[0]);
  p.moveTo(start[0], start[1]);
  for (let i = 0; i < 10; i++) {
    const m = mid(pts[i], pts[(i + 1) % 10]);
    p.quadraticCurveTo(pts[i][0], pts[i][1], m[0], m[1]);
  }
  p.closePath();
  return p;
}

/** Corazón con curvas Bézier. */
export function heart(cx, cy, s) {
  return new Path2D(
    `M${cx} ${cy + s * 0.62} C${cx - s * 0.2} ${cy + s * 0.45} ${cx - s} ${cy - s * 0.02} ${cx - s * 0.92} ${cy - s * 0.42} `
    + `C${cx - s * 0.84} ${cy - s * 0.86} ${cx - s * 0.22} ${cy - s * 0.92} ${cx} ${cy - s * 0.46} `
    + `C${cx + s * 0.22} ${cy - s * 0.92} ${cx + s * 0.84} ${cy - s * 0.86} ${cx + s * 0.92} ${cy - s * 0.42} `
    + `C${cx + s} ${cy - s * 0.02} ${cx + s * 0.2} ${cy + s * 0.45} ${cx} ${cy + s * 0.62} Z`,
  );
}

/** Rubor suave (degradado radial que se desvanece). */
export function blush(ctx, x, y, rx, ry, color = '255,120,150', alpha = 0.7) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(1, ry / rx);
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
  g.addColorStop(0, `rgba(${color},${alpha})`);
  g.addColorStop(0.6, `rgba(${color},${alpha * 0.55})`);
  g.addColorStop(1, `rgba(${color},0)`);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, 0, rx, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}
