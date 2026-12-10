'use strict';
/* ========== Estado ========== */
const $ = (id) => document.getElementById(id);
const Native = window.AndroidBridge || null;
const LS = { get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } },
             set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} } };

let S = Object.assign({}, DEFAULTS, LS.get('pg.settings', {}));
let items = [];            // {text, seed, blob, url, hex, name}
let renderedWith = '';     // firma de estilo usada al generar
let pvIndex = 0, pvSeed = (Math.random() * 2 ** 31) | 0;
let viewerIdx = -1, busy = false;

const newSeed = () => (Math.random() * 2 ** 31) | 0;
const styleSig = () => JSON.stringify(S);
const phrases = () => $('phrases').value.split('\n').map((s) => s.trim()).filter(Boolean);
const SAMPLE = 'Escribe tus frases en la pestaña Texto';

function toast(msg, ms = 2200) {
  const t = $('toast'); t.textContent = msg; t.classList.add('on');
  clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('on'), ms);
}
function saveSettings() { LS.set('pg.settings', S); }

/* ========== Definición de controles ========== */
const G = (title, ctrls) => ({ title, ctrls });
const QUICK = [
  { k: 'textSize', label: 'Tamaño del texto', type: 'range', min: 20, max: 120, step: 1 },
  { k: 'curve', label: 'Curvatura · 0 = recta', type: 'range', min: -60, max: 60, step: 1 },
];
const CONTROLS = [
  G('Texto', [
    { k: 'fontWeight', label: 'Grosor', type: 'select', opts: [['300', 'Light'], ['400', 'Normal'], ['500', 'Medio'], ['700', 'Negrita'], ['900', 'Black']] },
    { k: 'align', label: 'Alineación', type: 'select', opts: [['left', 'Izquierda'], ['center', 'Centro'], ['right', 'Derecha']] },
    { k: 'textColor', label: 'Color', type: 'select', opts: [['white', 'Blanco'], ['black', 'Negro'], ['auto', 'Automático']] },
    { k: 'lineGap', label: 'Interlineado', type: 'range', min: -60, max: 60, step: 1 },
    { k: 'vAdjust', label: 'Ajuste vertical', type: 'range', min: -15, max: 15, step: 1 },
    { k: 'marginX', label: 'Margen lateral', type: 'range', min: 20, max: 350, step: 5 },
    { k: 'marginY', label: 'Margen vertical', type: 'range', min: 20, max: 400, step: 5 },
  ]),
  G('Curva', [
    { k: 'curveType', label: 'Tipo', type: 'select', opts: [['onda', 'Onda'], ['arco', 'Arco']] },
    { k: 'freq', label: 'Frecuencia', type: 'range', min: 0.001, max: 0.03, step: 0.001, show: () => S.curveType === 'onda' },
  ]),
  G('Burbuja', [
    { k: 'bubble', label: 'Burbujas de chat', type: 'check' },
    { k: 'bubbleBlur', label: 'Desenfoque', type: 'range', min: 0, max: 60, step: 1 },
    { k: 'bubbleTint', label: 'Tinte blanco %', type: 'range', min: 0, max: 60, step: 1 },
    { k: 'roundness', label: 'Redondez %', type: 'range', min: 0, max: 50, step: 1 },
    { k: 'padX', label: 'Relleno lateral', type: 'range', min: 0, max: 80, step: 1 },
    { k: 'padY', label: 'Relleno vertical', type: 'range', min: 0, max: 50, step: 1 },
    { k: 'tail', label: 'Colita en la última línea', type: 'check' },
  ]),
  G('Emoji', [
    { k: 'emojiOn', label: 'Emoji arriba', type: 'check' },
    { k: 'emoji', label: 'Emoji', type: 'text' },
    { k: 'emojiSize', label: 'Tamaño', type: 'range', min: 20, max: 160, step: 1 },
    { k: 'emojiGap', label: 'Espacio inferior', type: 'range', min: -40, max: 120, step: 1 },
  ]),
  G('Fondo', [
    { k: 'hueCenter', label: 'Tono central', type: 'range', min: 0, max: 360, step: 1, show: () => S.palette === 'custom' },
    { k: 'hueSpread', label: 'Variación de tono ±', type: 'range', min: 0, max: 180, step: 1, show: () => S.palette === 'custom' },
    { k: 'satMin', label: 'Saturación mínima %', type: 'range', min: 0, max: 100, step: 1, show: () => S.palette === 'custom' },
    { k: 'briMin', label: 'Brillo mínimo %', type: 'range', min: 0, max: 100, step: 1, show: () => S.palette === 'custom' },
    { k: 'blobs', label: 'Manchas', type: 'range', min: 0, max: 8, step: 1 },
    { k: 'blobRadius', label: 'Tamaño de manchas', type: 'range', min: 100, max: 900, step: 10 },
    { k: 'blobBlur', label: 'Desenfoque de manchas', type: 'range', min: 0, max: 100, step: 1 },
    { k: 'bgBlur', label: 'Desenfoque general', type: 'range', min: 0, max: 100, step: 1 },
    { k: 'grain', label: 'Grano', type: 'range', min: 0, max: 80, step: 1 },
  ]),
  G('Extras', [
    { k: 'pantone', label: 'Texto “PANTONE #HEX”', type: 'check' },
    { k: 'pantoneSize', label: 'Tamaño Pantone', type: 'range', min: 14, max: 60, step: 1 },
    { k: 'dash', label: 'Guion “—” al final', type: 'check' },
  ]),
  G('Salida', [
    { k: 'scale', label: 'Resolución', type: 'select', opts: [[1, '1× · 1080 px'], [2, '2× · 2160 px'], [3, '3× · 3240 px']], num: true },
    { k: 'format', label: 'Archivo', type: 'select', opts: [['jpg', 'JPG'], ['png', 'PNG']] },
    { k: 'quality', label: 'Calidad JPG', type: 'range', min: 70, max: 100, step: 1 },
  ]),
];

function makeCtl(c) {
  let el;
  if (c.type === 'check') {
    el = document.createElement('label'); el.className = 'sw';
    el.innerHTML = `<span>${c.label}</span><input type="checkbox">`;
    const i = el.querySelector('input'); i.checked = !!S[c.k];
    i.onchange = () => setOpt(c.k, i.checked);
  } else {
    el = document.createElement('div'); el.className = 'ctl';
    const fmt = (v) => (c.step && c.step < 1 ? Number(v).toFixed(3) : v);
    el.innerHTML = `<div class="lab"><span>${c.label}</span>${c.type === 'range' ? `<output>${fmt(S[c.k])}</output>` : ''}</div>`;
    let i;
    if (c.type === 'range') {
      i = document.createElement('input'); i.type = 'range'; i.min = c.min; i.max = c.max; i.step = c.step; i.value = S[c.k];
      i.oninput = () => { el.querySelector('output').textContent = fmt(i.value); setOpt(c.k, parseFloat(i.value)); };
    } else if (c.type === 'select') {
      i = document.createElement('select');
      for (const [v, t] of c.opts) { const o = document.createElement('option'); o.value = v; o.textContent = t; i.appendChild(o); }
      i.value = String(S[c.k]);
      i.onchange = () => setOpt(c.k, c.num ? Number(i.value) : i.value);
    } else {
      i = document.createElement('input'); i.type = 'text'; i.value = S[c.k];
      i.oninput = () => setOpt(c.k, i.value);
    }
    el.appendChild(i);
  }
  if (c.show) { el.dataset.show = c.k; el._show = c.show; el.style.display = c.show() ? '' : 'none'; }
  return el;
}

function buildControls() {
  const q = $('quickCtl'); q.innerHTML = '';
  QUICK.forEach((c) => q.appendChild(makeCtl(c)));
  const root = $('controls'); root.innerHTML = '';
  for (const g of CONTROLS) {
    const h = document.createElement('div'); h.className = 'grp'; h.textContent = g.title; root.appendChild(h);
    g.ctrls.forEach((c) => root.appendChild(makeCtl(c)));
  }
  buildFontSelect();
}
function refreshVisibility() {
  document.querySelectorAll('[data-show]').forEach((el) => { el.style.display = el._show() ? '' : 'none'; });
}

function setOpt(k, v) {
  S[k] = v; saveSettings();
  refreshVisibility();
  if (k === 'palette' || k === 'ratio' || k === 'scale') buildChips();
  schedulePreview(); updateStale();
}

/* ========== Chips de formato y paleta ========== */
function buildChips() {
  const rc = $('ratioChips'); rc.innerHTML = '';
  for (const r of RATIOS) {
    const b = document.createElement('button'); b.className = 'chip' + (S.ratio === r.id ? ' on' : '');
    b.textContent = r.label; b.onclick = () => setOpt('ratio', r.id);
    rc.appendChild(b);
  }
  const pc = $('paletteChips'); pc.innerHTML = '';
  for (const [k, p] of Object.entries(PALETTES)) {
    const b = document.createElement('button'); b.className = 'chip' + (S.palette === k ? ' on' : '');
    let col = 'conic-gradient(red,yellow,lime,cyan,blue,magenta,red)';
    if (k !== 'custom' && k !== 'total') {
      const [h0, h1] = p.hues[0];
      col = rgbCss(hsvToRgb((h0 + h1) / 2, (p.s[0] + p.s[1]) / 2, (p.v[0] + p.v[1]) / 2));
    }
    b.innerHTML = `<span class="dot" style="background:${col}"></span>${p.label}`;
    b.onclick = () => { setOpt('palette', k); if (k === 'custom') { document.querySelector('details.more').open = true; } };
    pc.appendChild(b);
  }
  const R = ratioOf(S);
  document.documentElement.style.setProperty('--ar', `${R.w}/${R.h}`);
  $('sizeLbl').textContent = `${R.w * S.scale}×${R.h * S.scale}`;
}

/* ========== Fuentes: Google Fonts ========== */
const GOOGLE_FONTS = ['Inter', 'Poppins', 'Montserrat', 'DM Sans', 'Manrope', 'Outfit', 'Space Grotesk', 'Bricolage Grotesque',
  'Rubik', 'Kanit', 'Syne', 'Unbounded', 'Righteous', 'Archivo Black', 'Anton', 'Bebas Neue', 'Oswald', 'League Spartan',
  'Playfair Display', 'DM Serif Display', 'Instrument Serif', 'Fraunces', 'Lora', 'Abril Fatface',
  'Caveat', 'Dancing Script', 'Pacifico', 'Lobster', 'Permanent Marker', 'Space Mono'];
const gfLoaded = new Map();
function loadGoogleFont(name) {
  if (gfLoaded.has(name)) return gfLoaded.get(name);
  const fam = encodeURIComponent(name).replace(/%20/g, '+');
  const tries = [`${fam}:wght@300;400;500;700;900`, `${fam}:wght@400;700`, fam];
  const p = (async () => {
    for (const t of tries) {
      const res = await fetch(`https://fonts.googleapis.com/css2?family=${t}&display=block`).catch(() => null);
      if (res && res.ok) {
        const st = document.createElement('style'); st.textContent = await res.text(); document.head.appendChild(st);
        return true;
      }
      if (!res) throw new Error('sin conexión');
    }
    throw new Error(`“${name}” no existe en Google Fonts`);
  })();
  gfLoaded.set(name, p);
  p.catch(() => gfLoaded.delete(name));
  return p;
}
function buildFontSelect() {
  const sel = $('fontSel'); sel.innerHTML = '';
  const add = (parent, v, t) => { const o = document.createElement('option'); o.value = v; o.textContent = t; parent.appendChild(o); };
  const g1 = document.createElement('optgroup'); g1.label = 'Sistema';
  add(g1, 'system', 'Sans'); add(g1, 'serif', 'Serif'); add(g1, 'mono', 'Mono'); sel.appendChild(g1);
  const extra = LS.get('pg.gfExtra', []);
  const g2 = document.createElement('optgroup'); g2.label = 'Google Fonts';
  [...new Set([...extra, ...GOOGLE_FONTS])].forEach((f) => add(g2, 'gf:' + f, f)); sel.appendChild(g2);
  if (customFontName) { const g3 = document.createElement('optgroup'); g3.label = 'Mi fuente'; add(g3, 'custom', customFontName); sel.appendChild(g3); }
  sel.value = S.fontFamily;
  if (sel.value !== S.fontFamily) sel.value = 'system';
}
async function useFont(v) {
  if (v.startsWith('gf:')) {
    toast('Cargando fuente…', 8000);
    try { await loadGoogleFont(v.slice(3)); toast(v.slice(3)); }
    catch (e) { toast('No se pudo cargar: ' + e.message); $('fontSel').value = S.fontFamily; return false; }
  }
  setOpt('fontFamily', v); return true;
}
let customFontName = '';

/* ========== Vista previa ========== */
let pvTimer = 0, pvRun = 0;
function schedulePreview() { clearTimeout(pvTimer); pvTimer = setTimeout(drawPreview, 120); }
async function drawPreview() {
  if (!$('createTab').classList.contains('on')) return;
  const run = ++pvRun;
  const list = phrases();
  pvIndex = list.length ? ((pvIndex % list.length) + list.length) % list.length : 0;
  const text = list[pvIndex] || SAMPLE;
  $('pvLbl').textContent = list.length ? `${pvIndex + 1} / ${list.length}` : 'ejemplo';
  await ensureFont();
  if (run !== pvRun) return;
  const cv = $('preview');
  const cssW = Math.min(cv.parentElement.clientWidth, 520);
  const k = Math.min(1, (cssW * (window.devicePixelRatio || 1)) / 1080);
  const { canvas } = renderPost(text, pvSeed, S, k);
  cv.width = canvas.width; cv.height = canvas.height;
  cv.getContext('2d').drawImage(canvas, 0, 0);
}

/* ========== Generación ========== */
function canvasToBlob(c) {
  const type = S.format === 'png' ? 'image/png' : 'image/jpeg';
  return new Promise((res) => c.toBlob(res, type, S.quality / 100));
}
const tick = () => new Promise((r) => setTimeout(r, 0));

async function renderItem(it, i) {
  await ensureFont();
  const { canvas, hex } = renderPost(it.text, it.seed, S, S.scale);
  const blob = await canvasToBlob(canvas);
  if (it.url) URL.revokeObjectURL(it.url);
  it.blob = blob; it.url = URL.createObjectURL(blob); it.hex = hex;
  it.name = `post_${String(i + 1).padStart(2, '0')}_${hex.slice(1)}.${S.format === 'png' ? 'png' : 'jpg'}`;
}

async function generateAll(keepSeeds) {
  if (busy) return;
  const list = phrases();
  if (!keepSeeds) {
    if (!list.length) { toast('Pega al menos una frase'); return; }
    items.forEach((it) => it.url && URL.revokeObjectURL(it.url));
    items = list.map((text) => ({ text, seed: newSeed() }));
  }
  busy = true; setBusyUI(true); showTab('postsTab'); renderGrid();
  const prog = $('prog'); prog.style.display = 'block';
  for (let i = 0; i < items.length; i++) {
    prog.firstElementChild.style.width = `${(i / items.length) * 100}%`;
    await tick();
    try { await renderItem(items[i], i); } catch (e) { console.error(e); toast('Error: ' + e.message); }
    updateCell(i);
  }
  prog.firstElementChild.style.width = '100%';
  setTimeout(() => { prog.style.display = 'none'; }, 400);
  renderedWith = styleSig(); updateStale(); $('postsSeg').textContent = `Posts · ${items.length}`;
  busy = false; setBusyUI(false);
  toast(`${items.length} posts listos`);
}
function setBusyUI(b) { ['genBtn', 'saveAllBtn', 'shareAllBtn', 'zipBtn', 'diceAllBtn', 'rerenderBtn'].forEach((id) => ($(id).disabled = b)); }
function updateStale() { $('stale').classList.toggle('on', items.length > 0 && !busy && renderedWith && renderedWith !== styleSig()); }

function renderGrid() {
  const g = $('grid'); g.innerHTML = '';
  $('empty').style.display = items.length ? 'none' : 'block';
  items.forEach((it, i) => {
    const d = document.createElement('div'); d.className = 'it'; d.id = 'cell' + i;
    d.innerHTML = `<span class="n">${i + 1}</span>`;
    d.onclick = () => it.url && openViewer(i);
    g.appendChild(d);
    updateCell(i);
  });
}
function updateCell(i) {
  const d = $('cell' + i), it = items[i]; if (!d) return;
  let img = d.querySelector('img');
  if (it.url) { if (!img) { img = document.createElement('img'); d.prepend(img); } img.src = it.url; }
}

/* ========== Exportar: guardar / compartir ========== */
function blobToB64(blob) {
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(String(r.result).split(',')[1] || '');
    r.onerror = rej; r.readAsDataURL(blob);
  });
}
async function nativeWrite(name, blob) {
  const CH = 3 * 256 * 1024; // múltiplo de 3 → base64 concatenable
  if (blob.size === 0) { Native.writeChunk(name, '', false); return; }
  for (let off = 0; off < blob.size; off += CH) {
    const b64 = await blobToB64(blob.slice(off, off + CH));
    if (!Native.writeChunk(name, b64, off > 0)) throw new Error('No se pudo escribir ' + name);
  }
}
function browserDownload(name, blob) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
const ready = () => items.filter((it) => it.blob);

async function saveFiles(files) {
  if (!files.length) return toast('No hay posts para guardar');
  if (Native) {
    let ok = 0;
    for (const f of files) {
      toast(`Guardando ${ok + 1}/${files.length}…`, 60000);
      await nativeWrite(f.name, f.blob);
      if (Native.saveToDevice(f.name, f.blob.type) === 'ok') ok++;
    }
    const where = files[0].blob.type.startsWith('image/') ? 'Galería › Pictures/PostGen' : 'Descargas/PostGen';
    toast(`${ok} guardado(s) en ${where}`, 3500);
  } else {
    for (const f of files) { browserDownload(f.name, f.blob); await new Promise((r) => setTimeout(r, 300)); }
  }
}

async function shareFiles(files) {
  if (!files.length) return toast('No hay posts para compartir');
  if (Native) {
    toast('Preparando…', 60000);
    for (const f of files) await nativeWrite(f.name, f.blob);
    const mime = files.every((f) => f.blob.type === files[0].blob.type) ? files[0].blob.type : '*/*';
    Native.share(JSON.stringify(files.map((f) => f.name)), mime);
    toast('Elige Drive, OneDrive, WhatsApp…');
    return;
  }
  const fl = files.map((f) => new File([f.blob], f.name, { type: f.blob.type }));
  if (navigator.canShare && navigator.canShare({ files: fl })) {
    try { await navigator.share({ files: fl }); } catch (e) { if (e.name !== 'AbortError') toast(e.message); }
  } else { toast('Este navegador no comparte archivos: se descargarán'); saveFiles(files); }
}

async function zipAll() {
  const f = ready(); if (!f.length) return toast('No hay posts');
  toast('Creando ZIP…', 60000);
  const zip = await makeZip(f);
  const stamp = new Date().toISOString().slice(0, 16).replace(/[-:T]/g, '');
  const file = { name: `posts_${stamp}.zip`, blob: zip };
  if (Native) await saveFiles([file]); else { browserDownload(file.name, zip); toast('ZIP descargado'); }
}

/* ========== Visor ========== */
function openViewer(i) {
  viewerIdx = i; const it = items[i];
  $('vwImg').src = it.url; $('vwLbl').textContent = `${i + 1}/${items.length} · ${it.hex}`;
  $('viewer').classList.add('on');
}
function closeViewer() { $('viewer').classList.remove('on'); viewerIdx = -1; }
async function rerollOne(i) {
  if (busy) return;
  busy = true; items[i].seed = newSeed();
  await tick(); await renderItem(items[i], i); updateCell(i); busy = false;
  if (viewerIdx === i) openViewer(i);
}

/* ========== Fuente personalizada (IndexedDB) ========== */
function idb() {
  return new Promise((res, rej) => {
    const r = indexedDB.open('postgen', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('kv');
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
}
async function idbPut(k, v) { const db = await idb(); return new Promise((res, rej) => { const tx = db.transaction('kv', 'readwrite'); tx.objectStore('kv').put(v, k); tx.oncomplete = res; tx.onerror = () => rej(tx.error); }); }
async function idbGet(k) { const db = await idb(); return new Promise((res) => { const r = db.transaction('kv').objectStore('kv').get(k); r.onsuccess = () => res(r.result); r.onerror = () => res(null); }); }

async function installFont(buf) {
  const ff = new FontFace('PostGenCustom', buf);
  await ff.load(); document.fonts.add(ff);
}
async function ensureFont() {
  const f = S.fontFamily || '';
  if (f.startsWith('gf:')) await loadGoogleFont(f.slice(3)).catch(() => {});
  const fam = f === 'custom' ? 'PostGenCustom' : f.startsWith('gf:') ? f.slice(3) : null;
  if (fam) await document.fonts.load(`${S.fontWeight} 40px "${fam}"`, 'Áa').catch(() => {});
}
$('fontFile').onchange = async (e) => {
  const f = e.target.files[0]; if (!f) return;
  try {
    const buf = await f.arrayBuffer();
    await installFont(buf);
    await idbPut('font', { name: f.name, buf });
    customFontName = f.name.replace(/\.[^.]+$/, ''); S.fontFamily = 'custom'; S.fontWeight = '400'; saveSettings(); buildControls();
    toast(`Fuente “${customFontName}” cargada`); schedulePreview(); updateStale();
  } catch (err) { toast('No se pudo leer la fuente: ' + err.message); }
  e.target.value = '';
};

/* ========== Navegación ========== */
function showTab(id) {
  document.querySelectorAll('section.tab').forEach((x) => x.classList.toggle('on', x.id === id));
  document.querySelectorAll('.seg button').forEach((b) => b.classList.toggle('on', b.dataset.tab === id));
  $('dock').style.display = id === 'createTab' ? '' : 'none';
  if (id === 'createTab') schedulePreview();
}
document.querySelectorAll('.seg button').forEach((b) => (b.onclick = () => showTab(b.dataset.tab)));
window.handleBack = () => {
  if (viewerIdx >= 0) { closeViewer(); return true; }
  if (!$('createTab').classList.contains('on')) { showTab('createTab'); return true; }
  return false;
};

/* ========== Eventos ========== */
$('phrases').value = LS.get('pg.text', '');
const updateCount = () => { const n = phrases().length; $('nLbl').textContent = n || ''; $('genBtn').textContent = n ? `Generar ${n} post${n > 1 ? 's' : ''}` : 'Generar'; };
$('phrases').oninput = () => { LS.set('pg.text', $('phrases').value); updateCount(); schedulePreview(); };
$('fontSel').onchange = (e) => useFont(e.target.value);
$('fontUp').onclick = () => $('fontFile').click();
$('gfAdd').onclick = async () => {
  const name = $('gfName').value.trim().replace(/\s+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
  if (!name) return;
  const extra = LS.get('pg.gfExtra', []);
  if (await useFont('gf:' + name)) {
    if (!extra.includes(name) && !GOOGLE_FONTS.includes(name)) LS.set('pg.gfExtra', [name, ...extra].slice(0, 20));
    buildFontSelect(); $('gfName').value = '';
  }
};
$('genBtn').onclick = () => generateAll(false);
$('pvPrev').onclick = () => { pvIndex--; drawPreview(); };
$('pvNext').onclick = () => { pvIndex++; drawPreview(); };
$('pvDice').onclick = () => { pvSeed = newSeed(); drawPreview(); };
$('resetBtn').onclick = () => { S = Object.assign({}, DEFAULTS); saveSettings(); buildControls(); buildChips(); schedulePreview(); updateStale(); buildFontSelect(); toast('Estilo restablecido'); };
$('saveAllBtn').onclick = () => saveFiles(ready());
$('shareAllBtn').onclick = () => shareFiles(ready());
$('zipBtn').onclick = zipAll;
$('diceAllBtn').onclick = () => { if (!items.length) return toast('Primero genera posts'); items.forEach((it) => (it.seed = newSeed())); generateAll(true); };
$('rerenderBtn').onclick = () => generateAll(true);
$('vwClose').onclick = closeViewer;
$('vwPrev').onclick = () => openViewer((viewerIdx - 1 + items.length) % items.length);
$('vwNext').onclick = () => openViewer((viewerIdx + 1) % items.length);
$('vwDice').onclick = () => rerollOne(viewerIdx);
$('vwSave').onclick = () => saveFiles([items[viewerIdx]]);
$('vwShare').onclick = () => shareFiles([items[viewerIdx]]);
window.addEventListener('resize', schedulePreview);

/* ========== Inicio ========== */
(async function init() {
  if (Native) try { Native.clearCache(); } catch {}
  buildControls(); buildChips(); updateCount();
  try { const f = await idbGet('font'); if (f && f.buf) { await installFont(f.buf); customFontName = f.name.replace(/\.[^.]+$/, ''); buildFontSelect(); } }
  catch (e) { console.warn('font', e); }
  if (S.fontFamily === 'custom' && !customFontName) { S.fontFamily = 'system'; saveSettings(); buildFontSelect(); }
  schedulePreview();
})();
