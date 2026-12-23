'use strict';
/* Bucle de juego, controles, sonido y menús. */
{
  const $ = id => document.getElementById(id);
  const store = {
    get(k, d) { try { return JSON.parse(localStorage.getItem('motogoma.' + k)) ?? d; } catch { return d; } },
    set(k, v) { try { localStorage.setItem('motogoma.' + k, JSON.stringify(v)); } catch { /* sin almacenamiento */ } },
  };
  const best = store.get('best', {});  // clave: id del nivel, con "/clasico" en ese modo
  let classic = store.get('classic', false), sound = store.get('sound', true);
  const MODES = { peques: KIDS, facil: LEVELS, dificil: HARD };
  let mode = store.get('mode', store.get('hard', false) ? 'dificil' : 'facil'); if (!MODES[mode]) mode = 'facil';
  let hard = mode === 'dificil', kid = mode === 'peques', set = MODES[mode];
  const newGame = l => kid ? new KidGame(l) : new Game(l);
  let index = 0, game = newGame(set[0]), playing = false, acc = 0, ragAcc = 0, last = 0;
  const painter = new Painter($('view'));
  const keys = { gas: false, brake: false, left: false, right: false };
  const clock = t => { const c = Math.floor(t * 100 + 1e-6), p = n => String(n).padStart(2, '0'); return `${p(c / 6000 | 0)}:${p((c / 100 | 0) % 60)},${p(c % 100)}`; };
  const bestKey = l => l.id + (classic ? '/clasico' : '');

  // ---- Sonido ----
  const audio = {
    ctx: null,
    start() {
      if (this.ctx) { this.ctx.resume().catch(() => {}); return; }
      try {
        const c = this.ctx = new AudioContext();
        this.out = c.createGain(); this.out.connect(c.destination); this.out.gain.value = sound ? 1 : 0;
        this.eng = c.createGain(); this.eng.gain.value = 0;
        const f = this.filter = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 500; f.connect(this.eng); this.eng.connect(this.out);
        this.osc = [['sawtooth', 1], ['square', 0.5]].map(([type, m]) => { const o = c.createOscillator(); o.type = type; o.m = m; o.connect(f); o.start(); return o; });
        const n = this.noise = c.createBuffer(1, c.sampleRate * 0.4, c.sampleRate), d = n.getChannelData(0);
        for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 2;
      } catch { this.ctx = null; }
    },
    engine(on, spin, gas) {
      if (!this.ctx) return;
      const t = this.ctx.currentTime, f = 48 + spin * 2.6 + (gas ? 14 : 0);
      this.osc.forEach(o => o.frequency.setTargetAtTime(f * o.m, t, 0.04));
      this.filter.frequency.setTargetAtTime(gas ? 1100 : 420, t, 0.05);
      this.eng.gain.setTargetAtTime(on ? gas ? 0.07 : 0.035 : 0, t, 0.05);
    },
    beep(freqs, len = 0.08) {
      if (!this.ctx) return;
      freqs.forEach((f, i) => {
        const o = this.ctx.createOscillator(), g = this.ctx.createGain(), t = this.ctx.currentTime + i * len;
        o.type = 'square'; o.frequency.value = f; g.gain.setValueAtTime(0.06, t); g.gain.exponentialRampToValueAtTime(0.001, t + len * 1.6);
        o.connect(g); g.connect(this.out); o.start(t); o.stop(t + len * 1.7);
      });
    },
    thud(v) {
      if (!this.ctx) return;
      const s = this.ctx.createBufferSource(), g = this.ctx.createGain(), f = this.ctx.createBiquadFilter();
      s.buffer = this.noise; f.type = 'lowpass'; f.frequency.value = 500 + v * 900; g.gain.value = v * 0.4;
      s.connect(f); f.connect(g); g.connect(this.out); s.start();
    },
  };

  // ---- Flujo ----
  let tipUntil = 0, wantJump = false;
  let paused = false, holdT = 0, holding = false, turnedByHold = false, turnAt = 0, panelAt = 0;
  const coarse = matchMedia('(pointer: coarse)').matches;
  const tip = t => { $('tip').textContent = t; };

  const lastKey = () => ({ peques: 'last-peques', facil: 'last', dificil: 'last-dificil' })[mode];
  function apples() {              // en Peques, una fila de manzanas en vez de un número
    $('left').textContent = kid ? '' : game.left;
    $('row').replaceChildren(...(kid ? game.taken : []).map(t => { const i = document.createElement('i'); if (!t) i.className = 'off'; return i; }));
  }
  function load(i) {
    index = i; game = newGame(set[i]); show(); $('done').hidden = true; paused = false;
  }
  function show() {                // coloca cámara y marcadores donde está la moto
    acc = ragAcc = 0; painter.cx = game.bike.x; painter.cy = game.bike.y; painter.flip = game.bike.dir; painter.bits = [];
    apples();
  }
  function play(i) {
    load(i); playing = true; tipUntil = 0; wantJump = false; document.body.classList.remove('menu');
    release(); document.activeElement?.blur(); window.focus(); audio.start();
    tip(set[i].hint); store.set(lastKey(), i);
  }
  function retry() { if (!playing || paused || game.state === 'win') return;
    if (hard) play(index); else { game.respawn(); show(); tip(''); } }
  function menu() {
    playing = false; release(); load(index); document.body.classList.add('menu'); renderMenu();
    $('lv-' + set[index].id).focus();
  }
  function renderMenu() {
    $('levels').replaceChildren(...set.map((l, i) => {
      const b = document.createElement('button'), c = canvas(160, 56), n = document.createElement('b'), t = document.createElement('span');
      b.type = 'button'; b.id = 'lv-' + l.id; c.setAttribute('aria-hidden', 'true');
      const dot = Painter.mini(c, l, null, { day: '#8fc0e6', dusk: '#e08a68', night: '#33557a' }[l.sky2]);
      l.apples.forEach(a => dot(a, '#d92b1c', 4)); l.spikes.forEach(a => dot(a, '#24130c', 3)); dot(l.flower, '#ffd93b', 5);
      n.textContent = l.name; t.textContent = best[bestKey(l)] ? 'Récord ' + clock(best[bestKey(l)]) : 'Sin récord';
      const pts = best[bestKey(l) + '/puntos']; if (hard && pts) t.textContent += ', ' + pts + ' p';
      if (kid) { const m = best[l.id + '/manzanas'] || 0; t.textContent = m + ' de ' + l.apples.length + ' manzanas'; }
      b.append(c, n, t); b.onclick = () => play(i); return b;
    }));
    labels();
  }
  function labels() {
    $('o-hard').textContent = 'Dificultad: ' + ({ peques: 'peques', facil: 'fácil', dificil: 'difícil' })[mode];
    $('about').textContent = kid ? 'La moto va sola. Cualquier flecha, Espacio o un toque salta, y en el aire hace una pirueta. Pausa: Espacio 4 s o Esc.' : hard ? 'Sin banderas: si te caes, empiezas de cero. Los mortales y los caballitos dan puntos.' : 'Los menús también van con las flechas y Espacio, así que basta con un teclado o un Makey Makey.';
    document.body.classList.toggle('hard', hard); document.body.classList.toggle('kid', kid);
    $('o-mode').textContent = 'Inclinación: ' + (classic ? 'a golpes (Elasto Mania)' : 'suave (Trials)');
    $('o-sound').textContent = 'Sonido: ' + (sound ? 'sí' : 'no');
  }
  function toggleMode() { const f = document.activeElement?.id; classic = !classic; store.set('classic', classic); renderMenu(); if (f) $(f)?.focus(); }
  function toggleHard() {
    const all = Object.keys(MODES); setMode(all[(all.indexOf(mode) + 1) % all.length]);
    load(Math.min(set.length - 1, store.get(lastKey(), 0))); renderMenu(); $('o-hard').focus();
  }
  function setMode(m) { mode = MODES[m] ? m : 'facil'; hard = mode === 'dificil'; kid = mode === 'peques'; set = MODES[mode]; store.set('mode', mode); }
  function toggleSound() { sound = !sound; store.set('sound', sound); if (audio.ctx) audio.out.gain.value = sound ? 1 : 0; labels(); }
  function panel(title, text, first) {
    const won = game.state === 'win';
    $('d-title').textContent = title; $('result').textContent = text;
    $('d-next').hidden = !won || (index === set.length - 1 && !kid); $('d-go').hidden = won;
    $('done').hidden = false; $(first).focus(); panelAt = performance.now();
  }
  function pause() {
    if (!playing || paused || game.state === 'win') return;
    paused = true; release(); panel('Pausa', game.level.name + ', ' + clock(game.time), 'd-go');
  }
  function resume() { paused = false; $('done').hidden = true; release(); document.activeElement?.blur(); if (game.state === 'dead') retry(); }
  function kidFinish() {
    const n = game.taken.filter(t => t).length, k = game.level.id + '/manzanas';
    if (n > (best[k] || 0)) { best[k] = n; store.set('best', best); }
    for (let i = 0; i < 9; i++) painter.spray(game.bike.x + (i - 4) * 1.2, game.bike.y + 2.5, 0, 4, 14, PARTY);
    tip(''); release(); panel('¡Muy bien!', n + ' de ' + game.taken.length + ' manzanas', 'd-next');
  }
  const PARTY = ['#f7c531', '#ff8fc0', '#6cbb3c', '#66a2da', '#e8452f', '#ffffff'];
  function jump() {                // el único botón del modo Peques
    if (paused) return;
    if (game.state === 'win') { if (performance.now() - panelAt > 1200) play((index + 1) % set.length); return; }
    wantJump = true;
  }
  function finish() {
    if (kid) return kidFinish();
    const l = game.level, k = bestKey(l), old = best[k], rec = !old || game.time < old;
    if (rec) { best[k] = game.time; store.set('best', best); }
    let extra = '';
    if (hard) {
      const p = best[k + '/puntos'] || 0; extra = '. ' + game.points + ' puntos';
      if (game.points > p) { best[k + '/puntos'] = game.points; store.set('best', best); extra += p ? ', tu mejor marca' : ''; }
      else if (p) extra += ' (tu mejor marca: ' + p + ')';
    }
    tip(''); release();
    panel('Nivel superado', clock(game.time) + (rec ? ', nuevo récord' : '. Tu récord es ' + clock(old)) + extra, index === set.length - 1 ? 'd-menu' : 'd-next');
  }
  function handle(e) {
    if (kid && e !== 'win') {
      const b = game.bike, n = game.taken.filter(t => t).length;
      if (e === 'apple') { audio.beep([[523, 587, 659, 698, 784, 880, 988, 1047][(n - 1) % 8], [659, 698, 784, 880, 988, 1047, 1175, 1319][(n - 1) % 8]], 0.1); apples(); painter.spray(b.x, b.y + 0.8, 3, 2, 12, PARTY); }
      if (e === 'hop') { audio.beep([330, 494], 0.06); painter.spray(b.x, b.y - 0.8, 0, 1, 8, PARTY); tip(''); }
      if (e === 'spin') { audio.beep([587, 740, 880, 1175], 0.07); painter.spray(b.x, b.y, b.vx, 2, 20, PARTY); }
      if (e === 'oops') { audio.beep([440, 349, 440], 0.09); painter.spray(b.x, b.y, 0, 2, 14, PARTY); }
      return;
    }
    if (e.name) { if (hard) { tip(e.name + ' +' + e.points); tipUntil = game.time + 2; audio.beep([784, 988, 1175], 0.06); } return; }
    if (e === 'apple') { audio.beep([660, 990]); apples(); painter.spray(game.bike.x, game.bike.y + 0.5, 0, 2, 10, ['#d92b1c', '#ff7a5c', '#5fb32f']); }
    if (e === 'open') tip('Ya puedes ir a la flor');
    if (e === 'flag') { audio.beep([440, 554]); tip('Si te caes, vuelves a esta bandera'); }
    if (e === 'win') { audio.beep([523, 659, 784, 1047], 0.11); finish(); }
    if (e === 'dead') {
      audio.thud(1); game.rag = Painter.ragdoll(game.bike); game.deadAt = performance.now();
      tip(coarse ? 'Toca Girar para volver a intentarlo' : 'Espacio para volver a intentarlo');
    }
  }

  // ---- Controles: todo el juego se maneja con las flechas y Espacio (Makey Makey) ----
  const map = { ArrowUp: 'gas', KeyW: 'gas', ArrowDown: 'brake', KeyS: 'brake', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right' };
  function release() { for (const k in keys) keys[k] = false; holding = false; }
  function action() {              // pulsación de Espacio
    const now = performance.now(); holding = true; holdT = now; turnedByHold = false;
    if (game.state === 'dead') { if (now - game.deadAt > 400) retry(); return; }
    if (now - turnAt < 180) return; // un contacto casero que tiembla no cuenta dos veces
    turnAt = now; turnedByHold = true; game.bike.turn();
  }
  function actionUp() { holding = false; }
  // Mueve la selección al botón más cercano en esa dirección
  function navigate(box, dir) {
    const all = [...box.querySelectorAll('button')].filter(b => !b.hidden), cur = document.activeElement;
    if (!all.includes(cur)) return all[0].focus();
    const mid = b => { const r = b.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };
    const [x, y] = mid(cur), side = dir === 'left' || dir === 'right', sgn = dir === 'left' || dir === 'gas' ? -1 : 1;
    let pick = null, score = Infinity;
    for (const b of all) {
      const [u, v] = mid(b), along = (side ? u - x : v - y) * sgn, off = Math.abs(side ? v - y : u - x);
      if (along > 4 && !(side && off > 20) && along + off * (side ? 1 : 0.3) < score) { score = along + off * (side ? 1 : 0.3); pick = b; }
    }
    if (!pick && side) pick = all[all.indexOf(cur) + sgn];
    if (pick) { pick.focus(); pick.scrollIntoView({ block: 'nearest' }); }
  }
  addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.code === 'KeyM' && !e.repeat) return toggleSound();
    if (e.code === 'KeyV' && !e.repeat && !playing) return toggleMode();
    const go = e.code === 'Space' || e.code === 'Enter', box = !playing ? $('menu') : $('done').hidden ? null : $('done');
    if (map[e.code] || go) e.preventDefault();
    if (kid && playing && game.state === 'win' && (go || map[e.code])) { if (!e.repeat) jump(); return; }
    if (box) {
      if (e.repeat) return;
      if (map[e.code]) navigate(box, map[e.code]);
      else if (go && performance.now() - panelAt > 500) box.contains(document.activeElement) && document.activeElement.tagName === 'BUTTON' ? document.activeElement.click() : navigate(box, 'right');
      else if (e.code === 'Escape' && paused) resume();
      return;
    }
    if (kid && (map[e.code] || go)) { if (e.repeat) return; if (e.code === 'Space') { holding = true; holdT = performance.now(); turnedByHold = false; } return jump(); }
    if (map[e.code]) { keys[map[e.code]] = true; return; }
    if (e.repeat) return;
    if (e.code === 'Space') action();
    if (e.code === 'Enter' || e.code === 'KeyR') retry();
    if (e.code === 'Escape' || e.code === 'KeyP') pause();
  });
  addEventListener('keyup', e => {
    if (map[e.code]) keys[map[e.code]] = false;
    if (e.code === 'Space') { e.preventDefault(); actionUp(); }
  });
  addEventListener('blur', release);
  // El contacto CLICK del Makey Makey (o el ratón) también sirve para reintentar
  $('view').addEventListener('pointerdown', () => { if (kid && playing) return jump(); if (playing && !paused && game.state === 'dead' && performance.now() - game.deadAt > 400) retry(); });
  for (const b of document.querySelectorAll('#pads button')) {
    const k = b.dataset.k;
    b.addEventListener('pointerdown', e => { e.preventDefault(); if (!$('done').hidden) return; b.setPointerCapture(e.pointerId); k === 'turn' ? action() : keys[k] = true; });
    for (const ev of ['pointerup', 'pointercancel']) b.addEventListener(ev, () => { k === 'turn' ? actionUp() : keys[k] = false; });
    b.addEventListener('contextmenu', e => e.preventDefault());
  }
  $('b-menu').onclick = pause; $('d-menu').onclick = menu; $('d-go').onclick = resume;
  $('b-again').onclick = () => { $('b-again').blur(); retry(); };
  $('d-again').onclick = () => play(index);
  $('d-next').onclick = () => play((index + 1) % set.length);
  $('o-mode').onclick = toggleMode; $('o-hard').onclick = toggleHard; $('o-sound').onclick = toggleSound;
  addEventListener('resize', () => painter.resize());

  // ---- Bucle: física a 1000 pasos por segundo, dibujo al ritmo de la pantalla ----
  function advance(dt) {
    if (holding && playing && !paused && game.state !== 'win' && performance.now() - holdT > (kid ? 4000 : 1000)) {
      if (turnedByHold && game.state === 'play') game.bike.turn(); // era para pausar, no para girar
      pause();
    }
    let b = game.bike;
    if (playing && !paused && game.state !== 'win') {
      acc += dt;
      const input = { gas: keys.gas, brake: keys.brake, lean: (keys.right ? 1 : 0) - (keys.left ? 1 : 0), classic, jump: wantJump };
      while (acc >= DT && game.state !== 'win') {
        acc -= DT; game.step(input); input.jump = wantJump = false;
        if (game.rag && ++ragAcc >= 4) { ragAcc = 0; game.rag.step(game.terrain); }
        while (game.events.length) handle(game.events.shift());
      }
      b = game.bike;               // en Peques la moto se repone sola tras un tropiezo
      const w = b.wheels[b.dir > 0 ? 0 : 1], slip = Math.abs(w.vx * Math.sign(b.dir) + w.w * TUNE.wheelR * b.dir);
      if (w.ground && b.gas && slip > 1.5) painter.spray(w.x, w.y - 0.35, -b.dir * 3, 1.5, 1, ['#8a5a32', '#5d3a1e', '#58a532']);
      for (const q of b.wheels) if (q.hit > 4.5) { audio.thud(Math.min(1, q.hit / 16)); painter.spray(q.x, q.y - 0.35, 0, 1, 5, ['#8a5a32', '#b08a5c']); q.hit = 0; }
      if (game.time > 6 && $('tip').textContent === game.level.hint) tip('');
      if (tipUntil && game.time > tipUntil && game.state === 'play') { tipUntil = 0; tip(''); }
      const f = game.level.flower;
      if (!kid && game.left && game.state === 'play' && Math.hypot(b.x - f[0], b.y - f[1]) < 2.5 && game.time > 3) tip('Te faltan manzanas');
      audio.engine(game.state === 'play', Math.min(70, Math.abs(w.w)), keys.gas && !kid);
    } else audio.engine(false, 0, false);

    const f = game.rag ? game.rag.p[2] : b, look = playing && !game.rag ? Math.max(-3, Math.min(3, b.vx * 0.22)) : 0;
    painter.cx += (f.x + look - painter.cx) * Math.min(1, dt * 5);
    painter.cy += (f.y + 0.6 - painter.cy) * Math.min(1, dt * 7);
    painter.frame(game, dt, playing ? 0.06 : $('sheet').offsetTop * 0.61 / innerHeight - 0.5);
    if (playing) {
      $('clock').textContent = clock(game.time); $('points').textContent = hard ? game.points + ' p' : '';
      const dot = Painter.mini($('map'), game.level, '#24130c', '#7f9bb0');
      game.level.apples.forEach((a, i) => { if (!game.taken[i]) dot(a, '#c81f12', 4); });
      dot(game.level.flower, '#ffc0dc', 5); dot([b.x, b.y], '#24130c', 8); dot([b.x, b.y], '#f7c531', 6);
    }
  }
  function frame(now) {
    const dt = Math.min(0.05, Math.max(0, (now - last) / 1000)); last = now;
    advance(dt); requestAnimationFrame(frame);
  }
  function boot(saved) {
    if (saved && ('mode' in saved || 'hard' in saved)) setMode(saved.mode ?? (saved.hard ? 'dificil' : 'facil'));
    renderMenu(); load(Math.min(set.length - 1, saved?.index ?? store.get(lastKey(), 0)));
    if (saved?.playing) play(index); else $('lv-' + set[index].id).focus();
    requestAnimationFrame(t => { last = t; frame(t); });
  }
  const hot = window.claude?.hot;
  hot?.snapshot?.(() => ({ index, playing, mode }));
  hot?.ready ? hot.ready(boot) : boot(hot?.data);

  // Para pruebas desde la consola
  window.DEBUG = { get game() { return game; }, painter, advance, play, keys };
}
