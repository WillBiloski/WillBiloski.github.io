// The animals: their shapes, and the one shader the fish and whales share.
import { BufferGeometry, Float32BufferAttribute, SphereGeometry, ShaderMaterial, Color, DoubleSide, FrontSide } from '../vendor/vendor.js';
import { shared, seaChunk } from './sea.js';
import { merge } from './models.js';

const TAU = Math.PI * 2;
const mix = (a, b, t) => a + (b - a) * t;
const step = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

/* ---------- building blocks ---------- */

// A smooth curve through a list of keys. Each key is [position, value, value...].
export function curve(keys) {
  const slope = (i, k) => {
    if (i === 0 || i === keys.length - 1) return 0;
    const a = keys[i - 1], b = keys[i], c = keys[i + 1], l = (b[k] - a[k]) / (b[0] - a[0]), r = (c[k] - b[k]) / (c[0] - b[0]);
    return l * r <= 0 ? 0 : (2 * l * r) / (l + r); // Never overshoots, so outlines stay clean.
  };
  return (t) => {
    t = Math.min(keys[keys.length - 1][0], Math.max(keys[0][0], t));
    let i = 0; while (i < keys.length - 2 && t > keys[i + 1][0]) i++;
    const a = keys[i], b = keys[i + 1], h = b[0] - a[0], u = (t - a[0]) / h, v = u * u, w = v * u;
    return a.slice(1).map((p, k) => (2 * w - 3 * v + 1) * p + (w - 2 * v + u) * h * slope(i, k + 1) + (3 * v - 2 * w) * b[k + 1] + (w - v) * h * slope(i + 1, k + 1));
  };
}

// Skins a closed tube through rows of points, with both ends capped and every face pointing out.
// uv.x says what a part is: 0 to 1 body, 2 to 3 fin from root to tip, 4 eye, 5 anything else.
export function tube(rows, uv = (t) => [t, 0]) {
  const seg = rows[0].length, pos = [], tex = [], idx = [];
  rows.forEach((r, i) => r.forEach((p, j) => { pos.push(...p); tex.push(...uv(i / (rows.length - 1), j / seg)); }));
  for (let i = 0; i < rows.length - 1; i++) for (let j = 0; j < seg; j++) {
    const a = i * seg + j, b = i * seg + ((j + 1) % seg);
    idx.push(a, a + seg, b, a + seg, b + seg, b);
  }
  for (const i of [0, rows.length - 1]) {
    const c = pos.length / 3, r = rows[i];
    pos.push(...[0, 1, 2].map((k) => r.reduce((s, p) => s + p[k], 0) / seg)); tex.push(...uv(i ? 1 : 0, 0));
    for (let j = 0; j < seg; j++) { const a = i * seg + j, b = i * seg + ((j + 1) % seg); i ? idx.push(c, b, a) : idx.push(c, a, b); }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new Float32BufferAttribute(tex, 2));
  // The volume comes out negative when the faces point inwards.
  let vol = 0; const P = (i, k) => pos[i * 3 + k];
  for (let i = 0; i < idx.length; i += 3) { const [a, b, c] = [idx[i], idx[i + 1], idx[i + 2]]; vol += P(a, 0) * (P(b, 1) * P(c, 2) - P(b, 2) * P(c, 1)) - P(a, 1) * (P(b, 0) * P(c, 2) - P(b, 2) * P(c, 0)) + P(a, 2) * (P(b, 0) * P(c, 1) - P(b, 1) * P(c, 0)); }
  if (vol < 0) for (let i = 0; i < idx.length; i += 3) [idx[i + 1], idx[i + 2]] = [idx[i + 2], idx[i + 1]];
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}

// A flipper or fluke with a thick front edge and a thin back one. `at(s)` gives, from root to tip, its lead
// and trail points, its thickness and which way is up.
function blade(rows, seg, at) {
  // Rows crowd together near the tip, which keeps it round.
  const along = (t) => 1 - (1 - t) ** 1.8;
  return tube(Array.from({ length: rows + 1 }, (_, i) => {
    const { lead, trail, thick, up } = at(along(i / rows));
    return Array.from({ length: seg }, (_, j) => {
      const a = (j / seg) * TAU, c = (1 - Math.cos(a)) / 2, h = 1.3 * thick * Math.sqrt(c) * (1 - c) * (a < Math.PI ? 1 : -1);
      return lead.map((v, k) => mix(v, trail[k], c) + up[k] * h);
    });
  }), (t, j) => [2 + along(t), (1 - Math.cos(j * TAU)) / 2]);
}

const bead = (x, y, z, r, flat = 0.6) => {
  const g = new SphereGeometry(r, 14, 10); g.scale(1, 1, flat); g.translate(x, y, z);
  const q = g.attributes.uv; for (let i = 0; i < q.count; i++) q.setXY(i, 4, 0);
  return g;
};
const unit = (v) => { const l = Math.hypot(...v); return v.map((k) => k / l); };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const move = (g, f) => { const p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setXYZ(i, ...f(p.getX(i), p.getY(i), p.getZ(i))); g.computeVertexNormals(); return g; };

/* ---------- the shared shader ---------- */

// One shader for every fish and whale. Each instance has a position, a heading (yaw, pitch, bend) and its
// size, tail beat, how much of it shows and how bright it is. `skin` paints one kind: it can change the colour c, how rough and
// shaded it is, its bump, and the light it lets through, reflects or gives off.
export function animal({ key, skin, pars = '', bend = '', back, side, belly, density = 0.09, whale = false, solid = whale || !!bend, wag = 1, uniforms = {} }) {
  const m = new ShaderMaterial({
    side: solid ? FrontSide : DoubleSide, transparent: true,
    uniforms: {
      ...shared, ...uniforms,
      uBack: { value: new Color(back) }, uSide: { value: new Color(side) }, uBelly: { value: new Color(belly) },
      uLight: { value: 1 }, uDensity: { value: density },
    },
    vertexShader: /* glsl */ `
      attribute vec3 iPos, iRot; attribute vec4 iInfo;
      uniform float uTime;
      varying vec3 vN, vW, vL, vF, vU; varying vec2 vPart; varying float vShow, vTone;
      ${bend && pars}
      // The bend starts behind the head and grows towards the tail.
      float swim(float x) {
        float tail = smoothstep(0.42, -0.52, x);
        ${whale ? 'return sin(x * 5.5 + uTime * 1.3 + iInfo.y) * (0.014 + 0.08 * tail * tail);'
    : 'return sin(x * 5.5 + iInfo.y) * (0.012 + 0.1 * tail * tail) * WAG + iRot.z * tail * tail * 0.4;'.replace('WAG', wag.toFixed(2))}
      }
      void main() {
        vec3 p = position, n = normal; vL = position; vPart = uv; vShow = iInfo.z; vTone = iInfo.w;
        ${bend || `float w = swim(p.x), slope = (swim(p.x + 0.01) - w) / 0.01;
        ${whale ? '' : 'if (uv.x > 1.5 && uv.x < 3.5 && abs(p.z) > 0.02) p.y += 0.12 * (uv.x - 2.0) * (uv.x - 2.0) * sin(iInfo.y * 0.25); // side fins scull'}
        ${whale ? 'p.y += w; n.x -= slope * n.y;' : 'p.z += w; n.x -= slope * n.z;'}`}
        p *= iInfo.x;
        float cy = cos(iRot.x), sy = sin(iRot.x), cp = cos(iRot.y), sp = sin(iRot.y);
        mat3 m = mat3(cy, 0.0, -sy, 0.0, 1.0, 0.0, sy, 0.0, cy) * mat3(cp, sp, 0.0, -sp, cp, 0.0, 0.0, 0.0, 1.0);
        vec4 wp = modelMatrix * vec4(m * p + iPos, 1.0); vW = wp.xyz;
        m = mat3(modelMatrix) * m; vF = normalize(m[0]); vU = normalize(m[1]); vN = normalize(m * n);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }`,
    fragmentShader: /* glsl */ `
      ${seaChunk}
      uniform vec3 uBack, uSide, uBelly; uniform float uLight, uDensity;
      varying vec3 vN, vW, vL, vF, vU; varying vec2 vPart; varying float vShow, vTone;
      // Tilts a normal by the slope of a height, for grooves and scales that have no simple formula.
      vec3 relief(vec3 n, float h) {
        vec3 dx = dFdx(vW), dy = dFdy(vW), a = cross(dy, n), b = cross(n, dx); float k = dot(dx, a);
        return normalize(abs(k) * n - sign(k) * (dFdx(h) * a + dFdy(h) * b));
      }
      // Irregular tiles: distance to the nearest gap, and a number for each tile.
      vec2 tiles(vec2 p) {
        vec2 i = floor(p), f = p - i; float a = 9.0, b = 9.0, id = 0.0;
        for (int y = -1; y < 2; y++) for (int x = -1; x < 2; x++) {
          vec2 g = vec2(x, y), o = g + 0.2 + 0.6 * vec2(hash21(i + g), hash21(i + g + 31.7)) - f; float d = dot(o, o);
          if (d < a) { b = a; a = d; id = hash21(i + g + 7.3); } else b = min(b, d);
        }
        return vec2(sqrt(b) - sqrt(a), id);
      }
      // Fish scales: each one overlaps those behind it. Gives a number for the scale, then how far it is into the shadow of the next.
      vec2 scales(vec2 q) {
        float i = floor(q.x), o = 0.5 * mod(i + 1.0, 2.0), y = floor(q.y - o + 0.5) + o, d = length(vec2(q.x - i - 1.0, q.y - y)) - 0.76;
        if (d < 0.0) return vec2(hash21(vec2(i + 1.0, y * 2.0)), 0.0);
        return vec2(hash21(vec2(i, (floor(q.y - 0.5 + o + 0.5) + 0.5 - o) * 2.0)), smoothstep(0.32, 0.0, d));
      }
      ${pars}
      void main() {
        vec3 v = normalize(uCam - vW), n = normalize(vN); if (dot(n, v) < 0.0) n = -n;
        vec3 c = uSide, bump = vec3(0.0), own = vec3(0.0);
        float rough = 0.5, shade = 1.0, thin = 0.0, silver = 0.0, alpha = vShow;
        ${skin}
        n = normalize(n - vF * bump.x - vU * bump.y - cross(vF, vU) * bump.z);
        float top = 0.5 + 0.5 * n.y;
        vec3 col = c * (0.2 + 0.74 * top) * shade;
        // A wet highlight from above: tight where the skin is smooth, wide and faint where it is rough.
        float hit = max(dot(n, normalize(v + vec3(0.1, 1.0, 0.25))), 0.0);
        col += vec3(0.8, 1.0, 0.92) * pow(hit, mix(110.0, 5.0, sqrt(rough))) * mix(0.9, 0.07, sqrt(rough)) * shade;
        // Silver sides mirror the water around them and flash as they turn.
        if (silver > 0.0) {
          float sky = reflect(-v, n).y;
          col = mix(col, waterColor(vW.y) * 1.5 + c * 0.34 + vec3(0.72, 0.95, 0.88) * pow(clamp(sky * 0.62 + 0.42, 0.0, 1.0), 3.5) * 1.5, silver * shade);
        }
        // Thin parts glow with the light behind them.
        col += c * thin * (0.3 + 0.9 * pow(max(dot(-v, vec3(-0.18, 0.5, -0.85)), 0.0), 2.0));
        col *= uLight;
        float ld = length(vW - uLampPos);
        col += c * vec3(1.0, 0.78, 0.5) * uLamp * 1.5 * exp(-ld * 0.6) * shade;
        col *= 1.0 + caustics(vW, n);
        col = submerge(col, vW, uDensity) + own;
        // On its way out, an animal sinks into the haze as it thins.
        if (alpha < 0.004) discard;
        col = mix(waterColor(vW.y), col, smoothstep(0.0, 0.8, vShow));
        gl_FragColor = vec4(col, alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  m.customProgramCacheKey = () => `animal-${key}`;
  return m;
}

/* ---------- right whales ---------- */

// The mouth line arches high over the lower lip, then drops to its corner below the eye.
const mouth = (x) => { const t = Math.min(1, Math.max(0, (x - 0.25) / 0.245)); return 0.051 - 0.097 * Math.exp(-8 * t) - 0.055 * t ** 3; };
const EYE = [0.243, -0.024];
const CALF = { long: 1.05, head: 0.78 };

// Broad back, no back fin, wide notched tail. A calf has a short head, a round body and big flippers.
export function whaleGeometry({ calf = false, fine = true } = {}) {
  const shape = curve([
    // x, top, bottom, half width
    [-0.48, 0.012, -0.002, 0.007], [-0.42, 0.022, -0.014, 0.013], [-0.34, 0.037, -0.036, 0.027], [-0.22, 0.064, -0.076, 0.06], [-0.08, 0.09, -0.11, 0.096],
    [0.06, 0.102, -0.125, 0.114], [0.17, 0.096, -0.122, 0.114], [0.24, 0.088, -0.116, 0.106], [0.3, 0.09, -0.11, 0.1], [0.37, 0.086, -0.1, 0.087],
    [0.43, 0.068, -0.082, 0.066], [0.47, 0.044, -0.06, 0.044], [0.492, 0.022, -0.038, 0.025], [0.503, -0.004, -0.014, 0.006],
  ]);
  const rows = fine ? 120 : 64, seg = fine ? 52 : 30, fat = calf ? 1.12 : 1;
  const place = ([x, y, z]) => (calf ? [(x > 0.2 ? 0.2 + (x - 0.2) * CALF.head : x) * CALF.long, y * CALF.long, z * CALF.long] : [x, y, z]);
  const skin = Array.from({ length: rows + 1 }, (_, i) => {
    // Closer together at the snout, where the outline turns fastest.
    const x = mix(-0.48, 0.503, 1 - (1 - i / rows) ** 1.25), [top, low, wide] = shape(x), mid = (top + low) / 2, half = (top - low) / 2;
    return Array.from({ length: seg }, (_, j) => {
      const a = (j / seg) * TAU, y = mid + Math.sin(a) * half * fat;
      let z = Math.cos(a) * wide * fat;
      // The upper jaw is narrow, and the lower lips stand out beside it.
      const jaw = step(0.255, 0.33, x);
      z *= 1 + jaw * (0.06 - 0.4 * step(-0.004, 0.022, y - mouth(x)));
      // The bonnet, a rough lump on the tip of the snout.
      const lump = 0.009 * Math.exp(-(((x - 0.474) / 0.018) ** 2)) + 0.004 * Math.exp(-(((x - 0.436) / 0.012) ** 2));
      return [x, y + (Math.sin(a) > 0 ? lump * Math.exp(-((z / 0.022) ** 2)) * (calf ? 0.4 : 1) : 0), z];
    });
  });
  const wide = (x, y) => { let best = 9, z = 0; for (const r of skin) for (const p of r) { const d = Math.hypot(p[0] - x, p[1] - y); if (p[2] > 0 && d < best) { best = d; z = p[2]; } } return z; };
  const parts = [tube(skin)];
  for (const s of [1, -1]) {
    parts.push(bead(EYE[0], EYE[1], s * (wide(...EYE) - 0.001), 0.0068, 0.7));
    const paddle = (t) => (0.027 + 0.03 * Math.sin(Math.min(1, t * 1.5) * Math.PI / 2)) * Math.sqrt(Math.max(0.0004, 1 - t ** 5));
    const root = [0.2, -0.082, s * 0.082], span = [-0.095, -0.085, s * 0.105].map((k) => k * (calf ? 1.12 : 1)), chord = unit([0.86, -0.32, s * 0.4]), up = unit(cross(span, chord));
    parts.push(blade(fine ? 26 : 14, fine ? 20 : 12, (t) => {
      const c = root.map((v, k) => v + span[k] * t + chord[k] * 0.02 * Math.sin(t * 2.6)), w = paddle(t);
      return { lead: c.map((v, k) => v + chord[k] * w), trail: c.map((v, k) => v - chord[k] * w * 1.05), thick: 0.03 * (1 - t * 0.75), up };
    }));
    const lead = curve([[0, -0.42], [0.2, -0.43], [0.5, -0.462], [0.8, -0.506], [0.95, -0.533], [1, -0.545]]), trail = curve([[0, -0.466], [0.05, -0.482], [0.16, -0.51], [0.35, -0.523], [0.6, -0.524], [0.85, -0.537], [1, -0.548]]);
    parts.push(blade(fine ? 32 : 18, fine ? 18 : 12, (t) => {
      const y = 0.006 - 0.012 * t * t, z = s * (0.186 * t * (calf ? 0.86 : 1));
      return { lead: [lead(t)[0], y, z], trail: [trail(t)[0], y, z], thick: 0.03 * (1 - t) ** 0.8 + 0.003, up: [0, 1, 0] };
    }));
  }
  const g = move(merge(parts), (x, y, z) => place([x, y, z]));
  return g;
}

export const whaleMaterial = (calf) => animal({
  key: 'whale', whale: true, density: 0.045, uniforms: { uCalf: { value: calf ? 1 : 0 } },
  back: calf ? '#4b666e' : '#2c434b', side: calf ? '#425c64' : '#263b43', belly: calf ? '#2a4048' : '#172930',
  pars: /* glsl */ `
    uniform float uCalf;
    // Where the rough pale patches grow: xyz and size.
    const vec4 PATCH[11] = vec4[11](vec4(0.478, 0.038, 0.0, 0.034), vec4(0.45, 0.06, 0.0, 0.026), vec4(0.415, 0.074, 0.0, 0.024), vec4(0.375, 0.084, 0.0, 0.021), vec4(0.33, 0.089, 0.0, 0.019),
      vec4(0.272, 0.088, 0.018, 0.022), vec4(0.25, 0.006, 0.104, 0.019), vec4(0.482, -0.03, 0.02, 0.021), vec4(0.462, -0.056, 0.03, 0.024), vec4(0.43, -0.074, 0.035, 0.019), vec4(0.4, 0.024, 0.078, 0.017));`,
  skin: /* glsl */ `
    // A calf's markings are placed as if it were full grown.
    vec3 q = mix(vL, vL / ${CALF.long}, uCalf); if (q.x > 0.2) q.x = 0.2 + (q.x - 0.2) / mix(1.0, ${CALF.head}, uCalf);
    vec4 big = grain(q * 13.0), mid = grain(q * 46.0 + 3.0), fine = grain(q * 150.0);
    c = mix(uSide, uBack, smoothstep(-0.01, 0.07, vL.y)); c = mix(c, uBelly, smoothstep(0.0, -0.09, vL.y));
    c *= 0.72 + 0.34 * big.w + 0.24 * mid.w;
    rough = clamp(0.55 + 0.5 * (big.w - 0.5) + 0.35 * (mid.w - 0.5), 0.2, 1.0); bump = big.xyz * 0.035 + mid.xyz * 0.05 + fine.xyz * 0.035;
    if (vPart.x < 1.5) {
      float t = clamp((q.x - 0.25) / 0.245, 0.0, 1.0), line = 0.051 - 0.097 * exp(-8.0 * t) - 0.055 * t * t * t;
      float d = (q.y - line) / sqrt(1.0 + pow((0.776 * exp(-8.0 * t) - 0.165 * t * t) / 0.245, 2.0)), on = smoothstep(0.246, 0.256, q.x);
      // The mouth is a dark groove under the upper jaw, with a paler lip below it.
      float gap = on * smoothstep(0.0042, 0.0012, abs(d));
      c *= 1.0 + 0.5 * on * smoothstep(-0.016, -0.004, d) * smoothstep(0.0, -0.003, d); shade *= 1.0 - 0.9 * gap; bump.y += on * 0.55 * d / 0.005 * smoothstep(0.009, 0.003, abs(d));
      // Folds around the eye.
      float e = length((q.xy - vec2(${EYE.join(', ')})) * vec2(0.85, 1.0));
      shade *= 1.0 - 0.7 * smoothstep(0.0026, 0.0, abs(e - 0.0092)); c *= 1.0 + 0.55 * smoothstep(0.004, 0.0, abs(e - 0.0135));
      vec3 h = vec3(q.xy, abs(q.z)); float k = -1.0;
      for (int i = 0; i < 11; i++) k = max(k, 1.0 - length(h - PATCH[i].xyz) / PATCH[i].w);
      float crust = smoothstep(0.18, 0.4, k * 0.75 + (mid.w - 0.5) * 1.25 + (grain(q * 88.0).w - 0.5) * 0.7) * smoothstep(-0.55, 0.1, k) * mix(1.0, 0.45, uCalf);
      c = mix(c, vec3(0.6, 0.62, 0.52) * (0.45 + 0.8 * fine.w), crust); rough = mix(rough, 1.0, crust);
      bump += crust * (fine.xyz * 0.5 + mid.xyz * 0.45); shade *= 1.0 - 0.35 * crust * smoothstep(0.55, 0.25, fine.w);
    } else if (vPart.x < 3.5) {
      rough = 0.8; c *= 0.55;
    } else {
      c = vec3(0.012, 0.016, 0.02); bump = vec3(0.0); rough = 0.02; own = vec3(0.5, 0.6, 0.58) * uLight * smoothstep(0.93, 0.97, dot(n, normalize(v + vec3(-0.35, 0.75, 0.0)))) * exp(-length(vW - uCam) * 0.03);
    }
    // Light from the water around it, just enough to round off the edges.
    own += waterColor(vW.y) * 0.22 * pow(1.0 - max(dot(n, v), 0.0), 3.0) * uLight * alpha;`,
});

/* ---------- loggerhead turtles ---------- */

// The outline of the shell from above: a heart, widest behind the shoulders and pointed at the tail.
function shellEdge(a) {
  const c = Math.cos(a), s = Math.sin(a), tail = Math.max(0, -c);
  const x = c > 0 ? 0.44 * c ** 0.86 - 0.035 * Math.exp(-((s / 0.22) ** 2)) : 0.54 * c, z = 0.375 * s * (1 + 0.16 * c) * (1 - 0.2 * tail ** 2);
  const teeth = 1 + 0.01 * tail * Math.sin(a * 26);
  return [x * teeth, z * teeth];
}
const HEAD = curve([
  // x, top, bottom, half width
  [0.32, 0.036, -0.06, 0.08], [0.4, 0.058, -0.072, 0.094], [0.45, 0.076, -0.078, 0.1], [0.52, 0.104, -0.086, 0.114], [0.59, 0.118, -0.088, 0.12], [0.67, 0.112, -0.084, 0.11],
  [0.73, 0.094, -0.076, 0.09], [0.77, 0.07, -0.068, 0.068], [0.795, 0.042, -0.062, 0.046], [0.81, 0.008, -0.052, 0.022], [0.814, -0.018, -0.04, 0.006],
]);
const TURTLE_EYE = [0.675, 0.036];

export function turtleGeometry(fine = true) {
  const seg = fine ? 104 : 60, up = fine ? 30 : 16, parts = [];
  // The shell in one skin: over the dome to the raised rim, then under to the flat belly.
  const ring = (r, y) => Array.from({ length: seg }, (_, j) => { const [x, z] = shellEdge((j / seg) * TAU); return [0.03 * (1 - r) + x * r, y(x * r, z * r), z * r]; });
  const rows = [], code = [];
  for (let i = 0; i <= up; i++) {
    const r = 0.004 + 0.996 * Math.sin((i / up) * Math.PI / 2) ** 0.94;
    rows.push(ring(r, (x, z) => 0.205 * (1 - r ** 2.5) ** 0.72 + 0.014 * Math.exp(-((z / 0.03) ** 2)) * (1 - r) + 0.02 * step(0.84, 0.97, r)));
    code.push(r * 0.999);
  }
  // The rim is there twice, so the top and the belly each keep their own markings.
  for (const [r, y] of [[1, 0.02], [1.012, 0.012], [1.005, -0.006], [0.95, -0.022], [0.84, -0.062], [0.7, -0.088], [0.4, -0.1], [0.05, -0.102]]) { rows.push(ring(r, () => y)); code.push(5); }
  parts.push(tube(rows, (t) => [code[Math.round(t * (rows.length - 1))], 0]));

  const n = fine ? 44 : 24, m = fine ? 32 : 20;
  parts.push(tube(Array.from({ length: n + 1 }, (_, i) => {
    const x = mix(0.32, 0.81, 1 - (1 - i / n) ** 1.4), [top, low, wide] = HEAD(x);
    return Array.from({ length: m }, (_, j) => { const a = (j / m) * TAU, s = Math.sin(a), c = Math.cos(a); return [x + 0.012 * step(0.76, 0.8, x) * step(0, 1, s), (top + low) / 2 + s * (top - low) / 2, Math.sign(c) * Math.abs(c) ** 0.86 * wide]; });
  }), (t) => [1.2 + t * 0.2, 0]));
  parts.push(tube([[-0.44, 0.03], [-0.52, 0.026], [-0.57, 0.014], [-0.6, 0.003]].map(([x, r]) => Array.from({ length: 12 }, (_, j) => [x, -0.045 + Math.sin((j / 12) * TAU) * r * 0.7, Math.cos((j / 12) * TAU) * r])), () => [1.2, 0]));

  const fl = curve([[0, 0.335, 0.2], [0.18, 0.375, 0.34], [0.42, 0.355, 0.52], [0.7, 0.225, 0.69], [0.9, 0.09, 0.79], [1, 0.0, 0.83]]), ft = curve([[0, 0.17, 0.2], [0.18, 0.2, 0.32], [0.42, 0.195, 0.44], [0.7, 0.105, 0.6], [0.9, 0.02, 0.75], [1, -0.008, 0.828]]);
  const bl = curve([[0, -0.29, 0.13], [0.35, -0.335, 0.26], [0.7, -0.44, 0.335], [0.92, -0.53, 0.335], [1, -0.565, 0.31]]), bt = curve([[0, -0.41, 0.07], [0.35, -0.47, 0.13], [0.7, -0.545, 0.2], [0.92, -0.578, 0.265], [1, -0.572, 0.3]]);
  for (const s of [1, -1]) {
    const eye = [...TURTLE_EYE, 0]; const [top, low, wide] = HEAD(eye[0]);
    eye[2] = Math.sqrt(1 - ((eye[1] - (top + low) / 2) / ((top - low) / 2)) ** 2) * wide;
    parts.push(bead(eye[0], eye[1], s * (eye[2] - 0.004), 0.021, 0.62));
    const limb = (lead, trail, y, thick) => blade(fine ? 30 : 16, fine ? 20 : 12, (t) => {
      const [lx, lz] = lead(t), [tx, tz] = trail(t), h = y - 0.05 * t * t;
      return { lead: [lx, h, s * lz], trail: [tx, h, s * tz], thick: thick * (1 - t * 0.82), up: [0, 1, 0] };
    });
    parts.push(limb(fl, ft, -0.034, 0.075), limb(bl, bt, -0.045, 0.042));
  }
  return merge(parts);
}

// One stroke: lift, a strong push down, back to level, then a long glide.
export const beat = (k) => { k -= Math.floor(k); return 0.1 + 0.5 * step(0, 0.2, k) - 1.3 * step(0.2, 0.46, k) + 0.8 * step(0.46, 0.7, k); };

export const turtleMaterial = () => animal({
  key: 'turtle', density: 0.075, uniforms: { uStroke: { value: 0 } }, back: '#7d4a2a', side: '#5a4128', belly: '#cdb67a',
  pars: /* glsl */ `
    uniform float uStroke;
    float beat(float k) { k = fract(k); return 0.1 + 0.5 * smoothstep(0.0, 0.2, k) - 1.3 * smoothstep(0.2, 0.46, k) + 0.8 * smoothstep(0.46, 0.7, k); }`,
  // Flippers turn about the shoulder. Each part follows a little later than the part before it, so the tips trail and bend.
  bend: /* glsl */ `
    if (uv.x > 1.5 && uv.x < 3.5) {
      float s = uv.x - 2.0, side = sign(p.z); bool front = p.x > -0.2;
      vec3 o = front ? vec3(0.26, -0.034, 0.2) : vec3(-0.36, -0.045, 0.1), q = vec3(p.x, p.y, abs(p.z)) - o; n.z *= side;
      float k = uStroke - 0.13 * s, lift, sweep;
      if (front) {
        float rate = beat(k + 0.03) - beat(k - 0.03);
        lift = beat(k) * (0.75 + 0.35 * s); sweep = -0.42 * beat(k - 0.16) - 0.08; q.y += (0.5 - uv.y) * 0.32 * rate * s;
      } else { lift = 0.14 * sin(k * 6.2832 + side); sweep = 0.22 * sin(uTime * 0.5) * side; }
      float c = cos(lift), e = sin(lift), g = cos(sweep), h = sin(sweep);
      q.yz = vec2(q.y * c + q.z * e, q.z * c - q.y * e); n.yz = vec2(n.y * c + n.z * e, n.z * c - n.y * e);
      q.xz = vec2(q.x * g + q.z * h, q.z * g - q.x * h); n.xz = vec2(n.x * g + n.z * h, n.z * g - n.x * h);
      p = q + o; p.z *= side; n.z *= side;
    } else if (p.x > 0.42) p.y += (p.x - 0.42) * 0.12 * sin(uTime * 0.6);`,
  skin: /* glsl */ `
    vec4 big = grain(vL * 9.0), mid = grain(vL * 42.0 + 3.0), fine = grain(vL * 130.0);
    if (vPart.x < 1.0) {
      // The shell: five plates down the middle, five each side, and small ones around the rim.
      float r = vPart.x, z = abs(vL.z), a = atan(vL.z, vL.x - 0.03);
      float u = (0.37 - vL.x) / 0.166, f = abs(fract(u) - 0.5) * 2.0, wide = (0.062 + 0.05 * (1.0 - f)) * mix(1.0, 0.6, smoothstep(2.6, 5.0, u));
      float d, id, way;
      if (r > 0.86) { float e = a * 4.138 + 0.5; d = min((r - 0.86) * 0.36, (0.5 - abs(fract(e) - 0.5)) * 0.085); id = 20.0 + floor(e); way = a * 40.0; }
      else if (z < wide) { d = min(wide - z, (1.0 - f) * 0.083); if (u < 0.0 || u > 5.0) d = wide - z; id = floor(clamp(u, 0.0, 4.9)); way = vL.z * 95.0; }
      else {
        float e = min((0.37 - vL.x + (z - wide) * (vL.x + 0.02) * 1.5) / 0.166 + 0.5, 5.2);
        float gap = e < 5.0 ? 0.5 - abs(fract(e) - 0.5) : 0.5; if (e > 4.6) gap = 0.5; if (e < 0.7) gap = min(gap, 0.5);
        d = min(min(z - wide, (0.86 - r) * 0.36), gap * 0.166); id = 6.0 + floor(min(e, 4.6)) * 2.0 + step(0.0, vL.z); way = (vL.x + z * (vL.x + 0.02) * 1.5) * 80.0;
      }
      float own1 = hash21(vec2(id, 3.7)), ray = vnoise(vec2(way + own1 * 40.0, r * 5.0 + own1 * 9.0)), plate = smoothstep(0.0005, 0.0075, d);
      c = mix(uBack, uSide, 0.7 * own1 * (1.0 - big.w)); c = mix(c, vec3(0.62, 0.33, 0.13), smoothstep(0.5, 0.85, ray) * 0.62); c *= 0.62 + 0.4 * big.w + 0.35 * (mid.w - 0.3);
      c = mix(c, vec3(0.52, 0.36, 0.16), smoothstep(0.955, 1.0, r) * 0.6);
      // Grooves, growth rings, and a little algae where the current doesn't scrub it off.
      n = relief(n, plate * 0.0045 + 0.0022 * smoothstep(0.0, 0.05, d));
      c *= mix(0.3, 1.0, plate) * (0.93 + 0.07 * sin(min(d, 0.05) * 330.0)); shade = mix(0.55, 1.0, plate);
      float moss = smoothstep(0.52, 0.78, big.w * 0.75 + mid.w * 0.35 + 0.12 * smoothstep(0.1, -0.4, vL.x)) * 0.55; c = mix(c, vec3(0.13, 0.17, 0.055) * (0.6 + 0.8 * fine.w), moss);
      rough = clamp(0.52 + 0.55 * (mid.w - 0.4) + moss * 0.6, 0.3, 1.0); bump = mid.xyz * 0.03 + fine.xyz * (0.02 + moss * 0.12);
    } else if (vPart.x > 3.5 && vPart.x < 4.5) {
      // Eye: dark, clear, under a heavy lid.
      vec2 e = (vL.xy - vec2(${TURTLE_EYE.join(', ')})) / 0.021; float lid = max(smoothstep(0.28, 0.36, e.y - 0.12 * e.x), smoothstep(-0.52, -0.6, e.y));
      c = mix(vec3(0.05, 0.03, 0.015), vec3(0.005), smoothstep(0.52, 0.44, length(e))); c = mix(c, vec3(0.2, 0.13, 0.07), lid); rough = mix(0.02, 0.7, lid); shade = 1.0 - 0.6 * smoothstep(0.1, 0.0, abs(e.y - 0.12 * e.x - 0.27));
      own = vec3(0.75, 0.85, 0.8) * uLight * (1.0 - lid) * smoothstep(0.26, 0.14, length(e - vec2(0.12, 0.08))) * exp(-length(vW - uCam) * 0.02);
    } else if (vPart.x > 4.5) {
      // Pale belly plates.
      float seam = min(abs(vL.z), abs(fract(vL.x * 6.0) - 0.5) / 6.0);
      c = uBelly * (0.78 + 0.35 * big.w); c *= mix(0.62, 1.0, smoothstep(0.001, 0.006, seam)); rough = 0.6; bump = mid.xyz * 0.04;
    } else {
      // Skin: brown scales with cream between them, plain and pale underneath.
      bool limb = vPart.x > 1.5; vec2 at = limb ? vec2(vPart.x * 11.0, vPart.y * 5.0 + sign(vN.y) * 9.0) : vec2(vL.x * 24.0, (vL.y * 0.8 + abs(vL.z)) * 24.0);
      vec2 cell = tiles(at + (mid.xy - 0.0) * 0.05); float scale = smoothstep(0.05, 0.2, cell.x), under = limb ? smoothstep(-0.2, -0.6, dot(normalize(vN), vU)) : smoothstep(-0.012, -0.045, vL.y);
      c = mix(vec3(0.56, 0.42, 0.23), mix(vec3(0.2, 0.095, 0.04), vec3(0.32, 0.16, 0.065), cell.y), scale); c *= 0.75 + 0.45 * big.w; c = mix(c, uBelly * 0.92, under * 0.85);
      n = relief(n, scale * 0.0035 * (1.0 - under)); rough = 0.55 + 0.25 * (mid.w - 0.5); bump = mid.xyz * 0.035 + fine.xyz * 0.03;
      if (limb) {
        float s = vPart.x - 2.0; c = mix(c, vec3(0.6, 0.47, 0.25), 0.5 * smoothstep(0.86, 1.0, vPart.y)); thin = 0.35 * s;
        shade *= mix(0.4, 1.0, smoothstep(0.0, 0.2, s)); // darker at the shoulder
      } else {
        // The horny beak and the line of the mouth.
        float beak = smoothstep(0.735, 0.765, vL.x + 0.25 * (vL.y + 0.02)); c = mix(c, vec3(0.42, 0.29, 0.13) * (0.75 + 0.5 * big.w), beak); rough = mix(rough, 0.35, beak);
        float line = -0.034 + 0.014 * smoothstep(0.8, 0.7, vL.x) - 0.03 * smoothstep(0.69, 0.61, vL.x), gap = smoothstep(0.0042, 0.0012, abs(vL.y - line)) * smoothstep(0.612, 0.63, vL.x);
        shade *= 1.0 - 0.85 * gap; c *= 1.0 + 0.3 * smoothstep(0.012, 0.004, line - vL.y) * step(vL.y, line) * smoothstep(0.64, 0.67, vL.x);
        float e = length(vL.xy - vec2(${TURTLE_EYE.join(', ')})); shade *= 1.0 - 0.55 * smoothstep(0.004, 0.0, abs(e - 0.0242));
        shade *= mix(0.3, 1.0, smoothstep(0.36, 0.5, vL.x)); // darker where the neck goes in under the shell
      }
    }
    own += waterColor(vW.y) * 0.12 * pow(1.0 - max(dot(n, v), 0.0), 3.0) * uLight * alpha;`,
});

/* ---------- fish ---------- */

// A thin fin. `at(u, s)` places a point u of the way along its base and s of the way out to its edge.
function sheet(along, out, at) {
  const pos = [], uv = [], idx = [];
  for (let i = 0; i <= along; i++) for (let j = 0; j <= out; j++) { pos.push(...at(i / along, j / out)); uv.push(2 + j / out, i / along); }
  for (let i = 0; i < along; i++) for (let j = 0; j < out; j++) { const a = i * (out + 1) + j, b = a + out + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}

// Body outlines from tail to snout: x, top, bottom, half width.
const BASS = [
  [-0.395, 0.008, -0.008, 0.002], [-0.37, 0.026, -0.026, 0.008], [-0.3, 0.031, -0.032, 0.014], [-0.2, 0.052, -0.053, 0.028], [-0.05, 0.09, -0.09, 0.05], [0.1, 0.112, -0.114, 0.066], [0.22, 0.112, -0.118, 0.07],
  [0.32, 0.096, -0.104, 0.064], [0.4, 0.071, -0.079, 0.052], [0.45, 0.049, -0.06, 0.038], [0.485, 0.024, -0.043, 0.022], [0.502, -0.002, -0.026, 0.005],
];
const MENHADEN = [
  [-0.395, 0.008, -0.008, 0.002], [-0.37, 0.021, -0.021, 0.006], [-0.29, 0.036, -0.041, 0.012], [-0.15, 0.084, -0.102, 0.026], [0, 0.124, -0.152, 0.038], [0.14, 0.134, -0.164, 0.043], [0.27, 0.117, -0.14, 0.043],
  [0.37, 0.089, -0.1, 0.037], [0.44, 0.06, -0.068, 0.027], [0.482, 0.028, -0.038, 0.015], [0.5, 0.0, -0.014, 0.004],
];
const LANTERN = [
  [-0.395, 0.008, -0.008, 0.002], [-0.37, 0.022, -0.022, 0.008], [-0.28, 0.032, -0.033, 0.014], [-0.12, 0.058, -0.063, 0.028], [0.05, 0.082, -0.088, 0.04], [0.2, 0.098, -0.102, 0.05], [0.32, 0.1, -0.1, 0.055],
  [0.41, 0.082, -0.081, 0.049], [0.462, 0.054, -0.056, 0.036], [0.49, 0.024, -0.034, 0.018], [0.502, -0.002, -0.018, 0.005],
];
const lobe = (u, k = 0.5) => Math.sin(Math.PI * u ** k) ** 0.7; // a rounded fin edge, fullest near the front

function fishBody(keys, rows, seg) {
  const at = curve(keys), a = keys[0][0], b = keys[keys.length - 1][0];
  // uv.y is the height on the body, from -1 on the belly to 1 on the back.
  const g = tube(Array.from({ length: rows + 1 }, (_, i) => {
    const [top, low, wide] = at(mix(a, b, 1 - (1 - i / rows) ** 1.35)), x = mix(a, b, 1 - (1 - i / rows) ** 1.35);
    return Array.from({ length: seg }, (_, j) => { const q = (j / seg) * TAU, s = Math.sin(q), c = Math.cos(q); return [x, (top + low) / 2 + s * (top - low) / 2, Math.sign(c) * Math.abs(c) ** 1.12 * wide]; });
  }), (t, j) => [t, Math.sin(j * TAU)]);
  return { g, at };
}
// Fins along the back and belly start inside the body, so there is never a gap.
const ridge = (at, x0, x1, tall, lean, n, out, dir = 1, saw = 0) => sheet(n, out, (u, s) => {
  const x = mix(x0, x1, u), [top, low] = at(x), y = (dir > 0 ? top : low) - dir * 0.012, h = tall(u) * (1 - saw * Math.abs(Math.sin(u * Math.PI * 8.5)));
  return [x - s * h * lean, y + dir * s * (h + 0.012), 0];
});
const pair = (at, x, h, len, wide, down, n) => [1, -1].map((side) => {
  const [top, low, w] = at(x), y = (top + low) / 2 + h * (top - low) / 2, z = Math.sqrt(1 - h * h) * w * 0.86;
  return sheet(n, 3, (u, s) => { const k = lobe(u, 0.7) * (0.55 + 0.45 * (1 - u)); return [x - s * len * (0.6 + 0.4 * k) - (u - 0.5) * 0.012, y + (0.5 - u) * wide * (0.35 + s) - s * down, side * (z + s * len * 0.42 * (0.5 + 0.5 * k))]; });
});
const tailFin = (len, spread, fork, n, out) => sheet(n, out, (u, s) => {
  const k = u * 2 - 1, a = Math.abs(k), l = len * (1 - fork * (1 - a ** 1.5)) * (1 - 0.35 * step(0.86, 1, a) ** 2);
  return [-0.345 - s * l * (1 - 0.12 * a), -k * 0.022 - k * s * l * spread, 0];
});

const EYES = { bass: [0.392, 0.02, 0.0175], menhaden: [0.402, 0.008, 0.0195], lantern: [0.392, 0.016, 0.04] };
function eyes(at, [x, y, r]) {
  const [top, low, w] = at(x), z = Math.sqrt(1 - ((y - (top + low) / 2) / ((top - low) / 2)) ** 2) ** 1.12 * w;
  return [1, -1].map((s) => bead(x, y, s * (z - r * 0.2), r, 0.5));
}

export function fishGeometry(kind, detail = 2) {
  const n = [6, 12, 18][detail], out = [1, 3, 5][detail], [rows, seg] = [[9, 8], [16, 12], [30, 18]][detail];
  const { g, at } = fishBody({ bass: BASS, menhaden: MENHADEN, lantern: LANTERN }[kind], rows, seg), parts = [g];
  if (kind === 'bass') {
    parts.push(ridge(at, 0.15, -0.055, (u) => 0.082 * lobe(u, 0.62), 0.35, detail === 2 ? 34 : n, out, 1, 0.24), ridge(at, -0.085, -0.235, (u) => 0.074 * lobe(u, 0.42) * (1 - 0.35 * u), 0.55, n, out),
      ridge(at, -0.1, -0.225, (u) => 0.068 * lobe(u, 0.42), 0.6, n, out, -1), tailFin(0.175, 0.62, 0.34, n * 2, out), ...pair(at, 0.245, -0.25, 0.12, 0.05, 0.03, n), ...pair(at, 0.16, -0.9, 0.085, 0.04, 0.045, n));
  } else if (kind === 'menhaden') {
    parts.push(tailFin(0.17, 0.72, 0.6, detail ? n * 2 : 8, out), ridge(at, 0.06, -0.09, (u) => 0.07 * lobe(u, 0.4) * (1 - 0.45 * u), 0.5, detail ? n : 3, out));
    if (detail) parts.push(ridge(at, -0.11, -0.27, (u) => 0.034 * lobe(u, 0.35), 0.5, n, out, -1), ...pair(at, 0.27, -0.55, 0.095, 0.034, 0.03, n), ...pair(at, 0.08, -0.93, 0.04, 0.022, 0.02, n));
  } else {
    parts.push(tailFin(0.15, 0.7, 0.5, n * 2, out), ridge(at, 0.08, -0.08, (u) => 0.075 * lobe(u, 0.45), 0.5, n, out), ridge(at, -0.2, -0.23, (u) => 0.03 * lobe(u), 1.0, 4, 2),
      ridge(at, -0.03, -0.2, (u) => 0.055 * lobe(u, 0.42), 0.5, n, out, -1), ...pair(at, 0.24, -0.35, 0.09, 0.03, 0.02, n));
  }
  if (detail) parts.push(...eyes(at, EYES[kind]));
  return merge(parts);
}

const COATS = {
  bass: { back: '#33463a', side: '#c3c8b0', belly: '#f1f0e4', gill: [0.3, 0.085], silver: 0.42 },
  menhaden: { back: '#2f565c', side: '#c3d2c6', belly: '#eef4ec', gill: [0.305, 0.09], silver: 0.62 },
  lantern: { back: '#122029', side: '#31454e', belly: '#48616a', gill: [0.29, 0.08], silver: 0.34 },
};
export function fishMaterial(kind) {
  const { gill, silver, ...coat } = COATS[kind], [ex, ey, er] = EYES[kind], f = (v) => v.toFixed(4);
  return animal({
    key: kind, ...coat,
    skin: /* glsl */ `
      float px = fwidth(vL.x); // how much of the fish one pixel covers: fine detail stops where it would only shimmer
      if (vPart.x < 1.5) {
        float h = vPart.y; vec4 big = grain(vL * vec3(9.0, 14.0, 9.0));
        c = mix(uSide, uBack, smoothstep(0.25, 0.8, h + (big.w - 0.5) * 0.25)); c = mix(c, uBelly, smoothstep(-0.2, -0.75, h));
        // Overlapping scales, each catching the light a little differently.
        vec2 lap = scales(vec2(vL.x * 66.0, vL.y * 56.0)); float sp = lap.x;
        float fine = smoothstep(0.011, 0.004, px) * smoothstep(${f(gill[0] - 0.005)}, ${f(gill[0] - 0.05)}, vL.x);
        c *= 1.0 - 0.42 * lap.y * fine; c *= 1.0 + (sp - 0.5) * 0.16 * fine; bump = vec3((sp - 0.5) * 0.2 * fine + big.x * 0.04, (fract(sp * 7.3) - 0.5) * 0.2 * fine, 0.0);
        c *= 1.0 + 1.1 * smoothstep(-0.1, -0.8, h); // light bounced up from below keeps the belly white
        rough = 0.3 + 0.3 * big.w + 0.15 * sp * fine; silver = ${f(silver)} * smoothstep(0.85, 0.35, h) * smoothstep(-0.95, -0.45, h) * (0.75 + 0.5 * sp * fine) * (1.0 - 0.35 * lap.y * fine);
        ${kind === 'bass' ? /* glsl */ `
        // Seven dark stripes, broken here and there below the middle.
        float s = h * 4.6 + 0.35, line = smoothstep(0.24, 0.1, abs(fract(s) - 0.5)) * smoothstep(-0.52, -0.4, h) * smoothstep(0.92, 0.7, h) * smoothstep(0.375, 0.3, vL.x) * smoothstep(-0.36, -0.28, vL.x);
        float cut = vnoise(vec2(vL.x * 17.0 + floor(s) * 7.0, floor(s) * 3.0)); line *= mix(1.0, smoothstep(0.3, 0.42, cut), smoothstep(0.35, -0.2, h));
        c = mix(c, vec3(0.03, 0.045, 0.04), line * 0.88); silver *= 1.0 - line;` : ''}
        ${kind === 'menhaden' ? /* glsl */ `
        float dot1 = smoothstep(0.021, 0.013, length((vL.xy - vec2(0.225, 0.03)) * vec2(1.0, 0.85)));
        for (int i = 0; i < 4; i++) { float a = float(i); dot1 = max(dot1, 0.55 * smoothstep(0.011, 0.005, length(vL.xy - vec2(0.15 - a * 0.055, 0.032 + 0.017 * sin(a * 2.4))))); }
        c = mix(c, vec3(0.025, 0.05, 0.055), dot1 * 0.9); silver *= 1.0 - dot1;` : ''}
        // Gill cover, cheek and mouth.
        vec2 g = vL.xy - vec2(${f(gill[0] + gill[1] * 0.72)}, -0.012); float edge = length(g * vec2(1.0, 0.8)) - ${f(gill[1])}, back = smoothstep(0.1, -0.35, g.x / ${f(gill[1])});
        float slit = smoothstep(0.005, 0.001, abs(edge)) * back; shade *= 1.0 - 0.62 * slit; shade *= 1.0 - 0.28 * back * smoothstep(0.03, 0.0, edge) * step(0.0, edge); bump.x -= 0.4 * back * smoothstep(0.014, 0.0, abs(edge + 0.007));
        vec2 m0 = vec2(0.505, ${kind === 'bass' ? '-0.022' : '-0.012'}), m1 = vec2(${kind === 'lantern' ? '0.4, -0.045' : kind === 'bass' ? '0.418, -0.046' : '0.45, -0.034'}), ba = m1 - m0; float t = clamp(dot(vL.xy - m0, ba) / dot(ba, ba), 0.0, 1.0);
        shade *= 1.0 - 0.8 * smoothstep(0.0045, 0.0012, length(vL.xy - m0 - ba * t));
        shade *= 1.0 - 0.5 * smoothstep(0.006, 0.0, abs(length(vL.xy - vec2(${f(ex)}, ${f(ey)})) - ${f(er * 1.1)}));
        ${kind === 'lantern' ? /* glsl */ `
        // Lights along the belly, one by one, with a few higher on the side.
        float tall = abs(vL.y / (abs(h) > 0.1 ? h : 0.1)), dim = exp(-max(length(vW - uCam) - 11.0, 0.0) * 0.07);
        vec2 a1 = vec2((fract(vL.x / 0.052) - 0.5) * 0.052, (h + 0.72) * tall), a2 = vec2((fract(vL.x / 0.104 + 0.3) - 0.5) * 0.104, (h + 0.32) * tall);
        float on1 = step(abs(vL.x - a1.x - 0.02), 0.32) * smoothstep(-0.3, -0.4, h), on2 = step(abs(vL.x - a2.x + 0.02), 0.24) * smoothstep(-0.1, -0.16, h);
        float lit = max(smoothstep(0.0105, 0.0045, length(a1)) * on1, smoothstep(0.0085, 0.0035, length(a2)) * on2), halo = max(exp(-dot(a1, a1) * 5200.0) * on1, 0.6 * exp(-dot(a2, a2) * 6000.0) * on2);
        own = vec3(0.45, 1.0, 0.86) * (lit * 1.7 + halo * 0.5) * dim;` : ''}
      } else if (vPart.x < 3.5) {
        // Fins: faint rays in a thin, clear skin.
        float s = vPart.x - 2.0, ray = smoothstep(0.25, 0.75, 0.5 + 0.5 * cos(vPart.y * ${kind === 'bass' ? '88.0' : '106.0'})) * smoothstep(0.014, 0.005, px);
        c = mix(uSide, uBack, 0.55) * (1.0 - 0.4 * ray); thin = 1.3; rough = 0.45; alpha *= mix(0.95, 0.5 + 0.3 * ray, smoothstep(0.05, 0.5, s)) * smoothstep(1.0, 0.94, s);
        shade = mix(0.6, 1.0, smoothstep(0.0, 0.25, s));
      } else {
        vec2 e = (vL.xy - vec2(${f(ex)}, ${f(ey)})) / ${f(er)}; float r = length(e);
        c = mix(${kind === 'lantern' ? 'vec3(0.1, 0.16, 0.17)' : 'vec3(0.62, 0.56, 0.36)'} * (0.7 + 0.3 * r), vec3(0.004), smoothstep(${kind === 'lantern' ? '0.72, 0.62' : '0.58, 0.48'}, r)); c *= 1.0 - 0.7 * smoothstep(0.82, 1.0, r); rough = 0.03;
        own = vec3(0.85, 1.0, 0.95) * min(uLight + uLamp, 1.0) * smoothstep(0.24, 0.12, length(e - vec2(0.16, 0.26))) * exp(-length(vW - uCam) * 0.04);
      }
      own *= vShow;`,
  });
}

// The light version, for the hundreds that spell a word. Everything is painted straight on a simple body.
export const spellerMaterial = () => animal({
  key: 'speller', back: '#8fc0b4', side: '#e6f5ec', belly: '#ffffff', density: 0.022, wag: 0.55,
  skin: /* glsl */ `
    if (vPart.x < 1.5) {
      float h = vPart.y; c = mix(uSide, uBack, smoothstep(0.35, 0.95, h) * 0.8); rough = 0.4;
      c *= 1.0 - 0.45 * smoothstep(0.012, 0.0, abs(length((vL.xy - vec2(0.37, -0.012)) * vec2(1.0, 0.8)) - 0.09)) * step(vL.x, 0.36);
      c = mix(c, vec3(0.02, 0.05, 0.05), smoothstep(0.027, 0.018, length(vL.xy - vec2(0.402, 0.008))));
    } else { c = mix(uSide, uBack, 0.35); thin = 0.5; alpha *= 0.92; }
    c *= vTone;`,
});
