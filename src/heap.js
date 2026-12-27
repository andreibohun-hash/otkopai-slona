'use strict';
/* ЯДРО */
// Гора половинок: физика (Rapier передают снаружи), что видно, какой узор у открывшейся половинки, ход, чих с лавиной, камера уровня.
// Без DOM и three: одно и то же исполняют страница, бот и тесты. Стоит на core.js.
const HEAP = {
  DT: 1 / 60,
  LIVE: 60,                        // больше стольких половинок сразу не будим: такт физики остаётся коротким
  FRIC: 0.6, BOUNCE: 0.12, DENS: 500,
  WAKE: 0.012,                     // м: на сколько раздувается половинка, когда ищем соседей
  MOVE: 0.006,                     // м: сдвинулась на столько — будит тех, кто на ней лежит
  STILL: 14,                       // тактов покоя до сна
  BACK: -2.84, FRONT: -0.10, EDGE: 0.13,      // задняя и передняя невидимые стенки; боковые — на полвещи за краем кадра
  KICK: 0.55,                      // м/с: как сильно встряхивает соседей, когда половинку выдернули
  WANT: 0.86,                      // с такой вероятностью открывшаяся половинка — пара к одной из видимых
  FRESH: 3,                        // видимых узоров одной формы не больше стольких
  WAVES: 3,                        // за сколько чихов приходит запас из-за слона
  WAVE: { STEP: 1.3, ARC: 26, OVER: 0.26 },      // лавина: тактов между половинками, тактов на дугу, высота дуги
  RAYS: { X: 40, Y: 86, PART: 10, SEE: 4 },      // сетка лучей «что видно», на сколько кадров разложена, сколько лучей — уже видно
  EYE: [{ y: 1.42, z: 1.15, pitch: -13, fov: 48 }, { y: 1.36, z: 1.15, pitch: -20.5, fov: 48 }],      // камера: гора целая → горы почти нет
};
const RAD = Math.PI / 180;
// Боковые стены идут вдоль краёв кадра, но за ним: крайние вещи обрезаны экраном наполовину. Гора нигде не кончается зазором,
// и всё, что лежит у стены, можно взять за видимую половину. Передняя стена — ниже нижнего края кадра
const wallX = (z) => (1.15 - z) * 0.205 + HEAP.EDGE;
// откос за слоном: посуда не проваливается туда, где её не видно. behind > 0 — точка за откосом
const RAMP = { z: -1.80, a: 1.02 };
const behind = (y, z) => (RAMP.z - z) * Math.sin(RAMP.a) - y * Math.cos(RAMP.a);
// кто с кем сталкивается: первое слово — кто я, второе — с кем
const GROUP = { SOLID: 0x0001ffff, HALF: 0x0002ffff, REAR: 0x0002fffb, RAMP: 0x0004ffff, WALL: 0x0008ffff, SEEN: 0x00010003 };      // SEEN — лучу видны слон, пол и половинки

// сетка слона из elephant.glb (ArrayBuffer) как неподвижное тело
function elephantMesh(buf, dz = -2.2) {
  const d = new DataView(buf), n = d.getUint32(12, true), J = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 20, n))), bin = 20 + n + 8;
  const read = (i) => {
    const a = J.accessors[i], v = J.bufferViews[a.bufferView], c = { SCALAR: 1, VEC3: 3 }[a.type], size = { 5126: 4, 5125: 4, 5123: 2 }[a.componentType];
    const step = v.byteStride || c * size, from = bin + (v.byteOffset || 0) + (a.byteOffset || 0), out = a.componentType === 5126 ? new Float32Array(a.count * c) : new Uint32Array(a.count * c);
    for (let k = 0; k < a.count; k++) for (let e = 0; e < c; e++) {
      const q = from + k * step + e * size;
      out[k * c + e] = a.componentType === 5126 ? d.getFloat32(q, true) : size === 4 ? d.getUint32(q, true) : d.getUint16(q, true);
    }
    return out;
  };
  const p = J.meshes[0].primitives[0], pos = read(p.attributes.POSITION);
  for (let i = 2; i < pos.length; i += 3) pos[i] += dz;
  return { pos, idx: read(p.indices) };
}

// ---------- физика ----------
// Все половинки лежат неподвижными телами; просыпаются только соседи той, которую тронули.
// b.st: 0 лежит, 1 движется, 2 в руке, 4 собрана, 5 летит в лавине
function makePile(RAPIER, kit, K, elephant) {
  const { Fixed, Dynamic } = RAPIER.RigidBodyType, Shape = RAPIER.ColliderDesc, world = new RAPIER.World({ x: 0, y: -9.81, z: 0 }), byCol = new Map();
  world.timestep = HEAP.DT;
  world.integrationParameters.numSolverIterations = 4;
  const fix = (d, group) => world.createCollider(d.setFriction(0.9).setCollisionGroups(group || GROUP.SOLID));
  {      // пол, откос за слоном, невидимые стенки, слон
    const a = RAMP.a, L = 1.4, side = Math.atan(0.205);
    fix(Shape.cuboid(4, 0.1, 4).setTranslation(0, -0.1, 0));
    fix(Shape.cuboid(2, 0.05, L).setTranslation(0, L * Math.sin(a) - 0.05 * Math.cos(a), RAMP.z - L * Math.cos(a) - 0.05 * Math.sin(a)).setRotation({ x: Math.sin(a / 2), y: 0, z: 0, w: Math.cos(a / 2) }), GROUP.RAMP);
    fix(Shape.cuboid(3, 3, 0.1).setTranslation(0, 1, HEAP.BACK - 0.1), GROUP.WALL);
    fix(Shape.cuboid(3, 2, 0.3).setTranslation(0, 2, HEAP.FRONT + 0.3), GROUP.WALL);
    for (const s of [-1, 1]) fix(Shape.cuboid(0.1, 3, 3).setTranslation(s * (wallX(-2) + 0.1 / Math.cos(side)), 1, -2).setRotation({ x: 0, y: -Math.sin(s * side / 2), z: 0, w: Math.cos(side / 2) }), GROUP.WALL);
    fix(Shape.trimesh(elephant.pos, elephant.idx));
  }
  const hulls = kit.shapes.map((S) => S.sides.map((d) => d.hull.map((v) => v * S.st * K)));
  const G = { world, RAPIER, B: [], live: new Set(), queue: [], steps: 0, size: (h, side) => kit.shapes[h].sides[side].r * kit.shapes[h].st * K };

  G.load = (P, front) => {
    P.forEach((p, i) => {
      const body = world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(p[2], p[3], p[4]).setRotation({ x: p[5], y: p[6], z: p[7], w: p[8] }).setLinearDamping(0.15).setAngularDamping(0.8));
      const col = world.createCollider(Shape.convexHull(hulls[p[0]][p[1]]).setFriction(HEAP.FRIC).setRestitution(HEAP.BOUNCE).setDensity(HEAP.DENS).setCollisionGroups(i < front ? GROUP.HALF : GROUP.REAR), body);
      const b = { i, h: p[0], side: p[1], k: 0, rear: i >= front, body, col, st: 0, still: 0, age: 0, r: G.size(p[0], p[1]), p0: null, q0: null, mark: null, wait: false };
      G.B.push(b);
      byCol.set(col.handle, b);
    });
    world.step();
  };
  G.of = (col) => byCol.get(col.handle) || null;
  G.pose = (b) => { const p = b.body.translation(), q = b.body.rotation(); return [[p.x, p.y, p.z], [q.x, q.y, q.z, q.w]]; };
  const stamp = (b) => { [b.p0, b.q0] = G.pose(b); };

  G.rouse = (b) => {
    if (b.st !== 0) return;
    if (G.live.size >= HEAP.LIVE) {
      if (!b.wait) { b.wait = true; G.queue.push(b); }
      return;
    }
    b.wait = false;
    b.st = 1;
    b.still = b.age = 0;
    b.mark = null;
    b.body.setBodyType(Dynamic, true);
    stamp(b);
    G.live.add(b);
  };
  G.front = (b) => { b.rear = false; b.col.setCollisionGroups(GROUP.HALF); };
  function rest(b) {
    if (b.rear) { const p = b.body.translation(); if (behind(p.y, p.z) < -b.r * 0.8) G.front(b); }
    b.st = 0;
    b.body.setBodyType(Fixed, false);
    G.live.delete(b);
  }
  // соседи: кто касается половинки, если её чуть раздуть
  G.around = (b, grow = HEAP.WAKE) => {
    const k = 1 + grow / b.r * 2.2, shape = new RAPIER.ConvexPolyhedron(hulls[b.h][b.side].map((v) => v * k)), out = [];
    world.intersectionsWithShape(b.body.translation(), b.body.rotation(), shape, (c) => { const o = byCol.get(c.handle); if (o && o !== b) out.push(o); return true; });
    return out;
  };
  // вынуть из горы: соседи теряют опору и просыпаются
  G.pull = (b) => {
    const near = G.around(b);
    G.live.delete(b);
    b.st = 2;
    b.col.setEnabled(false);
    b.body.setBodyType(Fixed, false);
    for (const o of near) G.rouse(o);
  };
  G.drop = (b, p, q, v) => {      // вернуть в гору в точке p со скоростью v
    b.st = 0;
    b.col.setEnabled(true);
    b.body.setTranslation({ x: p[0], y: p[1], z: p[2] }, true);
    b.body.setRotation({ x: q[0], y: q[1], z: q[2], w: q[3] }, true);
    G.rouse(b);
    if (b.st !== 1) {      // мест среди живых нет, но эта — вне очереди
      G.queue.splice(G.queue.indexOf(b), 1);
      b.wait = false;
      b.st = 1;
      b.body.setBodyType(Dynamic, true);
      stamp(b);
      G.live.add(b);
    }
    b.still = -20;
    b.age = 0;
    b.mark = null;
    b.body.setLinvel({ x: v[0], y: v[1], z: v[2] }, true);
    b.body.setAngvel({ x: v[2] * 2, y: 0, z: -v[0] * 2 }, true);
  };
  G.gone = (b) => {
    b.st = 4;
    G.live.delete(b);
    byCol.delete(b.col.handle);
    world.removeRigidBody(b.body);
    b.body = null;
  };
  G.free = () => world.free();

  G.step = () => {
    while (G.queue.length && G.live.size < HEAP.LIVE) {
      const b = G.queue.shift();
      if (b.wait) { b.wait = false; if (b.st === 0) G.rouse(b); }
    }
    if (!G.live.size) return false;
    world.step();
    G.steps++;
    for (const b of [...G.live]) {
      const [p, q] = G.pose(b), v = b.body.linvel(), w = b.body.angvel();
      const moved = Math.hypot(p[0] - b.p0[0], p[1] - b.p0[1], p[2] - b.p0[2]), turned = 1 - Math.abs(q[0] * b.q0[0] + q[1] * b.q0[1] + q[2] * b.q0[2] + q[3] * b.q0[3]);
      if (moved > HEAP.MOVE || turned * b.r > 0.0012) {
        b.p0 = p;
        b.q0 = q;
        world.contactPairsWith(b.col, (c) => { const o = byCol.get(c.handle); if (o && o.st === 0 && o.body.translation().y > p[1] - o.r * 0.35) G.rouse(o); });
      }
      if (p[1] < -0.5 || p[2] > HEAP.FRONT + 0.25) {      // вылетела за край — вернуть сверху
        b.body.setTranslation({ x: 0, y: 1.2, z: -1.2 }, true);
        b.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
      }
      b.still = Math.hypot(v.x, v.y, v.z) < 0.04 && Math.hypot(w.x, w.y, w.z) < 0.4 ? b.still + 1 : 0;
      b.age++;
      let calm = b.still > HEAP.STILL;
      if (b.age % 24 === 0) {      // дрожит на месте — тоже спит
        const m = b.mark;
        calm = calm || (b.age > 60 && !!m && Math.hypot(p[0] - m[0], p[1] - m[1], p[2] - m[2]) < 0.004 && Math.abs(q[0] * m[3] + q[1] * m[4] + q[2] * m[5] + q[3] * m[6]) > 0.9995);
        b.mark = [...p, ...q];
      }
      if (calm) rest(b);
    }
    return true;
  };
  return G;
}

// ---------- правила уровня ----------
// heap — файл горы { K, front, P }, L — уровень из levelOf, R — случайность, past — сохранение { waves, sneezes, B: [[номер, узор, известен, запас, x, y, z, поворот]] }
function makeGame(RAPIER, kit, heap, L, elephant, R, asp = 390 / 844, past = null) {
  const G = makePile(RAPIER, kit, heap.K, elephant), kept = past && new Map(past.B.map((r) => [r[0], r]));
  G.load(heap.P.map((p, i) => { const r = kept && kept.get(i); return r ? [p[0], p[1], ...r.slice(4)] : p; }), heap.front);
  const B = G.B, all = B.length / 2, STAGES = CFG.STAGES, ev = [];
  if (kept) for (const b of B) { const r = kept.get(b.i); if (!r) G.gone(b); else if (!r[3] && b.rear) G.front(b); }
  const left = B.filter((b) => b.body).length / 2;
  const g = {
    G, B, L, ev, all, left, done: all - left, stage: Math.round(all / STAGES), sneezes: past ? past.sneezes : 0, waves: past ? past.waves : HEAP.WAVES,
    vis: new Map(), hand: null, wave: [], due: false, t: 0, calm: 0, seen: 0, k: 0, goal: 0, cam: { x: 0, y: 0, z: 0, pitch: 0, yaw: 0, fov: 48, asp },
  };
  const inHeap = (b) => b.st < 2, alike = (h) => kit.shapes[h].alike;
  g.fits = (a, b) => a !== b && a.h === b.h && a.k === b.k && (alike(a.h) || a.side !== b.side);

  // ---------- узор решается, когда половинка открывается ----------
  // known[h][сторона][узор] — сколько открытых половинок в игре, hid[h][сторона] — сколько ещё не открыто. Поэтому у каждой найдётся вторая
  const known = kit.shapes.map(() => [new Int16Array(CFG.SKINS), new Int16Array(CFG.SKINS)]), hid = kit.shapes.map(() => [0, 0]);
  const pal = L.pal.map((S, s) => (L.feast && L.feast[0] === s ? [L.feast[1]] : S)), kinds = pal.map((S) => {      // у каждой формы на отрезке один-два узора
    const used = new Int8Array(CFG.SKINS);
    return kit.shapes.map((T) => {
      const own = S.filter((k) => !(T.name === 'slonik' && k === CFG.DARK && S.length > 1)).sort((a, b) => used[a] - used[b] || R() - 0.5).slice(0, R() < 0.5 ? 2 : 1);
      for (const k of own) used[k]++;
      return own;
    });
  });
  g.layer = () => Math.min(STAGES - 1, Math.floor((1 - g.left / g.all) * STAGES));
  for (const b of B) {
    b.known = b.seen = b.took = 0;
    b.k = pal[0][b.i % pal[0].length];
    if (!b.body) continue;
    const r = kept && kept.get(b.i);
    if (r) b.k = r[1];
    if (r && r[2]) { b.known = 1; known[b.h][b.side][b.k]++; } else hid[b.h][b.side]++;
  }
  // узоры, которым не хватает такой половинки: [узор, сколько]
  function wanted(h, side) {
    const [a, b] = known[h], out = [];
    for (let k = 0; k < CFG.SKINS; k++) { const n = alike(h) ? (a[k] + b[k]) % 2 : known[h][1 - side][k] - known[h][side][k]; if (n > 0) out.push([k, n]); }
    return out;
  }
  g.open = (b) => {
    if (b.known) return;
    const h = b.h, owe = wanted(h, b.side), sum = owe.reduce((s, e) => s + e[1], 0), free = alike(h) ? hid[h][0] + hid[h][1] : hid[h][b.side], must = free <= sum;
    const seen = new Map();      // видимые этой формы: узор → [таких же, подходящих]
    const count = (o) => { const c = seen.get(o.k) || [0, 0]; c[!alike(h) && o.side === b.side ? 0 : 1]++; seen.set(o.k, c); };
    for (const [o] of g.vis) if (o !== b && o.known && o.h === h && inHeap(o)) count(o);
    if (g.hand && g.hand !== b && g.hand.h === h) count(g.hand);
    const lone = owe.map((e) => e[0]).filter((k) => { const c = seen.get(k); return c && (alike(h) ? c[1] % 2 : c[1] > c[0]); });
    const any = (S) => S[Math.floor(R() * S.length)];
    let k;
    if (lone.length && (must || R() < HEAP.WANT)) k = any(lone);
    else if (must || (seen.size >= HEAP.FRESH && owe.length)) k = any(owe)[0];
    else {
      const S = kinds[g.layer()][h], fresh = S.filter((q) => !seen.has(q));
      k = any(fresh.length ? fresh : S);
    }
    b.known = 1;
    b.k = k;
    hid[h][b.side]--;
    known[h][b.side][k]++;
    ev.push({ e: 'open', b });
  };
  const drop = (b) => { known[b.h][b.side][b.k]--; };
  // половинку прикрыло, и в руках она не была: узор снова не решён — у следующей открывшейся почти всегда найдётся пара на виду
  function forget() {
    for (const b of B) if (b.known && !b.took && b.st === 0 && g.seen - b.seen > 3) { b.known = 0; drop(b); hid[b.h][b.side]++; }
  }

  // ---------- что видно: лучи из камеры уровня, часть сетки за кадр ----------
  const ray = new RAPIER.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: -1 });
  g.aim = (nx, ny) => {      // точка кадра −1…1 → луч из камеры
    const C = g.cam, t = Math.tan(C.fov * RAD / 2), x = nx * t * C.asp, y = ny * t, c = Math.cos(C.pitch), s = Math.sin(C.pitch), l = 1 / Math.hypot(x, y, 1);
    ray.origin.x = C.x; ray.origin.y = C.y; ray.origin.z = C.z;
    ray.dir.x = x * l; ray.dir.y = (y * c + s) * l; ray.dir.z = (y * s - c) * l;
    return ray;
  };
  g.hit = (nx, ny) => G.world.castRay(g.aim(nx, ny), 6, true, undefined, GROUP.SEEN);
  g.cast = (nx, ny) => { const hit = g.hit(nx, ny); return hit ? G.of(hit.collider) : null; };
  let part = 0, cur = new Map();
  function look(n) {
    const fresh = [], { X, Y, PART } = HEAP.RAYS;
    for (let j = n; j < Y; j += PART) for (let i = 0; i < X; i++) {
      const b = g.cast((i + 0.5) / X * 2 - 1, 1 - (j + 0.5) / Y * 2);
      if (!b) continue;
      const c = (cur.get(b) || 0) + 1;
      cur.set(b, c);
      if (c === 1) { b.seen = g.seen; if (!b.known) fresh.push(b); }
    }
    for (const b of fresh) g.open(b);
  }
  g.see = (whole) => {
    do {
      look(part);
      part = (part + 1) % HEAP.RAYS.PART;
      if (!part) { g.vis = cur; cur = new Map(); g.seen++; forget(); }
    } while (whole && part);
  };
  g.sees = (b, n = HEAP.RAYS.SEE) => inHeap(b) && (g.vis.get(b) || 0) >= n;
  g.visible = () => [...g.vis.keys()].filter((b) => g.sees(b));
  g.mates = (a) => [...g.vis.keys()].filter((b) => inHeap(b) && g.fits(a, b));
  g.pairs = () => {
    const V = g.visible(), out = [];
    V.forEach((a, i) => { for (let j = i + 1; j < V.length; j++) if (g.fits(a, V[j])) out.push([a, V[j]]); });
    return out;
  };

  // ---------- ход ----------
  g.take = (b) => {      // выдернул — соседи подскочили, брякнули и просели
    const near = G.around(b, 0.03), [p] = G.pose(b);
    for (const o of near) g.open(o);
    g.open(b);
    b.took = 1;
    G.pull(b);
    g.calm = 0;
    for (const o of near) if (o.st === 1) {
      const [q] = G.pose(o), d = vAdd(q, p, -1), l = vLen(d) || 1, k = HEAP.KICK * (0.6 + R() * 0.8);
      o.body.setLinvel({ x: -d[0] / l * k * 0.4, y: k * (d[1] > 0 ? 0.2 : 0.7), z: k * 0.55 }, true);
      o.body.setAngvel({ x: (R() - 0.5) * 9 * k, y: (R() - 0.5) * 9 * k, z: (R() - 0.5) * 9 * k }, true);
    }
  };
  g.put = (b, p, q, v) => { G.drop(b, p, q, v); G.front(b); g.calm = 0; };
  g.join = (a, b) => {
    for (const x of [a, b]) { drop(x); G.gone(x); }
    g.left--;
    g.done++;
    if (g.left > g.stage * 0.5 && g.done % g.stage === 0) g.due = true;
    ev.push({ e: 'join', h: a.h, k: a.k, left: g.left });
  };

  // ---------- чих: запас из-за слона лавиной через голову; запаса нет — гора подпрыгивает ----------
  g.sneeze = (dry) => {      // dry — пар не видно: вперёд летит и то, что лежит глубоко
    g.due = false;
    g.sneezes++;
    const y = (b) => b.body.translation().y, L0 = B.filter((b) => b.st === 0 && (b.rear || (dry ? !g.sees(b, 9) : b.body.translation().z < -1.84 && !g.sees(b, 3)))).sort((a, b) => y(b) - y(a));
    const n = Math.min(L0.length, Math.ceil(L0.length / Math.max(1, g.waves)));
    g.waves = Math.max(0, g.waves - 1);
    ev.push({ e: 'sneeze', n });
    L0.slice(0, n).forEach((b, i) => {
      const [p, q] = G.pose(b), z = dry ? -1.24 + R() * 0.26 : -1.72 + R() * 0.24, w = wallX(z) - 0.13, axis = [R() - 0.5, R() - 0.5, R() - 0.5], l = vLen(axis) || 1;
      g.wave.push({ b, t: g.t + 2 + i * HEAP.WAVE.STEP, from: p, to: [clamp(p[0] * 0.7 + (R() - 0.5) * 0.5, -w, w), Math.max(1.42, p[1]) + 0.05 + R() * 0.16, z], q, axis: axis.map((v) => v / l), spin: 3 + R() * 5, on: false });
    });
    if (!n) for (const b of B.filter((o) => o.st === 0).sort((a, b) => y(b) - y(a)).slice(0, HEAP.LIVE)) {
      G.rouse(b);
      if (b.st !== 1) continue;
      b.body.setLinvel({ x: (R() - 0.5) * 0.7, y: 0.8 + R() * 1.1, z: 0.25 + R() * 0.7 }, true);
      b.body.setAngvel({ x: (R() - 0.5) * 6, y: (R() - 0.5) * 6, z: (R() - 0.5) * 6 }, true);
    }
  };
  function flow() {      // половинки лавины летят дугой, приземляются и дальше живут по физике
    if (!g.wave.length) return;
    g.wave = g.wave.filter((w) => {
      const u = (g.t - w.t) / HEAP.WAVE.ARC, b = w.b;
      if (u < 0) return true;
      if (!w.on) {
        w.on = true;
        g.open(b);
        const near = G.around(b);
        b.st = 5;
        b.col.setEnabled(false);
        for (const o of near) if (!o.rear) G.rouse(o);
      }
      if (u >= 1) {
        G.drop(b, w.p, w.r, [(R() - 0.5) * 0.5, 0.2, 1.1 + R() * 0.9]);
        G.front(b);
        b.body.setAngvel({ x: w.axis[0] * w.spin * 0.6, y: w.axis[1] * w.spin * 0.6, z: w.axis[2] * w.spin * 0.6 }, true);
        return false;
      }
      const e = smooth(u);
      w.p = [mix(w.from[0], w.to[0], e), mix(w.from[1], w.to[1], u) + Math.sin(u * Math.PI) * HEAP.WAVE.OVER, mix(w.from[2], w.to[2], e)];
      w.r = qMul(qAxis(w.axis[0], w.axis[1], w.axis[2], w.spin * 0.5 * u), w.q);
      return true;
    });
  }

  // ---------- камера уровня опускается вместе с горой ----------
  const topOf = () => {
    const Y = [];
    for (const b of B) if (inHeap(b)) { const y = b.body.translation().y; if (y > 0.05) Y.push(y); }
    Y.sort((a, b) => b - a);
    return Y[Math.min(Y.length - 1, 6)] || 0.2;
  };
  g.eye = (dt, now) => {
    if (now || g.t % 20 === 0) g.goal = clamp((1.62 - topOf()) / 1.2, 0, 1);
    g.k += (g.goal - g.k) * (now ? 1 : 1 - Math.exp(-dt * 0.9));
    const [a, b] = HEAP.EYE, C = g.cam;
    C.y = mix(a.y, b.y, g.k);
    C.z = mix(a.z, b.z, g.k);
    C.pitch = mix(a.pitch, b.pitch, g.k) * RAD;
    C.fov = C.asp > 0.49 ? 2 * Math.atan(0.218 / C.asp) / RAD : mix(a.fov, b.fov, g.k);      // широкий кадр (панели браузера): гора всё равно от края до края
  };
  g.step = () => {
    g.t++;
    flow();
    const on = G.step();
    g.eye(HEAP.DT);
    const busy = on || g.wave.length > 0;
    g.calm = busy ? 0 : g.calm + 1;
    return busy;
  };
  g.eye(0, true);
  g.see(true);
  g.see(true);
  return g;
}
/* КОНЕЦ ЯДРА */
