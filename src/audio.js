'use strict';
/* Звук: весь синтезом WebAudio. Фарфор — модальный (набор затухающих негармоничных тонов), щелчок стыка — короткий деревянный «тук» с нотой челесты (серия поднимает ноту), слон — пила с формантами, фоном тихий вальс, который богатеет с порядком. */
window.makeAudio = function (log) {
  const RND = mulberry32(5150), KEY = 'otkopai-slona.mute', AC = window.AudioContext || window.webkitAudioContext; let ac = null, out, fx, wet, music, muted = false, sfx = {}, budget = 6, gb = 3, forms = 0, duckA = 0.23, rustle = null, rusN = null, rumble = null, prog = 0; try { muted = localStorage.getItem(KEY) === '1'; } catch (e) { /* нет хранилища — просто со звуком */ }
  const rnd = (a, b) => a + RND() * (b - a), pick = (L) => L[Math.floor(RND() * L.length)];
  // ---------- заготовки: считаются при загрузке, без контекста и порциями, чтобы первое касание не ждало ----------
  const SR = 44100; function buf(d, f, ch) { const n = Math.ceil(SR * d), b = new AudioBuffer({ numberOfChannels: ch || 1, length: n, sampleRate: SR }); for (let c = 0; c < (ch || 1); c++) f(b.getChannelData(c), n); return b; }
  // сумма затухающих тонов [частота, громкость, время, фаза]: поворот и спад — один комплексный множитель, без синусов в цикле
  function modes(a, n, M, i0) { for (const [f, g, tau, ph] of M) { if (f > SR * 0.45) continue; const w = 6.283185307 * f / SR, k = Math.exp(-1 / (tau * SR)), c = Math.cos(w) * k, s = Math.sin(w) * k; let x = Math.cos(ph) * g, y = Math.sin(ph) * g; for (let i = i0 || 0; i < n; i++) { a[i] += y; const q = x * c - y * s; y = x * s + y * c; x = q; } } }
  // удар по фарфору: f — основной тон, d — длительность звона, hard — доля щелчка
  function porcelain(f, d, hard) { const M = [[1, 1, 1], [1.52, 0.62, 0.7], [2.41, 0.5, 0.48], [3.37, 0.34, 0.3], [4.63, 0.26, 0.2], [6.1, 0.16, 0.13]].map(([r, g, t]) => [f * r * rnd(0.985, 1.015), g * rnd(0.7, 1.15), d * t, rnd(0, 6.28)]); return buf(d * 5 + 0.02, (a, n) => { modes(a, n, M); const nc = Math.min(n, SR * 0.016); let p = 0; for (let i = 0; i < nc; i++) { const w = RND() * 2 - 1; p += (w - p) * 0.5; a[i] += (w - p) * hard * 2.4 * Math.exp(-i / SR / 0.0022); } for (let i = 0; i < n; i++) a[i] = Math.tanh(a[i] * 0.5); for (let i = 0; i < 15; i++) a[i] *= i / 15; }); }
  // колокольчик челесты: частотная модуляция слышна только в начале, дальше чистый тон
  function bell(f, d) { return buf(d, (a, n) => { modes(a, n, [[f * 2.003, 0.22, d / 7, 0], [f * 5.4, 0.10, 1 / 26, 0]]); const w = 6.283185307 * f / SR, nf = Math.min(n, Math.floor(SR * 0.4)), kE = Math.exp(-3.4 / d / SR), kI = Math.exp(-14 / SR); let e = 0.55, q = 0.5; for (let i = 0; i < nf; i++) { a[i] += Math.sin(w * i + Math.sin(w * 3.99 * i) * q) * e; e *= kE; q *= kI; } modes(a, n, [[f, e, d / 3.4, w * nf]], nf); for (let i = 0; i < 49; i++) a[i] *= i / 49; const m = Math.floor(n * 0.1); for (let i = 0; i < m; i++) a[n - 1 - i] *= i / m; }); }
  const snap = (f) => buf(0.16, (a, n) => { modes(a, n, [[f * 0.42, 0.9, 0.018, 1.2], [f, 0.7, 0.011, 0.4], [f * 1.93, 0.45, 0.008, 2], [f * 3.1, 0.3, 0.006, 1]]); let p = 0; for (let i = 0; i < SR * 0.009; i++) { const w = RND() * 2 - 1; p += (w - p) * 0.35; a[i] += (w - p) * 1.5 * Math.exp(-i / SR / 0.0016); } for (let i = 0; i < n; i++) a[i] = Math.tanh(a[i] * 0.9) * 0.8; });
  const thud = (f, d) => buf(d * 5, (a, n) => { let lp = 0; for (let i = 0; i < n; i++) { const t = i / SR; lp += ((RND() * 2 - 1) - lp) * 0.06; a[i] = Math.sin(6.2832 * f * t * (1 - 0.35 * Math.min(1, t / (d * 2)))) * Math.exp(-t / d) * 0.9 + lp * 2.2 * Math.exp(-t / (d * 0.5)); } });
  const noise = (d) => buf(d, (a, n) => { for (let i = 0; i < n; i++) a[i] = RND() * 2 - 1; });
  const hall = () => buf(1.1, (a, n) => { let lp = 0, e = 1; const k = Math.exp(-5.2 / SR); for (let i = 0; i < n; i++) { const t = i / SR; lp += ((RND() * 2 - 1) - lp) * (0.55 - 0.4 * Math.min(1, t * 1.4)); a[i] = lp * e * (t < 0.012 ? t / 0.012 : 1); e *= k; } }, 2);
  const JOBS = []; sfx.tiny = []; sfx.mid = []; sfx.big = []; for (const [n, L, d, h] of [['big', [1150, 1380, 1620], 0.11, 0.35], ['mid', [2100, 2450, 2800, 3200], 0.055, 0.45], ['tiny', [3900, 4400, 4900, 5400, 6000], 0.03, 0.5]]) for (const f of L) JOBS.push(() => sfx[n].push(porcelain(f, d, h))); sfx.snap = []; for (const f of [1500, 1660, 1840]) JOBS.push(() => sfx.snap.push(snap(f))); JOBS.push(() => { sfx.noise = noise(2.2); }, () => { sfx.ir = hall(); }, () => { sfx.velvet = thud(120, 0.035); }, () => { sfx.boom = thud(58, 0.19); });
  function prep(ms) { const t = performance.now(); while (JOBS.length && performance.now() - t < ms) JOBS.shift()(); return JOBS.length; }
  function init() {
    if (ac || !AC) return; prep(1e9); ac = new AC({ latencyHint: 'interactive' }); out = ac.createGain(); out.gain.value = muted ? 0 : 0.9; const cmp = ac.createDynamicsCompressor(); cmp.threshold.value = -16; cmp.ratio.value = 5; cmp.attack.value = 0.004; cmp.release.value = 0.16; out.connect(cmp); { const lim = ac.createWaveShaper(), c = new Float32Array(1025); for (let i = 0; i < 1025; i++) { const x = (i / 512 - 1) * 2, a = Math.abs(x); c[i] = Math.sign(x) * (a < 0.6 ? a : 0.6 + 0.36 * Math.tanh((a - 0.6) / 0.36)); } lim.curve = c; const g = ac.createGain(); g.gain.value = 0.5; cmp.connect(g); g.connect(lim); lim.connect(ac.destination); }      // мягкий предел: пики заставки и победы не хрипят
    fx = ac.createGain(); fx.connect(out); const cv = ac.createConvolver(), ir = ac.createBuffer(2, sfx.ir.length, ac.sampleRate); for (let c = 0; c < 2; c++) ir.copyToChannel(sfx.ir.getChannelData(c), c); cv.buffer = ir; wet = ac.createGain(); wet.gain.value = 0.34; wet.connect(cv); cv.connect(out); fx.connect(wet); music = ac.createGain(); music.gain.value = 0.0; music.connect(out); const mw = ac.createGain(); mw.gain.value = 0.8; music.connect(mw); mw.connect(cv); music.gain.linearRampToValueAtTime(0.23, ac.currentTime + 4);
    // шорох кучи: тихая петля, громкость ведёт число падающих осколков
    rusN = ac.createBufferSource(); rusN.buffer = sfx.noise; rusN.loop = true; const bp = ac.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 5200; bp.Q.value = 0.7; rustle = ac.createGain(); rustle.gain.value = 0; rusN.connect(bp); bp.connect(rustle); rustle.connect(fx); rusN.start();
    // гул лавины: тот же шум, но только низ — чувствуется вес горы
    const deep = ac.createBufferSource(), l1 = ac.createBiquadFilter(), l2 = ac.createBiquadFilter(); deep.buffer = sfx.noise; deep.loop = true; deep.playbackRate.value = 0.5; for (const l of [l1, l2]) { l.type = 'lowpass'; l.frequency.value = 95; l.Q.value = 0.9; } rumble = ac.createGain(); rumble.gain.value = 0; deep.connect(l1); l1.connect(l2); l2.connect(rumble); rumble.connect(out); deep.start(); nextBar = ac.currentTime + 0.6;
  }
  function one(b, g, rate, pan, when, dst) { if (!ac || !b) return; const s = ac.createBufferSource(), v = ac.createGain(); s.buffer = b; s.playbackRate.value = rate || 1; v.gain.value = g; s.connect(v); if (pan && ac.createStereoPanner) { const p = ac.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); v.connect(p); p.connect(dst || fx); } else v.connect(dst || fx); s.start(when || 0); }
  // ноты: одна заготовка на четыре полутона и три длительности, точная высота — скоростью проигрывания
  const bells = {}, base = (m) => 38 + Math.round((m - 38) / 4) * 4, len = (d) => d < 1.3 ? 1.1 : d < 2 ? 1.7 : 2.4, bellOf = (m, d) => { const k = base(m) + ':' + len(d); return bells[k] || (bells[k] = bell(440 * Math.pow(2, (base(m) - 69) / 12), len(d))); }; function note(midi, g, d, when, dst, pan) { one(bellOf(midi, d), g, Math.pow(2, (midi - base(midi)) / 12), pan || 0, when, dst); }
  // ---------- слон ----------
  function trumpet(f0, f1, d, g) { if (!ac) return; const t = ac.currentTime + 0.02, o = ac.createOscillator(), o2 = ac.createOscillator(), v = ac.createGain(), lfo = ac.createOscillator(), lg = ac.createGain(), mix = ac.createGain(); o.type = 'sawtooth'; o2.type = 'square'; for (const [q, m] of [[o, 1], [o2, 0.5]]) { q.frequency.setValueAtTime(f0 * m, t); q.frequency.exponentialRampToValueAtTime(f1 * m, t + d * 0.35); q.frequency.exponentialRampToValueAtTime(f1 * 0.86 * m, t + d * 0.8); q.frequency.exponentialRampToValueAtTime(f0 * 0.8 * m, t + d); } lfo.frequency.value = 27; lg.gain.value = 16; lfo.connect(lg); lg.connect(o.frequency); for (const [fr, q, gg] of [[620, 3, 1], [1350, 4, 0.8], [2600, 5, 0.35]]) { const b = ac.createBiquadFilter(); b.type = 'bandpass'; b.frequency.value = fr; b.Q.value = q; const bg = ac.createGain(); bg.gain.value = gg; o.connect(b); o2.connect(b); b.connect(bg); bg.connect(mix); } mix.connect(v); v.connect(fx); v.gain.setValueAtTime(0.0001, t); v.gain.exponentialRampToValueAtTime(g, t + 0.06); v.gain.setValueAtTime(g, t + d * 0.6); v.gain.exponentialRampToValueAtTime(0.0001, t + d); for (const q of [o, o2, lfo]) { q.start(t); q.stop(t + d + 0.05); } }
  function breath(d, f0, f1, g, when) { if (!ac) return; const t = ac.currentTime + (when || 0), s = ac.createBufferSource(), b = ac.createBiquadFilter(), v = ac.createGain(); s.buffer = sfx.noise; s.loop = true; b.type = 'bandpass'; b.Q.value = 1.3; b.frequency.setValueAtTime(f0, t); b.frequency.exponentialRampToValueAtTime(f1, t + d); v.gain.setValueAtTime(0.0001, t); v.gain.exponentialRampToValueAtTime(g, t + d * 0.3); v.gain.setValueAtTime(g, t + d * 0.75); v.gain.exponentialRampToValueAtTime(0.0001, t + d); s.connect(b); b.connect(v); v.connect(fx); s.start(t); s.stop(t + d + 0.05); }
  function hum(f0, f1, d, g) { if (!ac) return; const t = ac.currentTime, o = ac.createOscillator(), l = ac.createBiquadFilter(), v = ac.createGain(); o.type = 'triangle'; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + d); l.type = 'lowpass'; l.frequency.value = 700; v.gain.setValueAtTime(0.0001, t); v.gain.exponentialRampToValueAtTime(g, t + d * 0.25); v.gain.exponentialRampToValueAtTime(0.0001, t + d); o.connect(l); l.connect(v); v.connect(fx); o.start(t); o.stop(t + d + 0.05); }
  // ---------- заставка ----------
  function whistle(f0, f1, d, g, when) { const t = when || ac.currentTime, o = ac.createOscillator(), l = ac.createOscillator(), lg = ac.createGain(), v = ac.createGain(); o.type = 'sine'; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + d); l.frequency.value = 7; lg.gain.value = f0 * 0.018; l.connect(lg); lg.connect(o.frequency); v.gain.setValueAtTime(0.0001, t); v.gain.exponentialRampToValueAtTime(g, t + 0.05); v.gain.setValueAtTime(g, t + d * 0.7); v.gain.exponentialRampToValueAtTime(0.0001, t + d); o.connect(v); v.connect(fx); for (const q of [o, l]) { q.start(t); q.stop(t + d + 0.05); } }
  // дребезг полок: n ударов за d секунд, гуще в начале
  function rattle(n, d, g, from) { const now = ac.currentTime + (from || 0); for (let k = 0; k < n; k++) { const u = Math.pow(RND(), 1.8); one(pick(k % 5 ? sfx.tiny : sfx.mid), g * rnd(0.4, 1) * (1 - 0.7 * u), rnd(0.85, 1.25), rnd(-0.7, 0.7), now + u * d); } }
  let cb = 0; function film(e) {
    const now = ac.currentTime, k = e.k; if (k === 'start') { if (e.full) { nextBar = now + 0.06; bar = 0; } }
    else if (k === 'step') { one(sfx.boom, 0.30 + 0.55 * e.a, 0.82, 0); rattle(4 + Math.round(16 * e.a), 0.45, 0.05 + 0.13 * e.a, 0.03); }
    else if (k === 'crash') { one(sfx.boom, 1.0, 0.55, 0); one(sfx.boom, 0.7, 0.95, 0.2, now + 0.06); one(sfx.boom, 0.5, 0.8, -0.2, now + 0.24); for (let i = 0; i < 18; i++) one(pick(sfx.snap), rnd(0.2, 0.55), rnd(0.18, 0.42), rnd(-0.7, 0.7), now + 0.3 + RND() * 1.2); breath(0.7, 1500, 180, 0.75); for (let i = 0; i < 16; i++) one(pick(sfx.snap), rnd(0.3, 0.75), rnd(0.22, 0.55), rnd(-0.6, 0.6), now + Math.pow(RND(), 1.6) * 0.5); for (let i = 0; i < 12; i++) one(sfx.velvet, rnd(0.2, 0.5), rnd(0.8, 1.7), rnd(-0.6, 0.6), now + 0.25 + RND() * 0.9); rattle(10, 0.8, 0.10); trumpet(330, 560, 0.75, 0.30); }
    else if (k === 'hoof') { one(sfx.boom, 0.85, 0.95, 0); one(sfx.velvet, 0.5, 1.2, 0, now + 0.05); rattle(5, 0.25, 0.09, 0.03); }
    else if (k === 'brake') { trumpet(520, 700, 0.42, 0.22); breath(0.6, 1900, 800, 0.42); for (let i = 0; i < 7; i++) one(sfx.velvet, 0.28, 1.4 - i * 0.08, 0, now + 0.05 + i * 0.075); }
    else if (k === 'slide') { one(sfx.velvet, 0.9, 0.62, 0); whistle(170, 760, 0.16, 0.20); whistle(1050, 260, 0.50, 0.15, now + 0.15); breath(0.62, 700, 1500, 0.30); }      // ковёр распрямился и выстрелил
    else if (k === 'hit') { one(sfx.boom, 0.8, 0.78, 0); one(sfx.velvet, 0.5, 0.8, 0); rattle(46, 1.15, 0.22, 0.02); for (let i = 0; i < 6; i++) one(pick(sfx.big), 0.16, rnd(0.75, 1.1), rnd(-0.7, 0.7), now + 0.02 + i * 0.045); rattle(7, 0.5, 0.05, 1.15); }
    else if (k === 'phew') { hum(205, 122, 1.0, 0.20); breath(1.0, 1000, 420, 0.16); }
    else if (k === 'sit') { note(93, 0.20, 1.7, now, fx, 0.1); note(98, 0.10, 1.1, now + 0.07, fx, 0.1); [0.02, 0.13, 0.21, 0.27, 0.31].forEach((t, i) => one(pick(sfx.tiny), 0.16 + 0.03 * i, 1 + 0.04 * i, 0.1, now + t)); }
    else if (k === 'tip') { one(pick(sfx.mid), 0.34, 1.05, 0.1); whistle(1500, 620, 0.44, 0.07, now + 0.02); }
    else if (k === 'hat') { one(sfx.velvet, 0.5, 1.35, 0); one(pick(sfx.big), 0.28, 1.25, 0); note(74, 0.22, 1.1, now + 0.02, fx); one(pick(sfx.mid), 0.12, 1.1, 0, now + 0.16); }
    else if (k === 'creak') { for (let i = 0; i < 9; i++) one(pick(sfx.snap), 0.30 + 0.05 * i, 0.26 + 0.03 * i, rnd(-0.6, 0.6), now + 0.24 * Math.pow(i / 9, 0.7)); }
    else if (k === 'fall') { cb = 14; one(sfx.boom, 1.0, 0.6, 0); one(sfx.boom, 0.6, 0.9, 0.3, now + 0.3); one(sfx.boom, 0.7, 0.75, -0.3, now + 0.75); breath(1.7, 260, 1500, 0.45); }
    else if (k === 'spill') { if (cb >= 2 && RND() < 0.5) { cb--; one(pick(sfx.mid), rnd(0.12, 0.26), rnd(0.6, 1.1), e.x * 0.6, now + RND() * 0.04); } }
    else if (k === 'smash') { const n = Math.min(5, 1 + Math.floor(e.n / 2)); for (let i = 0; i < n && cb >= 1; i++) { cb--; const h = RND(); one(pick(h < 0.36 ? sfx.big : h < 0.75 ? sfx.mid : sfx.tiny), rnd(0.18, 0.42), rnd(0.62, 1.25), Math.max(-0.8, Math.min(0.8, (e.x || 0) * 0.9 + rnd(-0.4, 0.4))), now + RND() * 0.03); } if (RND() < 0.10) one(sfx.boom, 0.35, rnd(0.9, 1.4), rnd(-0.4, 0.4)); }
    else if (k === 'row') { one(sfx.boom, 0.55 + 0.05 * e.row, 0.95 - 0.05 * e.row, rnd(-0.3, 0.3)); rattle(10, 0.35, 0.14); one(pick(sfx.snap), 0.5, 0.3, 0); }      // срывается ещё одна полка
    else if (k === 'still') { one(sfx.boom, 0.75, 0.6, 0); one(pick(sfx.mid), 0.2, 0.9, 0.35, now + 0.32); [0.62, 0.80, 0.93, 1.02, 1.08, 1.13].forEach((t, i) => one(pick(sfx.tiny), 0.16 - 0.02 * i, 1.1, 0.4, now + t)); }      // тишина, и докатывается последняя чашка
    else if (k === 'fly') { breath(0.4, 500, 1800, 0.10); note(81, 0.22, 1.7, now + 0.45, fx, -0.4); note(86, 0.22, 2.4, now + 0.55, fx, -0.4); }
    else if (k === 'turn') breath(0.42, 280, 1500, 0.20);
    else if (k === 'knock') {      // удар снаружи: глухо, хрустит кладка, сыплется штукатурка; на втором выпадает кирпич
      one(sfx.boom, 0.85 + 0.15 * e.a, 0.66 - 0.06 * e.a, 0);
      for (let i = 0; i < 6 + 7 * e.a; i++) one(pick(sfx.snap), rnd(0.25, 0.6), rnd(0.24, 0.5), rnd(-0.35, 0.35), now + 0.01 + Math.pow(RND(), 1.7) * 0.26);
      for (let i = 0; i < 6; i++) one(sfx.velvet, rnd(0.08, 0.2), rnd(1.2, 2), rnd(-0.4, 0.4), now + 0.12 + RND() * 0.5);
      rattle(5 + 6 * e.a, 0.5, 0.07, 0.05);
      if (e.a) { one(pick(sfx.snap), 0.7, 0.34, 0, now + 0.42); one(sfx.velvet, 0.5, 0.9, 0, now + 0.43); one(pick(sfx.snap), 0.35, 0.4, 0.1, now + 0.55); }
    }
    else if (k === 'eyes') { note(81, 0.24, 1.1, now, fx, -0.3); note(86, 0.22, 1.7, now + 0.05, fx, 0); note(90, 0.20, 1.7, now + 0.10, fx, 0.3); }      // ах, посуда!
    else if (k === 'skid') { one(sfx.velvet, 0.20, rnd(1.1, 1.6), rnd(-0.2, 0.2)); breath(0.09, 1500, 1100, 0.12); }
    else if (k === 'stop') { one(sfx.velvet, 0.4, 0.8, 0); one(pick(sfx.tiny), 0.22, 1, 0.3, now + 0.10); hum(190, 262, 0.20, 0.14); }
    else if (k === 'sway') {      // полки накренились: скрипит дерево, посуда съезжает в ту же сторону
      for (let i = 0; i < 5; i++) one(pick(sfx.snap), 0.16 * e.a, 0.22 + 0.02 * i, e.side * 0.3, now + i * 0.05);
      for (let i = 0; i < 4 + 10 * e.a; i++) one(pick(i % 3 ? sfx.tiny : sfx.mid), rnd(0.05, 0.15) * e.a, rnd(0.85, 1.2), e.side * rnd(0.1, 0.8), now + 0.05 + RND() * 0.32);
      breath(0.4, 240, 420, 0.16 * e.a);
    }
    else if (k === 'wipe') breath(0.36, 1700, 800, 0.07, 0.12);
    else if (k === 'peri') { whistle(260, 560, 0.34, 0.06, now + 0.05); for (let i = 0; i < 7; i++) one(pick(sfx.tiny), rnd(0.07, 0.15), rnd(0.85, 1.1), rnd(-0.3, 0.3), now + 0.05 + i * 0.06); }
    else if (k === 'up') { one(sfx.boom, 0.7, 1.05, 0); breath(0.45, 500, 2600, 0.30); rattle(26, 0.75, 0.20, 0.01); trumpet(420, 650, 0.30, 0.24); }
    else if (k === 'drop') whistle(1350, 520, 0.42, 0.07);
    else if (k === 'first') { one(pick(sfx.big), 0.5, 0.95, 0.3); one(pick(sfx.snap), 0.8, 1.1, 0.2); [86, 90, 93, 98].forEach((n, i) => note(n, 0.24, 1.7, now + 0.05 + i * 0.06, fx, 0.2)); }      // раскололась — и вот первая пара
    if (log && k !== 'smash' && k !== 'spill') log('sound', { id: 'intro.' + k });
  }
  // ---------- вальс ----------
  const CH = [[50, 57, 62, 66], [47, 54, 59, 62], [43, 50, 59, 62], [45, 52, 57, 61], [50, 57, 62, 66], [42, 49, 57, 61], [43, 50, 59, 62], [45, 52, 57, 61], [47, 54, 59, 62], [43, 50, 59, 62], [50, 57, 62, 66], [45, 52, 57, 61], [43, 50, 59, 62], [40, 52, 55, 59], [45, 52, 55, 61], [50, 57, 62, 66]], MEL = [[78, 0, 81], [74, 76, 78], [83, 0, 81], [76, 0, 0], [78, 81, 86], [85, 0, 81], [83, 81, 79], [81, 0, 0], [78, 0, 74], [71, 74, 79], [78, 0, 76], [73, 76, 81], [83, 0, 86], [79, 78, 76], [73, 0, 76], [74, 0, 0]];
  let nextBar = 0, bar = 0; const BEAT = 0.64;
  function waltz() { if (!ac || ac.state !== 'running') return; if (nextBar < ac.currentTime - 0.5) nextBar = ac.currentTime + 0.1; while (nextBar < ac.currentTime + 0.6) { const c = CH[bar % 16], m = MEL[bar % 16], t = nextBar, p = prog; note(c[0], 0.5, 2.4, t, music, -0.2); if (p > 0.06 || bar % 2 === 0) for (const b of [1, 2]) for (const n of c.slice(1, p > 0.35 ? 4 : 3)) note(n + 12, 0.16 + 0.1 * p, 1.1, t + b * BEAT + rnd(0, 0.012), music, 0.15); m.forEach((n, b) => { if (n && (bar % 32 >= 16 || p > 0.2 || b === 0) && RND() < 0.55 + p * 0.5) { note(n, 0.34, 1.8, t + b * BEAT + rnd(0, 0.015), music, 0.25); if (p > 0.6 && b === 0) note(n - 12, 0.18, 1.8, t, music, -0.1); } }); nextBar += BEAT * 3; bar++; } }
  const PENTA = [74, 76, 78, 81, 83, 86, 88, 90, 93, 95, 98];
  for (const [d, L] of [[0.7, [66, 73, 74, 78, 81, 86].concat(CH.flatMap((c) => c.slice(1).map((n) => n + 12)), PENTA.map((n) => n + 12))], [1.7, [78, 81, 86, 90].concat(PENTA, MEL.flat().filter(Boolean).flatMap((n) => [n, n - 12]))], [2.4, [50, 57, 62, 66, 69, 74, 78, 81, 86, 90, 93].concat(CH.map((c) => c[0]))]]) for (const m of new Set(L.map(base))) JOBS.push(() => bellOf(m, d));
  return {
    init, prep, get muted() { return muted; }, get on() { return !!ac && ac.state === 'running'; },
    wake() { init(); if (ac && ac.state !== 'running') ac.resume().catch(() => {}); }, sleep() { if (ac && ac.state === 'running') ac.suspend().catch(() => {}); },
    mute(v) { muted = v; try { localStorage.setItem(KEY, v ? '1' : '0'); } catch (e) { /* приватный режим */ } if (out) out.gain.linearRampToValueAtTime(v ? 0 : 0.9, ac.currentTime + 0.12); },
    tick(dt, W) {
      if (!ac) return;
      const F = W.film && W.film.on ? W.film : null, song = F ? F.song : -1, now = ac.currentTime, moving = W.acts();
      budget = Math.min(9, budget + dt * 24);
      cb = Math.min(14, cb + dt * 46);
      prog = W.over === 'win' || song > 0 ? 1 : W.g.done / W.g.all;
      // шорох и гул ведёт число половинок, которые сейчас едут; в заставке — сама лавина
      rustle.gain.linearRampToValueAtTime(Math.min(0.075, moving * 0.0006 + (F ? F.roar * 0.07 : 0)), now + 0.08);
      rumble.gain.linearRampToValueAtTime(F ? F.roar * 1.5 : Math.min(1.1, Math.max(0, moving - 14) * 0.016) + (W.g.wave.length ? 0.5 : 0), now + 0.12);
      // пока гремит гора, вальс уступает место
      const duck = song === 0 ? 0 : song > 0 ? 0.30 * song : W.sneezing || moving > 40 ? 0.09 : 0.23;
      if (duck !== duckA) {
        duckA = duck;
        music.gain.cancelScheduledValues(now);
        music.gain.setTargetAtTime(duck, now, duck === 0 ? 0.03 : duck < 0.2 || song > 0 ? 0.15 : 0.9);
      }
      if (song !== 0) waltz();
    },
    ev(e, W, p) {
      if (!ac) return; const now = ac.currentTime, say = (id, x) => { if (log) log('sound', Object.assign({ id }, x)); };
      if (e.e === 'film') film(e); else if (e.e === 'take') { one(pick(sfx.tiny), 0.30, rnd(0.8, 0.95), p); note(66, 0.12, 0.7, 0, fx, p); }
      else if (e.e === 'click') {      // стык: «тук», фарфор и нота; каждый следующий щелчок серии выше
        const k = Math.max(0, e.streak - 1), n = PENTA[k < PENTA.length ? k : PENTA.length - 1 - (k % 4)]; one(pick(sfx.snap), 0.75, 1 + 0.02 * Math.min(k, 10), p * 0.4); one(pick(sfx.big), 0.24, 1.45, p * 0.4, now + 0.006); note(n, 0.34, 1.6, now + 0.012, fx, p * 0.4); note(n + 12, 0.11, 1.1, now + 0.06, fx, p * 0.4); say('click', { streak: e.streak });
      } else if (e.e === 'drop') one(pick(sfx.mid), 0.16, rnd(0.8, 1), p);
      else if (e.e === 'nope') { one(sfx.velvet, 0.4, 0.8, p); one(sfx.big[0], 0.10, 0.62, p); }
      else if (e.e === 'shelf') { one(pick(sfx.mid), rnd(0.12, 0.2), rnd(0.8, 1.05), p * 0.7); note(86, 0.10, 1.1, now + 0.03, fx, p); }
      else if (e.e === 'sneeze') { one(sfx.boom, 0.9, 0.7, 0); one(sfx.boom, 0.6, 1, 0.2, now + 0.22); breath(1.6, 300, 1500, 0.24); say('avalanche'); }
      else if (e.e === 'tide') { [98, 95, 93, 90, 88, 86, 83, 81, 78, 76, 74].forEach((n, k) => note(n, 0.10 + 0.012 * k, 1.6, now + k * 0.09, fx, 0.5 - k * 0.09)); say('tide'); }      // море отступает: перезвон сбегает вниз
      else if (e.e === 'glove') { [74, 78, 81, 86, 90].forEach((n, k) => note(n, 0.26, 1.7, now + k * 0.045, fx, (k - 2) * 0.15)); say('glove'); }
      else if (e.e === 'patter') { const n = Math.min(e.big ? 4 : 2, Math.ceil(e.n / 14)); for (let k = 0; k < n && budget >= 0.6; k++) { budget -= 0.6; one(pick(RND() < 0.25 ? sfx.big : RND() < 0.6 ? sfx.mid : sfx.tiny), rnd(0.08, e.big ? 0.32 : 0.16), rnd(0.65, 1.25), rnd(-0.8, 0.8), now + RND() * 0.03); } if (e.big && e.n > 20 && RND() < 0.14) one(sfx.boom, 0.28, rnd(0.9, 1.3), 0); }
      else if (e.e === 'win') { [50, 57, 62, 66, 69, 74, 78, 81, 86, 90, 93].forEach((n, k) => note(n, 0.4, 2.4, now + 0.25 + k * 0.10, fx, (k - 5) * 0.08)); [74, 78, 81, 86].forEach((n) => note(n, 0.24, 2.4, now + 1.5, fx)); say('win'); }
      else if (e.e === 'hint') { note(78, 0.2, 1.1, 0, fx, 0.4); note(83, 0.2, 1.1, now + 0.1, fx, 0.4); }
    },
    trumpet: (soft) => trumpet(soft ? 300 : 260, soft ? 390 : 470, soft ? 0.5 : 1.0, soft ? 0.12 : 0.3), sigh() { hum(190, 118, 1.1, 0.12); breath(1.1, 900, 420, 0.08); }, shy() { hum(236, 205, 0.45, 0.10); }, sneeze() { breath(0.8, 500, 2200, 0.3); setTimeout(() => { if (!ac) return; breath(0.35, 3200, 700, 1.0); trumpet(420, 620, 0.32, 0.35); }, 850); }, blow() { breath(0.5, 1500, 500, 0.35); }, clatter() { if (ac) for (let k = 0; k < 26; k++) one(pick(k % 4 ? sfx.mid : sfx.big), rnd(0.08, 0.3), rnd(0.7, 1.3), rnd(-0.9, 0.9), ac.currentTime + 0.02 + Math.pow(RND(), 1.7) * 1.1); },
    click() { if (ac) one(pick(sfx.mid), 0.14, 1.3, 0); }, no() { if (ac) { one(sfx.big[0], 0.12, 0.6, 0); } },
  };
};
