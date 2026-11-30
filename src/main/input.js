// Captura global de teclado y ratón (aunque la mascota no tenga el foco).
//
// Se emite la POSICIÓN física de cada tecla (KeyboardEvent.code) al pulsarla y al soltarla,
// para que el gato pulse exactamente la misma tecla. Nunca se guarda ni se registra nada:
// el evento sólo viaja a la ventana del gato y a OBS (127.0.0.1). Con el "modo privacidad"
// activado, main.js lo reduce a "lado izquierdo/derecho" antes de enviarlo (ver keymap.js).
//
// La posición del cursor se lee con screen.getCursorScreenPoint() (en píxeles lógicos,
// igual que las ventanas de Electron, así no hay desajustes con el escalado de Windows).

const { EventEmitter } = require('node:events');
const fs = require('node:fs');
const path = require('node:path');
const { buildKeymap } = require('./keymap');

let uiohook = null;
let loadError = null;
try {
  uiohook = require('uiohook-napi');
} catch (err) {
  loadError = err;
}

// Windows rechaza el gancho de teclado (SetWindowsHookEx, error 0x7E) si la ruta del
// módulo nativo supera ~260 caracteres. Si el proyecto está en una carpeta muy profunda,
// copiamos el módulo a una ruta corta y lo cargamos desde allí.
const MAX_SAFE_PATH = 240;

function nativeModulePath() {
  try {
    return path.dirname(require.resolve('uiohook-napi/package.json'));
  } catch {
    return '';
  }
}

function loadFromShortPath(shortDir) {
  const src = nativeModulePath();
  const dest = path.join(shortDir, 'node_modules');
  for (const pkg of ['uiohook-napi', 'node-gyp-build']) {
    const from = path.join(src, '..', pkg);
    const to = path.join(dest, pkg);
    const version = (dir) => {
      try {
        return JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8')).version;
      } catch {
        return null;
      }
    };
    if (version(to) !== version(from)) {
      fs.rmSync(to, { recursive: true, force: true });
      fs.cpSync(from, to, { recursive: true });
    }
  }
  // eslint-disable-next-line import/no-dynamic-require
  return require(path.join(dest, 'uiohook-napi'));
}

class InputService extends EventEmitter {
  /** @param {string} shortDir carpeta de ruta corta para el plan B (p. ej. userData) */
  constructor(shortDir) {
    super();
    this.shortDir = shortDir;
    this.running = false;
    this.pressed = new Set();
    this.error = loadError ? `No se pudo cargar uiohook-napi: ${loadError.message}` : null;
  }

  start() {
    if (this.running || !uiohook) return this.running;
    if (this.tryStart()) return true;
    const longPath = nativeModulePath().length + 60 > MAX_SAFE_PATH;
    if (longPath && this.shortDir && process.platform === 'win32') {
      try {
        uiohook = loadFromShortPath(this.shortDir);
        console.log('[sunnycast] Ruta del proyecto muy larga: módulo de captura cargado desde', this.shortDir);
        this.tryStart();
      } catch (err) {
        this.error = `No se pudo iniciar la captura global (ruta demasiado larga): ${err.message}`;
        console.error('[sunnycast]', this.error);
      }
    }
    return this.running;
  }

  tryStart() {
    const { uIOhook, UiohookKey } = uiohook;
    const keymap = buildKeymap(UiohookKey);
    const unknown = new Set();
    const codeOf = (keycode) => {
      const code = keymap.get(keycode);
      if (!code && !unknown.has(keycode)) {
        unknown.add(keycode);
        console.log(`[sunnycast] Tecla sin posición conocida (keycode ${keycode}); se ignora.`);
      }
      return code;
    };

    uIOhook.on('keydown', (e) => {
      if (this.pressed.has(e.keycode)) return; // autorrepetición al mantener pulsada
      this.pressed.add(e.keycode);
      const code = codeOf(e.keycode);
      if (code) this.emit('input', { type: 'key', code, down: true });
    });
    uIOhook.on('keyup', (e) => {
      this.pressed.delete(e.keycode);
      const code = keymap.get(e.keycode);
      if (code) this.emit('input', { type: 'key', code, down: false });
    });
    uIOhook.on('mousedown', (e) => {
      const button = e.button === 2 ? 'right' : e.button === 3 ? 'middle' : 'left';
      this.emit('input', { type: 'click', button });
    });
    uIOhook.on('mouseup', () => this.emit('mouseup'));
    let lastWheel = 0;
    uIOhook.on('wheel', (e) => {
      const now = Date.now();
      if (now - lastWheel < 60) return; // la rueda genera muchos eventos seguidos
      lastWheel = now;
      this.emit('input', { type: 'wheel', dir: e.rotation > 0 ? 1 : -1 });
    });

    try {
      uIOhook.start();
      this.running = true;
      this.error = null;
    } catch (err) {
      uIOhook.removeAllListeners();
      this.error = `No se pudo iniciar la captura global de teclado/ratón: ${err.message}`;
      console.error('[sunnycast]', this.error);
    }
    return this.running;
  }

  stop() {
    if (!this.running) return;
    try {
      uiohook.uIOhook.removeAllListeners();
      uiohook.uIOhook.stop();
    } catch (err) {
      console.error('[sunnycast] Error al detener la captura:', err.message);
    }
    this.running = false;
    this.pressed.clear();
  }
}

module.exports = { InputService };
