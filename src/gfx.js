'use strict';
/* Картинка: осколки и посуда экземплярами из одной общей сетки, позы — упакованные uvec4, карта высот горы, швы по парам кусков, призраки, нити, искры.
   makeRenderer(THREE, canvas); makeGfx(THREE, renderer, D, kit) → { setWorld(W), render(dt), resize(w, h, cap), spark, burst, dust, … }. Правил игры здесь нет: рисуется мир W из play.js */
window.makeRenderer = function (THREE, canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance', stencil: false }); renderer.outputColorSpace = THREE.LinearSRGBColorSpace; renderer.toneMapping = THREE.NoToneMapping; renderer.autoClear = true; renderer.setClearColor(0x05070c, 1); renderer.info.autoReset = false; return renderer;
};
window.makeGfx = function (THREE, renderer, D, kit) {
  const S = window.SHADERS, L = window.LIGHT, G3 = THREE.GLSL3, gl = renderer.getContext(), scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(62, 1, 0.06, 40); cam.rotation.order = 'YXZ'; let W = null;
  const M = D.meta, V = M.verts, bin = D.bin, NT = kit.types.length, NH = kit.shapes.length, SK = CFG.SKINS;
  const pos = new Float32Array(bin, 0, V * 3), uv = new Float32Array(bin, V * 12, V * 2), nor = new Int8Array(bin, V * 20, V * 4), raw = new Uint16Array(bin, V * 24, M.index), idx = new Uint16Array(M.index);
  const all = []; for (const s of M.shapes) all.push(...s.geo, ...s.lod, s.seam, s.seamf, s.whole, s.far); for (const g of all) for (let k = g.i; k < g.i + g.c; k++) idx[k] = raw[k] + g.v;
  const A = { position: new THREE.BufferAttribute(pos, 3), uv: new THREE.BufferAttribute(uv, 2), aN: new THREE.BufferAttribute(nor, 4, false) }, IDX = new THREE.BufferAttribute(idx, 1);

  // ---------- узоры: массив слоёв, напрямую в видеопамять ----------
  const skins = new THREE.DataArrayTexture(null, 1, 1, 1); {
    const size = D.skins[0].naturalWidth || D.skins[0].width, lv = Math.log2(size) + 1, t = gl.createTexture(), T = gl.TEXTURE_2D_ARRAY; renderer.state.activeTexture(gl.TEXTURE0); gl.bindTexture(T, t); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
    gl.texStorage3D(T, lv, gl.SRGB8_ALPHA8, size, size, SK); D.skins.forEach((im, k) => gl.texSubImage3D(T, 0, 0, 0, k, size, size, 1, gl.RGBA, gl.UNSIGNED_BYTE, im)); gl.generateMipmap(T);
    gl.texParameteri(T, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(T, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(T, gl.TEXTURE_WRAP_S, gl.REPEAT); gl.texParameteri(T, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); const an = gl.getExtension('EXT_texture_filter_anisotropic'); if (an) gl.texParameterf(T, an.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(4, gl.getParameter(an.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
    const p = renderer.properties.get(skins); p.__webglTexture = t; p.__webglInit = true; p.__version = skins.version; renderer.state.reset();
  }

  // ---------- материалы ----------
  const lin = D.svc.map((s) => { const c = s.col.map((v) => Math.pow(v / 255, 2.2)), m = Math.max(...c, 0.02); return c.map((v) => v / m); }); while (lin.length < 13) lin.push([1, 0.95, 0.85]);
  const HB = [-1.75, -3.15, 3.5, 2.75], HMAX = 1.4, LU = L.uniforms; for (const k of ['uHTex', 'uHBox', 'uHMax', 'uHOn']) if (!LU[k]) LU[k] = { value: null }; LU.uHBox.value = new THREE.Vector4(HB[0], HB[1], 1 / HB[2], 1 / HB[3]); LU.uHMax.value = HMAX; LU.uHOn.value = 1;      // карта высот горы общая с полом комнаты
  const v4 = (n, y) => Array.from({ length: n }, () => new THREE.Vector4(0, y, 0, 0)), U = Object.assign({}, LU, {
    uSvc: { value: skins }, uDust: { value: 0 }, uT: { value: 0 }, uJolt: { value: 0 }, uCol: { value: lin.map((c) => new THREE.Vector3(...c)) }, uIn: { value: lin.map((c) => new THREE.Vector3(...c.map((v) => 0.10 + 0.52 * Math.pow(v, 0.8)))) }, uGold: { value: [1, 1, 1, 0, 1, 0.8, 1, 0, 0, 1, 0, 0, 1] },
    uKeyA: { value: new THREE.Vector4(0, 2.1, -3.6, 1) }, uKeyB: { value: new THREE.Vector4(0, 2.6, -0.2, 1) }, uKeyMix: { value: 1 }, uHand: { value: v4(2, -9) }, uRing: { value: v4(2, -9) }, uHandCol: { value: new THREE.Vector3(1.0, 0.74, 0.46) }, uRes: { value: new THREE.Vector2(1, 1) }, uLine: { value: 0 }, uWide: { value: 3 },
  });
  const HEAD = 'precision highp float; precision highp int; precision highp sampler3D;\n', mat = (vs, fs, o = {}) => new THREE.RawShaderMaterial(Object.assign({ glslVersion: G3, vertexShader: HEAD + L.glsl + vs, fragmentShader: HEAD + L.glsl + fs, uniforms: U }, o)), OVER = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor };
  const mShard = mat(S.VS, S.FS), mGold = mat(S.VS, S.FS_GOLD), mGhost = mat(S.VS, S.FS_GHOST, Object.assign({ polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 6 }, OVER)), mHigh = mat(S.VS_H, S.FS_H, { side: THREE.DoubleSide }), mSpark = mat(S.VS_SPARK, S.FS_SPARK, OVER), mLine = mat(S.VS_LINE, S.FS_LINE, Object.assign({ side: THREE.DoubleSide, depthTest: false }, OVER));

  // ---------- пулы экземпляров ----------
  const sceneH = new THREE.Scene(), pool = (cap, sc) => { const a = new Uint32Array(cap * 8), p = { a, f: new Float32Array(a.buffer), ib: new THREE.InstancedInterleavedBuffer(a, 8, 1), used: 0, cap, reg: [], sc }; p.ib.setUsage(THREE.DynamicDrawUsage); return p; };
  function region(p, g, cap, m, order, own) {
    const geo = new THREE.InstancedBufferGeometry(); for (const k in A) geo.setAttribute(k, A[k]); if (own) { geo.setIndex(own); geo.setDrawRange(0, 0); } else { geo.setIndex(IDX); geo.setDrawRange(g.i, g.c); } geo.setAttribute('iA', new THREE.InterleavedBufferAttribute(p.ib, 4, p.used * 8)); geo.setAttribute('iB', new THREE.InterleavedBufferAttribute(p.ib, 4, p.used * 8 + 4)); geo.instanceCount = 0; geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 99);
    const mesh = new THREE.Mesh(geo, m); mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; mesh.renderOrder = order; mesh.visible = false; p.sc.add(mesh); const r = { start: p.used, cap, n: 0, mesh, geo }; p.used += cap; p.reg.push(r); if (p.used > p.cap) throw new Error('пул мал'); return r;
  }
  const mass = kit.shapes.map((s) => CFG.MASS[s.name]), sum = (L) => L.reduce((a, b) => a + b, 0), SP = 4, STN = 8, all4 = sum(kit.types.map((t) => mass[t.h] + SP));
  const pSh = pool(all4 + NT * SP * 2, scene), pH = pool(all4, sceneH), pIt = pool(sum(mass) + NH * (12 * 2 + 6), scene), pGh = pool(NH * STN, scene), pSe = pool(STN * 2, scene);
  const rNear = kit.types.map((t) => region(pSh, M.shapes[t.h].geo[t.p], SP * 2, mShard, 1)), rFar = kit.types.map((t) => region(pSh, M.shapes[t.h].lod[t.p], mass[t.h] + SP, mShard, 1)), rH = kit.types.map((t) => region(pH, M.shapes[t.h].lod[t.p], mass[t.h] + SP, mHigh, 0));
  const rWh = M.shapes.map((s) => region(pIt, s.whole, 12, mShard, 2)), rFw = M.shapes.map((s, h) => region(pIt, s.far, mass[h] + 6, mShard, 2)), rGo = M.shapes.map((s) => region(pIt, s.seam, 12, mGold, 3)), rGh = M.shapes.map((s) => region(pGh, s.whole, STN, mGhost, 20));
  const rSe = Array.from({ length: STN * 2 }, () => { const ix = new THREE.BufferAttribute(new Uint16Array(3660), 1); ix.setUsage(THREE.DynamicDrawUsage); return Object.assign(region(pSe, null, 1, mGold, 3, ix), { ix, key: '' }); });
  const begin = (p) => { for (const r of p.reg) r.n = 0; }, end = (p) => { let any = false; for (const r of p.reg) { r.geo.instanceCount = r.n; r.mesh.visible = r.n > 0; any = any || r.n > 0; } p.ib.needsUpdate = true; return any; };
  const s16 = (v) => Math.round(Math.max(-1, Math.min(1, v)) * 32767) & 0xffff, u8 = (v) => Math.max(0, Math.min(255, Math.round(v * 255)));
  function put(p, r, x, y, z, s, layer, q0, q1, k) { if (r.n >= r.cap) return false; const o = (r.start + r.n++) * 8; p.f[o] = x; p.f[o + 1] = y; p.f[o + 2] = z; p.a[o + 3] = (Math.min(65535, Math.round(s * 16384)) | layer << 16) >>> 0; p.a[o + 4] = q0; p.a[o + 5] = q1; p.a[o + 6] = k; return true; }
  const pq = (a, o, half) => half ? (s16(a[o + 2]) | s16(a[o + 3]) << 16) >>> 0 : (s16(a[o]) | s16(a[o + 1]) << 16) >>> 0, pk = (x, y, z, w) => (u8(x) | u8(y) << 8 | u8(z) << 16 | u8(w) << 24) >>> 0;
  let Q0 = new Uint32Array(1), Q1 = new Uint32Array(1);      // упакованный поворот покоящихся осколков считается один раз

  // ---------- карта высот: вид сверху, перерисовывается, пока гора движется ----------
  const HW = 768, HH = 604, fl = gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'), rt = new THREE.WebGLRenderTarget(HW, HH, { format: THREE.RedFormat, type: fl ? THREE.HalfFloatType : THREE.UnsignedByteType, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, depthBuffer: true }); LU.uHTex.value = rt.texture;
  const camH = new THREE.Camera(); camH.matrixAutoUpdate = false; { const sx = 2 / HB[2], sz = 2 / HB[3]; camH.projectionMatrix.set(sx, 0, 0, -(HB[0] * sx + 1), 0, 0, sz, -(HB[1] * sz + 1), 0, -1.2, 0, 1, 0, 0, 0, 1); } camH.projectionMatrixInverse.copy(camH.projectionMatrix).invert(); camH.matrixWorldInverse.identity(); camH.matrixWorldAutoUpdate = false; let hRev = -1, hWait = 0;
  function heights(dt) {
    hWait -= dt; if (hRev === W.rev || (hWait > 0 && W.live)) return; hRev = W.rev; hWait = 0.1; begin(pH);
    for (let i = 0; i < W.N; i++) if (W.vis[i] && !W.air[i]) { const k = i * 3; put(pH, rH[W.ty[i]], W.P[k], W.P[k + 1], W.P[k + 2], W.Z[i], 0, Q0[i], Q1[i], 0); } end(pH);
    const cc = renderer.getClearColor(new THREE.Color()); renderer.setClearColor(0, 1); renderer.setRenderTarget(rt); renderer.render(sceneH, camH); renderer.setRenderTarget(null); renderer.setClearColor(cc, 1); stat.hCalls++;
  }

  // ---------- искры ----------
  const SN = 900, sA = new Float32Array(SN * 12).fill(-99), sib = new THREE.InstancedInterleavedBuffer(sA, 12, 1); sib.setUsage(THREE.DynamicDrawUsage); let sp = 0; { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); ['iA', 'iB', 'iC'].forEach((n, k) => g.setAttribute(n, new THREE.InterleavedBufferAttribute(sib, 4, k * 4))); g.instanceCount = SN; const m = new THREE.Mesh(g, mSpark); m.frustumCulled = false; m.renderOrder = 30; scene.add(m); }
  function spark(x, y, z, vx, vy, vz, size, life, kind, drag, grav, delay) { sA.set([x, y, z, U.uT.value + (delay || 0), vx, vy, vz, size, life, kind || 0, drag || 0, grav || 0], sp * 12); sp = (sp + 1) % SN; sib.needsUpdate = true; }
  const R = mulberry32(77), rnd = () => R() - 0.5;
  function burst(x, y, z, n, v, size) { for (let k = 0; k < n; k++) spark(x + rnd() * 0.08, y + rnd() * 0.08, z + rnd() * 0.08, rnd() * v, rnd() * v + v * 0.25, rnd() * v, size * (0.5 + R()), 0.45 + R() * 0.6, 0, 2.2, 0.7); }
  function dust(x, y, z, n, size, up) { for (let k = 0; k < n; k++) spark(x + rnd() * 0.12, y, z + rnd() * 0.12, rnd() * 0.35, (up || 0.1) * (0.6 + R()), rnd() * 0.35, (size || 0.06) * (0.7 + R() * 0.8), 0.7 + R() * 0.7, 1, 1.8, 0); }

  // ---------- нити ----------
  const LN = 4, LS = 14, lp = new Float32Array(LN * (LS + 1) * 2 * 3), ld = new Float32Array(lp.length), lu = new Float32Array(LN * (LS + 1) * 2 * 2), li = [], lg = new THREE.BufferGeometry(); for (let n = 0, k = 0; n < LN; n++) for (let s = 0; s <= LS; s++) for (const e of [-1, 1]) { lu[k * 2] = s / LS; lu[k * 2 + 1] = e; if (s < LS && e < 0) li.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); k++; }
  const la = new THREE.BufferAttribute(lp, 3), lb = new THREE.BufferAttribute(ld, 3); la.setUsage(THREE.DynamicDrawUsage); lb.setUsage(THREE.DynamicDrawUsage); lg.setAttribute('position', la); lg.setAttribute('aD', lb); lg.setAttribute('uv', new THREE.BufferAttribute(lu, 2)); lg.setIndex(li); const lm = new THREE.Mesh(lg, mLine); lm.frustumCulled = false; lm.matrixAutoUpdate = false; lm.renderOrder = 28; lm.visible = false; scene.add(lm);
  function threads(T, a) {      // T — пары точек [ax, ay, az, bx, by, bz]: дуга чуть провисает и колышется
    lm.visible = a > 0.02 && T.length > 0; if (!lm.visible) return; U.uLine.value = a; const t = U.uT.value; for (let n = 0, k = 0; n < LN; n++) { const e = T[n % T.length], len = Math.hypot(e[3] - e[0], e[4] - e[1], e[5] - e[2]), at = (s) => { const b = Math.sin(s * Math.PI); return [e[0] + (e[3] - e[0]) * s + b * len * 0.06 * Math.sin(t * 2.3 + n * 2), e[1] + (e[4] - e[1]) * s + b * len * (0.10 + 0.05 * Math.sin(t * 3.1 + n)), e[2] + (e[5] - e[2]) * s]; }; for (let s = 0; s <= LS; s++) { const p = at(s / LS), q = at((s + 0.4) / LS); for (let w = 0; w < 2; w++, k++) { lp.set(p, k * 3); ld.set([q[0] - p[0], q[1] - p[1], q[2] - p[2]], k * 3); } } } la.needsUpdate = lb.needsUpdate = true;
  }

  // ---------- швы на подставках: индексы только тех трещин, что уже сошлись ----------
  const seamIdx = (h, a, b, out) => { const s = D.seams.shapes[h], v = M.shapes[h].seam.v; for (const [x, y, i, c] of s.pairs) if ((x === a && y === b) || (x === b && y === a)) for (let k = 0; k < c; k++) out.push(D.seamIdx[s.start + i + k] + v); };
  function seams() { begin(pSe); W.comps.forEach((c, n) => { if (!c || n >= STN) return; for (let e = 0; e < 2; e++) { const r = rSe[n * 2 + e], P = c.seams.filter((q) => (e ? q.hot > 0 : q.hot <= 0)), key = c.id + ':' + P.map((q) => q.a + '.' + q.b).join(); if (r.key !== key) { r.key = key; const o = []; for (const q of P) seamIdx(c.h, q.a, q.b, o); r.ix.array.set(o); r.ix.needsUpdate = true; r.geo.setDrawRange(0, o.length); } if (P.length) put(pSe, r, c.p[0], c.p[1], c.p[2], c.s, c.skin, pq(c.q, 0, 0), pq(c.q, 0, 1), pk(0, e ? Math.min(1, P.reduce((a, q) => Math.max(a, q.hot), 0)) : c.flash * 0.8, 1, 0)); } }); end(pSe); }

  // ---------- кадр ----------
  const stat = { shards: 0, tris: 0, calls: 0, hCalls: 0 }, FP = new THREE.Matrix4(), pl = new Float32Array(24), hooks = [];
  function planes() { const m = FP.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse).elements; for (let k = 0; k < 6; k++) { const s = k & 1 ? -1 : 1, r = k >> 1, a = m[3] + s * m[r], b = m[7] + s * m[4 + r], c = m[11] + s * m[8 + r], d = m[15] + s * m[12 + r], l = 1 / Math.hypot(a, b, c); pl[k * 4] = a * l; pl[k * 4 + 1] = b * l; pl[k * 4 + 2] = c * l; pl[k * 4 + 3] = d * l; } }
  const seen = (x, y, z, r) => { for (let k = 0; k < 24; k += 4) if (pl[k] * x + pl[k + 1] * y + pl[k + 2] * z + pl[k + 3] < -r) return false; return true; };
  let warming = false;
  function render(dt) {
    U.uT.value += dt; const C = W.cam; cam.position.set(C.x, C.y, C.z); cam.rotation.set(C.pitch, C.yaw || 0, 0); cam.fov = C.fov; cam.aspect = C.asp; cam.updateProjectionMatrix(); cam.updateMatrixWorld(); planes(); U.uDust.value = W.dust; const P = W.P, Q = W.Q; let nS = 0; begin(pSh);
    for (let i = 0; i < W.N; i++) {
      if (!W.vis[i]) continue; const k = i * 3, t = W.ty[i], x = P[k], y = P[k + 1], z = P[k + 2], s = W.Z[i]; if (W.mv[i]) { Q0[i] = pq(Q, i * 4, 0); Q1[i] = pq(Q, i * 4, 1); W.mv[i] = 0; } if (!seen(x, y, z, kit.types[t].r * s)) continue;
      const own = i >= W.M, c = W.ow[i], K = own ? pk(W.glow[i - W.M], W.fl[i], W.air[i], W.dirt[i - W.M]) : pk(W.kGlow[c], W.fl[i], W.air[i], W.kDust[c]); put(pSh, own ? rNear[t] : rFar[t], x, y, z, s, W.skin[c], Q0[i], Q1[i], K); nS++;
    } end(pSh);
    begin(pIt); for (const w of W.wholes) { if (!w.on || !seen(w.p[0], w.p[1] + w.s * 0.1, w.p[2], w.s * 0.26)) continue; const q0 = pq(w.q, 0, 0), q1 = pq(w.q, 0, 1); put(pIt, w.big ? rWh[w.h] : rFw[w.h], w.p[0], w.p[1], w.p[2], w.s, w.skin, q0, q1, pk(w.glow || 0, w.flash || 0, 1, 0)); if (w.big) put(pIt, rGo[w.h], w.p[0], w.p[1], w.p[2], w.s, w.skin, q0, q1, pk(0, w.flash || 0, 1, 0)); }
    begin(pGh); W.comps.forEach((c) => { if (c && c.ghost > 0.02) put(pGh, rGh[c.h], c.p[0], c.p[1], c.p[2], c.s, c.skin, pq(c.q, 0, 0), pq(c.q, 0, 1), pk(c.call, 0, 1, c.ghost)); });
    if (warming) for (const r of pIt.reg.concat(pGh.reg)) if (!r.n) put(r.mesh.material === mGhost ? pGh : pIt, r, C.x, 1, C.z, 0, 0, 0, 0, 0); end(pIt); end(pGh); seams();
    const H = U.uHand.value[0], h = W.lamp; H.set(h[0], h[1], h[2], H.w + ((h[3] || 0) - H.w) * (1 - Math.exp(-dt * 10))); threads(W.threads, W.thrA);
    for (const f of hooks) f(dt, cam); renderer.info.reset(); heights(dt); renderer.render(scene, cam); stat.shards = nS; stat.tris = renderer.info.render.triangles; stat.calls = renderer.info.render.calls;
  }
  // ---------- миниатюры: вещь уровня в своём узоре, для значков сверху и экрана победы ----------
  const sceneT = new THREE.Scene(), pTh = pool(NH * 2, sceneT), rTh = M.shapes.map((s) => region(pTh, s.whole, 1, mShard, 1)), TS = 160, tt = new THREE.WebGLRenderTarget(TS, TS, { samples: 4, type: THREE.UnsignedByteType, depthBuffer: true, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false }), camT = new THREE.PerspectiveCamera(20, 1, 0.1, 10); camT.rotation.order = 'YXZ';
  function thumb(h, skin) {
    const T = kit.shapes[h], big = Math.max(T.r * 2, T.hgt * 1.02), at = [0, 1.25, 0.1], q = T.flat ? qMul(qAxis(1, 0, 0, 1.05), qAxis(0, 1, 0, 0.3)) : qAxis(0, 1, 0, -0.45), cy = T.flat ? 0 : T.hgt * 0.5, d = big / 2 / Math.tan(10 * Math.PI / 180) * 1.16, e = 0.42; begin(pTh); put(pTh, rTh[h], at[0], at[1] - cy, at[2], 1, skin, pq(q, 0, 0), pq(q, 0, 1), pk(0.12, 0, 1, 0)); end(pTh);
    camT.position.set(at[0], at[1] + Math.sin(e) * d, at[2] + Math.cos(e) * d); camT.rotation.set(-e, 0, 0); camT.updateMatrixWorld(); const cc = renderer.getClearColor(new THREE.Color()), ca = renderer.getClearAlpha(); renderer.setClearColor(0, 0); renderer.setRenderTarget(tt); renderer.clear(); renderer.render(sceneT, camT); const px = new Uint8Array(TS * TS * 4); renderer.readRenderTargetPixels(tt, 0, 0, TS, TS, px); renderer.setRenderTarget(null); renderer.setClearColor(cc, ca);
    const cv = document.createElement('canvas'); cv.width = cv.height = TS; const c = cv.getContext('2d'), im = c.createImageData(TS, TS); for (let y = 0; y < TS; y++) for (let x = 0; x < TS; x++) { const a = ((TS - 1 - y) * TS + x) * 4, b = (y * TS + x) * 4, k = px[a + 3] / 255 || 1; for (let n = 0; n < 3; n++) im.data[b + n] = Math.min(255, px[a + n] / k); im.data[b + 3] = px[a + 3]; } c.putImageData(im, 0, 0); return cv;
  }
  // прогрев: каждый материал и каждая текстура один раз рисуются до игры, даже то, что за кадром, — иначе первая сборка дёрнется
  function warm(groups) { const O = []; for (const g of groups) g.traverse((o) => { if (o.isMesh || o.isPoints || o.isLine) { O.push([o, o.frustumCulled, o.visible]); o.frustumCulled = false; o.visible = true; } }); warming = true; render(0); lm.visible = true; renderer.render(scene, cam); warming = false; gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4)); for (const [o, f, v] of O) { o.frustumCulled = f; o.visible = v; } }
  let dpr = 0; function resize(w, h, cap) { const r = Math.min(window.devicePixelRatio || 1, cap || 2); dpr = r; renderer.setPixelRatio(r); renderer.setSize(w, h, false); U.uRes.value.set(w * r / 2, h * r / 2); U.uWide.value = 2.6 * r; }
  function setWorld(w) { W = w; Q0 = new Uint32Array(W.N); Q1 = new Uint32Array(W.N); W.mv.fill(1); hRev = -1; for (const r of rSe) r.key = ''; }
  return { renderer, scene, cam, U, mat, render, warm, thumb, resize, spark, burst, dust, rnd: R, stat, hooks, setWorld, rt, get dpr() { return dpr; } };
};
