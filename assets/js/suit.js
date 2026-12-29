// The diver's canvas suit and everything strapped to it. The suit is one skin from wrists to ankles, grown around a simple
// body, so nothing is pushed into anything else. It bends in the shader, and its folds deepen as a joint closes.
import { BufferGeometry, Float32BufferAttribute, Group, Matrix4, Mesh, MeshStandardMaterial, ShaderMaterial, Vector3, CylinderGeometry, TorusGeometry, SphereGeometry, Color } from '../vendor/vendor.js';
import { loft } from './models.js';
import { shared, wet } from './sea.js';

const TAU = Math.PI * 2;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const bell = (v, w) => Math.exp(-((v / w) ** 2));
const blend = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
// Smooth noise between -1 and 1, in two directions.
const wave = (a, b) => (Math.sin(a * 1.31 + 1.7 * Math.sin(b * 0.83 + 0.4)) + Math.sin(b * 1.13 - a * 0.57 + 1.9 * Math.sin(a * 0.71 + 2.1))) * 0.5;
// Cloth that bunches makes round rolls with tight creases between them. Cloth that hangs makes soft folds, steeper on one side.
const roll = (v) => (Math.sqrt(Math.sin(v * 0.5) ** 2 + 0.035) - 0.187) / 0.83;
const drape = (v) => (0.5 + 0.5 * Math.cos(v + 0.55 * Math.sin(v))) ** 1.35;
// A soft curve through [place, value] rows.
function ramp(rows) {
  const N = 160, a = rows[0][0], b = rows[rows.length - 1][0], out = new Float32Array(N + 1);
  for (let i = 0; i <= N; i++) {
    const v = a + ((b - a) * i) / N; let k = 0; while (k < rows.length - 2 && v > rows[k + 1][0]) k++;
    const q = (j) => rows[clamp(j, 0, rows.length - 1)], p0 = q(k - 1), p1 = q(k), p2 = q(k + 1), p3 = q(k + 2), h = p2[0] - p1[0], t = (v - p1[0]) / h, t2 = t * t, t3 = t2 * t;
    const m1 = ((p2[1] - p0[1]) / (p2[0] - p0[0])) * h, m2 = ((p3[1] - p1[1]) / (p3[0] - p1[0])) * h;
    out[i] = (2 * t3 - 3 * t2 + 1) * p1[1] + (t3 - 2 * t2 + t) * m1 + (-2 * t3 + 3 * t2) * p2[1] + (t3 - t2) * m2;
  }
  return (v) => { const u = clamp((v - a) / (b - a)) * N, i = Math.min(N - 1, u | 0); return out[i] + (out[i + 1] - out[i]) * (u - i); };
}

/* ---------- his build ---------- */

// The pose the suit is made in: arms and legs a little apart and a little bent, halfway to everything he does.
const REST = { sh: 0.75, el: 0.35, hip: 0.16, kn: 0.4 };
const JOINT = { sh: [0.25, 0.42, 0], upper: 0.28, fore: 0.28, hip: [0.115, -0.08, 0], thigh: 0.4, shin: 0.37 };
// Which matrix moves what. Each joint has one or two in-between steps, so cloth bends around it and never pinches flat.
const BONE = { chest: 0, waist: 1, pelvis: 2, arm: 3, leg: 13 }; // arm: a third, two thirds, all of the shoulder, half the elbow, forearm. leg: half the hip, thigh, half the knee, shin
const BONES = 21, BEND = { none: 0, waist: 1, el: 2, hip: 4, kn: 6 };
const arm = (s, k) => BONE.arm + (s > 0 ? 0 : 5) + k, leg = (s, k) => BONE.leg + (s > 0 ? 0 : 4) + k;

// An arm or a leg of the right-hand half of the grid: two straight pieces and how thick the sleeve is along them.
function limb(joint, splay, bend, l1, l2, thick) {
  const [ax, ay, az] = joint, u = [Math.sin(splay), -Math.cos(splay), 0], c = Math.cos(bend), s = Math.sin(bend);
  const v = [u[0] * c, u[1] * c, s], b = [ax + u[0] * l1, ay + u[1] * l1, az], r = ramp(thick);
  // t is how far along the limb the nearest point is, and w how far before the joint it starts.
  const o = { t: 0, w: 0, u, v, a: joint, b, l1, l2, c: [b[0] + v[0] * l2, b[1] + v[1] * l2, b[2] + v[2] * l2], r, d: null };
  o.d = (x, y, z) => {
    const px = x - ax, py = y - ay, pz = z - az, w = px * u[0] + py * u[1], t1 = clamp(w, 0, l1), d1 = Math.hypot(px - u[0] * t1, py - u[1] * t1, pz);
    const qx = x - b[0], qy = y - b[1], qz = z - b[2], t2 = clamp(qx * v[0] + qy * v[1] + qz * v[2], 0, l2), d2 = Math.hypot(qx - v[0] * t2, qy - v[1] * t2, qz - v[2] * t2);
    o.w = w; o.t = d1 <= d2 ? t1 : l1 + t2; return Math.min(d1, d2) - r(o.t);
  };
  return o;
}
const ARM = limb(JOINT.sh, REST.sh, REST.el, JOINT.upper, JOINT.fore, [[0, 0.094], [0.06, 0.094], [0.15, 0.088], [0.23, 0.081], [0.28, 0.081], [0.34, 0.082], [0.42, 0.075], [0.47, 0.073], [0.5, 0.063], [0.525, 0.048], [0.56, 0.028]]);
const LEG = limb(JOINT.hip, REST.hip, -REST.kn, JOINT.thigh, JOINT.shin, [[0, 0.116], [0.08, 0.122], [0.18, 0.117], [0.3, 0.102], [0.4, 0.097], [0.47, 0.095], [0.55, 0.102], [0.63, 0.098], [0.68, 0.097], [0.71, 0.086], [0.735, 0.072], [0.77, 0.066]]);
const wide = ramp([[-0.2, 0.12], [-0.14, 0.198], [-0.08, 0.224], [-0.02, 0.216], [0.02, 0.204], [0.07, 0.226], [0.16, 0.244], [0.28, 0.268], [0.36, 0.28], [0.42, 0.272], [0.5, 0.2], [0.54, 0.12]]);
const deep = ramp([[-0.2, 0.1], [-0.14, 0.158], [-0.08, 0.173], [-0.02, 0.168], [0.02, 0.162], [0.07, 0.182], [0.16, 0.196], [0.28, 0.208], [0.36, 0.206], [0.42, 0.196], [0.5, 0.15], [0.54, 0.08]]);
const lean = ramp([[-0.2, 0], [-0.08, -0.012], [0.02, 0], [0.16, 0.01], [0.3, 0.012], [0.42, 0], [0.54, 0]]);
const trunk = (x, y, z) => {
  const Y = clamp(y, -0.2, 0.54), rx = wide(Y), rz = deep(Y), a = Math.abs(x) / rx, b = Math.abs(z - lean(Y)) / rz, q = (a ** 2.3 + b ** 2.3) ** (1 / 2.3);
  const d = (q - 1) * rz, off = Math.abs(y - Y); return off > 0 ? Math.hypot(Math.max(d, 0), off) : d;
};
const seat = (x, y, z) => Math.hypot(x - 0.075, y + 0.105, z + 0.062) - 0.106;
let near = { trunk: 0, arm: 0, leg: 0 };
// How far a point is from the suit. x is always on his left: the other half is a mirror image until the folds go in.
function suit(x, y, z) {
  // The other leg goes first, so that LEG is left holding this one.
  const other = x < 0.09 && y < 0.02 ? LEG.d(-x, y, z) : 9, t = trunk(x, y, z), a = ARM.d(x, y, z), l = LEG.d(x, y, z); near.trunk = t; near.arm = a; near.leg = l;
  let d = blend(blend(t, seat(x, y, z), 0.06), l, 0.05); d = blend(d, a, 0.06);
  return other < 9 ? blend(d, other, 0.03) : d;
}

/* ---------- growing a skin ---------- */

// Turns a distance function into a skin of even squares. With `half`, x starts at the middle and the other side is mirrored.
function grow(d, lo, hi, h, half = false) {
  const ox = half ? -h / 2 : lo[0], nx = Math.ceil((hi[0] - ox) / h) + 2, ny = Math.ceil((hi[1] - lo[1]) / h) + 2, nz = Math.ceil((hi[2] - lo[2]) / h) + 2, B = 4;
  const val = new Float32Array(nx * ny * nz).fill(9), at = (i, j, k) => (k * ny + j) * nx + i;
  // Only look closely at blocks the skin could pass through.
  for (let k = 0; k < nz; k += B) for (let j = 0; j < ny; j += B) for (let i = 0; i < nx; i += B) {
    const c = d(Math.abs(ox + (i + 1.5) * h), lo[1] + (j + 1.5) * h, lo[2] + (k + 1.5) * h);
    const far = Math.abs(c) > h * 3.6 + 0.014;
    for (let c3 = k; c3 < Math.min(k + B, nz); c3++) for (let b = j; b < Math.min(j + B, ny); b++) for (let a = i; a < Math.min(i + B, nx); a++) val[at(a, b, c3)] = far ? c : d(Math.abs(ox + a * h), lo[1] + b * h, lo[2] + c3 * h);
  }
  const cell = new Int32Array(nx * ny * nz).fill(-1), pos = [], idx = [];
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let x = 0, y = 0, z = 0, n = 0;
    const edge = (a, b, c, a2, b2, c2) => { const p = val[at(i + a, j + b, k + c)], q = val[at(i + a2, j + b2, k + c2)]; if (p < 0 === q < 0) return; const t = p / (p - q); x += a + (a2 - a) * t; y += b + (b2 - b) * t; z += c + (c2 - c) * t; n++; };
    const o = at(i, j, k), first = val[o] < 0; if (first === val[o + 1] < 0 && first === val[o + nx] < 0 && first === val[o + nx + 1] < 0 && first === val[o + nx * ny] < 0 && first === val[o + nx * ny + 1] < 0 && first === val[o + nx * ny + nx] < 0 && first === val[o + nx * ny + nx + 1] < 0) continue;
    for (let q = 0; q < 4; q++) { const a = q & 1, b = q >> 1; edge(0, a, b, 1, a, b); edge(a, 0, b, a, 1, b); edge(a, b, 0, a, b, 1); }
    cell[o] = pos.length / 3; pos.push(half && !i ? 0 : ox + (i + x / n) * h, lo[1] + (j + y / n) * h, lo[2] + (k + z / n) * h);
  }
  const quad = (a, b, c, e, flip) => { if (a < 0 || b < 0 || c < 0 || e < 0) return; flip ? idx.push(a, b, c, a, c, e) : idx.push(a, c, b, a, e, c); };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = half ? 0 : 1; i < nx - 1; i++) {
    const o = at(i, j, k), v = val[o] < 0;
    if (v !== val[o + 1] < 0) quad(cell[o], cell[o - nx], cell[o - nx - nx * ny], cell[o - nx * ny], v);
    if (i && v !== val[o + nx] < 0) quad(cell[o], cell[o - nx * ny], cell[o - nx * ny - 1], cell[o - 1], v);
    if (i && v !== val[o + nx * ny] < 0) quad(cell[o], cell[o - 1], cell[o - 1 - nx], cell[o - nx], v);
  }
  // Even out the spacing first, or thin triangles show up as nicks in the folds.
  const mean = new Float32Array(pos.length), many = new Uint8Array(pos.length / 3);
  for (let go = 0; go < 2; go++) {
    mean.fill(0); many.fill(0); for (let i = 0; i < idx.length; i += 3) for (let k = 0; k < 3; k++) { const a = idx[i + k], b = idx[i + ((k + 1) % 3)]; for (let c = 0; c < 3; c++) mean[a * 3 + c] += pos[b * 3 + c]; many[a]++; }
    for (let i = 0; i < many.length; i++) if (many[i] > 2) for (let c = half && pos[i * 3] === 0 ? 1 : 0; c < 3; c++) pos[i * 3 + c] += (mean[i * 3 + c] / many[i] - pos[i * 3 + c]) * 0.6;
  }
  // Settle every point onto the exact shape, and take its normal from there.
  const nor = new Float32Array(pos.length), e = h * 0.3;
  for (let i = 0; i < pos.length; i += 3) for (let go = 0; go < 2; go++) {
    const x = pos[i], y = pos[i + 1], z = pos[i + 2], a = d(x + e, y - e, z - e), b = d(Math.abs(x - e), y - e, z + e), c = d(Math.abs(x - e), y + e, z - e), f = d(x + e, y + e, z + e);
    let u = a - b - c + f, v = -a - b + c + f, w = -a + b - c + f; if (half && x === 0) u = 0; const l = Math.hypot(u, v, w) || 1, m = (a + b + c + f) / 4; u /= l; v /= l; w /= l;
    nor[i] = u; nor[i + 1] = v; nor[i + 2] = w; if (!go) { const s = clamp(m, -h, h); pos[i] -= u * s; pos[i + 1] -= v * s; pos[i + 2] -= w * s; }
  }
  return { pos, nor, idx };
}
function mirrored({ pos, nor, idx }) {
  const n = pos.length / 3, twin = new Int32Array(n), P = [...pos], N = [...nor], I = [...idx];
  for (let i = 0; i < n; i++) { if (pos[i * 3] === 0) { twin[i] = i; continue; } twin[i] = P.length / 3; P.push(-pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]); N.push(-nor[i * 3], nor[i * 3 + 1], nor[i * 3 + 2]); }
  for (let i = 0; i < idx.length; i += 3) I.push(twin[idx[i]], twin[idx[i + 2]], twin[idx[i + 1]]);
  return { pos: P, nor: N, idx: I, twin };
}

/* ---------- folds ---------- */

// How far the cloth stands out at a point: always (`rest`), and more when a joint closes (`bent`). Left and right are cut from
// the same pattern but have been worn differently, so every fold takes a number for its side.
const F = { rest: 0, bent: 0, pinch: 0, loose: 0, joint: 0, arm: 0, leg: 0 };
function folds(x, y, z, side, again) {
  const X = Math.abs(x), odd = side > 0 ? 0 : 3.7;
  // Feeling for the slope right beside the last point, it still belongs to the same limb.
  if (!again) { suit(X, y, z); F.arm = smooth(-0.02, 0.05, near.trunk - near.arm) * smooth(-0.05, 0.05, ARM.w); F.leg = smooth(-0.02, 0.05, near.trunk - near.leg) * smooth(-0.04, 0.05, LEG.w); }
  else { if (F.arm > 0.01) ARM.d(X, y, z); if (F.leg > 0.01) LEG.d(X, y, z); }
  const inArm = F.arm, inLeg = F.leg, body = (1 - inArm) * (1 - inLeg);
  let rest = 0, bent = 0, pinch = 0, loose = 0, joint = BEND.none;
  if (body > 0.01) {
    const a = Math.atan2(z, x), n = wave(x * 9 + z * 6, y * 9 - z * 7), m = wave(x * 13 - z * 9 + 4, y * 5 + 1);
    // Gathered under and over the belt, hanging in long creases from the chest, and radiating from the armpits.
    const over = bell(y - 0.062, 0.04), under = bell(y + 0.028, 0.035), g = Math.sin(a * 13 + n * 2.4) * 0.6 + Math.sin(a * 21 + m * 3) * 0.4;
    let h = (g * 0.0042 * over + g * 0.0036 * under) + roll(y * 95 + n * 2.6 + Math.sin(a * 2 + 1) * 1.6) * 0.0095 * bell(y - 0.095, 0.045) * (0.55 + 0.45 * m);
    h += drape(a * 5 + y * 14 * clamp(x * 9, -1, 1) + n * 2.4) * 0.017 * smooth(0.06, 0.16, y) * (1 - smooth(0.32, 0.4, y)) * (0.6 + 0.4 * m);
    const px = X - 0.2, py = y - 0.33, fan = Math.atan2(py, px * 0.6 + Math.abs(z) * 0.9 + 0.02);
    h += drape(fan * 6 + m * 1.6 + odd) * 0.016 * bell(Math.hypot(px, py), 0.12) * smooth(0.03, 0.09, Math.hypot(px, py));
    rest += h * body; loose += smooth(0.04, 0.1, y) * (1 - smooth(0.2, 0.34, y)) * 0.5 * body;
    // He bends forward, so the front creases.
    const front = smooth(0.02, 0.14, z) * bell(y - 0.11, 0.075), r = roll(y * 120 + n * 1.8 + Math.abs(a - 1.57) * 1.5);
    bent += r * 0.012 * front * body; pinch += (1 - r) * front * body; joint = BEND.waist;
  }
  if (inArm > 0.01) {
    const { t, u, v, a: A, b: B, l1 } = ARM, up = t <= l1, w = up ? t : t - l1, c = up ? A : B, d = up ? u : v;
    const qx = X - c[0] - d[0] * w, qy = y - c[1] - d[1] * w, qz = z - c[2] - d[2] * w, out = qx * -u[1] + qy * u[0], a = Math.atan2(qz, out), in_ = 0.5 + 0.5 * Math.sin(a), k = t - l1;
    const ca = Math.cos(a), sa = Math.sin(a), n = wave(ca * 1.6 + odd, t * 13 + sa * 1.4), m = wave(ca * 2 + 2 + odd, t * 7 + sa * 1.7 + odd);
    // Tight over the shoulder, a slow twist down the sleeve, and slack above the cuff.
    let h = drape(a * 2 + t * 26 + n * 1.9 + odd) * 0.019 * smooth(0.05, 0.14, t) * (1 - smooth(0.24, 0.3, t)) + drape(a * 2 - t * 31 + n * 2 + odd * 2) * 0.016 * smooth(0.32, 0.38, t) * (1 - smooth(0.43, 0.48, t));
    h += roll(t * 135 + n * 2.6 + Math.sin(a + odd) * 1.5) * 0.0105 * bell(t - 0.465, 0.034) * (0.6 + 0.4 * m) + Math.sin(a * 10 + n * 2.5) * 0.0026 * bell(t - 0.515, 0.02);
    // The elbow: creases fan out from the inside of the bend.
    const fan = Math.atan2(k, 0.026 + 0.075 * (1 - in_)), env = bell(k, 0.062) * (0.12 + 0.88 * in_ * in_), r = roll(fan * 7.5 + m * 1.3 + odd + 1);
    h += r * 0.0055 * env; const b = r * 0.0135 * env * inArm;
    rest += h * inArm; loose += (smooth(0.08, 0.16, t) * (1 - smooth(0.22, 0.27, t)) + smooth(0.32, 0.38, t) * (1 - smooth(0.45, 0.5, t))) * inArm;
    if (t > 0.12) { bent = b; pinch = (1 - r) * env * inArm; joint = BEND.el + (side > 0 ? 0 : 1); }
  }
  if (inLeg > 0.01) {
    const { t, u, v, a: A, b: B, l1 } = LEG, up = t <= l1, w = up ? t : t - l1, c = up ? A : B, d = up ? u : v;
    const qx = X - c[0] - d[0] * w, qy = y - c[1] - d[1] * w, qz = z - c[2] - d[2] * w, out = qx * -u[1] + qy * u[0], a = Math.atan2(qz, out), front = 0.5 + 0.5 * Math.sin(a), back = 1 - front, k = t - l1;
    const ca = Math.cos(a), sa = Math.sin(a), n = wave(ca * 1.6 + odd * 1.3, t * 11 + sa * 1.5), m = wave(ca * 2 + 1 + odd, t * 6 + sa * 1.6 + odd);
    let h = drape(a * 2 - t * 19 + n * 2.1 + odd) * 0.024 * smooth(0.05, 0.14, t) * (1 - smooth(0.3, 0.38, t)) + drape(a * 2 + t * 25 + n * 2 + odd * 1.7) * 0.019 * smooth(0.45, 0.5, t) * (1 - smooth(0.56, 0.63, t));
    // The legs have slipped down over the boots and lie there in uneven rolls.
    h += roll(t * 118 + n * 2.9 + Math.sin(a + 1 + odd) * 1.8) * 0.015 * bell(t - 0.645, 0.052) * (0.6 + 0.4 * m) + Math.sin(a * 12 + n * 2.6) * 0.0032 * bell(t - 0.715, 0.022);
    const fan = Math.atan2(k, 0.03 + 0.09 * (1 - back)), env = bell(k, 0.075) * (0.1 + 0.9 * back * back), r = roll(fan * 7.5 + m * 1.4 + odd);
    h += r * 0.0065 * env;
    // The groin creases when the thigh comes up, the back of the knee when the shin folds.
    const crease = bell(LEG.w - 0.035, 0.05) * front * front, q = roll(LEG.w * 120 + n * 1.8 + odd);
    h += q * 0.004 * crease; rest += h * inLeg;
    loose += (smooth(0.1, 0.18, t) * (1 - smooth(0.28, 0.35, t)) + smooth(0.46, 0.54, t) * (1 - smooth(0.64, 0.7, t))) * inLeg;
    if (t > 0.2) { bent = r * 0.018 * env * inLeg; pinch = (1 - r) * env * inLeg; joint = BEND.kn + (side > 0 ? 0 : 1); } else { bent = q * 0.012 * crease * inLeg; pinch = (1 - q) * crease * inLeg; joint = BEND.hip + (side > 0 ? 0 : 1); }
  }
  F.rest = rest; F.bent = bent; F.pinch = pinch; F.loose = clamp(loose); F.joint = joint;
}

// Which joints move a point of the suit, and by how much.
const pull = new Float32Array(BONES);
function bones(x, y, z) {
  const side = 1; pull.fill(0); suit(x, y, z);
  // Shares `all` between neighbours in a row of matrices.
  const share = (row, v, all) => { const u = clamp(v) * (row.length - 1), i = Math.min(row.length - 2, u | 0), f = u - i; pull[row[i]] += all * (1 - f); pull[row[i + 1]] += all * f; };
  const A = smooth(-0.045, 0.035, near.trunk - near.arm) * smooth(-0.075, 0.1, ARM.w), a = ARM.t - ARM.l1, L = smooth(-0.05, 0.035, near.trunk - near.leg) * smooth(-0.035, 0.12, LEG.w), l = LEG.t - LEG.l1;
  if (a > -0.06) share([arm(side, 2), arm(side, 3), arm(side, 4)], smooth(-0.06, 0.06, a), A); else share([BONE.chest, arm(side, 0), arm(side, 1), arm(side, 2)], A, 1);
  if (a > -0.06 && A < 1) pull[BONE.chest] += 1 - A;
  // The waist and the legs take over from whatever was left on the chest.
  const free = pull[BONE.chest]; pull[BONE.chest] = 0;
  if (l > -0.07 && L > 0.99) share([leg(side, 1), leg(side, 2), leg(side, 3)], smooth(-0.07, 0.07, l), free);
  else { share([BONE.pelvis, leg(side, 0), leg(side, 1)], L, free); const p = pull[BONE.pelvis]; pull[BONE.pelvis] = 0; share([BONE.chest, BONE.waist, BONE.pelvis], smooth(0.12, -0.09, y), p); }
}
// Spreads the pull of each joint through the cloth around it, so an armpit or the seat gives over a hand's width and not all
// at once. Down his middle, both legs pull the same.
function spread(W, pos, idx, rounds) {
  const n = pos.length / 3, sum = new Float32Array(W.length), many = new Uint8Array(n);
  for (let i = 0; i < idx.length; i += 3) for (let k = 0; k < 3; k++) many[idx[i + k]]++;
  for (let go = 0; go < rounds; go++) {
    sum.fill(0); for (let i = 0; i < idx.length; i += 3) for (let k = 0; k < 3; k++) { const a = idx[i + k] * BONES, b = idx[i + ((k + 1) % 3)] * BONES; for (let c = 0; c < BONES; c++) sum[a + c] += W[b + c]; }
    for (let i = 0, o = 0; i < n; i++) {
      for (let c = 0; c < BONES; c++, o++) W[o] += (sum[o] / many[i] - W[o]) * 0.7;
      if (pos[i * 3] === 0) for (let c = o - 8; c < o - 4; c++) W[c] = W[c + 4] = (W[c] + W[c + 4]) / 2;
    }
  }
}
const best = [0, 0, 0, 0];
function strongest(out, o, w, p) {
  let sum = 0; for (let k = 0; k < 4; k++) { let b = 0; for (let i = 1; i < BONES; i++) if (pull[i] > pull[b]) b = i; best[k] = pull[b]; out[o + k] = b; sum += pull[b]; pull[b] = -1; }
  for (let k = 0; k < 4; k++) w[p + k] = Math.max(0, best[k]) / sum;
}

/* ---------- shaders ---------- */

// Bends a point with his joints. It all happens in the space of his chest, where the breastplate stands still.
const bendPars = /* glsl */ `
  attribute vec4 aBone, aPull, aFold, aCloth; attribute float aSleeve;
  uniform mat4 uBones[${BONES}]; uniform float uBend[8]; uniform vec3 uDrag; uniform vec2 uLift; uniform float uTime;
  // The outside of the breastplate at a height.
  float plate(float y) { return 0.345 - 1.3 * clamp(y - 0.442, 0.0, 0.033) - 0.5 * clamp(y - 0.475, 0.0, 0.1) - 1.23 * clamp(y - 0.575, 0.0, 0.07); }
  mat4 joints() { return uBones[int(aBone.x)] * aPull.x + uBones[int(aBone.y)] * aPull.y + uBones[int(aBone.z)] * aPull.z + uBones[int(aBone.w)] * aPull.w; }
  vec3 dress(mat4 m, vec3 p, vec3 n) {
    // A sleeve bunches up on the shoulder as the arm comes up.
    float s = aSleeve > 0.0 ? uLift.x : uLift.y, own = smoothstep(0.35, 0.6, abs(aSleeve)), puff = smoothstep(0.2, 0.7, abs(aSleeve)) * (1.0 - smoothstep(1.0, 1.8, abs(aSleeve))) * smoothstep(-0.75, -0.05, s);
    p = (m * vec4(p + n * (aFold.x * uBend[int(aCloth.x)] + 0.024 * puff), 1.0)).xyz;
    // Loose cloth and rope trail behind him.
    p += uDrag * aCloth.y * (0.75 + 0.25 * sin(uTime * 5.0 + dot(p, vec3(17.0, 23.0, 13.0))));
    // Cloth at the rim is clamped under the breastplate. A raised sleeve rides over the rim and its bolts.
    float on = smoothstep(0.4, 0.44, p.y) * (1.0 - smoothstep(0.62, 0.68, p.y)) * step(0.001, abs(aSleeve));
    if (on > 0.0) {
      float e = length(p.xz / vec2(0.94, 0.76)) + 1e-4, r = plate(p.y);
      float high = 0.09 * smoothstep(0.44, 0.47, p.y), q = mix(e, min(e, r - 0.012), (1.0 - smoothstep(0.02 + high, 0.07 + high, e - r)) * (1.0 - own * smoothstep(-0.8, -0.25, s)));
      q += max(0.352 - q, 0.0) * own * smoothstep(-0.5, 0.0, s) * smoothstep(-0.004, 0.02, e - r) * smoothstep(0.415, 0.435, p.y) * (1.0 - smoothstep(0.495, 0.525, p.y));
      float over = smoothstep(0.2, 0.5, abs(aSleeve)) * smoothstep(-0.5, 0.0, s) * (1.0 - smoothstep(0.3, 0.7, s)) * smoothstep(-0.004, 0.012, e - r) * (1.0 - smoothstep(0.36, 0.42, e)) * smoothstep(0.43, 0.455, p.y);
      p.xz *= mix(1.0, q / e, on); p.y += max(0.51 - p.y, 0.0) * over;
    }
    return p;
  }`;
const bendNormal = 'mat4 bendM = joints(); objectNormal = normalize(mat3(bendM) * (objectNormal + aFold.yzw * uBend[int(aCloth.x)]));';
const bendPoint = 'transformed = dress(bendM, position, normal);';
const v3 = (a) => `vec3(${a.map((v) => v.toFixed(4)).join()})`;

// Dents a surface by a height given per pixel.
const dentPars = /* glsl */ `
  vec3 dent(vec3 n, vec3 p, float h) {
    vec3 dx = dFdx(p), dy = dFdy(p), a = cross(dy, n), b = cross(n, dx); float det = dot(dx, a);
    return normalize(abs(det) * n - sign(det) * (dFdx(h) * a + dFdy(h) * b));
  }`;
// Canvas: thick thread, stitched seams down each side, patches on the elbows and knees, and years of wear.
function canvas(uniforms, small) {
  // Which way a patch lies over its joint: along the limb, across it, and out. Elbows face back and knees face forward.
  const patch = (L, front) => { const m = L.u.map((q, i) => q + L.v[i]), l = Math.hypot(...m), ax = m.map((q) => q / l), sd = [-L.u[1], L.u[0], 0], n = [ax[1] * sd[2] - ax[2] * sd[1], ax[2] * sd[0] - ax[0] * sd[2], ax[0] * sd[1] - ax[1] * sd[0]]; return { ax, sd, n: n[2] * front < 0 ? n.map((q) => -q) : n }; };
  const E = patch(ARM, -1), K = patch(LEG, 1);
  return wet(new MeshStandardMaterial({ color: '#cfa579', roughness: 0.93 }), undefined, {
    key: small ? 'suitlite' : 'suit', uniforms,
    vertexPars: `${bendPars}\nattribute vec3 aMark; varying vec3 vWear, vCut; varying vec2 vMark;`,
    vertexNormal: bendNormal,
    vertex: `${bendPoint} vWear = vec3(aCloth.zw, aMark.z * clamp(uBend[int(aCloth.x)], 0.0, 1.0)); vMark = aMark.xy; vCut = normal;`,
    pars: /* glsl */ `
      varying vec3 vWear, vCut; varying vec2 vMark; float clothH = 0.0;
      ${dentPars}
      // How far inside a patch this is, in metres. Below zero is outside.
      float sewn(vec3 c, vec3 ax, vec3 sd, vec3 n, vec2 size) { vec3 q = vec3(abs(vObj.x), vObj.yz) - c; vec2 d = abs(vec2(dot(q, ax), dot(q, sd))) / size; return dot(q, n) < 0.0 ? -1.0 : (1.0 - pow(pow(d.x, 3.5) + pow(d.y, 3.5), 1.0 / 3.5)) * size.y; }
      float stitches(float off, float along) { return (1.0 - smoothstep(0.0009, 0.0026, abs(off))) * smoothstep(0.1, 0.25, abs(fract(along * 62.0) - 0.5)); }`,
    surface: /* glsl */ `
      float px = max(length(dFdx(vObj)), length(dFdy(vObj))), close = 1.0 - smoothstep(0.0005, 0.0013, px);
      vec4 stain = grain(vObj * 5.0 + 3.0), worn = grain(vObj * 17.0), grit = grain(vObj * 70.0);
      float ao = vWear.x * (1.0 - 0.62 * vWear.z), crest = vWear.y;
      float knee = max(sewn(${v3(ARM.b)}, ${v3(E.ax)}, ${v3(E.sd)}, ${v3(E.n)}, vec2(0.078, 0.062)), sewn(${v3(LEG.b)}, ${v3(K.ax)}, ${v3(K.sd)}, ${v3(K.n)}, vec2(0.098, 0.074)));
      float sew = step(0.0, knee), seam = vMark.x;
      vec3 cloth = diffuseColor.rgb;
      // Sun-bleached and rubbed pale on the ridges, dirt in the creases, old water marks.
      cloth *= 0.84 + 0.3 * worn.w + 0.12 * (grit.w - 0.5);
      cloth = mix(cloth, cloth * vec3(0.68, 0.6, 0.52), smoothstep(0.55, 0.78, stain.w + (worn.w - 0.5) * 0.3) * 0.6);
      cloth = mix(cloth, vec3(0.8, 0.68, 0.52) * (0.9 + 0.2 * grit.w), smoothstep(0.58, 1.0, crest) * 0.24 * (0.5 + worn.w));
      cloth *= mix(0.5, 1.0, smoothstep(0.0, 0.5, crest));
      cloth = mix(cloth, cloth * vec3(0.8, 0.72, 0.62), sew * 0.75);
      // Flat-felled seams with two rows of stitching, and one row round each patch.
      float felt = (1.0 - smoothstep(0.0008, 0.003, abs(abs(seam) - 0.009))) * (1.0 - sew), edge = 1.0 - smoothstep(0.0008, 0.0034, abs(knee));
      cloth *= 1.0 - 0.4 * max(felt, edge);
      float thread = max(stitches(abs(seam) - 0.0045, vMark.y) * (1.0 - sew), stitches(knee - 0.0085, vMark.y + seam));
      cloth = mix(cloth, vec3(0.66, 0.52, 0.36), thread * 0.6 * (1.0 - smoothstep(0.002, 0.007, px)));
      diffuseColor.rgb = cloth * ao;
      roughnessFactor = clamp(roughnessFactor + (worn.w - 0.5) * 0.16 - crest * 0.06, 0.6, 1.0);
      clothH = (worn.w - 0.5) * 0.0042 + 0.0016 * (1.0 - smoothstep(0.007, 0.01, abs(seam))) * (1.0 - sew) + 0.0022 * smoothstep(-0.001, 0.003, knee) + thread * 0.0008;
      ${small ? '' : /* glsl */ `if (close > 0.0) {
        // Over and under.
        vec2 q = vec2(vObj.y, abs(vCut.z) > abs(vCut.x) ? vObj.x : vObj.z) * 2000.0;
        float over = sin(q.x) * sin(q.y); clothH += over * 0.00016 * close; diffuseColor.rgb *= 1.0 + over * 0.07 * close;
      }`}`,
    normal: 'normal = dent(normal, -vViewPosition, clothH);',
  });
}
// Everything that isn't canvas: rubber, leather, lead, brass, steel and rope share one material and carry their own colour and shine.
function kitMaterial(uniforms) {
  return wet(new MeshStandardMaterial({ color: '#ffffff', roughness: 1, metalness: 1 }), undefined, {
    key: 'kit', uniforms,
    vertexPars: `${bendPars}\nattribute vec3 aTint; attribute vec3 aShine; varying vec3 vTint, vShine;`,
    vertexNormal: bendNormal, vertex: `${bendPoint} vTint = aTint; vShine = aShine;`,
    pars: `varying vec3 vTint, vShine; float kitH = 0.0; ${dentPars}`,
    surface: /* glsl */ `
      vec4 dull = grain(vObj * 11.0 + 7.0), nick = grain(vObj * 42.0);
      metalnessFactor = vShine.x; roughnessFactor = clamp(vShine.y + (dull.w - 0.5) * 0.34 + (nick.w - 0.5) * 0.16, 0.12, 1.0);
      diffuseColor.rgb = vTint * (0.76 + 0.32 * dull.w + 0.2 * (nick.w - 0.5)) * vShine.z;
      kitH = (dull.w * 0.6 + nick.w * 0.3) * 0.0045 * (1.0 - 0.75 * step(0.9, vShine.x));`,
    normal: 'normal = dent(normal, -vViewPosition, kitH);',
  });
}
// The same bends again for his shadow.
const shadowOf = (uniforms) => new ShaderMaterial({
  uniforms: { uTime: shared.uTime, ...uniforms },
  vertexShader: `${bendPars}\nvoid main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(dress(joints(), position, normal), 1.0); }`,
  fragmentShader: 'void main() { gl_FragColor = vec4(1.0); }',
});

function mesh(attributes, idx, material, depth) {
  const g = new BufferGeometry(); for (const [k, [a, n]] of Object.entries(attributes)) g.setAttribute(k, new Float32BufferAttribute(a, n)); g.setIndex(idx);
  g.computeBoundingSphere(); g.boundingSphere.radius = 1.6; // room for every pose
  const m = new Mesh(g, material); m.customDepthMaterial = depth; return m;
}

/* ---------- the suit ---------- */

function makeCloth(uniforms, small, depth) {
  const h = small ? 0.022 : 0.0148, one = grow(suit, [0, -0.93, -0.3], [0.72, 0.57, 0.28], h, true), half = one.pos.length / 3, { pos, nor, idx, twin } = mirrored(one), n = pos.length / 3;
  const P = new Float32Array(n * 3), N = new Float32Array(n * 3), bone = new Float32Array(n * 4), w = new Float32Array(n * 4), fold = new Float32Array(n * 4), cloth = new Float32Array(n * 4), mark = new Float32Array(n * 3), sleeve = new Float32Array(n), rise = new Float32Array(n), e = h * 0.45, W = new Float32Array(half * BONES);
  for (let i = 0; i < half; i++) { bones(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]); W.set(pull, i * BONES); } spread(W, one.pos, one.idx, small ? 7 : 14);
  for (let i = 0; i < half; i++) {
    const a = i * 3, b = i * 4, x = pos[a], y = pos[a + 1], z = pos[a + 2], nx = nor[a], ny = nor[a + 1], nz = nor[a + 2];
    pull.set(W.subarray(i * BONES, (i + 1) * BONES)); const lifted = pull[arm(1, 0)] / 3 + (pull[arm(1, 1)] * 2) / 3 + pull[arm(1, 2)] + pull[arm(1, 3)] + pull[arm(1, 4)]; strongest(bone, b, w, b); suit(x, y, z);
    // Seams run down the outside and inside of every limb and down his sides, where the front and back pieces meet.
    const onArm = near.arm < near.trunk && near.arm < near.leg, onLeg = !onArm && near.leg < near.trunk, limb = onArm ? ARM : LEG, past = limb.t - limb.l1;
    // Up to 1 over the shoulder, on to 2 down the arm.
    sleeve[i] = 0.002 + lifted * (1 + smooth(0.08, 0.2, ARM.t));
    mark[a] = z - (onArm || onLeg ? (past > 0 ? past * limb.v[2] : 0) : lean(clamp(y, -0.2, 0.54))); mark[a + 1] = onArm || onLeg ? limb.t : -y;
    // How shut in it is: below the breastplate, along the belt, inside the cuffs, under an arm, between the legs.
    let ao = (1 - 0.6 * smooth(0.34, 0.415, y) * smooth(0.37, 0.3, x)) * (onArm ? 1 - 0.45 * smooth(0.485, 0.53, ARM.t) : 1 - 0.5 * bell(y - 0.02, 0.036)) * (onLeg ? 1 - 0.5 * smooth(0.68, 0.73, LEG.t) : 1), open = 1;
    for (const r of [0.045, 0.12]) open -= clamp((r - suit(Math.abs(x + nx * r), y + ny * r, z + nz * r)) / r) * 0.36;
    cloth[b + 2] = clamp(ao * open, 0.12);
    // The other side of him is the same, with its own arm and leg.
    const k = twin[i]; if (k !== i) { const c = k * 4; for (let q = 0; q < 4; q++) { const m = bone[b + q]; bone[c + q] = m >= BONE.leg + 4 ? m - 4 : m >= BONE.leg ? m + 4 : m >= BONE.arm ? m + 5 : m; w[c + q] = w[b + q]; } mark[k * 3] = mark[a]; mark[k * 3 + 1] = mark[a + 1]; cloth[c + 2] = cloth[b + 2]; sleeve[k] = -sleeve[i]; }
  }
  for (let i = 0; i < n; i++) {
    const a = i * 3, b = i * 4, x = pos[a], y = pos[a + 1], z = pos[a + 2], nx = nor[a], ny = nor[a + 1], nz = nor[a + 2], side = x < 0 ? -1 : 1;
    // Two directions along the cloth, to find which way the folds slope.
    let ux = -nz, uy = 0, uz = nx, l = Math.hypot(ux, uz); if (l < 0.2) { ux = 0; uy = nz; uz = -ny; l = Math.hypot(uy, uz); } ux /= l; uy /= l; uz /= l;
    const vx = ny * uz - nz * uy, vy = nz * ux - nx * uz, vz = nx * uy - ny * ux;
    folds(x, y, z, side); const r0 = F.rest, b0 = F.bent; rise[i] = r0; cloth[b] = F.joint; cloth[b + 1] = F.loose; mark[a + 2] = F.pinch;
    folds(x + ux * e, y + uy * e, z + uz * e, side, true); const ru = (F.rest - r0) / e, bu = (F.bent - b0) / e;
    folds(x + vx * e, y + vy * e, z + vz * e, side, true); const rv = (F.rest - r0) / e, bv = (F.bent - b0) / e;
    P[a] = x + nx * r0; P[a + 1] = y + ny * r0; P[a + 2] = z + nz * r0;
    N[a] = nx - ux * ru - vx * rv; N[a + 1] = ny - uy * ru - vy * rv; N[a + 2] = nz - uz * ru - vz * rv; const m = Math.hypot(N[a], N[a + 1], N[a + 2]); N[a] /= m; N[a + 1] /= m; N[a + 2] /= m;
    fold[b] = b0; fold[b + 1] = -ux * bu - vx * bv; fold[b + 2] = -uy * bu - vy * bv; fold[b + 3] = -uz * bu - vz * bv;
  }
  // Above its neighbours is a ridge, below them a crease.
  const sum = new Float32Array(n), num = new Uint8Array(n); for (let i = 0; i < idx.length; i += 3) for (let k = 0; k < 3; k++) { const p = idx[i + k], q = idx[i + ((k + 1) % 3)]; sum[p] += rise[q]; num[p]++; }
  for (let i = 0; i < n; i++) cloth[i * 4 + 3] = clamp(0.5 + (rise[i] - sum[i] / Math.max(1, num[i])) * (small ? 180 : 330));
  return mesh({ position: [P, 3], normal: [N, 3], aBone: [bone, 4], aPull: [w, 4], aFold: [fold, 4], aCloth: [cloth, 4], aMark: [mark, 3], aSleeve: [sleeve, 1] }, idx, canvas(uniforms, small), depth);
}

/* ---------- gloves, boots, belt and weights ---------- */

const LOOK = { //  colour, metal, roughness
  rubber: ['#7d2a1f', 0, 0.6], cuff: ['#64201a', 0, 0.5], leather: ['#5a2f1b', 0, 0.68], strap: ['#43230f', 0, 0.62], brass: ['#e2ad4e', 1, 0.3], lead: ['#6f675d', 0.3, 0.6], sole: ['#625b53', 0.35, 0.6], rope: ['#d2bf92', 0, 0.95], wood: ['#6d3f22', 0, 0.55],
};
class Kit {
  constructor() { this.a = { position: [], normal: [], aBone: [], aPull: [], aTint: [], aShine: [], aFold: [], aCloth: [], aSleeve: [] }; this.idx = []; this.c = new Color(); this.p = new Vector3(); }
  // Adds a piece. `m` puts it in place on the suit, `bone` moves it, and `loose` and `shade` can change from point to point.
  add(geo, look, bone, m, { loose, shade, flip } = {}) {
    const { a, idx, p } = this, o = a.position.length / 3, pos = geo.pos || geo.attributes.position.array, nor = geo.nor || geo.attributes.normal.array, [tint, metal, rough] = LOOK[look]; this.c.set(tint);
    for (let i = 0; i < pos.length; i += 3) {
      const s = flip ? -1 : 1; p.set(pos[i] * s, pos[i + 1], pos[i + 2]); const k = shade ? shade(p.x * s, p.y, p.z, i / 3) : 1, q = loose ? loose(p.x, p.y, p.z, i / 3) : 0;
      if (m) p.applyMatrix4(m); a.position.push(p.x, p.y, p.z); p.set(nor[i] * s, nor[i + 1], nor[i + 2]); if (m) p.transformDirection(m); a.normal.push(p.x, p.y, p.z);
      a.aBone.push(bone, 0, 0, 0); a.aPull.push(1, 0, 0, 0); a.aTint.push(this.c.r, this.c.g, this.c.b); a.aShine.push(metal, rough, k); a.aFold.push(0, 0, 0, 0); a.aCloth.push(0, q, 1, 0); a.aSleeve.push(0);
    }
    const I = geo.idx || geo.index.array; for (let i = 0; i < I.length; i += 3) flip ? idx.push(I[i] + o, I[i + 2] + o, I[i + 1] + o) : idx.push(I[i] + o, I[i + 1] + o, I[i + 2] + o);
  }
}
const capsule = (x, y, z, a, b, r1, r2) => { const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], t = clamp(((x - a[0]) * dx + (y - a[1]) * dy + (z - a[2]) * dz) / (dx * dx + dy * dy + dz * dz)); return Math.hypot(x - a[0] - dx * t, y - a[1] - dy * t, z - a[2] - dz * t) - r1 - (r2 - r1) * t; };
const egg = (x, y, z, c, r) => { const a = (x - c[0]) / r[0], b = (y - c[1]) / r[1], e = (z - c[2]) / r[2], k = Math.hypot(a, b, e); return (k - 1) * Math.min(r[0], r[1], r[2]) * (k > 1 ? 1 : 1); };

// His left glove, hanging from the wrist: thumb forward, palm towards the leg, fingers a little curled.
const FINGERS = [[0.033, 0.066, 0.0142, 0.24, 0.09], [0.0112, 0.074, 0.0148, 0.34, 0.03], [-0.0112, 0.069, 0.0143, 0.42, -0.03], [-0.0325, 0.056, 0.0128, 0.5, -0.1]].map(([z, l, r, curl, fan]) => {
  const at = [[-0.004, -0.092, z]]; let a = curl * 0.5; for (const k of [0.42, 0.32, 0.26]) { const [x, y, q] = at[at.length - 1]; at.push([x - Math.sin(a) * l * k * 1.05, y - Math.cos(a) * l * k * 1.05, q + fan * l * k]); a += curl * 1.25; }
  return { at, r };
});
const THUMB = [[-0.004, -0.022, 0.026], [-0.013, -0.052, 0.058], [-0.022, -0.082, 0.07], [-0.03, -0.1, 0.071]];
function glove(x, y, z) {
  // A flat, rounded palm.
  const qx = Math.abs(x + 0.001) - 0.008, qy = Math.abs(y + 0.054) - 0.032, qz = Math.abs(z) - 0.03;
  let d = Math.hypot(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qy, qz), 0) - 0.0165;
  d = blend(d, capsule(x, y, z, [0, 0.03, 0], [0, -0.03, 0], 0.047, 0.031), 0.03);
  let f = 9; for (const { at, r } of FINGERS) { let g = 9; for (let i = 0; i < 3; i++) g = Math.min(g, capsule(x, y, z, at[i], at[i + 1], r * (1 - i * 0.05), r * (0.95 - i * 0.05))); f = blend(f, g, 0.003); }
  d = blend(d, f, 0.012); let t = 9; for (let i = 0; i < 3; i++) t = Math.min(t, capsule(x, y, z, THUMB[i], THUMB[i + 1], 0.0178 - i * 0.0012, 0.0166 - i * 0.0012)); return blend(d, t, 0.014);
}
// The leather part of a boot, toes at +z. The sole takes over below -0.104.
const boot = (x, y, z) => {
  let d = capsule(x, y, z, [0, 0.05, -0.012], [0, -0.05, -0.02], 0.083, 0.076); d = blend(d, egg(x, y, z, [0, -0.07, -0.045], [0.07, 0.062, 0.072]), 0.04);
  d = blend(d, egg(x, y, z, [0, -0.062, 0.06], [0.076, 0.064, 0.13]), 0.05); d = blend(d, egg(x, y, z, [0, -0.082, 0.165], [0.083, 0.047, 0.084]), 0.035);
  return Math.max(d, -0.108 - y, y - 0.062);
};
const CAP = 0.168, cap = (x, y, z) => Math.max(boot(x, y, z) - 0.005, CAP - z);

// Walks round a shape and wraps a strap about it. `c` is the middle, `u` and `v` span the loop, and the strap is `w` wide.
function strap(d, c, u, v, w, thick, n, lift = 0.002, tilt = 0) {
  const ax = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], pos = [], nor = [], idx = [], S = [[-1, 0], [-0.86, 1], [0.86, 1], [1, 0]], N = [[-0.8, 0.6], [-0.3, 0.95], [0.3, 0.95], [0.8, 0.6]];
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * TAU, D = [0, 1, 2].map((k) => u[k] * Math.cos(a) + v[k] * Math.sin(a));
    S.forEach(([s, up], j) => {
      const b = [0, 1, 2].map((k) => c[k] + ax[k] * s * w * 0.5 + ax[k] * tilt * Math.sin(a)); let r = 0.02; for (let q = 0; q < 40; q++) { const e = d(Math.abs(b[0] + D[0] * r), b[1] + D[1] * r, b[2] + D[2] * r); if (e > -0.0004) break; r += Math.max(-e * 0.8, 0.0006); }
      r += lift + up * thick; pos.push(b[0] + D[0] * r, b[1] + D[1] * r, b[2] + D[2] * r); nor.push(...[0, 1, 2].map((k) => ax[k] * N[j][0] + D[k] * N[j][1]));
    });
  }
  for (let i = 0; i < n; i++) for (let j = 0; j < 3; j++) { const o = i * 4 + j; idx.push(o, o + 4, o + 1, o + 1, o + 4, o + 5); }
  return { pos, nor, idx };
}
// A three-strand rope along a list of points.
function cord(points, r, step = 0.007, seg = 9) {
  const at = [], len = points.length - 1; let total = 0; for (let i = 0; i < len; i++) total += Math.hypot(...[0, 1, 2].map((k) => points[i + 1][k] - points[i][k]));
  const n = Math.ceil(total / step); for (let i = 0; i <= n; i++) { const u = (i / n) * len, k = Math.min(len - 1, u | 0), t = u - k, q = (j) => points[clamp(j, 0, len)]; at.push([0, 1, 2].map((c) => { const [a, b, e, f] = [q(k - 1)[c], q(k)[c], q(k + 1)[c], q(k + 2)[c]]; return b + 0.5 * t * (e - a + t * (2 * a - 5 * b + 4 * e - f + t * (3 * (b - e) + f - a))); })); }
  const pos = [], nor = [], idx = [], T = new Vector3(), U = new Vector3(), V = new Vector3(0.3, 0.2, 1);
  for (let i = 0; i <= n; i++) {
    const a = at[Math.max(0, i - 1)], b = at[Math.min(n, i + 1)]; T.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(); U.crossVectors(V, T).normalize(); V.crossVectors(T, U);
    for (let j = 0; j < seg; j++) { const g = (j / seg) * TAU, k = r * (1 + 0.16 * Math.cos(3 * g - i * 1.05)), c = Math.cos(g), s = Math.sin(g); for (const q of ['x', 'y', 'z']) { nor.push(U[q] * c + V[q] * s); } pos.push(at[i][0] + (U.x * c + V.x * s) * k, at[i][1] + (U.y * c + V.y * s) * k, at[i][2] + (U.z * c + V.z * s) * k); }
  }
  for (let i = 0; i < n; i++) for (let j = 0; j < seg; j++) { const a = i * seg + j, b = i * seg + ((j + 1) % seg); idx.push(a, b, a + seg, b, b + seg, a + seg); }
  return { pos, nor, idx, seg, n };
}
const strands = (g) => (x, y, z, i) => 0.72 + 0.36 * Math.cos(3 * ((i % g.seg) / g.seg) * TAU - Math.floor(i / g.seg) * 1.05);
const put = (x, y, z, rx = 0, ry = 0, rz = 0, s = 1) => { const g = new Group(); g.position.set(x, y, z); g.rotation.set(rx, ry, rz); if (Array.isArray(s)) g.scale.set(...s); else g.scale.setScalar(s); g.updateMatrix(); return g.matrix.clone(); };
// A cast block with worn corners, standing up: half as wide as w, half as high as h.
const block = (w, h, t, seg = 16) => { const g = loft([{ x: -h, h: w * 0.8, w: t * 0.6, n: 5 }, { x: -h * 0.86, h: w, w: t, n: 6 }, { x: h * 0.86, h: w, w: t, n: 6 }, { x: h, h: w * 0.8, w: t * 0.6, n: 5 }], seg); g.rotateZ(Math.PI / 2); return g; };

function makeKit(uniforms, small, depth) {
  const kit = new Kit(), fine = small ? 0.0125 : 0.0078, seg = small ? 24 : 44;
  // Limb ends in the pose the suit is made in.
  const G = new Group(), H = new Group(), end = (at, splay, bend, s) => { G.position.set(at[0] * s, at[1], at[2]); G.rotation.set(0, 0, splay * s); H.rotation.set(bend, 0, 0); H.position.set(0, 0, 0); G.updateMatrix(); H.updateMatrix(); return new Matrix4().multiplyMatrices(G.matrix, H.matrix); };
  const hand = grow((x, y, z) => glove(x - 0.1, y, z), [0.02, -0.21, -0.07], [0.165, 0.035, 0.11], fine); for (let i = 0; i < hand.pos.length; i += 3) hand.pos[i] -= 0.1;
  const upper = grow(boot, [0, -0.125, -0.155], [0.12, 0.08, 0.27], small ? 0.02 : 0.0135, true), toe = grow(cap, [0, -0.125, 0.1], [0.12, 0.02, 0.29], small ? 0.017 : 0.0115, true), shoe = mirrored(upper), tip = mirrored(toe);
  // Outline of a sole, heel to toe, cast with a worn edge.
  const N = small ? 22 : 40, sole = { pos: [], nor: [], idx: [] }, rings = [[-0.156, 0.006], [-0.15, 0], [-0.111, 0], [-0.104, 0.007]];
  rings.forEach(([y, inset], r) => { for (let i = 0; i < N; i++) { const a = (i / N) * TAU, c = Math.cos(a), s = Math.sin(a), w = 0.083 + 0.014 * smooth(-0.3, 0.7, c) - 0.006 * bell(c + 0.1, 0.25), k = 1 / (Math.abs(c) ** 2.7 + Math.abs(s) ** 2.7) ** (1 / 2.7); sole.pos.push(s * k * (w - inset), y, 0.066 + c * k * (0.194 - inset)); const up = [-0.75, -0.2, 0.2, 0.75][r], m = Math.sqrt(1 - up * up); sole.nor.push(s * m, up, c * m); } });
  for (let r = 0; r < 3; r++) for (let i = 0; i < N; i++) { const a = r * N + i, b = r * N + ((i + 1) % N); sole.idx.push(a, b, a + N, b, b + N, a + N); }
  for (const r of [0, 3]) { const c = sole.pos.length / 3, up = r ? 1 : -1; sole.pos.push(0, rings[r][0], 0.066); sole.nor.push(0, up, 0); for (let i = 0; i < N; i++) { const p = (r * N + i) * 3; sole.pos.push(sole.pos[p], sole.pos[p + 1], sole.pos[p + 2]); sole.nor.push(0, up, 0); } for (let i = 0; i < N; i++) { const a = c + 1 + i, b = c + 1 + ((i + 1) % N); r ? sole.idx.push(c, a, b) : sole.idx.push(c, b, a); } }
  for (const s of [1, -1]) {
    const wrist = end(ARM.c, REST.sh, -REST.el, s), f = arm(s, 4), side = s < 0;
    kit.add(hand, 'rubber', f, wrist, { flip: side, shade: (x, y, z) => 0.82 + 0.18 * smooth(-0.004, -0.09, y) });
    // Rubber cuffs, rolled at both edges, over the ends of the sleeves.
    const cuff = [[-0.052, 0.05], [-0.047, 0.0565], [-0.04, 0.0575], [-0.034, 0.053], [-0.012, 0.0495], [0.004, 0.0465], [0.01, 0.0485], [0.016, 0.0475], [0.019, 0.04]].map(([x, r]) => ({ x, h: r, w: r })), g = loft(cuff, small ? 14 : 22); g.rotateZ(-Math.PI / 2);
    kit.add(g, 'cuff', f, wrist);
    const foot = end(LEG.c, REST.hip, REST.kn, s), b = leg(s, 3);
    kit.add(shoe, 'leather', b, foot, { shade: (x, y) => 0.7 + 0.3 * smooth(-0.105, -0.07, y) }); kit.add(tip, 'brass', b, foot); kit.add(sole, 'sole', b, foot);
    // Straps over the instep and round the ankle, buckled on the outside.
    const inst = strap(boot, [0, -0.052, 0.062], [1, 0, 0], [0, 0.94, 0.34], 0.026, 0.0045, seg), ank = strap(boot, [0, 0.014, -0.012], [1, 0, 0], [0, -0.16, -0.987], 0.024, 0.0045, seg), top = strap(boot, [0, 0.05, -0.012], [1, 0, 0], [0, 0, -1], 0.017, 0.004, seg);
    kit.add(strap(boot, [0, -0.082, CAP + 0.002], [1, 0, 0], [0, 1, 0], 0.011, 0.004, seg, 0.005), 'brass', b, foot); kit.add(inst, 'strap', b, foot); kit.add(ank, 'strap', b, foot); kit.add(top, 'strap', b, foot);
    for (const [x, y, z, rx] of [[0.0755, -0.028, 0.071, 0.35], [0.09, 0.008, 0.006, 0]]) { const m = foot.clone().multiply(put(x * s, y, z, rx, (Math.PI / 2 - (z < 0.05 ? 0.2 : 0)) * s, 0, [1.1, 1.25, 1])); kit.add(new TorusGeometry(0.0125, 0.0032, 6, 4, TAU).rotateZ(Math.PI / 4), 'brass', b, m); kit.add(new CylinderGeometry(0.002, 0.002, 0.024, 5).rotateZ(Math.PI / 2), 'brass', b, m); }
  }

  /* the belt */
  const band = strap(trunk, [0, 0.02, 0], [1, 0, 0], [0, 0, 1], 0.05, 0.008, small ? 36 : 64, 0.005); kit.add(band, 'strap', BONE.waist);
  // Finds the cloth in a direction round his middle, a = 0 straight ahead.
  const rim = (a, y, lift) => { const c = [Math.sin(a), Math.cos(a)]; let r = 0.1; while (trunk(Math.abs(c[0] * r), y, c[1] * r) < 0 && r < 0.4) r += 0.001; r += lift; const e = 0.02, p = (q) => { let k = 0.1; while (trunk(Math.abs(Math.sin(q) * k), y, Math.cos(q) * k) < 0 && k < 0.4) k += 0.001; return [Math.sin(q) * k, Math.cos(q) * k]; }, [x1, z1] = p(a - e), [x2, z2] = p(a + e); return { x: c[0] * r, z: c[1] * r, turn: Math.atan2(-(z2 - z1), x2 - x1) }; };
  const lump = block(0.041, 0.036, 0.017, small ? 12 : 20);
  for (const a of [0.86, -0.86, -1.45, 2.1, -2.05, 2.72, -2.72]) {
    const q = rim(a, 0.02, 0.026), m = put(q.x, 0.019, q.z, 0, q.turn, 0); kit.add(lump, 'lead', BONE.waist, m);
    // Each one is threaded on a loop of leather.
    kit.add(block(0.0105, 0.0385, 0.02, 8), 'strap', BONE.waist, m);
  }
  const b0 = rim(0, 0.02, 0.018), clasp = put(b0.x, 0.02, b0.z, 0, 0, 0, [1.25, 1, 1]); kit.add(new TorusGeometry(0.036, 0.0058, 8, 4).rotateZ(Math.PI / 4), 'brass', BONE.waist, clasp); kit.add(new CylinderGeometry(0.0038, 0.0038, 0.052, 6).rotateZ(Math.PI / 2), 'brass', BONE.waist, clasp);

  /* a knife in its sheath, on his left hip */
  const kq = rim(1.62, -0.02, 0.022), knife = put(kq.x + 0.006, -0.03, kq.z, 0.1, kq.turn, 0, 1).multiply(put(0, 0, 0, -0.08, 0, 0.06)), kb = leg(1, 0);
  const slip = loft([{ x: -0.165, h: 0.004, w: 0.004 }, { x: -0.155, h: 0.013, w: 0.007 }, { x: -0.11, h: 0.018, w: 0.009, n: 3 }, { x: 0, h: 0.021, w: 0.011, n: 3 }, { x: 0.012, h: 0.021, w: 0.011, n: 3 }], small ? 10 : 16).rotateZ(Math.PI / 2), tipB = loft([{ x: -0.17, h: 0.003, w: 0.003 }, { x: -0.16, h: 0.0135, w: 0.0085 }, { x: -0.128, h: 0.018, w: 0.0105, n: 3 }, { x: -0.126, h: 0.012, w: 0.006, n: 3 }], small ? 10 : 16).rotateZ(Math.PI / 2);
  kit.add(slip, 'leather', kb, knife); kit.add(tipB, 'brass', kb, knife); kit.add(block(0.0235, 0.011, 0.0135, 12), 'brass', kb, knife.clone().multiply(put(0, 0.006, 0)));
  kit.add(loft([{ x: 0.014, h: 0.011, w: 0.009 }, { x: 0.02, h: 0.0125, w: 0.0105 }, { x: 0.05, h: 0.0145, w: 0.012 }, { x: 0.075, h: 0.0115, w: 0.01 }, { x: 0.09, h: 0.0135, w: 0.0115 }], 12).rotateZ(Math.PI / 2), 'wood', kb, knife); kit.add(new SphereGeometry(0.0135, 10, 8), 'brass', kb, knife.clone().multiply(put(0, 0.093, 0, 0, 0, 0, [1, 0.6, 0.9])));
  kit.add(block(0.011, 0.034, 0.004, 8), 'strap', kb, knife.clone().multiply(put(0, 0.028, -0.014)));

  /* a rubber gasket where the suit is clamped to the breastplate */
  const gasket = loft([[0.398, 0.93], [0.402, 0.965], [0.41, 0.985], [0.424, 0.99], [0.436, 0.99], [0.45, 0.9]].map(([x, k]) => ({ x, h: 0.32 * k, w: 0.259 * k })), small ? 32 : 56).rotateZ(Math.PI / 2); kit.add(gasket, 'cuff', BONE.chest);

  /* a lead weight on his chest and one on his back, hung over the breastplate and tied round him */
  const face = (z) => (x, y) => { let r = 0.1; while (trunk(Math.abs(x), y, z * r) < 0 && r < 0.4) r += 0.001; return r; };
  for (const z of [1, -1]) {
    // Cast to the curve of his chest, with a raised lip and a boss in the middle.
    const on = face(z), curve = ramp(Array.from({ length: 6 }, (_, i) => [i * 0.024, on(i * 0.024, 0.225)]));
    const slab = mirrored(grow((x, y, q) => {
      const v = y - 0.225, w = 0.088 + 0.012 * smooth(-0.1, 0.02, v) - 0.03 * smooth(-0.06, -0.1, v), ax = Math.max(x - w + 0.03, 0), ay = Math.max(Math.abs(v) - 0.064, 0), side = Math.hypot(ax, ay) - 0.03, deep = Math.abs(q - curve(x) - 0.019) - 0.013 - 0.0055 * smooth(-0.017, -0.011, side) - 0.005 * smooth(0.037, 0.022, Math.hypot(x, v));
      const a = Math.max(side + 0.007, 0), b = Math.max(deep + 0.007, 0); return Math.hypot(a, b) - 0.007 + Math.min(Math.max(side, deep) + 0.007, 0);
    }, [0, 0.12, 0.1], [0.115, 0.33, 0.32], small ? 0.0145 : 0.0088, true)); if (z < 0) { for (let i = 2; i < slab.pos.length; i += 3) { slab.pos[i] *= -1; slab.nor[i] *= -1; } for (let i = 0; i < slab.idx.length; i += 3) { const q = slab.idx[i]; slab.idx[i] = slab.idx[i + 1]; slab.idx[i + 1] = q; } }
    kit.add(slab, 'lead', BONE.chest);
    for (const s of [1, -1]) {
      // Each rope goes over the rim and round one of the bolts.
      const lug = z * (on(0.058, 0.305) + 0.018); kit.add(new TorusGeometry(0.0125, 0.0045, 7, 14), 'brass', BONE.chest, put(s * 0.058, 0.318, lug, 0, 0.5 * s, 0));
      const hang = cord([[s * 0.058, 0.316, lug + z * 0.006], [s * 0.066, 0.345, lug + z * 0.016], [s * 0.077, 0.395, z * 0.262], [s * 0.086, 0.436, z * 0.268], [s * 0.096, 0.464, z * 0.262], [s * 0.101, 0.479, z * 0.238], [s * 0.092, 0.488, z * 0.217], [s * 0.073, 0.49, z * 0.213], [s * 0.056, 0.481, z * 0.231], [s * 0.062, 0.471, z * 0.257], [s * 0.084, 0.459, z * 0.268]], 0.0072, small ? 0.012 : 0.006, small ? 6 : 9);
      kit.add(hang, 'rope', BONE.chest, null, { shade: strands(hang), loose: (x, y) => bell(y - 0.37, 0.035) * 0.8 });
      const knot = cord(Array.from({ length: 7 }, (_, i) => { const a = (i / 6) * TAU * 1.1; return [s * 0.058 + Math.cos(a) * 0.012, 0.33 + i * 0.0022, lug + z * 0.012 + Math.sin(a) * 0.011]; }), 0.006, small ? 0.012 : 0.006, 6); kit.add(knot, 'rope', BONE.chest, null, { shade: strands(knot) });
    }
  }
  // The lashing that keeps both weights from swinging: from the front one, round his ribs, to the back one.
  for (const s of [1, -1]) {
    const pts = []; for (let i = 0; i <= 14; i++) { const u = i / 14, a = 0.36 + u * (Math.PI - 0.72), y = 0.168 + 0.018 * Math.sin(u * Math.PI) + (s > 0 ? 0.004 : -0.004) * Math.sin(u * 9), q = rim(a * s, y, 0.0135); pts.push([q.x, y, q.z]); }
    const lash = cord(pts, 0.0062, small ? 0.014 : 0.0075, small ? 6 : 8); kit.add(lash, 'rope', BONE.chest, null, { shade: strands(lash) });
  }
  const { a } = kit; return mesh({ position: [a.position, 3], normal: [a.normal, 3], aBone: [a.aBone, 4], aPull: [a.aPull, 4], aTint: [a.aTint, 3], aShine: [a.aShine, 3], aFold: [a.aFold, 4], aCloth: [a.aCloth, 4], aSleeve: [a.aSleeve, 1] }, kit.idx, kitMaterial(uniforms), depth);
}

/* ---------- putting it on ---------- */

// Makes the suit and gear for a set of joints. `fit` has to run after the joints have moved, and before anything is drawn.
export function makeSuit(j, small) {
  const uniforms = { uBones: { value: new Float32Array(BONES * 16) }, uBend: { value: new Float32Array(8) }, uDrag: { value: new Vector3() }, uLift: { value: new Float32Array(2) } }, depth = shadowOf(uniforms);
  j.spine.add(makeCloth(uniforms, small, depth), makeKit(uniforms, small, depth));
  const Q = () => new Group().quaternion, one = Q(), turn = Q(), part = Q(), base = Q(), back = Q(), M = new Matrix4(), T = new Matrix4(), pelvis = new Matrix4(), from = new Vector3(), to = new Vector3(), v = new Vector3(), flat = uniforms.uBones.value, bend = uniforms.uBend.value;
  const store = (i, m) => { for (let k = 0; k < 16; k++) flat[i * 16 + k] = m.elements[k]; };
  // Turns about a joint: the suit's point `a` ends up at `b`, turned by q.
  const about = (i, a, b, q, parent) => { M.makeRotationFromQuaternion(q); v.copy(a).applyQuaternion(q); M.setPosition(b.x - v.x, b.y - v.y, b.z - v.z); store(i, parent ? T.multiplyMatrices(parent, M) : M); };
  // How each limb was turned when the suit was made.
  const made = (s, joint, splay, bend, l1) => { const g = new Group(), h = new Group(); g.rotation.set(0, 0, splay * s); h.rotation.set(bend, 0, 0); const at = new Vector3(joint[0] * s, joint[1], joint[2]); return { at, un: g.quaternion.clone().invert(), unbend: h.quaternion.clone().invert(), mid: new Vector3(0, -l1, 0).applyQuaternion(g.quaternion).add(at) }; };
  const limbs = [1, -1].map((s) => ({ s, arm: made(s, JOINT.sh, REST.sh, -REST.el, JOINT.upper), leg: made(s, JOINT.hip, REST.hip, REST.kn, JOINT.thigh), A: s > 0 ? j.L : j.R, B: s > 0 ? j.LL : j.RL }));
  const drag = uniforms.uDrag.value, wake = new Vector3();
  function hang(rest, q1, q2, l1, steps, first, parent) {
    // The first joint, in steps, then halfway through the second, then the rest of the limb.
    turn.copy(q1).multiply(rest.un); for (let k = 1; k <= steps; k++) about(first + k - 1, rest.at, rest.at, part.copy(one).slerp(turn, k / steps), parent);
    to.set(0, -l1, 0).applyQuaternion(q1).add(rest.at); base.copy(q2).multiply(rest.unbend);
    for (let k = 1; k <= 2; k++) about(first + steps + k - 1, rest.mid, to, part.copy(q1).multiply(back.copy(one).slerp(base, k / 2)).multiply(rest.un), parent);
  }
  // vx, vy: how fast he is going, in metres a second.
  return function fit(dt = 0, vx = 0, vy = 0) {
    turn.copy(j.spine.quaternion).invert(); from.set(0, 0, 0);
    about(BONE.chest, from, from, one); about(BONE.waist, from, from, part.copy(one).slerp(turn, 0.5)); about(BONE.pelvis, from, from, turn); pelvis.copy(M);
    bend[BEND.waist] = clamp(j.spine.rotation.x / 0.5, -0.15, 1);
    limbs.forEach(({ s, arm: a, leg: l, A, B }, i) => {
      hang(a, A.sh.quaternion, A.el.quaternion, JOINT.upper, 3, arm(s, 0), null); hang(l, B.hip.quaternion, B.kn.quaternion, JOINT.thigh, 2, leg(s, 0), pelvis);
      bend[BEND.el + i] = clamp((-A.el.rotation.x - 0.2) / 1.1, -0.2, 1.15); bend[BEND.kn + i] = clamp((B.kn.rotation.x - 0.2) / 1.3, -0.2, 1.15); bend[BEND.hip + i] = clamp(-B.hip.rotation.x / 1.1, -0.2, 1.1);
      // How high the arm is: -1 hangs down, 0 is level.
      v.set(0, -1, 0).applyQuaternion(A.sh.quaternion); uniforms.uLift.value[i] = v.y;
    });
    // The water holds the loose parts back: up as he sinks, down as he climbs.
    if (dt > 0) { v.set(clamp(-vx * 0.0045, -0.016, 0.016), clamp(vy * 0.0042, -0.018, 0.018), 0); wake.lerp(v, Math.min(1, dt * 4)); }
    if (!dt) wake.set(0, 0, 0);
    j.root.getWorldQuaternion(part); part.multiply(j.body.quaternion).multiply(j.spine.quaternion).invert(); drag.copy(wake).applyQuaternion(part);
  };
}
