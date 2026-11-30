// Sistema de animación del personaje. Recibe eventos (teclado, ratón, caricias) y en cada
// fotograma produce una "pose": datos numéricos que los renderers dibujan.
// No toca el canvas ni el DOM, así que se puede probar con Node (npm test).
//
// Todo el cuerpo se coordina desde aquí: cada pata tiene una pequeña máquina de estados
// (reposo → preparada → tecla → soltando → ratón), se desplaza con interpolación
// "ease-in-out" y un arco, y el tronco se inclina hacia donde van las patas; la cabeza
// acompaña la inclinación y mira la tecla o el cursor. Así se mueve como un solo personaje.
//
// Eventos aceptados por handle():
//   { type: 'key', code: 'KeyA', down: true|false }   tecla física (KeyboardEvent.code)
//   { type: 'key', side: 'left'|'right'|'center', kind } modo privacidad: sólo el lado
//   { type: 'click', button: 'left'|'right'|'middle' }
//   { type: 'wheel', dir: 1|-1 }
//   { type: 'cursor', dx, dy, nx, ny }   cursor relativo a la cabeza y normalizado en pantalla
//   { type: 'boop' }                      clic corto encima del gato
//   { type: 'pat', on: true|false, side }  mantener pulsada la cabeza (side -1..1)

import {
  findKey, keyCenter, pawForKey, chibiGrid, mousePosition, mousePaw, mouseGrip,
  REST, RIG, bodyTransform, applyTx,
} from './deskRig.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const approach = (v, target, rate, dt) => v + (target - v) * (1 - Math.exp(-rate * dt));
const bell = (p) => Math.sin(Math.PI * clamp(p, 0, 1));
export const easeInOutCubic = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

export const SPECIALS = [
  'yawn', 'earTwitch', 'headTilt', 'slowBlink', 'tailFlick', 'lookAround', 'groom', 'daydream',
];
const SPECIAL_DURATION = {
  yawn: 2.2, earTwitch: 0.6, headTilt: 2.4, slowBlink: 1.8, tailFlick: 0.9, lookAround: 2.8, groom: 3,
  daydream: 5,
};

export const DEFAULT_ANIM_SETTINGS = {
  keyboardEnabled: true,
  mouseFollowEnabled: true,
  clickReactionsEnabled: true,
  animationSpeed: 1,
  sleepAfterSeconds: 90,
  mouseHand: 'right',
  keyboardLayout: 'iso',
};

// Tiempos (segundos) inspirados en la referencia: la pata llega a la tecla en ~0,08 s,
// tras soltar se queda un instante encima, luego se recoge en el pecho y, si no escribes,
// baja a descansar sobre el teclado.
const T = {
  hover: 0.28, // tras soltar, la pata flota sobre la tecla
  ready: 1.6, // tras teclear, las patas quedan recogidas en el pecho
  mouseHold: 3.2, // la pata sigue en el ratón tras el último movimiento
};

// Teclas de ejemplo por lado para el modo privacidad (se elige una al azar).
const PRIVATE_KEYS = {
  left: ['KeyQ', 'KeyW', 'KeyE', 'KeyR', 'KeyT', 'KeyA', 'KeyS', 'KeyD', 'KeyF', 'KeyG', 'KeyZ', 'KeyX', 'KeyC', 'KeyV'],
  right: ['KeyY', 'KeyU', 'KeyI', 'KeyO', 'KeyP', 'KeyH', 'KeyJ', 'KeyK', 'KeyL', 'KeyN', 'KeyM', 'Comma', 'Period'],
};

function newPaw(side) {
  const p = { ...REST[side] };
  return {
    side, mode: 'rest', pos: { ...p }, from: { ...p }, p: 1, dur: 0.2, arc: 0,
    code: null, key: null, lastKeyAt: -99, releasedAt: -99, press: 0, tap: 0,
  };
}

/** Pose neutra (para miniaturas y capturas). Acepta sobrescribir cualquier campo. */
export function restPose(overrides = {}) {
  const mouse = mousePosition('right');
  return {
    t: 0, breath: 0, lean: 0, reach: 0, crouch: 0, squash: 0, hop: 0,
    headX: 0, headY: 0, headTilt: 0, lookX: 0, lookY: 0.15, pupil: 1, pupilRound: 0,
    blink: 0, eyeMode: 'open', mouth: 'w', yawn: 0, tongue: 0, earL: 0, earR: 0,
    tailPhase: 0.6, tailAmp: 0.6, tailFlick: 0, sleep: 0, sleeping: false, pat: 0, patSide: 0, shake: 0,
    paws: { L: { ...REST.L, press: 0, mode: 'rest' }, R: { ...REST.R, press: 0, mode: 'rest' } },
    mouse: { ...mouse, click: 0, button: 'left', wheelSpin: 0, hand: 'right' },
    layout: 'iso', keys: [], particles: [],
    pawL: 0, pawR: 0, groom: 0,
    ...overrides,
  };
}

export class Animator {
  constructor(cat, settings = {}, random = Math.random) {
    this.random = random;
    this.cat = cat;
    this.settings = { ...DEFAULT_ANIM_SETTINGS, ...settings };
    this.t = 0;
    this.idle = 0;
    this.sleeping = false;
    this.sleepAmt = 0;
    this.nextZ = 0;
    this.blinkStart = -1;
    this.blinkDur = 0.15;
    this.nextBlink = this.rand(1, 3);
    this.cursor = null;
    this.cursorSpeed = 0;
    this.wanderTarget = { x: 0, y: 0.15 };
    this.nextWander = 0;
    this.look = { x: 0, y: 0.15 };
    this.pupil = 1;
    this.pupilRound = 0;
    this.energy = 0;
    this.lastTypingAt = -99;
    this.lastKey = null;
    this.held = new Map(); // code → { key, paw }
    this.glow = new Map(); // code → { alpha, key }
    this.autoRelease = []; // [{ code, at }] (modo privacidad)
    this.paws = { L: newPaw('L'), R: newPaw('R') };
    this.lean = 0;
    this.reach = 0; // 0..1: cuánto se estira el cuerpo hacia el ratón
    this.reachVel = 0;
    this.bob = 0;
    this.ear = { l: 0, r: 0, impulse: 0 };
    this.tailPhase = 0;
    this.tailFlick = 0;
    this.happy = 0;
    this.surprise = 0;
    this.shake = 0;
    this.questionTilt = 0;
    this.squash = 0;
    this.patting = false;
    this.patSide = 0;
    this.pat = 0;
    this.nextPurr = 0;
    this.mouse = { activity: 0, nx: 0.5, ny: 0.5, sx: 0.5, sy: 0.5, click: 0, button: 'left', wheel: 0, wheelSpin: 0 };
    this.special = null;
    this.nextSpecial = this.rand(6, 10);
    this.particles = [];
  }

  rand(a, b) {
    return a + (b - a) * this.random();
  }

  setCat(cat) {
    this.cat = cat;
    this.special = null;
  }

  setSettings(settings) {
    const clean = Object.fromEntries(Object.entries(settings).filter(([, v]) => v !== undefined));
    this.settings = { ...this.settings, ...clean };
  }

  get traits() {
    return this.cat?.traits || {};
  }

  // ------------------------------------------------------------------ eventos

  handle(ev) {
    if (!ev || typeof ev.type !== 'string') return;
    const s = this.settings;
    switch (ev.type) {
      case 'key':
        if (s.keyboardEnabled) this.onKey(ev);
        break;
      case 'click':
        if (s.clickReactionsEnabled) this.onClick(ev);
        break;
      case 'wheel':
        if (s.clickReactionsEnabled) this.onWheel(ev);
        break;
      case 'boop':
        if (s.clickReactionsEnabled) this.onBoop();
        break;
      case 'pat':
        if (s.clickReactionsEnabled) this.onPat(ev);
        break;
      case 'cursor':
        this.onCursor(ev);
        break;
      default:
        break;
    }
  }

  wake() {
    this.idle = 0;
    if (this.special?.kind === 'daydream') this.special = null;
    if (this.sleeping) {
      this.sleeping = false;
      this.surprise = 0.7;
      this.shake = 0.55; // sacude la cabeza al despertar
    }
  }

  onKey(ev) {
    let { code } = ev;
    const down = ev.down !== false;
    if (!code) {
      // Modo privacidad: sólo sabemos el lado. Se elige una tecla plausible y se suelta sola.
      if (!down) return;
      if (ev.kind === 'space') code = 'Space';
      else if (ev.kind === 'enter') code = 'Enter';
      else if (ev.kind === 'backspace') code = 'Backspace';
      else {
        const pool = PRIVATE_KEYS[ev.side === 'right' ? 'right' : 'left'];
        code = pool[Math.floor(this.random() * pool.length)];
      }
      this.autoRelease.push({ code, at: this.t + 0.1 });
    }
    if (!down) {
      this.keyUp(code);
      return;
    }
    if (this.held.has(code)) return; // autorrepetición
    const key = findKey(code, this.settings.keyboardLayout);
    this.wake();
    this.special = null;
    this.energy = Math.min(1, this.energy + 0.15);
    this.lastTypingAt = this.t;
    if (!key) return;
    let paw = pawForKey(key);
    const mp = mousePaw(this.settings.mouseHand);
    if (code === 'Space') {
      // La barra espaciadora la pulsa la pata que esté libre.
      paw = this.mouse.activity > 0 ? (mp === 'L' ? 'R' : 'L') : (this.paws.L.lastKeyAt > this.paws.R.lastKeyAt ? 'R' : 'L');
    }
    // Si la tecla está del lado de la mano del ratón, la pata lo suelta para escribir (como tú).
    if (paw === mp) this.mouse.activity = 0;
    const pc = this.paws[paw];
    pc.code = code;
    pc.key = key;
    pc.lastKeyAt = this.t;
    pc.tap = 1;
    this.held.set(code, { key, paw });
    this.glow.set(code, { alpha: 1, key });
    this.lastKey = key;
    this.bob = 1;
    if (code === 'Enter' || code === 'NumpadEnter') {
      this.ear.impulse = 0.25;
      this.tailFlick = 0.6;
    }
  }

  keyUp(code) {
    const h = this.held.get(code);
    if (!h) return;
    this.held.delete(code);
    const pc = this.paws[h.paw];
    if (pc.code === code) pc.releasedAt = this.t;
  }

  onClick({ button }) {
    this.wake();
    this.special = null;
    this.mouse.activity = T.mouseHold;
    this.mouse.click = 1;
    this.mouse.button = button || 'left';
    if (button === 'right') this.questionTilt = 0.6;
  }

  onWheel() {
    this.wake();
    this.mouse.activity = T.mouseHold;
    this.mouse.wheel = 1;
  }

  onBoop() {
    this.wake();
    this.special = null;
    this.happy = 1.2;
    this.squash = 1;
    this.addParticle('heart', this.rand(115, 145), 70, this.rand(-10, 10), -40, 1.3, this.rand(0.9, 1.15));
  }

  onPat({ on, side = 0 }) {
    if (on) this.wake();
    this.patting = !!on;
    this.patSide = clamp(Number(side) || 0, -1, 1);
    this.special = null;
  }

  onCursor({ dx, dy, nx, ny }) {
    if (!Number.isFinite(dx) || !Number.isFinite(dy)) return;
    const now = this.t;
    if (this.cursor) {
      const dtc = Math.max(1 / 240, now - this.cursor.at);
      const d = Math.hypot(dx - this.cursor.dx, dy - this.cursor.dy);
      this.cursorSpeed = Math.max(this.cursorSpeed * 0.7, d / dtc);
      if (d > 40) this.wake();
      if (d > 2.5 && !this.sleeping) this.mouse.activity = T.mouseHold;
    }
    if (Number.isFinite(nx) && Number.isFinite(ny)) {
      this.mouse.nx = clamp(nx, 0, 1);
      this.mouse.ny = clamp(ny, 0, 1);
    }
    this.cursor = { dx, dy, at: now };
  }

  addParticle(kind, x, y, vx, vy, life, size = 1) {
    this.particles.push({ kind, x, y, vx, vy, life, size, age: 0, seed: this.random() * 6.28 });
    if (this.particles.length > 30) this.particles.shift();
  }

  // ------------------------------------------------------------------ patas

  /** Dónde quiere estar cada pata ahora mismo, según lo que está pasando. */
  desiredPaw(side, tx, mouseGripPos, headWorld) {
    const pc = this.paws[side];
    const mp = mousePaw(this.settings.mouseHand);
    if (pc.code && this.held.has(pc.code)) {
      return { mode: 'key', pos: keyCenter(pc.key), press: 1 };
    }
    if (pc.key && this.t - pc.releasedAt < T.hover && pc.releasedAt >= pc.lastKeyAt) {
      const c = keyCenter(pc.key);
      return { mode: 'hover', pos: { x: c.x, y: c.y - 6 }, press: 0 };
    }
    const sp = this.special;
    if (sp?.kind === 'groom' && side === (mp === 'R' ? 'L' : 'R') && headWorld) {
      return { mode: 'groom', pos: { x: headWorld.x + (side === 'L' ? 6 : -6), y: headWorld.y + 30 }, press: 0 };
    }
    if (side === mp && this.mouse.activity > 0) {
      return { mode: 'mouse', pos: mouseGripPos, press: this.mouse.click };
    }
    if (this.t - this.lastTypingAt < T.ready) {
      return { mode: 'ready', pos: applyTx(tx, RIG.ready[side]), press: 0 };
    }
    return { mode: 'rest', pos: { ...REST[side] }, press: 0 };
  }

  updatePaw(side, want, dt) {
    const pc = this.paws[side];
    const changed = want.mode !== pc.mode || (want.mode === 'key' && pc.targetCode !== pc.code);
    if (changed) {
      const from = { ...pc.pos };
      const d = dist(from, want.pos);
      const durByMode = { key: 0.06 + d / 1100, hover: 0.06, mouse: 0.24, ready: 0.16, rest: 0.4, groom: 0.35 };
      pc.from = from;
      pc.p = 0;
      pc.dur = clamp(durByMode[want.mode] ?? 0.2, 0.05, 0.45);
      // Arco: al saltar entre teclas o ir al ratón la pata se levanta un poco.
      pc.arc = want.mode === 'key' || want.mode === 'mouse' ? Math.min(13, d * 0.28) : 0;
      pc.mode = want.mode;
      pc.targetCode = pc.code;
    }
    pc.p = Math.min(1, pc.p + dt / pc.dur);
    const e = easeInOutCubic(pc.p);
    // El destino puede moverse (ratón, pecho que respira): se interpola hacia la posición viva.
    pc.pos = {
      x: pc.from.x + (want.pos.x - pc.from.x) * e,
      y: pc.from.y + (want.pos.y - pc.from.y) * e - pc.arc * Math.sin(Math.PI * pc.p),
    };
    const arrived = pc.p >= 1;
    pc.press = approach(pc.press, arrived ? want.press : 0, 38, dt);
    pc.tap = Math.max(0, pc.tap - dt * 7);
  }

  // ------------------------------------------------------------------ fotograma

  update(dtReal) {
    const dt = clamp(dtReal, 0, 0.1) * clamp(this.settings.animationSpeed || 1, 0.1, 3);
    this.t += dt;
    if (!this.patting) this.idle += dt;
    const tr = this.traits;

    // Liberaciones automáticas (modo privacidad).
    if (this.autoRelease.length) {
      const due = this.autoRelease.filter((a) => a.at <= this.t);
      this.autoRelease = this.autoRelease.filter((a) => a.at > this.t);
      for (const a of due) this.keyUp(a.code);
    }

    // Sueño.
    const sleepAfter = this.settings.sleepAfterSeconds;
    if (!this.sleeping && sleepAfter > 0 && this.idle > sleepAfter / (tr.sleepiness || 1)) {
      this.sleeping = true;
      this.special = null;
      this.mouse.activity = 0;
      this.nextZ = this.t + 1.2;
    }
    this.sleepAmt = approach(this.sleepAmt, this.sleeping ? 1 : 0, this.sleeping ? 1.6 : 7, dt);
    if (this.sleeping && this.t > this.nextZ) {
      this.nextZ = this.t + 1.7;
      this.addParticle('zzz', 168, 92, 9, -20, 2.6, this.rand(0.75, 1.05));
    }

    // Reacciones que se desvanecen.
    this.energy = Math.max(0, this.energy - dt * 0.8);
    this.happy = Math.max(0, this.happy - dt);
    this.surprise = Math.max(0, this.surprise - dt);
    this.shake = Math.max(0, this.shake - dt);
    this.questionTilt = Math.max(0, this.questionTilt - dt);
    this.cursorSpeed *= Math.exp(-dt * 4);
    this.tailFlick *= Math.exp(-dt * 3);
    this.bob *= Math.exp(-dt * 14);
    this.squash *= Math.exp(-dt * 7);

    // Caricia mantenida: ronronea.
    this.pat = approach(this.pat, this.patting ? 1 : 0, 7, dt);
    if (this.patting && this.t > this.nextPurr) {
      this.nextPurr = this.t + 0.9;
      this.addParticle('note', this.rand(160, 190), 96, 10, -28, 1.3, this.rand(0.8, 1));
    }

    // Ratón del gato.
    const m = this.mouse;
    m.activity = Math.max(0, m.activity - dt);
    m.sx = approach(m.sx, m.nx, 14, dt);
    m.sy = approach(m.sy, m.ny, 14, dt);
    m.click = Math.max(0, m.click - dt * 5);
    m.wheel = Math.max(0, m.wheel - dt * 3);
    m.wheelSpin += m.wheel * dt * 16;
    const hand = this.settings.mouseHand === 'left' ? 'left' : 'right';
    const mousePos = mousePosition(hand, m.sx, m.sy);

    // Teclas iluminadas: encendidas mientras se mantienen, se apagan suavemente al soltar.
    for (const [code, g] of this.glow) {
      if (this.held.has(code)) g.alpha = 1;
      else g.alpha -= dt * 4;
      if (g.alpha <= 0) this.glow.delete(code);
    }

    // Animaciones especiales de reposo.
    if (!this.special && !this.sleeping && !this.patting && this.idle > 3 && this.t > this.nextSpecial) {
      const pool = (tr.quirks?.length ? tr.quirks : ['earTwitch', 'lookAround']).filter((q) => SPECIALS.includes(q));
      if (pool.length) {
        const kind = pool[Math.floor(this.random() * pool.length)];
        this.special = { kind, start: this.t, dur: SPECIAL_DURATION[kind], dir: this.random() < 0.5 ? -1 : 1 };
      }
      this.nextSpecial = this.t + this.rand(7, 14);
    }
    const sp = this.special;
    const spP = sp ? (this.t - sp.start) / sp.dur : 0;
    if (sp && spP >= 1) this.special = null;
    const is = (kk) => this.special && this.special.kind === kk;

    // Respiración (más lenta y profunda al dormir).
    const breath = Math.sin(this.t * Math.PI * 2 * (0.3 - this.sleepAmt * 0.1)) * (1 + this.sleepAmt * 0.6);

    // Cuerpo: transformación con la inclinación del fotograma anterior.
    const reachDir = hand === 'left' ? 1 : -1;
    const crouch = this.sleepAmt * 0.7 + Math.max(0, Math.abs(this.lean) - 0.25) * 0.8;
    const tx = bodyTransform({ lean: this.lean, crouch, breath, squash: this.squash, reach: this.reach, reachDir });
    const head0 = applyTx(tx, RIG.head);

    // Patas.
    const grip = mouseGrip(mousePos);
    for (const side of ['L', 'R']) this.updatePaw(side, this.desiredPaw(side, tx, grip, head0), dt);
    const { L, R } = this.paws;

    // Estirarse hacia el ratón: todo el tronco acompaña a la pata. Muelle con un pequeño
    // rebote (amortiguación < 1) para que el gesto tenga inercia y no parezca mecánico.
    const mp = this.paws[mousePaw(this.settings.mouseHand)];
    const reachTarget = mp.mode === 'mouse' ? 1 : 0;
    const k = 140;
    const damping = 2 * Math.sqrt(k) * 0.72;
    this.reachVel += (k * (reachTarget - this.reach) - damping * this.reachVel) * dt;
    this.reach = clamp(this.reach + this.reachVel * dt, -0.1, 1.12);

    // Inclinación al teclear: el tronco acompaña a las patas que están en el teclado
    // (la del ratón ya la cubre el estiramiento).
    const offL = L.mode === 'mouse' ? 0 : L.pos.x - REST.L.x;
    const offR = R.mode === 'mouse' ? 0 : R.pos.x - REST.R.x;
    const leanTarget = clamp((offL + offR) / 250, -0.85, 0.85);
    this.lean = approach(this.lean, leanTarget, 9, dt);

    // Parpadeo.
    if (this.blinkStart < 0 && this.t > this.nextBlink) {
      this.blinkStart = this.t;
      const [a, b] = tr.blinkInterval || [2, 6];
      this.nextBlink = this.t + this.rand(a, b);
      if (this.random() < 0.15) this.nextBlink = this.t + 0.3; // parpadeo doble
    }
    let blink = 0;
    if (this.blinkStart >= 0) {
      const p = (this.t - this.blinkStart) / this.blinkDur;
      if (p >= 1) this.blinkStart = -1;
      else blink = 1 - Math.abs(p * 2 - 1);
    }
    if (is('slowBlink')) blink = Math.max(blink, clamp(bell(spP) * 1.25, 0, 1));
    if (this.surprise > 0) blink = 0;

    // Mirada: al teclear mira la tecla; si no, el cursor; si no, curiosea.
    let target;
    if (this.t - this.lastTypingAt < 0.7 && this.lastKey) {
      const kc = keyCenter(this.lastKey);
      target = { x: clamp((kc.x - head0.x) / 140, -1, 1), y: 0.85 };
    } else if (this.cursor && this.settings.mouseFollowEnabled) {
      target = { x: clamp(this.cursor.dx / 360, -1, 1), y: clamp(this.cursor.dy / 260, -1, 1) };
    } else {
      if (this.t > this.nextWander) {
        this.wanderTarget = { x: this.rand(-0.45, 0.45), y: this.rand(-0.1, 0.35) };
        this.nextWander = this.t + this.rand(2.5, 6);
      }
      target = this.wanderTarget;
    }
    if (is('lookAround')) target = { x: Math.sin(spP * Math.PI * 2) * 0.85 * sp.dir, y: -0.05 };
    if (is('daydream')) target = { x: 0, y: -0.1 };
    this.look.x = approach(this.look.x, target.x, 10, dt);
    this.look.y = approach(this.look.y, target.y, 10, dt);

    // Pupilas: se dilatan con el cursor rápido y se redondean si está cerca.
    const curious = clamp((this.cursorSpeed - 900) / 2500, 0, 1);
    const near = this.cursor ? clamp(1 - Math.hypot(this.cursor.dx, this.cursor.dy) / 200, 0, 1) : 0;
    this.pupil = approach(this.pupil, 1 + curious * 0.4 + near * 0.25, 6, dt);
    this.pupilRound = approach(this.pupilRound, Math.max(near, curious * 0.6, this.surprise > 0 ? 0.8 : 0), 6, dt);

    // Orejas.
    this.ear.impulse *= Math.exp(-dt * 5);
    const twitch = is('earTwitch') ? Math.sin(spP * Math.PI * 5) * 0.26 * (1 - spP) : 0;
    const perk = this.surprise > 0 ? -0.1 : 0;
    const earBase = perk + this.sleepAmt * 0.16 + this.pat * 0.2 + (is('yawn') ? 0.08 * bell(spP) : 0);
    const flick = Math.sin(this.t * 40) * this.ear.impulse;
    this.ear.l = approach(this.ear.l, earBase, 10, dt);
    this.ear.r = approach(this.ear.r, earBase, 10, dt);

    // Cola.
    const swing = tr.tailSwing || 1;
    this.tailPhase += dt * (1.2 + this.energy * 2.2 + this.pat * 0.6) * (0.75 + swing * 0.25) * (1 - this.sleepAmt * 0.6);
    const tailAmp = (0.5 * swing + this.energy * 0.5 + this.pat * 0.25) * (1 - this.sleepAmt * 0.75);
    const tailFlick = this.tailFlick + (is('tailFlick') ? Math.sin(spP * Math.PI * 3) * 0.9 * (1 - spP) : 0);

    // Cabeza: acompaña la inclinación, mira, se apoya en la mano al acariciarla.
    const rub = this.pat * Math.sin(this.t * 4.2) * 0.04;
    let tilt = this.look.x * 0.05 + this.lean * 0.1 + rub + Math.max(0, this.reach) * reachDir * 0.06;
    if (is('headTilt')) tilt += 0.2 * sp.dir * clamp(bell(spP) * 1.5, 0, 1);
    tilt += this.questionTilt > 0 ? 0.2 * Math.min(1, this.questionTilt * 3) : 0;
    tilt += this.sleepAmt * 0.1;
    tilt += this.pat * 0.17 * (this.patSide || 1);
    const shakeX = this.shake > 0 ? Math.sin(this.t * 34) * 5 * Math.min(1, this.shake * 2.5) : 0;
    const headX = this.look.x * 4 + shakeX + this.pat * this.patSide * 3;
    const headY = this.look.y * 2.5 + breath * 0.8 + this.bob * 1.8 + this.sleepAmt * 9 - this.pat * 3
      + (is('groom') ? 3 * bell(spP) : 0);

    // Expresión.
    let eyeMode = 'open';
    let mouth = 'w';
    if (this.sleepAmt > 0.5) eyeMode = 'closed';
    else if (this.happy > 0 || this.pat > 0.4) { eyeMode = 'happy'; mouth = 'smile'; }
    else if (this.surprise > 0) eyeMode = 'wide';
    const yawn = is('yawn') ? bell(spP) : 0;
    if (yawn > 0.45) eyeMode = 'closed';
    const groomAmt = is('groom') ? clamp(bell(spP) * 1.6, 0, 1) : 0;
    if (groomAmt > 0.5) eyeMode = 'happy';
    const tongue = groomAmt > 0.6 ? 0.5 + 0.5 * Math.sin(this.t * 14) : 0;

    // Partículas.
    for (const p of this.particles) {
      p.age += dt;
      p.x += (p.vx + (p.kind === 'zzz' ? Math.sin(p.age * 3 + p.seed) * 10 : 0)) * dt;
      p.y += p.vy * dt;
    }
    this.particles = this.particles.filter((p) => p.age < p.life);

    const keys = [];
    for (const [code, g] of this.glow) {
      keys.push({ code, alpha: clamp(g.alpha, 0, 1), down: this.held.has(code), ...chibiGrid(g.key) });
    }

    return {
      t: this.t,
      breath,
      lean: this.lean,
      reach: Math.max(0, this.reach),
      crouch,
      squash: this.squash,
      hop: 0,
      headX,
      headY,
      headTilt: tilt,
      lookX: this.look.x,
      lookY: this.look.y,
      pupil: this.pupil,
      pupilRound: this.pupilRound,
      blink,
      eyeMode,
      mouth,
      yawn,
      tongue,
      earL: this.ear.l + twitch * 0.3 + flick * 0.4,
      earR: this.ear.r + twitch + flick,
      tailPhase: this.tailPhase,
      tailAmp,
      tailFlick,
      sleep: this.sleepAmt,
      sleeping: this.sleeping,
      pat: this.pat,
      patSide: this.patSide,
      shake: this.shake,
      paws: {
        L: { x: L.pos.x, y: L.pos.y, press: L.press, mode: L.mode },
        R: { x: R.pos.x, y: R.pos.y, press: R.press, mode: R.mode },
      },
      mouse: { ...mousePos, click: m.click, button: m.button, wheelSpin: m.wheelSpin, hand },
      layout: this.settings.keyboardLayout,
      keys,
      particles: this.particles,
      // Compatibilidad con el estilo chibi (patas que golpean y acicalado).
      pawL: R.tap,
      pawR: L.tap,
      groom: groomAmt,
    };
  }
}
