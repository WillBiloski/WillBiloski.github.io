// The splash: a crown of water that rises as the diver goes in, a column after him, drops, mist, and the bubbles he drags
// down. The rings and the foam are drawn by the sea itself (sea.js); this file keeps their numbers up to date.
import {
  Mesh, Points, PlaneGeometry, BufferGeometry, Float32BufferAttribute, InstancedBufferGeometry, InstancedBufferAttribute, ShaderMaterial, DynamicDrawUsage, DoubleSide,
} from '../vendor/vendor.js';
import { shared, seaChunk, skyUniforms, skyChunk } from './sea.js';

const TAU = Math.PI * 2, G = 7.2;
const rand = (a, b) => a + Math.random() * (b - a);
const mix = (a, b, t) => a + (b - a) * t;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };

// A thin sheet of water around a middle: the crown, or with uJet on, the column that follows it.
function sheet(jet, seg, rows) {
  const uniforms = { ...shared, ...skyUniforms, uH: { value: 0 }, uR: { value: 0.4 }, uLean: { value: 0.3 }, uTear: { value: 0 }, uSeed: { value: 0 }, uGap: { value: 1 }, uSide: { value: 0.3 }, uFlow: { value: 0 }, uFade: { value: 1 } };
  const m = new Mesh(new PlaneGeometry(1, 1, seg, rows), new ShaderMaterial({
    transparent: true, depthWrite: false, side: DoubleSide, uniforms,
    vertexShader: /* glsl */ `
      ${seaChunk}
      uniform float uH, uR, uLean, uTear, uSeed, uGap, uSide, uFlow;
      varying vec3 vP, vN; varying vec2 vD; varying float vV, vH;
      vec3 shape(float a, float v) {
        vec2 d = vec2(cos(a), sin(a));
        float big = grain(vec3(d * 1.5, uSeed)).w, fine = grain(vec3(d * 4.6, uSeed + 7.0)).w;
        ${jet ? `
        float h = uH, neck = 0.05 + 0.13 * exp(-v * 5.0) + 0.028 * exp(-pow((v - 0.9) / 0.09, 2.0)) - uTear * 0.03 * sin(v * 14.0 + uSeed);
        float r = neck * (0.8 + 0.4 * big) * sqrt(max(0.0, 1.0 - pow(v, 9.0)));
        return vec3(d.x * r + sin(v * 3.0 + uSeed) * 0.05 * v, mix(-0.12, h, v), d.y * r);` : `
        float h = uH * (0.62 + 0.5 * big + 0.3 * (fine - 0.5));
        float r = uR * (0.95 + 0.1 * big) + uLean * h * pow(v, 1.8) * (0.75 + 0.5 * fine);
        // Never into the boat: it starts uGap to the right of him and uSide behind him.
        r = min(r, max(uGap / max(d.x, 0.001), uSide / max(-d.y, 0.001)));
        // The lip curls over as it falls back.
        return vec3(d.x * r, mix(-0.14, h * (1.0 - 0.22 * uTear * v * v), v), d.y * r);`}
      }
      void main() {
        float a = (position.x + 0.5) * 6.28318, v = position.y + 0.5;
        vec3 p = shape(a, v), da = shape(a + 0.03, v) - p, dv = shape(a, v + 0.03) - p;
        vN = cross(dv, da); vD = vec2(cos(a), sin(a)); vV = v; vH = uH;
        vec4 w = modelMatrix * vec4(p, 1.0); vP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */ `
      ${seaChunk}
      ${skyChunk}
      uniform float uTear, uSeed, uFlow, uFade;
      varying vec3 vP, vN; varying vec2 vD; varying float vV, vH;
      void main() {
        vec3 rd = normalize(vP - cameraPosition), n = normalize(vN);
        // Nothing of it shows where the lens itself is below the waterline.
        vec2 lensAt = uCam.xy + rd.xy * uGlass / -rd.z; if (lensAt.y < waterline(lensAt.x)) discard;
        if (dot(n, rd) > 0.0) n = -n;
        // Ropes of water running up the sheet, and finer ripples across it.
        vec4 rope = grain(vec3(vD * 6.5, vV * vH * 1.6 - uFlow * 1.6 + uSeed)), fine = grain(vec3(vD * 17.0, vV * vH * 7.0 - uFlow * 4.0 + uSeed));
        n = normalize(n + vec3(rope.x, 0.0, rope.y) * 0.3 + vec3(fine.x, fine.z, fine.y) * 0.16);
        float ndv = abs(dot(n, rd)), fres = 0.04 + 0.96 * pow(1.0 - ndv, 5.0), thick = 1.0 - exp(-0.13 / max(ndv, 0.2));
        // The top edge breaks into strands, and holes open below it as the sheet thins.
        float strand = grain(vec3(vD * 5.0, uSeed + 3.0)).w * 0.6 + grain(vec3(vD * 13.0, uSeed + 9.0)).w * 0.4;
        float edge = mix(1.0, 0.24 + 1.15 * smoothstep(0.34, 0.7, strand), ${jet ? '0.0' : 'mix(0.3, 1.0, uTear)'}) - vV;
        float hole = rope.w * 0.55 + fine.w * 0.45 - (${jet ? '0.1 + 0.42' : '0.52'} * uTear * smoothstep(0.1, 0.8, vV) + 0.08);
        float keep = smoothstep(0.0, fwidth(edge) * 1.5 + 0.015, edge) * smoothstep(0.0, fwidth(hole) * 1.5 + 0.03, hole);
        if (keep < 0.01) discard;
        vec3 r = reflect(rd, n); r.y = abs(r.y);
        // Low sun behind it shines through, strongest where the water is thick.
        float through = pow(max(dot(rd, uSun), 0.0), 3.0);
        // Clear water: it shows the sky behind it, bent sideways, warmer where the low sun shines through and greener near the base.
        vec3 bent = normalize(rd + vec3(n.x, 0.0, n.z) * 0.35); bent.y = 0.03 + abs(bent.y + n.y * 0.25);
        vec3 glow = vec3(1.0, 0.8, 0.54), body = mix(sky(bent) * 1.04, uWater[0], 0.12 + 0.42 * smoothstep(0.75, 0.0, vV));
        body += glow * (0.1 + 0.22 * through) * smoothstep(0.1, 0.9, vV);
        // Each rope is a small lens: a bright side towards the sun and a dark, green one away from it.
        float lens = dot(n, normalize(vec3(uSun.x, 0.5, 0.3)));
        vec3 col = mix(body, sky(r) * 1.05, clamp(fres, 0.0, 0.7));
        col = mix(col, uWater[1] * 0.75, smoothstep(0.25, -0.5, lens) * 0.5) + vec3(1.0, 0.92, 0.78) * smoothstep(0.7, 0.97, lens) * 0.55;
        float foam = smoothstep(0.12, 0.0, edge) * 0.6 + smoothstep(0.1, 0.0, hole) * 0.4 * uTear + smoothstep(0.22, 0.0, vV) * 0.9;
        foam *= smoothstep(0.35, 0.7, fine.w * 0.6 + rope.w * 0.5);
        col = mix(col, vec3(1.02, 1.03, 0.99), clamp(foam, 0.0, 0.88));
        gl_FragColor = vec4(col, keep * clamp(0.24 + thick * 0.8 + abs(lens - 0.35) * 0.4 + (rope.w - 0.5) * 0.7 + foam * 0.7, 0.12, 0.92) * uFade);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  m.frustumCulled = false; m.visible = false;
  return m;
}

export class Splash {
  constructor(scene, uPx, sea, small) {
    this.u = sea.material.uniforms; this.lite = small;
    this.crown = sheet(false, small ? 72 : 128, small ? 10 : 18); this.jet = sheet(true, 14, 18);
    // Drops and mist: small squares, stretched along the way each one is moving.
    const n = (this.n = small ? 120 : 280), g = new InstancedBufferGeometry(), q = new PlaneGeometry(2, 2);
    g.setAttribute('position', q.attributes.position); g.setIndex(q.index);
    const put = (geo, name, size, A) => { const a = new A(new Float32Array(n * size), size).setUsage(DynamicDrawUsage); geo.setAttribute(name, a); return a; };
    this.aP = put(g, 'iP', 4, InstancedBufferAttribute); this.aV = put(g, 'iV', 4, InstancedBufferAttribute); // place and size; speed and alpha, below 0 for mist
    this.drops = Array.from({ length: n }, () => ({ on: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, s: 0, age: 0 })); this.at = 0;
    this.spray = new Mesh(g, new ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { ...shared, ...skyUniforms },
      vertexShader: /* glsl */ `
        attribute vec4 iP, iV; varying vec2 vQ, vS; varying float vA;
        void main() {
          vec4 mv = viewMatrix * vec4(iP.xyz, 1.0); vec2 v = (viewMatrix * vec4(iV.xyz, 0.0)).xy;
          float speed = length(v), k = iV.w < 0.0 ? 1.0 : 1.0 + min(speed * 0.34, 2.2);
          vec2 along = speed > 0.05 ? v / speed : vec2(0.0, 1.0), off = along * position.x * k + vec2(-along.y, along.x) * position.y / sqrt(k);
          vQ = position.xy; vS = off / k; vA = iV.w; mv.xy += off * iP.w;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uSkyLow, uSkyMid, uSkyTop; varying vec2 vQ, vS; varying float vA;
        void main() {
          float r = length(vQ); if (r > 1.0) discard;
          if (vA < 0.0) gl_FragColor = vec4(mix(uSkyMid, uSkyLow, 0.5) * 1.05, -vA * (1.0 - r * r) * (1.0 - r * r));
          else {
            // A drop is a tiny lens: the bright horizon sits low in it, the darker sky on top, and the sun is one small spark.
            float rim = smoothstep(0.45, 1.0, r), spark = smoothstep(0.42, 0.1, length(vS - vec2(-0.22, 0.3)));
            vec3 c = mix(uSkyLow * 1.08, uSkyTop * 0.72, smoothstep(-0.5, 0.6, vS.y)) * (1.0 - 0.3 * rim) + spark * 0.9;
            gl_FragColor = vec4(c, vA * smoothstep(1.0, 0.8, r) * (0.42 + 0.4 * rim + 0.55 * spark));
          }
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }));
    this.spray.frustumCulled = false; this.spray.visible = false;

    // The bubbles he drags down with him, in clusters that wobble as they climb back.
    const b = (this.b = small ? 130 : 460), pg = new BufferGeometry();
    pg.setAttribute('position', this.bP = new Float32BufferAttribute(new Float32Array(b * 3), 3).setUsage(DynamicDrawUsage)); pg.setAttribute('aInfo', this.bI = new Float32BufferAttribute(new Float32Array(b * 2), 2).setUsage(DynamicDrawUsage));
    this.air = Array.from({ length: b }, () => ({ on: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, s: 0, age: 0, p: 0, c: 0, soft: 0 })); this.bAt = 0;
    this.plume = new Points(pg, new ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { uPx },
      vertexShader: /* glsl */ `
        attribute vec2 aInfo; uniform float uPx; varying float vA, vSoft;
        void main() {
          vec4 mv = viewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv;
          float px = aInfo.x * uPx / -mv.z; gl_PointSize = max(px, 1.6);
          vSoft = aInfo.y < 0.0 ? 1.0 : 0.0; vA = abs(aInfo.y) * smoothstep(0.02, -0.12, position.y);
        }`,
      fragmentShader: /* glsl */ `
        varying float vA, vSoft;
        void main() {
          vec2 q = gl_PointCoord * 2.0 - 1.0; float r = length(q);
          if (r > 1.0) discard;
          float rim = smoothstep(0.5, 0.95, r) * smoothstep(1.0, 0.92, r), spot = smoothstep(0.34, 0.0, length(q - vec2(-0.36, -0.42)));
          gl_FragColor = vSoft > 0.5 ? vec4(0.74, 0.96, 0.88, vA * (1.0 - r * r) * (1.0 - r * r)) : vec4(vec3(0.86, 1.0, 0.95), (rim * 0.7 + spot * 0.95 + 0.2) * vA);
          #include <colorspace_fragment>
        }`,
    }));
    this.plume.frustumCulled = false; this.plume.visible = false;
    scene.add(this.crown, this.jet, this.spray, this.plume);
    this.sway = { y: 0, roll: 0, pitch: 0 };
    this.big = Array.from({ length: 3 }, () => ({ age: 9, x: 0, z: 0, k: 0 })); this.tiny = Array.from({ length: 5 }, () => ({ age: 9, x: 0, z: 0, k: 0 }));
    this.rings = [...this.big, ...this.tiny];
    this.m = null; this.clear();
  }

  // Everything back to calm water, at once.
  clear() {
    this.h = this.vh = this.tear = this.rate = this.drip = this.dip = this.foam = 0; this.r = 0.34; this.lean = 0.3; this.idle = this.j = this.age = this.lap = this.rock = 9;
    this.x = this.z = this.jx = this.jz = this.fx = this.fz = 0; this.power = 1; this.mist = 0; this.owed = 0; this.low = null; this.rockK = 0;
    for (const q of [...this.drops, ...this.air]) q.on = 0;
    for (const q of this.rings) q.age = 9;
    this.crown.visible = this.jet.visible = this.spray.visible = this.plume.visible = false; this.live = false;
    Object.assign(this.sway, { y: 0, roll: 0, pitch: 0 });
    this.u.uStir.value = 0; shared.uLap.value[1] = 0;
  }
  ring(list, x, z, k) { const q = list.reduce((a, b) => (b.age > a.age ? b : a)); if (list === this.tiny && q.age < 0.9) return; Object.assign(q, { x, z, k, age: 0 }); }
  drop(x, y, z, vx, vy, vz, s, mist = 0) {
    const q = this.drops[(this.at = (this.at + 1) % this.n)]; if (q.on && q.age < 0.25) return;
    Object.assign(q, { on: mist ? 2 : 1, x, y, z, vx, vy, vz, s, age: 0 });
  }
  size() { return 0.007 + 0.03 * Math.random() ** 3; }

  // `body` is where he is: lowest and highest points, middle, helmet, and how fast he moves up. `gap` is the room before the hull.
  update(dt, t, body, { quiet, camY, visH, glass, hull, side }) {
    const { low, high, x, z, head } = body, m = clamp(-low / Math.max(0.2, high - low)), raw = this.raw ?? m;
    this.raw = m;
    // Out of sight, on a long jump through the page, or on the first frame: keep track of him, but start nothing.
    const gone = camY + visH * 0.5 < -2.9;
    if (this.m == null || gone || (quiet && !this.live) || (raw <= 0 && m >= 1)) { if (this.live) this.clear(); this.m = m; this.under = m >= 1; this.low = low; return; }
    // The splash takes at least half a second to build, however fast the page moves. If he stops, it stops being fed.
    const was = this.m; this.m = m > was && !quiet ? Math.min(m, was + dt / 0.52) : m;
    const dm = this.m - was, fed = dm > 1e-4 && !this.under && !quiet;
    this.idle = fed ? 0 : this.idle + dt; this.rate += ((fed ? dm / Math.max(dt, 0.004) : 0) - this.rate) * Math.min(1, dt * 7);
    if (!quiet && !this.under && ((was <= 0 && this.m > 0) || (fed && !this.live && this.m < 0.92))) this.begin(x, z);
    if (fed && this.m >= 1) this.close(this.x, this.z);
    // On the way up his boots can break the surface first, so it is the helmet that counts.
    if (this.m >= 1) this.under = true;
    else if (this.under && head.y > 0.02) { this.under = false; if (!quiet && m < raw && m > 0.3) this.emerge(head.x, z); }
    if (!this.live) { this.low = low; return; }
    this.age += dt; this.j += dt; this.lap += dt; this.rock += dt;

    /* the crown */
    const feed = !this.under && !quiet && this.m > 0 && this.m < 0.92 && this.idle < 0.17;
    if (m > 0 && m < 1 && this.m < 1 && this.h > 0) { const k = Math.min(1, dt * 14); this.x += (x - this.x) * k; this.z += (z - this.z) * k; }
    if (feed) {
      const want = this.power * (0.5 + 0.5 * clamp(this.rate / 1.3)) * 1.02 * smooth(-0.12, 0.6, this.m);
      this.vh = clamp((want - this.h) * 9, -2.5, 4.2); this.h += this.vh * dt;
      this.r += (0.36 + 0.2 * smooth(0, 0.55, this.m) - this.r) * Math.min(1, dt * 9); this.lean += (0.3 + 0.22 * this.m - this.lean) * Math.min(1, dt * 5);
      this.tear += (0.72 * smooth(0.25, 0.95, this.m) - this.tear) * Math.min(1, dt * 5);
    } else if (this.h > 0) {
      this.vh = Math.min(this.vh, 1.5) - G * dt; this.h = Math.max(0, this.h + this.vh * dt); this.tear = Math.min(1, this.tear + dt * 1.8); this.lean += dt * 1.1; this.r += dt * 0.3;
    }
    const c = this.crown.material.uniforms; this.crown.visible = this.h > 0.015;
    if (this.crown.visible) {
      this.crown.position.set(this.x, 0, this.z); c.uH.value = this.h; c.uR.value = this.r; c.uLean.value = this.lean; c.uTear.value = this.tear; c.uGap.value = Math.max(0.1, hull - this.x); c.uSide.value = this.z - side; c.uFlow.value += dt * (0.5 + Math.max(0, this.vh)); c.uFade.value = smooth(0, 0.16, this.h);
      // Strands let go of drops. Most fall close by, and only a few fly higher than he stands.
      this.owed += dt * (feed ? 70 + 120 * this.tear : 190 * this.tear) * smooth(0.08, 0.5, this.h) * (this.lite ? 0.45 : 1);
      for (; this.owed > 1; this.owed--) {
        const a = rand(0, TAU), cx = Math.cos(a), cz = Math.sin(a), out = Math.min(this.r + this.lean * this.h * 0.8, Math.max(c.uGap.value / Math.max(cx, 0.001), c.uSide.value / Math.max(-cz, 0.001))), far = rand(0.25, 1) * (cx > 0.2 ? 0.45 : 1), up = Math.random() < 0.05 ? rand(1.6, 2.4) : rand(0.1, 1.3);
        this.drop(this.x + cx * out, this.h * rand(0.55, 0.98), this.z + cz * out, cx * far, Math.max(0, this.vh) * 0.45 + up, cz * far, this.size());
      }
      if (!this.lite && feed) { this.mist += dt * 26; for (; this.mist > 1; this.mist--) { const a = rand(0, TAU), k = this.r * rand(0.9, 1.3); this.drop(this.x + Math.cos(a) * k, rand(0.03, 0.14), this.z + Math.sin(a) * k, Math.cos(a) * 0.35, rand(0.15, 0.5), Math.sin(a) * 0.35, rand(0.14, 0.3), 1); } }
    }

    /* the column */
    const T = 0.95, w = (this.j - 0.1) / T, u = this.jet.material.uniforms; this.jet.visible = w > 0 && w < 1 && this.jk > 0;
    if (this.jet.visible) {
      const h = this.jk * 4 * w * (1 - w); this.jet.position.set(this.jx, 0, this.jz); u.uH.value = h; u.uTear.value = smooth(0.3, 0.95, w); u.uFlow.value += dt * 1.5; u.uFade.value = smooth(0, 0.12, h);
      if (w > 0.35 && w < 0.75 && Math.random() < dt * 22) this.drop(this.jx + rand(-0.05, 0.05), h * rand(0.85, 1), this.jz, rand(-0.35, 0.35), rand(0, 1.1), rand(-0.3, 0.3), rand(0.015, 0.045));
    } else if (w >= 1 && this.jk > 0) { this.ring(this.big, this.jx, this.jz, 0.3 * this.jk); this.jk = 0; }

    // Water running off his helmet and suit as he comes out.
    if (this.drip > 0) {
      this.drip -= dt;
      for (let k = dt * (this.lite ? 80 : 210) * smooth(0, 0.7, this.drip); k > Math.random(); k--) {
        const on = Math.random() < 0.55, a = rand(0, TAU), y = on ? head.y - rand(-0.06, 0.18) : rand(Math.max(0.05, low), head.y - 0.25);
        if (y > 0.05) this.drop((on ? head.x : x) + Math.cos(a) * 0.27, y, z + 0.1 + Math.abs(Math.sin(a)) * 0.22, Math.cos(a) * 0.14, -0.5, 0.06, rand(0.009, 0.024));
      }
    }

    /* drops */
    let any = false; const P = this.aP.array, V = this.aV.array;
    this.drops.forEach((q, i) => {
      if (q.on) {
        q.age += dt; const mist = q.on === 2;
        if (mist) { q.vx *= 1 - dt * 2; q.vz *= 1 - dt * 2; q.vy -= dt * 0.5; q.s += dt * 0.35; if (q.age > 0.75) q.on = 0; } else q.vy -= G * dt;
        q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt;
        if (!mist && q.y < 0) { q.on = 0; this.foam = Math.min(1, this.foam + 0.004); if (q.s > 0.018 && Math.random() < 0.3) this.ring(this.tiny, q.x, q.z, 0.3); }
      }
      any ||= q.on > 0; const o = i * 4;
      P[o] = q.x; P[o + 1] = q.y; P[o + 2] = q.z; P[o + 3] = q.on ? q.s * (q.on === 2 ? 1 : Math.min(1, 0.35 + q.age * 9)) : 0;
      V[o] = q.vx; V[o + 1] = q.vy; V[o + 2] = q.vz; V[o + 3] = q.on === 2 ? -0.13 * Math.sin(Math.min(1, q.age / 0.75) * Math.PI) : 1;
    });
    this.spray.visible = any; if (any) this.aP.needsUpdate = this.aV.needsUpdate = true;

    this.bubbles(dt, t, body);
    this.surface(dt, glass);
  }

  begin(x, z) {
    this.live = true; this.power = rand(0.9, 1.1) * (1 - 0.6 * this.m); this.age = 0; this.x = this.fx = x; this.z = this.fz = z; this.rockK = 0.6; this.rock = 0; this.jk = 0; this.foam = 0.55;
    if (this.h < 0.05) { this.h = 0.02; this.r = 0.34; this.lean = 0.3; this.tear = 0; this.crown.material.uniforms.uSeed.value = rand(0, 90); }
    this.ring(this.big, x, z, 0.3);
  }
  close(x, z) {
    this.jx = x; this.jz = z; this.j = 0; this.jk = this.power * (0.42 + 0.4 * clamp(this.rate / 1.3)); this.jet.material.uniforms.uSeed.value = rand(0, 90);
    this.ring(this.big, x, z, 0.42); this.lap = 0; this.rock = 0; this.rockK = 1; this.foam = Math.max(this.foam, 0.85);
  }
  // Coming back out: much smaller.
  emerge(x, z) {
    if (!this.live) { this.live = true; this.crown.material.uniforms.uSeed.value = rand(0, 90); this.lap = 9; }
    this.x = this.fx = x; this.z = this.fz = z; this.age = 0; this.h = 0.05; this.vh = 1.75; this.r = 0.4; this.lean = 0.4; this.tear = 0.45; this.drip = 1.15; this.jk = 0; this.rock = 0; this.rockK = 0.35; this.foam = Math.max(this.foam, 0.4);
    this.ring(this.big, x, z, 0.22);
  }

  bubbles(dt, t, { low, high, x, z }) {
    const fell = this.low == null ? 0 : clamp(this.low - low, 0, 1.2); this.low = low;
    // He pulls air down with him while any of him is passing the surface, and for a moment after.
    if (low < 0 && high > -1.1 && fell > 0) for (let k = Math.min(this.lite ? 10 : 40, fell * (this.lite ? 75 : 290)); k > Math.random(); k--) {
      const q = this.air[(this.bAt = (this.bAt + 1) % this.b)]; if (q.on && q.age < 0.5) continue;
      const kind = Math.random(), a = rand(0, TAU), c = Math.floor(rand(0, 7));
      Object.assign(q, { on: 1, age: 0, c, p: rand(0, TAU), soft: kind < 0.16 ? 1 : 0, s: kind < 0.16 ? rand(0.22, 0.5) : kind < 0.78 ? rand(0.009, 0.026) : kind < 0.96 ? rand(0.03, 0.06) : rand(0.08, 0.12),
        x: x + Math.cos(a) * rand(0.05, 0.36), y: rand(low, Math.min(-0.03, high)), z: z + Math.sin(a) * 0.3, vx: Math.cos(a) * rand(0, 0.35), vy: -Math.min(2.6, (fell / Math.max(dt, 0.008)) * rand(0.35, 0.75)), vz: Math.sin(a) * 0.2 });
    }
    let any = false; const P = this.bP.array, I = this.bI.array;
    this.air.forEach((q, i) => {
      let A = 0;
      if (q.on) {
        q.age += dt;
        const rise = (q.soft ? 0.32 : 0.34 + q.s * 5.5) * (0.8 + 0.09 * q.c), drag = Math.min(1, dt * 2.6);
        q.vy += (rise - q.vy) * drag; q.vx *= 1 - drag * 0.6; q.vz *= 1 - drag * 0.6;
        q.x += (q.vx + Math.cos(t * 1.5 + q.c * 2.1) * 0.13 + Math.cos(t * 5 + q.p) * 0.1) * dt; q.y += q.vy * dt; q.z += q.vz * dt; if (q.soft) q.s += dt * 0.16;
        if (q.y > -0.02) { q.on = 0; this.foam = Math.min(1, this.foam + 0.006); if (q.s > 0.07) this.ring(this.tiny, q.x, q.z, 0.2); }
        // Gone well before the depth where the first heading sits.
        A = smooth(0, 0.12, q.age) * (1 - smooth(2.6, 4.2, q.age + q.p * 0.12)) * smooth(-2.7, -1.7, q.y); if (q.age > 4.2) q.on = 0;
      }
      any ||= q.on > 0;
      P[i * 3] = q.x; P[i * 3 + 1] = q.on ? q.y : 1e4; P[i * 3 + 2] = q.z; I[i * 2] = q.s; I[i * 2 + 1] = q.soft ? -A * 0.15 : A;
    });
    this.plume.visible = any; if (any) this.bP.needsUpdate = this.bI.needsUpdate = true;
  }

  // Rings, foam, the dip where he enters, the lap at the front of the view, and the boat.
  surface(dt, glass) {
    const R = this.u.uRings.value; let on = 0;
    this.rings.forEach((q, i) => {
      q.age += dt; const tiny = i >= this.big.length, life = tiny ? 0.9 : 3.2, k = q.age < life && !(this.lite && tiny) ? q.k * smooth(0, 0.12, q.age) * (1 - q.age / life) ** 1.4 : 0;
      const o = i * 4; R[o] = q.x; R[o + 1] = q.z; R[o + 2] = q.age; R[o + 3] = k; if (k > 0) on = 1;
    });
    const deep = this.m > 0 && this.m < 1 ? 0.55 * smooth(0, 0.3, this.m) : 0; this.dip += (deep - this.dip) * Math.min(1, dt * 5);
    this.u.uDip.value.set([this.x, this.z, 0.62, this.dip]);
    this.fx -= dt * 0.07; this.fz += dt * 0.05; const f = this.foam * (1 - smooth(3, 6.5, this.age));
    this.u.uFoam.value.set([this.fx, this.fz, this.age, f]); this.u.uCollar.value.set([this.x, this.z, this.r, smooth(0, 0.2, this.h)]);
    this.u.uStir.value = on || f > 0.003 || this.dip > 0.003 ? 1 : 0;
    const late = Math.max(0.6, (glass - this.z) / 2.7), l = this.lap - late;
    shared.uLap.value[0] = this.jx; shared.uLap.value[1] = 0.05 * smooth(-0.5, 0.35, l) * (1 - smooth(0.6, 2.3, l)); shared.uLap.value[2] = this.lap * 3.4;
    const a = this.rockK * Math.exp(-this.rock * 1.35) * smooth(0, 0.15, this.rock);
    this.sway.roll = 0.03 * a * Math.sin(this.rock * 4.4); this.sway.pitch = 0.022 * a * Math.sin(this.rock * 3.7 + 0.6); this.sway.y = -0.04 * a * Math.sin(this.rock * 4.1);
    if (this.age > 7 && this.rock > 5 && this.lap > 6 && this.j > 2 && !this.crown.visible && !this.spray.visible && !this.plume.visible && !on) this.clear();
  }
}
