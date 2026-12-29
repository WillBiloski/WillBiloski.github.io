// What lies on the seabed: the shipwreck, and the plants and lost gear around the diver.
import {
  Group, Mesh, InstancedMesh, Object3D, BufferGeometry, Float32BufferAttribute, IcosahedronGeometry, MeshStandardMaterial, Vector3, Color, DynamicDrawUsage, DoubleSide,
} from '../vendor/vendor.js';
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
export const oldWood = (density, extra = '', sink = 0.3) => wet(new MeshStandardMaterial({ color: '#ffffff', roughness: 0.95 }), density, {
  key: `wood${extra ? 'rim' : ''}`, vertexPars: 'varying vec2 vTag;', vertex: 'vTag = uv;',
  pars: 'varying vec2 vTag; uniform mat3 normalMatrix;',
  surface: /* glsl */ `
    float px = max(length(dFdx(vObj)), length(dFdy(vObj))), near = 1.0 - smoothstep(0.02, 0.07, px);
    vec3 wp = vTag.x > 0.5 && vTag.x < 1.5 ? vObj.yxz : vObj; // x runs along the grain
    vec4 board = grain(wp * vec3(0.8, 2.6, 2.6)), pit = grain(wp * vec3(2.4, 13.0, 13.0) + 5.0), fibre = vec4(0.0, 0.0, 0.0, 0.5);
    if (near > 0.0) fibre = grain(wp * vec3(5.0, 46.0, 46.0));
    if (vTag.x > 2.5) pit = grain(vObj * 9.0); // iron has no grain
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
    else diffuseColor.rgb = mix(vec3(0.05, 0.045, 0.045), vec3(0.3, 0.11, 0.035), smoothstep(0.25, 0.85, pit.w * 0.7 + fibre.w * 0.3));
    float weed = smoothstep(0.1, 0.9, up) * smoothstep(0.35, 0.65, board.w * 0.6 + pit.w * 0.4);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.07, 0.11, 0.045), weed * 0.75);
    diffuseColor.rgb *= vTag.y;
    // Darker where it goes into the sand.
    diffuseColor.rgb *= mix(0.3, 1.0, smoothstep(0.0, ${sink.toFixed(2)}, vWorldP.y - uFloorY));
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
    totalEmissiveRadiance += vec3(0.03, 0.075, 0.1) * (0.12 + rim * (0.55 + 0.75 * max(up, 0.0))) * mix(0.35, 1.0, vTag.y);`, 1);
  const ship = new Mesh(merge(parts), wood), g = new Group();
  // Heeled over towards the diver, down by the stern and sunk in the sand.
  ship.rotation.set(0.2, 0, 0.055); ship.position.y = -0.95; ship.userData.thin = small;
  g.add(ship); g.rotation.y = Math.PI + 0.2;
  // Where the hull meets the sand, for its soft dark footprint.
  g.userData.foot = Array.from({ length: 12 }, (_, i) => { const u = i / 11; return [mix(-6.2, 5.6, u), beam(u)[0] * 0.75 + 0.35]; });
  return g;
}

/* ---------- plants ---------- */

// Rows of points into a flat, slightly folded leaf. uv.x says what it is (0 grass, 1 kelp leaf, 2 kelp stalk) and uv.y how freely it sways.
function leaf(rows, kind) {
  const pos = [], uv = [], idx = [], n = rows[0].p.length;
  rows.forEach(({ p, t }, i) => p.forEach((v, j) => { pos.push(...v); uv.push(kind, t); if (i && j) { const a = i * n + j; idx.push(a - n - 1, a - n, a, a - n - 1, a, a - 1); } }));
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}
// One blade of eelgrass, a metre tall before it is scaled.
const grassBlade = () => leaf([0, 0.14, 0.3, 0.47, 0.64, 0.8, 0.92, 1].map((t) => {
  const w = 0.026 * Math.min(1, 0.6 + t * 2) * Math.sqrt(Math.max(0.02, 1 - Math.max(0, (t - 0.8) / 0.2) ** 2)), z = 0.2 * t * t, y = t * (1 - 0.06 * t);
  return { t, p: [[-w, y, z], [0, y, z - w * 0.5], [w, y, z]] };
}), 0);
// A stalk of kelp: a thin winding stem with long ruffled leaves, each on its own small float.
function kelpStalk() {
  const at = (t) => [Math.sin(t * 7) * 0.02, t, Math.cos(t * 5.5) * 0.02 - 0.02], parts = [];
  const stem = pole(Array.from({ length: 15 }, (_, i) => at(i / 14)), 0.0065, 0.003, 2, 0, { seg: 5 }), tag = stem.attributes.uv, y = stem.attributes.position;
  for (let i = 0; i < tag.count; i++) tag.setY(i, Math.max(0, y.getY(i)));
  parts.push(stem);
  for (let k = 0; k < 26; k++) {
    const t = 0.1 + (k / 26) * 0.89, a = k * 2.4 + speck(k, 3) * 0.7, len = (0.15 + 0.08 * speck(k, 8)) * (1.15 - t * 0.4), o = at(t), c = Math.cos(a), s = Math.sin(a), lift = 0.75 + 0.35 * speck(k, 5);
    parts.push(leaf([0, 0.06, 0.16, 0.3, 0.45, 0.6, 0.75, 0.88, 1].map((u) => {
      // A small round float at the stem, then a long narrow blade that streams upwards and bends over at the tip.
      const out = len * (0.62 * u + 0.18 * Math.sin(u * 2.6)) + 0.004, rise = len * (lift * u - 0.55 * u ** 2.6), w = u < 0.05 ? 0.003 : u < 0.1 ? 0.0085 : 0.0135 * Math.sin(Math.PI * Math.min(0.985, 0.14 + u * 0.85)) ** 0.6, wave = 0.0035 * Math.sin(u * 23 + k);
      return { t: t + u * 0.16, p: [-1, 0, 1].map((j) => [o[0] + c * out - s * w * j, o[1] + rise + wave * j + (j ? 0 : -0.003), o[2] + s * out + c * w * j]) };
    }), 1));
  }
  return merge(parts);
}

const plant = (puff) => wet(new MeshStandardMaterial({ color: '#ffffff', roughness: 0.62, side: DoubleSide }), 0.075, {
  key: 'plant', uniforms: { uPuff: { value: puff } },
  vertexPars: 'uniform float uTime; uniform vec3 uPuff; varying vec3 vTag;',
  vertex: /* glsl */ `
    // The whole bed leans with one slow surge, each blade a little out of step. Roots stay put.
    vec3 root = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
    float big = length(instanceMatrix[0].xyz), own = fract(sin(dot(root.xz, vec2(12.9, 78.2))) * 43758.5), soft = uv.x > 0.5 ? 0.42 : 1.0;
    float surge = uTime * 0.8 * (0.5 + 0.5 * soft) + root.x * 0.5 + root.z * 0.3 - uv.y * 0.9;
    vec2 push = vec2(sin(surge) * 0.21 + 0.05 + sin(uTime * 1.9 + own * 40.0 - uv.y * 1.6) * 0.045, cos(surge * 0.8 + own * 2.0) * 0.09) * uv.y * uv.y * soft;
    // The puff of silt from his boots brushes past, strongest close by.
    vec2 away = root.xz - uPuff.xy; float far = length(away);
    push += away / max(far, 0.3) * exp(-far * far * 0.065) * exp(-uPuff.z * 0.7) * sin(clamp(uPuff.z * 2.4 - far * 0.3, 0.0, 3.1416)) * 0.85 * uv.y;
    transformed.y *= 1.0 - 0.4 * dot(push, push);
    transformed += vec3(push.x, 0.0, push.y) * mat3(instanceMatrix) / big;
    vTag = vec3(uv, own);`,
  pars: 'varying vec3 vTag;',
  surface: /* glsl */ `
    vec4 spot = grain(vObj * vec3(60.0, 7.0, 60.0) + vTag.z * 50.0);
    vec3 green = mix(vec3(0.045, 0.085, 0.02), vec3(0.15, 0.2, 0.05), vTag.y * 0.8 + vTag.z * 0.3), brown = mix(vec3(0.07, 0.058, 0.014), vec3(0.15, 0.125, 0.03), vTag.z * 0.5 + spot.w * 0.5);
    diffuseColor.rgb = mix(green, brown, vTag.x > 0.5 ? 1.0 : smoothstep(0.72, 1.0, vTag.z) * 0.7) * (0.75 + 0.5 * spot.w) * (vTag.x > 1.5 ? 0.6 : 1.0);
    // Dark at the base only, down among the stems.
    diffuseColor.rgb *= mix(0.25, 1.0, smoothstep(0.0, 0.3, vTag.y));
    roughnessFactor *= 0.8 + 0.35 * spot.w;`,
});

/* ---------- shells and pebbles ---------- */

// A scallop shell lying on its open side.
function scallop() {
  const pos = [], uv = [], idx = [], A = 44, R = 7;
  for (let i = 0; i <= R; i++) for (let j = 0; j <= A; j++) {
    const r = i / R, a = ((j / A) * 2 - 1) * 1.2, rib = Math.cos((j / A) * TAU * 11), q = r * (1 + 0.035 * rib * r);
    pos.push(Math.sin(a) * q, 0.4 * Math.sin(Math.PI * (0.1 + 0.9 * r)) * (1 - 0.35 * (a / 1.2) ** 2) + rib * 0.022 * r * (1.2 - r), 0.5 - Math.cos(a) * q); uv.push(j / A, r);
    if (i && j) { const k = i * (A + 1) + j; idx.push(k - A - 2, k - A - 1, k, k - A - 2, k, k - 1); }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}
// A whelk: whorls that shrink to a point, lying on its side.
const whelk = () => tube(Array.from({ length: 34 }, (_, i) => {
  const t = i / 33, r = 0.36 * Math.sin(Math.min(1, t * 3.4 + 0.12) * 1.5) * (1 - t) ** 0.85 * (1 + 0.13 * Math.abs(Math.sin(t * 15)) * (1 - t * 0.4)) + 0.004;
  return Array.from({ length: 14 }, (_, j) => { const a = (j / 14) * TAU; return [t * 1.5 - 0.6, 0.27 + Math.cos(a) * r + 0.06 * t, Math.sin(a) * r]; });
}), (t, v) => [v, t * 1.6]);
const shellMat = () => wet(new MeshStandardMaterial({ color: '#ffffff', roughness: 0.5, side: DoubleSide }), 0.075, {
  key: 'shell', vertexPars: 'varying vec2 vTag;', vertex: 'vTag = uv;', pars: 'varying vec2 vTag;',
  surface: /* glsl */ `
    vec4 own = grain(vWorldP * 9.0);
    // Growth bands, chalky patches, and sand settled in the low parts.
    diffuseColor.rgb *= 0.74 + 0.3 * smoothstep(0.2, 0.8, sin(vTag.y * 34.0 + own.w * 4.0) * 0.5 + 0.5);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.7, 0.66, 0.56), smoothstep(0.55, 0.8, own.w) * 0.5) * mix(0.55, 1.0, smoothstep(0.0, 0.25, vObj.y));
    roughnessFactor *= 0.7 + 0.6 * own.w;`,
});
function pebble() {
  const g = new IcosahedronGeometry(1, 3), p = g.attributes.position, n = g.attributes.normal;
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)], k = 1 + 0.1 * Math.sin(x * 2.3 + 1) * Math.cos(z * 2.1) + 0.06 * Math.sin(y * 3.1 + x * 2);
    p.setXYZ(i, x * k, y * k, z * k); n.setXYZ(i, x, y, z);
  }
  return g;
}
const pebbleMat = () => wet(new MeshStandardMaterial({ color: '#ffffff', roughness: 0.85 }), 0.075, {
  key: 'pebble',
  surface: /* glsl */ `
    vec4 own = grain(vWorldP * 14.0), fleck = grain(vWorldP * 60.0);
    diffuseColor.rgb *= (0.7 + 0.45 * own.w + (fleck.w - 0.5) * 0.3) * mix(0.42, 1.0, smoothstep(-0.35, 0.5, vObj.y));
    roughnessFactor *= 0.75 + 0.4 * own.w;`,
});

/* ---------- lost gear ---------- */

const hoop = (c, r, thick, kind, tone, { long = 1, up = [0, 1, 0], side = [1, 0, 0], n = 14, seg = 6 } = {}) => pole(Array.from({ length: n + 1 }, (_, i) => { const a = (i / n) * TAU; return add(add(c, side, Math.cos(a) * r * long), up, Math.sin(a) * r); }), thick, thick, kind, tone, { seg });
// An old iron anchor with a wooden stock.
function anchorGeometry() {
  const arm = (s) => Array.from({ length: 9 }, (_, i) => { const a = (i / 8) * 1.12; return [s * Math.sin(a) * 0.86, 0.86 - Math.cos(a) * 0.86, 0]; });
  const parts = [timber([[0, -0.03, 0], [0, 0.9, 0], [0, 1.86, 0]], 0.13, 0.15, 3, 1), timber(line([0, 1.62, -0.78], [0, 1.62, 0.78], 4, (t) => [0, 0.05 * Math.sin(t * 3.14), 0]), 0.13, 0.15, 0, 1.2), hoop([0, 1.98, 0], 0.15, 0.03, 3, 1, { side: [0, 0, 1] })];
  for (const s of [-1, 1]) {
    parts.push(timber(arm(s), 0.12, 0.13, 3, 1));
    // The palm: a flat pointed plate near the end of each arm.
    const [x, y] = [s * 0.7, 0.4], d = [s * 0.42, 0.9, 0], face = [-0.9 * s, 0.42, 0];
    parts.push(slab([[-0.2, 0.05], [-0.06, 0.2], [0.1, 0.17], [0.27, 0.02]].map(([a, w]) => { const c = add([x, y, 0], d, a); return [add(c, [0, 0, 1], w), add(c, [0, 0, -1], w), add(add(c, [0, 0, -1], w), face, 0.035), add(add(c, [0, 0, 1], w), face, 0.035)]; }), 3, 1));
  }
  return merge(parts);
}
// A lobster trap: a slatted box with a round top and netting across the ends.
function trapGeometry(small) {
  const parts = [], W = 0.29, hoops = [-0.45, 0, 0.45], arch = (a, r = 1) => [0.05 + Math.sin(a) * 0.37 * r, -Math.cos(a) * W * r];
  for (const z of [-0.26, -0.09, 0.09, 0.26]) parts.push(timber([[-0.5, 0.045, z], [0.5, 0.045, z]], 0.075, 0.022, 0, 1.3));
  for (const x of hoops) {
    parts.push(timber([[x, 0.015, -0.31], [x, 0.015, 0.31]], 0.05, 0.04, 0, 1.1));
    parts.push(pole(Array.from({ length: 11 }, (_, i) => { const [y, z] = arch((i / 10) * Math.PI); return [x, y, z]; }), 0.017, 0.017, 0, 1.1, { seg: 6 }));
  }
  for (let i = 0; i < 8; i++) {
    if (i === 5) continue; // one slat has gone
    const a = 0.14 + (i / 7) * (Math.PI - 0.28), [y, z] = arch(a, 1.05), w = 0.032, n = [Math.sin(a), -Math.cos(a)], t = [Math.cos(a), Math.sin(a)], end = 0.5 - 0.02 * speck(i, 4);
    parts.push(slab([-end, 0, end].map((x) => [[-w, 0], [w, 0], [w, 0.018], [-w, 0.018]].map(([p, q]) => [x, y + t[0] * p + n[0] * q, z + t[1] * p + n[1] * q])), 0, 1.15 + 0.3 * speck(i, 9)));
  }
  const string = (a, b) => parts.push(pole([a, b], 0.006, 0.006, 2, 1.1, { seg: 4 }));
  for (const x of small ? [0.44] : [-0.44, 0.44]) for (let i = 1; i < 6; i++) {
    const a = (i / 6) * Math.PI, [y, z] = arch(a), k = -0.27 + (i / 6) * 0.54;
    string([x, y, z], [x, 0.05, k * 0.35]); if (i < 5) string([x, 0.05 + i * 0.075, -W * Math.sqrt(1 - (i * 0.2) ** 2)], [x, 0.05 + i * 0.075, W * Math.sqrt(1 - (i * 0.2) ** 2)]);
  }
  return merge(parts);
}
// A loose plank with a broken end, bent a little by the years.
const plankGeometry = () => slab(Array.from({ length: 7 }, (_, i) => {
  const t = i / 6, x = (t - 0.5) * 1.9, y = 0.03 * Math.sin(t * 2.6), end = i === 6 ? 1 : 0;
  return [[x + end * 0.16, y, -0.13], [x - end * 0.09, y, 0.13], [x - end * 0.12, y + 0.05, 0.13], [x + end * 0.1, y + 0.05, -0.13]];
}), 0, 1.25);

/* ---------- laying it all out ---------- */

const LAYOUT = {
  wide: {
    grass: [[-4.15, -2.75, 1], [-5.7, -2.5, 1.15], [-3.05, -2.0, 0.7], [-1.45, -7.5, 0.95], [-3.4, -8.3, 1.1], [-6.4, -8.8, 1.3], [4.15, -3.35, 0.85], [6.0, -2.9, 1.2], [7.2, -2.3, 1], [3.95, -6.9, 1.15], [1.3, -8.0, 0.9], [-0.3, -10.6, 1.2], [5.0, -8.4, 1.2], [8.3, -7.4, 1.3], [-4.55, 0.55, 0.75]],
    kelp: [[7.0, -8.3, 4.6], [7.9, -7.7, 3.6], [6.5, -7.6, 2.7], [9.0, -8.8, 5.2]],
    anchor: [-2.35, -4.7, 0.78], chain: [[-0.95, -4.75], [-0.45, -5.35], [0.35, -5.45], [1.3, -6.4]], trap: [3.3, -3.1, -0.55], planks: [[-0.15, -7.4, 0.35, 1], [4.4, -7.7, -0.5, 1.1], [1.9, -5.4, 0.12, 0.8]],
  },
  narrow: {
    grass: [[-1.95, -2.5, 0.75], [2.15, -2.3, 0.8], [-1.25, -7.3, 0.85], [2.0, -7.3, 0.95], [-2.6, -5.2, 0.9], [0.55, -9.3, 0.9]],
    kelp: [[2.75, -8.9, 1.9], [3.2, -9.4, 2.2]],
    anchor: [-1.5, -4.6, 0.62], chain: [[-0.4, -4.75], [0.1, -5.3], [0.7, -5.9]], trap: [1.75, -4.2, -0.6], planks: [[0.4, -7.0, 0.3, 0.8]],
  },
};

// Everything small on the seabed. `H` is the height of the sand and `stones` the rocks to keep out of.
export function makeBed(small, H, stones) {
  const g = new Group(), puff = new Vector3(0, 0, 9), o = new Object3D(), tint = new Color(), rnd = (i, j) => speck(i * 5.3 + 0.7, j * 9.1 + 0.3);
  const max = small ? { grass: 110, kelp: 2, scallop: 5, whelk: 3, pebble: 36 } : { grass: 460, kelp: 4, scallop: 12, whelk: 7, pebble: 110 };
  const inst = (geo, mat, n) => { const m = new InstancedMesh(geo, mat, n); m.instanceMatrix.setUsage(DynamicDrawUsage); g.add(m); return m; };
  const green = plant(puff), wood = oldWood(0.075);
  const grass = inst(grassBlade(), green, max.grass), kelp = inst(kelpStalk(), green, max.kelp), shellM = shellMat();
  const shells = inst(scallop(), shellM, max.scallop), whelks = inst(whelk(), shellM, max.whelk), pebbles = inst(pebble(), pebbleMat(), max.pebble);
  const add3 = (geo) => { const m = new Mesh(geo, wood); g.add(m); return m; };
  const anchor = add3(anchorGeometry()), trap = add3(trapGeometry(small)), chain = add3(new BufferGeometry()), planks = [0, 1, 2].slice(0, small ? 1 : 3).map(() => add3(plankGeometry()));
  grass.userData.thin = kelp.userData.thin = true;
  if (small) g.traverse((m) => { m.userData.thin = true; });
  const set = (m, i, x, y, z, rx, ry, rz, sx, sy = sx, sz = sx) => { o.position.set(x, y, z); o.rotation.set(rx, ry, rz); o.scale.set(sx, sy, sz); o.updateMatrix(); m.setMatrixAt(i, o.matrix); };
  // Lays something flat along the slope of the sand.
  const lay = (m, x, z, yaw, s, sink, roll = 0, pitch = 0) => {
    const c = Math.cos(yaw), n = Math.sin(yaw), e = 0.45 * s;
    m.position.set(x, H(x, z) - sink, z); m.rotation.set(pitch, yaw, roll + Math.atan2(H(x + c * e, z - n * e) - H(x - c * e, z + n * e), 2 * e), 'YXZ'); m.scale.setScalar(s);
  };

  function arrange(wide) {
    const L = LAYOUT[wide ? 'wide' : 'narrow'], dark = [], taken = [...stones.map(([x, z, s]) => [x, z, s * 0.95]), [L.anchor[0], L.anchor[1], 0.8], [L.trap[0], L.trap[1], 0.7]];
    // His landing spot, his walk and the bottle stay clear.
    const clear = (x, z, r) => !((x > -1.7 && x < (wide ? 3.6 : 1.9) && z > -1.5) || taken.some(([a, b, q]) => Math.hypot(x - a, z - b) < q + r));

    // Grass in clumps, one blade for each clump in turn, so drawing fewer thins them all evenly.
    let n = 0;
    for (let k = 0; n < max.grass; k++) L.grass.forEach(([x, z, s], i) => {
      if (n >= max.grass) return;
      const a = rnd(k, i) * TAU, r = Math.sqrt(rnd(k + 60, i)) * 0.42 * s, X = x + Math.cos(a) * r * 1.35, Z = z + Math.sin(a) * r, h = s * (0.5 + 0.62 * rnd(k, i + 40)) * (1 - 0.35 * (r / (0.42 * s)) ** 2);
      set(grass, n++, X, H(X, Z) - 0.03, Z, 0, rnd(k + 9, i) * TAU, (rnd(k, i + 7) - 0.5) * 0.3, h);
    });
    L.grass.forEach(([x, z, s]) => { dark.push([x, z, 0.36 * s, 0.42]); taken.push([x, z, 0.3 * s]); });
    kelp.userData.all = Math.min(max.kelp, L.kelp.length);
    L.kelp.slice(0, max.kelp).forEach(([x, z, h], i) => { set(kelp, i, x, H(x, z) - 0.05, z, 0, i * 2.1, 0, h); dark.push([x, z, 0.22, 0.6]); });

    // The anchor lies with one arm and half its stock in the sand, the chain running off towards the wreck.
    const [ax, az, as] = L.anchor;
    anchor.position.set(ax, H(ax, az) + 0.12 * as, az); anchor.rotation.set(0.42, 0.5, -1.08, 'YXZ'); anchor.scale.setScalar(as); anchor.updateMatrix();
    for (const [x, y, z, r] of [[0, 0, 0, 0.3], [-0.6, 0.3, 0, 0.25], [0.7, 0.4, 0, 0.3], [0, 0.6, 0, 0.18], [0, 1.1, 0, 0.17], [0, 1.6, 0.6, 0.22], [0, 1.6, 0, 0.25]]) {
      const v = new Vector3(x, y, z).applyMatrix4(anchor.matrix); dark.push([v.x, v.z, r * as * 1.15, Math.max(0.1, 0.7 - 0.75 * Math.max(0, v.y - H(v.x, v.z)))]);
    }
    const eye = new Vector3(0, 2.1, 0).applyMatrix4(anchor.matrix), links = [], pitch = small ? 0.15 : 0.105;
    // It hangs from the ring, meets the sand, and follows it. Links are spaced evenly along that line, every other one turned.
    const [foot, ...rest] = L.chain, lie = (x, z) => H(x, z) + 0.018, way = curve([[0, eye.x, eye.y, eye.z], [1, foot[0], lie(...foot) + 0.02, foot[1]], ...rest.map(([x, z], i) => [i + 2, x, 0, z])]);
    const point = (t) => { const [x, y, z] = way(t); return [x, t > 1 ? lie(x, z) - Math.max(0, t - rest.length - 0.4) * 0.09 : Math.max(y, lie(x, z)), z]; };
    for (let t = 0, gone = pitch / 2, i = 0, p = point(0); t < rest.length + 1; t += 0.004) {
      const q = point(t); gone += Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]); p = q;
      if (gone < pitch) continue;
      gone -= pitch;
      const dir = unit(add(point(t + 0.02), point(t - 0.02), -1)), across = unit(cross(dir, Math.abs(dir[1]) < 0.9 ? [0, 1, 0] : [0, 0, 1])), up = i++ % 2 ? cross(across, dir) : across;
      links.push(hoop(q, 0.041, 0.0135, 3, 1, { long: (pitch * 0.66) / 0.041, side: dir, up, n: small ? 8 : 12, seg: 5 }));
      if (i % 2) dark.push([q[0], q[2], 0.075, Math.max(0, 0.45 - 1.5 * (q[1] - lie(q[0], q[2])))]);
    }
    chain.geometry.dispose(); chain.geometry = merge(links);

    const [tx, tz, ty] = L.trap, c = Math.cos(ty), s = Math.sin(ty);
    lay(trap, tx, tz, ty, 1.12, 0.05, 0.1, 0.09);
    for (const k of [-0.42, -0.14, 0.14, 0.42]) dark.push([tx + c * k, tz - s * k, 0.32, 0.46]);
    planks.forEach((p, i) => {
      const q = L.planks[i]; p.visible = !!q; if (!q) return;
      lay(p, q[0], q[1], q[2], q[3], 0.045, i === 1 ? 0.05 : -0.03, 0.1);
      for (const k of [-0.75, -0.4, 0, 0.4, 0.75]) dark.push([q[0] + Math.cos(q[2]) * k * q[3], q[1] - Math.sin(q[2]) * k * q[3], 0.18 * q[3], 0.6]);
      taken.push([q[0], q[1], 0.7]);
    });

    // Pebbles gather round the rocks, shells lie out on the open sand.
    const spread = wide ? 5.4 : 2.1; let tries = 0;
    const drop = (mesh, count, spot, place) => { let m = 0; for (let i = 0; m < count && i < count * 9; i++) { const [x, z, r] = spot(i + tries); if (clear(x, z, r)) { place(m++, x, z, r, i); } } tries += 50; mesh.count = mesh.userData.all = m; };
    drop(pebbles, max.pebble, (i) => {
      const q = stones[Math.floor(rnd(i, 1) * stones.length)], a = rnd(i, 2) * TAU, r = 0.025 + 0.085 * rnd(i, 3) ** 2.4, d = q[2] * (0.98 + 0.75 * rnd(i, 4) ** 2) + 0.05;
      return i % 5 ? [q[0] + Math.cos(a) * d, q[1] + Math.sin(a) * d * 0.85, r] : [(rnd(i, 5) * 2 - 1) * spread, 1.4 - rnd(i, 6) * 8, r * 0.8];
    }, (m, x, z, r, i) => {
      set(pebbles, m, x, H(x, z) + r * 0.18, z, 0, rnd(i, 7) * TAU, (rnd(i, 8) - 0.5) * 0.4, r * (0.9 + 0.5 * rnd(i, 9)), r * 0.62, r);
      pebbles.setColorAt(m, tint.setHSL(0.08 + 0.05 * rnd(i, 10), 0.08 + 0.14 * rnd(i, 11), 0.2 + 0.32 * rnd(i, 12))); dark.push([x, z, r * 1.15, 0.6]);
    });
    const open = (k) => (i) => [(rnd(i, k) * 2 - 1) * spread, 1.7 - rnd(i, k + 1) ** 0.8 * 5.4, 0.12], hue = ['#e9d8bd', '#d99a78', '#c9786a', '#efe6d4', '#b98d6a'];
    for (const [mesh, count, k, size] of [[shells, max.scallop, 20, 0.085], [whelks, max.whelk, 30, 0.1]]) drop(mesh, count, open(k), (m, x, z, _, i) => {
      const s = size * (0.75 + 0.6 * rnd(i, k + 2));
      set(mesh, m, x, H(x, z) - s * 0.06, z, (rnd(i, k + 3) - 0.5) * 0.4, rnd(i, k + 4) * TAU, (rnd(i, k + 5) - 0.5) * 0.4, s);
      mesh.setColorAt(m, tint.set(hue[Math.floor(rnd(i, k + 6) * hue.length)])); dark.push([x, z, s * 0.95, 0.6]); taken.push([x, z, 0.15]);
    });
    grass.userData.all = n;
    for (const m of [grass, kelp, shells, whelks, pebbles]) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; m.computeBoundingSphere(); }
    thin(share);
    return dark;
  }
  let share = 1;
  // On slow machines: fewer blades, stalks and pebbles.
  function thin(k) { share = k; for (const m of [grass, kelp, pebbles]) m.count = Math.ceil(m.userData.all * k); }
  return { group: g, arrange, thin, puff };
}
