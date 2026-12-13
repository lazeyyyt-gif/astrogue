const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('astrogueAdmin', {
  saveToken: token => ipcRenderer.invoke('admin:token-save', token),
  posts: () => ipcRenderer.invoke('admin:posts'),
  publish: post => ipcRenderer.invoke('admin:publish', post)
});
