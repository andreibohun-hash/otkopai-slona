// Сетка слона как неподвижное тело; buf — ArrayBuffer файла elephant.glb. Общее для node и страницы.
export function elephantOf(buf, dz = -2.2) {
  const d = new DataView(buf), n = d.getUint32(12, true), J = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 20, n))), bo = 20 + n + 8;
  const acc = (i) => { const a = J.accessors[i], v = J.bufferViews[a.bufferView], c = { SCALAR: 1, VEC3: 3 }[a.type], sz = { 5126: 4, 5125: 4, 5123: 2 }[a.componentType], st = v.byteStride || c * sz, o = a.componentType === 5126 ? new Float32Array(a.count * c) : new Uint32Array(a.count * c), off = bo + (v.byteOffset || 0) + (a.byteOffset || 0); for (let k = 0; k < a.count; k++) for (let e = 0; e < c; e++) { const q = off + k * st + e * sz; o[k * c + e] = a.componentType === 5126 ? d.getFloat32(q, true) : sz === 4 ? d.getUint32(q, true) : d.getUint16(q, true); } return o; };
  const p = J.meshes[0].primitives[0], pos = acc(p.attributes.POSITION); for (let i = 2; i < pos.length; i += 3) pos[i] += dz; return { pos, idx: acc(p.indices) };
}
