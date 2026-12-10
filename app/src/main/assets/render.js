'use strict';
/* ==========================================================
   Motor de render de posts (port del notebook de Colab)
   Todos los parámetros están en "unidades base" (ancho 1080).
   El factor k escala todo a la resolución de salida.
   ========================================================== */

const RATIOS = [
  { id: '4:5',    w: 1080, h: 1350, label: 'Post 4:5' },
  { id: '1:1',    w: 1080, h: 1080, label: 'Cuadrado 1:1' },
  { id: '9:16',   w: 1080, h: 1920, label: 'Story / Reel 9:16' },
  { id: '3:4',    w: 1080, h: 1440, label: 'Vertical 3:4' },
  { id: '1.91:1', w: 1080, h: 566,  label: 'Horizontal 1.91:1' },
  { id: '16:9',   w: 1080, h: 608,  label: 'Panorámico 16:9' },
];

const PALETTES = {
  pasion:    { label: 'Pasión',     hues: [[345, 360], [0, 15]], s: [0.7, 1],   v: [0.8, 1] },
  rosa:      { label: 'Rosa',       hues: [[315, 345]],          s: [0.5, 0.9], v: [0.85, 1] },
  atardecer: { label: 'Atardecer',  hues: [[0, 45]],             s: [0.7, 1],   v: [0.85, 1] },
  violeta:   { label: 'Violeta',    hues: [[255, 300]],          s: [0.55, 0.9],v: [0.6, 0.95] },
  oceano:    { label: 'Océano',     hues: [[185, 235]],          s: [0.6, 1],   v: [0.6, 0.95] },
  bosque:    { label: 'Bosque',     hues: [[90, 165]],           s: [0.5, 0.9], v: [0.45, 0.8] },
  noche:     { label: 'Noche',      hues: [[200, 290]],          s: [0.3, 0.7], v: [0.12, 0.3] },
  total:     { label: 'Aleatorio',  hues: [[0, 360]],            s: [0.5, 1],   v: [0.6, 1] },
  custom:    { label: 'Personalizado' },
};

const DEFAULTS = {
  ratio: '4:5', scale: 2, format: 'jpg', quality: 95,
  fontFamily: 'system', fontWeight: '700', textSize: 50, lineGap: -20, align: 'left',
  vAdjust: 0, textColor: 'white', marginX: 150, marginY: 150,
  curveType: 'onda', curve: 10, freq: 0.008,
  bubble: true, bubbleBlur: 25, bubbleTint: 10, roundness: 50, padX: 28, padY: 6, tail: false,
  emojiOn: true, emoji: '🔥', emojiSize: 60, emojiGap: 20,
  palette: 'pasion', hueCenter: 0, hueSpread: 15, satMin: 70, briMin: 80,
  blobs: 5, blobRadius: 400, blobBlur: 40, bgBlur: 50, grain: 40,
  pantone: false, pantoneSize: 30, dash: false,
};

/* ---------- utilidades ---------- */
function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const uni = (r, a, b) => a + (b - a) * r();
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

function hsvToRgb(h, s, v) {
  h = ((h % 360) + 360) % 360 / 60;
  const i = Math.floor(h), f = h - i;
  const p = v * (1 - s), q = v * (1 - s * f), t = v * (1 - s * (1 - f));
  const [r, g, b] = [[v, t, p], [q, v, p], [p, v, t], [p, q, v], [t, p, v], [v, p, q]][i % 6];
  return [Math.round(r * 255), Math.round(g * 255), Math.round(b * 255)];
}
const rgbToHex = (c) => '#' + c.map((x) => x.toString(16).padStart(2, '0')).join('').toUpperCase();
const rgbCss = (c, a = 1) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;

function paletteOf(S) {
  if (S.palette !== 'custom') return PALETTES[S.palette] || PALETTES.pasion;
  const lo = S.hueCenter - S.hueSpread, hi = S.hueCenter + S.hueSpread;
  return { hues: [[lo, hi]], s: [S.satMin / 100, 1], v: [S.briMin / 100, 1] };
}

function pickColor(r, S, blob) {
  const P = paletteOf(S);
  // elegir sub-rango proporcional a su tamaño
  const total = P.hues.reduce((a, [x, y]) => a + (y - x), 0);
  let t = r() * total, h = P.hues[0][0];
  for (const [x, y] of P.hues) { if (t <= y - x) { h = x + t; break; } t -= y - x; }
  let [s0, s1] = P.s, [v0, v1] = P.v;
  if (blob) { s0 = clamp(s0 - 0.1, 0, 1); s1 = clamp(s1 - 0.1, 0, 1); v0 = clamp(v0 - 0.1, 0, 1); v1 = clamp(v1 - 0.1, 0, 1); }
  return hsvToRgb(h, uni(r, s0, s1), uni(r, v0, v1));
}

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h));
  return c;
}

/* ---------- fondo ---------- */
// Se dibuja a 1/4 de resolución (es todo desenfoque) y se escala; el grano va a resolución completa.
function drawBackground(W, H, k, r, S) {
  const base = pickColor(r, S, false);
  const q = 0.25;
  const w = Math.ceil(W * q), h = Math.ceil(H * q), kq = k * q;
  const small = makeCanvas(w, h), sc = small.getContext('2d');
  sc.fillStyle = rgbCss(base); sc.fillRect(0, 0, w, h);
  for (let i = 0; i < S.blobs; i++) {
    const col = pickColor(r, S, true);
    const R = uni(r, 0.5, 1) * S.blobRadius * kq;
    const x = uni(r, -w / 4, w + w / 4), y = uni(r, -h / 4, h / 2);
    sc.filter = S.blobBlur > 0 ? `blur(${S.blobBlur * kq}px)` : 'none';
    sc.fillStyle = rgbCss(col, 200 / 255);
    sc.beginPath(); sc.arc(x, y, R, 0, Math.PI * 2); sc.fill();
  }
  sc.filter = 'none';
  if (S.bgBlur > 0) {
    const copy = makeCanvas(w, h); copy.getContext('2d').drawImage(small, 0, 0);
    const m = S.bgBlur * kq * 2;
    sc.filter = `blur(${S.bgBlur * kq}px)`;
    sc.drawImage(copy, -m, -m, w + 2 * m, h + 2 * m);
    sc.filter = 'none';
  }
  const bg = makeCanvas(W, H), ctx = bg.getContext('2d');
  ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(small, 0, 0, W, H);
  if (S.grain > 0) addGrain(ctx, W, H, S.grain);
  return { bg, base };
}

let NOISE = null;
function addGrain(ctx, W, H, g) {
  const N = 1 << 18;
  if (!NOISE || NOISE.g !== g) {
    NOISE = new Int16Array(N); NOISE.g = g;
    for (let i = 0; i < N; i++) NOISE[i] = Math.floor(Math.random() * 2 * g) - g;
  }
  const img = ctx.getImageData(0, 0, W, H), d = img.data;
  let o = (Math.random() * N) | 0;
  const step = 7919;
  for (let i = 0; i < d.length; i += 4) {
    d[i] += NOISE[o]; d[i + 1] += NOISE[(o + 1) & (N - 1)]; d[i + 2] += NOISE[(o + 2) & (N - 1)];
    o = (o + step) & (N - 1);
  }
  ctx.putImageData(img, 0, 0);
}

/* ---------- texto ---------- */
function fontFamilyCss(S) {
  if (S.fontFamily === 'custom') return '"PostGenCustom", sans-serif';
  if (S.fontFamily === 'serif') return 'Georgia, "Noto Serif", serif';
  if (S.fontFamily === 'mono') return '"Roboto Mono", monospace';
  if (S.fontFamily === 'condensed') return '"sans-serif-condensed", "Roboto Condensed", "Arial Narrow", sans-serif';
  return '"Helvetica Neue", Roboto, Arial, sans-serif';
}
const fontCss = (S, px) => `${S.fontWeight} ${px}px ${fontFamilyCss(S)}`;

function wrapBalanced(text, ctx, maxW) {
  text = text.trim();
  if (!text) return [];
  if (ctx.measureText(text).width <= maxW) return [text];
  const mid = Math.floor(text.length / 2);
  let cut = text.indexOf(' ', mid);
  if (cut === -1) cut = text.lastIndexOf(' ', mid);
  if (cut === -1) return [text];
  return [...wrapBalanced(text.slice(0, cut), ctx, maxW), ...wrapBalanced(text.slice(cut), ctx, maxW)];
}

function bbox(ctx, s) {
  const m = ctx.measureText(s);
  return { left: m.actualBoundingBoxLeft, w: m.actualBoundingBoxLeft + m.actualBoundingBoxRight,
           asc: m.actualBoundingBoxAscent, desc: m.actualBoundingBoxDescent, adv: m.width };
}

function curveOffset(S, x, w, k) {
  // positivo = sube. Devuelve desplazamiento en px de salida.
  if (!S.curve) return 0;
  const A = S.curve * k;
  const f = S.curveType === 'arco' ? Math.sin(Math.PI * x / Math.max(1, w - 1))
                                   : Math.sin((x / k) * S.freq);
  return -Math.round(A * f);
}

function roundRectPath(c, x, y, w, h, rad) {
  rad = Math.min(rad, h / 2, w / 2);
  c.beginPath();
  c.moveTo(x + rad, y); c.lineTo(x + w - rad, y); c.arcTo(x + w, y, x + w, y + rad, rad);
  c.lineTo(x + w, y + h - rad); c.arcTo(x + w, y + h, x + w - rad, y + h, rad);
  c.lineTo(x + rad, y + h); c.arcTo(x, y + h, x, y + h - rad, rad);
  c.lineTo(x, y + rad); c.arcTo(x, y, x + rad, y, rad); c.closePath();
}

function alignX(S, W, k, w) {
  if (S.align === 'left') return S.marginX * k;
  if (S.align === 'right') return W - S.marginX * k - w;
  return (W - w) / 2;
}

/* ---------- render principal ---------- */
function ratioOf(S) { return RATIOS.find((r) => r.id === S.ratio) || RATIOS[0]; }

function renderPost(text, seed, S, k) {
  const R = ratioOf(S);
  const W = Math.round(R.w * k), H = Math.round(R.h * k);
  const r = mulberry32(seed);
  const { bg, base } = drawBackground(W, H, k, r, S);
  const hex = rgbToHex(base);
  const out = makeCanvas(W, H), ctx = out.getContext('2d');
  ctx.drawImage(bg, 0, 0);

  const lum = 0.2126 * base[0] + 0.7152 * base[1] + 0.0722 * base[2];
  const color = S.textColor === 'auto' ? (lum > 150 ? '#111' : '#fff') : S.textColor === 'black' ? '#111' : '#fff';
  ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'left';

  // 1) emoji arriba
  const top0 = S.marginY * k;
  let topContent = top0;
  if (S.emojiOn && S.emoji.trim()) {
    ctx.font = `${S.emojiSize * k}px "Noto Color Emoji", "Apple Color Emoji", "Segoe UI Emoji", sans-serif`;
    const b = bbox(ctx, S.emoji);
    const x = alignX(S, W, k, b.w);
    ctx.fillStyle = color;
    ctx.fillText(S.emoji, x + b.left, top0 + b.asc);
    topContent = top0 + b.asc + b.desc + S.emojiGap * k;
  }

  // 2) pantone abajo
  let bottomContent = H - S.marginY * k;
  if (S.pantone) {
    ctx.font = fontCss(S, S.pantoneSize * k);
    const label = `PANTONE ${hex}`;
    const b = bbox(ctx, label);
    const x = alignX(S, W, k, b.w);
    ctx.fillStyle = color;
    ctx.fillText(label, x + b.left, bottomContent - b.desc);
    bottomContent -= b.asc + b.desc + 30 * k;
  }

  // 3) líneas de texto
  const fs = S.textSize * k;
  ctx.font = fontCss(S, fs);
  const maxW = W - 2 * S.marginX * k;
  const lines = text.split('|').flatMap((p) => wrapBalanced(p, ctx, maxW));
  const asc = bbox(ctx, 'Hd').asc, desc = bbox(ctx, 'gjpqy').desc;
  const padX = S.bubble ? S.padX * k : 0, padY = S.bubble ? S.padY * k : 0;
  const lineH = asc + desc + 2 * padY;
  const A = Math.abs(S.curve) * k;
  const gap = S.lineGap * k;
  const dashH = S.dash ? 40 * k + fs : 0;
  const totalH = lines.length * (lineH + 2 * A) + Math.max(0, lines.length - 1) * gap + dashH;
  let y = topContent + (bottomContent - topContent - totalH) / 2;

  lines.forEach((line, i) => {
    const adv = ctx.measureText(line).width;
    const w = Math.ceil(adv + 2 * padX);
    const tail = S.bubble && S.tail && i === lines.length - 1 ? Math.round(25 * k) : 0;
    const h = Math.ceil(lineH + tail);
    const x = alignX(S, W, k, w);

    const layer = makeCanvas(w, h), lc = layer.getContext('2d');
    if (S.bubble) {
      const rad = lineH * (S.roundness / 100);
      roundRectPath(lc, 0, 0, w, lineH, rad);
      if (tail) {
        const px = S.align === 'right' ? w - rad : rad, dir = S.align === 'right' ? -1 : 1;
        lc.moveTo(px, lineH - 1); lc.lineTo(px + dir * tail, lineH - 1); lc.lineTo(px, lineH + tail); lc.closePath();
      }
      lc.save(); lc.clip();
      const m = S.bubbleBlur * k * 2;
      if (S.bubbleBlur > 0) lc.filter = `blur(${S.bubbleBlur * k}px)`;
      lc.drawImage(bg, x - m, y + A - m, w + 2 * m, h + 2 * m, -m, -m, w + 2 * m, h + 2 * m);
      lc.filter = 'none';
      if (S.bubbleTint > 0) { lc.fillStyle = `rgba(255,255,255,${S.bubbleTint / 100})`; lc.fillRect(0, 0, w, h); }
      lc.restore();
    }
    lc.font = ctx.font; lc.textBaseline = 'alphabetic'; lc.fillStyle = color;
    lc.fillText(line, padX, padY + asc + S.vAdjust * k);

    if (!S.curve) {
      ctx.drawImage(layer, Math.round(x), Math.round(y + A));
    } else {
      for (let cx = 0; cx < w; cx++) {
        const off = curveOffset(S, cx, w, k);
        ctx.drawImage(layer, cx, 0, 1, h, Math.round(x) + cx, Math.round(y + A + off), 1, h);
      }
    }
    y += lineH + 2 * A + gap;
  });

  if (S.dash) {
    y += 40 * k - gap;
    ctx.font = fontCss(S, fs);
    const b = bbox(ctx, '—');
    ctx.fillStyle = color;
    ctx.fillText('—', alignX(S, W, k, b.w) + b.left, y + b.asc);
  }
  return { canvas: out, hex };
}

if (typeof module !== 'undefined') module.exports = { renderPost, DEFAULTS, RATIOS, PALETTES };
