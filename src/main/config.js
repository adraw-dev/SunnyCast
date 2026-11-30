// Configuración persistente: lectura, validación y guardado en JSON.
// Las funciones normalize/merge son puras para poder probarlas con `npm test`.

const fs = require('node:fs');
const path = require('node:path');

const DEFAULTS = Object.freeze({
  version: 3,
  catId: 'Sunny',
  style: '2d', // '2d' | '3d' (motor) · 'cuerpo' (clásico) · 'chibi'
  accessories: { head: null, ears: null, face: null, neck: null },
  scale: 1,
  animationSpeed: 1,
  keyboardEnabled: true,
  mouseFollowEnabled: true,
  clickReactionsEnabled: true,
  showKeyboard: true,
  sleepAfterSeconds: 90,
  mouseHand: 'right', // mano del ratón del gato: 'right' (diestro) o 'left' (zurdo)
  keyboardLayout: 'iso', // 'iso' (español/latinoamericano) o 'ansi' (inglés EE. UU.)
  privacyMode: false, // true: el gato sólo sabe el lado del teclado, no la tecla exacta
  keyboardLight: 'wave', // iluminación RGB: 'wave' | 'breathe' | 'reactive' | 'off'
  keyboardModel: '65', // estilos 2D/3D: modelo de teclado '65' | '98' | '108' | 'macbook'
  engineSounds: false, // estilos 2D/3D: sonidos de teclas y ronroneo
  headphones: false, // estilos 2D/3D: auriculares
  keyBubbles: false, // estilos 2D/3D: burbuja con la letra pulsada (revela lo que escribes)
  eyes: { color: null, shape: 'round' }, // color null = el del gato; shape 'round' | 'almond'
  sticker: { enabled: false, color: '#ffffff', width: 4 },
  background: 'transparent', // 'transparent' o un color (#00ff00) para croma en captura de ventana
  window: {
    alwaysOnTop: true,
    clickThrough: false,
    showInTaskbar: false,
    visible: true,
    x: null,
    y: null,
  },
  obs: { enabled: true, port: 39271 },
});

const SLOT_IDS = ['head', 'ears', 'face', 'neck'];
const STYLE_IDS = ['2d', '3d', 'cuerpo', 'chibi'];
const KEYBOARD_MODELS = ['65', '98', '108', 'macbook'];
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const num = (v, min, max, fallback) => (Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fallback);
const bool = (v, fallback) => (typeof v === 'boolean' ? v : fallback);
const color = (v, fallback) => (typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v) ? v : fallback);
const id = (v, fallback) => (typeof v === 'string' && /^[A-Za-z0-9_-]{1,40}$/.test(v) ? v : fallback);

/** v3: el antiguo "cuerpo completo" deja paso al nuevo estilo 2D como principal. */
function migrateStyle(r, migratedV2) {
  if (migratedV2) return DEFAULTS.style;
  const style = STYLE_IDS.includes(r.style) ? r.style : DEFAULTS.style;
  if (!(Number(r.version) >= 3) && style === 'cuerpo') return '2d';
  return style;
}

/**
 * Devuelve una configuración completa y válida a partir de cualquier entrada
 * (archivo dañado, valores fuera de rango, campos desconocidos...).
 * @param {object} raw
 * @param {{catIds?: string[], accessoryIds?: Record<string,string[]>}} catalog ids válidos (opcional)
 */
function normalize(raw, catalog = {}) {
  const r = isObj(raw) ? raw : {};
  const d = DEFAULTS;
  // v1 → v2: llega el estilo de cuerpo completo y el gato principal "Sunny".
  const migrated = !(Number(r.version) >= 2);
  let catId = migrated ? d.catId : id(r.catId, d.catId);
  if (catalog.catIds && !catalog.catIds.includes(catId)) catId = catalog.catIds[0] || d.catId;

  const accIn = isObj(r.accessories) ? r.accessories : {};
  const accessories = {};
  for (const slot of SLOT_IDS) {
    let v = accIn[slot] === null ? null : id(accIn[slot], null);
    if (v && catalog.accessoryIds && !(catalog.accessoryIds[slot] || []).includes(v)) v = null;
    accessories[slot] = v;
  }

  const w = isObj(r.window) ? r.window : {};
  const s = isObj(r.sticker) ? r.sticker : {};
  const o = isObj(r.obs) ? r.obs : {};
  const e = isObj(r.eyes) ? r.eyes : {};
  const background = r.background === 'transparent' ? 'transparent' : color(r.background, d.background);

  return {
    version: 3,
    catId,
    style: migrateStyle(r, migrated),
    accessories,
    scale: num(r.scale, 0.4, 3, d.scale),
    animationSpeed: num(r.animationSpeed, 0.25, 2.5, d.animationSpeed),
    keyboardEnabled: bool(r.keyboardEnabled, d.keyboardEnabled),
    mouseFollowEnabled: bool(r.mouseFollowEnabled, d.mouseFollowEnabled),
    clickReactionsEnabled: bool(r.clickReactionsEnabled, d.clickReactionsEnabled),
    showKeyboard: bool(r.showKeyboard, d.showKeyboard),
    sleepAfterSeconds: Math.round(num(r.sleepAfterSeconds, 0, 3600, d.sleepAfterSeconds)),
    mouseHand: r.mouseHand === 'left' ? 'left' : 'right',
    keyboardLayout: r.keyboardLayout === 'ansi' ? 'ansi' : 'iso',
    privacyMode: bool(r.privacyMode, d.privacyMode),
    keyboardLight: ['wave', 'breathe', 'reactive', 'off'].includes(r.keyboardLight) ? r.keyboardLight : d.keyboardLight,
    keyboardModel: [r.keyboardModel, r.keyboard3d].find((v) => KEYBOARD_MODELS.includes(v)) || d.keyboardModel,
    engineSounds: bool(r.engineSounds ?? r.sounds3d, d.engineSounds),
    headphones: bool(r.headphones, d.headphones),
    keyBubbles: bool(r.keyBubbles ?? r.keyBubbles3d, d.keyBubbles),
    eyes: {
      color: e.color === null ? null : color(e.color, null),
      shape: e.shape === 'almond' ? 'almond' : 'round',
    },
    sticker: {
      enabled: bool(s.enabled, d.sticker.enabled),
      color: color(s.color, d.sticker.color),
      width: num(s.width, 0, 12, d.sticker.width),
    },
    background,
    window: {
      alwaysOnTop: bool(w.alwaysOnTop, d.window.alwaysOnTop),
      clickThrough: bool(w.clickThrough, d.window.clickThrough),
      showInTaskbar: bool(w.showInTaskbar, d.window.showInTaskbar),
      visible: bool(w.visible, d.window.visible),
      x: Number.isFinite(w.x) ? Math.round(w.x) : null,
      y: Number.isFinite(w.y) ? Math.round(w.y) : null,
    },
    obs: {
      enabled: bool(o.enabled, d.obs.enabled),
      port: Math.round(num(o.port, 1024, 65535, d.obs.port)),
    },
  };
}

/** Fusión profunda de un cambio parcial (p. ej. { window: { alwaysOnTop: false } }). */
function merge(current, patch) {
  if (!isObj(patch)) return current;
  const out = { ...current };
  for (const [k, v] of Object.entries(patch)) {
    out[k] = isObj(v) && isObj(current[k]) ? merge(current[k], v) : v;
  }
  return out;
}

class ConfigStore {
  constructor(dir, catalog) {
    this.file = path.join(dir, 'config.json');
    this.catalog = catalog;
    this.isFirstRun = false;
    this.data = this.load();
    this.timer = null;
  }

  load() {
    try {
      const text = fs.readFileSync(this.file, 'utf8');
      return normalize(JSON.parse(text), this.catalog);
    } catch (err) {
      if (err.code === 'ENOENT') {
        this.isFirstRun = true;
      } else {
        // Archivo dañado: se conserva una copia y se arranca con valores por defecto.
        console.error('[sunnycast] config.json no válido, se usan valores por defecto:', err.message);
        try {
          fs.copyFileSync(this.file, `${this.file}.bak`);
        } catch { /* sin copia posible */ }
      }
      return normalize({}, this.catalog);
    }
  }

  get() {
    return this.data;
  }

  update(patch) {
    this.data = normalize(merge(this.data, patch), this.catalog);
    this.scheduleSave();
    return this.data;
  }

  scheduleSave() {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.saveNow(), 300);
  }

  saveNow() {
    clearTimeout(this.timer);
    try {
      fs.mkdirSync(path.dirname(this.file), { recursive: true });
      const tmp = `${this.file}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(this.data, null, 2), 'utf8');
      fs.renameSync(tmp, this.file); // escritura atómica
    } catch (err) {
      console.error('[sunnycast] No se pudo guardar la configuración:', err.message);
    }
  }
}

module.exports = { DEFAULTS, normalize, merge, ConfigStore, SLOT_IDS, STYLE_IDS };
