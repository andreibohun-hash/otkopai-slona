// Правила пробы «Половинки» поверх физики горы: что видно, какой узор у открывшейся половинки, стык, чих с лавиной, камера. Без DOM и three — одно и то же для страницы и для бота.
import { makeGora, wallX, SEEN } from './gora.js';
export const LVL = {
  STAGES: 7,                       // на сколько отрезков делит уровень чих слона
  KICK: 0.55,                      // м/с: как сильно встряхивает соседей, когда половинку выдернули
  WANT: 0.86,                      // с такой вероятностью открывшаяся половинка — пара к одной из видимых
  FRESH: 3,                        // видимых видов одной формы не больше стольких
  PAL: [[0, 1, 3, 2], [1, 3, 6, 0], [0, 7, 3, 6], [8, 3, 1, 2], [0, 1, 5, 6], [4, 3, 1, 9], [0, 1, 3, 2]],      // узоры по слоям, сверху вниз
  EYE: [{ y: 1.42, z: 1.15, pitch: -13, fov: 48 }, { y: 1.36, z: 1.15, pitch: -20.5, fov: 48 }],      // камера: гора целая → горы почти нет
  WAVE: { STEP: 1.3, ARC: 26, OVER: 0.26 },      // лавина: тактов между половинками, тактов на дугу, высота дуги
  NX: 40, NY: 86, PART: 10,        // сетка лучей «что видно» и на сколько кадров она разложена
};
const RAD = Math.PI / 180, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), mix = (a, b, k) => a + (b - a) * k;
export function makeGame(RAPIER, H, E, J, R, asp = 390 / 844, past = null) {
  const G = makeGora(RAPIER, H, E); if (past) { const S = new Map(past.B.map((r) => [r[0], r])); J = { P: J.P.map((p, i) => { const r = S.get(i); return r ? [p[0], p[1], ...r.slice(4)] : p; }), front: J.front, S }; } G.load(J.P, J.front); if (J.S) for (const b of G.B) { const r = J.S.get(b.i); if (!r) G.gone(b); else if (!r[3] && b.rear) G.front(b); }
  const N = G.B.length, rest = G.B.filter((b) => b.body).length / 2, ev = [], g = { G, B: G.B, H, ev, left: rest, all: N / 2, done: N / 2 - rest, sneezes: past ? past.sneezes : 0, waves: past ? past.waves : 3, stage: Math.round(N / 2 / LVL.STAGES), vis: new Map(), hand: null, cam: { x: 0, y: 1.42, z: 1.15, pitch: -13 * RAD, yaw: 0, fov: 48, asp }, k: 0, wave: [], t: 0, seen: 0, calm: 0 };
  const hid = H.map(() => [0, 0]), debt = H.map(() => new Array(16).fill(0)); for (const b of G.B) { b.known = b.seen = 0; b.k = LVL.PAL[0][b.i % 4]; if (!b.body) continue; hid[b.h][b.side]++; const r = J.S && J.S.get(b.i); if (r) { b.k = r[1]; if (r[2]) { b.known = 1; debt[b.h][b.k] += b.side ? -1 : 1; hid[b.h][b.side]--; } } }
  // ---------- узор решается, когда половинка впервые открывается ----------
  const inHeap = (b) => b.st < 2, layer = () => Math.min(LVL.PAL.length - 1, Math.floor((1 - g.left / g.all) * LVL.PAL.length)), kinds = LVL.PAL.map((S) => { const c = new Array(16).fill(0); return H.map(() => { const o = S.slice().sort((a, b) => c[a] - c[b] || R() - 0.5).slice(0, R() < 0.5 ? 2 : 1); for (const k of o) c[k]++; return o; }); });
  g.open = (b) => {
    if (b.known) return; b.known = 1; const s = b.side, sg = s ? -1 : 1, D = debt[b.h], same = new Map(), need = new Map(); for (const [o] of g.vis) if (o !== b && o.known && o.h === b.h && inHeap(o)) (o.side === s ? same : need).set(o.k, ((o.side === s ? same : need).get(o.k) || 0) + 1); if (g.hand && g.hand.h === b.h && g.hand.side !== s) need.set(g.hand.k, (need.get(g.hand.k) || 0) + 1);
    const lone = [...need].filter(([k, n]) => (same.get(k) || 0) < n && D[k] * sg < 0).map(([k]) => k), owe = D.map((v, k) => [v * sg, k]).filter(([v]) => v < 0).map(([, k]) => k), sum = owe.reduce((a, k) => a - D[k] * sg, 0), must = hid[b.h][s] - 1 < sum; let k;
    if (lone.length && (must || R() < LVL.WANT)) k = lone[Math.floor(R() * lone.length)]; else if (must || new Set([...need.keys(), ...same.keys()]).size >= LVL.FRESH && owe.length) k = owe[Math.floor(R() * owe.length)]; else { const S = kinds[layer()][b.h]; k = S[Math.floor(R() * S.length)]; }
    b.k = k; D[k] += sg; hid[b.h][s]--; ev.push({ e: 'open', b });
  };
  // половинку прикрыло, и в руках она не была: узор снова не решён — так у следующей открывшейся почти всегда найдётся пара на виду
  function forget() { for (const b of G.B) if (b.known && !b.took && b.st === 0 && g.seen - b.seen > 3) { b.known = 0; debt[b.h][b.k] -= b.side ? -1 : 1; hid[b.h][b.side]++; } }
  // ---------- что видно: лучи из камеры, часть сетки за кадр ----------
  const ray = new RAPIER.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: -1 }); g.cast = (nx, ny) => { const C = g.cam, t = Math.tan(C.fov * RAD / 2), x = nx * t * C.asp, y = ny * t, cp = Math.cos(C.pitch), sp = Math.sin(C.pitch), l = 1 / Math.hypot(x, y, 1); ray.origin.x = C.x; ray.origin.y = C.y; ray.origin.z = C.z; ray.dir.x = x * l; ray.dir.y = (y * cp + sp) * l; ray.dir.z = (y * sp - cp) * l; const hit = G.world.castRay(ray, 6, true, undefined, SEEN); return hit ? G.of(hit.collider) || null : null; };
  let part = 0, cur = new Map(); const look = (n) => { const fresh = []; for (let j = n; j < LVL.NY; j += LVL.PART) for (let i = 0; i < LVL.NX; i++) { const b = g.cast((i + 0.5) / LVL.NX * 2 - 1, 1 - (j + 0.5) / LVL.NY * 2); if (b) { const c = (cur.get(b) || 0) + 1; cur.set(b, c); if (c === 1) { b.seen = g.seen; if (!b.known) fresh.push(b); } } } for (const b of fresh) g.open(b); };
  g.see = (all) => { do { look(part); part = (part + 1) % LVL.PART; if (!part) { g.vis = cur; cur = new Map(); g.seen++; forget(); } } while (all && part); };
  const vis = (b, n = 4) => (g.vis.get(b) || 0) >= n; g.visible = () => [...g.vis.keys()].filter((b) => inHeap(b) && vis(b)); g.fits = (a, b) => a.h === b.h && a.k === b.k && a.side !== b.side; g.mates = (a) => [...g.vis.keys()].filter((b) => inHeap(b) && g.fits(a, b));
  g.pairs = () => { const V = g.visible(), o = []; for (const a of V) if (!a.side) for (const b of V) if (b.side && g.fits(a, b)) o.push([a, b]); return o; };
  // ---------- ход ----------
  g.take = (b) => {      // выдернул — соседи подскочили, брякнули и просели
    const near = G.around(b, 0.03), p = b.body.translation(); for (const o of near) g.open(o); g.open(b); b.took = 1; G.pull(b); g.calm = 0;
    for (const o of near) if (o.st === 1) { const q = o.body.translation(), x = q.x - p.x, y = q.y - p.y, z = q.z - p.z, l = Math.hypot(x, y, z) || 1, k = LVL.KICK * (0.6 + R() * 0.8); o.body.setLinvel({ x: -x / l * k * 0.4, y: k * (y > 0 ? 0.2 : 0.7), z: k * 0.55 }, true); o.body.setAngvel({ x: (R() - 0.5) * 9 * k, y: (R() - 0.5) * 9 * k, z: (R() - 0.5) * 9 * k }, true); }
  };
  g.put = (b, p, q, v) => { G.drop(b, p, q, v); G.front(b); g.calm = 0; };
  g.join = (a, b) => { for (const x of [a, b]) { debt[x.h][x.k] -= x.side ? -1 : 1; G.gone(x); } g.left--; g.done++; if (g.left > g.stage * 0.5 && g.done % g.stage === 0) g.due = 1; ev.push({ e: 'join', h: a.h, k: a.k, left: g.left }); };
  // ---------- чих: запас из-за слона лавиной через голову; запаса нет — гора подпрыгивает ----------
  g.sneeze = (dry) => {
    g.due = 0; g.sneezes++; const L = G.B.filter((b) => { if (b.st !== 0) return false; const p = b.body.translation(); return b.rear || (dry ? !vis(b, 9) : p.z < -1.84 && !vis(b, 3)); }).sort((a, b) => b.body.translation().y - a.body.translation().y), n = Math.ceil(L.length / Math.max(1, g.waves)); g.waves = Math.max(0, g.waves - 1); ev.push({ e: 'sneeze', n: Math.min(n, L.length) });
    L.slice(0, n).forEach((b, i) => { const p = b.body.translation(), q = b.body.rotation(), z = dry ? -1.24 + R() * 0.26 : -1.72 + R() * 0.24, w = wallX(z) - 0.13, x = clamp(p.x * 0.7 + (R() - 0.5) * 0.5, -w, w); g.wave.push({ b, t: g.t + 2 + i * LVL.WAVE.STEP, a: [p.x, p.y, p.z], z: [x, Math.max(1.42, p.y) + 0.05 + R() * 0.16, z], q: [q.x, q.y, q.z, q.w], ax: [R() - 0.5, R() - 0.5, R() - 0.5], sp: 3 + R() * 5 }); });
    if (!L.length) for (const b of G.B.filter((b) => b.st === 0).sort((a, b) => b.body.translation().y - a.body.translation().y).slice(0, 60)) { G.rouse(b); if (b.st === 1) { b.body.setLinvel({ x: (R() - 0.5) * 0.7, y: 0.8 + R() * 1.1, z: 0.25 + R() * 0.7 }, true); b.body.setAngvel({ x: (R() - 0.5) * 6, y: (R() - 0.5) * 6, z: (R() - 0.5) * 6 }, true); } }
  };
  const qm = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
  function flow() { if (!g.wave.length) return; g.wave = g.wave.filter((w) => { const u = (g.t - w.t) / LVL.WAVE.ARC, b = w.b; if (u < 0) return true; if (!w.on) { w.on = 1; g.open(b); const near = G.around(b); b.st = 5; b.col.setEnabled(false); for (const o of near) if (!o.rear) G.rouse(o); } if (u >= 1) { G.drop(b, w.p, w.r, [(R() - 0.5) * 0.5, 0.2, 1.1 + R() * 0.9]); G.front(b); b.body.setAngvel({ x: w.ax[0] * w.sp, y: w.ax[1] * w.sp, z: w.ax[2] * w.sp }, true); return false; } const h = u * u * (3 - 2 * u); w.p = [mix(w.a[0], w.z[0], h), mix(w.a[1], w.z[1], u) + Math.sin(u * Math.PI) * LVL.WAVE.OVER, mix(w.a[2], w.z[2], h)]; const a = w.sp * 0.25 * u, l = Math.hypot(...w.ax) || 1; w.r = qm([w.ax[0] / l * Math.sin(a), w.ax[1] / l * Math.sin(a), w.ax[2] / l * Math.sin(a), Math.cos(a)], w.q); return true; }); }
  // ---------- камера следит за верхом горы ----------
  const topOf = () => { const Y = []; for (const b of G.B) if (inHeap(b)) { const y = b.body.translation().y; if (y > 0.05) Y.push(y); } Y.sort((a, b) => b - a); return Y[Math.min(Y.length - 1, 6)] || 0.2; };
  g.eye = (dt, now) => { if (now || g.t % 20 === 0) g.goal = clamp((1.62 - topOf()) / 1.2, 0, 1); g.k += (g.goal - g.k) * (now ? 1 : 1 - Math.exp(-dt * 0.9)); const [a, b] = LVL.EYE, C = g.cam; C.y = mix(a.y, b.y, g.k); C.z = mix(a.z, b.z, g.k); C.pitch = mix(a.pitch, b.pitch, g.k) * RAD; C.fov = C.asp > 0.49 ? 2 * Math.atan(0.218 / C.asp) / RAD : mix(a.fov, b.fov, g.k); };      // широкий кадр (панели браузера): гора всё равно от края до края
  g.step = () => { g.t++; flow(); const on = G.step(); g.eye(1 / 60); g.calm = on || g.wave.length ? 0 : g.calm + 1; return on || g.wave.length > 0; };
  g.eye(0, true); g.see(true); g.see(true); return g;
}
