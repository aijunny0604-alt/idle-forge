/* 길찾기: recast-navigation-js (MIT, vendor/recast-navigation) 의 solo 내비메쉬 + NavMeshQuery.
   라이브러리 의존 코드는 이 파일에만 둔다 (다른 내비 라이브러리로 바꾸기 쉽게).
   recast 초기화가 실패하면 같은 칸 격자 위 A* 로 대신한다. */
import * as THREE from 'three';

let Recast = null, Gen = null;
async function loadRecast() {
  if (Recast) return true;
  try {
    Recast = await import('@recast-navigation/core');
    Gen = await import('../../vendor/recast-navigation/generators.mjs');
    await Recast.init();
    return true;
  } catch (e) { console.warn('[nav] recast unavailable → grid A*', e); Recast = null; return false; }
}

/**
 * @returns {{ path(from:THREE.Vector3,to:THREE.Vector3):THREE.Vector3[], clamp(p:THREE.Vector3):THREE.Vector3, kind:string, dispose():void }}
 */
export async function buildNav(level) {
  if (await loadRecast()) {
    try {
      const { positions, indices } = level.navInput;
      const cs = 0.12;
      const res = Gen.generateSoloNavMesh(positions, indices, {
        cs, ch: 0.1, walkableRadius: Math.ceil(0.35 / cs), walkableHeight: Math.ceil(1.6 / 0.1), walkableClimb: Math.ceil(0.3 / 0.1),
        walkableSlopeAngle: 45, maxEdgeLen: 40, maxSimplificationError: 1.1, minRegionArea: 6, mergeRegionArea: 20, maxVertsPerPoly: 6, detailSampleDist: 6, detailSampleMaxError: 1,
      });
      if (!res.success) throw new Error(res.error || 'navmesh failed');
      const navMesh = res.navMesh, q = new Recast.NavMeshQuery(navMesh);
      const he = { x: 2, y: 2, z: 2 };
      return {
        kind: 'recast',
        path(from, to) {
          const r = q.computePath(from, to, { halfExtents: he });
          return r.success && r.path.length ? r.path.map(p => new THREE.Vector3(p.x, 0, p.z)) : [];
        },
        clamp(p) { const r = q.findClosestPoint(p, { halfExtents: he }); return r.success ? new THREE.Vector3(r.point.x, 0, r.point.z) : p.clone(); },
        dispose() { try { q.destroy(); navMesh.destroy(); } catch (e) {} },
      };
    } catch (e) { console.warn('[nav] navmesh build failed → grid A*', e); }
  }
  return gridNav(level);
}

/* ---------- 대체: 0.6m 격자 A* ---------- */
function gridNav(level) {
  const G = 0.6, ok = (i, j) => level.walkable((i + 0.5) * G, (j + 0.5) * G, 0.35);
  const cell = p => [Math.floor(p.x / G), Math.floor(p.z / G)];
  return {
    kind: 'grid',
    path(from, to) {
      const [si, sj] = cell(from), [ti, tj] = cell(to);
      if (!ok(ti, tj)) return [];
      const k = (i, j) => i * 100003 + j, open = [[si, sj, 0, 0]], came = new Map(), gS = new Map([[k(si, sj), 0]]);
      let n = 0;
      while (open.length && n++ < 6000) {
        open.sort((a, b) => a[3] - b[3]);
        const [i, j, g] = open.shift();
        if (i === ti && j === tj) {
          const out = [to.clone().setY(0)]; let c = k(i, j);
          while (came.has(c)) { c = came.get(c); const ci = Math.round(c / 100003); const cj = c - ci * 100003; out.unshift(new THREE.Vector3((ci + 0.5) * G, 0, (cj + 0.5) * G)); }
          return out;
        }
        for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
          const ni = i + di, nj = j + dj; if (!ok(ni, nj)) continue;
          const ng = g + Math.hypot(di, dj), kk = k(ni, nj);
          if (ng < (gS.get(kk) ?? 1e9)) { gS.set(kk, ng); came.set(kk, k(i, j)); open.push([ni, nj, ng, ng + Math.hypot(ti - ni, tj - nj)]); }
        }
      }
      return [];
    },
    clamp(p) { return p.clone(); },
    dispose() {},
  };
}
