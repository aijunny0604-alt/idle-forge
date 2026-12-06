/* 개발 메모장 — 게임하다가 떠오른 의견·버그를 바로 적어 개발 피드백 허브(C:\ai\dev_hub\feedback.json)로 보낸다.
   Claude 가 다음 작업 때 feedback.json 을 읽고 상태·답변을 채운다.
   보내는 길 (앞에서부터 되는 것):
   1) 데스크톱 exe: window.hhDev (preload) → 파일에 바로 기록 (허브 서버 필요 없음, 화면 캡처도 HUD 포함)
   2) 웹: 허브 서버 http://127.0.0.1:8960/api/feedback 로 전송
   3) 둘 다 안 되면 이 브라우저에 보관했다가 다음에 열 때 자동 재전송
   열기: 왼쪽 아래 📝 버튼 또는 F8.  ※ 스팀 출시판에서는 숨김(HIDE 조건) */
const HUB = 'http://127.0.0.1:8960';
const QKEY = 'hh_devnote_queue';
const HIDE = /[?&]nodev\b/.test(location.search);
const KINDS = ['🐞 버그', '💬 의견', '💡 아이디어', '🎨 그래픽', '⚖️ 밸런스'];

const css = `
#dnBtn{position:fixed;left:12px;bottom:12px;z-index:9000;width:40px;height:40px;border-radius:50%;border:2px solid #f3dcb4;background:rgba(58,38,26,.82);color:#fff;font-size:19px;cursor:pointer;box-shadow:0 3px 10px rgba(0,0,0,.3);opacity:.9;transition:opacity .2s,transform .2s}
#dnBtn:hover{opacity:1;transform:scale(1.08)}
#dnBtn .q{position:absolute;right:-4px;top:-4px;min-width:16px;height:16px;border-radius:8px;background:#e8664a;color:#fff;font:bold 10px/16px sans-serif;padding:0 3px}
#dnWrap{position:fixed;inset:0;z-index:9001;background:rgba(20,12,8,.45);display:flex;align-items:center;justify-content:center}
#dnBox{width:min(520px,92vw);max-height:88vh;overflow:auto;background:#fff8ec;border:3px solid #e9cfa4;border-radius:18px;padding:16px 18px;color:#4a3426;font:14px/1.5 'Pretendard','Malgun Gothic',sans-serif;box-shadow:0 12px 40px rgba(0,0,0,.35)}
#dnBox h3{margin:0 0 4px;font-size:17px}
#dnBox .sub{font-size:12px;color:#8a6c55;margin-bottom:10px}
#dnBox .kinds{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:8px}
#dnBox .kinds button{border:1.5px solid #e0c49a;background:#fff;border-radius:14px;padding:3px 10px;cursor:pointer;font:inherit;font-size:13px;color:inherit}
#dnBox .kinds button.on{background:#ffd98a;border-color:#e3a93c}
#dnBox textarea{width:100%;box-sizing:border-box;min-height:110px;border:1.5px solid #e0c49a;border-radius:10px;padding:8px;font:inherit;resize:vertical;background:#fff}
#dnBox .row{display:flex;align-items:center;gap:10px;margin:8px 0;flex-wrap:wrap;font-size:13px}
#dnBox select{border:1.5px solid #e0c49a;border-radius:8px;padding:2px 6px;font:inherit;background:#fff}
#dnBox .shot{max-width:100%;border-radius:8px;border:1px solid #e0c49a;margin-top:4px}
#dnBox .btns{display:flex;gap:8px;justify-content:flex-end;margin-top:10px}
#dnBox .btns button{border:0;border-radius:12px;padding:7px 16px;font:inherit;font-weight:700;cursor:pointer}
#dnBox .send{background:#e8913a;color:#fff}
#dnBox .close{background:#eadccb;color:#5a4030}
#dnBox .msg{font-size:12.5px;margin-top:6px;min-height:18px}
#dnBox .list{margin-top:12px;border-top:1px dashed #e0c49a;padding-top:8px;font-size:12.5px}
#dnBox .list .it{padding:5px 0;border-bottom:1px solid #f0e2cc}
#dnBox .st{display:inline-block;border-radius:8px;padding:0 6px;font-size:11px;margin-right:4px;background:#ffe3a8}
#dnBox .st.ok{background:#cdebd3}#dnBox .st.wip{background:#d6e6ff}
#dnBox .rep{background:#eef7f0;border-radius:8px;padding:3px 8px;margin-top:3px}`;

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const queue = () => { try { return JSON.parse(localStorage.getItem(QKEY) || '[]'); } catch { return []; } };
const setQueue = q => { localStorage.setItem(QKEY, JSON.stringify(q)); badge(); };

/** 지금 어디서 뭘 하고 있었는지 (메모에 자동으로 붙는다) */
async function context() {
  let G = null; try { G = await import('./game.js'); } catch {}
  const S = G?.S || {};
  const place = document.body.classList.contains('dg') ? (document.querySelector('.dgRoom b')?.textContent || '필드/던전') : '대장간';
  const clock = document.querySelector('.dgRoom small')?.textContent || '';
  return {
    place, clock, stage: S.stage, lv: S.lv, gold: Math.round(S.gold || 0), rep: Math.round(S.rep || 0),
    app: window.hhDev ? 'exe' : location.host || 'file', size: `${innerWidth}x${innerHeight}`, ua: navigator.userAgent.match(/Chrome\/\d+/)?.[0] || '',
  };
}
const ctxLine = c => `${c.place}${c.clock ? ' · ' + c.clock : ''} · 단계 ${c.stage} · Lv.${c.lv} · 골드 ${c.gold} · ${c.app} ${c.size}`;

/** 게임 화면 캡처 (웹: 3D 캔버스만 — 그린 직후 프레임에서 읽는다) */
function grabCanvas() {
  return new Promise(res => requestAnimationFrame(() => {
    try {
      const cv = [...document.querySelectorAll('canvas')].filter(c => c.offsetParent !== null || c.getClientRects().length).sort((a, b) => b.width * b.height - a.width * a.height)[0];
      if (!cv) return res(null);
      const w = Math.min(960, cv.width), h = Math.round(cv.height * w / cv.width), t = document.createElement('canvas'); t.width = w; t.height = h;
      t.getContext('2d').drawImage(cv, 0, 0, w, h); res(t.toDataURL('image/jpeg', 0.82));
    } catch { res(null); }
  }));
}

async function deliver(d) {
  if (window.hhDev?.addFeedback) { const r = await window.hhDev.addFeedback(d); if (r?.ok) return 'exe'; }
  try {
    const r = await fetch(HUB + '/api/feedback', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(d), signal: AbortSignal.timeout(4000) });
    if (r.ok && (await r.json()).ok) return 'hub';
  } catch {}
  return null;
}
async function flush() {
  const q = queue(); if (!q.length) return 0;
  const left = []; let sent = 0;
  for (const d of q) { if (await deliver(d)) sent++; else left.push(d); }
  setQueue(left); return sent;
}
async function list() {
  try { if (window.hhDev?.listFeedback) return await window.hhDev.listFeedback(); } catch {}
  try { const r = await fetch(HUB + '/api/feedback', { signal: AbortSignal.timeout(3000) }); if (r.ok) return await r.json(); } catch {}
  return null;
}

let btn, open = false;
function badge() { if (!btn) return; const n = queue().length; btn.querySelector('.q')?.remove(); if (n) btn.insertAdjacentHTML('beforeend', `<span class="q" title="아직 허브로 못 보낸 메모">${n}</span>`); }

async function openNote() {
  if (open) return; open = true;
  const shot = window.hhDev?.capture ? await window.hhDev.capture().catch(() => null) : await grabCanvas();   // 창 열기 전 화면
  const c = await context();
  const W = document.createElement('div'); W.id = 'dnWrap';
  W.innerHTML = `<div id="dnBox" role="dialog" aria-label="개발 메모">
    <h3>📝 개발 메모</h3><div class="sub">적어 두면 Claude가 다음 작업 때 읽고 반영해요 · ${esc(ctxLine(c))}</div>
    <div class="kinds">${KINDS.map((k, i) => `<button data-k="${k}" class="${i === 1 ? 'on' : ''}">${k}</button>`).join('')}</div>
    <textarea placeholder="예) 여관 앞에서 캐릭터가 벽에 끼어요 / 밤에 너무 어두워요 / 낚시도 있었으면…"></textarea>
    <div class="row"><label>중요도 <select><option>낮음</option><option selected>보통</option><option>높음</option></select></label>
      ${shot ? `<label><input type="checkbox" class="useShot" checked> 지금 화면 첨부</label>` : ''}</div>
    ${shot ? `<img class="shot" src="${shot}" alt="첨부될 화면">` : ''}
    <div class="msg"></div>
    <div class="btns"><button class="close">닫기</button><button class="send">보내기</button></div>
    <div class="list">불러오는 중…</div></div>`;
  document.body.appendChild(W);
  const $ = s => W.querySelector(s), ta = $('textarea'), msg = $('.msg');
  setTimeout(() => ta.focus(), 30);
  const close = () => { W.remove(); open = false; removeEventListener('keydown', onKey, true); };
  const onKey = e => { e.stopPropagation(); if (e.key === 'Escape') close(); if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) $('.send').click(); };
  addEventListener('keydown', onKey, true);   // 메모 쓰는 동안 게임 단축키(QWER 등) 막기
  W.addEventListener('pointerdown', e => { if (e.target === W) close(); });
  W.addEventListener('click', e => { const k = e.target.closest('[data-k]'); if (k) { W.querySelectorAll('[data-k]').forEach(b => b.classList.toggle('on', b === k)); } });
  $('.close').onclick = close;
  $('.send').onclick = async () => {
    const text = ta.value.trim(); if (!text) { msg.textContent = '내용을 적어 주세요.'; ta.focus(); return; }
    $('.send').disabled = true; msg.textContent = '보내는 중…';
    const d = { item: 'game', itemTitle: '🎮 게임 안 · ' + c.place, kind: W.querySelector('[data-k].on')?.dataset.k || '💬 의견', priority: $('select').value, text, ctx: ctxLine(c), image: shot && $('.useShot')?.checked ? shot : null, at: new Date().toISOString() };
    await flush();
    const via = await deliver(d);
    if (via) { msg.textContent = via === 'exe' ? '✅ 저장했어요 (허브 feedback.json)' : '✅ 허브로 보냈어요'; ta.value = ''; setTimeout(close, 900); }
    else { const q = queue(); q.push(d); setQueue(q); msg.textContent = '📦 허브가 꺼져 있어서 이 기기에 보관했어요 — 다음에 열 때 자동으로 보내요'; setTimeout(close, 1800); }
  };
  // 보낸 메모 + 답변 (열 때마다 못 보낸 메모 먼저 재전송)
  await flush();
  const L = await list(), q = queue();
  const rows = (L || []).filter(f => f.item === 'game').slice(-6).reverse();
  $('.list').innerHTML = (q.length ? `<div class="it">📦 아직 못 보낸 메모 ${q.length}개 (허브 켜지면 자동 전송)</div>` : '') +
    (L == null ? '<div class="it" style="color:#8a6c55">허브에 연결 안 됨 — 보낸 메모 목록은 허브(open_hub.bat)를 켜면 보여요</div>'
      : rows.length ? rows.map(f => `<div class="it"><span class="st ${f.status === '반영 완료' ? 'ok' : f.status === '새 피드백' ? '' : 'wip'}">${esc(f.status)}</span>${esc(f.kind)} ${esc(f.text.slice(0, 80))}${f.reply ? `<div class="rep">🤖 ${esc(f.reply)}</div>` : ''}</div>`).join('')
      : '<div class="it" style="color:#8a6c55">아직 보낸 메모가 없어요</div>');
}

function init() {
  if (HIDE || btn) return;
  const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
  btn = document.createElement('button'); btn.id = 'dnBtn'; btn.title = '개발 메모 (F8)'; btn.textContent = '📝';
  btn.onclick = e => { e.stopPropagation(); openNote(); };
  document.body.appendChild(btn); badge();
  addEventListener('keydown', e => { if (e.key === 'F8') { e.preventDefault(); openNote(); } });
  setTimeout(() => flush().then(badge), 5000);   // 지난번에 못 보낸 메모 재전송
}
if (document.body) init(); else addEventListener('DOMContentLoaded', init);
export { openNote };
