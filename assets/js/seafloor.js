// What lies on the seabed: the shipwreck, and the plants and lost gear around the diver.
import { Group, Mesh, MeshStandardMaterial } from '../vendor/vendor.js';
import { wet } from './sea.js';
import { merge, bumps, speck } from './models.js';
import { curve, tube } from './animals.js';

const TAU = Math.PI * 2;
const mix = (a, b, t) => a + (b - a) * t;
const add = (a, b, k = 1) => a.map((v, i) => v + b[i] * k);
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (v) => { const l = Math.hypot(...v) || 1; return v.map((k) => k / l); };

/* ---------- old wood, rope and iron ---------- */

// Every piece carries what it is made of (uv.x: 0 plank, 1 upright timber, 2 rope, 3 iron) and how light it is (uv.y).
// A length of wood from rows of four corners. Each corner is there twice, so the edges stay crisp.
const slab = (rows, kind, tone, inner = tone) => {
  const g = tube(rows.map(([a, b, c, d]) => [a, b, b, c, c, d, d, a]), (t, j) => [kind, j > 0.45 && j < 0.7 ? inner : tone]);
  return g;
};
// Two directions square to a path at each of its points.
const frames = (path) => path.map((p, i) => {
  const dir = unit(add(path[Math.min(i + 1, path.length - 1)], path[Math.max(i - 1, 0)], -1)), side = unit(cross(dir, Math.abs(dir[1]) < 0.9 ? [0, 1, 0] : [0, 0, 1]));
  return [p, side, cross(side, dir)];
});
const timber = (path, wide, tall, kind, tone) => slab(frames(path).map(([p, s, u]) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => add(add(p, s, (a * wide) / 2), u, (b * tall) / 2))), kind, tone);
// A round pole, thinner towards one end. `snap` splinters that end.
const pole = (path, r0, r1, kind, tone, { seg = 12, snap = 0 } = {}) => tube(frames(path).map(([p, s, u], i, all) => Array.from({ length: seg }, (_, j) => {
  const a = (j / seg) * TAU, r = mix(r0, r1, i / (all.length - 1)), last = i === all.length - 1, dir = cross(s, u);
  const q = add(add(p, s, Math.cos(a) * r), u, Math.sin(a) * r);
  return last && snap ? add(q, dir, -snap * (0.2 + speck(j * 3.1, r0 * 91)) * (dir[1] < 0 ? -1 : 1) * -1) : q;
})), () => [kind, tone]);
const line = (a, b, n, bend = () => [0, 0, 0]) => Array.from({ length: n + 1 }, (_, i) => add(a.map((v, k) => mix(v, b[k], i / n)), bend(i / n)));
const rope = (a, b, sag, r = 0.028) => pole(line(a, b, 14, (t) => [0, -sag * 4 * t * (1 - t), 0]), r, r, 2, 0.8, { seg: 6 });

// Wood that has been under water for a hundred years: grain, rot, rust around the bolts, and algae on top.
export const oldWood = (density, extra = '') => wet(new MeshStandardMaterial({ color: '#ffffff', roughness: 0.95 }), density, {
  key: `wood${extra ? 'rim' : ''}`, vertexPars: 'varying vec2 vTag;', vertex: 'vTag = uv;',
  pars: 'varying vec2 vTag; uniform mat3 normalMatrix;',
  surface: /* glsl */ `
    float px = max(length(dFdx(vObj)), length(dFdy(vObj))), near = 1.0 - smoothstep(0.02, 0.07, px);
    vec3 wp = vTag.x > 0.5 && vTag.x < 1.5 ? vObj.yxz : vObj; // x runs along the grain
    vec4 board = grain(wp * vec3(0.8, 2.6, 2.6)), pit = grain(wp * vec3(2.4, 13.0, 13.0) + 5.0), fibre = vec4(0.0, 0.0, 0.0, 0.5);
    if (near > 0.0) fibre = grain(wp * vec3(5.0, 46.0, 46.0));
    vec3 woodN = board.xyz * 0.1 + pit.xyz * 0.16 + fibre.xyz * 0.16 * near;
    float up = (vec4(normalize(vNormal), 0.0) * viewMatrix).y;
    if (vTag.x < 1.5) {
      float rot = smoothstep(0.58, 0.8, board.w + (pit.w - 0.5) * 0.4);
      diffuseColor.rgb = mix(vec3(0.075, 0.052, 0.034), vec3(0.27, 0.205, 0.135), pit.w * 0.6 + fibre.w * 0.4) * (0.7 + 0.6 * board.w);
      diffuseColor.rgb *= 1.0 - 0.7 * rot;
      // Bolts at every rib, bleeding rust.
      vec2 bolt = vec2(fract(wp.x / 0.61) - 0.5, fract(wp.y / 0.27) - 0.5) * vec2(0.61, 0.27); float bleed = smoothstep(0.17, 0.0, length(bolt * vec2(1.0, bolt.y < 0.0 ? 0.55 : 1.3)));
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.25, 0.085, 0.025), bleed * smoothstep(0.35, 0.7, pit.w) * 0.7);
    } else if (vTag.x < 2.5) diffuseColor.rgb = vec3(0.2, 0.17, 0.11) * (0.6 + 0.8 * grain(vObj * 21.0).w);
    else diffuseColor.rgb = mix(vec3(0.05, 0.045, 0.045), vec3(0.3, 0.11, 0.035), smoothstep(0.3, 0.75, pit.w));
    float weed = smoothstep(0.1, 0.9, up) * smoothstep(0.35, 0.65, board.w * 0.6 + pit.w * 0.4);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.07, 0.11, 0.045), weed * 0.75);
    diffuseColor.rgb *= vTag.y;
    // Darker where it goes into the sand.
    diffuseColor.rgb *= mix(0.3, 1.0, smoothstep(0.0, 0.9, vWorldP.y - uFloorY - 0.12));
    roughnessFactor = clamp(0.98 - 0.35 * fibre.w * (1.0 - weed) - (vTag.x > 2.5 ? 0.2 : 0.0), 0.5, 1.0);`,
  normal: /* glsl */ `
    if (vTag.x > 0.5 && vTag.x < 1.5) woodN = woodN.yxz;
    vec3 dent = normalMatrix * woodN / length(normalMatrix[0]);
    normal = normalize(normal - dent + normal * dot(normal, dent));
    ${extra}`,
});

/* ---------- the shipwreck ---------- */

// An old wooden sailing ship, 13 units long, with its bow at +x. It lies in the haze behind the diver.
export function makeWreck(small) {
  const parts = [], N = small ? 15 : 21, strakes = small ? 8 : 11;
  const beam = curve([[0, 1.0], [0.14, 1.45], [0.4, 1.78], [0.65, 1.68], [0.84, 1.12], [0.94, 0.54], [1, 0.08]]), sheer = curve([[0, 3.7], [0.2, 3.05], [0.5, 2.6], [0.8, 3.0], [1, 3.9]]);
  // A point on the hull: u from stern to bow, v from keel to rail, on side s.
  const hull = (u, v, s, out = 0) => { const a = (v * Math.PI) / 2; return [mix(-6.3, 5.8, u) + 1.0 * v * v * u ** 7 - 0.6 * v * (1 - u) ** 6, sheer(u)[0] * (1 - Math.cos(a)) ** 0.9 - out * 0.4 * (1 - v), s * Math.max(0.03, beam(u)[0] + out) * Math.sin(a) ** 0.62]; };
  const near = -1; // the side that faces the camera
  const rnd = (i, j) => speck(i * 7.3 + 1.7, j * 3.9 + 0.4);
  const gone = (u, v, s, i, j) => {
    const pit = (cu, cv, ru, rv) => Math.max(0, 1 - ((u - cu) / ru) ** 2 - ((v - cv) / rv) ** 2);
    const hole = s === near ? pit(0.44, 0.7, 0.13, 0.26) + pit(0.79, 0.62, 0.055, 0.14) + pit(0.17, 0.92, 0.1, 0.2) : pit(0.6, 0.95, 0.16, 0.4) + pit(0.25, 0.9, 0.12, 0.3);
    return hole + (rnd(i + s * 31, j) - 0.5) * 0.55 > 0.2 || v > 0.82 + 0.26 * bumps(u * 7 + s * 5, 2.2) || rnd(j * 2 + s * 17, i) > 0.955;
  };

  for (const s of [1, -1]) {
    // Planks, in runs between the gaps.
    for (let j = 0; j < strakes; j++) {
      const v0 = 0.16 + (j / strakes) * 0.86, v1 = v0 + (0.86 / strakes) * 0.93; let from = -1;
      for (let i = 0; i <= N; i++) {
        const there = i < N && !gone((i + 0.5) / N, (v0 + v1) / 2, s, i, j);
        if (there && from < 0) from = i;
        if (!there && from >= 0) {
          const a = Math.max(0, (from - 0.3 * rnd(from, j + 9)) / N), b = Math.min(1, (i - (i < N ? 0.45 * rnd(i, j + 5) : 0)) / N), n = Math.max(1, i - from), tone = 0.75 + 0.5 * rnd(from + 3, j + s * 7), warp = 0.05 * (rnd(j, from) - 0.3);
          parts.push(slab(Array.from({ length: n + 1 }, (_, k) => { const u = mix(a, b, k / n), w = 0.05 + warp * Math.abs(2 * (k / n) - 1) ** 3; return [hull(u, v0, s, w), hull(u, v1, s, w), hull(u, v1, s, w - 0.075), hull(u, v0, s, w - 0.075)]; }), 0, tone, 0.28));
          from = -1;
        }
      }
    }
    // Ribs, standing clear wherever the planks are gone.
    for (let i = 0; i < N; i++) {
      const u = (i + 0.5) / N; if (u > 0.955) continue;
      const top = s === near ? 0.8 + 0.42 * bumps(i * 0.9 + 3, 5.5) : 0.9 + 0.34 * bumps(i * 0.8, 8.5), m = small ? 5 : 8;
      parts.push(slab(Array.from({ length: m + 1 }, (_, k) => { const v = mix(0.2, top, k / m), d = 0.075; return [hull(u - d / 12, v, s, -0.03), hull(u + d / 12, v, s, -0.03), hull(u + d / 12, v, s, -0.2), hull(u - d / 12, v, s, -0.2)]; }), 1, 0.85, 0.45));
    }
    // The rail, what is left of it.
    for (const [a, b] of s === near ? [[0.58, 0.72], [0.86, 0.995]] : [[0.02, 0.14], [0.78, 0.995]]) parts.push(timber(Array.from({ length: 6 }, (_, k) => hull(mix(a, b, k / 5), 1.02, s, 0.03)), 0.2, 0.1, 0, 1.05));
  }
  // The dark of the hold, so the holes don't look straight through to open water.
  for (let i = 0; i < 6; i++) {
    const a = 0.06 + i * 0.15, b = a + 0.15;
    parts.push(slab([0.12, 0.35, 0.55, 0.7, 0.8].map((v) => [hull(a, v, 1, -0.24), hull(b, v, 1, -0.24), hull(b, v, 1, -0.28), hull(a, v, 1, -0.28)]), 0, 0.1));
  }
  // Stem, stern post and keel.
  parts.push(timber(Array.from({ length: 9 }, (_, k) => add(hull(1, 0.1 + k * 0.125, 1), [0.1, 0, -0.08])), 0.2, 0.3, 1, 0.9), timber([[-6.4, 0, 0], [-6.75, 1.8, 0], [-7.0, 3.9, 0]], 0.2, 0.26, 1, 0.85), timber([[-6.3, 0.02, 0], [0, -0.05, 0], [5.9, 0.05, 0]], 0.24, 0.3, 0, 0.6));
  for (let j = 0; j < 5; j++) if (j !== 2) { const v = 0.52 + j * 0.1, a = hull(0, v, -1), b = hull(0, v, j === 4 ? 0.1 : 1); parts.push(timber(line(a, b, 2), 0.07, 0.24, 0, 0.8)); }
  // Deck beams, some snapped, and a few boards still nailed down at the bow.
  for (let i = 2; i < N - 1; i += 2) { const u = (i + 0.5) / N, whole = rnd(i, 77) > 0.45, a = hull(u, 0.87, 1), b = hull(u, 0.87, -1); parts.push(timber(whole ? line(a, b, 2) : line(a, add(a.map((v, k) => mix(v, b[k], 0.55)), [0, -0.45, 0]), 2), 0.14, 0.17, 0, 0.6)); }
  for (let k = -2; k <= 2; k++) parts.push(timber(line([mix(1.4, 2.4, rnd(k, 3)), 2.72, k * 0.26], [4.6 - Math.abs(k) * 0.3, 3.0, k * 0.17], 3), 0.22, 0.05, 0, 0.9));

  // Two snapped masts, a crooked yard, a fallen topmast and the stump of the bowsprit.
  const fore = [2.15, 0.6, 0], foreTop = [2.75, 7.35, 0.1], main = [-1.9, 0.6, 0], mainTop = [-1.75, 5.7, -0.05];
  parts.push(pole(line(fore, foreTop, 10), 0.21, 0.13, 1, 1, { snap: 0.55 }), pole(line(main, mainTop, 9), 0.24, 0.18, 1, 0.95, { snap: 0.8 }));
  parts.push(pole(line([-1.95, 5.15, -0.35], [-5.75, 2.7, -1.0], 8, (t) => [0, 0.16 * Math.sin(t * 3), 0]), 0.15, 0.09, 0, 0.9, { snap: 0.4 }), pole(line([1.2, 4.75, -0.35], [4.1, 6.15, 0.3], 8, (t) => [0, 0.12 * Math.sin(t * 3.1), 0]), 0.08, 0.075, 0, 1, { snap: 0.25 }), pole(line([5.9, 3.55, 0], [7.4, 4.23, 0], 5), 0.17, 0.12, 0, 1, { snap: 0.45 }));
  for (const [x, y, r] of [[2.35, 2.9, 0.2], [2.62, 5.75, 0.165], [-1.86, 2.8, 0.235], [-1.77, 5.0, 0.205]]) parts.push(pole([[x, y, 0], [x + 0.012, y + 0.14, 0]], r + 0.025, r + 0.025, 3, 0.9));
  // Rigging: a few stays still hold, the rest hangs.
  const r1 = hull(0.6, 1, near), r2 = hull(0.8, 1, near), r3 = hull(0.63, 1, 1), r4 = hull(0.3, 1, near);
  parts.push(rope([2.68, 6.3, 0], r1, 0.22), rope([2.7, 6.45, 0], r2, 0.35), rope([2.72, 6.75, 0], [7.3, 4.2, 0], 0.7), rope([-1.8, 5.2, 0], r4, 0.3));
  parts.push(rope([3.9, 6.05, 0.25], [3.72, 3.75, 0.2], 0.05), rope([1.5, 4.9, -0.3], [1.7, 3.1, -0.42], -0.06), rope([-4.2, 3.72, -0.72], [-4.05, 1.9, -0.95], 0.04));
  if (!small) parts.push(rope([2.68, 6.2, 0], r3, 0.4), rope([2.7, 6.6, 0], [-1.75, 5.3, 0], 1.15), rope([3.3, 5.75, 0.1], [3.42, 4.3, 0.05], -0.05), rope([6.9, 4.0, 0], [6.8, 2.5, 0.1], 0.05));

  // A thin cool edge of light, just enough to lift it off the black.
  const wood = oldWood(0.045, /* glsl */ `
    float rim = pow(1.0 - abs(dot(normal, normalize(vViewPosition))), 2.2);
    totalEmissiveRadiance += vec3(0.03, 0.075, 0.1) * (0.12 + rim * (0.55 + 0.75 * max(up, 0.0))) * mix(0.35, 1.0, vTag.y);`);
  const ship = new Mesh(merge(parts), wood), g = new Group();
  // Heeled over towards the diver, down by the stern and sunk in the sand.
  ship.rotation.set(0.2, 0, 0.055); ship.position.y = -0.95; ship.userData.thin = small;
  g.add(ship); g.rotation.y = Math.PI + 0.2;
  // Where the hull meets the sand, for its soft dark footprint.
  g.userData.foot = Array.from({ length: 12 }, (_, i) => { const u = i / 11; return [mix(-6.2, 5.6, u), beam(u)[0] * 0.75 + 0.35]; });
  return g;
}
