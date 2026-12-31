import { KRAFT_PALETTE, TOPPINGS, VARIETIES } from './contract.js';
import { applyI18n, getLang, t } from './i18n.js';

const STORAGE_KEY = 'peel_potato_shelf_v1';
const MAX_ITEMS = 24;
const FONT_STACK = "'PingFang SC', 'Hiragino Sans GB', 'Noto Sans SC', 'Apple SD Gothic Neo', system-ui, sans-serif";
const closeBindings = new WeakMap();
const clearBindings = new WeakMap();
const bragBindings = new WeakMap();
const messageTimers = new WeakMap();
const backdropBound = new WeakSet();

function storage() {
  try {
    return globalThis.localStorage || null;
  } catch {
    return null;
  }
}

function makeId() {
  try {
    if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  } catch {
    // Fall through to the portable id.
  }
  return `p_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function varietyFor(value) {
  const key = String(value ?? '');
  return VARIETIES.find((item) => item.id === key || item.key === key) || VARIETIES[0];
}

function toppingKey(value) {
  if (Number.isInteger(value)) {
    return TOPPINGS[value]?.key || null;
  }
  const key = String(value ?? '').trim();
  if (/^\d+$/.test(key)) return TOPPINGS[Number(key)]?.key || null;
  return TOPPINGS.find((item) => item.id === key || item.key === key)?.key || null;
}

function toppingKeys(value) {
  const list = Array.isArray(value) ? value : (value == null ? [] : [value]);
  return [...new Set(list.map(toppingKey).filter(Boolean))];
}

function toppingIds(value) {
  return toppingKeys(value).map((key) => TOPPINGS.find((item) => item.key === key).id);
}

function isDataUrl(value) {
  return typeof value === 'string' && /^data:image\/(?:png|jpeg|webp);base64,/i.test(value);
}

function normalizeEntry(raw) {
  if (!raw || typeof raw !== 'object' || !isDataUrl(raw.dataUrl)) return null;
  const variety = varietyFor(raw.varietyKey);
  const numericSeed = Number(raw.seed);
  const date = new Date(raw.createdAt || Date.now());
  return {
    id: typeof raw.id === 'string' && raw.id ? raw.id : makeId(),
    dataUrl: raw.dataUrl,
    varietyKey: variety.key,
    varietyId: variety.id,
    peeledPct: clamp(Number(raw.peeledPct) || 0, 0, 100),
    toppings: toppingIds(raw.toppings),
    seed: Number.isFinite(numericSeed) ? numericSeed : 1,
    createdAt: Number.isNaN(date.getTime()) ? new Date().toISOString() : date.toISOString(),
  };
}

function writeShelf(items) {
  const store = storage();
  if (!store) return { ok: false, items: [] };
  let candidate = items.slice(0, MAX_ITEMS);

  // A full quota should cost the oldest snapshot, never the fresh potato.
  while (candidate.length) {
    try {
      store.setItem(STORAGE_KEY, JSON.stringify(candidate));
      return { ok: true, items: candidate };
    } catch {
      candidate = candidate.slice(0, -1);
    }
  }
  return { ok: false, items: [] };
}

function notifyShelfChange(count, dialogEl) {
  if (dialogEl?.dispatchEvent && typeof CustomEvent === 'function') {
    dialogEl.dispatchEvent(new CustomEvent('shelfchange', { detail: { count } }));
  }
  if (globalThis.window && typeof CustomEvent === 'function') {
    globalThis.window.dispatchEvent(new CustomEvent('potato-shelf-change', { detail: { count } }));
  }
}

export function loadShelf() {
  const store = storage();
  if (!store) return [];
  try {
    const parsed = JSON.parse(store.getItem(STORAGE_KEY) || '[]');
    if (!Array.isArray(parsed)) return [];
    return parsed.map(normalizeEntry).filter(Boolean).slice(0, MAX_ITEMS);
  } catch {
    return [];
  }
}

export function saveToShelf({ dataUrl, varietyKey, peeledPct, toppings, seed } = {}) {
  const entry = normalizeEntry({
    id: makeId(),
    dataUrl,
    varietyKey,
    peeledPct,
    toppings,
    seed,
    createdAt: new Date().toISOString(),
  });
  if (!entry) return null;

  const next = [entry, ...loadShelf()].slice(0, MAX_ITEMS);
  const result = writeShelf(next);
  if (!result.ok) return null;
  notifyShelfChange(result.items.length);
  return { ...entry, evicted: next.length - result.items.length };
}

export function clearShelf() {
  const store = storage();
  if (!store) return false;
  try {
    store.removeItem(STORAGE_KEY);
    notifyShelfChange(0);
    return true;
  } catch {
    return false;
  }
}

function setBadge(badge, count) {
  if (!badge) return;
  badge.textContent = String(count);
  badge.dataset.count = String(count);
  badge.hidden = count === 0;
}

function formatDate(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  try {
    return new Intl.DateTimeFormat(getLang(), { month: 'short', day: 'numeric' }).format(date);
  } catch {
    return date.toISOString().slice(0, 10);
  }
}

function bindClearButton(button, repaint) {
  if (!button) return;
  const previous = clearBindings.get(button);
  if (previous) button.removeEventListener('click', previous);
  const handler = (event) => {
    event.preventDefault();
    if (clearShelf()) repaint();
  };
  clearBindings.set(button, handler);
  button.addEventListener('click', handler);
}

function ensureBackdropClose(dialogEl) {
  if (!dialogEl || backdropBound.has(dialogEl)) return;
  backdropBound.add(dialogEl);
  dialogEl.addEventListener('click', (event) => {
    if (event.target !== dialogEl) return;
    const rect = dialogEl.getBoundingClientRect();
    const inside = event.clientX >= rect.left && event.clientX <= rect.right
      && event.clientY >= rect.top && event.clientY <= rect.bottom;
    if (!inside) dialogEl.close();
  });
}

export function renderShelfDialog(dialogEl, gridEl, countBadgeEl, onClose) {
  const items = loadShelf();
  setBadge(countBadgeEl, items.length);
  if (dialogEl) applyI18n(dialogEl);
  ensureBackdropClose(dialogEl);

  if (dialogEl && typeof onClose === 'function') {
    const previous = closeBindings.get(dialogEl);
    if (previous) dialogEl.removeEventListener('close', previous);
    const handler = () => onClose(dialogEl);
    closeBindings.set(dialogEl, handler);
    dialogEl.addEventListener('close', handler);
  }

  if (!gridEl) return items;

  const existingClear = dialogEl?.querySelector('[data-shelf-clear], #shelf-clear, #clear-shelf');
  const paint = () => {
    const shelf = loadShelf();
    setBadge(countBadgeEl, shelf.length);
    gridEl.replaceChildren();

    if (!shelf.length) {
      if (existingClear) existingClear.hidden = true;
      const empty = document.createElement('div');
      empty.className = 'shelf-empty';
      const icon = document.createElement('span');
      icon.className = 'shelf-empty-icon';
      icon.setAttribute('aria-hidden', 'true');
      icon.textContent = '🥔';
      const copy = document.createElement('p');
      copy.textContent = t('shelfEmpty');
      empty.append(icon, copy);
      gridEl.append(empty);
      return;
    }

    if (existingClear) {
      existingClear.hidden = false;
      bindClearButton(existingClear, paint);
    } else {
      const toolbar = document.createElement('div');
      toolbar.className = 'shelf-toolbar';
      const count = document.createElement('span');
      count.className = 'shelf-count';
      count.textContent = `${shelf.length} / ${MAX_ITEMS}`;
      const clear = document.createElement('button');
      clear.type = 'button';
      clear.className = 'shelf-clear';
      clear.dataset.shelfClear = '';
      clear.textContent = t('clearShelf');
      bindClearButton(clear, paint);
      toolbar.append(count, clear);
      gridEl.append(toolbar);
    }

    for (const entry of shelf) {
      const variety = varietyFor(entry.varietyKey);
      const varietyName = t(variety.key);
      const card = document.createElement('article');
      card.className = 'shelf-card';
      card.dataset.id = entry.id;

      const thumbWrap = document.createElement('div');
      thumbWrap.className = 'shelf-thumb';
      const image = document.createElement('img');
      image.src = entry.dataUrl;
      image.alt = varietyName;
      image.loading = 'lazy';
      image.decoding = 'async';
      thumbWrap.append(image);

      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'shelf-delete';
      remove.dataset.shelfDelete = entry.id;
      remove.textContent = '×';
      remove.setAttribute('aria-label', `${t('delete')} · ${varietyName}`);
      remove.title = t('delete');
      remove.addEventListener('click', (event) => {
        event.preventDefault();
        event.stopPropagation();
        const remaining = loadShelf().filter((item) => item.id !== entry.id);
        if (writeShelf(remaining).ok) {
          notifyShelfChange(remaining.length, dialogEl);
          paint();
        }
      });
      thumbWrap.append(remove);

      const body = document.createElement('div');
      body.className = 'shelf-card-body';
      const name = document.createElement('h3');
      name.className = 'shelf-name';
      name.textContent = varietyName;
      const meta = document.createElement('p');
      meta.className = 'shelf-meta';
      meta.textContent = `${formatDate(entry.createdAt)} · ${Math.round(entry.peeledPct)}%`;

      const dots = document.createElement('div');
      dots.className = 'shelf-toppings';
      const keys = toppingKeys(entry.toppings);
      for (const key of keys) {
        const topping = TOPPINGS.find((item) => item.key === key);
        const dot = document.createElement('span');
        dot.className = 'shelf-dot';
        dot.style.setProperty('--dot', `rgb(${topping.color.map((channel) => Math.round(channel * 255)).join(',')})`);
        dot.title = t(key);
        dot.setAttribute('aria-label', t(key));
        dots.append(dot);
      }
      const toppingCount = document.createElement('span');
      toppingCount.className = 'shelf-topping-count';
      toppingCount.textContent = t('toppingCount', { n: keys.length });
      dots.append(toppingCount);

      body.append(name, meta, dots);
      card.append(thumbWrap, body);
      gridEl.append(card);
    }
  };

  paint();
  return items;
}

function roundedRect(ctx, x, y, width, height, radius) {
  const r = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + width, y, x + width, y + height, r);
  ctx.arcTo(x + width, y + height, x, y + height, r);
  ctx.arcTo(x, y + height, x, y, r);
  ctx.arcTo(x, y, x + width, y, r);
  ctx.closePath();
}

function seededRandom(seed) {
  let state = (Number(seed) >>> 0) || 1;
  return () => {
    state += 0x6D2B79F5;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

function drawPaper(ctx, width, height, seed) {
  const random = seededRandom(seed);
  const base = ctx.createLinearGradient(0, 0, width, height);
  base.addColorStop(0, '#e2c9a2');
  base.addColorStop(0.52, KRAFT_PALETTE.paperBase);
  base.addColorStop(1, '#c9a979');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, width, height);

  ctx.save();
  ctx.translate(width * 0.62, height * 0.42);
  ctx.rotate(-0.42);
  for (let i = -5; i < 9; i += 1) {
    ctx.fillStyle = i % 2 ? 'rgba(255,247,220,0.032)' : 'rgba(94,58,26,0.018)';
    ctx.fillRect(i * 112, -height, 54, height * 2);
  }
  ctx.restore();

  for (let i = 0; i < 1500; i += 1) {
    const x = random() * width;
    const y = random() * height;
    const length = 0.6 + random() * 3.2;
    ctx.strokeStyle = random() > 0.45 ? 'rgba(74,45,22,0.075)' : 'rgba(255,248,228,0.11)';
    ctx.lineWidth = 0.45 + random() * 0.65;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + length, y + (random() - 0.5) * 1.8);
    ctx.stroke();
  }

  ctx.lineWidth = 1;
  for (let i = 0; i < 14; i += 1) {
    const y = random() * height;
    ctx.strokeStyle = `rgba(102,66,34,${0.018 + random() * 0.02})`;
    ctx.beginPath();
    ctx.moveTo(-20, y);
    ctx.bezierCurveTo(width * 0.28, y - 30, width * 0.66, y + 36, width + 20, y - 8);
    ctx.stroke();
  }

  const vignette = ctx.createRadialGradient(width * 0.5, height * 0.45, height * 0.15, width * 0.5, height * 0.5, width * 0.7);
  vignette.addColorStop(0, 'rgba(64,37,16,0)');
  vignette.addColorStop(1, 'rgba(64,37,16,0.13)');
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, width, height);
}

function cssRgb(color, alpha = 1) {
  return `rgba(${color.map((channel) => Math.round(clamp(channel, 0, 1) * 255)).join(',')},${alpha})`;
}

function drawFallbackPotato(ctx, x, y, width, height, variety) {
  ctx.save();
  ctx.translate(x + width * 0.5, y + height * 0.54);
  ctx.rotate(-0.16);
  ctx.fillStyle = 'rgba(66,37,15,0.18)';
  ctx.beginPath();
  ctx.ellipse(8, height * 0.22, width * 0.34, height * 0.09, 0, 0, Math.PI * 2);
  ctx.fill();

  const skin = ctx.createLinearGradient(0, -height * 0.2, 0, height * 0.2);
  skin.addColorStop(0, cssRgb(variety.skinLight));
  skin.addColorStop(1, cssRgb(variety.skinDark));
  ctx.fillStyle = skin;
  ctx.beginPath();
  ctx.ellipse(0, 0, width * 0.35, height * 0.22, 0, 0, Math.PI * 2);
  ctx.fill();

  const flesh = ctx.createLinearGradient(0, -height * 0.12, 0, height * 0.12);
  flesh.addColorStop(0, cssRgb(variety.fleshWarm));
  flesh.addColorStop(1, cssRgb(variety.fleshBase));
  ctx.fillStyle = flesh;
  ctx.beginPath();
  ctx.ellipse(-width * 0.03, -height * 0.015, width * 0.19, height * 0.12, -0.08, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawCapture(ctx, source, x, y, width, height, variety) {
  ctx.save();
  roundedRect(ctx, x, y, width, height, 28);
  ctx.clip();
  ctx.fillStyle = KRAFT_PALETTE.paperBase;
  ctx.fillRect(x, y, width, height);

  if (source?.width && source?.height) {
    const scale = Math.max(width / source.width, height / source.height);
    const drawWidth = source.width * scale;
    const drawHeight = source.height * scale;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    try {
      ctx.drawImage(source, x + (width - drawWidth) / 2, y + (height - drawHeight) * 0.5, drawWidth, drawHeight);
    } catch {
      drawFallbackPotato(ctx, x, y, width, height, variety);
    }
  } else {
    drawFallbackPotato(ctx, x, y, width, height, variety);
  }

  const warmth = ctx.createLinearGradient(x, y, x + width, y + height);
  warmth.addColorStop(0, 'rgba(255,244,213,0.05)');
  warmth.addColorStop(0.6, 'rgba(255,244,213,0)');
  warmth.addColorStop(1, 'rgba(74,42,18,0.08)');
  ctx.fillStyle = warmth;
  ctx.fillRect(x, y, width, height);
  ctx.restore();

  ctx.save();
  roundedRect(ctx, x + 0.5, y + 0.5, width - 1, height - 1, 28);
  ctx.strokeStyle = 'rgba(255,248,234,0.72)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();
}

function setFont(ctx, size, weight = 800) {
  ctx.font = `${weight} ${size}px ${FONT_STACK}`;
}

function wrapLines(ctx, text, maxWidth, maxLines = 4) {
  const paragraphs = String(text).split('\n');
  const lines = [];
  for (const paragraph of paragraphs) {
    const tokens = paragraph.includes(' ')
      ? paragraph.split(/(\s+)/).filter(Boolean)
      : Array.from(paragraph);
    let line = '';
    for (const token of tokens) {
      const candidate = line + token;
      if (line && ctx.measureText(candidate).width > maxWidth) {
        lines.push(line.trim());
        line = token.trimStart();
      } else {
        line = candidate;
      }
    }
    if (line.trim()) lines.push(line.trim());
  }

  if (lines.length > maxLines) {
    const clipped = lines.slice(0, maxLines);
    let last = clipped[maxLines - 1];
    while (last && ctx.measureText(`${last}…`).width > maxWidth) last = last.slice(0, -1);
    clipped[maxLines - 1] = `${last}…`;
    return clipped;
  }
  return lines;
}

function cardCopy(value, fallback = '') {
  if (typeof value === 'string' || typeof value === 'number') return String(value).trim();
  if (!value || typeof value !== 'object') return fallback;
  const lang = getLang();
  const candidates = [value[lang], value.en, value.zh, ...Object.values(value)];
  return candidates.find((item) => typeof item === 'string' && item.trim())?.trim() || fallback;
}

function ellipsize(ctx, text, maxWidth) {
  const source = String(text);
  if (ctx.measureText(source).width <= maxWidth) return source;
  const chars = Array.from(source);
  while (chars.length && ctx.measureText(`${chars.join('')}…`).width > maxWidth) chars.pop();
  return `${chars.join('')}…`;
}

function fitFont(ctx, text, maxWidth, size, minSize = 12, weight = 800) {
  let next = size;
  while (next > minSize) {
    setFont(ctx, next, weight);
    if (ctx.measureText(text).width <= maxWidth) break;
    next -= 1;
  }
  setFont(ctx, next, weight);
  return next;
}

function pill(ctx, label, x, y, options = {}) {
  const {
    height = 42,
    paddingX = 18,
    fontSize = 21,
    minFontSize = 12,
    weight = 800,
    background = 'rgba(255,248,234,0.88)',
    color = KRAFT_PALETTE.inkDark,
    border = 'rgba(58,36,20,0.12)',
    maxWidth = 370,
    swatch = null,
  } = options;
  fitFont(ctx, label, Math.max(12, maxWidth - paddingX * 2 - (swatch ? 18 : 0)), fontSize, minFontSize, weight);
  const swatchSpace = swatch ? 18 : 0;
  const available = Math.max(12, maxWidth - paddingX * 2 - swatchSpace);
  const text = ellipsize(ctx, label, available);
  const width = Math.min(maxWidth, ctx.measureText(text).width + paddingX * 2 + swatchSpace);
  ctx.save();
  ctx.shadowColor = 'rgba(74,43,18,0.12)';
  ctx.shadowBlur = 12;
  ctx.shadowOffsetY = 4;
  roundedRect(ctx, x, y, width, height, height / 2);
  ctx.fillStyle = background;
  ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.strokeStyle = border;
  ctx.lineWidth = 1;
  ctx.stroke();
  if (swatch) {
    ctx.beginPath();
    ctx.arc(x + paddingX + 4, y + height / 2, 4.5, 0, Math.PI * 2);
    ctx.fillStyle = swatch;
    ctx.fill();
    ctx.strokeStyle = 'rgba(58,36,20,0.18)';
    ctx.stroke();
  }
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x + paddingX + swatchSpace + (width - paddingX * 2 - swatchSpace) / 2, y + height / 2 + 1);
  ctx.restore();
  return width;
}

function drawStamp(ctx, x, y, label = 'PEELED') {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-0.12);
  ctx.shadowColor = 'rgba(74,35,12,0.22)';
  ctx.shadowBlur = 16;
  ctx.shadowOffsetY = 6;
  ctx.beginPath();
  ctx.arc(0, 0, 61, 0, Math.PI * 2);
  ctx.fillStyle = KRAFT_PALETTE.accentWarm;
  ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.beginPath();
  ctx.arc(0, 0, 53, 0, Math.PI * 2);
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(255,248,234,0.86)';
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, 45, 0, Math.PI * 2);
  ctx.setLineDash([3, 5]);
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = 'rgba(255,248,234,0.66)';
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#fff8ea';
  setFont(ctx, 34, 900);
  ctx.fillText('100%', 0, -9);
  setFont(ctx, 13, 900);
  ctx.fillText(String(label).toUpperCase(), 0, 22, 88);
  ctx.restore();
}

function drawGradeSeal(ctx, x, y, grade, title) {
  const width = 136;
  const height = 112;
  ctx.save();
  ctx.translate(x + width / 2, y + height / 2);
  ctx.rotate(-0.08);
  ctx.translate(-width / 2, -height / 2);
  ctx.shadowColor = 'rgba(74,38,14,0.20)';
  ctx.shadowBlur = 16;
  ctx.shadowOffsetY = 7;
  roundedRect(ctx, 0, 0, width, height, 16);
  ctx.fillStyle = 'rgba(255,248,234,0.96)';
  ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.strokeStyle = KRAFT_PALETTE.accentWarm;
  ctx.lineWidth = 3;
  ctx.stroke();
  roundedRect(ctx, 7, 7, width - 14, height - 14, 11);
  ctx.setLineDash([4, 4]);
  ctx.lineWidth = 1;
  ctx.strokeStyle = 'rgba(200,90,28,0.62)';
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = KRAFT_PALETTE.accentWarm;
  setFont(ctx, 11, 900);
  ctx.fillText('CHEF GRADE', width / 2, 23, width - 24);
  ctx.fillStyle = KRAFT_PALETTE.inkDark;
  fitFont(ctx, grade, width - 26, 54, 28, 900);
  ctx.fillText(grade, width / 2, 59, width - 26);
  ctx.fillStyle = KRAFT_PALETTE.inkSoft;
  fitFont(ctx, title, width - 24, 13, 9, 850);
  ctx.fillText(ellipsize(ctx, title, width - 24), width / 2, 93, width - 24);
  ctx.restore();
}

function drawEditorialFrame(ctx, width, height) {
  ctx.save();
  roundedRect(ctx, 22, 22, width - 44, height - 44, 8);
  ctx.strokeStyle = 'rgba(58,36,20,0.20)';
  ctx.lineWidth = 1;
  ctx.stroke();
  roundedRect(ctx, 28, 28, width - 56, height - 56, 5);
  ctx.strokeStyle = 'rgba(58,36,20,0.08)';
  ctx.stroke();

  ctx.fillStyle = 'rgba(106,75,50,0.78)';
  setFont(ctx, 12, 850);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText('FRESH FROM THE OVEN', 64, 35);
  ctx.textAlign = 'right';
  ctx.fillText('No. 05 · HAND PEELED', 1136, 35);

  ctx.beginPath();
  ctx.moveTo(444, 62);
  ctx.lineTo(444, 568);
  ctx.strokeStyle = 'rgba(58,36,20,0.16)';
  ctx.stroke();
  ctx.restore();
}

function formatElapsed(seconds) {
  const total = Math.max(0, Math.floor(Number(seconds) || 0));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  const mm = String(minutes).padStart(2, '0');
  const ss = String(secs).padStart(2, '0');
  return hours ? `${hours}:${mm}:${ss}` : `${mm}:${ss}`;
}

function dataUrlToBlob(dataUrl) {
  const match = /^data:image\/png;base64,(.*)$/s.exec(dataUrl || '');
  if (!match) return null;
  const binary = atob(match[1]);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return new Blob([bytes], { type: 'image/png' });
}

function withTimeout(promise, milliseconds) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Clipboard permission timed out')), milliseconds);
    Promise.resolve(promise).then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });
}

export function generateBragCard({
  webglCanvas,
  varietyKey,
  peeledPct = 100,
  toppings = [],
  elapsedSec = 0,
  seed = Date.now(),
  grade = null,
  specimen = null,
} = {}) {
  const canvas = document.createElement('canvas');
  canvas.width = 1200;
  canvas.height = 630;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D is unavailable');

  const variety = varietyFor(varietyKey);
  const gradeInfo = grade && typeof grade === 'object'
    ? grade
    : { grade: typeof grade === 'string' ? grade : '' };
  const gradeLabel = cardCopy(gradeInfo.grade).toUpperCase();
  const gradeTitle = cardCopy(gradeInfo.title, "CHEF'S PICK");
  const hasGrade = Boolean(gradeLabel || cardCopy(gradeInfo.title));
  const specimenInfo = specimen && typeof specimen === 'object' ? specimen : {};
  const rarity = String(specimenInfo.rarity || 'N').trim().toUpperCase() || 'N';
  const specimenName = cardCopy(specimenInfo.name);
  const specimenBadge = cardCopy(specimenInfo.badge);
  const hasRareSpecimen = rarity !== 'N';

  drawPaper(ctx, canvas.width, canvas.height, seed);
  drawEditorialFrame(ctx, canvas.width, canvas.height);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillStyle = KRAFT_PALETTE.inkDark;

  const frame = { x: 468, y: 54, width: 668, height: 522 };
  ctx.save();
  ctx.shadowColor = 'rgba(67,38,15,0.24)';
  ctx.shadowBlur = 30;
  ctx.shadowOffsetY = 14;
  roundedRect(ctx, frame.x - 10, frame.y - 10, frame.width + 20, frame.height + 20, 36);
  ctx.fillStyle = 'rgba(255,248,234,0.9)';
  ctx.fill();
  ctx.restore();
  drawCapture(ctx, webglCanvas, frame.x, frame.y, frame.width, frame.height, variety);

  if (hasGrade && gradeLabel) drawGradeSeal(ctx, 492, 78, gradeLabel, gradeTitle);
  drawStamp(ctx, 1052, 122, 'PEELED');

  const lang = getLang();
  const titleSize = lang === 'ja' ? 70 : 76;
  const titleLineHeight = titleSize - 2;
  const titleLines = t('title').split('\n').filter(Boolean).slice(0, 2);
  ctx.save();
  ctx.shadowColor = 'rgba(255,244,224,0.35)';
  ctx.shadowOffsetY = 1;
  if ('letterSpacing' in ctx) ctx.letterSpacing = '-2.4px';
  setFont(ctx, titleSize, 900);
  ctx.fillStyle = '#362011';
  titleLines.forEach((line, index) => {
    ctx.fillText(line, 64, 62 + index * titleLineHeight, 372);
  });
  ctx.restore();

  let cursorY = 62 + Math.max(1, titleLines.length) * titleLineHeight + 4;
  if (hasGrade) {
    ctx.fillStyle = '#a84814';
    fitFont(ctx, gradeTitle, 356, 20, 14, 850);
    ctx.fillText(ellipsize(ctx, gradeTitle, 356), 64, cursorY);
    cursorY += 30;
  }

  ctx.fillStyle = KRAFT_PALETTE.accentWarm;
  ctx.fillRect(64, cursorY, 54, 5);
  cursorY += 18;

  pill(ctx, t(variety.key), 64, cursorY, {
    height: 40,
    fontSize: 20,
    maxWidth: 372,
    background: 'rgba(253,246,232,0.88)',
    border: 'rgba(74,46,22,0.14)',
  });
  cursorY += 52;

  if (hasRareSpecimen) {
    const specimenLabel = specimenName ? `${rarity} · ${specimenName}` : rarity;
    pill(ctx, specimenLabel, 64, cursorY, {
      height: 36,
      paddingX: 15,
      fontSize: 17,
      minFontSize: 12,
      maxWidth: 372,
      background: KRAFT_PALETTE.inkDark,
      color: '#fff8ea',
      border: 'rgba(255,248,234,0.24)',
    });
    cursorY += 44;
    if (specimenBadge) {
      ctx.fillStyle = KRAFT_PALETTE.inkSoft;
      fitFont(ctx, `✦ ${specimenBadge}`, 356, 14, 10, 750);
      ctx.fillText(ellipsize(ctx, `✦ ${specimenBadge}`, 356), 64, cursorY);
      cursorY += 24;
    }
  }

  ctx.fillStyle = KRAFT_PALETTE.inkSoft;
  setFont(ctx, 17, 650);
  const taglineLines = wrapLines(ctx, t('cardTagline'), 356, 2);
  taglineLines.forEach((line, index) => {
    ctx.fillText(line, 64, cursorY + index * 23);
  });
  cursorY += taglineLines.length * 23 + 10;

  const keys = toppingKeys(toppings);
  if (keys.length) {
    ctx.fillStyle = KRAFT_PALETTE.inkDark;
    setFont(ctx, 14, 850);
    ctx.fillText(t('toppingCount', { n: keys.length }), 64, cursorY);
    cursorY += 22;

    let chipY = cursorY;
    let chipX = 64;
    for (const key of keys) {
      const topping = TOPPINGS.find((item) => item.key === key);
      const label = t(key);
      setFont(ctx, 16, 750);
      const chipWidth = Math.min(356, ctx.measureText(label).width + 40);
      if (chipX + chipWidth > 420) {
        chipX = 64;
        chipY += 32;
      }
      pill(ctx, label, chipX, chipY, {
        height: 26,
        paddingX: 11,
        fontSize: 16,
        minFontSize: 11,
        weight: 750,
        background: 'rgba(255,248,234,0.66)',
        border: 'rgba(74,46,22,0.12)',
        maxWidth: 356,
        swatch: topping ? cssRgb(topping.color) : null,
      });
      chipX += chipWidth + 6;
    }
  }

  const elapsedLabel = `◷  ${formatElapsed(elapsedSec)}`;
  setFont(ctx, 18, 850);
  const elapsedWidth = Math.min(220, ctx.measureText(elapsedLabel).width + 36);
  pill(ctx, elapsedLabel, 1136 - elapsedWidth, 520, {
    height: 38,
    paddingX: 18,
    fontSize: 18,
    weight: 850,
    maxWidth: 220,
    background: 'rgba(255,248,234,0.94)',
    border: 'rgba(58,36,20,0.16)',
  });

  const numericPct = Number(peeledPct);
  const peeledPercent = Math.round(clamp(Number.isFinite(numericPct) ? numericPct : 100, 0, 100));
  ctx.fillStyle = 'rgba(58,36,20,0.62)';
  setFont(ctx, 16, 700);
  ctx.fillText('Peel the Potato · Step 5', 64, 600);
  ctx.textAlign = 'right';
  ctx.fillText(`${peeledPercent}%`, 1136, 600);
  ctx.textAlign = 'left';

  const dataUrl = canvas.toDataURL('image/png');
  const blobPromise = new Promise((resolve) => {
    try {
      canvas.toBlob((blob) => resolve(blob || dataUrlToBlob(dataUrl)), 'image/png');
    } catch {
      resolve(dataUrlToBlob(dataUrl));
    }
  });

  return { dataUrl, blobPromise, width: 1200, height: 630 };
}

function showMessage(msgEl, message) {
  if (!msgEl) return;
  msgEl.textContent = message;
  const previous = messageTimers.get(msgEl);
  if (previous) clearTimeout(previous);
  if (message) {
    const timer = setTimeout(() => {
      if (msgEl.isConnected) msgEl.textContent = '';
      messageTimers.delete(msgEl);
    }, 2600);
    messageTimers.set(msgEl, timer);
  }
}

function setShareBusy(button, busy) {
  if (!button) return;
  button.disabled = busy;
  button.setAttribute('aria-disabled', busy ? 'true' : 'false');
}

export function openBragDialog(dialogEl, imgEl, shareBtn, saveBtn, msgEl, cardResult) {
  if (!dialogEl || !cardResult?.dataUrl) return;

  if (imgEl) {
    imgEl.src = cardResult.dataUrl;
    imgEl.alt = t('title').replace(/\n/g, ' ');
  }
  applyI18n(dialogEl);
  showMessage(msgEl, '');
  ensureBackdropClose(dialogEl);

  const previous = bragBindings.get(dialogEl);
  if (previous) {
    shareBtn?.removeEventListener('click', previous.share);
    saveBtn?.removeEventListener('click', previous.save);
  }

  const save = (event) => {
    if (saveBtn?.tagName !== 'A') event.preventDefault();
    const anchor = saveBtn?.tagName === 'A' ? saveBtn : document.createElement('a');
    anchor.href = cardResult.dataUrl;
    anchor.download = 'peel-the-potato.png';
    if (anchor !== saveBtn) {
      anchor.style.display = 'none';
      document.body.append(anchor);
    }
    anchor.click();
    if (anchor !== saveBtn) anchor.remove();
    showMessage(msgEl, t('savedMsg'));
  };

  const share = async (event) => {
    event.preventDefault();
    if (shareBtn?.disabled) return;
    setShareBusy(shareBtn, true);
    showMessage(msgEl, '');
    try {
      let blob = await cardResult.blobPromise;
      if (!blob) blob = dataUrlToBlob(cardResult.dataUrl);
      if (!blob) {
        showMessage(msgEl, t('shareFailed'));
        return;
      }

      let nativeShared = false;
      if (navigator.share && typeof File !== 'undefined') {
        const file = new File([blob], 'peel-the-potato.png', { type: 'image/png' });
        const canShareFiles = !navigator.canShare || navigator.canShare({ files: [file] });
        if (canShareFiles) {
          try {
            await navigator.share({
              files: [file],
              title: t('title').replace(/\n/g, ' '),
              text: t('cardTagline'),
            });
            nativeShared = true;
          } catch (error) {
            if (error?.name === 'AbortError') return;
          }
        }
      }
      if (nativeShared) {
        showMessage(msgEl, t('sharedMsg'));
        return;
      }

      if (navigator.clipboard?.write && typeof ClipboardItem !== 'undefined') {
        try {
          await withTimeout(navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]), 1800);
          showMessage(msgEl, t('copiedMsg'));
          return;
        } catch {
          // Fall through to the long-press/save guidance.
        }
      }
      showMessage(msgEl, t('shareFallback'));
    } catch {
      showMessage(msgEl, t('shareFailed'));
    } finally {
      setShareBusy(shareBtn, false);
    }
  };

  bragBindings.set(dialogEl, { share, save });
  shareBtn?.addEventListener('click', share);
  saveBtn?.addEventListener('click', save);

  if (!dialogEl.open) {
    if (typeof dialogEl.showModal === 'function') dialogEl.showModal();
    else dialogEl.setAttribute('open', '');
  }
}
