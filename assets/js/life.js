// Things that move on their own: fish, bubbles, plankton, spray.
import {
  Mesh, Points, BufferGeometry, Float32BufferAttribute, InstancedBufferGeometry, InstancedBufferAttribute,
  DynamicDrawUsage, ShaderMaterial, AdditiveBlending,
} from '../vendor/vendor.js';
import { shared, seaChunk } from './sea.js';
import { makeJelly } from './models.js';
import { lettering, FACE } from './lettering.js';
import { Wary, MANNERS, soft } from './swim.js';
import { fishGeometry, fishMaterial, spellerMaterial, whaleGeometry, whaleMaterial, turtleGeometry, turtleMaterial, beat } from './animals.js';

const rand = (a, b) => a + Math.random() * (b - a);
const TAU = Math.PI * 2;
const BEAT = TAU * 4; // tail beats are counted up to here and start again, without a jump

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
    this.info = new Float32Array(count * 4).fill(1); // size, tail beat, how much shows, brightness
    this.aPos = new InstancedBufferAttribute(this.pos, 3).setUsage(DynamicDrawUsage);
    this.aRot = new InstancedBufferAttribute(this.rot, 3).setUsage(DynamicDrawUsage);
    this.aInfo = new InstancedBufferAttribute(this.info, 4).setUsage(DynamicDrawUsage);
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
    const add = (geo, mat, groups, manners) => {
      const shoal = new Shoal(geo, mat, groups.reduce((s, q) => s + q.n, 0)); let id = 0;
      shoal.wary = new Wary(shoal.count, manners);
      for (const q of groups) {
        // A school is long and lens-shaped, thickest in the middle.
        const fish = Array.from({ length: q.n }, () => { const u = rand(-1, 1), thick = 0.35 + 0.65 * Math.sqrt(1 - u * u); return { x: u * q.spread, y: rand(-1, 1) * q.spread * 0.36 * thick, z: rand(-1, 1) * q.spread * 0.5 * thick, s: q.size * rand(0.82, 1.18), p: rand(0, TAU), w: rand(0.7, 1.3), id: id++, beat: rand(0, BEAT), rate: rand(7.6, 10.4) }; });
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
    ], MANNERS.menhaden);
    add(fishGeometry('bass', detail), this.mats.bass, [0.09, 0.12, 0.19, 0.22, 0.31, 0.34, 0.45].map((d) => ({ d: d + rand(-0.015, 0.015), n: 1 + Math.floor(Math.random() * 3), size: rand(1.0, 1.5), spread: 1.7, z: rand(-5, -2.2), v: rand(0.45, 0.8) })), MANNERS.bass);
    add(fishGeometry('lantern', detail), this.mats.lantern, [0.62, 0.7, 0.76, 0.83, 0.9].map((d) => ({ d: d + rand(-0.02, 0.02), n: Math.round(20 * k), size: 0.36, spread: 2.6, z: rand(-6, -2.5), v: rand(0.3, 0.5) })), MANNERS.lantern);
  }
  update(dt, t, ctx) {
    const half = ctx.visW / 2;
    for (const s of this.shoals) { s.used = 0; s.wary.begin(ctx.pointer, ctx.camZ, ctx.camY); }
    for (const g of this.groups) {
      const y = g.d * ctx.floorY;
      const edge = half * (1 + -g.z / ctx.camZ) + g.spread + 1.5;
      g.x += g.dir * g.v * dt;
      if (g.x * g.dir > edge) { g.dir *= Math.random() < 0.5 ? -1 : 1; g.x = -g.dir * edge; }
      // Only what is near the frame gets worked out and drawn.
      if (Math.abs(y - ctx.camY) > ctx.visH * 0.5 * (1 - g.z / ctx.camZ) + g.spread + 1) { if (g.seen) { g.seen = false; for (const f of g.fish) g.shoal.wary.forget(f.id); } continue; }
      g.seen = true;
      const { pos, rot, info, wary } = g.shoal, q = g.phase, tight = 0.86 + 0.24 * Math.sin(t * 0.21 + q * 2) + 0.08 * Math.sin(t * 0.53 + q);
      const count = Math.max(1, Math.round(g.n * this.share));
      for (let i = 0; i < g.n; i++) {
        const f = g.fish[i], extra = i >= count; if (extra && (f.show ?? 0) < 0.004) continue;
        const a = g.shoal.used++;
        // Each fish follows the leader's track, as far behind in time as it is in space.
        const late = t + (f.x * g.dir) / g.v * 0.55 + 0.25 * Math.sin(f.p * 3), wy = 0.31, wz = 0.24;
        const own = t * (0.5 + 0.25 * f.w) + f.p;
        let x = g.x + f.x * (2 - tight) + Math.sin(own) * 0.22, yy = y + Math.sin(late * wy + q) * 0.32 + f.y * tight + Math.sin(own * 1.3 + 1) * 0.1;
        let z = g.z + Math.sin(late * wz + q * 1.7) * 0.8 + f.z * tight + Math.cos(own * 0.9) * 0.12;
        const pitch = (Math.cos(late * wy + q) * 0.32 * wy + Math.cos(own * 1.3 + 1) * 0.03) / (g.v + 0.35), turn = (-Math.cos(late * wz + q * 1.7) * 0.8 * wz + Math.sin(own * 0.9) * 0.06) / g.v;
        // Heading, nose up or down, and the curve of the body through the turn.
        let yaw = g.dir > 0 ? turn : Math.PI - turn, nose = Math.max(-0.3, Math.min(0.3, pitch)), bend = Math.sin(late * wz + q * 1.7) * 0.3 * g.dir, work = 1;
        // The pointer can send it off that course for a while.
        if (!ctx.still && wary.follow(f.id, x, yy, z, yaw, nose, g.v, dt)) { x = wary.x[f.id]; yy = wary.y[f.id]; z = wary.z[f.id]; yaw = wary.yaw[f.id]; nose = wary.pitch[f.id]; bend = bend * 0.4 + wary.bend(f.id); work = wary.effort(f.id, g.v); }
        pos[a * 3] = x; pos[a * 3 + 1] = yy; pos[a * 3 + 2] = z;
        rot[a * 3] = yaw; rot[a * 3 + 1] = nose; rot[a * 3 + 2] = bend;
        f.show = ease(f.show, extra ? 0 : open(ctx, x, yy, z, f.s * 0.5, f.s * 0.2), dt, ctx);
        f.beat = (f.beat + dt * f.rate * work) % BEAT;
        info[a * 4] = f.show > 0.004 ? f.s : 0; info[a * 4 + 1] = f.beat; info[a * 4 + 2] = f.show;
      }
    }
    for (const s of this.shoals) { s.mesh.geometry.instanceCount = s.used; s.mesh.visible = s.used > 0; if (s.used) s.flush(); }
  }
  light(v) { for (const m of Object.values(this.mats)) m.uniforms.uLight.value = v; }
}

/* ---------- the school that spells ---------- */

// A few fish that don't spell anything. They loop slowly around the word in ones, twos and threes, and keep well clear of it.
class Strays {
  constructor(small) {
    this.groups = (small ? [2, 2, 1] : [3, 2, 2, 1, 1, 1]).map((n) => ({ n, on: false, x: 0, y: 0, w: 1, h: 0.3, q: rand(0, TAU), p: rand(0, TAU), way: Math.random() < 0.5 ? -1 : 1 }));
    this.f = this.groups.flatMap((g) => Array.from({ length: g.n }, () => ({
      g, size: rand(0.13, 0.23), pace: rand(0.3, 0.55), p: rand(0, TAU), side: rand(0, TAU), show: 0, tone: rand(0.74, 0.86), beat: rand(0, BEAT), rate: rand(6, 9), lead: null, to: null, fresh: true,
    })));
    this.n = this.f.length; this.swim = new Wary(this.n, MANNERS.strays);
    this.apart = small ? 0.5 : 1; // on a phone they have to share the open water
    this.keep = new Float32Array(4 * 40); this.kept = 0; this.fixed = 0; this.next = rand(9, 15); this.word = null;
  }
  // How far a point is from everything it must stay out of, and which way is out.
  room(x, y) {
    let best = 9; const k = this.keep; this.outX = 0; this.outY = 1;
    for (let i = 0; i < this.kept; i += 4) {
      const dx = Math.max(k[i] - x, 0, x - k[i + 2]), dy = Math.max(k[i + 1] - y, 0, y - k[i + 3]); let d = Math.hypot(dx, dy);
      if (d > 0) { if (d < best) { best = d; this.outX = (x < k[i] ? -dx : dx) / d; this.outY = (y < k[i + 1] ? -dy : dy) / d; } continue; }
      // Inside: out by the nearest side.
      const l = x - k[i], b = y - k[i + 1], r = k[i + 2] - x, t = k[i + 3] - y; d = Math.min(l, b, r, t);
      if (-d < best) { best = -d; this.outX = d === l ? -1 : d === r ? 1 : 0; this.outY = this.outX ? 0 : d === b ? -1 : 1; }
    }
    return best;
  }
  put(l, b, r, t) { const k = this.keep, i = this.kept; if (i + 4 > k.length) return; k[i] = l; k[i + 1] = b; k[i + 2] = r; k[i + 3] = t; this.kept += 4; }
  // Notes what is in the way, measured from the middle of the word: its letters, the text and buttons around it, and the diver.
  survey(shape, s, ctx) {
    this.kept = 0;
    let m = shape.cap * s.w * 0.5 + 0.1; for (const [l, b, r, t] of shape.boxes) this.put(l * s.w - m, b * s.w - m, r * s.w + m, t * s.w + m);
    m = 0.14; const u = ctx.visW; for (const [l, b, r, t] of s.keep) this.put(l * u - m, b * u - m, r * u + m, t * u + m);
    this.fixed = this.kept;
  }
  diver(s, ctx) { this.kept = this.fixed; const x = ctx.diver.x - s.x, y = ctx.diver.y - s.y; this.put(x - 0.95, y - 1.35, x + 0.95, y + 1.2); this.put(x - 0.4, y, x + 0.75, y + 9); }
  // How far a group can roam from a spot before something is in the way.
  reach(x, y, dx, dy, most) { let k = 0; while (k < most && this.room(x + dx * (k + 0.15), y + dy * (k + 0.15)) > 0.12) k += 0.15; return k; }
  clear(x, y, X, Y) { for (let k = 0; k <= 1; k += 0.05) if (this.room(x + (X - x) * k, y + (Y - y) * k) < 0.1) return false; return true; }
  // Finds each group a stretch of open water, the nearer the word the better. Any without room sit this one out.
  settle(s, ctx) {
    const W = ctx.visW / 2, H = ctx.visH / 2, Y = s.rest * ctx.visH; // where the word sits once the page has stopped
    for (const g of this.groups) { g.was = g.on; g.wx = g.x; g.wy = g.y; g.on = false; }
    for (const g of this.groups) {
      const need = 0.16 + g.n * 0.05; let best = -9;
      for (let i = 0; i < 100; i++) {
        // Where it is now counts for something, so it only moves for a better place.
        const here = !i && g.was; let x = here ? g.wx : rand(-W, W) - s.x; const y = here ? g.wy : rand(-H, H) * 0.96 - Y, v = this.room(x, y); if (v < need) continue;
        // Up to a little way out of the frame at the sides.
        const l = Math.min(this.reach(x, y, -1, 0, 1.3), x + s.x + W + 0.25), r = Math.min(this.reach(x, y, 1, 0, 1.3), W + 0.25 - x - s.x), w = (l + r) / 2; if (w < 0.3) continue;
        x += (r - l) / 2; let near = 9; for (const o of this.groups) if (o.on) near = Math.min(near, Math.hypot((o.x - x) / (o.w + w), (o.y - y) / 1.2)); if (near < this.apart) continue;
        const score = Math.min(w, 1.2) + Math.min(v, 0.7) - 0.3 * Math.hypot(x, y) + rand(0, 0.4) + (here ? 0.3 : 0);
        if (score > best) { best = score; g.on = true; g.x = x; g.y = y; g.w = Math.min(w, 1.25) - 0.05; g.h = Math.min(v, 0.75) - 0.05; }
      }
    }
    // Fish whose group found no room join one that did.
    const some = this.groups.filter((g) => g.on);
    for (const f of this.f) if (!f.g.on) { const g = some.filter((q) => this.many(q) < 3).sort((a, b) => this.many(a) - this.many(b))[0]; if (g) { f.g = g; f.fresh = true; } }
    for (const f of this.f) f.lead = this.f.find((q) => q.g === f.g);
  }
  many(g) { let n = 0; for (const f of this.f) if (f.g === g) n++; return n; }
  // Puts a fish somewhere in its group's stretch of water.
  drop(i, f, ctx) {
    const { g } = f, z = rand(-1.1, 0.3), k = 1 - z / ctx.camZ; let x = g.x, y = g.y;
    for (let n = 0; n < 12; n++) { const u = g.x + rand(-1, 1) * g.w, v = g.y + rand(-1, 1) * g.h * 0.8; if (this.room(u, v) > 0.12) { x = u; y = v; break; } }
    this.swim.place(i, x * k, y * k, z, (Math.random() < 0.5 ? 0 : Math.PI) + rand(-0.5, 0.5), 0, f.pace); f.fresh = false; f.to = null;
  }
  update(dt, t, ctx, s, shape, word, shoal, from) {
    const { swim } = this, near = shape && s.keep.length > 0;
    if (near) {
      const key = word + shape.size.toFixed(4) + ctx.visW.toFixed(2);
      if (key !== this.word) { this.word = key; this.survey(shape, s, ctx); this.diver(s, ctx); this.settle(s, ctx); } else this.diver(s, ctx);
      // Now and then one leaves its group and joins another.
      if (!ctx.still && (this.next -= dt) < 0) {
        this.next = rand(9, 16);
        const out = this.f.filter((f) => f.g.on && f.lead !== f && this.many(f.g) > 1), f = out[(Math.random() * out.length) | 0];
        const to = f && this.groups.filter((g) => g.on && g !== f.g && this.many(g) < 3); if (to?.length) f.to = to[(Math.random() * to.length) | 0];
      }
    }
    swim.begin(ctx.pointer, ctx.camZ, -s.y);
    this.f.forEach((f, i) => {
      let g = f.g; const k = 1 - swim.z[i] / ctx.camZ, x = swim.x[i] / k, y = swim.y[i] / k, room = near ? this.room(x, y) : 9, ox = this.outX, oy = this.outY;
      let show = near && g.on && room > -0.06 && !f.fresh ? 1 : 0, leave = 0;
      if (f.to && near) {
        // Straight over there if the way is clear. If not, off out of the side of the frame, to turn up again beyond the word.
        if (!f.to.on) f.to = null;
        else if (this.clear(x, y, f.to.x, f.to.y)) { f.g = g = f.to; f.lead = this.f.find((q) => q.g === g && q !== f) || f; f.to = null; }
        else { leave = x + s.x < 0 ? -1 : 1; if (Math.abs(x + s.x) > ctx.visW / 2 + 0.3 || room < 0.02) show = 0; if (f.show < 0.01) { f.g = g = f.to; f.lead = this.f.find((q) => q.g === g && q !== f) || f; f.fresh = true; } }
      }
      // After a new word its stretch may be somewhere else. It swims there if it can, or slips away and turns up there if not.
      if (near && g.on && !f.fresh && !leave && Math.hypot(x - g.x, y - g.y) > g.w + 0.4 && !this.clear(x, y, g.x, g.y)) { f.fresh = true; show = 0; }
      if (near && g.on && (f.show < 0.01 && (f.fresh || !show) || (ctx.still && (room < 0 || Math.abs(x - g.x) > g.w + 0.1 || Math.abs(y - g.y) > g.h + 0.1)))) { this.drop(i, f, ctx); show = 1; }
      if (!ctx.still) {
        let vx, vy, vz; const j = this.f.indexOf(f.lead);
        if (leave) { vx = leave * f.pace * 1.6; vy = 0; vz = 0; } else if (j === i || j < 0) {
          // A leader follows a loop that never repeats: along its stretch of water, round, and back a little higher or lower.
          g.q += dt * g.way * (f.pace / Math.max(0.5, g.w)) * (0.9 + 0.35 * Math.sin(t * 0.23 + g.p) + 0.2 * Math.sin(t * 0.61 + g.p * 2));
          const X = g.x + Math.cos(g.q) * g.w * (0.8 + 0.2 * Math.sin(t * 0.17 + g.p)), Y = g.y + Math.sin(g.q * 0.7 + g.p) * g.h * 0.7, Z = -0.4 + Math.sin(g.q) * 0.55;
          const dx = X * k - swim.x[i], dy = Y * k - swim.y[i], dz = Z - swim.z[i], d = Math.hypot(dx, dy, dz) || 1, v = f.pace * Math.min(1.5, 0.35 + d * 1.4); vx = (dx / d) * v; vy = (dy / d) * v; vz = (dz / d) * v;
        } else {
          // The others keep it company, each a little to one side.
          const a = f.side + t * 0.17, yaw = swim.yaw[j], v = swim.speed[j], tx = swim.x[j] + Math.cos(a) * 0.3 - Math.cos(yaw) * 0.22, ty = swim.y[j] + Math.sin(a * 1.3) * 0.17, tz = swim.z[j] + Math.sin(a) * 0.35 + Math.sin(yaw) * 0.22;
          vx = Math.cos(yaw) * v + (tx - swim.x[i]) * 0.9; vy = (ty - swim.y[i]) * 0.7; vz = -Math.sin(yaw) * v + (tz - swim.z[i]) * 0.9;
          const l = Math.hypot(vx, vy, vz), most = f.pace * 1.9; if (l > most) { vx *= most / l; vy *= most / l; vz *= most / l; }
        }
        swim.state[i] = 1; swim.count++; swim.notice(i, s.x + swim.x[i], swim.y[i], swim.z[i], dt);
        swim.flee(i, vx, vy, vz, dt, room, ox, oy);
      }
      f.show = ctx.still ? show : f.show + Math.max(-dt * 3, Math.min(dt * 1.1, show - f.show));
      f.beat = (f.beat + dt * f.rate * swim.effort(i, f.pace)) % BEAT;
      const a = from + i, { pos, rot, info } = shoal;
      pos[a * 3] = s.x + swim.x[i]; pos[a * 3 + 1] = ctx.camY + s.y + swim.y[i]; pos[a * 3 + 2] = swim.z[i];
      rot[a * 3] = swim.yaw[i]; rot[a * 3 + 1] = swim.pitch[i]; rot[a * 3 + 2] = swim.bend(i);
      info[a * 4] = f.show > 0.004 ? f.size : 0; info[a * 4 + 1] = f.beat; info[a * 4 + 2] = f.show; info[a * 4 + 3] = f.tone;
    });
  }
}

// A few that swim right through the word, in ones, twos and threes: in front of the letters or behind them, and sometimes
// once around a letter on the way. Never many at a time, so the word stays easy to read.
class Crossers {
  constructor(small) {
    this.parties = (small ? [2] : [3, 2]).map((most, i) => ({ most, n: 0, on: false, wait: i * 4, way: Math.random() < 0.5 ? -1 : 1, u: 0, word: null }));
    this.f = this.parties.flatMap((g) => Array.from({ length: g.most }, (_, j) => ({
      g, late: j * (small ? rand(0.36, 0.5) : rand(0.48, 0.62)), up: j ? (j % 2 ? 1 : -1) * rand(0.09, 0.15) : 0, size: small ? rand(0.17, 0.21) : rand(0.24, 0.31), p: rand(0, TAU), show: 0, tone: rand(0.66, 0.76), beat: rand(0, BEAT), rate: rand(6, 8.5),
    })));
    this.n = this.f.length; this.swim = new Wary(this.n, MANNERS.strays); this.at = [0, 0, 0];
  }
  // Picks a way through: which side from, how high, in front or behind, and whether to circle a letter.
  start(g, s, shape, word, ctx) {
    let low = 9, high = -9; for (const b of shape.boxes) { low = Math.min(low, b[1]); high = Math.max(high, b[3]); }
    const tall = (high - low) * s.w, b = shape.boxes[(Math.random() * shape.boxes.length) | 0], round = Math.random() < 0.5;
    g.on = true; g.word = word; g.u = 0; g.way = -g.way; g.n = 1 + ((Math.random() * g.most) | 0); g.p = rand(0, TAU); g.v = rand(0.72, 0.98);
    g.side = ctx.visW / 2 + 0.4; g.y = low * s.w + tall * rand(0.25, 0.75); g.lean = tall * rand(-0.22, 0.22); g.wide = s.w; g.mid = s.x;
    g.z = round || Math.random() < 0.5 ? 0.42 : -0.35;
    g.cx = s.x + ((b[0] + b[2]) / 2) * s.w; g.r = round ? Math.min(0.75, Math.max(0.36, ((b[2] - b[0]) / 2) * s.w + 0.1)) : 0;
    g.far = g.side * 2 + TAU * g.r;
  }
  // Where a party is after swimming this far: across and up as seen on the screen, and how deep.
  track(g, u, s, ctx) {
    const to = g.cx * g.way + g.side, a = g.r ? Math.min(TAU, Math.max(0, (u - to) / g.r)) : 0;
    const x = g.way * (u - a * g.r - g.side + Math.sin(a) * g.r), q = Math.max(-0.6, Math.min(0.6, (x - g.mid) / g.wide));
    const y = g.y + g.lean * q * 2 + Math.sin(x * 1.3 + g.p) * 0.07;
    // Behind the diver, whichever side of the letters it was on.
    const d = Math.hypot(Math.max(0, Math.abs(x - ctx.diver.x) - 0.95), Math.max(0, Math.abs(y + s.y - ctx.diver.y) - 1.35));
    this.at[0] = x; this.at[1] = y; this.at[2] = g.z - g.r * (1 - Math.cos(a)); this.at[2] += (Math.min(this.at[2], -1.5) - this.at[2]) * (1 - soft(d / 1.6));
    return this.at;
  }
  update(dt, t, ctx, s, shape, word, ready, shoal, from) {
    const { swim } = this;
    if (!ctx.still) for (const g of this.parties) {
      if (g.on) { g.u += dt * g.v * (1 + 0.2 * Math.sin(t * 0.9 + g.p)); if (g.u > g.far + 1.2) { g.on = false; g.wait = rand(1.5, 4.5); } }
      else if (shape && ready && (g.wait -= dt) < 0) this.start(g, s, shape, word, ctx);
    }
    swim.begin(ctx.pointer, ctx.camZ, 0);
    this.f.forEach((f, i) => {
      const { g } = f, j = i - this.f.findIndex((q) => q.g === g), a = from + i, { pos, rot, info } = shoal;
      // Paused, they wait where they are, unless the word has changed under them.
      const show = g.on && j < g.n && shape && (!ctx.still || word === g.word) ? 1 : 0;
      f.show = ctx.still ? show : f.show + Math.max(-dt * 2.5, Math.min(dt * 2.5, show - f.show));
      if (f.show < 0.004 || !g.on) { f.show = 0; info[a * 4] = 0; if (swim.state[i]) swim.forget(i); return; }
      const u = g.u - f.late; let [x, y, z] = this.track(g, u + 0.05, s, ctx); const X = x, Y = y, Z = z; [x, y, z] = this.track(g, u, s, ctx);
      const k = 1 - z / ctx.camZ, own = Math.sin(t * 0.7 + f.p) * 0.03, turn = g.r && Math.abs(z - g.z) > 0.01 ? (g.v / g.r) * -0.07 : 0;
      let yaw = Math.atan2(z - Z, X - x), nose = Math.max(-0.35, Math.min(0.35, Math.atan2(Y - y, Math.hypot(X - x, Z - z)))), bend = turn * g.way, work = 1;
      x *= k; y = (s.y + y + f.up + own) * k; z += f.up * 0.6;
      if (!ctx.still && swim.follow(i, x, y, z, yaw, nose, g.v, dt)) { x = swim.x[i]; y = swim.y[i]; z = swim.z[i]; yaw = swim.yaw[i]; nose = swim.pitch[i]; bend = swim.bend(i); work = swim.effort(i, g.v); }
      f.beat = (f.beat + dt * f.rate * work) % BEAT;
      pos[a * 3] = x; pos[a * 3 + 1] = ctx.camY + y; pos[a * 3 + 2] = z;
      rot[a * 3] = yaw; rot[a * 3 + 1] = nose; rot[a * 3 + 2] = bend;
      info[a * 4] = f.size; info[a * 4 + 1] = f.beat; info[a * 4 + 2] = f.show; info[a * 4 + 3] = f.tone;
    });
  }
}

export class SpellingSchool {
  constructor(scene, small) {
    const n = (this.n = small ? 1000 : 1300), vary = (this.vary = small ? 0.45 : 1);
    this.mat = spellerMaterial();
    this.strays = new Strays(small); this.crossers = new Crossers(small); this.wary = new Wary(n, MANNERS.letters);
    this.shoal = new Shoal(fishGeometry('menhaden', 0), this.mat, n + this.strays.n + this.crossers.n);
    scene.add(this.shoal.mesh);
    this.f = Array.from({ length: n }, () => ({
      x: rand(-7, 7), y: rand(-3, 3), z: rand(-4, 0), vx: 0, vy: 0, vz: 0, s: 0.2, yaw: 0, pitch: 0, p: rand(0, TAU), r: rand(0.55, 1), w: rand(0.8, 1.25), h: rand(-1, 1), slot: -1, side: 1, wait: 0, show: 1,
      beat: rand(0, BEAT), rate: rand(5.6, 10.8), tone: 0.96 + rand(-0.12, 0.1) * vary, // tail timing and brightness, a little different for each
    }));
    this.word = null; this.now = null; this.clock = 0; this.turn = 1; this.asleep = false;
    this.cache = new Map(); this.words = []; this.tall = 0.4; this.job = null;
    this.wave = 9; this.lull = 5; // the ripple: how long it has been running, and how long until the next
  }
  spell(word) { this.word = word; }
  // The words to get ready, and the shape of the box they have to fit.
  plan(words, tall) {
    this.words = words; if (tall > 0) this.tall = tall;
    this.face = document.fonts.check(FACE) ? 1 : 0; // the letters change shape once their font arrives
    if (this.cache.size > 40) this.cache.clear();
  }
  key(word) { return `${word}|${this.tall.toFixed(3)}|${this.face}`; }
  // Works on the next word for a few milliseconds. Returns false once they are all done.
  work(ms) {
    if (!this.face) return false;
    const end = performance.now() + ms;
    do {
      if (!this.job) {
        const word = this.words.find((q) => !this.cache.has(this.key(q))); if (!word) return false;
        this.job = { key: this.key(word), run: lettering(word, this.n, this.tall, this.vary) };
      }
      const r = this.job.run.next(); if (r.done) { this.cache.set(this.job.key, r.value); this.job = null; }
    } while (performance.now() < end);
    return true;
  }
  shape(word) {
    const key = this.key(word);
    if (!this.cache.has(key)) { const run = lettering(word, this.n, this.tall, this.vary); let r; do r = run.next(); while (!r.done); this.cache.set(key, r.value); }
    return this.cache.get(key);
  }
  // Gives every place in the letters to a fish already on that side of the word. The few left over leave by the nearest side.
  assign(shape, fresh) {
    // Whoever was off dodging the pointer carries on from there.
    const w = this.wary;
    this.f.forEach((f, i) => {
      if (!w.state[i]) return;
      const v = w.speed[i]; f.x = w.x[i]; f.y = w.y[i]; f.z = w.z[i]; f.yaw = w.yaw[i]; f.pitch = w.pitch[i];
      f.vx = Math.cos(f.yaw) * v; f.vy = Math.sin(f.pitch) * v; f.vz = -Math.sin(f.yaw) * v; w.forget(i);
    });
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
      for (const f of this.f) { f.x = rand(-1, 1) * visW * 0.7; f.z = rand(-5, -1); f.y = s.free * (1 - f.z / ctx.camZ) + rand(-1, 1) * Math.min(1, s.h * 0.3); f.vx = f.vy = f.vz = 0; f.slot = -1; f.show = 1; }
    }
    const word = s.active ? this.word : null, shape = word ? this.shape(word) : null;
    if (shape && (word !== this.now || this.fit !== shape)) this.assign(shape, !this.now || word === this.now);
    this.now = word; this.fit = shape; this.clock += dt;
    // Now and then a faint ripple runs through the word.
    this.wave += dt / 2.8; if (this.wave > 1.2 && (this.lull -= dt) < 0) { this.wave = -0.2; this.lull = rand(6, 12); this.way = Math.random() < 0.5 ? -1 : 1; }
    const front = (this.wave - 0.5) * (this.way || 1), len = shape ? shape.size * s.w : 0;
    const { pos, rot, info } = this.shoal;
    const step = Math.min(dt, 0.033);
    const { wary } = this;
    // The pointer disturbs about a letter's width of a word, and more of a loose school.
    wary.begin(ctx.pointer, ctx.camZ, 0, shape ? Math.min(1.7, shape.letter * s.w * 1.1) : 2.4);
    // The school travels with its place on the page, so it never trails across the text below.
    const carry = this.home == null || Math.abs(s.y - this.home) > visH ? 0 : s.y - this.home, room = Math.min(1, s.h * 0.3);
    this.home = s.y;
    this.f.forEach((f, i) => {
      f.y += carry; wary.y[i] += carry;
      const q = shape && f.slot >= 0 ? shape.points[f.slot] : null, loose = shape && this.clock < f.wait;
      let tx, ty, tz, ts, stiff, damp, show = 1, tilt = 0, face = 0, swell = 0;
      if (q) {
        // Each drifts a little around its place, less on the edges so the outline stays crisp.
        const go = ctx.still ? 0 : len * (q[4] ? 0.07 : 0.17) * this.vary, a = Math.sin(t * (0.5 + 0.4 * f.w) + f.p), b = Math.cos(t * (0.8 + 0.3 * f.r) + f.p * 3);
        const u = (q[0] - front) / 0.07; swell = u * u < 9 && !ctx.still ? Math.exp(-u * u) : 0;
        tx = s.x + q[0] * s.w + a * go; ty = s.y + q[1] * s.w + b * go * 0.5 + swell * len * 0.16; tz = 0.1 + f.h * 0.05; ts = q[2] * s.w; stiff = 44 * f.w; damp = 1.85 * Math.sqrt(stiff);
        tilt = q[3] + (ctx.still ? 0 : b * 0.04 + swell * 0.1); face = (q[5] ? Math.PI : 0) + f.h * 0.16;
      } else if (shape) {
        // No place in this word: out to the side and gone.
        tx = s.x + f.side * (s.w * 0.5 + 1.8 + f.r); ty = s.y + f.h * s.h * 0.4; tz = -1.5; ts = 0.2; stiff = 7; damp = 4.4; show = 0;
      } else {
        // A loose school in open water.
        const a = t * 0.42 * f.w + f.p, R = Math.min(visW * 0.3, 3.4) * f.r + 0.4;
        tx = Math.cos(a) * R; tz = -2.4 + Math.sin(a) * R * 0.5; ts = 0.27;
        // Further back than the word, so lower or higher to match, or they would drift over the heading.
        ty = s.free * (1 - tz / ctx.camZ) + Math.sin(a * 2 + f.p) * 0.2 + f.h * room; stiff = 3.4 * f.w; damp = 2.6;
      }
      if (ctx.still) { f.x = tx; f.y = ty; f.z = tz; f.s = ts; f.show = show; f.yaw = face; f.pitch = tilt; f.vx = f.vy = f.vz = 0; }
      if (loose) {
        // Between words the school breaks up and swirls for a moment.
        const u = (f.x - s.x) / (s.w * 0.5), v = (f.y - s.y) / (s.h * 0.5), go = Math.min(1, step * 9);
        f.vx += ((-v * 2.3 + Math.cos(f.p * 3) * 0.9) * this.turn - f.vx) * go; f.vy += ((u * 1.5 + Math.sin(f.p * 5) * 0.7) * this.turn - f.vy) * go; f.vz += (Math.sin(f.p * 7) * 1.4 - f.vz) * go;
      } else {
        f.vx += ((tx - f.x) * stiff - f.vx * damp) * step;
        f.vy += ((ty - f.y) * stiff - f.vy * damp) * step;
        f.vz += ((tz - f.z) * stiff - f.vz * damp) * step;
      }
      f.x += f.vx * step; f.y += f.vy * step; f.z += f.vz * step;
      f.s += (ts - f.s) * Math.min(1, step * 7);
      f.show += Math.max(-step * 1.5, Math.min(step * 3.5, show - f.show));
      const sp = Math.hypot(f.vx, f.vz), home = q && sp < 0.6 && !loose;
      let da = (home ? face : Math.atan2(-f.vz, f.vx)) - f.yaw; da -= Math.round(da / TAU) * TAU;
      f.yaw += da * Math.min(1, step * 11);
      f.pitch += ((home ? tilt : Math.max(-0.7, Math.min(0.7, Math.atan2(f.vy, sp + 0.4)))) - f.pitch) * Math.min(1, step * 9);
      f.beat = (f.beat + step * f.rate * (1 + Math.min(1.2, sp * 0.4))) % BEAT;
      let bend = 0;
      if (!ctx.still && !loose && (q || !shape) && wary.follow(i, f.x, f.y, f.z, f.yaw, f.pitch, sp, step)) {
        pos[i * 3] = wary.x[i]; pos[i * 3 + 1] = camY + wary.y[i]; pos[i * 3 + 2] = wary.z[i]; rot[i * 3] = wary.yaw[i]; rot[i * 3 + 1] = wary.pitch[i];
        bend = wary.bend(i); f.beat += step * f.rate * (wary.effort(i, sp) - 1);
      } else { pos[i * 3] = f.x; pos[i * 3 + 1] = camY + f.y; pos[i * 3 + 2] = f.z; rot[i * 3] = f.yaw; rot[i * 3 + 1] = f.pitch; }
      rot[i * 3 + 2] = bend;
      info[i * 4] = f.show > 0.004 ? f.s : 0; info[i * 4 + 1] = f.beat; info[i * 4 + 2] = f.show; info[i * 4 + 3] = f.tone + swell * 0.1;
    });
    this.strays.update(step, t, ctx, s, shape, word, this.shoal, this.n);
    this.crossers.update(step, t, ctx, s, shape, word, this.clock > 1.4, this.shoal, this.n + this.strays.n);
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
