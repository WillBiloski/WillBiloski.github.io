// The water itself: colour by depth, the sky and surface, and the haze that
// every object in the scene fades into.
import { Mesh, PlaneGeometry, ShaderMaterial, Color, Vector3, Matrix4 } from '../vendor/vendor.js';

// Atlantic green at the top, close to black on the seabed.
// Each stop is [fraction of total depth, colour].
export const WATER = [
  [0.0, '#2f8a78'],
  [0.1, '#17685b'],
  [0.38, '#0b4650'],
  [0.68, '#07273a'],
  [1.0, '#040f1b'],
];

export const shared = {
  uTime: { value: 0 },
  uCam: { value: new Vector3() },
  uGlass: { value: 6 },
  uFloorY: { value: -90 },
  uWater: { value: WATER.map(([, c]) => new Color(c)) },
  uLamp: { value: 0 },
  uLampPos: { value: new Vector3() },
  uSunDir: { value: new Vector3(0, 1, 0) },
  uGlow: { value: 0 },
  uLap: { value: new Float32Array(3) }, // rings from the splash reaching the front of the view: middle, height, and time
};

export const seaChunk = /* glsl */ `
  uniform float uTime;
  uniform vec3 uCam;
  uniform float uGlass;
  uniform float uFloorY;
  uniform vec3 uWater[5];
  uniform float uLamp;
  uniform vec3 uLampPos;
  uniform vec3 uLap;

  float hash21(vec2 p) {
    p = fract(p * vec2(234.34, 435.345));
    p += dot(p, p + 34.23);
    return fract(p.x * p.y);
  }
  float vnoise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash21(i), hash21(i + vec2(1, 0)), f.x),
               mix(hash21(i + vec2(0, 1)), hash21(i + vec2(1, 1)), f.x), f.y);
  }
  float fbm(vec2 p) {
    float a = 0.5, s = 0.0;
    for (int i = 0; i < 4; i++) { s += a * vnoise(p); p = p * 2.03 + 17.1; a *= 0.5; }
    return s;
  }
  // The same kind of noise in 3D: its slope in xyz, its height in w.
  vec4 grain(vec3 p) {
    vec3 i = floor(p), f = fract(p), u = f * f * (3.0 - 2.0 * f), d = 6.0 * f * (1.0 - f);
    vec2 lo = i.xy + i.z * vec2(37.0, 17.0), hi = lo + vec2(37.0, 17.0), x = vec2(1, 0), y = vec2(0, 1);
    float a = hash21(lo), b = hash21(lo + x), c = hash21(lo + y), e = hash21(hi);
    float k1 = b - a, k2 = c - a, k3 = e - a, k4 = a - b - c + hash21(lo + 1.0);
    float g = hash21(hi + y), h = hash21(hi + x), k5 = a - c - e + g, k6 = a - b - e + h;
    float k7 = b + c + e - a - hash21(lo + 1.0) - h - g + hash21(hi + 1.0);
    return vec4(d * (vec3(k1, k2, k3) + u.yzx * vec3(k4, k5, k6) + u.zxy * vec3(k6, k4, k5) + k7 * u.yzx * u.zxy),
      a + k1 * u.x + k2 * u.y + k3 * u.z + k4 * u.x * u.y + k5 * u.y * u.z + k6 * u.z * u.x + k7 * u.x * u.y * u.z);
  }
  float waterline(float x) {
    return 0.07 * sin(x * 0.9 + uTime * 0.9) + 0.045 * sin(x * 2.1 - uTime * 1.3) + 0.02 * sin(x * 5.3 + uTime * 2.1)
      + uLap.y * sin(abs(x - uLap.x) * 1.5 - uLap.z);
  }
  vec3 waterColor(float y) {
    float d = clamp(y / uFloorY, 0.0, 1.0);
    vec3 c = mix(uWater[0], uWater[1], smoothstep(${WATER[0][0].toFixed(2)}, ${WATER[1][0].toFixed(2)}, d));
    c = mix(c, uWater[2], smoothstep(${WATER[1][0].toFixed(2)}, ${WATER[2][0].toFixed(2)}, d));
    c = mix(c, uWater[3], smoothstep(${WATER[2][0].toFixed(2)}, ${WATER[3][0].toFixed(2)}, d));
    return mix(c, uWater[4], smoothstep(${WATER[3][0].toFixed(2)}, ${WATER[4][0].toFixed(2)}, d));
  }
  // Haze and colour loss for anything below the surface.
  vec3 submerge(vec3 col, vec3 wp, float density) {
    if (wp.y > 0.12) return col;
    float dist = max(length(wp - uCam) - uGlass - 4.0, 0.0);
    vec3 tint = mix(vec3(1.0), vec3(0.72, 0.98, 0.92), smoothstep(0.0, 6.0, -wp.y));
    // Lamplight brings the true colours back.
    tint = mix(tint, vec3(1.08, 0.98, 0.9), uLamp * exp(-length(wp - uLampPos) * 0.16));
    return mix(col * tint, waterColor(wp.y), 1.0 - exp(-dist * density));
  }
  // Bright net of light, on the underside of the surface and on whatever swims below it.
  float net(vec2 p) {
    float a = abs(vnoise(p + uTime * 0.25) - 0.5);
    float b = abs(vnoise(p * 1.7 - uTime * 0.2 + 9.0) - 0.5);
    return pow(1.0 - min(a + b, 1.0), 7.0);
  }
  // Extra light the net throws down: strongest on top faces near the surface, faint a third of the way down, gone just before halfway.
  vec3 caustics(vec3 wp, vec3 n) {
    float d = wp.y / uFloorY;
    if (d < 0.0 || d > 0.45) return vec3(0.0);
    float k = smoothstep(0.0, 0.5, -wp.y) * pow(1.0 - d / 0.45, 1.6) * smoothstep(-0.5, 0.7, n.y);
    return vec3(1.0, 1.15, 0.95) * pow(net((wp.xz - wp.y * vec2(0.32, 1.1)) * 2.9), 0.7) * k * 2.2;
  }
`;

// The evening sky, for the sea and for anything far enough away to fade into it.
export const skyUniforms = {
  uSkyLow: { value: new Color('#f3c79c') },
  uSkyMid: { value: new Color('#c9cfc4') },
  uSkyTop: { value: new Color('#6f9ba6') },
  uSun: { value: new Vector3(-0.42, 0.16, -0.89).normalize() },
};
export const skyChunk = /* glsl */ `
  uniform vec3 uSkyLow, uSkyMid, uSkyTop, uSun;
  vec3 sky(vec3 rd) {
    float h = max(rd.y, 0.0);
    vec3 c = mix(uSkyLow, uSkyMid, smoothstep(0.0, 0.16, h));
    c = mix(c, uSkyTop, smoothstep(0.1, 0.62, h));
    float s = max(dot(rd, uSun), 0.0);
    c += vec3(1.0, 0.72, 0.42) * (0.32 * pow(s, 14.0) + 0.7 * pow(s, 420.0));
    // Long, low cloud bands, thinning towards the top.
    vec2 q = rd.xz / (h + 0.16);
    float cl = fbm(vec2(q.x * 0.55 + uTime * 0.006, q.y * 1.7));
    cl = smoothstep(0.5, 0.82, cl) * smoothstep(0.02, 0.12, h) * (1.0 - smoothstep(0.3, 0.7, h));
    return mix(c, vec3(1.0, 0.94, 0.86), cl * 0.55);
  }
`;

// Makes a built-in material fade into the water. `extra` adds surface detail: GLSL for its colour and
// roughness, then its normal, with a key of its own so no other material picks up the same shader. `vertex` can move
// points or pass something on, `vertexNormal` turns the normals to match, and `at` says where on the object the detail sits.
export function wet(material, density = 0.075, { key = '', uniforms = {}, pars = '', surface = '', normal = '', vertexPars = '', vertex = '', vertexNormal = '', at = 'position' } = {}) {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, shared, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vWorldP, vObj;\n${vertexPars}`)
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>\n${vertexNormal}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${vertex}`)
      .replace('#include <project_vertex>', `#include <project_vertex>
        vec4 wpos = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          wpos = instanceMatrix * wpos;
        #endif
        vWorldP = (modelMatrix * wpos).xyz;
        vObj = ${at} * length(modelMatrix[0].xyz);`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vWorldP, vObj;\n${seaChunk}${pars}`)
      .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>\n${surface}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${normal}`)
      .replace('#include <opaque_fragment>', `#include <opaque_fragment>
        gl_FragColor.rgb *= 1.0 + caustics(vWorldP, transformNormalByInverseViewMatrix(normal, viewMatrix));
        gl_FragColor.rgb = submerge(gl_FragColor.rgb, vWorldP, ${density.toFixed(4)});`);
  };
  material.customProgramCacheKey = () => `wet${density}${key}`;
  return material;
}

export function makeSea() {
  const uniforms = {
    ...shared,
    uInvPV: { value: new Matrix4() },
    uPV: { value: new Matrix4() },
    uFwd: { value: new Vector3(0, 0, -1) },
    ...skyUniforms,
    uWord: { value: new Float32Array(4).fill(1) }, uWordOn: { value: 0 }, // the word the fish spell: its middle and half its size on screen
    uBoat: { value: new Vector3(2.6, -0.6, 1) }, // where the boat is, x and z, and its scale
    // The splash: whether there is any, its rings (x, z, age, height), the dip he makes, the foam he leaves, and foam round the crown.
    uStir: { value: 0 }, uRings: { value: new Float32Array(32) }, uDip: { value: new Float32Array(4) }, uFoam: { value: new Float32Array(4) }, uCollar: { value: new Float32Array(4) },
    uHull: { value: new Float32Array(16) }, // half the width of the hull at the waterline, stern to bow
    uMirror: { value: null },
    uMirrorOn: { value: 0 },
  };
  const material = new ShaderMaterial({
    uniforms,
    depthFunc: 1, // always draw, and still write depth, so the sea hides the hull below it
    vertexShader: /* glsl */ `
      varying vec2 vNdc;
      void main() { vNdc = position.xy; gl_Position = vec4(position.xy, 1.0, 1.0); }
    `,
    fragmentShader: /* glsl */ `
      ${seaChunk}
      ${skyChunk}
      varying vec2 vNdc;
      uniform mat4 uInvPV, uPV;
      uniform vec3 uFwd;
      uniform float uMirrorOn, uWordOn, uStir;
      uniform vec3 uBoat;
      uniform float uHull[16];
      uniform vec4 uRings[8], uDip, uFoam, uCollar;
      uniform vec4 uWord;
      uniform sampler2D uMirror;

      float ripples(vec2 p) {
        float t = uTime;
        return vnoise(p * 1.3 + vec2(t * 0.35, t * 0.2)) * 0.6
             + vnoise(p * 3.1 - vec2(t * 0.4, t * 0.55)) * 0.28
             + vnoise(p * 7.0 + vec2(-t * 0.9, t * 0.6)) * 0.12;
      }

      // One long wave in the Gerstner style: its slope, and in y how sharply the crest pinches.
      vec3 swell(vec2 p, vec2 dir, float k, float steep) {
        float w = k * dot(dir, p) - sqrt(9.8 * k) * uTime * 0.55;
        return steep * vec3(dir.x * cos(w), sin(w) * 0.8, dir.y * cos(w));
      }

      // The surface where the splash has stirred it: rings running outwards, and a hollow around him. Slope in xy, height in z.
      vec3 stirred(vec2 p) {
        vec2 o = (p - uDip.xy) / uDip.z; float well = uDip.w * exp(-dot(o, o));
        vec3 s = vec3(o * well, -0.5 * uDip.z * well);
        for (int i = 0; i < 8; i++) {
          vec4 q = uRings[i]; if (q.w <= 0.0) continue;
          vec2 d = p - q.xy; float r = length(d), big = i < 3 ? 1.0 : 0.0, speed = mix(0.95, 2.6, big);
          float x = (r - speed * q.z * 0.82) / (mix(0.07, 0.26, big) + q.z * mix(0.12, 0.42, big));
          float f = mix(24.0, 6.8, big), w = f * (r - speed * q.z);
          if (abs(x) < 2.6) s += vec3(d / max(r, 0.05) * cos(w), sin(w) / f) * exp(-x * x) * q.w;
        }
        return s;
      }
      // Foam he leaves behind: a patch that breaks up as it drifts, and a ragged collar where the crown stands.
      float foamy(vec2 p) {
        vec2 d = p - uFoam.xy, c = p - uCollar.xy; float R = 0.55 + 0.42 * sqrt(uFoam.z), r = length(d) / R;
        float n = vnoise(vec2(p.x * 7.0 - uTime * 0.2, p.y * 3.4)) * 0.6 + vnoise(vec2(p.x * 17.0, p.y * 7.0 + uTime * 0.25)) * 0.4;
        float patchy = smoothstep(0.0, 0.2, n - 0.3 - uFoam.z * 0.085 - 0.32 * r * r) * smoothstep(1.25, 0.6, r) * uFoam.w;
        float ring = (length(c) - uCollar.z) / 0.24;
        return clamp(patchy + exp(-ring * ring) * smoothstep(0.25, 0.55, n) * uCollar.w, 0.0, 1.0);
      }

      // A thin, broken line of foam where the hull meets the water, streaming aft.
      float lapping(vec2 p) {
        vec2 h = (p - uBoat.xy) / uBoat.z; float x = (h.x + 3.2) / 0.42;
        if (x < -1.0 || x > 16.0 || abs(h.y) > 1.6) return 0.0;
        int i = int(clamp(x, 0.0, 14.0)); float w = mix(uHull[i], uHull[i + 1], clamp(x - float(i), 0.0, 1.0));
        float past = max(abs(x - 7.5) - 7.5, 0.0) * 0.42, gap = length(vec2(past, max(abs(h.y) - w, 0.0))), k = gap / mix(0.36, 0.17, clamp(x / 15.0, 0.0, 1.0));
        if (k > 1.0) return 0.0;
        float n = vnoise(vec2(h.x * 5.0 + uTime * 0.35, h.y * 9.0)) * 0.6 + vnoise(vec2(h.x * 15.0 + uTime * 0.5, h.y * 24.0 - uTime * 0.2)) * 0.4;
        return clamp(smoothstep(0.3, 0.62, n - 0.3 * k) * (1.0 - k * k) * 0.75 + smoothstep(0.2, 0.7, n) * exp(-k * 6.0) * 0.6, 0.0, 0.8);
      }

      // The boat's reflection at a point on the surface, bent by the ripples. Alpha says how much of it is there.
      vec4 mirrored(vec3 hit, vec3 rd, vec3 n) {
        vec3 r = reflect(rd, normalize(mix(vec3(0.0, 1.0, 0.0), n, 0.28)));
        // At this low angle a ripple could aim the ray underwater, so it only ever stretches or squeezes.
        r.y = -rd.y * exp(clamp(-r.y / rd.y - 1.0, -1.4, 1.4) * 0.45);
        float side = uBoat.y + 0.8 * uBoat.z;
        // Follow the bent ray to the boat, or to the island from beyond it, then look that spot up in the mirrored picture.
        vec3 q = hit + r * max((hit.z - (hit.z > side ? side : -78.0)) / max(-r.z, 0.05), 0.0);
        vec4 c = uPV * vec4(q.x, -q.y, q.z, 1.0);
        vec2 uv = c.xy / c.w * vec2(0.5, -0.5) + 0.5;
        vec2 edge = smoothstep(0.0, 0.02, uv) * smoothstep(1.0, 0.98, uv);
        return texture(uMirror, uv) * edge.x * edge.y * uMirrorOn;
      }

      void writeDepth(vec3 p) {
        vec4 c = uPV * vec4(p, 1.0);
        gl_FragDepth = clamp(c.z / c.w * 0.5 + 0.5, 0.0, 1.0);
      }

      void main() {
        vec4 far4 = uInvPV * vec4(vNdc, 1.0, 1.0);
        vec3 rd = normalize(far4.xyz / far4.w - uCam);
        vec3 pg = uCam + rd * (uGlass / dot(rd, uFwd));
        float line = waterline(pg.x);
        float edge = pg.y - line;
        gl_FragDepth = 1.0;
        vec3 col;

        if (edge > 0.0) {
          col = sky(rd);
          if (rd.y < -0.00005) {
            float t = -pg.y / rd.y;
            vec3 hit = pg + rd * t;
            // The surface is seen at a low angle, so even a small ring has to stand up from it.
            vec3 stir = vec3(0.0); float still = 1.0;
            if (uStir > 0.0) { hit -= rd * clamp(stirred(hit.xz).z, -0.09, 0.06) / min(rd.y, -0.045); stir = stirred(hit.xz); still = 1.0 - 0.7 * min(length(stir.xy) * 5.0, 1.0); }
            float e = 0.09;
            // Waves flatten out with distance, so the horizon is a clean line that doesn't shimmer.
            float calm = 1.0 - smoothstep(24.0, 150.0, t), amp = calm / (1.0 + t * 0.055);
            float h0 = ripples(hit.xz), hx = ripples(hit.xz + vec2(e, 0)), hz = ripples(hit.xz + vec2(0, e));
            // Rolling waves in the shading only; the surface itself stays where it is.
            vec3 sw = (swell(hit.xz, vec2(0.42, 0.91), 1.15, 0.075) + swell(hit.xz, vec2(-0.26, 0.97), 1.9, 0.06)
              + swell(hit.xz, vec2(0.77, 0.64), 3.1, 0.045) + swell(hit.xz, vec2(-0.6, 0.8), 4.7, 0.03)) * amp;
            sw = sw * still + vec3(stir.x, 0.0, stir.y);
            vec3 n = normalize(vec3((h0 - hx) / e * 0.34 * amp * still - sw.x, 1.0 - sw.y, (h0 - hz) / e * 0.34 * amp * still - sw.z));
            vec3 r = reflect(rd, n); r.y = abs(r.y);
            float fres = 0.04 + 0.96 * pow(1.0 - max(dot(-rd, n), 0.0), 5.0);
            vec3 low0 = sky(vec3(rd.x, 0.05, rd.z));
            vec3 body = mix(uWater[1] * 0.62, uWater[0] * 0.9, h0);
            vec3 above = sky(r) * 0.92;
            if (uMirrorOn > 0.0) { vec4 m = mirrored(hit, rd, n); above = above * (1.0 - m.a) + m.rgb; }
            vec3 surf = mix(body, above, clamp(fres, 0.0, 0.85));
            surf += vec3(1.0, 0.8, 0.55) * pow(max(dot(r, uSun), 0.0), 220.0) * 1.6;
            if (uStir > 0.0) surf = mix(surf, mix(low0, vec3(1.0, 1.02, 0.98), 0.8), foamy(hit.xz) * 0.9);
            surf = mix(surf, mix(low0, vec3(1.0, 1.02, 0.98), 0.72), lapping(hit.xz));
            // Shade under the hull, so the boat sits in the water.
            vec2 b = ((hit.xz - uBoat.xy) / uBoat.z + vec2(0.1, 0.0)) / vec2(3.6, 1.5);
            surf *= 1.0 - 0.5 * exp(-dot(b, b) * 1.4);
            // A little haze, then a darker, cooler band of open water right under the sky.
            vec3 low = sky(vec3(rd.x, 0.012, rd.z));
            surf = mix(surf, low, (1.0 - exp(-t * 0.012)) * 0.42);
            surf = mix(surf, mix(low * vec3(0.5, 0.66, 0.74), uWater[0], 0.42), smoothstep(22.0, 210.0, t) * 0.94);
            col = mix(col, surf, smoothstep(0.0, fwidth(rd.y) * 1.3, -rd.y));
            writeDepth(hit);
          }
          // Soften the waterline where the lens crosses the surface.
          float px = fwidth(pg.y) * 1.5;
          col = mix(vec3(0.72, 0.93, 0.83), col, smoothstep(0.0, px * 2.0, edge));
        } else {
          float yq = pg.y + rd.y * 9.0;
          col = waterColor(yq);
          float depth = -pg.y;
          // Light shafts leaning away from the sun.
          float a = pg.x + rd.x * 7.0 - (pg.y + rd.y * 7.0) * 0.32;
          float rays = vnoise(vec2(a * 0.55 + uTime * 0.05, 3.0)) * vnoise(vec2(a * 1.6 - uTime * 0.08, 8.0));
          rays = smoothstep(0.16, 0.62, rays);
          col += vec3(0.55, 0.85, 0.66) * rays * 0.17 * exp(-max(depth - 1.0, 0.0) * 0.07);
          // Slow drifting murk, so deep water is never a flat gradient.
          float murk = fbm(vec2(pg.x * 0.22 + rd.x * 2.0, (pg.y + rd.y * 6.0) * 0.16) + vec2(uTime * 0.012, 0.0));
          col *= 0.84 + murk * 0.36;
          if (rd.y > 0.0004) {
            float t = -pg.y / rd.y;
            vec3 hit = pg + rd * t;
            float win = smoothstep(0.46, 0.74, rd.y);
            float lightNet = net(hit.xz * 0.55);
            vec3 up = mix(uWater[0] * 0.95, vec3(0.78, 0.95, 0.84), win * 0.65) + vec3(0.8, 1.0, 0.85) * lightNet * 0.5;
            if (uStir > 0.0) up = mix(up, vec3(0.86, 0.97, 0.9), foamy(hit.xz) * 0.55) + dot(stirred(hit.xz).xy, vec2(0.3, 0.4));
            col = mix(col, up, exp(-t * 0.085));
            writeDepth(hit);
          }
          // The bright lip of the waterline.
          col += vec3(0.75, 0.95, 0.85) * exp(edge * 26.0) * 0.55;
          col += vec3(0.4, 0.7, 0.55) * exp(edge * 3.2) * 0.14;
          // Lamp glow in the haze.
          vec2 lp = pg.xy + rd.xy / max(-rd.z, 0.2) * (pg.z - uLampPos.z);
          float g = length((lp - uLampPos.xy - vec2(0.0, -0.25)) * vec2(1.0, 0.85));
          col += vec3(0.78, 0.86, 0.58) * uLamp * (0.13 * exp(-g * 1.05) + 0.035 * exp(-g * 0.45));
          // Slightly darker water behind a word, with no edge to it.
          vec2 k = (vNdc - uWord.xy) / uWord.zw;
          col *= 1.0 - 0.36 * uWordOn * exp(-0.9 * dot(k * k, k * k));
        }
        col += (hash21(gl_FragCoord.xy + fract(uTime)) - 0.5) / 180.0;
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  const mesh = new Mesh(new PlaneGeometry(2, 2), material);
  mesh.frustumCulled = false;
  mesh.renderOrder = -10;
  return mesh;
}

// The same depth-to-colour curve, for the parts of the page drawn in HTML.
const stops = WATER.map(([d, c]) => [d, [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16))]);
export function cssWater(d) {
  d = Math.min(Math.max(d, 0), 1);
  let i = 1;
  while (i < stops.length - 1 && d > stops[i][0]) i++;
  const [d0, a] = stops[i - 1], [d1, b] = stops[i];
  const t = Math.min(Math.max((d - d0) / (d1 - d0), 0), 1);
  return a.map((v, k) => Math.round(v + (b[k] - v) * t));
}
