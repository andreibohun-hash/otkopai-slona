// Гора половинок: физика горы, рука, стык, оседание. Без DOM и three; RAPIER передают снаружи — одно ядро для игры и для бота.
export const RULE = {
  DT: 1 / 60, LIVE: 60,            // шаг физики; больше стольких тел сразу не будим
  FRIC: 0.6,  BOUNCE: 0.12, DENS: 500,
  WAKE: 0.012,                     // на сколько раздувается половинка, когда ищем соседей, м
  MOVE: 0.006,                     // сдвинулась на столько — будит тех, кто на ней лежит
  STILL: 14,                       // тактов покоя до сна
  WALL: { BACK: -2.84, FRONT: -0.72 },
};
// боковые стены идут вдоль краёв кадра: всё, что в горе, всегда видно на экране
export const EYE = { z: 1.15, k: 0.205, pad: 0.02 }; export const wallX = (z) => (EYE.z - z) * EYE.k + EYE.pad;
// откос за слоном и по бокам от него: посуда не проваливается туда, где её не видно. behind > 0 — точка за откосом
export const RAMP = { z: -1.80, a: 1.02 }; export const behind = (y, z) => (RAMP.z - z) * Math.sin(RAMP.a) - y * Math.cos(RAMP.a);
export const SEEN = 0x00010003;      // лучу видны слон, пол и половинки, но не стенки и откос
const h3 = (a, b, c) => Math.hypot(a, b, c);
export function makeGora(RAPIER, H, elephant) {
  const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 }); world.timestep = RULE.DT; world.integrationParameters.numSolverIterations = 4;
  const HALF = 0x0002ffff, REAR = 0x0002fffb, SOLID = 0x0001ffff, WALL = 0x0008ffff, fix = (d, g) => world.createCollider(d.setFriction(0.9).setCollisionGroups(g || SOLID)), Wl = RULE.WALL;      // первое слово — кто я, второе — с кем сталкиваюсь
  { const a = RAMP.a, L = 1.4; fix(RAPIER.ColliderDesc.cuboid(2, 0.05, L).setTranslation(0, L * Math.sin(a) - 0.05 * Math.cos(a), RAMP.z - L * Math.cos(a) - 0.05 * Math.sin(a)).setRotation({ x: Math.sin(a / 2), y: 0, z: 0, w: Math.cos(a / 2) }).setFriction(0.35), 0x0004ffff); }
  fix(RAPIER.ColliderDesc.cuboid(4, 0.1, 4).setTranslation(0, -0.1, 0)); fix(RAPIER.ColliderDesc.cuboid(3, 3, 0.1).setTranslation(0, 1, Wl.BACK - 0.1), WALL); fix(RAPIER.ColliderDesc.cuboid(3, 2, 0.3).setTranslation(0, 2, Wl.FRONT + 0.3), WALL); for (const s of [-1, 1]) { const a = Math.atan(EYE.k); fix(RAPIER.ColliderDesc.cuboid(0.1, 3, 3).setTranslation(s * (wallX(-2) + 0.1 / Math.cos(a)), 1, -2).setRotation({ x: 0, y: -Math.sin(s * a / 2), z: 0, w: Math.cos(a / 2) }), WALL); }
  const ele = fix(RAPIER.ColliderDesc.trimesh(elephant.pos, elephant.idx));
  const G = { world, RAPIER, H, ele, B: [], live: new Set(), queue: [], steps: 0, left: 0, hits: [] }, byCol = new Map();
  G.load = (P, front = P.length) => { for (const b of G.B) if (b.body) world.removeRigidBody(b.body); G.B = []; byCol.clear(); G.live.clear(); G.queue.length = 0; P.forEach((p, i) => { const S = H[p[0]].sides[p[1]], body = world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(p[2], p[3], p[4]).setRotation({ x: p[5], y: p[6], z: p[7], w: p[8] }).setLinearDamping(0.15).setAngularDamping(0.8)), col = world.createCollider(RAPIER.ColliderDesc.convexHull(S.hull).setFriction(RULE.FRIC).setRestitution(RULE.BOUNCE).setDensity(RULE.DENS).setCollisionGroups(i < front ? HALF : REAR).setContactForceEventThreshold(1), body); const b = { i, rear: i >= front, h: p[0], side: p[1], skin: 0, body, col, st: 0, still: 0, r: S.r, p0: [p[2], p[3], p[4]], q0: p.slice(5) }; G.B.push(b); byCol.set(col.handle, b); }); G.left = P.length / 2; world.step(); };
  G.of = (c) => byCol.get(c.handle);
  function rouse(b) { if (b.st !== 0) return; if (G.live.size >= RULE.LIVE) { if (!b.wait) { b.wait = 1; G.queue.push(b); } return; } b.wait = 0; b.st = 1; b.still = b.age = 0; b.mark = null; b.body.setBodyType(RAPIER.RigidBodyType.Dynamic, true); const p = b.body.translation(); b.p0 = [p.x, p.y, p.z]; const q = b.body.rotation(); b.q0 = [q.x, q.y, q.z, q.w]; G.live.add(b); }
  G.rouse = rouse;
  G.front = (b) => { b.rear = false; b.col.setCollisionGroups(HALF); };
  function rest(b) { if (b.rear) { const p = b.body.translation(); if (behind(p.y, p.z) < -b.r * 0.8) G.front(b); } b.st = 0; b.body.setBodyType(RAPIER.RigidBodyType.Fixed, false); G.live.delete(b); }
  // соседи: кто касается половинки, если её чуть раздуть
  G.around = (b, grow = RULE.WAKE) => { const S = H[b.h].sides[b.side], k = 1 + grow / S.r * 2.2, pts = S.hull.map((v) => v * k), sh = new RAPIER.ConvexPolyhedron(pts), out = []; world.intersectionsWithShape(b.body.translation(), b.body.rotation(), sh, (c) => { const o = byCol.get(c.handle); if (o && o !== b) out.push(o); return true; }); return out; };
  // вынуть из горы: сосед теряет опору и просыпается
  G.pull = (b) => { const near = G.around(b); if (b.st === 1) G.live.delete(b); b.st = 2; b.col.setEnabled(false); b.body.setBodyType(RAPIER.RigidBodyType.Fixed, false); for (const o of near) rouse(o); return near.length; };
  G.drop = (b, p, q, v) => { b.st = 0; b.col.setEnabled(true); b.body.setTranslation({ x: p[0], y: p[1], z: p[2] }, true); b.body.setRotation({ x: q[0], y: q[1], z: q[2], w: q[3] }, true); rouse(b); if (b.st !== 1) { G.queue.splice(G.queue.indexOf(b), 1); b.wait = 0; b.st = 1; b.body.setBodyType(RAPIER.RigidBodyType.Dynamic, true); G.live.add(b); } b.still = -20; b.age = 0; b.mark = null; b.body.setLinvel({ x: v[0], y: v[1], z: v[2] }, true); b.body.setAngvel({ x: v[2] * 2, y: 0, z: -v[0] * 2 }, true); };
  G.gone = (b) => { b.st = 4; world.removeRigidBody(b.body); byCol.delete(b.col.handle); b.body = null; };
  G.step = () => {
    while (G.queue.length && G.live.size < RULE.LIVE) { const b = G.queue.shift(); if (b.wait) { b.wait = 0; if (b.st === 0) rouse(b); } }
    if (!G.live.size) return false; world.step(); G.steps++;
    for (const b of [...G.live]) {
      const p = b.body.translation(), q = b.body.rotation(), v = b.body.linvel(), w = b.body.angvel(), m = h3(p.x - b.p0[0], p.y - b.p0[1], p.z - b.p0[2]), t = 1 - Math.abs(q.x * b.q0[0] + q.y * b.q0[1] + q.z * b.q0[2] + q.w * b.q0[3]);
      if (m > RULE.MOVE || t * b.r > 0.0012) { b.p0 = [p.x, p.y, p.z]; b.q0 = [q.x, q.y, q.z, q.w]; world.contactPairsWith(b.col, (c) => { const o = byCol.get(c.handle); if (o && o.st === 0 && o.body.translation().y > p.y - o.r * 0.35) rouse(o); }); }
      if (p.y < -0.5 || p.z > RULE.WALL.FRONT + 0.25) { b.body.setTranslation({ x: 0, y: 1.2, z: -1.2 }, true); b.body.setLinvel({ x: 0, y: 0, z: 0 }, true); }
      b.still = h3(v.x, v.y, v.z) < 0.04 && h3(w.x, w.y, w.z) < 0.4 ? b.still + 1 : 0; b.age++; let calm = b.still > RULE.STILL; if (b.age % 24 === 0) { const c = b.mark, z = [p.x, p.y, p.z, q.x, q.y, q.z, q.w]; calm = calm || (b.age > 60 && c && h3(z[0] - c[0], z[1] - c[1], z[2] - c[2]) < 0.004 && Math.abs(z[3] * c[3] + z[4] * c[4] + z[5] * c[5] + z[6] * c[6]) > 0.9995); b.mark = z; } if (calm) rest(b);      // дрожит на месте — тоже спит
    } return true;
  };
  return G;
}
// узоры: пары одной формы, которые откроются примерно в одно время, получают один узор. sets — палитры от внешнего слоя к внутреннему;
// в слое у каждой формы 1–2 узора: видов на экране мало, поэтому у видимой половинки почти всегда видна и вторая
export function dress(P, H, sets, R, top = 1.65, two = 0.5) {
  const rank = P.map((p) => { const e = Math.hypot(p[2] / 0.95, (p[4] + 2.05) / 1.0, p[3] / top); return e + (p[4] < -2.55 ? -0.5 : 0) + p[3] * 0.25; }), N = P.length, skin = new Uint8Array(N), mate = new Int16Array(N).fill(-1), order = rank.map((v, i) => i).sort((a, b) => rank[b] - rank[a]), pos = new Float32Array(N); order.forEach((i, k) => { pos[i] = k / N; });
  const kinds = sets.map((S, l) => { const cnt = new Array(16).fill(0); return H.map(() => { const n = R() < two ? 2 : 1, o = S.slice().sort((a, b) => cnt[a] - cnt[b] || R() - 0.5).slice(0, n); for (const k of o) cnt[k]++; return o; }); });
  for (let h = 0; h < H.length; h++) { const a = [], b = []; for (const i of order) if (P[i][0] === h) (P[i][1] ? b : a).push(i); a.forEach((i, n) => { const j = b[n]; if (j === undefined) return; const l = Math.min(sets.length - 1, Math.floor((pos[i] + pos[j]) / 2 * sets.length)), S = kinds[l][h]; skin[i] = skin[j] = S[n % S.length]; mate[i] = j; mate[j] = i; }); } return { skin, mate, pos };
}
