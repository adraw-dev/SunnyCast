// Conecta animador + renderer con un <canvas>: bucle de animación, escalado (DPI),
// borde tipo "sticker" opcional y fondo (transparente o croma).
// Lo usan la ventana del gato, la vista previa del menú y la página de OBS.
//
// Estilos propios ("clásico" y "chibi"): los dibuja renderer.js / fullBodyRenderer.js.
// Estilos "2D" y "3D": los dibuja el motor de vendor/engine (engineView.js); en 2D además
// pintamos nuestros accesorios sobre su cabeza mediante sus ganchos onHeadBack/onHeadFront,
// y en 3D se montan como modelos 3D (engine3dExtras.js). La pose de nuestro animador les da
// la mirada y el parpadeo (los ojos del gorrito de ranita).

import { Animator } from './animator.js';
import { getStyle, DEFAULT_STYLE, STYLES } from './styles.js';
import { EngineView } from './engineView.js';
import { HEAD_ANCHORS } from './geometry.js';
import { drawAccessory } from './accessoryRenderer.js';
import { getCat } from '../cats/index.js';
import { ACCESSORIES, resolveAccessories } from '../accessories/index.js';

const SHARED_ROOT = new URL('../', import.meta.url);

// Correspondencia entre el espacio de cabeza del motor 2D y el nuestro (±74 de ancho,
// coronilla en y = -60): mismo origen, algo más pequeño.
const ENGINE_HEAD = { scale: 0.86, dx: 0, dy: -2 };

/** Precarga las imágenes de los accesorios basados en archivo. */
function loadAccessoryImages() {
  const images = new Map();
  for (const acc of ACCESSORIES) {
    if (!acc.image || images.has(acc.image)) continue;
    const img = new Image();
    img.onerror = () => console.error(`[sunnycast] No se pudo cargar la imagen del accesorio "${acc.id}": ${acc.image}`);
    img.src = new URL(acc.image, SHARED_ROOT).href;
    images.set(acc.image, img);
  }
  return images;
}

/**
 * @param {HTMLCanvasElement} canvas
 * @param {{autoStart?: boolean, crop?: 'head'|{x:number,y:number,w:number,h:number}, pixelSize?: {width:number,height:number}, allowEngine?: boolean}} options
 *   crop: zona del espacio de diseño a mostrar (por defecto, todo el gato; 'head' = sólo la cabeza).
 *   pixelSize: resolución fija del lienzo (miniaturas que se dibujan aunque estén ocultas).
 *   allowEngine: si es false, los estilos del motor (2D/3D) se dibujan con el estilo clásico
 *                (miniaturas: así no se crea una instancia del motor por tarjeta).
 */
export function createPetView(canvas, {
  autoStart = true, crop = null, pixelSize = null, allowEngine = true,
} = {}) {
  const engineAllowed = allowEngine;
  const ctx = canvas.getContext('2d');
  const layer = document.createElement('canvas');
  const layerCtx = layer.getContext('2d');
  const silhouette = document.createElement('canvas');
  const silCtx = silhouette.getContext('2d');
  const images = loadAccessoryImages();

  const state = {
    cat: getCat(null),
    style: getStyle(DEFAULT_STYLE),
    accessories: [],
    showKeyboard: true,
    sticker: { enabled: false, color: '#ffffff', width: 4 },
    background: null, // null = transparente; '#00ff00' = croma
    eyes: { color: null, shape: 'round' },
    keyboardLight: 'wave',
  };
  const animator = new Animator(state.cat);
  let raf = 0;
  let last = 0;
  let pose = animator.update(0);
  let transform = { scale: 1, ox: 0, oy: 0, dpr: 1 };
  const engines = { '2d': null, '3d': null }; // instancias del motor, creadas al elegir el estilo

  /** Estilo propio con el que se dibuja (los del motor usan el clásico cuando no hay motor). */
  const ownStyle = () => (state.style.engine ? STYLES.cuerpo : state.style);
  const usesEngine = () => engineAllowed && Boolean(state.style.engine);
  const activeEngine = () => (usesEngine() ? engines[state.style.engine] : null);

  // ---------------------------------------------------------------- accesorios sobre el motor 2D
  let engineHeadPath = null;
  function drawEngineAccessories(c, layerName) {
    if (!state.accessories.length) return;
    if (!engineHeadPath) {
      engineHeadPath = new Path2D();
      engineHeadPath.ellipse(0, 4, 72, 62, 0, 0, Math.PI * 2);
    }
    const anchors = {
      ...HEAD_ANCHORS,
      leftEar: { ...HEAD_ANCHORS.leftEar, angle: pose.earL },
      rightEar: { ...HEAD_ANCHORS.rightEar, angle: -pose.earR },
      headPath: engineHeadPath,
    };
    c.save();
    c.translate(ENGINE_HEAD.dx, ENGINE_HEAD.dy);
    c.scale(ENGINE_HEAD.scale, ENGINE_HEAD.scale);
    for (const acc of state.accessories) {
      const isBack = acc.layer === 'back';
      if ((layerName === 'back') === isBack) drawAccessory(c, acc, anchors, pose, state.cat, images);
    }
    c.restore();
  }

  function engineFor(kind) {
    if (!engines[kind]) {
      const ev = new EngineView(canvas, kind);
      ev.poseSource = () => pose;
      ev.images = images;
      if (kind === '2d') {
        ev.headBack = (c) => drawEngineAccessories(c, 'back');
        ev.headFront = (c) => drawEngineAccessories(c, 'front');
      }
      engines[kind] = ev;
    }
    return engines[kind];
  }

  // ---------------------------------------------------------------- estilos propios

  function area() {
    const st = ownStyle();
    if (crop === 'head') return st.headCrop;
    return crop || { x: 0, y: st.top || 0, w: st.width, h: st.height };
  }

  function resize() {
    const dpr = window.devicePixelRatio || 1;
    const w = pixelSize ? pixelSize.width : Math.max(1, Math.round(canvas.clientWidth * dpr));
    const h = pixelSize ? pixelSize.height : Math.max(1, Math.round(canvas.clientHeight * dpr));
    for (const c of [canvas, layer, silhouette]) {
      if (c.width !== w) c.width = w;
      if (c.height !== h) c.height = h;
    }
    const a = area();
    const scale = Math.min(w / a.w, h / a.h);
    transform = {
      scale,
      ox: (w - a.w * scale) / 2 - a.x * scale,
      oy: (h - a.h * scale) / 2 - a.y * scale,
      dpr,
    };
  }

  function render(p) {
    if (usesEngine()) return; // lo dibuja el motor en su propio lienzo
    resize();
    const { scale, ox, oy } = transform;
    const W = canvas.width;
    const H = canvas.height;
    const scene = {
      cat: state.cat, pose: p, accessories: state.accessories, showKeyboard: state.showKeyboard, images, eyes: state.eyes,
      keyboardLight: state.keyboardLight,
    };

    layerCtx.setTransform(1, 0, 0, 1, 0, 0);
    layerCtx.clearRect(0, 0, W, H);
    layerCtx.setTransform(scale, 0, 0, scale, ox, oy);
    ownStyle().draw(layerCtx, scene);

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, W, H);
    if (state.background) {
      ctx.fillStyle = state.background;
      ctx.fillRect(0, 0, W, H);
    }
    if (state.sticker.enabled && state.sticker.width > 0) {
      // Silueta del gato rellena de un color, dibujada desplazada en círculo = contorno.
      silCtx.setTransform(1, 0, 0, 1, 0, 0);
      silCtx.globalCompositeOperation = 'source-over';
      silCtx.clearRect(0, 0, W, H);
      silCtx.drawImage(layer, 0, 0);
      silCtx.globalCompositeOperation = 'source-in';
      silCtx.fillStyle = state.sticker.color;
      silCtx.fillRect(0, 0, W, H);
      silCtx.globalCompositeOperation = 'source-over';
      const r = state.sticker.width * scale;
      const steps = 16;
      for (let i = 0; i < steps; i++) {
        const a = (i / steps) * Math.PI * 2;
        ctx.drawImage(silhouette, Math.cos(a) * r, Math.sin(a) * r);
      }
    }
    ctx.drawImage(layer, 0, 0);
  }

  function frame(now) {
    const dt = last ? (now - last) / 1000 : 0;
    last = now;
    // El animador sigue funcionando con el motor: da la mirada y el parpadeo a los accesorios.
    pose = animator.update(dt);
    render(pose);
    raf = requestAnimationFrame(frame);
  }

  const view = {
    animator,
    /** Aplica la configuración (misma forma que config.json). */
    applyConfig(cfg) {
      if (!cfg) return;
      const cat = getCat(cfg.catId);
      if (cat !== state.cat) {
        state.cat = cat;
        animator.setCat(cat);
      }
      state.style = getStyle(cfg.style);
      state.accessories = resolveAccessories(cfg.accessories || {});
      state.showKeyboard = cfg.showKeyboard !== false;
      if (cfg.sticker) state.sticker = { ...state.sticker, ...cfg.sticker };
      state.background = cfg.background && cfg.background !== 'transparent' ? cfg.background : null;
      if (cfg.eyes) state.eyes = { ...state.eyes, ...cfg.eyes };
      if (cfg.keyboardLight) state.keyboardLight = cfg.keyboardLight;
      animator.setSettings({
        keyboardEnabled: cfg.keyboardEnabled,
        mouseFollowEnabled: cfg.mouseFollowEnabled,
        clickReactionsEnabled: cfg.clickReactionsEnabled,
        animationSpeed: cfg.animationSpeed,
        sleepAfterSeconds: cfg.sleepAfterSeconds,
        mouseHand: cfg.mouseHand,
        keyboardLayout: cfg.keyboardLayout,
      });
      // Motor: mostrar el del estilo elegido y ocultar el otro.
      for (const kind of ['2d', '3d']) {
        if (engines[kind] && !(usesEngine() && state.style.engine === kind)) engines[kind].show(false);
      }
      if (usesEngine()) {
        const ev = engineFor(state.style.engine);
        ev.show(true);
        ev.applyConfig({
          cat, eyes: state.eyes, keyboardModel: cfg.keyboardModel, privacyMode: cfg.privacyMode,
          background: state.background, sounds: cfg.engineSounds, headphones: cfg.headphones,
          keyBubbles: cfg.keyBubbles, hideEars: state.accessories.some((a) => a.hidesEars),
          keyboardLight: state.keyboardLight, accessories: state.accessories,
          // En 3D, el collar con cascabel se convierte en el collar del motor.
          collar: cfg.accessories?.neck === 'collar-cascabel' ? 'red' : 'none',
        });
      } else {
        canvas.style.display = '';
      }
    },
    dispatch(ev) {
      animator.handle(ev);
      activeEngine()?.dispatch(ev);
    },
    /** Vista del motor activa (2D o 3D), o null con los estilos propios. */
    get engineView() {
      return activeEngine();
    },
    /** Lienzo visible ahora mismo (el propio o el del motor). */
    get activeCanvas() {
      return activeEngine()?.canvas || canvas;
    },
    /** Promesa que se cumple cuando el motor está listo (o enseguida si no se usa). */
    whenReady() {
      return activeEngine()?.ready || Promise.resolve();
    },
    /** Convierte coordenadas de cliente (CSS px) a unidades de diseño. */
    toDesign(clientX, clientY) {
      const eng = activeEngine();
      if (eng) {
        const r = eng.canvas.getBoundingClientRect();
        return {
          x: ((clientX - r.left) / Math.max(1, r.width)) * state.style.width,
          y: ((clientY - r.top) / Math.max(1, r.height)) * state.style.height,
        };
      }
      const rect = canvas.getBoundingClientRect();
      const { scale, ox, oy, dpr } = transform;
      return {
        x: ((clientX - rect.left) * dpr - ox) / scale,
        y: ((clientY - rect.top) * dpr - oy) / scale,
      };
    },
    /** ¿Qué parte del gato hay bajo el puntero? 'head', 'body' o null. */
    hit(clientX, clientY) {
      if (usesEngine()) return activeEngine()?.hit(clientX, clientY) ?? null;
      const p = view.toDesign(clientX, clientY);
      return ownStyle().hit(p.x, p.y, { showKeyboard: state.showKeyboard });
    },
    get style() {
      return state.style;
    },
    /** Dibuja una pose concreta (capturas y miniaturas). */
    renderPose(p) {
      render(p);
    },
    start() {
      if (!raf) {
        last = 0;
        raf = requestAnimationFrame(frame);
      }
    },
    stop() {
      cancelAnimationFrame(raf);
      raf = 0;
    },
    images,
    /** Promesa que se resuelve cuando todas las imágenes de accesorios cargaron (o fallaron). */
    whenImagesReady() {
      return Promise.all(
        [...images.values()].map((img) =>
          img.complete
            ? null
            : new Promise((r) => {
              img.addEventListener('load', r, { once: true });
              img.addEventListener('error', r, { once: true });
            })),
      );
    },
  };
  if (autoStart) view.start();
  return view;
}
