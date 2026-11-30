// Página de prueba del estilo 3D (la usa `npm run snapshot` y sirve para depurar a mano).
import { createPetView } from '../../shared/engine/petView.js';
import { CATS } from '../../shared/cats/index.js';

const params = new URLSearchParams(location.search);
const view = createPetView(document.getElementById('pet'));
const config = {
  style: params.get('style') || '3d',
  catId: params.get('cat') || CATS[0].id,
  accessories: { head: params.get('hat'), face: params.get('face'), neck: params.get('neck'), ears: params.get('ears') },
  keyboardEnabled: true,
  mouseFollowEnabled: true,
  clickReactionsEnabled: true,
  privacyMode: params.get('privacy') === '1',
  background: 'transparent',
  keyboardModel: '65',
  keyboardLight: params.get('light') || 'wave',
};
view.applyConfig(config);
window.sunnycast3d = {
  view,
  config,
  ready: view.whenReady(),
  send: (ev) => view.dispatch(ev),
};
