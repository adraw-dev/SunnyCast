// Estilos "2D" y "3D": adaptador entre SunnyCast y el motor de animación de vendor/engine
// (licencia MIT, compilado con `npm run build:engine`).
//
// Traduce nuestros eventos (KeyboardEvent.code, cursor normalizado, clics, rueda, caricias)
// a la API del motor y nuestros gatos (src/shared/cats) a sus "skins". El motor dibuja en su
// propio <canvas> (2D o WebGL) con fondo transparente, así que sirve igual para OBS.
// En 2D, el motor llama a onHeadBack/onHeadFront con el lienzo ya colocado en el espacio de
// la cabeza: ahí dibujamos nuestros accesorios (sombreros, gafas, collares...), y a
// onKeyboardBack/onKeyboardFront en el espacio del teclado: ahí va la luz RGB.
// En 3D, los accesorios son modelos three.js montados en el gato y la luz RGB colorea las
// teclas del motor (engine3dExtras.js); ambos se actualizan justo antes de cada render.

import { mix, shade } from './color.js';
import { lightAt, isLit } from './rgb.js';
import { Accessories3D, Rgb3D } from './engine3dExtras.js';

/** KeyboardEvent.code → código de tecla virtual de Windows (lo que espera el motor). */
export const CODE_TO_VK = (() => {
  const m = {
    Backspace: 0x08, Tab: 0x09, Enter: 0x0d, NumpadEnter: 0x0d, ShiftLeft: 0xa0, ShiftRight: 0xa1,
    ControlLeft: 0xa2, ControlRight: 0xa3, AltLeft: 0xa4, AltRight: 0xa5, Pause: 0x13, CapsLock: 0x14,
    Escape: 0x1b, Space: 0x20, PageUp: 0x21, PageDown: 0x22, End: 0x23, Home: 0x24, ArrowLeft: 0x25,
    ArrowUp: 0x26, ArrowRight: 0x27, ArrowDown: 0x28, PrintScreen: 0x2c, Insert: 0x2d, Delete: 0x2e,
    MetaLeft: 0x5b, MetaRight: 0x5c, ContextMenu: 0x5d, NumpadMultiply: 0x6a, NumpadAdd: 0x6b,
    NumpadSubtract: 0x6d, NumpadDecimal: 0x6e, NumpadDivide: 0x6f, NumLock: 0x90, ScrollLock: 0x91,
    Semicolon: 0xba, Equal: 0xbb, Comma: 0xbc, Minus: 0xbd, Period: 0xbe, Slash: 0xbf, Backquote: 0xc0,
    BracketLeft: 0xdb, Backslash: 0xdc, BracketRight: 0xdd, Quote: 0xde, IntlBackslash: 0xe2,
  };
  for (let i = 0; i < 26; i++) m[`Key${String.fromCharCode(65 + i)}`] = 65 + i;
  for (let i = 0; i < 10; i++) {
    m[`Digit${i}`] = 0x30 + i;
    m[`Numpad${i}`] = 0x60 + i;
  }
  for (let i = 1; i <= 24; i++) m[`F${i}`] = 0x6f + i;
  return m;
})();

const EAR_SHAPES = { pointy: 'cat', round: 'round', folded: 'folded' };

/** Convierte un gato de SunnyCast en una "skin" del motor. */
export function catToSkin(cat, eyes = {}) {
  const c = cat.colors || {};
  const p = cat.pattern || { type: 'solid' };
  const fur = c.fur;
  const outline = c.outline || shade(fur, 0.45);
  const iris = eyes.color || c.iris || '#f2c94c';
  const skin = {
    id: `sunnycast-${cat.id}`,
    name: cat.name,
    builtin: false,
    furColor: fur,
    furSecondaryColor: shade(fur, 0.06),
    outlineColor: outline,
    pattern: 'solid',
    earShape: EAR_SHAPES[cat.ears] || 'cat',
    earInnerColor: c.innerEar,
    eyeColorTop: shade(iris, 0.2),
    eyeColorBottom: mix(iris, '#ffffff', 0.3),
    eyeCatchlight: true,
    noseColor: c.nose,
    blushColor: '#f492a6',
    whiskerColor: c.whisker,
    pawColor: c.paw || fur,
    armColor: fur,
    tailColor: cat.tail?.color || fur,
    tailTipColor: cat.tail?.tip || undefined,
    tailFluffy: cat.tail?.style === 'fluffy',
    tailStripes: Boolean(cat.tail?.rings) || p.type === 'tabby',
  };
  if (eyes.shape === 'almond') skin.eyeAspect = 0.78;
  switch (p.type) {
    case 'tabby':
      Object.assign(skin, { pattern: 'tabby', stripeColor: p.color });
      break;
    case 'tuxedo':
      Object.assign(skin, { pattern: 'tuxedo', bellyBibColor: p.color, pawColor: c.paw || p.color });
      break;
    case 'calico': {
      const patches = (p.patches || []).map((x) => x.color);
      Object.assign(skin, { pattern: 'calico', calicoPatchColor: patches[0], flankColor: patches[1] || patches[0] });
      break;
    }
    case 'points':
      Object.assign(skin, {
        pattern: 'siamese', maskColor: p.color, earOuterColor: p.color, tailColor: p.color,
        pawColor: c.paw || p.color, armColor: mix(fur, p.color, 0.35),
      });
      break;
    case 'patched':
      // Blanco con gorro y manto atigrados (Sunny): el patrón "bicolor" del motor.
      Object.assign(skin, {
        pattern: 'bicolor', maskColor: p.color, flankColor: p.color, foreheadBridgeColor: mix(p.color, fur, 0.5),
        bellyBibColor: fur, earOuterColor: p.color, stripeColor: p.stripes,
        tailColor: cat.tail?.color || p.color, tailStripes: true,
      });
      break;
    default:
      if (c.belly) skin.bellyBibColor = c.belly;
  }
  return skin;
}

/** Trapecio con esquinas redondeadas (el contorno del teclado del motor 2D). */
function roundedTrapezoid(ctx, topHalfW, botHalfW, yTop, yBot, r) {
  ctx.beginPath();
  ctx.moveTo(-topHalfW + r, yTop);
  ctx.lineTo(topHalfW - r, yTop);
  ctx.quadraticCurveTo(topHalfW, yTop, topHalfW, yTop + r);
  ctx.lineTo(botHalfW, yBot - r);
  ctx.quadraticCurveTo(botHalfW, yBot, botHalfW - r, yBot);
  ctx.lineTo(-botHalfW + r, yBot);
  ctx.quadraticCurveTo(-botHalfW, yBot, -botHalfW, yBot - r);
  ctx.lineTo(-topHalfW, yTop + r);
  ctx.quadraticCurveTo(-topHalfW, yTop, -topHalfW + r, yTop);
  ctx.closePath();
}

let modulePromise = null;
export function loadEngine() {
  modulePromise ||= import('../vendor/engine/engine.js');
  return modulePromise;
}

/**
 * Vista del motor asociada a un <canvas> de SunnyCast: crea un <canvas> hermano que lo sustituye
 * mientras el estilo del motor está activo. kind: '2d' | '3d'.
 */
export class EngineView {
  constructor(hostCanvas, kind = '2d', { fill = null } = {}) {
    this.kind = kind;
    this.host = hostCanvas;
    // El motor mide su lienzo a partir del elemento padre: le damos un contenedor propio con
    // exactamente el tamaño que debe ocupar (toda la ventana, o 21:22 dentro del menú).
    this.wrap = document.createElement('div');
    const fills = fill ?? hostCanvas.parentElement === document.body;
    this.wrap.style.cssText = fills
      ? 'position:relative;width:100%;height:100%;display:none'
      : 'position:relative;width:100%;aspect-ratio:21 / 22;display:none';
    this.canvas = document.createElement('canvas');
    this.canvas.style.cssText = 'display:block;width:100%;height:100%';
    this.wrap.append(this.canvas);
    hostCanvas.insertAdjacentElement('afterend', this.wrap);
    this.engine = null;
    this.audio = null;
    this.headBack = null; // (ctx) => void, sólo en 2D
    this.headFront = null;
    this.visible = false;
    this.lastSkinKey = '';
    this.petTimer = 0;
    this.light = 'wave'; // modo de la luz RGB del teclado
    this.lastKeyAt = -1e9; // para el modo reactivo
    this.poseSource = null; // () => pose del animador de SunnyCast (mirada y parpadeo de accesorios)
    this.images = null; // imágenes de accesorios basados en archivo
    this.acc3d = null;
    this.rgb3d = null;
    this.ready = loadEngine().then((mod) => {
      if (kind === '3d') {
        this.engine = new mod.CatEngine3D(this.canvas, { embedded: false });
        this.engine.setRenderStyle('3d');
        this.acc3d = new Accessories3D(mod.THREE, this.engine);
        this.rgb3d = new Rgb3D(mod.THREE, this.engine);
        const scene = this.engine.scene;
        const before = scene.onBeforeRender;
        scene.onBeforeRender = (...args) => {
          before.apply(scene, args);
          this.tick3d();
        };
      } else {
        this.engine = new mod.CatEngine2D(this.canvas, { embedded: false });
        this.engine.fitMode = 'contain'; // la escena llena su lienzo a cualquier tamaño
        this.engine.classicKeyboard = true; // teclado con el acabado del estilo clásico
        this.engine.onHeadBack = (ctx) => this.headBack?.(ctx);
        this.engine.onHeadFront = (ctx) => this.headFront?.(ctx);
        this.engine.onKeyboardBack = (ctx, g) => this.drawRgb2D(ctx, g, false);
        this.engine.onKeyboardFront = (ctx, g) => this.drawRgb2D(ctx, g, true);
      }
      this.engine.setEyeGazeMode?.('screen');
      this.audio = mod.catAudio;
      if (this.pendingConfig) this.applyConfig(this.pendingConfig);
      if (this.visible) this.engine.start();
      return this;
    });
    this.ready.catch((err) => console.error('[sunnycast] No se pudo cargar el motor:', err));
    this.onResize = () => this.engine?.resize();
    window.addEventListener('resize', this.onResize);
  }

  show(visible) {
    this.visible = visible;
    this.wrap.style.display = visible ? 'block' : 'none';
    if (visible) this.host.style.display = 'none';
    if (!this.engine) return;
    if (visible) {
      this.engine.resize();
      this.engine.start();
    } else {
      this.engine.stop();
    }
  }

  applyConfig(cfg) {
    this.pendingConfig = cfg;
    const e = this.engine;
    if (!e) return;
    const skinKey = `${cfg.cat?.id}|${cfg.eyes?.color}|${cfg.eyes?.shape}`;
    if (cfg.cat && skinKey !== this.lastSkinKey) {
      const skin = catToSkin(cfg.cat, cfg.eyes || {});
      if (this.kind === '3d') {
        if (this.lastSkinKey) e.transitionToSkin(skin);
        else e.setCatSkin(skin);
      } else {
        e.setCatAppearance(skin.id, skin);
      }
      this.lastSkinKey = skinKey;
    }
    e.setKeyboardConfig(cfg.keyboardModel || '65', 'cat', false);
    e.setPrivacyMode(Boolean(cfg.privacyMode));
    e.setChromaKeyBg(cfg.background && cfg.background !== 'transparent' ? cfg.background : null);
    e.setHeadphones(Boolean(cfg.headphones));
    if (this.kind === '3d') {
      e.setCollar(cfg.collar || 'none');
      this.acc3d.set(cfg.accessories || [], this.images);
    } else {
      e.hideEars = Boolean(cfg.hideEars);
    }
    this.light = cfg.keyboardLight || 'off';
    // Burbujas con la letra pulsada: en directo revelarían lo que escribes, así que
    // sólo se muestran si se activan expresamente (y nunca en modo privacidad).
    e.showKeyBubbles = Boolean(cfg.keyBubbles) && !cfg.privacyMode;
    this.audio?.setEnabled(Boolean(cfg.sounds));
    e.resize();
  }

  /** Eventos de SunnyCast → API del motor. */
  dispatch(ev) {
    const e = this.engine;
    if (!e || !ev) return;
    switch (ev.type) {
      case 'key': {
        if (!ev.code) {
          e.onPrivacyTyping(); // modo privacidad: sólo sabemos que se escribe
          if (ev.down !== false) this.lastKeyAt = performance.now();
          break;
        }
        const vk = CODE_TO_VK[ev.code];
        if (vk === undefined) break;
        if (ev.down !== false) this.lastKeyAt = performance.now();
        if (ev.down === false) e.onKeyUp(vk);
        else e.onKeyDown(vk, false, false);
        break;
      }
      case 'cursor':
        if (Number.isFinite(ev.nx) && Number.isFinite(ev.ny)) e.onGlobalMouseMove(ev.nx, ev.ny);
        break;
      case 'click': {
        const btn = ev.button || 'left';
        e.onMouseDown(btn);
        setTimeout(() => e.onMouseUp(btn), 90);
        break;
      }
      case 'wheel':
        e.onMouseWheel((ev.dir || 1) * 100);
        break;
      case 'boop':
        if (Number.isFinite(ev.clientX)) e.onCatTapAtClientPoint(ev.clientX, ev.clientY);
        else e.applyRemoteTap('head');
        break;
      case 'pat':
        clearInterval(this.petTimer);
        if (ev.on) {
          const pet = () => e.applyRemotePet('head', Number(ev.side) || 0);
          pet();
          this.petTimer = setInterval(pet, 200);
        }
        break;
      default:
        break;
    }
  }

  /** 3D: justo antes de cada render, accesorios (mirada, parpadeo, cuello) y luz RGB. */
  tick3d() {
    try {
      this.acc3d?.update(this.poseSource?.() || {});
      this.rgb3d?.update(this.light, performance.now() / 1000);
    } catch (err) {
      if (!this.tickFailed) console.error('[sunnycast] Error al animar los extras 3D:', err);
      this.tickFailed = true;
    }
  }

  /**
   * 2D: luz RGB del teclado. El motor nos llama con el lienzo en el espacio del teclado
   * (origen en su centro; arriba, el borde del lado del gato). Detrás: resplandor sobre la
   * mesa. Delante: teclas teñidas por la luz y una tira LED en el borde que mira hacia ti.
   */
  drawRgb2D(ctx, g, front) {
    const mode = this.light;
    const lit = isLit(mode) && !this.engine?.privacyMode;
    const now = performance.now();
    const t = now / 1000;
    // Teclado clásico: la tecla pulsada toma el color de la luz (si no, ámbar).
    if (!front && this.engine) this.engine.classicPressColor = lit ? lightAt(mode, 0.5, 0.5, t, 1).color : null;
    if (!lit) return;
    const classic = Boolean(this.engine?.classicKeyboard);
    const pulse = Math.exp(-(now - this.lastKeyAt) / 280);
    const { topHalfW: tw, botHalfW: bw, halfH: hh } = g;
    const gradient = (x0, y0, x1, y1, whiten = 0) => {
      const gr = ctx.createLinearGradient(x0, y0, x1, y1);
      let k = 0;
      const n = 9;
      for (let i = 0; i < n; i++) {
        const u = i / (n - 1);
        const l = lightAt(mode, u, 0.5, t, pulse);
        k += l.k;
        gr.addColorStop(u, whiten ? mix(l.color, '#ffffff', whiten) : l.color);
      }
      return { gr, k: k / n };
    };
    ctx.save();
    if (!front) {
      // Resplandor en la mesa: capas cada vez más amplias y tenues alrededor del chasis.
      const { gr, k } = gradient(-bw, 0, bw, 0);
      ctx.fillStyle = gr;
      for (let i = 6; i >= 1; i--) {
        const grow = i * 2.4;
        ctx.globalAlpha = 0.075 * k;
        roundedTrapezoid(ctx, tw + grow, bw + grow, -hh - grow * 0.6, hh + grow * 1.1, 8 + grow);
        ctx.fill();
      }
    } else {
      ctx.save();
      roundedTrapezoid(ctx, tw - 5, bw - 5, -hh + 4, hh - 4, 3.5);
      ctx.clip();
      if (classic) {
        // Teclado clásico: la luz asoma entre las teclas y por sus laterales ('lighten' sólo
        // aclara lo oscuro: la base y los laterales), y apenas tiñe las caras crema.
        const back = gradient(-bw, -hh, bw, hh);
        ctx.globalCompositeOperation = 'lighten';
        ctx.globalAlpha = Math.min(1, 0.7 * back.k);
        ctx.fillStyle = back.gr;
        ctx.fillRect(-bw, -hh, bw * 2, hh * 2);
        const tint = gradient(-bw, -hh, bw, hh, 0.4);
        ctx.globalCompositeOperation = 'multiply';
        ctx.globalAlpha = 0.14 * tint.k;
        ctx.fillStyle = tint.gr;
        ctx.fillRect(-bw, -hh, bw * 2, hh * 2);
      } else {
        // Teclas: multiplicar tiñe las teclas blancas y conserva letras y sombras.
        const tint = gradient(-bw, -hh, bw, hh, 0.18);
        ctx.globalCompositeOperation = 'multiply';
        ctx.globalAlpha = Math.min(1, 0.85 * tint.k);
        ctx.fillStyle = tint.gr;
        ctx.fillRect(-bw, -hh, bw * 2, hh * 2);
      }
      ctx.restore();
      // Tira LED en el borde delantero del chasis.
      const strip = gradient(-bw, 0, bw, 0);
      ctx.globalAlpha = 0.45 + 0.55 * strip.k;
      ctx.strokeStyle = strip.gr;
      ctx.lineCap = 'round';
      ctx.lineWidth = 1.8;
      ctx.shadowColor = lightAt(mode, 0.5, 0.5, t, pulse).color;
      ctx.shadowBlur = 5;
      ctx.beginPath();
      ctx.moveTo(-bw + 9, hh - 1.7);
      ctx.lineTo(bw - 9, hh - 1.7);
      ctx.stroke();
    }
    ctx.restore();
  }

  /** ¿Qué hay bajo el puntero? 'head', 'body' o null (para arrastrar y acariciar). */
  hit(clientX, clientY) {
    const e = this.engine;
    if (!e) return null;
    const zone = e.hitTestCatZoneAtClientPoint(clientX, clientY);
    if (zone === 'head' || zone === 'chin' || zone === 'nose') return 'head';
    if (zone) return 'body';
    return e.hitTestKeyAtClientPoint(clientX, clientY) ? 'body' : null;
  }

  destroy() {
    window.removeEventListener('resize', this.onResize);
    clearInterval(this.petTimer);
    this.engine?.dispose?.();
    this.wrap.remove();
  }
}
