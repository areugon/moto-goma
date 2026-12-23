'use strict';
/* Niveles. sky es el contorno del hueco por el que se circula; islands, los sólidos de dentro.
 * Cada punto es [x, y] (se une con una curva suave) o [x, y, 1] (esquina viva).
 * apples va en el orden previsto de recogida, aunque se pueden coger en cualquiera.
 */
function smooth(pts) {
  const out = [], n = pts.length;
  const unit = (a, b) => { const x = b[0] - a[0], y = b[1] - a[1], l = Math.hypot(x, y) || 1; return [x / l, y / l]; };
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i + n - 1) % n], a = pts[i], b = pts[(i + 1) % n], p3 = pts[(i + 2) % n];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const ta = a[2] ? unit(a, b) : unit(p0, b), tb = b[2] ? unit(a, b) : unit(a, p3);
    const steps = a[2] && b[2] ? 1 : Math.max(2, Math.ceil(len / 0.4));
    for (let k = 0; k < steps; k++) {
      const t = k / steps, t2 = t * t, t3 = t2 * t;
      const h0 = 2 * t3 - 3 * t2 + 1, h1 = (t3 - 2 * t2 + t) * len, h2 = -2 * t3 + 3 * t2, h3 = (t3 - t2) * len;
      out.push([h0 * a[0] + h1 * ta[0] + h2 * b[0] + h3 * tb[0], h0 * a[1] + h1 * ta[1] + h2 * b[1] + h3 * tb[1]]);
    }
  }
  return out;
}
const disc = (x, y, r) => Array.from({ length: 16 }, (_, i) => [x + r * Math.cos(i * Math.PI / 8), y + r * Math.sin(i * Math.PI / 8), 1]);

/* flags: banderas de control. Van en suelo llano, porque la moto reaparece ahí parada.
 * Si cambias la forma de un nivel, cámbiale el id para no mezclar récords.
 */
const LEVELS = [
  {
    id: 'paseo', name: 'Paseo', hint: 'Coge las manzanas y toca la flor. No des con la cabeza.',
    ground: 'earth', sky2: 'day', start: [0, 0],
    sky: [[-5, 12, 1], [-5, 0, 1], [6, 0, 1], [12, 0.7], [18, 0], [24, 1], [30, 0, 1], [36, 0, 1], [42, 1.1], [49, 0, 1], [58, 0, 1], [58, 12, 1]],
    apples: [[12, 1.5], [24, 1.8], [42, 1.9]], spikes: [], flags: [[33, 0]], flower: [54, 0.7],
  },
  {
    id: 'toboganes', name: 'Toboganes', hint: 'Cuesta abajo no hace falta tanto gas.',
    ground: 'stone', sky2: 'day', start: [0, 8],
    sky: [[-5, 20, 1], [-5, 8, 1], [4, 8, 1], [10, 6.6], [15, 6.2], [20, 6.9], [26, 5], [31, 4, 1], [37, 4, 1], [43, 2.4], [48, 2.9], [55, 0.6], [60, 0, 1], [70, 0, 1], [70, 20, 1]],
    apples: [[15, 7], [20, 7.7], [48, 3.7]], spikes: [], flags: [[34, 4]], flower: [66, 0.7],
  },
  {
    id: 'colinas-2', name: 'Colinas', hint: 'En el aire, nivela la moto con izquierda y derecha.',
    ground: 'earth', sky2: 'dusk', start: [0, 0],
    sky: [[-5, 14, 1], [-5, 0, 1], [3, 0, 1], [7, 0.2], [12, 1.6], [18, 0], [24, -0.6], [28, 0, 1], [32, 0, 1], [38, 1.4, 1], [38.6, 0.2, 1], [44, -0.6], [50, 0, 1], [54, 0, 1], [60, 1.8], [67, 0.2], [71, 0, 1], [80, 0, 1], [80, 14, 1]],
    apples: [[12, 2.4], [24, 0.2], [44, 0.2], [60, 2.6]], spikes: [], flags: [[30, 0], [52, 0]], flower: [76, 0.7],
  },
  {
    id: 'ida-y-vuelta-2', name: 'Ida y vuelta', hint: 'Con Espacio giras la moto para volver.',
    ground: 'stone', sky2: 'day', start: [0, 0],
    sky: [[-26, 14, 1], [-26, 4.5, 1], [-21, 4.5, 1], [-15, 1.8], [-9, 0, 1], [3, 0, 1], [9, -1], [14, -2.6], [18, -3, 1], [23, -3, 1], [29, -1.4], [34, 0, 1], [44, 0, 1], [52, 2.6], [57, 3, 1], [57, 14, 1]],
    islands: [[[13, 1.8, 1], [21, 1.8, 1], [20, 2.8, 1], [14, 2.8, 1]]],
    apples: [[16, -2], [37, 0.8], [-15, 2.6]], spikes: [], flags: [[20.5, -3], [40, 0], [-6, 0]], flower: [-23.5, 5.2],
  },
  {
    id: 'escalones-2', name: 'Escalones', hint: 'Despacio. Échate atrás para subir la rueda delantera.',
    ground: 'brick', sky2: 'day', start: [0, 0],
    sky: [[-5, 16, 1], [-5, 0, 1], [9, 0, 1], [9, 0.25, 1], [14, 0.25, 1], [14, 0.6, 1], [19, 0.6, 1], [19, 1, 1], [28, 1, 1], [34, 2.6], [40, 4, 1], [47, 4, 1], [47, 3.2, 1], [52, 3.2, 1], [52, 2.2, 1], [58, 2.2, 1], [64, 3], [71, 5], [76, 6, 1], [86, 6, 1], [86, 16, 1]],
    apples: [[16.5, 1.4], [34, 3.4], [49.5, 4], [64, 3.8]], spikes: [], flags: [[24, 1], [43.5, 4], [55, 2.2]], flower: [82, 6.7],
  },
  {
    id: 'colmillos-2', name: 'Colmillos', hint: 'Toma carrerilla para saltar los pinchos.',
    ground: 'brick', sky2: 'dusk', start: [0, 0],
    sky: [[-5, 14, 1], [-5, 0, 1], [4, 0, 1], [9, 0.2], [14, 1.6, 1], [14.5, -1.2, 1], [17.5, -1.2, 1], [18, 0.7, 1], [26, 0], [29, 0, 1], [34, 0, 1], [39, 0.4], [44, 1.8, 1], [44.5, -1.5, 1], [48.5, -1.5, 1], [49, 0.5, 1], [56, 0, 1], [62, 0, 1], [67, 1], [72, 0, 1], [82, 0, 1], [82, 14, 1]],
    apples: [[9, 1.1], [26, 0.8], [53, 1], [67, 1.8]],
    spikes: [[16, -0.8], [45.8, -1.1], [47.2, -1.1]], flags: [[31.5, 0], [59, 0]], flower: [78, 0.7],
  },
  {
    id: 'la-ola-2', name: 'La ola', hint: 'Sube por la pared, coge la manzana y vuelve a la flor.',
    ground: 'stone', sky2: 'dusk', start: [0, 6],
    sky: [[-7, 18, 1], [-7, 6, 1], [3, 6, 1], [10, 3.8], [18, 0.8], [25, 0, 1], [31, 0, 1], [34.5, 1.2], [36, 4], [35.5, 7], [33, 9.5], [30, 12], [29, 18, 1]],
    apples: [[14, 3], [22, 1.2], [34.6, 2.6]], spikes: [], flags: [[28, 0]], flower: [-4.5, 6.7],
  },
  {
    id: 'la-mina-2', name: 'La mina', hint: 'Tres pisos hacia abajo. En cada uno se cambia de sentido.',
    ground: 'earth', sky2: 'night', start: [0, 10],
    sky: [[-5, 16, 1], [-5, 10, 1], [3, 10, 1], [10, 10.8], [17, 9.8], [23, 10.2], [30, 9.6, 1], [30, 8.6, 1], [10, 8.8, 1], [-25, 8.6, 1], [-25, 4, 1], [-21, 3.8], [-14, 2, 1], [-6, 2, 1], [-2, 0.2], [2, -1.6, 1], [7, -1.6, 1], [12, -0.9], [18, -1.6], [24, -1.6], [30, -1.2], [40, -1.2, 1], [40, 2.8, 1], [0, 2.8, 1], [0, 4, 1], [6, 3.9], [12, 4.5], [18, 4, 1], [24, 4, 1], [29, 5], [35, 7.4, 1], [45, 7.4, 1], [52, 9.6], [57, 10, 1], [57, 16, 1]],
    apples: [[10, 11.6], [40, 8.2], [12, 5.3], [-9, 2.8], [12, -0.1]],
    spikes: [[24, 14]], flags: [[37, 7.4], [21, 4], [-11.5, 2], [4.5, -1.6]], flower: [36.5, -0.5],
  },
];

// Modo difícil: sin banderas. Una caída obliga a empezar el nivel de nuevo.
const HARD = [
  {
    id: 'colmillos', name: 'Colmillos', hint: 'Toma carrerilla y nivela la moto en el aire.',
    ground: 'brick', sky2: 'dusk', start: [0, 0],
    sky: [[-5, 14, 1], [-5, 0, 1], [4, 0, 1], [9, 0.2], [14, 1.8, 1], [14.6, -1.5, 1], [19.4, -1.5, 1], [20, 0.8, 1], [28, 0.3], [34, -1], [42, 2.2, 1], [42.6, -2, 1], [50.4, -2, 1], [51, 0.6, 1], [60, 0], [65, 1.2], [70, 0], [80, 0, 1], [80, 14, 1]],
    apples: [[17, 3.6], [34, -0.2], [46.5, 4.2], [65, 2]],
    spikes: [[15.7, -1.1], [17, -1.1], [18.3, -1.1], [44, -1.6], [45.6, -1.6], [47.2, -1.6], [48.8, -1.6], [65, 5.2]], flower: [76.5, 0.7],
  },
  {
    id: 'escalones', name: 'Escalones', hint: 'Échate atrás para subir la rueda delantera.',
    ground: 'brick', sky2: 'day', start: [0, 0],
    sky: [[-5, 18, 1], [-5, 0, 1], [9, 0, 1], [9, 0.4, 1], [14, 0.4, 1], [14, 1, 1], [19, 1, 1], [19, 1.7, 1], [26, 1.7, 1], [26, 1, 1], [30, 1], [35, 3.3], [40, 5.5, 1], [46, 5.5, 1], [46, 4.2, 1], [50, 4.2, 1], [50, 2.6, 1], [54, 2.6, 1], [54, 1, 1], [60, 1], [64, 1.8], [68, 4], [71, 6.4], [74, 8, 1], [85, 8, 1], [85, 18, 1]],
    islands: [disc(22.5, 1.7, 0.35)],
    apples: [[16.5, 1.8], [23.5, 3], [43, 6.3], [52, 3.4], [69, 5.8]], spikes: [], flower: [81, 8.7],
  },
  {
    id: 'la-ola', name: 'La ola', hint: 'A fondo cuesta abajo: la inercia te pega a la pared.',
    ground: 'stone', sky2: 'dusk', start: [0, 8],
    sky: [[-6, 20, 1], [-6, 8, 1], [2, 8, 1], [4, 7.8], [10, 5], [18, 0.8], [26, 0], [33, 0], [36.2, 1.3], [37.5, 4.5], [36.2, 7.7], [33, 9], [29, 10], [26, 13], [24, 20, 1]],
    apples: [[18, 1.7], [36.7, 4.5], [33, 8.2]], spikes: [], flower: [-3.5, 8.7],
  },
  {
    id: 'la-mina', name: 'La mina', hint: 'Tres pisos hacia abajo. Cuidado con el techo.',
    ground: 'earth', sky2: 'night', start: [0, 10],
    sky: [[-5, 16, 1], [-5, 10, 1], [2, 10, 1], [5, 10.2], [10, 11], [17, 9.6], [24, 10.2], [30, 9.6, 1], [30, 8.6, 1], [10, 8.6, 1], [-10, 8.2, 1], [-10, 1], [-8, -1.3], [-3, -2], [6, -2], [12, -1], [17, -2], [24, -2], [30, -1.2], [40, -1.2, 1], [40, 2.6, 1], [0, 2.4, 1], [0, 3.6, 1], [6, 3.6], [12, 4.6], [18, 3.8], [24, 3.8], [30, 4.4], [38, 4.6, 1], [38, 16, 1]],
    apples: [[10, 11.9], [34, 5.4], [12, 5.5], [-7, -0.6], [12, -0.2]],
    spikes: [[24, 13.6], [20, 8.2], [4, 8.1], [20, 2.1]], flower: [36.5, -0.5],
  },
  {
    id: 'rampas', name: 'Rampas', hint: 'Rampas grandes: hay altura de sobra para un mortal.',
    ground: 'earth', sky2: 'dusk', start: [0, 9],
    sky: [[-5, 26, 1], [-5, 9, 1], [4, 9, 1], [12, 5], [20, 1.5], [26, 1.2], [32, 4.5, 1], [32.5, 0, 1], [44, 0, 1], [44.5, 2.8, 1], [56, 0.4], [64, 0, 1], [74, 0.6], [80, 3.8, 1], [80.5, 0, 1], [90, 0, 1], [90.5, 2.2, 1], [102, 0.2], [110, 0, 1], [120, 0, 1], [120, 26, 1]],
    apples: [[20, 2.4], [38, 6.4], [60, 0.9], [85, 6]],
    spikes: [[34.5, 0.4], [37, 0.4], [39.5, 0.4], [42, 0.4], [83, 0.4], [85.5, 0.4], [88, 0.4]], flower: [116, 0.7],
  },
  {
    id: 'islas', name: 'Islas', hint: 'De isla en isla. Mide el gas: también hay que frenar.',
    ground: 'stone', sky2: 'day', start: [0, 4],
    sky: [[-12, 18, 1], [-12, 4, 1], [6, 4, 1], [10, 5, 1], [10.5, -2, 1], [52.5, -2, 1], [53, 3.4, 1], [68, 3.4, 1], [68, 18, 1]],
    islands: [[[14, 4, 1], [19, 4, 1], [23, 5, 1], [22, 2.6, 1], [15, 2.6, 1]], [[27, 4.2, 1], [32, 4.2, 1], [36, 5.2, 1], [35, 2.8, 1], [28, 2.8, 1]], [[40, 3.8, 1], [45, 3.8, 1], [49, 4.8, 1], [48, 2.4, 1], [41, 2.4, 1]]],
    apples: [[17.5, 4.8], [30.5, 5], [43.5, 4.6]],
    spikes: Array.from({ length: 20 }, (_, i) => [12.5 + i * 2, -1.6]), flower: [64, 4.1],
  },
];
// De menos a más difícil, según las caídas del piloto torpe
const ORDER = ["islas", "colmillos", "la-ola", "rampas", "la-mina", "escalones"];
HARD.sort((a, b) => ORDER.indexOf(a.id) - ORDER.indexOf(b.id));
for (const l of HARD) l.flags = [];

// Modo Peques: suelo suave, sin pinchos ni huecos. Las manzanas van como [x, altura sobre el suelo]:
// a 0,8 se cogen solas y a 3,4 hay que saltar.
const kidLevel = (id, name, ground, sky2, hills, high) => {
  const end = hills[hills.length - 1][0];
  const xs = []; for (let x = 10; x < end - 4; x += 7) xs.push(x);
  return {
    id, name, ground, sky2, hint: 'Pulsa para saltar', kid: true, start: [0, hills[0][1]], spikes: [], flags: [],
    sky: [[-7, 24, 1], [-7, hills[0][1], 1], [5, hills[0][1], 1], ...hills.slice(1, -1), [end, hills[hills.length - 1][1], 1], [end + 14, hills[hills.length - 1][1], 1], [end + 14, 24, 1]],
    apples: xs.map((x, i) => [x, high(i) ? 3.4 : 0.8]), flower: [end + 6, 0.8],
  };
};
const KIDS = [
  kidLevel('peques-prado', 'Prado', 'earth', 'day', [[0, 0], [14, 0.8], [23, 0], [33, 1], [43, 0], [54, 0.8], [66, 0]], i => i % 3 === 2),
  kidLevel('peques-olas', 'Olas', 'stone', 'dusk', [[0, 1], [12, 0], [20, 1.4], [28, 0], [36, 1.4], [44, 0], [52, 1.6], [62, 0], [72, 0]], i => i % 2 === 1),
  kidLevel('peques-tobogan', 'Tobogán', 'brick', 'day', [[0, 9], [14, 7], [22, 7.3], [34, 4.4], [42, 4.7], [54, 2], [62, 2.4], [72, 0], [82, 0]], i => i % 3 === 1),
  kidLevel('peques-noche', 'Noche', 'earth', 'night', [[0, 0], [12, 0.6], [18, 0], [24, 0.6], [30, 0], [42, 2.4], [52, 2.6], [64, 0.4], [70, 1], [78, 0], [90, 0]], i => i % 2 === 0),
];

for (const l of [...LEVELS, ...HARD, ...KIDS]) {
  l.polys = [l.sky, ...(l.islands || [])].map(smooth);
  l.terrain = new Terrain(l.polys);
  if (l.kid) for (const p of [...l.apples, l.flower]) p[1] += l.terrain.floor(p[0]);
}
