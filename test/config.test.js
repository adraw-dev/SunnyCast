const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { normalize, merge, DEFAULTS, ConfigStore } = require('../src/main/config');

const catalog = {
  catIds: ['Sunny', 'noche', 'mandarina'],
  accessoryIds: { head: ['ranita', 'corona'], ears: ['flor'], face: [], neck: ['pajarita'] },
};

test('una entrada vacía o basura produce la configuración por defecto', () => {
  for (const raw of [undefined, null, 42, 'hola', [], {}]) {
    const cfg = normalize(raw);
    assert.equal(cfg.catId, DEFAULTS.catId);
    assert.equal(cfg.scale, 1);
    assert.deepEqual(cfg.accessories, { head: null, ears: null, face: null, neck: null });
  }
});

test('los valores fuera de rango se acotan', () => {
  const cfg = normalize({ scale: 99, animationSpeed: -3, sleepAfterSeconds: 1e9, obs: { port: 80 } });
  assert.equal(cfg.scale, 3);
  assert.equal(cfg.animationSpeed, 0.25);
  assert.equal(cfg.sleepAfterSeconds, 3600);
  assert.equal(cfg.obs.port, 1024);
});

test('gatos y accesorios desconocidos se descartan', () => {
  const cfg = normalize(
    { version: 2, catId: 'dragon', accessories: { head: 'ranita', ears: 'corona', face: 'x', neck: 'pajarita' } },
    catalog,
  );
  assert.equal(cfg.catId, 'Sunny', 'gato desconocido → el primero del catálogo');
  assert.deepEqual(cfg.accessories, { head: 'ranita', ears: null, face: null, neck: 'pajarita' });
  assert.equal(normalize({ version: 2, catId: 'Sunny' }, catalog).catId, 'Sunny', 'ids con mayúsculas');
});

test('los tipos incorrectos no se cuelan', () => {
  const cfg = normalize({ keyboardEnabled: 'sí', sticker: { color: 'red' }, background: 'javascript:alert(1)' });
  assert.equal(cfg.keyboardEnabled, true);
  assert.equal(cfg.sticker.color, '#ffffff');
  assert.equal(cfg.background, 'transparent');
  assert.equal(normalize({ background: '#00ff00' }).background, '#00ff00');
});

test('migraciones: el estilo principal pasa a ser el nuevo 2D', () => {
  const v1 = normalize({ catId: 'noche', scale: 1.4 }, catalog);
  assert.equal(v1.catId, 'Sunny', 'v1: gato principal (primero del catálogo)');
  assert.equal(v1.style, '2d');
  assert.equal(v1.scale, 1.4, 'el resto de preferencias se conserva');
  assert.equal(normalize({ version: 2, style: 'cuerpo' }).style, '2d', 'v2 cuerpo completo → nuevo 2D');
  assert.equal(normalize({ version: 2, style: 'chibi' }).style, 'chibi', 'chibi se respeta');
  assert.equal(normalize({ version: 2, style: '3d' }).style, '3d', '3D se respeta');
  assert.equal(normalize({ version: 3, style: 'cuerpo' }).style, 'cuerpo', 'el clásico elegido después se respeta');
  assert.equal(normalize({ version: 3, style: 'raro' }).style, '2d');
  assert.equal(normalize({ version: 2, catId: 'noche' }, catalog).catId, 'noche');
});

test('opciones del motor (y nombres antiguos)', () => {
  const d = normalize({});
  assert.equal(d.keyboardModel, '65');
  assert.equal(d.engineSounds, false);
  assert.equal(d.keyBubbles, false, 'la burbuja con la tecla viene apagada (privacidad)');
  const old = normalize({ version: 3, keyboard3d: 'macbook', sounds3d: true, keyBubbles3d: true });
  assert.deepEqual([old.keyboardModel, old.engineSounds, old.keyBubbles], ['macbook', true, true]);
});

test('merge aplica cambios parciales anidados', () => {
  const base = normalize({});
  const next = normalize(merge(base, { window: { alwaysOnTop: false }, accessories: { head: 'ranita' } }), catalog);
  assert.equal(next.window.alwaysOnTop, false);
  assert.equal(next.window.visible, true); // el resto se conserva
  assert.equal(next.accessories.head, 'ranita');
});

test('ConfigStore guarda, recarga y sobrevive a un archivo dañado', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sunnycast-test-'));
  try {
    const a = new ConfigStore(dir, catalog);
    assert.equal(a.isFirstRun, true);
    a.update({ catId: 'mandarina', scale: 1.5 });
    a.saveNow();
    const b = new ConfigStore(dir, catalog);
    assert.equal(b.isFirstRun, false);
    assert.equal(b.get().catId, 'mandarina');
    assert.equal(b.get().scale, 1.5);

    fs.writeFileSync(path.join(dir, 'config.json'), '{ esto no es json');
    const c = new ConfigStore(dir, catalog);
    assert.equal(c.get().catId, catalog.catIds[0], 'con el archivo dañado se vuelve al gato principal');
    assert.ok(fs.existsSync(path.join(dir, 'config.json.bak')), 'se guarda copia del archivo dañado');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
