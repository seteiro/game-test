// Rare potato specimens, cozy chef grades, and a single unobtrusive discovery toast.
// Pure ES module: importing it in Node is safe; the DOM is only touched by showCozyToast().

import { KRAFT_PALETTE, PEEL_COMPLETE_THRESHOLD } from './contract.js';
import { mulberry32 } from './math3d.js';

const FONT_STACK = "'PingFang SC', 'Hiragino Sans GB', 'Noto Sans SC', 'Apple SD Gothic Neo', system-ui, sans-serif";
const RARITY_BONUS = Object.freeze({ N: 0, R: 1, SR: 2, SSR: 3 });

// Weights are percentage points and add up to 100. The first mulberry32 draw
// selects a specimen; no per-frame randomness or mutable collection state is used.
export const SPECIMENS = [
  {
    id: 'classic',
    rarity: 'N',
    tier: 'common',
    weight: 68,
    scaleMod: [1.0, 1.0, 1.0],
    colorTint: null,
    fleshOverride: null,
    shape: 'classic',
    lobes: 1,
    shimmer: false,
    name: {
      zh: '暖暖烤薯',
      en: 'Cozy Roasted Spud',
      ja: 'ほくほく焼き芋',
      ko: '포근한 군감자',
    },
    badge: {
      zh: '日常小确幸',
      en: 'Everyday Comfort',
      ja: '日常のしあわせ',
      ko: '일상의 행복',
    },
    flavorNote: {
      zh: '绵密香甜，是炉火里最熟悉的那一口。',
      en: 'Sweet, fluffy, and familiar from the oven.',
      ja: 'ほくほく甘く、窯の焼きたての味。',
      ko: '달콤하고 포슬포슬한 오븐의 익숙한 맛.',
    },
  },
  {
    id: 'chubby',
    rarity: 'R',
    tier: 'uncommon',
    weight: 12,
    scaleMod: [0.88, 1.18, 1.16],
    colorTint: null,
    fleshOverride: null,
    shape: 'chubby',
    lobes: 1,
    shimmer: false,
    name: {
      zh: '胖嘟嘟圆滚薯',
      en: 'Plump Chubby Spud',
      ja: 'ぷるぷる丸芋',
      ko: '통통한 알감자',
    },
    badge: {
      zh: '圆滚滚',
      en: 'Round & Plump',
      ja: 'まんまる',
      ko: '통통해요',
    },
    flavorNote: {
      zh: '圆滚滚的肚子里，藏着绵绵的奶油香。',
      en: 'A round little belly full of buttery sweetness.',
      ja: 'まんまるのお腹に、バターの甘さがつまってる。',
      ko: '동글동글한 배속에 버터처럼 부드러운 단맛이 가득해요.',
    },
  },
  {
    id: 'twin',
    rarity: 'SR',
    tier: 'rare',
    weight: 8,
    scaleMod: [1.14, 1.05, 1.08],
    colorTint: null,
    fleshOverride: null,
    shape: 'twin-heart',
    lobes: 2,
    shimmer: false,
    name: {
      zh: '爱心双胞胎薯',
      en: 'Twin Heart Spud',
      ja: 'ハートの双子芋',
      ko: '하트 쌍둥이 감자',
    },
    badge: {
      zh: '双倍可爱',
      en: 'Double the Cute',
      ja: '2倍かわいい',
      ko: '두 배로 귀여워요',
    },
    flavorNote: {
      zh: '两颗心挨在一起，连甜味都成了双。',
      en: 'Two little hearts together, with twice the sweetness.',
      ja: 'ハートが2つくっついて、甘さも2倍。',
      ko: '하트가 두 개 닿아 있어서 단맛도 두 배예요.',
    },
  },
  {
    id: 'giant',
    rarity: 'SR',
    tier: 'rare',
    weight: 6,
    scaleMod: [1.22, 1.12, 1.10],
    colorTint: null,
    fleshOverride: null,
    shape: 'jumbo',
    lobes: 1,
    shimmer: false,
    name: {
      zh: '巨无霸农家薯',
      en: 'Jumbo Harvest Spud',
      ja: '巨大な農家芋',
      ko: '자이언트 농가 감자',
    },
    badge: {
      zh: '大满足',
      en: 'Big Comfort',
      ja: '大満足',
      ko: '든든한 한 입',
    },
    flavorNote: {
      zh: '像刚从菜园抱回来，满满都是泥土与阳光。',
      en: 'Fresh from the garden, packed with earth and sunshine.',
      ja: '菜園から持ってきたばかり、土と太陽の味わい。',
      ko: '방금 텃밭에서 안아 온 것처럼 흙내음과 햇살이 가득해요.',
    },
  },
  {
    id: 'truffle',
    rarity: 'SSR',
    tier: 'epic',
    weight: 4,
    scaleMod: [1.02, 0.98, 1.0],
    colorTint: [0.30, 0.18, 0.13],
    fleshOverride: null,
    shape: 'truffle',
    lobes: 1,
    shimmer: false,
    name: {
      zh: '黑松露秘境薯',
      en: 'Midnight Truffle Spud',
      ja: '真夜中のトリュフ芋',
      ko: '한밤의 트러플 감자',
    },
    badge: {
      zh: '松露秘境',
      en: 'Truffle Secret',
      ja: 'トリュフの秘密',
      ko: '트러플의 비밀',
    },
    flavorNote: {
      zh: '深烘可可般的香气，像森林悄悄递来的晚安。',
      en: 'A deep cocoa aroma, like a secret goodnight from the forest.',
      ja: '深煎りカカオの香り、森からそっと届くおやすみ。',
      ko: '진한 코코아 향처럼 숲이 살며시 건네는 편안한 저녁 인사예요.',
    },
  },
  {
    id: 'golden_ssr',
    rarity: 'SSR',
    tier: 'legendary',
    weight: 2,
    scaleMod: [1.04, 1.04, 1.04],
    colorTint: [1.0, 0.78, 0.30],
    fleshOverride: [1.0, 0.86, 0.22],
    shape: 'golden',
    lobes: 1,
    shimmer: true,
    name: {
      zh: '✨ 24K 黄金传说薯',
      en: 'SSR 24K Golden Spud',
      ja: '✨ 24K 黄金伝説芋',
      ko: '✨ 24K 황금 전설 감자',
    },
    badge: {
      zh: '闪耀传说',
      en: 'Shimmering Legend',
      ja: 'きらめく伝説',
      ko: '반짝이는 전설',
    },
    flavorNote: {
      zh: '一口咬下，整个厨房都亮起了金色。',
      en: 'One bite, and the whole kitchen turns golden.',
      ja: 'ひと口で、キッチンいっぱいが金色に輝く。',
      ko: '한 입 베어 물면 부엌 전체가 황금빛으로 반짝여요.',
    },
  },
];

const CHEF_TITLES = Object.freeze({
  master: Object.freeze({
    zh: '剥皮大师',
    en: 'Peel Master',
    ja: '皮むきの達人',
    ko: '껍질 까기 달인',
  }),
  silky: Object.freeze({
    zh: '丝滑手艺',
    en: 'Silky Hands',
    ja: 'なめらかな手さわき',
    ko: '매끈한 손놀림',
  }),
  speed: Object.freeze({
    zh: '闪电剥手',
    en: 'Speed Peeler',
    ja: '電光むき',
    ko: '번개 같은 손',
  }),
  cozy: Object.freeze({
    zh: '暖心小厨',
    en: 'Cozy Chef',
    ja: 'ほっこり料理人',
    ko: '포근한 셰프',
  }),
  slow: Object.freeze({
    zh: '慢慢来也很棒',
    en: 'Slow & Cozy',
    ja: 'ゆっくり、ほっこり',
    ko: '천천히, 포근하게',
  }),
});

function cloneSpecimen(specimen) {
  return {
    ...specimen,
    scaleMod: Array.isArray(specimen.scaleMod) ? [...specimen.scaleMod] : specimen.scaleMod,
    colorTint: Array.isArray(specimen.colorTint) ? [...specimen.colorTint] : specimen.colorTint,
    fleshOverride: Array.isArray(specimen.fleshOverride)
      ? [...specimen.fleshOverride]
      : specimen.fleshOverride,
    name: { ...specimen.name },
    badge: { ...specimen.badge },
    flavorNote: { ...specimen.flavorNote },
  };
}

function safeNumber(value, fallback = 0) {
  try {
    const number = Number(value);
    return Number.isFinite(number) ? number : fallback;
  } catch {
    return fallback;
  }
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function round(value, digits = 1) {
  const factor = 10 ** digits;
  return Math.round((value + Number.EPSILON) * factor) / factor;
}

/**
 * Deterministically choose a specimen from a 32-bit seed.
 * The returned object and its arrays are fresh copies, so callers may safely
 * attach renderer-specific values without mutating SPECIMENS.
 */
export function rollSpecimen(seed) {
  const numericSeed = safeNumber(seed, 0);
  const random = mulberry32(numericSeed ^ 0x9e3779b9);
  const roll = random();
  const totalWeight = SPECIMENS.reduce((sum, specimen) => sum + specimen.weight, 0);
  let cursor = roll * totalWeight;

  for (const specimen of SPECIMENS) {
    cursor -= specimen.weight;
    if (cursor < 0) return cloneSpecimen(specimen);
  }

  // mulberry32 never returns 1, but keep a total, deterministic fallback.
  return cloneSpecimen(SPECIMENS[SPECIMENS.length - 1]);
}

function localizedCopy(value, fallback) {
  if (!value || typeof value !== 'object') return { ...fallback };
  return {
    zh: typeof value.zh === 'string' ? value.zh : fallback.zh,
    en: typeof value.en === 'string' ? value.en : fallback.en,
    ja: typeof value.ja === 'string' ? value.ja : fallback.ja,
    ko: typeof value.ko === 'string' ? value.ko : fallback.ko,
  };
}

/**
 * Grade a completed (or in-progress) peel without touching the DOM.
 * Score weights: completion 45, cleanliness 25, speed 20, long strips 10.
 * A rare specimen adds at most 3 collector's-grace points; it never decides
 * the grade on its own. Stats are ready to drop into a Brag Share Card.
 */
export function computePeelGrade({
  peeledPct,
  elapsedSec,
  scrapCount,
  longestStrip,
  specimen,
} = {}) {
  const pct = clamp(safeNumber(peeledPct), 0, 100);
  const elapsed = Math.max(0, safeNumber(elapsedSec));
  const scraps = Math.max(0, Math.floor(safeNumber(scrapCount)));
  const strip = Math.max(0, safeNumber(longestStrip));

  const resolvedSpecimen = typeof specimen === 'string'
    ? SPECIMENS.find((item) => item.id === specimen) || SPECIMENS[0]
    : specimen || SPECIMENS[0];
  const rarity = RARITY_BONUS[resolvedSpecimen.rarity] === undefined
    ? 'N'
    : resolvedSpecimen.rarity;

  const cleanliness = 100 * (1 - Math.min(scraps / 18, 1));
  const speed = 100 * (1 - Math.min(elapsed / 150, 1));
  const stripQuality = 100 * Math.min(strip / 1.25, 1);
  const rarityBonus = RARITY_BONUS[rarity];
  const score = clamp(
    pct * 0.45 + cleanliness * 0.25 + speed * 0.20 + stripQuality * 0.10 + rarityBonus,
    0,
    100,
  );

  let grade = 'B';
  if (pct >= PEEL_COMPLETE_THRESHOLD && score >= 92 && scraps <= 3) grade = 'S+';
  else if (pct >= PEEL_COMPLETE_THRESHOLD && score >= 78) grade = 'S';
  else if (pct >= 70 && score >= 55) grade = 'A';

  let titleKey = 'slow';
  if (grade === 'S+') titleKey = 'master';
  else if (grade === 'S') titleKey = 'silky';
  else if (grade === 'A') titleKey = speed >= 80 ? 'speed' : 'cozy';

  const specimenName = localizedCopy(resolvedSpecimen.name, SPECIMENS[0].name);
  const specimenBadge = localizedCopy(resolvedSpecimen.badge, SPECIMENS[0].badge);

  return {
    grade,
    title: { ...CHEF_TITLES[titleKey] },
    stats: {
      peeledPct: round(pct, 1),
      elapsedSec: round(elapsed, 1),
      scrapCount: scraps,
      longestStrip: round(strip, 2),
      completed: pct >= PEEL_COMPLETE_THRESHOLD,
      cleanliness: round(cleanliness, 1),
      speed: round(speed, 1),
      stripQuality: round(stripQuality, 1),
      efficiency: round((pct / 100) * cleanliness, 1),
      score: Math.round(score),
      rarityBonus,
      specimen: {
        id: typeof resolvedSpecimen.id === 'string' ? resolvedSpecimen.id : 'classic',
        rarity,
        name: specimenName,
        badge: specimenBadge,
      },
    },
  };
}

let toastElement = null;
let toastHideTimer = 0;
let toastFrameId = null;
let toastFrameIsTimer = false;
let toastVersion = 0;

function normalizeToastDuration(durationMs) {
  const duration = safeNumber(durationMs, 2600);
  return clamp(duration, 0, 60000);
}

function toastText(message, doc) {
  if (typeof message === 'string') return message;
  if (typeof message === 'number' && Number.isFinite(message)) return String(message);
  if (!message || typeof message !== 'object') return '';

  const nav = globalThis.navigator;
  const candidates = [
    doc.documentElement?.lang,
    ...(Array.isArray(nav?.languages) ? nav.languages : []),
    nav?.language,
    'en',
    'zh',
  ];
  for (const candidate of candidates) {
    const lang = String(candidate || '').toLowerCase().slice(0, 2);
    if (lang && typeof message[lang] === 'string') return message[lang];
  }
  return '';
}

function cancelToastFrame() {
  if (toastFrameId === null) return;
  if (toastFrameIsTimer) {
    clearTimeout(toastFrameId);
  } else if (typeof globalThis.cancelAnimationFrame === 'function') {
    globalThis.cancelAnimationFrame(toastFrameId);
  }
  toastFrameId = null;
}

function ensureToastElement(doc) {
  if (toastElement && toastElement.ownerDocument === doc && toastElement.isConnected !== false) {
    return toastElement;
  }

  const host = doc.body || doc.documentElement;
  if (!host) return null;

  const existing = typeof doc.querySelector === 'function'
    ? doc.querySelector('[data-cozy-toast="potato"]')
    : null;
  const toast = existing || doc.createElement('div');
  toast.setAttribute('data-cozy-toast', 'potato');
  toast.setAttribute('role', 'status');
  toast.setAttribute('aria-live', 'polite');
  toast.setAttribute('aria-atomic', 'true');

  Object.assign(toast.style, {
    position: 'fixed',
    top: 'max(12px, env(safe-area-inset-top))',
    left: '50%',
    zIndex: '2147483647',
    width: 'max-content',
    maxWidth: 'min(88vw, 460px)',
    boxSizing: 'border-box',
    margin: '0',
    padding: '8px 16px',
    border: '1px solid rgba(120, 78, 42, 0.18)',
    borderRadius: '999px',
    background: 'linear-gradient(135deg, rgba(255, 250, 238, 0.96), rgba(247, 231, 201, 0.94))',
    boxShadow: '0 6px 22px rgba(74, 45, 22, 0.14), inset 0 1px 0 rgba(255, 255, 255, 0.65)',
    color: KRAFT_PALETTE.inkDark,
    fontFamily: FONT_STACK,
    fontSize: '13px',
    fontWeight: '600',
    lineHeight: '1.4',
    letterSpacing: '0.02em',
    textAlign: 'center',
    textShadow: '0 1px 0 rgba(255, 255, 255, 0.5)',
    whiteSpace: 'pre-line',
    overflowWrap: 'anywhere',
    pointerEvents: 'none',
    userSelect: 'none',
    opacity: '0',
    transform: 'translate(-50%, -8px)',
    transition: 'opacity 220ms ease, transform 320ms cubic-bezier(0.2, 0.8, 0.2, 1)',
    willChange: 'opacity, transform',
    backdropFilter: 'blur(6px)',
    WebkitBackdropFilter: 'blur(6px)',
  });

  if (!existing) host.appendChild(toast);
  toastElement = toast;
  return toast;
}

/**
 * Show one warm, kraft-cream pill at the top-center. Repeated calls reuse the
 * same element and restart its gentle fade, so discoveries never stack up.
 * Returns the toast element, or null when no DOM is available (e.g. Node tests).
 */
export function showCozyToast(message, durationMs = 2600) {
  const doc = globalThis.document;
  if (!doc?.createElement) return null;

  const toast = ensureToastElement(doc);
  if (!toast) return null;
  const text = toastText(message, doc);
  if (!text) return toast;

  const version = ++toastVersion;
  clearTimeout(toastHideTimer);
  cancelToastFrame();

  toast.textContent = text;
  toast.style.opacity = '0';
  toast.style.transform = 'translate(-50%, -8px)';
  // Force the reset to paint before starting the entrance transition.
  void toast.offsetWidth;

  const reveal = () => {
    if (version !== toastVersion) return;
    toast.style.opacity = '1';
    toast.style.transform = 'translate(-50%, 0)';
    toastHideTimer = setTimeout(() => {
      if (version !== toastVersion) return;
      toast.style.opacity = '0';
      toast.style.transform = 'translate(-50%, -6px)';
    }, normalizeToastDuration(durationMs));
  };

  if (typeof globalThis.requestAnimationFrame === 'function') {
    toastFrameIsTimer = false;
    toastFrameId = globalThis.requestAnimationFrame(reveal);
  } else {
    toastFrameIsTimer = true;
    toastFrameId = setTimeout(reveal, 16);
  }

  return toast;
}
