// Everything solid in the scene, modelled in code: the diver, the sloop, and the sea life.
import {
  Group, Mesh, BufferGeometry, Float32BufferAttribute, Vector3, Color,
  PlaneGeometry, BoxGeometry, CylinderGeometry, CircleGeometry, SphereGeometry, TorusGeometry, LatheGeometry, IcosahedronGeometry, Vector2,
  MeshStandardMaterial, MeshPhysicalMaterial, MeshBasicMaterial, ShaderMaterial, CanvasTexture, SRGBColorSpace,
  AdditiveBlending, DoubleSide, RepeatWrapping,
} from '../vendor/vendor.js';
import { shared, seaChunk, wet } from './sea.js';

const TAU = Math.PI * 2;

/* ---------- helpers ---------- */

// Skins a tube through a list of cross sections. Each station sits at x, with
// h (half height, y), w (half width, z), optional centre offsets and squareness n.
export function loft(stations, seg = 18) {
  const pos = [], uv = [], idx = [];
  const row = seg + 1;
  stations.forEach((s, i) => {
    const e = 2 / (s.n || 2);
    for (let j = 0; j <= seg; j++) {
      const a = (j / seg) * TAU, c = Math.cos(a), k = Math.sin(a);
      const cc = Math.sign(c) * Math.abs(c) ** e, ss = Math.sign(k) * Math.abs(k) ** e;
      pos.push(s.x, (s.y || 0) + ss * (ss > 0 ? s.h : s.b ?? s.h), (s.z || 0) + cc * s.w);
      uv.push(i / (stations.length - 1), j / seg);
    }
  });
  for (let i = 0; i < stations.length - 1; i++) {
    for (let j = 0; j < seg; j++) {
      const a = i * row + j, b = a + row;
      idx.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  const cap = (i, flip) => {
    const s = stations[i], c = pos.length / 3;
    pos.push(s.x, s.y || 0, s.z || 0); uv.push(i ? 1 : 0, 0.5);
    for (let j = 0; j < seg; j++) {
      const a = i * row + j;
      flip ? idx.push(c, a + 1, a) : idx.push(c, a, a + 1);
    }
  };
  cap(0, true); cap(stations.length - 1, false);
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  // Close the shading seam where each ring starts and ends.
  const n = g.attributes.normal;
  for (let i = 0; i < stations.length; i++) {
    const a = i * row, b = a + seg;
    const v = new Vector3(n.getX(a) + n.getX(b), n.getY(a) + n.getY(b), n.getZ(a) + n.getZ(b)).normalize();
    n.setXYZ(a, v.x, v.y, v.z); n.setXYZ(b, v.x, v.y, v.z);
  }
  return g;
}

export function merge(geos) {
  const pos = [], nor = [], uv = [], idx = [];
  for (const g of geos) {
    const o = pos.length / 3;
    pos.push(...g.attributes.position.array); nor.push(...g.attributes.normal.array); uv.push(...g.attributes.uv.array);
    for (const i of g.index.array) idx.push(i + o);
  }
  const m = new BufferGeometry();
  m.setAttribute('position', new Float32BufferAttribute(pos, 3));
  m.setAttribute('normal', new Float32BufferAttribute(nor, 3));
  m.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  m.setIndex(idx);
  return m;
}

// A thin, slightly curved fin from an outline of [x, y] points.
function fin(points, z = 0, lie = false) {
  const pos = [], uv = [], idx = [], nor = [];
  const put = ([x, y]) => { lie ? pos.push(x, z, y) : pos.push(x, y, z); uv.push(0.5, 0.5); lie ? nor.push(0, 1, 0) : nor.push(0, 0, 1); };
  points.forEach(put);
  for (let i = 1; i < points.length - 1; i++) idx.push(0, i, i + 1);
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

// Smooth random ground, from 0 to 1. The same place always gives the same height.
const speck = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
export function bumps(x, y) {
  let s = 0, k = 0.5;
  for (let i = 0; i < 3; i++) {
    const a = Math.floor(x), b = Math.floor(y), f = x - a, q = y - b, u = f * f * (3 - 2 * f), v = q * q * (3 - 2 * q);
    const lo = speck(a, b) * (1 - u) + speck(a + 1, b) * u, hi = speck(a, b + 1) * (1 - u) + speck(a + 1, b + 1) * u;
    s += (lo + (hi - lo) * v) * k; k *= 0.5; x = x * 2.03 + 5.2; y = y * 2.03 + 1.3;
  }
  return s / 0.875;
}

function canvas(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  return c;
}

function texture(w, h, draw, color = true) {
  const t = new CanvasTexture(canvas(w, h, draw));
  if (color) t.colorSpace = SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

const std = (o, extra) => wet(new MeshStandardMaterial(o), undefined, extra);
const mesh = (g, m, p = [0, 0, 0], r = [0, 0, 0], s) => {
  const o = new Mesh(g, m);
  o.position.set(...p); o.rotation.set(...r);
  if (s) Array.isArray(s) ? o.scale.set(...s) : o.scale.setScalar(s);
  return o;
};

/* ---------- the diver ---------- */

export function makeDiver() {
  const weave = texture(256, 256, (c, w, h) => {
    c.fillStyle = '#808080'; c.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 4) for (let x = 0; x < w; x += 4) {
      const v = 128 + (((x + y) / 4) % 2 ? 22 : -22) + (Math.random() - 0.5) * 50;
      c.fillStyle = `rgb(${v},${v},${v})`; c.fillRect(x, y, 4, 4);
    }
  }, false);
  weave.wrapS = weave.wrapT = RepeatWrapping; weave.repeat.set(3, 3);

  const suit = std({ color: '#c0a06a', roughness: 0.92, bumpMap: weave, bumpScale: 0.9 });
  const rubber = std({ color: '#7d2a1f', roughness: 0.62 });
  // Copper that has seen some dives: unevenly polished, with a little green where the salt got in.
  const copper = std({ color: '#d27a45', metalness: 1, roughness: 0.3 }, {
    key: 'copper',
    surface: /* glsl */ `
      float wear = grain(vObj * 9.0).w * 0.6 + grain(vObj * 24.0 + 5.0).w * 0.4;
      float patina = smoothstep(0.55, 0.78, grain(vObj * 5.0 + 11.0).w * 0.6 + wear * 0.4) * 0.45;
      roughnessFactor = clamp(roughnessFactor + (wear - 0.5) * 0.34 + patina * 0.35, 0.16, 0.8);
      metalnessFactor *= 1.0 - patina * 0.6;
      diffuseColor.rgb = mix(diffuseColor.rgb * (0.88 + wear * 0.24), vec3(0.17, 0.4, 0.31), patina);`,
  });
  const brass = std({ color: '#e2ad4e', metalness: 1, roughness: 0.28 });
  const lead = std({ color: '#6b7073', metalness: 0.75, roughness: 0.5 });
  const leather = std({ color: '#5a2f1b', roughness: 0.75 });
  const rope = std({ color: '#d8c79c', roughness: 1 });
  const glass = std({ color: '#0c1d1f', metalness: 0.15, roughness: 0.06, emissive: new Color('#ffc27a'), emissiveIntensity: 0.05 });
  const lampLens = std({ color: '#fff3d6', roughness: 0.2, emissive: new Color('#ffdf9e'), emissiveIntensity: 0.3 });

  const root = new Group();
  const body = new Group(); root.add(body);

  // Torso. The canvas suit billows and creases, so the radius wobbles along its length.
  const torso = [];
  for (let i = 0; i <= 22; i++) {
    const t = i / 22, y = -0.13 + t * 0.7;
    const base = 0.155 + 0.095 * Math.sin(Math.min(t * 1.25, 1) * Math.PI * 0.62) - Math.max(t - 0.82, 0) * 0.55;
    const crease = 1 + 0.028 * Math.sin(t * 34) + 0.02 * Math.sin(t * 61 + 1);
    torso.push({ x: y, h: base * 1.12 * crease, w: base * 0.86 * crease, n: 2.3 });
  }
  const spine = new Group(); body.add(spine);
  spine.add(mesh(loft(torso, 26), suit, [0, 0, 0], [0, 0, Math.PI / 2]));

  // Copper breastplate, its bolted brass collar, and the neck ring.
  const plate = [
    [0.335, 0.425], [0.345, 0.44], [0.335, 0.455], [0.3, 0.475], [0.285, 0.52], [0.25, 0.575], [0.195, 0.615], [0.17, 0.64], [0.17, 0.665],
  ].map(([r, y]) => new Vector2(r, y));
  spine.add(mesh(new LatheGeometry(plate, 44), copper, [0, 0, 0], [0, 0, 0], [0.94, 1, 0.76]));
  copper.side = DoubleSide;
  spine.add(mesh(new TorusGeometry(0.322, 0.016, 10, 48), brass, [0, 0.452, 0], [Math.PI / 2, 0, 0], [0.94, 0.76, 1]));
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU + 0.26;
    spine.add(mesh(new CylinderGeometry(0.0135, 0.0165, 0.034, 6), brass, [Math.cos(a) * 0.3, 0.475, Math.sin(a) * 0.243]));
  }
  spine.add(mesh(new CylinderGeometry(0.182, 0.182, 0.04, 40), brass, [0, 0.672, 0]));

  // Helmet.
  const head = new Group(); head.position.set(0, 0.69, 0); spine.add(head);
  head.add(mesh(new CylinderGeometry(0.168, 0.176, 0.06, 40), copper, [0, 0.025, 0]));
  head.add(mesh(new SphereGeometry(0.245, 48, 36), copper, [0, 0.215, 0], [0, 0, 0], [1, 1.05, 1]));
  const port = (r, yaw, pitch, bars) => {
    const g = new Group();
    g.position.set(0, 0.215, 0); g.rotation.set(pitch, yaw, 0, 'YXZ');
    const z = Math.sqrt(0.245 ** 2 - r ** 2);
    g.add(mesh(new CylinderGeometry(r * 1.1, r * 1.22, 0.055, 32), copper, [0, 0, z + 0.004], [Math.PI / 2, 0, 0]));
    g.add(mesh(new TorusGeometry(r * 1.02, r * 0.17, 12, 36), brass, [0, 0, z + 0.034]));
    g.add(mesh(new CircleGeometry(r * 1.0, 32), glass, [0, 0, z + 0.036]));
    if (bars) for (let i = -1; i <= 1; i++) {
      g.add(mesh(new CylinderGeometry(0.0055, 0.0055, r * 2 * Math.sqrt(1 - (i * 0.52) ** 2), 6), brass, [i * r * 0.52, 0, z + 0.05]));
    }
    else for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU;
      g.add(mesh(new CylinderGeometry(0.0085, 0.0085, 0.02, 6), brass, [Math.cos(a) * r * 1.02, Math.sin(a) * r * 1.02, z + 0.05], [Math.PI / 2, 0, 0]));
    }
    head.add(g);
  };
  port(0.104, 0, 0.04, false);
  port(0.07, 1.36, 0.02, true);
  port(0.07, -1.36, 0.02, true);
  port(0.056, 0, -0.98, true);
  // Exhaust valve, air inlet elbow, crest and lamp.
  head.add(mesh(new CylinderGeometry(0.03, 0.036, 0.045, 14), brass, [-0.175, 0.1, 0.14], [0.6, -0.9, 0.7]));
  head.add(mesh(new CylinderGeometry(0.03, 0.03, 0.13, 14), brass, [0.05, 0.36, -0.24], [-0.85, 0, 0]));
  const hoseEnd = new Group(); hoseEnd.position.set(0.05, 0.41, -0.29); head.add(hoseEnd);
  const lamp = new Group(); lamp.position.set(0, 0.475, 0.08); lamp.rotation.x = 0.12; head.add(lamp);
  lamp.add(mesh(new CylinderGeometry(0.02, 0.026, 0.06, 12), brass, [0, -0.02, -0.02]));
  lamp.add(mesh(new CylinderGeometry(0.052, 0.036, 0.1, 22), brass, [0, 0.03, 0.02], [Math.PI / 2, 0, 0]));
  lamp.add(mesh(new CircleGeometry(0.046, 22), lampLens, [0, 0.03, 0.072]));

  // Lead chest weight on ropes, belt and knife.
  const slab = loft([{ x: -0.1, h: 0.075, w: 0.02, n: 6 }, { x: -0.085, h: 0.088, w: 0.028, n: 6 }, { x: 0.09, h: 0.1, w: 0.028, n: 6 }, { x: 0.105, h: 0.088, w: 0.02, n: 6 }], 24);
  spine.add(mesh(slab, lead, [0, 0.235, 0.232], [0.05, 0, Math.PI / 2]));
  spine.add(mesh(slab, lead, [0, 0.235, -0.228], [-0.05, 0, Math.PI / 2]));
  for (const s of [-1, 1]) {
    spine.add(mesh(new CylinderGeometry(0.009, 0.009, 0.2, 6), rope, [s * 0.105, 0.39, 0.235], [0.12, 0, s * 0.3]));
  }
  spine.add(mesh(new TorusGeometry(0.212, 0.02, 8, 40), leather, [0, 0.02, 0], [Math.PI / 2, 0, 0], [1.06, 0.84, 1.6]));
  spine.add(mesh(new BoxGeometry(0.06, 0.05, 0.02), brass, [0, 0.02, 0.186]));
  spine.add(mesh(new CylinderGeometry(0.017, 0.013, 0.2, 10), brass, [0.225, -0.05, 0.05], [0, 0, 0.12]));

  // Limbs hang down from their joints.
  const limb = (len, r0, r1, creases, puff = 0) => {
    const st = [];
    for (let i = 0; i <= 14; i++) {
      const t = i / 14;
      const r = (r0 + (r1 - r0) * t + puff * Math.sin(t * Math.PI)) * (1 + 0.04 * Math.sin(t * creases) + 0.02 * Math.sin(t * creases * 2.3));
      st.push({ x: t * len, h: r, w: r });
    }
    return mesh(loft(st, 18), suit, [0, 0, 0], [0, 0, -Math.PI / 2]);
  };

  const arm = (s) => {
    const sh = new Group(); sh.position.set(s * 0.25, 0.42, 0);
    sh.add(limb(0.29, 0.092, 0.078, 22, 0.012));
    const el = new Group(); el.position.y = -0.28; sh.add(el);
    sh.add(mesh(new SphereGeometry(0.094, 18, 14), suit)); el.add(mesh(new SphereGeometry(0.081, 18, 14), suit));
    el.add(limb(0.25, 0.08, 0.06, 24, 0.008));
    el.add(mesh(new CylinderGeometry(0.063, 0.06, 0.055, 20), rubber, [0, -0.255, 0]));
    const hand = new Group(); hand.position.y = -0.28; el.add(hand);
    hand.add(mesh(loft([
      { x: 0, h: 0.036, w: 0.046 }, { x: 0.05, h: 0.038, w: 0.054 }, { x: 0.1, h: 0.034, w: 0.052 }, { x: 0.145, h: 0.024, w: 0.042 }, { x: 0.165, h: 0.01, w: 0.022 },
    ], 16), rubber, [0, 0, 0], [0, 0, -Math.PI / 2]));
    hand.add(mesh(new SphereGeometry(0.022, 12, 10), rubber, [0, -0.06, 0.058], [0.5, 0, 0], [0.9, 2, 0.9]));
    spine.add(sh);
    return { sh, el, hand };
  };

  const leg = (s) => {
    const hip = new Group(); hip.position.set(s * 0.115, -0.08, 0); body.add(hip);
    hip.add(limb(0.42, 0.128, 0.104, 24, 0.012));
    const kn = new Group(); kn.position.y = -0.4; hip.add(kn);
    // Fill the joints, so a bent limb never opens up.
    hip.add(mesh(new SphereGeometry(0.134, 20, 16), suit)); kn.add(mesh(new SphereGeometry(0.111, 20, 16), suit, [0, -0.005, 0]));
    kn.add(limb(0.36, 0.106, 0.088, 26, 0.02));
    const ankle = new Group(); ankle.position.y = -0.37; kn.add(ankle);
    ankle.add(mesh(new CylinderGeometry(0.084, 0.09, 0.08, 20), leather, [0, 0, 0]));
    ankle.add(mesh(loft([
      { x: -0.105, y: -0.055, h: 0.055, w: 0.055, n: 3 }, { x: -0.07, y: -0.045, h: 0.075, w: 0.078, n: 3 }, { x: 0.05, y: -0.05, h: 0.07, w: 0.08, n: 3 },
      { x: 0.14, y: -0.065, h: 0.052, w: 0.084, n: 3 }, { x: 0.19, y: -0.07, h: 0.044, w: 0.08, n: 3 },
    ], 22), leather, [0, 0, 0], [0, -Math.PI / 2, 0]));
    ankle.add(mesh(loft([
      { x: 0.15, y: -0.062, h: 0.056, w: 0.09, n: 3 }, { x: 0.2, y: -0.066, h: 0.052, w: 0.086, n: 3 }, { x: 0.24, y: -0.075, h: 0.036, w: 0.066, n: 2.6 }, { x: 0.255, y: -0.08, h: 0.014, w: 0.03 },
    ], 22), brass, [0, 0, 0], [0, -Math.PI / 2, 0]));
    ankle.add(mesh(loft([
      { x: -0.125, y: -0.13, h: 0.022, w: 0.06, n: 5 }, { x: -0.09, y: -0.13, h: 0.026, w: 0.092, n: 5 }, { x: 0.17, y: -0.13, h: 0.026, w: 0.098, n: 5 }, { x: 0.262, y: -0.13, h: 0.022, w: 0.05, n: 4 },
    ], 22), lead, [0, 0, 0], [0, -Math.PI / 2, 0]));
    return { hip, kn, ankle };
  };

  const L = arm(1), R = arm(-1), LL = leg(1), RL = leg(-1);
  const joints = { root, body, spine, head, L, R, LL, RL };
  return { group: root, joints, hoseEnd, lamp, lampLens, glass };
}

// Poses are joint angles; the scene blends between them.
//            body     spine head  shoulders (x, z)    elbows     hips (x, z)       knees
export const POSES = {
  stand:  { bx: 0,    bz: 0,    sx: 0.04, hx: 0.05, lx: 0.1,  lz: 0.24, rx: 0.1,  rz: 0.24, le: 0.28, re: 0.28, lhx: 0,    lhz: 0.06, rhx: 0,    rhz: 0.06, lk: 0.02, rk: 0.02 },
  crouch: { bx: 0.12, bz: 0,    sx: 0.5,  hx: -0.3, lx: 0.85, lz: 0.3,  rx: 0.85, rz: 0.3,  le: 0.35, re: 0.35, lhx: -1.0, lhz: 0.12, rhx: -1.0, rhz: 0.12, lk: 1.5,  rk: 1.5 },
  leap:   { bx: -0.1, bz: 0.16, sx: -0.1, hx: -0.1, lx: -0.6, lz: 2.1,  rx: -0.5, rz: 2.3,  le: 0.35, re: 0.3,  lhx: -0.7, lhz: 0.3,  rhx: 0.35, rhz: 0.25, lk: 0.9,  rk: 0.7 },
  plunge: { bx: 0,    bz: 0.02, sx: 0.02, hx: 0.2,  lx: -0.2, lz: 2.55, rx: -0.2, rz: 2.55, le: 0.2,  re: 0.2,  lhx: -0.08, lhz: 0.05, rhx: 0.06, rhz: 0.05, lk: 0.12, rk: 0.2 },
  sink:   { bx: 0.1,  bz: 0,    sx: 0.06, hx: 0.12, lx: -0.3, lz: 0.98, rx: -0.2, rz: 0.9,  le: 0.75, re: 0.62, lhx: -0.34, lhz: 0.17, rhx: 0.1, rhz: 0.15, lk: 0.55, rk: 0.4 },
  drop:   { bx: 0.03, bz: 0,    sx: 0,    hx: 0.3,  lx: -0.1, lz: 2.0,  rx: -0.1, rz: 1.9,  le: 0.3,  re: 0.35, lhx: -0.1, lhz: 0.07, rhx: 0.05, rhz: 0.07, lk: 0.2,  rk: 0.25 },
  land:   { bx: 0.05, bz: 0,    sx: 0.1,  hx: 0.42, lx: -0.12, lz: 0.42, rx: -0.55, rz: 0.4, le: 0.5,  re: 0.9,  lhx: -0.16, lhz: 0.12, rhx: 0.08, rhz: 0.12, lk: 0.22, rk: 0.1 },
};
// Extra joints most poses leave alone: head turn, spine twist.
for (const p of Object.values(POSES)) { p.hy = 0; p.sy = 0; }
Object.assign(POSES, {
  tuck:      { ...POSES.sink, bx: 0.2, sx: 0.45, hx: 0.3, lx: -0.9, lz: 0.35, rx: -0.9, rz: 0.35, le: 1.3, re: 1.3, lhx: -1.35, lhz: 0.14, rhx: -1.2, rhz: 0.14, lk: 1.7, rk: 1.5 },
  climb:     { ...POSES.sink, sx: -0.05, hx: -0.35, lx: -2.55, lz: 0.12, rx: -2.55, rz: 0.12, le: 0.55, re: 0.55, lhx: -0.2, rhx: 0.1 },
  reachL:    { ...POSES.sink, bz: -0.1, lx: -0.55, lz: 1.75, le: 0.12, sy: 0.22, hy: 0.45, hx: -0.08 },
  reachR:    { ...POSES.sink, bz: 0.1, rx: -0.55, rz: 1.75, re: 0.12, sy: -0.22, hy: -0.45, hx: -0.08 },
  conduct:   { ...POSES.sink, lx: -0.9, lz: 1.35, le: 0.5, rx: -1.25, rz: 0.55, re: 0.9, hx: 0, sy: 0.1 },
});

export function applyPose(j, p) {
  j.body.rotation.x = p.bx; j.body.rotation.z = p.bz;
  j.spine.rotation.x = p.sx; j.spine.rotation.y = p.sy; j.head.rotation.set(p.hx, p.hy, 0, 'YXZ');
  j.L.sh.rotation.set(p.lx, 0, p.lz); j.R.sh.rotation.set(p.rx, 0, -p.rz);
  j.L.el.rotation.x = -p.le; j.R.el.rotation.x = -p.re;
  j.LL.hip.rotation.set(p.lhx, 0, p.lhz); j.RL.hip.rotation.set(p.rhx, 0, -p.rhz);
  j.LL.kn.rotation.x = p.lk; j.RL.kn.rotation.x = p.rk;
}

/* ---------- the sloop ---------- */

export function makeBoat() {
  const g = new Group();
  const hullTex = texture(8, 512, (c, w, h) => {
    const y = (m) => h - ((m + 0.75) / 1.85) * h; // metres above the waterline to pixels
    c.fillStyle = '#f3efe4'; c.fillRect(0, 0, w, h);
    c.fillStyle = '#14313a'; c.fillRect(0, y(0.74), w, y(0.66) - y(0.74));
    c.fillStyle = '#14313a'; c.fillRect(0, y(0.2), w, y(0.13) - y(0.2));
    c.fillStyle = '#c93325'; c.fillRect(0, y(0.1), w, h);
  });
  const hullMat = std({ map: hullTex, roughness: 0.35, side: DoubleSide });
  const teak = std({ color: '#b98551', roughness: 0.75 });
  const white = std({ color: '#f1eee6', roughness: 0.5 });
  const alloy = std({ color: '#cfd4d6', metalness: 0.85, roughness: 0.35 });
  const wire = std({ color: '#8d979a', metalness: 0.6, roughness: 0.5 });
  const dark = std({ color: '#13272c', roughness: 0.25 });
  const red = std({ color: '#c93325', roughness: 0.6 });

  // Hull stations: [x, half beam, sheer height, canoe-body depth].
  const S = [
    [-3.2, 0.6, 0.74, 0.02], [-2.9, 0.72, 0.73, -0.08], [-2.2, 0.9, 0.72, -0.24], [-1.2, 1.03, 0.72, -0.36], [-0.2, 1.06, 0.74, -0.4],
    [0.8, 0.98, 0.78, -0.37], [1.7, 0.78, 0.84, -0.27], [2.4, 0.52, 0.9, -0.13], [2.9, 0.26, 0.955, 0.06], [3.22, 0.03, 1.0, 0.36],
  ];
  const seg = 22, pos = [], uv = [], idx = [];
  S.forEach(([x, b, top, bot]) => {
    for (let j = 0; j <= seg; j++) {
      const a = (j / seg) * Math.PI;
      const z = Math.sign(Math.cos(a)) * Math.abs(Math.cos(a)) ** 0.72 * b, y = top - Math.sin(a) ** 0.82 * (top - bot);
      pos.push(x, y, z); uv.push(0.5, (y + 0.75) / 1.85);
    }
  });
  for (let i = 0; i < S.length - 1; i++) for (let j = 0; j < seg; j++) {
    const a = i * (seg + 1) + j, b = a + seg + 1;
    idx.push(a, a + 1, b, b, a + 1, b + 1);
  }
  // Transom.
  const c0 = pos.length / 3; pos.push(-3.2, 0.5, 0); uv.push(0.5, 1.25 / 1.85);
  for (let j = 0; j < seg; j++) idx.push(c0, j + 1, j);
  idx.push(c0, 0, seg);
  const hull = new BufferGeometry();
  hull.setAttribute('position', new Float32BufferAttribute(pos, 3));
  hull.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  hull.setIndex(idx); hull.computeVertexNormals();
  g.add(new Mesh(hull, hullMat));

  // Deck and toe rail.
  const dp = [], di = [], du = [];
  S.forEach(([x, b, top], i) => {
    dp.push(x, top - 0.05, b * 0.985, x, top - 0.02, 0, x, top - 0.05, -b * 0.985); du.push(x, 0, x, 0.5, x, 1);
    if (i) { const a = (i - 1) * 3, q = i * 3; di.push(a, q, a + 1, q, q + 1, a + 1, a + 1, q + 1, a + 2, q + 1, q + 2, a + 2); }
  });
  const deckTex = texture(16, 128, (c, w, h) => {
    c.fillStyle = '#c08e59'; c.fillRect(0, 0, w, h);
    c.fillStyle = '#5c3d23'; for (let y = 0; y < h; y += 8) c.fillRect(0, y, w, 1);
  });
  const deck = new BufferGeometry();
  deck.setAttribute('position', new Float32BufferAttribute(dp, 3));
  deck.setAttribute('uv', new Float32BufferAttribute(du, 2));
  deck.setIndex(di); deck.computeVertexNormals();
  g.add(new Mesh(deck, std({ map: deckTex, roughness: 0.8, side: DoubleSide })));

  // Cabin, portlights, cockpit.
  g.add(mesh(loft([
    { x: -0.75, y: 0.86, h: 0.18, w: 0.5, n: 5 }, { x: -0.6, y: 0.88, h: 0.22, w: 0.54, n: 5 }, { x: 0.7, y: 0.9, h: 0.17, w: 0.47, n: 5 }, { x: 1.45, y: 0.9, h: 0.09, w: 0.3, n: 4 }, { x: 1.62, y: 0.88, h: 0.02, w: 0.2, n: 4 },
  ], 28), white));
  for (const x of [-0.35, 0.1, 0.55]) g.add(mesh(new BoxGeometry(0.24, 0.09, 1.075 - (x + 0.35) * 0.07), dark, [x, 0.95, 0]));
  g.add(mesh(new BoxGeometry(1.35, 0.05, 0.86), dark, [-1.62, 0.7, 0]));
  g.add(mesh(new BoxGeometry(1.45, 0.12, 0.07), teak, [-1.62, 0.76, 0.46]));
  g.add(mesh(new BoxGeometry(1.45, 0.12, 0.07), teak, [-1.62, 0.76, -0.46]));
  g.add(mesh(new CylinderGeometry(0.018, 0.024, 0.95, 8), teak, [-2.35, 0.95, 0.08], [0, 0.15, 1.28]));

  // Fin keel and rudder.
  const foil = (st) => loft(st, 14), keel = new Group();
  g.add(keel);
  keel.add(mesh(foil([{ x: 0, h: 0.62, w: 0.075 }, { x: 0.75, h: 0.46, w: 0.055 }, { x: 0.95, h: 0.44, w: 0.09 }, { x: 1.05, h: 0.36, w: 0.05 }]), red, [-0.1, -0.3, 0], [0, 0, -Math.PI / 2 - 0.12]));
  keel.add(mesh(foil([{ x: 0, h: 0.2, w: 0.03 }, { x: 0.85, h: 0.14, w: 0.022 }]), red, [-2.78, 0.02, 0], [0, 0, -Math.PI / 2 - 0.08]));

  // Rig.
  const spar = (a, b, r, m = alloy) => {
    const v = new Vector3().subVectors(b, a), o = mesh(new CylinderGeometry(r, r, v.length(), 8), m);
    o.position.copy(a).addScaledVector(v, 0.5); o.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), v.normalize());
    o.userData.thin = m === wire; // too fine for a clean shadow
    g.add(o); return o;
  };
  const V = (x, y, z = 0) => new Vector3(x, y, z);
  const top = 7.0, mx = 0.72;
  spar(V(mx, 0.7), V(mx - 0.05, top), 0.045);
  spar(V(mx - 0.02, 1.62), V(-2.15, 1.55), 0.036);
  spar(V(3.12, 0.97), V(mx, 6.2), 0.008, wire);
  spar(V(-3.15, 0.75), V(mx - 0.05, top), 0.007, wire);
  for (const s of [-1, 1]) {
    spar(V(mx, 4.05), V(mx, 4.1, s * 0.62), 0.016);
    spar(V(mx, 0.75, s * 0.96), V(mx, 4.1, s * 0.62), 0.007, wire);
    spar(V(mx, 4.1, s * 0.62), V(mx, 6.6), 0.007, wire);
    for (const x of [-2.7, 1.6, 2.35]) {
      const b = x < 0 ? 0.74 : x < 2 ? 0.78 : 0.5;
      spar(V(x, 0.74, s * b), V(x, 1.22, s * b), 0.011);
    }
  }

  // Sails: a grid between three corners, with a belly blown to leeward.
  const sail = (tack, head, clew, belly, roach, draw) => {
    const n = 22, p = [], u = [], ii = [];
    for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) {
      const t = i / n, s = j / n;
      const l = tack.clone().lerp(head, t), r = clew.clone().lerp(head, t);
      r.x -= Math.sin(t * Math.PI) * roach;
      const q = l.lerp(r, s);
      q.z += Math.sin(Math.PI * s ** 0.72) * belly * (1 - t * 0.72) * (0.35 + 0.65 * Math.min(1, t * 6 + 0.25));
      p.push(q.x, q.y, q.z); u.push(s, t);
      if (i < n && j < n) { const a = i * (n + 1) + j, b = a + n + 1; ii.push(a, b, a + 1, b, b + 1, a + 1); }
    }
    const geo = new BufferGeometry();
    geo.setAttribute('position', new Float32BufferAttribute(p, 3));
    geo.setAttribute('uv', new Float32BufferAttribute(u, 2));
    geo.setIndex(ii); geo.computeVertexNormals();
    const m = std({ map: texture(1024, 1024, draw), roughness: 0.85, side: DoubleSide, emissive: new Color('#fff1dc'), emissiveIntensity: 0.06 }, {
      // Sunlight coming through the cloth from behind.
      key: 'sail', pars: 'uniform vec3 uSunDir; uniform float uGlow;',
      normal: 'totalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, 0.8, 0.54) * uGlow * max(-dot(normal, (viewMatrix * vec4(uSunDir, 0.0)).xyz), 0.0);',
    });
    g.add(new Mesh(geo, m));
  };
  const cloth = (c, w, h) => {
    c.fillStyle = '#f7f2e6'; c.fillRect(0, 0, w, h);
    c.strokeStyle = 'rgba(60,70,70,.22)'; c.lineWidth = 2.5;
    for (let i = 1; i < 9; i++) { c.beginPath(); c.moveTo(0, (h * i) / 9); c.quadraticCurveTo(w / 2, (h * i) / 9 + 24, w, (h * i) / 9); c.stroke(); }
  };
  sail(V(mx - 0.06, 1.7), V(mx - 0.08, 6.85), V(-2.1, 1.66), 0.42, 0.32, (c, w, h) => {
    cloth(c, w, h);
    // Class year as the sail number.
    c.fillStyle = '#c93325'; c.font = '900 150px "Archivo", sans-serif'; c.textAlign = 'center';
    c.save(); c.translate(w * 0.46, h * 0.53); c.scale(-1, 0.62); c.fillText('28', 0, 0); c.restore();
  });
  sail(V(3.02, 1.12), V(0.92, 6.0), V(-0.15, 1.35), 0.5, -0.1, cloth);

  // Diver-down flag on the backstay: red with a white diagonal.
  const flagTex = texture(256, 180, (c, w, h) => {
    c.fillStyle = '#d5301f'; c.fillRect(0, 0, w, h);
    c.strokeStyle = '#fff'; c.lineWidth = 42; c.beginPath(); c.moveTo(-20, -14); c.lineTo(w + 20, h + 14); c.stroke();
  });
  const flagMat = new ShaderMaterial({
    side: DoubleSide,
    uniforms: { ...shared, map: { value: flagTex } },
    vertexShader: /* glsl */ `
      uniform float uTime; varying vec2 vUv; varying float vS;
      void main() {
        vUv = uv; vec3 p = position; float k = 0.5 - position.x / 0.9;
        float w = sin(k * 7.0 - uTime * 5.0) * 0.07 * k; p.z += w; p.y += cos(k * 5.0 - uTime * 4.0) * 0.03 * k;
        vS = cos(k * 7.0 - uTime * 5.0) * k;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D map; varying vec2 vUv; varying float vS;
      void main() {
        gl_FragColor = vec4(texture(map, vec2(1.0 - vUv.x, vUv.y)).rgb * (0.86 + 0.18 * vS), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const flag = mesh(new PlaneGeometry(0.9, 0.62, 20, 6), flagMat, [-2.3, 2.9, 0]); flag.userData.thin = true;
  g.add(flag);

  const hosePort = new Group(); hosePort.position.set(-2.6, 0.95, 0.4); g.add(hosePort);
  return { group: g, hosePort, keel };
}

/* ---------- fish and larger animals ---------- */

function fishGeometry({ depth, width, tail = 0.17, len = 1 }) {
  const st = [];
  const N = 16;
  for (let i = 0; i <= N; i++) {
    const t = i / N; // 0 nose, 1 tail root
    const prof = Math.sin(Math.min(t * 1.55 + 0.05, 1.72) * 0.92) ** 0.8 * (1 - 0.86 * Math.max(0, (t - 0.42) / 0.58) ** 1.35);
    st.push({ x: (0.5 - t * 0.86) * len, h: depth * prof, b: depth * prof * 1.06, w: width * prof ** 1.1 });
  }
  const r = -0.36 * len, d = depth;
  const parts = [loft(st, 12),
    fin([[r + 0.02, 0], [r - 0.05, 0.05], [r - 0.15, tail], [r - 0.105, 0.03], [r - 0.095, 0], [r - 0.105, -0.03], [r - 0.15, -tail], [r - 0.05, -0.05]]),
    fin([[0.12, d * 0.92], [0.05, d * 1.62], [-0.1, d * 1.12], [-0.12, d * 0.74]]),
    fin([[-0.14, d * 0.66], [-0.17, d * 1.2], [-0.27, d * 0.42]]),
    fin([[-0.1, -d * 0.8], [-0.17, -d * 1.4], [-0.27, -d * 0.42]]),
    fin([[0.1, -d * 0.9], [0.03, -d * 1.5], [0.0, -d * 0.95]]),
  ];
  return merge(parts);
}

export const FISH = {
  menhaden: () => fishGeometry({ depth: 0.13, width: 0.055, tail: 0.15 }),
  bass: () => fishGeometry({ depth: 0.135, width: 0.075, tail: 0.145 }),
};

// One shader for every fish. Per fish: position, heading, size, phase, tint.
export function fishMaterial({ stripes = 0, glow = 0, vertical = 0, back = '#3c5a57', side = '#b9cdc4', belly = '#eef4ee', density = 0.09 } = {}) {
  return new ShaderMaterial({
    side: DoubleSide,
    uniforms: {
      ...shared,
      uBack: { value: new Color(back) }, uSide: { value: new Color(side) }, uBelly: { value: new Color(belly) },
      uStripes: { value: stripes }, uGlow: { value: glow }, uVertical: { value: vertical }, uLight: { value: 1 }, uDensity: { value: density },
    },
    vertexShader: /* glsl */ `
      attribute vec3 iPos; attribute vec3 iRot; attribute vec2 iInfo; // iRot: yaw, pitch, roll; iInfo: size, phase
      uniform float uTime, uVertical;
      varying vec3 vN, vW, vL; varying vec2 vUv2;
      void main() {
        vec3 p = position, n = normal; vL = position; vUv2 = uv;
        float tail = smoothstep(0.42, -0.52, p.x);
        float w = sin(p.x * 5.5 + uTime * mix(9.0, 1.3, uVertical) + iInfo.y) * (0.018 + 0.1 * tail * tail);
        if (uVertical > 0.5) p.y += w * 0.8; else p.z += w;
        p *= iInfo.x;
        float cy = cos(iRot.x), sy = sin(iRot.x), cp = cos(iRot.y), sp = sin(iRot.y);
        mat3 yaw = mat3(cy, 0.0, -sy, 0.0, 1.0, 0.0, sy, 0.0, cy);
        mat3 pit = mat3(cp, sp, 0.0, -sp, cp, 0.0, 0.0, 0.0, 1.0);
        mat3 m = yaw * pit;
        vN = normalize(m * n); vec4 wp = modelMatrix * vec4(m * p + iPos, 1.0); vW = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }`,
    fragmentShader: /* glsl */ `
      ${seaChunk}
      uniform vec3 uBack, uSide, uBelly; uniform float uStripes, uGlow, uLight, uDensity;
      varying vec3 vN, vW, vL; varying vec2 vUv2;
      void main() {
        vec3 v = normalize(uCam - vW), n = normalize(vN); if (dot(n, v) < 0.0) n = -n;
        float up = clamp(vL.y * 7.0, -1.0, 1.0);
        vec3 c = mix(uSide, uBack, smoothstep(0.1, 0.75, up)); c = mix(c, uBelly, smoothstep(-0.05, -0.7, up));
        if (uStripes > 0.5) {
          float s = smoothstep(0.35, 0.7, sin(vL.y * 150.0)) * smoothstep(-0.55, -0.1, up) * smoothstep(0.42, 0.3, abs(vL.x - 0.02));
          c = mix(c, uBack * 0.45, s * 0.8);
        }
        // Eye, only where the body is thickest near the nose.
        float eye = smoothstep(0.024, 0.017, length(vL.xy - vec2(0.375, 0.022)));
        c = mix(c, vec3(0.01), eye);
        float top = 0.5 + 0.5 * n.y;
        float spec = pow(max(dot(n, normalize(v + vec3(0.1, 1.0, 0.25))), 0.0), 26.0);
        vec3 col = c * (0.22 + 0.72 * top) * uLight + vec3(0.8, 1.0, 0.92) * spec * 0.7 * uLight;
        float ld = length(vW - uLampPos);
        col += c * vec3(1.0, 0.78, 0.5) * uLamp * 1.5 * exp(-ld * 0.6);
        col *= 1.0 + caustics(vW, n);
        col = submerge(col, vW, uDensity);
        if (uGlow > 0.0) {
          float dots = smoothstep(0.35, 0.9, sin(vL.x * 62.0)) * smoothstep(0.022, 0.006, abs(vL.y + 0.042)) * smoothstep(0.4, 0.3, abs(vL.x));
          col += vec3(0.45, 1.0, 0.86) * dots * uGlow * exp(-max(length(vW - uCam) - 11.0, 0.0) * 0.07);
        }
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

// A right whale: broad back, no dorsal fin, wide flukes.
export function whaleGeometry() {
  const st = [
    [0.5, -0.03, 0.012, 0.02, 0.014], [0.47, -0.02, 0.04, 0.05, 0.036], [0.4, -0.005, 0.062, 0.085, 0.06], [0.28, 0, 0.082, 0.112, 0.092], [0.14, 0, 0.096, 0.118, 0.11],
    [0, 0, 0.096, 0.104, 0.108], [-0.14, 0.004, 0.08, 0.078, 0.086], [-0.27, 0.008, 0.052, 0.05, 0.054], [-0.38, 0.012, 0.028, 0.028, 0.026], [-0.46, 0.014, 0.014, 0.014, 0.014],
  ].map(([x, y, h, b, w]) => ({ x, y, h, b, w }));
  const fluke = (s) => fin([[-0.43, 0], [-0.47, s * 0.07], [-0.535, s * 0.17], [-0.545, s * 0.165], [-0.52, s * 0.08], [-0.505, 0]], 0.014, true);
  const flip = (s) => { const f = fin([[0.24, s * 0.08], [0.2, s * 0.15], [0.12, s * 0.21], [0.1, s * 0.2], [0.13, s * 0.09]], -0.06, true); return f; };
  return merge([loft(st, 20), fluke(1), fluke(-1), flip(1), flip(-1)]);
}

export function makeTurtle() {
  const g = new Group();
  const shellTex = texture(256, 256, (c, w, h) => {
    c.fillStyle = '#5b4a2c'; c.fillRect(0, 0, w, h); c.strokeStyle = '#2d2616'; c.lineWidth = 7;
    for (let x = 0; x < 7; x++) for (let y = 0; y < 8; y++) { c.strokeRect(x * 40 + (y % 2) * 20 - 20, y * 32, 40, 32); }
  });
  const shell = std({ map: shellTex, roughness: 0.55 }), skin = std({ color: '#7f8a5b', roughness: 0.75, side: DoubleSide }), under = std({ color: '#d9cb93', roughness: 0.8 });
  g.add(mesh(loft([
    { x: -0.52, h: 0.03, b: 0.02, w: 0.05 }, { x: -0.42, h: 0.12, b: 0.06, w: 0.2 }, { x: -0.15, h: 0.21, b: 0.09, w: 0.36 }, { x: 0.15, h: 0.21, b: 0.09, w: 0.38 }, { x: 0.38, h: 0.13, b: 0.07, w: 0.28 }, { x: 0.46, h: 0.05, b: 0.04, w: 0.14 },
  ], 26), shell));
  g.add(mesh(new SphereGeometry(0.3, 20, 12), under, [0, -0.05, 0], [0, 0, 0], [1.35, 0.25, 1.05]));
  g.add(mesh(loft([{ x: 0.4, h: 0.06, w: 0.07 }, { x: 0.52, y: 0.01, h: 0.07, w: 0.075 }, { x: 0.64, y: 0.02, h: 0.085, w: 0.08 }, { x: 0.73, y: 0.01, h: 0.06, w: 0.055 }, { x: 0.77, y: 0, h: 0.02, w: 0.025 }], 16), skin));
  const flips = [];
  const paddle = (x, z, s, len, wide, back) => {
    const o = new Group(); o.position.set(x, -0.02, z);
    o.add(mesh(loft([{ x: 0, h: 0.03, w: wide * 0.55 }, { x: len * 0.35, z: -0.03 - back * 0.06, h: 0.028, w: wide }, { x: len * 0.75, z: -0.1 - back * 0.1, h: 0.016, w: wide * 0.6 }, { x: len, z: -0.17 - back * 0.12, h: 0.004, w: wide * 0.12 }], 12), skin, [0, 0, 0], [0, -s * Math.PI / 2, 0], [1, 1, s]));
    g.add(o); flips.push({ o, s, back }); return o;
  };
  paddle(0.27, 0.27, 1, 0.62, 0.11, 0.4); paddle(0.27, -0.27, -1, 0.62, 0.11, 0.4);
  paddle(-0.36, 0.18, 1, 0.28, 0.08, 1); paddle(-0.36, -0.18, -1, 0.28, 0.08, 1);
  g.userData.animate = (t) => {
    flips.forEach(({ o, s, back }) => {
      const k = Math.sin(t * 1.5 + back * 1.4);
      o.rotation.x = -s * (0.12 + k * (back > 0.5 ? 0.18 : 0.52));
      o.rotation.y = s * Math.cos(t * 1.5) * 0.18;
    });
  };
  return g;
}

export function makeJelly(hue) {
  const g = new Group();
  const uniforms = { ...shared, uHue: { value: new Color(hue) }, uPhase: { value: Math.random() * TAU } };
  const pulse = /* glsl */ `float beat(float k) { return sin(uTime * 1.7 + uPhase - k * 1.2); }`;
  const bell = [];
  for (let i = 0; i <= 18; i++) { const a = (i / 18) * 1.72; bell.push(new Vector2(Math.sin(a) * 0.5 * (1 - 0.06 * Math.max(0, a - 1.4)), Math.cos(a) * 0.42)); }
  const bellMat = new ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide,
    vertexShader: /* glsl */ `
      uniform float uTime, uPhase; varying vec3 vN, vW; varying float vH, vA; ${pulse}
      void main() {
        vec3 p = position; float low = smoothstep(0.42, -0.1, p.y); float b = beat(low);
        p.xz *= 1.0 + b * 0.13 * low; p.y += b * 0.05 * (1.0 - low);
        vH = low; vA = atan(p.z, p.x); vN = normalize(normalMatrix * normal);
        vec4 w = modelMatrix * vec4(p, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */ `
      ${seaChunk} uniform vec3 uHue; varying vec3 vN, vW; varying float vH, vA;
      void main() {
        float rim = pow(1.0 - abs(normalize(vN).z), 1.7);
        float ribs = 0.6 + 0.4 * pow(abs(sin(vA * 8.0)), 6.0);
        float organ = smoothstep(0.42, 0.1, vH) * (0.5 + 0.5 * cos(vA * 4.0)) * 0.55;
        float edge = smoothstep(0.86, 1.0, vH);
        float a = (0.07 + rim * 0.62 + organ + edge * 0.5) * ribs;
        a *= exp(-max(length(vW - uCam) - 11.0, 0.0) * 0.075);
        gl_FragColor = vec4(uHue * a, a);
        #include <colorspace_fragment>
      }`,
  });
  g.add(new Mesh(new LatheGeometry(bell, 40), bellMat));

  const pos = [], k = [], sd = [], idx = [];
  const strands = 14, rows = 22;
  for (let s = 0; s < strands; s++) {
    const inner = s < 4, a = (s / (inner ? 4 : strands - 4)) * TAU, r = inner ? 0.09 : 0.42, len = inner ? 1.0 : 1.5 + (s % 3) * 0.35, wide = inner ? 0.05 : 0.008;
    for (let i = 0; i <= rows; i++) for (const e of [-1, 1]) {
      const t = i / rows;
      pos.push(Math.cos(a) * r - Math.sin(a) * wide * e * (1 - t * 0.7), -t * len, Math.sin(a) * r + Math.cos(a) * wide * e * (1 - t * 0.7));
      k.push(t); sd.push(s * 1.7);
    }
    const o = s * (rows + 1) * 2;
    for (let i = 0; i < rows; i++) { const q = o + i * 2; idx.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); }
  }
  const tg = new BufferGeometry();
  tg.setAttribute('position', new Float32BufferAttribute(pos, 3));
  tg.setAttribute('aK', new Float32BufferAttribute(k, 1));
  tg.setAttribute('aS', new Float32BufferAttribute(sd, 1));
  tg.setIndex(idx);
  g.add(new Mesh(tg, new ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide,
    vertexShader: /* glsl */ `
      attribute float aK, aS; uniform float uTime, uPhase; varying float vK; varying vec3 vW; ${pulse}
      void main() {
        vec3 p = position; float b = beat(1.0);
        p.xz *= 1.0 + b * 0.13 * (1.0 - aK);
        p.x += sin(aK * 5.0 - uTime * 1.3 + aS) * 0.16 * aK; p.z += cos(aK * 4.0 - uTime * 1.1 + aS) * 0.14 * aK;
        vK = aK; vec4 w = modelMatrix * vec4(p, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */ `
      ${seaChunk} uniform vec3 uHue; varying float vK; varying vec3 vW;
      void main() { float a = (1.0 - vK) * 0.42 * exp(-max(length(vW - uCam) - 11.0, 0.0) * 0.075); gl_FragColor = vec4(uHue * a, a);
        #include <colorspace_fragment>
      }`,
  })));
  return g;
}

/* ---------- the seabed ---------- */

export function makeSeabed(floorY) {
  const g = new Group();
  const geo = new PlaneGeometry(70, 34, 220, 110); geo.rotateX(-Math.PI / 2);
  const p = geo.attributes.position;
  const bump = (x, z) => Math.sin(x * 0.35 + 1.2) * 0.22 + Math.sin(z * 0.5 + x * 0.12) * 0.18 + Math.sin(x * 0.9 + z * 0.7) * 0.06;
  const ripple = (x, z) => Math.sin(z * 7.5 + Math.sin(x * 0.8) * 1.6 + x * 0.6) * 0.022;
  // Level sand where the diver lands, rolling further out.
  const H = (x, z) => bump(x, z) * Math.min(1, Math.max(0, (Math.hypot(x * 0.6, z) - 2.4) / 6)) * Math.min(1, Math.max(0, (1.5 - z) / 5)) + ripple(x, z) + Math.max(0, -z - 5) * 0.05;
  for (let i = 0; i < p.count; i++) p.setY(i, H(p.getX(i), p.getZ(i) - 11));
  geo.computeVertexNormals();
  // Soft dark spots where things meet the sand: x, z, radius and strength for each.
  const spots = new Float32Array(18 * 4).fill(1e-3), spot = (i, x, z, r, k) => spots.set([x, z, r, k], i * 4);
  const sand = mesh(geo, std({ color: '#d9c3a0', roughness: 1 }, {
    key: 'sand', uniforms: { uSpots: { value: spots } },
    pars: 'uniform vec4 uSpots[18];',
    surface: /* glsl */ `
      vec2 sp = vWorldP.xz;
      float px = max(length(dFdx(sp)), length(dFdy(sp)));
      vec4 drift = grain(vec3(sp * 0.7, 1.0)), fine = vec4(0.0, 0.0, 0.0, 0.5), speck = fine;
      // Two ripples for each one in the mesh, with sharper crests and a bit of wander.
      float wave = 2.0 * (sp.y * 7.5 + sin(sp.x * 0.8) * 1.6 + sp.x * 0.6) + drift.w * 5.0;
      float crest = exp(sin(wave) - 1.0), calm = (1.0 - smoothstep(0.1, 0.3, px)) * (0.35 + 0.9 * drift.w);
      float near = 1.0 - smoothstep(0.02, 0.05, px);
      if (near > 0.0) { fine = grain(vec3(sp * 16.0, 2.0)); speck = grain(vec3(sp * 48.0, 3.0)); }
      vec2 slope = (2.0 * vec2(cos(sp.x * 0.8) * 1.28 + 0.6, 7.5) + drift.xy * 3.5) * cos(wave) * crest * 0.045 * calm
        + (fine.xy * 0.1 + speck.xy * 0.12) * near;
      diffuseColor.rgb *= 0.9 + 0.2 * drift.w + (crest - 0.45) * 0.3 * calm + ((speck.w - 0.5) * 0.24 + (fine.w - 0.5) * 0.05) * near;
      roughnessFactor *= 0.82 + 0.18 * fine.w;
      float press = 1.0;
      for (int i = 0; i < 18; i++) press *= 1.0 - uSpots[i].w * (1.0 - smoothstep(0.4, 1.9, length(sp - uSpots[i].xy) / uSpots[i].z));
      diffuseColor.rgb *= press;`,
    normal: 'normal = normalize(normal - (viewMatrix * vec4(slope.x, 0.0, slope.y, 0.0)).xyz);',
  }), [0, floorY, -11]);
  g.add(sand);

  const rockGeo = (seed) => {
    const r = new IcosahedronGeometry(1, 8), q = r.attributes.position, m = r.attributes.normal;
    const v = new Vector3(), a = new Vector3(), b = new Vector3(), up = new Vector3(0, 1, 0), side = new Vector3(1, 0, 0);
    const lump = (o) => {
      const { x, y, z } = o.normalize();
      const n = 0.82 + 0.2 * Math.sin(x * 3.1 + seed) * Math.cos(y * 2.7 + seed * 2) + 0.1 * Math.sin(z * 6.3 + x * 4.1 + seed) + 0.035 * Math.sin(y * 17 + x * 13 + seed);
      return o.set(x * n, y * n * 0.74, z * n);
    };
    for (let i = 0; i < q.count; i++) {
      v.fromBufferAttribute(q, i).normalize();
      // Neighbouring faces share no points, so the smooth normal comes from the shape itself: two small steps along it.
      a.crossVectors(v, Math.abs(v.y) < 0.9 ? up : side).normalize(); b.crossVectors(v, a);
      a.multiplyScalar(0.02).add(v); b.multiplyScalar(0.02).add(v);
      lump(a); lump(b); lump(v); a.sub(v).cross(b.sub(v)).normalize();
      if (a.dot(v) < 0) a.negate();
      q.setXYZ(i, v.x, v.y, v.z); m.setXYZ(i, a.x, a.y, a.z);
    }
    return r;
  };
  const rock = std({ color: '#6f6a66', roughness: 0.95 }, {
    key: 'rock',
    pars: 'uniform mat3 normalMatrix;',
    surface: /* glsl */ `
      float fade = 1.0 - smoothstep(0.02, 0.06, max(length(dFdx(vObj)), length(dFdy(vObj))));
      vec4 big = grain(vObj * 2.1), mid = grain(vObj * 5.7 + 3.0), small = vec4(0.0, 0.0, 0.0, 0.5);
      if (fade > 0.0) small = grain(vObj * 19.0 + 7.0);
      diffuseColor.rgb *= 0.62 + big.w * 0.34 + mid.w * 0.3 + (small.w - 0.5) * 0.3 * fade;
      diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.82, 1.06, 0.88), smoothstep(0.5, 0.75, big.w));
      // Darker towards the sand it sits in.
      diffuseColor.rgb *= mix(0.5, 1.0, smoothstep(0.0, 0.55, vWorldP.y - uFloorY));
      roughnessFactor *= 0.84 + 0.16 * mid.w;`,
    normal: /* glsl */ `
      vec3 dent = normalMatrix * (big.xyz * 0.16 + mid.xyz * 0.24 + small.xyz * 0.2 * fade) / length(normalMatrix[0]);
      normal = normalize(normal - dent + normal * dot(normal, dent));`,
  });
  const rocks = [[-6.6, -4.5, 1.7, 1], [-5.0, -3.4, 0.8, 2], [6.8, -5.5, 2.3, 3], [5.0, -3.8, 0.9, 4], [8.6, -3, 1.2, 5], [-9.5, -7, 2.8, 6], [2.6, -9, 1.6, 7], [-2.4, -8, 0.9, 8], [3.9, -2.6, 0.34, 9], [-3.7, -2.2, 0.28, 10]];
  rocks.forEach(([x, z, s, sd], i) => {
    g.add(mesh(rockGeo(sd), rock, [x, floorY + H(x, z) + s * 0.24, z], [0, sd, 0], s)); spot(i, x, z, s * 0.94, 0.8);
  });

  // Starfish and a few anemone stalks.
  const star = std({ color: '#d5532f', roughness: 0.8 });
  const starfish = (x, z, s, r) => {
    const o = new Group(); o.position.set(x, floorY + H(x, z) + 0.02, z); o.rotation.y = r;
    for (let i = 0; i < 5; i++) { const a = new Group(); a.rotation.y = (i / 5) * TAU; a.add(mesh(loft([{ x: 0, h: 0.07, w: 0.09 }, { x: 0.2, h: 0.045, w: 0.055 }, { x: 0.36, h: 0.012, w: 0.018 }], 10), star)); o.add(a); }
    o.scale.setScalar(s); g.add(o);
  };
  [[1.55, -0.2, 0.62, 0.4], [-4.4, -1.2, 0.8, 1.3], [5.2, -1.4, 0.7, 2.2]].forEach((o, i) => { starfish(...o); spot(10 + i, o[0], o[1], o[2] * 0.36, 0.55); });

  // A bottle with a note inside, half sunk in the sand.
  const bottle = new Group();
  const prof = [[0, 0], [0.13, 0], [0.145, 0.02], [0.145, 0.46], [0.13, 0.54], [0.06, 0.62], [0.045, 0.68], [0.045, 0.82], [0.058, 0.825], [0.058, 0.86], [0.04, 0.862]].map((q) => new Vector2(...q));
  const glassM = wet(new MeshPhysicalMaterial({ color: '#7fd0ab', roughness: 0.08, transparent: true, opacity: 0.36, side: DoubleSide, clearcoat: 1, depthWrite: false }));
  const glass = new Mesh(new LatheGeometry(prof, 36), glassM);
  bottle.add(glass);
  bottle.add(mesh(new CylinderGeometry(0.04, 0.036, 0.1, 14), std({ color: '#a9794a', roughness: 0.95 }), [0, 0.87, 0]));
  bottle.add(mesh(new CylinderGeometry(0.055, 0.055, 0.36, 18), std({ color: '#fbf3dd', roughness: 0.9, emissive: new Color('#ffe9b8'), emissiveIntensity: 0.22 }), [0.02, 0.27, 0.01], [0.1, 0, 0.12]));
  bottle.add(mesh(new TorusGeometry(0.057, 0.008, 8, 20), std({ color: '#d5301f', roughness: 0.7 }), [0.02, 0.27, 0.01], [Math.PI / 2 + 0.1, 0.12, 0]));
  bottle.rotation.set(0.25, 0.3, -1.05); bottle.scale.setScalar(1.15);
  g.add(bottle);
  // Moves the bottle, and the dark spots under it: strong where it is sunk, gone where the neck lifts clear.
  const place = (x, y, z) => {
    bottle.position.set(x, y, z); bottle.updateMatrix();
    for (let i = 0; i < 3; i++) { const v = new Vector3(0, 0.08 + i * 0.22, 0).applyMatrix4(bottle.matrix); spot(13 + i, v.x, v.z + 0.03, 0.2, Math.max(0, 0.62 - v.y * 1.1)); }
  };
  // The same under each boot, fading as it lifts.
  const tread = (i, x, y, z) => spot(16 + i, x, z, 0.21, 0.8 * Math.max(0, 1 - Math.max(0, y - 0.04) / 0.45));
  g.userData = { bottle, glass, sand, height: H, place, tread };
  return g;
}
