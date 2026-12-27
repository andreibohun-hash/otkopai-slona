// Половинки: как вещь делится надвое, выпуклая оболочка для физики, место кусков внутри половинки. Общее для node и браузера.
export const CUT = { plate: 0b011001, saucer: 0b1001, cup: 0b10011, bowl: 0b100011, teapot: 0b000110011, sugar: 0b0010011, jug: 0b10011, vase: 0b000011111, charger: 0b10001101, slonik: 0b01000111 };
export function makeHalves(C, D, kit, K = 1, ND = 20) {      // K — общий множитель размера
  const out = []; for (const S of kit.shapes) {
    const s = S.st * K, m = CUT[S.name], sides = [m, S.full & ~m].map((mask) => {
      const P = []; let c = [0, 0, 0], n = 0; for (let p = 0; p < S.n; p++) if (mask >> p & 1) { P.push(p); const g = D.shapes[S.h].geo[p]; for (let k = g.v; k < g.v + g.n; k++) { for (let e = 0; e < 3; e++) c[e] += S.at[p][e] + D.mesh.pos[k * 3 + e]; n++; } }
      // центр — середина габаритов, а не облака точек: ось вращения в руке должна быть посередине
      const lo = [9, 9, 9], hi = [-9, -9, -9], V = []; for (const p of P) { const g = D.shapes[S.h].geo[p]; for (let k = g.v; k < g.v + g.n; k++) { const v = [0, 1, 2].map((e) => S.at[p][e] + D.mesh.pos[k * 3 + e]); V.push(v); for (let e = 0; e < 3; e++) { lo[e] = Math.min(lo[e], v[e]); hi[e] = Math.max(hi[e], v[e]); } } } c = lo.map((v, e) => (v + hi[e]) / 2);
      const dirs = []; for (let i = 0; i < ND; i++) { const y = 1 - (i + 0.5) * 2 / ND, r = Math.sqrt(1 - y * y), a = i * 2.39996323; dirs.push([Math.cos(a) * r, y, Math.sin(a) * r]); } const pick = new Set(); for (const d of dirs) { let b = -9, w = 0; V.forEach((v, i) => { const q = v[0] * d[0] + v[1] * d[1] + v[2] * d[2]; if (q > b) { b = q; w = i; } }); pick.add(w); }
      const hull = new Float32Array([...pick].flatMap((i) => V[i].map((v, e) => (v - c[e]) * s))); let r = 0; for (let i = 0; i < hull.length; i += 3) r = Math.max(r, Math.hypot(hull[i], hull[i + 1], hull[i + 2])); let area = 0; for (const p of P) area += S.pcs[p].a;
      return { mask, P, c, hull, r, box: hi.map((v, e) => (v - lo[e]) * s), at: P.map((p) => S.at[p].map((v, e) => (v - c[e]) * s)), area };
    }); out.push({ h: S.h, name: S.name, s, sides, flat: S.flat, r: S.r * s, hgt: S.hgt * s, full: S.full });
  } return out;
}
