'use strict';
/* Todo el dibujo. Se pinta a baja resolución y el navegador lo amplía sin suavizar. */
const PPM = 34;                    // píxeles del juego por metro
const TAU = Math.PI * 2;

function rng(seed) { return () => { seed = seed * 1664525 + 1013904223 >>> 0; return seed / 4294967296; }; }
function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }

// ---- Texturas (generadas por código, se repiten sin costura) ----
const Tex = {
  brick() {
    const c = canvas(96, 96), g = c.getContext('2d'), r = rng(7);
    g.fillStyle = '#4a2a20'; g.fillRect(0, 0, 96, 96);
    const tones = ['#9c4a30', '#a85537', '#8f4029', '#b0603f'];
    for (let y = 0; y < 8; y++) for (let x = 0; x < 4; x++) {
      const px = x * 24 + (y % 2) * 12, t = tones[r() * 4 | 0];
      for (const o of [0, -96]) {
        g.fillStyle = t; g.fillRect(px + o + 1, y * 12 + 1, 22, 10);
        g.fillStyle = '#c67a55'; g.fillRect(px + o + 1, y * 12 + 1, 22, 1);
        g.fillStyle = '#6e3222'; g.fillRect(px + o + 1, y * 12 + 10, 22, 1);
      }
    }
    Tex.grain(g, r, 700, ['#00000022', '#ffffff18']);
    return c;
  },
  earth() {
    const c = canvas(96, 96), g = c.getContext('2d'), r = rng(21);
    g.fillStyle = '#7a4c28'; g.fillRect(0, 0, 96, 96);
    Tex.grain(g, r, 1500, ['#68401f', '#8a5a32', '#6f4523']);
    for (let i = 0; i < 16; i++) {
      const x = r() * 96 | 0, y = r() * 96 | 0, w = 5 + r() * 9 | 0, h = 4 + r() * 5 | 0;
      for (const ox of [0, -96]) for (const oy of [0, -96]) {
        g.fillStyle = '#4e2f18'; g.fillRect(x + ox, y + oy + 1, w, h); g.fillRect(x + ox + 1, y + oy, w - 2, h + 2);
        g.fillStyle = '#a5835c'; g.fillRect(x + ox + 1, y + oy + 1, w - 2, h - 1);
        g.fillStyle = '#c4a67c'; g.fillRect(x + ox + 1, y + oy + 1, w - 3, 1);
      }
    }
    return c;
  },
  stone() {
    const c = canvas(96, 96), g = c.getContext('2d'), r = rng(5), pts = [];
    for (let i = 0; i < 26; i++) pts.push([r() * 96, r() * 96, 96 + r() * 34 | 0]);
    for (let y = 0; y < 96; y++) for (let x = 0; x < 96; x++) {
      let a = 1e9, b = 1e9, s = pts[0], vy = 0;
      for (const p of pts) {
        let dx = Math.abs(x - p[0]), dy = y - p[1];
        if (dx > 48) dx = 96 - dx; if (dy > 48) dy -= 96; if (dy < -48) dy += 96;
        const d = Math.hypot(dx, dy);
        if (d < a) { b = a; a = d; s = p; vy = dy; } else if (d < b) b = d;
      }
      const v = b - a < 1.8 ? 48 : s[2] + (vy < -4 ? 16 : vy > 4 ? -16 : 0) + (r() * 8 | 0);
      g.fillStyle = `rgb(${v},${v * 0.95 | 0},${v * 0.84 | 0})`; g.fillRect(x, y, 1, 1);
    }
    return c;
  },
  grain(g, r, n, cols) { while (n--) { g.fillStyle = cols[r() * cols.length | 0]; g.fillRect(r() * 96 | 0, r() * 96 | 0, 1 + r() * 2 | 0, 1); } },
};
const SKIES = {
  day: { bands: ['#4f8fd0', '#66a2da', '#7fb5e2', '#9bc8ea', '#b9dbef', '#d8ebee'], far: '#8fb7c9', near: '#6d9c8c', cloud: '#f3f8f5' },
  dusk: { bands: ['#5b3a78', '#8a4a80', '#bd5c78', '#e27c62', '#f3a45c', '#f9cd7a'], far: '#a0567a', near: '#6f3a62', cloud: '#f6b98a' },
  night: { bands: ['#0d1a33', '#12233f', '#182d4c', '#1f3959', '#284766', '#335773'], far: '#1d3450', near: '#15273d', cloud: '#2b4763' },
};

class Painter {
  constructor(cv) {
    this.cv = cv; this.g = cv.getContext('2d', { alpha: false });
    this.tex = {}; this.cx = 0; this.cy = 0; this.flip = 1; this.t = 0; this.bits = [];
    this.resize();
  }
  resize() {
    const dpr = window.devicePixelRatio || 1, w = window.innerWidth || 800, h = window.innerHeight || 600;
    const k = Math.max(1, Math.round(Math.min(h / 432, w / 400) * dpr)); // píxeles reales por píxel del juego
    this.cv.width = this.W = Math.ceil(w * dpr / k); this.cv.height = this.H = Math.ceil(h * dpr / k);
    this.cv.style.width = this.W * k / dpr + 'px'; this.cv.style.height = this.H * k / dpr + 'px';
    this.skies = {};
  }
  sky(name) {                      // cielo en franjas con tramado entre colores
    if (this.skies[name]) return this.skies[name];
    const c = canvas(this.W, this.H), g = c.getContext('2d'), S = SKIES[name], n = S.bands.length, bh = this.H / n;
    S.bands.forEach((col, i) => {
      g.fillStyle = col; g.fillRect(0, Math.floor(i * bh), this.W, Math.ceil(bh) + 1);
      if (i) for (let row = 0; row < 6; row++) for (let x = (row % 2) * (row < 3 ? 2 : 1); x < this.W; x += row < 3 ? 2 : 4) g.fillRect(x, Math.floor(i * bh) - 1 - row * 2, 1, 1);
    });
    if (name === 'night') { const r = rng(3); g.fillStyle = '#dfe9f2'; for (let i = 0; i < 90; i++) g.fillRect(r() * this.W | 0, r() * this.H * 0.7 | 0, 1, 1); }
    return this.skies[name] = c;
  }
  prepare(level) {                 // caminos y hierba, una sola vez por nivel
    if (level.art) return level.art;
    const path = new Path2D(), grass = new Path2D(), tufts = [], r = rng(11);
    for (const p of level.polys) { p.forEach((q, i) => i ? path.lineTo(q[0], q[1]) : path.moveTo(q[0], q[1])); path.closePath(); }
    for (const s of level.terrain.segs) {
      const len = Math.sqrt(s.l2), k = s.dx < 0 ? -1 : 1, nx = -s.dy / len * k, ny = s.dx / len * k;
      if (ny < 0.55 || !level.terrain.isSky(s.ax + s.dx / 2 + nx * 0.05, s.ay + s.dy / 2 + ny * 0.05)) continue;
      grass.moveTo(s.ax, s.ay); grass.lineTo(s.ax + s.dx, s.ay + s.dy);
      for (let d = r() * 0.12; d < len; d += 0.08 + r() * 0.12) tufts.push([s.ax + s.dx * d / len, s.ay + s.dy * d / len, 2 + r() * 4 | 0, r() * 3 | 0, 3 + r() * 6 | 0]);
    }
    return level.art = { path, grass, tufts };
  }
  X(x) { return Math.round(x * PPM + this.ox); }
  Y(y) { return Math.round(this.oy - y * PPM); }
  metres() { this.g.setTransform(PPM, 0, 0, -PPM, this.ox, this.oy); }
  pixels() { this.g.setTransform(1, 0, 0, 1, 0, 0); }

  frame(game, dt, shiftY) {
    const g = this.g, L = game.level, b = game.bike, art = this.prepare(L), { W, H } = this;
    this.t += dt;
    this.flip += (b.dir - this.flip) * Math.min(1, dt * 16);
    this.ox = Math.round(W / 2 - this.cx * PPM); this.oy = Math.round(H / 2 + shiftY * H + this.cy * PPM);

    // Suelo: textura a pantalla completa; el cielo se recorta encima
    this.pixels();
    if (!this.tex[L.ground]) this.tex[L.ground] = g.createPattern(Tex[L.ground](), 'repeat');
    const tx = ((this.ox % 96) + 96) % 96, ty = ((this.oy % 96) + 96) % 96;
    g.translate(tx, ty); g.fillStyle = this.tex[L.ground]; g.fillRect(-tx, -ty, W, H);
    this.metres(); g.lineJoin = 'round'; g.lineCap = 'round';
    g.strokeStyle = 'rgba(20,8,4,.28)'; g.lineWidth = 0.9; g.stroke(art.path); g.lineWidth = 0.4; g.stroke(art.path);
    g.save(); g.clip(art.path, 'evenodd'); this.pixels(); this.backdrop(L.sky2, L.kid); g.restore();
    this.metres(); g.strokeStyle = '#1d0f0a'; g.lineWidth = 2.5 / PPM; g.stroke(art.path);
    g.strokeStyle = '#2f6b1c'; g.lineWidth = 7 / PPM; g.stroke(art.grass);
    g.strokeStyle = '#58a532'; g.lineWidth = 4 / PPM; g.stroke(art.grass);
    this.pixels();
    const greens = ['#6cbb3c', '#4a922a', '#87cf50'];
    for (const [x, y, up, c, down] of art.tufts) {
      const px = this.X(x); if (px < 0 || px > W) continue;
      const py = this.Y(y); g.fillStyle = greens[c]; g.fillRect(px, py - up, 1, up);
      g.fillStyle = '#2f6b1c'; g.fillRect(px, py + 2, 2, down);
    }

    L.flags.forEach((f, i) => this.flag(f, game.flagsUp[i]));
    for (const k of L.spikes) this.spike(k);
    this.flower(L.flower, game.open);
    L.apples.forEach((a, i) => { if (!game.taken[i]) this.apple(a, i); });

    for (const q of this.bits) { q.life -= dt; q.vy -= 9 * dt; q.x += q.vx * dt; q.y += q.vy * dt; }
    this.bits = this.bits.filter(q => q.life > 0);
    this.metres(); this.bike(game);
    this.pixels();
    for (const q of this.bits) { g.fillStyle = q.c; g.fillRect(this.X(q.x), this.Y(q.y), q.s, q.s); }
  }
  spray(x, y, vx, vy, n, cols) {
    if (this.bits.length < 220) while (n--) this.bits.push({ x, y, vx: vx + (Math.random() - 0.5) * 3, vy: vy + Math.random() * 3, life: 0.3 + Math.random() * 0.5, s: 1 + (Math.random() * 3 | 0), c: cols[Math.random() * cols.length | 0] });
  }
  backdrop(name, kid) {
    const g = this.g, S = SKIES[name], { W, H } = this;
    g.drawImage(this.sky(name), 0, 0);
    if (kid) ['#e8452f', '#f59331', '#fbdc4b', '#6cbb3c', '#3f86d8', '#8a55c0'].forEach((c, i) => {
      g.strokeStyle = c; g.lineWidth = 7; g.beginPath(); g.arc(W * 0.62 - this.cx, H * 0.8, Math.min(W, H) * 0.55 - i * 7, Math.PI, TAU); g.stroke();
    });
    g.fillStyle = S.cloud;
    for (let i = 0; i < 6; i++) {
      const span = W + 160, x = ((i * 197 - this.cx * 3 - this.t * 2) % span + span) % span - 80 | 0, y = H * (0.1 + (i * 37 % 30) / 100) | 0;
      g.fillRect(x, y, 46, 6); g.fillRect(x + 8, y - 5, 26, 5); g.fillRect(x + 14, y - 9, 12, 4); g.fillRect(x - 8, y + 3, 64, 4);
    }
    for (const [col, f, base, amp, w] of [[S.far, 5, 0.6, 34, 0.011], [S.near, 10, 0.74, 24, 0.019]]) {
      g.fillStyle = col;
      for (let x = 0; x < W; x += 2) {
        const u = (x + this.cx * f) * w, y = H * base + this.cy * f * 0.4 - (Math.sin(u) + Math.sin(u * 2.3 + 1) * 0.45) * amp | 0;
        g.fillRect(x, y, 2, Math.max(0, H - y));
      }
    }
  }
  dot(x, y, r, c) { const g = this.g; g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); }
  apple([x, y], i) {
    const g = this.g, px = this.X(x), py = this.Y(y) + Math.round(Math.sin(this.t * 4 + i) * 2);
    this.dot(px - 3, py, 9, '#3d0a06'); this.dot(px + 3, py, 9, '#3d0a06');
    this.dot(px - 3, py, 8, '#c81f12'); this.dot(px + 3, py, 8, '#c81f12'); this.dot(px - 3, py - 1, 6, '#ee4127');
    g.fillStyle = '#ffc2a8'; g.fillRect(px - 7, py - 5, 3, 3);
    g.fillStyle = '#4a2a12'; g.fillRect(px, py - 13, 2, 7);
    g.fillStyle = '#5fb32f'; g.fillRect(px + 2, py - 13, 6, 3); g.fillRect(px + 3, py - 14, 4, 1);
  }
  flag([x, y], up) {
    const g = this.g, px = this.X(x), py = this.Y(y), top = py - (up ? 96 : 50), w = up ? Math.round(Math.sin(this.t * 6) * 2) : 0;
    g.fillStyle = '#1a1010'; g.fillRect(px - 2, py - 100, 5, 100); g.fillStyle = '#e6e0d0'; g.fillRect(px - 1, py - 99, 3, 99);
    for (const [e, c] of [[1, '#1a1010'], [0, up ? '#f7c531' : '#8b9299']]) {
      g.fillStyle = c; g.beginPath(); g.moveTo(px + 3, top - e); g.lineTo(px + 28 + e, top + 9 + w); g.lineTo(px + 3, top + 18 + e); g.fill();
    }
  }
  flower([x, y], open) {
    const g = this.g, px = this.X(x), py = this.Y(y), a = open ? this.t * 1.6 : 0;
    g.fillStyle = '#2f6b1c'; g.fillRect(px - 1, py, 3, 0.7 * PPM | 0);
    g.fillStyle = '#58a532'; g.fillRect(px + 2, py + 13, 6, 3); g.fillRect(px - 7, py + 16, 6, 3);
    for (const [r, c] of [[6.5, '#5a1838'], [5.5, open ? '#ff8fc0' : '#b58a9a']])
      for (let i = 0; i < 6; i++) this.dot(px + Math.cos(a + i * TAU / 6) * 9, py + Math.sin(a + i * TAU / 6) * 9, r, c);
    this.dot(px, py, 6, '#8a5a08'); this.dot(px, py, 5, open ? '#ffd93b' : '#b9a263');
  }
  spike([x, y]) {
    const g = this.g, px = this.X(x), py = this.Y(y);
    for (const [R, c] of [[14, '#120d14'], [12, '#7d8088']]) {
      g.fillStyle = c; g.beginPath();
      for (let i = 0; i < 20; i++) { const a = i * TAU / 20 + this.t * 1.5, r = i % 2 ? R * 0.58 : R; g.lineTo(px + Math.cos(a) * r, py + Math.sin(a) * r); }
      g.fill();
    }
    this.dot(px, py, 6, '#3a3c44'); this.dot(px, py, 3, '#e0301e'); g.fillStyle = '#c9ccd2'; g.fillRect(px - 5, py - 5, 2, 2);
  }

  // ---- Moto y piloto. Coordenadas del chasis mirando a la derecha ----
  static joints(b) {
    const c = Math.cos(b.a), s = Math.sin(b.a), d = b.dir;
    const loc = (x, y) => { x -= b.x; y -= b.y; return { x: (x * c + y * s) * d, y: -x * s + y * c }; };
    const rear = loc(b.wheels[d > 0 ? 0 : 1].x, b.wheels[d > 0 ? 0 : 1].y), front = loc(b.wheels[d > 0 ? 1 : 0].x, b.wheels[d > 0 ? 1 : 0].y);
    const head = loc(b.head.x, b.head.y), sag = { x: (b.rx * c + b.ry * s) * d * 0.5, y: (-b.rx * s + b.ry * c) * 0.5 };
    const neck = { x: head.x - 0.09, y: head.y - 0.26 };
    const hip = { x: -0.36 + Math.min(0, b.lean) * 0.3 + Math.max(0, b.lean) * 0.12 + sag.x, y: 0.36 + 0.08 * Math.abs(b.lean) + sag.y };
    const hand = { x: 0.42, y: 0.46 }, foot = { x: 0.0, y: -0.4 };
    return { rear, front, head, neck, hip, hand, foot, elbow: Painter.bend(neck, hand, 0.36, 0.34, -1), knee: Painter.bend(hip, foot, 0.48, 0.48, 1) };
  }
  static bend(a, b, l1, l2, side) { // articulación de dos huesos
    const dx = b.x - a.x, dy = b.y - a.y, d = Math.max(0.05, Math.min(Math.hypot(dx, dy), l1 + l2 - 0.001));
    const m = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - m * m)) * side;
    return { x: a.x + dx / d * m - dy / d * h, y: a.y + dy / d * m + dx / d * h };
  }
  static ragdoll(b) {
    const j = Painter.joints(b), names = ['head', 'neck', 'hip', 'elbow', 'hand', 'knee', 'foot'], r = [0.24, 0.11, 0.13, 0.08, 0.08, 0.09, 0.09];
    const pts = names.map((n, i) => ({ ...b.world(j[n].x * b.dir, j[n].y), r: r[i] }));
    return new Ragdoll(pts, [[0, 1], [1, 2], [0, 2], [1, 3], [3, 4], [2, 5], [5, 6]], q => ({ x: b.vx - b.w * (q.y - b.y), y: b.vy + b.w * (q.x - b.x) }));
  }
  limb(pts, w, c, edge = '#1a1010') {
    const g = this.g, line = (lw, col) => { g.lineWidth = lw; g.strokeStyle = col; g.beginPath(); pts.forEach(p => g.lineTo(p.x, p.y)); g.stroke(); };
    if (edge) line(w + 0.07, edge); line(w, c);
  }
  shape(pts, c) { const g = this.g; g.beginPath(); pts.forEach(p => g.lineTo(p[0], p[1])); g.closePath(); g.lineWidth = 0.07; g.strokeStyle = '#1a1010'; g.stroke(); g.fillStyle = c; g.fill(); }
  wheel(w) {
    const g = this.g; g.save(); g.translate(w.x, w.y); g.rotate(w.a);
    this.dot(0, 0, 0.42, '#17141a'); this.dot(0, 0, 0.3, '#c9ced4'); this.dot(0, 0, 0.25, '#5d6b78');
    g.lineWidth = 0.035; g.strokeStyle = '#e6eaee'; g.beginPath();
    for (let i = 0; i < 4; i++) { const a = i * Math.PI / 4; g.moveTo(Math.cos(a) * 0.26, Math.sin(a) * 0.26); g.lineTo(-Math.cos(a) * 0.26, -Math.sin(a) * 0.26); }
    g.stroke();
    g.lineWidth = 0.06; g.strokeStyle = '#4a464e'; g.beginPath();
    for (let i = 0; i < 12; i++) { const a = i * TAU / 12; g.moveTo(Math.cos(a) * 0.36, Math.sin(a) * 0.36); g.lineTo(Math.cos(a) * 0.42, Math.sin(a) * 0.42); }
    g.stroke(); this.dot(0, 0, 0.08, '#17141a'); g.restore();
  }
  bike(game) {
    const g = this.g, b = game.bike, j = Painter.joints(b), { rear, front } = j;
    g.save();
    if (game.spinAngle) { g.translate(b.x, b.y); g.rotate(game.spinAngle); g.translate(-b.x, -b.y); }
    b.wheels.forEach(w => this.wheel(w));
    g.save(); g.translate(b.x, b.y); g.rotate(b.a); g.scale(Math.abs(this.flip) < 0.08 ? 0.08 : this.flip, 1);
    const P = (x, y) => ({ x, y });
    // Muelle trasero, basculante y horquilla
    const mid = P((rear.x - 0.1) / 2 - 0.05, (rear.y - 0.34) / 2), top = P(-0.3, 0.12), coil = [top];
    for (let i = 1; i < 8; i++) { const t = i / 8; coil.push(P(top.x + (mid.x - top.x) * t + (i % 2 ? 0.07 : -0.07), top.y + (mid.y - top.y) * t)); }
    coil.push(mid);
    this.limb([P(-0.08, -0.34), rear], 0.09, '#aeb4bb');
    this.limb(coil, 0.05, '#f7c531');
    this.limb([P(0.5, 0.42), P(0.5 + (front.x - 0.5) * 0.55, 0.42 + (front.y - 0.42) * 0.55)], 0.07, '#d9dde1');
    this.limb([P(0.5 + (front.x - 0.5) * 0.5, 0.42 + (front.y - 0.42) * 0.5), front], 0.1, '#8b9299');
    // Motor, escape y carrocería
    this.limb([P(0.25, -0.3), P(0.05, -0.12), P(-0.4, -0.08), P(-0.85, 0.08)], 0.09, '#b9bec4');
    this.shape([[-0.16, -0.5], [0.24, -0.5], [0.34, -0.28], [0.22, -0.06], [-0.12, -0.06], [-0.22, -0.26]], '#5b626b');
    this.dot(0.03, -0.32, 0.13, '#8b9299'); this.dot(0.03, -0.32, 0.06, '#3c4249');
    g.lineWidth = 0.03; g.strokeStyle = '#2c3138'; g.beginPath(); for (const y of [-0.2, -0.14]) { g.moveTo(-0.06, y); g.lineTo(0.22, y); } g.stroke();
    this.shape([[0.58, 0.32], [0.46, 0.36], [0.12, 0.36], [-0.12, 0.2], [-0.5, 0.2], [-1.08, 0.36], [-0.72, 0.1], [-0.2, 0.0], [0.16, -0.1], [0.42, -0.24], [0.5, 0.02]], '#d92b1c');
    this.shape([[0.5, 0.26], [0.2, 0.28], [0.1, 0.12], [0.4, 0.02]], '#fbeac4');
    this.shape([[0.08, 0.36], [-0.12, 0.3], [-0.7, 0.34], [-0.74, 0.24], [-0.12, 0.18]], '#241c22');
    this.shape([[front.x - 0.42, front.y + 0.36], [front.x - 0.1, front.y + 0.54], [front.x + 0.36, front.y + 0.4], [front.x, front.y + 0.46]], '#d92b1c');
    this.limb([P(0.52, 0.32), P(0.4, 0.5)], 0.06, '#3c4249');
    if (!game.rag) this.rider(j);
    g.restore(); g.restore();
    if (game.rag) { const p = game.rag.p; this.rider({ head: p[0], neck: p[1], hip: p[2], elbow: p[3], hand: p[4], knee: p[5], foot: p[6], tilt: Math.atan2(p[0].y - p[1].y, p[0].x - p[1].x) - 1.24 }); }
  }
  rider(j) {
    const g = this.g;
    this.limb([j.hip, j.knee, j.foot], 0.17, '#2f5fa8');
    this.limb([{ x: j.knee.x * 0.35 + j.foot.x * 0.65, y: j.knee.y * 0.35 + j.foot.y * 0.65 }, j.foot, { x: j.foot.x + 0.1, y: j.foot.y - 0.02 }], 0.16, '#ece4d4');
    this.limb([j.hip, j.neck], 0.27, '#f0b429'); this.limb([{ x: j.hip.x, y: j.hip.y }, { x: j.hip.x * 0.8 + j.neck.x * 0.2, y: j.hip.y * 0.8 + j.neck.y * 0.2 }], 0.26, '#2f5fa8', null);
    g.save(); g.translate(j.head.x, j.head.y); g.rotate(j.tilt || 0);
    this.dot(0, 0, 0.27, '#1a1010'); this.dot(0, 0, 0.235, '#f4f1e8');
    this.shape([[0.02, 0.12], [0.24, 0.12], [0.25, -0.08], [0.04, -0.06]], '#2b3a4a');
    g.fillStyle = '#8fc4e0'; g.fillRect(0.08, 0.04, 0.1, 0.05);
    g.lineWidth = 0.08; g.strokeStyle = '#d92b1c'; g.beginPath(); g.arc(0, 0, 0.19, 1.3, 3.3); g.stroke();
    this.limb([{ x: 0.06, y: 0.2 }, { x: 0.34, y: 0.2 }], 0.06, '#d92b1c');
    g.restore();
    this.limb([j.neck, j.elbow, j.hand], 0.12, '#f0b429'); this.dot(j.hand.x, j.hand.y, 0.09, '#1a1010');
  }

  // ---- Mapa pequeño (HUD y menú) ----
  static mini(cv, level, bg, sky) {
    const g = cv.getContext('2d'), xs = level.polys[0].map(p => p[0]), ys = level.polys[0].map(p => p[1]);
    const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    const k = Math.min((cv.width - 6) / (x1 - x0), (cv.height - 6) / (y1 - y0));
    const ox = (cv.width - (x1 - x0) * k) / 2 - x0 * k, oy = (cv.height + (y1 - y0) * k) / 2 + y0 * k;
    g.clearRect(0, 0, cv.width, cv.height); if (bg) { g.fillStyle = bg; g.fillRect(0, 0, cv.width, cv.height); }
    g.fillStyle = sky; g.beginPath();
    for (const p of level.polys) { p.forEach((q, i) => i ? g.lineTo(q[0] * k + ox, oy - q[1] * k) : g.moveTo(q[0] * k + ox, oy - q[1] * k)); g.closePath(); }
    g.fill('evenodd');
    return (p, c, s) => { g.fillStyle = c; g.fillRect(p[0] * k + ox - s / 2, oy - p[1] * k - s / 2, s, s); };
  }
}
