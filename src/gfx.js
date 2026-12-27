'use strict';
/* Картинка: половинки и целые вещи экземплярами из одной общей сетки, золотые швы, карта высот горы, нити, искры.
     const renderer = makeRenderer(THREE, canvas);
     const G = makeGfx(THREE, renderer, { meta, bin, skins, svc }, kit);
     G.setWorld(W); G.resize(w, h, предел плотности, грубость сеток); G.render(dt); G.spark | burst | dust; G.warm(группы)
   Правил игры здесь нет: рисуется мир W из play.js. */
window.makeRenderer = function (THREE, canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance', stencil: false });
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.setClearColor(0x05070c, 1);
  renderer.info.autoReset = false;
  return renderer;
};
window.makeGfx = function (THREE, renderer, D, kit) {
  const S = window.SHADERS, L = window.LIGHT, gl = renderer.getContext(), scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(62, 1, 0.06, 40);
  const META = D.meta, NT = kit.shapes.length * 2, SK = CFG.SKINS;
  let W = null;
  cam.rotation.order = 'YXZ';

  // ---------- одна сетка на всю посуду: положения, развёртка, нормали и вид поверхности, индексы ----------
  const V = META.verts, raw = new Uint16Array(D.bin, V * 24, META.index), idx = new Uint32Array(META.index);
  for (const s of META.shapes) for (const g of [...s.geo, ...s.lod, ...s.dot, s.seam, s.seamf, s.whole, s.far]) for (let k = g.i; k < g.i + g.c; k++) idx[k] = raw[k] + g.v;
  const attr = {
    position: new THREE.BufferAttribute(new Float32Array(D.bin, 0, V * 3), 3),
    uv: new THREE.BufferAttribute(new Float32Array(D.bin, V * 12, V * 2), 2),
    aN: new THREE.BufferAttribute(new Int8Array(D.bin, V * 20, V * 4), 4, false),
  }, index = new THREE.BufferAttribute(idx, 1);

  // ---------- узоры: массив слоёв, напрямую в видеопамять ----------
  const skins = new THREE.DataArrayTexture(null, 1, 1, 1);
  {
    const size = D.skins[0].naturalWidth || D.skins[0].width, levels = Math.log2(size) + 1, t = gl.createTexture(), T = gl.TEXTURE_2D_ARRAY;
    renderer.state.activeTexture(gl.TEXTURE0);
    gl.bindTexture(T, t);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
    gl.texStorage3D(T, levels, gl.SRGB8_ALPHA8, size, size, SK);
    D.skins.forEach((im, k) => gl.texSubImage3D(T, 0, 0, 0, k, size, size, 1, gl.RGBA, gl.UNSIGNED_BYTE, im));
    gl.generateMipmap(T);
    gl.texParameteri(T, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(T, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(T, gl.TEXTURE_WRAP_S, gl.REPEAT);
    gl.texParameteri(T, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const an = gl.getExtension('EXT_texture_filter_anisotropic');
    if (an) gl.texParameterf(T, an.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(4, gl.getParameter(an.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
    const p = renderer.properties.get(skins);
    p.__webglTexture = t;
    p.__webglInit = true;
    p.__version = skins.version;
    renderer.state.reset();
  }

  // ---------- материалы ----------
  const tint = D.svc.map((s) => {      // цвет узора, приведённый к единичной яркости
    const c = s.col.map((v) => Math.pow(v / 255, 2.2)), m = Math.max(...c, 0.02);
    return c.map((v) => v / m);
  });
  while (tint.length < 13) tint.push([1, 0.95, 0.85]);
  // карта высот общая с полом комнаты: [левый дальний угол, ширина, глубина] — вблизи только гора, на общих планах вся лавка
  const BOXES = [[-1.75, -3.15, 3.5, 2.75], [-2.75, -3.15, 5.5, 4.95]], HMAX = 2.1, LU = L.uniforms;
  for (const k of ['uHTex', 'uHBox', 'uHMax', 'uHOn']) if (!LU[k]) LU[k] = { value: null };
  LU.uHBox.value = new THREE.Vector4();
  LU.uHMax.value = HMAX;
  LU.uHOn.value = 0.5;
  const far = () => [new THREE.Vector4(0, -9, 0, 0), new THREE.Vector4(0, -9, 0, 0)];
  const U = Object.assign({}, LU, {
    uSvc: { value: skins }, uT: { value: 0 }, uJolt: { value: 0 }, uGust: { value: new THREE.Vector2() },
    uCol: { value: tint.map((c) => new THREE.Vector3(...c)) },
    uIn: { value: Array.from({ length: 13 }, (_, k) => new THREE.Vector3(...(D.svc[k] ? D.svc[k].in : [235, 220, 190]).map((v) => Math.pow(v / 255, 2.2)))) },      // нутро — тот же цвет, чуть светлее: половинка читается одним пятном
    uGold: { value: [1, 1, 1, 0, 1, 1, 0.5, 1, 0.4, 1, 1, 1, 1] },
    uKeyA: { value: new THREE.Vector4(0, 2.1, -3.6, 1) }, uKeyB: { value: new THREE.Vector4(0, 2.6, -0.2, 1) }, uKeyMix: { value: 0.9 },      // окно и люстра
    uHand: { value: far() }, uHandCol: { value: new THREE.Vector3(1.0, 0.74, 0.46) },
    uRes: { value: new THREE.Vector2(1, 1) }, uLine: { value: 0 }, uWide: { value: 3 },
  });
  const HEAD = 'precision highp float;\nprecision highp int;\nprecision highp sampler3D;\n' + L.glsl;
  const mat = (vs, fs, o = {}) => new THREE.RawShaderMaterial(Object.assign({ glslVersion: THREE.GLSL3, vertexShader: HEAD + vs, fragmentShader: HEAD + fs, uniforms: U }, o));
  const OVER = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor };
  const mDish = mat(S.VS, S.FS), mGold = mat(S.VS, S.FS_GOLD), mHigh = mat(S.VS_H, S.FS_H, { side: THREE.DoubleSide }), mSpark = mat(S.VS_SPARK, S.FS_SPARK, OVER);
  const mLine = mat(S.VS_LINE, S.FS_LINE, Object.assign({ side: THREE.DoubleSide, depthTest: false }, OVER));

  // ---------- пулы экземпляров: одна запись — 8 слов: место, размер и узор, поворот, четыре байта состояния ----------
  const sceneH = new THREE.Scene();
  const pool = (cap, into) => {
    const a = new Uint32Array(cap * 8), p = { a, f: new Float32Array(a.buffer), ib: new THREE.InstancedInterleavedBuffer(a, 8, 1), used: 0, cap, reg: [], into };
    p.ib.setUsage(THREE.DynamicDrawUsage);
    return p;
  };
  function region(p, g, cap, m, order) {
    const geo = new THREE.InstancedBufferGeometry();
    for (const k in attr) geo.setAttribute(k, attr[k]);
    geo.setIndex(index);
    geo.setDrawRange(g.i, g.c);
    geo.setAttribute('iA', new THREE.InterleavedBufferAttribute(p.ib, 4, p.used * 8));
    geo.setAttribute('iB', new THREE.InterleavedBufferAttribute(p.ib, 4, p.used * 8 + 4));
    geo.instanceCount = 0;
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 99);
    const mesh = new THREE.Mesh(geo, m);
    mesh.frustumCulled = false;
    mesh.matrixAutoUpdate = false;
    mesh.renderOrder = order;
    mesh.visible = false;
    p.into.add(mesh);
    const r = { start: p.used, cap, n: 0, mesh, geo };
    p.used += cap;
    p.reg.push(r);
    if (p.used > p.cap) throw new Error('пул мал');
    return r;
  }
  // половинка рисуется одной из трёх сеток: подробной, средней или самой простой; не хватило места — следующей попроще
  const MOST = CFG.MOST, MID = 110, FAR = 260, NEAR = 14, half = (kind) => (_, t) => META.shapes[t >> 1][kind][t & 1], types = Array.from({ length: NT });
  const pHalf = pool(NT * (MOST + MID + FAR), scene), pHigh = pool(NT * (MOST + FAR), sceneH), pItem = pool(kit.shapes.length * 2 * (MOST + NEAR), scene);
  const LV = [['geo', MOST], ['lod', MID], ['dot', FAR]].map(([k, cap]) => types.map(half(k)).map((g) => region(pHalf, g, cap, mDish, 1)));
  const HV = [['lod', MOST], ['dot', FAR]].map(([k, cap]) => types.map(half(k)).map((g) => region(pHigh, g, cap, mHigh, 0)));
  const rWhole = META.shapes.map((s) => region(pItem, s.whole, NEAR, mDish, 2)), rWholeF = META.shapes.map((s) => region(pItem, s.far, MOST, mDish, 2));
  const rSeam = META.shapes.map((s) => region(pItem, s.seam, NEAR, mGold, 3)), rSeamF = META.shapes.map((s) => region(pItem, s.seamf, MOST, mGold, 3));
  const begin = (p) => { for (const r of p.reg) r.n = 0; };
  const end = (p) => {
    for (const r of p.reg) {      // в видеопамять уходит только то, что занято
      r.geo.instanceCount = r.n;
      r.mesh.visible = r.n > 0;
      if (r.n) p.ib.addUpdateRange(r.start * 8, r.n * 8);
    }
    p.ib.needsUpdate = true;
  };
  const s16 = (v) => Math.round(Math.max(-1, Math.min(1, v)) * 32767) & 0xffff, u8 = (v) => Math.max(0, Math.min(255, Math.round(v * 255)));
  const pq = (a, o, second) => (second ? s16(a[o + 2]) | s16(a[o + 3]) << 16 : s16(a[o]) | s16(a[o + 1]) << 16) >>> 0;
  const pk = (x, y, z, w) => (u8(x) | u8(y) << 8 | u8(z) << 16 | u8(w) << 24) >>> 0;
  function put(p, r, x, y, z, s, skin, q0, q1, k) {
    if (r.n >= r.cap) return false;
    const o = (r.start + r.n++) * 8;
    p.f[o] = x;
    p.f[o + 1] = y;
    p.f[o + 2] = z;
    p.a[o + 3] = (Math.min(65535, Math.round(s * 16384)) | skin << 16) >>> 0;
    p.a[o + 4] = q0;
    p.a[o + 5] = q1;
    p.a[o + 6] = k;
    return true;
  }
  // прогрев: каждая сетка пула рисуется хотя бы раз — точкой нулевого размера
  let warming = false;
  const touch = (p) => { if (warming) for (const r of p.reg) if (!r.n) put(p, r, W.cam.x, 1, W.cam.z, 0, 0, 0, 0, 0); };
  let Q0 = new Uint32Array(1), Q1 = new Uint32Array(1);      // упакованный поворот лежащей половинки считается один раз

  // ---------- карта высот: вид сверху, перерисовывается, пока гора движется ----------
  const float = gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float');
  const rt = new THREE.WebGLRenderTarget(768, 604, { format: THREE.RedFormat, type: float ? THREE.HalfFloatType : THREE.UnsignedByteType, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, depthBuffer: true });
  LU.uHTex.value = rt.texture;
  const camH = new THREE.Camera();
  camH.matrixAutoUpdate = camH.matrixWorldAutoUpdate = false;
  camH.matrixWorldInverse.identity();
  let hBox = -1, hRev = -1, hWait = 0;
  function boxed(n) {
    const [x, z, w, d] = BOXES[n], sx = 2 / w, sz = 2 / d;
    hBox = n;
    hRev = -1;
    LU.uHBox.value.set(x, z, 1 / w, 1 / d);
    LU.uHLod.value = Math.log2(w / BOXES[0][2]);      // тексель крупнее — те же сантиметры тени лежат в более подробном слое
    camH.projectionMatrix.set(sx, 0, 0, -(x * sx + 1), 0, 0, sz, -(z * sz + 1), 0, -0.8, 0, 1, 0, 0, 0, 1);
    camH.projectionMatrixInverse.copy(camH.projectionMatrix).invert();
  }
  boxed(0);
  function heights(dt) {
    const box = W.slope.on > 0 ? 1 : 0;
    hWait -= dt;
    if (box !== hBox) boxed(box);
    if (hRev === W.rev || (hWait > 0 && W.live)) return;
    hRev = W.rev;
    hWait = 0.1;
    begin(pHigh);
    for (let i = 0; i < W.N; i++) if (W.on[i] && !W.air[i]) for (let k = W.near[i] ? 0 : 1; k < 2 && !put(pHigh, HV[k][W.T[i]], W.P[i * 3], W.P[i * 3 + 1], W.P[i * 3 + 2], W.Z[i], 0, Q0[i], Q1[i], 0); k++);
    touch(pHigh);
    end(pHigh);
    const c = renderer.getClearColor(new THREE.Color());
    renderer.setClearColor(0, 1);
    renderer.setRenderTarget(rt);
    renderer.render(sceneH, camH);
    renderer.setRenderTarget(null);
    renderer.setClearColor(c, 1);
  }

  // ---------- искры и пыль ----------
  const SN = 900, sA = new Float32Array(SN * 12).fill(-99), sib = new THREE.InstancedInterleavedBuffer(sA, 12, 1), R = mulberry32(77), rnd = () => R() - 0.5;
  let sp = 0;
  {
    const g = new THREE.InstancedBufferGeometry();
    sib.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0]), 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    ['iA', 'iB', 'iC'].forEach((n, k) => g.setAttribute(n, new THREE.InterleavedBufferAttribute(sib, 4, k * 4)));
    g.instanceCount = SN;
    const m = new THREE.Mesh(g, mSpark);
    m.frustumCulled = false;
    m.renderOrder = 30;
    scene.add(m);
  }
  function spark(x, y, z, vx, vy, vz, size, life, kind, drag, weight, delay) {      // kind: 0 — искра, 1 и больше — пыль
    sA.set([x, y, z, U.uT.value + (delay || 0), vx, vy, vz, size, life, kind || 0, drag || 0, weight || 0], sp * 12);
    sp = (sp + 1) % SN;
    sib.needsUpdate = true;
  }
  function burst(x, y, z, n, v, size) {
    for (let k = 0; k < n; k++) spark(x + rnd() * 0.08, y + rnd() * 0.08, z + rnd() * 0.08, rnd() * v, rnd() * v + v * 0.25, rnd() * v, size * (0.5 + R()), 0.45 + R() * 0.6, 0, 2.2, 0.7);
  }
  function dust(x, y, z, n, size, up) {
    for (let k = 0; k < n; k++) spark(x + rnd() * 0.12, y, z + rnd() * 0.12, rnd() * 0.35, (up || 0.1) * (0.6 + R()), rnd() * 0.35, (size || 0.06) * (0.7 + R() * 0.8), 0.7 + R() * 0.7, 1, 1.8, 0);
  }

  // ---------- нити между половинками ----------
  const LN = 4, LS = 14, lPos = new Float32Array(LN * (LS + 1) * 6), lDir = new Float32Array(lPos.length), aPos = new THREE.BufferAttribute(lPos, 3), aDir = new THREE.BufferAttribute(lDir, 3), lines = (() => {
    const uv = [], I = [], g = new THREE.BufferGeometry();
    for (let n = 0, k = 0; n < LN; n++) for (let s = 0; s <= LS; s++) for (const e of [-1, 1]) {
      uv.push(s / LS, e);
      if (s < LS && e < 0) I.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
      k++;
    }
    aPos.setUsage(THREE.DynamicDrawUsage);
    aDir.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', aPos);
    g.setAttribute('aD', aDir);
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(I);
    const m = new THREE.Mesh(g, mLine);
    m.frustumCulled = false;
    m.matrixAutoUpdate = false;
    m.renderOrder = 28;
    m.visible = false;
    scene.add(m);
    return m;
  })();
  function threads(T, a) {      // T — пары точек [ax, ay, az, bx, by, bz]: дуга чуть провисает и колышется
    lines.visible = a > 0.02 && T.length > 0;
    if (!lines.visible) return;
    U.uLine.value = a;
    const t = U.uT.value;
    for (let n = 0, k = 0; n < LN; n++) {
      const e = T[n % T.length], len = Math.hypot(e[3] - e[0], e[4] - e[1], e[5] - e[2]);
      const at = (s) => {
        const b = Math.sin(s * Math.PI);
        return [e[0] + (e[3] - e[0]) * s + b * len * 0.06 * Math.sin(t * 2.3 + n * 2), e[1] + (e[4] - e[1]) * s + b * len * (0.10 + 0.05 * Math.sin(t * 3.1 + n)), e[2] + (e[5] - e[2]) * s];
      };
      for (let s = 0; s <= LS; s++) {
        const p = at(s / LS), q = at((s + 0.4) / LS);
        for (let w = 0; w < 2; w++, k++) { lPos.set(p, k * 3); lDir.set([q[0] - p[0], q[1] - p[1], q[2] - p[2]], k * 3); }
      }
    }
    aPos.needsUpdate = aDir.needsUpdate = true;
  }

  // ---------- кадр ----------
  const stat = { halves: 0, items: 0, tris: 0, calls: 0 }, FP = new THREE.Matrix4(), planes = new Float32Array(24);
  function frustum() {
    const m = FP.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse).elements;
    for (let k = 0; k < 6; k++) {
      const s = k & 1 ? -1 : 1, r = k >> 1, a = m[3] + s * m[r], b = m[7] + s * m[4 + r], c = m[11] + s * m[8 + r], d = m[15] + s * m[12 + r], l = 1 / Math.hypot(a, b, c);
      planes.set([a * l, b * l, c * l, d * l], k * 4);
    }
  }
  const inView = (x, y, z, r) => {
    for (let k = 0; k < 24; k += 4) if (planes[k] * x + planes[k + 1] * y + planes[k + 2] * z + planes[k + 3] < -r) return false;
    return true;
  };
  let coarse = 1;
  function render(dt) {
    const C = W.cam, P = W.P, Q = W.Q;
    U.uT.value += dt;
    cam.position.set(C.x, C.y, C.z);
    cam.rotation.set(C.pitch, C.yaw || 0, 0);
    cam.fov = C.fov;
    cam.aspect = C.asp;
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
    frustum();
    stat.halves = stat.items = 0;
    // радиус вещи на экране в точках: от него зависит, какая сетка. near — половинку видно в рабочем кадре, hidden — остальные в нём спрятаны в глубине
    const lens = W.py / 2 / Math.tan(C.fov * Math.PI / 360) / coarse, hidden = W.slope.on === 0 && !W.film;
    begin(pHalf);
    for (let i = 0; i < W.N; i++) {
      if (!W.on[i]) continue;
      if (W.mv[i]) { Q0[i] = pq(Q, i * 4, 0); Q1[i] = pq(Q, i * 4, 1); W.mv[i] = 0; }
      const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2], s = W.Z[i], t = W.T[i];
      const r = kit.shapes[t >> 1].sides[t & 1].r * s;
      if (!inView(x, y, z, r)) continue;
      const px = r * lens / Math.hypot(x - C.x, y - C.y, z - C.z), k = pk(W.glow[i], W.flash[i], W.air[i], W.dim[i]);
      let v = W.near[i] ? (px > 27 ? 0 : px > 15 ? 1 : 2) : hidden ? 2 : px > 64 ? 0 : px > 21 ? 1 : 2;
      while (v < 3 && !put(pHalf, LV[v][t], x, y, z, s, W.skin[i], Q0[i], Q1[i], k)) v++;
      stat.halves++;
    }
    touch(pHalf);
    end(pHalf);
    begin(pItem);
    for (const it of W.items) {
      const [x, y, z] = it.p;
      if (!it.on || !inView(x, y + it.s * 0.1, z, it.s * 0.26)) continue;
      const q0 = pq(it.q, 0, 0), q1 = pq(it.q, 0, 1);
      stat.items++;
      if (it.body) { const k = pk(it.glow, it.flash, 1, 0); if (!it.near || !put(pItem, rWhole[it.h], x, y, z, it.s, it.skin, q0, q1, k)) put(pItem, rWholeF[it.h], x, y, z, it.s, it.skin, q0, q1, k); }
      if (it.gold > 0 && it.s * 0.1 * lens / Math.hypot(x - C.x, y - C.y, z - C.z) > 7) { const k = pk(it.gold, Math.max(it.hot, it.flash * 0.6), 1, 0); if (!it.near || !put(pItem, rSeam[it.h], x, y, z, it.s, it.skin, q0, q1, k)) put(pItem, rSeamF[it.h], x, y, z, it.s, it.skin, q0, q1, k); }
    }
    touch(pItem);
    end(pItem);
    const H = U.uHand.value[0], h = W.lamp;
    H.set(h[0], h[1], h[2], H.w + ((h[3] || 0) - H.w) * (1 - Math.exp(-dt * 10)));
    threads(W.threads, W.thrA);
    renderer.info.reset();
    heights(dt);
    renderer.render(scene, cam);
    stat.tris = renderer.info.render.triangles;
    stat.calls = renderer.info.render.calls;
  }

  // прогрев: каждый материал и каждая текстура один раз рисуются до игры, даже то, что за кадром или скрыто, — иначе первая
  // сборка дёрнется. Показываем и сами группы: на титуле слона ещё нет, и без этого он грузился бы в миг пролома стены
  function warm(groups) {
    const all = [];
    for (const g of groups) g.traverse((o) => {
      all.push([o, o.frustumCulled, o.visible]);
      o.frustumCulled = false;
      o.visible = true;
    });
    warming = true;
    hRev = -1;
    hWait = 0;
    render(0);
    lines.visible = true;
    renderer.render(scene, cam);
    warming = false;
    hRev = -1;
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
    for (const [o, f, v] of all) { o.frustumCulled = f; o.visible = v; }
  }
  let dpr = 0;
  function resize(w, h, cap, rough = 1) {      // rough — во сколько раз грубее сетки: слабому телефону
    coarse = rough;
    dpr = Math.min(window.devicePixelRatio || 1, cap || 2);
    renderer.setPixelRatio(dpr);
    renderer.setSize(w, h, false);
    U.uRes.value.set(w * dpr / 2, h * dpr / 2);
    U.uWide.value = 2.6 * dpr;
  }
  function setWorld(w) {
    W = w;
    Q0 = new Uint32Array(W.N);
    Q1 = new Uint32Array(W.N);
    W.mv.fill(1);
    hRev = -1;
  }
  return { renderer, scene, cam, U, mat, render, warm, resize, spark, burst, dust, rnd: R, stat, setWorld, rt, get dpr() { return dpr; } };
};
