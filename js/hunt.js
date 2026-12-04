/* 직접 사냥: 타이밍 전투 화면 (공격 = 줄어드는 원, 방어 = 적의 공격 타이밍에 막기) */
import * as G from './game.js';
import { SFX, pushScene, popScene } from './audio.js';
import { itemIcon } from './world.js';
import { emoSrc } from './emoji.js';
import { FXUI } from './fx.js';

/* 이펙트 위치 도우미: 요소 중심(px) */
const mid = el => { const b = el.getBoundingClientRect(); return [b.x + b.width / 2, b.y + b.height / 2]; };

const $ = (r, s) => r.querySelector(s);
const EMO = new Map();
/** 이모지를 캔버스 그림으로 (크게 확대·애니메이션해도 안 사라지게) */
function emojiImg(ch) {
  const s = emoSrc(ch); if (s) return s.replace('.webp', '@2x.webp');
  if (EMO.has(ch)) return EMO.get(ch);
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
  g.font = '200px "Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(ch, 128, 140);
  const u = c.toDataURL(); EMO.set(ch, u); return u;
}
const sleep = ms => new Promise(r => setTimeout(r, ms));
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

/** 한 번의 입력 대기 (Space / 클릭). 제한 시간이 지나면 null */
function waitPress(box, timeoutMs) {
  return new Promise(res => {
    let done = false;
    const fin = v => { if (done) return; done = true; removeEventListener('keydown', key); box.removeEventListener('pointerdown', ptr); clearTimeout(to); res(v); };
    const key = e => { if (e.code === 'Space' || e.code === 'Enter') { e.preventDefault(); fin(performance.now()); } };
    const ptr = e => { if (e.target.closest('button')) return; e.preventDefault(); fin(performance.now()); };
    addEventListener('keydown', key); box.addEventListener('pointerdown', ptr);
    const to = setTimeout(() => fin(null), timeoutMs);
  });
}
function pop(box, text, cls, x = 50, y = 40) {
  const e = document.createElement('div'); e.className = 'hpop ' + cls; e.textContent = text;
  e.style.left = x + '%'; e.style.top = y + '%'; box.appendChild(e);
  setTimeout(() => e.remove(), 1100);
}
function choose(box, html) {
  return new Promise(res => {
    const c = $(box, '.hChoice'); c.innerHTML = `<div class="hCard">${html}</div>`; c.classList.add('on');
    c.onclick = e => { const b = e.target.closest('[data-c]'); if (!b) return; e.stopPropagation(); SFX.click(); c.classList.remove('on'); c.innerHTML = ''; res(b.dataset.c); };
  });
}

export async function huntBattle(h) {
  const st = G.huntStats();
  let hp = st.hp;
  const loot = {}; let kills = 0, boss = false, bossName = '';
  pushScene('battle');
  const box = document.createElement('div'); box.className = 'huntMg';
  box.style.setProperty('--b1', h.bg[0]); box.style.setProperty('--b2', h.bg[1]);
  box.innerHTML = `
    <div class="hTop"><b>${h.icon} ${esc(h.name)}</b><span class="waves">${h.foes.map((f, i) => `<i data-w="${i}">${f.boss ? '👑' : '●'}</i>`).join('')}</span></div>
    <div class="hFoe"><div class="fName"></div><div class="fBar"><i></i></div><img class="fIco" alt=""><div class="hring"><div class="htgt"></div><div class="hshr"></div></div><div class="wind"><div class="wz"></div><i></i><span>막기!</span></div></div>
    <div class="hMe">${st.w ? `<img src="${itemIcon(st.w, 64)}">` : '<span class="fist">🔨</span>'}<div><b>리네</b> <small>⚔️ ${Math.round(st.atk)} · 🛡️ ${st.def}</small><div class="mBar"><i></i></div><small class="mHp"></small></div></div>
    <div class="hHint">⚔️ 원이 겹칠 때 <kbd>Space</kbd> / 클릭 &nbsp;·&nbsp; 🛡️ 적이 덤빌 때 초록 칸에서 막기</div>
    <div class="hLoot"></div>
    <div class="hChoice"></div>`;
  document.body.appendChild(box);
  const fIco = $(box, '.fIco'), fBar = $(box, '.fBar i'), mBar = $(box, '.mBar i'), mHp = $(box, '.mHp'), ring = $(box, '.hring'), shr = $(box, '.hshr'), wind = $(box, '.wind'), windI = $(box, '.wind i');
  const setMe = () => { mBar.style.width = Math.max(0, hp / st.hp * 100) + '%'; mHp.textContent = `HP ${Math.max(0, Math.ceil(hp))} / ${st.hp}`; box.classList.toggle('low', hp < st.hp * 0.3); };
  const addLoot = got => {
    for (const [k, n] of Object.entries(got)) loot[k] = (loot[k] || 0) + n;
    $(box, '.hLoot').innerHTML = Object.entries(loot).map(([k, n]) => `<span>${G.lootIcon(k)} ${G.lootName(k)} ${G.fmt(n)}</span>`).join('');
  };
  setMe();
  let result = 'won';
  for (let wi = 0; wi < h.foes.length; wi++) {
    const foe = h.foes[wi];
    let fhp = foe.hp;
    box.querySelectorAll('.waves i').forEach((e, i) => e.classList.toggle('on', i === wi));
    $(box, '.fName').innerHTML = `${foe.boss ? '👑 ' : ''}${esc(foe.n)} <small>HP ${G.fmt(foe.hp)} · 공격 ${foe.atk}</small>`;
    fIco.src = emojiImg(foe.icon); fIco.className = 'fIco enter' + (foe.boss ? ' boss' : '');
    fBar.style.width = '100%';
    SFX.whoosh(); await sleep(650);
    while (fhp > 0 && hp > 0) {
      // --- 내 공격: 줄어드는 원 ---
      ring.classList.add('on'); const T = 950, t0 = performance.now();
      let raf; const anim = () => { const k = 1 - (performance.now() - t0) / T; shr.style.transform = `translate(-50%,-50%) scale(${Math.max(0, k) * 2.6})`; if (k > 0) raf = requestAnimationFrame(anim); };
      raf = requestAnimationFrame(anim);
      const at = await waitPress(box, T + 80);
      cancelAnimationFrame(raf); ring.classList.remove('on');
      const k = at == null ? -1 : 1 - (at - t0) / T, d = Math.abs(k * 2.6 - 1);      // 과녁 크기 = 1
      const mult = at == null ? 0 : d < 0.12 ? 1.7 : d < 0.32 ? 1 : 0.35;
      if (mult) {
        const dmg = Math.max(1, Math.round(st.atk * mult * G.rnd(0.9, 1.1)));
        fhp -= dmg; fBar.style.width = Math.max(0, fhp / foe.hp * 100) + '%';
        fIco.classList.remove('hit'); void fIco.offsetWidth; fIco.classList.add('hit');
        { const [fx, fy] = mid(fIco); FXUI.slash(fx, fy, mult > 1 ? '#ffe27a' : '#ffffff', mult > 1 ? 1.4 : 1.0); if (mult > 1) { FXUI.impact(fx, fy, 1.3, '#ffd166'); FXUI.flash('#fff4d0', 0.3, 0.25); } else FXUI.hit(fx, fy, '#ffb08a', 8); }
        box.classList.remove('slash'); void box.offsetWidth; box.classList.add('slash');
        { const [fx, fy] = mid(fIco); FXUI.num(fx + G.rnd(-50, 50), fy - 70, (mult > 1 ? '치명타! ' : '') + dmg.toLocaleString(), mult > 1 ? 'crit' : mult < 1 ? 'miss' : 'dmg'); }   // 데미지 숫자 (css/fx.css)
        SFX.clank(mult > 1 ? 1.2 : 0.8); if (mult > 1) SFX.perfect();
      } else { pop(box, '헛스윙…', 'miss', 50, 34); SFX.miss(); }
      if (fhp <= 0) break;
      await sleep(260);
      // --- 적의 공격: 바가 차오를 때 초록 칸에서 막기 ---
      wind.classList.add('on'); fIco.classList.add('wind');
      const W = foe.wind * 1000, w0 = performance.now();
      let raf2; const anim2 = () => { const q = (performance.now() - w0) / W; windI.style.width = Math.min(100, q * 100) + '%'; if (q < 1) raf2 = requestAnimationFrame(anim2); };
      raf2 = requestAnimationFrame(anim2);
      const bt = await waitPress(box, W + 60);
      cancelAnimationFrame(raf2); wind.classList.remove('on'); fIco.classList.remove('wind');
      const q = bt == null ? 2 : (bt - w0) / W;
      const block = q >= 0.8 && q <= 1.02 ? (q >= 0.9 ? 0.1 : 0.45) : 1;
      const taken = Math.round(G.foeHit(foe, st.def) * block);
      hp -= taken; setMe();
      fIco.classList.remove('lunge'); void fIco.offsetWidth; fIco.classList.add('lunge');
      const me = box.querySelector('.hMe'), [mx, my] = me ? mid(me) : [innerWidth * 0.2, innerHeight * 0.75];
      if (block < 0.2) { pop(box, '완벽한 막기!', 'block', 28, 70); SFX.perfect(); FXUI.shield(mx, my - 40, '#7ac8ff'); FXUI.impact(mx, my - 40, 0.8, '#9ad8ff'); }
      else if (block < 1) { pop(box, `막았다 -${taken}`, 'block', 28, 70); SFX.good(); FXUI.shield(mx, my - 40, '#a8c8e8'); }
      else { pop(box, `-${taken}`, 'hurt', 28, 70); SFX.sad(); box.classList.remove('hurt'); void box.offsetWidth; box.classList.add('hurt'); FXUI.hit(mx, my - 40, '#ff6a5a', 12); FXUI.flash('#ff3a2a', 0.22, 0.3); }
      await sleep(320);
    }
    if (hp <= 0) { result = 'lost'; break; }
    // 처치
    kills++; if (foe.boss) { boss = true; bossName = foe.n; }
    fIco.classList.add('dead'); SFX.fanfare(); { const [fx, fy] = mid(fIco); FXUI.burst(fx, fy, foe.boss ? '#ffd166' : '#ffe8b0', foe.boss ? 70 : 40); FXUI.rockBreak(fx, fy, '#d8cbb4'); }
    const got = G.rollDrops(foe); addLoot(got);
    pop(box, `${foe.n} 처치!`, 'crit', 50, 22);
    for (const [k, n] of Object.entries(got)) pop(box, `+${G.fmt(n)} ${G.lootName(k)}`, 'gain', 50 + G.rnd(-14, 14), 48 + G.rnd(-6, 10));
    await sleep(900);
    if (wi < h.foes.length - 1) {
      const nx = h.foes[wi + 1];
      const c = await choose(box, `<p>다음 상대: <b>${nx.boss ? '👑 ' : ''}${esc(nx.n)}</b> <small>HP ${G.fmt(nx.hp)}</small><br><small>남은 체력 ${Math.ceil(hp)} / ${st.hp}</small></p>
        <div class="btns"><button class="btn primary" data-c="go">계속 간다 ▶</button><button class="btn" data-c="back">전리품 챙겨 돌아가기</button></div>`);
      if (c === 'back') { result = 'retreat'; break; }
    }
  }
  // 패배하면 마지막 적의 전리품은 못 챙기고, 가진 것도 절반만
  if (result === 'lost') {
    for (const k in loot) loot[k] = Math.floor(loot[k] / 2);
    pop(box, '쓰러졌다…', 'hurt', 50, 40); await sleep(900);
  }
  const won = result !== 'lost';
  await choose(box, `<h3>${result === 'won' ? '🏆 사냥 완료!' : result === 'retreat' ? '🎒 무사히 돌아왔다' : '😵 간신히 도망쳤다…'}</h3>
    <p>처치 ${kills}마리${st.w ? ` · ${esc(st.w.name)} 실전 기록 +${kills}` : ''}</p>
    <div class="lootList">${Object.entries(loot).filter(([, n]) => n > 0).map(([k, n]) => `<span>${G.lootIcon(k)} ${G.lootName(k)} <b>${G.fmt(n)}</b></span>`).join('') || '<small>건진 게 없다</small>'}</div>
    <div class="btns"><button class="btn primary" data-c="ok">대장간으로</button></div>`);
  box.classList.add('end'); setTimeout(() => box.remove(), 400); popScene('battle');
  return { won, kills, loot, boss, bossName };
}
