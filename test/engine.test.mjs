import test from 'node:test';
import assert from 'node:assert/strict';
import { Animator, SPECIALS } from '../src/shared/engine/animator.js';
import {
  LAYOUTS, KB_COLS, findKey, keyCenter, pawForKey, mousePosition, mousePaw, REST, SCENE, RIG, bodyTransform, applyTx,
} from '../src/shared/engine/deskRig.js';
import { CATS } from '../src/shared/cats/index.js';
import { ACCESSORIES, SLOTS, resolveAccessories } from '../src/shared/accessories/index.js';
import { isHexColor, hsl } from '../src/shared/engine/color.js';

// Generador pseudoaleatorio determinista para que las pruebas sean reproducibles.
function seeded(seed = 1) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

const run = (anim, seconds, step = 1 / 60) => {
  let pose = anim.update(step);
  for (let t = step; t < seconds; t += step) pose = anim.update(step);
  return pose;
};
const cat = CATS[0];
const press = (anim, code) => anim.handle({ type: 'key', code, down: true });
const release = (anim, code) => anim.handle({ type: 'key', code, down: false });

// ------------------------------------------------------------------ catálogos

test('catálogo de gatos: ids únicos, colores válidos y rasgos conocidos', () => {
  const ids = new Set();
  for (const c of CATS) {
    assert.match(c.id, /^[A-Za-z0-9_-]+$/);
    assert.ok(!ids.has(c.id), `id repetido: ${c.id}`);
    ids.add(c.id);
    assert.ok(isHexColor(c.colors.fur), `${c.id}: fur`);
    assert.ok(['pointy', 'round', 'folded'].includes(c.ears));
    for (const q of c.traits?.quirks || []) assert.ok(SPECIALS.includes(q), `${c.id}: rasgo desconocido ${q}`);
  }
  assert.equal(CATS[0].pattern.type, 'patched', 'el gato principal (el de la foto) va primero');
});

test('catálogo de accesorios: ids únicos, ranura válida y forma de dibujo', () => {
  const ids = new Set();
  const slots = SLOTS.map((s) => s.id);
  for (const acc of ACCESSORIES) {
    assert.ok(!ids.has(acc.id), `id repetido: ${acc.id}`);
    ids.add(acc.id);
    assert.ok(slots.includes(acc.slot), `${acc.id}: ranura ${acc.slot}`);
    assert.ok(typeof acc.draw === 'function' || typeof acc.image === 'string', `${acc.id}: sin draw ni image`);
  }
  assert.ok(ids.has('ranita'), 'existe el gorrito de ranita');
  assert.deepEqual(resolveAccessories({ head: 'ranita', face: 'corona', ears: 'flor' }).map((a) => a.id), ['ranita', 'flor']);
});

// ------------------------------------------------------------------ teclado

test('las distribuciones ocupan exactamente 15 unidades por fila y no se solapan', () => {
  for (const [name, keys] of Object.entries(LAYOUTS)) {
    for (let row = 0; row < 5; row++) {
      const parts = keys.flatMap((k) => k.parts).filter((p) => p.row === row).sort((a, b) => a.x - b.x);
      let x = 0;
      for (const p of parts) {
        assert.ok(Math.abs(p.x - x) < 1e-9, `${name} fila ${row}: hueco o solape en x=${p.x} (esperado ${x})`);
        x = p.x + p.w;
      }
      assert.ok(Math.abs(x - KB_COLS) < 1e-9, `${name} fila ${row} mide ${x}`);
    }
    const codes = keys.map((k) => k.code);
    assert.equal(new Set(codes).size, codes.length, `${name}: códigos repetidos`);
  }
});

test('QWERTY real: el orden de las letras coincide con un teclado físico', () => {
  for (const layout of ['iso', 'ansi']) {
    const row = (codes) => codes.map((c) => findKey(c, layout).parts[0]);
    const q = row(['KeyQ', 'KeyW', 'KeyE', 'KeyR', 'KeyT', 'KeyY', 'KeyU', 'KeyI', 'KeyO', 'KeyP']);
    const a = row(['KeyA', 'KeyS', 'KeyD', 'KeyF', 'KeyG', 'KeyH', 'KeyJ', 'KeyK', 'KeyL']);
    const z = row(['KeyZ', 'KeyX', 'KeyC', 'KeyV', 'KeyB', 'KeyN', 'KeyM']);
    for (const r of [q, a, z]) for (let i = 1; i < r.length; i++) assert.ok(r[i].x > r[i - 1].x);
    assert.ok(q.every((p) => p.row === 1) && a.every((p) => p.row === 2) && z.every((p) => p.row === 3));
    assert.equal(findKey('Space', layout).parts[0].row, 4);
    assert.equal(findKey('Digit1', layout).parts[0].row, 0);
  }
  assert.equal(findKey('Enter', 'iso').parts.length, 2, 'Enter ISO en forma de L');
  assert.ok(findKey('IntlBackslash', 'iso'), 'tecla < > en ISO');
});

test('el teclado mira al gato: espacio de su lado y la A a SU izquierda (derecha en pantalla)', () => {
  const c = (code) => keyCenter(findKey(code));
  assert.ok(c('Space').y < c('KeyA').y && c('KeyA').y < c('Digit1').y, 'espacio arriba (lado del gato), números abajo');
  assert.ok(c('KeyA').x > c('KeyL').x, 'A queda a la derecha de la pantalla, L a la izquierda');
  assert.ok(c('Backquote').x > c('Backspace').x, 'Esc/º a la derecha, Borrar a la izquierda');
  assert.equal(pawForKey(findKey('KeyA')), 'L');
  assert.equal(pawForKey(findKey('KeyL')), 'R');
  assert.ok(c('KeyA').x > SCENE.cx && c('KeyL').x < SCENE.cx);
});

test('teclas que no existen en un 60 % se iluminan en la más cercana', () => {
  assert.equal(findKey('Escape').code, 'Backquote');
  assert.equal(findKey('F5').code, 'Digit5');
  assert.equal(findKey('Numpad7').code, 'Digit7');
  assert.equal(findKey('NoExiste'), null);
});

// ------------------------------------------------------------------ patas y teclas

test('al pulsar A, la pata izquierda del gato va a la A, la tecla se ilumina y se hunde mientras se mantiene', () => {
  const anim = new Animator(cat, {}, seeded());
  run(anim, 0.3);
  press(anim, 'KeyA');
  let pose = run(anim, 0.2);
  const target = keyCenter(findKey('KeyA'));
  assert.equal(pose.paws.L.mode, 'key');
  assert.ok(Math.hypot(pose.paws.L.x - target.x, pose.paws.L.y - target.y) < 1, 'la pata está sobre la A');
  assert.ok(pose.paws.L.press > 0.9, 'la pata presiona');
  assert.equal(pose.paws.R.mode, 'ready', 'la otra pata se recoge en el pecho');
  assert.deepEqual(pose.keys.map((k) => [k.code, k.down]), [['KeyA', true]]);
  pose = run(anim, 1);
  assert.ok(pose.keys[0].down, 'sigue hundida mientras no la sueltes');
  release(anim, 'KeyA');
  pose = run(anim, 0.15);
  assert.equal(pose.paws.L.mode, 'hover', 'al soltar, la pata se levanta un poco');
  assert.ok(pose.keys.length === 0 || !pose.keys[0].down);
  pose = run(anim, 3);
  assert.equal(pose.paws.L.mode, 'rest', 'tras un rato vuelve a descansar');
  assert.ok(Math.hypot(pose.paws.L.x - REST.L.x, pose.paws.L.y - REST.L.y) < 1);
});

test('teclas simultáneas: Shift + 1 quedan iluminadas a la vez', () => {
  const anim = new Animator(cat, {}, seeded());
  press(anim, 'ShiftLeft');
  press(anim, 'Digit1');
  const pose = run(anim, 0.2);
  assert.deepEqual(pose.keys.filter((k) => k.down).map((k) => k.code).sort(), ['Digit1', 'ShiftLeft']);
});

test('la pata viaja con un arco suave, sin saltos bruscos', () => {
  const anim = new Animator(cat, {}, seeded());
  run(anim, 0.5);
  press(anim, 'KeyQ');
  let prev = anim.update(1 / 120).paws.L;
  let maxStep = 0;
  for (let i = 0; i < 30; i++) {
    const p = anim.update(1 / 120).paws.L;
    maxStep = Math.max(maxStep, Math.hypot(p.x - prev.x, p.y - prev.y));
    prev = p;
  }
  assert.ok(maxStep < 12, `paso máximo por fotograma ${maxStep.toFixed(1)}`);
});

test('teclado y ratón a la vez: una pata en el ratón y la otra escribe', () => {
  const anim = new Animator(cat, { mouseHand: 'right' }, seeded());
  anim.handle({ type: 'cursor', dx: 0, dy: 0, nx: 0.5, ny: 0.5 });
  anim.update(1 / 60);
  anim.handle({ type: 'cursor', dx: -50, dy: 10, nx: 0.3, ny: 0.6 });
  let pose = run(anim, 0.5);
  assert.equal(mousePaw('right'), 'R');
  assert.equal(pose.paws.R.mode, 'mouse', 'la pata derecha del gato está en su ratón');
  const m = mousePosition('right');
  assert.ok(pose.paws.R.x < SCENE.cx && Math.abs(pose.paws.R.x - m.x) < 15, 'el ratón está a la derecha del gato (izquierda en pantalla)');
  press(anim, 'KeyS');
  pose = run(anim, 0.2);
  assert.equal(pose.paws.L.mode, 'key', 'la izquierda escribe');
  assert.equal(pose.paws.R.mode, 'mouse', 'la derecha sigue en el ratón');
  release(anim, 'KeyS');
  anim.handle({ type: 'click', button: 'left' });
  pose = run(anim, 0.05);
  assert.ok(pose.mouse.click > 0.5);
  press(anim, 'KeyK'); // tecla de la mano del ratón: la suelta para escribir
  pose = run(anim, 0.2);
  assert.equal(pose.paws.R.mode, 'key');
});

test('zurdo: el ratón y su pata pasan al otro lado', () => {
  const anim = new Animator(cat, { mouseHand: 'left' }, seeded());
  anim.handle({ type: 'click', button: 'left' });
  const pose = run(anim, 0.5);
  assert.equal(pose.paws.L.mode, 'mouse');
  assert.ok(pose.mouse.x > SCENE.cx);
});

test('modo privacidad: sólo el lado, una tecla plausible de ese lado y se suelta sola', () => {
  const anim = new Animator(cat, {}, seeded());
  anim.handle({ type: 'key', side: 'left', kind: 'normal' });
  let pose = run(anim, 0.05);
  assert.equal(pose.keys.length, 1);
  assert.equal(pawForKey(findKey(pose.keys[0].code)), 'L');
  pose = run(anim, 0.3);
  assert.ok(!pose.keys.some((k) => k.down), 'se libera automáticamente');
});

test('con el teclado desactivado no reacciona', () => {
  const anim = new Animator(cat, { keyboardEnabled: false }, seeded());
  press(anim, 'KeyA');
  const pose = run(anim, 0.2);
  assert.equal(pose.keys.length, 0);
  assert.equal(pose.paws.L.mode, 'rest');
});

// ------------------------------------------------------------------ cuerpo coordinado

test('el cuerpo se inclina hacia donde van las patas', () => {
  const anim = new Animator(cat, {}, seeded());
  press(anim, 'KeyA');
  assert.ok(run(anim, 0.4).lean > 0.05, 'hacia la derecha de la pantalla');
});

test('al coger el ratón, todo el cuerpo se estira hacia él (no sólo el brazo)', () => {
  for (const hand of ['right', 'left']) {
    const anim = new Animator(cat, { mouseHand: hand }, seeded());
    const before = run(anim, 0.3);
    const tx0 = bodyTransform({ lean: before.lean, reach: before.reach, reachDir: hand === 'left' ? 1 : -1 });
    anim.handle({ type: 'click', button: 'left' });
    let peak = 0;
    let pose;
    for (let i = 0; i < 60; i++) {
      pose = anim.update(1 / 60);
      peak = Math.max(peak, pose.reach);
    }
    assert.ok(pose.reach > 0.9, `${hand}: se estira (reach=${pose.reach.toFixed(2)})`);
    assert.ok(peak < 1.15, 'con un rebote pequeño, sin pasarse');
    const dir = hand === 'left' ? 1 : -1;
    const tx1 = bodyTransform({ lean: pose.lean, reach: pose.reach, reachDir: dir });
    const head0 = applyTx(tx0, RIG.head);
    const head1 = applyTx(tx1, RIG.head);
    const hip0 = applyTx(tx0, { x: RIG.pivot.x, y: RIG.pivot.y });
    const hip1 = applyTx(tx1, { x: RIG.pivot.x, y: RIG.pivot.y });
    assert.ok((head1.x - head0.x) * dir > 25, `${hand}: la cabeza se acerca al ratón ${(head1.x - head0.x).toFixed(1)}`);
    assert.ok(Math.abs(hip1.x - hip0.x) < 8, 'las caderas siguen apoyadas');
    // Al soltarlo, vuelve a su sitio.
    pose = run(anim, 5);
    assert.ok(pose.reach < 0.05, 'vuelve a sentarse recto');
  }
});

test('la mirada sigue al cursor y mira la tecla al escribir', () => {
  const anim = new Animator(cat, {}, seeded());
  anim.handle({ type: 'cursor', dx: 900, dy: -900 });
  let pose = run(anim, 1);
  assert.ok(pose.lookX > 0.9 && pose.lookY < -0.9);
  press(anim, 'KeyL');
  pose = run(anim, 0.3);
  assert.ok(pose.lookY > 0.6 && pose.lookX < 0, 'mira hacia abajo, a la L');
});

test('parpadea, respira y la cola se mueve en reposo', () => {
  const anim = new Animator(cat, { sleepAfterSeconds: 0 }, seeded(7));
  let blinked = false;
  const breaths = new Set();
  const tails = new Set();
  for (let i = 0; i < 60 * 8; i++) {
    const p = anim.update(1 / 60);
    if (p.blink > 0.5) blinked = true;
    breaths.add(Math.round(p.breath * 10));
    tails.add(Math.round(p.tailPhase));
  }
  assert.ok(blinked && breaths.size > 5 && tails.size > 5);
});

test('se duerme, la cola se apoya y despierta sacudiendo la cabeza', () => {
  const anim = new Animator(cat, { sleepAfterSeconds: 3 }, seeded());
  let pose = run(anim, 6, 1 / 30);
  assert.equal(pose.sleeping, true);
  assert.equal(pose.eyeMode, 'closed');
  assert.ok(pose.sleep > 0.9);
  assert.ok(pose.particles.some((p) => p.kind === 'zzz'));
  press(anim, 'KeyA');
  pose = run(anim, 0.05);
  assert.equal(pose.sleeping, false);
  assert.ok(pose.shake > 0, 'sacude la cabeza');
});

test('caricia mantenida: ojos entornados, cabeza hacia la mano, ronroneo', () => {
  const anim = new Animator(cat, {}, seeded());
  anim.handle({ type: 'pat', on: true, side: 1 });
  let pose = run(anim, 2);
  assert.equal(pose.eyeMode, 'happy');
  assert.ok(pose.pat > 0.9 && pose.headTilt > 0.1);
  assert.ok(pose.particles.some((p) => p.kind === 'note'));
  anim.handle({ type: 'pat', on: false });
  pose = run(anim, 2);
  assert.ok(pose.pat < 0.05);
});

test('la rueda hace girar la rueda del ratón del gato', () => {
  const anim = new Animator(cat, {}, seeded());
  const before = run(anim, 0.1).mouse.wheelSpin;
  anim.handle({ type: 'wheel', dir: 1 });
  assert.ok(run(anim, 0.3).mouse.wheelSpin > before + 1);
});

test('la velocidad de animación escala el tiempo', () => {
  const slow = new Animator(cat, { animationSpeed: 0.5 }, seeded());
  const fast = new Animator(cat, { animationSpeed: 2 }, seeded());
  assert.ok(run(fast, 1).t > run(slow, 1).t * 3.5);
});

test('cada gato usa sus animaciones especiales', () => {
  for (const c of CATS) {
    const anim = new Animator(c, { sleepAfterSeconds: 0 }, seeded(3));
    const seen = new Set();
    for (let i = 0; i < 60 * 120; i++) {
      anim.update(1 / 60);
      if (anim.special) seen.add(anim.special.kind);
    }
    assert.ok(seen.size >= 2, `${c.id} sólo usó: ${[...seen]}`);
  }
});

test('hsl → hex para la iluminación RGB', () => {
  assert.equal(hsl(0, 100, 50), '#ff0000');
  assert.equal(hsl(120, 100, 50), '#00ff00');
  assert.equal(hsl(240, 100, 50), '#0000ff');
  assert.equal(hsl(-120, 100, 50), '#0000ff');
  assert.ok(isHexColor(hsl(400, 95, 58)));
});
