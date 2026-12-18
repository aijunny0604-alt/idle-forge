/* RPG 스타일 아이템 상태 카드 · 캐릭터 시트 · 레벨 업 팝업
   - 숫자는 전부 실제 계산식에서 가져온다: 전투 = js/dungeon/loadout.js buildLoadout, 단조 = game.js gradeProbs·ui.js 판정 폭
   - 레벨 = S.lv (리네의 숙련 레벨, 던전 로드아웃·단조 등급 운·판정 폭이 모두 이 값을 쓴다)
   스타일: css/cozy.css 「아이템 카드」「캐릭터 시트」 */
import * as G from './game.js';
import { S, fmt, BP, MT, GM, GRADES, KINDS, AWAKEN } from './game.js';
import { EQ_SLOTS, SLOT_NAME, SLOT_ICON, slotOfBp, GEM_FX } from './data.js';
import { itemIcon } from './world.js';
import { buildLoadout, compare as dgCompare } from './dungeon/loadout.js';
import { setBonuses, SETS } from './equip/sets.js';
import { hammerBonus } from './equip/state.js';
import { setTipHtml } from './equip/wardrobe.js';

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const pct = v => (v * 100).toFixed(v < 0.1 ? 1 : 0) + '%';
const sign = (d, f = x => fmt(Math.round(Math.abs(x)))) => Math.abs(d) < 0.5 ? '' : `<em class="${d > 0 ? 'up' : 'dn'}">${d > 0 ? '▲' : '▼'}${f(d)}</em>`;

/** 지금 입은 장비로 만든 전투 능력치 (던전과 같은 계산) */
export function myLoadout() { const E = G.equipOf(); return { E, L: buildLoadout(E.w, E.a) }; }

/** 아이템 상태 카드 (디아블로/로아 툴팁 스타일) */
export function statCardHtml(it, { compare = true } = {}) {
  const g = GRADES[it.g], bp = BP[it.bp], slot = slotOfBp(it.bp), req = G.reqLv(it), ok = req <= S.lv;
  const big = it.atk ? { k: '공격력', v: it.atk, ic: '⚔️' } : { k: '방어력', v: it.def || 0, ic: '🛡️' };
  // 비교: 같은 칸에 지금 낀 것
  let cmp = '';
  if (compare && slot) {
    const { E, L } = myLoadout(), cur = E[slot];
    if (cur && cur.id === it.id) cmp = `<div class="icCmp same">✔ 지금 장착 중</div>`;
    else if (slot === 'w' && it.atk) { const c = dgCompare(L, 'w', it); cmp = `<div class="icCmp"><small>장착 중 ${cur ? esc(cur.name) : '낡은 망치'} 대비</small><span>공격 ${sign(it.atk - (cur ? cur.atk : 4)) || '<em>=</em>'}</span><span>초당 피해 ${sign(c.dDps) || '<em>=</em>'}</span>${sign(c.dHp) ? `<span>체력 ${sign(c.dHp)}</span>` : ''}</div>`; }
    else if (slot !== 'w') { const d = (it.def || 0) - (cur ? cur.def || 0 : 0), a = (it.atk || 0) - (cur ? cur.atk || 0 : 0); cmp = `<div class="icCmp"><small>${SLOT_NAME[slot]} 칸 ${cur ? esc(cur.name) : '비어 있음'} 대비</small><span>방어 ${sign(d) || '<em>=</em>'}</span>${a ? `<span>공격 ${sign(a)}</span>` : ''}</div>`; }
  }
  const gem = it.gem && it.gem !== 'none' ? GM[it.gem] : null;
  return `<div class="icard g${it.g}" style="--gc:${g.color}">
    <div class="icHead"><div class="icPic"><img src="${itemIcon(it, 320)}" alt=""></div>
      <div class="icTitle"><b class="icName">${esc(it.name)}${it.en ? ` <i>+${it.en}</i>` : ''}${it.engr ? ` <i class="engrI">${esc(it.engr)}</i>` : ''}</b>
        <div class="icType"><span class="icGrade">${g.name}</span> ${KINDS[bp.kind]}${slot && SLOT_NAME[slot] !== KINDS[bp.kind] ? ' · ' + SLOT_NAME[slot] : ''}</div>
        <div class="icReq ${ok ? '' : 'no'}">착용 레벨 ${req}${ok ? '' : ` · 지금 Lv.${S.lv}`}</div></div></div>
    ${big.v ? `<div class="icBig"><span>${big.ic}</span><b>${fmt(big.v)}</b><small>${big.k}</small></div>` : ''}
    <ul class="icBase"><li><span>품질</span><b>${Math.round(it.q * 100)}%</b></li><li><span>금속</span><b>${MT[it.metal].name}</b></li>${it.form ? `<li><span>모양</span><b>${G.formOf(it).name}</b></li>` : ''}
      ${it.atk && it.def ? `<li><span>방어력</span><b>${it.def}</b></li>` : ''}${it.hk ? `<li><span>실전 처치</span><b>${it.hk}</b></li>` : ''}<li><span>시세</span><b>💰 ${fmt(G.marketValue(it))}</b></li></ul>
    ${it.opts.length ? `<ul class="icAff">${it.opts.map(o => `<li>${esc(o)}</li>`).join('')}</ul>` : ''}
    ${gem ? `<div class="icGem"><i class="sw gemsw" style="--a:${gem.c[0]};--b:${gem.c[1]};--c:${gem.c[2]}"></i><b>${gem.name}</b><small>${esc(gem.opt || '')}${GEM_FX?.[it.gem] ? ' · ' + esc(GEM_FX[it.gem]) : ''}</small></div>` : ''}
    ${setTipHtml(it) || ''}
    ${cmp}
    <p class="icFl">${esc(it.flavor)}</p></div>`;
}

/** 캐릭터 시트: 왼쪽 장비 칸, 오른쪽 능력치 (전부 실제 값) */
export function charSheetHtml() {
  const { E, L } = myLoadout(), sb = setBonuses(), hb = hammerBonus();
  const need = G.xpNeed(S.lv), aw = [...AWAKEN].reverse().find(a => a.lv <= S.lv), next = AWAKEN.find(a => a.lv > S.lv);
  const skillW = 1 + Math.min(S.lv, 30) * 0.012;
  const luck = 0.025 * (S.lv - 1) + 0.05 * S.up.anvil + hb.luck;
  const slots = EQ_SLOTS.map(k => { const it = E[k]; return `<button class="csSlot ${it ? 'g' + it.g : 'empty'}" style="--gc:${it ? GRADES[it.g].color : '#e8d8c6'}" data-act="${it ? 'csItem' : 'csWard'}" data-id="${it ? it.id : ''}" title="${SLOT_NAME[k]}">${it ? `<img src="${itemIcon(it, 64)}" alt="">` : `<span>${SLOT_ICON[k]}</span>`}<small>${SLOT_NAME[k]}${it ? '' : ' · 비어 있음'}</small></button>`; }).join('');
  const row = (k, v, hint = '') => `<li><span>${k}</span><b>${v}</b>${hint ? `<small>${hint}</small>` : ''}</li>`;
  return `<div class="cs">
    <div class="csTop"><div class="csPt"><img src="assets/portraits/rine.webp" alt="" onerror="this.replaceWith('👩‍🔧')"></div>
      <div class="csId"><b>리네</b> <span class="csLv">Lv.${S.lv}</span><div class="csTitle">${aw ? '「' + esc(aw.name) + '」' : '떠돌이 대장장이'}</div>
        <div class="csXp"><i style="width:${Math.min(100, S.xp / need * 100)}%"></i><span>${fmt(Math.floor(S.xp))} / ${fmt(need)} XP</span></div>
        <small>경험치: 단조 · 사냥/던전 처치 · 광산 · 고물 뒤지기${next ? ` · 다음 각성 Lv.${next.lv}` : ''}</small></div></div>
    <div class="csBody">
      <div class="csDoll"><div class="csSlots">${slots}</div><button class="btn sm" data-act="equipBest">최고 장비 자동</button><button class="btn sm ghost" data-act="csWard">👗 옷장 · 장비 칸</button></div>
      <div class="csStats">
        <div class="csSec">기본 <small>레벨이 올리는 값</small></div>
        <ul class="csList two">${row('💪 힘', `+${Math.round(S.lv * 3)}%`, '무기 공격력 배율')}${row('❤️ 체력', `+${S.lv * 6}`, '기본 생명력')}${row('🤲 손재주', `×${skillW.toFixed(2)}`, '판정 폭')}${row('🍀 운', `+${pct(luck)}`, '등급 운')}</ul>
        <div class="csSec">전투 <small>던전과 같은 계산 · ${esc(L.cls)}${E.w ? '' : ' · 무기 없음(낡은 망치 기준)'}${E.def ? '' : ' · 방어구 없음'}</small></div>
        <ul class="csList two">${row('⚔️ 공격력', fmt(Math.round(L.atk)))}${row('🛡️ 방어력', fmt(L.def))}${row('❤️ 생명력', fmt(L.hp))}${row('🔷 마나', `${L.mana}`, `+${L.mregen.toFixed(1)}/초`)}
          ${row('🎯 치명타', pct(L.crit))}${row('💥 치명 피해', `×${L.critDmg.toFixed(2)}`)}${row('🌀 공격 속도', `${L.basic.rate.toFixed(2)}`, '/초')}${row('👟 이동 속도', L.move.toFixed(1))}
          ${row('📈 초당 피해', fmt(Math.round(L.dps)))}${row('⏳ 재사용 감소', pct(L.cdr))}${L.leech ? row('🩸 흡혈', pct(L.leech)) : ''}${L.blockC ? row('🛡 막기', pct(L.blockC)) : ''}
          ${row('🔥 속성', L.metalTag ? esc(L.metalTag) : '없음')}${L.gemName ? row('💎 보석 마법', esc(L.gemName)) : ''}</ul>
        <div class="csSec">단조 <small>망치 「${esc(hb.name || '낡은 망치')}」</small></div>
        <ul class="csList two">${row('🔨 판정 폭', `×${(skillW * (hb.win || 1)).toFixed(2)}`)}${row('✨ 품질 보너스', `+${pct(hb.q || 0)}`)}${row('🍀 등급 운', `+${pct(luck)}`)}${row('🔥 각성', aw ? esc(aw.name) : '—')}</ul>
        ${sb.sets.length ? `<div class="csSec">세트 효과</div><ul class="csList">${sb.sets.map(s => `<li style="--sc:${s.col || '#f5c65a'}"><span>${esc(SETS.find(x => x.id === s.id)?.name || s.id)}</span><b>${s.n}/${s.total}${s.full ? ' 완성' : ''}</b><small>${s.tiers.length ? s.tiers.map(k => esc(SETS.find(x => x.id === s.id)?.bonus[k]?.txt || '')).join(' · ') : '아직 발동 안 함'}</small></li>`).join('')}</ul>` : ''}
      </div></div></div>`;
}

/** 레벨 업 축하 팝업 (가운데, 짧게, 탭하면 닫힘) */
export function levelPop(lv) {
  const el = document.createElement('div'); el.className = 'lvPop';
  const aw = AWAKEN.find(a => a.lv === lv);
  el.innerHTML = `<div class="lvIn"><small>LEVEL UP</small><b>Lv.${lv}</b>
    <ul><li>💪 공격 배율 <em>+3%</em></li><li>❤️ 생명력 <em>+6</em></li><li>🍀 등급 운 <em>+2.5%</em></li>${lv <= 30 ? '<li>🤲 판정 폭 <em>+1.2%</em></li>' : ''}</ul>
    ${aw ? `<div class="lvAw">✨ 각성 「${esc(aw.name)}」</div>` : ''}</div>`;
  document.body.appendChild(el);
  const close = () => { if (!el.isConnected) return; el.classList.add('out'); setTimeout(() => el.remove(), 300); };
  el.addEventListener('click', close); setTimeout(close, 2300);
  return el;
}
