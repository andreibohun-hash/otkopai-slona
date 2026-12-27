'use strict';
/* Экраны и подсказки поверх картинки, DOM. Правил нет: показывает мир W и зовёт действия act из main.js. */
window.makeUI = function (act, SAVE) {
  const svg = (box, body, cls = '') => `<svg${cls && ` class="${cls}"`} viewBox="0 0 ${box} ${box}">${body}</svg>`, path = (d, more = '') => `<path d="${d}"${more}/>`;
  const I = {
    slon: svg(64, path('M32 9c8 0 13 3.5 15 8 5-2.5 11-1 13 5 2.6 8-1.5 18-9 20-3 .8-5.5-.2-7.2-2-1.6 1.500-3.600 2.600-5.300 3.200L38 50c-.4 5-3.400 9-8.200 9-4.300 0-7.300-3-7.300-7h5c0 1.500 1 2.400 2.300 2.400 2 0 2.900-1.700 3-4.400l-.3-6.200c-4.500 0-9.200-1.300-12.300-4.200-1.700 1.900-4.200 3-7.200 2.200C5.500 40 1.400 30 4 22c2-6 8-7.500 13-5 2-4.500 7-8 15-8zM24.500 25a2.600 2.600 0 1 0 0 5.200 2.600 2.600 0 0 0 0-5.200zm15 0a2.600 2.600 0 1 0 0 5.200 2.600 2.600 0 0 0 0-5.200z')),
    hand: svg(48, path('M19 4a4 4 0 0 1 4 4v13l1.500.2V18a3.700 3.700 0 0 1 7.400 0v4.300l1.400.2V21a3.500 3.500 0 0 1 7 0v11.500C40.300 40 35 45 28 45h-3.500c-4.600 0-7.700-1.800-10-5.400L7.700 28.900c-1.300-2-.8-4.300 1-5.500 1.900-1.200 4-.8 5.500.9l.8 1V8a4 4 0 0 1 4-4z')),
    pause: svg(24, '<rect x="5" y="5" width="5" height="14" rx="1.600"/><rect x="14" y="5" width="5" height="14" rx="1.600"/>'),
    on: svg(24, path('M3 9v6h4l6 5V4L7 9zm13.500-2.500-1.300 1.500a5 5 0 0 1 0 8l1.300 1.500a7 7 0 0 0 0-11z')),
    off: svg(24, path('M3 9v6h4l6 5V4L7 9zm12.300.3L14 10.600l2.200 2.200-2.200 2.200 1.300 1.300 2.200-2.200 2.200 2.200 1.300-1.300-2.200-2.200 2.200-2.200-1.300-1.300-2.200 2.200z')),
    again: svg(24, path('M12 4a8 8 0 1 0 7.700 10h-2.600A5.500 5.500 0 1 1 12 6.500c1.500 0 2.800.6 3.800 1.600L13 11h8V3l-2.700 2.700A8 8 0 0 0 12 4z')),
    film: svg(24, path('M4 4h16a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zm6 4.500v7l6-3.500z', ' fill-rule="evenodd"')),
    grid: svg(24, '<rect x="3" y="3" width="8" height="8" rx="2"/><rect x="13" y="3" width="8" height="8" rx="2"/><rect x="3" y="13" width="8" height="8" rx="2"/><rect x="13" y="13" width="8" height="8" rx="2"/>'),
    lock: svg(24, path('M7 10V8a5 5 0 0 1 10 0v2h1.500a1.500 1.500 0 0 1 1.500 1.500v8a1.500 1.500 0 0 1-1.500 1.500h-13A1.500 1.500 0 0 1 4 19.500v-8A1.500 1.500 0 0 1 5.500 10zm2.500 0h5V8a2.500 2.500 0 0 0-5 0z')),
    ok: svg(24, path('m9.500 18.500-6-6 2.300-2.300 3.700 3.700 8.700-8.700 2.300 2.300z')),
    skip: svg(24, path('M5 5v14l8-7zM13 5v14l8-7z')),
  };
  const root = document.getElementById('frame'), ui = document.getElementById('ui'), pairs = (n) => plural(n, 'пара', 'пары', 'пар');
  ui.innerHTML = `
    <div id="glove"></div>
    <div id="cnt" class="hud"><b></b><span></span></div>
    <div id="nose" class="hud"><i><u></u></i>${I.slon}</div>
    <button id="pause" class="hud" aria-label="Пауза">${I.pause}</button>
    <div id="big"><b>0</b><span></span></div>
    <div id="tip"><div>${I.hand}</div></div>
    <div id="say"></div>
    <div id="pops"></div>
    <div id="title"><h1>Откопай<span>слона</span></h1><div class="go"><div id="bar"><i></i></div></div></div>
    <div id="film"><i></i><i></i><button id="skip" class="ghost">Пропустить${I.skip}</button></div>
    <div id="win" class="screen"><h2>Слон свободен!</h2><div class="low"><p></p><button class="main" id="next">Дальше</button></div></div>
    <div id="menu" class="screen dim"><div class="col">
      <button id="mGo" class="main"></button>
      <button id="mAgain">${I.again}Заново</button>
      <button id="mSound"></button>
      <button id="mLevels">${I.grid}Уровни</button>
      <button id="mFilm">${I.film}Заставка</button>
      <button id="cPairs" class="cheat">Чит: собрать 30 пар</button>
      <button id="cAll" class="cheat"></button>
      <button id="cWipe" class="cheat">Сбросить прогресс</button>
      <small></small>
    </div></div>
    <div id="levels" class="screen dim"><div class="scroll"><div class="grid"></div></div><button class="ghost" id="lBack">Назад</button></div>`;
  const el = {}, on = (id, f) => { el[id].onclick = f; };
  for (const n of ui.querySelectorAll('[id]')) el[n.id] = n;
  const load = document.createElement('div'), veil = document.createElement('div');
  load.id = 'load';
  veil.id = 'veil';
  root.insertBefore(load, ui);
  root.append(veil);

  const cntN = el.cnt.querySelector('b'), cntT = el.cnt.querySelector('span'), bigN = el.big.querySelector('b'), bigT = el.big.querySelector('span'), noseU = el.nose.querySelector('u'), go = el.title.querySelector('.go'), grid = el.levels.querySelector('.grid');
  const pops = Array.from({ length: 6 }, () => { const d = document.createElement('div'); d.className = 'pop'; el.pops.append(d); return d; });
  let popI = 0, sayT = 0, shown = -1, noseK = -1, gloveK = -1, tipOn = false, run = null;

  for (const b of ui.querySelectorAll('button')) b.addEventListener('pointerdown', (e) => e.stopPropagation());
  on('pause', () => act.menu(true));
  on('skip', () => act.skip());
  on('next', () => act.next());
  on('mGo', () => act.menu(false));
  on('mAgain', () => act.retry());
  on('mSound', () => act.sound());
  on('mLevels', () => act.levels());
  on('mFilm', () => act.movie());
  on('cPairs', () => act.cheat(30));
  on('cAll', () => { act.unlock(!SAVE.unlockAll); cheat(); });
  on('cWipe', () => act.wipe());
  on('lBack', () => el.levels.classList.remove('on'));
  grid.onclick = (e) => { const b = e.target.closest('button'); if (b) act.pickLevel(+b.dataset.n); };

  const cheat = () => { el.cAll.textContent = SAVE.unlockAll ? 'Чит включён: закрыть уровни' : 'Чит: открыть все уровни'; };
  const only = (id) => { for (const k of ['win', 'menu', 'levels']) el[k].classList.toggle('on', k === id); };
  const clock = (s) => Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0');
  const hideTitle = () => {
    if (el.title.classList.contains('off')) return;
    el.title.classList.add('off');
    setTimeout(() => { if (el.title.classList.contains('off')) el.title.style.display = 'none'; }, 600);
  };
  const api = {
    load(p) { const i = document.querySelector('#bar i'); if (i) i.style.transform = `scaleX(${p})`; },
    ready() { load.classList.add('off'); setTimeout(() => load.remove(), 1000); },
    fit(w, h) { root.style.setProperty('--k', (w / 390).toFixed(3)); root.classList.toggle('short', h / w < 1.9); },
    level() { shown = noseK = -1; },

    // ---------- титул ----------
    title(W, going) {
      only('');
      root.classList.remove('play', 'film', 'paused');
      el.big.className = '';
      go.innerHTML = `<button class="main large">${going ? 'Продолжить' : 'Играть'}</button><p>${going ? 'Осталось' : 'Уровень ' + W.n + ' ·'} ${W.left()} ${pairs(W.left())}</p>`;
      const b = go.firstChild;
      b.addEventListener('pointerdown', (e) => e.stopPropagation());
      b.onclick = () => act.go();
      el.title.style.display = '';
      void el.title.offsetWidth;
      el.title.classList.remove('off');
    },

    // ---------- заставка: полосы кино, большой счётчик, который потом улетает на своё место ----------
    film(v, full) {
      root.classList.toggle('film', v);
      root.classList.toggle('full', !!full);
      run = null;
      if (!v) return;
      only('');
      root.classList.remove('play', 'paused', 'achoo');
      hideTitle();
      el.big.className = '';
      el.big.style.transform = '';
      bigN.textContent = '0';
      bigT.textContent = '';
    },
    big(n) {
      el.big.classList.add('on');
      bigN.textContent = n;
      bigN.classList.remove('hit');
      void bigN.offsetWidth;
      bigN.classList.add('hit');
    },
    stamp(n) {
      bigN.textContent = n;
      bigT.textContent = pairs(n);
      el.big.classList.add('on', 'stamp');
    },
    land() {
      root.classList.remove('full');
      const a = bigN.getBoundingClientRect(), b = cntN.getBoundingClientRect(), f = root.getBoundingClientRect();
      cntN.textContent = bigN.textContent;
      shown = -1;
      const c = cntN.getBoundingClientRect(), k = c.height ? c.height / a.height : 0.3;
      el.big.style.transform = `translate(${c.left + c.width / 2 - (a.left + a.width / 2)}px, ${b.top + b.height / 2 - (a.top + a.height / 2)}px) scale(${k.toFixed(3)})`;
      el.big.classList.add('land');
      el.big.style.transformOrigin = `50% ${(a.top + a.height / 2 - f.top) - (el.big.getBoundingClientRect().top - f.top)}px`;
    },

    // чих: крупно, сколько было и сколько осталось, потом число садится на своё место
    tally(from, to, s) {
      run = { from, to, s, t: 0, land: false };
      el.big.className = '';
      el.big.style.transform = '';
      bigN.textContent = from;
      bigT.textContent = pairs(from);
      void el.big.offsetWidth;
      el.big.classList.add('on', 'stamp');
    },
    count(dt) {
      if (!run) return;
      run.t += dt;
      const n = Math.round(mix(run.from, run.to, smooth(run.t / run.s)));
      if (+bigN.textContent !== n) { bigN.textContent = n; bigT.textContent = pairs(n); }
      if (!run.land && run.t > run.s + 0.45) { run.land = true; api.land(); }
      if (run.t > run.s + 1.1) { run = null; el.big.className = ''; }
    },

    // ---------- игра ----------
    play() { only(''); hideTitle(); root.classList.remove('film', 'paused'); root.classList.add('play'); setTimeout(() => { el.big.className = ''; }, 260); },
    hot(v) { el.nose.classList.toggle('hot', v); root.classList.toggle('achoo', v); },
    say(t, s = 3.2, cls = '') { el.say.innerHTML = `<span>${t}</span>`; el.say.className = 'on ' + cls; sayT = s; },
    pop(x, y, t, cls) {
      const d = pops[popI = (popI + 1) % pops.length];
      d.className = 'pop ' + (cls || '');
      d.textContent = t;
      d.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%)`;
      void d.offsetWidth;
      d.classList.add('go');
    },
    tip(L) {      // рука показывает ход: взять здесь, поднести сюда
      if (!L) { if (tipOn) { tipOn = false; el.tip.className = ''; } return; }
      const t = (performance.now() % 2300) / 2300, k = t < 0.12 ? 0 : t < 0.62 ? smooth((t - 0.12) / 0.5) : 1, [a, b] = L;
      tipOn = true;
      el.tip.className = t > 0.92 ? '' : 'on' + (t > 0.08 && t < 0.72 ? ' down' : '');
      el.tip.style.transform = `translate(${mix(a[0], b[0], k)}px, ${mix(a[1], b[1], k)}px)`;
    },
    win(W) {
      root.classList.remove('play');
      el.win.querySelector('p').innerHTML = `<b>${W.g.all}</b> ${pairs(W.g.all)} за <b>${clock(W.stats.t)}</b>`;
      only('win');
    },

    // ---------- меню ----------
    snd() { el.mSound.innerHTML = act.muted() ? I.off + 'Звук выключен' : I.on + 'Звук включён'; },
    menu(v, from) {
      cheat();
      api.snd();
      el.menu.querySelector('small').textContent = act.ver;
      el.mGo.textContent = from === 'title' ? 'Назад' : 'Продолжить';
      el.mAgain.style.display = el.cPairs.style.display = from === 'title' ? 'none' : '';
      only(v ? 'menu' : '');
      root.classList.toggle('paused', !!v);
    },
    levels() {
      grid.innerHTML = Array.from({ length: CFG.LEVELS }, (_, i) => {
        const n = i + 1, open = act.open(n), done = SAVE.best[n];
        return `<button data-n="${n}" class="${open ? '' : 'no'}${n === SAVE.now ? ' now' : ''}"><b>${open ? n : I.lock}</b><span>${done ? I.ok : ''}${pairsOf(n)}</span></button>`;
      }).join('');
      el.levels.classList.add('on');
    },
    veil(f) {
      if (veil.busy) return;
      veil.busy = true;
      veil.classList.add('on');
      setTimeout(async () => {
        try { await f(); } finally { veil.busy = false; veil.classList.remove('on'); }
      }, 230);
    },

    // ---------- каждый кадр ----------
    frame(dt, W, playing) {
      const left = W.left();
      if (left !== shown) {
        cntN.textContent = left;
        cntT.textContent = pairs(left);
        if (shown > left) { el.cnt.classList.remove('hit'); void el.cnt.offsetWidth; el.cnt.classList.add('hit'); }
        shown = left;
      }
      const g = W.g, k = W.sneezing ? 1 : g.left <= g.stage * 0.5 ? 0 : (g.done % g.stage) / g.stage;
      if (k !== noseK) { noseK = k; noseU.style.transform = `scaleX(${k.toFixed(3)})`; }
      const q = playing ? Math.min(1, W.glove) : 0;
      if (q !== gloveK) { gloveK = q; el.glove.style.opacity = q; }
      api.tip(playing ? W.tip : null);
      api.count(dt);
      if (sayT > 0 && (sayT -= dt) <= 0) el.say.className = '';
    },
  };
  return api;
};
