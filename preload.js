'use strict';
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('tiza', {
  setPassthrough: (v) => ipcRenderer.send('passthrough', v),
  focus: (v) => ipcRenderer.send('focus', v),
  captureScreen: () => ipcRenderer.invoke('capture-screen'),
  captureSave: () => ipcRenderer.invoke('capture-save'),
  exportPdf: () => ipcRenderer.invoke('export-pdf'),
  loadSettings: () => ipcRenderer.invoke('load-settings'),
  saveSettings: (data) => ipcRenderer.send('save-settings', data),
  info: () => ipcRenderer.invoke('info'),
  openFolder: () => ipcRenderer.send('open-folder'),
  hide: () => ipcRenderer.send('hide'),
  quit: () => ipcRenderer.send('quit'),
  ai: (op, data) => ipcRenderer.invoke('ai', op, data),
  watch: (on) => ipcRenderer.send('watch', on),
  onScreenChanged: (cb) => ipcRenderer.on('screen-changed', () => cb()),
  onCursor: (cb) => ipcRenderer.on('cursor', (_e, p) => cb(p)),
  onCommand: (cb) => ipcRenderer.on('command', (_e, c) => cb(c)),
});
