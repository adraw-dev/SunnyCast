// Puente mínimo y seguro entre la ventana del gato y el proceso principal.
const { contextBridge, ipcRenderer } = require('electron');

const on = (channel) => (cb) => {
  const listener = (_e, data) => cb(data);
  ipcRenderer.on(channel, listener);
  return () => ipcRenderer.removeListener(channel, listener);
};

contextBridge.exposeInMainWorld('sunnycast', {
  getConfig: () => ipcRenderer.invoke('sunnycast:get-config'),
  onConfig: on('sunnycast:config'),
  onEvent: on('sunnycast:event'),
  setIgnoreMouse: (ignore) => ipcRenderer.send('pet:set-ignore-mouse', !!ignore),
  dragStart: () => ipcRenderer.send('pet:drag-start'),
  dragEnd: () => ipcRenderer.send('pet:drag-end'),
  boop: () => ipcRenderer.send('pet:boop'),
  pat: (on, side = 0) => ipcRenderer.send('pet:pat', { on: !!on, side: Number(side) || 0 }),
  contextMenu: () => ipcRenderer.send('pet:context-menu'),
});
