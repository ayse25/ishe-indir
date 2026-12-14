// Köprü: arayüz (index.html) bu güvenli API üzerinden ana sürece ulaşır
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('api', {
  platform: process.platform, // 'win32' | 'darwin' — etiketler ona göre güellenir
  expand: () => ipcRenderer.send('expand'),
  collapse: () => ipcRenderer.send('collapse'),
  barMin: () => ipcRenderer.send('bar-min'),
  barHide: () => ipcRenderer.send('bar-hide'),
  onTrayToggle: (cb) => ipcRenderer.on('tray-toggle', (_e, openIt) => cb(openIt)),
  stats: () => ipcRenderer.invoke('stats'),
  battery: () => ipcRenderer.invoke('battery'),
  chat: (msg) => ipcRenderer.invoke('chat', msg),
  onChatChunk: (cb) => ipcRenderer.on('chat-chunk', (_e, t) => cb(t)),
  onChatThinking: (cb) => ipcRenderer.on('chat-thinking', () => cb()),
  getServer: () => ipcRenderer.invoke('get-server'),
  setServer: (url) => ipcRenderer.invoke('set-server', url),
  pingServer: () => ipcRenderer.invoke('ping-server'),
  aiOpen: (url) => ipcRenderer.send('ai-open', url),
  aiBounds: (b) => ipcRenderer.send('ai-bounds', b),
  aiHide: () => ipcRenderer.send('ai-hide'),
  aiNav: (dir) => ipcRenderer.send('ai-nav', dir),
  openUrl: (u) => ipcRenderer.invoke('open-url', u),
  fileSearch: (q) => ipcRenderer.invoke('file-search', q),
  fileOpen: (p) => ipcRenderer.invoke('file-open', p),
  fileShow: (p) => ipcRenderer.invoke('file-show', p),
  action: (name) => ipcRenderer.invoke('action', name),
});
