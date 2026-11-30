// Ventana transparente del gato: dibuja, reacciona a eventos y gestiona el ratón:
//   clic corto           → caricia rápida (corazón y saltito)
//   mantener en la cabeza → acariciar: entorna los ojos y se apoya en tu mano
//   arrastrar            → mover la ventana

import { createPetView } from '../../shared/engine/petView.js';

const bridge = window.sunnycast;
const canvas = document.getElementById('pet');
const view = createPetView(canvas);

const HOLD_MS = 280;
const DRAG_PX = 5;

let overCat = false;
let press = null; // { x, y, region, dragging, patting, timer }

function applyConfig(cfg) {
  view.applyConfig(cfg);
}

bridge.getConfig().then(applyConfig);
bridge.onConfig(applyConfig);
bridge.onEvent((ev) => view.dispatch(ev));

function setPat(on, side = 0) {
  view.dispatch({ type: 'pat', on, side });
  bridge.pat(on, side);
}

/** Lado de la cabeza que se acaricia (-1 izquierda … 1 derecha): el gato se inclina hacia la mano. */
function patSide(clientX, clientY) {
  const p = view.toDesign(clientX, clientY);
  const side = (p.x - view.style.head.x) / 45;
  return Number.isFinite(side) ? Math.max(-1, Math.min(1, side)) : 0;
}

// Las zonas transparentes dejan pasar los clics; sobre el gato se pueden usar.
window.addEventListener('mousemove', (e) => {
  const hit = !!view.hit(e.clientX, e.clientY);
  if (hit !== overCat && !press) {
    overCat = hit;
    document.body.classList.toggle('grab', hit);
    bridge.setIgnoreMouse(!hit);
  }
});
window.addEventListener('mouseleave', () => {
  if (overCat && !press) {
    overCat = false;
    document.body.classList.remove('grab');
    bridge.setIgnoreMouse(true);
  }
});

// Se escucha en toda la página: en el estilo 3D el lienzo visible es el del motor WebGL.
window.addEventListener('pointerdown', (e) => {
  if (e.button !== 0) return;
  const region = view.hit(e.clientX, e.clientY);
  if (!region) return;
  e.target.setPointerCapture?.(e.pointerId);
  press = { x: e.screenX, y: e.screenY, cx: e.clientX, cy: e.clientY, region, dragging: false, patting: false, timer: 0 };
  if (region === 'head') {
    const side = patSide(e.clientX, e.clientY);
    press.timer = setTimeout(() => {
      if (press && !press.dragging) {
        press.patting = true;
        setPat(true, side);
      }
    }, HOLD_MS);
  }
});

window.addEventListener('pointermove', (e) => {
  if (!press || press.dragging || press.patting) return;
  if (Math.hypot(e.screenX - press.x, e.screenY - press.y) > DRAG_PX) {
    clearTimeout(press.timer);
    press.dragging = true;
    document.body.classList.add('dragging');
    bridge.dragStart();
  }
});

function endPress() {
  if (!press) return;
  clearTimeout(press.timer);
  if (press.dragging) {
    document.body.classList.remove('dragging');
    bridge.dragEnd();
  } else if (press.patting) {
    setPat(false);
  } else {
    view.dispatch({ type: 'boop', clientX: press.cx, clientY: press.cy });
    bridge.boop();
  }
  press = null;
}

window.addEventListener('pointerup', endPress);
window.addEventListener('pointercancel', endPress);

window.addEventListener('contextmenu', (e) => {
  e.preventDefault();
  bridge.contextMenu();
});
