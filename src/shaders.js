'use strict';
/* Шейдеры: осколки и целая посуда, золотые швы, призраки вещей, искры, карта высот горы, её тёмное ядро, прилавок с подставками, стеклянные полки, золотые нити.
   Общий свет — LIGHT.glsl (src/light.js): volLight, envLight, tone. Позы — упакованные uvec4, см. gfx.js */
window.SHADERS = (function () {
  const INST = `
layout(location = 0) in vec3 position; layout(location = 1) in vec2 uv; layout(location = 2) in vec4 aN; layout(location = 3) in uvec4 iA; layout(location = 4) in uvec4 iB;
uniform mat4 viewMatrix, projectionMatrix; uniform float uJolt, uT;
vec3 qr(vec4 q, vec3 v) { return v + 2. * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
vec4 u8(uint x) { return vec4(uvec4(x, x >> 8, x >> 16, x >> 24) & 255u) / 255.; }
vec4 iQ() { return normalize(vec4(unpackSnorm2x16(iB.x), unpackSnorm2x16(iB.y))); }
vec3 iP() { return uintBitsToFloat(iA.xyz); }
float iS() { return float(iA.w & 65535u) / 16384.; }
float iL() { return float(iA.w >> 16 & 255u); }
`;
  // куча затеняет сама себя: карта высот сверху (uHTex из LIGHT.glsl), шаги к главному свету и общий размытый слой
  const PILE = `
uniform vec4 uKeyA, uKeyB; uniform float uKeyMix;
float hAt(vec2 xz, float l) { return textureLod(uHTex, (xz - uHBox.xy) * uHBox.zw, l).r * uHMax; }
vec2 pileShade(vec3 p, vec3 n) {
  vec3 L = normalize(mix(normalize(uKeyA.xyz - p), normalize(uKeyB.xyz - p), uKeyMix)); L.y = max(L.y, .38); vec2 d = L.xz; float s = 0.;
  s = max(s, smoothstep(0., .012, hAt(p.xz + d * .012, .5) - p.y - L.y * .012 - .0035) * .75);
  s = max(s, smoothstep(0., .022, hAt(p.xz + d * .034, 1.2) - p.y - L.y * .034 - .003) * .9);
  s = max(s, smoothstep(0., .045, hAt(p.xz + d * .085, 2.2) - p.y - L.y * .085 - .002) * .8);
  s = max(s, smoothstep(0., .1, hAt(p.xz + d * .2, 3.2) - p.y - L.y * .2) * .6);
  float o = smoothstep(-.012, .15, hAt(p.xz, 4.2) - p.y) * .75 + smoothstep(.0, .05, hAt(p.xz, 2.) - p.y) * .35;
  return vec2(s, clamp(o, 0., 1.)) * uHOn;
}`;
  const HANDS = `
uniform vec4 uHand[2]; uniform vec4 uRing[2]; uniform vec3 uHandCol;
vec3 handLight(vec3 p, vec3 n) { vec3 c = vec3(0.); for (int i = 0; i < 2; i++) { vec3 d = uHand[i].xyz - p; float q = dot(d, d); c += uHandCol * uHand[i].w * max(dot(n, d) / sqrt(q) * .72 + .28, 0.) / (q * 5.5 + .22); } return c; }
vec3 handSpec(vec3 p, vec3 r) { vec3 c = vec3(0.); for (int i = 0; i < 2; i++) { vec3 d = uHand[i].xyz - p; float q = dot(d, d); c += uHandCol * uHand[i].w * pow(max(dot(r, d / sqrt(q)), 0.), 46.) / (q * 3. + .25); } return c; }
float ringLight(vec3 p) { float a = 0.; for (int i = 0; i < 2; i++) { float d = distance(p.xz, uRing[i].xy), r = uRing[i].z; a += uRing[i].w * (exp(-pow((d - r) / .011, 2.)) + .10 * exp(-pow((d - r) / .05, 2.))); } return a; }
`;
  const VS = INST + `
out vec3 vP, vN, vDif; out vec2 vUv; flat out float vL; flat out int vM; flat out vec4 vK;
void main() {
  vec4 q = iQ(); vec3 p = iP() + qr(q, position * iS()), n = qr(q, aN.xyz / 127.); vK = u8(iB.z);
  if (vK.z > .7 && uJolt > 0.) { vec3 c = iP(); float h = fract(sin(dot(floor(c.xz * 24.), vec2(12.99, 78.23))) * 437.6); p.y += uJolt * uJolt * .045 * abs(sin(uT * (13. + h * 6.) + h * 6.)) * (.5 + h); }      // слон чихнул: посуда на полках подпрыгивает
  vP = p; vN = n; vUv = uv; vL = iL(); vM = int(aN.w + .5); vDif = volLight(p + n * .02, n); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
}`;
  // vK: x — подсветка (узор проснулся, кусок выбран), y — вспышка, z — 0 лежит в горе, 1 в руке, на подставке или на полке, w — сколько на нём пыли
  const FS = `
precision highp sampler2DArray;
in vec3 vP, vN, vDif; in vec2 vUv; flat in float vL; flat in int vM; flat in vec4 vK; out vec4 o;
uniform sampler2DArray uSvc; uniform vec3 cameraPosition; uniform float uDust, uGold[13]; uniform vec3 uCol[13], uIn[13];
` + PILE + HANDS + `
void main() {
  vec3 N = normalize(vN), V = normalize(cameraPosition - vP); float nv = max(dot(N, V), 0.); int L = int(vL + .5);
  vec3 tx = texture(uSvc, vec3(vUv, vL)).rgb, alb = vM == 2 ? vec3(.80, .74, .65) : vM == 3 ? uIn[L] : tx; float br = vM == 2 ? 1. : 0., air = step(.5, vK.z), du = vK.w * uDust * (1. - air);
  float gr = tx.g / max(tx.r, .001), bl = tx.b / max(tx.r, .001), gold = vM > 1 ? 0. : uGold[L] * smoothstep(.42, .16, bl) * smoothstep(.27, .38, gr) * smoothstep(.80, .66, gr) * smoothstep(.09, .28, tx.r);
  // пыль: серая плёнка гуще на том, что смотрит вверх; блеска под ней почти нет
  float la = dot(alb, vec3(.3, .6, .1)), k = du * mix(.40, .74, smoothstep(-.1, .75, N.y)); alb = mix(alb, mix(vec3(la), vec3(.46, .43, .40), .6) * (.28 + .60 * la), k); gold *= 1. - du;
  vec2 sh = pileShade(vP, N) * (1. - air);
  vec3 dif = (vDif + streetLight(vP, N) * (1. - air)) * (1. - .66 * sh.x) * (1. - .76 * sh.y) + handLight(vP, N) * (1. - .45 * sh.x) * (1. - .5 * sh.y);
  vec3 c = alb * dif * (1. - .16 * du), R = reflect(-V, N); float fr = .042 + .5 * pow(1. - nv, 5.), rough = mix(mix(.22, .75, br), .8, du);
  vec3 env = envLight(vP, R, rough) * (1. - .55 * sh.x) * (1. - .8 * sh.y);
  c = mix(c, c * .35 + env * vec3(1.15, .80, .38), gold * .8); c += (env * fr + handSpec(vP, R) * .05) * (1. - .85 * br) * (1. - gold * .6) * (1. - .8 * du);
  vec3 hi = mix(uCol[L], vec3(1., .84, .55), .6); c *= 1. + vK.x * .5; c += hi * vK.x * .6 * pow(1. - nv, 2.4) + (alb * .55 + vec3(1., .72, .34) * (.05 + 1.3 * pow(1. - nv, 2.2))) * vK.y;
  o = vec4(tone(c), 1.);
}`;
  // золотая жила: металл, при сборке раскалена
  const FS_GOLD = `
in vec3 vP, vN, vDif; in vec2 vUv; flat in float vL; flat in int vM; flat in vec4 vK; out vec4 o; uniform vec3 cameraPosition;
void main() { vec3 N = normalize(vN), V = normalize(cameraPosition - vP); float nv = max(dot(N, V), 0.); vec3 e = envLight(vP, reflect(-V, N), .32), c = vec3(1., .69, .30) * (vDif * .55 + e * .9) + vec3(1., .82, .55) * pow(1. - nv, 4.) * .2; c = mix(c, vec3(3.4, 2.1, .85), vK.y); o = vec4(tone(c), 1.); }`;
  // призрак целой вещи на подставке: по нему видно, куда встанет следующий кусок
  const FS_GHOST = `
in vec3 vP, vN, vDif; in vec2 vUv; flat in float vL; flat in int vM; flat in vec4 vK; out vec4 o; uniform vec3 cameraPosition; uniform float uT;
void main() { vec3 N = normalize(vN), V = normalize(cameraPosition - vP); float f = pow(1. - abs(dot(N, V)), 1.8); vec3 c = mix(vec3(.90, .93, 1.), vec3(1., .80, .42), vK.x); float a = (f * .60 + .24 + .10 * vK.x * (.6 + .4 * sin(uT * 4. + vP.y * 30.))) * vK.w; o = vec4(c * a * .8, a * .8); }`;
  const VS_H = INST + `out float vH; void main() { vec3 p = iP() + qr(iQ(), position * iS()); vH = p.y / uHMax; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }`;
  const FS_H = `in float vH; out vec4 o; void main() { o = vec4(clamp(vH, 0., 1.), 0., 0., 1.); }`;
  // искры и пыль: квадраты к камере. iA: xyz начало, w рождение; iB: xyz скорость, w вид и размер
  const VS_SPARK = `
layout(location = 0) in vec3 position; layout(location = 3) in vec4 iA; layout(location = 4) in vec4 iB; layout(location = 5) in vec4 iC;
uniform mat4 viewMatrix, projectionMatrix; uniform float uT; out vec2 vQ; out vec4 vC;
void main() { float a = uT - iA.w, l = iC.x, k = clamp(a / l, 0., 1.); vec3 p = iA.xyz + iB.xyz * (1. - exp(-a * iC.z)) / max(iC.z, .001) + vec3(0., -.5 * iC.w * a * a, 0.); float s = iB.w * (iC.y > .5 ? (.5 + 1.6 * k) : (1. - k * k)) * step(0., a) * step(a, l);
  vec4 v = viewMatrix * vec4(p, 1.); v.xy += position.xy * s; vQ = position.xy * 2.; vC = iC.y > .5 ? vec4(vec3(.55, .52, .47), .22 * iC.y * (1. - k) * min(1., k * 8.)) : vec4(mix(vec3(1., .93, .72), vec3(1., .58, .2), k), (1. - k)); vC.a *= step(a, l); gl_Position = projectionMatrix * v; if (s <= 0.) gl_Position = vec4(2., 2., 2., 1.); }`;
  const FS_SPARK = `in vec2 vQ; in vec4 vC; out vec4 o; void main() { float d = length(vQ), a = vC.a * (exp(-d * d * 5.) - .0067) ; if (a < .003) discard; o = vec4(vC.rgb * a, vC.r > .9 ? 0. : a); }`;
  // тёмное ядро горы под осколками: оседает вместе с ней (hA → hB), в щелях видна мелкая крошка
  const VS_CORE = `
layout(location = 0) in vec3 position; layout(location = 1) in vec2 aH; uniform mat4 viewMatrix, projectionMatrix; uniform float uMix; out vec3 vP; out float vH;
void main() { vH = mix(aH.x, aH.y, uMix); vP = vec3(position.x, vH - .05, position.z); gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); }`;
  const FS_CORE = `
in vec3 vP; in float vH; out vec4 o; uniform vec3 cameraPosition; uniform sampler2D uCrumb;
` + PILE + HANDS + `
void main() { if (vH < .012) discard; vec3 N = normalize(cross(dFdx(vP), dFdy(vP))); vec4 t = texture(uCrumb, vP.xz * 1.9 + vP.y * .7), u = texture(uCrumb, vP.zx * 3.1 - vP.y); vec3 a = mix(vec3(.16, .13, .11), mix(u.rgb, t.rgb, step(.45, t.a)), .75); vec2 sh = pileShade(vP, N); a *= .55; vec3 c = a * (volLight(vP + N * .03, N) * (1. - .7 * sh.x) * (1. - .8 * sh.y) + handLight(vP, N) * .5); o = vec4(tone(c), 1.); }`;
  // прилавок и подставки. aM: x — материал (0 орех, 1 латунь, 2 бархат), y — номер подставки или −1
  const VS_PROP = `
layout(location = 0) in vec3 position; layout(location = 1) in vec3 normal; layout(location = 2) in vec2 uv; layout(location = 3) in vec2 aM; uniform mat4 viewMatrix, projectionMatrix; uniform vec4 uPad[8]; uniform vec2 uPadG[8];
out vec3 vP, vN, vDif, vT; out vec2 vUv; flat out vec2 vM; out float vG;
void main() { vec3 p = position; vG = 0.; if (aM.y >= 0.) { vec4 d = uPad[int(aM.y + .5)]; p = vec3(p.x * d.w + d.x, p.y * (aM.x > 2.5 ? d.w : 1.) + d.y, p.z * d.w + d.z); vG = uPadG[int(aM.y + .5)].x; } vP = p; vN = normal; vUv = uv; vM = aM; vDif = volLight(p + normal * .03, normal); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }`;
  const FS_PROP = `
precision highp sampler2DArray;
in vec3 vP, vN, vDif, vT; in vec2 vUv; flat in vec2 vM; in float vG; out vec4 o; uniform vec3 cameraPosition; uniform sampler2DArray uA, uN; uniform vec4 uBlob[10]; uniform float uT;
` + PILE + HANDS + `
void main() {
  vec3 N = normalize(vN), V = normalize(cameraPosition - vP); float ao = 1.; bool top = N.y > .5;
  if (top && vP.z < -.38) { float h = hAt(vP.xz, 3.) - vP.y, g = hAt(vP.xz + vec2(0., -.012), 1.) - vP.y; ao *= 1. - uHOn * (.50 * smoothstep(-.01, .10, h) + .38 * smoothstep(.001, .012, g)) * smoothstep(-.38, -.41, vP.z); }
  // мягкие тени вещей на прилавке: пятно под вещью и вторая, вытянутая от люстры
  if (top) for (int i = 0; i < 10; i++) { vec4 b = uBlob[i]; if (b.w <= 0.) continue; vec2 d = vP.xz - b.xy; float r = length(d) / b.z, e = length(d - vec2(0., .06)) / (b.z * 1.35); ao *= 1. - b.w * (.62 * exp(-r * r * 1.7) + .26 * exp(-e * e * 1.4)); }
  vec3 dif = vDif * ao + handLight(vP, N) * (.35 + .65 * ao), R, c;
  if (vM.x < .5) {      // орех: полированный, волокно вдоль прилавка
    vec2 uv = top ? vP.xz * vec2(.9, 1.15) : vec2(vP.x * .9, vP.y * 1.15); vec3 a = texture(uA, vec3(uv.yx, 0.)).rgb, r = texture(uN, vec3(uv.yx, 0.)).rgb; vec3 n = normalize(N + vec3(r.x * 2. - 1., 0., r.y * 2. - 1.) * .10); R = reflect(-V, n); float nv = max(dot(n, V), 0.), f = .05 + .55 * pow(1. - nv, 5.); a = pow(a, vec3(1.06)) * vec3(1.35, 1.18, 1.05); c = a * dif + envLight(vP, R, .34) * f * mix(.45, 1., ao);
  } else if (vM.x < 1.5) {
    float br = texture(uN, vec3(vP.xz * 2.2, 6.)).r; vec3 n = normalize(N + (br - .5) * .16); R = reflect(-V, n); float nv = max(dot(n, V), 0.); vec3 g = vec3(1., .60, .20); vec3 e = envLight(vP, R, .20); c = g * dif * .16 + (e * e * .9 + e * .28) * mix(g, vec3(1.), pow(1. - nv, 5.)) * mix(.5, 1.1, ao); c *= 1. + max(vG, 0.) * .5; c += vec3(1., .56, .16) * max(vG, 0.) * (.22 + .10 * sin(uT * 5.)) + vec3(1., .06, .02) * max(-vG, 0.) * .5;
  } else {
    vec3 a = texture(uA, vec3(vP.xz * 3., 5.)).rgb * vec3(1.25, 1.05, 1.1); float s = pow(1. - max(dot(N, V), 0.), 2.); c = a * dif * (1.05 + 1.2 * s); c += vec3(1., .30, .10) * max(vG, 0.) * .07; c *= 1. - .45 * max(-vG, 0.);
  }
  o = vec4(tone(c), 1.);
}`;
  // стекло: полки в витрине и колпак над закрытой подставкой. aM.x: 0 — плоскость, 1 — светлая кромка, 2 — колпак
  const FS_GLASS = `
in vec3 vP, vN, vDif, vT; in vec2 vUv; flat in vec2 vM; in float vG; out vec4 o; uniform vec3 cameraPosition; uniform float uGlassA;
void main() { vec3 N = normalize(vN), V = normalize(cameraPosition - vP); if (dot(N, V) < 0.) N = -N; float nv = max(dot(N, V), 0.), f = .04 + .75 * pow(1. - nv, 4.); vec3 e = envLight(vP, reflect(-V, N), .06);
  if (vM.x < .5) o = vec4(tone(e * f) * .8, .10 + f * .4); else if (vM.x < 1.5) o = vec4(tone(vDif * vec3(.45, .85, .75) + e * .4), .85); else { float rim = pow(1. - nv, 2.2); vec3 c = tone(e * (f + .05)) + vec3(.75, .88, 1.) * rim * .35; o = vec4(c, .06 + rim * .30) * uGlassA; } }`;
  // золотые нити от осколка к его трещине: ленты к камере, по ним бежит блик
  const VS_LINE = `layout(location = 0) in vec3 position; layout(location = 1) in vec3 aD; layout(location = 2) in vec2 uv; uniform mat4 viewMatrix, projectionMatrix; uniform vec2 uRes; uniform float uWide; out vec2 vUv;
void main() { vec4 a = projectionMatrix * viewMatrix * vec4(position, 1.), b = projectionMatrix * viewMatrix * vec4(position + aD, 1.); vec2 d = normalize((b.xy / b.w - a.xy / a.w) * uRes + vec2(1e-5)), n = vec2(-d.y, d.x) / uRes; vUv = uv; a.xy += n * uv.y * uWide * a.w; a.z -= .002 * a.w; gl_Position = a; }`;
  const FS_LINE = `in vec2 vUv; out vec4 o; uniform float uT, uLine; void main() { float w = exp(-vUv.y * vUv.y * 5.), r = .55 + .9 * pow(.5 + .5 * sin(vUv.x * 16. - uT * 13.), 6.), e = smoothstep(0., .06, vUv.x) * smoothstep(1., .94, vUv.x); o = vec4(vec3(1., .80, .42) * w * r * e * uLine, 0.); }`;
  return { VS, FS, FS_GOLD, FS_GHOST, VS_H, FS_H, VS_SPARK, FS_SPARK, VS_CORE, FS_CORE, VS_PROP, FS_PROP, FS_GLASS, VS_LINE, FS_LINE, PILE, HANDS, INST };
})();
