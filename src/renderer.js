// Arayüz mantığı: hover, sekmeler, tema, saat, canlı veriler, AI sohbet
const body = document.body;
const wrap = document.getElementById('wrap');
const bar = document.getElementById('bar');

let isOpen = false;

function open() {
  if (isOpen) return;
  isOpen = true;
  body.classList.add('open');
  window.api.expand();
  tick(); tickBattery(); // panel açılır açılmaz verileri tazele
  if (currentPage === 'ai') showAi();
}
function close() {
  if (!isOpen) return;
  isOpen = false;
  if (aiVisible) hideAi(); // pencere küçülmeden gömülü siteyi gizle
  body.classList.remove('open');
  window.api.collapse();
}

// Çubuğun üzerine gelince açılır; KENDİLİĞİNDEN KAPANMAZ — ✕ veya tepsi ikonu kapatır
bar.addEventListener('mouseenter', open);
bar.addEventListener('mousemove', open);

document.getElementById('closeBtn').addEventListener('click', close);

// Tepsi ikonuna sol tık: aç / kapat
window.api.onTrayToggle((openIt) => {
  if (openIt) open(); else close();
});

// ---------- sekmeler ----------
let currentPage = 'home';
document.querySelectorAll('.tab').forEach((t) => {
  t.addEventListener('click', () => {
    document.querySelectorAll('.tab').forEach((x) => x.classList.remove('on'));
    document.querySelectorAll('.page').forEach((x) => x.classList.remove('on'));
    t.classList.add('on');
    document.getElementById('p-' + t.dataset.page).classList.add('on');
    currentPage = t.dataset.page;
    if (currentPage === 'ai') showAi();
    else hideAi();
  });
});

// ---------- gömülü AI sekmesi ----------
let aiVisible = false;
let aiUrl = 'https://chatgpt.com';
try { aiUrl = localStorage.getItem('ishe-ai-url') || aiUrl; } catch (e) {}

function syncAiBounds() {
  const host = document.getElementById('aihost');
  const r = host.getBoundingClientRect();
  window.api.aiBounds({ x: r.x, y: r.y, w: r.width, h: r.height });
}
function showAi() {
  window.api.aiOpen(aiUrl);
  aiVisible = true;
  document.getElementById('aihost').style.visibility = 'hidden'; // çizgi kutunun üstüne binsin
  requestAnimationFrame(() => requestAnimationFrame(syncAiBounds));
}
function hideAi() {
  aiVisible = false;
  window.api.aiHide();
  document.getElementById('aihost').style.visibility = 'visible';
}
document.querySelectorAll('.prov').forEach((p) => {
  p.addEventListener('click', () => {
    document.querySelectorAll('.prov').forEach((x) => x.classList.remove('on'));
    p.classList.add('on');
    aiUrl = p.dataset.url;
    try { localStorage.setItem('ishe-ai-url', aiUrl); } catch (e) {}
    if (currentPage === 'ai') window.api.aiOpen(aiUrl);
  });
});
document.getElementById('aiBack').addEventListener('click', () => window.api.aiNav('back'));
document.getElementById('aiRel').addEventListener('click', () => window.api.aiNav('reload'));
window.addEventListener('resize', () => { if (aiVisible) syncAiBounds(); });

// ---------- tema ----------
const themeBtn = document.getElementById('themeBtn');
function applyTheme(t) {
  document.documentElement.dataset.theme = t;
  themeBtn.textContent = t === 'dark' ? '☀️' : '🌙';
  try { localStorage.setItem('ishe-theme-v2', t); } catch (e) {}
}
try { applyTheme(localStorage.getItem('ishe-theme-v2') || 'dark'); } catch (e) { applyTheme('dark'); }
themeBtn.addEventListener('click', () =>
  applyTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark')
);

// ---------- saat ----------
function tickClock() {
  const now = new Date();
  document.getElementById('clockTime').textContent =
    now.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
  document.getElementById('clockDate').textContent =
    now.toLocaleDateString('tr-TR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
}
tickClock();
setInterval(tickClock, 1000);

// ---------- canlı sistem verileri (yalnızca panel açıken sorgulanır) ----------
function gb(bytes) { return (bytes / 1073741824).toFixed(1); }
function setBar(el, pct) {
  el.style.width = pct + '%';
  el.className = pct > 90 ? 'bad' : pct > 75 ? 'warn' : '';
}

async function tick() {
  if (!isOpen) return; // kapalıyken boş yere sistem yorma (donma düzeltmesi)
  const s = await window.api.stats();
  if (!s || !isOpen) return;

  const ramPct = s.memTotal ? Math.round((s.memUsed / s.memTotal) * 100) : 0;
  const diskPct = s.diskTotal ? Math.round((s.diskUsed / s.diskTotal) * 100) : 0;

  document.getElementById('vCpu').textContent = '%' + Math.round(s.cpu);
  setBar(document.getElementById('bCpu'), Math.round(s.cpu));

  document.getElementById('vRam').textContent = gb(s.memUsed) + ' / ' + gb(s.memTotal) + ' GB';
  setBar(document.getElementById('bRam'), ramPct);

  document.getElementById('vDisk').textContent = gb(s.diskUsed) + ' / ' + gb(s.diskTotal) + ' GB (%' + diskPct + ')';
  setBar(document.getElementById('bDisk'), diskPct);

  // Sistem açık kalma süresi: işletim sistemi önyüklendiği andan itibaren sayar,
  // bilgisayar her açıldığında kendiliğinden sıfırlanır (Windows'un kendi sayacı).
  const h = Math.floor(s.uptime / 3600), m = Math.floor((s.uptime % 3600) / 60);
  document.getElementById('upV').textContent = h + ' sa ' + m + ' dk';
  const boot = new Date(Date.now() - s.uptime * 1000);
  const gun = boot.toDateString() === new Date().toDateString() ? 'Bugün' : boot.toLocaleDateString('tr-TR');
  document.getElementById('upS').textContent =
    gun + ' ' + boot.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' }) + "'de açıldı";
}

async function tickBattery() {
  const b = await window.api.battery();
  const v = document.getElementById('batV'), s = document.getElementById('batS');
  if (!b) { v.textContent = '—'; s.textContent = 'masaüstü — pil yok'; return; }
  v.textContent = '%' + b.pct;
  s.textContent = b.charging ? 'şarj oluyor ⚡' : 'pilde çalışıyor';
}

tickBattery();
setInterval(tick, 2500);
setInterval(tickBattery, 15000);

// ---------- hızlı işlemler ----------
document.querySelectorAll('.chip').forEach((btn) => {
  btn.addEventListener('click', () => window.api.action(btn.dataset.a));
});

// ---------- Yerel dosya arama (hiçbir veri dışarı gitmez) ----------
const fq = document.getElementById('fq');
const fbtn = document.getElementById('fsbtn');
const fmsg = document.getElementById('fsmsg');
const fresults = document.getElementById('fresults');
let fbusy = false;

async function fileSearch() {
  const text = fq.value.trim();
  if (!text || fbusy) return;
  fbusy = true;
  fmsg.textContent = 'Aranıyor…';
  fresults.innerHTML = '';
  const r = await window.api.fileSearch(text);
  fbusy = false;
  if (!r.ok) { fmsg.textContent = r.error; return; }
  if (!r.results.length) { fmsg.textContent = '"' + text + '" içeren dosya bulunamadı. (Windows araması tarandı; bulunamazsa klasör taraması da denendi.)'; return; }
  fmsg.textContent = r.results.length + ' sonuç — tıklayınca açılır' + (r.viaIndex ? ' (Windows araması)' : ' (klasör taraması)');
  for (const it of r.results) {
    const row = document.createElement('div');
    row.className = 'fitem';

    const icon = document.createElement('span');
    icon.textContent = it.dir ? '📁' : '📄';

    const name = document.createElement('span');
    name.className = 'fn';
    name.textContent = it.name;

    const fp = document.createElement('span');
    fp.className = 'fp';
    fp.textContent = it.path.replace(/^.*\\(?=\\)/, '');

    const show = document.createElement('button');
    show.className = 'fshow';
    show.textContent = '📂 klasörde göster';
    show.addEventListener('click', (e) => {
      e.stopPropagation();
      window.api.fileShow(it.path);
    });

    row.append(icon, name, fp, show);
    row.title = it.path;
    row.addEventListener('click', async () => {
      const o = await window.api.fileOpen(it.path);
      if (!o.ok) fmsg.textContent = 'Açılamadı: ' + o.error;
    });
    fresults.appendChild(row);
  }
}

fbtn.addEventListener('click', fileSearch);
fq.addEventListener('keydown', (e) => { if (e.key === 'Enter') fileSearch(); });

// ---------- Sunucu bağlantısı ayarı ----------
const srv = document.getElementById('srv');
const srvStatus = document.getElementById('srvStatus');

async function refreshServerStatus() {
  const info = await window.api.getServer();
  if (!srv.value) srv.value = info.url;
  srvStatus.textContent = 'durum sorgulanıyor…';
  const p = await window.api.pingServer();
  srvStatus.textContent = p.ok
    ? '✅ Bağlı — ' + p.url
    : '❌ Sunucuya ulaşılamıyor: ' + p.url + ' (adresin doğru olduğundan emin ol)';
  srvStatus.style.color = p.ok ? 'var(--accent)' : 'var(--bad)';
}
refreshServerStatus();

document.getElementById('srvSave').addEventListener('click', async () => {
  const r = await window.api.setServer(srv.value.trim());
  if (!r.ok) { srvStatus.textContent = '⚠ ' + r.error; srvStatus.style.color = 'var(--warn)'; return; }
  refreshServerStatus();
});

// ---------- AI sohbet (Evren) ----------
// Çubuğun sağındaki — ve ✕ düğmeleri
document.getElementById('barMin').addEventListener('click', (e) => { e.stopPropagation(); window.api.barMin(); });
document.getElementById('barClose').addEventListener('click', (e) => { e.stopPropagation(); window.api.barHide(); });

// Mac'te düğme adları Mac programlarının adlarıyla görünür
if (window.api.platform === 'darwin') {
  const MAC_LABELS = {
    notepad: '📝 TextEdit', sndvol: '🔊 Ses Ayarları', taskmgr: '🛠 Activity Monitor',
    startup: '🚀 Giriş Öğeleri', temp: '🧹 Önbellek Klasörü',
  };
  document.querySelectorAll('[data-a]').forEach((b) => {
    const k = b.getAttribute('data-a');
    if (MAC_LABELS[k]) b.textContent = MAC_LABELS[k];
  });
}

const chat = document.getElementById('chat');
const q = document.getElementById('q');
let busy = false;

function addMsg(text, who) {
  const d = document.createElement('div');
  d.className = 'msg ' + who;
  let target = d;
  if (who === 'ai') {
    const av = document.createElement('div');
    av.className = 'av';
    av.textContent = '✦';
    target = document.createElement('div');
    target.className = 'bub';
    d.append(av, target);
  }
  target.textContent = text;
  chat.appendChild(d);
  chat.scrollTop = chat.scrollHeight;
  return target;
}

// Güvenli biçimlendirme: önce kaçış, sonra **kalın** → <b> (sohbet görsellerindeki gibi)
function setBubble(el, text) {
  el.innerHTML = String(text)
    .replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]))
    .replace(/\*\*([^*\n]+)\*\*/g, '<b>$1</b>');
}

// Akış (streaming) dinleyicileri: yanıt gelirken balonun içine yazılır
let cur = null; // { el, timer, gotFirst }
window.api.onChatChunk((t) => {
  if (!cur) return;
  if (!cur.gotFirst) {
    cur.gotFirst = true;
    clearInterval(cur.timer);
    cur.el.textContent = '';
  }
  cur.el.textContent += t;
  chat.scrollTop = chat.scrollHeight;
});

async function send() {
  const text = q.value.trim();
  if (!text || busy) return;
  busy = true;
  addMsg(text, 'me');
  q.value = '';

  const bubble = addMsg('Düşünüyor…', 'ai');
  const t0 = Date.now();
  cur = { el: bubble, gotFirst: false, timer: null };
  cur.timer = setInterval(() => {
    if (cur && !cur.gotFirst) bubble.textContent = 'Düşünüyor… ' + Math.round((Date.now() - t0) / 1000) + ' sn';
  }, 1000);

  try {
    const r = await window.api.chat(text);
    clearInterval(cur.timer);
    if (r.ok) setBubble(bubble, r.reply.trim());
    else setBubble(bubble, 'Bir sorun oluştu: ' + r.error);
  } catch (e) {
    clearInterval(cur.timer);
    setBubble(bubble, 'Beklenmeyen bir hata oldu.');
  }
  chat.scrollTop = chat.scrollHeight;
  cur = null;
  busy = false;
  q.focus();
}

document.getElementById('sendbtn').addEventListener('click', send);
q.addEventListener('keydown', (e) => { if (e.key === 'Enter') send(); });

// ---------- Hava durumu (ücretsiz, anahtarsız: ipwho.is + open-meteo) ----------
const WMO = (c) =>
  c === 0 ? '☀️ Açık' : c <= 2 ? '🌤 Az bulutlu' : c === 3 ? '☁️ Parçalı bulutlu'
  : c <= 48 ? '🌫 Sisli' : c <= 67 ? '🌧 Yağmurlu' : c <= 77 ? '❄️ Karlı'
  : c <= 82 ? '🌦 Sağanak' : '⛈ Fırtınalı';

// Kayıtlı şehir varsa onu, yoksa IP konumunu kullan
let wCity = null; // { name, lat, lon }
try { wCity = JSON.parse(localStorage.getItem('ishe-city')) || null; } catch (e) {}

async function loadWeather() {
  const v = document.getElementById('wV'), s = document.getElementById('wS');
  try {
    let c = wCity;
    if (!c) {
      const g = await fetch('https://ipwho.is/').then((r) => r.json());
      if (!g || !g.success) throw new Error('konum');
      c = { name: g.city, lat: g.latitude, lon: g.longitude };
    }
    const w = await fetch(
      `https://api.open-meteo.com/v1/forecast?latitude=${c.lat}&longitude=${c.lon}&current=temperature_2m,weather_code`
    ).then((r) => r.json());
    const durum = WMO(w.current.weather_code); // "☁️ Parçalı bulutlu" gibi
    document.getElementById('wEmo').textContent = durum.split(' ')[0];
    v.textContent = Math.round(w.current.temperature_2m) + '°C';
    s.textContent = c.name + ' — ' + durum;
  } catch (e) {
    v.textContent = '—';
    s.textContent = 'hava bilgisi alınamadı (internet gerekli)';
  }
}
loadWeather();
setInterval(loadWeather, 30 * 60 * 1000); // 30 dakikada bir tazele

// ---- hava DETAY: kart tıklayınca açılır — İL ve İLÇE listelerden seçilir ----
// İl listesi: Vikipedi "Türkiye'nin illeri" kategorisi (81 il), ilçe listesi:
// o ilin kendi kategorisi ("X ilinin ilçeleri"). İkisi de önbelleğe alınır,
// bir kez indirilir. Seçilen ilçenin koordinatı open-meteo'dan alınır.
const wDetail = document.getElementById('wDetail');
const wTab = document.getElementById('wTab');
const wIlSel = document.getElementById('wIl');
const wIlceSel = document.getElementById('wIlce');
const WIKI = 'https://tr.wikipedia.org/w/api.php';

async function wikiMembers(catTitle, type) {
  // origin=* ŞART: Vikipedi'nin sunucusu, bu parametre olmadan tarayıcıdan
  // (CORS) gelen istekleri kesiyor — "liste yüklenemedi" hatasının kökü buydu.
  const r = await fetch(WIKI + '?action=query&list=categorymembers&cmtitle=' +
    encodeURIComponent(catTitle) + '&cmtype=' + (type || 'page') + '&cmlimit=500&format=json&origin=*').then((x) => x.json());
  return (r.query && r.query.categorymembers) || [];
}

let illerLoaded = false;
async function loadIller() {
  if (illerLoaded) return;
  wIlSel.innerHTML = '<option value="">yükleniyor…</option>';
  let iller = null;
  try {
    const cached = JSON.parse(localStorage.getItem('ishe-iller') || 'null');
    if (cached && cached.length > 70) iller = cached;
  } catch (e) {}
  if (!iller) {
    try {
      // 81 il alt kategori olarak duruyor: "Adana (il)" … ama istisnalar var
      // (Hatay/Kocaeli/Sakarya soneksiz). Güvenli yol: gürültüyü elemek.
      let t = await wikiMembers("Kategori:Türkiye'nin illeri", 'subcat');
      iller = t
        .map((m) => m.title.replace('Kategori:', '').replace(/ \(il\)$/, '').trim())
        .filter((x) => { const lc = x.toLocaleLowerCase('tr'); return x && !lc.includes('türkiye') && !lc.includes('taslak') && !lc.includes('şablon'); })
        .filter((x, i, a) => a.indexOf(x) === i)
        .sort((a, b) => a.localeCompare(b, 'tr'));
      if (iller.length < 70) throw new Error('eksik');
      try { localStorage.setItem('ishe-iller', JSON.stringify(iller)); } catch (e) {}
    } catch (e) {
      wIlSel.innerHTML = '<option value="">liste indirilemedi (internet?)</option>';
      return;
    }
  }
  illerLoaded = true;
  wIlSel.innerHTML = '<option value="">il seç…</option>';
  iller.forEach((il) => {
    const o = document.createElement('option'); o.value = il; o.textContent = il;
    wIlSel.appendChild(o);
  });
  if (wCity && wCity.il) { wIlSel.value = wCity.il; loadIlceler(wCity.il, wCity.ilce); }
}

async function loadIlceler(il, preselect) {
  wIlceSel.disabled = true;
  wIlceSel.innerHTML = '<option value="">yükleniyor…</option>';
  let ilceler = null;
  try {
    const cached = JSON.parse(localStorage.getItem('ishe-ilce-' + il) || 'null');
    if (cached && cached.length > 1) ilceler = cached;
  } catch (e) {}
  if (!ilceler) {
    try {
      // ilçeler alt kategori + makale karışık duruyor: "Enez", "Meriç, Edirne" gibi
      let t = await wikiMembers('Kategori:' + il + ' ilinin ilçeleri', 'page|subcat');
      ilceler = t
        .map((m) => m.title.replace('Kategori:', ''))
        .map((x) => x.replace(new RegExp(',\\s*' + il + '$'), '').replace(new RegExp('\\s*\\(' + il + '\\)$'), '').trim())
        .filter((x) => { const lc = x.toLocaleLowerCase('tr'); return x && x !== il && !lc.includes('ilçe') && !lc.includes('şablon') && !lc.includes('liste') && !x.includes(':') && !x.includes(','); })
        .filter((x, i, a) => a.indexOf(x) === i)
        .sort((a, b) => a.localeCompare(b, 'tr'));
      if (!ilceler.length) throw new Error('bos');
      try { localStorage.setItem('ishe-ilce-' + il, JSON.stringify(ilceler)); } catch (e) {}
    } catch (e) {
      wIlceSel.innerHTML = '<option value="">ilçeler indirilemedi</option>';
      return;
    }
  }
  wIlceSel.disabled = false;
  wIlceSel.innerHTML = '<option value="">ilçe seç…</option>';
  ilceler.forEach((ic) => {
    const o = document.createElement('option'); o.value = ic; o.textContent = ic;
    wIlceSel.appendChild(o);
  });
  if (preselect && ilceler.includes(preselect)) { wIlceSel.value = preselect; pickIlce(il, preselect, true); }
}

// Seçilen ilçenin koordinatını bul, kaydet, hava durumunu + 5 günü göster
async function pickIlce(il, ilce, skipFetch) {
  if (!il || !ilce) return;
  if (skipFetch && wCity && wCity.il === il && wCity.ilce === ilce) { showForecast(wCity); return; }
  wTab.textContent = 'konum aranıyor…';
  try {
    const g = await fetch('https://geocoding-api.open-meteo.com/v1/search?name=' +
      encodeURIComponent(ilce) + '&count=20&country=TR&language=tr&format=json').then((r) => r.json());
    const res = g.results || [];
    if (!res.length) { wTab.textContent = '"' + ilce + '" için konum bulunamadı'; return; }
    const norm = (s) => (s || '').toLocaleLowerCase('tr').replace(/[ıi]/g, 'i');
    const best = res.find((r) => norm(r.admin1) === norm(il)) || res[0];
    wCity = { name: ilce + ' / ' + il, il, ilce, lat: best.latitude, lon: best.longitude };
    try { localStorage.setItem('ishe-city', JSON.stringify(wCity)); } catch (e) {}
    loadWeather();
    showForecast(wCity);
  } catch (e) { wTab.textContent = 'konum alınamadı'; }
}

wIlSel.addEventListener('change', () => { if (wIlSel.value) loadIlceler(wIlSel.value); else { wIlceSel.disabled = true; wIlceSel.innerHTML = '<option value="">önce il seç</option>'; } });
wIlceSel.addEventListener('change', () => { if (wIlceSel.value) pickIlce(wIlSel.value, wIlceSel.value); });

async function showForecast(c) {
  wTab.textContent = 'yükleniyor…';
  try {
    const f = await fetch(
      `https://api.open-meteo.com/v1/forecast?latitude=${c.lat}&longitude=${c.lon}` +
      `&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max,weather_code&forecast_days=5&timezone=auto`
    ).then((r) => r.json());
    wTab.innerHTML = '';
    f.daily.time.forEach((d, i) => {
      const row = document.createElement('div'); row.className = 'wrow';
      const day = document.createElement('span'); day.className = 'day';
      day.textContent = i === 0 ? 'Bugün' : new Date(d).toLocaleDateString('tr-TR', { weekday: 'short', day: 'numeric' });
      const emo = document.createElement('span'); emo.className = 'emo'; emo.textContent = WMO(f.daily.weather_code[i]).split(' ')[0];
      const tmp = document.createElement('span'); tmp.className = 'tmp';
      tmp.innerHTML = `<b>${Math.round(f.daily.temperature_2m_max[i])}°</b> / ${Math.round(f.daily.temperature_2m_min[i])}°`;
      const rain = document.createElement('span'); rain.className = 'rain'; rain.textContent = '💧%' + (f.daily.precipitation_probability_max[i] ?? 0);
      row.append(day, emo, tmp, rain);
      wTab.appendChild(row);
    });
    const t = document.createElement('div');
    t.style.cssText = 'font-size:11px;color:var(--dim);margin-top:6px;text-align:center';
    t.textContent = c.name + ' — 5 günlük tahmin';
    wTab.appendChild(t);
  } catch (e) {
    wTab.textContent = 'tahmin alınamadı';
  }
}

document.getElementById('wCard').addEventListener('click', () => {
  const open = wDetail.style.display !== 'none';
  wDetail.style.display = open ? 'none' : '';
  if (!open) {
    loadIller();
    if (wCity) showForecast(wCity);
  }
});

// ---------- Zamanlayıcı ----------
const tmDisp = document.getElementById('tmDisp');
let tmTotal = 300, tmLeft = 300, tmInt = null;

const tmMenu = document.getElementById('tmMenu');
function tmRender(running) {
  const m = Math.floor(tmLeft / 60), s = tmLeft % 60;
  tmDisp.textContent = String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0') + (running || tmInt ? '' : ' ▾');
}

// Süre seçme menüsü: sayıya tıklayınca açılır
tmDisp.addEventListener('click', (e) => {
  e.stopPropagation();
  tmMenu.classList.toggle('open');
});
tmMenu.addEventListener('click', (e) => e.stopPropagation());
document.querySelectorAll('#tmMenu [data-m]').forEach((b) => {
  b.addEventListener('click', () => {
    tmStop();
    tmTotal = tmLeft = Number(b.dataset.m) * 60;
    tmMenu.classList.remove('open');
    tmRender();
  });
});
function tmCustomApply() {
  const n = parseInt(document.getElementById('tmC').value, 10);
  if (!n || n < 1 || n > 600) return;
  tmStop();
  tmTotal = tmLeft = n * 60;
  document.getElementById('tmC').value = '';
  tmMenu.classList.remove('open');
  tmRender();
}
document.getElementById('tmCgo').addEventListener('click', tmCustomApply);
document.getElementById('tmC').addEventListener('keydown', (e) => { if (e.key === 'Enter') tmCustomApply(); });
// menü dışına tıklayınca kapat
document.addEventListener('click', () => tmMenu.classList.remove('open'));
function tmStop() {
  if (tmInt) { clearInterval(tmInt); tmInt = null; }
  document.getElementById('tmGo').textContent = '▶ Başlat';
}
function tmBeep() {
  try {
    const ac = new AudioContext();
    [0, 0.6, 1.2].forEach((d) => {
      const o = ac.createOscillator(), gain = ac.createGain();
      o.frequency.value = 880; o.connect(gain); gain.connect(ac.destination);
      gain.gain.setValueAtTime(0.25, ac.currentTime + d);
      gain.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + d + 0.4);
      o.start(ac.currentTime + d); o.stop(ac.currentTime + d + 0.45);
    });
  } catch (e) {}
  try { new Notification('ISHE Asistan', { body: 'Süre doldu! ⏰' }); } catch (e) {}
}
document.getElementById('tmRs').addEventListener('click', () => { tmStop(); tmLeft = tmTotal; tmRender(); });
document.getElementById('tmGo').addEventListener('click', () => {
  if (tmInt) { tmStop(); tmRender(); return; }
  if (tmLeft <= 0) tmLeft = tmTotal;
  document.getElementById('tmGo').textContent = '⏸ Duraklat';
  tmInt = setInterval(() => {
    tmLeft--;
    tmRender(true);
    if (tmLeft <= 0) { tmStop(); tmRender(true); tmBeep(); }
  }, 1000);
});
tmRender();

