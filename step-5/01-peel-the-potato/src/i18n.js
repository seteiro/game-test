// Four-language copy for Peel the Potato. STRINGS is keyed by language, then copy key.
export const LANGS = ['zh', 'en', 'ja', 'ko'];

const zh = {
  title: '剥烤土豆\n小玩具',
  peeled: '已剥皮',
  hintStart: '抓住裂开的土豆皮，慢慢往下剥',
  hintRotate: '拖动空白牛皮纸可以旋转土豆',
  hintDone: '剥好啦！选几种配料拍张照炫耀吧',
  s0: '黄心烤薯',
  s1: '红皮粉薯',
  s2: '紫皮紫薯',
  s3: '炭烤焦薯',
  quick: '快剥',
  t0: '黄油',
  t1: '芝士',
  t2: '培根',
  t3: '酸奶油',
  t4: '海盐黑椒',
  t5: '孜然辣椒',
  t6: '番茄酱',
  t7: '鱼子酱',
  fresh: '换一颗',
  all: '收藏架',
  brag: '炫耀',
  share: '复制/分享',
  save: '保存图片',
  savedMsg: '已保存！',
  copiedMsg: '已复制图片！',
  shelfEmpty: '剥完一颗土豆就会摆进收藏架哦',
  clearShelf: '清空',
  cardTagline: '刚刚亲手剥完一颗热腾腾的烤土豆',
  close: '关闭',
  delete: '删除',
  toppingCount: '{n} 种配料',
  shareFallback: '请长按图片保存，或点「保存图片」',
  shareFailed: '暂时无法分享，请先保存图片',
  sharedMsg: '已分享！',
  language: '语言',
};

const en = {
  title: 'Peel the\nPotato',
  peeled: 'Peeled',
  hintStart: 'Grab the split skin and peel slowly',
  hintRotate: 'Drag empty paper to rotate the potato',
  hintDone: 'All peeled! Add toppings & snap a card',
  s0: 'Golden Sweet Potato',
  s1: 'Red Sweet Potato',
  s2: 'Purple Sweet Potato',
  s3: 'Charcoal-Roasted',
  quick: 'Quick',
  t0: 'Butter',
  t1: 'Cheese',
  t2: 'Bacon',
  t3: 'Sour Cream',
  t4: 'Sea Salt & Pepper',
  t5: 'Cumin & Chili',
  t6: 'Ketchup',
  t7: 'Caviar',
  fresh: 'New Potato',
  all: 'Shelf',
  brag: 'Brag',
  share: 'Share',
  save: 'Save Image',
  savedMsg: 'Saved!',
  copiedMsg: 'Copied!',
  shelfEmpty: 'Peel a potato to display it on your shelf',
  clearShelf: 'Clear',
  cardTagline: 'Freshly peeled by hand',
  close: 'Close',
  delete: 'Delete',
  toppingCount: '{n} toppings',
  shareFallback: 'Long-press the image to save, or use Save Image',
  shareFailed: 'Sharing is unavailable right now. Please save the image.',
  sharedMsg: 'Shared!',
  language: 'Language',
};

const ja = {
  title: '焼きじゃが\nむき',
  peeled: 'むいた皮',
  hintStart: '裂けた皮をつまんでゆっくりむこう',
  hintRotate: '紙をドラッグして回せるよ',
  hintDone: 'むけた！トッピングをのせて自慢しよう',
  s0: '黄金さつまいも',
  s1: '紅皮さつまいも',
  s2: '紫さつまいも',
  s3: '炭火焼き',
  quick: 'サクッと',
  t0: 'バター',
  t1: 'チーズ',
  t2: 'ベーコン',
  t3: 'サワークリーム',
  t4: '海塩こしょう',
  t5: 'クミン唐辛子',
  t6: 'ケチャップ',
  t7: 'キャビア',
  fresh: '新しい芋',
  all: 'コレクション',
  brag: '自慢する',
  share: 'シェア',
  save: '画像保存',
  savedMsg: '保存しました！',
  copiedMsg: 'コピーしました！',
  shelfEmpty: '1つむくとここに並びます',
  clearShelf: 'クリア',
  cardTagline: 'ホクホクにむけました',
  close: '閉じる',
  delete: '削除',
  toppingCount: 'トッピング{n}種',
  shareFallback: '画像を長押し保存するか「画像保存」をどうぞ',
  shareFailed: '今は共有できません。画像を保存してください。',
  sharedMsg: '共有しました！',
  language: '言語',
};

const ko = {
  title: '군감자\n까기',
  peeled: '깐 껍질',
  hintStart: '갈라진 껍질을 잡고 천천히 당겨요',
  hintRotate: '빈 종이를 드래그해 돌려보세요',
  hintDone: '다 깠어요! 토핑을 올려 자랑해 보세요',
  s0: '황금 고구마',
  s1: '붉은 고구마',
  s2: '자주 고구마',
  s3: '숯불 군고구마',
  quick: '한번에',
  t0: '버터',
  t1: '치즈',
  t2: '베이컨',
  t3: '사워크림',
  t4: '소금·후추',
  t5: '커민·칠리',
  t6: '케첩',
  t7: '캐비어',
  fresh: '새 감자',
  all: '모아보기',
  brag: '자랑하기',
  share: '공유',
  save: '저장',
  savedMsg: '저장했어요!',
  copiedMsg: '복사했어요!',
  shelfEmpty: '감자를 하나 까면 여기에 놓여요',
  clearShelf: '비우기',
  cardTagline: '방금 손으로 깐 따끈한 군감자',
  close: '닫기',
  delete: '삭제',
  toppingCount: '토핑 {n}개',
  shareFallback: '이미지를 길게 눌러 저장하거나 저장 버튼을 이용하세요',
  shareFailed: '지금은 공유할 수 없어요. 이미지를 저장해 주세요.',
  sharedMsg: '공유했어요!',
  language: '언어',
};

export const STRINGS = Object.freeze({
  zh: Object.freeze(zh),
  en: Object.freeze(en),
  ja: Object.freeze(ja),
  ko: Object.freeze(ko),
});

let currentLang = null;

function safeStorage() {
  try {
    return globalThis.localStorage || null;
  } catch {
    return null;
  }
}

function normalizeLang(value) {
  if (typeof value !== 'string') return null;
  const lower = value.trim().toLowerCase().replace(/_/g, '-');
  if (LANGS.includes(lower)) return lower;
  if (lower.startsWith('zh')) return 'zh';
  if (lower.startsWith('en')) return 'en';
  if (lower.startsWith('ja')) return 'ja';
  if (lower.startsWith('ko')) return 'ko';
  return null;
}

export function detectLang() {
  let stored = null;
  try {
    stored = safeStorage()?.getItem('potato_lang') || null;
  } catch {
    // Some privacy modes expose storage but deny reads.
  }
  const saved = normalizeLang(stored);
  if (saved) return saved;

  const nav = globalThis.navigator;
  const candidates = [];
  if (nav?.languages?.length) candidates.push(...nav.languages);
  if (nav?.language) candidates.push(nav.language);
  const htmlLang = globalThis.document?.documentElement?.lang;
  if (htmlLang) candidates.push(htmlLang);

  for (const candidate of candidates) {
    const lang = normalizeLang(candidate);
    if (lang) return lang;
  }
  return 'zh';
}

export function getLang() {
  if (!currentLang) currentLang = detectLang();
  return currentLang;
}

export function setLang(lang) {
  const next = normalizeLang(lang);
  if (!next) return getLang();
  currentLang = next;
  try {
    safeStorage()?.setItem('potato_lang', next);
  } catch {
    // Private mode and locked-down storage should never block play.
  }
  applyI18n();
  return next;
}

export function t(key, params = {}) {
  const lang = getLang();
  const template = STRINGS[lang]?.[key] ?? STRINGS.zh[key] ?? key;
  return String(template).replace(/\{(\w+)\}/g, (match, name) => (
    Object.prototype.hasOwnProperty.call(params, name) ? String(params[name]) : match
  ));
}

export function applyI18n(root = globalThis.document) {
  const lang = getLang();
  if (!root) return;

  root.querySelectorAll('[data-i18n]').forEach((el) => {
    const key = el.getAttribute('data-i18n');
    const value = STRINGS[lang]?.[key] ?? STRINGS.zh[key];
    if (value == null) return;
    const attr = el.getAttribute('data-i18n-attr');
    if (attr) el.setAttribute(attr, value);
    else el.textContent = value;
  });

  const attrBindings = [
    ['data-i18n-aria', 'aria-label'],
    ['data-i18n-title', 'title'],
    ['data-i18n-placeholder', 'placeholder'],
    ['data-i18n-alt', 'alt'],
  ];
  for (const [dataAttr, htmlAttr] of attrBindings) {
    root.querySelectorAll(`[${dataAttr}]`).forEach((el) => {
      const key = el.getAttribute(dataAttr);
      const value = STRINGS[lang]?.[key] ?? STRINGS.zh[key];
      if (value != null) el.setAttribute(htmlAttr, value);
    });
  }

  root.querySelectorAll('[data-lang]').forEach((el) => {
    const active = normalizeLang(el.getAttribute('data-lang')) === lang;
    el.classList.toggle('active', active);
    el.setAttribute('aria-pressed', active ? 'true' : 'false');
  });

  if (root.nodeType === 9 || root === globalThis.document) {
    if (globalThis.document?.documentElement) {
      globalThis.document.documentElement.lang = lang;
    }
    if (globalThis.document) {
      globalThis.document.title = t('title').replace(/\n/g, ' · ');
    }
  }

  const event = typeof CustomEvent === 'function'
    ? new CustomEvent('i18nchange', { detail: { lang } })
    : null;
  if (event && root.dispatchEvent) root.dispatchEvent(event);
  if (event && globalThis.window && root !== globalThis.window) {
    globalThis.window.dispatchEvent(event);
  }
}
