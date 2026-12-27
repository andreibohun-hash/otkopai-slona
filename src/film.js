'use strict';
/* Заставка: из полных полок вырастает та самая гора, которую потом разбирают. Только хореография, без DOM и three.
   Полная (первый запуск). Топот за спиной, камера оборачивается к южной стене: удар, ещё удар, по обоям бегут трещины, вываливается
   кусочек — и в дырочку влетает бабочка. Тишина. Слон проламывает стену насквозь и скачет за бабочкой на нас. Его глазами: посуда!
   Упирается пятками, лапы мельницей, ковёр собирается гармошкой. Встал! И тут ковёр распрямляется и выстреливает им: волчком —
   спиной в полки. Стена посуды кренится туда и сюда, слон водит за ней глазами. Устояла. Вытер лоб хоботом, выдохнул — и бабочка
   садится на чашку… Рушится полка за полкой, лавка залита от стены до стены. Тишина. Бугор шевелится: хобот-перископ, бабочка
   садится ему на кончик — и выскакивает голова с чашкой на макушке. Чашка соскальзывает, раскалывается
   перед ним, и эти две половинки — первая пара игрока: камера без склейки приходит в рабочий кадр.
   Короткая (следующие уровни и «Заново»): слон сидит у полных полок и чихает; конец тот же, но без чашки.
     const F = makeFilm(W, полная)      после W.load: полки полны, горы ещё нет
     F.start(); F.skip()
   Каждый такт готовы: F.slon — поза слона (src/slon.js), F.wall — стена (src/wall.js), F.rug и F.sway — ковёр и полки (src/props.js),
   F.fly — бабочка, F.bits — мелкие обломки, F.light, F.rate — скорость времени. События уходят в W.ev: { e: 'film', k: 'crash' | … } */
const FILM = {
  STEPS: [0.20, 0.56], LOUD: [0.35, 0.70],           // с: топот за спиной, чашки подпрыгивают
  TURN: [0.64, 1.00],                                // камера оборачивается к южной стене
  KNOCKS: [1.16, 1.66],                              // удары снаружи; на втором вываливается кусочек, и в дырочку влетает бабочка
  CRASH: 2.52, SLOW: 0.34,                           // пролом; сколько секунд заставки он идёт медленно
  EYES: 3.30, BRAKE: 3.72, SHELF: 4.12, STOP: 4.58,  // его глазами; тормозит; то же с полки, сквозь кружки; встал!
  TRIP: 4.84, HIT: 5.48,                             // ковёр распрямился и выстрелил им; спиной в полки
  CALM: 7.14, ZOOM: 7.92, SIT: 8.24, TIP: 8.56,      // полки встали, «фух»; крупно верхняя полка: бабочка села на чашку; чашка качнулась
  BACK: 8.70, HAT: 9.02, FALL: 9.52,                 // снова слон; чашка наделась на макушку; рушится всё
  ACHOO: 1.44,                                       // короткая: от вдоха до «апчхи», тогда всё и рушится
  // дальше — секунды после начала обвала
  ROWS: [0.16, 0.62, 1.00, 1.32, 1.60, 1.84, 2.06],  // когда срывается каждая полка, снизу вверх: каждая следующая высыпается сверху
  HIDE: 0.42,                                        // слона засыпало с головой
  // легла последняя; камера полетела к бугру; высунулся хобот; вынырнула голова; чашка соскользнула; игра
  FULL: { STILL: 3.10, DIVE: 3.60, PERI: 3.98, UP: 4.94, DROP: 5.88, END: 7.10 },
  SHORT: { STILL: 3.00, DIVE: 3.30, PERI: 3.45, UP: 4.12, DROP: 0, END: 5.20 },
  STRIDE: 0.36, SPEED: 3.3, FROM: 4.42, HOME: [0, -2.30],      // шаг галопа, с; м/с; откуда бежит; где он сядет: точка у таза
  SINK: 0.58, COVER: 60,                             // на сколько слон проваливается под посуду; сколько половинок лежит у него на голове
};
const leanOf = (y) => Math.pow(Math.max(0, y - 0.6) / 1.9, 1.2);      // полки качаются дугой: верх уходит дальше всех; та же формула в VS_PROP
window.makeFilm = function (W, full) {
  // пара, которую в конце принесёт чашка с макушки: обе половинки на виду. Нет ни одной — вместо полной идёт короткая
  const first = full ? W.best(['cup', 'mug', 'bowl']) || W.best() : null;
  W.first = first;
  full = !!first;
  const T = FILM, X = full ? T.FULL : T.SHORT, FALL = full ? T.FALL : T.ACHOO, [STILL, PERI, DIVE, UP, END] = ['STILL', 'PERI', 'DIVE', 'UP', 'END'].map((k) => FALL + X[k]), DROP = X.DROP ? FALL + X.DROP : 1e9;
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
  let hat = null;
  kit.shapes.forEach((Y, h) => {
    const mine = first && first[0].h === h, side = (s) => [...poses.keys()].filter((b) => b.h === h && b.side === s && !(mine && first.includes(b))), A = side(0), B = side(1), at = (b) => poses.get(b)[0];
    // половинки одной вещи лежат в горе недалеко друг от друга; видимым нужен один узор, у скрытой он ещё не решён
    const cost = (a, b) => { const p = at(a), q = at(b); return Math.hypot(p[0] - q[0], (p[1] - q[1]) * 1.6, p[2] - q[2]) + (a.known && b.known && a.k !== b.k ? 9 : 0); };
    const mate = B.slice(0, A.length);
    for (let i = 0; i < A.length; i++) for (let j = i; j < mate.length; j++) if (cost(A[i], mate[j]) < cost(A[i], mate[i])) [mate[i], mate[j]] = [mate[j], mate[i]];
    for (let k = 0; k < A.length * 160; k++) {
      const i = Math.floor(R() * A.length), j = Math.floor(R() * A.length);
      if (i !== j && cost(A[i], mate[j]) + cost(A[j], mate[i]) < cost(A[i], mate[i]) + cost(A[j], mate[j])) [mate[i], mate[j]] = [mate[j], mate[i]];
    }
    const land = (a, b) => { const p = at(a), q = at(b); return [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2 + 0.03, (p[2] + q[2]) / 2]; };
    const pairs = A.map((a, i) => ({ a, b: mate[i], L: land(a, mate[i]) })).sort((x, y) => x.L[1] - y.L[1]);
    const slots = W.shelves.slots[h].slice(0, pairs.length + (mine ? 1 : 0)).sort((x, y) => x.row - y.row);
    if (mine) {      // чашка-шляпа стоит на верхней полке чуть правее середины
      const s = slots.reduce((x, y) => (y.row > x.row || (y.row === x.row && Math.abs(y.p[0] - 0.11) < Math.abs(x.p[0] - 0.11)) ? y : x)), [a, b] = first[0].side ? [first[1], first[0]] : first;
      slots.splice(slots.indexOf(s), 1);
      cast.push(hat = { h, slot: s, a, b, L: land(a, b), k: a.k });
    }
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
  for (const c of cast) {
    const a = R() * 6.2831853, y = rnd(-0.4, 0.4), l = Math.hypot(1, y);
    c.ax = [Math.cos(a) / l, y / l, Math.sin(a) / l];
    c.om = rnd(5, 11) * (R() < 0.5 ? -1 : 1);
    c.ph = R() * 6.28;
    c.p0 = c.slot.p;
    c.q0 = c.slot.q;
    c.s0 = c.slot.s;
    c.s1 = W.size(c.h);
    c.v0 = c === hat ? 0.6 : rnd(0.2, 0.9);
    c.dep = c === hat ? DROP : FALL + T.ROWS[c.slot.row] + 0.16 * Math.abs(c.slot.p[0]) / RACK.X + 0.10 * R();
    c.loose = rnd(0.35, 1);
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
    c.bow = c !== hat && u > 0.02 && u < 0.98 && Math.abs(x) < 0.56 && h < 1.5 ? (Math.sign(x) || 1) * (0.62 - Math.abs(x)) / Math.max(0.3, 4 * u * (1 - u)) : 0;
  }
  // Слона засыпает с головой: половинки из глубины горы, которых в игре не видно, сперва ложатся куполом над ним,
  // а когда он выныривает, разлетаются на свои места
  const seat = new Map(), HEAD = [0, 1.00, -2.00];
  {
    const dist = (b) => { const p = poses.get(b)[0]; return Math.hypot(p[0], p[1] - 0.9, p[2] + 2.0); };
    const deep = [...poses.keys()].filter((b) => !g.vis.has(b) && !(first && first.includes(b))).sort((x, y) => dist(x) - dist(y));
    for (let i = 0; seat.size < T.COVER && i < 400 && deep.length; i++) {
      const y = 1 - (i + 0.5) / 50, r = Math.sqrt(Math.max(0, 1 - y * y)), a = i * 2.39996323;
      if (y < -0.75) break;
      const d = [Math.cos(a) * r, y, Math.sin(a) * r];
      if (d[2] < (y > 0.4 ? -0.45 : 0.10)) continue;
      const ax = [R() - 0.5, R() - 0.5, R() - 0.5], l = vLen(ax) || 1;
      seat.set(deep.shift(), { d, p: [HEAD[0] + d[0] * 0.35, HEAD[1] + d[1] * 0.33, HEAD[2] + d[2] * 0.31], q: qAxis(...ax.map((v) => v / l), R() * 6.28), ph: R() * 6.28 });
    }
  }

  // ---------- посуда дребезжит, качается, падает и раскалывается ----------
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
  // куда ушёл верх полок: после удара спиной стена посуды качается туда и сюда, а перед обвалом кренится на слона
  function swayAt(t) {
    const u = t - T.HIT, k = full && u > 0 && t < T.ZOOM ? S(u, 0, 0.12) * (1 - S(u, 1.10, T.CALM - T.HIT)) : 0, w = u * 6.2831853 * 1.12, f = t - FALL, tip = S(f, -0.10, 0.45) * (1 - S(f, 1.6, 2.5));
    const x = 0.165 * k * Math.sin(w) + 0.02 * tip * Math.sin(f * 21);
    return [x, 0.075 * k * (0.25 + Math.sin(w * 0.5 + 0.5)) + 0.13 * tip, x * 1.15];
  }
  function dishes(t) {
    const smash = { n: 0, x: 0, y: 0, z: 0, r: 0 }, [X1, Z1, ROLL] = F.sway = swayAt(t), [X0, Z0] = swayAt(t - 0.13), swing = X1 || Z1 || X0 || Z0;
    for (const c of cast) {
      const w = c.it;
      if (c.st === 2) continue;
      w.near = close(w.p, 1.15);
      if (c.st === 0 && t < c.dep) {
        if (c === hat && full && t > T.SIT) { cup(t, c); continue; }
        let [h, r] = shiver(t, c);
        const e = S(t, c.dep - 0.12, c.dep), s = c.slot.p;
        if (!h && !r && !e && !swing) { if (c.moved) { c.moved = false; w.p = s.slice(); w.q = c.q0; } continue; }
        c.moved = true;
        // вещь отстаёт от полки: скользит и кренится, а потом догоняет
        const l = leanOf(s[1]), dx = (X0 - X1) * l * c.loose, dz = (Z0 - Z1) * l * c.loose, spin = c === hat && full ? hump(t, T.HIT, T.HIT + 0.05, T.HIT + 1.0, T.HIT + 2.15) : 0;
        h += Math.abs(dx) * 0.10 * Math.abs(Math.sin(t * 19 + c.ph));
        w.p = [s[0] + X1 * l + dx * 0.55, s[1] + h - ROLL * l * (s[0] + dx * 0.55), s[2] + Z1 * l + dz * 0.55 + 0.02 * spin];
        w.q = qMul(qMul(qAxis(0, 0, 1, dx * 2.1 - ROLL * l), qAxis(c.ax[0], 0, c.ax[2], r + 0.06 * e * Math.sin(t * 60 + c.ph))), c.q0);
        if (spin) {      // та самая чашка на краю крутится на донышке, пока все не успокоились
          const a = t * 17 + 2 * (t - T.HIT) * (t - T.HIT);
          w.q = qMul(qAxis(Math.cos(a), 0, Math.sin(a), 0.30 * spin), w.q);
          w.p[1] += 0.022 * spin;
        }
        continue;
      }
      if (c.st === 0) {
        c.st = 1;
        if (c.moved) { c.p0 = w.p.slice(); c.q0 = w.q; c.s0 = w.s; aimAt(c); }
        if (c === hat) say('drop', { x: w.p[0], y: w.p[1], z: w.p[2] });
      }
      const u = t - c.dep, k = Math.min(1, u / c.D), e = c === hat ? k : slide(k);
      w.p = [c.p0[0] + (c.L[0] - c.p0[0]) * e + c.bow * 4 * k * (1 - k), c.p0[1] + c.v0 * u - 0.5 * G9 * u * u, c.p0[2] + (c.L[2] - c.p0[2]) * e];
      w.q = qMul(qAxis(...c.ax, c.om * u), c.q0);
      w.s = mix(c.s0, c.s1, k);
      if (k < 1) continue;
      c.st = 2;
      w.on = false;
      if (c === hat) {
        say('first', { x: c.L[0], y: c.L[1], z: c.L[2] });
        for (const b of [c.a, c.b]) W.flash[b.i] = 1;
      } else {
        smash.n++;
        smash.x += c.L[0];
        smash.y += c.L[1];
        smash.z += c.L[2];
        smash.r += kit.shapes[c.h].r;
      }
      split(c, w.q);
    }
    if (!smash.n) return;
    broken += smash.n;
    for (const k of ['x', 'y', 'z', 'r']) smash[k] /= smash.n;
    say('smash', { ...smash, all: broken + (hat ? 1 : 0) });
  }
  function split(c, q) {      // раскололась: обе половинки отскакивают каждая на своё место в горе
    for (const b of [c.a, c.b]) {
      const o = qRot(q, kit.shapes[c.h].sides[b.side].at), p = [c.L[0] + o[0] * c.s1, Math.max(c.L[1] + o[1] * c.s1, 0.03), c.L[2] + o[2] * c.s1], over = seat.get(b), [p1, q1] = over ? [over.p, over.q] : poses.get(b), d = vLen(vAdd(p, p1, -1));
      W.skin[b.i] = c.k;
      W.on[b.i] = 1;
      W.near[b.i] = g.vis.has(b) || c === hat ? 1 : 0;
      chips.push({ b, p, q, p1, q1, t: F.t, d: 0.30 + d * 0.32 + R() * 0.16, h: 0.05 + 0.13 * R() + 0.12 * d, out: null });
    }
  }
  function halves(t) {
    for (let n = chips.length - 1; n >= 0; n--) {
      const c = chips[n], u = clamp((t - c.t) / c.d, 0, 1), p = vMix(c.p, c.p1, u);
      p[1] += c.h * 4 * u * (1 - u);
      if (c.out) for (let e = 0; e < 3; e++) p[e] += c.out[e] * 4 * u * (1 - u);
      if (u < 1) W.place(c.b, p, c.flip ? qMul(qAxis(...c.flip, 12.566 * u), c.q1) : qLerp(c.q, c.q1, smooth(u)), W.size(c.b.h), 1);
      else {
        W.place(c.b, c.p1, c.q1, W.size(c.b.h), 0);
        if (c.b.known) W.skin[c.b.i] = c.b.k;
        chips.splice(n, 1);
      }
    }
    // купол над слоном: шевелится, когда под ним пошёл хобот
    if (t > PERI - 0.35 && t < UP) {
      const a = S(t, PERI - 0.35, PERI + 0.1) * (0.35 + 0.65 * S(t, UP - 0.3, UP));
      for (const [b, s] of seat) {
        const near = 1 - Math.min(1, Math.hypot(s.d[0], s.d[2] - 0.2) * 0.8), k = a * (0.35 + near), q = Math.sin(t * 23 + s.ph);
        W.place(b, [s.p[0] + s.d[0] * 0.05 * k + 0.008 * k * q, s.p[1] + 0.06 * k + 0.010 * k * Math.abs(q), s.p[2] + s.d[2] * 0.05 * k], qMul(qAxis(0.6, 0, 0.8, 0.10 * k * q), s.q), W.size(b.h), 0);
      }
      W.rev++;
    }
    W.live = chips.length > 0;
    if (W.live) W.rev++;
  }
  function burst(t) {      // голова вынырнула: купол разлетается во все стороны и ссыпается в гору
    for (const [b, s] of seat) {
      const [p1, q1] = poses.get(b), k = rnd(0.35, 0.8);
      chips.push({ b, p: b.vp.slice(), q: b.vq, p1, q1, t, d: rnd(0.40, 0.66), h: rnd(0.06, 0.24), out: [(s.d[0] + (s.d[0] < 0 ? -0.45 : 0.45)) * k * 1.5, Math.max(0, s.d[1]) * k * 0.6, Math.max(0.1, s.d[2]) * k * 0.4] });
    }
    // что лежало у него на макушке, подлетает высоко и шлёпается обратно, когда чашка уже соскользнула
    for (const [b, [p, q]] of poses) {
      if (seat.has(b) || !b.vp || Math.hypot(p[0], p[2] + 2.14) > 0.24 || p[1] < 1.33 || (first && first.includes(b))) continue;
      chips.push({ b, p: p.slice(), q, p1: p, q1: q, t, d: (full ? DROP + 0.32 : UP + 0.86) - t, h: rnd(1.6, 1.9) * (full ? 1 : 0.5), out: null, flip: [0.8, 0, 0.6] });
    }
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
  let shore = 0;
  function flood(t) {
    let on = 0, at = null;
    for (let k = shore; k < sea.length; k++) {
      const c = sea[k];
      if (t < c.t) break;
      if (c.done) { if (k === shore) shore++; continue; }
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
  // чашка-шляпа: под бабочкой качается, падает, надевается слону на макушку и остаётся там, пока он не выберется
  function cup(t, c) {
    const w = c.it, s = c.slot, cr = W.crown || [0, 1.43, -2.14], big = 1.9, H = kit.shapes[c.h].hgt * big;
    if (t < T.TIP) {
      const u = t - T.SIT, k = u / (T.TIP - T.SIT), a = 0.10 * Math.sin(u * 24) * (0.3 + k);
      w.p = [s.p[0], s.p[1] + Math.abs(a) * 0.03, s.p[2] + 0.02 * k * k];
      w.q = qMul(qAxis(1, 0, 0, a + 0.30 * k * k), c.q0);
    } else if (t < T.HAT) {
      const D = T.HAT - T.TIP, u = t - T.TIP, k = u / D, y1 = cr[1] + H, v = (y1 - s.p[1] + 0.5 * G9 * D * D) / D;
      w.p = [mix(s.p[0], cr[0] + 0.03, k), s.p[1] + v * u - 0.5 * G9 * u * u, mix(s.p[2] + 0.02, cr[2], smooth(k) * 0.4 + k * 0.6)];
      w.q = qMul(qAxis(1, 0, 0, 0.30 + (Math.PI - 0.30) * smooth(k * 1.05)), c.q0);
      w.s = mix(s.s, big, k);
    } else {
      // сидит на голове боком; когда слон отряхивается, съезжает ему на глаз
      const u = t - T.HAT, hop = 0.05 * Math.abs(Math.sin(u * 13)) * Math.exp(-u * 9), off = S(t, UP + 0.62, DROP), up = t - UP, wag = up > 0 ? Math.exp(-up * 2.2) * Math.sin(up * 24) : 0;
      w.p = [cr[0] + 0.03 + 0.10 * off, cr[1] + H + hop - 0.05 * off + (up > 0 ? 0.10 * Math.abs(Math.sin(up * 11)) * Math.exp(-up * 6) : 0), cr[2] + 0.05 * S(t, UP - 0.1, UP) + 0.10 * off];
      w.q = qMul(qMul(qAxis(0, 0, 1, -(0.16 + 0.10 * Math.sin(u * 15) * Math.exp(-u * 5) + 0.10 * off + 0.20 * wag)), qAxis(1, 0, 0, 0.75 * off * off)), qMul(qAxis(1, 0, 0, Math.PI), c.q0));
      w.s = big;
    }
    c.moved = true;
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
  // где он по длине лавки: бежит ровно, тормозит, потом его несёт волчком
  const SKID = T.STOP - T.BRAKE, zB = T.FROM - T.SPEED * (T.BRAKE - T.CRASH);
  const path = (t) => {
    if (t < T.BRAKE) return T.FROM - T.SPEED * (t - T.CRASH);
    const w = Math.min(t - T.BRAKE, SKID), z = zB - T.SPEED * w * (1 - w / (2 * SKID));
    return t < T.TRIP ? z : mix(z, T.HOME[1] - 0.20, Math.pow(clamp((t - T.TRIP) / (T.HIT - T.TRIP), 0, 1), 1.12));
  };
  // насколько он провалился под посуду: на обвале ныряет, потом высовывает хобот, потом выскакивает целиком
  const sunk = (t) => {
    if (t < UP) return T.SINK * S(t, FALL + 0.12, FALL + 0.55) - 0.22 * S(t, PERI - 0.25, PERI + 0.25) + 0.07 * S(t, UP - 0.22, UP);
    const v = t - UP;
    return (T.SINK - 0.15) * Math.exp(-v * 9) * Math.cos(v * 15);
  };
  function slon(t) {
    const o = {
      on: full ? (t < T.CRASH || (t >= T.EYES && t < T.BRAKE) ? 0 : 1) : t < FALL + 0.02 ? 2 : 1, x: 0, y: 0, z: T.HOME[1], ry: 0, rx: 0, rz: 0, sq: 0, ls: 1, lL: 0, lR: 0, aL: 0, aR: 0, palm: 1, cx: 0, cy: 0, hx: 0, hy: 0, hz: 0,
      ex: 5, ey: 0, cov: 0, ear: 0.15, drp: 0.3, lid: -0.14, sl: 0, joy: 0, tr: 'sad', k: 1, ty: 0, wave: 1.4, shake: 0, snap: 0, bare: full ? 1 : 0, len: 1, lean: 0, sweep: 0,
    };
    let hop = 0;
    if (o.on !== 1) { if (t >= T.HIT) o.bare = 0; return o; }
    if (full && t < T.EYES) {      // вылетает из стены растянутым прыжком, счастливый, и скачет за бабочкой
      const u = t - T.CRASH, q = run(0.16 + u / T.STRIDE), l = 1 - S(u, 0.24, 0.50), sw = Math.sin(u * 5.2), n = 1 - l;
      Object.assign(o, {
        ry: 180, z: path(t), x: 0.05 * Math.sin(u * 8.7) * n, rx: mix(q.rx, 57, l), rz: 3 * Math.sin(u * 8.7 + 1) * n, ls: mix(0.62, 0.95, l),
        lL: mix(q.lL, 40, l), lR: mix(q.lR, 24, l), aL: mix(q.aL, -126, l), aR: mix(q.aR, -108, l), palm: 0,
        hy: -9 * sw * n, hz: 5 * Math.sin(u * 8.7) * n - 4 * l, ear: mix(0.55 + 0.40 * q.flap, 1.10, l), joy: 1.2, lid: mix(-0.06, -0.2, l),
        tr: 'up', k: mix(0.80 + 0.12 * q.nod, 1, l), ty: -24 * sw * n, wave: 4, ex: -7, ey: -15 * sw * n, drp: 0, snap: u < 0.03 ? 1 : 0,
      });
      o.cx = -0.34 * o.rx;
      o.hx = -0.66 * o.rx - 6 + 6 * q.nod * n;
      hop = mix(q.hop, 0.24 * (1 - (u / 0.5) ** 2), l);
    } else if (full && t < T.TRIP) {      // увидел посуду: упёрся пятками, откинулся, уши парусом, лапы мельницей; встал — качнулся вперёд и не верит
      const w = t - T.BRAKE, v = clamp(1 - w / SKID, 0, 1), b = S(w, -0.05, 0.15), j = Math.sin(w * 55) * v, way = Math.sin(w * 9.5) * (0.4 + w) * Math.min(1, v * 2.5);
      const s = Math.max(0, t - T.STOP), nod = Math.exp(-s * 8) * Math.sin(s * 17), got = S(s, 0.05, 0.17), mill = w * 17, wide = 32 * Math.min(1, v * 3);
      Object.assign(o, {
        ry: 180 + 13 * way, z: path(t), x: 0.09 * way, rx: mix(62, -13 + 8 * (1 - v), b) + 2 * j + 17 * nod, rz: 4 * Math.sin(w * 13) * v, ls: 0.95,
        lL: mix(8, 36, b) + 3 * j - 6 * nod, lR: mix(4, 45, b) - 3 * j - 6 * nod, aL: mix(-30, -44 + wide * Math.sin(mill), b) + 20 * got, aR: mix(-36, -44 + wide * Math.sin(mill + 2.3), b) + 20 * got, palm: 0,
        cx: mix(-21, 4, b), hx: mix(-43, 0, b) - 9 * nod - 4 * got, hy: -9 * way, hz: 4 * j, ear: mix(1.14 + 0.10 * Math.sin(w * 47) * v, 0.45, got), joy: -0.05 + 0.95 * got, lid: -0.2,
        tr: got > 0.4 ? 'glad' : 'up', k: 1, ty: 20 * Math.sin(w * 11) * v, wave: 4 - 2 * got, shake: 2.6 * v, ex: mix(4, -5, S(t, T.SHELF, T.STOP)), ey: 0, drp: 0.5 * got, snap: w < 0.03 ? 1 : 0,
      });
    } else if (full && t < T.HIT) {      // ковёр распрямился и выстрелил им: летит на попе и крутится
      const k = (t - T.TRIP) / (T.HIT - T.TRIP), w = t * 17;
      Object.assign(o, {
        ry: 180 + 540 * k, z: path(t), x: 0.10 * Math.sin(k * 3.1416), rx: -9, rz: 5 * Math.sin(w * 0.7),
        lL: -15 + 9 * Math.sin(w), lR: -15 - 9 * Math.sin(w), aL: -84 + 16 * Math.sin(w * 1.2), aR: -84 - 16 * Math.sin(w * 1.2), palm: 0,
        hx: -9, ear: 0.85 + 0.2 * Math.sin(w), tr: 'up', wave: 5, lid: -0.2, shake: 2, joy: -0.05, drp: 0,
      });
      hop = 0.34 * Math.sin(Math.PI * clamp(k / 0.62, 0, 1));
    } else {
      const k = t - T.HIT, e = full ? Math.exp(-k * 7) : 0, [X1] = swayAt(t), side = X1 / 0.15, busy = full ? hump(k, 0.36, 0.55, T.CALM - T.HIT - 0.10, T.CALM - T.HIT + 0.12) : 0;
      Object.assign(o, { sq: 0.20 * (full ? Math.exp(-k * 8) * Math.cos(k * 21) : 0), z: T.HOME[1] - 0.20 * e * Math.cos(k * 9), rx: -9 * e * Math.cos(k * 12), lL: -40 * e * Math.cos(k * 10), lR: -34 * e * Math.cos(k * 11), bare: full ? 1 - S(k, 0, 0.14) : 0 });
      // зажмурился — открыл глаза: полки качаются, и он водит за ними глазами, вжав голову; встали — выдохнул; потом чашка, потом всё
      const ph = hump(t, T.CALM + 0.02, T.CALM + 0.16, T.ZOOM, T.ZOOM + 0.10), sees = S(t, T.ZOOM, T.ZOOM + 0.10) * (1 - S(t, T.HAT - 0.03, T.HAT + 0.05)), h = t - T.HAT, on = h > 0 && full ? 1 : 0;
      o.palm = full ? S(k, 0.10, 0.40) : 1;
      o.aL = o.aR = -84 * (1 - S(k, 0.0, 0.34));
      o.cx = (full ? 8 * hump(k, 0, 0.05, 0.10, 0.45) : 0) - 5 * ph + 3 * busy;
      o.hx = (full ? 13 * hump(k, 0, 0.05, 0.10, 0.42) : 0) - 15 * busy + 6 * ph - 19 * sees + on * (11 * Math.exp(-h * 10) * Math.cos(h * 20) - 3);
      o.hy = -24 * side * busy + 5 * sees;
      o.hz = 5 * side * busy;
      o.ey = -14 * side * busy + (t > FALL ? 16 * Math.sin((t - FALL) * 30) : 0);
      o.lid = full ? mix(k < 0.30 ? 1 : mix(1, -0.18, S(k, 0.30, 0.40)), 0.62, ph) : -0.18;
      if (on && h < 0.15) o.lid = 1;
      if (h > 0.15) o.lid = -0.2;
      o.ex = on ? 2 : busy > 0.5 ? 0 : 5;
      o.ear = 1.1 * e + 0.12 + 0.35 * sees + 0.22 * busy * (1 + 0.4 * Math.abs(side)) - 0.1 * ph;
      o.joy = 0.75 * ph + 1.0 * sees - 0.02;
      o.drp = 0.4 + 0.6 * ph - 0.3 * busy;
      o.tr = full && k < 0.14 ? 'up' : sees > 0.5 ? 'glad' : busy > 0.3 ? 'tuck' : 'sad';
      o.wave = 1.2 + sees;
      const wipe = full ? hump(t, T.CALM - 0.04, T.CALM + 0.10, T.CALM + 0.46, T.CALM + 0.56) : 0;
      if (wipe > 0) Object.assign(o, { tr: 'up', k: wipe, len: 1 + 0.3 * wipe, sweep: 1, ty: -30 + 62 * S(t, T.CALM + 0.14, T.CALM + 0.46), wave: 0.4, lid: mix(o.lid, 1, wipe), hy: 9 - 18 * S(t, T.CALM + 0.14, T.CALM + 0.46), hx: o.hx - 5 * wipe });
      else if (full && t > T.CALM && t < T.ZOOM) Object.assign(o, { tr: 'fwd', k: 0.7, lid: 0.9 });
      if (!full) { const a = 1 - S(t, FALL + 0.30, FALL + 0.45); Object.assign(o, { hx: 24 * a, cx: 11 * a, lid: 1, ear: a, tr: 'fwd', k: 1.1, shake: 3 * a, drp: 0, joy: 0, ey: 0 }); }      // досматриваем «апчхи», его начало сыграл сам слон
      // посуда рушится: ныряет под неё, закрывшись ушами
      const cv = S(t, FALL + 0.10, FALL + 0.34) * (1 - S(t, PERI - 0.2, PERI));
      if (cv > 0) Object.assign(o, { cov: cv, hx: mix(o.hx, 12, cv), hy: 0, hz: 0, cx: 5 * cv, lid: mix(o.lid, 1, S(t, FALL + 0.2, FALL + 0.3)), tr: 'tuck', k: mix(1, 0.75, cv), ear: 0, drp: 0, joy: 0, ey: 0 });
      if (t > PERI - 0.2 && t < UP) {      // хобот-перископ: высунулся, посмотрел направо и налево
        const p = t - PERI, q = S(p, -0.05, 0.22), w = clamp((p - 0.20) / (UP - PERI - 0.42), 0, 1);
        Object.assign(o, { tr: 'peri', k: 1, len: 0.7 + 2.6 * q, lean: 0.01 + 13 * Math.sin(w * 6.2831853) * (1 - w * 0.4), hx: mix(12, -6, q), hy: 0, hz: 0, lid: 1, ear: 0, drp: 0, joy: 0, ey: 0, cx: 0, wave: 0.6, cov: 0.9, snap: p < -0.17 ? 1 : 0 });
      } else if (t >= UP) {      // выскочил: уши врозь, глаза круглые; отряхнулся; увидел, что натворил
        const v = t - UP, wag = hump(v, 0.30, 0.40, 0.66, 0.84), sad = S(v, 0.80, 1.20);
        Object.assign(o, {
          cov: 0.9 * (1 - S(v, 0, 0.13)), ear: 1.15 * Math.exp(-v * 4) * (0.6 + 0.4 * Math.cos(v * 26)) + 0.08, hx: mix(-13, 1, S(v, 0.1, 0.5)) + 3 * sad, hy: 15 * wag * Math.sin(v * 27), hz: 7 * wag * Math.sin(v * 27 + 1), cx: 0,
          lid: v < 0.10 ? 1 : v > 0.32 && v < 0.66 ? 0.75 : mix(-0.2, -0.10, sad), joy: mix(0.5, -0.05, S(v, 0.60, 0.90)), drp: 0.9 * sad, tr: v < 0.60 ? 'up' : 'sad', k: 1, ty: 0, wave: 1.4, ex: 5, ey: 0, sl: 0.7 * sad,
        });
        if (full && t > DROP - 0.05) { o.hx += 5 * hump(t, DROP - 0.05, DROP + 0.12, DROP + 0.45, DROP + 0.8); o.ex = 5 + 9 * hump(t, DROP + 0.05, DROP + 0.25, DROP + 0.75, DROP + 1.0); }      // провожает чашку глазами
      }
    }
    o.y = ground(o) + hop - (t > T.TRIP && t < T.HIT && full ? 0.035 : 0) - sunk(t);
    return o;
  }

  // ---------- бабочка: [x, y, z, поворот, наклон, взмах, видна] ----------
  const perch = hat && hat.slot.p, land = hat && track([[T.ZOOM - 0.1, perch[0] - 0.31, perch[1] + 0.34, perch[2] + 0.31], [T.ZOOM + 0.14, perch[0] - 0.09, perch[1] + 0.24, perch[2] + 0.17], [T.SIT, perch[0], perch[1] + 0.085, perch[2]]]);
  const HOLE = [0.04, 1.32], KNOCK = T.KNOCKS[1];
  const enter = track([[KNOCK + 0.10, HOLE[0], HOLE[1], 3.75], [KNOCK + 0.26, HOLE[0], HOLE[1] + 0.02, 3.30], [KNOCK + 0.50, -0.20, 1.46, 2.10], [T.CRASH - 0.04, 0.16, 1.50, 1.15], [T.CRASH + 0.40, 0.10, 1.34, 0.95]]);
  const away = track([[PERI - 0.15, 0.80, 2.20, 0.90], [PERI + 0.35, 0.30, 1.95, -0.90], [UP - 0.22, 0.02, 1.80, -1.72], [UP + 0.02, 0.02, 1.80, -1.72], [UP + 0.30, 0.30, 2.00, -1.30], [UP + 0.80, 0.42, 1.95, -0.55], [END, -0.75, 2.20, -0.70]]);
  function wings(t) {
    const q = F.clock, f = [Math.sin(q * 5.3) * 0.045, Math.sin(q * 8.1) * 0.05, Math.cos(q * 4.4) * 0.04], flap = 0.25 + 0.95 * Math.abs(Math.sin(q * 15)), none = [0, -9, 0, 0, 0, 0, 0];
    if (t > PERI - 0.15) {      // прилетает посмотреть и садится на кончик хобота
      const p = away(t), m = W.trunk || [0, 1.62, -1.80], s = S(t, UP - 0.48, UP - 0.28) * (1 - S(t, UP, UP + 0.08)), n = 1 - s;
      return [mix(p[0] + f[0] * n, m[0], s), mix(p[1] + f[1] * n, m[1] + 0.075, s), mix(p[2] + f[2] * n, m[2], s), mix(0.6 * Math.sin(q * 1.7), 0.8, s), 0.5 * n, mix(flap, 0.85 + 0.25 * Math.sin(q * 7), s), t < END ? 1 : 0];
    }
    if (!full || !F.on || t < KNOCK + 0.10) return none;
    if (t < T.CRASH + 0.30) { const p = enter(t), k = S(t, KNOCK + 0.26, KNOCK + 0.5); return [p[0] + f[0] * k, p[1] + f[1] * k, p[2] + f[2] * k, Math.PI + 0.5 * Math.sin(q * 2.1) * k, 0.45, flap, 1]; }
    if (t < T.EYES) {
      const u = t - T.CRASH, k = S(t, T.CRASH + 0.30, T.CRASH + 0.50), p = enter(t);
      return [mix(p[0], 0.17 * Math.sin(u * 5.2 + 0.35), k) + f[0] * 0.5, mix(p[1], 1.25 + 0.04 * Math.sin(u * 9), k) + f[1] * 0.6, Math.min(p[2], path(t) - 1.05), Math.PI + 0.5 * Math.sin(u * 5.2 + 1.6), 0.5, flap, 1];
    }
    if (t < T.BRAKE) {      // его глазами: порхает прямо перед носом и свечкой уходит вверх, а за ней — полки
      const k = (t - T.EYES) / (T.BRAKE - T.EYES), a = S(k, 0.35, 1);
      return [0.10 * Math.sin(k * 7) + 0.10 * a, 1.10 + 0.05 * Math.sin(k * 9) + 0.75 * a, W.cam.z - 0.72 - 0.25 * a, 0.5 * Math.sin(k * 6), 0.5, flap, 1];
    }
    if (t < T.ZOOM) return none;
    if (t < T.SIT) { const p = land(t), k = 1 - S(t, T.SIT - 0.2, T.SIT); return [p[0] + f[0] * k, p[1] + f[1] * k, p[2] + f[2] * k, 0.5 * Math.sin(t), 0.45 * k, mix(1.1 + 0.2 * Math.sin(t * 6), flap, k), 1]; }
    if (t < T.TIP + 0.05) return [hat.it.p[0], hat.it.p[1] + 0.085, hat.it.p[2], 0.35, 0, 1.12 + 0.16 * Math.sin(t * 9), 1];
    const k = S(t, T.TIP, T.TIP + 0.5);
    return [mix(perch[0], 0.30, k) + f[0], perch[1] + 0.08 + 0.10 * k + f[1] + Math.max(0, t - FALL) * 0.9, mix(perch[2], -2.5, k) + f[2], 0.5 * Math.sin(t), 0.5, flap, t < FALL + 1 ? 1 : 0];
  }

  // ---------- мелкие обломки ----------
  const bits = Array.from({ length: full ? 24 : 0 }, (_, n) => {
    const kind = n % 2 ? 1 : 2, a = (n + R() * 0.8) / 24 * 6.2831853, c = Math.cos(a), e = Math.sin(a), far = rnd(0.3, 1.0), ax = [R() - 0.5, R() - 0.5, R() - 0.5], l = vLen(ax) || 1;
    return {
      p: [0.62 * c * far, 1.05 + 0.80 * e * far, rnd(3.2, 3.38)], v: [c * rnd(0.7, 2.3), e * rnd(0.5, 1.8) + rnd(0.7, 2.1), -rnd(1.8, 5.6)], q: qAxis(0.6, 0.64, 0.48, R() * 6), ax: ax.map((v) => v / l), om: rnd(6, 16),
      s: kind === 1 ? [0.10, 0.062, 0.07] : [rnd(0.04, 0.09), rnd(0.03, 0.08), rnd(0.014, 0.024)], c: [kind, R(), 0],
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
  let shots = [], quake = 0, knocked = -9;
  const wide = () => Math.pow(0.462 / W.cam.asp, 0.62), lens = (f, k) => 2 * Math.atan(Math.tan(f * RAD / 2) * k) / RAD;
  function shoot() {
    const look = (t, p, q, fov) => { const dx = q[0] - p[0], dz = q[2] - p[2]; return [t, ...p, (Math.atan2(-dx, -dz) / RAD + 360) % 360, Math.atan2(q[1] - p[1], Math.hypot(dx, dz)) / RAD, fov]; };
    const C = W.cam, e = W.viewOf('work'), now = (t) => [t, C.x, C.y, C.z, 0, C.pitch / RAD, lens(C.fov, 1 / wide())], work = [END, 0, e.y, e.z, 0, e.pitch / RAD, lens(e.fov, 1 / wide())], z0 = path(T.EYES) - 0.95;
    // Обвал: волна посуды гонит камеру назад, потом проходит под ней. Тишина с высоты, вся лавка залита. Полёт над волнами к бугру,
    // из которого лезет хобот; голова выскакивает и отбрасывает камеру; дальше без склейки в рабочий кадр
    const ruin = (a) => [99, track([...a,
      [FALL + 0.60, 0, 1.20, 0.10, 0, 0, 62], [FALL + 1.15, 0, 1.02, 0.80, 0, 2, 65], [FALL + 1.85, 0, 1.22, 1.72, 0, -5, 68], [STILL - 0.40, 0, 1.78, 2.50, 0, -13, 68], [DIVE, 0, 1.90, 2.64, 0, -15, 68],
      [PERI + 0.22, 0, 1.78, 0.10, 0, -6, 54], [UP - 0.05, 0, 1.68, -0.42, 0, -4, 47], [UP + 0.18, 0, 1.44, 0.18, 0, -3, 58], ...(full ? [[UP + 0.62, 0, 1.40, -0.30, 0, -3, 54], [UP + 1.02, 0, 1.39, -0.22, 0, -5, 54]] : [[UP + 0.55, 0, 1.40, 0.02, 0, -4, 55]]), work])];
    if (!full) { shots = [ruin([now(0), [FALL + 0.05, 0, 1.50, -0.05, 0, -6, 60]])]; return; }
    const K = T.KNOCKS;
    shots = [
      [T.EYES, track([now(0), [T.TURN[0] - 0.10, 0, 1.56, 0.36, 0, 0, 60], [mix(...T.TURN, 0.5), 0, 1.46, -0.10, 96, -1, 63], [T.TURN[1], 0, 1.37, -0.58, 183, 0, 62], [K[0], 0, 1.35, -0.60, 180, 0, 62], [K[1], 0, 1.35, -0.42, 180, 0, 60],
        [T.CRASH - 0.04, 0.02, 1.34, 0.02, 180, 0, 56], [T.CRASH + 0.12, 0, 1.14, -0.24, 180, 1, 62], [T.CRASH + 0.40, 0, 0.98, -0.40, 180, 3, 64], [T.EYES - 0.14, 0, 0.90, -0.42, 180, 3, 63], [T.EYES, 0, 0.88, -0.34, 180, 3, 62]])],
      [T.BRAKE, track([[T.EYES, 0, 1.04, z0, 0, 3, 72], [mix(T.EYES, T.BRAKE, 0.5), 0, 1.10, z0 - 0.52, 0, 4, 62], [T.BRAKE, 0, 1.06, z0 - 1.02, 0, 6, 50]])],
      [T.SHELF, track([look(T.BRAKE, [1.22, 0.50, -1.95], [-0.12, 0.66, zB - 0.32], 62), look(T.SHELF, [1.40, 0.34, -2.45], [-0.10, 0.58, path(T.SHELF) - 0.34], 63)])],
      [T.TRIP + 0.26, track([look(T.SHELF, [0, 1.57, -3.33], [0, 0.90, -0.75], 60), look(T.STOP, [0, 1.565, -3.33], [0, 0.93, -0.90], 52), look(T.TRIP, [0, 1.565, -3.33], [0, 0.95, -0.90], 50), look(T.TRIP + 0.26, [0, 1.57, -3.33], [0, 1.00, -0.90], 60)])],
      [T.ZOOM, track([[T.TRIP + 0.26, 0, 0.62, 1.10, 0, 12, 66], [T.HIT, 0, 0.72, 0.52, 0, 13, 66], [T.HIT + 0.42, 0, 1.20, 0.10, 0, 3, 62], [T.CALM, 0, 1.24, -0.08, 0, 1, 60], [T.ZOOM, 0, 1.18, -0.52, 0, -1, 56]])],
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
    cue(T.TURN[0], () => say('turn'));
    T.KNOCKS.forEach((t, k) => cue(t, () => { knocked = t; bang(0.75 + 0.35 * k); say('knock', { a: k }); }));
    cue(T.CRASH, () => { F.bits = bits; bang(1.3); say('crash'); });
    for (let k = 1; k < 4; k++) cue(T.CRASH + (0.34 + k) * T.STRIDE, () => { bang(0.62); say('hoof'); });
    cue(T.EYES, () => say('eyes'));
    cue(T.BRAKE, () => say('brake'));
    for (let k = 0; k < 12; k++) cue(T.BRAKE + 0.04 + k * SKID / 13, () => { bang(0.42); say('skid'); });
    cue(T.STOP, () => say('stop'));
    cue(T.TRIP, () => { F.bits = []; bang(0.7); say('slide'); });
    cue(T.HIT, () => { jolt(T.HIT, 2.3); bang(1.2); say('hit'); });
    for (let k = 0; k < 3; k++) cue(T.HIT + 0.24 + k * 0.446, () => say('sway', { side: k % 2 ? -1 : 1, a: 1 - 0.28 * k }));
    cue(T.CALM + 0.02, () => say('wipe'));
    cue(T.CALM + 0.52, () => say('phew'));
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
  cue(STILL, () => say('still'));
  cue(PERI - 0.12, () => say('peri'));
  cue(DIVE, () => say('fly'));
  cue(UP, () => { bang(0.7); burst(UP); say('up', { x: 0, y: 1.25, z: -1.8 }); });
  cues.sort((a, b) => a[0] - b[0]);

  // ---------- такт ----------
  let next = 0;
  const F = {
    T: { FALL, STILL, PERI, DIVE, UP, END }, full, cast, on: false, done: false, fell: false, t: 0, clock: 0, slon: null, fly: null, bits: [], rate: 1, song: 1, roar: 0,
    light: { c: 1, l: full ? 0 : 0.9, w: 1, d: 0.8 }, bare: full ? 1 : 0, fill: 0, front: 0, wall: null, rug: null, sway: [0, 0], jog: 0,
    start() {
      if (F.on || F.done) return;
      shoot();
      F.on = true;
      F.t = 0;
      say('start', { full });
    },
    step(dt) {
      F.clock += dt;
      if (!F.on) { W.idleCam(Math.min(dt, 0.033)); F.fly = wings(0); F.wall = wall(0); return; }
      const t = F.t += dt;
      while (next < cues.length && cues[next][0] <= t) cues[next++][1]();
      camera(t, dt);
      F.slon = slon(t);
      F.bare = F.slon.bare;
      F.wall = wall(t);
      F.rug = rug(t);
      dishes(t);
      halves(t);
      flood(t);
      if (F.bits.length) debris(dt);
      F.fly = wings(t);
      // медленно идут два мига: пролом и конец торможения
      F.rate = !full ? 1 : t < T.CRASH ? 1 : mix(mix(1, 0.27, S(t, T.CRASH - 0.03, T.CRASH + 0.01) * (1 - S(t, T.CRASH + T.SLOW - 0.10, T.CRASH + T.SLOW + 0.10))), 0.62, hump(t, T.BRAKE + 0.06, T.BRAKE + 0.20, T.STOP - 0.10, T.STOP));
      const f = t - FALL, dark = full ? hump(t, T.CRASH - 0.01, T.CRASH + 0.02, T.CRASH + T.SLOW - 0.06, T.CRASH + T.SLOW + 0.16) : 0, shut = full ? S(t, T.TURN[0] + 0.06, T.TURN[0] + 0.16) * (1 - S(t, T.CRASH - 0.01, T.CRASH + 0.02)) : 0;
      F.song = f < 0 ? (full && t > T.KNOCKS[0] ? 0 : 1) : t < UP ? 0 : 0.5;
      F.roar = f < 0 ? 0 : hump(f, 0.1, 0.6, X.STILL - 0.7, X.STILL + 0.1);      // гул лавины
      F.fill = !full ? 0 : S(t, T.CRASH + 0.16, T.CRASH + 0.5) * (1 - S(f, 0.2, 1.2));
      F.front = S(f, 0.6, X.STILL);
      const blink = f < 0.2 ? 1 : f < 1.5 ? clamp(0.62 + 0.34 * Math.sin(f * 23) * Math.sin(f * 9.1 + 1), 0.2, 1) : mix(0.62, 0.94, S(f, 1.5, X.UP));      // люстра мигает и снова горит
      F.light = {
        c: blink * (1 - 0.70 * dark), l: full && t < T.CRASH ? 0 : 0.9, w: (f < 0.25 ? 1 : f < 0.7 ? (Math.sin(f * 60) > 0 ? 0.8 : 0.15) : mix(0.15, 0.55, S(f, 0.7, X.UP))) * (1 - 0.70 * dark),
        d: mix(0.8, 0.12, shut) + 0.7 * dark,      // пока стена цела, с улицы не светит; в проломе — силуэт против света
      };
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
  // стена: трещины после первого удара, после второго паутина, к пролому она расползается сама
  function wall(t) {
    if (!full || t > FALL + 1.4) return null;
    const [a, b] = T.KNOCKS, u = t - knocked;
    return { k: 0.36 * S(t, a, a + 0.05) + 0.34 * S(t, b, b + 0.06) + 0.30 * S(t, b + 0.35, T.CRASH), hit: u >= 0 ? Math.exp(-u * 7) : 0.25 * S(t, T.CRASH - 0.35, T.CRASH), chip: t < b ? -1 : t - b, t: t - T.CRASH, clock: F.clock };
  }
  // ковёр: складки растут перед ступнями и остаются лежать, пока их не накроет посудой
  function rug(t) {
    if (!full || t < T.BRAKE || t > FALL + 1.9) return null;
    const k = S(t, T.BRAKE, T.STOP), go = S(t, T.TRIP, T.TRIP + 0.15);
    return { z: path(Math.min(t, T.STOP)) - 0.64, drag: 0.40 * k * (1 - 0.75 * go), h: 0.165 * Math.pow(k, 0.8) * (1 - 0.86 * go), len: mix(0.21, 0.165, k) };
  }
  F.slon = slon(0);
  F.wall = wall(0);
  W.bare(cast.map((c) => c.it));
  W.film = F;
  return F;
};
