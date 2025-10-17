// src/main/preload.js
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  getAppVersion: () => ipcRenderer.invoke('get-app-version'),
  selectFolder: () => ipcRenderer.invoke('dialog:openDirectory'),
  // <-- Fix: forward the search term to the main process
  search: (term) => ipcRenderer.invoke('search:semantic', term),
  getImageData: (filePath) => ipcRenderer.invoke('file:getImageData', filePath)
});

