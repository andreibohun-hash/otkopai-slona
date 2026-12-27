'use strict';
/* Заставка: из полных полок вырастает та самая гора, которую потом разбирают. Только хореография, без DOM и three.
   Полная (первый запуск): слон гонится за бабочкой, проламывает стену, врезается в витрину. Всё звенит, но стоит, — пока бабочка
   не садится на чашку. Рушится полка за полкой, посуда волной катится через всю лавку и гонит камеру назад, счётчик крутится
   до двухсот пятидесяти. Тишина: лавка залита от стены до стены. Камера летит над этим морем к макушке, и там открываются глаза.
   Короткая (следующие уровни и «Заново»): слон сидит у полных полок и чихает.
     const F = makeFilm(W, полная)      после W.load: полки полны, горы ещё нет
     F.start(); F.skip()
   Каждый такт готовы: F.slon — поза слона (src/slon.js), F.fly — бабочка, F.bits — обломки стены, F.light, F.rate — скорость времени.
   События уходят в W.ev: { e: 'film', k: 'crash' | 'smash' | … } */
const FILM = {
  STEPS: [0.24, 0.68, 1.02, 1.30, 1.52], LOUD: [0.20, 0.34, 0.52, 0.74, 1.0],      // с: топот за стеной, чашки подпрыгивают всё выше
  CRASH: 1.72, BRAKE: 2.72, CUT: 3.32,             // проломил стену и скачет на нас за бабочкой; увидел витрину, упёрся; камера смотрит ему вслед
  HIT: 3.96, ZOOM: 5.32, SIT: 5.64, TIP: 5.98,     // спиной в полки — всё звенит, но стоит; крупно верхняя полка: бабочка села на чашку; чашка качнулась
  BACK: 6.12, HAT: 6.44, FALL: 6.96,               // снова слон; чашка наделась на макушку; рушится всё
  ACHOO: 1.44,                                     // короткая: от вдоха до «апчхи», тогда всё и рушится
  // дальше — секунды после начала обвала
  ROWS: [0.16, 0.62, 1.00, 1.32, 1.60, 1.84, 2.06],      // когда срывается каждая полка, снизу вверх: каждая следующая высыпается сверху
  HIDE: 0.42,                                      // слон закрылся ушами
  FULL: { STILL: 3.15, FLY: 4.30, LAND: 4.40, OPEN: 5.80, END: 7.05 },      // легла последняя; камера полетела, счётчик ушёл на место; слон смотрит на нас вплотную; игра
  SHORT: { STILL: 3.10, FLY: 3.75, LAND: 3.85, OPEN: 5.05, END: 5.95 },
  STRIDE: 0.36, HOME: [0, -2.30],                  // шаг галопа, с; где он сядет: точка у таза
};
window.makeFilm = function (W, full) {
  const T = FILM, X = full ? T.FULL : T.SHORT, FALL = full ? T.FALL : T.ACHOO, STILL = FALL + X.STILL, FLY = FALL + X.FLY, OPEN = FALL + X.OPEN, LAND = FALL + X.LAND, END = FALL + X.END;
  const kit = W.kit, g = W.g, R = mulberry32(6061 + W.n), G9 = 9.8, TOP = RACK.Y.length - 1, calm = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches ? 0.4 : 1;
  const S = (t, a, b) => smooth((t - a) / (b - a)), hump = (t, a, b, c, d) => S(t, a, b) * (1 - S(t, c, d)), rnd = (a, b) => a + R() * (b - a);
  const say = (k, o) => { W.ev.push(Object.assign({ e: 'film', k }, o)); };
  // ход по ключам [t, значения…]: плавная кривая через точки, на краях скорость ноль
  const track = (keys) => (t) => {
    let i = 0;
    while (i < keys.length - 2 && t > keys[i + 1][0]) i++;
    const a = keys[i], b = keys[i + 1], p = keys[i - 1], n = keys[i + 2], h = b[0] - a[0], u = clamp((t - a[0]) / h, 0, 1), u2 = u * u, u3 = u2 * u;
    return a.slice(1).map((v, k) => {
      const c = k + 1, ma = p ? (b[c] - p[c]) / (b[0] - p[0]) : 0, mb = n ? (n[c] - v) / (n[0] - a[0]) : 0;
      return (2 * u3 - 3 * u2 + 1) * v + (u3 - 2 * u2 + u) * h * ma + (3 * u2 - 2 * u3) * b[c] + (u3 - u2) * h * mb;
    });
  };

  // ---------- роли посуды: какая вещь расколется на какие две половинки горы ----------
  // Нижняя полка падает первой и ложится в самый низ горы, верхняя — последней на вершину: вещам всегда лететь вниз.
  const poses = new Map(g.B.filter((b) => b.body).map((b) => [b, g.G.pose(b)])), cast = [], lively = [...new Set(W.L.pal.slice(0, 3).flat())];
  kit.shapes.forEach((Y, h) => {
    const side = (s) => [...poses.keys()].filter((b) => b.h === h && b.side === s), A = side(0), B = side(1), at = (b) => poses.get(b)[0];
    // половинки одной вещи лежат в горе недалеко друг от друга; видимым нужен один узор, у скрытой он ещё не решён
    const cost = (a, b) => { const p = at(a), q = at(b); return Math.hypot(p[0] - q[0], (p[1] - q[1]) * 1.6, p[2] - q[2]) + (a.known && b.known && a.k !== b.k ? 9 : 0); };
    const mate = B.slice(0, A.length);
    for (let i = 0; i < A.length; i++) for (let j = i; j < mate.length; j++) if (cost(A[i], mate[j]) < cost(A[i], mate[i])) [mate[i], mate[j]] = [mate[j], mate[i]];
    for (let k = 0; k < A.length * 160; k++) {
      const i = Math.floor(R() * A.length), j = Math.floor(R() * A.length);
      if (i !== j && cost(A[i], mate[j]) + cost(A[j], mate[i]) < cost(A[i], mate[i]) + cost(A[j], mate[j])) [mate[i], mate[j]] = [mate[j], mate[i]];
    }
    const pairs = A.map((a, i) => { const b = mate[i], p = at(a), q = at(b); return { a, b, L: [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2 + 0.03, (p[2] + q[2]) / 2] }; }).sort((x, y) => x.L[1] - y.L[1]);
    const slots = W.shelves.slots[h].slice(0, pairs.length).sort((x, y) => x.row - y.row);
    for (let i = 0; i < slots.length;) {      // полка целиком: каждой вещи — ближайшее место, и лучше мимо слона
      let n = i;
      while (n < slots.length && slots[n].row === slots[i].row) n++;
      const goals = pairs.slice(i, n);
      for (const s of slots.slice(i, n)) {
        const far = (c) => Math.abs(c.L[0] - s.p[0]) + (s.row < 3 && Math.abs(s.p[0]) < 0.5 && c.L[2] > -2.1 && Math.abs(c.L[0]) < 0.35 ? 0.6 : 0), c = goals.reduce((x, y) => (far(y) < far(x) ? y : x));
        goals.splice(goals.indexOf(c), 1);
        cast.push({ h, slot: s, a: c.a, b: c.b, L: c.L, k: c.a.known ? c.a.k : c.b.known ? c.b.k : lively[Math.floor(R() * lively.length)] });
      }
      i = n;
    }
  });
  // чашка-шляпа: с края верхней полки, правее середины
  const RED = 1, hat = full ? cast.filter((c) => kit.shapes[c.h].name === 'cup' && c.slot.row === TOP).sort((x, y) => Math.abs(x.slot.p[0] - 0.11) + free(x) - Math.abs(y.slot.p[0] - 0.11) - free(y))[0] : null;
  function free(c) { return c.k === RED || (!c.a.known && !c.b.known) ? 0 : 0.5; }
  if (hat && !free(hat)) hat.k = RED;      // красная в горошек: на серой макушке её видно сразу
  for (const c of cast) {
    const a = R() * 6.2831853, y = rnd(-0.4, 0.4), l = Math.hypot(1, y);
    c.ax = [Math.cos(a) / l, y / l, Math.sin(a) / l];
    c.om = rnd(5, 11) * (R() < 0.5 ? -1 : 1);
    c.ph = R() * 6.28;
    c.p0 = c.slot.p;
    c.q0 = c.slot.q;
    c.s0 = c.slot.s;
    c.s1 = W.size(c.h);
    c.v0 = rnd(0.2, 0.9);
    c.dep = FALL + T.ROWS[c.slot.row] + 0.16 * Math.abs(c.slot.p[0]) / RACK.X + 0.10 * R();
    if (c === hat) c.dep = FALL + 0.30;
    c.st = 0;      // 0 стоит, 1 летит, 2 раскололась
    c.it = { on: true, h: c.h, skin: c.k, p: c.slot.p.slice(), q: c.q0, s: c.s0, gold: 0, hot: 0, flash: 0, glow: 0, body: true, near: false };
    aimAt(c);
  }
  // бросок из p0 в L: сколько лететь и какая боковая дуга обходит слона. По горизонтали вещь сначала вылетает с полки, потом падает
  const slide = (k) => 1 - (1 - k) * (1 - k);
  function aimAt(c) {
    const y = Math.max(0.02, c.p0[1] - c.L[1]), dz = c.L[2] - c.p0[2];
    c.D = (c.v0 + Math.sqrt(c.v0 * c.v0 + 2 * G9 * y)) / G9;
    const e = dz ? clamp((-2.35 - c.p0[2]) / dz, 0, 1) : 0, u = 1 - Math.sqrt(1 - e), x = c.p0[0] + (c.L[0] - c.p0[0]) * e, t = u * c.D, h = c.p0[1] + c.v0 * t - 0.5 * G9 * t * t;
    c.bow = u > 0.02 && u < 0.98 && Math.abs(x) < 0.56 && h < 1.5 ? (Math.sign(x) || 1) * (0.62 - Math.abs(x)) / Math.max(0.3, 4 * u * (1 - u)) : 0;
  }

  // ---------- посуда дребезжит, падает и раскалывается ----------
  const jolts = [], chips = [];
  const close = (p, d) => Math.hypot(p[0] - W.cam.x, p[1] - W.cam.y, p[2] - W.cam.z) < d;
  let broken = 0;
  const jolt = (t, a) => { jolts.push([t, a]); if (jolts.length > 3) jolts.shift(); };
  function shiver(t, c) {      // подскок и качание от последних толчков
    let h = 0, r = 0;
    for (const [t0, a] of jolts) {
      const u = t - t0 - Math.hypot(c.slot.p[0], (c.slot.p[1] - 1.2) * 0.5) * 0.07;
      if (u <= 0 || u > 1.5) continue;
      h += a * (c.slot.up ? 0.034 : 0.030) * Math.abs(Math.sin(u * 17 + (c.slot.up || 0))) * Math.exp(-u * 6.5);
      r += a * 0.12 * Math.sin(u * 21 + c.ph) * Math.exp(-u * 4);
    }
    return [h, r];
  }
  function dishes(t) {
    const smash = { n: 0, x: 0, y: 0, z: 0, r: 0 };
    for (const c of cast) {
      const w = c.it;
      if (c.st === 2) continue;
      w.near = close(w.p, 1.15);
      if (c.st === 0 && t < c.dep) {
        if (c === hat && t > T.SIT) { cup(t, c); continue; }
        const [h, r] = shiver(t, c), e = S(t, c.dep - 0.12, c.dep);
        if (!h && !r && !e) { if (c.moved) { c.moved = false; w.p = c.slot.p.slice(); w.q = c.q0; } continue; }
        c.moved = true;
        w.p = [c.slot.p[0], c.slot.p[1] + h, c.slot.p[2]];
        w.q = qMul(qAxis(c.ax[0], 0, c.ax[2], r + 0.06 * e * Math.sin(t * 60 + c.ph)), c.q0);
        continue;
      }
      if (c.st === 0) {
        c.st = 1;
        if (c === hat) { c.p0 = w.p.slice(); c.q0 = w.q; c.s0 = w.s; aimAt(c); }
      }
      const u = t - c.dep, k = Math.min(1, u / c.D), e = slide(k);
      w.p = [c.p0[0] + (c.L[0] - c.p0[0]) * e + c.bow * 4 * k * (1 - k), c.p0[1] + c.v0 * u - 0.5 * G9 * u * u, c.p0[2] + (c.L[2] - c.p0[2]) * e];
      w.q = qMul(qAxis(...c.ax, c.om * u), c.q0);
      w.s = mix(c.s0, c.s1, k);
      if (k < 1) continue;
      c.st = 2;
      w.on = false;
      smash.n++;
      smash.x += c.L[0];
      smash.y += c.L[1];
      smash.z += c.L[2];
      smash.r += kit.shapes[c.h].r;
      split(c, w.q);
    }
    if (!smash.n) return;
    broken += smash.n;
    for (const k of ['x', 'y', 'z', 'r']) smash[k] /= smash.n;
    say('smash', { ...smash, all: broken });
  }
  function split(c, q) {      // раскололась: обе половинки отскакивают каждая на своё место в горе
    for (const b of [c.a, c.b]) {
      const o = qRot(q, kit.shapes[c.h].sides[b.side].at), p = [c.L[0] + o[0] * c.s1, Math.max(c.L[1] + o[1] * c.s1, 0.03), c.L[2] + o[2] * c.s1], [p1, q1] = poses.get(b), d = vLen(vAdd(p, p1, -1));
      W.skin[b.i] = c.k;
      W.on[b.i] = 1;
      W.near[b.i] = g.vis.has(b) ? 1 : 0;
      chips.push({ b, p, q, p1, q1, t: F.t, d: 0.30 + d * 0.32 + R() * 0.16, h: 0.05 + 0.13 * R() + 0.12 * d });
    }
  }
  function halves(t) {
    for (let n = chips.length - 1; n >= 0; n--) {
      const c = chips[n], u = clamp((t - c.t) / c.d, 0, 1), p = vMix(c.p, c.p1, u);
      p[1] += c.h * 4 * u * (1 - u);
      if (u < 1) W.place(c.b, p, qLerp(c.q, c.q1, smooth(u)), W.size(c.b.h), 1);
      else {
        W.place(c.b, c.p1, c.q1, W.size(c.b.h), 0);
        if (c.b.known) W.skin[c.b.i] = c.b.k;
        chips.splice(n, 1);
      }
    }
    W.live = chips.length > 0;
    if (W.live) W.rev++;
  }
  // море вокруг горы. По бокам половинки сыплются с краёв полок уже битыми; дальше катится волна: каждая выныривает из уже
  // лёгшей посуды, прыгает к игроку, кувыркается и ложится на своё место
  const sea = Array.from({ length: W.slope.n }, (_, k) => {
    const i = W.slope.from + k, p1 = Array.from(W.P.slice(i * 3, i * 3 + 3)), dx = p1[0] * 0.75, dz = p1[2] + 2.9, D = Math.hypot(dx, dz), a = R() * 6.28;
    const c = { i, p1, q1: Array.from(W.Q.slice(i * 4, i * 4 + 4)), roll: p1[2] > HEAP.FRONT - 0.15, v: 0, h: 0, ax: [Math.cos(a), 0, Math.sin(a)], om: rnd(5, 12), done: false };
    if (c.roll) {
      const l = rnd(0.7, 1.25), t = 0.85 + 1.95 * Math.pow(clamp((D - 1.9) / 2.8, 0, 1), 0.9) + 0.25 * p1[1] + 0.14 * R();
      c.d = 0.50 + 0.22 * R();
      c.p = [p1[0] - dx / D * l, Math.max(0.02, p1[1] - 0.10), p1[2] - dz / D * l];
      c.h = 0.16 + 0.30 * R() * R();
      c.ax = [dz / D, 0, -dx / D];
      c.t = FALL + t - c.d * 0.8;
    } else {
      const row = RACK.Y[Math.min(TOP, Math.floor(R() * 3) + (p1[1] > 0.7 ? 2 : 0))];
      c.p = [Math.sign(p1[0]) * rnd(0.45, 1.0), Math.max(p1[1] + 0.1, row + rnd(0.03, 0.2)), rnd(-3.05, -2.9)];
      c.v = rnd(0.3, 1.1);
      c.d = (c.v + Math.sqrt(c.v * c.v + 2 * G9 * (c.p[1] - p1[1]))) / G9;
      c.t = FALL + 0.30 + 1.45 * clamp(p1[1] / 1.2, 0, 1) + 0.3 * R();
    }
    return c;
  }).sort((a, b) => a.t - b.t);
  const hops = (u) => (u < 0.55 ? 4 * u / 0.55 * (1 - u / 0.55) : u < 0.86 ? 1.1 * (u - 0.55) / 0.31 * (1 - (u - 0.55) / 0.31) : 0);
  let first = 0;
  function flood(t) {
    let on = 0, at = null;
    for (let k = first; k < sea.length; k++) {
      const c = sea[k];
      if (t < c.t) break;
      if (c.done) { if (k === first) first++; continue; }
      const u = Math.min(1, (t - c.t) / c.d), e = slide(u), i = c.i, q = c.d * u;
      W.on[i] = W.mv[i] = 1;
      W.air[i] = u < 1 ? 1 : 0;
      W.P[i * 3] = mix(c.p[0], c.p1[0], e);
      W.P[i * 3 + 1] = u === 1 ? c.p1[1] : c.roll ? mix(c.p[1], c.p1[1], Math.min(1, u * 2)) + c.h * hops(u) : c.p[1] + c.v * q - 0.5 * G9 * q * q;
      W.P[i * 3 + 2] = mix(c.p[2], c.p1[2], e);
      W.Q.set(u < 1 ? qMul(qAxis(...c.ax, c.om * (c.roll ? -(1 - u) * (1 - u) : q - c.d)), c.q1) : c.q1, i * 4);
      if (u === 1) { c.done = true; W.slope.on++; on++; if (R() < 1 / on) at = c.p1; }
    }
    if (on) say('spill', { n: on, x: at[0], y: at[1], z: at[2] });
  }
  // чашка-шляпа: под бабочкой качается, падает и надевается слону на макушку
  function cup(t, c) {
    const w = c.it, s = c.slot, cr = W.crown || [0, 1.43, -2.14], H = kit.shapes[c.h].hgt * 1.9;
    if (t < T.TIP) {
      const u = t - T.SIT, k = u / (T.TIP - T.SIT), a = 0.10 * Math.sin(u * 24) * (0.3 + k);
      w.p = [s.p[0], s.p[1] + Math.abs(a) * 0.03, s.p[2] + 0.02 * k * k];
      w.q = qMul(qAxis(1, 0, 0, a + 0.30 * k * k), c.q0);
    } else if (t < T.HAT) {
      const D = T.HAT - T.TIP, u = t - T.TIP, k = u / D, y1 = cr[1] + H, v = (y1 - s.p[1] + 0.5 * G9 * D * D) / D;
      w.p = [mix(s.p[0], cr[0] + 0.03, k), s.p[1] + v * u - 0.5 * G9 * u * u, mix(s.p[2] + 0.02, cr[2], smooth(k) * 0.4 + k * 0.6)];
      w.q = qMul(qAxis(1, 0, 0, 0.30 + (Math.PI - 0.30) * smooth(k * 1.05)), c.q0);
      w.s = mix(s.s, 1.9, k);
    } else {
      const u = t - T.HAT, hop = 0.05 * Math.abs(Math.sin(u * 13)) * Math.exp(-u * 9), off = S(t, FALL + 0.06, c.dep), lean = 0.16 + 0.10 * Math.sin(u * 15) * Math.exp(-u * 5) + 0.7 * off;
      w.p = [cr[0] + 0.03 + 0.16 * off, cr[1] + H + hop - 0.05 * off, cr[2] + 0.03 * off];
      w.q = qMul(qAxis(0, 0, 1, -lean), qMul(qAxis(1, 0, 0, Math.PI), c.q0));
      w.s = 1.9;
    }
  }

  // ---------- слон ----------
  // галоп: 0 — толчок задними, 0.25 — полёт, 0.5 — встал на передние, 0.75 — подобрал задние
  function run(ph) {
    const at = (d) => [Math.cos((ph + d) * 6.2831853), Math.sin((ph + d) * 6.2831853)], [c, s] = at(0);
    const arm = (d) => { const [a, b] = at(d); return -35 - 23 * a - 28 * b; }, leg = (d) => { const [a, b] = at(d); return 8 + 13.5 * a + 33.5 * b; };
    return { rx: 81 - 11 * c - 3 * s, aL: arm(-0.05), aR: arm(0.05), lL: leg(0.04), lR: leg(-0.04), hop: 0.13 * Math.pow(Math.max(0, Math.sin(ph * 6.2831853 - 0.12)), 1.2), nod: s, flap: c };
  }
  // высота таза, при которой самая низкая точка тела — подошва, ладонь или зад — касается пола
  function ground(o) {
    const c = Math.cos(o.rx * RAD), s = Math.sin(o.rx * RAD), turn = (y, z, oy, oz, a) => { const C = Math.cos(a * RAD), D = Math.sin(a * RAD), b = y - oy, e = z - oz; return [oy + b * C - e * D, oz + b * D + e * C]; };
    let lo = 9;
    const low = ([y, z]) => { lo = Math.min(lo, (y - 0.30) * c - (z + 0.10) * s); };
    for (const l of [o.lL, o.lR]) for (const y of [0.01, 0.37]) low(turn(y, 0.64 * o.ls, 0.20, 0, l));
    for (const a of [o.aL, o.aR]) for (const q of [[0.37, 0.20], [0.36, 0.41]]) if (o.palm < 0.5) low(turn(...turn(...turn(...q, 0.703, 0.007, a), 0.536, -0.051, o.cx * 0.6), 0.246, -0.094, o.cx * 0.4));
    for (const z of [-0.40, 0.10]) low([0.0, z]);
    low([0.16, -0.55]);
    return -lo;
  }
  function slon(t) {
    const o = {
      on: !full ? 2 : t < T.CRASH ? 0 : t < FALL + T.HIDE ? 1 : 2, x: 0, y: 0, z: T.HOME[1], ry: 0, rx: 0, rz: 0, sq: 0, ls: 1, lL: 0, lR: 0, aL: 0, aR: 0, palm: 1, cx: 0, cy: 0, hx: 0, hy: 0, hz: 0,
      ex: 5, ey: 0, cov: 0, ear: 0.15, drp: 0.3, lid: -0.14, sl: 0, joy: 0, tr: 'sad', k: 1, ty: 0, wave: 1.4, shake: 0, snap: 0, bare: full ? 1 : 0,
    };
    let hop = 0;
    if (o.on !== 1) { if (t >= T.HIT) o.bare = 0; return o; }
    if (t < T.CUT) {      // скачет на камеру и ловит хоботом бабочку, потом видит витрину и упирается всеми ногами, а ковёр скользит
      const u = Math.max(0, t - T.CRASH), q = run(0.16 + u / T.STRIDE), b = S(t, T.BRAKE, T.BRAKE + 0.24), n = 1 - b, w = Math.max(0, t - T.BRAKE), sw = Math.sin(u * 5.2);
      Object.assign(o, {
        ry: 180, z: 3.95 - (2.3 * u - 0.83 * w * w), x: 0.05 * Math.sin(u * 8.7) * n, rx: mix(q.rx, 36, b), rz: 3 * Math.sin(u * 8.7 + 1) * n, ls: mix(0.62, 0.86, b),
        lL: mix(q.lL, -14, b), lR: mix(q.lR, -4, b), aL: mix(q.aL, -46, b), aR: mix(q.aR, -53, b), palm: 0,
        hy: -9 * sw * n, hz: mix(5 * Math.sin(u * 8.7), 3 * Math.sin(u * 40), b), ear: mix(0.55 + 0.40 * q.flap, 1.05, b), joy: mix(1.2, -0.15, S(t, T.BRAKE - 0.03, T.BRAKE + 0.08)), lid: mix(-0.06, -0.2, b),
        tr: 'up', k: mix(0.80 + 0.12 * q.nod, 1, b), ty: -24 * sw * n, wave: 4, shake: 2.2 * b, ex: mix(-7, 6, b), ey: -15 * sw * n, drp: 0, snap: u < 0.03 ? 1 : 0,
      });
      o.cx = -0.34 * o.rx;
      o.hx = -0.66 * o.rx + mix(-6 + 6 * q.nod, -10, b);
      hop = q.hop * n;
    } else if (t < T.HIT) {      // едет на попе и крутится
      const k = (t - T.CUT) / (T.HIT - T.CUT), w = t * 17;
      Object.assign(o, {
        ry: 180 + 540 * k, z: mix(0.57, T.HOME[1] - 0.20, Math.pow(k, 0.94)), x: 0.10 * Math.sin(k * 3.1416), rx: -9, rz: 5 * Math.sin(w * 0.7),
        lL: -15 + 9 * Math.sin(w), lR: -15 - 9 * Math.sin(w), aL: -84 + 16 * Math.sin(w * 1.2), aR: -84 - 16 * Math.sin(w * 1.2), palm: 0,
        hx: -9, ear: 0.85 + 0.2 * Math.sin(w), tr: 'up', wave: 5, lid: -0.2, shake: 2, joy: -0.1, drp: 0,
      });
    } else {
      const k = t - T.HIT, e = Math.exp(-k * 7);
      Object.assign(o, { sq: 0.20 * Math.exp(-k * 8) * Math.cos(k * 21), z: T.HOME[1] - 0.20 * e * Math.cos(k * 9), rx: -9 * e * Math.cos(k * 12), lL: -40 * e * Math.cos(k * 10), lR: -34 * e * Math.cos(k * 11), palm: S(k, 0.10, 0.40), bare: 1 - S(k, 0, 0.14), cx: 8 * hump(k, 0, 0.05, 0.10, 0.45) });
      o.aL = o.aR = -84 * (1 - S(k, 0.0, 0.34));
      // зажмурился — открыл глаза — туда-сюда: неужели всё цело? — выдохнул
      const l = hump(k, 0.44, 0.57, 0.65, 0.77), r = hump(k, 0.67, 0.80, 0.88, 1.00), ph = hump(t, T.HIT + 0.92, T.HIT + 1.04, T.ZOOM, T.ZOOM + 0.10), sees = S(t, T.ZOOM, T.ZOOM + 0.10) * (1 - S(t, T.HAT - 0.03, T.HAT + 0.05)), h = t - T.HAT, on = h > 0 ? 1 : 0;
      o.hx = 13 * hump(k, 0, 0.05, 0.10, 0.42) + 5 * ph - 19 * sees + on * (11 * Math.exp(-h * 10) * Math.cos(h * 20) - 3);
      o.hy = -23 * l + 23 * r + 5 * sees;
      o.ey = -12 * l + 12 * r + (t > FALL ? 16 * Math.sin((t - FALL) * 30) : 0);
      o.lid = mix(k < 0.32 ? 1 : mix(1, -0.16, S(k, 0.32, 0.42)), 0.45, ph);
      if (h > -0.02 && h < 0.15) o.lid = 1;
      if (h > 0.15) o.lid = -0.2;
      o.ex = on ? 2 : 5;
      o.ear = 1.1 * Math.exp(-k * 9) + 0.12 + 0.35 * sees - 0.1 * ph;
      o.joy = 0.7 * ph + 1.0 * sees - 0.1;
      o.drp = 0.4 + 0.6 * ph;
      o.tr = k < 0.14 ? 'up' : sees > 0.5 ? 'glad' : k < 0.6 ? 'tuck' : 'sad';
      o.wave = 1.2 + sees;
      const cv = S(t, FALL + 0.14, FALL + 0.36);
      if (cv > 0) Object.assign(o, { cov: cv, hx: mix(o.hx, 12, cv), cx: 5 * cv, lid: mix(o.lid, 1, S(t, FALL + 0.2, FALL + 0.3)), tr: 'tuck', k: mix(1, 0.75, cv), ear: 0, drp: 0, joy: 0, ey: 0 });
    }
    o.y = ground(o) + hop - (t > T.CUT && t < T.HIT ? 0.035 : 0);
    return o;
  }

  // ---------- бабочка: [x, y, z, поворот, наклон, взмах, видна] ----------
  const perch = hat && hat.slot.p, land = hat && track([[T.ZOOM - 0.1, perch[0] - 0.31, perch[1] + 0.34, perch[2] + 0.31], [T.ZOOM + 0.14, perch[0] - 0.09, perch[1] + 0.24, perch[2] + 0.17], [T.SIT, perch[0], perch[1] + 0.085, perch[2]]]);
  const lead = track([[STILL - 0.1, 0.62, 1.95, 1.30], [FLY - 0.25, 0.20, 1.50, 0.95], [mix(FLY, OPEN, 0.45), -0.12, 0.78, 0.10], [mix(FLY, OPEN, 0.80), 0.10, 1.12, -0.85], [OPEN, 0.02, 1.46, -1.15], [OPEN + 0.35, -0.22, 1.72, -1.05], [END, -0.75, 2.10, -0.80]]);
  function wings(t) {
    const q = F.clock, f = [Math.sin(q * 5.3) * 0.045, Math.sin(q * 8.1) * 0.05, Math.cos(q * 4.4) * 0.04], flap = 0.25 + 0.95 * Math.abs(Math.sin(q * 15)), none = [0, -9, 0, 0, 0, 0, 0];
    if (t > STILL - 0.1) { const p = lead(t); return [p[0] + f[0], p[1] + f[1], p[2] + f[2], 0.6 * Math.sin(q * 1.7), 0.5, flap, t < END ? 1 : 0]; }
    if (!full) return none;
    if (t < T.CRASH) {
      const k = S(t, 0.1, T.CRASH - 0.1);
      return [0.30 * Math.sin(q * 0.9 + 0.4) + f[0] - 0.1 * k, 0.90 + 0.13 * Math.sin(q * 1.3) + f[1] + 1.22 * k, -2.3 + 0.12 * Math.cos(q) + f[2] + 0.25 * k, 0.6 * Math.sin(q * 0.7), 0.5, flap, 1];
    }
    if (t < T.CUT) {
      const u = t - T.CRASH, a = S(t, T.BRAKE - 0.12, T.BRAKE + 0.30);
      return [0.17 * Math.sin(u * 5.2 + 0.35) + f[0] * 0.5, 1.25 + 0.04 * Math.sin(u * 9) + f[1] * 0.6 + 1.1 * a, F.slon.z - 0.98 - 0.4 * a, Math.PI + 0.5 * Math.sin(u * 5.2 + 1.6), 0.5, flap, 1];
    }
    if (t < T.ZOOM) return none;
    if (t < T.SIT) { const p = land(t), k = 1 - S(t, T.SIT - 0.2, T.SIT); return [p[0] + f[0] * k, p[1] + f[1] * k, p[2] + f[2] * k, 0.5 * Math.sin(t), 0.45 * k, mix(1.1 + 0.2 * Math.sin(t * 6), flap, k), 1]; }
    if (t < T.TIP + 0.05) return [hat.it.p[0], hat.it.p[1] + 0.085, hat.it.p[2], 0.35, 0, 1.12 + 0.16 * Math.sin(t * 9), 1];
    const k = S(t, T.TIP, T.TIP + 0.5);
    return [mix(perch[0], 0.30, k) + f[0], perch[1] + 0.08 + 0.10 * k + f[1] + Math.max(0, t - FALL) * 0.9, mix(perch[2], -2.5, k) + f[2], 0.5 * Math.sin(t), 0.5, flap, t < FALL + 1 ? 1 : 0];
  }

  // ---------- доски и кирпичи ----------
  const bits = Array.from({ length: full ? 30 : 0 }, (_, n) => {
    const kind = n % 3, a = (n + R() * 0.8) / 30 * 6.2831853, c = Math.cos(a), e = Math.sin(a), far = rnd(0.62, 1.05), ax = [R() - 0.5, R() - 0.5, R() - 0.5], l = vLen(ax) || 1;
    return {
      p: [0.62 * c * far, 0.92 + 0.80 * e * far, rnd(3.0, 3.3)], v: [c * rnd(0.7, 1.9), e * rnd(0.5, 1.6) + rnd(0.7, 1.9), -rnd(1.8, 5.0)], q: qAxis(0.6, 0.64, 0.48, R() * 6), ax: ax.map((v) => v / l), om: rnd(6, 16),
      s: kind === 0 ? [rnd(0.06, 0.12), rnd(0.22, 0.46), 0.026] : kind === 1 ? [0.19, 0.062, 0.09] : [rnd(0.07, 0.15), rnd(0.06, 0.12), rnd(0.018, 0.030)], c: [kind, R(), 0],
    };
  });
  function debris(dt) {
    for (const b of bits) {
      b.v[1] -= G9 * dt;
      for (let c = 0; c < 3; c++) b.p[c] += b.v[c] * dt;
      b.q = qMul(qAxis(...b.ax, b.om * dt), b.q);
      if (b.p[1] < 0.03) { b.p[1] = 0.03; b.v[1] *= -0.32; b.v[0] *= 0.6; b.v[2] *= 0.6; b.om *= 0.5; }
    }
  }

  // ---------- камера: [t, x, y, z, поворот, наклон, угол для экрана 390 × 844] ----------
  let shots = [], quake = 0;
  const wide = () => Math.pow(0.462 / W.cam.asp, 0.62), lens = (f, k) => 2 * Math.atan(Math.tan(f * RAD / 2) * k) / RAD;
  function shoot() {
    const C = W.cam, e = W.viewOf('work'), now = (t) => [t, C.x, C.y, C.z, 0, C.pitch / RAD, lens(C.fov, 1 / wide())], work = [END, 0, e.y, e.z, 0, e.pitch / RAD, lens(e.fov, 1 / wide())];
    // обвал: волна посуды гонит камеру назад, потом проходит под ней. Тишина с высоты, вся лавка залита. И полёт над волнами к глазам слона
    const ruin = (a) => [99, track([...a,
      [FALL + 0.60, 0, 1.20, 0.10, 0, 0, 62], [FALL + 1.15, 0, 1.02, 0.80, 0, 2, 65], [FALL + 1.85, 0, 1.22, 1.72, 0, -5, 68], [STILL - 0.40, 0, 1.78, 2.50, 0, -13, 68], [FLY - 0.10, 0, 1.90, 2.64, 0, -15, 68],
      [mix(FLY, OPEN, 0.40), 0, 1.36, 1.62, 0, -11, 67], [mix(FLY, OPEN, 0.76), 0, 0.98, 0.42, 0, 1, 64], [OPEN + 0.12, 0, 1.30, -0.10, 0, -4, 60], work])];
    if (!full) { shots = [ruin([now(0), [FALL + 0.05, 0, 1.50, -0.05, 0, -6, 60]])]; return; }
    shots = [
      [T.CRASH, track([now(0), [0.80, 0, 1.16, -1.10, 0, 2, 58], [T.CRASH, 0, 2.02, -1.40, 0, -2, 55]])],
      [T.CUT, track([[T.CRASH, 0.06, 0.66, 1.05, 180, 3, 60], [T.CRASH + 0.40, 0.05, 0.66, 0.78, 180, 3, 60], [T.BRAKE, 0.0, 0.76, -0.62, 180, 2, 59], [T.CUT, 0, 0.98, -1.72, 180, 0, 57]])],
      [T.ZOOM, track([[T.CUT, 0, 0.50, 2.25, 0, 13, 66], [T.HIT, 0, 0.52, 0.80, 0, 16, 66], [T.HIT + 0.55, 0, 0.74, 0.05, 0, 13, 64], [T.ZOOM, 0, 0.82, -0.15, 0, 12, 63]])],
      [T.BACK, track([[T.ZOOM, perch[0] - 0.06, 2.46, -2.28, 0, -3, 45], [T.SIT, perch[0] - 0.03, 2.45, -2.32, 0, -3, 44], [T.BACK, perch[0] - 0.02, 2.44, -2.34, 0, -5, 44]])],
      ruin([[T.BACK, 0, 1.42, -0.32, 0, -3, 60], [T.HAT, 0, 1.38, -0.42, 0, -4, 59], [FALL + 0.15, 0, 1.38, -0.38, 0, -3, 60]]),
    ];
  }
  function camera(t, dt) {
    const [x, y, z, yaw, pitch, fov] = shots.find((q) => t < q[0])[1](t), C = W.cam, a = quake * quake * calm * (full && t > T.ZOOM && t < T.BACK ? 0.2 : 1);
    quake = Math.max(0, quake - dt * 2.2);
    C.x = x + Math.sin(t * 47) * 0.030 * a;
    C.y = y + Math.sin(t * 39 + 1) * 0.026 * a;
    C.z = z;
    C.yaw = yaw * RAD + Math.sin(t * 31) * 0.012 * a;
    C.pitch = pitch * RAD + Math.sin(t * 43 + 2) * 0.012 * a;
    C.fov = lens(fov, wide());
  }

  // ---------- события по времени ----------
  const cues = [], bang = (v) => { quake = Math.max(quake, v); }, cue = (t, f) => { cues.push([t, f]); };
  if (full) {
    T.STEPS.forEach((t, k) => cue(t, () => { jolt(t, T.LOUD[k]); bang(0.30 + 0.30 * T.LOUD[k]); say('step', { a: T.LOUD[k] }); }));
    cue(T.CRASH, () => { F.bits = bits; bang(1.25); say('crash'); });
    for (let k = 0; k < 3; k++) cue(T.CRASH + (0.5 - 0.16 + k) * T.STRIDE, () => { bang(0.62); say('hoof'); });
    cue(T.BRAKE, () => say('brake'));
    cue(T.CUT, () => { F.bits = []; say('slide'); });
    cue(T.HIT, () => { jolt(T.HIT, 2.3); bang(1.2); say('hit'); });
    cue(T.HIT + 0.95, () => say('phew'));
    cue(T.SIT, () => say('sit', { x: perch[0], y: perch[1], z: perch[2] }));
    cue(T.TIP, () => say('tip'));
    cue(T.HAT, () => { bang(0.3); say('hat'); });
    cue(FALL, () => { jolt(FALL, 1.3); bang(0.7); say('creak'); });
  } else {
    cue(0.02, () => say('achoo'));
    cue(FALL, () => { jolt(FALL, 1.6); bang(1.0); });
  }
  cue(FALL + T.ROWS[0], () => { F.fell = true; bang(1.2); say('fall'); });
  T.ROWS.forEach((t, row) => cue(FALL + t + 0.02, () => { bang(0.95 + 0.06 * row); say('row', { row, y: RACK.Y[row] }); }));
  cue(FALL + T.HIDE, () => say('hide'));
  cue(STILL, () => say('still'));
  cue(OPEN - 0.95, () => say('open'));      // уши расходятся секунду: глаза открыты как раз тогда, когда камера подлетела вплотную
  cue(LAND, () => say('fly'));
  cues.sort((a, b) => a[0] - b[0]);

  // ---------- такт ----------
  let next = 0, dry = false;
  const F = {
    T: { FALL, STILL, OPEN, LAND, END }, full, cast, on: false, done: false, fell: false, t: 0, clock: 0, slon: slon(0), fly: null, bits: [], rate: 1, song: 1, roar: 0,
    light: { c: 1, l: full ? 0 : 0.9, w: 1 }, bare: full ? 1 : 0, fill: 0, front: 0,
    start() {
      if (F.on || F.done) return;
      shoot();
      F.on = true;
      F.t = 0;
      say('start', { full });
    },
    step(dt) {
      F.clock += dt;
      if (!F.on) { W.idleCam(Math.min(dt, 0.033)); F.fly = wings(0); return; }
      const t = F.t += dt;
      while (next < cues.length && cues[next][0] <= t) cues[next++][1]();
      camera(t, dt);
      F.slon = slon(t);
      F.bare = F.slon.bare;
      dishes(t);
      halves(t);
      flood(t);
      if (t > OPEN && W.slope.moat && !dry) { dry = true; W.on.fill(0, W.slope.from, W.slope.from + W.slope.moat); W.rev++; }      // камера у самых глаз: подножия не видно, а в игре его в кадре не будет
      if (F.bits.length) debris(dt);
      F.fly = wings(t);
      F.rate = full && t > T.CRASH && t < T.CRASH + 0.36 ? mix(0.36, 1, S(t, T.CRASH + 0.18, T.CRASH + 0.36)) : 1;
      const f = t - FALL;
      F.song = f < 0 ? (full && t > T.CRASH ? 0 : 1) : t < OPEN ? 0 : 0.5;
      F.roar = f < 0 ? 0 : hump(f, 0.1, 0.6, X.STILL - 0.7, X.STILL + 0.1);      // гул лавины
      F.fill = !full || t < T.CRASH ? 0 : 1 - S(f, 0.2, 1.2);
      F.front = S(f, 0.6, X.STILL);
      const blink = f < 0.2 ? 1 : f < 1.5 ? clamp(0.62 + 0.34 * Math.sin(f * 23) * Math.sin(f * 9.1 + 1), 0.2, 1) : mix(0.62, 0.94, S(f, 1.5, X.OPEN));      // люстра мигает и снова горит
      F.light = { c: blink, l: full && t < T.CRASH ? 0 : 0.9, w: f < 0.25 ? 1 : f < 0.7 ? (Math.sin(f * 60) > 0 ? 0.8 : 0.15) : mix(0.15, 0.55, S(f, 0.7, X.OPEN)) };
      if (t >= END) F.finish();
    },
    skip() { if (!F.done) F.finish(); },
    finish() {      // мир стоит в обычном начале уровня, дальше ведёт игра
      F.on = false;
      F.done = F.fell = true;
      W.film = null;
      W.settle(poses);
      say('end');
    },
  };
  W.bare(cast.map((c) => c.it));
  W.film = F;
  return F;
};
