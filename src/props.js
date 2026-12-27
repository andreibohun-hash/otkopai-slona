'use strict';
/* Витрина и гости заставки: стеклянные полки, бабочка, обломки стены. Геометрия собирается здесь, шейдеры — SHADERS, свет — LIGHT.
     const pr = makeProps(THREE, G, tex)      tex — { rt_a } из комнаты
     pr.fly([x, y, z, поворот, наклон, взмах, видна]);  pr.bits([{ p, q, s, c }]) */
window.makeProps = function (THREE, G, tex) {
  const S = window.SHADERS, U = G.U;
  U.uA = { value: tex.rt_a };
  const put = (geo, mat, order) => {
    const m = new THREE.Mesh(geo, mat);
    m.frustumCulled = false;
    m.matrixAutoUpdate = false;
    m.renderOrder = order;
    G.scene.add(m);
    return m;
  };
  const float = (L, n) => new THREE.Float32BufferAttribute(L, n);

  // ---------- стеклянные полки на латунных стойках ----------
  {
    const P = [], N = [], M = [], I = [], X = RACK.X, [a, b] = RACK.Z, t = RACK.T;
    const quad = (o, ex, ey, n, m) => {
      const k = P.length / 3;
      for (const [i, j] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
        P.push(o[0] + ex[0] * i + ey[0] * j, o[1] + ex[1] * i + ey[1] * j, o[2] + ex[2] * i + ey[2] * j);
        N.push(...n);
        M.push(m);
      }
      I.push(k, k + 1, k + 2, k, k + 2, k + 3);
    };
    for (const y of RACK.Y) for (let i = 0; i < 8; i++) {      // восемь отрезков: свет считается в вершинах
      const x = -X + i * X / 4, w = [X / 4, 0, 0];
      quad([x, y, b], w, [0, 0, a - b], [0, 1, 0], 0);
      quad([x, y - t, b], w, [0, t, 0], [0, 0, 1], 1);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', float(P, 3));
    g.setAttribute('normal', float(N, 3));
    g.setAttribute('aM', float(M, 1));
    g.setIndex(I);
    put(g, G.mat(S.VS_PROP, S.FS_GLASS, { side: THREE.DoubleSide, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }), 13);
    const brass = G.mat(S.VS_PROP, S.FS_BRASS), y0 = 0.6, y1 = RACK.Y[RACK.Y.length - 1] + 0.26;
    for (const x of [-X + 0.015, -0.32, 0.32, X - 0.015]) {
      const c = new THREE.CylinderGeometry(0.006, 0.006, y1 - y0, 8, 4, true).translate(x, (y0 + y1) / 2, a + 0.02);
      c.setAttribute('aM', float(new Array(c.attributes.position.count).fill(2), 1));
      put(c, brass, 3);
    }
  }

  // ---------- бабочка ----------
  const fly = (() => {
    const P = [], T = [], I = [];
    for (const e of [-1, 1]) {
      const b = P.length / 3;
      for (let j = 0; j <= 1; j++) for (let i = 0; i <= 4; i++) { P.push(e, i / 4, j); T.push(i / 4, j); }
      for (let i = 0; i < 4; i++) I.push(b + i, b + i + 1, b + i + 6, b + i, b + i + 6, b + i + 5);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', float(P, 3));
    g.setAttribute('uv', float(T, 2));
    g.setIndex(I);
    const m = put(g, G.mat(S.VS_FLY, S.FS_FLY, { side: THREE.DoubleSide, uniforms: Object.assign({}, U, { uFly: { value: new THREE.Vector4(0, -9, 0, 0) }, uFlyR: { value: new THREE.Vector3() } }) }), 16);
    m.visible = false;
    return m;
  })();

  // ---------- обломки стены ----------
  const MAX = 32, bits = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1, 4, 1, 1), G.mat(S.VS_BITS, S.FS_BITS, { side: THREE.DoubleSide }), MAX);
  bits.frustumCulled = false;
  bits.count = 0;
  bits.renderOrder = 3;
  bits.setColorAt(0, new THREE.Color(1, 1, 1));
  bits.visible = false;
  G.scene.add(bits);
  const mat4 = new THREE.Matrix4(), quat = new THREE.Quaternion(), pos = new THREE.Vector3(), size = new THREE.Vector3(), col = new THREE.Color();

  return {
    film: [fly, bits],
    fly(f) {
      fly.visible = !!f && f[6] > 0;
      if (!fly.visible) return;
      const u = fly.material.uniforms;
      u.uFly.value.set(f[0], f[1], f[2], 0);
      u.uFlyR.value.set(f[3], f[4], f[5]);
    },
    bits(L) {
      bits.visible = L.length > 0;
      if (!L.length) return;
      bits.count = Math.min(MAX, L.length);
      L.slice(0, MAX).forEach((b, k) => {
        bits.setMatrixAt(k, mat4.compose(pos.set(...b.p), quat.set(...b.q), size.set(...b.s)));
        bits.setColorAt(k, col.setRGB(...b.c));
      });
      bits.instanceMatrix.needsUpdate = true;
      bits.instanceColor.needsUpdate = true;
    },
  };
};
