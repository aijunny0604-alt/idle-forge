import * as THREE from 'three';
import * as G from './game.js';
import { S, BP, MT, GRADES } from './game.js';
import { W, initWorld, updateWorld, render, camTo, punch, startle, setStageLook, shake, walkTo, swing, cheer, wait, SPOT, spawnCustomerModel, customerLeave, layoutQueue, syncApprentices, apprPop, syncShowcase, showReveal, hideReveal, workpiece, toScreen, pickCustomer, syncRack, takeFromRack, pickRack } from './world.js';
import { FX, FXUI } from './fx.js';
import { initFxWorld, fxTick, revealFx, hideRevealFx } from './fxworld.js';
import { SFX, unlockAudio, setBgm, setSfx, AUDIO, setScene } from './audio.js';
import * as U from './ui.js';
import { marchGame } from './march.js';
import { foldGame } from './fold.js';
import * as CS from './craftstage.js';
import { enhanceOpen } from './enhance.js';
import { spinWheel, isSpinning } from './roulette.js';
import { mineGame } from './mine.js';
import { UI } from './ui.js';
import * as Q from './story.js';
import { introForCustomer } from './intro.js';
import { installEmojiObserver } from './emoji.js';
import { reviewIn } from './reviewlane.js';
import * as EQ from './equip/state.js';
import './equip/wardrobe.js';
import { preloadEnv } from './env.js';
import './devnote.js';   // 📝 개발 메모 (F8) → 개발 피드백 허브
installEmojiObserver(); // 이모지 → 일러스트 아이콘

const params = new URLSearchParams(location.search);
G.setSpeed(Math.max(1, +(params.get('speed') || 1)));
const v3 = (x, y, z) => new THREE.Vector3(x, y, z);

G.load();
await preloadEnv(); // 환경 GLB 키트 (실패해도 진행)
initWorld(document.getElementById('gl'));
initFxWorld();
UI.dispGold = S.gold;
syncShowcase(S.show); syncApprentices(S.up.appr); applyStageDeco();
W.apprentices.forEach(p => p.working = S.work.on);

/* ---------- 게임 이벤트 → 연출 ---------- */
G.on('toast', t => U.toast(t));
G.on('banner', t => { U.banner(t); SFX.fanfare(); });
G.on('uniq', ({ u, first }) => { SFX.reveal(4); U.uniqCard(u, first); });
G.on('bounty', () => { if (UI.panel === 'hunt' && UI.advTab === 'bounty') U.renderPanel(); });
G.on('levelup', lv => { const s = toScreen(W.smith.root.position.clone().setY(2)); U.floatText(s.x, s.y, `Lv.${lv}!`, 'lvup'); });
const GREET = ['안녕하세요~', '실례합니다!', '여기 대장간 맞죠?', '구경 좀 할게요!', '소문 듣고 왔어요!'];
G.on('custIn', c => {
  spawnCustomerModel(c); SFX.bell(); introForCustomer(c); // 단골·특별 손님 첫 방문 컷인
  const R = c.reg ? G.REG[c.reg] : null;
  const has = S.inv.some(it => G.custMatches(c, it));
  setTimeout(() => {
    if (!S.customers.includes(c)) return;
    SFX.pop();
    const od = c.order && (S.orders || []).find(o => o.id === c.order);
    if (od) {   // 주문서를 남기러 왔거나(사연) 찾으러 왔거나 — 일반 '찾는 물건' 알림 대신
      const fresh = Date.now() - od.born < 8000;
      U.say(c.id, fresh ? od.story : '주문한 거, 혹시 다 됐어요?', 5200);
      if (!fresh) { const ready = [...S.inv, ...S.show].some(it => G.orderFits(od, it)); U.toast(`📜 <b>${c.name}</b> 손님이 주문품을 찾으러 왔어요<br><small>${ready ? '✅ 손님 카드를 눌러 건네 주세요' : '아직이어도 괜찮아요 — 천천히 해도 된대요'}</small>`); }
      return;
    }
    U.say(c.id, c.quest ? '부탁드릴 게 있어서 왔어요…!' : c.repair ? '이거 수리 좀 해 줄 수 있어요?' : R ? R.lines[G.regOf(R.id).heart].replace(/"/g, '').slice(0, 28) : `${G.pick(GREET)} ${U.wantText(c)} 있어요?`, 4200);
    if (!c.quest) U.toast(`🔔 <b>${c.name}</b> 손님이 왔어요 — ${G.josa(U.wantText(c), '을', '를')} 찾아요<br><small>${has ? '✅ 창고에 맞는 물건이 있어요! 말풍선을 눌러 흥정하세요' : '📦 맞는 물건이 없어요. 🔨 제작에서 만들면 기다려 줘요'}</small>`);
  }, 2600);
});
G.on('questIn', q => { U.banner(`⭐ 특별 손님 — ${q.who}`); SFX.fanfare(); });
G.on('review', r => {
  reviewIn(r);   // 후기 레인 (js/reviewlane.js): 가장자리 한 줄 · 콤보 · 요약 — 화면 가운데를 가리지 않는다
  if (r.stars <= 2) SFX.sad();
  if (UI.panel === 'rev') U.renderPanel();
});
G.on('custLeave', ({ c }) => { U.say(c.id, '오늘은 그냥 갈게요…', 2000); setTimeout(() => customerLeave(c.id, false), 900); U.toast(`😞 ${G.jo(c.name, '이')} 원하던 ${G.josa(U.wantText(c), '을', '를')} 못 찾고 떠났어요`); });
// 도제 작업 알림: 반짝임은 0.6초에 한 번, '좋은 물건 만들었어요' 알림은 4초 동안 모아 한 줄로
let apprPopAt = 0, apprGood = [], apprGoodT = 0;
const apprSpark = it => { const t = performance.now(); if (t - apprPopAt > 600 || it.g >= 3) { apprPopAt = t; apprPop(it); } };
G.on('apprMade', it => {
  apprSpark(it);
  if (it.g < 2) return;
  apprGood.push(it);
  if (!apprGoodT) apprGoodT = setTimeout(() => {
    const list = apprGood.splice(0), best = list.reduce((a, b) => b.g > a.g ? b : a, list[0]); apprGoodT = 0;
    U.toast(`🧑‍🏭 도제가 ${tagName(best)}${list.length > 1 ? ` 외 ${list.length - 1}점` : ''}${((t) => G.jo(t, '을').slice(t.length))(list.length > 1 ? '점' : best.name)} 만들었어요!`);
  }, 4000);
});
G.on('apprSold', ({ it, p }) => { apprSpark(it); });
G.on('codex', it => { const s = toScreen(v3(-1.5, 2.2, -0.7)); });
G.on('news', n => { U.banner(`📰 ${n.text}`); });
G.on('scav_old', got => {
  const parts = [`고철 ${got.scrap}`]; if (got.iron) parts.push(`철 ${got.iron}`); if (got.ruby) parts.push('💎 루비!');
  U.toast(`🧺 고물 더미에서 ${G.jo(parts.join(', '), '을')} 찾았어요`); SFX.pop();
  const r = document.getElementById('scavBtn').getBoundingClientRect(); U.floatText(r.x + r.width / 2, r.y, `+${got.scrap} 고철`, 'gain');
  if (UI.panel) U.renderPanel();
});
G.on('money', ({ price, how, combo = 0, bonus = 0 }) => {
  // 도제 자동 판매(wholesale)는 조용하게: 숫자는 모아서 하나로, 3D 동전·흔들림·번쩍임 없음 (피드백 mxbo5mva)
  if (how === 'wholesale') { const s = toScreen(v3(-1.5, 1.2, -0.7)); U.moneyFx(s.x, s.y, price, G.moneyTier(price + bonus), combo, bonus, true); return; }
  const from = how === 'customer' ? toScreen(v3(3.7, 1.3, 0.55)) : how === 'auction' ? (() => { const r = document.getElementById('auctionBox').getBoundingClientRect(); return { x: r.x + 40, y: r.y + 30 }; })() : toScreen(v3(-1.5, 1.2, -0.7));
  const tier = G.moneyTier(price + bonus);
  U.moneyFx(from.x, from.y, price, tier, combo, bonus);
  if (how === 'customer') FX.coins(v3(3.7, 1.25, 0.55), 12 + tier * 14);
  if (tier >= 2) { shake(0.14); FX.burst(v3(3.7, 1.4, 0.55), '#ffd166', 50); FX.flash('#ffe9a0', 0.3, 0.4); }
  if (tier >= 1) FXUI.sparkle(from.x, from.y - 30, '#ffd166', 6 + tier * 6, 0.3 + tier * 0.1);
  if (tier >= 2) FXUI.burst(from.x, from.y - 30, '#ffd166', 50);
});
G.on('record', ({ price }) => U.banner(`🏆 최고가 갱신! ${G.fmt(price)}골드 — ${G.feel(price)}`));
G.on('bid', A => { SFX.pop(); const r = document.getElementById('auctionBox').getBoundingClientRect(); U.floatText(r.x + r.width - 40, r.y + 20, `↑ ${G.fmt(A.price)}`, 'money'); });
G.on('auctionEnd', ({ A, price }) => { U.banner(`🔨 낙찰! ${A.it.name} — ${G.fmt(price)}골드`); SFX.fanfare(); });
const lotRefresh = () => { if (UI.panel === 'market' && UI.mktTab === 'lot') { const w = document.querySelector('#panel .lotWrap'); if (w) { w.innerHTML = U.lotCardHtml(); w.firstElementChild.classList.add('flash'); } } };
G.on('lotNew', L => { lotRefresh(); if (UI.panel === 'market') U.renderPanel(); });
G.on('lotBid', () => { SFX.pop(); lotRefresh(); });
G.on('lotOutbid', L => { U.toast(`🔨 재료 경매 — ${G.jo(L.who, '이')} 값을 올렸어요! 건 돈은 돌려받았어요`); SFX.sad(); });
G.on('lotWon', ({ L, save }) => { U.banner(`🔨 낙찰! ${G.lootName(L.k)} ${G.fmt(L.n)}개${save > 0 ? ` — 시세보다 ${G.fmt(save)} 싸게` : ''}`); SFX.fanfare(); lotRefresh(); });
G.on('lotEnd', () => lotRefresh());
G.on('shopNew', () => { if (UI.panel === 'market') U.renderPanel(); });
G.on('peddler', () => { U.toast('🎒 떠돌이 행상이 왔어요! 🛒 시장 → 잡화점'); });
G.on('pedLeave', () => { if (UI.panel === 'market') U.renderPanel(); });
G.on('stage', st => { if (st === 1) return moveIn();
  applyStageDeco(); U.banner(`🏆 ${G.STAGES[st].name} — ${G.STAGES[st].desc}`); SFX.fanfare(); cheer(W.smith, 1.5); FX.burst(W.smith.root.position.clone().add(v3(0, 1.8, 0)), '#ffd166', 60); if (UI.panel) U.renderPanel(); });
G.on('ending', () => setTimeout(() => U.modal(`<div class="introArt">👑</div><h2>대륙의 대장장이</h2><p>쓰레기 더미에서 주운 망치 한 자루로 시작해<br>대륙의 쇠가 모두 리네의 손을 거치게 되었습니다.</p><p class="fl">이야기는 끝났지만 화로는 꺼지지 않습니다. 신화 등급 왕관에 도전해 보세요.</p><div class="acts"><button class="btn primary" data-act="close">계속 두드린다</button></div>`, '#ffb020'), 2500));
G.on('upgrade', k => { if (k === 'appr') { syncApprentices(S.up.appr); W.apprentices.forEach(p => p.working = S.work.on); } });
G.on('showcase', () => syncShowcase(S.show));
G.on('heart', ev => {
  U.heartCard(ev); SFX.fanfare();
  for (const c of S.customers) if (c.reg === ev.R.id) { const p = W.customers.get(c.id); if (p) FX.hearts(p.root.position.clone().add(v3(0, 1.8, 0)), 10); }
  if (UI.panel) U.renderPanel();
});
/* 단골 주문서 (P3): 도착은 알림 한 줄 + 퀘스트 카드 줄 + 선반에 주문용 반제품. 완료는 호감 카드처럼 소식 카드로 */
G.on('orderIn', ({ o, R }) => {
  syncRack(); SFX.pop();
  U.toast(`📜 <b>${R.name}</b>${G.jo(R.name, '이').slice(R.name.length)} 주문서를 남겼어요 — ${G.ordName(o)}<br><small>${o.blank ? '🧰 맡긴 재료로 도제가 주문용 반제품을 선반에 올려 뒀어요' : '🔨 제작 창 맨 위 주문 줄에서 바로 맞춰 만들 수 있어요'}</small>`);
  document.querySelector('#dock [data-id=craft]')?.classList.add('nb');
  if (UI.panel === 'craft') U.renderPanel();
});
G.on('orderDone', res => {
  U.orderCard(res); SFX.fanfare(); cheer(W.smith, 1.0);
  const p = W.customers.get(res.c.id); if (p) FX.hearts(p.root.position.clone().add(v3(0, 1.8, 0)), 8 + res.sc.stars * 2);
  customerLeave(res.c.id, true, res.it);
  if (UI.panel) U.renderPanel();
});
G.on('orderLate', ({ o, R }) => { syncRack(); U.toast(`📜 ${R.name}의 주문 기한이 지났어요<br><small>"${G.ordTalk(o.reg).late}"</small>`); if (UI.panel === 'craft') U.renderPanel(); });
G.on('legend', x => { U.legendCard(x); SFX.fanfare(); if (UI.panel === 'rev') U.renderPanel(); });
G.on('mastered', sel => { U.toast(`⚡ ${MT[sel.metal].name} ${BP[sel.bp].name} — 이제 손에 익었어요`); });
G.on('finMastered', b => { U.banner(`⚡ ${BP[b.bp].name} 마무리 숙련 — 선반 반제품을 숙련 마무리로 넘길 수 있어요`); SFX.fanfare(); });
// 도제가 반제품을 선반에 올렸다: 알림 대신 3D 선반이 채워지고, 결 좋은 것이면 제작 버튼에 작은 놋쇠 점 하나
G.on('apprBlank', ({ b }) => {
  syncRack();
  if (b.rough >= 0.5 || b.g0 >= 2) document.querySelector('#dock [data-id=craft]')?.classList.add('nb');
  if (UI.panel === 'craft' && UI.craftTab === 'rack') U.renderPanel();
});
/* 노숙 → 골목 대장간 이사 연출 */
async function moveIn() {
  const f = document.createElement('div'); f.id = 'fade'; f.innerHTML = '<div><b>며칠 뒤…</b><small>모은 돈으로 골목 끝 빈 대장간을 빌렸다.</small></div>'; document.body.appendChild(f);
  SFX.whoosh(); await wait(1.3);
  applyStageDeco(); camTo('home');
  await wait(1.6); f.classList.add('out'); setTimeout(() => f.remove(), 900);
  U.banner(`🏠 ${G.STAGES[1].name} — ${G.STAGES[1].desc}`); SFX.fanfare(); cheer(W.smith, 1.5);
  FX.levelUp(W.smith.root.position.clone());
  if (UI.panel) U.renderPanel();
}
const tagName = it => `<b style="color:${GRADES[it.g].color}">[${GRADES[it.g].name}] ${it.name}</b>`;
W.onPanel = open => { if (!UI.busy) camTo(open && innerWidth > 760 ? 'homeP' : 'home'); };
function applyStageDeco() { for (const d of W.room.deco) d.obj.visible = S.stage >= d.stage; setStageLook(S.stage); setScene(S.stage === 0 ? 'alley' : 'shop'); syncRack(S.rack); }

/* ---------- 단조 연출 ---------- */
async function forge() {
  if (UI.busy || W.town || W.mg) return;   // 마을·던전 중엔 공방 연출(대장장이 걷기·카메라)을 돌리지 않는다
  const job = G.startForge(S.sel); if (!job) return;
  UI.busy = true; U.closePanel(); document.body.classList.add('busy');
  const bp = BP[job.sel.bp], ham = EQ.hammerBonus(), diff = bp.diff * ham.win, smith = W.smith;   // 장착 망치: 판정 구간·품질 (js/equip)
  // 단조 무대(js/craftstage): 집중 모드 + 화덕 속 막대(열 색이 온도계 바늘을 따라감)
  CS.begin(job.sel);
  try {
  // 1. 가열
  camTo('furnaceF'); SFX.whoosh();
  await walkTo(smith, SPOT.furnace.p, SPOT.furnace.r);
  smith.anim.work = true; SFX.fire();
  const heat = await U.heatGame(diff, v3(-3.7, 1.0, -2.1));
  W.fireBoost = 1;
  CS.setHeat(0.6 + 0.4 * heat);   // 잘 달굴수록 흰빛에 가까운 쇠
  { const s = toScreen(v3(-3.4, 1.6, -2.0)); U.judgePop(s.x, s.y, heat); }
  FX.sparks(v3(-3.7, 0.6, -1.9), heat >= 0.95 ? 24 : 10); if (heat >= 0.95) shake(0.03);
  CS.carry(smith); smith.anim.carry = true; smith.anim.work = false;
  // 2. 망치질: 판정은 쇠 위(월드)에서, 누르는 순간 리네가 내려친다
  camTo(CS.strokeCam(0));
  await walkTo(smith, SPOT.anvil.p, SPOT.anvil.r);
  smith.anim.carry = false; CS.place();
  const hits = [];
  await U.craftHowFirst(job.sel.bp);
  for (let k = 0; k < 3; k++) {
    if (k > 0) { camTo(CS.strokeCam(k)); }
    CS.stroke(k); await wait(k > 0 ? 0.7 : 0.35);   // 집게로 쇠를 밀어 이번에 칠 곳을 망치 아래로
    const sc = await U.strokeGame(job.sel.bp, diff, v3(-1.5, 0.95, -0.72), k);
    hits.push(sc);
    await CS.settle();
  }
  CS.strokesDone();
  // 2.5 특별 공정: 접쇠 단련
  let sp = 0;
  if (S.special && S.stage >= 1) {
    await wait(0.2);
    const r = await foldGame(`${G.MT[job.sel.metal].name} ${bp.name}`);
    sp = r.bonus;
    FX.sparks(v3(-1.5, 0.95, -0.72), 30 + Math.round(sp * 80), 1.3); SFX.clank(1.2); shake(0.04);
  }
  // 3. 담금질: 게이지 색 = 쇠 색, 넣는 순간 강철색으로
  CS.carry(smith); smith.anim.carry = true;
  camTo('barrelF');
  await walkTo(smith, SPOT.barrel.p, SPOT.barrel.r);
  const quench = await U.quenchGame(diff, v3(-3.75, 0.9, 0.55));
  { const s = toScreen(v3(-3.6, 1.6, 0.5)); U.judgePop(s.x, s.y, quench); }
  CS.quench(v3(-3.75, 0.75, 0.55));
  FX.splash(v3(-3.75, 0.75, 0.55)); SFX.hiss(); shake(0.02);
  await wait(0.6);
  smith.anim.carry = false; CS.drop();
  // 4. 공개 — 쇼케이스 카드가 바로 뜨고, 리네는 그 뒤에서 모루로 돌아간다(걷는 동안 빈 화면 대기 없앰)
  const q = 0.25 * heat + 0.5 * (hits.reduce((a, b) => a + b, 0) / 3) + 0.25 * quench + ham.q;
  const items = G.finishForge(job, q, false, sp);
  const back = walkTo(smith, SPOT.anvil.p, SPOT.anvil.r);
  camTo('reveal'); let sellTo = null;
  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    if (it.g >= 3) { W.revealG.visible = false; SFX.whoosh(); await wait(0.5); shake(0.06); }
    // 공개는 쇼케이스 카드(받침대 위 3D, js/showcase.js)가 맡는다 — 월드 빛줄기·흰 폭발은 눈부셔서 뺌
    SFX.reveal(it.g); cheer(smith, 0.6 + it.g * 0.3);
    if (it.g >= 4) shake(0.08);
    const r = await U.revealCard(it, i, items.length);
    if (r === 'show') G.toShowcase(it.id); else if (r === 'sell') G.wholesale(it); else if (r?.startsWith?.('cust:')) sellTo = +r.slice(5);
  }
  await back;
  hideReveal(); hideRevealFx(); U.closeModal(); camTo('home');
  smith.anim.faceR = SPOT.home.r;
  CS.end();
  UI.busy = false; document.body.classList.remove('busy');
  G.save();
  if (sellTo != null && S.customers.some(c => c.id === sellTo)) U.haggleOpen(sellTo);   // 만든 물건을 기다리던 손님에게 바로
  else U.openPanel('craft');
  } catch (e) {   // 연출 중 예외가 나도 화면이 집중 모드에 갇히지 않게
    console.error('[forge]', e); CS.end(); smith.anim.carry = false; smith.anim.work = false;
    UI.busy = false; document.body.classList.remove('busy'); camTo('home');
  }
}

/* ---------- 직접 사냥 ---------- */
async function hunt(id) {
  const h = G.HUNTS.find(x => x.id === id);
  if (!h || UI.busy || W.town || W.mg || G.huntCDLeft() > 0 || !G.huntOpen(h)) return;   // 마을 안에서 던전을 하나 더 겹쳐 띄우지 않는다
  UI.busy = true; U.closePanel(); U.closeModal(); document.body.classList.add('busy');
  const smith = W.smith;
  camTo('shop'); SFX.whoosh();
  await walkTo(smith, v3(6.5, 0, 2.6), Math.PI / 2);
  // 기본: 실시간 3D 던전(js/dungeon). ?march 또는 로딩 실패 시 예전 행군 전투로
  let res = null;
  if (!/[?&]march/.test(location.search)) {
    try { res = await (await import('./dungeon/index.js')).runDungeon(h); }
    catch (e) { console.error('[dungeon] 실패 — 행군 전투로 대체', e); document.getElementById('dg')?.remove(); document.body.classList.remove('dg'); W.mg = false; dispatchEvent(new Event('resize')); }
  }
  if (!res) res = await marchGame(h);
  G.applyHunt(h, res);
  smith.root.position.set(6.5, 0, 2.6);
  camTo('home'); await walkTo(smith, SPOT.home.p, SPOT.home.r);
  if (res.won) cheer(smith, 1); else smith.setMood('sad');
  const parts = Object.entries(res.loot).filter(([, n]) => n > 0).map(([k, n]) => `${G.lootIcon(k)} ${G.lootName(k)} ${G.fmt(n)}`);
  if (parts.length) U.toast(`🏹 ${h.name}에서 돌아왔어요<br><small>${parts.join(' · ')}</small>`);
  UI.busy = false; document.body.classList.remove('busy'); G.save();
  U.openPanel('hunt');
}
/* ---------- 광산 ---------- */
async function mine(id) {
  const v = G.VEINS.find(x => x.id === id);
  if (!v || UI.busy || W.town || W.mg || G.mineCDLeft() > 0 || !G.mineOpen(v)) return;
  UI.busy = true; U.closePanel(); U.closeModal(); document.body.classList.add('busy');
  const smith = W.smith;
  camTo('shop'); SFX.whoosh();
  await walkTo(smith, v3(6.5, 0, 2.6), Math.PI / 2);
  const res = await mineGame(v);
  const best = G.applyMine(v, res);
  smith.root.position.set(6.5, 0, 2.6);
  camTo('home'); await walkTo(smith, SPOT.home.p, SPOT.home.r);
  if (res.rocks >= 6) cheer(smith, 1); else smith.setMood(res.rocks ? 'smile' : 'sad');
  const parts = Object.entries(res.got).map(([k, n]) => `${G.lootIcon(k)} ${G.lootName(k)} ${G.fmt(n)}`);
  U.toast(`⛏️ ${v.name} 깊이 ${res.depth}${best ? ' (최고 기록!)' : ''}<br><small>${parts.join(' · ') || '빈손…'}</small>`);
  UI.busy = false; document.body.classList.remove('busy'); G.save();
  U.openPanel('hunt');
}
/* ---------- 고물 뒤지기 ---------- */
async function scavenge() {
  if (UI.busy || !G.scavReady()) return;
  UI.busy = true; U.closePanel(); U.closeModal(); document.body.classList.add('busy');
  try { await scavengeRun(); } catch (e) { console.error('[scav]', e); }
  finally { UI.busy = false; document.body.classList.remove('busy'); G.save(); }   // 어떤 오류가 나도 조작이 잠기지 않게
}
async function scavengeRun() {
  const smith = W.smith, pile = (W.street ? W.room.alley.junk.position : v3(3.0, 0, -2.15)).clone();
  camTo('junk'); SFX.whoosh();
  await walkTo(smith, SPOT.junk.p, SPOT.junk.r);
  smith.anim.work = true;
  const dig = setInterval(() => { FX.dust(pile.clone().add(v3(Math.random() - .5, 0.3, Math.random() - .5))); }, 160);
  const loot = await U.scavGame(pile);
  clearInterval(dig); smith.anim.work = false;
  const got = G.applyScav(loot);
  const names = Object.entries(got).map(([k, n]) => `${k === 'gold' ? '💰' : k in S.gems ? '💎 ' + G.lootName(k) : G.lootName(k)} ${n}`);
  U.toast(names.length ? `🧺 고물 더미에서 <b>${names.join(', ')}</b>${G.jo(names.join(', '), '을').slice(names.join(', ').length)} 건졌어요!` : '🧺 이번엔 건진 게 없어요…');
  if (loot.length >= 6) cheer(smith, 0.8); else smith.setMood(loot.length ? 'smile' : 'sad');
  camTo('home'); await walkTo(W.smith, SPOT.home.p, SPOT.home.r);
}
/* ---------- 반제품 마무리 (선반 → 화덕에 잠깐 → 물/기름 담금질 → 공개) ---------- */
// 판정 두 번: 담금질(물/기름 + 타이밍, P1) → 뜨임 색(P2, 모루 위 근접 샷). 직접 단조에는 뜨임이 없다(첫 제작·초반 흐름 그대로)
async function finishFlow(id) {
  if (UI.busy || W.town || W.mg) return;
  const b = S.rack.find(x => x.id === id); if (!b) return;
  UI.busy = true; U.closePanel(); document.body.classList.add('busy');
  const smith = W.smith, ham = EQ.hammerBonus(), diff = BP[b.bp].diff * ham.win;
  const sel = { bp: b.bp, metal: b.metal, gem: b.gem, form: b.form };
  try {
    // 1. 선반에서 꺼내 화덕에 다시 달군다 — 판정 없이 짧게(쇠 색이 오르는 걸 보는 박자)
    camTo('furnaceF'); SFX.whoosh();
    takeFromRack(id);
    await walkTo(smith, SPOT.furnace.p, SPOT.furnace.r);
    CS.begin(sel, 3);
    smith.anim.work = true; SFX.fire();
    for (let i = 0; i <= 10; i++) { CS.setHeat(0.3 + i * 0.055); W.fireBoost = 1 + Math.sin(i / 10 * Math.PI) * 0.35; await wait(0.11); }
    W.fireBoost = 1;
    CS.carry(smith); smith.anim.carry = true; smith.anim.work = false;
    // 2. 담금질: 물이냐 기름이냐 고르고, 색이 맞을 때 넣기
    camTo('barrelF');
    await walkTo(smith, SPOT.barrel.p, SPOT.barrel.r);
    const r = await U.finishQuenchGame(diff, v3(-3.75, 0.9, 0.55));
    { const s = toScreen(v3(-3.6, 1.6, 0.5)); U.judgePop(s.x, s.y, r.proc === 'oil' ? Math.min(0.8, r.score) : r.score); }
    CS.quench(v3(-3.75, 0.75, 0.55));
    FX.splash(v3(-3.75, 0.75, 0.55)); SFX.hiss(); shake(r.proc === 'water' ? 0.03 : 0.015);
    await wait(0.6);
    // 3. 뜨임 색: 건진 쇠를 따뜻한 모루에 눕히고, 산화막 색 띠가 알맞은 색에 오면 손 떼기
    CS.carry(smith);
    camTo('anvil');
    await walkTo(smith, SPOT.anvil.p, SPOT.anvil.r);
    smith.anim.carry = false; CS.temperBegin();
    await wait(0.7);
    const ord = G.orderForBlank(b);   // 단골 주문서가 정한 뜨임 색이 있으면 그 색이 목표
    const tp = await U.temperGame(b.bp, diff, ord?.tx != null ? { x: ord.tx, who: G.REG[ord.reg]?.name || '' } : null);
    CS.temperEnd();
    { const s = toScreen((CS.CS.m?.position || v3(-1.57, 0.9, -0.65)).clone().add(v3(0, 0.08, -0.02))); U.judgePop(s.x, s.y, tp.score); }
    if (tp.soft) SFX.sad?.();
    await wait(0.9);
    CS.drop();
    // 4. 공개 — 단조와 같은 쇼케이스 카드
    const out = G.finishBlank(id, { quench: r, temper: tp });
    if (!out) throw new Error('blank gone');
    const it = out.it;
    if (out.cracked) { U.toast('🩶 물에서 실금이 갔어요 — 잔금 때문에 값이 조금 깎여요'); SFX.sad(); }
    const back = walkTo(smith, SPOT.anvil.p, SPOT.anvil.r);
    camTo('reveal'); let sellTo = null;
    if (it.g >= 3) { W.revealG.visible = false; SFX.whoosh(); await wait(0.5); shake(0.06); }
    SFX.reveal(it.g); cheer(smith, 0.6 + it.g * 0.3);
    const rr = await U.revealCard(it, 0, 1);
    if (rr === 'show') G.toShowcase(it.id); else if (rr === 'sell') G.wholesale(it); else if (rr?.startsWith?.('cust:')) sellTo = +rr.slice(5);
    await back;
    hideReveal(); hideRevealFx(); U.closeModal(); camTo('home');
    smith.anim.faceR = SPOT.home.r;
    CS.end();
    UI.busy = false; document.body.classList.remove('busy');
    syncRack(); G.save();
    if (sellTo != null && S.customers.some(c => c.id === sellTo)) U.haggleOpen(sellTo);
    else { UI.craftTab = S.rack.length ? 'rack' : 'forge'; U.openPanel('craft'); }
  } catch (e) {
    console.error('[finish]', e); CS.end(); smith.anim.carry = false; smith.anim.work = false;
    UI.busy = false; document.body.classList.remove('busy'); camTo('home'); syncRack();
  }
}
/* 숙련 마무리: 손에 익은 도안의 반제품만, 미니게임 없이 기름에 (직접 단조에는 없음) */
function quickFinish(id) {
  const b = S.rack.find(x => x.id === id); if (!b || UI.busy || !G.canQuickFinish(b)) return;
  const out = G.finishBlank(id, { quench: { score: G.quickFinishScore(b), proc: 'oil' } }, true); if (!out) return;
  const s = toScreen(v3(-3.6, 1.5, 0.5)); U.floatText(s.x, s.y, `[${GRADES[out.it.g].name}]`, out.it.g >= 2 ? 'perfect' : 'good');
  FX.steam(v3(-3.75, 0.8, 0.55)); SFX.hiss(); SFX.reveal(Math.min(out.it.g, 2));
  U.toast(`⚡ 숙련 마무리 — ${tagName(out.it)}`);
  syncRack(); G.save(); U.renderPanel();
}
/* ---------- 수리 의뢰 ---------- */
async function doRepair(cid) {
  const c = S.customers.find(x => x.id === cid), e = c && S.ledger.find(x => x.id === c.repair);
  if (!e || UI.busy) return;
  U.closeModal(); UI.busy = true; U.closePanel(); document.body.classList.add('busy');
  const smith = W.smith, at = v3(-1.5, 0.95, -0.72);
  camTo('anvil'); await walkTo(smith, SPOT.anvil.p, SPOT.anvil.r);
  const hot = workpiece(e.it, 'hot'); hot.position.set(-1.45, 0.9, -0.72); hot.rotation.set(-Math.PI / 2, 0, Math.PI / 2); hot.scale.multiplyScalar(0.55); W.scene.add(hot);
  let best = 0;
  for (let k = 0; k < 2; k++) {
    const sc = await U.strokeGame(e.it.bp, BP[e.it.bp].diff, at, k + 1);
    punch(-0.05); await swing(smith); punch(sc >= 0.95 ? 0.12 : 0.07); startle(0.8); best = Math.max(best, sc);
    FX.sparks(at, sc >= 0.95 ? 40 : 20); SFX.clank(1); shake(sc >= 0.95 ? 0.1 : 0.04);
    const s = toScreen(v3(-1.5, 1.6, -0.7)); U.judgePop(s.x, s.y, sc);
  }
  W.scene.remove(hot);
  const r = G.repair(cid, best);
  if (r) { U.toast(`🔧 수리 완료 — ${r.e.it.name} · 💰 +${G.fmt(r.pay)}`); const p = W.customers.get(cid); if (p) { p.setMood('wow'); FX.hearts(p.root.position.clone().add(v3(0, 1.8, 0)), 6); } }
  camTo('home'); smith.anim.faceR = SPOT.home.r;
  UI.busy = false; document.body.classList.remove('busy'); G.save();
  if (S.customers.some(x => x.id === cid)) U.haggleOpen(cid);
}

/* ---------- 입력 ---------- */
document.addEventListener('click', e => {
  const el = e.target.closest('[data-act]'); if (!el || el.disabled) return;
  unlockAudio();
  const a = el.dataset.act, id = el.dataset.id, n = +el.dataset.n;
  const ctx = UI.modalCtx;
  const itemOf = iid => S.inv.find(x => x.id === iid) || S.show.find(x => x.id === iid);
  SFX.click();
  switch (a) {
    case 'dock': U.dockMore(false); UI.panel === id ? U.closePanel() : U.openPanel(id); break;
    case 'dockMore': U.dockMore(); break;
    case 'town': if (!UI.busy) import('./town/index.js').then(m => m.enterTown()); break;   // 마을·들판 (js/town)
    case 'closePanel': U.closePanel(); break;
    case 'selBp': S.sel.bp = id; U.renderPanel(); break;
    case 'questBp': S.sel.bp = id; if (!G.metalUse(S.sel.metal)) S.sel.metal = 'scrap'; U.renderPanel(); break;
    case 'selMetal': S.sel.metal = id; U.renderPanel(); break;
    case 'selGem': S.sel.gem = id; U.renderPanel(); break;
    case 'forge': forge(); break;
    case 'finish': finishFlow(+id); break;
    case 'quickFin': quickFinish(+id); break;
    case 'sellBlank': { const p = G.sellBlank(+id, 'manual'); if (p) { SFX.coin(1); syncRack(); G.save(); U.renderPanel(); } break; }
    case 'rack': if (!UI.busy) { UI.craftTab = 'rack'; U.openPanel('craft'); } break;
    case 'huntGo': hunt(id); break;
    case 'mineGo': mine(id); break;
    case 'enh': { const ctx = UI.modalCtx; if (!ctx || ctx.type !== 'item') break; U.closeModal(); enhanceOpen(ctx.id, it => { U.renderPanel(); if (it) U.itemDetail(it); }); break; }
    case 'selUniq': S.sel.uniq = id || null; SFX.click(); U.renderPanel(); break;
    case 'claimB': { const b = G.claimBounty(+id); if (b) { SFX.coin(5); U.toast(`📜 ${b.name}<br><small>💰 ${G.fmt(b.gold)} · 🎟️ 티켓 +1</small>`); G.save(); U.renderPanel(); } break; }
    case 'openChest': { const r = G.openChest(); if (r) { SFX.fanfare(); U.toast(`🎁 보물상자! 🎟️ +${r.extra.tix} · 💰 ${G.fmt(r.extra.gold)}`); G.save(); U.renderPanel(); } break; }
    case 'special': S.special = !S.special; SFX.click(); U.renderPanel(); break;
    case 'spin': if (!isSpinning() && G.canSpin(id)) { U.renderPanel(); spinWheel(id, r => { U.toast(`🎡 ${r.slot.icon} <b>${r.slot.name}</b>${r.slot.big ? ' — 대박!' : ''}`); if (r.slot.big) U.floatText(innerWidth / 2, innerHeight / 2, r.slot.name + '!', 'perfect'); G.save(); U.renderPanel(); }); } break;
    case 'advTab': UI.advTab = id; U.renderPanel(); break;
    case 'mktTab': UI.mktTab = id; U.renderPanel(); break;
    case 'buyDeal': if (G.buyDeal(+id, n)) { SFX.coin(3); U.renderPanel(); } break;
    case 'buyPed': if (G.buyPed(+id, n)) { SFX.fanfare(); U.toast(`🎒 행상에게서 ${G.josa(G.lootName(S.shop.ped.items[+id].k), "을", "를")} 샀어요! 🔨 제작에서 바로 쓸 수 있어요`); U.renderPanel(); } break;
    case 'bidLot': if (G.bidLot()) { SFX.coin(2); lotRefresh(); } break;
    case 'equip': EQ.equipItem(el.dataset.k, id ? +id : null); U.renderPanel(); break;
    case 'equipBest': EQ.equipBest(); U.renderPanel(); break;
    case 'eqSlot': U.UI.eqSlot = el.dataset.k; U.renderPanel(); break;
    case 'sellLoot': { const p = G.sellLoot(id, n); if (p) { SFX.coin(4); U.renderPanel(); } break; }
    case 'repair': doRepair(ctx.cid); break;
    case 'revTab': UI.revTab = id; U.renderPanel(); break;
    case 'workSet': Object.assign(S.work, { bp: S.sel.bp, metal: S.sel.metal, gem: S.sel.gem }); U.toast('🧑‍🏭 도제들에게 새 작업을 지시했어요'); U.renderPanel(); break;
    case 'workToggle': S.work.on = !S.work.on; W.apprentices.forEach(p => p.working = S.work.on); U.renderPanel(); break;
    case 'workDest': S.work.dest = S.work.dest === 'sell' ? 'inv' : 'sell'; U.renderPanel(); break;
    case 'scav': scavenge(); break;
    case 'advance': G.advance(); break;
    case 'quests': U.openPanel('quest'); break;
    case 'acceptSub': if (Q.acceptSub(id)) { SFX.good(); U.closePanel(); } break;
    case 'dropSub': Q.dropSub(id); U.renderPanel(); break;
    case 'item': { const it = itemOf(+id); if (it) U.itemDetail(it); break; }
    case 'show': if (G.toShowcase(ctx.id)) { U.closeModal(); U.renderPanel(); SFX.pop(); } break;
    case 'unshow': if (G.fromShowcase(ctx.id)) { U.closeModal(); U.renderPanel(); } else U.toast('창고가 가득 찼어요'); break;
    case 'whole': { const it = itemOf(ctx.id); if (it) { G.wholesale(it); U.closeModal(); U.renderPanel(); } break; }
    case 'auction': if (G.startAuction(ctx.id)) { U.closeModal(); U.renderPanel(); U.toast('🔨 경매가 시작됐어요! 입찰을 지켜보세요'); } break;
    case 'sellLow': { const list = S.inv.filter(x => x.g <= 1); let t = 0; for (const it of list) t += G.wholesale(it); if (list.length) U.toast(`📦 ${list.length}점 도매 · 💰 +${G.fmt(t)}`); U.renderPanel(); break; }
    case 'buyMat': if (G.buyMat(id, n)) { SFX.pop(); U.renderPanel(); } break;
    case 'buyGem': if (G.buyGem(id, n)) { SFX.pop(); U.renderPanel(); } break;
    case 'buyBp': if (G.buyBp(id)) { SFX.fanfare(); S.sel.bp = id; U.toast(`📜 새 도안 「${BP[id].name}」! 제작에서 골라 보세요`); U.renderPanel(); } break;
    case 'up': if (G.buyUp(id)) { SFX.pop(); U.renderPanel(); } break;
    case 'branch': if (G.openBranch(id)) U.renderPanel(); break;
    case 'cust': U.haggleOpen(+id); break;
    case 'offer': U.haggleOffer(ctx.cid, +id); break;
    case 'ask': {
      const r = G.haggle(ctx.cid, ctx.itemId, n);
      if (!r) { U.closeModal(); break; }
      if (r.ok) {
        U.closeModal();
        customerLeave(r.c.id, true, r.it);
        if (n >= 1.3) { U.banner(n >= 1.5 ? '💥 배짱 장사 대성공!' : '😎 흥정 성공!'); }
        if (UI.panel === 'inv') U.renderPanel();
      } else if (r.left) {
        U.closeModal(); SFX.sad(); customerLeave(r.c.id, false); U.toast(`😤 ${r.c.name}: "너무 비싸요! 다른 데 갈래요."`);
      } else {
        SFX.sad(); const p = W.customers.get(r.c.id); if (p) { p.setMood('sad'); setTimeout(() => p.setMood('smile'), 1500); }
        U.haggleOffer(ctx.cid, ctx.itemId, r.counter ? `"그 값은 안 돼. 대신 이 정도면 어때?"` : '"음… 그 값엔 좀 어려운데요."', r.counter);
        document.getElementById('card').classList.add('shake'); setTimeout(() => document.getElementById('card').classList.remove('shake'), 400);
      }
      break;
    }
    case 'questGive': {
      const r = G.fulfillQuest(ctx.cid, +id);
      if (r) { U.closeModal(); customerLeave(r.c.id, true, r.it); U.banner(`⭐ 의뢰 완료 — ${r.q.who}`); SFX.fanfare(); cheer(W.smith, 1.2); if (UI.panel) U.renderPanel(); }
      break;
    }
    case 'ordGive': { const r = G.fulfillOrder(ctx.cid, +id); if (r) { U.closeModal(); G.save(); } break; }
    case 'ordView': { if (UI.busy) break; const oid = +id; UI.ordOpen = UI.panel === 'craft' && UI.ordOpen === oid ? null : oid; if (UI.panel !== 'craft') { UI.craftTab = 'forge'; U.openPanel('craft'); } else U.renderPanel(); break; }
    case 'ordFill': { const o = (S.orders || []).find(x => x.id === +id); if (o) { S.sel.bp = o.bp; S.sel.metal = G.metalUse(o.metal) ? o.metal : S.sel.metal; S.sel.form = o.form || S.sel.form; UI.craftTab = 'forge'; U.renderPanel(); } break; }
    case 'dismiss': { const c = S.customers.find(x => x.id === ctx.cid); if (c) { S.customers = S.customers.filter(x => x !== c); customerLeave(c.id, false); } U.closeModal(); break; }
    case 'revealCust': { const res = UI.revealRes; UI.revealRes = null; U.closeModal(); res && res('cust:' + id); break; }
    case 'revealOk': case 'revealShow': case 'revealSell': { const res = UI.revealRes; UI.revealRes = null; U.closeModal(); res && res(a === 'revealShow' ? 'show' : a === 'revealSell' ? 'sell' : 'ok'); break; }
    case 'close': U.closeModal(); break;
    case 'bgm': setBgm(!AUDIO.bgm); U.renderPanel(); break;
    case 'sfx': setSfx(!AUDIO.sfx); U.renderPanel(); break;
    case 'reset': if (document.getElementById('resetTxt')?.value.trim() === '초기화') { G.resetGame(); location.reload(); } break;
    default: U.settingsAct(a, id);
  }
  pressFx(e, el);
});
// 캔버스 클릭으로 손님 고르기
document.getElementById('gl').addEventListener('click', e => {
  if (UI.busy) return;
  const cid = pickCustomer(e.clientX, e.clientY);
  if (cid != null) { unlockAudio(); SFX.click(); U.haggleOpen(cid); }
  else if (pickRack(e.clientX, e.clientY)) { SFX.click(); UI.craftTab = 'rack'; U.openPanel('craft'); }
});
document.getElementById('modal').addEventListener('click', e => { if (e.target.id === 'modal' && UI.modalCtx?.type !== 'reveal') U.closeModal(); });
addEventListener('keydown', e => { if (e.key === 'Escape' && UI.modalCtx?.type !== 'reveal') { U.closeModal(); U.closePanel(); } });
addEventListener('pointerdown', unlockAudio, { once: true });
/* 누른 자리 반짝 */
function pressFx(e, el) {
  if (!e.clientX) return;
  for (let i = 0; i < 6; i++) {
    const s = document.createElement('i'); s.className = 'pstar';
    const a = Math.random() * Math.PI * 2, d = 22 + Math.random() * 22;
    s.style.left = e.clientX + 'px'; s.style.top = e.clientY + 'px';
    s.style.setProperty('--dx', Math.cos(a) * d + 'px'); s.style.setProperty('--dy', Math.sin(a) * d + 'px');
    document.getElementById('fx2d').appendChild(s); setTimeout(() => s.remove(), 500);
  }
}

/* ---------- 루프 ---------- */
let last = performance.now(), simAcc = 0, saveAcc = 0;
const SPEED = Math.max(1, +(params.get('speed') || 1));
// 한 단계가 예외를 던져도 루프는 계속 돈다 — 예전엔 requestAnimationFrame 이 맨 끝이라 예외 한 번에 메인 루프가 영영 멈췄고,
// 마을·던전에서 돌아온 직후라면 캔버스에 '리네가 빠진 마을 마지막 장면'이 그대로 남았다 (피드백 mxbo36ru)
let loopErrAt = 0;
const loopErr = (where, e) => { const t = performance.now(); if (t - loopErrAt > 3000) { loopErrAt = t; console.error('[loop] ' + where, e); } };
function frame(t) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, (t - last) / 1000); last = t;
  try {
    simAcc += dt * SPEED;
    while (simAcc > 0.05) { G.step(0.05); simAcc -= 0.05; }
  } catch (e) { simAcc = 0; loopErr('step', e); }
  G.setHold(UI.busy || W.town || (!!UI.modalCtx && UI.modalCtx.type !== 'item'));
  let wdt = dt; if (W.hitstop > 0) { W.hitstop -= dt; wdt = dt * 0.06; }   // 망치 임팩트 히트스톱(아주 짧게)
  try { updateWorld(wdt); } catch (e) { loopErr('world', e); }
  try { CS.tick(wdt); } catch (e) { loopErr('craft', e); }
  try { fxTick(dt); } catch (e) { loopErr('fx', e); }
  // 게임 상태 ↔ 손님 모델 동기화 (한 명이 실패해도 다른 손님·그리기는 계속)
  for (const c of S.customers) if (!W.customers.has(c.id)) { try { spawnCustomerModel(c); } catch (e) { loopErr('spawn ' + c.id, e); } }
  try { U.hud(dt); } catch (e) { loopErr('hud', e); }
  if (!W.mg) { try { render(); } catch (e) { loopErr('render', e); } }
  saveAcc += dt; if (saveAcc > 5) { saveAcc = 0; G.save(); }
  W.fps = W.fps ? W.fps * 0.95 + (1 / Math.max(dt, 1e-4)) * 0.05 : 60;
}
requestAnimationFrame(frame);
addEventListener('beforeunload', G.save);
document.addEventListener('visibilitychange', () => { if (document.hidden) G.save(); });

/* 시작 화면 */
const fresh = !localStorage.getItem(G.SAVE_KEY);
if (fresh) { G.chron('쓰레기 더미에서 녹슨 망치 한 자루를 주웠다. 리네의 이야기가 시작된다.'); U.intro(); }
else { const r = G.offline(); if (r) U.offlineCard(r); }
setTimeout(() => document.body.classList.add('ready'), 50);
Q.preloadPortraits();
Q.initStory({
  toast: m => U.toast(m),
  onChange: () => { if (UI.panel === 'quest') U.renderPanel(); },
  canTalk: () => document.body.classList.contains('ready') && document.body.dataset.panel !== 'craft' && !document.body.classList.contains('forgeFocus') && !document.body.classList.contains('mgOn') && !UI.busy && !W.mg && document.getElementById('modal').classList.contains('hidden') && !document.querySelector('.howCard,.vn,.enhMg,.runeMg,.uqPop,.scavMg,.mineMg,#fade'),
});
// 마지막에 마을에 있었으면 마을에서 시작 (?town 으로 강제)
if (!fresh && (/[?&]town/.test(location.search) || G.S.town?.at === 'town')) setTimeout(() => import('./town/index.js').then(m => m.enterTown({ map: new URLSearchParams(location.search).get('town') || G.S.town?.map || 'town' })), 300);
window.__forge = { G, S: () => G.S, W, U, Q, forge, finishFlow, quickFinish };
