// Traducción de los códigos de tecla de uiohook (códigos de escaneo, es decir, POSICIÓN
// física de la tecla) a KeyboardEvent.code, el estándar que usa el teclado del gato.
// Como describen la posición y no el carácter, funciona igual con distribución española,
// latinoamericana, inglesa, etc.: la tecla "Ñ" es físicamente 'Semicolon'.

const NAME_TO_CODE = {
  Ctrl: 'ControlLeft', CtrlRight: 'ControlRight',
  Alt: 'AltLeft', AltRight: 'AltRight',
  Shift: 'ShiftLeft', ShiftRight: 'ShiftRight',
  Meta: 'MetaLeft', MetaRight: 'MetaRight',
  // Teclado numérico con Bloq Num desactivado: misma tecla física.
  NumpadEnd: 'Numpad1', NumpadArrowDown: 'Numpad2', NumpadPageDown: 'Numpad3',
  NumpadArrowLeft: 'Numpad4', NumpadArrowRight: 'Numpad6', NumpadHome: 'Numpad7',
  NumpadArrowUp: 'Numpad8', NumpadPageUp: 'Numpad9', NumpadInsert: 'Numpad0', NumpadDelete: 'NumpadDecimal',
};

// Códigos de libuiohook que uiohook-napi no nombra: tecla ISO "< >" junto a Mayús izquierda.
const RAW_EXTRA = { 0x0e46: 'IntlBackslash', 0x0056: 'IntlBackslash', 0x0e5d: 'ContextMenu' };

/** Crea el mapa keycode numérico → KeyboardEvent.code a partir de UiohookKey. */
function buildKeymap(UiohookKey) {
  const map = new Map();
  for (const [name, keycode] of Object.entries(UiohookKey)) {
    let code;
    if (/^[0-9]$/.test(name)) code = `Digit${name}`;
    else if (/^[A-Z]$/.test(name)) code = `Key${name}`;
    else code = NAME_TO_CODE[name] || name;
    map.set(keycode, code);
  }
  for (const [raw, code] of Object.entries(RAW_EXTRA)) {
    if (!map.has(Number(raw))) map.set(Number(raw), code);
  }
  return map;
}

// Teclas que se pulsan con la mano izquierda (para el modo privacidad, que sólo envía el lado).
const LEFT_HAND = new Set([
  'Escape', 'Backquote', 'Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Tab', 'KeyQ', 'KeyW',
  'KeyE', 'KeyR', 'KeyT', 'CapsLock', 'KeyA', 'KeyS', 'KeyD', 'KeyF', 'KeyG', 'ShiftLeft',
  'IntlBackslash', 'KeyZ', 'KeyX', 'KeyC', 'KeyV', 'KeyB', 'ControlLeft', 'MetaLeft', 'AltLeft',
  'F1', 'F2', 'F3', 'F4', 'F5', 'F6',
]);

/**
 * Modo privacidad: convierte un evento con la tecla exacta en uno que sólo dice el lado.
 * Devuelve null para las liberaciones (el gato suelta la tecla solo).
 */
function toPrivate(ev) {
  if (ev.type !== 'key' || ev.down === false) return null;
  const kind = ev.code === 'Space' ? 'space'
    : ev.code === 'Enter' || ev.code === 'NumpadEnter' ? 'enter'
      : ev.code === 'Backspace' ? 'backspace' : 'normal';
  const side = kind === 'space' ? 'center' : LEFT_HAND.has(ev.code) ? 'left' : 'right';
  return { type: 'key', side, kind };
}

module.exports = { buildKeymap, toPrivate, LEFT_HAND };
