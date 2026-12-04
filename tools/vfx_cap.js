/* 개발용 이펙트 캡처 도우미 (게임 코드에서 쓰지 않음)
   콘솔/Playwright: const C = await import('/tools/vfx_cap.js'); await C.shot('anvil', () => FX.impact(...), [30,90,...]) */
const W = () => window.__forge.W;
export const CAMS = {
  anvil: [[-0.9, 3.0, 3.6], [-1.5, 0.95, -0.9]],
  furnace: [[-1.6, 3.4, 4.2], [-3.2, 0.9, -1.8]],
  barrel: [[-4.7, 2.6, 3.4], [-3.1, 0.95, 0.3]],
  reveal: [[-1.6, 2.4, 3.4], [-1.95, 1.45, -0.8]],
  shop: [[1.2, 4.6, 7.8], [3.6, 1.0, 0.6]],
  home: [[0.3, 6.0, 9.8], [0.4, 0.9, -0.6]],
};
export const sleep = ms => new Promise(r => setTimeout(r, ms));
export async function cam(name) {
  const w = W(), [p, l] = CAMS[name];
  w.cam.tPos.set(...p); w.cam.tLook.set(...l); w.cam.pos.copy(w.cam.tPos); w.cam.look.copy(w.cam.tLook);
  await sleep(500);
}
/** 3D 캔버스 프레임 캡처 (렌더 직후 같은 태스크에서 읽음) */
export async function frames(setup, times, width = 640) {
  const w = W(), out = [], orig = w.composer.render.bind(w.composer); let want = null;
  w.composer.render = (...a) => {
    orig(...a);
    if (!want) return;
    const src = w.renderer.domElement, c = document.createElement('canvas'), s = width / src.width;
    c.width = width; c.height = Math.round(src.height * s); c.getContext('2d').drawImage(src, 0, 0, c.width, c.height);
    out.push(c.toDataURL('image/jpeg', 0.85)); const r = want; want = null; r();
  };
  const t0 = performance.now(); await setup();
  for (const t of times) { const d = t - (performance.now() - t0); if (d > 0) await sleep(d); await new Promise(r => (want = r)); }
  w.composer.render = orig;
  return out;
}
export async function shot(camName, setup, times) { await cam(camName); return frames(setup, times); }
/** 실제 렌더 비용 측정: n프레임 평균 ms, 드로우콜·삼각형 */
export async function perf(sec = 3) {
  const w = W(), r = w.renderer; r.info.autoReset = false;
  let n = 0, calls = 0, tris = 0; const t0 = performance.now();
  await new Promise(res => { const f = () => { calls += r.info.render.calls; tris += r.info.render.triangles; r.info.reset(); n++; if (performance.now() - t0 < sec * 1000) requestAnimationFrame(f); else res(); }; requestAnimationFrame(f); });
  r.info.autoReset = true;
  const ms = (performance.now() - t0) / n;
  return { fps: +(1000 / ms).toFixed(1), frameMs: +ms.toFixed(2), calls: Math.round(calls / n), tris: Math.round(tris / n), particles: window.__fx.alive(), pr: w.post.pr, tier: window.__fx.QUALITY.tier };
}
