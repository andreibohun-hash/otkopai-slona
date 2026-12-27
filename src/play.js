'use strict';
/* Мир одного уровня без DOM и three: позы половинок, рука, стык, полёт на полку, чих, подсказка, камера, сохранение.
   Правила и физика — heap.js, рисует всё это gfx.js, экраны и звук слушают события W.ev.
     const W = makePlay(RAPIER, kit, elephant);  W.load(n, heap, past);  W.tick(dt);  W.down/move/up(id, x, y) — точки экрана */
const PLAY = {
  HAND: 1.5, LIFT: 62, FLOAT: 0.85,        // половинка в руке: метров от глаза, px над пальцем, где ждёт после касания (доля высоты экрана)
  SNAP: 60, NEAR: 175,                     // px: с какого расстояния вторая сама прыгает навстречу; с какого откликается светом
  JOIN: 0.19, GOLD: 0.36, SPIN: 0.55, FLY: 0.62,      // с: сошлись; золото растеклось по трещине; вещь покрутилась; долетела до полки
  TAP: 0.30, STREAK: 4,                    // с: касание короче — половинка остаётся ждать пару; серия живёт
  LOOK: 4, HINT: 7,                        // с простоя: слон смотрит на половинку, у которой есть пара; пара светится
  GLOVE: [12, 4],                          // через сколько собранных пар даётся перчатка и на сколько секунд
  ACHOO: 1.44, SHOW: 2.7, EBB: [1.35, 1.0],      // с: от вдоха до «апчхи»; сколько потом камера показывает всю лавку; когда и как долго море отступает
  VIEW: {                                  // камера для экрана 390 × 844: высота, место, наклон, угол
    title: { y: 1.62, z: 0.30, pitch: -1, fov: 62 },
    whole: { y: 1.90, z: 2.64, pitch: -15, fov: 68 },      // вся лавка из-под люстры: на чихе видно, сколько ещё моря
    win: { y: 1.36, z: 0.30, pitch: -4, fov: 62 },
  },
};
window.makePlay = function (RAPIER, kit, elephant) {
  const W = { kit, t: 0, px: 390, py: 844, ev: [], items: [], cam: { x: 0, y: 1.8, z: 0.3, pitch: 0, yaw: 0, fov: 62, asp: 390 / 844 }, film: null, over: '', threads: [], thrA: 0, lamp: [0, -9, 0, 0], rev: 1, live: false, tip: null, look: null };
  const say = (e, o) => { W.ev.push(Object.assign({ e }, o)); };
  let g = null, R = null, H = null, B = null, plan = [], hand = null, pairs = [], tosses = [], act = new Set();

  // ---------- уровень ----------
  W.load = (n, heap, past) => {
    if (g) g.G.free();
    const L = levelOf(n);
    R = mulberry32(L.seed + (past ? past.B.length : 0));
    g = makeGame(RAPIER, kit, heap, L, elephant, R, W.cam.asp, past);
    B = g.B;
    H = kit.shapes.map((S) => ({ S, s: S.st * heap.K }));
    face = kit.shapes.map((S) => S.sides.map((d) => { const [a, b] = d.box.slice().sort((x, y) => y - x); return 0.5 * a * b * (S.st * heap.K) ** 2; }));      // площадь половинки на просвет
    const slope = heap.S || [], N = B.length + slope.length, count = kit.shapes.map(() => 0);      // море вокруг горы — для общих планов, его не разбирают
    for (const b of B) count[b.h] += 0.5;
    Object.assign(W, {
      n, L, g, heap, N, K: heap.K, shelves: makeShelves(kit, count), items: [], over: '', film: null, first: null, tip: null, look: null, threads: [], thrA: 0,
      P: new Float32Array(N * 3), Q: new Float32Array(N * 4), Z: new Float32Array(N), T: new Uint8Array(N), skin: new Uint8Array(N),
      on: new Uint8Array(N), air: new Uint8Array(N), near: new Uint8Array(N), mv: new Uint8Array(N), flash: new Float32Array(N), glow: new Float32Array(N), dim: new Float32Array(N),
      stats: { t: past ? past.t : 0, best: 0, wrong: 0, hints: 0 },
    });
    used = kit.shapes.map(() => 0);
    plan = []; pairs = []; tosses = []; act = new Set(); hand = null;
    Object.assign(st, { run: 0, streak: 0, last: -9, idle: 0, glove: 0, sneezing: false, wide: 0, wideTo: 0, shake: 0, acc: 0, cheat: 0, tip: null, k: 0 });
    // в руке и на полке размер вещей не зависит от того, крупная гора или мелкая
    W.grow = Math.pow(1.27 / heap.K, 0.6);
    for (const b of B) {
      W.T[b.i] = b.h * 2 + b.side;
      W.skin[b.i] = b.k;
      if (b.body) { W.on[b.i] = 1; const [p, q] = g.G.pose(b); W.place(b, p, q, H[b.h].s, 0); }
    }
    slope.forEach((p, k) => {
      const i = B.length + k, pal = L.pal[Math.min(L.pal.length - 1, Math.floor(k / slope.length * L.pal.length))];      // у горы узоры начала уровня, у берега — конца
      W.T[i] = p[0] * 2 + p[1];
      W.skin[i] = pal[k * 7 % pal.length];
      W.P.set(p.slice(2, 5), i * 3);
      W.Q.set(p.slice(5), i * 4);
      W.Z[i] = H[p[0]].s;
      W.mv[i] = 1;
    });
    W.slope = { from: B.length, n: slope.length, on: 0, tide: heap.tide || [0, 0] };      // tide — сколько моря видно при 0…100 % оставшихся пар
    ebb = null;
    gone = [];
    st.sea = seaNow();
    st.told = g.left;
    if (past) for (const [h, k, i] of past.shelf) shelve(h, k, i, 1);
    lod();
    for (const b of B) W.dim[b.i] = b.deep || 0;
    g.ev.length = 0;
    W.rev++;
    return W;
  };
  const st = {};
  let used = [];
  W.size = (h) => H[h].s;

  // ---------- позы половинок для картинки ----------
  W.place = (b, p, q, s, air) => {
    const i = b.i;
    W.P[i * 3] = p[0]; W.P[i * 3 + 1] = p[1]; W.P[i * 3 + 2] = p[2];
    W.Q[i * 4] = q[0]; W.Q[i * 4 + 1] = q[1]; W.Q[i * 4 + 2] = q[2]; W.Q[i * 4 + 3] = q[3];
    W.Z[i] = s;
    W.mv[i] = 1;
    W.air[i] = air;
    b.vp = p; b.vq = q; b.vs = s;
  };
  // Море примыкает к горе, но всё лежит за краем рабочего кадра: видно его только на общих планах. Оседает и сжимается вместе с горой
  let ebb = null, gone = [];
  const seaNow = () => { const T = W.slope.tide, x = g.left / g.all * (T.length - 1), k = Math.min(T.length - 2, Math.floor(x)); return Math.round(mix(T[k], T[k + 1], x - k)); };
  function sea(n) {
    const S = W.slope;
    if (n === S.on) return;
    for (let k = Math.min(n, S.on); k < Math.max(n, S.on); k++) W.on[S.from + k] = k < n ? 1 : 0;
    S.on = n;
    W.rev++;
  }
  function recede() {      // на чихе видно, как оно уходит: крайние половинки вспыхивают и тают
    const S = W.slope;
    if (ebb) {
      const k = (W.t - ebb.t) / PLAY.EBB[1], n = Math.round(mix(ebb.from, ebb.to, smooth(k))), at = [];
      while (S.on > n) {
        const i = S.from + --S.on;
        gone.push([i, W.t, W.Z[i], W.P[i * 3 + 1]]);
        W.air[i] = 1;
        at.push([W.P[i * 3], W.P[i * 3 + 1], W.P[i * 3 + 2]]);
      }
      st.sea = n;
      if (at.length) { W.rev++; say('ebb', { at, k: clamp(k, 0, 1) }); }
      if (k >= 1) ebb = null;
    }
    gone = gone.filter(([i, t, z, y]) => {
      const u = (W.t - t) / 0.30, on = u < 1 && S.on > 0;
      W.Z[i] = on ? z * (1 - u * u) : z;
      W.P[i * 3 + 1] = on ? y + 0.16 * u : y;
      W.flash[i] = on ? 1 : 0;
      if (!on) W.on[i] = W.air[i] = 0;
      return on;
    });
  }
  const hide = (b) => { W.on[b.i] = 0; };
  // подробная сетка — только у тех, кого видно в рабочем кадре: остальные спрятаны в глубине горы.
  // Заодно глубина: насколько вещь заслонена другими, настолько она темнее — верхние выступают, гора читается слоями
  let face = [];
  function lod() {
    const { X, Y } = HEAP.RAYS, C = g.cam, t = Math.tan(C.fov * RAD / 2), per = X * Y / (4 * t * t * C.asp);      // лучей на квадратный метр в метре от глаза
    for (const b of B) {
      const i = b.i, n = g.vis.get(b) || 0;
      W.near[i] = W.air[i] || b.st === 1 || b.st === 5 || n || (g.seen - b.seen < 3 && b.known) ? 1 : 0;
      if (!b.body) continue;
      const p = b.vp, d = Math.hypot(p[0] - C.x, p[1] - C.y, p[2] - C.z);
      b.deep = 1 - smooth((n * d * d / (per * face[b.h][b.side]) - 0.10) / 0.50);
    }
  }
  W.lod = lod;

  // ---------- камера ----------
  const D = RAD, wideOf = (v) => { const k = Math.pow(0.462 / W.cam.asp, 0.62); return { x: 0, y: v.y, z: v.z, yaw: 0, pitch: v.pitch * D, fov: 2 * Math.atan(Math.tan(v.fov * D / 2) * k) / D }; };
  W.viewOf = (name) => (name === 'work' ? Object.assign({ x: 0, yaw: 0 }, g.cam) : wideOf(PLAY.VIEW[name]));
  let view = 'title', from = null, move0 = 0, moveD = 1;
  W.view = (name, d = 1.6) => { view = name; from = { ...W.cam }; move0 = W.t; moveD = d; if (!d) { from = null; aim(0); } };
  Object.defineProperty(W, 'viewName', { get: () => view });
  function aim(dt) {
    const to = W.viewOf(view), k = from ? smooth((W.t - move0) / moveD) : 1, C = W.cam, wide = smooth(st.wide || 0), far = W.viewOf('whole'), a = st.shake * st.shake;
    if (k >= 1) from = null;
    for (const e of ['x', 'y', 'z', 'yaw', 'pitch', 'fov']) C[e] = mix(from ? mix(from[e], to[e], k) : to[e], far[e], wide);
    if (view !== 'work') { C.x += Math.sin(W.t * 0.31) * 0.02; C.yaw -= Math.sin(W.t * 0.31) * 0.006; C.y += Math.sin(W.t * 0.23) * 0.01; }
    C.x += Math.sin(W.t * 47) * 0.012 * a;
    C.y += Math.sin(W.t * 39 + 1) * 0.010 * a;
    st.shake = Math.max(0, st.shake - dt * 0.9);
  }
  W.idleCam = aim;
  // заставка: горы ещё нет, полки полны; потом каждая половинка на своём месте, полки пусты
  W.bare = (items) => { W.on.fill(0); W.slope.on = 0; W.items = items; W.live = false; W.rev++; };
  W.settle = (poses) => {
    for (const [b, [p, q]] of poses) { W.on[b.i] = 1; W.skin[b.i] = b.k; W.place(b, p, q, H[b.h].s, 0); }
    W.on.fill(0, W.slope.from);
    W.slope.on = 0;
    W.items = [];
    W.live = false;
    lod();
    W.rev++;
  };
  W.shake = (v) => { st.shake = Math.max(st.shake, v); };
  W.screen = (p) => {      // точка мира → [x, y, глубина] в пикселях кадра
    const C = W.cam, t = Math.tan(C.fov * D / 2), dx = p[0] - C.x, dy = p[1] - C.y, dz = p[2] - C.z, c = Math.cos(C.pitch), s = Math.sin(C.pitch), d = dy * s - dz * c;
    return [(dx / (d * t * C.asp) + 1) / 2 * W.px, (1 - (dy * c + dz * s) / (d * t)) / 2 * W.py, d];
  };
  const dirOf = (x, y) => { const C = W.cam, t = Math.tan(C.fov * D / 2), a = (x / W.px * 2 - 1) * t * C.asp, b = (1 - y / W.py * 2) * t, c = Math.cos(C.pitch), s = Math.sin(C.pitch); return [a, b * c + s, b * s - c]; };
  const inFront = (x, y, d) => { const v = dirOf(x, y); return [W.cam.x + v[0] * d, W.cam.y + v[1] * d, W.cam.z + v[2] * d]; };

  // ---------- рука ----------
  function pick(x, y) {      // что под пальцем; рядом с пальцем вторая половинка той, что в руке, важнее
    const L = new Map(), see = (dx, dy, w) => { const b = g.cast((x + dx) / W.px * 2 - 1, 1 - (y + dy) / W.py * 2); if (b && b.st < 2) L.set(b, Math.max(L.get(b) || 0, w)); };
    see(0, 0, 10);
    for (const [r, w] of [[9, 3], [18, 1]]) for (let k = 0; k < 8; k++) see(Math.cos(k * 0.785) * r, Math.sin(k * 0.785) * r, w);
    if (hand) for (const [b, w] of L) if (g.fits(hand.b, b)) L.set(b, w + 20);
    let best = null, top = 0;
    for (const [b, w] of L) if (w > top) { top = w; best = b; }
    return best;
  }
  function grab(b, id, x, y) {
    const [p, q] = g.G.pose(b);
    g.take(b);
    act.delete(b);
    hand = { b, id, x, y, x0: x, y0: y, vx: 0, vy: 0, t: W.t, tm: W.t, p, q, v: [0, 0, 0], s: H[b.h].s, moved: 0, float: false, again: false, near: 0 };
    g.hand = b;
    W.flash[b.i] = 0.5;
    W.rev++;
    say('take', { p, h: b.h });
  }
  function toss(h, x, y, vx, vy) {      // половинка возвращается в гору туда, куда её бросили, и гора под ней шевелится
    const hit = g.hit(x / W.px * 2 - 1, 1 - y / W.py * 2), v = dirOf(x, y), l = vLen(v), d = hit ? hit.timeOfImpact - 0.13 : 2.6, to = vAdd([W.cam.x, W.cam.y + 0.05, W.cam.z], v, d / l);
    to[2] = clamp(to[2], -2.1, HEAP.FRONT - 0.10);
    const w = wallX(to[2]) - 0.11;
    to[0] = clamp(to[0], -w, w);
    to[1] = Math.max(0.12, to[1]);
    tosses.push({ b: h.b, t: W.t, a: h.p, q: h.q, s: h.s, to, v: [clamp(vx, -900, 900) * 0.0011, 0.1, -0.5 - clamp(-vy, 0, 900) * 0.0010] });
    g.hand = null;
  }
  function match(h, b) {      // вторая прыгает навстречу
    const a = h.b, [p, q] = [b.vp, b.vq], c = W.screen(p), e = W.screen(h.p);
    g.take(b);
    act.delete(b);
    st.streak = W.t - st.last < PLAY.STREAK ? st.streak + 1 : 1;
    st.last = W.t;
    W.stats.best = Math.max(W.stats.best, st.streak);
    st.idle = 0;
    st.tip = null;
    g.hand = null;
    if (hand === h) hand = null;
    const at = inFront(clamp((c[0] + e[0]) / 2, W.px * 0.24, W.px * 0.76), clamp((c[1] + e[1]) / 2 - 14, W.py * 0.24, W.py * 0.80), PLAY.HAND * 1.04);
    pairs.push({ a, b, h: a.h, k: a.k, t: W.t, at, A: [h.p, h.q, h.s], B: [p, q, H[b.h].s], sa: a.side, yaw: kit.shapes[a.h].sides[a.side].yaw, streak: st.streak, item: null });
    g.join(a, b);
    W.rev++;
    if (st.glove <= 0 && ++st.run >= PLAY.GLOVE[0]) { st.run = 0; W.at(0.35, () => { st.glove = PLAY.GLOVE[1]; say('glove'); }); }
  }
  // вторая половинка для перчатки: сначала та, что видна, потом любая из глубины
  function mateFor(b) {
    const L = g.mates(b), s = W.screen(b.vp), far = (m) => { const p = W.screen(m.vp); return Math.hypot(p[0] - s[0], p[1] - s[1]); };
    return L.sort((x, y) => far(x) - far(y))[0] || B.find((m) => m.st < 2 && !m.rear && m.known && g.fits(b, m)) || null;
  }
  Object.defineProperties(W, { hold: { get: () => hand }, glove: { get: () => st.glove }, blocked: { get: () => !!W.film || W.over !== '' || view !== 'work' || !!from || st.wide > 0.02 || st.wideTo > 0 } });
  W.down = (id, x, y) => {
    if (W.blocked) return 'busy';
    st.idle = 0;
    if (hand && !hand.float) return 'busy';
    if (hand) {      // касание по самой половинке — снова взять её пальцем
      const s = W.screen(hand.p);
      if (Math.hypot(s[0] - x, s[1] - y) < 58) { Object.assign(hand, { id, x, y, x0: x, y0: y, t: W.t, tm: W.t, moved: 0, float: false, again: true, vx: 0, vy: 0 }); return 'again'; }
    }
    const b = pick(x, y);
    if (!b) return 'miss';
    const back = () => { const o = hand; hand = null; toss(o, W.px * 0.5 + (o.b.i % 5 - 2) * 34, W.py * 0.66, 0, 0); };
    if (st.glove > 0) {
      const m = mateFor(b);
      if (m) { if (hand) back(); grab(b, id, x, y); match(hand, m); return 'glove'; }
    }
    if (hand) {
      if (g.fits(hand.b, b)) { match(hand, b); return 'match'; }
      W.stats.wrong++;
      back();
      say('nope');
    }
    grab(b, id, x, y);
    return 'take';
  };
  W.move = (id, x, y) => {
    const h = hand;
    if (!h || h.id !== id || h.float) return;
    const dt = Math.max(0.004, W.t - h.tm);
    h.vx = mix(h.vx, (x - h.x) / dt, 0.35);
    h.vy = mix(h.vy, (y - h.y) / dt, 0.35);
    h.tm = W.t;
    h.x = x;
    h.y = y;
    h.moved = Math.max(h.moved, Math.hypot(x - h.x0, y - h.y0));
  };
  W.up = (id) => {
    const h = hand;
    if (!h || h.id !== id || h.float) return;
    if (h.moved < 12 && (W.t - h.t >= PLAY.TAP || !h.again)) { h.float = true; h.ft = W.t; return; }
    hand = null;
    toss(h, h.x + clamp(h.vx, -1500, 1500) * 0.06, h.y - PLAY.LIFT * 0.6 + clamp(h.vy, -1500, 1500) * 0.06, h.vx, h.vy);
  };
  W.release = () => { if (hand && !hand.float) { hand.float = true; hand.ft = W.t; } };      // касание прервали: звонок, шторка

  function stepHand(dt) {
    const h = hand;
    W.lamp[3] = 0;
    if (!h) { W.thrA *= Math.exp(-dt * 14); if (W.thrA < 0.03) W.threads = []; return; }
    const b = h.b, S = kit.shapes[b.h], side = S.sides[b.side], k = W.px / 390, fx = h.float ? W.px / 2 : h.x, fy = h.float ? W.py * PLAY.FLOAT : h.y - PLAY.LIFT * k;
    const to = inFront(clamp(fx, 26, W.px - 26), Math.max(fy, 60), PLAY.HAND), w = h.float ? 15 : 30;
    for (let c = 0; c < 3; c++) { h.v[c] += (w * w * (to[c] - h.p[c]) - 2 * w * h.v[c]) * dt; h.p[c] += h.v[c] * dt; }
    h.p = h.p.slice();
    const sway = h.float ? 0.55 * Math.sin((W.t - h.ft) * 1.5) : 0, lean = qMul(qAxis(0, 0, 1, clamp(-h.v[0] * 0.2, -0.5, 0.5)), qAxis(1, 0, 0, clamp(-h.v[1] * 0.16, -0.4, 0.4)));
    h.q = qLerp(h.q, qMul(lean, upright(kit, b.h, side.yaw + sway)), 1 - Math.exp(-dt * 13));
    h.s += (H[b.h].s * W.grow * (h.float ? 1.12 : 1) - h.s) * (1 - Math.exp(-dt * 12));
    W.place(b, h.p, h.q, h.s, 1);
    W.lamp = [h.p[0], h.p[1] + 0.12, h.p[2] + 0.12, 0.35];
    // вторая половинка рядом: светится, тянет нитями, а совсем близко прыгает сама
    let best = null, near = 1e9;
    const e = W.screen(h.p);
    if (!h.float) for (const m of g.mates(b)) {
      const s = W.screen(m.vp), d = Math.min(Math.hypot(s[0] - e[0], s[1] - e[1]), Math.hypot(s[0] - h.x, s[1] - h.y) + 14) / k;
      if (d < near) { near = d; best = m; }
    }
    if (!best || near >= PLAY.NEAR) { h.near = 0; W.thrA *= Math.exp(-dt * 14); return; }
    const n = h.near = clamp(1 - (near - PLAY.SNAP) / (PLAY.NEAR - PLAY.SNAP), 0, 1);
    W.glow[best.i] = Math.max(W.glow[best.i], 0.35 + 0.65 * n);
    const crack = (x, p, q, s) => S.crack.map((c) => vAdd(p, qRot(q, vAdd(c, S.sides[x.side].at, -1)), s)), A = crack(b, h.p, h.q, h.s), Z = crack(best, best.vp, best.vq, best.vs);
    W.threads = A.map((a, i) => [...a, ...Z[i]]);
    W.thrA += (0.35 + 0.65 * n - W.thrA) * (1 - Math.exp(-dt * 12));
    if (near < PLAY.SNAP && h.moved > 8) match(h, best);
  }

  // ---------- две половинки стали вещью: сошлись, золото растеклось, вещь улетела на полку ----------
  function shelve(h, k, n, gold) {
    const c = W.shelves.slots[h][n], it = { on: true, h, skin: k, p: c.p, q: c.q, s: c.s, gold, hot: 0, flash: 0, glow: 0, body: true, near: false, n };
    used[h] = Math.max(used[h], n + 1);
    W.items.push(it);
    return it;
  }
  W.shelve = shelve;
  function stepPairs(dt) {
    for (const c of pairs) {
      const S = kit.shapes[c.h], u = W.t - c.t, j = clamp(u / PLAY.JOIN, 0, 1), w = u - PLAY.JOIN, size = H[c.h].s * W.grow * 1.04;
      if (!c.item && j >= 1) {
        // двух одинаковых половинок не бывает: в миг стыка вторая становится недостающей
        const other = c.a.side === c.b.side ? 1 - c.a.side : c.b.side;
        W.T[c.b.i] = c.h * 2 + other;
        c.b.side = other;
        c.item = { on: true, h: c.h, skin: c.k, p: c.at, q: [0, 0, 0, 1], s: size, gold: 0.001, hot: 1, flash: 0, glow: 0, body: false, near: true };
        W.items.push(c.item);
        say('click', { p: c.at, streak: c.streak, s: W.screen(c.at) });
      }
      const q0 = upright(kit, c.h, c.yaw + easeOut(w / PLAY.SPIN) * 6.2831853), v = clamp((w - PLAY.SPIN * 0.8) / PLAY.FLY, 0, 1);
      let p = [c.at[0], c.at[1] + 0.05 * easeOut(w / PLAY.SPIN), c.at[2]], q = q0, s = size * (1 + 0.13 * Math.sin(Math.PI * clamp(w / 0.22, 0, 1)));
      if (v > 0) {
        if (!c.slot) {
          c.n = used[c.h]++;
          c.slot = W.shelves.slots[c.h][c.n];
          c.end = vAdd(c.slot.p, qRot(c.slot.q, S.mid.map((x) => x * c.slot.s)));
          c.top = [(p[0] + c.end[0]) / 2, Math.max(p[1], c.end[1]) + 0.35, (p[2] + c.end[2]) / 2 + 0.3];
        }
        const e = smooth(v), a = (1 - e) * (1 - e), b = 2 * e * (1 - e), d = e * e;
        p = [0, 1, 2].map((x) => p[x] * a + c.top[x] * b + c.end[x] * d);
        q = qLerp(q0, c.slot.q, e);
        s = mix(s, c.slot.s, e);
      }
      const gap = j < 1 ? 0.10 * (1 - j * j * j) : 0, e = smooth(j * 1.15), whole = c.item && w > PLAY.GOLD;
      if (!whole) for (const [b, F] of [[c.a, c.A], [c.b, c.B]]) {
        const d = S.sides[b === c.a || c.a.side !== b.side ? b.side : 1 - b.side], to = vAdd(p, qRot(q, [0, 1, 2].map((x) => (d.at[x] - S.mid[x]) * s + d.dir[x] * gap)));
        if (j < 1) W.place(b, vMix(F[0], to, e), qLerp(F[1], q, easeOut(j)), mix(F[2], s, e), 1);
        else { W.place(b, to, q, s, 1); W.flash[b.i] = Math.max(0, 0.6 - w * 2.6); }
      }
      if (c.item) {
        const it = c.item;
        it.p = vAdd(p, qRot(q, S.mid.map((x) => -x * s)));
        it.q = q;
        it.s = s;
        it.gold = clamp(w / PLAY.GOLD, 0.001, 1);
        it.hot = Math.max(0, 1 - (w - PLAY.GOLD * 0.7) * 2.4);
        if (whole && !it.body) { it.body = true; hide(c.a); hide(c.b); }
      }
      if (v >= 1) {
        c.done = true;
        Object.assign(c.item, { p: c.slot.p, q: c.slot.q, s: c.slot.s, gold: 1, hot: 0, flash: 0.6, near: false, n: c.n });
        say('shelf', { p: c.slot.p });
      }
    }
    pairs = pairs.filter((c) => !c.done);
    for (const it of W.items) if (it.flash > 0 && !pairs.some((c) => c.item === it)) it.flash = Math.max(0, it.flash - dt * 1.2);
  }
  function stepTosses() {
    tosses = tosses.filter((c) => {
      const u = (W.t - c.t) / 0.24, e = smooth(u), p = vMix(c.a, c.to, e);
      p[1] += 0.10 * Math.sin(Math.PI * clamp(u, 0, 1));
      W.place(c.b, p, c.q, mix(c.s, H[c.b.h].s, e), 1);
      if (u < 1) return true;
      g.put(c.b, c.to, c.q, c.v);
      c.b.pp = c.b.cp = null;
      W.rev++;
      say('drop', { p });
      return false;
    });
  }

  // ---------- такт физики и картинка тех, кто движется ----------
  function physics(dt) {
    st.acc = Math.min(st.acc + dt, HEAP.DT * 3);
    let bump = 0, x = 0, hard = 0;
    while (st.acc >= HEAP.DT) {
      st.acc -= HEAP.DT;
      for (const b of g.G.live) act.add(b);
      g.step();
      for (const b of act) { b.pp = b.cp; b.cp = b.st < 2 && b.body ? g.G.pose(b) : null; }
      for (const b of g.G.live) {      // удары слышно по рывкам скорости
        const v = b.body.linvel(), o = b.lv;
        b.lv = [v.x, v.y, v.z];
        const d = o ? Math.hypot(v.x - o[0], v.y - o[1], v.z - o[2]) : 0;
        if (d > 0.42) { bump++; x += b.cp ? b.cp[0][0] : 0; hard = Math.max(hard, d); }
      }
    }
    const a = st.acc / HEAP.DT;
    for (const b of act) {
      if (!b.cp) { act.delete(b); b.pp = b.lv = null; continue; }
      const o = b.pp || b.cp;
      if (b.st === 0 && vLen(vAdd(o[0], b.cp[0], -1)) < 1e-6) { W.place(b, b.cp[0], b.cp[1], H[b.h].s, 0); act.delete(b); b.pp = b.cp = b.lv = null; } else W.place(b, vMix(o[0], b.cp[0], a), qLerp(o[1], b.cp[1], a), H[b.h].s, 0);
    }
    for (const w of g.wave) if (w.on && w.p) W.place(w.b, w.p, w.r, H[w.b.h].s, 0);
    W.live = act.size > 0 || g.wave.length > 0;
    if (W.live) W.rev++;
    if (bump) say('patter', { n: bump * 9, big: g.wave.length > 0 || act.size > 34, x: x / bump, hard });
  }

  // ---------- чих: слон набирает воздух, камера отъезжает, лавина идёт через его голову ----------
  W.sneeze = (dry) => {
    if (st.sneezing) return;
    st.sneezing = true;
    say('achoo', { dry: !!dry });
    W.at(PLAY.ACHOO - 0.75, () => { st.wideTo = 1; });
    W.at(PLAY.ACHOO, () => { g.sneeze(dry); W.shake(1); say('sneeze', { left: g.left }); });
    W.at(PLAY.ACHOO + PLAY.EBB[0], () => { ebb = { t: W.t, from: st.sea, to: Math.min(st.sea, seaNow()) }; say('tide', { from: st.told, left: g.left }); st.told = g.left; });
    W.at(PLAY.ACHOO + PLAY.SHOW, () => { st.wideTo = 0; });
    W.at(PLAY.ACHOO + PLAY.SHOW + 0.7, () => { st.sneezing = false; say('calm'); if (L0() && g.layer() === W.L.feast[0]) say('feast'); });
  };
  const L0 = () => !!W.L.feast;
  Object.defineProperty(W, 'sneezing', { get: () => st.sneezing });
  W.at = (s, f) => { plan.push([W.t + s, f]); };

  // ---------- подсказка: пара, которую видно лучше всех ----------
  function bestPair(ok) {
    let best = null, top = 0;
    const edge = (b) => { const c = W.screen(b.vp); return c[0] < W.px * 0.16 || c[0] > W.px * 0.84 || c[1] > W.py * 0.80 || c[1] < W.py * 0.28 ? 0.15 : 1; };
    for (const [a, b] of g.pairs()) {
      if (ok && !ok(a)) continue;
      const cap = ok ? 200 : 30, s = Math.min(g.vis.get(a), cap) * Math.min(g.vis.get(b), cap) * (a.rear || b.rear ? 0.4 : 1) * edge(a) * edge(b);
      if (s > top) { top = s; best = [a, b]; }
    }
    return best;
  }
  W.best = (names) => {      // лучшая пара, как её увидит рабочая камера, из вещей с такими именами или из любых: её принесёт заставка
    const was = W.cam;
    W.cam = Object.assign({}, was, W.viewOf('work'));
    const P = bestPair((a) => !names || names.includes(kit.shapes[a.h].name));
    W.cam = was;
    return P;
  };
  W.hint = () => { if (W.blocked || hand) return null; st.tip = bestPair(); if (st.tip) { st.idle = PLAY.HINT; W.stats.hints++; say('hint'); } return st.tip; };
  function teach(dt) {
    W.tip = null;
    W.look = null;
    if (W.blocked || st.sneezing) { st.idle = 0; return; }
    st.idle += dt;
    const early = W.n === 1 && g.done < 2;
    if (hand) {
      st.tip = null;
      if (st.idle > (early ? 1.2 : 5)) for (const m of g.mates(hand.b).slice(0, 2)) W.glow[m.i] = Math.max(W.glow[m.i], 0.5 + 0.4 * Math.sin(W.t * 6));
      return;
    }
    if (st.idle < (early ? 0.7 : PLAY.LOOK)) { st.tip = null; return; }
    const gone = (P) => !P || P.some((b) => b.st > 1 || !g.vis.get(b));
    if (gone(st.tip)) st.tip = gone(W.first) ? bestPair() : W.first;
    if (!st.tip) {      // на виду нет ни одной пары — слон чихает и встряхивает гору
      if (g.calm > 30 && !g.wave.length && !pairs.length && g.left) W.sneeze(true);
      return;
    }
    W.look = st.tip[0].vp;
    if (!early && st.idle < PLAY.HINT) return;
    for (const b of st.tip) W.glow[b.i] = Math.max(W.glow[b.i], 0.45 + 0.45 * Math.sin(W.t * 5));
    if (early) { const a = W.screen(st.tip[0].vp), b = W.screen(st.tip[1].vp); W.tip = [a, [b[0], b[1] + PLAY.LIFT * 0.8]]; }
  }

  // ---------- проверки и чит: собрать пару без пальца ----------
  W.auto = () => {
    if (W.blocked || st.sneezing) return false;
    const P = g.pairs();
    if (!P.length) { if (g.calm > 30 && !pairs.length && g.left) W.sneeze(true); return false; }
    const [a, b] = P[Math.floor(R() * P.length)];
    if (hand) { const o = hand; hand = null; toss(o, W.px / 2, W.py * 0.66, 0, 0); }
    grab(a, 'auto', ...W.screen(a.vp));
    if (b.st < 2) { match(hand, b); return true; }
    return false;
  };
  W.cheat = (n) => { st.cheat = n; };

  // ---------- такт ----------
  W.tick = (dt) => {
    W.t += dt;
    for (let k = 0; k < plan.length; k++) if (W.t >= plan[k][0]) { const f = plan.splice(k--, 1)[0][1]; f(); }
    if (!g) return;
    const fade = Math.exp(-dt * 7), sink = 1 - Math.exp(-dt * 5);
    for (let i = 0; i < W.N; i++) { W.glow[i] *= fade; if (W.flash[i] > 0) W.flash[i] = Math.max(0, W.flash[i] - dt * 2); }
    for (const b of B) if (b.body) W.dim[b.i] += ((W.air[b.i] || b.st === 5 ? 0 : b.deep || 0) - W.dim[b.i]) * sink;
    if (W.film) { W.film.step(dt); return; }
    if (!ebb) sea(W.over || (view === 'work' && !from && !st.wide) ? 0 : view === 'title' ? seaNow() : st.sea);
    recede();
    if (view === 'title') { aim(dt); return; }
    if (!W.over) W.stats.t += dt;
    physics(dt);
    st.wide = clamp(st.wide + Math.sign(st.wideTo - st.wide) * dt / (st.wideTo ? 0.75 : 0.7), 0, 1);
    if (g.calm < 40 && g.seen !== st.k) { st.k = g.seen; lod(); }
    if (g.calm < 40) g.see();
    for (const e of g.ev) if (e.e === 'open') { W.skin[e.b.i] = e.b.k; W.near[e.b.i] = 1; }
    g.ev.length = 0;
    if (W.t - st.last > PLAY.STREAK) st.run = 0;
    st.glove = Math.max(0, st.glove - dt);
    aim(dt);
    stepHand(dt);
    stepTosses();
    stepPairs(dt);
    if (st.cheat > 0 && W.t - (st.cheatT || 0) > 0.16 && g.left && !hand && g.G.live.size < 40) { st.cheatT = W.t; if (W.auto()) st.cheat--; }
    teach(dt);
    if (g.due && !st.sneezing && !W.over) W.sneeze(false);
    if (!g.left && !pairs.length && !W.over) { W.over = 'win'; say('win'); }
  };
  // пары, которые ещё не сошлись на экране, счётчик считает несобранными
  W.left = () => (g ? g.left + pairs.filter((c) => !c.item).length : 0);
  W.quiet = () => !!g && !pairs.length && !hand && !tosses.length && !g.wave.length && !st.sneezing && !W.film && !W.over;
  W.acts = () => act.size;

  // ---------- сохранение посреди уровня: где лежит каждая половинка и что уже на полках ----------
  W.pack = () => ({
    n: W.n, heap: W.L.heap, t: +W.stats.t.toFixed(1), waves: g.waves, sneezes: g.sneezes,
    // вещи, которые ещё летят на полку, записаны уже стоящими
    shelf: [...W.items.filter((it) => it.n !== undefined).map((it) => [it.h, it.skin, it.n]), ...pairs.filter((c) => !c.item || c.item.n === undefined).map((c, i, L) => [c.h, c.k, c.n !== undefined ? c.n : used[c.h] + L.slice(0, i).filter((o) => o.h === c.h && o.n === undefined).length])],
    B: B.filter((b) => b.body).map((b) => { const [p, q] = g.G.pose(b); return [b.i, b.k, b.known, b.rear ? 1 : 0, ...[...p, ...q].map((v) => +v.toFixed(4))]; }),
  });
  return W;
};
