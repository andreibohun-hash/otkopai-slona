'use strict';
/* Заставка первого запуска: слон гонится за бабочкой, проламывает стену и врезается в витрину. Всё звенит, но стоит, — пока бабочка не садится на чашку. Рушится всё — и из всей посуды вырастает та самая гора уровня.
   Здесь только хореография, без three и DOM: целиком проверяется в test.mjs.
     const F = makeIntro(W)     после W.load(n): полки полны, горы и слона ещё нет — это титул первого запуска
     F.start(); F.skip()        пустить; закончить сразу. F.done — мир стоит в обычном начале уровня, дальше ведёт игра
   Каждый такт готовы: F.slon — поза слона (её принимает src/slon.js), F.fly — бабочка, F.bits — доски и кирпичи, F.light — свет, F.rate — скорость времени. События { e: 'film', k } уходят в W.ev. */
const FILM = {
  STEPS: [0.24, 0.68, 1.02, 1.30, 1.52], LOUD: [0.20, 0.34, 0.52, 0.74, 1.0],      // с: топот за дверью, чашки подпрыгивают всё выше
  CRASH: 1.72, BRAKE: 2.72, CUT: 3.32,               // проломил дверь — скачет на нас за бабочкой; увидел витрину, упёрся; камера смотрит ему вслед
  HIT: 3.96, ZOOM: 5.32, SIT: 5.64, TIP: 5.98,       // спиной в полки — всё звенит, но стоит; крупно верхняя полка: бабочка села на чашку; чашка качнулась
  BACK: 6.12, HAT: 6.44, FALL: 6.96, SPILL: 1.45,    // снова слон; чашка наделась на макушку; рушится всё — и сколько сыплется
  OPEN: 8.84, NAME: 8.96, END: 10.35,                // слон открыл глаза; название; игра
  STRIDE: 0.36, HOME: [0, -2.30],                    // шаг галопа, с; где он сядет: точка у таза
};
window.makeIntro = function (W) {
  const T = FILM, kit = W.kit, K = W.L.K, M = W.M, R = mulberry32(6061), rest = W.rest(), RAD = Math.PI / 180, G9 = 9.8, TOP = RACK.Y[5];
  const S = (t, a, b) => smooth((t - a) / (b - a)), hump = (t, a, b, c, d) => S(t, a, b) * (1 - S(t, c, d)), rnd = (a, b) => a + R() * (b - a), say = (k, o) => { W.ev.push(Object.assign({ e: 'film', k }, o)); };
  // ход по ключам [t, значения…]: плавная кривая через точки, на краях скорость ноль
  const track = (keys) => (t) => { let i = 0; while (i < keys.length - 2 && t > keys[i + 1][0]) i++; const a = keys[i], b = keys[i + 1], h = b[0] - a[0], u = clamp((t - a[0]) / h, 0, 1), p = keys[i - 1], n = keys[i + 2], u2 = u * u, u3 = u2 * u, o = []; for (let c = 1; c < a.length; c++) { const ma = p ? (b[c] - p[c]) / (b[0] - p[0]) : 0, mb = n ? (n[c] - a[c]) / (n[0] - a[0]) : 0; o.push((2 * u3 - 3 * u2 + 1) * a[c] + (u3 - 2 * u2 + u) * h * ma + (3 * u2 - 2 * u3) * b[c] + (u3 - u2) * h * mb); } return o; };

  // ---------- роли посуды: кто где стоит, когда упадёт и какие осколки даст ----------
  // Одинаковые куски одного узора меняются местами: вещь разлетается недалеко, а каждый осколок всё равно ложится точно на своё место в горе уровня.
  const cast = []; let hat = null;
  (function () {
    const slots = rackSlots(kit), free = kit.types.map(() => Array.from({ length: K }, () => [])), per = kit.shapes.map(() => Array(K).fill(0)); for (let i = 0; i < M; i++) free[W.ty[i]][W.ow[i]].push(i); for (const m of W.heap.items) per[m.h][m.k]++;
    { const h = kit.by.cup, k = per[h].findIndex((n) => n > 0); per[h][k]--; hat = { h, k, hat: 1, row: 5, up: 0, slot: { p: [0.106, TOP + 0.001, RACK.Z[1] - 0.052], q: qAxis(0, 1, 0, 0.7), s: 0.95 }, dep: T.FALL + 0.30, land: T.FALL + 0.72 }; cast.push(hat); }
    for (const name in slots) { const h = kit.by[name], rows = {}; for (const s of slots[name]) { let r = 0; while (r < 5 && RACK.Y[r + 1] <= s.p[1] + 0.002) r++; const X = rows[r] || (rows[r] = []), x = Math.round(s.p[0] * 50); let c = X.indexOf(x); if (c < 0) { c = X.length; X.push(x); } let k = (c + r) % K, n = 0; while (!per[h][k] && n++ < K) k = (k + 1) % K; if (!per[h][k]) continue; per[h][k]--;
      const y = s.p[1], dep = T.FALL + 0.06 + 0.085 * (5 - r) + 0.13 * Math.abs(s.p[0]) / RACK.X + 0.08 * R(); cast.push({ h, k, slot: s, row: r, up: Math.round((y - RACK.Y[r]) / 0.008), dep, land: dep + Math.sqrt(2 * Math.max(0.1, y - 0.55) / G9) + 0.06 }); } }
    const off = []; per.forEach((L, h) => L.forEach((n, k) => { while (n-- > 0) off.push({ h, k, slot: null }); })); shuffle(off, R); off.forEach((c, x) => { c.land = T.FALL + 0.42 + (T.SPILL - 0.42) * (x + R()) / off.length; cast.push(c); });
    cast.sort((a, b) => a.land - b.land); for (const c of cast) {
      const Y = kit.shapes[c.h], i0 = free[Y.pcs[0].t][c.k].shift(), x = rest[i0 * 7], z = rest[i0 * 7 + 2], sh = [i0]; let s = W.Z[i0]; for (let p = 1; p < Y.n; p++) { const L = free[Y.pcs[p].t][c.k]; let b = 0, d = 1e9; for (let q = 0; q < L.length; q++) { const i = L[q], e = Math.hypot(rest[i * 7] - x, rest[i * 7 + 2] - z) + 1.3 * Math.abs(i - i0) / M; if (e < d) { d = e; b = q; } } const i = L.splice(b, 1)[0]; sh.push(i); s += W.Z[i]; }
      c.sh = sh; c.L = [x, rest[i0 * 7 + 1] + 0.03, z]; c.s1 = s / Y.n; const a = R() * 6.2831853; c.ax = [Math.cos(a), rnd(-0.4, 0.4), Math.sin(a)]; { const l = Math.hypot(...c.ax); c.ax = c.ax.map((v) => v / l); } c.om = rnd(5, 12) * (R() < 0.5 ? -1 : 1); c.ph = R() * 6.28;
      if (c.slot) { c.p0 = c.hat ? null : c.slot.p; c.v0 = rnd(0.2, 0.9); c.q0 = c.slot.q; c.s0 = c.slot.s; } else { const w = R(), side = R() < 0.5 ? -1 : 1; c.q0 = qMul(qAxis(...c.ax, R() * 6.28), [0, 0, 0, 1]); c.s0 = c.s1; c.D = rnd(0.44, 0.62); c.p0 = w < 0.55 ? [x * 1.1 + rnd(-0.15, 0.15), 2.5 + R() * 0.6, z * 0.9 - 0.25 + rnd(-0.2, 0.2)] : [side * rnd(1.45, 1.8), rnd(1.5, 2.4), z - 0.1 + rnd(-0.3, 0.3)]; c.dep = c.land - c.D; }
      if (c.p0) aimAt(c); c.w = { on: !!c.slot, h: c.h, skin: W.skin[c.k], p: c.slot ? c.slot.p.slice() : [0, -9, 0], q: c.q0, s: c.s0, flash: 0, glow: 0 }; c.st = 0;
    }
  })();
  // бросок из p0 в L: сколько лететь и какая боковая дуга обходит слона
  function aimAt(c) { const y = Math.max(0.02, c.p0[1] - c.L[1]); if (c.slot) c.D = (c.v0 + Math.sqrt(c.v0 * c.v0 + 2 * G9 * y)) / G9; else c.v0 = (0.5 * G9 * c.D * c.D - y) / c.D; const dz = c.L[2] - c.p0[2], u = dz ? clamp((-2.35 - c.p0[2]) / dz, 0, 1) : 0, x = c.p0[0] + (c.L[0] - c.p0[0]) * u, t = u * c.D, h = c.p0[1] + c.v0 * t - 0.5 * G9 * t * t; c.bow = u > 0.02 && u < 0.98 && Math.abs(x) < 0.56 && h < 1.5 ? (Math.sign(x) || 1) * (0.62 - Math.abs(x)) / Math.max(0.3, 4 * u * (1 - u)) : 0; }

  // ---------- посуда на полках дребезжит, падает и бьётся ----------
  const jolts = []; const jolt = (t, a) => { jolts.push([t, a]); if (jolts.length > 3) jolts.shift(); };
  function dishes(t) {
    let n = 0, sx = 0, hard = 0; for (const c of cast) {
      if (c.st > 1) continue; const w = c.w;
      if (c.st === 0) {
        if (t < c.dep) { if (!c.slot) continue; if (c.hat) { cup(t, c); continue; } let h = 0, r = 0; for (const [t0, a] of jolts) { const u = t - t0 - Math.hypot(c.slot.p[0], (c.slot.p[1] - 1.2) * 0.5) * 0.07; if (u <= 0 || u > 1.5) continue; h += a * (0.030 + 0.0035 * c.up) * Math.abs(Math.sin(u * 17 + (c.up & 1))) * Math.exp(-u * 6.5); r += a * 0.12 * Math.sin(u * 21 + c.ph) * Math.exp(-u * 4); } const e = S(t, c.dep - 0.10, c.dep); if (!h && !r && !e) { if (c.moved) { c.moved = 0; w.p = c.slot.p.slice(); w.q = c.q0; } continue; } c.moved = 1; w.p[0] = c.slot.p[0]; w.p[1] = c.slot.p[1] + h; w.p[2] = c.slot.p[2]; w.q = qMul(qAxis(c.ax[0], 0, c.ax[2], r + 0.06 * e * Math.sin(t * 60 + c.ph)), c.q0); continue; }
        c.st = 1; w.on = true; if (c.hat) { c.p0 = w.p.slice(); c.q0 = w.q; aimAt(c); } c.t0 = c.dep;
      }
      const u = t - c.t0, k = Math.min(1, u / c.D); w.p[0] = c.p0[0] + (c.L[0] - c.p0[0]) * k + c.bow * 4 * k * (1 - k); w.p[1] = c.p0[1] + c.v0 * u - 0.5 * G9 * u * u; w.p[2] = c.p0[2] + (c.L[2] - c.p0[2]) * k; w.q = qMul(qAxis(...c.ax, c.om * u), c.q0); w.s = mix(c.s0, c.s1, k);
      if (k < 1) continue; c.st = 2; w.on = false; const Y = kit.shapes[c.h]; n++; sx += c.L[0]; hard += Y.r;
      c.sh.forEach((i, p) => { const a = qRot(w.q, Y.at[p]), P = [c.L[0] + a[0] * c.s1, Math.max(c.L[1] + a[1] * c.s1, 0.02), c.L[2] + a[2] * c.s1], d = Math.hypot(rest[i * 7] - P[0], rest[i * 7 + 2] - P[2]); W.fly(i, P, w.q, W.t, 0.32 + d * 0.32 + R() * 0.16, 0.05 + 0.15 * R() + 0.09 * d); });
    } if (n) say('smash', { n, x: sx / n, r: hard / n });
  }
  // чашка-шляпа: стоит с краю верхней полки, под бабочкой качается, падает и надевается слону на макушку
  function cup(t, c) {
    const w = c.w, s = c.slot, cr = W.crown || [0, 1.43, -2.14]; if (t < T.SIT) { let h = 0, r = 0; for (const [t0, a] of jolts) { const u = t - t0; if (u > 0 && u < 1.5) { h += a * 0.028 * Math.abs(Math.sin(u * 17)) * Math.exp(-u * 6.5); r += a * 0.10 * Math.sin(u * 19) * Math.exp(-u * 3); } } w.p = [s.p[0], s.p[1] + h, s.p[2]]; w.q = qMul(qAxis(0, 0, 1, r), c.q0); return; }
    if (t < T.TIP) { const u = t - T.SIT, k = u / (T.TIP - T.SIT), a = 0.10 * Math.sin(u * 24) * (0.3 + k); w.p = [s.p[0], s.p[1] + Math.abs(a) * 0.03, s.p[2] + 0.02 * k * k]; w.q = qMul(qAxis(1, 0, 0, a + 0.30 * k * k), c.q0); return; }
    const H = kit.shapes[c.h].hgt; if (t < T.HAT) { const D = T.HAT - T.TIP, u = t - T.TIP, k = u / D, z0 = s.p[2] + 0.02, y1 = cr[1] + H * 1.25, v = (y1 - s.p[1] + 0.5 * G9 * D * D) / D; w.p = [mix(s.p[0], cr[0] + 0.03, k), s.p[1] + v * u - 0.5 * G9 * u * u, mix(z0, cr[2], smooth(k) * 0.4 + k * 0.6)]; w.q = qMul(qAxis(1, 0, 0, 0.30 + (Math.PI - 0.30) * smooth(k * 1.05)), c.q0); w.s = mix(s.s, 1.25, k); return; }
    const u = t - T.HAT, hop = 0.05 * Math.abs(Math.sin(u * 13)) * Math.exp(-u * 9), slide = S(t, T.FALL + 0.12, c.dep), tl = 0.16 + 0.10 * Math.sin(u * 15) * Math.exp(-u * 5) + 0.7 * slide; w.p = [cr[0] + 0.03 + 0.16 * slide, cr[1] + H * 1.25 + hop - 0.05 * slide, cr[2] + 0.03 * slide]; w.q = qMul(qAxis(0, 0, 1, -tl), qMul(qAxis(1, 0, 0, Math.PI), c.q0)); w.s = 1.25;
  }

  // ---------- слон ----------
  // галоп: 0 — толчок задними, 0.25 — полёт, 0.5 — встал на передние, 0.75 — подобрал задние
  const run = (ph) => { const at = (d) => [Math.cos((ph + d) * 6.2831853), Math.sin((ph + d) * 6.2831853)], [c, s] = at(0), arm = (d) => { const [a, b] = at(d); return -35 - 23 * a - 28 * b; }, leg = (d) => { const [a, b] = at(d); return 8 + 13.5 * a + 33.5 * b; }; return { rx: 81 - 11 * c - 3 * s, aL: arm(-0.05), aR: arm(0.05), lL: leg(0.04), lR: leg(-0.04), hop: 0.13 * Math.pow(Math.max(0, Math.sin(ph * 6.2831853 - 0.12)), 1.2), nod: s, flap: c }; };
  // высота таза, при которой самая низкая точка тела — подошва, ладонь или зад — касается пола
  function ground(o) {
    const c = Math.cos(o.rx * RAD), s = Math.sin(o.rx * RAD), turn = (y, z, oy, oz, a) => { const C = Math.cos(a * RAD), D = Math.sin(a * RAD), b = y - oy, e = z - oz; return [oy + b * C - e * D, oz + b * D + e * C]; }; let lo = 9; const low = ([y, z]) => { lo = Math.min(lo, (y - 0.30) * c - (z + 0.10) * s); };
    for (const l of [o.lL, o.lR]) for (const y of [0.01, 0.37]) low(turn(y, 0.64 * o.ls, 0.20, 0, l)); for (const a of [o.aL, o.aR]) for (const q of [[0.37, 0.20], [0.36, 0.41]]) if (o.palm < 0.5) low(turn(...turn(...turn(...q, 0.703, 0.007, a), 0.536, -0.051, o.cx * 0.6), 0.246, -0.094, o.cx * 0.4)); for (const z of [-0.40, 0.10]) low([0.0, z]); low([0.16, -0.55]); return -lo;
  }
  function slon(t) {
    const o = { on: t < T.CRASH ? 0 : t < T.FALL + 0.42 ? 1 : 2, x: 0, y: 0, z: T.HOME[1], ry: 0, rx: 0, rz: 0, sq: 0, ls: 1, lL: 0, lR: 0, aL: 0, aR: 0, palm: 1, cx: 0, cy: 0, hx: 0, hy: 0, hz: 0, ex: 5, ey: 0, cov: 0, ear: 0.15, drp: 0.3, lid: -0.14, sl: 0, joy: 0, tr: 'sad', k: 1, ty: 0, wave: 1.4, shake: 0, snap: 0, bare: 1 }; let hop = 0;
    if (t < T.CUT) {      // скачет на камеру и ловит хоботом бабочку, потом видит витрину и упирается всеми ногами, а ковёр скользит
      const u = Math.max(0, t - T.CRASH), g = run(0.16 + u / T.STRIDE), b = S(t, T.BRAKE, T.BRAKE + 0.24), n = 1 - b, w = Math.max(0, t - T.BRAKE), sw = Math.sin(u * 5.2); o.ry = 180; o.z = 3.95 - (2.3 * u - 0.83 * w * w); o.x = 0.05 * Math.sin(u * 8.7) * n; o.rx = mix(g.rx, 36, b); o.ls = mix(0.62, 0.86, b); o.lL = mix(g.lL, -14, b); o.lR = mix(g.lR, -4, b); o.aL = mix(g.aL, -46, b); o.aR = mix(g.aR, -53, b); hop = g.hop * n; o.palm = 0; o.cx = -0.34 * o.rx; o.rz = 3 * Math.sin(u * 8.7 + 1) * n;
      o.hx = -0.66 * o.rx + mix(-6 + 6 * g.nod, -10, b); o.hy = -9 * sw * n; o.hz = mix(5 * Math.sin(u * 8.7), 3 * Math.sin(u * 40), b); o.ear = mix(0.55 + 0.40 * g.flap, 1.05, b); o.joy = mix(1.2, -0.15, S(t, T.BRAKE - 0.03, T.BRAKE + 0.08)); o.lid = mix(-0.06, -0.2, b); o.tr = 'up'; o.k = mix(0.80 + 0.12 * g.nod, 1, b); o.ty = -24 * sw * n; o.wave = 4; o.shake = 2.2 * b; o.ex = mix(-7, 6, b); o.ey = -15 * sw * n; o.drp = 0; o.snap = u < 0.03 ? 1 : 0;
    } else if (t < T.HIT) {      // едет на попе и крутится
      const k = (t - T.CUT) / (T.HIT - T.CUT), w = t * 17; o.ry = 180 + 540 * k; o.z = mix(0.57, T.HOME[1] - 0.20, Math.pow(k, 0.94)); o.x = 0.10 * Math.sin(k * 3.1416); o.rx = -9; o.rz = 5 * Math.sin(w * 0.7); o.lL = -15 + 9 * Math.sin(w); o.lR = -15 - 9 * Math.sin(w); o.aL = -84 + 16 * Math.sin(w * 1.2); o.aR = -84 - 16 * Math.sin(w * 1.2); o.palm = 0; o.hx = -9; o.ear = 0.85 + 0.2 * Math.sin(w); o.tr = 'up'; o.wave = 5; o.lid = -0.2; o.shake = 2; o.joy = -0.1; o.drp = 0;
    } else {
      const k = t - T.HIT, e = Math.exp(-k * 7); o.sq = 0.20 * Math.exp(-k * 8) * Math.cos(k * 21); o.z = T.HOME[1] - 0.20 * Math.exp(-k * 7) * Math.cos(k * 9); o.rx = -9 * e * Math.cos(k * 12); o.lL = -40 * e * Math.cos(k * 10); o.lR = -34 * e * Math.cos(k * 11); o.palm = S(k, 0.10, 0.40); o.aL = o.aR = -84 * (1 - S(k, 0.0, 0.34)); o.bare = 1 - S(k, 0, 0.14); o.cx = 8 * hump(k, 0, 0.05, 0.10, 0.45);
      // зажмурился — открыл глаза — туда-сюда: неужели всё цело? — выдохнул
      const l = hump(k, 0.44, 0.57, 0.65, 0.77), r = hump(k, 0.67, 0.80, 0.88, 1.00), ph = hump(t, T.HIT + 0.92, T.HIT + 1.04, T.ZOOM, T.ZOOM + 0.10), sees = S(t, T.ZOOM, T.ZOOM + 0.10) * (1 - S(t, T.HAT - 0.03, T.HAT + 0.05)), h = t - T.HAT, on = h > 0 ? 1 : 0;
      o.hx = 13 * hump(k, 0, 0.05, 0.10, 0.42) + 5 * ph - 19 * sees + on * (11 * Math.exp(-h * 10) * Math.cos(h * 20) - 3); o.hy = -23 * l + 23 * r + 5 * sees; o.ey = -12 * l + 12 * r + (t > T.FALL ? 16 * Math.sin((t - T.FALL) * 30) : 0); o.lid = k < 0.32 ? 1 : mix(1, -0.16, S(k, 0.32, 0.42)); o.lid = mix(o.lid, 0.45, ph); if (h > -0.02 && h < 0.15) o.lid = 1; if (h > 0.15) o.lid = -0.2; o.ex = on ? 2 : 5; o.ear = 1.1 * Math.exp(-k * 9) + 0.12 + 0.35 * sees - 0.1 * ph; o.joy = 0.7 * ph + 1.0 * sees - 0.1; o.drp = 0.4 + 0.6 * ph; o.tr = k < 0.14 ? 'up' : sees > 0.5 ? 'glad' : k < 0.6 ? 'tuck' : 'sad'; o.wave = 1.2 + sees;
      const cv = S(t, T.FALL + 0.14, T.FALL + 0.36); if (cv > 0) { o.cov = cv; o.hx = mix(o.hx, 12, cv); o.cx = 5 * cv; o.lid = mix(o.lid, 1, S(t, T.FALL + 0.2, T.FALL + 0.3)); o.tr = 'tuck'; o.k = mix(1, 0.75, cv); o.ear = 0; o.drp = 0; o.joy = 0; o.ey = 0; }
    }
    o.y = ground(o) + hop - (t > T.CUT && t < T.HIT ? 0.035 : 0); return o;
  }

  // ---------- бабочка, доски ----------
  const air = track([[T.ZOOM - 0.1, -0.20, TOP + 0.34, -2.72], [T.ZOOM + 0.14, 0.02, TOP + 0.24, -2.86], [T.SIT, hat.slot.p[0], TOP + 0.085, hat.slot.p[2]]]);
  function wings(t, C) {      // [x, y, z, поворот, наклон, взмах, видна]
    const q = F.clock, f = [Math.sin(q * 5.3) * 0.045, Math.sin(q * 8.1) * 0.05, Math.cos(q * 4.4) * 0.04], flap = 0.25 + 0.95 * Math.abs(Math.sin(q * 15)); if (t < T.CRASH) { const k = S(t, 0.1, T.CRASH - 0.1), c = F.clock; return [0.30 * Math.sin(c * 0.9 + 0.4) + f[0] - 0.1 * k, 0.90 + 0.13 * Math.sin(c * 1.3) + f[1] + 1.22 * k, -2.3 + 0.12 * Math.cos(c) + f[2] + 0.25 * k, 0.6 * Math.sin(c * 0.7), 0.5, flap, 1]; }
    if (t < T.CUT) { const u = t - T.CRASH, a = S(t, T.BRAKE - 0.12, T.BRAKE + 0.30); return [0.17 * Math.sin(u * 5.2 + 0.35) + f[0] * 0.5, 1.25 + 0.04 * Math.sin(u * 9) + f[1] * 0.6 + 1.1 * a, F.slon.z - 0.98 - 0.4 * a, Math.PI + 0.5 * Math.sin(u * 5.2 + 1.6), 0.5, flap, 1]; } if (t < T.ZOOM) return [0, -9, 0, 0, 0, 0, 0];
    if (t < T.SIT) { const p = air(t), k = 1 - S(t, T.SIT - 0.2, T.SIT); return [p[0] + f[0] * k, p[1] + f[1] * k, p[2] + f[2] * k, 0.5 * Math.sin(t), 0.45 * k, mix(1.1 + 0.2 * Math.sin(t * 6), flap, k), 1]; }
    if (t < T.TIP + 0.05) return [hat.w.p[0], hat.w.p[1] + 0.085, hat.w.p[2], 0.35, 0, 1.12 + 0.16 * Math.sin(t * 9), 1]; const u = t - T.TIP, k = S(u, 0, 0.5); return [mix(hat.slot.p[0], 0.30, k) + f[0], TOP + 0.08 + 0.10 * k + f[1] + Math.max(0, t - T.FALL) * 0.9, mix(hat.slot.p[2], -2.5, k) + f[2], 0.5 * Math.sin(t), 0.5, flap, t < T.FALL + 1 ? 1 : 0];
  }
  const bits = Array.from({ length: 30 }, (_, n) => { const d = n % 3, a = (n + R() * 0.8) / 30 * 6.2831853, c = Math.cos(a), e = Math.sin(a), far = rnd(0.62, 1.05); return { p: [0.62 * c * far, 0.92 + 0.80 * e * far, rnd(3.0, 3.3)], v: [c * rnd(0.7, 1.9), e * rnd(0.5, 1.6) + rnd(0.7, 1.9), -rnd(1.8, 5.0)], q: qAxis(0.6, 0.64, 0.48, R() * 6), ax: [R() - 0.5, R() - 0.5, R() - 0.5], om: rnd(6, 16), s: d === 0 ? [rnd(0.06, 0.12), rnd(0.22, 0.46), 0.026] : d === 1 ? [0.19, 0.062, 0.09] : [rnd(0.07, 0.15), rnd(0.06, 0.12), rnd(0.018, 0.030)], c: [d, R(), 0] }; }); for (const b of bits) { const l = Math.hypot(...b.ax) || 1; b.ax = b.ax.map((v) => v / l); }
  function debris(dt) { for (const b of bits) { b.v[1] -= G9 * dt; for (let c = 0; c < 3; c++) b.p[c] += b.v[c] * dt; b.q = qMul(qAxis(...b.ax, b.om * dt), b.q); if (b.p[1] < 0.03) { b.p[1] = 0.03; b.v[1] *= -0.32; b.v[0] *= 0.6; b.v[2] *= 0.6; b.om *= 0.5; } } }

  // ---------- камера: [t, x, y, z, поворот, наклон, угол] ----------
  let c0, quake = 0; const shots = [];
  function shoot() { const C = W.cam, e = W.poseOf('work'), k = Math.pow(0.462 / C.asp, 0.62), raw = (f) => 2 * Math.atan(Math.tan(f * RAD / 2) / k) / RAD, st = PLAY.VIEW.title; c0 = [0, C.x, C.y, C.z, 0, C.pitch / RAD, raw(C.fov)];
    shots.push([T.CRASH, track([c0, [0.82, 0, 1.82, -0.75, 0, -7, 58], [T.CRASH, 0, 1.84, -1.45, 0, -2, 54]])],
      [T.CUT, track([[T.CRASH, 0.06, 0.66, 1.05, 180, 3, 60], [T.CRASH + 0.40, 0.05, 0.66, 0.78, 180, 3, 60], [T.BRAKE, 0.0, 0.76, -0.62, 180, 2, 59], [T.CUT, 0, 0.98, -1.72, 180, 0, 57]])],
      [T.ZOOM, track([[T.CUT, 0, 1.16, 2.30, 0, -10, 60], [T.HIT, 0, 1.20, 0.72, 0, -8, 60], [T.HIT + 0.55, 0, 1.36, -0.04, 0, -7, 60], [T.ZOOM, 0, 1.40, -0.24, 0, -5, 60]])],
      [T.BACK, track([[T.ZOOM, 0.05, 2.50, -2.28, 0, -3, 45], [T.SIT, 0.08, 2.49, -2.32, 0, -3, 44], [T.BACK, 0.09, 2.48, -2.34, 0, -5, 44]])],
      [99, track([[T.BACK, 0, 1.42, -0.32, 0, -3, 60], [T.HAT, 0, 1.38, -0.42, 0, -4, 59], [T.FALL + 0.1, 0, 1.40, -0.40, 0, -4, 59], [T.FALL + 0.75, 0, 1.70, 0.22, 0, -16, 62], [T.OPEN - 0.3, 0, st.y, st.z, 0, st.pitch, st.fov], [T.END, 0, e.y, e.z, 0, e.pitch / RAD, raw(e.fov)]])]); }
  function camera(t, dt) {
    const s = shots.find((q) => t < q[0]) || shots[shots.length - 1], [x, y, z, yaw, pitch, fov] = s[1](t), C = W.cam; quake = Math.max(0, quake - dt * 2.2); const a = quake * quake * (matchCalm ? 0.4 : 1) * (t > T.ZOOM && t < T.BACK ? 0.2 : 1), last = S(t, T.END - 0.8, T.END), k = Math.pow(0.462 / C.asp, 0.62); C.x = x + Math.sin(t * 47) * 0.030 * a + Math.sin(W.t * 0.31) * 0.006 * last; C.y = y + Math.sin(t * 39 + 1) * 0.026 * a; C.z = z; C.yaw = yaw * RAD + Math.sin(t * 31) * 0.012 * a - Math.sin(W.t * 0.31) * 0.0021 * last; C.pitch = pitch * RAD + Math.sin(t * 43 + 2) * 0.012 * a; C.fov = 2 * Math.atan(Math.tan(fov * RAD / 2) * k) / RAD;
  }
  const matchCalm = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---------- события по времени ----------
  const bang = (t, a) => { jolt(t, a); }, cues = []; T.STEPS.forEach((t, k) => cues.push([t, () => { bang(t, T.LOUD[k]); quake = Math.max(quake, 0.30 + 0.30 * T.LOUD[k]); say('step', { a: T.LOUD[k] }); }]));
  cues.push([T.CRASH, () => { F.bits = bits; quake = 1.25; say('crash'); }]); for (let k = 0; k < 3; k++) cues.push([T.CRASH + (0.5 - 0.16 + k) * T.STRIDE, () => { quake = Math.max(quake, 0.62); say('hoof', { z: F.slon.z }); }]);
  cues.push([T.BRAKE, () => say('brake')], [T.CUT, () => { F.bits = []; say('slide'); }], [T.HIT, () => { bang(T.HIT, 2.3); quake = 1.2; say('hit'); }], [T.HIT + 0.95, () => say('phew')], [T.SIT, () => say('sit')], [T.TIP, () => say('tip')], [T.HAT, () => { quake = Math.max(quake, 0.3); say('hat'); }], [T.FALL, () => { bang(T.FALL, 1.3); quake = 0.7; say('creak'); }], [T.FALL + 0.16, () => { quake = 1.5; W.coreT = [W.t + 0.25, T.SPILL]; say('fall'); }], [T.FALL + 0.6, () => { quake = Math.max(quake, 1.0); }], [T.FALL + 1.1, () => { quake = Math.max(quake, 0.8); }], [T.FALL + 0.42, () => say('hide')], [T.OPEN, () => { say('open'); }], [T.NAME, () => say('name')]); cues.sort((a, b) => a[0] - b[0]);
  // образцы высыпаются последними, как и при обычном начале уровня
  function samples() { for (let i = M; i < W.N; i++) { if (W.L.P[i - M].l > W.S.g) continue; const o = i * 7, a = R() * 6.28; W.fly(i, [rest[o] * 0.8 + rnd(-0.25, 0.25), rest[o + 1] + rnd(1.4, 2.2), rest[o + 2] - 0.2], qMul(qAxis(Math.cos(a), 0, Math.sin(a), rnd(2, 4)), [rest[o + 3], rest[o + 4], rest[o + 5], rest[o + 6]]), W.t + R() * 0.16, 0.5 + R() * 0.12, 0); } } cues.push([T.FALL + T.SPILL - 0.1, samples]); cues.sort((a, b) => a[0] - b[0]);

  let cue = 0; const F = {
    T, cast, on: false, done: false, t: 0, clock: 0, slon: slon(0), fly: null, bits: [], rate: 1, song: 1, light: { c: 1, l: 0, w: 1 }, bare: 1, fill: 0, get desk() { return F.t > T.HIT + 0.6; },
    start() { if (F.on) return; shoot(); F.on = true; F.t = 0; F.t0 = W.t; say('start'); },
    step(dt, aim) {
      F.clock += dt; if (!F.on) { aim(Math.min(dt, 0.033)); F.fly = wings(0, W.cam); return; } const t = F.t += dt; while (cue < cues.length && cues[cue][0] <= t) cues[cue++][1](); camera(t, dt); F.slon = slon(t); dishes(t); if (F.bits.length) debris(dt); F.fly = wings(t, W.cam);
      F.rate = t > T.CRASH && t < T.CRASH + 0.36 ? mix(0.36, 1, S(t, T.CRASH + 0.18, T.CRASH + 0.36)) : 1; F.song = t < T.CRASH ? 1 : t < T.OPEN ? 0 : 0.5;
      const f = t - T.FALL; F.light.c = f < 0.2 ? 1 : f < 1.3 ? clamp(0.62 + 0.34 * Math.sin(f * 23) * Math.sin(f * 9.1 + 1), 0.2, 1) : mix(0.62, 0.70, S(f, 1.3, 1.8)); F.light.l = t < T.CRASH ? 0 : mix(1, 0.12, S(f, 0.3, 1.4)); F.bare = F.slon.bare; F.fill = t < T.CRASH ? 0 : 1 - S(f, 0.2, 1.2); F.light.w = f < 0.25 ? 1 : f < 0.6 ? (Math.sin(f * 60) > 0 ? 0.8 : 0.15) : 0; if (t >= T.END) F.finish();
    },
    skip() { if (!F.done) { F.finish(); } },
    finish() { F.on = false; F.done = true; W.film = null; W.settle(); say('end'); },
  };
  W.bare(); W.wholes = cast.map((c) => c.w); W.film = F; return F;
};
