/* 이모지 → 일러스트 아이콘 (assets/emo/*.webp, 128px + @2x 256px).
   - EMO: { '💰': 'assets/emo/coin_pouch.webp', ... }
   - emoHTML(str): 문자열 안의 이모지를 <img class="emo"> 로
   - installEmojiObserver(root): DOM 텍스트 속 이모지를 실시간으로 이미지로 바꿈
   - emoSrc(ch) / emoImage(ch): 캔버스·텍스처용 */
const SLUG = { "💰": "coin_pouch", "🔨": "hammer", "✨": "sparkle", "🛡️": "shield", "✦": "rune", "⚔️": "swords", "📜": "scroll", "💎": "gem", "⛏️": "pickaxe", "👑": "crown", "🏹": "bow", "📖": "book", "⭐": "star", "★": "star", "🎒": "backpack", "🎟️": "ticket", "🧺": "basket", "🎁": "gift", "🏪": "shop", "🔥": "fire", "⚒️": "anvil", "♥": "heart", "❤️": "heart", "🗡️": "dagger", "💥": "burst", "▶": "play", "🏆": "trophy", "💬": "speech", "⚡": "bolt", "💢": "anger", "📦": "crate", "🛒": "cart", "🔧": "wrench", "✔": "check", "✓": "check", "✅": "check", "⏳": "hourglass", "⌛": "hourglass", "🌀": "vortex", "🎡": "wheel", "🤝": "handshake", "🪓": "axe", "🪖": "helmet", "📰": "news", "🔒": "lock", "🖼️": "frame", "🎩": "tophat", "🦷": "fang", "💧": "drop", "🌙": "moon", "🟢": "slime", "🔮": "orb", "🔊": "horn", "🏠": "house", "🟣": "epic", "📗": "greenbook", "❗": "exclaim", "❔": "question", "❓": "question", "🎵": "note", "✗": "cross", "✕": "cross", "✖": "cross", "🌟": "glowstar", "💠": "heartstone", "🫧": "tear", "❄️": "snowflake", "🥫": "tincan", "🔍": "magnifier", "🟫": "hide", "🌑": "shard", "🕳️": "sewer", "🌲": "tree", "🌫️": "fog", "🏔️": "mountain", "🕯️": "candle", "🌠": "starfall", "⏭️": "skip", "📢": "herald", "🌅": "sunrise", "🔔": "bell", "🖱️": "mouse", "📱": "phone", "⚜️": "fleur", "🌍": "globe", "⛑️": "helm", "🐴": "horseshoe", "💍": "ring", "🧭": "compass", "💌": "letter", "⏸": "pause", "📭": "chest_open", "👕": "apron", "🏃": "boots", "🏭": "warehouse", "🏷️": "tag", "🐀": "rat", "🐕": "dog", "🐭": "ratboss", "🐺": "wolf", "🐗": "boar", "🦇": "bat", "🗿": "golem", "🐉": "wyvern", "🐕‍🦺": "shadowhound", "🐲": "dragon", "👩‍🔧": "rine", "👩‍🦰": "rine", "🙋": "rine_hand", "🧔": "dork", "💂‍♀️": "guard_f", "💂": "guard_m", "🤵": "kael", "🧐": "monocle", "🧒": "kid", "👴": "oldman", "👨‍🌾": "farmer", "🧑‍🏭": "apprentice", "🧙‍♂️": "peddler", "🧙": "witch", "👺": "goblin", "👹": "goblinboss", "🧌": "troll", "😎": "emo_cool", "😵": "emo_dizzy", "🙂": "emo_smile", "😆": "emo_laugh", "😳": "emo_blush", "😞": "emo_sad", "😤": "emo_huff", "☆": "star_empty", "🔇": "mute", "🔈": "speaker_low" };
const DIR = 'assets/emo/';
const strip = s => s.replace(/\uFE0F/g, '');
export const EMO = {};
const BY_KEY = new Map();               // FE0F 를 뺀 키 → slug
for (const [e, s] of Object.entries(SLUG)) { EMO[e] = DIR + s + '.webp'; BY_KEY.set(strip(e), s); }
const escRe = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// 긴 시퀀스(ZWJ)부터 · 각 글자 뒤 FE0F 는 있어도 없어도 매치
const SRC = [...BY_KEY.keys()].sort((a, b) => b.length - a.length)
  .map(k => [...k].map(c => escRe(c) + '\\uFE0F?').join('')).join('|') || '(?!)';
const RE = new RegExp(SRC, 'gu');
const HAS = new RegExp(SRC, 'u');
const slugOf = m => BY_KEY.get(strip(m));
const escA = s => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

/** 이모지 하나 → 아이콘 경로 (없으면 null) */
export function emoSrc(ch) { const s = ch && slugOf(ch); return s ? DIR + s + '.webp' : null; }
const tag = (m, s) => `<img class="emo" src="${DIR}${s}.webp" srcset="${DIR}${s}@2x.webp 2x" alt="${escA(m)}" draggable="false">`;
/** 문자열 안의 이모지를 <img class="emo"> 로 (HTML 문자열용) */
export function emoHTML(str) { return String(str).replace(RE, m => { const s = slugOf(m); return s ? tag(m, s) : m; }); }

function mkImg(m, s) {
  const im = document.createElement('img');
  im.className = 'emo'; im.src = DIR + s + '.webp'; im.srcset = DIR + s + '@2x.webp 2x';
  im.alt = m; im.draggable = false; im.decoding = 'async';
  return im;
}
const SKIP = new Set(['SCRIPT', 'STYLE', 'TEXTAREA', 'INPUT', 'OPTION', 'SELECT', 'TITLE', 'NOSCRIPT', 'CANVAS', 'svg', 'SVG']);
function skipNode(t) {
  for (let p = t.parentNode; p && p.nodeType === 1; p = p.parentNode) {
    if (SKIP.has(p.nodeName) || p.isContentEditable || p.hasAttribute('data-noemo')) return true;
  }
  return false;
}
function convertText(t) {
  const v = t.nodeValue;
  if (!v || !HAS.test(v) || !t.parentNode || skipNode(t)) return;
  RE.lastIndex = 0;
  const frag = document.createDocumentFragment();
  let last = 0, m, only = true;
  while ((m = RE.exec(v))) {
    const s = slugOf(m[0]); if (!s) continue;
    if (m.index > last) { frag.appendChild(document.createTextNode(v.slice(last, m.index))); if (v.slice(last, m.index).trim()) only = false; }
    frag.appendChild(mkImg(m[0], s)); last = m.index + m[0].length;
  }
  if (last < v.length) { frag.appendChild(document.createTextNode(v.slice(last))); if (v.slice(last).trim()) only = false; }
  const par = t.parentNode;
  // 이모지만 있는 버튼은 읽을 수 있는 이름을 남겨 둔다
  if (only && par.nodeName === 'BUTTON' && !par.hasAttribute('aria-label') && !par.hasAttribute('title') && par.childNodes.length === 1) par.setAttribute('aria-label', v.trim());
  par.replaceChild(frag, t);
}
function scan(node) {
  if (node.nodeType === 3) { convertText(node); return; }
  if (node.nodeType !== 1 || SKIP.has(node.nodeName)) return;
  if (!HAS.test(node.textContent || '')) return;          // 빠른 거르기
  const w = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
  const list = []; let n;
  while ((n = w.nextNode())) if (HAS.test(n.nodeValue)) list.push(n);
  list.forEach(convertText);
}
let observer = null;
/** DOM 의 이모지를 자동으로 일러스트로 바꾼다 (추가·변경된 노드만 처리) */
export function installEmojiObserver(root = document.body) {
  if (observer) return observer;
  scan(root);
  let queue = new Set(), scheduled = false;
  const flush = () => { scheduled = false; const q = queue; queue = new Set(); q.forEach(n => n.isConnected && scan(n)); };
  observer = new MutationObserver(muts => {
    for (const mu of muts) {
      if (mu.type === 'characterData') queue.add(mu.target);
      else mu.addedNodes.forEach(n => { if (n.nodeType === 3 || (n.nodeType === 1 && n.className !== 'emo')) queue.add(n); });
    }
    if (queue.size && !scheduled) { scheduled = true; queueMicrotask(flush); }
  });
  observer.observe(root, { childList: true, subtree: true, characterData: true });
  return observer;
}

const imgCache = new Map();
/** 캔버스에 그릴 아이콘 이미지 (Promise<HTMLImageElement>, 없으면 null) */
export function emoImage(ch, hi = true) {
  const s = ch && slugOf(ch); if (!s) return Promise.resolve(null);
  const src = DIR + s + (hi ? '@2x' : '') + '.webp';
  if (!imgCache.has(src)) imgCache.set(src, new Promise(res => { const im = new Image(); im.decoding = 'async'; im.onload = () => res(im); im.onerror = () => res(null); im.src = src; }));
  return imgCache.get(src);
}
/** 자주 쓰는 아이콘 미리 불러 두기 */
export function preloadEmo(list = Object.keys(EMO)) { list.forEach(e => emoImage(e, false)); }
