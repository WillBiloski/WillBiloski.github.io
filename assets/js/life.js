// Things that move on their own: fish, bubbles, plankton, spray.
import {
  Mesh, Points, BufferGeometry, Float32BufferAttribute, InstancedBufferGeometry, InstancedBufferAttribute,
  DynamicDrawUsage, ShaderMaterial, AdditiveBlending,
} from '../vendor/vendor.js';
import { shared, seaChunk } from './sea.js';
import { makeJelly } from './models.js';
import { fishGeometry, fishMaterial, spellerMaterial, whaleGeometry, whaleMaterial, turtleGeometry, turtleMaterial, beat } from './animals.js';

const rand = (a, b) => a + Math.random() * (b - a);
const TAU = Math.PI * 2;

// How much of an animal to show: all of it in open water, none of it near a word. `w` and `h` are half its size.
function open(ctx, x, y, z, w = 0, h = w) {
  const q = ctx.quiet; if (q.on <= 0) return 1;
  const k = ctx.camZ / (ctx.camZ - z);
  const gap = Math.max(Math.abs(x * k - q.x) - q.w / 2 - w * k, Math.abs((y - ctx.camY) * k - q.y) - q.h / 2 - h * k);
  const t = Math.min(1, Math.max(0, (gap - 0.3) / 1.3));
  return 1 - q.on * (1 - t * t * (3 - 2 * t));
}
// Moves towards that at a steady pace, so nothing pops in or out when the page moves quickly.
const ease = (now, to, dt, ctx) => (ctx.still || now == null ? to : now + Math.max(-dt * 2.4, Math.min(dt * 1.6, to - now)));

/* ---------- instanced fish ---------- */

class Shoal {
  constructor(geometry, material, count) {
    this.count = count;
    const g = new InstancedBufferGeometry();
    g.index = geometry.index;
    for (const k of ['position', 'normal', 'uv']) g.setAttribute(k, geometry.attributes[k]);
    this.pos = new Float32Array(count * 3);
    this.rot = new Float32Array(count * 3);
    this.info = new Float32Array(count * 3).fill(1);
    this.aPos = new InstancedBufferAttribute(this.pos, 3).setUsage(DynamicDrawUsage);
    this.aRot = new InstancedBufferAttribute(this.rot, 3).setUsage(DynamicDrawUsage);
    this.aInfo = new InstancedBufferAttribute(this.info, 3).setUsage(DynamicDrawUsage);
    g.setAttribute('iPos', this.aPos); g.setAttribute('iRot', this.aRot); g.setAttribute('iInfo', this.aInfo);
    g.instanceCount = count;
    this.mesh = new Mesh(g, material);
    this.mesh.frustumCulled = false;
  }
  flush() { this.aPos.needsUpdate = this.aRot.needsUpdate = this.aInfo.needsUpdate = true; }
}

// Passing schools and loners. Each group holds a depth and drifts sideways, re-entering from the far edge
// once it leaves the frame. A school weaves as it goes: a turn starts at the front and passes back through it.
export class Passersby {
  constructor(scene, small) {
    this.groups = []; this.shoals = []; this.share = 1; // how much of each school to show
    const add = (geo, mat, groups) => {
      const shoal = new Shoal(geo, mat, groups.reduce((s, q) => s + q.n, 0));
      for (const q of groups) {
        // A school is long and lens-shaped, thickest in the middle.
        const fish = Array.from({ length: q.n }, () => { const u = rand(-1, 1), thick = 0.35 + 0.65 * Math.sqrt(1 - u * u); return { x: u * q.spread, y: rand(-1, 1) * q.spread * 0.36 * thick, z: rand(-1, 1) * q.spread * 0.5 * thick, s: q.size * rand(0.82, 1.18), p: rand(0, TAU), w: rand(0.7, 1.3) }; });
        this.groups.push({ ...q, shoal, fish, x: rand(-1, 1) * 12, dir: Math.random() < 0.5 ? -1 : 1, phase: rand(0, TAU) });
      }
      scene.add(shoal.mesh); this.shoals.push(shoal);
    };
    const k = small ? 0.55 : 1, detail = small ? 1 : 2;
    this.mats = { menhaden: fishMaterial('menhaden'), bass: fishMaterial('bass'), lantern: fishMaterial('lantern') };
    add(fishGeometry('menhaden', 1), this.mats.menhaden, [
      { d: rand(0.05, 0.08), n: Math.round(70 * k), size: 0.34, spread: 1.9, z: -4.5, v: 0.75 },
      { d: rand(0.13, 0.17), n: Math.round(95 * k), size: 0.32, spread: 2.4, z: -7.5, v: 0.6 },
      { d: rand(0.24, 0.29), n: Math.round(80 * k), size: 0.34, spread: 2.1, z: -5.5, v: 0.8 },
      { d: rand(0.36, 0.41), n: Math.round(70 * k), size: 0.34, spread: 2.2, z: -8, v: 0.65 },
    ]);
    add(fishGeometry('bass', detail), this.mats.bass, [0.09, 0.12, 0.19, 0.22, 0.31, 0.34, 0.45].map((d) => ({ d: d + rand(-0.015, 0.015), n: 1 + Math.floor(Math.random() * 3), size: rand(1.0, 1.5), spread: 1.7, z: rand(-5, -2.2), v: rand(0.45, 0.8) })));
    add(fishGeometry('lantern', detail), this.mats.lantern, [0.62, 0.7, 0.76, 0.83, 0.9].map((d) => ({ d: d + rand(-0.02, 0.02), n: Math.round(20 * k), size: 0.36, spread: 2.6, z: rand(-6, -2.5), v: rand(0.3, 0.5) })));
  }
  update(dt, t, ctx) {
    const half = ctx.visW / 2;
    for (const s of this.shoals) s.used = 0;
    for (const g of this.groups) {
      const y = g.d * ctx.floorY;
      const edge = half * (1 + -g.z / ctx.camZ) + g.spread + 1.5;
      g.x += g.dir * g.v * dt;
      if (g.x * g.dir > edge) { g.dir *= Math.random() < 0.5 ? -1 : 1; g.x = -g.dir * edge; }
      // Only what is near the frame gets worked out and drawn.
      if (Math.abs(y - ctx.camY) > ctx.visH * 0.5 * (1 - g.z / ctx.camZ) + g.spread + 1) continue;
      const { pos, rot, info } = g.shoal, q = g.phase, tight = 0.86 + 0.24 * Math.sin(t * 0.21 + q * 2) + 0.08 * Math.sin(t * 0.53 + q);
      const count = Math.max(1, Math.round(g.n * this.share));
      for (let i = 0; i < g.n; i++) {
        const f = g.fish[i], extra = i >= count; if (extra && (f.show ?? 0) < 0.004) continue;
        const a = g.shoal.used++;
        // Each fish follows the leader's track, as far behind in time as it is in space.
        const late = t + (f.x * g.dir) / g.v * 0.55 + 0.25 * Math.sin(f.p * 3), wy = 0.31, wz = 0.24;
        const own = t * (0.5 + 0.25 * f.w) + f.p;
        let x = g.x + f.x * (2 - tight) + Math.sin(own) * 0.22, yy = y + Math.sin(late * wy + q) * 0.32 + f.y * tight + Math.sin(own * 1.3 + 1) * 0.1;
        const z = g.z + Math.sin(late * wz + q * 1.7) * 0.8 + f.z * tight + Math.cos(own * 0.9) * 0.12;
        const pitch = (Math.cos(late * wy + q) * 0.32 * wy + Math.cos(own * 1.3 + 1) * 0.03) / (g.v + 0.35), turn = (-Math.cos(late * wz + q * 1.7) * 0.8 * wz + Math.sin(own * 0.9) * 0.06) / g.v;
        // Fish give the pointer some room.
        const px = ctx.px * (1 - z / ctx.camZ), py = ctx.camY + (ctx.py - ctx.camY) * (1 - z / ctx.camZ);
        const dx = x - px, dy = yy - py, d = Math.hypot(dx, dy);
        const k = f.push || 0;
        f.push = k + ((d < 1.3 ? 1.3 - d : 0) - k) * Math.min(1, dt * 5);
        if (d > 0.001) { x += (dx / d) * f.push * 0.9; yy += (dy / d) * f.push * 0.9; }
        pos[a * 3] = x; pos[a * 3 + 1] = yy; pos[a * 3 + 2] = z;
        // Heading, nose up or down, and the curve of the body through the turn.
        rot[a * 3] = g.dir > 0 ? turn : Math.PI - turn; rot[a * 3 + 1] = Math.max(-0.3, Math.min(0.3, pitch)); rot[a * 3 + 2] = Math.sin(late * wz + q * 1.7) * 0.3 * g.dir;
        f.show = ease(f.show, extra ? 0 : open(ctx, x, yy, z, f.s * 0.5, f.s * 0.2), dt, ctx);
        info[a * 3] = f.show > 0.004 ? f.s : 0; info[a * 3 + 1] = f.p; info[a * 3 + 2] = f.show;
      }
    }
    for (const s of this.shoals) { s.mesh.geometry.instanceCount = s.used; s.mesh.visible = s.used > 0; if (s.used) s.flush(); }
  }
  light(v) { for (const m of Object.values(this.mats)) m.uniforms.uLight.value = v; }
}

/* ---------- the school that spells ---------- */

const sampler = document.createElement('canvas');

// Fits a word to the box and returns fish positions that fill its letters. Every stretch of ink in a row starts and
// ends with a fish, and rows line up with the top and bottom of the letters, so the edges come out crisp.
function lettering(word, n, maxW, maxH) {
  const c = sampler, k = c.getContext('2d', { willReadFrequently: true });
  // Short words get more pixels, because their fish are smaller next to the letters.
  const size = 240 * Math.min(3, Math.max(1, 9 / word.length)), gap = size * 0.06, font = `800 ${size}px "Archivo", "Arial Black", sans-serif`;
  k.font = font;
  const widths = [...word].map((ch) => k.measureText(ch).width);
  const w = Math.ceil(widths.reduce((s, v) => s + v + gap, 0)) + 20;
  // Stretch letters upwards when the box is taller than the word, so long words stay readable on phones.
  const tall = Math.min(1.75, Math.max(1, (maxH / maxW) * (w / size) * 0.8));
  const h = Math.ceil(size * 1.12 * tall), base = size * 0.86 * tall, cap = k.measureText('H').actualBoundingBoxAscent * tall;
  c.width = w; c.height = h;
  k.font = font; k.textBaseline = 'alphabetic'; k.fillStyle = '#000';
  k.setTransform(1, 0, 0, tall, 0, 0);
  let at = 10;
  [...word].forEach((ch, i) => { k.fillText(ch, at, size * 0.86); at += widths[i] + gap; });
  k.setTransform(1, 0, 0, 1, 0, 0);
  const data = k.getImageData(0, 0, w, h).data;
  const fill = (len) => {
    const pts = [], s = cap / Math.max(3, Math.round(cap / (len * 0.4)));
    for (let y = base - s * (Math.floor(base / s) - 0.5); y < h; y += s) {
      const row = (y | 0) * w; let from = -1;
      for (let x = 0; x <= w; x++) {
        const ink = x < w && data[(row + x) * 4 + 3] > 128;
        if (ink && from < 0) from = x;
        else if (!ink && from >= 0) {
          const wide = x - from, many = Math.max(1, Math.round(wide / len));
          if (wide > len * 0.4) for (let i = 0; i < many; i++) pts.push([many === 1 ? from + wide / 2 : from + len / 2 + ((wide - len) * i) / (many - 1), y]);
          from = -1;
        }
      }
    }
    return pts;
  };
  // The biggest fish that still fit all the letters, then the closest count to the whole school.
  let lo = 2, hi = 160;
  for (let i = 0; i < 12; i++) { const m = (lo + hi) / 2; fill(m).length > n ? (lo = m) : (hi = m); }
  let len = hi, pts = fill(hi);
  for (let i = -10; i < 10; i++) { const m = hi * (1 + i * 0.004), p = fill(m); if (p.length <= n && p.length > pts.length) { pts = p; len = m; } }
  const scale = Math.min(maxW / w, maxH / (size * 0.95 * tall));
  return { size: len * scale, points: pts.map(([x, y]) => [(x - w / 2) * scale, (h * 0.47 - y) * scale]).sort((a, b) => a[0] - b[0]) };
}

export class SpellingSchool {
  constructor(scene, small) {
    const n = (this.n = small ? 1000 : 1300);
    this.mat = spellerMaterial();
    this.shoal = new Shoal(fishGeometry('menhaden', 0), this.mat, n);
    scene.add(this.shoal.mesh);
    this.f = Array.from({ length: n }, () => ({
      x: rand(-7, 7), y: rand(-3, 3), z: rand(-4, 0), vx: 0, vy: 0, vz: 0, s: 0.2, yaw: 0, p: rand(0, TAU), r: rand(0.55, 1), w: rand(0.8, 1.25), h: rand(-1, 1), slot: -1, side: 1, wait: 0, show: 1,
    }));
    this.word = null; this.now = null; this.clock = 0; this.turn = 1; this.cache = new Map(); this.asleep = false;
  }
  spell(word) { this.word = word; }
  reset() { this.cache.clear(); this.now = null; }
  shape(word, s) {
    const key = `${word}|${s.w.toFixed(2)}|${s.h.toFixed(2)}`;
    if (!this.cache.has(key)) this.cache.set(key, lettering(word, this.n, s.w, s.h));
    return this.cache.get(key);
  }
  // Gives every place in the letters to a fish already on that side of the word. The few left over leave by the nearest side.
  assign(shape, fresh) {
    const order = [...this.f].sort((a, b) => a.x - b.x), extra = order.length - shape.points.length, left = extra >> 1;
    order.forEach((f, i) => {
      const k = i - left; f.slot = k >= 0 && k < shape.points.length ? k : -1; f.side = k < 0 ? -1 : 1;
      f.wait = fresh ? rand(0, 0.3) : rand(0.1, 0.42);
    });
    this.clock = 0; this.turn = -this.turn;
  }
  update(dt, t, ctx) {
    const { visW, visH, camY } = ctx, s = ctx.school;
    if (!s.near) {
      if (!this.asleep) { this.shoal.mesh.visible = false; this.asleep = true; this.now = null; }
      return;
    }
    if (this.asleep) {
      this.asleep = false; this.shoal.mesh.visible = true;
      for (const f of this.f) { f.x = rand(-1, 1) * visW * 0.7; f.y = s.free + rand(-1, 1) * Math.min(1, s.h * 0.3); f.z = rand(-5, -1); f.vx = f.vy = f.vz = 0; f.slot = -1; f.show = 1; }
    }
    // Work out one word ahead per frame, so a change never has to wait for its letters.
    const next = s.words.find((q) => !this.cache.has(`${q}|${s.w.toFixed(2)}|${s.h.toFixed(2)}`));
    if (next && !ctx.still) this.shape(next, s);
    const word = s.active ? this.word : null, shape = word ? this.shape(word, s) : null;
    if (shape && (word !== this.now || this.fit !== shape)) this.assign(shape, !this.now || word === this.now);
    this.now = word; this.fit = shape; this.clock += dt;
    const { pos, rot, info } = this.shoal;
    const step = Math.min(dt, 0.033);
    const px = ctx.px, py = ctx.py - camY;
    // The school travels with its place on the page, so it never trails across the text below.
    const carry = this.home == null || Math.abs(s.y - this.home) > visH ? 0 : s.y - this.home, room = Math.min(1, s.h * 0.3);
    this.home = s.y;
    this.f.forEach((f, i) => {
      f.y += carry;
      const q = shape && f.slot >= 0 ? shape.points[f.slot] : null, loose = shape && this.clock < f.wait;
      let tx, ty, tz, ts, stiff, damp, show = 1;
      if (q) {
        tx = s.x + q[0] + Math.sin(t * 1.1 + f.p) * 0.004; ty = s.y + q[1] + Math.cos(t * 0.9 + f.p) * 0.003; tz = 0.1; ts = shape.size; stiff = 44 * f.w; damp = 1.85 * Math.sqrt(stiff);
      } else if (shape) {
        // No place in this word: out to the side and gone.
        tx = s.x + f.side * (s.w * 0.5 + 1.8 + f.r); ty = s.y + f.h * s.h * 0.4; tz = -1.5; ts = 0.2; stiff = 7; damp = 4.4; show = 0;
      } else {
        // A loose school in open water.
        const a = t * 0.42 * f.w + f.p, R = Math.min(visW * 0.3, 3.4) * f.r + 0.4;
        tx = Math.cos(a) * R; ty = s.free + Math.sin(a * 2 + f.p) * 0.2 + f.h * room; tz = -2.4 + Math.sin(a) * R * 0.5; ts = 0.27; stiff = 3.4 * f.w; damp = 2.6;
      }
      if (ctx.still) { f.x = tx; f.y = ty; f.z = tz; f.s = ts; f.show = show; f.yaw = f.vx = f.vy = f.vz = 0; }
      if (loose) {
        // Between words the school breaks up and swirls for a moment.
        const u = (f.x - s.x) / (s.w * 0.5), v = (f.y - s.y) / (s.h * 0.5), go = Math.min(1, step * 9);
        f.vx += ((-v * 2.3 + Math.cos(f.p * 3) * 0.9) * this.turn - f.vx) * go; f.vy += ((u * 1.5 + Math.sin(f.p * 5) * 0.7) * this.turn - f.vy) * go; f.vz += (Math.sin(f.p * 7) * 1.4 - f.vz) * go;
      } else {
        f.vx += ((tx - f.x) * stiff - f.vx * damp) * step;
        f.vy += ((ty - f.y) * stiff - f.vy * damp) * step;
        f.vz += ((tz - f.z) * stiff - f.vz * damp) * step;
      }
      const dx = f.x - px, dy = f.y - py, d = Math.hypot(dx, dy);
      if (d < 0.75 && d > 0.001) { const k = (0.75 - d) * 95 * step; f.vx += (dx / d) * k; f.vy += (dy / d) * k; }
      f.x += f.vx * step; f.y += f.vy * step; f.z += f.vz * step;
      f.s += (ts - f.s) * Math.min(1, step * 7);
      f.show += Math.max(-step * 1.5, Math.min(step * 3.5, show - f.show));
      const sp = Math.hypot(f.vx, f.vz), home = q && sp < 0.6 && !loose;
      let da = (home ? 0 : Math.atan2(-f.vz, f.vx)) - f.yaw; da -= Math.round(da / TAU) * TAU;
      f.yaw += da * Math.min(1, step * 11);
      pos[i * 3] = f.x; pos[i * 3 + 1] = camY + f.y; pos[i * 3 + 2] = f.z;
      rot[i * 3] = f.yaw; rot[i * 3 + 1] = home ? 0 : Math.max(-0.7, Math.min(0.7, Math.atan2(f.vy, sp + 0.4)));
      info[i * 3] = f.show > 0.004 ? f.s : 0; info[i * 3 + 1] = f.p; info[i * 3 + 2] = f.show;
    });
    this.shoal.flush();
  }
}

/* ---------- big animals ---------- */

export class Giants {
  constructor(scene, small) {
    // A mother and her calf.
    this.whales = [false, true].map((calf) => new Shoal(whaleGeometry({ calf, fine: !small }), whaleMaterial(calf), 1));
    for (const w of this.whales) scene.add(w.mesh);
    // Cast in order of depth. Each waits off-screen until the diver gets there.
    this.cast = [
      { kind: 'turtle', d: rand(0.14, 0.2), z: -2.6, v: 0.5, size: 1.15 },
      { kind: 'whale', i: 0, d: 0.345, z: -13, v: 0.95, size: 13 },
      { kind: 'whale', i: 1, d: 0.372, z: -10.5, v: 0.95, size: 5.6, lag: 6.5 },
      { kind: 'turtle', d: rand(0.44, 0.48), z: -4.4, v: 0.42, size: 1.0 },
    ];
    const dir = Math.random() < 0.5 ? 1 : -1;
    const shell = turtleGeometry(!small);
    for (const c of this.cast) {
      c.dir = c.kind === 'whale' ? dir : Math.random() < 0.5 ? 1 : -1;
      if (c.kind === 'turtle') { c.shoal = new Shoal(shell, turtleMaterial(), 1); c.o = c.shoal.mesh; c.o.scale.setScalar(c.size); c.beat = Math.random(); scene.add(c.o); }
    }
    const hues = ['#5fe8c4', '#ffa566', '#7fd4ff', '#ff8d9c'];
    this.jellies = Array.from({ length: 13 }, (_, i) => {
      const o = makeJelly(hues[i % 4]);
      const s = { o, d: 0.6 + (i / 13) * 0.33 + rand(-0.012, 0.012), fx: (i % 2 ? 1 : -1) * rand(0.16, 0.62), z: rand(-7, -1.6), p: rand(0, TAU) };
      o.scale.setScalar(rand(0.7, 1.35)); scene.add(o); return s;
    });
  }
  update(dt, t, ctx) {
    for (const c of this.cast) {
      const y = c.d * ctx.floorY, edge = (ctx.visW / 2) * (1 - c.z / ctx.camZ) + c.size * 0.62;
      const near = Math.abs(y - ctx.camY) < ctx.visH * 1.25;
      if (!near) c.x = null;
      else if (c.x == null) c.x = -c.dir * (edge * 0.72 + (c.lag || 0));
      if (near) { c.x += c.dir * c.v * dt; if (c.x * c.dir > edge + 2) c.x = -c.dir * (edge + 4 + (c.lag || 0)); }
      const yy = near ? y + Math.sin(t * 0.3 + c.d * 40) * 0.35 : 1e4, x = c.x ?? 0;
      c.show = near ? ease(c.show, c.o ? open(ctx, x, yy, c.z, 0.8, 0.45) : open(ctx, x, yy, c.z, c.size * 0.5, c.size * 0.11), dt, ctx) : null;
      const seen = near && c.show > 0.004;
      if (c.o) {
        // Each stroke lifts and pushes the body, then it sinks a little through the glide.
        const k = t / 4.6 + c.beat, push = beat(k - 0.1), nod = beat(k - 0.02);
        c.o.visible = seen; c.shoal.info[2] = c.show; if (seen) c.shoal.flush();
        c.o.position.set(x + c.dir * push * -0.05, yy - push * 0.07, c.z);
        c.o.rotation.set(0.32, c.dir > 0 ? -0.22 : Math.PI + 0.22, 0.05 - nod * 0.07);
        c.o.material.uniforms.uStroke.value = k;
      } else {
        const w = this.whales[c.i];
        w.mesh.visible = seen;
        w.pos.set([x, yy, c.z]); w.rot.set([c.dir > 0 ? 0.12 : Math.PI - 0.12, Math.sin(t * 0.28) * 0.05, 0]); w.info.set([c.size, c.i * 1.4, c.show ?? 1]);
        if (seen) w.flush();
      }
    }
    for (const j of this.jellies) {
      const y = j.d * ctx.floorY;
      const near = Math.abs(y - ctx.camY) < ctx.visH * 1.2;
      j.o.visible = near;
      if (!near) j.show = null;
      else {
        j.o.position.set(j.fx * ctx.visW * (1 - j.z / ctx.camZ) + Math.sin(t * 0.12 + j.p) * 0.6, y + Math.sin(t * 0.24 + j.p) * 0.55, j.z);
        j.show = ease(j.show, open(ctx, j.o.position.x, j.o.position.y - j.o.scale.x * 0.8, j.z, j.o.scale.x * 0.6, j.o.scale.x * 1.4), dt, ctx);
        j.o.userData.show.value = j.show; j.o.visible = j.show > 0.004;
        j.o.rotation.set(Math.sin(t * 0.3 + j.p) * 0.16, 0, Math.cos(t * 0.26 + j.p) * 0.2);
      }
    }
  }
  light(v) { for (const o of [...this.whales.map((w) => w.mesh), ...this.cast.map((c) => c.o)]) if (o) o.material.uniforms.uLight.value = v; }
}

/* ---------- points: bubbles, spray, plankton ---------- */

const bubbleFrag = /* glsl */ `
  varying float vA;
  void main() {
    vec2 q = gl_PointCoord * 2.0 - 1.0; float r = length(q);
    if (r > 1.0) discard;
    float rim = smoothstep(0.62, 0.96, r) * smoothstep(1.0, 0.94, r);
    float spot = smoothstep(0.3, 0.0, length(q - vec2(-0.36, -0.42)));
    float low = smoothstep(0.5, 0.0, length(q - vec2(0.3, 0.45))) * 0.3;
    gl_FragColor = vec4(vec3(0.86, 1.0, 0.95), (rim * 0.75 + spot * 0.95 + low + 0.07) * vA);
    #include <colorspace_fragment>
  }`;

export class Bubbles {
  constructor(scene, n = 190) {
    this.n = n; this.i = 0;
    this.pos = new Float32Array(n * 3).fill(1e4); this.size = new Float32Array(n); this.b = Array.from({ length: n }, () => ({ on: false }));
    const g = new BufferGeometry();
    g.setAttribute('position', this.aPos = new Float32BufferAttribute(this.pos, 3).setUsage(DynamicDrawUsage));
    this.pos = this.aPos.array;
    g.setAttribute('aSize', this.aSize = new Float32BufferAttribute(this.size, 1).setUsage(DynamicDrawUsage));
    this.size = this.aSize.array;
    this.uPx = { value: 900 };
    const m = new ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { ...shared, uPx: this.uPx },
      vertexShader: /* glsl */ `
        attribute float aSize; uniform float uPx, uTime; varying float vA;
        void main() {
          vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv;
          gl_PointSize = max(aSize * uPx / -mv.z, 1.5); vA = smoothstep(0.02, -0.25, position.y);
        }`,
      fragmentShader: bubbleFrag,
    });
    this.points = new Points(g, m); this.points.frustumCulled = false; scene.add(this.points);
    this.clock = 0;
  }
  emit(x, y, z, count = 1, spread = 0.05, big = 1) {
    for (let k = 0; k < count; k++) {
      const b = this.b[(this.i = (this.i + 1) % this.n)];
      b.on = true; b.x = x + rand(-spread, spread); b.y = y + rand(-spread, spread); b.z = z + rand(-spread, spread);
      b.s = rand(0.022, 0.1) * big * (Math.random() < 0.12 ? 1.7 : 1); b.v = 0.55 + b.s * 6; b.p = rand(0, TAU); b.g = 0.15;
    }
  }
  clear() { for (const b of this.b) b.on = false; }
  breathe(dt, x, y, z, speed) {
    this.clock += dt;
    const phase = this.clock % 2.6;
    if (phase < 0.85 && Math.random() < dt * (16 + speed * 5)) this.emit(x, y, z, 1, 0.045);
  }
  update(dt, t, ctx) {
    for (let i = 0; i < this.n; i++) {
      const b = this.b[i];
      if (!b.on) { this.pos[i * 3 + 1] = 1e4; continue; }
      b.g = Math.min(1, b.g + dt * 2.4); b.y += b.v * dt * (0.5 + b.g * 0.5);
      if (b.y > 0.05 || b.y > ctx.camY + ctx.visH) { b.on = false; continue; }
      this.pos[i * 3] = b.x + Math.sin(t * 2.3 + b.p) * 0.06 * b.g; this.pos[i * 3 + 1] = b.y; this.pos[i * 3 + 2] = b.z;
      this.size[i] = b.s * b.g;
    }
    this.aPos.needsUpdate = this.aSize.needsUpdate = true;
  }
}

export class Splash {
  constructor(scene, uPx, n = 170) {
    const v = [], s = [], o = [];
    for (let i = 0; i < n; i++) {
      const a = rand(0, TAU), k = Math.random();
      const out = rand(0.3, 1.9) * (0.35 + k), up = rand(2.2, 6.4) * (1 - k * 0.45);
      v.push(Math.cos(a) * out, up, Math.sin(a) * out * 0.8); s.push(rand(0.025, 0.1) * (1.25 - k * 0.5)); o.push(Math.cos(a) * 0.26, 0, Math.sin(a) * 0.2);
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(o, 3)); g.setAttribute('aV', new Float32BufferAttribute(v, 3)); g.setAttribute('aSize', new Float32BufferAttribute(s, 1));
    this.q = { value: 9 };
    this.points = new Points(g, new ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { uQ: this.q, uPx },
      vertexShader: /* glsl */ `
        attribute vec3 aV; attribute float aSize; uniform float uQ, uPx; varying float vA;
        void main() {
          vec3 p = position + aV * uQ - vec3(0.0, 5.6 * uQ * uQ, 0.0);
          vA = smoothstep(-0.05, 0.05, p.y) * smoothstep(1.35, 0.7, uQ);
          vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = aSize * uPx / -mv.z;
        }`,
      fragmentShader: /* glsl */ `
        varying float vA;
        void main() {
          float r = length(gl_PointCoord * 2.0 - 1.0); if (r > 1.0) discard;
          gl_FragColor = vec4(mix(vec3(0.96, 1.0, 0.98), vec3(0.72, 0.88, 0.84), r), vA * (0.95 - r * 0.35));
          #include <colorspace_fragment>
        }`,
    }));
    this.points.frustumCulled = false; this.points.visible = false; scene.add(this.points);
  }
  fire(x, z) { this.points.position.set(x, 0.02, z); this.q.value = 0; this.points.visible = true; }
  update(dt) { if (this.points.visible) { this.q.value += dt; if (this.q.value > 1.4) this.points.visible = false; } }
}

// The puff of silt his boots kick up on landing: quick at first, then it hangs, spreads and fades.
export class Silt {
  constructor(scene, uPx, n = 80) {
    const v = [], s = [], o = [];
    for (let i = 0; i < n; i++) {
      const a = rand(0, TAU), out = rand(0.2, 1) * (0.4 + Math.random() * 0.6);
      v.push(Math.cos(a) * out, rand(0.03, 0.42) * (1.2 - out), Math.sin(a) * out * 0.7); s.push(rand(0.16, 0.42)); o.push(Math.cos(a) * 0.16, 0.05, Math.sin(a) * 0.14);
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(o, 3)); g.setAttribute('aV', new Float32BufferAttribute(v, 3)); g.setAttribute('aSize', new Float32BufferAttribute(s, 1));
    this.q = { value: 9 };
    this.points = new Points(g, new ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { ...shared, uQ: this.q, uPx },
      vertexShader: /* glsl */ `
        attribute vec3 aV; attribute float aSize; uniform float uQ, uPx, uLamp; uniform vec3 uLampPos; varying float vA, vL;
        void main() {
          float k = 1.0 - exp(-uQ * 1.9);
          vec4 w = modelMatrix * vec4(position + aV * k, 1.0), mv = viewMatrix * w;
          vA = smoothstep(0.0, 0.15, uQ) * smoothstep(3.4, 0.5, uQ);
          vL = 0.3 + uLamp * 0.9 * exp(-length(w.xyz - uLampPos - vec3(0.0, -1.6, 0.4)) * 0.8);
          gl_Position = projectionMatrix * mv; gl_PointSize = aSize * (0.5 + 1.1 * k) * uPx / -mv.z;
          // Sorted a little nearer than it is, so the sand never slices a puff in half.
          vec4 near = projectionMatrix * (mv + vec4(0.0, 0.0, 0.35, 0.0)); gl_Position.z = near.z / near.w * gl_Position.w;
        }`,
      fragmentShader: /* glsl */ `
        varying float vA, vL;
        void main() {
          float r = length(gl_PointCoord * 2.0 - 1.0); if (r > 1.0) discard;
          gl_FragColor = vec4(vec3(0.5, 0.46, 0.24) * vL, vA * 0.2 * (1.0 - r * r) * (1.0 - r * r));
          #include <colorspace_fragment>
        }`,
    }));
    this.points.frustumCulled = false; this.points.visible = false; scene.add(this.points);
  }
  fire(x, y, z) { this.points.position.set(x, y, z); this.q.value = 0; this.points.visible = true; }
  update(dt) { if (this.points.visible) { this.q.value += dt; if (this.q.value > 3.4) this.points.visible = false; } }
}

export function makePlankton(uPx, n) {
  const r = [], s = [];
  for (let i = 0; i < n; i++) { r.push(Math.random(), Math.random(), Math.random()); s.push(rand(0.012, 0.042)); }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(r, 3)); g.setAttribute('aSize', new Float32BufferAttribute(s, 1));
  const p = new Points(g, new ShaderMaterial({
    transparent: true, depthWrite: false, blending: AdditiveBlending, uniforms: { ...shared, uPx },
    vertexShader: /* glsl */ `
      attribute float aSize; uniform float uPx, uTime, uLamp, uFloorY; uniform vec3 uCam, uLampPos; varying float vA; varying vec3 vC;
      void main() {
        vec3 box = vec3(20.0, 13.0, 13.0);
        vec3 q = fract(position + vec3(uTime * 0.006, -uTime * 0.004, 0.0) - vec3(0.0, uCam.y, 0.0) / box) - 0.5;
        vec3 w = vec3(0.0, uCam.y, uCam.z - 9.5) + q * box;
        w.x += sin(uTime * 0.4 + position.y * 40.0) * 0.12;
        vec4 mv = viewMatrix * vec4(w, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = clamp(aSize * uPx / -mv.z, 1.0, 9.0);
        float edge = smoothstep(0.5, 0.38, abs(q.y)) * smoothstep(0.5, 0.3, abs(q.z));
        float l = uLamp * exp(-length(w - uLampPos) * 0.55) * 2.4;
        vA = edge * smoothstep(-0.2, -1.4, w.y) * (0.3 + l);
        vC = mix(vec3(0.62, 0.92, 0.78), vec3(1.0, 0.82, 0.55), clamp(l, 0.0, 1.0));
      }`,
    fragmentShader: /* glsl */ `
      varying float vA; varying vec3 vC;
      void main() { float r = length(gl_PointCoord * 2.0 - 1.0); gl_FragColor = vec4(vC, vA * smoothstep(1.0, 0.1, r));
        #include <colorspace_fragment>
      }`,
  }));
  p.frustumCulled = false;
  return p;
}
