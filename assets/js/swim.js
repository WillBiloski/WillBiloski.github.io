// How fish swim when they are free to choose: they turn first, then go the way they face. Nothing slides sideways or backs up.
const TAU = Math.PI * 2;
export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const soft = (v) => { const t = clamp(v); return t * t * (3 - 2 * t); };

export class Swimmers {
  constructor(n, { turn }) {
    const row = () => new Float32Array(n);
    this.n = n; this.turn = turn;
    this.x = row(); this.y = row(); this.z = row(); this.yaw = row(); this.pitch = row(); this.speed = row(); this.spin = row();
    this.fear = row(); // 1 is fleeing, 0 is calm
  }
  place(i, x, y, z, yaw, pitch, speed) {
    this.x[i] = x; this.y[i] = y; this.z[i] = z; this.yaw[i] = yaw; this.pitch[i] = pitch; this.speed[i] = speed; this.spin[i] = 0;
  }
  // Turns fish i towards the way it wants to go (vx, vy, vz), then moves it.
  steer(i, vx, vy, vz, dt) {
    const want = Math.hypot(vx, vy, vz), fear = this.fear[i], most = this.turn * (1 + 1.3 * fear) * dt;
    let a = 0, b = 0;
    if (want > 0.015) {
      a = Math.atan2(-vz, vx) - this.yaw[i]; a -= Math.round(a / TAU) * TAU;
      b = clamp(Math.atan2(vy, Math.hypot(vx, vz)), -1, 1) - this.pitch[i];
    }
    const go = Math.min(1, dt * (7 + 9 * fear)), da = clamp(a * go, -most, most);
    this.yaw[i] += da; this.pitch[i] += clamp(b * go, -most * 0.7, most * 0.7);
    this.spin[i] += ((dt > 0 ? da / dt : 0) - this.spin[i]) * Math.min(1, dt * 9);
    // It only gets up speed once it is facing the right way, and coasts when it slows.
    const goal = want * (0.12 + 0.88 * Math.max(0, Math.cos(a - da)) * Math.max(0, Math.cos(b))), sp = this.speed[i];
    const s = (this.speed[i] = sp + (goal - sp) * Math.min(1, dt * (goal > sp ? 4 + 9 * fear : 2.6)));
    const flat = Math.cos(this.pitch[i]) * s * dt;
    this.x[i] += Math.cos(this.yaw[i]) * flat; this.z[i] -= Math.sin(this.yaw[i]) * flat; this.y[i] += Math.sin(this.pitch[i]) * s * dt;
  }
  // The curve of the body through a turn, and how much harder the tail works.
  bend(i) { return clamp(this.spin[i] * -0.07, -0.5, 0.5); }
  effort(i, usual) { return 1 + 1.6 * this.fear[i] + clamp((this.speed[i] - usual) * 0.8, 0, 1.2); }
}

/* ---------- minding the pointer ---------- */

// Where the pointer is and how it moves, measured on the screen. Scrolling past a resting mouse is not movement.
export class Pointer {
  constructor() { this.on = false; this.x = this.y = this.fromX = this.fromY = 0; this.lx = this.ly = this.sx = this.sy = 0; this.dx = 1; this.dy = 0; this.speed = 0; this.stir = 0; this.idle = 9; }
  update(dt, input, ctx) {
    if (ctx.still || Math.abs(input.x) > 1 || Math.abs(input.y) > 1) { this.on = false; this.speed = this.stir = this.sx = this.sy = 0; return; }
    if (!this.on) { this.on = true; this.lx = input.x; this.ly = input.y; this.idle = 9; }
    // In screen heights: how far it went since the last frame, and its speed a second.
    const mx = ((input.x - this.lx) * ctx.visW) / ctx.visH / 2, my = (input.y - this.ly) / 2, go = Math.min(1, dt * 18), k = Math.max(dt, 0.004);
    this.lx = input.x; this.ly = input.y;
    this.sx += (mx / k - this.sx) * go; this.sy += (my / k - this.sy) * go; this.speed = Math.hypot(this.sx, this.sy);
    if (this.speed > 0.03) { this.dx = this.sx / this.speed; this.dy = this.sy / this.speed; }
    this.idle = Math.hypot(mx, my) > 0.0006 ? 0 : this.idle + dt;
    // How much it is noticed. Once it has been still for a second or so, hardly at all.
    const want = this.idle < 0.3 ? Math.min(1, 0.4 + this.speed * 2.5) : 1 - soft((this.idle - 0.3) / 1.1);
    this.stir += (Math.min(want, this.idle < 0.3 ? 1 : this.stir) - this.stir) * Math.min(1, dt * 7);
    this.x = (input.x * ctx.visW) / 2; this.y = (input.y * ctx.visH) / 2;
    this.fromX = this.x - mx * ctx.visH; this.fromY = this.y - my * ctx.visH;
  }
}

// Fish with a usual track to follow, that leave it when the pointer comes near and find their way back.
// reach: how close it can come. nerve: how fast it has to move to startle them, in screen heights a second. lag: how slowly
// word gets round. drift, burst: how fast they move aside, and flee. fade: how long a fright lasts. linger: how long they
// wait before turning back. pull, hurry: how keenly they return, and how fast at most. space: how far apart they keep.
// near: when they count as back in place. alarm: how much further off they notice a fast one.
export const MANNERS = {
  letters: { reach: 0.32, nerve: 0.9, lag: 0.07, turn: 13, drift: 0.8, burst: 1.9, fade: 0.18, linger: 0.2, pull: 5, hurry: 2.2, space: 0.075, near: 0.045, alarm: 0.1 },
  menhaden: { reach: 1.05, nerve: 0.9, lag: 0.2, turn: 7, drift: 1.1, burst: 3.6, fade: 0.36, linger: 0.7, pull: 1.5, hurry: 1.5, space: 0.3, near: 0.07, alarm: 0.5 },
  bass: { reach: 1.25, nerve: 0.8, lag: 0.16, turn: 5, drift: 1, burst: 3.2, fade: 0.42, linger: 1.1, pull: 1, hurry: 1.1, space: 0.9, near: 0.08, alarm: 0.5 },
  lantern: { reach: 1.05, nerve: 1.1, lag: 0.55, turn: 3.6, drift: 0.65, burst: 1.7, fade: 0.6, linger: 1.4, pull: 0.9, hurry: 0.8, space: 0.42, near: 0.06, alarm: 0.4 },
  strays: { reach: 0.95, nerve: 0.8, lag: 0.16, turn: 4, drift: 0.9, burst: 2.4, fade: 0.4, linger: 0.8, pull: 1, hurry: 1, space: 0.25, near: 0.06, alarm: 0.5 },
};
const AWAY = 1, SETTLING = 2, CELLS = 512;

export class Wary extends Swimmers {
  constructor(n, manners) {
    super(n, manners); Object.assign(this, manners);
    const row = () => new Float32Array(n);
    this.state = new Uint8Array(n); this.level = row(); this.wait = row().fill(-1); this.jolt = row(); this.back = row();
    this.ex = row(); this.ey = row(); this.ez = row(); // the way out
    this.gx = row(); this.gy = row(); this.gz = row(); this.gyaw = row(); this.gpitch = row(); // what is left to make up while settling
    this.own = Float32Array.from({ length: n * 4 }, Math.random); // no two are quite alike
    this.head = new Int32Array(CELLS); this.next = new Int32Array(n); this.busy = this.count = 0;
    this.scale = 1; this.pointer = null; this.camZ = 11; this.up = 0;
  }
  // Once a frame, before any fish. `up` is the height of the middle of the screen, `scale` stretches how far they notice.
  begin(pointer, camZ, up, scale = 1) {
    this.pointer = pointer; this.camZ = camZ; this.up = up; this.scale = scale; this.busy = this.count; this.count = 0;
    if (!this.busy) return;
    // Sort those off their track into squares, so each only has to look at the few beside it.
    this.head.fill(-1);
    for (let i = 0; i < this.n; i++) if (this.state[i] === AWAY) { const c = this.cell(Math.floor(this.x[i] / this.space), Math.floor(this.y[i] / this.space)); this.next[i] = this.head[c]; this.head[c] = i; }
  }
  cell(a, b) { return ((a * 73856093) ^ (b * 19349663)) & (CELLS - 1); }
  // How much fish i minds the pointer right now, and which way it wants to go.
  notice(i, x, y, z, dt) {
    const p = this.pointer, own = this.own, o = i * 4; let level = 0;
    if (p.on && p.stir > 0.02) {
      // Measured to the path the pointer took since the last frame, so a fast one can't skip over anybody.
      const k = this.camZ / (this.camZ - z), X = x * k, Y = (y - this.up) * k, lx = p.x - p.fromX, ly = p.y - p.fromY, l2 = lx * lx + ly * ly;
      const u = l2 > 1e-9 ? clamp(((X - p.fromX) * lx + (Y - p.fromY) * ly) / l2) : 1, dx = X - p.fromX - lx * u, dy = Y - p.fromY - ly * u, d = Math.hypot(dx, dy) || 1e-4;
      const hit = 1 - d / (this.reach * this.scale * (0.65 + 0.7 * own[o]) * (1 + this.alarm * Math.min(1, p.speed / 1.6)));
      if (hit > 0) {
        level = soft(hit) * p.stir;
        // Out of its path, more than straight away from it. Everyone picks a slightly different line.
        const side = dy * p.dx - dx * p.dy < 0 ? -1 : 1, m = 0.8 * Math.min(1, p.speed / 0.3), a = (own[o + 1] - 0.5) * 1.2;
        const ax = (dx / d) * (1 - m) - p.dy * side * m, ay = (dy / d) * (1 - m) + p.dx * side * m, c = Math.cos(a), s = Math.sin(a);
        if (this.fear[i] < 0.3) { const go = Math.min(1, dt * 9); this.ex[i] += (ax * c - ay * s - this.ex[i]) * go; this.ey[i] += (ax * s + ay * c - this.ey[i]) * go; this.ez[i] += ((own[o + 2] - 0.62) * 0.9 - this.ez[i]) * go; }
        // A quick one startles: the closest first, then the fright spreads.
        if (p.speed > this.nerve * (0.7 + 0.6 * own[o + 2]) && this.wait[i] < 0 && this.fear[i] < 0.2) {
          this.wait[i] = this.lag * (0.15 + 1.3 * (1 - hit) + 0.6 * own[o + 3]); this.jolt[i] = 0.3 + 0.7 * soft(hit * 1.3);
          this.ex[i] = ax * c - ay * s; this.ey[i] = ax * s + ay * c; this.ez[i] = (own[o + 2] - 0.62) * 0.9;
        }
      }
    }
    if (this.wait[i] >= 0 && (this.wait[i] -= dt) < 0) this.fear[i] = Math.max(this.fear[i], this.jolt[i]);
    // A slow pointer is noticed gradually too, later by some than by others.
    this.level[i] += (level - this.level[i]) * Math.min(1, (dt * (level > this.level[i] ? 0.7 : 1.4)) / (this.lag * (0.4 + own[o + 3])));
    this.fear[i] *= Math.exp(-dt / this.fade); if (this.fear[i] < 0.004) this.fear[i] = 0;
    return Math.max(this.level[i], this.fear[i]);
  }
  forget(i) { this.state[i] = 0; this.fear[i] = this.level[i] = 0; this.wait[i] = -1; }
  // Takes fish i from wherever it is, and follows its usual track (x, y, z, heading and speed) unless the pointer says otherwise.
  // Returns true while it is off that track. Its place is then in x, y, z, yaw and pitch.
  follow(i, x, y, z, yaw, pitch, speed, dt) {
    const st = this.state[i], p = this.pointer;
    if (!st) {
      if (!(p.on && p.stir > 0.02) && this.wait[i] < 0) return false;
      if (this.notice(i, x, y, z, dt) < 0.015 && this.wait[i] < 0) return false;
      this.place(i, x, y, z, yaw, pitch, speed); this.state[i] = AWAY; this.back[i] = 1;
    }
    this.count++;
    const mind = st ? this.notice(i, this.x[i], this.y[i], this.z[i], dt) : Math.max(this.level[i], this.fear[i]);
    if (this.state[i] === SETTLING) {
      if (mind < 0.03) {
        // Nearly there: the last few centimetres melt away.
        const k = Math.exp(-dt * 5); this.gx[i] *= k; this.gy[i] *= k; this.gz[i] *= k; this.gyaw[i] *= k; this.gpitch[i] *= k; this.spin[i] *= k; this.speed[i] += (speed - this.speed[i]) * (1 - k);
        this.x[i] = x + this.gx[i]; this.y[i] = y + this.gy[i]; this.z[i] = z + this.gz[i]; this.yaw[i] = yaw + this.gyaw[i]; this.pitch[i] = pitch + this.gpitch[i];
        if (Math.abs(this.gx[i]) + Math.abs(this.gy[i]) + Math.abs(this.gz[i]) < 0.002 && Math.abs(this.gyaw[i]) < 0.02) { this.forget(i); return false; }
        return true;
      }
      this.state[i] = AWAY;
    }
    const hx = Math.cos(yaw), hz = -Math.sin(yaw), hy = Math.sin(pitch), own = this.own[i * 4 + 3];
    let dx = x - this.x[i], dy = y - this.y[i], dz = z - this.z[i], d = Math.hypot(dx, dy, dz);
    if (d > 5) { this.forget(i); return false; } // its track started again on the far side
    // They come back when they feel like it, each in its own time.
    this.back[i] = clamp(this.back[i] + (mind < 0.12 ? dt / (this.linger * (0.4 + 1.3 * own)) : -dt * 5));
    let turnBack = yaw - this.yaw[i]; turnBack -= Math.round(turnBack / TAU) * TAU;
    if (d < this.near && mind < 0.03 && Math.abs(turnBack) < 0.6) {
      this.state[i] = SETTLING; this.gx[i] = -dx; this.gy[i] = -dy; this.gz[i] = -dz; this.gyaw[i] = -turnBack; this.gpitch[i] = this.pitch[i] - pitch; return true;
    }
    // Aim a little behind its place, so it swims up into it facing the right way.
    if (speed < 0.05) { const lead = Math.min(d * 0.55, this.near * 3); dx -= hx * lead; dy -= hy * lead; dz -= hz * lead; }
    const pull = (Math.min(this.hurry, d * this.pull) * (0.25 + 0.75 * soft(this.back[i])) * (1 - 0.8 * mind)) / (Math.hypot(dx, dy, dz) || 1);
    this.flee(i, hx * speed + dx * pull, hy * speed + dy * pull, hz * speed + dz * pull, dt);
    return true;
  }
  // Adds the way out to what fish i wanted to do anyway, keeps it off its neighbours, and swims. If it must stay out of
  // somewhere, `room` is how far off that is and (ox, oy) points away from it: nothing it wants matters more.
  flee(i, vx, vy, vz, dt, room = 9, ox = 0, oy = 0) {
    const push = this.level[i] * this.drift + this.fear[i] * this.burst;
    if (push > 0.001) {
      vx += this.ex[i] * push; vy += this.ey[i] * push; vz += this.ez[i] * push;
      // Carrying on forwards is quicker than spinning round on the spot.
      vx += Math.cos(this.yaw[i]) * push * 0.35; vz -= Math.sin(this.yaw[i]) * push * 0.35;
    }
    if (this.busy > 1) {
      const S = this.space, a = Math.floor(this.x[i] / S), b = Math.floor(this.y[i] / S); let seen = 0;
      for (let v = b - 1; v <= b + 1; v++) for (let u = a - 1; u <= a + 1; u++) for (let j = this.head[this.cell(u, v)]; j >= 0 && seen < 14; j = this.next[j]) {
        if (j === i) continue; seen++;
        const dx = this.x[i] - this.x[j], dy = this.y[i] - this.y[j], dz = this.z[i] - this.z[j], d = Math.hypot(dx, dy, dz);
        if (d < S && d > 1e-4) { const k = ((1 - d / S) * this.drift * 0.9) / d; vx += dx * k; vy += dy * k; vz += dz * k; }
      }
    }
    if (room < 0.26) { const k = soft((0.26 - room) / 0.26), into = Math.min(0, vx * ox + vy * oy); vx += ox * k * (0.6 - into); vy += oy * k * (0.6 - into); }
    this.steer(i, vx, vy, vz, dt);
  }
}
