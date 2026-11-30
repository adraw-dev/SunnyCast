// Menú de personalización: elige gato y accesorios, ajusta interacción, ventana y OBS.
// Cada cambio se envía al proceso principal, que valida, guarda y lo aplica en vivo
// a la ventana del gato y a OBS.

import { createPetView } from '../../shared/engine/petView.js';
import { restPose } from '../../shared/engine/animator.js';
import { CATS } from '../../shared/cats/index.js';
import { ACCESSORIES, SLOTS } from '../../shared/accessories/index.js';
import { STYLES } from '../../shared/engine/styles.js';

const bridge = window.sunnycast;
const $ = (sel) => document.querySelector(sel);

let state = null; // { config, obs, input }
const preview = createPetView($('#preview'));
const thumbs = []; // { view, kind, id, slot?, el }

// ------------------------------------------------------------------ utilidades

function getPath(obj, key) {
  return key.split('.').reduce((o, k) => (o == null ? undefined : o[k]), obj);
}

function patchFor(key, value) {
  const parts = key.split('.');
  const patch = {};
  let cur = patch;
  parts.forEach((p, i) => {
    cur[p] = i === parts.length - 1 ? value : {};
    cur = cur[p];
  });
  return patch;
}

function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === 'class') node.className = v;
    else if (k === 'text') node.textContent = v;
    else if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
    else node.setAttribute(k, v);
  }
  node.append(...children.filter(Boolean));
  return node;
}

async function update(patch) {
  try {
    const cfg = await bridge.update(patch);
    applyConfig(cfg);
  } catch (err) {
    console.error('[sunnycast] No se pudo guardar el cambio', err);
  }
}

const FORMATS = {
  x: (v) => `${Number(v).toFixed(2)}×`,
  pct: (v) => `${Math.round(v * 100)} %`,
  px: (v) => `${v} px`,
  sleep: (v) => (Number(v) === 0 ? 'nunca' : v < 60 ? `${v} s` : `${Math.floor(v / 60)} min${v % 60 ? ` ${v % 60} s` : ''}`),
};

// ------------------------------------------------------------------ pestañas

function selectTab(name) {
  for (const b of document.querySelectorAll('#tabs button')) b.classList.toggle('active', b.dataset.tab === name);
  for (const p of document.querySelectorAll('.panel')) p.classList.toggle('active', p.dataset.panel === name);
  try {
    localStorage.setItem('sunnycast.tab', name);
  } catch { /* almacenamiento no disponible */ }
}

$('#tabs').addEventListener('click', (e) => {
  const tab = e.target.closest('button')?.dataset.tab;
  if (tab) selectTab(tab);
});
try {
  const saved = localStorage.getItem('sunnycast.tab');
  if (saved && document.querySelector(`[data-panel="${saved}"]`)) selectTab(saved);
} catch { /* sin preferencias guardadas */ }

// ------------------------------------------------------------------ gatos y accesorios

function makeThumb(kind, id, slot, crop) {
  const canvas = el('canvas');
  // Resolución fija: las pestañas ocultas miden 0 px y no se podrían dibujar.
  const pixelSize = { width: 300, height: 300 };
  const view = createPetView(canvas, { autoStart: false, crop, pixelSize, allowEngine: false });
  const t = { view, kind, id, slot, canvas };
  thumbs.push(t);
  return t;
}

function buildStyleCards() {
  const wrap = $('#style-cards');
  for (const style of Object.values(STYLES)) {
    if (style.engine) {
      // Los estilos del motor se muestran con una imagen fija (no una instancia por tarjeta).
      const img = el('img', { src: `../../assets/style-${style.engine}.png`, alt: '', class: 'thumb-3d' });
      const card = el('button', { class: 'card cat', onclick: () => update({ style: style.id }) },
        img, el('b', { text: style.name }), el('small', { text: style.description }));
      thumbs.push({ kind: 'style3d', id: style.id, el: card });
      wrap.append(card);
      continue;
    }
    const t = makeThumb('style', style.id, null, null);
    t.el = el('button', { class: 'card cat', onclick: () => update({ style: style.id }) },
      t.canvas, el('b', { text: style.name }), el('small', { text: style.description }));
    wrap.append(t.el);
  }
}

function buildCatCards() {
  const wrap = $('#cat-cards');
  for (const cat of CATS) {
    const t = makeThumb('cat', cat.id, null, null);
    t.el = el('button', { class: 'card cat', onclick: () => update({ catId: cat.id }) },
      t.canvas, el('b', { text: cat.name }), el('small', { text: cat.description }));
    wrap.append(t.el);
  }
}

function buildAccessorySlots() {
  const wrap = $('#acc-slots');
  for (const slot of SLOTS) {
    const cards = el('div', { class: 'cards' });
    const none = el('button', {
      class: 'card none', 'data-slot': slot.id, onclick: () => update({ accessories: { [slot.id]: null } }),
    }, el('span', { class: 'big', text: '∅' }), el('b', { text: 'Ninguno' }));
    thumbs.push({ kind: 'none', slot: slot.id, el: none });
    cards.append(none);
    for (const acc of ACCESSORIES.filter((a) => a.slot === slot.id)) {
      const t = makeThumb('acc', acc.id, slot.id, 'head');
      t.el = el('button', {
        class: 'card',
        onclick: () => {
          const current = state.config.accessories[slot.id];
          update({ accessories: { [slot.id]: current === acc.id ? null : acc.id } });
        },
      }, t.canvas, el('b', { text: acc.name }));
      cards.append(t.el);
    }
    wrap.append(el('h3', { text: slot.name }), cards);
  }
}

/** Vuelve a dibujar miniaturas con el gato y accesorios actuales. */
function renderThumbs() {
  const cfg = state.config;
  for (const t of thumbs) {
    if (t.kind === 'style3d') {
      t.el.classList.toggle('selected', cfg.style === t.id);
    } else if (t.kind === 'style') {
      t.view.applyConfig({ ...cfg, style: t.id, background: 'transparent', sticker: { enabled: false } });
      t.view.renderPose(restPose());
      t.el.classList.toggle('selected', cfg.style === t.id);
    } else if (t.kind === 'cat') {
      t.view.applyConfig({ ...cfg, catId: t.id, background: 'transparent', sticker: { enabled: false } });
      t.view.renderPose(restPose());
      t.el.classList.toggle('selected', cfg.catId === t.id);
    } else if (t.kind === 'acc') {
      // La miniatura muestra SOLO ese accesorio sobre tu gato actual.
      t.view.applyConfig({
        ...cfg, accessories: { [t.slot]: t.id }, showKeyboard: false, background: 'transparent', sticker: { enabled: false },
      });
      t.view.renderPose(restPose());
      t.el.classList.toggle('selected', cfg.accessories[t.slot] === t.id);
    } else if (t.kind === 'none') {
      t.el.classList.toggle('selected', !cfg.accessories[t.slot]);
    }
  }
}

// ------------------------------------------------------------------ controles

function bindControls() {
  for (const input of document.querySelectorAll('[data-key]')) {
    const key = input.dataset.key;
    const isCheck = input.type === 'checkbox';
    const isNum = input.type === 'range' || input.type === 'number';
    const evt = isCheck || input.tagName === 'SELECT' || input.type === 'number' ? 'change' : 'input';
    input.addEventListener(evt, () => {
      let value = isCheck ? input.checked : isNum ? Number(input.value) : input.value;
      if (isNum && !Number.isFinite(value)) return;
      showOutput(key, value);
      update(patchFor(key, value));
    });
  }
}

function showOutput(key, value) {
  const out = document.querySelector(`[data-out="${key}"]`);
  const input = document.querySelector(`[data-key="${key}"]`);
  if (out && input) out.textContent = (FORMATS[input.dataset.format] || String)(value);
}

function syncControls(cfg) {
  for (const input of document.querySelectorAll('[data-key]')) {
    if (document.activeElement === input && input.type !== 'checkbox') continue; // no pisar lo que se edita
    let v = getPath(cfg, input.dataset.key);
    // Sin color de ojos propio: se muestra el del gato elegido.
    if (input.dataset.key === 'eyes.color' && !v) v = CATS.find((c) => c.id === cfg.catId)?.colors.iris || '#b2cf78';
    if (input.type === 'checkbox') input.checked = !!v;
    else input.value = v ?? '';
    showOutput(input.dataset.key, v);
  }
}

function renderStatus() {
  const { obs, input, config } = state;
  const box = $('#status');
  box.replaceChildren(
    el('div', { class: `pill ${input.running ? 'ok' : ''}`, text: input.running ? 'Teclado y ratón: capturando' : `Captura global no disponible${input.error ? ` (${input.error})` : ''}` }),
    el('div', {
      class: `pill ${!config.obs.enabled || (!obs.running && !obs.error) ? 'off' : obs.running ? 'ok' : ''}`,
      text: !config.obs.enabled
        ? 'OBS: desactivado'
        : obs.running
          ? `OBS: listo · ${obs.clients} conectado(s)`
          : obs.error ? `OBS: error – ${obs.error}` : 'OBS: detenido',
    }),
  );
  $('#obs-url').textContent = obs.url || '—';
  $('#obs-status').textContent = obs.error || (obs.running ? `${obs.clients} fuente(s) de OBS conectada(s) ahora mismo.` : 'Servidor detenido.');
}

function applyConfig(cfg) {
  state.config = cfg;
  $('#acc-note-3d').hidden = cfg.style !== '3d';
  preview.applyConfig({ ...cfg, background: 'transparent' });
  syncControls(cfg);
  renderThumbs();
  renderStatus();
}

// ------------------------------------------------------------------ arranque

$('#copy-url').addEventListener('click', async () => {
  const url = state?.obs?.url;
  if (!url) return;
  try {
    await navigator.clipboard.writeText(url);
    $('#copy-url').textContent = '¡Copiada!';
    setTimeout(() => { $('#copy-url').textContent = 'Copiar'; }, 1500);
  } catch {
    $('#copy-url').textContent = 'Selecciónala y copia';
  }
});
$('#reset-pos').addEventListener('click', () => bridge.resetPosition());
$('#eye-reset').addEventListener('click', (e) => {
  e.preventDefault();
  update({ eyes: { color: null } });
});
$('#quit').addEventListener('click', () => bridge.quit());

bridge.onEvent((ev) => preview.dispatch(ev));
bridge.onConfig((cfg) => state && applyConfig(cfg));
bridge.onState((s) => {
  state = { ...state, ...s };
  renderStatus();
});

(async () => {
  state = await bridge.getState();
  buildStyleCards();
  buildCatCards();
  buildAccessorySlots();
  bindControls();
  applyConfig(state.config);
  await Promise.all(thumbs.filter((t) => t.view).map((t) => t.view.whenImagesReady()));
  renderThumbs();
  document.body.dataset.ready = '1';
})();
