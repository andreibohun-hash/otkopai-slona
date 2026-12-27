'use strict';
/* Шейдеры посуды и витрины: половинки и целые вещи, золотая жила, искры, карта высот горы, полки, нити.
   Общий свет — LIGHT.glsl (src/light.js): volLight, envLight, streetLight, tone. Позы — упакованные uvec4, см. gfx.js. */
window.SHADERS = (function () {
  const INST = `
layout(location = 0) in vec3 position;
layout(location = 1) in vec2 uv;
layout(location = 2) in vec4 aN;
layout(location = 3) in uvec4 iA;
layout(location = 4) in uvec4 iB;
uniform mat4 viewMatrix, projectionMatrix;
uniform float uJolt, uT;
uniform vec2 uGust;      // чих: докуда от слона докатилась волна, м; её сила
vec3 qr(vec4 q, vec3 v) { return v + 2. * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
vec4 u8(uint x) { return vec4(uvec4(x, x >> 8, x >> 16, x >> 24) & 255u) / 255.; }
vec4 iQ() { return normalize(vec4(unpackSnorm2x16(iB.x), unpackSnorm2x16(iB.y))); }
vec3 iP() { return uintBitsToFloat(iA.xyz); }
float iS() { return float(iA.w & 65535u) / 16384.; }
float iL() { return float(iA.w >> 16 & 255u); }
`;
  // гора затеняет сама себя: карта высот сверху (uHTex из LIGHT.glsl), шаги к главному свету и общий размытый слой
  const PILE = `
uniform vec4 uKeyA, uKeyB;
uniform float uKeyMix;
float hAt(vec2 xz, float l) { return textureLod(uHTex, (xz - uHBox.xy) * uHBox.zw, max(l - uHLod, 0.)).r * uHMax; }
vec2 pileShade(vec3 p, vec3 n) {
  vec3 L = normalize(mix(normalize(uKeyA.xyz - p), normalize(uKeyB.xyz - p), uKeyMix));
  L.y = max(L.y, .38);
  vec2 d = L.xz;
  float s = 0.;
  s = max(s, smoothstep(0., .012, hAt(p.xz + d * .012, .5) - p.y - L.y * .012 - .0035) * .75);
  s = max(s, smoothstep(0., .022, hAt(p.xz + d * .034, 1.2) - p.y - L.y * .034 - .003) * .9);
  s = max(s, smoothstep(0., .045, hAt(p.xz + d * .085, 2.2) - p.y - L.y * .085 - .002) * .8);
  s = max(s, smoothstep(0., .1, hAt(p.xz + d * .2, 3.2) - p.y - L.y * .2) * .6);
  float o = smoothstep(-.012, .15, hAt(p.xz, 4.2) - p.y) * .75 + smoothstep(.0, .05, hAt(p.xz, 2.) - p.y) * .35;
  return vec2(s, clamp(o, 0., 1.)) * uHOn;
}`;
  // два тёплых огня: у половинки в руке и перед горой
  const HANDS = `
uniform vec4 uHand[2];
uniform vec3 uHandCol;
vec3 handLight(vec3 p, vec3 n) {
  vec3 c = vec3(0.);
  for (int i = 0; i < 2; i++) {
    vec3 d = uHand[i].xyz - p;
    float q = dot(d, d);
    c += uHandCol * uHand[i].w * max(dot(n, d) / sqrt(q) * .72 + .28, 0.) / (q * 5.5 + .22);
  }
  return c;
}
vec3 handSpec(vec3 p, vec3 r) {
  vec3 c = vec3(0.);
  for (int i = 0; i < 2; i++) {
    vec3 d = uHand[i].xyz - p;
    float q = dot(d, d);
    c += uHandCol * uHand[i].w * pow(max(dot(r, d / sqrt(q)), 0.), 46.) / (q * 3. + .25);
  }
  return c;
}
`;
  // vK: x — подсветка (у жилы — какая доля трещины уже залита), y — вспышка, z — 0 лежит в горе, 1 в руке, в полёте или на полке, w — насколько заслонена другими
  const VS = INST + `
out vec3 vP, vN, vDif;
out vec2 vUv;
flat out float vL;
flat out int vM;
flat out vec4 vK;
void main() {
  vec4 q = iQ();
  vec3 p = iP() + qr(q, position * iS()), n = qr(q, aN.xyz / 127.);
  vK = u8(iB.z);
  if (vK.z > .7 && uJolt > 0.) {      // слон чихнул: посуда на полках подпрыгивает
    vec3 c = iP();
    float h = fract(sin(dot(floor(c.xz * 24.), vec2(12.99, 78.23))) * 437.6);
    p.y += uJolt * uJolt * .045 * abs(sin(uT * (13. + h * 6.) + h * 6.)) * (.5 + h);
  } else if (uGust.y > 0.) {      // а по морю посуды от слона до стен катится вал
    vec2 e = iP().xz - vec2(0., -2.1);
    float r = length(e), h = fract(sin(dot(floor(e * 19.), vec2(12.99, 78.23))) * 437.6), w = (r - uGust.x - h * .3) * 2.4, k = uGust.y * exp(-w * w);
    p.y += k * (.10 + .27 * h);
    p.xz += e / max(r, .1) * k * .12;
  }
  vP = p;
  vN = n;
  vUv = uv;
  vL = iL();
  vM = int(aN.w + .5);      // 0 — роспись, 2 — излом, 3 — глазурь внутри
  vDif = volLight(p + n * .02, n);
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
}`;
  const FS = `
precision highp sampler2DArray;
in vec3 vP, vN, vDif;
in vec2 vUv;
flat in float vL;
flat in int vM;
flat in vec4 vK;
out vec4 o;
uniform sampler2DArray uSvc;
uniform vec3 cameraPosition;
uniform float uGold[13];
uniform vec3 uCol[13], uIn[13];
` + PILE + HANDS + `
void main() {
  vec3 N = normalize(vN), V = normalize(cameraPosition - vP);
  float nv = max(dot(N, V), 0.);
  int L = int(vL + .5);
  vec3 tx = texture(uSvc, vec3(vUv, vL)).rgb;
  vec3 alb = vM == 2 ? mix(vec3(.80, .74, .65), uIn[L], .38) : vM == 3 ? uIn[L] : tx;      // излом подкрашен глазурью: рваные белые края не рябят
  float br = vM == 2 ? 1. : 0., air = step(.5, vK.z);
  // золотая роспись узнаётся по цвету текстуры и отражает комнату, как металл
  float gr = tx.g / max(tx.r, .001), bl = tx.b / max(tx.r, .001);
  float gold = vM > 1 ? 0. : uGold[L] * smoothstep(.42, .16, bl) * smoothstep(.27, .38, gr) * smoothstep(.80, .66, gr) * smoothstep(.09, .28, tx.r);
  vec2 sh = pileShade(vP, N) * (1. - air);
  vec3 dif = (vDif + streetLight(vP, N) * (1. - air)) * (1. - .66 * sh.x) * (1. - .76 * sh.y) + handLight(vP, N) * (1. - .45 * sh.x) * (1. - .5 * sh.y);
  vec3 c = alb * dif, R = reflect(-V, N);
  float fr = .042 + .5 * pow(1. - nv, 5.);
  vec3 env = envLight(vP, R, mix(.22, .75, br)) * (1. - .55 * sh.x) * (1. - .8 * sh.y);
  c = mix(c, c * .35 + env * vec3(1.15, .80, .38), gold * .8);
  c += (env * fr + handSpec(vP, R) * .05) * (1. - .85 * br) * (1. - gold * .6);
  c *= 1. - .46 * vK.w * (1. - .8 * max(vK.x, vK.y));
  vec3 hi = mix(uCol[L], vec3(1., .84, .55), .6);
  c *= 1. + vK.x * .7;
  c += mix(hi, vec3(1., .76, .34), .6) * vK.x * (.10 + 1.5 * pow(1. - nv, 1.8)) + (alb * .55 + vec3(1., .72, .34) * (.05 + 1.3 * pow(1. - nv, 2.2))) * vK.y;
  o = vec4(tone(c), 1.);
}`;
  // золотая жила: растекается от середины трещины к краям, кромка раскалена, потом остывает
  const FS_GOLD = `
in vec3 vP, vN, vDif;
in vec2 vUv;
flat in float vL;
flat in int vM;
flat in vec4 vK;
out vec4 o;
uniform vec3 cameraPosition;
void main() {
  float way = abs(vUv.x - .5) * 2., left = vK.x * 1.02 - way;
  if (left < 0.) discard;
  vec3 N = normalize(vN), V = normalize(cameraPosition - vP);
  float nv = max(dot(N, V), 0.), tip = vK.x < .99 ? smoothstep(.30, 0., left) : 0.;
  vec3 e = envLight(vP, reflect(-V, N), .32), c = vec3(1., .58, .15) * (vDif * .36 + e * .6) + vec3(1., .82, .55) * pow(1. - nv, 4.) * .2;
  c = mix(c, vec3(3.4, 2.1, .85), max(vK.y, tip));
  o = vec4(tone(c), 1.);
}`;
  const VS_H = INST + `
out float vH;
void main() {
  vec3 p = iP() + qr(iQ(), position * iS());
  vH = p.y / uHMax;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
}`;
  const FS_H = `
in float vH;
out vec4 o;
void main() { o = vec4(clamp(vH, 0., 1.), 0., 0., 1.); }`;
  // искры и пыль: квадраты к камере. iA: место и время рождения; iB: скорость и размер; iC: жизнь, вид (0 искра, 1 пыль), сопротивление, вес
  const VS_SPARK = `
layout(location = 0) in vec3 position;
layout(location = 3) in vec4 iA;
layout(location = 4) in vec4 iB;
layout(location = 5) in vec4 iC;
uniform mat4 viewMatrix, projectionMatrix;
uniform float uT;
out vec2 vQ;
out vec4 vC;
void main() {
  float a = uT - iA.w, l = iC.x, k = clamp(a / l, 0., 1.);
  vec3 p = iA.xyz + iB.xyz * (1. - exp(-a * iC.z)) / max(iC.z, .001) + vec3(0., -.5 * iC.w * a * a, 0.);
  float s = iB.w * (iC.y > .5 ? (.5 + 1.6 * k) : (1. - k * k)) * step(0., a) * step(a, l);
  vec4 v = viewMatrix * vec4(p, 1.);
  v.xy += position.xy * s;
  vQ = position.xy * 2.;
  vC = iC.y > .5 ? vec4(vec3(.55, .52, .47), .22 * iC.y * (1. - k) * min(1., k * 8.)) : vec4(mix(vec3(1., .93, .72), vec3(1., .58, .2), k), (1. - k));
  vC.a *= step(a, l);
  gl_Position = projectionMatrix * v;
  if (s <= 0.) gl_Position = vec4(2., 2., 2., 1.);
}`;
  const FS_SPARK = `
in vec2 vQ;
in vec4 vC;
out vec4 o;
void main() {
  float d = length(vQ), a = vC.a * (exp(-d * d * 5.) - .0067);
  if (a < .003) discard;
  o = vec4(vC.rgb * a, vC.r > .9 ? 0. : a);
}`;
  // витрина. aM: 0 — стекло полки, 1 — светлая кромка стекла, 2 — латунь
  const VS_PROP = `
layout(location = 0) in vec3 position;
layout(location = 1) in vec3 normal;
layout(location = 2) in float aM;
uniform mat4 viewMatrix, projectionMatrix;
uniform vec3 uSway;      // на сколько ушёл верх полок и на сколько он накренился; та же дуга у посуды — leanOf в film.js
out vec3 vP, vN, vDif;
flat out float vM;
void main() {
  float s = pow(max(0., position.y - .6) / 1.9, 1.2);
  vP = position + vec3(uSway.x, -uSway.z * position.x, uSway.y) * s;
  vN = normal;
  vM = aM;
  vDif = volLight(position + normal * .03, normal);
  gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.);
}`;
  // ковёр: перед ступнями бегут складки, первая самая высокая; ткань под ступнями едет вместе с ними, края ковра на месте
  const VS_RUG = `
in vec2 position;
uniform mat4 viewMatrix, projectionMatrix;
uniform vec4 uFold;      // где ступни (z), на сколько стащен, высота складки, шаг складок
out vec3 vP, vN, vD;
out vec2 vUv, vL;
out float vK, vDip;
float ripple(vec2 p) {
  float d = uFold.x - p.y + .025 * sin(p.x * 2.3 + 1.) + .012 * sin(p.x * 7.), e = smoothstep(-.02, .07, d) * exp(-max(d, 0.) * 2.4) * smoothstep(-2., -1.80, p.y) * (1. - .30 * p.x * p.x / 2.25);
  float c = .5 - .5 * cos(6.2831853 * max(d, 0.) / uFold.w);
  return uFold.z * e * c * (1.35 - .35 * c);
}
void main() {
  float z = position.y, b = z > uFold.x ? smoothstep(2.2, uFold.x + .1, z) : exp((z - uFold.x) * 2.6) * smoothstep(-2., -1.55, z), e = .012;
  vec2 p = vec2(position.x, z - uFold.y * b);
  float h = ripple(p);
  vP = vec3(p.x, .011 + h, p.y);
  vN = normalize(vec3(ripple(p - vec2(e, 0.)) - ripple(p + vec2(e, 0.)), 2. * e, ripple(p - vec2(0., e)) - ripple(p + vec2(0., e))));
  vDip = 1. - .55 * smoothstep(.02, .09, uFold.z) * smoothstep(.55, 0., h / max(uFold.z, .001)) * smoothstep(-.05, .1, uFold.x - p.y) * exp(-max(uFold.x - p.y, 0.) * 1.6);
  vUv = vec2(position.x / 3. + .5, .5238117 - z * .2380955);
  vL = vec2(.5700232 - p.y * .063009, 1. - (p.x * .0629888 + .0957046));
  vK = lampMask(p);
  vD = volDir(vP + vec3(0., .03, 0.));
  vD *= min(1., .85 / max(length(vD), 1e-3));
  gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.);
}`;
  const FS_BRASS = `
in vec3 vP, vN, vDif;
flat in float vM;
out vec4 o;
uniform vec3 cameraPosition;
void main() {
  vec3 N = normalize(vN), V = normalize(cameraPosition - vP), g = vec3(1., .60, .20), e = envLight(vP, reflect(-V, N), .20);
  float nv = max(dot(N, V), 0.);
  vec3 c = g * vDif * .16 + (e * e * .9 + e * .28) * mix(g, vec3(1.), pow(1. - nv, 5.)) * 1.1;
  o = vec4(tone(c), 1.);
}`;
  const FS_GLASS = `
in vec3 vP, vN, vDif;
flat in float vM;
out vec4 o;
uniform vec3 cameraPosition;
void main() {
  vec3 N = normalize(vN), V = normalize(cameraPosition - vP);
  float back = step(dot(N, V), 0.);      // кромку сзади видно сквозь само стекло: почти прозрачной
  if (back > .5) N = -N;
  float nv = max(dot(N, V), 0.), f = .04 + .75 * pow(1. - nv, 4.);
  vec3 e = envLight(vP, reflect(-V, N), .06);
  o = vM < .5 ? vec4(tone(e * f) * .8, .10 + f * .4) : mix(vec4(tone(vDif * vec3(.45, .85, .75) + e * .4), .85), vec4(tone(e * .15), .16), back);
}`;
  // золотые нити между двумя половинками: ленты к камере, по ним бежит блик
  const VS_LINE = `
layout(location = 0) in vec3 position;
layout(location = 1) in vec3 aD;
layout(location = 2) in vec2 uv;
uniform mat4 viewMatrix, projectionMatrix;
uniform vec2 uRes;
uniform float uWide;
out vec2 vUv;
void main() {
  vec4 a = projectionMatrix * viewMatrix * vec4(position, 1.), b = projectionMatrix * viewMatrix * vec4(position + aD, 1.);
  vec2 d = normalize((b.xy / b.w - a.xy / a.w) * uRes + vec2(1e-5)), n = vec2(-d.y, d.x) / uRes;
  vUv = uv;
  a.xy += n * uv.y * uWide * a.w;
  a.z -= .002 * a.w;
  gl_Position = a;
}`;
  const FS_LINE = `
in vec2 vUv;
out vec4 o;
uniform float uT, uLine;
void main() {
  float w = exp(-vUv.y * vUv.y * 5.), r = .55 + .9 * pow(.5 + .5 * sin(vUv.x * 16. - uT * 13.), 6.), e = smoothstep(0., .06, vUv.x) * smoothstep(1., .94, vUv.x);
  o = vec4(vec3(1., .80, .42) * w * r * e * uLine, 0.);
}`;
  // бабочка: крыло — один квадрат, форма и узор здесь; светится сама, иначе на телефоне её не найти
  const VS_FLY = `
layout(location = 0) in vec3 position;
in vec2 uv;
uniform mat4 viewMatrix, projectionMatrix;
uniform vec4 uFly;
uniform vec3 uFlyR;
out vec2 vQ;
out float vL;
void main() {
  float a = uFlyR.z * (1. - .18 * position.y), c = cos(a), s = sin(a), y = uFlyR.x, x = uFlyR.y;
  vec3 p = vec3(position.x * position.y * c * .105, position.y * s * .105, (.5 - position.z) * .125 + position.y * .012);
  p = vec3(p.x, p.y * cos(x) - p.z * sin(x), p.y * sin(x) + p.z * cos(x));
  p = vec3(p.x * cos(y) + p.z * sin(y), p.y, p.z * cos(y) - p.x * sin(y));
  vQ = uv;
  vL = .75 + .35 * s;
  gl_Position = projectionMatrix * viewMatrix * vec4(p + uFly.xyz, 1.);
}`;
  const FS_FLY = `
in vec2 vQ;
in float vL;
out vec4 o;
void main() {
  vec2 q = vQ;
  float u = length((q - vec2(.52, .70)) / vec2(.50, .30)), l = length((q - vec2(.38, .24)) / vec2(.36, .25)), d = min(u, l), b = step(q.x, .05) * step(abs(q.y - .52), .34);
  if (d > 1. && b < .5) discard;
  float e = smoothstep(.70, .92, d);
  vec3 c = mix(vec3(.25, .78, 1.), vec3(.05, .30, .95), smoothstep(.1, .8, d));
  c = mix(c, vec3(.02, .03, .07), max(e, b));
  float s = smoothstep(.06, .03, length((q - vec2(.86, .72)) * vec2(1., .9))) + smoothstep(.05, .02, length((q - vec2(.74, .86)) * vec2(1., .9)));
  o = vec4(c * vL + s * .9, 1.);
}`;
  // обломки стены. instanceColor: r — вид (0 доска, 1 кирпич, 2 штукатурка), g — случайность
  const VS_BITS = `
layout(location = 0) in vec3 position;
in mat4 instanceMatrix;
in vec3 instanceColor;
uniform mat4 viewMatrix, projectionMatrix;
out vec3 vP, vL;
flat out vec2 vK;
void main() {
  vec3 s = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz)), q = position;
  vec3 h = fract(sin(vec3(dot(position, vec3(12.9, 78.2, 37.7)), dot(position, vec3(39.3, 11.1, 83.1)), dot(position, vec3(73.1, 52.2, 9.1))) + instanceColor.g * 61.) * 43758.5) - .5;
  if (instanceColor.r < .5) q.y *= 1. + h.x * .55;      // доска расщеплена на концах, кирпич чуть побит, штукатурка — осколок
  else q *= 1. + h * (instanceColor.r < 1.5 ? .10 : .75);
  vL = q * s;
  vK = instanceColor.rg;
  vP = (instanceMatrix * vec4(q, 1.)).xyz;
  gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.);
}`;
  const FS_BITS = `
in vec3 vP, vL;
flat in vec2 vK;
out vec4 o;
uniform highp sampler2DArray uA;
void main() {
  vec3 g = normalize(cross(dFdx(vP), dFdy(vP))), n = abs(normalize(cross(dFdx(vL), dFdy(vL)))), a;
  vec2 uv = n.z > max(n.x, n.y) ? vL.xy : n.x > n.y ? vL.zy : vL.xz;
  float s = floor(vK.y * 3.);
  if (vK.x < .5) a = n.z > .7 ? vec3(.075, .20, .115) * texture(uA, vec3(uv * 2., 7.)).rgb : texture(uA, vec3(uv.yx * 1.6, 0.)).rgb * 1.5;
  else if (vK.x < 1.5) a = texture(uA, vec3(uv * 1.05 + (s < .5 ? vec2(.783, .187) : s < 1.5 ? vec2(.397, .045) : vec2(.283, .267)), 4.)).rgb;
  else a = n.z > .7 && vL.z > 0. ? texture(uA, vec3(uv * 1.3 + vK.y, 2.)).rgb : texture(uA, vec3(uv + vK.y, 3.)).rgb * .75;
  o = vec4(tone(a * (volLight(vP, g) + streetLight(vP, g) * .5 + vec3(.06, .055, .05))), 1.);
}`;
  return { VS, FS, FS_GOLD, VS_H, FS_H, VS_SPARK, FS_SPARK, VS_PROP, VS_RUG, FS_BRASS, FS_GLASS, VS_LINE, FS_LINE, VS_FLY, FS_FLY, VS_BITS, FS_BITS, PILE, HANDS };
})();
