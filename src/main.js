// ISHE Asistan - ana süreç (Electron)
// Ekranın orta üst kısmında duran, üzerine gelinince açılan widget penceresi.
const { app, BrowserWindow, ipcMain, Tray, nativeImage, screen, shell, session, WebContentsView } = require('electron');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const os = require('os');
const { spawn } = require('child_process');
const si = require('systeminformation');

const BAR_W = 200, BAR_H = 24;      // kapalıyken çubuk (çok ince, kısa)
const PANEL_W = 440, PANEL_H = 560; // açılınca panel boyutu
const TOP_Y = 8;                    // ekranın üstünden boşluk

let win = null;
let tray = null;
let panelOpen = false;

function centerX(width) {
  const wa = screen.getPrimaryDisplay().workArea;
  return wa.x + Math.round((wa.width - width) / 2);
}

function makeWindow() {
  win = new BrowserWindow({
    width: BAR_W,
    height: BAR_H,
    x: centerX(BAR_W),
    y: TOP_Y,
    frame: false,
    transparent: true,
    resizable: false,
    movable: false,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    skipTaskbar: true,
    hasShadow: false,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  win.setAlwaysOnTop(true, 'screen-saver');
  win.loadFile(path.join(__dirname, 'index.html'));
  win.once('ready-to-show', () => win.show());
}

function makeTray() {
  // Basit yuvarlak ikon (16x16 PNG, kod ile üretilir — dosya gerekmez)
  const size = 16;
  const buf = Buffer.alloc(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4;
      const dx = x - 7.5, dy = y - 7.5;
      if (dx * dx + dy * dy <= 56) {
        buf[i] = 0xb0;     // B
        buf[i + 1] = 0xc7; // G
        buf[i + 2] = 0x22; // R (turkuaz)
        buf[i + 3] = 255;  // A
      }
    }
  }
  const icon = nativeImage.createFromBuffer(buf, { width: size, height: size });
  tray = new Tray(icon);
  tray.setToolTip('ISHE Asistan');
  // Sol tık: paneli aç/kapa (çubuğun üstüne gelmeden de çalışır)
  tray.on('click', () => {
    if (!win) return;
    win.show();
    win.webContents.send('tray-toggle', !panelOpen);
  });
  tray.setContextMenu(
    require('electron').Menu.buildFromTemplate([
      { label: 'ISHE Asistan (çalışıyor)', enabled: false },
      { label: 'Paneli Aç / Kapat', click: () => tray.emit('click') },
      { type: 'separator' },
      { label: 'Kapat', click: () => app.quit() },
    ])
  );
}

// Pencereyi aç (aşağı doğru büyüt)
ipcMain.on('expand', () => {
  if (!win) return;
  panelOpen = true;
  win.setBounds({ x: centerX(PANEL_W), y: TOP_Y, width: PANEL_W, height: PANEL_H });
});

// Pencereyi kapat (çubuğa küçült)
ipcMain.on('collapse', () => {
  if (!win) return;
  panelOpen = false;
  if (aiView) aiView.setVisible(false); // pencere küçülmeden gömülü AI'yı gizle
  win.setBounds({ x: centerX(BAR_W), y: TOP_Y, width: BAR_W, height: BAR_H });
});

// Çubuğun sağındaki — ve ✕ düğmeleri (görseldeki başlık çubuğu)
ipcMain.on('bar-min', () => { if (win) win.minimize(); });
ipcMain.on('bar-hide', () => {
  if (!win) return;
  panelOpen = false;
  if (aiView) aiView.setVisible(false);
  win.hide(); // tepsi ikonuyla geri gelir
  // Kullanıcı ikonun yolunu kaybetmesin: kısa bilgi balonu
  if (tray && tray.isDestroyed && !tray.isDestroyed()) {
    try {
      tray.displayBalloon({
        title: 'ISHE Asistan tepsiye küçüldü',
        content: 'Saat yanındaki ^ okuna bas, turkuaz ikona sol tıkla — çubuk geri gelir.',
      });
    } catch (e) {}
  }
});

// ---------- Gömülü AI sekmesi (ChatGPT / Gemini / Claude) ----------
// Site pencereye iframe olarak değil, ayrı bir "iç görünüm" olarak gömülür;
// böylece siteler "ben çerçeveye gömülmem" diyerek kendini kilitleyemez.
// "persist:ishe-ai" bölgesi sayesinde kullanıcı bir kez giriş yapar, hatırlanır.
let aiView = null;

function ensureAi() {
  if (aiView || !win) return;
  // Claude (claude.ai), bot koruması sıradan Electron kimliğini engelliyor;
  // gömülü bölgeye normal Chrome kimliği veriyoruz → giriş ekranı açılıyor.
  const ses = session.fromPartition('persist:ishe-ai');
  ses.setUserAgent(
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'
  );
  aiView = new WebContentsView({ webPreferences: { partition: 'persist:ishe-ai' } });
  win.contentView.addChildView(aiView);
  aiView.setVisible(false);
  // Site kendi penceresi gibi davransın: yeni pencereler yine gömülü görünümde açılsın
  aiView.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//.test(url)) aiView.webContents.loadURL(url);
    return { action: 'deny' };
  });
}

ipcMain.on('ai-open', (_e, url) => {
  ensureAi();
  if (!aiView) return;
  if (!/^https:\/\//.test(String(url))) return;
  if (aiView.webContents.getURL() !== url) aiView.webContents.loadURL(url);
  aiView.setVisible(true);
});
ipcMain.on('ai-bounds', (_e, b) => {
  if (!aiView || !b) return;
  aiView.setBounds({ x: Math.round(b.x), y: Math.round(b.y), width: Math.round(b.w), height: Math.round(b.h) });
});
ipcMain.on('ai-hide', () => { if (aiView) aiView.setVisible(false); });
ipcMain.on('ai-nav', (_e, dir) => {
  if (!aiView) return;
  if (dir === 'back') aiView.webContents.goBack();
  else aiView.webContents.reload();
});


// Sistem bilgileri (2 saniyede bir arayüzden istenir)
ipcMain.handle('stats', async () => {
  try {
    const [load, mem, disks] = await Promise.all([si.currentLoad(), si.mem(), si.fsSize()]);
    const c =
      disks.find((d) => /^c:/i.test(d.mount || '') || /^c:/i.test(d.fs || '')) || disks[0] || {};
    return {
      cpu: Math.round(load.currentLoad * 10) / 10,
      memUsed: mem.active ?? mem.used ?? 0,
      memTotal: mem.total ?? 0,
      diskUsed: c.used ?? 0,
      diskTotal: c.size ?? 0,
      uptime: os.uptime(),
      battery: null,
    };
  } catch (e) {
    return null;
  }
});

ipcMain.handle('battery', async () => {
  try {
    const b = await si.battery();
    if (!b || !b.hasBattery) return null;
    return { pct: Math.round(b.percent), charging: b.isCharging };
  } catch (e) {
    return null;
  }
});

// ---------- AI danışman ----------
// İki mod:
//  SUNUCU MODU (ISHE_SERVER_URL tanımlıysa): istekler ISHE sunucusuna gider.
//    Anahtar istemcide yoktur; cihaz kaydıyla alınan "cihaz anahtarı" kullanılır.
//  DOĞRUDAN MOD (sunucu yoksa, geliştirme için): Evren anahtarı ortamdan alınır.
let chatHistory = [];

function aiCfg() {
  return {
    base: (process.env.ANTHROPIC_BASE_URL || 'https://evren-llmapi.ssyz.org.tr').replace(/\/+$/, ''),
    key: process.env.ANTHROPIC_AUTH_TOKEN || '',
    model: process.env.ISHE_CHAT_MODEL || 'deepseek-v4.1-flash',
  };
}

// ----- cihaz kimliği ve ISHE sunucu kaydı -----
// Sunucu adresi çözüm sırası: kullanıcı ayarı (ishe-config.json) → ISHE_SERVER_URL → pakete gömülü varsayılan
const DEFAULT_SERVER_URL = 'https://ishe-api.isheasist.workers.dev';

const DEV = {
  deviceId: null,
  key: null,
};

function cfgFile() {
  return path.join(app.getPath('userData'), 'ishe-config.json');
}
function readCfg() {
  try { return JSON.parse(fs.readFileSync(cfgFile(), 'utf8')) || {}; } catch (e) { return {}; }
}
function serverUrl() {
  const c = readCfg();
  const u = c.serverUrl || process.env.ISHE_SERVER_URL || DEFAULT_SERVER_URL;
  return String(u).replace(/\/+$/, '');
}

ipcMain.handle('get-server', () => ({ url: serverUrl(), isDefault: serverUrl() === DEFAULT_SERVER_URL }));

ipcMain.handle('set-server', async (_e, url) => {
  const u = String(url || '').trim().replace(/\/+$/, '');
  if (!/^https?:\/\//.test(u)) return { ok: false, error: 'adres http(s):// ile başlamalı' };
  const c = readCfg();
  c.serverUrl = u;
  try { fs.writeFileSync(cfgFile(), JSON.stringify(c, null, 2)); } catch (e) { return { ok: false, error: 'kaydedilemedi' }; }
  DEV.key = null; // yeni sunucuda yeniden kayıt gerekir
  saveDevice();
  return { ok: true };
});

// Sunucuya ulaşabiliyor muyuz? (ayar kartındaki durum yazısı için)
ipcMain.handle('ping-server', async () => {
  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 8000);
    const r = await fetch(serverUrl() + '/api/ping', { signal: ctrl.signal });
    clearTimeout(t);
    return { ok: r.ok, url: serverUrl() };
  } catch (e) {
    return { ok: false, url: serverUrl() };
  }
});

function devFile() {
  return path.join(app.getPath('userData'), 'ishe-device.json');
}
function saveDevice() {
  try {
    fs.writeFileSync(devFile(), JSON.stringify({ deviceId: DEV.deviceId, key: DEV.key }, null, 2));
  } catch (e) {}
}
function loadDevice() {
  try {
    const j = JSON.parse(fs.readFileSync(devFile(), 'utf8'));
    DEV.deviceId = j.deviceId || null;
    DEV.key = j.key || null;
  } catch (e) {}
  if (!DEV.deviceId) {
    DEV.deviceId = crypto.randomUUID();
    saveDevice();
  }
}
async function registerDevice() {
  const res = await fetch(serverUrl() + '/api/register', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ deviceId: DEV.deviceId }),
  });
  if (!res.ok) throw new Error('kayit hatasi ' + res.status);
  const j = await res.json();
  DEV.key = j.key;
  saveDevice();
}

async function systemSnapshot() {
  try {
    const [load, mem, disks, bat] = await Promise.all([
      si.currentLoad(), si.mem(), si.fsSize(), si.battery(),
    ]);
    const c = disks.find((d) => /^c:/i.test(d.mount || '') || /^c:/i.test(d.fs || '')) || disks[0] || {};
    const gb = (b) => (b / 1073741824).toFixed(1);
    return [
      `CPU kullanimi: %${load.currentLoad.toFixed(0)}`,
      `RAM: ${gb(mem.active)}/${gb(mem.total)} GB`,
      `Disk C: ${gb(c.used || 0)}/${gb(c.size || 0)} GB`,
      `Acik kalma: ${Math.floor(os.uptime() / 3600)} saat`,
      bat && bat.hasBattery
        ? `Pil: %${Math.round(bat.percent)} (${bat.isCharging ? 'sarjda' : 'pilde'})`
        : 'Masaustu (pilsiz)',
    ].join(' | ');
  } catch (e) {
    return '(anki sistem verisi alinamadi)';
  }
}

// Yanit, model yazarken PARÇA PARÇA arayüze aktilir (streaming) — bekleme hissini azaltir.
ipcMain.handle('chat', async (evt, text) => {
  const snap = await systemSnapshot();
  const ctx = chatHistory.slice(-8);
  let res;

  try {
    // Sunucu adresi her istekte çözülür (ayar değiştiyse anında etkili olur)
    const srv = serverUrl();
    if (!DEV.key) await registerDevice();
    const send = () =>
      fetch(srv + '/api/chat', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-device-key': DEV.key },
        body: JSON.stringify({ text, snapshot: snap, history: ctx }),
      });
    res = await send();
    if (res.status === 401) {
      await registerDevice(); // anahtar geçersizleşmiş olabilir: bir kez yenile
      res = await send();
    }

    if (!res.ok) {
      const t = await res.text().catch(() => '');
      let msg = 'Sunucu hatasi ' + res.status;
      try { msg = JSON.parse(t).error || msg; } catch (e) {}
      return { ok: false, error: msg };
    }

    // SSE akışını satır satır oku (her iki mod da aynı formatı döner)
    let reply = '';
    const rd = res.body.getReader();
    const dec = new TextDecoder();
    let buf = '';
    while (true) {
      const { done, value } = await rd.read();
      if (done) break;
      buf += dec.decode(value, { stream: true });
      const lines = buf.split('\n');
      buf = lines.pop();
      for (const L of lines) {
        if (!L.startsWith('data:')) continue;
        let j;
        try { j = JSON.parse(L.slice(5).trim()); } catch (e) { continue; }
        if (j.type === 'content_block_delta' && j.delta) {
          if (j.delta.type === 'text_delta') {
            reply += j.delta.text;
            evt.sender.send('chat-chunk', j.delta.text);
          } else if (j.delta.type === 'thinking_delta') {
            evt.sender.send('chat-thinking'); // model hâlâ düşünüyor → arayüzde göster
          }
        }
      }
    }
    if (!reply.trim()) return { ok: false, error: 'Model bos dondu, tekrar dene.' };

    chatHistory.push({ role: 'user', content: text }, { role: 'assistant', content: reply });
    if (chatHistory.length > 16) chatHistory = chatHistory.slice(-16);
    return { ok: true, reply };
  } catch (e) {
    return { ok: false, error: 'ISHE sunucusuna ulasilamadi: ' + e.message };
  }
});

// ---------- Yerel dosya arama ----------
// GİZLİLİK: tarama ve sonuçlar yalnızca bu bilgisayarda kalır. Dosya adları,
// içerikleri veya listeler SUNUCUYA / EVREN'E HİÇBİR ZAMAN gönderilmez.
// HIZ: önce Windows'un kendi arama dizinine (indeksine) sorulur — serviste
// dizinli her şey disk taramadan bulunur. İndeks kapalıysa klasör taramasına düşer.
const fsp = fs.promises;
let lastSearchPaths = new Set(); // sadece bizim gösterdiğimiz yolları açtırabiliriz

function winIndexSearch(q) {
  return new Promise((resolve) => {
    const script = path.join(__dirname, 'win-search.ps1').replace('app.asar', 'app.asar.unpacked');
    let ps;
    try { ps = spawn('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', script, '-Query', q], { windowsHide: true }); }
    catch (e) { return resolve(null); }
    let out = '';
    let settled = false;
    const finish = (v) => { if (!settled) { settled = true; clearTimeout(to); resolve(v); } };
    const to = setTimeout(() => { try { ps.kill(); } catch (e) {} finish(null); }, 9000);
    ps.stdout.on('data', (d) => { out += d; });
    ps.on('close', () => finish(out.trim() ? out : null));
    ps.on('error', () => finish(null));
  });
}

// macOS: Spotlight dizini (mdfind) — Windows aramasının Mac karşılığı, çok hızlı
function spotlightSearch(q) {
  return new Promise((resolve) => {
    let md;
    try { md = spawn('mdfind', ['-name', q], { windowsHide: true }); }
    catch (e) { return resolve(null); }
    let out = '';
    let settled = false;
    const finish = (v) => { if (!settled) { settled = true; clearTimeout(to); resolve(v); } };
    const to = setTimeout(() => { try { md.kill(); } catch (e) {} finish(null); }, 9000);
    md.stdout.on('data', (d) => { out += d; });
    md.on('close', () => finish(out.trim() ? out.trim().split(/\r?\n/) : null));
    md.on('error', () => finish(null));
  });
}

const SCAN_SKIP = /^(\.|node_modules|AppData|ProgramData|Windows|\$RECYCLE\.BIN|System Volume Information|Searches|Links|Tracing|OneDriveTemp|Library)/i;
async function walkFast(roots, q) {
  const out = [];
  const queue = [...roots];
  let visited = 0;
  const CAP = 150000;
  while (queue.length && out.length < 60 && visited < CAP) {
    const dir = queue.shift();
    let ents;
    try { ents = await fsp.readdir(dir, { withFileTypes: true }); } catch (e) { continue; }
    visited += ents.length;
    for (const ent of ents) {
      if (SCAN_SKIP.test(ent.name)) continue;
      const full = path.join(dir, ent.name);
      const nameLc = ent.name.toLowerCase();
      if (nameLc.includes(q)) out.push({ name: ent.name, path: full, dir: ent.isDirectory() });
      if (ent.isDirectory()) queue.push(full);
      if (visited >= CAP || out.length >= 60) break;
    }
  }
  return out;
}

// Windows dizini "görünen" Türkçe yol verir (C:\Kullanıcılar\...\İndirilenler);
// gerçekte diskte C:\Users\...\Downloads yazar. Bilinen klasörleri çeviriyoruz,
// yoksa dosya bulunur ama açılamaz.
const TR_KNOWN = ['desktop', 'downloads', 'documents', 'pictures', 'videos', 'music'];
function realWinPath(p) {
  if (fs.existsSync(p)) return p;
  let q = p.replace(/^([A-Za-z]:\\)Kullan[ıi]c[ıi]lar\\/i, '$1Users\\');
  if (fs.existsSync(q)) return q;
  const m = q.match(/^([A-Za-z]:\\Users\\[^\\]+)\\([^\\]+)(\\|$)/i);
  if (m) {
    for (const key of TR_KNOWN) {
      let real = '';
      try { real = app.getPath(key); } catch (e) { continue; }
      if (!real.toLowerCase().startsWith(m[1].toLowerCase())) continue;
      const realName = real.split('\\').pop();
      const cand = m[1] + '\\' + realName + q.slice(m[1].length + m[2].length);
      if (fs.existsSync(cand)) return cand;
    }
  }
  return q;
}

function rankResults(arr, q) {
  return arr.sort((a, b) => {
    const an = a.name.toLowerCase(), bn = b.name.toLowerCase();
    const score = (n) => (n === q ? 0 : n.startsWith(q) ? 1 : 2);
    return score(an) - score(bn) || an.localeCompare(bn, 'tr');
  });
}

ipcMain.handle('file-search', async (_e, query) => {
  const q = String(query || '').trim().toLowerCase();
  if (q.length < 2) return { ok: false, error: 'en az 2 karakter yaz' };

  // 1) İşletim sisteminin kendi arama dizini (hızlı yol):
  //    Windows → Windows Arama servisi, macOS → Spotlight (mdfind)
  let results = [];
  let raw = null;
  const seen = new Set();
  if (IS_MAC) {
    const lines = await spotlightSearch(q);
    if (lines) {
      raw = lines;
      for (const p of lines.slice(0, 80)) {
        if (!p || seen.has(p)) continue;
        seen.add(p);
        let isDir = false;
        try { isDir = fs.statSync(p).isDirectory(); } catch (e) {}
        results.push({ name: path.basename(p), path: p, dir: isDir });
      }
    }
  } else {
    raw = await winIndexSearch(q);
    if (raw) {
      for (const line of raw.split(/\r?\n/)) {
        const i = line.lastIndexOf('|');
        if (i < 2) continue;
        const p = line.slice(0, i);
        if (seen.has(p)) continue;
        seen.add(p);
        const full = realWinPath(p.trim());
        results.push({ name: path.basename(full), path: full, dir: line.slice(i + 1) === 'D' });
      }
    }
  }

  // 2) İndeks boş/hizmet dışıysa klasör taraması (kullanıcı klasörleri + profil kökü)
  if (!results.length) {
    const roots = ['desktop', 'documents', 'downloads', 'pictures', 'videos', 'music'].map((k) => app.getPath(k));
    const home = app.getPath('home');
    if (!roots.includes(home)) roots.push(home);
    results = await walkFast(roots, q);
  }

  results = rankResults(results, q).slice(0, 50);
  lastSearchPaths = new Set(results.map((o) => o.path));
  return { ok: true, results, viaIndex: !!raw };
});

// Sık kullanılanlar: yalnızca http(s) adresleri tarayıcıda açılır
ipcMain.handle('open-url', async (_e, url) => {
  const u = String(url || '');
  if (!/^https?:\/\//i.test(u)) return { ok: false, error: 'yalnizca http(s) adresi' };
  await shell.openExternal(u);
  return { ok: true };
});

ipcMain.handle('file-open', async (_e, p) => {
  const s = String(p || '');
  if (!lastSearchPaths.has(s)) return { ok: false, error: 'guvenlik: listede olmayan yol' };
  const err = await shell.openPath(s); // klasörse Explorer'da açar, dosyaysa varsayılan programda
  return err ? { ok: false, error: err } : { ok: true };
});

ipcMain.handle('file-show', async (_e, p) => {
  const s = String(p || '');
  if (!lastSearchPaths.has(s)) return { ok: false, error: 'guvenlik: listede olmayan yol' };
  shell.showItemInFolder(s); // Explorer'da dosyayı seçili gösterir
  return { ok: true };
});

// Hızlı işlemler — yalnızca önceden tanımlı güvenli hedefler açılır.
// Windows ve macOS ayrı eşlemeler kullanır (Ayar kutucukları farklıdır).
const IS_MAC = process.platform === 'darwin';
const macApp = (name) => () => spawn('open', ['-a', name], { detached: true }).unref();
const macPref = (pane) => () => shell.openExternal('x-apple.systempreferences:' + pane);

ipcMain.handle('action', async (_e, name) => {
  const actions = IS_MAC ? {
    taskmgr: macApp('Activity Monitor'),
    startup: macPref('com.apple.LoginItems-Settings.extension'),
    storage: macPref('com.apple.settings.Storage'),
    network: macPref('com.apple.Network-Settings.extension'),
    temp: () => shell.openPath(path.join(app.getPath('home'), 'Library', 'Caches')),
    bluetooth: macPref('com.apple.BluetoothSettingsApp'),
    wifiSettings: macPref('com.apple.Wi-Fi-Settings.extension'),
    btSettings: macPref('com.apple.BluetoothSettingsApp'),
    calc: macApp('Calculator'),
    notepad: macApp('TextEdit'),
    screenclip: macApp('Screenshot'),
    sndvol: macPref('com.apple.Sound-Settings.extension'),
  } : {
    taskmgr: () => spawn('taskmgr', [], { detached: true }).unref(),
    startup: () => shell.openExternal('ms-settings:startupapps'),
    storage: () => shell.openExternal('ms-settings:storagesense'),
    network: () => shell.openExternal('ms-settings:network-status'),
    temp: () => shell.openPath(os.tmpdir()),
    bluetooth: () => shell.openExternal('ms-settings:bluetooth'),
    wifiSettings: () => shell.openExternal('ms-settings:network-wifi'),
    btSettings: () => shell.openExternal('ms-settings:bluetooth'),
    calc: () => spawn('calc.exe', [], { detached: true }).unref(),
    notepad: () => spawn('notepad.exe', [], { detached: true }).unref(),
    screenclip: () => shell.openExternal('ms-screenclip:'),
    sndvol: () => spawn('sndvol.exe', [], { detached: true }).unref(),
  };
  const fn = actions[name];
  if (!fn) return { ok: false, error: 'bilinmeyen işlem' };
  try {
    // Kullanıcı bir program açıyorsa widget'ın "hep en üstte" huyu yolu kapatmasın:
    // 4 saniyeliğine üstte-olma özelliğini bırak, program görünsün, sonra geri al.
    const needsFront = ['calc', 'notepad', 'screenclip', 'sndvol', 'taskmgr'];
    if (needsFront.includes(name) && win) {
      win.setAlwaysOnTop(false, 'normal');
      fn();
      setTimeout(() => { if (win) win.setAlwaysOnTop(true, 'screen-saver'); }, 4000);
    } else {
      fn();
    }
    return { ok: true };
  } catch (e) {
    return { ok: false, error: String(e) };
  }
});

// Tek kilit: kısayola tekrar tıklanırsa ikinci kopya açılmaz, mevcut öne gelir
const gotTheLock = app.requestSingleInstanceLock();
if (!gotTheLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (!win) return;
    win.show();
    win.focus();
    win.webContents.send('tray-toggle', true);
  });
}

app.whenReady().then(() => {
  // Kurulu sürümde: Windows açılınca çubuk kendiliğinden görünsün.
  // İstenmezse Görev Yöneticisi > Başlangıç uygulamaları sekmesinden kapatılabilir.
  if (app.isPackaged) {
    try { app.setLoginItemSettings({ openAtLogin: true }); } catch (e) {}
  }
  // Mac: Dock'ta simge istemiyoruz — biz bir çubuğuz, klasik pencere değil
  if (IS_MAC && app.dock) { try { app.dock.hide(); } catch (e) {} }
  loadDevice();
  makeWindow();
  makeTray();
});

app.on('window-all-closed', () => app.quit());
