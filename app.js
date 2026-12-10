'use strict';
/* ========== Estado ========== */
const $ = (id) => document.getElementById(id);
const Native = window.AndroidBridge || null;
const LS = { get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } },
             set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} } };

let S = Object.assign({}, DEFAULTS, LS.get('pg.settings', {}));
let phrasesText = LS.get('pg.text', '');
let items = [];
let renderedWith = '';
let pvIndex = 0, pvSeed = (Math.random() * 2 ** 31) | 0;
let viewerIdx = -1, busy = false, tool = 'frases', customFontName = '';

const newSeed = () => (Math.random() * 2 ** 31) | 0;
const styleSig = () => JSON.stringify(S);
const phrases = () => phrasesText.split('\n').map((s) => s.trim()).filter(Boolean);
const SAMPLE = 'Toca “Frases” y pega tu texto';
const h = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstChild; };

function toast(msg, ms = 2000, action, onAction) {
  const t = $('toast'), a = $('toastAct');
  $('toastMsg').textContent = msg;
  a.textContent = action || ''; a.classList.toggle('on', !!action);
  a.onclick = () => { t.classList.remove('on'); onAction && onAction(); };
  t.classList.add('on');
  clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('on'), ms);
}
function saveSettings() { LS.set('pg.settings', S); }

function setOpt(k, v, rebuild) {
  S[k] = v; saveSettings();
  if (rebuild) openTool(tool, true);
  if (k === 'ratio') applyRatio();
  schedulePreview(); updateStale();
}

/* ========== Constructores de controles ========== */
function range(k, label, min, max, step = 1) {
  const fmt = (v) => (step < 1 ? Number(v).toFixed(3) : v);
  const el = h(`<div class="row"><div class="rl"><span>${label}</span><output>${fmt(S[k])}</output></div><input type="range" min="${min}" max="${max}" step="${step}"></div>`);
  const i = el.querySelector('input'), o = el.querySelector('output');
  const paint = () => i.style.setProperty('--p', `${((i.value - min) / (max - min)) * 100}%`);
  i.value = S[k]; paint();
  i.oninput = () => { o.textContent = fmt(i.value); paint(); setOpt(k, parseFloat(i.value)); };
  return el;
}
function seg(k, label, opts, rebuild) {
  const el = h(`<div class="row">${label ? `<div class="rl"><span>${label}</span></div>` : ''}<div class="seg"></div></div>`);
  const box = el.querySelector('.seg');
  for (const [v, t] of opts) {
    const b = h(`<button>${t}</button>`);
    if (String(S[k]) === String(v)) b.classList.add('on');
    b.onclick = () => { box.querySelectorAll('button').forEach((x) => x.classList.remove('on')); b.classList.add('on'); setOpt(k, v, rebuild); };
    box.appendChild(b);
  }
  return el;
}
function tog(k, label, rebuild) {
  const el = h(`<label class="tog"><span>${label}</span><input type="checkbox"></label>`);
  const i = el.querySelector('input'); i.checked = !!S[k];
  i.onchange = () => setOpt(k, i.checked, rebuild);
  return el;
}

/* ========== Herramientas ========== */
const IC = {
  frases: '<path d="M4 6h16M4 11h16M4 16h10"/>',
  fuente: '<path d="M3 19L8.5 5 14 19M5.2 14h6.6"/><path d="M20.5 19v-6.2a2.8 2.8 0 00-5.4-1M20.5 15.5c-2.8-.6-5 .2-5 2 0 2 3.3 2.3 5-.5"/>',
  estilo: '<path d="M4 7V5h16v2M12 5v14M9 19h6"/>',
  curva: '<path d="M3 15c3-7 6-7 9 0s6 7 9 0"/>',
  burbuja: '<path d="M4 7a3 3 0 013-3h10a3 3 0 013 3v6a3 3 0 01-3 3h-7l-4 4v-4a3 3 0 01-2-3z"/>',
  fondo: '<path d="M12 3a9 9 0 100 18c1 0 1.6-.7 1.6-1.5 0-1.3-1.1-1.5-1.1-2.6 0-.9.7-1.4 1.6-1.4H17a4 4 0 004-4c0-4.7-4-8.5-9-8.5z"/><circle cx="7.5" cy="11" r="1"/><circle cx="10" cy="7" r="1"/><circle cx="15" cy="7.5" r="1"/>',
  emoji: '<circle cx="12" cy="12" r="9"/><path d="M8.5 14.5a4.5 4.5 0 007 0"/><path d="M9 9.5v.5M15 9.5v.5"/>',
  formato: '<path d="M6 2v16h16"/><path d="M2 6h16v16"/>',
  extras: '<path d="M12 3l2 5.5L19.5 10 14 12l-2 6-2-6-5.5-2L10 8.5z"/>',
  salida: '<path d="M12 15V3M7 8l5-5 5 5"/><path d="M5 14v5a2 2 0 002 2h10a2 2 0 002-2v-5"/>',
};
const TOOLS = [
  ['frases', 'Frases'], ['fuente', 'Fuente'], ['estilo', 'Texto'], ['curva', 'Curva'], ['burbuja', 'Burbuja'],
  ['fondo', 'Fondo'], ['emoji', 'Emoji'], ['formato', 'Formato'], ['extras', 'Extras'], ['salida', 'Salida'],
];

function buildTools() {
  const bar = $('tools'); bar.innerHTML = '';
  for (const [id, label] of TOOLS) {
    const b = h(`<button class="tool" data-t="${id}"><svg viewBox="0 0 24 24">${IC[id]}</svg>${label}</button>`);
    b.onclick = () => (tool === id && !$('panel').classList.contains('closed') ? closePanel() : openTool(id));
    bar.appendChild(b);
  }
}
function closePanel() {
  $('panel').classList.add('closed');
  document.querySelectorAll('.tool').forEach((b) => b.classList.remove('on'));
  schedulePreview();
}
function openTool(id, keepScroll) {
  tool = id;
  const p = $('panel'), sc = p.scrollTop;
  p.classList.remove('closed'); p.innerHTML = '';
  document.querySelectorAll('.tool').forEach((b) => b.classList.toggle('on', b.dataset.t === id));
  const label = TOOLS.find((t) => t[0] === id)[1];
  const head = h(`<div class="ptitle"><span>${label}</span><button aria-label="Cerrar"><svg viewBox="0 0 24 24" style="width:18px;height:18px"><path d="M6 9l6 6 6-6"/></svg></button></div>`);
  head.querySelector('button').onclick = closePanel;
  p.appendChild(head);
  PANELS[id](p);
  if (keepScroll) p.scrollTop = sc;
  schedulePreview();
}

const EMOJIS = ['🔥', '❤️', '✨', '💋', '😈', '🖤', '🌙', '💫', '👀', '⚡', '🌹', '🥀', '💔', '🫦', '🍷', '☁️'];

const PANELS = {
  frases(p) {
    const ta = h(`<textarea placeholder="Pega tus frases, una por línea…"></textarea>`);
    ta.value = phrasesText;
    ta.oninput = () => { phrasesText = ta.value; LS.set('pg.text', phrasesText); updateCount(); schedulePreview(); };
    p.appendChild(ta);
    const row = h(`<div class="btnrow"><button class="btn2">Pegar</button><button class="btn2">Borrar</button><span class="hint" style="margin:auto 0 auto auto">Una frase = un post · <b>|</b> = salto</span></div>`);
    const [paste, clear] = row.querySelectorAll('button');
    paste.onclick = async () => {
      try { const t = await navigator.clipboard.readText(); if (t) { ta.value = (ta.value ? ta.value.replace(/\s*$/, '\n') : '') + t; ta.oninput(); } }
      catch { toast('Mantén presionado el cuadro › Pegar'); }
    };
    clear.onclick = () => { ta.value = ''; ta.oninput(); };
    p.appendChild(row);
  },

  fuente(p) {
    const row = h(`<div class="hscroll"></div>`);
    const tile = (val, name, family) => {
      const t = h(`<button class="tile${S.fontFamily === val ? ' on' : ''}"><div class="face">Aa</div><span class="nm"></span></button>`);
      t.querySelector('.nm').textContent = name;
      t.querySelector('.face').style.fontFamily = family;
      t.onclick = async () => { if (await useFont(val)) { row.querySelectorAll('.tile').forEach((x) => x.classList.remove('on')); t.classList.add('on'); } };
      row.appendChild(t);
    };
    const up = h(`<button class="tile"><div class="face" style="font-size:26px;color:var(--mut)">＋</div><span class="nm">Mi .ttf</span></button>`);
    up.onclick = () => $('fontFile').click(); row.appendChild(up);
    if (customFontName) tile('custom', customFontName, '"PostGenCustom"');
    tile('system', 'Sans', 'Roboto, Arial, sans-serif'); tile('serif', 'Serif', 'Georgia, serif'); tile('mono', 'Mono', 'monospace');
    const list = [...new Set([...LS.get('pg.gfExtra', []), ...GOOGLE_FONTS])];
    list.forEach((f) => { tile('gf:' + f, f, `"${f}", sans-serif`); loadGoogleFont(f).catch(() => {}); });
    p.appendChild(row);
    requestAnimationFrame(() => { const on = row.querySelector('.tile.on'); if (on) on.scrollIntoView({ inline: 'center', block: 'nearest' }); });
    p.appendChild(seg('fontWeight', 'Grosor', [['300', 'Light'], ['400', 'Normal'], ['500', 'Medio'], ['700', 'Bold'], ['900', 'Black']]));
    const srch = h(`<div class="row"><div class="rl"><span>Buscar en Google Fonts</span></div><div class="btnrow" style="margin:0"><input type="text" placeholder="Ej. Kanit, Sora, Archivo…"><button class="btn2">Usar</button></div></div>`);
    const inp = srch.querySelector('input');
    srch.querySelector('button').onclick = async () => {
      const name = inp.value.trim().replace(/\s+/g, ' ').replace(/(^|\s)\S/g, (c) => c.toUpperCase());
      if (!name) return;
      if (await useFont('gf:' + name)) {
        const extra = LS.get('pg.gfExtra', []);
        if (!extra.includes(name) && !GOOGLE_FONTS.includes(name)) LS.set('pg.gfExtra', [name, ...extra].slice(0, 20));
        openTool('fuente');
      }
    };
    p.appendChild(srch);
  },

  estilo(p) {
    p.appendChild(range('textSize', 'Tamaño', 20, 120));
    p.appendChild(seg('align', 'Alineación', [['left', 'Izquierda'], ['center', 'Centro'], ['right', 'Derecha']]));
    p.appendChild(seg('textColor', 'Color', [['white', 'Blanco'], ['black', 'Negro'], ['auto', 'Auto']]));
    p.appendChild(range('lineGap', 'Interlineado', -60, 60));
    p.appendChild(range('marginX', 'Margen lateral', 20, 350, 5));
    p.appendChild(range('marginY', 'Margen vertical', 20, 400, 5));
    p.appendChild(range('vAdjust', 'Ajuste vertical', -15, 15));
  },

  curva(p) {
    p.appendChild(range('curve', 'Curvatura · 0 = recta', -60, 60));
    p.appendChild(seg('curveType', 'Tipo', [['onda', 'Onda'], ['arco', 'Arco']], true));
    if (S.curveType === 'onda') p.appendChild(range('freq', 'Frecuencia', 0.001, 0.03, 0.001));
    const b = h(`<div class="btnrow"><button class="btn2">Dejar recta</button></div>`);
    b.querySelector('button').onclick = () => setOpt('curve', 0, true);
    p.appendChild(b);
  },

  burbuja(p) {
    p.appendChild(tog('bubble', 'Burbujas de chat', true));
    if (!S.bubble) return;
    p.appendChild(range('bubbleBlur', 'Desenfoque (vidrio)', 0, 60));
    p.appendChild(range('bubbleTint', 'Tinte blanco %', 0, 60));
    p.appendChild(range('roundness', 'Redondez %', 0, 50));
    p.appendChild(range('padX', 'Relleno lateral', 0, 80));
    p.appendChild(range('padY', 'Relleno vertical', 0, 50));
    p.appendChild(tog('tail', 'Colita en la última línea'));
  },

  fondo(p) {
    const row = h(`<div class="hscroll"></div>`);
    for (const [k, pal] of Object.entries(PALETTES)) {
      let bg = 'conic-gradient(#f33,#fd3,#3f6,#3df,#36f,#d3f,#f33)';
      if (k !== 'custom' && k !== 'total') {
        const [h0, h1] = pal.hues[pal.hues.length - 1], [h2, h3] = pal.hues[0];
        const c1 = hsvToRgb(h0 + (h1 - h0) * 0.2, pal.s[1], pal.v[1]), c2 = hsvToRgb(h2 + (h3 - h2) * 0.8, pal.s[0], pal.v[0]);
        bg = `linear-gradient(135deg, ${rgbCss(c1)}, ${rgbCss(c2)})`;
      } else if (k === 'custom') {
        bg = `linear-gradient(135deg, ${rgbCss(hsvToRgb(S.hueCenter - S.hueSpread, 1, 1))}, ${rgbCss(hsvToRgb(S.hueCenter + S.hueSpread, 1, 1))})`;
      }
      const t = h(`<button class="swt${S.palette === k ? ' on' : ''}"><span class="sw" style="background:${bg}"></span>${pal.label === 'Personalizado' ? 'Propio' : pal.label}</button>`);
      t.onclick = () => { pvSeed = newSeed(); setOpt('palette', k, true); };
      row.appendChild(t);
    }
    p.appendChild(row);
    const b = h(`<div class="btnrow"><button class="btn2">🎲 Otro fondo</button></div>`);
    b.querySelector('button').onclick = () => { pvSeed = newSeed(); drawPreview(); };
    p.appendChild(b);
    if (S.palette === 'custom') {
      p.appendChild(range('hueCenter', 'Tono', 0, 360));
      p.appendChild(range('hueSpread', 'Variación de tono ±', 0, 180));
      p.appendChild(range('satMin', 'Saturación mínima %', 0, 100));
      p.appendChild(range('briMin', 'Brillo mínimo %', 0, 100));
    }
    p.appendChild(range('blobs', 'Manchas de color', 0, 8));
    p.appendChild(range('blobRadius', 'Tamaño de manchas', 100, 900, 10));
    p.appendChild(range('blobBlur', 'Desenfoque de manchas', 0, 100));
    p.appendChild(range('bgBlur', 'Desenfoque general', 0, 100));
    p.appendChild(range('grain', 'Grano', 0, 80));
  },

  emoji(p) {
    p.appendChild(tog('emojiOn', 'Emoji arriba del texto', true));
    if (!S.emojiOn) return;
    const row = h(`<div class="hscroll"></div>`);
    for (const e of EMOJIS) {
      const b = h(`<button class="emo${S.emoji === e ? ' on' : ''}">${e}</button>`);
      b.onclick = () => setOpt('emoji', e, true);
      row.appendChild(b);
    }
    p.appendChild(row);
    const own = h(`<div class="row"><div class="rl"><span>U otro (escribe o pega)</span></div><input type="text"></div>`);
    const i = own.querySelector('input'); i.value = S.emoji;
    i.oninput = () => setOpt('emoji', i.value);
    p.appendChild(own);
    p.appendChild(range('emojiSize', 'Tamaño', 20, 160));
    p.appendChild(range('emojiGap', 'Espacio inferior', -40, 120));
  },

  formato(p) {
    const row = h(`<div class="hscroll"></div>`);
    for (const r of RATIOS) {
      const sc = 34 / Math.max(r.w, r.h);
      const t = h(`<button class="tile${S.ratio === r.id ? ' on' : ''}"><div class="face"><div class="shape" style="width:${r.w * sc}px;height:${r.h * sc}px"></div></div><span class="nm">${r.id}</span></button>`);
      t.title = r.label;
      t.onclick = () => setOpt('ratio', r.id, true);
      row.appendChild(t);
    }
    p.appendChild(row);
    const R = ratioOf(S);
    p.appendChild(h(`<div class="hint">${R.label} · ${R.w * S.scale}×${R.h * S.scale} px</div>`));
  },

  extras(p) {
    p.appendChild(tog('pantone', 'Texto “PANTONE #HEX” abajo', true));
    if (S.pantone) p.appendChild(range('pantoneSize', 'Tamaño Pantone', 14, 60));
    p.appendChild(tog('dash', 'Guion “—” al final'));
    const b = h(`<div class="btnrow"><button class="btn2">Restablecer todo el estilo</button></div>`);
    b.querySelector('button').onclick = () => { S = Object.assign({}, DEFAULTS); saveSettings(); applyRatio(); openTool('extras'); updateStale(); toast('Estilo restablecido'); };
    p.appendChild(b);
  },

  salida(p) {
    p.appendChild(seg('scale', 'Resolución', [[1, '1080 px'], [2, '2160 px'], [3, '3240 px']], true));
    p.appendChild(seg('format', 'Archivo', [['jpg', 'JPG'], ['png', 'PNG']], true));
    if (S.format === 'jpg') p.appendChild(range('quality', 'Calidad JPG', 70, 100));
    const R = ratioOf(S);
    p.appendChild(h(`<div class="hint">Cada post sale a ${R.w * S.scale}×${R.h * S.scale} px</div>`));
  },
};

/* ========== Google Fonts ========== */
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
      if (!res) throw new Error('sin conexión');
      if (res.ok) {
        const st = document.createElement('style'); st.textContent = await res.text(); document.head.appendChild(st);
        return true;
      }
    }
    throw new Error(`“${name}” no está en Google Fonts`);
  })();
  gfLoaded.set(name, p);
  p.catch(() => gfLoaded.delete(name));
  return p;
}
async function useFont(v) {
  if (v.startsWith('gf:')) {
    try { await loadGoogleFont(v.slice(3)); }
    catch (e) { toast('No se pudo cargar: ' + e.message); return false; }
  }
  setOpt('fontFamily', v); return true;
}
async function ensureFont() {
  const f = S.fontFamily || '';
  if (f.startsWith('gf:')) await loadGoogleFont(f.slice(3)).catch(() => {});
  const fam = f === 'custom' ? 'PostGenCustom' : f.startsWith('gf:') ? f.slice(3) : null;
  if (fam) await document.fonts.load(`${S.fontWeight} 40px "${fam}"`, 'Áa').catch(() => {});
}

/* ========== Vista previa ========== */
let pvTimer = 0, pvRun = 0;
function schedulePreview() { clearTimeout(pvTimer); pvTimer = setTimeout(drawPreview, 100); }
async function drawPreview() {
  const run = ++pvRun;
  const list = phrases();
  pvIndex = list.length ? ((pvIndex % list.length) + list.length) % list.length : 0;
  const text = list[pvIndex] || SAMPLE;
  $('pvLbl').textContent = list.length ? `${pvIndex + 1} / ${list.length}` : 'ejemplo';
  await ensureFont();
  if (run !== pvRun) return;
  const box = document.querySelector('.canvasBox');
  const R = ratioOf(S);
  const fit = Math.min(box.clientWidth / R.w, box.clientHeight / R.h);
  const k = Math.min(1, Math.max(0.15, fit * (window.devicePixelRatio || 1)));
  const { canvas } = renderPost(text, pvSeed, S, k);
  const cv = $('preview');
  cv.width = canvas.width; cv.height = canvas.height;
  cv.style.width = `${R.w * fit}px`; cv.style.height = `${R.h * fit}px`;
  cv.getContext('2d').drawImage(canvas, 0, 0);
}
function applyRatio() { const R = ratioOf(S); document.documentElement.style.setProperty('--ar', `${R.w}/${R.h}`); }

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
  
}

async function generateAll(keepSeeds) {
  if (busy) return;
  if (!keepSeeds) {
    const list = phrases();
    if (!list.length) { toast('Primero escribe tus frases'); openTool('frases'); return; }
    items.forEach((it) => it.url && URL.revokeObjectURL(it.url));
    items = list.map((text) => ({ text, seed: newSeed() }));
  }
  setSelMode(false); busy = true; setBusyUI(true); openPosts(); renderGrid();
  const prog = $('prog'); prog.style.display = 'block';
  for (let i = 0; i < items.length; i++) {
    prog.firstElementChild.style.width = `${(i / items.length) * 100}%`;
    $('postsTitle').textContent = `Generando ${i + 1}/${items.length}`;
    await tick();
    try { await renderItem(items[i], i); } catch (e) { console.error(e); toast('Error: ' + e.message); }
    updateCell(i);
  }
  prog.firstElementChild.style.width = '100%';
  setTimeout(() => { prog.style.display = 'none'; }, 400);
  renderedWith = styleSig();
  busy = false; setBusyUI(false); updateStale(); updateCount();
  toast(`${items.length} posts listos`);
}
function setBusyUI(b) { ['genBtn', 'saveAllBtn', 'shareAllBtn', 'zipBtn', 'diceAllBtn', 'rerenderBtn', 'selBtn'].forEach((id) => ($(id).disabled = b)); }
function updateStale() { $('stale').classList.toggle('on', items.length > 0 && !busy && !!renderedWith && renderedWith !== styleSig()); }
function updateCount() {
  const n = phrases().length;
  $('genBtn').textContent = n ? `Generar ${n}` : 'Generar';
  $('badge').textContent = items.filter((i) => i.blob).length;
  if (!busy) $('postsTitle').textContent = items.length ? `${items.length} posts` : 'Posts';
}

function renderGrid() {
  const g = $('grid'); g.innerHTML = '';
  if (!items.length) { g.appendChild(h(`<div class="empty">Aún no hay posts.<br>Toca <b>Generar</b>.</div>`)); return; }
  items.forEach((it, i) => {
    const d = h(`<div class="it" id="cell${i}"></div>`);
    if (picked.has(it)) d.classList.add('picked');
    d.onclick = () => { if (selMode) togglePick(it, d); else if (it.url) openViewer(i); };
    d.oncontextmenu = (e) => { e.preventDefault(); if (!selMode && !busy) { setSelMode(true); togglePick(it, d); } };
    g.appendChild(d); updateCell(i);
  });
}
function updateCell(i) {
  const d = $('cell' + i), it = items[i]; if (!d || !it.url) return;
  let img = d.querySelector('img');
  if (!img) { img = document.createElement('img'); d.appendChild(img); }
  img.src = it.url;
}
function openPosts() { $('postsView').classList.add('on'); updateStale(); updateCount(); if (!$('grid').children.length) renderGrid(); }
function closePosts() { setSelMode(false); $('postsView').classList.remove('on'); schedulePreview(); }

/* ========== Selección y borrado ========== */
let selMode = false;
const picked = new Set();
function setSelMode(on) {
  selMode = on; picked.clear();
  $('grid').classList.toggle('sel', on);
  document.querySelectorAll('#grid .it').forEach((d) => d.classList.remove('picked'));
  $('pbarMain').style.display = on ? 'none' : '';
  $('pbarSel').style.display = on ? '' : 'none';
  $('selBtn').textContent = on ? 'Cancelar' : 'Seleccionar';
  $('closePosts').style.visibility = on ? 'hidden' : '';
  updateSelUI();
}
function togglePick(it, d) {
  if (picked.has(it)) picked.delete(it); else picked.add(it);
  d.classList.toggle('picked', picked.has(it)); updateSelUI();
}
function updateSelUI() {
  if (!selMode) { updateCount(); return; }
  const n = picked.size;
  $('postsTitle').textContent = n ? `${n} seleccionado${n > 1 ? 's' : ''}` : 'Toca para elegir';
  ['selSave', 'selShare', 'selDel'].forEach((id) => ($(id).disabled = !n));
  $('selAll').lastChild.textContent = n === items.length && n ? 'Ninguno' : 'Todos';
}
function deleteItems(list) {
  if (!list.length || busy) return;
  const backup = items.slice();
  items = items.filter((it) => !list.includes(it));
  if (selMode) setSelMode(false);
  if (viewerIdx >= 0) {
    if (!items.length) closeViewer();
    else openViewer(Math.min(viewerIdx, items.length - 1));
  }
  renderGrid(); updateCount(); updateStale();
  let undone = false;
  toast(`${list.length} post${list.length > 1 ? 's' : ''} borrado${list.length > 1 ? 's' : ''}`, 5000, 'Deshacer', () => {
    undone = true; items = backup; renderGrid(); updateCount(); updateStale();
  });
  setTimeout(() => { if (!undone) list.forEach((it) => it.url && URL.revokeObjectURL(it.url)); }, 6000);
}
$('selBtn').onclick = () => { if (!items.length) return toast('No hay posts'); if (!busy) setSelMode(!selMode); };
$('selAll').onclick = () => {
  const all = picked.size !== items.length;
  picked.clear(); if (all) items.forEach((it) => picked.add(it));
  document.querySelectorAll('#grid .it').forEach((d, i) => d.classList.toggle('picked', picked.has(items[i])));
  updateSelUI();
};
$('selDel').onclick = () => deleteItems([...picked]);
$('selSave').onclick = () => saveFiles(asFiles(items.filter((it) => picked.has(it) && it.blob)));
$('selShare').onclick = () => shareFiles(asFiles(items.filter((it) => picked.has(it) && it.blob)));

/* ========== Exportar ========== */
function blobToB64(blob) {
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(String(r.result).split(',')[1] || '');
    r.onerror = rej; r.readAsDataURL(blob);
  });
}
async function nativeWrite(name, blob) {
  const CH = 3 * 256 * 1024;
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
const fileName = (it, i) => `post_${String(i + 1).padStart(2, '0')}_${it.hex.slice(1)}.${it.blob.type === 'image/png' ? 'png' : 'jpg'}`;
const asFiles = (list) => list.map((it) => ({ name: fileName(it, items.indexOf(it)), blob: it.blob }));
const ready = () => asFiles(items.filter((it) => it.blob));

async function saveFiles(files) {
  if (!files.length) return toast('No hay posts para guardar');
  if (Native) {
    let ok = 0;
    for (const f of files) {
      toast(`Guardando ${ok + 1}/${files.length}…`, 60000);
      await nativeWrite(f.name, f.blob);
      if (Native.saveToDevice(f.name, f.blob.type) === 'ok') ok++;
    }
    const where = files[0].blob.type.startsWith('image/') ? 'Galería › PostGen' : 'Descargas › PostGen';
    toast(`${ok} guardado(s) en ${where}`, 3000);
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
  } else { toast('Se descargarán los archivos'); saveFiles(files); }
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
  $('vwImg').src = it.url; $('vwLbl').textContent = `${i + 1} de ${items.length}`;
  $('viewer').classList.add('on');
}
function closeViewer() { $('viewer').classList.remove('on'); viewerIdx = -1; }
async function rerollOne(i) {
  if (busy) return;
  busy = true; items[i].seed = newSeed();
  await tick(); await renderItem(items[i], i); updateCell(i); busy = false;
  if (viewerIdx === i) openViewer(i);
}

/* ========== Fuente propia (IndexedDB) ========== */
function idb() {
  return new Promise((res, rej) => {
    const r = indexedDB.open('postgen', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('kv');
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
}
async function idbPut(k, v) { const db = await idb(); return new Promise((res, rej) => { const tx = db.transaction('kv', 'readwrite'); tx.objectStore('kv').put(v, k); tx.oncomplete = res; tx.onerror = () => rej(tx.error); }); }
async function idbGet(k) { const db = await idb(); return new Promise((res) => { const r = db.transaction('kv').objectStore('kv').get(k); r.onsuccess = () => res(r.result); r.onerror = () => res(null); }); }
async function installFont(buf) { const ff = new FontFace('PostGenCustom', buf); await ff.load(); document.fonts.add(ff); }

$('fontFile').onchange = async (e) => {
  const f = e.target.files[0]; if (!f) return;
  try {
    const buf = await f.arrayBuffer();
    await installFont(buf);
    await idbPut('font', { name: f.name, buf });
    customFontName = f.name.replace(/\.[^.]+$/, '');
    S.fontFamily = 'custom'; S.fontWeight = '400'; saveSettings();
    openTool('fuente'); toast(`Fuente “${customFontName}” lista`); updateStale();
  } catch (err) { toast('No se pudo leer la fuente: ' + err.message); }
  e.target.value = '';
};

/* ========== Eventos ========== */
window.handleBack = () => {
  if (viewerIdx >= 0) { closeViewer(); return true; }
  if (selMode) { setSelMode(false); return true; }
  if ($('postsView').classList.contains('on')) { closePosts(); return true; }
  if (!$('panel').classList.contains('closed')) { closePanel(); return true; }
  return false;
};
$('genBtn').onclick = () => generateAll(false);
$('openPosts').onclick = openPosts;
$('closePosts').onclick = closePosts;
$('pvPrev').onclick = () => { pvIndex--; drawPreview(); };
$('pvNext').onclick = () => { pvIndex++; drawPreview(); };
$('pvDice').onclick = () => { pvSeed = newSeed(); drawPreview(); };
$('saveAllBtn').onclick = () => saveFiles(ready());
$('shareAllBtn').onclick = () => shareFiles(ready());
$('zipBtn').onclick = zipAll;
$('diceAllBtn').onclick = () => { if (!items.length) return toast('Primero genera posts'); items.forEach((it) => (it.seed = newSeed())); generateAll(true); };
$('rerenderBtn').onclick = () => generateAll(true);
$('vwClose').onclick = closeViewer;
$('vwPrev').onclick = () => openViewer((viewerIdx - 1 + items.length) % items.length);
$('vwNext').onclick = () => openViewer((viewerIdx + 1) % items.length);
$('vwDice').onclick = () => rerollOne(viewerIdx);
$('vwDel').onclick = () => deleteItems([items[viewerIdx]]);
$('vwSave').onclick = () => saveFiles(asFiles([items[viewerIdx]]));
$('vwShare').onclick = () => shareFiles(asFiles([items[viewerIdx]]));
window.addEventListener('resize', schedulePreview);

/* ========== Inicio ========== */
(async function init() {
  if (Native) try { Native.clearCache(); } catch {}
  applyRatio(); buildTools(); updateCount(); renderGrid();
  if (phrasesText.trim()) $('panel').classList.add('closed'); else openTool('frases');
  try { const f = await idbGet('font'); if (f && f.buf) { await installFont(f.buf); customFontName = f.name.replace(/\.[^.]+$/, ''); } }
  catch (e) { console.warn('font', e); }
  if (S.fontFamily === 'custom' && !customFontName) { S.fontFamily = 'system'; saveSettings(); }
  schedulePreview();
})();
