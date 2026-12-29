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
