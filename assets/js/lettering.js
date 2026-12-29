// Works out where fish go to spell a word: along the edges of the letters first, then unevenly inside them.
const TAU = Math.PI * 2;
export const FACE = '800 40px "Archivo"';
const sampler = document.createElement('canvas');

// The same word always gets the same fish.
const dice = (seed) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

// A fish is this much shorter than it is long. The letters are squashed sideways by the same amount, so that in here every
// fish is as wide as it is tall, and one distance does for both directions.
const SLIM = 0.4;

// How far each pixel of ink is from the edge of its letter.
function* depths(ink, w, h) {
  const d = new Float32Array(w * h), n = Math.max(w, h), f = new Float32Array(n), v = new Int32Array(n), z = new Float32Array(n + 1);
  const line = (at, step, len) => {
    for (let i = 0; i < len; i++) f[i] = d[at + i * step];
    let k = 0; v[0] = 0; z[0] = -1e9; z[1] = 1e9;
    for (let q = 1; q < len; q++) {
      let s; do { const p = v[k]; s = (f[q] + q * q - f[p] - p * p) / (2 * q - 2 * p); } while (s <= z[k] && --k > -1);
      v[++k] = q; z[k] = s; z[k + 1] = 1e9;
    }
    k = 0;
    for (let q = 0; q < len; q++) { while (z[k + 1] < q) k++; const p = q - v[k]; d[at + q * step] = p * p + f[v[k]]; }
  };
  for (let i = 0; i < d.length; i++) d[i] = ink[i * 4 + 3] > 127 ? 1e6 : 0;
  for (let x = 0; x < w; x++) { line(x, w, h); if (x % 128 === 127) yield; }
  for (let y = 0; y < h; y++) { line(y * w, 1, w); if (y % 128 === 127) yield; }
  for (let i = 0; i < d.length; i++) d[i] = Math.max(0, Math.sqrt(d[i]) - 0.5);
  return d;
}

// Lines that run a set distance inside the edge of the letters, each a closed loop of points.
function* insets(d, w, h, r) {
  const loops = [], seen = new Uint8Array(w * h), at = (x, y) => d[y * w + x] - r;
  for (let y0 = 1; y0 < h - 2; y0++) { if (y0 % 160 === 0) yield; for (let x0 = 1; x0 < w - 2; x0++) {
    if (seen[y0 * w + x0] || at(x0, y0) > 0 === at(x0, y0 + 1) > 0) continue;
    // Walk from square to square, keeping the ink on the right.
    let x = x0, y = y0, side = 3; const loop = [];
    for (let n = 0; n < 20000; n++) {
      const a = at(x, y), b = at(x + 1, y), c = at(x + 1, y + 1), e = at(x, y + 1); seen[y * w + x] = 1;
      const cut = [a > 0 !== b > 0, b > 0 !== c > 0, c > 0 !== e > 0, e > 0 !== a > 0];
      let out = -1; for (let k = 1; k < 4; k++) if (cut[(side + k) % 4]) { out = (side + k) % 4; break; }
      if (out < 0) break;
      loop.push(out === 0 ? [x + a / (a - b), y] : out === 1 ? [x + 1, y + b / (b - c)] : out === 2 ? [x + e / (e - c), y + 1] : [x, y + a / (a - e)]);
      if (out === 0) y--; else if (out === 1) x++; else if (out === 2) y++; else x--;
      side = (out + 2) % 4;
      if ((x === x0 && y === y0 && n > 1) || x < 0 || y < 0 || x > w - 2 || y > h - 2) break;
    }
    if (loop.length > 3) loops.push(loop);
  } }
  return loops;
}

// Fish at even steps along a loop, with one on every corner so corners stay sharp.
function along(loop, step, vary, rnd, put) {
  const n = loop.length, s = new Float32Array(n + 1);
  for (let i = 0; i < n; i++) { const a = loop[i], b = loop[(i + 1) % n]; s[i + 1] = s[i] + Math.hypot(b[0] - a[0], b[1] - a[1]); }
  const all = s[n]; if (all < step * 0.5) { put(loop[0][0], loop[0][1]); return; }
  const point = (t) => { t = ((t % all) + all) % all; let a = 0, b = n; while (b - a > 1) { const m = (a + b) >> 1; s[m] <= t ? (a = m) : (b = m); } const p = loop[a], q = loop[(a + 1) % n], k = (t - s[a]) / (s[a + 1] - s[a] || 1); return [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k]; };
  const turn = (t) => { const a = point(t - step * 0.55), b = point(t), c = point(t + step * 0.55), v = Math.atan2(c[1] - b[1], c[0] - b[0]) - Math.atan2(b[1] - a[1], b[0] - a[0]); return Math.abs(v - Math.round(v / TAU) * TAU); };
  const corners = [];
  if (all > step * 4) for (let t = 0, dt = step * 0.12; t < all; t += dt) {
    const v = turn(t); if (v < 0.8 || turn(t - dt) > v || turn(t + dt) >= v) continue;
    if (!corners.length || t - corners[corners.length - 1] > step * 0.8) corners.push(t);
  }
  if (!corners.length) corners.push(rnd() * all);
  corners.forEach((from, i) => {
    const to = i + 1 < corners.length ? corners[i + 1] : corners[0] + all, many = Math.max(1, Math.round((to - from) / step));
    for (let k = 0; k < many; k++) { const p = point(from + ((to - from) * (k + (k ? (rnd() - 0.5) * 0.46 * vary : 0))) / many); put(p[0], p[1]); }
  });
}

// Fills the letters with fish of about this length (in squashed pixels) and returns x, y and whether each is on an edge.
function* shoal(d, w, h, len, vary, rnd) {
  const cell = len * 0.3, gw = Math.ceil(w / cell) + 1, gh = Math.ceil(h / cell) + 1, grid = new Int32Array(gw * gh).fill(-1), next = [], pts = [];
  const free = (x, y, r) => {
    const n = Math.ceil(r / cell), gx = (x / cell) | 0, gy = (y / cell) | 0;
    for (let j = Math.max(0, gy - n); j <= Math.min(gh - 1, gy + n); j++) for (let i = Math.max(0, gx - n); i <= Math.min(gw - 1, gx + n); i++)
      for (let q = grid[j * gw + i]; q >= 0; q = next[q]) if ((pts[q][0] - x) ** 2 + (pts[q][1] - y) ** 2 < r * r) return false;
    return true;
  };
  const put = (x, y, edge) => { const c = ((y / cell) | 0) * gw + ((x / cell) | 0); next.push(grid[c]); grid[c] = pts.length; pts.push([x, y, edge]); };
  for (const loop of yield* insets(d, w, h, len * 0.44)) { along(loop, len * (0.86 + 0.14 * vary), vary, rnd, (x, y) => { if (free(x, y, len * 0.66)) put(x, y, 1); }); yield; }
  // Then every other spot, in no particular order, wherever there is still room. A second pass plugs the last small holes.
  const spots = [], step = Math.max(1, Math.round(len * 0.16));
  for (let y = step; y < h; y += step) for (let x = step; x < w; x += step) if (d[y * w + x] > len * 0.3) spots.push(y * w + x);
  for (let i = spots.length - 1; i > 0; i--) { const j = (rnd() * (i + 1)) | 0, t = spots[i]; spots[i] = spots[j]; spots[j] = t; }
  for (const [deep, room] of [[0.5, 0.86], [0.3, 0.7]]) for (let i = 0; i < spots.length; i++) {
    const s = spots[i]; if (i % 1500 === 1499) yield; if (d[s] < len * deep) continue;
    const x = (s % w) + (rnd() - 0.5) * step, y = ((s / w) | 0) + (rnd() - 0.5) * step;
    if (free(x, y, len * room)) put(x, y, d[s] < len * 0.5 ? 2 : 0);
  }
  return pts;
}

// Fits a word to a box one wide and `tall` high. Yields between steps, so the work can be spread over many frames.
// Each fish is [x, y, size, tilt, edge, facing left]. Sizes and places are in box widths.
// `vary` is how uneven to make them: 1 on wide screens, less on phones, where the fish are only a few pixels long.
export function* lettering(word, n, tall, vary = 1) {
  const c = sampler, k = c.getContext('2d', { willReadFrequently: true }), rnd = dice([...word].reduce((s, ch) => (s * 31 + ch.charCodeAt(0)) | 0, 7));
  // Short words get more pixels, because their fish are smaller next to the letters.
  const size = 220 * Math.min(3, Math.max(1, 9 / word.length)), gap = size * 0.06, font = FACE.replace('40px', `${size}px`) + ', "Arial Black", sans-serif';
  k.setTransform(1, 0, 0, 1, 0, 0); k.font = font;
  const widths = [...word].map((ch) => k.measureText(ch).width), full = widths.reduce((s, v) => s + v + gap, 0) + 20;
  // Stretch letters upwards when the box is taller than the word, so long words stay readable on phones.
  const up = Math.min(1.75, Math.max(1, tall * (full / size) * 0.8));
  const w = Math.ceil(full * SLIM), h = Math.ceil(size * 1.12 * up);
  c.width = w; c.height = h;
  k.font = font; k.textBaseline = 'alphabetic'; k.fillStyle = '#000'; k.setTransform(SLIM, 0, 0, up, 0, 0);
  let at = 10;
  [...word].forEach((ch, i) => { k.fillText(ch, at, size * 0.86); at += widths[i] + gap; });
  const ink = k.getImageData(0, 0, w, h).data; yield;
  const d = yield* depths(ink, w, h);
  let area = 0; for (let i = 0; i < d.length; i++) if (d[i] > 0) area++;
  // The biggest fish that still fill the letters without running out.
  let len = Math.sqrt(area / n) * 1.02, best = null;
  for (let i = 0; i < 7; i++) {
    const pts = yield* shoal(d, w, h, len, vary, dice(n + i)); yield;
    if (pts.length <= n && (!best || pts.length > best.pts.length)) best = { pts, len };
    if (pts.length <= n && pts.length > n * 0.985) break;
    len *= Math.sqrt(pts.length / (n * 0.992));
  }
  if (!best) best = { pts: (yield* shoal(d, w, h, len * 1.03, vary, rnd)), len: len * 1.03 };
  const { pts, len: L } = best, scale = Math.min(1 / full, tall / (size * 0.95 * up)), q = Math.max(1, Math.round(L * 0.5));
  const deep = (x, y) => d[Math.min(h - 1, Math.max(0, Math.round(y))) * w + Math.min(w - 1, Math.max(0, Math.round(x)))];
  const fish = pts.map(([x, y, edge]) => {
    // Which way the stroke runs here. Upright and level strokes leave the fish level, slanted and curved ones lean it.
    let nx = 0, ny = 0, lean = 0;
    for (let a = 0; a < 5; a++) { const u = x + (a === 1 ? q : a === 2 ? -q : 0), v = y + (a === 3 ? q : a === 4 ? -q : 0); nx = (deep(u + q, v) - deep(u - q, v)) * SLIM; ny = deep(u, v + q) - deep(u, v - q); const m = nx * nx + ny * ny; if (m > 0.01) lean += (2 * nx * ny) / m / 5; }
    const thin = deep(x, y) < L * 0.42 ? 0.88 : 1, s = 1 + (edge ? rnd() * 0.18 - 0.16 : rnd() * 0.24 - 0.08) * vary;
    return [(x / SLIM - full / 2) * scale, (h * 0.47 - y) * scale, (L / SLIM) * scale * s * thin, Math.max(-0.24, Math.min(0.24, lean * 0.13 + (rnd() + rnd() - 1) * 0.2 * vary)), edge ? 1 : 0, !edge && rnd() < 0.03];
  }).sort((a, b) => a[0] - b[0]);
  // A box around each letter (left, bottom, right, top), for things that have to keep clear of them.
  const boxes = []; at = 10;
  widths.forEach((wide) => {
    const l = (at - full / 2) * scale, r = l + wide * scale; let low = 9, high = -9;
    for (const [x, y] of fish) if (x > l && x < r) { low = Math.min(low, y); high = Math.max(high, y); }
    boxes.push([l, low, r, high]); at += wide + gap;
  });
  return { size: (L / SLIM) * scale, points: fish, boxes, letter: (full / word.length) * scale, cap: size * 0.7 * up * scale };
}
