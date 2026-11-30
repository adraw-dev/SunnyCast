// Utilidades de color sin dependencias. Trabajan con '#rrggbb' o '#rgb'.

function parseHex(hex) {
  let h = String(hex).trim().replace('#', '');
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  if (!/^[0-9a-fA-F]{6}$/.test(h)) return null;
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}

function toHex([r, g, b]) {
  const c = (v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
  return `#${c(r)}${c(g)}${c(b)}`;
}

/** Mezcla `hex` con `target` en proporción `t` (0..1). Si `hex` no es hexadecimal lo devuelve tal cual. */
export function mix(hex, target, t) {
  const a = parseHex(hex);
  const b = parseHex(target);
  if (!a || !b) return hex;
  return toHex(a.map((v, i) => v + (b[i] - v) * t));
}

/** Oscurece (t > 0) o aclara (t < 0). */
export function shade(hex, t) {
  return t >= 0 ? mix(hex, '#000000', t) : mix(hex, '#ffffff', -t);
}

export function withAlpha(hex, alpha) {
  const a = parseHex(hex);
  if (!a) return hex;
  return `rgba(${a[0]},${a[1]},${a[2]},${alpha})`;
}

/** HSL (h 0..360, s y l 0..100) → '#rrggbb'. */
export function hsl(h, s, l) {
  const hh = (((h % 360) + 360) % 360) / 360;
  const ss = s / 100;
  const ll = l / 100;
  const q = ll < 0.5 ? ll * (1 + ss) : ll + ss - ll * ss;
  const p = 2 * ll - q;
  const ch = (t) => {
    let x = t;
    if (x < 0) x += 1;
    if (x > 1) x -= 1;
    if (x < 1 / 6) return p + (q - p) * 6 * x;
    if (x < 1 / 2) return q;
    if (x < 2 / 3) return p + (q - p) * (2 / 3 - x) * 6;
    return p;
  };
  return toHex([ch(hh + 1 / 3) * 255, ch(hh) * 255, ch(hh - 1 / 3) * 255]);
}

export function isHexColor(value) {
  return typeof value === 'string' && parseHex(value) !== null;
}
