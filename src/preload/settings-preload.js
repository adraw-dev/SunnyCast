// Puente entre el menú de personalización y el proceso principal.
const { contextBridge, ipcRenderer } = require('electron');

const on = (channel) => (cb) => {
  const listener = (_e, data) => cb(data);
  ipcRenderer.on(channel, listener);
  return () => ipcRenderer.removeListener(channel, listener);
};

contextBridge.exposeInMainWorld('sunnycast', {
  getState: () => ipcRenderer.invoke('sunnycast:get-state'),
  update: (patch) => ipcRenderer.invoke('sunnycast:update-config', patch),
  resetPosition: () => ipcRenderer.invoke('sunnycast:reset-position'),
  quit: () => ipcRenderer.send('sunnycast:quit'),
  onConfig: on('sunnycast:config'),
  onEvent: on('sunnycast:event'),
  onState: on('sunnycast:state'),
});
