// Modo `npm run snapshot`: verificación automática sin intervención.
//  1. Exporta PNG de todos los gatos, accesorios y estados (docs/snapshots/).
//  2. Comprueba que las esquinas de cada imagen son 100 % transparentes.
//  3. Abre la ventana real del gato, la captura y comprueba su transparencia.
//  4. Arranca el servidor de OBS y verifica que sirve la página y el flujo de eventos.
//  5. Genera el icono de la app (src/assets/icon.png).

const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const { app, BrowserWindow } = require('electron');

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

function writeDataUrl(file, dataUrl) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, Buffer.from(dataUrl.split(',')[1], 'base64'));
}

function httpGet(url, { firstChunkOnly = false } = {}) {
  return new Promise((resolve) => {
    const req = http.get(url, (res) => {
      let body = '';
      res.setEncoding('utf8');
      res.on('data', (c) => {
        body += c;
        if (firstChunkOnly && body.includes('event: config')) {
          req.destroy();
          resolve({ status: res.statusCode, type: res.headers['content-type'], body });
        }
      });
      res.on('end', () => resolve({ status: res.statusCode, type: res.headers['content-type'], body }));
    });
    req.on('error', (err) => resolve({ status: 0, error: err.message }));
    req.setTimeout(3000, () => {
      req.destroy();
      resolve({ status: 0, error: 'timeout' });
    });
  });
}

async function run({ appUrl, createPetWindow, getPetWin, registerIpc, openSettings, obs, config, SRC }) {
  const outDir = path.join(SRC, '..', 'docs', 'snapshots');
  const report = { gallery: [], window: null, obs: null, consoleErrors: [], ok: true };
  // Cualquier error de consola en cualquier página cuenta como fallo.
  app.on('web-contents-created', (_e, wc) => {
    wc.on('console-message', (ev) => {
      const level = ev.level ?? ev.params?.level;
      if (level === 'error' || level === 3) report.consoleErrors.push(`${wc.getURL()}: ${ev.message}`);
    });
  });

  // 1-2. Galería
  const gallery = new BrowserWindow({ show: false, width: 1200, height: 1600, transparent: true });
  await gallery.loadURL(appUrl('renderer/snapshot/index.html'));
  const shots = await gallery.webContents.executeJavaScript('window.sunnycastSnapshots()');
  for (const s of shots) {
    writeDataUrl(path.join(outDir, `${s.name}.png`), s.dataUrl);
    // Los primeros planos de la cabeza recortan el cuerpo a propósito: sólo se exige
    // transparencia en las esquinas de las escenas completas.
    const transparent = s.closeUp || s.cornerAlpha.every((a) => a === 0);
    report.gallery.push({ name: s.name, closeUp: s.closeUp, transparentCorners: transparent });
    if (!transparent) report.ok = false;
  }
  writeDataUrl(path.join(SRC, 'assets', 'icon.png'), await gallery.webContents.executeJavaScript('window.sunnycastIcon(256)'));
  writeDataUrl(path.join(outDir, 'galeria.png'), await gallery.webContents.executeJavaScript('window.sunnycastContactSheet()'));
  gallery.destroy();

  // 3. Ventana real transparente
  registerIpc();
  createPetWindow();
  await wait(2500);
  const win = getPetWin();
  win.showInactive();
  await wait(800);
  const img = await win.webContents.capturePage();
  const { width, height } = img.getSize();
  const bmp = img.toBitmap(); // BGRA
  const alphaAt = (x, y) => bmp[(y * width + x) * 4 + 3];
  const corners = [alphaAt(0, 0), alphaAt(width - 1, 0), alphaAt(0, height - 1), alphaAt(width - 1, height - 1)];
  let opaque = 0;
  for (let i = 3; i < bmp.length; i += 4) if (bmp[i] > 0) opaque++;
  fs.writeFileSync(path.join(outDir, 'ventana-real.png'), img.toPNG());
  report.window = { width, height, cornerAlpha: corners, catPixelsPercent: +((100 * opaque) / (width * height)).toFixed(1) };
  if (corners.some((a) => a !== 0) || opaque === 0) report.ok = false;

  // 4. Servidor OBS
  const port = config.get().obs.port;
  await obs.start(port);
  const page = await httpGet(`http://127.0.0.1:${port}/obs/`);
  const engine = await httpGet(`http://127.0.0.1:${port}/shared/engine/petView.js`);
  const traversal = await httpGet(`http://127.0.0.1:${port}/shared/../main/main.js`);
  const events = await httpGet(`http://127.0.0.1:${port}/events`, { firstChunkOnly: true });
  report.obs = {
    status: obs.status(),
    page: page.status,
    engine: engine.status,
    traversalBlocked: traversal.status !== 200,
    eventsType: events.type,
    eventsHasConfig: (events.body || '').includes('event: config'),
  };
  if (page.status !== 200 || engine.status !== 200 || !report.obs.eventsHasConfig || !report.obs.traversalBlocked) {
    report.ok = false;
  }
  // OBS real: la misma página que cargaría la fuente de navegador, en una ventana
  // transparente fuera de pantalla, recibiendo eventos del servidor.
  const obsWin = new BrowserWindow({ show: false, width: 520, height: 600, transparent: true, backgroundColor: '#00000000' });
  await obsWin.loadURL(`http://127.0.0.1:${port}/obs/`);
  await wait(1200);
  obs.send('input', { type: 'boop' });
  await wait(250);
  const obsImg = await obsWin.webContents.capturePage();
  fs.writeFileSync(path.join(outDir, 'obs-fuente.png'), obsImg.toPNG());
  const ob = obsImg.toBitmap();
  const ow = obsImg.getSize().width;
  const oh = obsImg.getSize().height;
  report.obs.pageCornerAlpha = [ob[3], ob[(ow - 1) * 4 + 3], ob[((oh - 1) * ow) * 4 + 3], ob[((oh - 1) * ow + ow - 1) * 4 + 3]];
  report.obs.clientsWhileOpen = obs.status().clients;
  if (report.obs.pageCornerAlpha.some((a) => a !== 0) || report.obs.clientsWhileOpen < 1) report.ok = false;
  obsWin.destroy();
  await obs.stop();

  // Estilos del motor (2D y 3D): ventana transparente, una tecla y captura.
  const capture = async (wc, name) => {
    const im = await wc.capturePage();
    if (name) fs.writeFileSync(path.join(outDir, `${name}.png`), im.toPNG());
    const b = im.toBitmap();
    const { width: w, height: h } = im.getSize();
    let filled = 0;
    for (let i = 3; i < b.length; i += 4) if (b[i] > 0) filled++;
    return {
      width: w,
      height: h,
      corners: [b[3], b[(w - 1) * 4 + 3], b[((h - 1) * w) * 4 + 3], b[((h - 1) * w + w - 1) * 4 + 3]],
      filledPercent: +((100 * filled) / (w * h)).toFixed(1),
      image: im,
    };
  };
  const brief = (r) => ({ corners: r.corners, filledPercent: r.filledPercent });
  report.engines = {};
  for (const kind of ['2d', '3d']) {
    const win = new BrowserWindow({ show: false, width: 420, height: 440, transparent: true, backgroundColor: '#00000000' });
    await win.loadURL(appUrl(`renderer/snapshot/3d.html?style=${kind}`));
    const loaded = await win.webContents.executeJavaScript('window.sunnycast3d.ready.then(() => true, (e) => String(e))');
    await wait(2500);
    const idle = await capture(win.webContents, `${kind}-reposo`);
    fs.writeFileSync(path.join(SRC, 'assets', `style-${kind}.png`), idle.image.resize({ width: 300 }).toPNG());
    await win.webContents.executeJavaScript(
      "window.sunnycast3d.send({ type: 'cursor', dx: -200, dy: 60, nx: 0.2, ny: 0.6 }); window.sunnycast3d.send({ type: 'key', code: 'KeyA', down: true })",
    );
    await wait(200);
    const typing = await capture(win.webContents, `${kind}-tecla-A`);
    win.destroy();
    report.engines[kind] = { loaded: loaded === true ? true : loaded, idle: brief(idle), typing: brief(typing) };
    if (loaded !== true || idle.corners.some((a) => a !== 0) || idle.filledPercent < 5) report.ok = false;
  }
  // Accesorio sobre el motor 2D (gorrito de ranita, ocultando sus orejas).
  {
    const win = new BrowserWindow({ show: false, width: 420, height: 440, transparent: true, backgroundColor: '#00000000' });
    await win.loadURL(appUrl('renderer/snapshot/3d.html?style=2d&hat=ranita'));
    await win.webContents.executeJavaScript('window.sunnycast3d.ready.then(() => true)');
    await wait(2500);
    const hat = await capture(win.webContents, '2d-ranita');
    await win.loadURL(appUrl('renderer/snapshot/3d.html?style=2d&face=gafas-redondas&neck=collar-cascabel&ears=lazo-rosa'));
    await win.webContents.executeJavaScript('window.sunnycast3d.ready.then(() => true)');
    await wait(2500);
    await capture(win.webContents, '2d-gafas-collar-lazo');
    win.destroy();
    report.engines.hat2d = brief(hat);
  }

  // Accesorios en 3D: todos se montan como modelos 3D (salvo el collar, que es el del motor).
  {
    const win = new BrowserWindow({ show: false, width: 420, height: 440, transparent: true, backgroundColor: '#00000000' });
    await win.loadURL(appUrl('renderer/snapshot/3d.html?style=3d&hat=ranita'));
    await win.webContents.executeJavaScript('window.sunnycast3d.ready.then(() => true)');
    await wait(2500);
    const frog = await capture(win.webContents, '3d-ranita');
    const mounted = await win.webContents.executeJavaScript(`(async () => {
      const { ACCESSORIES } = await import('../../shared/accessories/index.js');
      const { view, config } = window.sunnycast3d;
      const out = {};
      for (const a of ACCESSORIES) {
        view.applyConfig({ ...config, accessories: { [a.slot]: a.id } });
        const ev = view.engineView;
        out[a.id] = { models: ev.acc3d.items.length, earsHidden: ev.engine.ears.some((e) => !e.group.visible) };
      }
      view.applyConfig(config);
      return out;
    })()`);
    const missing = Object.entries(mounted)
      .filter(([id, m]) => (id === 'collar-cascabel' ? m.models !== 0 : m.models !== 1))
      .map(([id]) => id);
    const earsOk = ['ranita', 'gorro-rojo', 'gorro-navidad'].every((id) => mounted[id]?.earsHidden === true)
      && mounted.corona?.earsHidden === false;
    // Más capturas de los estilos del motor: combinación de accesorios, gorrito de Navidad y
    // el letrero del modo privacidad sobre el teclado.
    for (const [name, query] of [
      ['3d-gafas-lazo-bufanda', 'style=3d&face=gafas-corazon&ears=lazo-rosa&neck=bufanda'],
      ['3d-navidad', 'style=3d&hat=gorro-navidad'],
      ['2d-navidad', 'style=2d&hat=gorro-navidad'],
      ['3d-privacidad', 'style=3d&privacy=1&light=off'],
      ['2d-privacidad', 'style=2d&privacy=1&light=off'],
    ]) {
      await win.loadURL(appUrl(`renderer/snapshot/3d.html?${query}`));
      await win.webContents.executeJavaScript('window.sunnycast3d.ready.then(() => true)');
      await wait(2000);
      await capture(win.webContents, name);
    }
    win.destroy();
    report.engines.acc3d = { count: Object.keys(mounted).length, missing, earsOk, ranita: brief(frog) };
    if (missing.length || !earsOk || frog.filledPercent < 5) report.ok = false;
  }

  // Teclado RGB en 2D y 3D: con luz, el teclado tiene bastantes más píxeles de color intenso.
  {
    const colorful = (im) => {
      const b = im.toBitmap();
      let n = 0;
      for (let i = 0; i < b.length; i += 4) {
        if (b[i + 3] < 200) continue;
        const mx = Math.max(b[i], b[i + 1], b[i + 2]);
        const mn = Math.min(b[i], b[i + 1], b[i + 2]);
        if (mx - mn > 70) n++;
      }
      return +((100 * n) / (b.length / 4)).toFixed(2);
    };
    report.engines.rgb = {};
    for (const kind of ['2d', '3d']) {
      const win = new BrowserWindow({ show: false, width: 420, height: 440, transparent: true, backgroundColor: '#00000000' });
      const shot = async (light) => {
        await win.loadURL(appUrl(`renderer/snapshot/3d.html?style=${kind}&light=${light}`));
        await win.webContents.executeJavaScript('window.sunnycast3d.ready.then(() => true)');
        await wait(2000);
        return capture(win.webContents, light === 'off' ? null : `${kind}-teclado-rgb`);
      };
      const on = colorful((await shot('wave')).image);
      const off = colorful((await shot('off')).image);
      win.destroy();
      report.engines.rgb[kind] = { colorfulOn: on, colorfulOff: off };
      // En 2D la luz asoma entre teclas crema (como en el clásico): hay menos píxeles de color que
      // en 3D, así que se exige al menos el triple que con la luz apagada (y +1 punto).
      if (on < Math.max(off + 1, off * 3)) report.ok = false;
    }
  }

  // Ventana real del gato con cada estilo del motor (configuración temporal de la verificación).
  report.windows = {};
  for (const kind of ['2d', '3d']) {
    config.update({ style: kind });
    const prev = getPetWin();
    if (prev && !prev.isDestroyed()) prev.destroy();
    createPetWindow();
    await wait(3500);
    const pw = getPetWin();
    pw.showInactive();
    await wait(800);
    const r = await capture(pw.webContents, `ventana-real-${kind}`);
    report.windows[kind] = { width: r.width, height: r.height, cornerAlpha: r.corners, catPixelsPercent: r.filledPercent };
    if (r.corners.some((a) => a !== 0) || r.filledPercent < 5) report.ok = false;
  }
  // Tamaño 150 %: la escena del motor debe crecer con la ventana (no quedarse pequeña en una esquina).
  config.update({ style: '2d', scale: 1.5 });
  {
    const prev = getPetWin();
    if (prev && !prev.isDestroyed()) prev.destroy();
    createPetWindow();
    await wait(3500);
    const pw = getPetWin();
    pw.showInactive();
    await wait(800);
    const r = await capture(pw.webContents, 'ventana-real-2d-150');
    report.windows['2d@150%'] = { width: r.width, height: r.height, cornerAlpha: r.corners, catPixelsPercent: r.filledPercent };
    const base = report.windows['2d'].catPixelsPercent;
    if (Math.abs(r.filledPercent - base) > 6) report.ok = false; // misma proporción de gato
  }
  config.update({ style: '2d', scale: 1 });

  // Menú de personalización: una captura por pestaña.
  if (openSettings) {
    const sw = openSettings();
    await wait(300);
    for (let i = 0; i < 40; i++) {
      if (await sw.webContents.executeJavaScript('document.body.dataset.ready === "1"')) break;
      await wait(150);
    }
    for (const tab of ['gatos', 'accesorios', 'interaccion', 'ventana', 'obs']) {
      await sw.webContents.executeJavaScript(`document.querySelector('[data-tab="${tab}"]').click()`);
      await wait(400);
      fs.writeFileSync(path.join(outDir, `menu-${tab}.png`), (await sw.webContents.capturePage()).toPNG());
    }
  }

  if (report.consoleErrors.length) report.ok = false;
  fs.writeFileSync(path.join(outDir, 'report.json'), JSON.stringify(report, null, 2));
  const bad = report.gallery.filter((g) => !g.transparentCorners).map((g) => g.name);
  console.log(`[snapshot] ${shots.length} imágenes exportadas en docs/snapshots/`);
  console.log(`[snapshot] Esquinas no transparentes: ${bad.length ? bad.join(', ') : 'ninguna'}`);
  console.log(`[snapshot] Ventana real (estilo por defecto): ${JSON.stringify(report.window)}`);
  console.log(`[snapshot] OBS: ${JSON.stringify(report.obs)}`);
  console.log(`[snapshot] Motores: ${JSON.stringify(report.engines)}`);
  console.log(`[snapshot] Ventanas reales (motor): ${JSON.stringify(report.windows)}`);
  console.log(`[snapshot] Errores de consola: ${report.consoleErrors.length ? report.consoleErrors.join(' | ') : 'ninguno'}`);
  console.log(`[snapshot] RESULTADO: ${report.ok ? 'OK' : 'FALLO'}`);
  app.exit(report.ok ? 0 : 1);
}

module.exports = { run };
