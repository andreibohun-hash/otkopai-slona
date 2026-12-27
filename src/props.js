'use strict';
/* Прилавок, подставки, стеклянные полки в витрине, колпак над закрытой подставкой и тёмное ядро горы. Геометрия собирается здесь же, свет — LIGHT, шейдеры — SHADERS.
     const pr = makeProps(THREE, G, tex)   tex — { rt_a, rt_n, crumb } из комнаты
     pr.pads(список [x, z, R, свечение])   pr.bell(номер подставки, видимость)   pr.core(высоты A, высоты B, доля)   pr.blobs([x, z, r, сила]) */
window.makeProps = function (THREE, G, tex) {
  const S = window.SHADERS, U = G.U; Object.assign(U, { uA: { value: tex.rt_a }, uN: { value: tex.rt_n }, uCrumb: { value: tex.crumb }, uPad: { value: Array.from({ length: 8 }, () => new THREE.Vector4(0, -9, 0, 0)) }, uPadG: { value: Array.from({ length: 8 }, () => new THREE.Vector2()) }, uBlob: { value: Array.from({ length: 10 }, () => new THREE.Vector4()) }, uMix: { value: 0 }, uGlassA: { value: 1 } });
  const maker = () => { const P = [], N = [], T = [], A = [], I = []; const v = (p, n, u, m) => { P.push(...p); N.push(...n); T.push(...(u || [0, 0])); A.push(...m); return P.length / 3 - 1; }, quad = (a, b, c, d) => I.push(a, b, c, a, c, d);
    return { v, quad, I,
      grid(o, ex, ey, n, nx, ny, m) { const b = P.length / 3; for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) v([0, 1, 2].map((k) => o[k] + ex[k] * i / nx + ey[k] * j / ny), n, [i / nx, j / ny], m); for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const a = b + j * (nx + 1) + i; quad(a, a + 1, a + nx + 2, a + nx + 1); } },
      lathe(prof, seg, m, at) {      // профиль сверху вниз — нормали смотрят наружу; пологий излом сглажен, острый остаётся ребром
        const X = at || [0, 0, 0], sn = []; for (let k = 0; k + 1 < prof.length; k++) { const dr = prof[k + 1][0] - prof[k][0], dy = prof[k + 1][1] - prof[k][1], l = Math.hypot(dr, dy) || 1; sn.push([-dy / l, dr / l]); }
        const bend = (k, j) => { const p = sn[k], q = sn[j]; if (!q || p[0] * q[0] + p[1] * q[1] < 0.62) return p; const l = Math.hypot(p[0] + q[0], p[1] + q[1]); return [(p[0] + q[0]) / l, (p[1] + q[1]) / l]; };
        for (let k = 0; k < sn.length; k++) { const e = [[prof[k], bend(k, k - 1)], [prof[k + 1], bend(k, k + 1)]], b = P.length / 3; for (let s = 0; s <= seg; s++) { const f = s / seg * Math.PI * 2, c = Math.cos(f), d = Math.sin(f); e.forEach(([q, n], i) => v([X[0] + c * q[0], X[1] + q[1], X[2] + d * q[0]], [c * n[0], n[1], d * n[0]], [s / seg, i], m)); } for (let s = 0; s < seg; s++) { const i = b + s * 2; quad(i, i + 1, i + 3, i + 2); } } },
      make() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(T, 2)); g.setAttribute('aM', new THREE.Float32BufferAttribute(A, 2)); g.setIndex(I); return g; } }; };
  const add = (g, m, o) => { const q = new THREE.Mesh(g, m); q.frustumCulled = false; q.matrixAutoUpdate = false; q.renderOrder = o; G.scene.add(q); return q; };
  const mProp = G.mat(S.VS_PROP, S.FS_PROP, { side: THREE.DoubleSide }), mGlass = G.mat(S.VS_PROP, S.FS_GLASS, { side: THREE.DoubleSide, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor });
  // ---------- прилавок: столешница со скруглёнными краями, латунная жилка, тумба ----------
  { const g = maker(), X = DESK.X, y = DESK.Y, r = 0.018, W = [0, -1], B = [1, -1], f = DESK.FAR + r, n = DESK.NEAR - r, l0 = DESK.FAR + 0.052, l1 = l0 + 0.012;
    for (const [a, b, m, h] of [[f, l0, W, 0], [l0, l1, B, 0.0006], [l1, n - 0.045, W, 0], [n - 0.045, n - 0.033, B, 0.0006], [n - 0.033, n, W, 0]]) g.grid([-X, y + h, b], [2 * X, 0, 0], [0, 0, a - b], [0, 1, 0], 28, Math.max(1, Math.round((b - a) / 0.07)), m);
    for (const [z, s] of [[f, -1], [n, 1]]) for (let k = 0; k < 5; k++) { const a = k / 5 * Math.PI / 2, b = (k + 1) / 5 * Math.PI / 2, c = (a + b) / 2, A = [z + s * Math.sin(a) * r, y - r + Math.cos(a) * r], Q = [z + s * Math.sin(b) * r, y - r + Math.cos(b) * r]; g.grid([-X, A[1], A[0]], [2 * X, 0, 0], [0, Q[1] - A[1], Q[0] - A[0]], [0, Math.cos(c), s * Math.sin(c)], 20, 1, W); }
    g.grid([-X, y - DESK.T, DESK.FAR], [2 * X, 0, 0], [0, DESK.T - r, 0], [0, 0, -1], 20, 1, W); g.grid([-X, y - DESK.T, DESK.NEAR], [2 * X, 0, 0], [0, DESK.T - r, 0], [0, 0, 1], 20, 1, W);
    // тумба: к игроку — три филёнки с латунной рамкой
    g.grid([-X, 0, DESK.NEAR - 0.05], [2 * X, 0, 0], [0, y - DESK.T, 0], [0, 0, 1], 24, 8, W); g.grid([-X, 0, DESK.FAR + 0.05], [2 * X, 0, 0], [0, y - DESK.T, 0], [0, 0, -1], 24, 8, W);
    for (let k = -1; k <= 1; k++) { const w = 0.72, h = 0.36, cx = k * 0.86, z = DESK.NEAR - 0.046, y0 = 0.1; for (const [x, yy, ww, hh] of [[cx - w / 2, y0, w, 0.012], [cx - w / 2, y0 + h, w, 0.012], [cx - w / 2, y0, 0.012, h], [cx + w / 2 - 0.012, y0, 0.012, h + 0.012]]) g.grid([x, yy, z], [ww, 0, 0], [0, hh, 0], [0, 0, 1], 2, 2, B); }
    add(g.make(), mProp, 3); }
  // ---------- подставки: бархатная подушка в латунном ободе; радиус и место — из uPad ----------
  { const g = maker(); for (let n = 0; n < 8; n++) { const V = [2, n], B = [1, n]; g.lathe([[0.0, 0.0155], [0.35, 0.0153], [0.62, 0.0142], [0.80, 0.0118], [0.86, 0.0085]], 56, V); g.lathe([[0.85, 0.0085], [0.862, 0.0150], [0.885, 0.0185], [0.925, 0.0195], [0.965, 0.0180], [0.99, 0.0130], [1.0, 0.0060], [1.0, 0.0]], 56, B); } add(g.make(), mProp, 3); }
  // ---------- колпак ----------
  const bell = (() => { const g = maker(), M = [3, 0], pr = []; for (let k = 12; k >= 1; k--) { const a = k / 12 * Math.PI / 2; pr.push([0.86 * Math.cos(a), 0.8 + 0.72 * Math.sin(a)]); } pr.push([0.86, 0.8], [0.86, 0]); g.lathe(pr, 40, M); const q = add(g.make(), mGlass, 22); q.visible = false; return q; })();
  // ---------- стеклянные полки ----------
  { const g = maker(), X = RACK.X, [a, b] = RACK.Z, t = RACK.T; for (const y of RACK.Y) { g.grid([-X, y, b], [2 * X, 0, 0], [0, 0, a - b], [0, 1, 0], 10, 1, [0, -1]); g.grid([-X, y - t, b], [2 * X, 0, 0], [0, t, 0], [0, 0, 1], 10, 1, [1, -1]); } add(g.make(), mGlass, 13);
    const q = maker(); for (const x of [-X + 0.015, -0.32, 0.32, X - 0.015]) q.lathe([[0.006, 2.62], [0.006, 0.6]], 8, [1, -1], [x, 0, RACK.Z[0] + 0.02]); add(q.make(), mProp, 3); }
  // ---------- ядро горы ----------
  const F = makeField(), st = 2, cx = Math.floor((F.nx - 1) / st), cz = Math.floor((F.nz - 1) / st), nv = (cx + 1) * (cz + 1), pos = new Float32Array(nv * 3), hh = new Float32Array(nv * 2), ci = []; for (let b = 0, k = 0; b <= cz; b++) for (let a = 0; a <= cx; a++, k++) { pos[k * 3] = F.x0 + (a * st + 0.5) * F.c; pos[k * 3 + 2] = F.z0 + (b * st + 0.5) * F.c; if (a < cx && b < cz) ci.push(k, k + cx + 1, k + 1, k + 1, k + cx + 1, k + cx + 2); }
  const cg = new THREE.BufferGeometry(), ha = new THREE.BufferAttribute(hh, 2); cg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); cg.setAttribute('aH', ha); cg.setIndex(ci); add(cg, G.mat(S.VS_CORE, S.FS_CORE, { side: THREE.DoubleSide }), 2);
  const hOf = (k, f, ph) => { const x = pos[k * 3], z = pos[k * 3 + 2]; return inEle(x, z, 0.04) ? 0 : relief(x, z, f, ph); };
  return {
    pads(L) { U.uPad.value.forEach((v, k) => { const p = L[k]; if (p) { v.set(p[0], DESK.Y, p[1], p[2]); U.uPadG.value[k].x = p[3] || 0; } else v.set(0, -9, 0, 0); }); },
    bell(n, a) { bell.visible = a > 0.01; U.uGlassA.value = a; if (n >= 0) { const M = bell.geometry.attributes.aM; if (M.getY(0) !== n) { for (let k = 0; k < M.count; k++) M.setY(k, n); M.needsUpdate = true; } } },
    core(f0, f1, ph) { for (let k = 0; k < nv; k++) { hh[k * 2] = hOf(k, f0, ph); hh[k * 2 + 1] = hOf(k, f1, ph); } ha.needsUpdate = true; U.uMix.value = 0; }, mix(k) { U.uMix.value = k; },
    blobs(L) { U.uBlob.value.forEach((v, k) => { const b = L[k]; if (b) v.set(b[0], b[1], b[2], b[3]); else v.w = 0; }); },
  };
};
