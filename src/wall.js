'use strict';
/* Южная стена и её пролом. Комната запечена уже с дырой, поэтому до пролома дыра заклеена теми же обоями: заплата расколота на куски,
   от ударов по ней бегут трещины и сквозь них бьёт свет, потом куски разлетаются и остаются лежать на полу. Кирпичи и крошка,
   которые в комнате лежат у стены, вылетают из дыры и садятся ровно на свои места.
     const wall = makeWall(THREE, G, ROOM)      — после ROOM.ready
     wall.set(w)      w — { k: трещины 0…1, hit: дрожь, chip: секунд с тех пор, как выпал первый кусочек, t: секунд после пролома };
                      chip и t меньше нуля — ещё не случилось; null — стена давно проломлена, всё как в модели комнаты */
window.makeWall = function (THREE, G, ROOM) {
  const { mat, FS, MAIN, uni, MATS, info } = ROOM.kit, R = mulberry32(4242), rnd = (a, b) => a + R() * (b - a);
  const PAPER = 4, PLASTER = 5, BRICK = 6, WALNUT = 0, Z0 = 3.392, THICK = 0.085, BLOW = [0.04, 1.32], G9 = 9.8;

  // ---------- на какие куски расколется заплата ----------
  // контур дыры, раздвинутый на d метров; у пола он идёт вбок
  function grow(d) {
    const H = info.hole;
    return H.map((p, i) => {
      if (i === 0 || i === H.length - 1) return [p[0] + Math.sign(p[0]) * d, 0];
      const a = H[i - 1], b = H[i + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      return [p[0] - (b[1] - a[1]) / l * d, Math.max(0, p[1] + (b[0] - a[0]) / l * d)];
    });
  }
  // паутина от удара: лучи из одной точки и дуги между ними; самый первый кусочек — в середине
  const WEB = [0.088, 0.25, 0.52, 0.88, 1.75], RAYS = 9, knots = WEB.map((r, n) => Array.from({ length: RAYS }, (_, k) => {
    const a = (k + 0.5 + rnd(-0.20, 0.20) * (n ? 1 : 0.4)) / RAYS * 6.2831853, q = r * (n === 4 ? 1 : rnd(0.84, 1.18));
    return [BLOW[0] + Math.cos(a) * q, BLOW[1] + Math.sin(a) * q * 1.08];
  }));
  const quads = [{ P: knots[0].slice(), chip: true }];
  for (let n = 0; n < 4; n++) for (let k = 0; k < RAYS; k++) {
    const i = (k + 1) % RAYS, A = knots[n][k], B = knots[n][i], C = knots[n + 1][i], D = knots[n + 1][k];
    if (n < 2) { quads.push({ P: [A, B, C, D] }); continue; }
    const u = rnd(0.36, 0.64), E = [A[0] + (B[0] - A[0]) * u, A[1] + (B[1] - A[1]) * u], v = rnd(0.40, 0.60), G = [D[0] + (C[0] - D[0]) * v, D[1] + (C[1] - D[1]) * v];      // дальние куски шире, их делит ещё одна трещина
    quads.push({ P: [A, E, G, D] }, { P: [E, B, C, G] });
  }
  const inside = (P, a, b) => {      // часть многоугольника слева от прямой a → b
    const f = (p) => (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]), out = [];
    P.forEach((p, i) => {
      const q = P[(i + 1) % P.length], u = f(p), v = f(q);
      if (u >= 0) out.push(p);
      if (u * v < 0) out.push([p[0] + (q[0] - p[0]) * u / (u - v), p[1] + (q[1] - p[1]) * u / (u - v)]);
    });
    return out;
  };
  const inner = grow(0.06), area = (P) => P.reduce((s, p, i) => { const q = P[(i + 1) % P.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0) / 2;
  const cells = quads.map((c) => {
    if (area(c.P) < 0) c.P.reverse();
    let P = inner;
    c.P.forEach((a, i) => { if (P.length > 2) P = inside(P, a, c.P[(i + 1) % c.P.length]); });
    return { chip: !!c.chip, P: P.filter((p, k) => { const q = P[(k + 1) % P.length]; return Math.hypot(p[0] - q[0], p[1] - q[1]) > 0.002; }) };
  }).filter((c) => c.P.length > 2 && Math.abs(area(c.P)) > 0.0010);

  // ---------- сетка всех кусков: положение от середины куска, материал и свет ----------
  const pieces = [], V = { position: [], normal: [], uv: [], aL: [], aI: [], aA: [], aB: [] };
  // свет целой заплаты — с той же карты, что у стены вокруг: у края прямо под точкой, в дыре — с чистых мест слева и справа от неё
  const lmOf = (x, y) => [0.05044 * y + 0.00121, 0.05029 * x + 0.44751], paper = (x, y) => [1.25 * x, 0.826446 * y];
  function tri(n, c, pts, nor, uvs, m, kind, w) {
    pts.forEach((p, k) => {
      V.position.push(p[0] - c[0], p[1] - c[1], p[2] - c[2]);
      V.normal.push(...nor);
      V.uv.push(...uvs[k]);
      V.aL.push(...lmOf(p[0], p[1]));
      V.aI.push(n, m, kind, Array.isArray(w) ? w[k] : w);
      V.aA.push(0, 0, 0, 0);
      V.aB.push(0, 0, 0, 0);
    });
  }
  for (const c of cells) {
    if (area(c.P) < 0) c.P.reverse();
    const n = pieces.length, P = c.P, cx = P.reduce((s, p) => s + p[0], 0) / P.length, cy = P.reduce((s, p) => s + p[1], 0) / P.length, C = [cx, cy, Z0 + 0.03], far = P.map((p) => { const k = rnd(0.80, 0.98); return [cx + (p[0] - cx) * k, cy + (p[1] - cy) * k]; });
    const F = THREE.ShapeUtils.triangulateShape(P.map((p) => new THREE.Vector2(...p)), []);
    for (const f of F) {
      tri(n, C, [f[0], f[2], f[1]].map((i) => [...P[i], Z0]), [0, 0, -1], [f[0], f[2], f[1]].map((i) => paper(...P[i])), PAPER, 0, 1);
      tri(n, C, f.map((i) => [...far[i], Z0 + THICK]), [0, 0, 1], f.map((i) => far[i].map((v) => v * 1.05)), BRICK, 1, 1);
    }
    P.forEach((p, i) => {      // торец: тонкий слой штукатурки, дальше кирпич
      const j = (i + 1) % P.length, q = P[j], l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, nor = [(q[1] - p[1]) / l, -(q[0] - p[0]) / l, 0], mid = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k], u = rnd(0, 1);
      const a = [...p, Z0], b = [...q, Z0], a1 = [...mid(p, far[i], 0.12), Z0 + 0.018], b1 = [...mid(q, far[j], 0.12), Z0 + 0.018], a2 = [...far[i], Z0 + THICK], b2 = [...far[j], Z0 + THICK];
      const quad = (A, B, B1, A1, v0, v1, m, k) => { tri(n, C, [A, B1, B], nor, [[u, v0], [u + l * k, v1], [u + l * k, v0]], m, 1, 1); tri(n, C, [A, A1, B1], nor, [[u, v0], [u, v1], [u + l * k, v1]], m, 1, 1); };
      quad(a, b, b1, a1, 0, 0.02, PLASTER, 1);
      quad(a1, b1, b2, a2, 0, THICK * 1.05, BRICK, 1.05);
    });
    const r = Math.hypot(cx - BLOW[0], cy - BLOW[1]);
    pieces.push({ kind: 'shard', c: C, r, chip: c.chip, size: Math.sqrt(Math.abs(area(P))), w: rnd(0.5, 1), ax: norm([cy - BLOW[1] + rnd(-0.3, 0.3), BLOW[0] - cx + rnd(-0.3, 0.3), rnd(-0.4, 0.4)]) });
  }
  // плинтус на заплате: три доски
  for (const [x0, x1] of [[-0.675, -0.21], [-0.21, 0.26], [0.26, 0.675]]) {
    const n = pieces.length, a = [x0, 0, 3.380], b = [x1, 0.15, 3.398], C = [(x0 + x1) / 2, 0.075, 3.389], at = (i, j, k) => [i ? b[0] : a[0], j ? b[1] : a[1], k ? b[2] : a[2]];
    for (const [q, nor] of [[[[0, 0, 0], [0, 1, 0], [1, 1, 0], [1, 0, 0]], [0, 0, -1]], [[[0, 1, 0], [0, 1, 1], [1, 1, 1], [1, 1, 0]], [0, 1, 0]], [[[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]], [-1, 0, 0]], [[[1, 0, 0], [1, 1, 0], [1, 1, 1], [1, 0, 1]], [1, 0, 0]], [[[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]], [0, 0, 1]]]) {
      const p = q.map((e) => at(...e)), t = p.map((e) => [e[1] * 1.6 + e[2], e[0] * 1.6]);
      tri(n, C, [p[0], p[1], p[2]], nor, [t[0], t[1], t[2]], WALNUT, 0, 1);
      tri(n, C, [p[0], p[2], p[3]], nor, [t[0], t[2], t[3]], WALNUT, 0, 1);
    }
    pieces.push({ kind: 'shard', c: C, r: 1.1, size: 0.25, w: 1, board: true, ax: norm([rnd(0.4, 1), rnd(-0.5, 0.5), rnd(-0.3, 0.3)]) });
  }
  // кромка: обои от заплаты до целой стены, исчезает вместе с проломом. Сетка клеток вдоль контура, поэтому на его изгибах нет ни складок, ни щелей
  const EDGE = pieces.length;
  {
    const H = info.hole, C = [0, 1, 3.396], S = 0.04, X0 = -1.08, NX = 54, NY = 69;
    const off = (x, y) => {      // метров до контура дыры, внутри неё — с минусом
      let d = 9, odd = false;
      for (let i = 0; i + 1 < H.length; i++) {
        const [ax, ay] = H[i], [bx, by] = H[i + 1], ux = bx - ax, uy = by - ay, t = Math.max(0, Math.min(1, ((x - ax) * ux + (y - ay) * uy) / (ux * ux + uy * uy || 1)));
        d = Math.min(d, Math.hypot(x - ax - ux * t, y - ay - uy * t));
        if (ay > y !== by > y && x < ax + (y - ay) / uy * ux) odd = !odd;
      }
      return odd ? -d : d;
    };
    const D = Array.from({ length: (NX + 1) * (NY + 1) }, (_, k) => off(X0 + (k % (NX + 1)) * S, Math.floor(k / (NX + 1)) * S)), soft = (d) => { const u = Math.max(0, Math.min(1, (0.26 - d) / 0.10)); return u * u * (3 - 2 * u); };
    for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) {
      const k = j * (NX + 1) + i, q = [k, k + NX + 1, k + NX + 2, k + 1], d = q.map((n) => D[n]);      // против часовой, если смотреть из лавки
      if (Math.max(...d) < -0.02 || Math.min(...d) > 0.26) continue;
      const p = q.map((n) => [X0 + (n % (NX + 1)) * S, Math.floor(n / (NX + 1)) * S]);
      for (const f of [[0, 1, 2], [0, 2, 3]]) tri(EDGE, C, f.map((n) => [...p[n], 3.396]), [0, 0, -1], f.map((n) => paper(...p[n])), PAPER, 0, f.map((n) => soft(d[n])));
    }
    pieces.push({ kind: 'edge', c: C });
  }
  // кирпичи и крошка из модели комнаты: куски находятся по общим вершинам
  {
    const g = ROOM.torn.brick.geometry, ix = g.index.array, P = g.attributes.position, N = g.attributes.normal, T = g.attributes.uv, A = g.attributes.aA, B = g.attributes.aB, at = (i) => [0, 1, 2].map((e) => info.p0[e] + info.ps * P.getComponent(i, e)), ids = new Map(), par = [];
    const id = (i) => { const k = at(i).map((v) => Math.round(v * 1500)).join(); if (!ids.has(k)) { ids.set(k, par.length); par.push(par.length); } return ids.get(k); }, find = (x) => { while (par[x] !== x) x = par[x] = par[par[x]]; return x; };
    for (let t = 0; t < ix.length; t += 3) { const a = find(id(ix[t])); par[find(id(ix[t + 1]))] = a; par[find(id(ix[t + 2]))] = find(a); }
    const groups = new Map();
    for (let t = 0; t < ix.length; t += 3) { const k = find(id(ix[t])); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(ix[t], ix[t + 1], ix[t + 2]); }
    // то, что лежало под упавшей дверью, запеклось чёрным: этих крошек нет
    const lit = [...groups.values()].filter((L) => L.reduce((s, i) => s + A.getX(i) ** 2 + B.getX(i) ** 2 + B.getY(i) ** 2, 0) / L.length > 0.012);
    g.setIndex(lit.flat());
    for (const L of lit) {
      const n = pieces.length, lo = [9, 9, 9], hi = [-9, -9, -9];
      for (const i of L) at(i).forEach((v, e) => { lo[e] = Math.min(lo[e], v); hi[e] = Math.max(hi[e], v); });
      const C = lo.map((v, e) => (v + hi[e]) / 2);
      for (const i of L) {
        const p = at(i);
        V.position.push(p[0] - C[0], p[1] - C[1], p[2] - C[2]);
        V.normal.push(N.getX(i), N.getY(i), N.getZ(i));
        V.uv.push(T.getX(i) * 16, T.getY(i) * 16);
        V.aL.push(0, 0);
        V.aI.push(n, Math.round(P.getW(i) * 65535), 2, 1);
        for (let e = 0; e < 4; e++) { V.aA.push(A.getComponent(i, e)); V.aB.push(B.getComponent(i, e)); }
      }
      const D = rnd(0.40, 0.85), y0 = rnd(0.35, 2.1), x0 = Math.max(-0.45, Math.min(0.45, C[0] * 0.7 + rnd(-0.2, 0.2)));
      pieces.push({ kind: 'brick', c: C, from: [x0, y0, 3.46], D, vy: (C[1] - y0) / D + 0.5 * G9 * D, ax: norm([rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)]), om: rnd(6, 17) });
    }
  }
  function norm(v) { const l = Math.hypot(...v) || 1; return v.map((x) => x / l); }

  // ---------- полёт: место куска в любой миг считается сразу, без накопления ----------
  for (const s of pieces) if (s.kind === 'shard') {
    const [x, y] = s.c, near = Math.max(0, 1 - s.r / 1.3);      // чем ближе к удару, тем быстрее на нас
    s.v = s.board ? [x * 1.5, rnd(1.2, 2.4), -rnd(1.5, 3.2)] : [x * rnd(1.6, 3.4) + rnd(-0.4, 0.4), (y - 0.9) * rnd(0.8, 1.7) + rnd(0.4, 1.7), -rnd(1.2, 2.4) - 3.0 * near * rnd(0.7, 1.1)];
    s.om = rnd(2.5, 8) / Math.max(0.6, s.size * 4);
    s.late = 0.05 * s.r;
    const h = s.c[1] - 0.05;
    s.land = (s.v[1] + Math.sqrt(s.v[1] * s.v[1] + 2 * G9 * Math.max(0.01, h))) / G9;
    s.spin = norm([rnd(-1, 1), rnd(-0.4, 0.4), rnd(-0.6, 0.6)]);
    // ляжет плашмя: лицом вверх или вниз, как удобнее после кувырка
    const q = qAxis(...s.spin, s.om * s.land), up = qRot(q, [0, 0, -1]);
    s.flat = qMul(qAxis(0, 1, 0, rnd(-3, 3)), qAxis(1, 0, 0, up[1] > 0 ? Math.PI / 2 : -Math.PI / 2));
    if (s.board) s.flat = qMul(qAxis(0, 1, 0, rnd(-1, 1)), qAxis(1, 0, 0, Math.PI / 2));
  }
  function pose(s, w) {      // [место, поворот, размер, насколько сдвинулся: 0 — свет стены, 1 — свет комнаты]
    if (s.kind === 'edge') return [s.c, [0, 0, 0, 1], w.t < 0 ? 1 : 0, 0];
    if (s.kind === 'brick') {
      if (w.t < 0) return [s.c, [0, 0, 0, 1], 0, 0];
      const u = Math.min(s.D, w.t), k = u / s.D;
      return [[s.from[0] + (s.c[0] - s.from[0]) * k, s.from[1] + s.vy * u - 0.5 * G9 * u * u, s.from[2] + (s.c[2] - s.from[2]) * k], qAxis(...s.ax, s.om * (u - s.D)), 1, k < 1 ? 1 - Math.max(0, k - 0.8) * 5 : 0];
    }
    let t = w.t - s.late;
    if (s.chip && w.chip >= 0) t = w.t >= 0 ? 9 : w.chip;
    if (t < 0) {      // стена ещё держится: трещины бегут от удара к краям, куски чуть вдавлены и дрожат
      const k = Math.max(0, Math.min(1, w.k * 1.75 - s.r * 0.75)), e = k * k * (3 - 2 * k), j = w.hit * 0.012 * Math.sin(w.clock * 90 + s.r * 40) * (0.3 + k);
      return [[s.c[0], s.c[1], s.c[2] - e * (0.010 + 0.050 * s.w * Math.max(0, 1 - s.r / 1.5)) - j * s.w], qAxis(...s.ax, e * 0.075 * s.w), 1.004 - 0.034 * e, 0];      // целые куски чуть внахлёст: швов не видно
    }
    const u = Math.min(t, s.land), q = qAxis(...s.spin, s.om * u), p = [s.c[0] + s.v[0] * u, s.c[1] + s.v[1] * u - 0.5 * G9 * u * u, s.c[2] + s.v[2] * u];
    if (t <= s.land) return [p, q, 1, Math.min(1, t * 8)];
    const d = t - s.land, e = 1 - Math.exp(-d * 7);
    return [[p[0] + s.v[0] * 0.10 * e, 0.012 + 0.03 * s.w + 0.05 * Math.abs(Math.sin(d * 14)) * Math.exp(-d * 9), p[2] + s.v[2] * 0.10 * e], qLerp(q, s.flat, Math.min(1, d * 8)), 1, 1];
  }

  // ---------- сетка и материал ----------
  const N = pieces.length, data = new Float32Array(N * 12), tex = new THREE.DataTexture(data, 3, N, THREE.RGBAFormat, THREE.FloatType), geo = new THREE.BufferGeometry();
  tex.minFilter = tex.magFilter = THREE.NearestFilter;
  for (const [k, n] of [['position', 3], ['normal', 3], ['uv', 2], ['aL', 2], ['aI', 4], ['aA', 4], ['aB', 4]]) geo.setAttribute(k, new THREE.Float32BufferAttribute(V[k], n));
  const VS = `
in vec3 position, normal; in vec2 uv, aL; in vec4 aI, aA, aB;
uniform highp sampler2D uPose; uniform sampler2D uLA, uLB; uniform mat4 viewMatrix, projectionMatrix; uniform vec4 uMat[MATS]; uniform vec2 uMat2[MATS];
out vec3 vP, vN, vD, vE; out vec2 vUv, vL; out float vW; flat out vec4 vT; flat out vec2 vX, vK;
vec3 lmAt(vec2 p, float lamp) {
  vec2 l = vec2(.05044 * p.y + .00121, .55249 - .05029 * p.x); vec3 a = textureLod(uLA, l, 0.).rgb, b = textureLod(uLB, l, 0.).rgb; a *= a; b *= b;
  return a * SC.x * uG.x + warm(b.r * SC.y * uG.y, C_CHAND) + warm(b.g * SC.z * lamp, C_LAMP) + C_LANT * (b.b * SC.w * uG.w);
}
vec3 beside(float s, float y, float lamp) { return mix(lmAt(vec2(.75 * s, clamp(y, .24, .78)), lamp), lmAt(vec2(.80 * s, max(y, 1.90)), lamp), smoothstep(.78, 1.90, y)); }      // на середине высоты по бокам стоят часы и касса
vec3 qr(vec4 q, vec3 v) { return v + 2. * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
void main() {
  int i = int(aI.x + .5), m = int(aI.y + .5); vec4 a = texelFetch(uPose, ivec2(0, i), 0), q = texelFetch(uPose, ivec2(1, i), 0); float s = texelFetch(uPose, ivec2(2, i), 0).x;
  vP = a.xyz + qr(q, position * s); vN = qr(q, normal); vUv = uv; vL = vec2(aL.x, 1. - aL.y); vW = aI.w; vK = vec2(a.w, aI.z);
  vT = uMat[m]; vX = vec2(uMat2[m].x, 0.); vD = volDir(vec3(vP.xy, min(vP.z, 3.3)) + vN * .03); vD *= min(1., .85 / max(length(vD), 1e-3));
  float lamp = lampMask(vP.xz); if (aI.z < .5) { vec3 h = a.xyz + position; vE = mix(beside(-1., h.y, lamp), beside(1., h.y, lamp), smoothstep(-.8, .8, h.x)); } else vE = aA.rgb * aA.rgb * SC.x * uG.x + warm(aB.x * aB.x * SC.y * uG.y, C_CHAND) + warm(aB.y * aB.y * SC.z * lamp, C_LAMP) + C_LANT * (aB.z * aB.z * SC.w * uG.w);
  gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.);
}`;
  const LIT = `
in vec3 vP, vN, vD, vE; in vec2 vUv, vL; in float vW; flat in vec2 vK; out vec4 o; uniform vec3 cameraPosition; uniform sampler2D uLA, uLB; uniform float uLeak;
` + window.SHADERS.HANDS + `
vec3 lmAt(vec2 l) { vec3 a = texture(uLA, l).rgb, b = texture(uLB, l).rgb; a *= a; b *= b; return a * SC.x * uG.x + warm(b.r * SC.y * uG.y, C_CHAND) + warm(b.g * SC.z * lampMask(vP.xz), C_LAMP) + C_LANT * (b.b * SC.w * uG.w); }
vec3 lightAt() {
  vec3 N = normalize(vN), q = vec3(vP.xy, min(vP.z, 3.25)), v = volLight(q, N) + streetLight(vP, N) * .6, r;
  if (vK.y > 1.5) r = vE; else if (vK.y > .5) r = v * .4 + vec3(1.05, .93, .82) * uLeak * smoothstep(3.36, 3.47, vP.z); else r = mix(lmAt(vL), vE, vW);
  return mix(r, v, vK.x);
}
`;
  const at = FS.indexOf('float hash('), leak = { value: 0 }, mesh = new THREE.Mesh(geo, mat(VS, LIT + FS.slice(at) + MAIN, { ...uni, uPose: { value: tex }, uLeak: leak }, { MATS }, { side: THREE.DoubleSide }));
  mesh.name = 'wall';

  // ---------- лучи: уличный свет бьёт сквозь трещины и сквозь дырочку от первого куска ----------
  const rays = (() => {
    const P = [], A = [], I = [], SRC = [0.05, 1.75, 4.9], done = new Set();
    const sheet = (a, b, r, len, k) => {
      const n = P.length / 3, out = (p) => { const d = norm([p[0] - SRC[0], p[1] - SRC[1], Z0 - SRC[2]]); return [p[0] + d[0] * len, p[1] + d[1] * len, Z0 + d[2] * len]; };
      for (const [p, u] of [[a, 0], [b, 1]]) { P.push(p[0], p[1], Z0 - 0.01, ...out(p)); A.push(u, 0, r, k, u, 1, r, k); }
      I.push(n, n + 1, n + 3, n, n + 3, n + 2);
    };
    for (const c of cells) c.P.forEach((p, i) => {
      const q = c.P[(i + 1) % c.P.length], key = [p, q].map((e) => e.map((v) => Math.round(v * 300)).join()).sort().join('|');
      if (c.chip) sheet(p, q, 0, 1.9, 1);
      if (done.has(key)) return;
      done.add(key);
      sheet(p, q, Math.hypot((p[0] + q[0]) / 2 - BLOW[0], (p[1] + q[1]) / 2 - BLOW[1]), 0.5 + 0.5 * R(), 0);
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    g.setAttribute('aR', new THREE.Float32BufferAttribute(A, 4));
    g.setIndex(I);
    const m = new THREE.Mesh(g, mat(`in vec3 position; in vec4 aR; uniform mat4 viewMatrix, projectionMatrix; uniform vec4 uRay; out vec2 vQ; out float vA;
void main() { float k = clamp(uRay.x * 1.75 - aR.z * .75, 0., 1.); vQ = aR.xy; vA = aR.w > .5 ? uRay.z : k * k * uRay.y; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }`,
    `in vec2 vQ; in float vA; out vec4 o; void main() { float e = smoothstep(0., .25, vQ.x) * smoothstep(1., .75, vQ.x); o = vec4(vec3(1., .90, .74) * vA * e * pow(1. - vQ.y, 1.7), 0.); }`,
    { uRay: { value: new THREE.Vector4() } }, {}, { side: THREE.DoubleSide, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor }));
    m.renderOrder = 16;
    m.name = 'rays';
    return m;
  })();
  for (const m of [mesh, rays]) { m.frustumCulled = false; m.matrixAutoUpdate = false; m.visible = false; G.scene.add(m); }
  mesh.renderOrder = 6;

  const wall = {
    film: [mesh, rays],
    set(w) {
      const T = ROOM.torn, on = !!w;
      mesh.visible = on;
      T.paper.visible = !on || w.t >= 0;
      T.brick.visible = !on;
      ROOM.whole(on && w.t < 0 ? 1 : 0);
      rays.visible = on && w.t < 0.5 && (w.k > 0.02 || w.chip >= 0);
      if (!on) return;
      leak.value = w.t < 0 ? w.k * 1.6 : 0;
      const blow = w.t < 0 ? 0 : Math.max(0, 1 - w.t / 0.35);
      rays.material.uniforms.uRay.value.set(w.t < 0 ? w.k : 1, w.t < 0 ? 0.10 + 0.05 * w.hit : 0.5 * blow * blow, w.t < 0 ? (w.chip >= 0 ? 0.20 : 0) : 0, 0);
      pieces.forEach((s, i) => { const [p, q, z, m] = pose(s, w); data.set([p[0], p[1], p[2], m, ...q, z, 0, 0, 0], i * 12); });
      tex.needsUpdate = true;
    },
  };
  return wall;
};
