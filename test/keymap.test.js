const test = require('node:test');
const assert = require('node:assert/strict');
const { UiohookKey } = require('uiohook-napi');
const { buildKeymap, toPrivate } = require('../src/main/keymap');

const map = buildKeymap(UiohookKey);

test('uiohook → KeyboardEvent.code: letras, números, modificadores y especiales', () => {
  const cases = {
    A: 'KeyA', W: 'KeyW', 1: 'Digit1', 0: 'Digit0', Enter: 'Enter', Space: 'Space', Backspace: 'Backspace',
    Shift: 'ShiftLeft', ShiftRight: 'ShiftRight', Ctrl: 'ControlLeft', CtrlRight: 'ControlRight',
    Alt: 'AltLeft', AltRight: 'AltRight', Meta: 'MetaLeft', Tab: 'Tab', CapsLock: 'CapsLock',
    Semicolon: 'Semicolon', Quote: 'Quote', Backquote: 'Backquote', BracketLeft: 'BracketLeft',
    Comma: 'Comma', Period: 'Period', Slash: 'Slash', Minus: 'Minus', Equal: 'Equal', Escape: 'Escape',
    NumpadEnter: 'NumpadEnter', NumpadEnd: 'Numpad1', F5: 'F5', ArrowUp: 'ArrowUp',
  };
  for (const [name, code] of Object.entries(cases)) {
    assert.equal(map.get(UiohookKey[name]), code, name);
  }
});

test('modo privacidad: la tecla exacta se reduce al lado y las liberaciones no salen', () => {
  assert.deepEqual(toPrivate({ type: 'key', code: 'KeyA', down: true }), { type: 'key', side: 'left', kind: 'normal' });
  assert.deepEqual(toPrivate({ type: 'key', code: 'KeyL', down: true }), { type: 'key', side: 'right', kind: 'normal' });
  assert.deepEqual(toPrivate({ type: 'key', code: 'Space', down: true }), { type: 'key', side: 'center', kind: 'space' });
  assert.equal(toPrivate({ type: 'key', code: 'KeyA', down: false }), null);
});
