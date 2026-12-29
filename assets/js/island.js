// The low rocky island on the horizon, and its lighthouse.
import { Group, Mesh, PlaneGeometry, LatheGeometry, BoxGeometry, Vector2, ShaderMaterial, AdditiveBlending } from '../vendor/vendor.js';
import { shared, seaChunk, skyUniforms, skyChunk } from './sea.js';
import { merge, bumps } from './models.js';

const hill = (x, z, cx, wx, wz, h) => h * Math.exp(-(((x - cx) / wx) ** 2) - (z / wz) ** 2);
// Height of the ground, with the tower at the middle and the land running off to the left.
function ground(x, z) {
  let h = hill(x, z, -0.1, 2.0, 2.0, 1.55) + hill(x, z, -3.3, 1.7, 1.6, 1.05) + hill(x, z, -5.4, 1.3, 1.2, 0.72) + hill(x, z, -7.2, 0.7, 0.8, 0.45) - 0.2;
  const cliff = Math.abs(bumps(x * 1.1 + 4, z * 1.1) - 0.5) * 2;
  h += (bumps(x * 0.9, z * 0.9 + 7) - 0.5) * 0.5 + (0.45 - cliff) * 0.42 + (bumps(x * 4.3, z * 4.3) - 0.5) * 0.24;
  // A level patch for the tower to stand on.
  const r = Math.hypot(x, z), k = Math.min(1, Math.max(0, (r - 0.75) / 0.7));
  return 1.3 + (h - 1.3) * k;
}

export function makeIsland(small) {
  const g = new Group();
  const land = new PlaneGeometry(13, 7, small ? 90 : 170, small ? 30 : 56); land.rotateX(-Math.PI / 2); land.translate(-3.1, 0, 0);
  const p = land.attributes.position;
  for (let i = 0; i < p.count; i++) p.setY(i, ground(p.getX(i), p.getZ(i)));
  land.computeVertexNormals();
  // uv.x says what each part is made of: 0 land, 1 white wall, 2 red paint, 3 lamp glass, 4 dark metal.
  const paint = (geo, k) => { const q = geo.attributes.uv; for (let i = 0; i < q.count; i++) q.setXY(i, k, 0); return geo; };
  const turn = (pts, k) => paint(new LatheGeometry(pts.map((q) => new Vector2(...q)), 28), k);
  const box = (w, h, d, x, y, z) => { const b = new BoxGeometry(w, h, d); b.translate(x, y, z); return paint(b, 4); };
  const parts = [paint(land, 0),
    turn([[0.72, 1.1], [0.72, 1.42], [0.62, 1.46], [0.56, 2.4], [0.49, 3.6], [0.44, 4.75], [0.5, 4.85]], 1),
    turn([[0.44, 4.82], [0.66, 4.86], [0.66, 4.95], [0.3, 4.96]], 4),
    turn([[0.655, 5.2], [0.68, 5.2], [0.68, 5.24], [0.655, 5.24]], 4),
    turn([[0.34, 4.95], [0.34, 5.62]], 3),
    turn([[0.36, 4.95], [0.37, 5.08], [0.35, 5.1]], 2),
    turn([[0.46, 5.6], [0.45, 5.68], [0.33, 5.98], [0.12, 6.2], [0.07, 6.26], [0.09, 6.34], [0, 6.42]], 2),
    box(0.2, 0.42, 0.1, 0.1, 1.66, 0.57), box(0.11, 0.2, 0.08, 0.05, 2.75, 0.53), box(0.11, 0.2, 0.08, 0.05, 3.85, 0.46)];
  for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2; parts.push(box(0.025, 0.28, 0.025, Math.cos(a) * 0.66, 5.08, Math.sin(a) * 0.66)); }
  for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2 + 0.3; parts.push(box(0.03, 0.66, 0.03, Math.cos(a) * 0.345, 5.28, Math.sin(a) * 0.345)); }

  // A slow, soft blink. It holds still when time does.
  const blink = /* glsl */ `float blink() { return 0.16 + 0.84 * pow(0.5 + 0.5 * cos(uTime * 1.15), 5.0); }`;
  // Below the lens's waterline there is only water, however far off the island is.
  const dry = /* glsl */ `vec3 rd = normalize(vW - uCam); vec2 lens = uCam.xy + rd.xy * uGlass / -rd.z; if (uCam.y < 0.5 && lens.y < waterline(lens.x)) discard;`;
  const vertexShader = /* glsl */ `
    varying vec3 vN, vW, vL; varying vec2 vPart;
    void main() { vN = normal; vL = position; vPart = uv; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;
  const body = new Mesh(merge(parts), new ShaderMaterial({
    uniforms: { ...shared, ...skyUniforms }, vertexShader,
    fragmentShader: /* glsl */ `
      ${seaChunk} ${skyChunk} ${blink}
      varying vec3 vN, vW, vL; varying vec2 vPart;
      void main() {
        ${dry}
        vec3 n = normalize(vN), c; float shade = 1.0, lit = 0.0;
        if (vPart.x < 0.5) {
          vec4 a = grain(vL * 2.2), b = grain(vL * 6.0 + 4.0);
          n = normalize(n - a.xyz * 0.16 - b.xyz * 0.12);
          vec3 rock = mix(vec3(0.2, 0.16, 0.14), vec3(0.46, 0.36, 0.29), a.w * 0.6 + b.w * 0.4);
          vec3 grass = mix(vec3(0.15, 0.17, 0.05), vec3(0.33, 0.33, 0.11), b.w);
          float green = smoothstep(0.5, 0.8, normalize(vN).y + (a.w - 0.5) * 0.7) * smoothstep(0.3, 0.6, vL.y + (b.w - 0.5) * 0.3);
          c = mix(rock, grass, green);
          // Darker in the cracks, and wet at the waterline.
          shade = mix(0.42, 1.0, smoothstep(0.18, 0.5, a.w * 0.55 + b.w * 0.45)) * mix(0.35, 1.0, smoothstep(0.04, 0.34, vL.y));
        } else if (vPart.x < 1.5) c = vec3(0.86, 0.82, 0.74) * (0.94 + 0.1 * grain(vL * 5.0).w);
        else if (vPart.x < 2.5) c = vec3(0.62, 0.05, 0.03);
        else if (vPart.x < 3.5) { c = vec3(0.2, 0.2, 0.17); lit = 1.0; }
        else c = vec3(0.05, 0.06, 0.06);
        // Sunset from the left, open sky on the rest.
        float sun = max(dot(n, normalize(vec3(-0.86, 0.34, 0.22))), 0.0);
        vec3 col = c * shade * (vec3(1.0, 0.68, 0.4) * sun * 1.5 + vec3(0.42, 0.5, 0.54) * (0.62 + 0.38 * n.y));
        col += vec3(1.0, 0.82, 0.46) * lit * (0.35 + blink() * 1.3);
        gl_FragColor = vec4(mix(col, sky(vec3(rd.x, max(rd.y, 0.012), rd.z)), 0.3), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  const glow = new Mesh(new PlaneGeometry(7, 7), new ShaderMaterial({
    uniforms: shared, transparent: true, depthWrite: false, blending: AdditiveBlending, premultipliedAlpha: true,
    vertexShader: 'varying vec3 vW; varying vec2 vUv2; void main() { vUv2 = uv * 2.0 - 1.0; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: /* glsl */ `
      ${seaChunk} ${blink}
      varying vec3 vW; varying vec2 vUv2;
      void main() {
        ${dry}
        float r = length(vUv2); if (r > 1.0) discard;
        float a = (0.42 * exp(-r * 15.0) + 0.09 * pow(1.0 - r, 3.0)) * blink();
        gl_FragColor = vec4(vec3(1.0, 0.8, 0.45) * a, 0.0);
        #include <colorspace_fragment>
      }`,
  }));
  glow.position.set(0, 5.3, 0.8); glow.renderOrder = 2;
  g.add(body, glow);
  return g;
}
