'use strict';
/* ЯДРО */
// Данные «Откопай слона» без three и DOM: числа, посуда из двух половинок, полки, уровни. Физика и правила — heap.js.
// Метры и секунды, оси three.js: x вправо, y вверх, z к игроку. Слон сидит у окна с полками, гора навалена на него.
const CFG = {
  LEVELS: 30,            // уровней в списке; формула levelOf продолжает их сколько угодно
  SKINS: 12,             // узоров в текстуре
  // во сколько раз вещь крупнее своей модели: чашка не теряется рядом с блюдом
  SIZE: { plate: 0.8, saucer: 1.2, cup: 1.5, bowl: 1.05, teapot: 1.0, sugar: 1.3, jug: 1.1, vase: 0.62, charger: 0.6, slonik: 1.0 },
  FLAT: { plate: 1, saucer: 1, charger: 1 },                          // плоские: в руке повёрнуты лицом к игроку, на полке стоят
  ALIKE: { plate: 1, saucer: 1, charger: 1, bowl: 1, sugar: 1 },      // правую половинку от левой на глаз не отличить: подходят любые две
  HULL: 20,              // вершин у выпуклой оболочки половинки
  MOST: 64,              // больше стольких вещей одной формы в горе не бывает: по этому числу заранее отведена видеопамять
  STAGES: 7,             // на сколько отрезков делит уровень чих слона
  DARK: 4,               // чёрный узор: гладкий слоник в нём теряется
};
// стеклянные полки в окне: полуширина, глубина, высоты, толщина стекла, просвет
const RACK = { X: 0.94, Z: [-3.35, -2.98], Y: [0.86, 1.11, 1.36, 1.61, 1.86, 2.11, 2.36], T: 0.012, GAP: 0.238 };

function mulberry32(a) {
  return function () {
    a |= 0;
    a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
function mix(a, b, t) { return a + (b - a) * t; }
function smooth(t) { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); }
function easeOut(t) { return 1 - Math.pow(1 - clamp(t, 0, 1), 3); }
function shuffle(L, R) {
  for (let i = L.length - 1; i > 0; i--) {
    const j = Math.floor(R() * (i + 1));
    [L[i], L[j]] = [L[j], L[i]];
  }
  return L;
}
function plural(n, one, few, many) {
  const a = n % 10, b = n % 100;
  return a === 1 && b !== 11 ? one : a > 1 && a < 5 && (b < 12 || b > 14) ? few : many;
}

// ---------- векторы и кватернионы [x, y, z, w] ----------
function vLen(v) { return Math.hypot(v[0], v[1], v[2]); }
function vAdd(a, b, k = 1) { return [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k]; }
function vMix(a, b, t) { return [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)]; }
function qAxis(x, y, z, a) { const s = Math.sin(a / 2); return [x * s, y * s, z * s, Math.cos(a / 2)]; }
function qMul(a, b) {
  return [
    a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
    a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
    a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
    a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
  ];
}
function qInv(q) { return [-q[0], -q[1], -q[2], q[3]]; }
function qRot(q, v) {
  const [x, y, z, w] = q, tx = 2 * (y * v[2] - z * v[1]), ty = 2 * (z * v[0] - x * v[2]), tz = 2 * (x * v[1] - y * v[0]);
  return [v[0] + w * tx + y * tz - z * ty, v[1] + w * ty + z * tx - x * tz, v[2] + w * tz + x * ty - y * tx];
}
function qLerp(a, b, t) {
  const s = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3] < 0 ? -1 : 1, o = [0, 0, 0, 0];
  let l = 0;
  for (let i = 0; i < 4; i++) {
    o[i] = a[i] + (b[i] * s - a[i]) * t;
    l += o[i] * o[i];
  }
  l = 1 / Math.sqrt(l || 1);
  return [o[0] * l, o[1] * l, o[2] * l, o[3] * l];
}

// ---------- посуда ----------
// shapes — crockery.json, mesh — { pos } из crockery.bin.
// Половинка: at — середина её габаритов в координатах вещи, hull — выпуклая оболочка вокруг at, dir — куда она отходит при разломе,
// yaw — как повернуть вещь, чтобы половинка в руке показала узор и край разлома.
function makeKit(shapes, mesh) {
  const kit = { shapes: [], by: {} };
  shapes.forEach((m, h) => {
    const flat = CFG.FLAT[m.name] || 0, lo = [9, 9, 9], hi = [-9, -9, -9];
    const sides = m.geo.map((g, side) => {
      const at = m.at[side], V = [], box = [0, 0, 0];
      let r = 0;
      for (let k = g.v; k < g.v + g.n; k++) {
        const v = [mesh.pos[k * 3], mesh.pos[k * 3 + 1], mesh.pos[k * 3 + 2]];
        V.push(v);
        r = Math.max(r, vLen(v));
        for (let e = 0; e < 3; e++) {
          box[e] = Math.max(box[e], Math.abs(v[e]) * 2);
          lo[e] = Math.min(lo[e], v[e] + at[e]);
          hi[e] = Math.max(hi[e], v[e] + at[e]);
        }
      }
      return { side, at, r, box, area: m.area[side], hull: hullOf(V) };
    });
    const mid = lo.map((v, e) => (v + hi[e]) / 2), crack = crackOf(m.seam, mesh);
    for (const s of sides) {
      const v = vAdd(s.at, mid, -1), l = vLen(v) || 1;
      s.dir = v.map((x) => x / l);
      s.yaw = Math.hypot(v[0], v[2]) > 0.012 ? -Math.atan2(v[0], v[2]) + (flat ? 0 : 0.7) : -0.45;
    }
    kit.by[m.name] = h;
    kit.shapes.push({ h, name: m.name, st: CFG.SIZE[m.name], flat, alike: CFG.ALIKE[m.name] || 0, r: m.r, hgt: m.h, mid, crack, sides });
  });
  return kit;
}
// оболочка: самые дальние вершины по двадцати направлениям, разложенным по сфере
function hullOf(V) {
  const pick = new Set(), n = CFG.HULL;
  for (let i = 0; i < n; i++) {
    const y = 1 - (i + 0.5) * 2 / n, r = Math.sqrt(1 - y * y), a = i * 2.39996323, d = [Math.cos(a) * r, y, Math.sin(a) * r];
    let best = 0, far = -9;
    V.forEach((v, k) => {
      const q = v[0] * d[0] + v[1] * d[1] + v[2] * d[2];
      if (q > far) { far = q; best = k; }
    });
    pick.add(best);
  }
  return Float32Array.from([...pick].flatMap((k) => V[k]));
}
// четыре точки на трещине, самые далёкие друг от друга: между ними тянутся золотые нити. Шов — трубка, на кольцо пять вершин
function crackOf(seam, mesh) {
  const L = [];
  for (let k = seam.v; k + 5 <= seam.v + seam.n; k += 5) {
    const c = [0, 0, 0];
    for (let i = 0; i < 5; i++) for (let e = 0; e < 3; e++) c[e] += mesh.pos[(k + i) * 3 + e] / 5;
    L.push(c);
  }
  const out = [L[0]], near = (p) => Math.min(...out.map((o) => vLen(vAdd(p, o, -1))));
  while (out.length < 4) out.push(L.reduce((a, b) => (near(b) > near(a) ? b : a)));
  return out;
}
// вещь стоит лицом к игроку, yaw — поворот вокруг своей оси
function upright(kit, h, yaw) {
  return kit.shapes[h].flat ? qMul(qAxis(1, 0, 0, 1.02), qAxis(0, 1, 0, yaw)) : qMul(qAxis(1, 0, 0, 0.30), qAxis(0, 1, 0, yaw));
}

// ---------- полки: место каждой вещи горы ----------
// Ряды идут в глубину: у стекла блюда и вазы, посередине чайники, у края чашки. Вещи крупны настолько, насколько позволяет их число.
const SHELF = {
  // [ширина с ручкой, радиус основания, где может стоять: 0 — у стекла, 1 — середина, 2 — край]; метры при размере CFG.SIZE
  charger: [0.262, 0.03, [0]], plate: [0.256, 0.03, [0]], saucer: [0.232, 0.03, [0]], vase: [0.138, 0.062, [0, 1]], jug: [0.176, 0.070, [0, 1]],
  teapot: [0.270, 0.101, [1]], slonik: [0.206, 0.100, [1, 0, 2]], bowl: [0.228, 0.110, [2, 1]], sugar: [0.200, 0.091, [2, 1]], cup: [0.190, 0.083, [2]],
};
const STACK = 0.034;       // на сколько поднимается верхняя миска в стопке из двух
function makeShelves(kit, count) {
  const names = Object.keys(SHELF).filter((n) => count[kit.by[n]] > 0), rows = RACK.Y.length, wide = RACK.X * 2 - 0.03;
  const pairs = (n) => n === 'bowl' && count[kit.by[n]] > 8, places = (n) => Math.ceil(count[kit.by[n]] / (pairs(n) ? 2 : 1));
  // какая форма в каком ряду: перебор, самый длинный ряд должен быть как можно короче
  let best = null;
  (function pick(i, lane, sum) {
    if (i === names.length) {
      const cost = Math.max(...sum);
      if (!best || cost < best.cost - 1e-6) best = { cost, lane: { ...lane } };
      return;
    }
    const n = names[i];
    SHELF[n][2].forEach((l, order) => {
      const s = sum.slice();
      s[l] += places(n) * SHELF[n][0] + order * 0.05;
      pick(i + 1, { ...lane, [n]: l }, s);
    });
  })(0, {}, [0, 0, 0]);
  // лента вещей ряда режется на полки: сколько ширины нужно каждой, если рядов ровно столько, сколько полок
  const wrap = (tape, cap) => {
    const out = [[]];
    let w = 0;
    for (const n of tape) {
      if (w + SHELF[n][0] > cap + 1e-9 && out[out.length - 1].length) { out.push([]); w = 0; }
      out[out.length - 1].push(n);
      w += SHELF[n][0];
    }
    return out;
  };
  const tapes = [0, 1, 2].map((l) => names.filter((n) => best.lane[n] === l).sort((a, b) => (a === 'cup' ? -1 : b === 'cup' ? 1 : 0)).flatMap((n) => Array(places(n)).fill(n)));
  let need = 0;
  const cut = tapes.map((tape) => {
    let a = 0, b = tape.reduce((s, n) => s + SHELF[n][0], 0.001);
    for (let k = 0; k < 30; k++) { const m = (a + b) / 2; if (wrap(tape, m).length <= rows) b = m; else a = m; }
    need = Math.max(need, b);
    return wrap(tape, b);
  });
  const q = Math.min(wide / need, RACK.GAP / 0.257), slots = kit.shapes.map(() => []);      // 0,257 — самая высокая стоячая вещь
  cut.forEach((lanes, lane) => lanes.forEach((L, i) => {
    const row = rows - 1 - i, y = RACK.Y[row] + 0.001, order = [];
    L.forEach((n, k) => { order[k % 2 ? L.length - 1 - (k >> 1) : k >> 1] = n; });      // первые — по краям, последние — в середину: полка симметрична
    const used = L.reduce((s, n) => s + SHELF[n][0] * q, 0), gap = (wide - used) / L.length;
    let x = -wide / 2;
    order.forEach((n) => {
      const S = kit.shapes[kit.by[n]], s = S.st * q, w = SHELF[n][0] * q, rad = SHELF[n][1] * q, cx = x + (gap + w) / 2, side = cx < -0.02 ? 1 : cx > 0.02 ? -1 : 0;
      x += gap + w;
      const z = lane === 0 ? RACK.Z[0] + (S.flat ? 0.055 : rad + 0.012) : lane === 2 ? RACK.Z[1] - rad * 0.86 : mix(RACK.Z[0], RACK.Z[1], 0.41), at = slots[S.h];
      if (S.flat) at.push({ p: [cx, y + S.r * s * Math.sin(1.34) - 0.004, z], q: qAxis(1, 0, 0, 1.34), s, row });
      else {
        const turn = { teapot: side * 0.55, jug: side * 0.45, slonik: side * 0.4, cup: -0.55 + (at.length % 3) * 0.16, sugar: 0.2 }[n] || at.length * 0.9;
        at.push({ p: [cx, y, z], q: qAxis(0, 1, 0, turn), s, row });
        if (pairs(n) && at.length < count[S.h]) at.push({ p: [cx, y + STACK * s, z], q: qAxis(0, 1, 0, turn + 1.1), s, row, up: 1 });
      }
    });
  }));
  // порядок, в котором полки наполняются: сверху вниз и от середины к краям, нижняя миска раньше верхней
  for (const L of slots) L.sort((a, b) => b.row - a.row || Math.round((Math.abs(a.p[0]) - Math.abs(b.p[0])) * 50) || (a.up || 0) - (b.up || 0) || a.p[0] - b.p[0]);
  return { slots, scale: q };
}

// ---------- уровни ----------
const CLASH = [[0, 8], [0, 4], [4, 8], [3, 9], [7, 11], [1, 7], [1, 5], [2, 6], [9, 11], [6, 10], [2, 4], [4, 11]];      // узоры, которые легко спутать
const clash = (a, b) => CLASH.some(([x, y]) => (x === a && y === b) || (x === b && y === a));
// горы: файл в assets/heaps → сколько в нём пар; порядок чередует длинные и короткие
const HEAPS = { '250a': 250, '120t': 120, '180d': 180, '90v': 90, '320m': 320, '140m': 140, '200t': 200, '250d': 250 };
const ORDER = ['250a', '120t', '180d', '90v', '320m', '140m', '200t', '250d'];
const pairsOf = (n) => HEAPS[levelOf(n).heap];
const FEAST = [9, 4, 8, 6, 0, 1, 5];      // узоры праздничного сервиза: вся лавина одного узора, пары ищут по форме
const SOFT = [5, 7, 9, 10, 11];      // светлые и рыжие узоры: втроём они сливаются в одну массу
// На каждом отрезке четыре узора: два остаются от прошлого (старым половинкам есть кого ждать), два новых — видно, что лавина принесла другое
function palettes(R, stages) {
  const out = [];
  for (let s = 0; s < stages; s++) {
    const was = s ? out[s - 1] : [];
    let best = null;
    for (let t = 0; t < 240 && !best; t++) {      // сперва новые не похожи и на ушедшие, потом — хотя бы на оставшиеся
      const L = shuffle(was.slice(), R).slice(0, 2);
      for (const k of shuffle(Array.from({ length: CFG.SKINS }, (_, i) => i), R)) {
        if (L.length === 4) break;
        if (!L.includes(k) && !was.includes(k) && !L.some((q) => clash(q, k)) && !(t < 120 && was.some((q) => clash(q, k)))) L.push(k);
      }
      if (L.length === 4 && L.filter((k) => SOFT.includes(k)).length < 3) best = L;
    }
    out.push(best || (s ? was.slice() : [0, 1, 3, 2]));
  }
  return out;
}
const HAND = [
  { heap: '250a', pal: [[0, 1, 3, 2], [1, 3, 6, 0], [0, 7, 3, 6], [8, 3, 1, 2], [0, 3, 5, 6], [4, 3, 1, 6], [0, 1, 3, 2]], feast: [3, 9] },
];
function levelOf(n) {      // feast: [номер отрезка, узор] или null
  const R = mulberry32(n * 1009 + 17), L = Object.assign({ n, seed: n * 1009 + 17, heap: ORDER[(n - 1) % ORDER.length], pal: null, feast: null }, HAND[n - 1]);
  if (!L.pal) {
    L.pal = palettes(R, CFG.STAGES);
    const at = 2 + Math.floor(R() * (CFG.STAGES - 3)), own = FEAST.filter((k) => !L.pal[at - 1].some((q) => q === k || clash(q, k)));
    L.feast = [at, (own.length ? own : FEAST)[Math.floor(R() * (own.length || FEAST.length))]];
  }
  return L;
}
/* КОНЕЦ ЯДРА */
