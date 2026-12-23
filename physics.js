'use strict';
/* Física de la moto. Unidades: metros, segundos, kilos. El eje Y apunta hacia arriba.
 *
 * La moto son tres cuerpos: el chasis (con el piloto) y dos ruedas que giran.
 * Cada rueda cuelga del chasis con un muelle amortiguado. El motor solo aplica
 * par a la rueda trasera; el avance sale del rozamiento con el suelo.
 */

// ---- Todo lo que cambia el tacto de la moto está aquí ----
const TUNE = {
  gravity: 10,
  bodyMass: 200, bodyInertia: 62,
  wheelMass: 10, wheelInertia: 0.45, wheelR: 0.4,
  axleX: 0.85, axleY: -0.6,        // anclaje de las ruedas respecto al chasis
  springX: 20000, springY: 9500,   // rigidez a lo largo / a lo alto de la moto
  dampX: 900, dampY: 620,
  grip: 2.4,                       // rozamiento de los neumáticos
  engine: 560, maxSpin: 62,        // par motor y giro máximo (rad/s)
  engineReaction: 0.55,            // cuánto levanta la moto el par del motor
  brake: 430,                      // par de freno por rueda
  leanAccel: 15, leanMax: 5.2,     // modo suave: aceleración y tope de giro
  airDamp: 1.1,                    // modo suave: frena el giro si no te inclinas
  voltKick: 7, voltBack: 4.2, voltTime: 0.2, voltWait: 0.38, // modo clásico
  headR: 0.24,
};
const DT = 1 / 1000;

// ---- Terreno ----
class Terrain {
  constructor(polys) {
    this.polys = polys;            // polys[0]: contorno del cielo; el resto: islas sólidas
    this.segs = [];
    for (const p of polys) for (let i = 0; i < p.length; i++) {
      const a = p[i], b = p[(i + 1) % p.length];
      const dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy;
      if (l2 > 1e-9) this.segs.push({ ax: a[0], ay: a[1], dx, dy, l2 });
    }
    this.cell = 2;
    this.grid = new Map();
    const pad = 0.6;
    for (const s of this.segs) {
      const x0 = Math.floor((Math.min(s.ax, s.ax + s.dx) - pad) / 2), x1 = Math.floor((Math.max(s.ax, s.ax + s.dx) + pad) / 2);
      const y0 = Math.floor((Math.min(s.ay, s.ay + s.dy) - pad) / 2), y1 = Math.floor((Math.max(s.ay, s.ay + s.dy) + pad) / 2);
      for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) {
        const k = x * 4096 + y;
        if (!this.grid.has(k)) this.grid.set(k, []);
        this.grid.get(k).push(s);
      }
    }
  }
  near(x, y) { return this.grid.get(Math.floor(x / 2) * 4096 + Math.floor(y / 2)) || Terrain.none; }
  // Llama a fn(nx, ny, penetración) por cada segmento que toca el círculo.
  touch(x, y, r, fn) {
    for (const s of this.near(x, y)) {
      let t = ((x - s.ax) * s.dx + (y - s.ay) * s.dy) / s.l2;
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      const nx = x - s.ax - t * s.dx, ny = y - s.ay - t * s.dy, d2 = nx * nx + ny * ny;
      if (d2 < r * r && d2 > 1e-12) { const d = Math.sqrt(d2); fn(nx / d, ny / d, r - d); }
    }
  }
  hits(x, y, r) { let h = false; this.touch(x, y, r, () => { h = true; }); return h; }
  floor(x) {                       // altura del suelo más bajo en x
    let y = Infinity;
    for (const s of this.segs) if (Math.abs(s.dx) > 1e-6) { const t = (x - s.ax) / s.dx; if (t >= 0 && t <= 1) y = Math.min(y, s.ay + t * s.dy); }
    return y;
  }
  isSky(x, y) {                    // regla par-impar
    let c = false;
    for (const s of this.segs) {
      const by = s.ay + s.dy;
      if ((s.ay > y) !== (by > y) && x < s.ax + (y - s.ay) / s.dy * s.dx) c = !c;
    }
    return c;
  }
}
Terrain.none = [];

// ---- Moto ----
class Bike {
  constructor(x, y) {              // x, y: punto del suelo bajo el centro de la moto
    const T = TUNE;
    this.x = x; this.y = y + T.wheelR - T.axleY; this.a = 0;
    this.vx = 0; this.vy = 0; this.w = 0;
    this.dir = 1;
    this.wheels = [-1, 1].map(s => ({ x: x + s * T.axleX, y: y + T.wheelR, a: 0, vx: 0, vy: 0, w: 0, ground: 0, hit: 0 }));
    this.rx = 0; this.ry = 0; this.rvx = 0; this.rvy = 0; // desplazamiento elástico del piloto
    this.lean = 0;
    this.volt = 0; this.voltT = 0; this.voltWait = 0; this.prevLean = 0;
    this.gas = false; this.braking = false;
    this.head = { x: 0, y: 0 };
    this.updateHead();
  }
  clone() {
    const b = Object.assign(Object.create(Bike.prototype), this);
    b.wheels = this.wheels.map(w => ({ ...w })); b.head = { ...this.head };
    return b;
  }
  world(lx, ly) {
    const c = Math.cos(this.a), s = Math.sin(this.a);
    return { x: this.x + lx * c - ly * s, y: this.y + lx * s + ly * c };
  }
  updateHead() {
    const d = this.dir, l = this.lean;            // l > 0: cuerpo adelantado
    const p = this.world(d * (0.02 + 0.24 * l), 0.98 - 0.06 * Math.abs(l));
    this.head.x = p.x + this.rx; this.head.y = p.y + this.ry;
  }
  // Tras una caída el chasis también choca (vivo solo cuentan ruedas y cabeza)
  bump(terrain) {
    const T = TUNE;
    for (const [lx, ly] of [[0.42, 0.42], [-0.8, 0.22], [0.1, -0.38]]) {
      const p = this.world(lx * this.dir, ly);
      terrain.touch(p.x, p.y, 0.12, (nx, ny, pen) => {
        const rx = p.x - this.x, ry = p.y - this.y;
        this.x += nx * pen * 0.2; this.y += ny * pen * 0.2;
        const vx = this.vx - this.w * ry, vy = this.vy + this.w * rx, vn = vx * nx + vy * ny;
        if (vn >= 0) return;
        const push = (ax, ay, j) => { this.vx += ax * j / T.bodyMass; this.vy += ay * j / T.bodyMass; this.w += (rx * ay - ry * ax) * j / T.bodyInertia; };
        const mass = (ax, ay) => 1 / (1 / T.bodyMass + (rx * ay - ry * ax) ** 2 / T.bodyInertia);
        const jn = -vn * 1.1 * mass(nx, ny), vt = vx * ny - vy * nx;
        push(nx, ny, jn);
        push(ny, -nx, Math.max(-0.6 * jn, Math.min(0.6 * jn, -vt * mass(ny, -nx))));
      });
    }
  }
  turn() { this.dir = -this.dir; this.lean = -this.lean; }

  /* input: { gas, brake, lean: -1 izquierda | 0 | 1 derecha, classic } */
  step(terrain, input) {
    const T = TUNE, dt = DT, driver = this.dir > 0 ? 0 : 1;
    const c = Math.cos(this.a), s = Math.sin(this.a);
    const ovx = this.vx, ovy = this.vy;
    this.gas = !!input.gas; this.braking = !!input.brake;
    let fx = 0, fy = -T.gravity * T.bodyMass, tq = 0;

    for (let i = 0; i < 2; i++) {
      const w = this.wheels[i], lx = i ? T.axleX : -T.axleX, ly = T.axleY;
      const rx = w.x - this.x, ry = w.y - this.y;
      // Extensión y velocidad relativa, vistas desde el chasis
      const ex = rx * c + ry * s - lx, ey = -rx * s + ry * c - ly;
      const dvx = w.vx - (this.vx - this.w * ry), dvy = w.vy - (this.vy + this.w * rx);
      const ux = dvx * c + dvy * s, uy = -dvx * s + dvy * c;
      const Fx = -T.springX * ex - T.dampX * ux, Fy = -T.springY * ey - T.dampY * uy;
      const gx = Fx * c - Fy * s, gy = Fx * s + Fy * c;
      let wt = 0;
      if (input.brake) {
        const rel = w.w - this.w;
        wt = Math.max(-T.brake, Math.min(T.brake, -rel * T.wheelInertia / dt * 0.5));
        tq -= wt;
      } else if (input.gas && i === driver) {
        const spin = -w.w * this.dir;
        const m = T.engine * Math.max(0, Math.min(1, (T.maxSpin - spin) / 14));
        wt = -this.dir * m;
        tq += this.dir * m * T.engineReaction;
      }
      w.vx += gx / T.wheelMass * dt;
      w.vy += (gy / T.wheelMass - T.gravity) * dt;
      w.w += wt / T.wheelInertia * dt;
      fx -= gx; fy -= gy;
      tq -= rx * gy - ry * gx;
    }

    // Inclinación: izquierda gira en sentido antihorario
    const L = input.lean || 0;
    if (input.classic) {
      if (this.voltWait > 0) this.voltWait -= dt;
      if (this.volt) {
        this.voltT -= dt;
        if (this.voltT <= 0) { this.w -= this.volt * T.voltBack; this.volt = 0; }
      }
      if (L && this.voltWait <= 0 && !this.volt) {
        this.volt = -L; this.w += this.volt * T.voltKick;
        this.voltT = T.voltTime; this.voltWait = T.voltWait;
      }
    } else {
      this.volt = 0;
      if (L) { if (-L * this.w < T.leanMax) this.w -= L * T.leanAccel * dt; }
      else if (!this.wheels[0].ground && !this.wheels[1].ground) this.w -= this.w * T.airDamp * dt;
    }

    this.vx += fx / T.bodyMass * dt; this.vy += fy / T.bodyMass * dt;
    this.w += tq / T.bodyInertia * dt;
    this.x += this.vx * dt; this.y += this.vy * dt; this.a += this.w * dt;

    for (const w of this.wheels) {
      w.x += w.vx * dt; w.y += w.vy * dt; w.a += w.w * dt;
      w.ground = Math.max(0, w.ground - dt); w.hit *= 0.99;
      terrain.touch(w.x, w.y, T.wheelR, (nx, ny, pen) => {
        w.x += nx * pen; w.y += ny * pen; w.ground = 0.03;
        const vn = w.vx * nx + w.vy * ny;
        if (vn >= 0) return;
        w.hit = Math.max(w.hit, -vn);
        w.vx -= vn * nx; w.vy -= vn * ny;
        // Rozamiento de Coulomb entre el neumático y el suelo
        const slip = w.vx * ny - w.vy * nx + w.w * T.wheelR;
        const k = 1 / (1 / T.wheelMass + T.wheelR * T.wheelR / T.wheelInertia);
        const max = -vn * T.wheelMass * T.grip;
        const j = Math.max(-max, Math.min(max, -slip * k));
        w.vx += j * ny / T.wheelMass; w.vy -= j * nx / T.wheelMass;
        w.w += j * T.wheelR / T.wheelInertia;
      });
    }

    // El piloto es una masa blanda sobre la moto: se hunde y se estira con los golpes
    const ax = (this.vx - ovx) / dt, ay = (this.vy - ovy) / dt + T.gravity;
    this.rvx += (-ax * 0.55 - 260 * this.rx - 24 * this.rvx) * dt;
    this.rvy += (-ay * 0.55 - 260 * this.ry - 24 * this.rvy) * dt;
    this.rx += this.rvx * dt; this.ry += this.rvy * dt;
    const m = Math.hypot(this.rx, this.ry);
    if (m > 0.2) { this.rx *= 0.2 / m; this.ry *= 0.2 / m; this.rvx *= 0.9; this.rvy *= 0.9; }
    this.lean += (L * this.dir - this.lean) * 9 * dt;
    this.updateHead();
  }
}

// ---- Partida: moto + objetos + reglas ----
class Game {
  constructor(level) {
    this.level = level; this.terrain = level.terrain;
    this.bike = new Bike(level.start[0], level.start[1]);
    this.taken = level.apples.map(() => false);
    this.left = level.apples.length;
    this.time = 0; this.state = 'play'; this.events = [];
    this.points = 0; this.air = null; this.landed = 0; this.wheelie = 0;
    this.deaths = 0; this.flagsUp = level.flags.map(() => false);
    this.saved = { x: level.start[0], y: level.start[1], dir: 1, taken: this.taken.slice() };
  }
  clone() {
    const g = Object.assign(Object.create(Game.prototype), this);
    g.bike = this.bike.clone(); g.taken = this.taken.slice(); g.flagsUp = this.flagsUp.slice(); g.events = [];
    return g;
  }
  step(input) {
    const b = this.bike, alive = this.state === 'play';
    b.step(this.terrain, alive ? input : Game.idle);
    if (this.state === 'dead') b.bump(this.terrain);
    if (!alive) return;
    this.time += DT;
    this.tricks();
    if (this.terrain.hits(b.head.x, b.head.y, TUNE.headR)) return this.end('dead');
    const pts = [[b.wheels[0], TUNE.wheelR], [b.wheels[1], TUNE.wheelR], [b.head, TUNE.headR]];
    for (const [p, r] of pts) {
      const near = (o, R) => (p.x - o[0]) ** 2 + (p.y - o[1]) ** 2 < (r + R) ** 2;
      for (const k of this.level.spikes) if (near(k, 0.36)) return this.end('dead');
      for (let i = 0; i < this.taken.length; i++) if (!this.taken[i] && near(this.level.apples[i], 0.4)) {
        this.taken[i] = true; this.left--; this.events.push('apple');
        if (!this.left) this.events.push('open');
      }
      if (this.open && near(this.level.flower, 0.45)) { this.settle(); return this.end('win'); }
    }
    this.level.flags.forEach((f, i) => {
      if (Math.abs(b.x - f[0]) > 0.6 || Math.abs(b.y - f[1] - 1) > 1.4) return;
      const more = this.saved.taken.filter(t => t).length < this.taken.length - this.left;
      if (this.flagsUp[i] && !more) return;
      this.flagsUp[i] = true; this.events.push('flag');
      this.saved = { x: f[0], y: f[1], dir: b.dir, taken: this.taken.slice() };
    });
  }
  // Acrobacias: vueltas completas entre despegue y aterrizaje, y caballitos largos.
  // Solo mira la moto, no la toca. Los puntos se dan si se aterriza sin caerse.
  tricks() {
    const b = this.bike, rear = b.wheels[b.dir > 0 ? 0 : 1].ground > 0, front = b.wheels[b.dir > 0 ? 1 : 0].ground > 0;
    if (!rear && !front) { this.air ??= { a: b.a, dir: b.dir }; this.landed = 0; }
    else if (this.air && (this.landed += DT) > 0.25) this.settle();
    if (rear && !front) this.wheelie += DT;
    else {
      if (this.wheelie >= 1) this.award('Caballito de ' + this.wheelie.toFixed(1).replace('.', ',') + ' s', Math.round(this.wheelie * 4) * 10);
      this.wheelie = 0;
    }
  }
  settle() {
    if (!this.air) return;
    const turn = (this.bike.a - this.air.a) * this.air.dir, n = Math.floor((Math.abs(turn) + 0.8) / (2 * Math.PI));
    this.air = null;
    if (n) this.award(['', 'Mortal', 'Doble mortal', 'Triple mortal'][n] || n + ' mortales', 0, turn > 0, n);
  }
  award(name, points, back, n) {
    if (n) { name += back ? ' hacia atrás' : ' hacia delante'; points = (back ? 100 : 150) * n * n; }
    this.points += points; this.events.push({ name, points });
  }
  respawn() {                      // vuelve a la última bandera; el reloj sigue corriendo
    const s = this.saved;
    this.bike = new Bike(s.x, s.y); if (s.dir < 0) this.bike.turn();
    this.taken = s.taken.slice(); this.left = this.taken.filter(t => !t).length;
    this.state = 'play'; this.events = []; this.rag = null; this.air = null; this.wheelie = 0;
  }
  get open() { return !this.left; }  // ¿se puede entrar en la flor?
  end(s) { if (s === 'dead') this.deaths++; this.state = s; this.events.push(s); }
}
Game.idle = { gas: false, brake: false, lean: 0 };

// ---- Modo Peques: la misma moto con ruedines ----
// Conduce sola hacia la derecha, se endereza y nunca pierde. Un botón salta y, en el aire, hace una pirueta.
class KidGame extends Game {
  constructor(level) {
    super(level);
    this.wait = 0; this.spin = 0; this.markX = this.bike.x; this.markT = 0; this.oopses = 0;
    this.safe = { x: this.bike.x, y: this.bike.y - 1 };
  }
  get open() { return true; }      // la flor siempre está abierta; las manzanas son un extra
  get spinAngle() { const t = this.spin / 0.7; return this.spin ? 2 * Math.PI * t * t * (3 - 2 * t) : 0; }
  hop(v) {
    const b = this.bike;
    for (const o of [b, ...b.wheels]) o.vy = Math.max(0, o.vy) * 0.5 + v;
    this.wait = 0.35;
  }
  step(input) {
    if (this.state !== 'play') return super.step(Game.idle);
    const b = this.bike, down = b.wheels.filter(w => w.ground > 0).length;
    if (this.wait > 0) this.wait -= DT;
    if (this.spin && (this.spin += DT) >= 0.7) this.spin = 0;
    if (input.jump) {
      if (down && this.wait <= 0) { this.hop(6); this.events.push('hop'); }
      else if (!down && !this.spin) { this.spin = DT; this.events.push('spin'); }
    }
    if (down < 2) {                // ruedines: tira suavemente hacia la horizontal
      const a = Math.atan2(Math.sin(b.a), Math.cos(b.a));
      b.w -= (a * 40 + b.w * 9) * DT;
    } else if (Math.abs(b.a) < 0.6) this.safe = { x: b.x, y: b.y - 1 };
    if ((this.markT += DT) > 2) {  // si se queda parada, un saltito y sigue
      if (Math.abs(b.x - this.markX) < 0.5 && down) { this.hop(4); for (const o of [b, ...b.wheels]) o.vx = 3; }
      this.markX = b.x; this.markT = 0;
    }
    super.step({ gas: b.vx < 6.5, brake: b.vx > 9, lean: 0, classic: false });
    // Pasar por encima de la flor también vale
    if (this.state === 'play' && this.bike.x > this.level.flower[0]) this.end('win');
  }
  end(s) {
    if (s === 'win') return super.end(s);
    this.oopses++; this.spin = 0; this.air = null; // en vez de perder, vuelve a ponerse de pie
    this.bike = new Bike(this.safe.x, this.safe.y + 0.5);
    for (const o of [this.bike, ...this.bike.wheels]) o.vx = 3;
    this.events.push('oops');
  }
}

// ---- Muñeco de trapo para las caídas (Verlet) ----
class Ragdoll {
  constructor(points, links, vel) {
    this.p = points.map(q => ({ x: q.x, y: q.y, ox: q.x - vel(q).x * 0.004, oy: q.y - vel(q).y * 0.004, r: q.r }));
    this.links = links.map(([a, b]) => [a, b, Math.hypot(points[a].x - points[b].x, points[a].y - points[b].y)]);
  }
  step(terrain) {                  // paso fijo de 4 ms
    for (const q of this.p) {
      const vx = q.x - q.ox, vy = q.y - q.oy;
      q.ox = q.x; q.oy = q.y;
      q.x += vx * 0.9995; q.y += vy * 0.9995 - TUNE.gravity * 0.000016;
    }
    for (let n = 0; n < 5; n++) {
      for (const [a, b, l] of this.links) {
        const A = this.p[a], B = this.p[b], dx = B.x - A.x, dy = B.y - A.y, d = Math.hypot(dx, dy) || 1e-6, k = (d - l) / d / 2;
        A.x += dx * k; A.y += dy * k; B.x -= dx * k; B.y -= dy * k;
      }
      for (const q of this.p) terrain.touch(q.x, q.y, q.r, (nx, ny, pen) => {
        q.x += nx * pen; q.y += ny * pen;
        const vx = q.x - q.ox, vy = q.y - q.oy, vt = (vx * ny - vy * nx) * 0.1;
        q.ox += ny * vt; q.oy -= nx * vt;
      });
    }
  }
}
