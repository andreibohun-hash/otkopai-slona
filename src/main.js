'use strict';
/* Запуск, такт, ввод, сохранение, проверочный хук window.OTKOPAI_SLONA.
   Правила — core.js и heap.js, мир уровня — play.js, заставка — film.js, картинка — gfx.js, экраны — ui.js. */
(function () {
  // версия — в ключе сохранения: игра в разработке, каждая новая версия начинается с чистого листа
  const VER = '0.4', KEY = 'otkopai-slona.' + VER, NOW = KEY + '.now', T0 = performance.now(), Q = new URLSearchParams(location.search);
  const canvas = document.getElementById('c'), frame = document.getElementById('frame');
  let RAPIER, W, G, A, UI, SL, ROOM, PR, WALL, F = null, after = null, mode = 'load', last = 0, hold = false, rung = 0;

  const glog = (kind, name, info) => {
    if (glog.on) console.log('[game] ' + JSON.stringify({ t: +((performance.now() - T0) / 1000).toFixed(2), kind, name, info: info === undefined ? '' : info }));
  };
  glog.on = !Q.has('quiet');

  // ---------- сохранение: прогресс отдельно, начатый уровень отдельно ----------
  const read = (key) => { try { return JSON.parse(localStorage.getItem(key)); } catch (e) { return null; } };
  const write = (key, v) => { try { if (v) localStorage.setItem(key, JSON.stringify(v)); else localStorage.removeItem(key); } catch (e) { /* приватный режим: играем без сохранения */ } };
  const SAVE = Object.assign({ level: 1, now: 1, best: {}, seen: {}, unlockAll: false }, read(KEY)), save = () => write(KEY, SAVE);
  // телефон не успевает — картинка чуть мягче и сетки проще, зато ровно: [точек экрана на точку, во сколько раз грубее]
  const LADDER = [[2, 1], [1.7, 1.3], [1.5, 1.7], [1.25, 2.2], [1.1, 2.8]];
  rung = clamp((SAVE.rung || 0) - 1, 0, LADDER.length - 1);      // при новом запуске даём шанс на ступень лучше
  let keepT = 0;
  function keep(force) {      // раз в четыре секунды и при уходе со страницы: где лежит каждая половинка
    if (!W || !W.g || W.film || W.over || mode === 'load') return;
    if (force || (performance.now() > keepT && W.quiet())) { keepT = performance.now() + 4000; write(NOW, W.pack()); }
  }

  // ---------- загрузка ----------
  const again = async (f) => {      // сбой сети — ещё три попытки
    for (let i = 1; ; i++) try { return await f(); } catch (e) {
      if (i > 3 || e.gone) throw e;
      await new Promise((r) => setTimeout(r, 400 * i * i));
    }
  };
  const file = (p) => again(async () => {
    const r = await fetch('assets/' + p);
    if (!r.ok) throw Object.assign(new Error(p + ' ' + r.status), { gone: r.status < 500 && r.status !== 429 });
    return r;
  });
  const json = (p) => file(p).then((r) => r.json()), bytes = (p) => file(p).then((r) => r.arrayBuffer());
  const image = (p) => again(async () => { const im = new Image(); im.src = 'assets/' + p; await im.decode(); return im; });
  // всё тяжёлое качается сразу, а не по очереди: загрузчики комнаты и слона забирают начатое через AHEAD
  const HEAVY = ['room.json', 'room_vol.bin', 'room_env.webp', 'room.bin', 'room_lm_a.webp', 'room_lm_b.webp', ...['rt_a', 'rt_n', 'props_a', 'props_n', 'parquet_a', 'parquet_n', 'rug_a', 'weave_n', 'view_n', 'view_s', 'crumbs'].map((n) => `tex/${n}.webp`)];
  function ahead() {
    const P = new Map();
    window.AHEAD = (p) => { const q = P.get(p); P.delete(p); return q || fetch(p); };
    for (const f of HEAVY) {
      const q = fetch('assets/' + f);
      q.catch(() => { /* повторит загрузчик */ });
      P.set('assets/' + f, q);
    }
  }
  const heaps = new Map(), heapOf = (id) => {
    if (!heaps.has(id)) { const p = json(`heaps/${id}.json`); p.catch(() => heaps.delete(id)); heaps.set(id, p); }
    return heaps.get(id);
  };
  async function boot() {
    let done = 0, all = 0;
    const part = (p) => { all++; return p.then((v) => { done++; UI.load(done / all * 0.92); return v; }); };
    ahead();
    A = window.makeAudio((n, i) => glog('sound', n, i));
    UI = window.makeUI(act, SAVE);
    (async () => { while (A.prep(10)) await new Promise((r) => setTimeout(r, 4)); })();
    const engine = part(again(() => import('../vendor/rapier.js')).then(async (m) => { await m.default.init(); return m.default; }));
    heapOf(levelOf(SAVE.now).heap);
    const [svc, meta, bin, body, ...skins] = await Promise.all([
      part(json('svc.json')), part(json('crockery.json')), part(bytes('crockery.bin')), part(bytes('elephant.glb')),
      ...Array.from({ length: CFG.SKINS }, (_, k) => part(image(`svc_${String(k).padStart(2, '0')}.webp`))),
      part(document.fonts.load('40px Yeseva', 'Слон')),
    ]);
    skins.length = CFG.SKINS;
    if (!document.createElement('canvas').getContext('webgl2')) throw new Error('нужен WebGL 2');
    const kit = makeKit(meta.shapes, { pos: new Float32Array(bin, 0, meta.verts * 3) }), renderer = window.makeRenderer(THREE, canvas);
    await part(window.LIGHT.load(THREE, renderer));
    G = window.makeGfx(THREE, renderer, { svc, meta, bin, skins }, kit);
    ROOM = window.makeRoom(THREE, renderer, G.U);
    await part(ROOM.ready);
    G.scene.add(ROOM.group);
    PR = window.makeProps(THREE, G, ROOM);
    WALL = window.makeWall(THREE, G, ROOM);
    SL = window.makeSlon(THREE, G, A);
    await part(SL.load(body));
    SL.place([0, -2.2]);
    SL.reset();
    RAPIER = await engine;
    W = window.makePlay(RAPIER, kit, elephantMesh(body));
    size();
    lights(9, true);
    await toTitle(SAVE.now, read(NOW));
    for (let k = 0; k < 3; k++) { tick(1 / 60); await new Promise((r) => requestAnimationFrame(r)); }
    G.warm([ROOM.group, SL.group, SL.blot, ...PR.film, ...WALL.film]);
    UI.load(1);
    UI.ready();
    last = performance.now();
    requestAnimationFrame(loop);
    setInterval(() => { if (!hold && !document.hidden && performance.now() - last > 250) loop(performance.now(), true); }, 250);      // окно в фоне браузера: кадров нет, а время идёт
    window.OTKOPAI_SLONA.ready = true;
    hash();
  }
  function size() {
    const r = frame.getBoundingClientRect(), w = Math.round(r.width), h = Math.round(r.height);
    if (!w || !h) return;
    W.cam.asp = w / h;
    W.px = w;
    W.py = h;
    if (W.g) { W.g.cam.asp = w / h; W.g.eye(0, true); }
    G.resize(w, h, ...LADDER[rung]);
    UI.fit(w, h);
  }

  // ---------- уровень ----------
  async function level(n, past) {
    const L = levelOf(n), heap = await heapOf(L.heap);
    F = W.film = null;
    W.load(n, heap, past && past.n === n && past.heap === L.heap ? past : null);
    G.setWorld(W);
    UI.level(W);
    SAVE.now = n;
    save();
    glog('event', 'level.load', `n=${n} гора=${L.heap} пар=${W.g.left}`);
  }
  // титул: начатая гора ждёт как есть; если её нет — полки полны, а гора появится в заставке
  async function toTitle(n, past) {
    await level(n, past);
    if (!W.g.done) F = window.makeFilm(W, n === 1 && !SAVE.seen.intro);
    W.view('title', 0);
    SL.reset(F && !F.full ? 1 : W.g.done / W.g.all);
    mode = 'title';
    UI.title(W, !F);
    glog('screen', 'title');
  }
  function movie() {
    mode = 'film';
    UI.film(true, F.full);
    F.start();
    glog('screen', 'film', F.full ? 'полная' : 'короткая');
  }
  function movieEnd() {
    if (F.full) SAVE.seen.intro = 1;
    save();
    F = null;
    if (after) { after(); after = null; } else play();
  }
  function play() {
    mode = 'play';
    UI.film(false);
    UI.play();
    W.view('work', W.viewName === 'title' ? 1.8 : 0);
    if (SL.act.n === 'hide') SL.start();
    glog('screen', 'play', 'level=' + W.n);
    glog('event', 'level.start', W.n);
    if (W.n === 1 && !W.g.done) UI.say('Найди половинке её пару', 3.2);
    keep(true);
  }
  // новый уровень и «Заново»: полки снова полны, слон чихает — и всё рушится
  const fresh = (n, full) => UI.veil(async () => {
    after = null;
    write(NOW, null);
    await level(n);
    F = window.makeFilm(W, !!full);
    SL.reset(1);
    W.view('title', 0);
    movie();
  });

  // «Заставка» из меню: показать и вернуться туда, где игрок был, — начатая гора цела
  function replay() {
    const n = W.n, past = W.g.done && !W.over ? W.pack() : null;
    UI.veil(async () => {
      await level(1);
      SAVE.now = n;
      save();
      F = window.makeFilm(W, true);
      after = () => UI.veil(() => toTitle(n, past));
      SL.reset(1);
      W.view('title', 0);
      movie();
    });
  }

  // ---------- свет: лавка светлеет по мере того, как гора тает ----------
  const glow = { c: 0, l: 0, w: 0, d: 0.8 };
  function lights(dt, now) {
    const p = W && W.g ? W.g.done / W.g.all : 0, f = F && F.light, e = now ? 1 : 1 - Math.exp(-dt * (f ? 30 : 1.7));
    glow.c += ((f ? f.c : 0.94 + 0.06 * p) - glow.c) * e;
    glow.l += ((f ? f.l : 0.9) - glow.l) * e;
    glow.w += ((f ? f.w : 0.55 + 0.45 * p) - glow.w) * e;
    glow.d += ((f ? f.d : 0.8) - glow.d) * e;
    const key = [glow.c, glow.l, glow.w, glow.d].map((v) => v.toFixed(2)).join();
    if (key === lights.key) return;
    lights.key = key;
    window.LIGHT.set({ dusk: +glow.d.toFixed(3), chand: +glow.c.toFixed(3), lantern: +glow.l.toFixed(3), lamps: +glow.w.toFixed(3) });
    if (now) window.LIGHT.flush(true);
  }

  // ---------- события мира → звук, искры, экраны ----------
  const buzz = (v) => { try { if (navigator.vibrate && navigator.userActivation && navigator.userActivation.hasBeenActive) navigator.vibrate(v); } catch (e) { /* нет вибрации */ } };
  const pan = (x) => clamp((x || 0) * 1.1, -0.75, 0.75), r = () => G.rnd();
  const react = {
    take(e) { G.dust(e.p[0], e.p[1] + 0.02, e.p[2], 3, 0.05, 0.12); buzz(6); glog('input', 'take', W.kit.shapes[e.h].name); },
    drop(e) { G.dust(e.p[0], e.p[1], e.p[2], 2, 0.05, 0.08); },
    click(e) {
      G.burst(e.p[0], e.p[1], e.p[2] + 0.03, 14 + Math.min(16, e.streak * 2), 0.75, 0.019);
      buzz(12);
      if (e.streak > 1) UI.pop(e.s[0], e.s[1] - 76, '×' + e.streak, e.streak > 5 ? 'hot' : '');
      if (e.streak % 5 === 0) SL.ev('glad');
      glog('fx.start', 'click', `серия ${e.streak}, осталось ${W.left()}`);
    },
    shelf(e) { G.burst(e.p[0], e.p[1] + 0.06, e.p[2] + 0.06, 5, 0.3, 0.016); },
    patter(e) { if (e.hard > 1.2) G.dust((r() - 0.5) * 0.7, 0.4 + r() * 0.5, -1.1, 1, 0.07, 0.15); },
    glove() { UI.say('Перчатка! Касайся половинок', 2.4); buzz([20, 30, 40]); glog('fx.start', 'glove'); },
    feast() { UI.say('Сервиз одного узора — смотри на форму', 3); },
    achoo() { SL.play('sneeze', true); UI.hot(true); glog('fx.start', 'sneeze'); },
    sneeze() {
      gust = 0;
      UI.say('Апчхи!', 1.1, 'loud');
      buzz([40, 30, 80]);
      for (let k = 0; k < 30; k++) G.dust((r() - 0.5) * 1.1, 1.2 + r() * 0.5, -1.7 + r() * 0.3, 1, 0.12, 0.2);
    },
    tide(e) { UI.tally(e.from, e.left, PLAY.EBB[1]); },
    ebb(e) { for (const p of e.at.slice(0, 5)) G.spark(p[0], p[1] + 0.08, p[2], (r() - 0.5) * 0.3, 0.35 + r() * 0.4, (r() - 0.5) * 0.3, 0.05, 0.5 + r() * 0.4, 0, 1.6, 0.2); },
    calm() { UI.hot(false); },
    win() {
      const n = W.n, t = Math.round(W.stats.t);
      SAVE.best[n] = Math.min(SAVE.best[n] || 1e9, t);
      SAVE.level = Math.max(SAVE.level, Math.min(CFG.LEVELS, n + 1));
      SAVE.now = Math.min(CFG.LEVELS, n + 1);
      save();
      write(NOW, null);
      heapOf(levelOf(SAVE.now).heap);
      SL.ev('win');
      for (let k = 0; k < 6; k++) W.at(0.2 + k * 0.35, () => G.burst((r() - 0.5) * 1.3, 1.4 + r() * 0.5, -1.8 + r() * 0.4, 26, 1.5, 0.035));
      W.at(0.7, () => W.view('win', 2.2));
      W.at(1.9, () => { mode = 'win'; UI.win(W); glog('screen', 'win'); });
      glog('event', 'level.win', `n=${n} t=${t} серия=${W.stats.best}`);
    },
    film(e) { shock(e); if (e.k !== 'smash' && e.k !== 'spill') glog('fx.start', 'film.' + e.k); },
  };
  function events() {
    for (const e of W.ev) {
      A.ev(e, W, pan(e.p ? e.p[0] : e.x));
      if (react[e.e]) react[e.e](e);
    }
    W.ev.length = 0;
  }
  // дым, искры и толчки телефона по событиям заставки
  function puff(x, y, z, n, rad, v, size, life) {
    for (let k = 0; k < n; k++) {
      const a = r() * 6.2831853, q = Math.sqrt(r()) * rad, w = v * (0.4 + r() * 0.8);
      G.spark(x + Math.cos(a) * q, y + r() * size, z + Math.sin(a) * q, Math.cos(a) * w, (0.15 + r() * 0.5) * v, Math.sin(a) * w, size * (0.6 + r() * 0.8), life * (0.6 + r() * 0.8), 1, 2.4, 0);
    }
  }
  const shocks = {
    knock(e) {
      buzz(e.a ? [30, 20, 30] : 24);
      for (let k = 0; k < 26 + 20 * e.a; k++) { const a = r() * 6.28, q = 0.15 + r() * (0.5 + 0.4 * e.a); G.spark(0.04 + Math.cos(a) * q, 1.32 + Math.sin(a) * q, 3.34, Math.cos(a) * 0.5, Math.sin(a) * 0.3 - 0.2, -0.3 - r() * 1.1, 0.10 + r() * 0.16, 0.7 + r() * 0.7, 1, 2.6, 0.25); }
      for (let k = 0; k < 16; k++) G.spark(0.04 + (r() - 0.5) * 0.5, 1.32 + (r() - 0.5) * 0.5, 3.33, (r() - 0.5) * 1.6, r() * 1.2, -r() * 2.2, 0.010 + r() * 0.014, 0.5 + r() * 0.4, 0, 1.0, 6);
    },
    step(e) { buzz(8 + 14 * e.a); for (let k = 0; k < 10 * e.a; k++) G.dust((r() - 0.5) * 1.4, 2.62, -3.0 + r() * 0.3, 1, 0.05, -0.25); },
    crash() {
      buzz([60, 20, 90]);
      // пыль клубится по кромке дыры, а середина чистая: в ней видно слона
      for (let k = 0; k < 110; k++) {
        const a = r() * 6.28, q = 0.62 + r() * 0.5, c = Math.cos(a), s = Math.sin(a);
        G.spark(c * q * 0.95, Math.max(0.05, 1.05 + s * q * 1.35), 3.30 - r() * 0.25, c * (0.7 + r() * 1.6), s * 0.8 + 0.1, -(0.4 + r() * 2.0), 0.28 + r() * 0.42, 0.8 + r() * 0.9, 1.5, 2.2, 0);
      }
      for (let k = 0; k < 40; k++) G.spark((r() - 0.5) * 1.5, 0.06 + r() * 0.2, 3.2 - r() * 0.4, (r() - 0.5) * 2.4, r() * 0.4, -r() * 2.2, 0.3 + r() * 0.4, 0.9 + r() * 0.8, 1.6, 2.0, -0.05);
      for (let k = 0; k < 60; k++) { const a = r() * 6.28, q = r() * 0.8; G.spark(Math.cos(a) * q, 1.2 + Math.sin(a) * q, 3.3, Math.cos(a) * 3.4 * r(), 0.6 + Math.sin(a) * 2.4 * r(), -1 - r() * 5, 0.012 + r() * 0.020, 0.6 + r() * 0.6, 0, 0.9, 5); }
    },
    skid() {      // пятки дымят по ковру
      const s = F.slon;
      buzz(10);
      for (const e of [-1, 1]) for (let k = 0; k < 3; k++) G.spark(s.x + e * 0.20 + (r() - 0.5) * 0.12, 0.05, s.z - 0.52 + (r() - 0.5) * 0.1, e * (0.3 + r() * 0.8), 0.3 + r() * 0.6, 0.2 + r() * 0.8, 0.10 + r() * 0.12, 0.45 + r() * 0.4, 1, 2.0, -0.1);
    },
    slide() { buzz(40); puff(0, 0.06, F.slon.z - 0.3, 26, 0.45, 1.5, 0.22, 0.7); },
    phew() { const t = SL.tip; for (let k = 0; k < 14; k++) G.spark(t[0], t[1] - 0.03, t[2] + 0.06, (r() - 0.5) * 0.5, -0.1 + r() * 0.3, 0.5 + r() * 0.9, 0.04 + r() * 0.06, 0.45 + r() * 0.35, 1, 2.2, -0.15); },
    peri() { buzz(10); for (let k = 0; k < 5; k++) G.dust((r() - 0.5) * 0.3, 1.36, -1.86, 1, 0.07, 0.2); },
    up(e) {
      buzz([30, 20, 50]);
      puff(e.x, e.y, e.z, 26, 0.35, 1.2, 0.20, 0.8);
      G.burst(e.x, e.y + 0.1, e.z + 0.2, 40, 2.0, 0.022);
    },
    first(e) {      // чашка раскололась: золотой блеск — вот с чего начать
      buzz([14, 30, 14]);
      G.burst(e.x, e.y + 0.05, e.z + 0.08, 34, 0.9, 0.020);
    },
    hoof() { buzz(16); puff(F.slon.x, 0.03, F.slon.z, 14, 0.3, 0.9, 0.20, 0.6); },
    hit() {
      buzz([60, 40, 20]);
      puff(0, 0.05, -2.6, 22, 0.5, 1.3, 0.28, 0.8);
      for (let k = 0; k < 30; k++) G.dust((r() - 0.5) * 1.8, RACK.Y[Math.floor(r() * RACK.Y.length)] - 0.02, -3.05, 1, 0.07, -0.3);
      G.burst(0, 1.3, -2.8, 26, 1.6, 0.025);
    },
    sit(e) { G.burst(e.x, e.y + 0.1, e.z, 6, 0.3, 0.014); },
    hat() { buzz(12); G.burst(0, 1.5, -2.1, 12, 0.7, 0.02); },
    achoo() { SL.play('sneeze', true); },
    fall() { buzz([30, 20, 80, 30, 120]); },
    row(e) { buzz(24); for (let k = 0; k < 12; k++) G.dust((r() - 0.5) * 1.8, e.y, -2.92 + r() * 0.3, 1, 0.13, -0.5); },
    smash(e) {
      UI.big(e.all);
      for (let k = 0; k < Math.min(3, e.n); k++) {
        const x = e.x + (r() - 0.5) * 0.6;
        G.spark(x, e.y + 0.05 + r() * 0.2, e.z + r() * 0.3, (r() - 0.5) * 2.4, 1 + r() * 2, (r() - 0.2) * 2, 0.010 + r() * 0.016, 0.4 + r() * 0.5, 0, 1.2, 6);
        if (r() < 0.35) puff(x, e.y, e.z + 0.1, 1, 0.1, 0.5, 0.26, 0.9);
      }
    },
    spill(e) { for (let k = 0; k < 2; k++) if (r() < 0.6) puff(e.x + (r() - 0.5) * 0.7, e.y + 0.05, e.z + 0.15, 1, 0.2, 0.7, 0.24, 0.9); },
    still() { UI.stamp(W.g.all); },
    fly() { UI.land(); },
    end() { movieEnd(); },
  };
  const shock = (e) => { if (shocks[e.k]) shocks[e.k](e); };

  // ---------- такт ----------
  let jogged = false, gust = -1;      // gust — сколько секунд катится волна от чиха
  const NONE = [], E = { items: 0, itemsAll: 1, over: false, hands: [], cam: null, film: null, look: null }, fps = { n: 0, t: 0, v: 60, even: 0, slow: 0 };
  function tick(dt) {
    if (F) { dt *= F.on ? F.rate : 1; W.crown = SL.crown; W.trunk = SL.tip; }
    W.tick(dt);
    events();
    lights(dt);
    const H = W.hold;
    E.items = W.g.done;
    E.itemsAll = W.g.all;
    E.over = W.over === 'win' || (!!F && !F.full && !F.fell);      // все вещи целы — слон доволен
    E.cam = W.cam;
    E.hands = H ? [{ on: true, who: 'you', x: H.p[0], y: H.p[1], z: H.p[2] }] : NONE;
    E.look = W.look;
    E.film = F ? F.slon : null;
    SL.fill(F ? F.fill * 0.42 : 0);
    ROOM.bare(F ? F.bare : 0);
    SL.update(dt, E);
    ROOM.update(dt);
    PR.fly(F && F.fly);
    PR.bits(F ? F.bits : NONE);
    WALL.set(F && F.wall);
    PR.rug(F && F.rug);
    PR.sway(F && F.sway);
    if (gust >= 0) {
      gust += dt;
      if (gust > 2.2 || F) gust = -1;
      G.U.uGust.value.set(0.3 + gust * 3.4, gust < 0 ? 0 : Math.exp(-gust * 0.4));
    }
    const jog = F && F.wall ? F.wall.t < 0 ? F.wall.hit : 1.5 * Math.exp(-F.wall.t * 5) : 0;
    if (jog > 0.01 || jogged) ROOM.south(0.004 * jog * Math.sin(F ? F.clock * 73 : 0), 0.016 * jog * Math.abs(Math.sin(F ? F.clock * 37 : 0)), 0);      // часы и касса у стены подпрыгивают
    jogged = jog > 0.01;
    G.U.uHand.value[1].set(0, 0.62, 0.10, 0.62 * (F ? F.front : 1));      // мягкий свет от игрока: низ горы не тонет в темноте
    G.render(dt);
    UI.frame(dt, W, mode === 'play');
    A.tick(dt, W);
    keep();
  }
  function loop(t, dog) {
    if (!dog) requestAnimationFrame(loop);
    let dt = (t - last) / 1000;
    last = t;
    if (hold || dt <= 0 || mode === 'load') return;
    if (dt > 0.1) dt = 0.05;
    tick(mode === 'pause' ? 1e-6 : dt);
    if (!dog) pace(dt);
  }
  function pace(dt) {
    fps.n++;
    fps.t += dt;
    if (dt > 0.030 && dt < 0.037) fps.even++;
    if (fps.t < 1) return;
    fps.v = fps.n / fps.t;
    const slow = fps.v < 45 && fps.even < fps.n * 0.9;      // ровные 30 — экономия заряда на iPhone, картинка ни при чём
    fps.n = fps.t = fps.even = 0;
    if (mode !== 'play' && mode !== 'film' && mode !== 'title') return;
    fps.slow = slow ? fps.slow + (mode === 'film' ? 2 : 1) : Math.max(0, fps.slow - 0.5);
    if (fps.slow < 3 || rung === LADDER.length - 1) return;
    fps.slow = 0;
    SAVE.rung = ++rung;
    save();
    size();
    glog('event', 'quality', LADDER[rung].join(' · '));
  }

  // ---------- ввод ----------
  const at = (e) => { const b = frame.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; };
  canvas.addEventListener('pointerdown', (e) => {
    if (!W || mode === 'load') return;
    e.preventDefault();
    A.wake();
    if (mode === 'title') { act.go(); return; }
    if (mode !== 'play') return;
    try { canvas.setPointerCapture(e.pointerId); } catch (x) { /* касание уже кончилось */ }
    const [x, y] = at(e);
    if (W.down(e.pointerId, x, y) !== 'miss') return;
    const h = W.screen([SL.crown[0], SL.crown[1] - 0.25, SL.crown[2] + 0.3]);      // погладил слона — он показывает пару
    if (Math.hypot(h[0] - x, h[1] - y) > 80 * W.px / 390) return;
    glog('input', 'pet');
    if (W.hint()) SL.ev('point'); else SL.pet();
  });
  canvas.addEventListener('pointermove', (e) => { if (W && mode === 'play') W.move(e.pointerId, ...at(e)); });
  canvas.addEventListener('pointerup', (e) => { if (W) { A.wake(); W.up(e.pointerId); } });
  canvas.addEventListener('pointercancel', () => { if (W) W.release(); });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  for (const n of ['touchstart', 'touchmove', 'gesturestart', 'dblclick']) document.addEventListener(n, (e) => { if (!e.target.closest || !e.target.closest('button, .scroll')) e.preventDefault(); }, { passive: false });
  document.addEventListener('touchend', () => A && A.wake(), { passive: true });
  addEventListener('keydown', (e) => {
    if (e.repeat || !W) return;
    if (e.code === 'Escape') act.menu(mode !== 'pause');
    if (e.code === 'KeyM') act.sound();
    if (e.code === 'KeyH') W.hint();
    if (e.code === 'Space' && mode === 'title') act.go();
  });
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); keep(true); setTimeout(() => location.reload(), 300); });      // iOS отбирает контекст в фоне: страница поднимется на том же месте
  let fit = 0;
  const refit = () => { clearTimeout(fit); fit = setTimeout(() => { if (W && G) size(); }, 120); };
  addEventListener('resize', refit);
  addEventListener('orientationchange', refit);
  setInterval(() => {
    const b = frame.getBoundingClientRect();
    if (W && G && mode !== 'load' && (Math.round(b.width) !== W.px || Math.round(b.height) !== W.py)) size();
  }, 900);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { if (W) W.release(); keep(true); if (A) A.sleep(); } else { last = performance.now(); if (A && mode !== 'title') A.wake(); }
    glog('event', document.hidden ? 'pause' : 'resume');
  });
  addEventListener('pagehide', () => { keep(true); save(); });

  // ---------- действия экранов ----------
  const act = {
    ver: 'v' + VER,
    muted: () => A.muted,
    open: (n) => SAVE.unlockAll || n <= SAVE.level,
    sound() { A.mute(!A.muted); UI.snd(); glog('input', 'button', 'sound=' + !A.muted); },
    go() { if (mode !== 'title') return; A.wake(); A.click(); if (F) movie(); else play(); },
    skip() { if (mode === 'film' && F && F.on) { A.click(); UI.veil(() => { if (F) F.skip(); }); } },
    next() { A.click(); fresh(SAVE.now); },
    retry() { A.click(); fresh(W.n); },
    movie() { A.click(); replay(); },
    pickLevel(n) { if (act.open(n)) { A.click(); fresh(n); } else A.no(); },
    levels() { UI.levels(); A.click(); glog('screen', 'levels'); },
    menu(on) {
      if (on ? mode !== 'play' && mode !== 'title' : mode !== 'pause') return;
      if (on) { act.from = mode; W.release(); }
      mode = on ? 'pause' : act.from;
      UI.menu(on, act.from);
      A.click();
      last = performance.now();
      glog('screen', on ? 'menu' : act.from);
    },
    cheat(n) { act.menu(false); W.cheat(n); glog('event', 'cheat', 'собрать ' + n); },
    unlock(on) { SAVE.unlockAll = !!on; save(); glog('event', 'cheat', 'unlockAll=' + SAVE.unlockAll); },
    wipe() {
      Object.assign(SAVE, { level: 1, now: 1, best: {}, seen: {}, unlockAll: false });
      save();
      write(NOW, null);
      glog('event', 'wipe');
      UI.veil(() => toTitle(1));
    },
  };

  // ---------- проверочный хук (PROTO-BASE): любой экран открывается из кода или из адреса после # ----------
  function hash() {
    const h = decodeURIComponent(location.hash.slice(1));
    if (h === 'unlock') { act.unlock(true); UI.say('Все уровни открыты', 3); } else if (h) window.OTKOPAI_SLONA.goto(h);
  }
  addEventListener('hashchange', hash);
  window.OTKOPAI_SLONA = {
    ready: false,
    get state() {
      return { mode, fps: Math.round(fps.v), level: W.n, left: W.left(), all: W.g.all, sneezes: W.g.sneezes, visible: W.g.vis.size, pairs: W.g.pairs().length, over: W.over, blocked: W.blocked, hold: W.hold && W.hold.b.i, t: +W.t.toFixed(2), film: F && +F.t.toFixed(2), stat: { ...G.stat }, quality: LADDER[rung], save: SAVE };
    },
    get W() { return W; }, get G() { return G; }, get A() { return A; }, get SL() { return SL; }, get ROOM() { return ROOM; }, get PR() { return PR; }, get WALL() { return WALL; }, get UI() { return UI; }, get film() { return F; }, setFilm(f) { F = f; mode = 'film'; UI.film(true, f.full); },
    act, lights,
    hold(v) { hold = v; last = performance.now(); },
    run(s) { const n = Math.round(s * 60); for (let k = 0; k < n; k++) tick(1 / 60); },
    unlockAll: () => act.unlock(true),
    drive(n) {      // собрать n пар без пальца; возвращает, сколько вышло
      const from = W.g.done;
      for (let k = 0; k < 60 * 60 && W.g.done < from + n && !W.over; k++) { if (W.quiet() && W.g.G.live.size < 40) W.auto(); W.tick(1 / 60); events(); }
      return W.g.done - from;
    },
    async goto(s) {
      const m = /^(?:level=|l)?(\d+)$/.exec(s);
      if (m) return fresh(clamp(+m[1], 1, CFG.LEVELS));
      if (s === 'film') return fresh(1, true);
      if (s === 'intro') { SAVE.seen.intro = 0; write(NOW, null); return toTitle(1); }
      if (s === 'title') return toTitle(W.n, W.pack());
      if (mode === 'title' || mode === 'film') { if (F) { F.start(); F.skip(); events(); } else play(); }
      if (s === 'menu') act.menu(true);
      if (s === 'levels') { act.menu(true); act.levels(); }
      if (s === 'sneeze') W.sneeze(false);
      if (s === 'win') this.drive(W.g.all);
      return null;
    },
  };
  boot().catch((e) => {
    console.error(e && e.stack || e);
    window.OTKOPAI_SLONA.failed = String(e && e.message || e);
    const d = document.createElement('div');
    d.style.cssText = 'position:fixed;left:20px;right:20px;bottom:40px;text-align:center;font:16px sans-serif;color:#fff;z-index:99';
    d.textContent = 'Не получилось загрузить лавку: ' + e.message;
    document.body.append(d);
  });
})();
