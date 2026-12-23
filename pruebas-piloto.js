'use strict';
/* Pilotos automáticos. Cada prueba corre en su propio hilo (ver pruebas.html). */
importScripts('physics.js', 'levels.js');
const ACTIONS = [];
for (const pedal of ['gas', 'brake', '']) for (const lean of [0, -1, 1]) ACTIONS.push({ gas: pedal === 'gas', brake: pedal === 'brake', lean });
const TICKS = 125;
function score(g) {
  const L = g.level, path = L.apples.filter((_, i) => !g.taken[i]).concat([L.flower]);
  let d = 0, x = g.bike.x, y = g.bike.y;
  for (const p of path) { d += Math.hypot(p[0] - x, p[1] - y); x = p[0]; y = p[1]; }
  const up = Math.cos(g.bike.a);
  const to = path[0], s = Math.sign(to[0] - g.bike.x);
  return -d - 60 * g.left + up * 1.5 + 0.35 * s * g.bike.vx + (g.bike.dir === s ? 0.5 : 0);
}
// Búsqueda en haz: conserva los mejores estados distintos y los va ramificando
async function solve(level, classic = false, width = 70, maxT = 60) {
  let beam = [{ g: new Game(level), path: null }];
  for (let t = 0; t * TICKS * DT < maxT; t++) {
    const next = new Map();
    for (const n of beam) for (let k = 0; k < ACTIONS.length + 1; k++) {
      const g = n.g.clone(), act = k < ACTIONS.length ? { ...ACTIONS[k], classic } : { ...Game.idle, classic, turn: true };
      if (act.turn) g.bike.turn();
      for (let i = 0; i < TICKS && g.state === 'play'; i++) g.step(act);
      if (g.state === 'dead') continue;
      const node = { g, path: [n.path, k], s: score(g) };
      if (g.state === 'win') {
        const p = []; for (let q = node.path; q; q = q[0]) p.push(q[1]);
        return { ok: true, time: +g.time.toFixed(2), path: p.reverse() };
      }
      const b = g.bike, key = [Math.round(b.x), Math.round(b.y), Math.round(b.a * 1.5), Math.round(b.vx / 2), Math.round(b.vy / 3), b.dir, g.left].join();
      if (!next.has(key) || next.get(key).s < node.s) next.set(key, node);
    }
    beam = [...next.values()].sort((a, b) => b.s - a.s).slice(0, width);
    if (!beam.length) return { ok: false, why: 'sin salida en ' + t };
    if (t % 4 === 0) await new Promise(r => setTimeout(r));
  }
  const b = beam[0].g; return { ok: false, why: `mejor: x=${b.bike.x.toFixed(1)} y=${b.bike.y.toFixed(1)} faltan=${b.left}` };
}
// Piloto torpe: reacciona cada 0,25 s, no planifica y se equivoca a menudo.
// Si se cae, reaparece en la bandera. Sirve para estimar la dificultad, no sustituye a una persona.
function clumsy(level, seed, classic = false, maxT = 180) {
  let s = seed * 7919 + 1; const rnd = () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296;
  const g = new Game(level); let act = { ...Game.idle }, back = 0, stuck = 0;
  const cap = 7 + rnd() * 5;
  while (g.time < maxT && g.state !== 'win') {
    if (g.state === 'dead') { g.respawn(); back = 0; }
    const b = g.bike, i = g.taken.findIndex(t => !t), to = i < 0 ? level.flower : level.apples[i];
    const want = (to[0] > b.x ? 1 : -1) * (back > 0 ? -1 : 1);
    back -= 0.25; stuck = Math.abs(b.vx) < 0.8 ? stuck + 0.25 : 0;
    if (stuck > 2.5) { back = 2; stuck = 0; }                 // atascado: retrocede y coge carrerilla
    if (b.dir !== want && b.wheels.some(w => w.ground)) b.turn();
    const v = b.vx * b.dir, a = Math.atan2(Math.sin(b.a), Math.cos(b.a)), pred = a + b.w * 0.2;
    act = { gas: v < cap, brake: v < -1 || v > cap + 4, lean: pred > 0.45 ? 1 : pred < -0.45 ? -1 : 0 };
    if (rnd() < 0.15) act = { gas: rnd() < 0.6, brake: rnd() < 0.2, lean: (rnd() * 3 | 0) - 1 };
    act.classic = classic;
    for (let k = 0; k < 250 && g.state === 'play'; k++) g.step(act);
  }
  return { ok: g.state === 'win', deaths: g.deaths, time: g.time, left: g.left };
}
// Comprobaciones básicas de la física
function basics() {
  const flat = LEVELS[0], g = new Game(flat);
  for (let i = 0; i < 2000; i++) g.step(Game.idle);
  const rest = { x: g.bike.x, y: g.bike.y, v: Math.hypot(g.bike.vx, g.bike.vy), a: g.bike.a };
  let wheelie = 0; for (let i = 0; i < 900; i++) { g.step({ gas: true, lean: 0 }); wheelie = Math.max(wheelie, g.bike.a); }
  const v = g.bike.vx;
  const long = { ...flat, terrain: new Terrain([[[-5, 30], [-5, 0], [900, 0], [900, 30]]]), apples: [], flower: [890, 1], spikes: [] };
  const h = new Game(long); const s = []; for (let i = 0; i < 9000; i++) { h.step({ gas: true, lean: 0 }); if (i % 1000 === 999) s.push(+h.bike.vx.toFixed(1)); }
  const vb = h.bike.vx; let t = 0; while (h.bike.vx > 0.3 && t < 9 && h.state === 'play') { h.step({ brake: true, lean: 0 }); t += DT; }
  const w = new Game(long); let ang = 0; for (let i = 0; i < 1500; i++) { w.step({ gas: true, lean: -1 }); ang = Math.max(ang, w.bike.a); }
  return { rest, launchV: v, wheelieRad: wheelie, speeds: s, stateGas: h.state, brakeFrom: vb, brakeTime: t, leanBackMax: ang, leanBackState: w.state };
}
// Salta en la primera rampa del nivel Rampas inclinándose y cuenta los mortales que acaban de pie
function flips(classic) {
  const seen = {};
  for (const lean of [-1, 1]) for (let cap = 11; cap <= 20; cap++) for (let stop = 0; stop < 60; stop++) {
    const g = new Game(HARD.find(l => l.id === 'rampas')); let t = 0;
    while (g.state === 'play' && g.time < 7 && t < 2.6) {
      const b = g.bike, flying = b.x > 32.4; if (flying) t += 0.01;
      for (let k = 0; k < 10; k++) g.step({ gas: !flying && b.vx < cap, brake: false, lean: flying && t < stop * 0.03 ? lean : 0, classic });
    }
    if (g.state === 'play') for (const e of g.events) if (/ortal/.test(e.name)) seen[e.name] = (seen[e.name] || 0) + 1;
  }
  return seen;
}
// Peques: sin tocar nada, al azar y aporreando el botón. Siempre debe llegar a la flor.
function kids(l) {
  const out = []; let ok = true;
  for (const [name, p] of [['sin tocar', 0], ['al azar', 0.15], ['aporreando', 1]]) {
    const runs = []; 
    for (let s = 1; s <= (p === 0.15 ? 40 : 1); s++) {
      let r = s * 7919; const rnd = () => (r = (r * 1664525 + 1013904223) >>> 0) / 4294967296, g = new KidGame(l);
      for (let i = 0; g.state === 'play' && g.time < 90; i++) g.step({ jump: i % 120 === 0 && rnd() < p });
      ok &&= g.state === 'win'; runs.push(g);
    }
    const m = f => (runs.reduce((t, g) => t + f(g), 0) / runs.length).toFixed(1);
    out.push(`${name}: llega ${runs.filter(g => g.state === 'win').length}/${runs.length}, ${m(g => g.time)} s, manzanas ${m(g => l.apples.length - g.left)}/${l.apples.length}, tropiezos ${m(g => g.oopses)}`);
  }
  return { ok, text: out.join(' | ') };
}
onmessage = async ({ data: { kind, hard, level, classic } }) => {
  const l = (hard ? HARD : LEVELS)[level];
  if (kind === 'basics') return postMessage(basics());
  if (kind === 'kids') return postMessage(kids(KIDS[level]));
  if (kind === 'flips') { const f = flips(classic); return postMessage({ ok: Object.keys(f).length > 0, text: JSON.stringify(f) }); }
  if (kind === 'solve') { let r = await solve(l, classic); if (!r.ok) r = await solve(l, classic, 250); return postMessage({ ok: r.ok, text: r.ok ? r.time + ' s' : r.why }); }
  const n = hard ? 10 : 30, r = []; for (let i = 1; i <= n; i++) r.push(clumsy(l, i, classic, hard ? 90 : 180));
  const avg = k => (r.reduce((t, x) => t + x[k], 0) / r.length).toFixed(1), won = r.filter(x => x.ok).length;
  postMessage({ ok: hard || won === n, text: `termina ${won}/${n}, caídas ${avg('deaths')}, tiempo ${avg('time')} s` });
};
