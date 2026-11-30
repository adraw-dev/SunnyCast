// Página para la "Fuente de navegador" de OBS. Recibe la configuración y los eventos
// de la app por Server-Sent Events y dibuja el mismo gato con fondo transparente.
// Si la app se cierra, el gato sigue en reposo y se reconecta solo al volver.

import { createPetView } from '../shared/engine/petView.js';

const view = createPetView(document.getElementById('pet'));
const params = new URLSearchParams(location.search);

function connect() {
  const es = new EventSource('/events');
  es.addEventListener('config', (e) => {
    try {
      const cfg = JSON.parse(e.data);
      // En OBS siempre transparente (el croma sólo tiene sentido en captura de ventana).
      cfg.background = 'transparent';
      if (params.has('teclado')) cfg.showKeyboard = params.get('teclado') !== '0';
      view.applyConfig(cfg);
    } catch (err) {
      console.error('[sunnycast] configuración inválida', err);
    }
  });
  es.addEventListener('input', (e) => {
    try {
      view.dispatch(JSON.parse(e.data));
    } catch {
      /* evento corrupto: se ignora */
    }
  });
  // EventSource reintenta por sí mismo (retry: 2000 enviado por el servidor).
}

connect();
