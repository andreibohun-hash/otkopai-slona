'use strict';
/* ЯДРО */
// Правила «Откопай слона» без three и DOM: игра, симулятор и тесты исполняют один и тот же файл.
// Метры и секунды, оси three.js: x вправо, y вверх, z к игроку. Слон сидит на севере, прилавок — перед игроком, гора между ними.
const CFG = {
  LEVELS: 1000,                       // уровней в таблице TAB; дальше генератор продолжает по той же формуле
  SKINS: 12,                          // узоров в текстуре
  DARK: 4,                            // «Полночь»: чёрный узор, не для фигурки слоника
  // --- образцы: вещи, которые собирают руками ---
  STAND: { plate: 0.8, saucer: 1.2, cup: 1.5, bowl: 1.05, teapot: 1.0, sugar: 1.3, jug: 1.1, vase: 0.62, charger: 0.6, slonik: 1.0 },   // масштаб вещи на подставке
  FLAT: { plate: 1, saucer: 1, charger: 1 },                     // плоские вещи стоят лицом к игроку
  PIECE: [0.074, 0.112],              // радиус куска образца на горе, м: мелкие подрастают, крупные ужимаются, в руке — настоящий размер
  ZONE: { X: [0.50, 0.40], Z: [-1.44, -0.80], COS: 0.88 },       // где на склоне лежат куски образцов: полуширина вдали и вблизи, дальний и ближний край; COS — средний наклон склона
  DEEP: 0.42,                         // доля кусков образца в его собственном слое; остальные видны раньше и соблазняют начать вещь слишком рано
  COVER: 0.07,                        // какая доля куска должна быть накрыта, чтобы верхний его держал
  // --- гора ---
  DESK: { Y: 0.62, FAR: -0.47 },      // верх и дальний край прилавка: гора навалена на него, часть осколков высыпалась на столешницу
  SPILL: 38,                          // сколько осколков лежит на краю прилавка
  HEAP: { X: 1.6, Z: [-2.9, -0.53], CELL: 0.022, TOP: 0.83, CREST: -1.62, FRONT: 0.52, BACK: 0.30, ROUND: 0.2, BANK: 0.55, PILE: 0.15, FACE: 0.87, SIDE: 0.44, ELE: [0, -2.2, 0.42, 0.50] },   // ELE — место слона: центр и полуоси
  MASS: { plate: 176, saucer: 112, cup: 136, bowl: 92, teapot: 36, sugar: 38, jug: 42, vase: 46, charger: 38, slonik: 12 },    // из скольких вещей сложена гора
  CORE: { X: 0.80, Z: -1.98, SHARE: 0.50, S: [0.52, 0.60], OUT: [0.74, 0.90] },   // середина горы: осколки мельче и гуще, по краям крупнее
  LEFT: [1, 0.30],                    // высота ядра горы: целая и перед последним образцом
};

const DESK = { Y: CFG.DESK.Y, FAR: CFG.DESK.FAR, NEAR: 0.46, X: 1.3, T: 0.05 };      // прилавок: верх, дальний и ближний край, полуширина, толщина
const RACK = { X: 0.94, Z: [-3.35, -3.05], Y: [0.9, 1.2, 1.5, 1.8, 2.1, 2.4], T: 0.012 };      // стеклянные полки в окне

function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
function mix(a, b, t) { return a + (b - a) * t; }
function smooth(t) { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); }
function gauss(R) { return Math.sqrt(-2 * Math.log(1 - R() * 0.9999)) * Math.cos(6.2831853 * R()); }
function shuffle(L, R) { for (let i = L.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [L[i], L[j]] = [L[j], L[i]]; } return L; }
function bits(m) { let c = 0; while (m) { m &= m - 1; c++; } return c; }

// ---------- кватернионы [x, y, z, w] ----------
function qAxis(x, y, z, a) { const s = Math.sin(a / 2); return [x * s, y * s, z * s, Math.cos(a / 2)]; }
function qMul(a, b) { return [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]]; }
function qRot(q, v) { const [x, y, z, w] = q, tx = 2 * (y * v[2] - z * v[1]), ty = 2 * (z * v[0] - x * v[2]), tz = 2 * (x * v[1] - y * v[0]); return [v[0] + w * tx + y * tz - z * ty, v[1] + w * ty + z * tx - x * tz, v[2] + w * tz + x * ty - y * tx]; }
function qLerp(a, b, t) { const s = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3] < 0 ? -1 : 1, o = [0, 0, 0, 0]; let l = 0; for (let i = 0; i < 4; i++) { o[i] = a[i] + (b[i] * s - a[i]) * t; l += o[i] * o[i]; } l = 1 / Math.sqrt(l || 1); return [o[0] * l, o[1] * l, o[2] * l, o[3] * l]; }
function qArc(a, b) { const d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; if (d < -0.9999) return [1, 0, 0, 0]; const q = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0], 1 + d], l = 1 / Math.hypot(q[0], q[1], q[2], q[3]); return [q[0] * l, q[1] * l, q[2] * l, q[3] * l]; }

// ---------- посуда: куски, их соседи и след на плоскости ----------
// shapes — crockery.json, seams — seams.json, mesh — { pos, nor } из crockery.bin
function makeKit(shapes, seams, mesh) {
  const kit = { shapes: [], types: [], by: {} };
  shapes.forEach((s, h) => {
    const T = { h, name: s.name, n: s.pieces, full: (1 << s.pieces) - 1, A: seams.shapes[h].adj, at: s.at, r: s.r, hgt: s.h, st: CFG.STAND[s.name], flat: CFG.FLAT[s.name] || 0, pcs: [] }; kit.by[s.name] = h; kit.shapes.push(T);
    for (let p = 0; p < s.pieces; p++) {
      const L = s.lay[p], g = s.geo[p]; let f = 0; for (let k = g.v; k < g.v + g.n; k++) if (mesh.nor[k * 4 + 3] === 0) f += mesh.nor[k * 4] * L.up[0] + mesh.nor[k * 4 + 1] * L.up[1] + mesh.nor[k * 4 + 2] * L.up[2];
      const face = f < 0 ? -1 : 1, flat = [1, -1].map((e) => qArc([L.up[0] * e, L.up[1] * e, L.up[2] * e], [0, 1, 0])), q = flat[face > 0 ? 0 : 1], V = []; for (let k = g.v; k < g.v + g.n; k++) { const v = qRot(q, [mesh.pos[k * 3], mesh.pos[k * 3 + 1], mesh.pos[k * 3 + 2]]); V.push([v[0], v[2]]); }
      const hull = hullOf(V); let area = 0; hull.forEach((a, k) => { const b = hull[(k + 1) % hull.length]; area += a[0] * b[1] - b[0] * a[1]; });
      // up — нормаль плоскости куска; face — с какой стороны узор; flat — повороты плашмя: 0 — up вверх, 1 — вниз; lo и hi — толщина под плоскостью и над ней
      const t = { t: kit.types.length, h, p, up: L.up, face, flat, lo: L.t[0], hi: L.t[1], r: L.r, a: L.a, hull, area: Math.abs(area) / 2 }; T.pcs.push(t); kit.types.push(t);
    }
  }); return kit;
}
function hullOf(P) { const L = P.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]), c = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]), half = (Q) => { const o = []; for (const p of Q) { while (o.length > 1 && c(o[o.length - 2], o[o.length - 1], p) <= 1e-9) o.pop(); o.push(p); } o.pop(); return o; }; return half(L).concat(half(L.reverse())); }

// ---------- таблица уровней ----------
// Первые тридцать — руками: [вещей, подставок, формы, узоры, особенность]. twin — две вещи одного узора; lock — подставка под колпаком, откроется после стольких «вжухов»
const HAND = [
  [2, 3, 'saucer cup', [7, 0]], [2, 2, 'bowl jug', [5, 6]], [3, 3, 'plate cup saucer', [3, 0, 1]], [3, 3, 'teapot bowl saucer', [0, 5, 10]], [3, 2, 'saucer cup jug', [7, 6, 8]],
  [4, 4, 'plate bowl cup sugar'], [4, 3, 'jug saucer cup plate'], [3, 2, 'cup saucer bowl', 0, { twin: 1 }], [4, 3, 'teapot saucer cup bowl'], [5, 4, 'plate cup jug saucer sugar'],
  [3, 3, 'slonik cup saucer'], [4, 3, 'cup bowl jug saucer', 0, { twin: 1 }], [5, 4, 'teapot plate cup saucer jug'], [4, 3, 'bowl saucer cup sugar', 0, { lock: 1 }], [5, 4, 'vase cup saucer bowl jug'],
  [4, 3, 'charger cup saucer jug'], [5, 4, 'bowl cup saucer plate sugar', 0, { twin: 1 }], [4, 3, 'vase jug saucer cup'], [5, 4, 'plate bowl jug cup saucer', 0, { lock: 1 }], [6, 5, 'teapot bowl cup saucer jug plate'],
  [4, 3, 'slonik saucer bowl cup'], [5, 4, 'cup saucer bowl jug plate', 0, { twin: 2 }], [5, 4, 'charger sugar cup saucer jug'], [6, 5, 'vase cup bowl saucer jug sugar'], [5, 4, 'teapot slonik cup saucer bowl'],
  [4, 3, 'plate jug sugar saucer'], [6, 5, 'bowl cup saucer jug plate sugar', 0, { twin: 1 }], [5, 4, 'vase saucer cup bowl jug', 0, { lock: 1 }], [6, 5, 'charger teapot cup saucer jug bowl'], [6, 4, 'slonik plate cup saucer jug bowl'],
];
// Дальше — по десяткам: вещи прибавляются медленно, пятый и десятый уровень труднее, особенности чередуются
function specOf(n) {
  if (n <= HAND.length) { const [K, N, s, skins, o] = HAND[n - 1]; return Object.assign({ n, K, N, shapes: s.split(' '), skins: skins || null, twin: 0, lock: 0 }, o); }
  const d = n % 10, far = Math.min(1, (n - 30) / 170), base = [6, 4, 5, 4, 5, 6, 4, 5, 5, 5][d], K = clamp(base + (far > 0.5 && (d === 3 || d === 7 || d === 0) ? 1 : 0), 4, 7); return { n, K, N: K - 1, shapes: null, skins: null, twin: d === 2 || d === 8 ? 1 : d === 5 && far >= 1 ? 2 : 0, lock: d === 4 || d === 9 ? 1 : 0 };
}
function goalOf(n) { return n < 5 ? 1 : n < 10 ? 0.85 : n % 10 === 0 ? 0.22 : n % 5 === 0 ? 0.38 : n % 5 === 1 ? 0.78 : 0.6; }      // какую долю партий должен выигрывать ленивый бот; внимательный — не меньше 0,9 (на десятых 0,8)
function hardOf(n) { return n >= 10 && n % 10 === 0 ? 2 : n >= 5 && n % 5 === 0 ? 1 : 0; }
// TAB: два знака на уровень — подставок и номер удачной раскладки (подобраны ботом, tools/levels.mjs)
const TAB = '302030312m3d2r2r294f2e24413e343d36303156353a28533e2048494j4c2p4h344a4i344w39354a34322449493722434t5k3j453h3d4h3p444540463p3q3636443838384g582246354b41304643384s2a3j3m47383a364537433j413c433f29434e4930323i3i3146294c2042452c383l444u21553j4k513f40404c513e4b344e5f39393a46383k45403046354f4340492t583x48453p47434b3c2d5d32425h3949403336205e423h6439303d4b4525343534443k48484g403j3f4832533e25443a4738424746503q374g35382e3a4m4a69254e3142582c4a3d345c2832484b5b374l3d4a6036354033362g443j3c65324a3q4i52294c45454038323j4a5f3q5845465l3a394k4y43365432345c26433b3g463949374v61353240444f285a4q4l4k3u452q353829424g4d53323342473c395e3b3e5b3946314o333f533g3e5031403131453u42324140374j3f3r492i4l314546263v35434439503c4040263541313039494a4k642d3047443d2k493a495a2j444m44323o424738422j34463h4a3m54383r422f344a444c325i3g395c2m3f4e4c4j3d4543405b384h4348342e43334b622f4d4d3d592b513j4b54394831404a3e41444541244d35405c355g3a424237343941412g334b31493341373i3b3j45464b423b3p494i523s41313r462746344j4g3j563d41472t3f3d4a502551494a6722433b3744304d41465e2f4f484b373w474c45482t48304m512m463c465d3e304h4v58393536304g3d40304m5b22314b4f532t2732475b314j313l5o333f47444a3754324l632445453g3k3a5a3b314p2940324c3h3g47324552203747413m3c5b3j3v593232464742314932475n3f4640395332394745643230334e583x443940442h454c443c3l5k383744394o4e4n4p2e42494c503e484e4c5034563g47513c3a3f3152275h4k4458314l313b442i424c404m3a3b3248323q564345473d463135413b5336465i2g4b4p3b442d5f3i3456373a3g3a402a47303a5c2047303e58244b394c463j343e30413e474631692232344c423540443d56304z354p313q5g4p3h5g2i33394b523f4d4933643j4431365037363b42402i48304m4a375e3940573141254h4k2054424b5m2d324d3e4b3j5140436l33394b4m4i3c452n42583432323j3b3m4b4f3h5n3f384334593b4243416g3f4c3841542h414133512i4543424b2b493031413d393542583656314b5q3q474o48502f5k47414y303t42423k384a3c43553r474533443b32364h5j28384k4u40293h31444j374c394b4e3p57473b642935463a4a3e423742533q33324k49384b4a3v5j223e3b484n3846384c522h2a353i3c3b41363j502j334c354n2n423j4c423j344n3s5g3b36364b553q4n40464h3i494g334e33393139402u5m333953';
const CLASH = [[0, 8], [0, 4], [4, 8], [3, 9], [7, 11], [1, 7], [1, 5], [2, 6], [9, 11], [6, 10], [2, 4], [4, 11]];      // узоры, которые легко спутать: вместе не ставятся

function drawSkins(R, n) {
  for (let t = 0; t < 60; t++) { const L = [], P = shuffle(Array.from({ length: CFG.SKINS }, (_, i) => i), R); for (const s of P) if (L.length < n && !L.some((q) => CLASH.some(([a, b]) => (a === s && b === q) || (a === q && b === s)))) L.push(s); if (L.length === n) return L; }
  return shuffle(Array.from({ length: CFG.SKINS }, (_, i) => i), R).slice(0, n);
}
function drawShapes(R, n, K) {      // мелкие вещи чаще, крупных не больше двух, одинаковых форм не больше двух
  const W = { saucer: 5, cup: 6, bowl: 5, plate: 5, jug: 5, sugar: 4, teapot: 3, charger: 2.4, vase: 2.4, slonik: 2 }, BIG = { teapot: 1, charger: 1, vase: 1, slonik: 1 }, o = [];
  while (o.length < K) { const big = o.filter((s) => BIG[s]).length, L = Object.keys(W).filter((s) => o.filter((q) => q === s).length < (K > 5 && !BIG[s] ? 2 : 1) && !(BIG[s] && big >= 2)); let t = R() * L.reduce((a, s) => a + W[s], 0); for (const s of L) if ((t -= W[s]) <= 0) { o.push(s); break; } } return o;
}

// ---------- уровень: какие вещи, кто на ком лежит ----------
function makeLevel(kit, n, q, N) {
  const sp = specOf(n), tab = TAB.length >= n * 2 ? [parseInt(TAB[n * 2 - 2], 36), parseInt(TAB[n * 2 - 1], 36)] : [sp.N, 0]; if (q === undefined) q = tab[1]; if (N === undefined) N = tab[0];
  const seed = n * 1009 + q * 101 + 17, R = mulberry32(seed), K = sp.K, names = (sp.shapes || drawShapes(R, n, K)).slice(), nS = K - sp.twin, sk = sp.skins && !q ? sp.skins.slice() : drawSkins(R, nS), skin = Array.from({ length: K }, (_, k) => sk[k < nS ? k : k - nS]);
  if (sp.twin) for (let t = 0; t < sp.twin; t++) { const b = nS + t; if (names[b] === names[t]) { const c = names.findIndex((s, i) => i !== t && i !== b && s !== names[t]); if (c >= 0) [names[b], names[c]] = [names[c], names[b]]; } }      // двойники — всегда разные формы
  { const a = names.indexOf('slonik'); if (a >= 0 && skin[a] === CFG.DARK) { const b = skin.findIndex((s, i) => s !== CFG.DARK && skin.indexOf(s) === skin.lastIndexOf(s) && i !== a); if (b >= 0) [skin[a], skin[b]] = [skin[b], skin[a]]; } }      // гладкая фигурка слоника в чёрном теряется на горе
  const L = { n, q, seed, K, N, lock: sp.lock, hard: hardOf(n), things: names.map((s, k) => { const S = kit.shapes[kit.by[s]]; return { k, h: S.h, name: s, skin: skin[k], n: S.n, full: S.full, A: S.A }; }), P: [] };
  // слои: j-й по порядку образец целиком лежит в слоях 0…j, значит, при любом j его можно закончить
  const sig = shuffle(L.things.map((t) => t.k), R); if (n === 1) sig.sort((a, b) => a - b); L.sig = sig;
  sig.forEach((k, j) => { const S = kit.shapes[L.things[k].h]; for (let p = 0; p < S.n; p++) { const l = !j ? 0 : R() < CFG.DEEP ? j : Math.floor(R() * j), t = S.pcs[p], r = clamp(t.r * S.st * 1.3, CFG.PIECE[0], CFG.PIECE[1]); L.P.push({ k, p, h: S.h, t: t.t, l, s: r / t.r, r, o: l + R() * 0.999 }); } });
  L.P.sort((a, b) => a.o - b.o); L.P.forEach((e, i) => { e.i = i; });      // порядок сверху вниз: у i меньше — тот и лежит выше
  strew(kit, L, R, n < 3 ? 0.12 : n < 6 ? 0.3 : 0.46); return L;
}
// Куски раскладываются сверху вниз по плоскости склона (x, w): каждому ищется место, где он либо явно накрыт, либо явно свободен
const GC = 0.013;
function footOf(t, x, w, yaw, s, X0, W0, GX, GW, out) {
  const c = Math.cos(yaw) * s, d = Math.sin(yaw) * s, H = t.hull, n = H.length, X = [], W = []; let x0 = 9, x1 = -9, w0 = 9, w1 = -9; for (const [a, b] of H) { const u = x + a * c + b * d, v = w - a * d + b * c; X.push(u); W.push(v); if (u < x0) x0 = u; if (u > x1) x1 = u; if (v < w0) w0 = v; if (v > w1) w1 = v; } out.length = 0;
  for (let j = Math.max(0, Math.floor((w0 - W0) / GC)); j <= Math.min(GW - 1, (w1 - W0) / GC); j++) for (let i = Math.max(0, Math.floor((x0 - X0) / GC)); i <= Math.min(GX - 1, (x1 - X0) / GC); i++) { const u = X0 + (i + 0.5) * GC, v = W0 + (j + 0.5) * GC; let ok = 1, sg = 0; for (let k = 0; k < n && ok; k++) { const m = k + 1 < n ? k + 1 : 0, e = (X[m] - X[k]) * (v - W[k]) - (W[m] - W[k]) * (u - X[k]); if (e > 1e-9) { if (sg < 0) ok = 0; sg = 1; } else if (e < -1e-9) { if (sg > 0) ok = 0; sg = -1; } } if (ok) out.push(j * GX + i); }
  return out;
}
function strew(kit, L, R, dens) {
  const Z = CFG.ZONE, XM = Math.max(...Z.X), wm = (Z.Z[1] - Z.Z[0]) / Z.COS, X0 = -XM - 0.14, W0 = -0.14, GX = Math.ceil((2 * XM + 0.28) / GC), GW = Math.ceil((wm + 0.28) / GC), occ = Array.from({ length: GX * GW }, () => []), F = [], cnt = new Int32Array(L.P.length), crowd = {}, cell = (e, x, w) => e.l + ':' + Math.floor((x / (2 * XM) + 0.5) * 2.999) + ':' + Math.floor(clamp(w / wm, 0, 0.999) * 3);
  for (const e of L.P) {
    const t = kit.types[e.t], want = R() > dens ? 0 : R() < 0.66 ? 1 : 2; let best = null; const cells = [];
    for (let c = 0; c < 26; c++) {
      const w = R() * wm, x = (R() * 2 - 1) * mix(Z.X[0], Z.X[1], w / wm), yaw = R() * 6.2831853; footOf(t, x, w, yaw, e.s, X0, W0, GX, GW, cells); if (!cells.length) continue; const hit = []; let same = 0, any = 0;
      for (const q of cells) { const O = occ[q]; if (O.length) any++; let s = 0; for (const j of O) { if (!cnt[j]) hit.push(j); cnt[j]++; if (L.P[j].l === e.l) s = 1; } same += s; }
      let nu = 0, old = 0, amb = 0; const up = []; for (const j of hit) { const v = cnt[j] / Math.min(cells.length, F[j]); cnt[j] = 0; if (v >= CFG.COVER) { up.push(j); if (L.P[j].l === e.l) nu++; else old++; if (v < 0.16) amb++; } else amb += 0.7; }
      const vs = same / cells.length, va = any / cells.length, sc = Math.abs(nu - want) * 2 + amb * 1.6 + Math.max(0, vs - 0.42) * 14 + Math.max(0, va - 0.6) * 5 + old * 0.35 + (crowd[cell(e, x, w)] || 0) * 0.42 + R() * 0.2; if (!best || sc < best.sc) best = { sc, x, w, yaw, up, vs, va, cells: cells.slice() }; if (sc < 0.3) break;
    }
    e.x = best.x; e.w = best.w; { const c = cell(e, best.x, best.w); crowd[c] = (crowd[c] || 0) + 1; } e.z = Z.Z[0] + best.w * Z.COS; e.yaw = best.yaw; e.up = best.up; e.hid = best.va; F.push(best.cells.length); for (const q of best.cells) occ[q].push(e.i);
  }
}

// ---------- правила ----------
// S: got — взят ли кусок, m — что собрано у вещи, st — подставки ({ k, m } или null), lock — с какого «вжуха» открыта, g — готовых вещей
function start(L) { const st = Array(L.N).fill(null), lock = Array(L.N).fill(0); if (L.lock) lock[L.N - 1] = L.lock; return { got: new Uint8Array(L.P.length), m: new Int32Array(L.K), st, lock, n: 0, g: 0, extra: 0 }; }
function blockers(L, S, i) { return L.P[i].up.filter((j) => !S.got[j]); }
function seenAt(L, S, i) { return !S.got[i] && L.P[i].l <= S.g; }
function canTake(L, S, i) { if (!seenAt(L, S, i)) return false; for (const j of L.P[i].up) if (!S.got[j]) return false; return true; }
function fits(L, S, i) { const q = L.P[i], a = L.things[q.k].A[q.p], o = []; S.st.forEach((c, n) => { if (c && c.k === q.k && (a & c.m)) o.push(n); }); return o; }
function openStand(S, n) { return S.g >= S.lock[n]; }
function emptyStands(S) { const o = []; S.st.forEach((c, n) => { if (!c && openStand(S, n)) o.push(n); }); return o; }
function moves(L, S) { const o = [], e = emptyStands(S).length; for (let i = 0; i < L.P.length; i++) if (canTake(L, S, i) && (e || fits(L, S, i).length)) o.push(i); return o; }
function won(L, S) { return S.g === L.K; }
function lost(L, S) { return !won(L, S) && !moves(L, S).length; }
function place(L, S, i, slot) {      // кусок i на подставку slot: прирастает к своей вещи, а без соседей ложится на пустую. null — нельзя
  if (!canTake(L, S, i)) return null; const q = L.P[i], T = L.things[q.k], hit = fits(L, S, i); let to = slot;
  if (hit.length) { if (!hit.includes(to)) to = hit[0]; const c = S.st[to]; c.m |= 1 << q.p; for (const n of hit) if (n !== to) { c.m |= S.st[n].m; S.st[n] = null; } } else { if (!(to >= 0 && to < S.st.length) || S.st[to] || !openStand(S, to)) return null; S.st[to] = { k: q.k, m: 1 << q.p }; }
  S.got[i] = 1; S.n++; S.m[q.k] |= 1 << q.p; const done = S.st[to].m === T.full; if (done) { S.st[to] = null; S.g++; } return { i, k: q.k, p: q.p, to, joined: hit.length > 0, from: hit.filter((n) => n !== to), done };
}
function addStand(S) { S.st.push(null); S.lock.push(0); S.extra++; return S.st.length - 1; }

// ---------- боты ----------
// Для них подставки — просто число занятых: c. eye: 0 наугад, 1 ленивый (чаще берёт то, что щёлкает), 2 внимательный (видит верх горы и думает на два хода)
function comps(A, m) { let c = 0; while (m) { let q = m & -m, f = q; while (f) { const i = 31 - Math.clz32(f); f &= ~(1 << i); const w = A[i] & m & ~q; q |= w; f |= w; } m &= ~q; c++; } return c; }
function bStart(L) { return { got: new Uint8Array(L.P.length), m: new Int32Array(L.K), g: 0, n: 0, c: 0, N: L.N, lk: L.lock }; }
function bOf(L, S) { const b = { got: S.got.slice(), m: S.m.slice(), g: S.g, n: S.n, c: 0, N: S.st.length, lk: L.lock }; for (const c of S.st) if (c) b.c++; return b; }
function bCap(s) { return s.N - (s.lk && s.g < s.lk ? 1 : 0); }
function bDelta(L, s, i) { const q = L.P[i], T = L.things[q.k], m0 = s.m[q.k], m1 = m0 | 1 << q.p, c0 = m0 ? comps(T.A, m0) : 0; return m1 === T.full ? -c0 : comps(T.A, m1) - c0; }
function bFree(L, s, i) { if (s.got[i] || L.P[i].l > s.g) return false; for (const j of L.P[i].up) if (!s.got[j]) return false; return true; }
function bMoves(L, s) { const o = [], cap = bCap(s); for (let i = 0; i < L.P.length; i++) if (bFree(L, s, i)) { const d = bDelta(L, s, i); if (d <= 0 || s.c + d <= cap) o.push([i, d]); } return o; }
function bTake(L, s, i, d) { const q = L.P[i], t = { got: s.got.slice(), m: s.m.slice(), g: s.g, n: s.n + 1, c: s.c + d, N: s.N, lk: s.lk }; t.got[i] = 1; t.m[q.k] |= 1 << q.p; if (t.m[q.k] === L.things[q.k].full) t.g++; return t; }
function bLook(L, s, deep, g0) {      // меньше — лучше: занятые подставки минус то, чему уже есть куда щёлкнуть. Слои глубже g0 игрок ещё не видел
  if (s.n === L.P.length) return -99; if (s.g > g0) return s.c - 1.2 * (s.g - g0); const F = []; let easy = 0; const cap = bCap(s); for (let i = 0; i < L.P.length; i++) if (!s.got[i] && L.P[i].l <= g0 && bFree(L, s, i)) { const d = bDelta(L, s, i); if (d <= 0) easy++; if (d <= 0 || s.c + d <= cap) F.push([i, d]); }
  if (!F.length) return s.c + 4; const own = s.c - Math.min(easy, 5) * 0.16; if (!deep) return own; F.sort((a, b) => a[1] - b[1]); let v = 99; for (const [i, d] of F.slice(0, 5)) v = Math.min(v, bLook(L, bTake(L, s, i, d), deep - 1, g0)); return v * 0.85 + own * 0.15;
}
function bestMove(L, s, R) { let v = 1e9, e = null; for (const f of bMoves(L, s)) { const q = bLook(L, bTake(L, s, f[0], f[1]), 2, s.g) + (R ? R() * 0.22 : 0); if (q < v) { v = q; e = f; } } return e; }
function botRun(L, eye, R, N) {
  let s = bStart(L); if (N) s.N = N; while (s.n < L.P.length) { const F = bMoves(L, s); if (!F.length) return { win: 0, n: s.n, g: s.g }; let e; if (eye === 2) e = bestMove(L, s, R); else { if (eye === 1) F.sort((a, b) => a[1] - b[1] + (R() - 0.5) * 0.5); e = eye === 1 && R() < 0.75 ? F[0] : F[Math.floor(R() * F.length)]; } s = bTake(L, s, e[0], e[1]); } return { win: 1, n: s.n, g: s.g };
}
function rate(L, eye, R, T, N) { let w = 0; for (let t = 0; t < T; t++) w += botRun(L, eye, R, N).win; return w / T; }

// ---------- гора ----------
function relief(x, z, f, ph) {      // ядро горы под осколками. f — сколько её осталось, ph — сдвиги бугров
  const H = CFG.HEAP; if (f <= 0) return 0; const ax = Math.abs(x), d = z - H.CREST, a = H.ROUND, c = H.TOP - 0.07 * Math.exp(-(x * x) / 0.09), drop = (d > 0 ? H.FRONT : H.BACK) * (Math.sqrt(d * d + a * a) - a);
  let h = c - drop + H.SIDE * smooth((ax - 0.36) / 0.46) * smooth((-1.10 - z) / 0.95) + 0.030 * Math.sin(3.3 * x + ph) * Math.cos(2.9 * z + ph * 1.7) + 0.018 * Math.sin(7.1 * x + 3 * z + ph * 2.3); h = Math.max(h, 0) + Math.max(0, H.BANK - h) * smooth((z + 0.90) / 0.34); h *= smooth((H.X + 0.1 - ax) / 0.55) * smooth((z + 3.2) / 0.3); const u = x / 1.55, v = (z + 1.5) / 1.35, rad = Math.sqrt(u * u + v * v); return Math.max(0, h * f * smooth((mix(0.92, 1.9, f) - rad) / 0.42));
}
function leftAt(L, g) { return g >= L.K ? 0 : mix(CFG.LEFT[1], CFG.LEFT[0], L.K > 1 ? 1 - g / (L.K - 1) : 1); }      // доля высоты горы, когда готово g образцов
function inEle(x, z, m) { const e = CFG.HEAP.ELE, u = (x - e[0]) / (e[2] + m), v = (z - e[1]) / (e[3] + m); return u * u + v * v < 1; }

// Все осколки горы: целые наборы вещей, поделённые между образцами поровну. Место у осколка постоянное, высота считается укладкой
function makeHeap(kit, L) {
  const R = mulberry32(L.seed * 31 + 5), H = CFG.HEAP, C = CFG.CORE, bag = []; for (const s in CFG.MASS) for (let c = 0; c < CFG.MASS[s]; c++) bag.push(kit.by[s]); shuffle(bag, R); let N = 0; for (const h of bag) N += kit.shapes[h].n;
  const M = { N, items: [], item: new Int16Array(N), k: new Uint8Array(N), t: new Uint8Array(N), s: new Float32Array(N), x: new Float32Array(N), z: new Float32Array(N), q: new Float32Array(N * 4), n: new Float32Array(N * 3), lo: new Float32Array(N), hi: new Float32Array(N), ph: R() * 6.28 };
  let i = 0, a = R() * 1000, b = a; const per = Array(L.K).fill(0), at = (n, x0, x1, z0, z1) => [x0 + ((n * 0.7548776662) % 1) * (x1 - x0), z0 + ((n * 0.5698402910) % 1) * (z1 - z0)];
  bag.forEach((h, m) => {
    const S = kit.shapes[h], mid = R() < C.SHARE, k = m % L.K, s = mid ? mix(C.S[0], C.S[1], R()) : mix(C.OUT[0], C.OUT[1], R()); M.items.push({ h, k, s, first: i, n: S.n, r: R() }); per[k]++;
    for (let p = 0; p < S.n; p++, i++) {
      const T = S.pcs[p]; let x, z; do { if (mid) [x, z] = at(a++, -C.X, C.X, C.Z, H.Z[1]); else [x, z] = at(b++, -H.X, H.X, H.Z[0], H.Z[1]); x += (R() - 0.5) * 0.05; z += (R() - 0.5) * 0.05; } while (inEle(x, z, 0.02) || z > H.Z[1] + 0.01 || (!mid && Math.abs(x) < C.X - 0.04 && z > C.Z + 0.04));
      const w = R(), tilt = w < 0.70 ? Math.abs(gauss(R)) * 0.20 : w < 0.95 ? 0.35 + R() * 0.45 : 1.0 + R() * 0.35, ax = R() * 6.2831853, f = R() < 0.66 ? T.face : -T.face, q = qMul(qAxis(Math.cos(ax), 0, Math.sin(ax), tilt), qMul(qAxis(0, 1, 0, R() * 6.2831853), T.flat[f > 0 ? 0 : 1])), n = qRot(qAxis(Math.cos(ax), 0, Math.sin(ax), tilt), [0, 1, 0]);
      M.item[i] = m; M.k[i] = k; M.t[i] = T.t; M.s[i] = s; M.x[i] = x; M.z[i] = z; M.q.set(q, i * 4); M.n.set(n, i * 3); M.lo[i] = f > 0 ? T.lo : T.hi; M.hi[i] = f > 0 ? T.hi : T.lo;
    }
  }); M.per = per;
  M.d = new Uint8Array(N); for (let c = 0, i0 = Math.floor(R() * 400); c < CFG.SPILL && i0 < N; i0 += 61 + Math.floor(R() * 40)) {      // высыпались на край прилавка: лежат плашмя, не друг на друге
    const T = kit.types[M.t[i0]], r = T.r * M.s[i0]; if (r > 0.058 || r < 0.018) continue; const f = R() < 0.7 ? T.face : -T.face; M.d[i0] = 1; M.x[i0] = (c + 0.5) / CFG.SPILL * 1.5 - 0.75 + (R() - 0.5) * 0.03; M.z[i0] = CFG.DESK.FAR + r * 0.4 + R() * R() * 0.03; M.q.set(qMul(qAxis(0, 1, 0, R() * 6.2831853), T.flat[f > 0 ? 0 : 1]), i0 * 4); M.lo[i0] = f > 0 ? T.lo : T.hi; c++;
  } return M;
}
// Поле высот: по нему осколки ложатся один на другой
function makeField() { const H = CFG.HEAP, c = H.CELL, x0 = -H.X - 0.2, z0 = H.Z[0] - 0.2, nx = Math.ceil((2 * H.X + 0.4) / c), nz = Math.ceil((H.Z[1] - H.Z[0] + 0.34) / c); return { c, x0, z0, nx, nz, h: new Float32Array(nx * nz) }; }
function fieldBase(F, f, ph) { for (let b = 0, k = 0; b < F.nz; b++) for (let a = 0; a < F.nx; a++, k++) F.h[k] = Math.max(0, relief(F.x0 + (a + 0.5) * F.c, F.z0 + (b + 0.5) * F.c, f, ph) - 0.035); }
function fieldAt(F, x, z) { const a = clamp(Math.round((x - F.x0) / F.c - 0.5), 0, F.nx - 1), b = clamp(Math.round((z - F.z0) / F.c - 0.5), 0, F.nz - 1); return F.h[b * F.nx + a]; }
// Положить один кусок: наклон склона под ним, касание, запись верха. soft: 0 — на самую высокую точку, 1 — на среднюю высоту (кусок тонет в крошке)
const LAY = { y: 0, q: [0, 0, 0, 1] };
function layOne(F, x, z, r, q, n, lo, hi, soft, cap) {
  const c = F.c, e = Math.max(r * 0.8, c), hx = fieldAt(F, x + e, z) - fieldAt(F, x - e, z), hz = fieldAt(F, x, z + e) - fieldAt(F, x, z - e), gx = clamp(hx / (2 * e), -1.1, 1.1), gz = clamp(hz / (2 * e), -1.1, 1.1), l = 1 / Math.sqrt(gx * gx + 1 + gz * gz), arc = qArc([0, 1, 0], [-gx * l, l, -gz * l]), m = qRot(arc, n), ny = Math.max(m[1], 0.42), sx = m[0] / ny, sz = m[2] / ny;
  const R = Math.max(r * 0.86, c * 0.75), a0 = Math.max(0, Math.ceil((x - R - F.x0) / c - 0.5)), a1 = Math.min(F.nx - 1, Math.floor((x + R - F.x0) / c - 0.5)), b0 = Math.max(0, Math.ceil((z - R - F.z0) / c - 0.5)), b1 = Math.min(F.nz - 1, Math.floor((z + R - F.z0) / c - 0.5)), R2 = R * R; let top = -9, sum = 0, cnt = 0;
  for (let b = b0; b <= b1; b++) for (let a = a0; a <= a1; a++) { const dx = F.x0 + (a + 0.5) * c - x, dz = F.z0 + (b + 0.5) * c - z; if (dx * dx + dz * dz > R2) continue; const v = F.h[b * F.nx + a] + sx * dx + sz * dz; if (v > top) top = v; sum += v; cnt++; }
  if (!cnt) { top = fieldAt(F, x, z); sum = top; cnt = 1; } let y = mix(top, sum / cnt, soft) + lo * 0.8 / Math.max(ny, 0.7); if (y > cap) y = cap + Math.min(0.03, (y - cap) * 0.15); const up = hi * 0.62 / Math.max(ny, 0.7);      // выше cap кусок тонет в крошке: столбиков из черепков не бывает
  for (let b = b0; b <= b1; b++) for (let a = a0; a <= a1; a++) { const dx = F.x0 + (a + 0.5) * c - x, dz = F.z0 + (b + 0.5) * c - z; if (dx * dx + dz * dz > R2) continue; const v = y - sx * dx - sz * dz + up, k = b * F.nx + a; if (v > F.h[k]) F.h[k] = v; }
  LAY.y = y; LAY.q = qMul(arc, q); return LAY;
}
// Потолок укладки: чуть выше рельефа, а перед лицом слона — ниже линии взгляда, чтобы глаза были видны
function capAt(x, z, f, ph) { const a = Math.abs(x), c = relief(x, z, f, ph) + CFG.HEAP.PILE; return z < -0.85 && z > -2.0 && a < 0.62 ? Math.min(c, CFG.HEAP.FACE + 0.34 * (z + 1.94) + Math.max(0, a - 0.24) * 0.9) : c; }
// Разложить гору, когда готово g образцов: gone[k] — узор улетел, S — что взято руками. Позы покоя: массив по 7 чисел (x, y, z, кватернион), сначала осколки горы, потом куски образцов
function layHeap(kit, L, M, F, g, gone, S, out) {
  const f = leftAt(L, g), shrink = mix(0.80, 1, clamp((f - 0.3) / 0.7, 0, 1)); fieldBase(F, f, M.ph); const q = [0, 0, 0, 1], n = [0, 1, 0];
  for (let i = 0; i < M.N; i++) { if (gone[M.k[i]]) continue; const T = kit.types[M.t[i]], o = i * 7; if (M.d[i]) { out[o] = M.x[i]; out[o + 1] = CFG.DESK.Y + M.lo[i] * M.s[i] + 0.001; out[o + 2] = M.z[i]; for (let e = 0; e < 4; e++) out[o + 3 + e] = M.q[i * 4 + e]; continue; } let x = M.x[i] * shrink, z = mix(-1.45, M.z[i], shrink); if (inEle(x, z, 0.01)) { const E = CFG.HEAP.ELE, u = (x - E[0]) / (E[2] + 0.01), v = (z - E[1]) / (E[3] + 0.01), r = Math.sqrt(u * u + v * v) || 1; x = E[0] + u / r * (E[2] + 0.02); z = E[1] + v / r * (E[3] + 0.02); }      // гора сжалась — осколок не должен оказаться внутри слона
    for (let e = 0; e < 4; e++) q[e] = M.q[i * 4 + e]; for (let e = 0; e < 3; e++) n[e] = M.n[i * 3 + e]; layOne(F, x, z, T.r * M.s[i], q, n, M.lo[i] * M.s[i], M.hi[i] * M.s[i], 0.35, capAt(x, z, f, M.ph)); out[o] = x; out[o + 1] = LAY.y; out[o + 2] = z; out.set(LAY.q, o + 3); }
  for (let j = L.P.length - 1; j >= 0; j--) { const e = L.P[j]; if (S.got[j] || e.l > g) continue; const T = kit.types[e.t], qf = qMul(qAxis(0, 1, 0, e.yaw), T.flat[T.face > 0 ? 0 : 1]); layOne(F, e.x, e.z, e.r * 0.94, qf, [0, 1, 0], (T.face > 0 ? T.lo : T.hi) * e.s, (T.face > 0 ? T.hi : T.lo) * e.s, 0.30, 9); const o = (M.N + j) * 7; out[o] = e.x; out[o + 1] = LAY.y + 0.004; out[o + 2] = e.z; out.set(LAY.q, o + 3); }
  return out;
}
/* КОНЕЦ ЯДРА */
