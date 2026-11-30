// Galería de capturas: dibuja cada gato, cada accesorio y varios estados de animación
// en lienzos transparentes. Sirve para revisar el arte a simple vista y, desde
// `npm run snapshot`, para exportar PNG y comprobar la transparencia automáticamente.

import { createPetView } from '../../shared/engine/petView.js';
import { restPose, Animator } from '../../shared/engine/animator.js';
import { drawScene } from '../../shared/engine/renderer.js';
import { CATS, getCat } from '../../shared/cats/index.js';
import { ACCESSORIES } from '../../shared/accessories/index.js';

const root = document.getElementById('root');
const items = [];

function section(title) {
  const h = document.createElement('h2');
  h.textContent = title;
  const grid = document.createElement('div');
  grid.className = 'grid';
  root.append(h, grid);
  return grid;
}

function add(grid, name, config, pose, crop = null) {
  const fig = document.createElement('figure');
  const canvas = document.createElement('canvas');
  const cap = document.createElement('figcaption');
  cap.textContent = name;
  fig.append(canvas, cap);
  grid.append(fig);
  if (crop) canvas.classList.add('crop');
  items.push({ name, canvas, config, pose, crop });
}

const MAIN = CATS[0].id; // gato principal (el primero del catálogo)
const base = { showKeyboard: true, accessories: {}, style: 'cuerpo' };
const chibi = { ...base, style: 'chibi' };

/** Genera una pose real alimentando el animador con eventos (como en la app). */
function sim(catId, script, cfg = {}) {
  const anim = new Animator(getCat(catId), { sleepAfterSeconds: 0, ...cfg }, seeded(7));
  let pose = anim.update(1 / 60);
  for (const step of script) {
    if (step.ev) anim.handle(step.ev);
    const frames = Math.round((step.wait || 0) * 60);
    for (let i = 0; i < frames; i++) pose = anim.update(1 / 60);
  }
  pose = anim.update(1 / 60);
  return pose;
}
function seeded(seed) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}
const key = (code, down = true) => ({ ev: { type: 'key', code, down } });
const cursor = (dx, dy, nx, ny) => ({ ev: { type: 'cursor', dx, dy, nx, ny } });

const cats = section('Cuerpo completo · gatos');
for (const cat of CATS) add(cats, `gato-${cat.id}`, { ...base, catId: cat.id }, sim(cat.id, [{ wait: 0.5 }]));

const full = section('Cuerpo completo · estados');
add(full, 'tecla-A', { ...base, catId: MAIN }, sim(MAIN, [key('KeyA'), { wait: 0.15 }]));
add(full, 'tecla-L', { ...base, catId: MAIN }, sim(MAIN, [key('KeyL'), { wait: 0.15 }]));
add(full, 'tecla-espacio', { ...base, catId: MAIN }, sim(MAIN, [key('Space'), { wait: 0.15 }]));
add(full, 'tecla-enter', { ...base, catId: MAIN }, sim(MAIN, [key('Enter'), { wait: 0.15 }]));
add(full, 'tecla-1-y-shift', { ...base, catId: MAIN }, sim(MAIN, [key('ShiftRight'), { wait: 0.1 }, key('Digit1'), { wait: 0.15 }]));
add(full, 'tras-teclear', { ...base, catId: MAIN }, sim(MAIN, [key('KeyD'), { wait: 0.1 }, key('KeyD', false), { wait: 0.6 }]));
add(full, 'raton', { ...base, catId: MAIN }, sim(MAIN, [cursor(-200, 120, 0.3, 0.6), { wait: 0.05 }, cursor(-260, 150, 0.2, 0.7), { wait: 0.5 }]));
add(full, 'raton-empezando', { ...base, catId: MAIN }, sim(MAIN, [cursor(-200, 120, 0.3, 0.6), { wait: 0.05 }, cursor(-260, 150, 0.2, 0.7), { wait: 0.1 }]));
add(full, 'raton-clic', { ...base, catId: MAIN }, sim(MAIN, [cursor(-200, 120, 0.3, 0.6), { wait: 0.05 }, { ev: { type: 'click', button: 'left' } }, { wait: 0.4 }, { ev: { type: 'click', button: 'left' } }, { wait: 0.02 }]));
add(full, 'raton-y-tecla-A', { ...base, catId: MAIN }, sim(MAIN, [cursor(-200, 120, 0.3, 0.6), { wait: 0.05 }, cursor(-220, 140, 0.25, 0.65), { wait: 0.4 }, key('KeyS'), { wait: 0.15 }]));
add(full, 'zurdo-raton', { ...base, catId: MAIN, mouseHand: 'left' }, sim(MAIN, [cursor(200, 120, 0.7, 0.6), { wait: 0.05 }, cursor(240, 150, 0.8, 0.7), { wait: 0.5 }], { mouseHand: 'left' }));
add(full, 'dormido', { ...base, catId: MAIN }, sim(MAIN, [{ wait: 6 }], { sleepAfterSeconds: 2 }));
add(full, 'caricia', { ...base, catId: MAIN }, sim(MAIN, [{ ev: { type: 'pat', on: true, side: 1 } }, { wait: 1.2 }]));
add(full, 'mira-cursor-cerca', { ...base, catId: MAIN }, sim(MAIN, [cursor(-60, -30, 0.4, 0.3), { wait: 0.5 }]));
add(full, 'bostezo', { ...base, catId: MAIN }, restPose({ yawn: 1, eyeMode: 'closed' }));
add(full, 'ojos-almendrados', { ...base, catId: MAIN, eyes: { shape: 'almond' } }, sim(MAIN, [{ wait: 0.3 }]));
add(full, 'ojos-azules', { ...base, catId: MAIN, eyes: { color: '#5aa9f0' } }, sim(MAIN, [{ wait: 0.3 }]));
add(full, 'ranita', { ...base, catId: MAIN, accessories: { head: 'ranita' } }, sim(MAIN, [cursor(80, 0, 0.6, 0.5), { wait: 0.5 }]));
add(full, 'combo', { ...base, catId: MAIN, accessories: { head: 'sombrero-copa', face: 'gafas-redondas', neck: 'pajarita' } }, sim(MAIN, [{ wait: 0.3 }]));
add(full, 'sticker', { ...base, catId: 'noche', sticker: { enabled: true, color: '#ffffff', width: 4 }, accessories: { head: 'gorro-rosa' } }, sim('noche', [{ wait: 0.3 }]));
add(full, 'sin-teclado', { ...base, catId: MAIN, showKeyboard: false, accessories: { neck: 'collar-cascabel' } }, sim(MAIN, [{ wait: 0.3 }]));

const arms = section('Brazos (degradado en el hombro) e iluminación RGB');
for (const id of [MAIN, 'pinguino', 'capuchino', 'retazos']) {
  add(arms, `brazos-pecho-${id}`, { ...base, catId: id }, sim(id, [key('KeyD'), { wait: 0.1 }, key('KeyD', false), { wait: 0.6 }]));
}
add(arms, 'rgb-ola', { ...base, catId: MAIN, keyboardLight: 'wave' }, sim(MAIN, [{ wait: 0.8 }]));
add(arms, 'rgb-respiracion', { ...base, catId: MAIN, keyboardLight: 'breathe' }, sim(MAIN, [{ wait: 0.8 }]));
add(arms, 'rgb-reactiva', { ...base, catId: MAIN, keyboardLight: 'reactive' }, sim(MAIN, [key('KeyF'), { wait: 0.06 }, key('KeyJ'), { wait: 0.12 }]));
add(arms, 'rgb-apagada', { ...base, catId: MAIN, keyboardLight: 'off' }, sim(MAIN, [key('KeyF'), { wait: 0.12 }]));

const accs = section('Accesorios (cuerpo completo)');
for (const acc of ACCESSORIES) {
  // Primer plano de la cabeza para revisar el detalle de cada accesorio.
  add(accs, `acc-${acc.id}`, { ...base, catId: MAIN, accessories: { [acc.slot]: acc.id } }, sim(MAIN, [{ wait: 0.3 }]), 'head');
}
add(accs, 'acc-ranita-noche', { ...base, catId: 'noche', accessories: { head: 'ranita' } }, sim('noche', [{ wait: 0.3 }]), 'head');
add(accs, 'acc-ranita-nube', { ...base, catId: 'nube', accessories: { head: 'ranita' } }, sim('nube', [{ wait: 0.3 }]), 'head');
add(accs, 'acc-ranita-bollito', { ...base, catId: 'bollito', accessories: { head: 'ranita' } }, sim('bollito', [{ wait: 0.3 }]), 'head');
add(accs, 'acc-ranita-chibi', { ...chibi, catId: MAIN, accessories: { head: 'ranita' } }, sim(MAIN, [{ wait: 0.3 }]), 'head');
add(accs, 'acc-ranita-parpadeo', { ...base, catId: MAIN, accessories: { head: 'ranita' } }, restPose({ blink: 0.6, lookX: 0.6, lookY: -0.4 }), 'head');

const ch = section('Chibi');
for (const cat of CATS) add(ch, `chibi-${cat.id}`, { ...chibi, catId: cat.id }, restPose());
add(ch, 'chibi-tecleando', { ...chibi, catId: 'mandarina' }, sim('mandarina', [key('KeyA'), { wait: 0.05 }]));
add(ch, 'chibi-ranita', { ...chibi, catId: MAIN, accessories: { head: 'ranita', neck: 'bufanda' } }, restPose({ lookX: 0.6 }));
add(ch, 'chibi-navidad', { ...chibi, catId: MAIN, accessories: { head: 'gorro-navidad' } }, restPose({ lookX: -0.4 }));

function renderAll() {
  for (const it of items) {
    const view = createPetView(it.canvas, { autoStart: false, crop: it.crop });
    view.applyConfig(it.config);
    view.renderPose(it.pose);
    it.view = view;
  }
}

/** Espera a que carguen las imágenes de accesorios y vuelve a dibujar. */
async function ready() {
  renderAll();
  const imgs = [...(items[0]?.view.images.values() || [])];
  await Promise.all(imgs.map((img) => (img.complete ? null : new Promise((r) => { img.onload = img.onerror = r; }))));
  renderAll();
}

window.sunnycastSnapshots = async () => {
  await ready();
  return items.map((it) => {
    const ctx = it.canvas.getContext('2d');
    const { width: w, height: h } = it.canvas;
    const corners = [[0, 0], [w - 1, 0], [0, h - 1], [w - 1, h - 1]].map(([x, y]) => ctx.getImageData(x, y, 1, 1).data[3]);
    return { name: it.name, dataUrl: it.canvas.toDataURL('image/png'), cornerAlpha: corners, closeUp: !!it.crop };
  });
};

/** Icono de la app: cabeza del gato por defecto, recortada. */
window.sunnycastIcon = async (size = 256) => {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  const s = size / 170;
  ctx.setTransform(s, 0, 0, s, -45 * s, -50 * s);
  drawScene(ctx, { cat: getCat(MAIN), pose: restPose({ lookY: 0 }), accessories: [], showKeyboard: false });
  return c.toDataURL('image/png');
};

/** Hoja de contactos con todas las capturas, para revisarlas de un vistazo. */
window.sunnycastContactSheet = async () => {
  await ready();
  const cols = 8;
  const cw = 300;
  const ch = 320;
  const c = document.createElement('canvas');
  c.width = cols * cw;
  c.height = Math.ceil(items.length / cols) * ch;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, c.width, c.height);
  items.forEach((it, i) => {
    const x = (i % cols) * cw;
    const y = Math.floor(i / cols) * ch;
    ctx.fillStyle = i % 2 ? '#e3e9f1' : '#d5dde8';
    ctx.fillRect(x, y, cw, ch);
    ctx.drawImage(it.canvas, x, y, 300, 300);
    ctx.fillStyle = '#222';
    ctx.font = '14px system-ui';
    ctx.textAlign = 'center';
    ctx.fillText(it.name, x + cw / 2, y + 314);
  });
  return c.toDataURL('image/png');
};

ready();
