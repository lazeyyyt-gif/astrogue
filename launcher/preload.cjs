const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('launcher', {
  accounts: () => ipcRenderer.invoke('accounts:get'),
  selectAccount: username => ipcRenderer.invoke('accounts:select', username),
  releases: () => ipcRenderer.invoke('releases:get'),
  installed: () => ipcRenderer.invoke('versions:get'),
  install: tag => ipcRenderer.invoke('release:install', tag),
  launch: (tag, username) => ipcRenderer.invoke('release:launch', tag, username),
  blog: () => ipcRenderer.invoke('blog:get'),
  openExternal: url => ipcRenderer.invoke('external:open', url)
});
