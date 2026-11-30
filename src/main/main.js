// Proceso principal: ventanas, bandeja del sistema, captura de entradas, OBS y configuración.

const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const {
  app, BrowserWindow, Menu, Tray, globalShortcut, ipcMain, nativeImage, protocol, screen, shell,
} = require('electron');
const { ConfigStore } = require('./config');
const { InputService } = require('./input');
const { ObsServer } = require('./obsServer');
const { toPrivate } = require('./keymap');

const SRC = path.resolve(__dirname, '..');
// Tamaño visible y centro de la cabeza de cada estilo, medidos desde el borde superior de
// la ventana (igual que src/shared/engine/styles.js, que incluye un margen para sombreros altos).
const STYLE_SIZES = {
  cuerpo: { width: 360, height: 354, head: { x: 180, y: 98 + 24 } },
  chibi: { width: 260, height: 322, head: { x: 130, y: 142 + 22 } },
  '2d': { width: 420, height: 440, head: { x: 210, y: 150 } },
  '3d': { width: 420, height: 440, head: { x: 210, y: 150 } },
};
const styleSize = (cfg) => STYLE_SIZES[cfg.style] || STYLE_SIZES['2d'];
const SNAPSHOT_MODE = process.argv.includes('--snapshot');
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json; charset=utf-8',
  '.mp3': 'audio/mpeg', '.webp': 'image/webp',
};
// La verificación automática usa su propia carpeta de datos: no choca con tu SunnyCast abierto
// ni depende de tu configuración.
if (SNAPSHOT_MODE) app.setPath('userData', path.join(app.getPath('temp'), 'sunnycast-snapshot'));

protocol.registerSchemesAsPrivileged([
  { scheme: 'sunnycast', privileges: { standard: true, secure: true, supportFetchAPI: true } },
]);

let config;
let petWin = null;
let settingsWin = null;
let tray = null;
let input; // se crea al arrancar (necesita la carpeta de datos de la app)
const obs = new ObsServer(SRC, () => config.get());
let drag = null; // { cursor: {x,y}, win: {x,y} }
let lastCursorMsg = '';

// --------------------------------------------------------------------------- utilidades

const appUrl = (p) => `sunnycast://app/${p}`;

function registerAppProtocol() {
  // Se lee directamente del disco (sin pasar por el servicio de red de Chromium).
  protocol.handle('sunnycast', async (request) => {
    const { pathname } = new URL(request.url);
    const file = path.resolve(SRC, `.${decodeURIComponent(pathname)}`);
    if (!file.startsWith(SRC + path.sep)) return new Response('Prohibido', { status: 403 });
    try {
      const data = await fs.promises.readFile(file);
      return new Response(data, { headers: { 'Content-Type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream' } });
    } catch {
      return new Response('No encontrado', { status: 404 });
    }
  });
}

async function loadCatalogIds() {
  const cats = await import(pathToFileURL(path.join(SRC, 'shared/cats/index.js')).href);
  const accs = await import(pathToFileURL(path.join(SRC, 'shared/accessories/index.js')).href);
  const accessoryIds = {};
  for (const a of accs.ACCESSORIES) (accessoryIds[a.slot] ||= []).push(a.id);
  return { catIds: cats.CATS.map((c) => c.id), accessoryIds };
}

function petSize(cfg) {
  const d = styleSize(cfg);
  return {
    width: Math.round(d.width * cfg.scale),
    height: Math.round(d.height * cfg.scale),
  };
}

function isVisibleOnSomeDisplay(x, y, w, h) {
  return screen.getAllDisplays().some(({ workArea: a }) =>
    x + w * 0.5 > a.x && x + w * 0.5 < a.x + a.width && y + h * 0.5 > a.y && y + h * 0.5 < a.y + a.height);
}

function defaultPosition(size) {
  const a = screen.getPrimaryDisplay().workArea;
  return { x: a.x + a.width - size.width - 40, y: a.y + a.height - size.height };
}

/** Envía un mensaje a la ventana del gato, al menú (vista previa) y a OBS. */
function broadcast(channel, data) {
  for (const win of [petWin, settingsWin]) {
    if (win && !win.isDestroyed()) win.webContents.send(channel, data);
  }
  obs.send(channel === 'sunnycast:event' ? 'input' : 'config', data);
}

// --------------------------------------------------------------------------- ventana del gato

function createPetWindow() {
  const cfg = config.get();
  const size = petSize(cfg);
  let { x, y } = cfg.window;
  if (x === null || y === null || !isVisibleOnSomeDisplay(x, y, size.width, size.height)) {
    ({ x, y } = defaultPosition(size));
  }
  petWin = new BrowserWindow({
    ...size,
    x,
    y,
    transparent: true,
    backgroundColor: '#00000000',
    frame: false,
    hasShadow: false,
    resizable: false,
    maximizable: false,
    minimizable: false,
    fullscreenable: false,
    focusable: false, // hacer clic en el gato no roba el foco de lo que estás escribiendo
    skipTaskbar: !cfg.window.showInTaskbar,
    show: false,
    title: 'SunnyCast',
    webPreferences: {
      preload: path.join(SRC, 'preload/pet-preload.js'),
      contextIsolation: true,
      sandbox: true,
      backgroundThrottling: false, // seguir animando aunque esté detrás de otras ventanas
    },
  });
  petWin.setMenu(null);
  petWin.loadURL(appUrl('renderer/pet/index.html'));
  petWin.once('ready-to-show', () => {
    applyWindowConfig(config.get());
  });
  petWin.on('closed', () => {
    petWin = null;
  });
}

function applyWindowConfig(cfg) {
  if (!petWin || petWin.isDestroyed()) return;
  const w = cfg.window;
  petWin.setAlwaysOnTop(w.alwaysOnTop, 'screen-saver');
  petWin.setSkipTaskbar(!w.showInTaskbar);
  // Siempre ignoramos el ratón en las zonas transparentes; con "forward" la página
  // sigue recibiendo movimiento y reactiva los clics al pasar sobre el gato.
  petWin.setIgnoreMouseEvents(true, { forward: !w.clickThrough });

  const size = petSize(cfg);
  const b = petWin.getBounds();
  if (b.width !== size.width || b.height !== size.height) {
    // Escalar manteniendo fijo el centro inferior (el gato "sigue sentado" en su sitio).
    petWin.setBounds({
      x: Math.round(b.x + b.width / 2 - size.width / 2),
      y: b.y + b.height - size.height,
      ...size,
    });
  }
  if (w.visible && !petWin.isVisible()) petWin.showInactive();
  if (!w.visible && petWin.isVisible()) petWin.hide();
}

function savePetPosition() {
  if (!petWin || petWin.isDestroyed()) return;
  const { x, y } = petWin.getBounds();
  config.update({ window: { x, y } });
}

/** Sondeo del cursor (~60 Hz): mirada del gato y arrastre de la ventana. */
function startCursorLoop() {
  setInterval(() => {
    if (!petWin || petWin.isDestroyed()) return;
    const c = screen.getCursorScreenPoint();
    if (drag) {
      petWin.setPosition(drag.win.x + c.x - drag.cursor.x, drag.win.y + c.y - drag.cursor.y);
    }
    const b = petWin.getBounds();
    const cfg = config.get();
    const d = styleSize(cfg);
    const dx = Math.round(c.x - (b.x + (b.width * d.head.x) / d.width));
    const dy = Math.round(c.y - (b.y + (b.height * d.head.y) / d.height));
    const msg = `${dx},${dy}`;
    if (msg !== lastCursorMsg) {
      lastCursorMsg = msg;
      // Posición normalizada en su pantalla: mueve el ratón de juguete del gato.
      const area = screen.getDisplayNearestPoint(c).bounds;
      const nx = +((c.x - area.x) / area.width).toFixed(3);
      const ny = +((c.y - area.y) / area.height).toFixed(3);
      // El gato mira en "unidades de diseño", así el resultado no depende del tamaño.
      broadcast('sunnycast:event', { type: 'cursor', dx: dx / cfg.scale, dy: dy / cfg.scale, nx, ny });
    }
  }, 16);
}

function showPetContextMenu() {
  const cfg = config.get();
  Menu.buildFromTemplate([
    { label: 'Configuración…', click: openSettings },
    { type: 'separator' },
    {
      label: 'Siempre encima',
      type: 'checkbox',
      checked: cfg.window.alwaysOnTop,
      click: (i) => updateConfig({ window: { alwaysOnTop: i.checked } }),
    },
    {
      label: 'Atravesar clics (bloquear)',
      type: 'checkbox',
      checked: cfg.window.clickThrough,
      click: (i) => updateConfig({ window: { clickThrough: i.checked } }),
    },
    {
      label: 'Modo privacidad (Ctrl+Alt+P)',
      type: 'checkbox',
      checked: cfg.privacyMode,
      click: (i) => updateConfig({ privacyMode: i.checked }),
    },
    { label: 'Ocultar gato', click: () => updateConfig({ window: { visible: false } }) },
    { type: 'separator' },
    { label: 'Salir', click: () => app.quit() },
  ]).popup({ window: petWin });
}

// --------------------------------------------------------------------------- menú de personalización

function openSettings() {
  if (settingsWin && !settingsWin.isDestroyed()) {
    if (settingsWin.isMinimized()) settingsWin.restore();
    settingsWin.show();
    settingsWin.focus();
    return settingsWin;
  }
  settingsWin = new BrowserWindow({
    width: 1040,
    height: 760,
    minWidth: 760,
    minHeight: 560,
    title: 'SunnyCast · Personalización',
    backgroundColor: '#14151c',
    autoHideMenuBar: true,
    icon: iconImage(),
    show: false,
    webPreferences: {
      preload: path.join(SRC, 'preload/settings-preload.js'),
      contextIsolation: true,
      sandbox: true,
    },
  });
  settingsWin.setMenu(null);
  settingsWin.loadURL(appUrl('renderer/settings/index.html'));
  settingsWin.once('ready-to-show', () => settingsWin.show());
  settingsWin.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://')) shell.openExternal(url);
    return { action: 'deny' };
  });
  settingsWin.on('closed', () => {
    settingsWin = null;
  });
  return settingsWin;
}

// --------------------------------------------------------------------------- configuración

async function updateConfig(patch) {
  const before = config.get();
  const cfg = config.update(patch);
  applyWindowConfig(cfg);
  if (cfg.obs.enabled !== before.obs.enabled || cfg.obs.port !== before.obs.port) {
    if (cfg.obs.enabled) await obs.start(cfg.obs.port);
    else await obs.stop();
  }
  broadcast('sunnycast:config', cfg);
  refreshTray();
  return cfg;
}

function stateForSettings() {
  return {
    config: config.get(),
    obs: { ...obs.status(), url: obs.url() },
    input: { running: input.running, error: input.error },
  };
}

// --------------------------------------------------------------------------- bandeja

function iconImage() {
  const img = nativeImage.createFromPath(path.join(SRC, 'assets/icon.png'));
  return img.isEmpty() ? undefined : img;
}

function refreshTray() {
  if (!tray) return;
  const cfg = config.get();
  tray.setContextMenu(
    Menu.buildFromTemplate([
      { label: 'Personalizar…', click: openSettings },
      {
        label: cfg.window.visible ? 'Ocultar gato' : 'Mostrar gato',
        click: () => updateConfig({ window: { visible: !cfg.window.visible } }),
      },
      {
        label: 'Atravesar clics (bloquear)',
        type: 'checkbox',
        checked: cfg.window.clickThrough,
        click: (i) => updateConfig({ window: { clickThrough: i.checked } }),
      },
      {
        label: 'Siempre encima',
        type: 'checkbox',
        checked: cfg.window.alwaysOnTop,
        click: (i) => updateConfig({ window: { alwaysOnTop: i.checked } }),
      },
      {
        label: 'Modo privacidad (Ctrl+Alt+P)',
        type: 'checkbox',
        checked: cfg.privacyMode,
        click: (i) => updateConfig({ privacyMode: i.checked }),
      },
      { label: 'Recolocar en la esquina', click: resetPosition },
      { type: 'separator' },
      { label: 'Salir', click: () => app.quit() },
    ]),
  );
}

function createTray() {
  const img = iconImage();
  tray = new Tray(img ? img.resize({ width: 16, height: 16 }) : nativeImage.createEmpty());
  tray.setToolTip('SunnyCast – mascota de escritorio');
  tray.on('click', openSettings);
  refreshTray();
}

function resetPosition() {
  if (!petWin) return;
  const pos = defaultPosition(petSize(config.get()));
  petWin.setPosition(pos.x, pos.y);
  updateConfig({ window: { x: pos.x, y: pos.y, visible: true } });
}

// --------------------------------------------------------------------------- IPC

function registerIpc() {
  ipcMain.handle('sunnycast:get-state', () => stateForSettings());
  ipcMain.handle('sunnycast:get-config', () => config.get());
  ipcMain.handle('sunnycast:update-config', (_e, patch) => updateConfig(patch));
  ipcMain.handle('sunnycast:reset-position', () => resetPosition());
  ipcMain.on('sunnycast:quit', () => app.quit());

  ipcMain.on('pet:set-ignore-mouse', (e, ignore) => {
    if (!petWin || e.sender !== petWin.webContents) return;
    if (config.get().window.clickThrough) return; // bloqueado: siempre atraviesa
    petWin.setIgnoreMouseEvents(!!ignore, { forward: true });
  });
  ipcMain.on('pet:drag-start', (e) => {
    if (!petWin || e.sender !== petWin.webContents) return;
    const b = petWin.getBounds();
    drag = { cursor: screen.getCursorScreenPoint(), win: { x: b.x, y: b.y } };
  });
  ipcMain.on('pet:drag-end', () => {
    if (!drag) return;
    drag = null;
    savePetPosition();
  });
  ipcMain.on('pet:boop', () => {
    // La ventana del gato ya reaccionó localmente; se replica en la vista previa y en OBS.
    if (settingsWin && !settingsWin.isDestroyed()) settingsWin.webContents.send('sunnycast:event', { type: 'boop' });
    obs.send('input', { type: 'boop' });
  });
  ipcMain.on('pet:pat', (e, data) => {
    if (!petWin || e.sender !== petWin.webContents) return;
    const on = typeof data === 'object' && data ? !!data.on : !!data;
    const side = typeof data === 'object' && data && Number.isFinite(data.side) ? Math.max(-1, Math.min(1, data.side)) : 0;
    const ev = { type: 'pat', on, side };
    if (settingsWin && !settingsWin.isDestroyed()) settingsWin.webContents.send('sunnycast:event', ev);
    obs.send('input', ev);
  });
  ipcMain.on('pet:context-menu', () => showPetContextMenu());
}

// --------------------------------------------------------------------------- arranque

async function main() {
  if (!SNAPSHOT_MODE && !app.requestSingleInstanceLock()) {
    app.quit();
    return;
  }
  app.on('second-instance', openSettings);
  app.setAppUserModelId('com.sunnycast.pet');
  await app.whenReady();
  registerAppProtocol();

  config = new ConfigStore(app.getPath('userData'), await loadCatalogIds());
  input = new InputService(app.getPath('userData'));

  if (SNAPSHOT_MODE) {
    await require('./snapshot').run({
      appUrl, createPetWindow, getPetWin: () => petWin, registerIpc, openSettings, obs, config, SRC,
    });
    return;
  }

  registerIpc();
  createPetWindow();
  createTray();
  startCursorLoop();

  input.on('input', (ev) => {
    // Modo privacidad: la tecla exacta nunca sale del proceso principal, sólo el lado.
    if (ev.type === 'key' && config.get().privacyMode) {
      const priv = toPrivate(ev);
      if (priv) broadcast('sunnycast:event', priv);
      return;
    }
    broadcast('sunnycast:event', ev);
  });
  // Atajo para activar/desactivar el modo privacidad antes de escribir una contraseña.
  try {
    globalShortcut.register('CommandOrControl+Alt+P', () => updateConfig({ privacyMode: !config.get().privacyMode }));
  } catch (err) {
    console.error('[sunnycast] No se pudo registrar Ctrl+Alt+P:', err.message);
  }
  input.on('mouseup', () => {
    if (drag) {
      drag = null;
      savePetPosition();
    }
  });
  input.start();

  if (config.get().obs.enabled) await obs.start(config.get().obs.port);
  obs.on('status', () => {
    if (settingsWin && !settingsWin.isDestroyed()) settingsWin.webContents.send('sunnycast:state', stateForSettings());
  });

  if (config.isFirstRun) openSettings();
}

// Escuchar este evento evita que la app se cierre al cerrar el menú: vive en la bandeja.
app.on('window-all-closed', () => {});
app.on('before-quit', () => {
  globalShortcut.unregisterAll();
  input?.stop();
  config?.saveNow();
  obs.stop();
});

main().catch((err) => {
  console.error('[sunnycast] Error fatal al arrancar:', err);
  app.exit(1);
});
