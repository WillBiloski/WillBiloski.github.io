// The sloop: hull, deck, cockpit, air pump, rig and sails, all modelled in code.
// Bow is +x, up is +y, and +z is the side the camera sees. The waterline is y = 0.
import {
  Group, Mesh, BufferGeometry, Float32BufferAttribute, Vector3, Color, PlaneGeometry, BoxGeometry, CylinderGeometry,
  SphereGeometry, TorusGeometry, MeshBasicMaterial, ShaderMaterial, DoubleSide, RepeatWrapping,
} from '../vendor/vendor.js';
import { shared, wet } from './sea.js';
import { loft, merge, texture, std, mesh } from './models.js';

const V = (x, y, z = 0) => new Vector3(x, y, z);
const mix = (a, b, t) => a + (b - a) * t;
const ease = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const NAME = 'SAKONNET';

// Hull stations: [x, half beam, sheer height, canoe-body depth].
const S = [
  [-3.2, 0.58, 0.75, 0.05], [-2.9, 0.7, 0.735, -0.07], [-2.2, 0.89, 0.73, -0.24], [-1.2, 1.03, 0.725, -0.36], [-0.2, 1.06, 0.745, -0.4], [0.8, 0.98, 0.79, -0.37],
  [1.7, 0.79, 0.855, -0.27], [2.4, 0.555, 0.925, -0.13], [2.9, 0.335, 0.985, 0.03], [3.2, 0.18, 1.025, 0.19], [3.42, 0.065, 1.055, 0.43], [3.56, 0.012, 1.075, 0.74],
];
// A smooth curve through the stations.
const at = (x) => {
  let i = 0; while (i < S.length - 2 && x > S[i + 1][0]) i++;
  const a = S[Math.max(0, i - 1)], b = S[i], c = S[i + 1], d = S[Math.min(S.length - 1, i + 2)], t = Math.min(1, Math.max(0, (x - b[0]) / (c[0] - b[0])));
  return [1, 2, 3].map((k) => {
    const m0 = ((c[k] - a[k]) / (c[0] - a[0])) * (c[0] - b[0]), m1 = ((d[k] - b[k]) / (d[0] - b[0])) * (c[0] - b[0]), t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * b[k] + (t3 - 2 * t2 + t) * m0 + (-2 * t3 + 3 * t2) * c[k] + (t3 - t2) * m1;
  });
};
// Rounder amidships, sharper and flared at the bow.
const ez = (x) => mix(0.7, 1.2, ease(1.0, 3.5, x)), ey = (x) => mix(0.82, 1.0, ease(1.0, 3.5, x));
// Half width of the hull at a height.
const side = (x, y) => {
  const [b, top, bot] = at(x), q = Math.min(1, Math.max(0, (top - y) / (top - bot))) ** (1 / ey(x));
  return b * Math.max(0, 1 - q * q) ** (ez(x) / 2);
};

// How wide she is at the waterline, at each of these places along her length, for the foam the sea draws around her. `y` is how
// high the water stands on her there.
export const WL = Array.from({ length: 16 }, (_, i) => mix(-3.2, 3.1, i / 15));
export const beamAt = (x, y) => side(x, Math.max(y, at(x)[2] + 0.002));

function grid(nu, nv, f, skip) {
  const p = [], u = [], ix = [];
  for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) {
    const [x, y, z, a = i / nu, b = j / nv] = f(i / nu, j / nv);
    p.push(x, y, z); u.push(a, b);
    if (i < nu && j < nv && !(skip && skip((i + 0.5) / nu, (j + 0.5) / nv))) { const k = i * (nv + 1) + j, q = k + nv + 1; ix.push(k, k + 1, q, q, k + 1, q + 1); }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(p, 3)); g.setAttribute('uv', new Float32BufferAttribute(u, 2));
  g.setIndex(ix); g.computeVertexNormals();
  return g;
}

// A round bar along a smooth line of points, for rails and ropes.
function pipe(pts, r, { n = 8, seg = 10, closed = false, straight = false } = {}) {
  const c = pts.length, q = [];
  const P = (i) => pts[closed ? (i + c) % c : Math.min(c - 1, Math.max(0, i))];
  for (let i = 0; i < (closed ? c : c - 1); i++) for (let k = 0; k < seg; k++) {
    const t = k / seg, a = P(i - 1), b = P(i), d = P(i + 1), e = P(i + 2);
    if (straight) { q.push(b.clone().lerp(d, t)); continue; }
    const f = (w) => 0.5 * (2 * b[w] + (d[w] - a[w]) * t + (2 * a[w] - 5 * b[w] + 4 * d[w] - e[w]) * t * t + (3 * b[w] - a[w] - 3 * d[w] + e[w]) * t ** 3);
    q.push(V(f('x'), f('y'), f('z')));
  }
  q.push(closed ? q[0].clone() : pts[c - 1].clone());
  const T = q.map((_, i) => q[Math.min(q.length - 1, i + 1)].clone().sub(q[Math.max(0, i - 1)]).normalize());
  let U = Math.abs(T[0].y) > 0.9 ? V(1, 0, 0) : V(0, 1, 0);
  const pos = [], nor = [], uv = [], ix = [];
  q.forEach((o, i) => {
    U = U.clone().addScaledVector(T[i], -U.dot(T[i])).normalize();
    const W = T[i].clone().cross(U);
    for (let j = 0; j <= n; j++) {
      const a = (j / n) * Math.PI * 2, d = U.clone().multiplyScalar(Math.cos(a)).addScaledVector(W, Math.sin(a));
      pos.push(o.x + d.x * r, o.y + d.y * r, o.z + d.z * r); nor.push(d.x, d.y, d.z); uv.push(i / q.length, j / n);
      if (i < q.length - 1 && j < n) { const k = i * (n + 1) + j, m = k + n + 1; ix.push(k, k + 1, m, m, k + 1, m + 1); }
    }
  });
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  g.setIndex(ix);
  return g;
}

// A flat rounded rectangle, or a frame when it has an inner size.
function plate(w, h, r, inset = 0, n = 6) {
  const ring = (w, h, r) => { const o = []; for (let c = 0; c < 4; c++) for (let k = 0; k <= n; k++) { const a = ((c + k / n) * Math.PI) / 2; o.push([(c === 0 || c === 3 ? 1 : -1) * (w / 2 - r) + Math.cos(a) * r, (c < 2 ? 1 : -1) * (h / 2 - r) + Math.sin(a) * r]); } return o; };
  const a = ring(w, h, r), b = inset ? ring(w - inset * 2, h - inset * 2, Math.max(0.004, r - inset)) : a.map(() => [0, 0]), m = a.length;
  return grid(m, 1, (i, j) => { const [x, y] = (j ? a : b)[Math.round(i * m) % m]; return [x, y, 0]; });
}

// Joins every part that shares a material, so the whole boat is a handful of draws.
function bake(g) {
  const sets = new Map();
  g.updateMatrixWorld(true);
  for (const o of [...g.children]) {
    if (!o.isMesh || o.userData.keep) continue;
    const k = o.material.uuid + !!o.userData.thin;
    if (!sets.has(k)) sets.set(k, []);
    sets.get(k).push(o); g.remove(o);
  }
  for (const list of sets.values()) {
    const m = new Mesh(merge(list.map((o) => { o.updateMatrix(); return o.geometry.clone().applyMatrix4(o.matrix); })), list[0].material);
    for (const [name, size] of [['color', 3], ['aFinish', 2]]) if (list[0].geometry.attributes[name]) m.geometry.setAttribute(name, new Float32BufferAttribute(list.flatMap((o) => [...o.geometry.attributes[name].array]), size));
    m.userData.thin = list[0].userData.thin; m.renderOrder = list[0].renderOrder; g.add(m);
  }
}

// Puts vObj, where the surface detail of a material sits, in the boat's own units.
const at0 = 'position / length(modelMatrix[0].xyz)';

// `small` is the phone version: the same boat, with less in the parts nobody can make out at that size.
export function makeBoat(small) {
  const g = new Group();
  // Paint, metal and rope all share one material, `fit`, which reads its colour and finish from the shape itself. Setting up a
  // material costs more here than drawing the shape does, and there are ten of them, drawn again in shadow and in reflection.
  const part = (geo, m, p, r, s) => {
    if (!m.finish) return mesh(geo, m, p, r, s);
    const n = geo.attributes.position.count, c = new Color(m.color);
    geo.setAttribute('color', new Float32BufferAttribute(Array.from({ length: n * 3 }, (_, i) => [c.r, c.g, c.b][i % 3]), 3));
    geo.setAttribute('aFinish', new Float32BufferAttribute(Array.from({ length: n * 2 }, (_, i) => m.finish[i % 2]), 2));
    return mesh(geo, fit, p, r, s);
  };
  const add = (geo, m, p, r, s) => { const o = part(geo, m, p, r, s); g.add(o); return o; };
  const thin = (o) => { o.userData.thin = true; return o; }; // too fine for a clean shadow
  // On a phone: fewer sides and steps in every rope, rail and ring, half-size pictures, and none of the smallest fittings.
  const rod = (pts, r, o = {}) => pipe(pts, r, small ? { ...o, n: Math.max(4, Math.round((o.n ?? 8) * 0.6)), seg: Math.ceil((o.seg ?? 10) / 2) } : o);
  const ring = (r, t, a, b, arc) => new TorusGeometry(r, t, small ? Math.max(4, a >> 1) : a, small ? Math.max(6, b >> 1) : b, arc);
  const paint = (w, h, draw, color) => (small ? texture(w / 2, h / 2, (c) => { c.scale(0.5, 0.5); draw(c, w, h); }, color) : texture(w, h, draw, color));

  /* materials */
  const speck = (c, w, h, n, col, a, l = 1) => { for (let i = 0; i < n; i++) { c.fillStyle = `rgba(${col},${Math.random() * a})`; c.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * l, 1); } };
  const hullTex = paint(2048, 1024, (c, w, h) => {
    const y = (m) => h - ((m + 0.75) / 1.9) * h, band = (a, b, col) => { c.fillStyle = col; c.fillRect(0, y(b), w, y(a) - y(b)); };
    band(-0.75, 1.15, '#f4f0e6');
    const sheer = (d, lw, col) => { c.strokeStyle = col; c.lineWidth = lw; c.beginPath(); for (let i = 0; i <= 80; i++) { const x = mix(-3.2, 3.56, i / 80); c.lineTo(((x + 3.2) / 6.8) * w, y(at(x)[1] - d)); } c.stroke(); };
    sheer(0.155, 24, '#14313a'); sheer(0.188, 5, '#c79a4b');
    band(0.115, 0.2, '#14313a'); band(-0.75, 0.095, '#b52f22');
    // Rain streaks.
    for (let i = 0; i < 46; i++) { const x = Math.random() * w, l = 30 + Math.random() * 170, k = c.createLinearGradient(0, y(0.9), 0, y(0.9) + l); k.addColorStop(0, 'rgba(110,98,66,.09)'); k.addColorStop(1, 'rgba(92,84,60,0)'); c.fillStyle = k; c.fillRect(x, y(0.9), 3 + Math.random() * 8, l); }
    speck(c, w, h, 9000, '60,60,50', 0.06, 3);
  });
  const hullMat = std({ map: hullTex, roughness: 0.24, side: DoubleSide }, {
    key: 'hull', at: at0, pars: 'uniform float uGlow;',
    surface: /* glsl */ `
      vec4 g1 = grain(vObj * 4.0), g2 = grain(vObj * 15.0 + 3.0); float scuff = g1.w * 0.6 + g2.w * 0.4;
      // A wet band just above the waterline, lapping up and down, with a little weed where it never dries.
      float damp = smoothstep(0.17, 0.09, vObj.y + (scuff - 0.5) * 0.08 + 0.018 * sin(vObj.x * 2.6 + uTime * 0.8) + 0.012 * sin(vObj.x * 6.1 - uTime * 1.1));
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.07, 0.1, 0.045), smoothstep(0.5, 0.72, scuff) * smoothstep(0.17, 0.1, vObj.y) * smoothstep(-0.02, 0.06, vObj.y) * 0.55);
      diffuseColor.rgb *= (0.95 + 0.1 * scuff) * (1.0 - 0.3 * damp);
      roughnessFactor = mix(roughnessFactor * (0.7 + 0.6 * scuff), 0.08, damp);`,
    normal: /* glsl */ `
      normal = normalize(normal + (viewMatrix * vec4(g1.xyz * 0.01 + g2.xyz * 0.007, 0.0)).xyz);
      // Light thrown up off the ripples, the same net as below the surface, gone by halfway up. Below the surface it plays on her underside too.
      float up = smoothstep(0.52, 0.05, vObj.y);
      if (vWorldP.y > 0.0 && up * uGlow > 0.0) totalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, 0.88, 0.68) * pow(net(vec2(vWorldP.x * 1.5 + vWorldP.y * 0.9, vWorldP.y * 3.4 - uTime * 0.16) * 1.5), 0.8) * up * uGlow * 1.5;
      else totalEmissiveRadiance += diffuseColor.rgb * caustics(vWorldP, vec3(0.0, 0.3, 0.0)) * 0.14;`,
  });
  const tile = (t) => { t.wrapS = t.wrapT = RepeatWrapping; return t; };
  const wood = (base, lines, gap) => tile(paint(512, 512, (c, w, h) => {
    c.fillStyle = base; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 700; i++) { c.fillStyle = `rgba(${Math.random() > 0.5 ? '70,40,18' : '225,180,120'},${Math.random() * 0.13})`; c.fillRect(Math.random() * w - 60, Math.random() * h, 60 + Math.random() * 260, 1 + Math.random() * 1.5); }
    for (let k = 0; k < lines; k++) { c.fillStyle = `rgba(60,34,14,${Math.random() * 0.14})`; c.fillRect(0, (k * h) / lines, w, h / lines); c.fillStyle = gap; c.fillRect(0, (k * h) / lines, w, 3.2); }
  }));
  const deckTex = wood('#b08a5e', 16, '#33241a'), boxTex = wood('#97693f', 0, '#000');
  // Weather on the wood: long streaks along the grain, patches rubbed pale and dull, and a surface that is never quite flat.
  const worn = (key, plank, bare, much, extra = '') => ({
    key, at: at0,
    surface: /* glsl */ `
      vec4 g1 = grain(vObj * vec3(6.0, 50.0, 50.0) + 7.0), g2 = grain(vObj * 15.0); float streak = grain(vObj * vec3(2.6, 22.0, 22.0)).w * 0.55 + g1.w * 0.45;
      float rub = grain(vObj * vec3(3.4, 5.0, 5.0) + 19.0).w * 0.62 + g2.w * 0.38;
      ${plank}
      float dull = smoothstep(0.46, 0.74, rub) * ${much};
      diffuseColor.rgb *= 0.8 + 0.4 * streak;
      diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 0.45 + vec3(${bare}) * (0.6 + 0.5 * streak), dull);
      roughnessFactor = clamp(roughnessFactor + (streak - 0.5) * 0.3 + dull * 0.3, 0.2, 1.0);`,
    normal: `normal = normalize(normal + (viewMatrix * vec4(g1.xyz * vec3(0.004, 0.03, 0.03) + g2.xyz * 0.012, 0.0)).xyz);${extra}`,
  });
  // Every deck plank is a slightly different piece of wood.
  const deckMat = std({ map: deckTex, roughness: 0.74, side: DoubleSide }, worn('deck', 'vec2 board = vec2(floor(vObj.z * 17.92), 0.0); board.y = floor(vObj.x * 0.62 + hash21(board.xx + 3.0) * 5.0); diffuseColor.rgb *= 0.86 + 0.26 * hash21(board + 11.0);', '0.24, 0.2, 0.145', '0.5'));
  const varnish = std({ map: boxTex, roughness: 0.42, side: DoubleSide }, worn('varnish', '', '0.27, 0.185, 0.11', '0.42'));
  // Paint, metal and rope: never quite even, never quite flat.
  const fit = std({ vertexColors: true }, {
    key: 'gear', at: at0, vertexPars: 'attribute vec2 aFinish; varying vec2 vFinish;', vertex: 'vFinish = aFinish;', pars: 'varying vec2 vFinish;',
    surface: /* glsl */ `
      metalnessFactor = vFinish.x; roughnessFactor = vFinish.y;
      vec4 g1 = grain(vObj * 8.0), g2 = grain(vObj * 30.0 + 4.0); float use = g1.w * 0.55 + g2.w * 0.45;
      if (roughnessFactor > 0.1) roughnessFactor = clamp(roughnessFactor + (use - 0.5) * 0.34, 0.1, 1.0); // all but the glass
      diffuseColor.rgb *= 0.9 + 0.2 * use;`,
    normal: 'normal = normalize(normal + (viewMatrix * vec4(g1.xyz * 0.01 + g2.xyz * 0.012, 0.0)).xyz);',
  });
  const gear = ({ color, metalness = 0, roughness }) => ({ color, finish: [metalness, roughness] });
  const white = gear({ color: '#f3efe6', roughness: 0.42 });
  const alloy = gear({ color: '#e2e6e6', metalness: 0.62, roughness: 0.3 });
  const wire = gear({ color: '#97a2a4', metalness: 0.5, roughness: 0.45 });
  const brass = gear({ color: '#d9a748', metalness: 0.95, roughness: 0.26 });
  const iron = gear({ color: '#233b3f', metalness: 0.35, roughness: 0.5 });
  const dark = gear({ color: '#0e2226', roughness: 0.55 });
  const glass = gear({ color: '#12292e', roughness: 0.05 });
  const rope = gear({ color: '#e9dfc6', roughness: 0.95 }), ropeRed = gear({ color: '#b8402f', roughness: 0.95 }), ropeNavy = gear({ color: '#2b4d5a', roughness: 0.95 });

  /* hull */
  const nx = small ? 44 : 72, ns = small ? 24 : 32, X = (t) => mix(-3.2, 3.56, 1 - (1 - t) ** 1.25);
  add(grid(nx, ns, (i, j) => {
    const x = X(i), [b, top, bot] = at(x), a = j * Math.PI, c = Math.cos(a), y = top - Math.sin(a) ** ey(x) * (top - bot);
    return [x, y, Math.sign(c) * Math.abs(c) ** ez(x) * b, (x + 3.2) / 6.8, (y + 0.75) / 1.9];
  }), hullMat);
  // Transom, with a teak cap.
  add(grid(1, ns, (i, j) => {
    const [b, top, bot] = at(-3.2), c = Math.cos(j * Math.PI), y = top - Math.sin(j * Math.PI) ** ey(-3.2) * (top - bot);
    return i ? [-3.2, y, Math.sign(c) * Math.abs(c) ** ez(-3.2) * b, 0.01, (y + 0.75) / 1.9] : [-3.2, top, c * b * 0.98, 0.01, (top + 0.75) / 1.9];
  }), hullMat);
  const nameMat = new MeshBasicMaterial({ color: '#7d9a92', transparent: true, side: DoubleSide, depthWrite: false });
  // Toe rail and rubbing strake, following the sheer.
  const along = (f, a = -3.2, b = 3.52, n = 26) => Array.from({ length: n + 1 }, (_, i) => f(mix(a, b, i / n)));
  for (const s of [-1, 1]) {
    add(rod(along((x) => V(x, at(x)[1] + 0.018, s * side(x, at(x)[1]) * 0.985)), 0.026, { seg: 3 }), varnish);
    add(rod(along((x) => V(x, at(x)[1] - 0.075, s * (side(x, at(x)[1] - 0.075) + 0.004))), 0.015, { seg: 3, n: 6 }), varnish);
    // Her name on each bow.
    nameMat.map ??= paint(1024, 160, (c, w, h) => { c.clearRect(0, 0, w, h); c.fillStyle = '#14313a'; c.font = '800 112px "Archivo", sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.letterSpacing = '18px'; c.fillText(NAME, w / 2 + 9, h / 2 + 6); });
    const x0 = 1.62, x1 = 2.72;
    const n = add(grid(24, 4, (i, j) => { const x = mix(x0, x1, i), y = at(x)[1] - 0.3 + (j - 0.5) * 0.172; return [x, y, s * (side(x, y) + 0.004), s > 0 ? i : 1 - i, j]; }), nameMat);
    n.userData.thin = true;
  }

  /* deck, with a sunken cockpit */
  const C = { a: -1.82, b: -0.72, w: 0.5, floor: 0.3, seat: 0.56 };
  const dxs = [...Array.from({ length: 15 }, (_, i) => mix(-3.2, C.a, i / 14)), ...Array.from({ length: 10 }, (_, i) => mix(C.a, C.b, (i + 1) / 10)), ...Array.from({ length: 34 }, (_, i) => mix(C.b, 3.5, (i + 1) / 34))];
  const N = dxs.length - 1;
  for (const s of [-1, 1]) add(grid(N, 8, (i, j) => {
    const x = dxs[Math.round(i * N)], [b, top] = at(x), inner = Math.min(C.w, b * 0.6), z = j < 0.5 ? mix(0, inner, j * 2) : mix(inner, Math.min(b, side(x, top - 0.05)) * mix(0.985, 0.8, ease(2.2, 3.3, x)), j * 2 - 1); // stops short of the hull, which narrows below the rail at the bow
    return [x, top - 0.045 + 0.03 * (1 - (z / Math.max(b, 0.01)) ** 2), s * z, x * 0.6, z * 1.12];
  }, (i, j) => { const x = dxs[Math.floor(i * N)]; return x > C.a - 0.001 && x < C.b - 0.001 && j < 0.5; }), deckMat);
  const cx = (C.a + C.b) / 2, cl = C.b - C.a;
  add(new BoxGeometry(cl, 0.03, C.w * 2), deckMat, [cx, C.floor, 0]);
  for (const s of [-1, 1]) {
    add(new BoxGeometry(cl, 0.44, 0.03), white, [cx, 0.51, s * C.w]);
    add(new BoxGeometry(cl, 0.035, 0.25), deckMat, [cx, C.seat, s * (C.w - 0.13)]);
    add(new BoxGeometry(cl, 0.25, 0.02), white, [cx, C.seat - 0.13, s * (C.w - 0.25)]);
    // Coaming, winches and cleats.
    const lip = (x) => 0.725 + 0.115 * ease(C.a - 0.16, C.a + 0.12, x) + 0.05 * ease(-1.3, C.b, x), zc = s * (C.w + 0.035), run = (f) => Array.from({ length: 19 }, (_, i) => f(mix(C.a - 0.16, C.b + 0.02, i / 18)));
    for (const o of [-0.016, 0.016]) add(grid(18, 1, (i, j) => { const x = mix(C.a - 0.16, C.b + 0.02, i); return [x, j ? lip(x) : 0.66, zc + s * o, x * 0.4, j * 0.3]; }), varnish);
    add(rod(run((x) => V(x, lip(x), zc)), 0.024, { seg: 2 }), varnish);
    for (const [x, k] of [[-0.98, 1], [-1.5, 0.8]]) {
      add(new BoxGeometry(0.17, 0.03, 0.15), varnish, [x, 0.885, s * (C.w + 0.05)]);
      add(new CylinderGeometry(0.05 * k, 0.066 * k, 0.05, 20), alloy, [x, 0.92, s * (C.w + 0.05)]);
      add(new CylinderGeometry(0.044 * k, 0.04 * k, 0.07 * k, 20), alloy, [x, 0.975, s * (C.w + 0.05)]);
      if (!small) add(new CylinderGeometry(0.056 * k, 0.056 * k, 0.014, 20), alloy, [x, 0.975 + 0.04 * k, s * (C.w + 0.05)]);
    }
    if (!small) for (const x of [-2.75, 2.75]) { const b = side(x, at(x)[1]) * 0.72; add(new BoxGeometry(0.15, 0.014, 0.018), alloy, [x, at(x)[1] + 0.03, s * b]); add(new BoxGeometry(0.05, 0.03, 0.02), alloy, [x, at(x)[1] + 0.012, s * b]); }
  }
  for (const x of [C.a, C.b]) add(new BoxGeometry(0.03, 0.46, C.w * 2), white, [x, 0.52, 0]);
  add(new BoxGeometry(0.035, 0.09, C.w * 2 + 0.06), varnish, [C.a - 0.02, 0.765, 0]);
  // Wheel on a pedestal.
  add(new CylinderGeometry(0.035, 0.055, 0.62, 16), white, [-1.32, 0.61, 0]); add(new SphereGeometry(0.052, 18, 12), brass, [-1.32, 0.95, 0], [0, 0, 0], [1, 0.8, 1]);
  add(ring(0.26, 0.013, 10, 44), varnish, [-1.41, 0.88, 0], [0, Math.PI / 2, 0]);
  for (let k = 0; k < 3; k++) add(new CylinderGeometry(0.007, 0.007, 0.52, 6), alloy, [-1.41, 0.88, 0], [(k * Math.PI) / 3, 0, 0]);
  add(new CylinderGeometry(0.02, 0.02, 0.1, 10), alloy, [-1.37, 0.88, 0], [0, 0, Math.PI / 2]);

  /* cabin */
  const ch = [[-0.72, 1.17, 0.47], [-0.6, 1.185, 0.5], [0.2, 1.17, 0.51], [0.9, 1.12, 0.45], [1.3, 1.07, 0.36], [1.55, 0.98, 0.27], [1.72, 0.88, 0.2]];
  const cab = (x) => { let i = 0; while (i < ch.length - 2 && x > ch[i + 1][0]) i++; const t = (x - ch[i][0]) / (ch[i + 1][0] - ch[i][0]); return [mix(ch[i][1], ch[i + 1][1], t), mix(ch[i][2], ch[i + 1][2], t)]; };
  add(loft(ch.map(([x, top, w]) => ({ x, y: (top + 0.55) / 2, h: (top - 0.55) / 2, w, n: 7 })), 44), white);
  add(new BoxGeometry(0.03, 0.5, 0.86), white, [-0.715, 0.9, 0]);
  for (const s of [-1, 1]) {
    // Portlights: dark glass in a brass frame.
    for (const [x, w] of [[-0.36, 0.34], [0.12, 0.34], [0.58, 0.3], [0.98, 0.2]]) {
      const [top, cw] = cab(x), [, c2] = cab(x + 0.05), turn = Math.atan2(cw - c2, 0.05), y = top - 0.155, z = cw + 0.003;
      add(plate(w, 0.125, 0.05), glass, [x, y, s * z], [0, s > 0 ? turn : Math.PI - turn, 0]);
      add(plate(w + 0.045, 0.165, 0.068, 0.023), brass, [x, y, s * (z + 0.006)], [0, s > 0 ? turn : Math.PI - turn, 0]);
      add(rod(Array.from({ length: 28 }, (_, k) => { const a = (k / 28) * Math.PI * 2, ex = (v) => Math.sign(v) * Math.abs(v) ** 0.5; const px = ex(Math.cos(a)) * (w / 2 + 0.012); return V(x + px, y + ex(Math.sin(a)) * 0.074, s * (z + 0.01 - px * Math.tan(turn))); }), 0.007, { closed: true, seg: 1, n: 4 }), brass);
    }
    // Grab rail along the roof, and a teak trim at the deck.
    const bar = (x) => { const [top, cw] = cab(x); return V(x, top + 0.052, s * cw * 0.7); };
    add(rod(Array.from({ length: 9 }, (_, i) => bar(mix(-0.02, 0.98, i / 8))), 0.0135, { seg: 3, n: 8 }), varnish);
    for (let k = 0; k < 5; k++) { const q = bar(mix(0, 0.96, k / 4)); add(new BoxGeometry(0.05, 0.07, 0.022), varnish, [q.x, q.y - 0.03, q.z]); }
    add(rod(along((x) => { const [, cw] = cab(x); return V(x, at(x)[1] + 0.0, s * (cw + 0.004)); }, -0.7, 1.62, 14), 0.017, { seg: 3, n: 6 }), varnish);
  }
  // Sliding hatch, doors, forward hatch and vents.
  add(new BoxGeometry(0.62, 0.035, 0.44), varnish, [-0.36, 1.205, 0]); add(new BoxGeometry(0.4, 0.012, 0.3), glass, [-0.36, 1.228, 0]);
  for (const s of [-1, 1]) add(new BoxGeometry(0.02, 0.42, 0.17), varnish, [-0.74, 0.92, s * 0.09]);
  add(new BoxGeometry(0.36, 0.035, 0.34), varnish, [2.15, 0.925, 0], [0, 0, 0.09]); add(new BoxGeometry(0.28, 0.012, 0.26), glass, [2.15, 0.946, 0], [0, 0, 0.09]);
  for (const s of [-1, 1]) { add(new CylinderGeometry(0.022, 0.026, 0.09, 14), brass, [0.42, 1.2, s * 0.12]); add(new SphereGeometry(0.05, 18, 12), brass, [0.42, 1.25, s * 0.12], [0, 0, 0], [1, 0.5, 1]); }

  /* the hand-cranked air pump that feeds the diver */
  const px = -2.32, py = 0.73, pz = -0.02;
  add(new BoxGeometry(0.4, 0.035, 0.42), varnish, [px, py + 0.018, pz]);
  add(new BoxGeometry(0.33, 0.36, 0.3), varnish, [px, py + 0.215, pz]);
  add(new BoxGeometry(0.37, 0.03, 0.34), varnish, [px, py + 0.41, pz]);
  for (const a of [-1, 1]) for (const b of [-1, 1]) add(new BoxGeometry(0.03, 0.365, 0.03), brass, [px + a * 0.156, py + 0.215, pz + b * 0.141]);
  for (const a of [-0.075, 0.075]) { add(new CylinderGeometry(0.052, 0.052, 0.12, 20), brass, [px + a, py + 0.48, pz]); add(new SphereGeometry(0.052, 20, 10), brass, [px + a, py + 0.54, pz], [0, 0, 0], [1, 0.55, 1]); }
  // The two flywheels turn on one axle, so they are a group of their own, centred on it.
  const wheels = new Group(); wheels.position.set(px, py + 0.33, pz); g.add(wheels);
  const spin = (geo, m, p, r) => wheels.add(part(geo, m, p, r));
  spin(new CylinderGeometry(0.014, 0.014, 0.56, 10), alloy, [0, 0, 0], [Math.PI / 2, 0, 0]);
  for (const s of [-1, 1]) {
    const z = s * 0.225;
    spin(ring(0.235, 0.018, 12, 52), iron, [0, 0, z]);
    for (let k = 0; k < 5; k++) { const a = (k / 5) * Math.PI * 2 + 0.35; spin(new CylinderGeometry(0.009, 0.013, 0.225, 8), iron, [Math.cos(a) * 0.115, Math.sin(a) * 0.115, z], [0, 0, a - Math.PI / 2]); }
    spin(new CylinderGeometry(0.036, 0.036, 0.05, 18), brass, [0, 0, z], [Math.PI / 2, 0, 0]);
    spin(new CylinderGeometry(0.016, 0.016, 0.12, 12), gear({ color: '#97693f', roughness: 0.5 }), [0.15 * s, 0.16 * s, z + s * 0.07], [Math.PI / 2, 0, 0]);
  }
  // Air outlet, and a coil of spare hose.
  add(rod([V(px - 0.16, py + 0.12, pz + 0.05), V(px - 0.23, py + 0.13, pz + 0.07), V(px - 0.27, py + 0.17, pz + 0.12)], 0.02), brass);
  for (let k = 0; k < 4; k++) add(ring(0.15 - (k % 2) * 0.012, 0.021, 7, 28), ropeRed, [-2.62, py + 0.025 + k * 0.038, -0.38], [Math.PI / 2, 0, 0]);

  /* dive ladder and stern gear */
  // The hoops stand clear of his leg. On a phone he is large for the boat, so there it hangs from the transom instead.
  const lw = small ? 0.19 : 0.25;
  for (const s of [0, 1]) { const z = -0.555 + s * lw; add(rod([...(small ? [] : [V(-3.02, 0.75, z), V(-3.03, 1.16, z), V(-3.13, 1.24, z), V(-3.25, 1.12, z)]), V(-3.25, small ? 0.71 : 0.6, z), V(-3.31, -0.55, z)], 0.016, { seg: 5 }), alloy); }
  for (let k = 0; k < 6; k++) add(new CylinderGeometry(0.014, 0.014, lw, 8), k > 2 ? alloy : varnish, [-3.255 - k * 0.01, 0.62 - k * 0.22, -0.555 + lw / 2], [Math.PI / 2, 0, 0]);
  // A lifebuoy on the far rail.
  add(ring(0.17, 0.045, 12, 36), white, [-2.75, 1.08, -0.7], [0, 0.12, 0]);
  for (let k = 0; k < 4; k++) add(ring(0.17, 0.0475, 12, 8, 0.42), ropeRed, [-2.75, 1.08, -0.7], [0, 0.12, (k * Math.PI) / 2 + 0.58]);

  /* rails: posts, two wires, and a bar around the bow */
  const post = (x, s, h = 0.44) => { const y = at(x)[1]; return [V(x, y - 0.02, s * side(x, y) * 0.93), V(x, y + h, s * side(x, y) * 0.93)]; };
  const bowY = at(3.4)[1];
  for (const s of [-1, 1]) {
    const xs = s > 0 ? [-1.82, -0.75, 0.45, 1.6, 2.5] : [-2.35, -1.3, -0.2, 0.9, 1.75, 2.5];
    const p = xs.map((x) => post(x, s));
    for (const [a, b] of p) thin(add(rod([a, b], 0.0125, { straight: true, seg: 1 }), alloy));
    for (const k of [1, 0.52]) thin(add(rod(p.map(([a, b]) => a.clone().lerp(b, k)), 0.0052, { straight: true, seg: 1, n: 5 }), wire));
    if (s < 0) { const [a, b] = post(-3.05, s), [c, d] = p[0]; add(rod([a, b, V(-2.8, b.y, b.z - 0.05), d], 0.0135), alloy); add(rod([a.clone().lerp(b, 0.52), c.clone().lerp(d, 0.52)], 0.01, { straight: true, seg: 1 }), alloy); }
    add(rod([post(3.12, s)[0], V(3.18, bowY + 0.44, s * 0.2)], 0.0125, { straight: true, seg: 1 }), alloy);
  }
  add(rod([post(2.5, 1)[1], V(2.9, bowY + 0.43, 0.32), V(3.35, bowY + 0.47, 0.17), V(3.56, bowY + 0.48, 0), V(3.35, bowY + 0.47, -0.17), V(2.9, bowY + 0.43, -0.32), post(2.5, -1)[1]], 0.0145), alloy);
  // Bow roller and anchor.
  const ax = small ? -0.12 : 0; // stowed further in on a phone, where the bow is almost at the edge
  add(new BoxGeometry(0.26, 0.03, 0.07), alloy, [3.5 + ax, 1.075, 0]);
  add(rod([V(3.2 + ax, 1.11, 0), V(3.62 + ax, 1.09, 0), V(3.7 + ax, 0.98, 0)], 0.017), iron); add(rod([V(3.56 + ax, 0.86, 0.12), V(3.7 + ax, 0.95, 0.05), V(3.72 + ax, 0.98, 0), V(3.7 + ax, 0.95, -0.05), V(3.56 + ax, 0.86, -0.12)], 0.017), iron);

  /* keel and rudder */
  const foil = (st) => loft(st, 14), keel = new Group(), red = gear({ color: '#b52f22', roughness: 0.6 });
  g.add(keel);
  keel.add(part(foil([{ x: 0, h: 0.62, w: 0.075 }, { x: 0.75, h: 0.46, w: 0.055 }, { x: 0.95, h: 0.44, w: 0.09 }, { x: 1.05, h: 0.36, w: 0.05 }]), red, [-0.1, -0.3, 0], [0, 0, -Math.PI / 2 - 0.12]));
  keel.add(part(foil([{ x: 0, h: 0.2, w: 0.03 }, { x: 0.85, h: 0.14, w: 0.022 }]), red, [-2.78, 0.02, 0], [0, 0, -Math.PI / 2 - 0.08]));

  /* rig */
  const line = (a, b, r = 0.0068, m = wire) => thin(add(rod([a, b], r, { straight: true, seg: 1, n: 6 }), m));
  const TOP = 6.1, mx = 0.72, mast = (y) => V(mx - 0.012 * (y - 0.7), y);
  add(loft([[0.7, 0.062], [1.6, 0.06], [4.6, 0.055], [TOP, 0.034]].map(([y, r]) => ({ x: y, y: 0, h: r, w: r * 0.78, n: 2 })), 18), alloy, [mx + 0.0084, 0, 0], [0, 0, Math.PI / 2 + 0.012], [1, 1, 1]);
  add(new CylinderGeometry(0.1, 0.12, 0.05, 24), alloy, [mx, 1.15, 0]);
  const hounds = mast(5.75), tackJ = V(3.36, 1.13), end = V(-1.72, 1.7, 0.47), goose = mast(1.62).add(V(-0.06, 0, 0));
  line(V(3.44, 1.07), hounds, 0.008);
  // The backstay splits well above his head and lands ahead of him, clear of his arms as he crouches.
  const split = small ? V(-1.48, 2.62) : V(-1.62, 2.92), crown = mast(TOP - 0.03);
  line(split, crown); for (const s of [-1, 1]) line(small ? V(-2.6, 0.79, s * 0.72) : V(-2.45, 0.785, s * 0.77), split);
  thin(add(new SphereGeometry(0.022, 10, 8), alloy, split.toArray()));
  for (const s of [-1, 1]) {
    const tip = V(mx - 0.2, 3.92, s * 0.52), root = mast(3.86), chain = V(mx - 0.16, 0.77, s * 0.97);
    add(rod([root, tip], 0.017, { straight: true, seg: 1 }), alloy);
    line(chain, tip); line(tip, hounds.clone().add(V(0, -0.05, 0))); line(chain.clone().add(V(0.14, 0, -s * 0.03)), root.clone().add(V(0, -0.1, 0)));
    if (!small) for (const o of [chain, chain.clone().add(V(0.14, 0, -s * 0.03))]) add(new CylinderGeometry(0.014, 0.014, 0.13, 10), alloy, [o.x, o.y + 0.1, o.z * 0.985]);
  }
  add(rod([goose, end], 0.04, { straight: true, seg: 1, n: 16 }), alloy); add(new SphereGeometry(0.047, 16, 12), dark, end.toArray());
  // Wind arrow at the masthead.
  thin(add(rod([crown, crown.clone().add(V(0, 0.13, 0))], 0.006, { straight: true, seg: 1 }), alloy)); thin(add(new BoxGeometry(0.24, 0.008, 0.008), dark, [crown.x, crown.y + 0.13, 0], [0, 0.35, 0])); thin(add(new BoxGeometry(0.09, 0.05, 0.004), ropeRed, [crown.x - 0.11, crown.y + 0.13, 0.04], [0, 0.35, 0]));

  // Rigging on the sun's side of the sails. It is too fine for the shadow map, so each sail works out its shade from where the wires run.
  const shades = [split, crown, V(mx - 0.16, 0.77, -0.97), V(mx - 0.2, 3.92, -0.52), V(mx - 0.2, 3.92, -0.52), hounds, V(mx - 0.02, 0.77, -0.94), mast(3.76)];

  /* sails: a grid between three corners, with an aerofoil curve */
  const sail = (luff, leech, camber, twist, draw, relief) => {
    const f = (i, j) => {
      const l = luff(i), r = leech(i), q = l.clone().lerp(r, j), chord = l.distanceTo(r);
      const curve = Math.sin(Math.PI * j ** 0.68) * camber * chord * mix(0.62, 1, Math.min(1, i * 5));
      // Tight creases running out of the lower corners.
      const pull = (c, k) => Math.sin(c * 34) * 0.02 * Math.exp(-k * 4.5);
      return [q.x, q.y, q.z + curve + twist * Math.sin(Math.PI * Math.min(1, i * 0.9)) * j ** 1.5 + pull(Math.atan2(i * 3, 1 - j + 0.02), Math.hypot(1 - j, i * 2)) + pull(Math.atan2(i * 3, j + 0.02), Math.hypot(j, i * 2)) * 0.6, j, i];
    };
    const m = std({ map: paint(2048, 2048, draw), bumpMap: paint(1024, 1024, relief, false), bumpScale: 3.2, roughness: 0.82, side: DoubleSide, emissive: new Color('#fff1dc'), emissiveIntensity: 0.05 }, {
      key: 'sail', at: 'transformed / length(modelMatrix[0].xyz)', uniforms: { uRig: { value: shades } },
      vertexPars: /* glsl */ `
        uniform float uTime;
        // The loose back edge flutters. Slope in x, movement in y.
        vec2 flutter(vec2 q) {
          float k = smoothstep(0.7, 1.0, q.x), p = q.y * 24.0 - uTime * 5.2 + q.x * 7.0; k *= k * 4.0 * q.y * (1.0 - q.y);
          return k * vec2(5.6 * (0.026 * cos(p) + 0.026 * cos(p * 1.9 + 2.0)), 0.026 * sin(p) + 0.0135 * sin(p * 1.9 + 2.0));
        }`,
      vertexNormal: 'objectNormal = normalize(objectNormal - vec3(0.0, flutter(uv).x * objectNormal.z, 0.0));',
      vertex: 'transformed.xz += flutter(uv).y * vec2(0.7, 1.0);',
      pars: /* glsl */ `
        uniform vec3 uSunDir, uRig[8]; uniform float uGlow;
        // Shade from a wire between here and the sun, wider and fainter the further off it is.
        float wireShade(vec3 p, vec3 a, vec3 b) {
          vec3 u = b - a, w = p - a; float ul = dot(u, uSunDir), lw = dot(w, uSunDir);
          float s = clamp((dot(u, w) - ul * lw) / (dot(u, u) - ul * ul), 0.0, 1.0), t = s * ul - lw, soft = 0.016 + 0.03 * t;
          return t < 0.03 ? 0.0 : 0.02 / soft * smoothstep(soft, 0.0, length(w + uSunDir * t - u * s));
        }`,
      normal: /* glsl */ `
        // The cloth is lit from behind, so what counts is how much sun reaches its far side. Its own shadow is left out by only
        // counting things that stand a little nearer the sun.
        float lit = 1.0;
        #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
          if (receiveShadow) {
            lit = getShadow(directionalShadowMap[0], directionalLightShadows[0].shadowMapSize, directionalLightShadows[0].shadowIntensity, -0.022, 8.0, vDirectionalShadowCoord[0]);
          }
        #endif
        for (int i = 0; i < 8; i += 2) lit *= 1.0 - 0.75 * wireShade(vObj, uRig[i], uRig[i + 1]);
        diffuseColor.rgb *= 0.78 + 0.22 * lit;
        totalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, 0.8, 0.54) * uGlow * lit * max(-dot(normal, (viewMatrix * vec4(uSunDir, 0.0)).xyz), 0.0);`,
    });
    const o = new Mesh(grid(20, small ? 24 : 36, f), m); o.userData.keep = true; g.add(o);
    return (i, j) => { const [x, y, z] = f(i, j); return V(x, y, z); };
  };
  // Texture x runs from the front edge to the back edge, and y from foot to head.
  const cloth = ({ battens, reefs, number }) => (c, w, h) => {
    c.fillStyle = '#f5efe0'; c.fillRect(0, 0, w, h);
    // The mainsail is darker where it tucks in behind the mast and down to the boom.
    if (number) for (const [x, y, k] of [[w * 0.09, 0, 0.3], [0, -h * 0.05, 0.22]]) { const t = y ? c.createLinearGradient(0, h, 0, h + y) : c.createLinearGradient(0, 0, x, 0); t.addColorStop(0, `rgba(58,48,30,${k})`); t.addColorStop(1, 'rgba(58,48,30,0)'); c.fillStyle = t; c.fillRect(0, 0, w, h); }
    speck(c, w, h, 26000, '120,110,85', 0.07, 4);
    const Y = (t) => h * (1 - t), seam = (y, a, lw) => { c.strokeStyle = `rgba(70,72,66,${a})`; c.lineWidth = lw; c.beginPath(); c.moveTo(0, y); c.quadraticCurveTo(w / 2, y + 44, w, y); c.stroke(); };
    for (let i = 1; i < 11; i++) { const y = Y(i / 11); c.fillStyle = `rgba(255,250,236,${i % 2 ? 0.22 : 0})`; c.fillRect(0, y, w, h / 11); seam(y, 0.34, 2.4); seam(y + 11, 0.16, 1.6); }
    // Layered patches in the corners.
    const patch = (x, y, r) => { for (let k = 4; k > 0; k--) { c.fillStyle = 'rgba(196,178,138,.17)'; c.beginPath(); c.arc(x, y, (r * k) / 4, 0, 7); c.fill(); c.strokeStyle = 'rgba(90,80,58,.3)'; c.lineWidth = 2; c.stroke(); } };
    patch(0, h, 330); patch(w, h, 380); c.save(); c.scale(1, 0.4); patch(0, 0, 900); patch(w, 0, 900); c.restore();
    // Edge tapes.
    c.fillStyle = 'rgba(176,160,124,.36)'; c.fillRect(0, 0, 26, h); c.fillRect(w - 24, 0, 24, h); c.fillRect(0, h - 22, w, 22);
    for (const [t, l] of battens) { const y = Y(t); c.fillStyle = 'rgba(205,190,152,.3)'; c.fillRect(w * (1 - l), y - 11, w * l, 22); c.strokeStyle = 'rgba(84,76,56,.26)'; c.lineWidth = 2; c.strokeRect(w * (1 - l), y - 11, w * l, 22); }
    for (const t of reefs) { const y = Y(t); c.fillStyle = 'rgba(178,162,126,.3)'; c.fillRect(0, y - 10, w, 20); for (let k = 1; k < 9; k++) { c.fillStyle = '#6d5a34'; c.beginPath(); c.arc((w * k) / 9, y, 7, 0, 7); c.fill(); c.strokeStyle = '#d8ccae'; c.lineWidth = 6; c.beginPath(); c.moveTo((w * k) / 9, y); c.lineTo((w * k) / 9 + 5, y + 74); c.stroke(); } }
    if (number) { c.fillStyle = '#c23a28'; c.font = '900 330px "Archivo", sans-serif'; c.textAlign = 'center'; c.save(); c.translate(w * 0.47, h * 0.5); c.scale(-1, 0.6); c.fillText(number, 0, 0); c.restore(); }
  };
  const relief = (battens) => (c, w, h) => {
    c.fillStyle = '#808080'; c.fillRect(0, 0, w, h);
    for (let i = 1; i < 11; i++) { c.strokeStyle = 'rgba(200,200,200,.8)'; c.lineWidth = 6; c.beginPath(); c.moveTo(0, h * (1 - i / 11)); c.quadraticCurveTo(w / 2, h * (1 - i / 11) + 22, w, h * (1 - i / 11)); c.stroke(); }
    for (const [t, l] of battens) { c.fillStyle = 'rgba(190,190,190,.7)'; c.fillRect(w * (1 - l), h * (1 - t) - 7, w * l, 14); }
    for (let i = 0; i < 260; i++) { c.fillStyle = `rgba(${Math.random() > 0.5 ? 255 : 0},${Math.random() > 0.5 ? 255 : 0},128,.025)`; c.beginPath(); c.ellipse(Math.random() * w, Math.random() * h, 30 + Math.random() * 120, 8 + Math.random() * 22, Math.random() * 3, 0, 7); c.fill(); }
  };
  const mainB = [[0.24, 0.46], [0.45, 0.52], [0.65, 0.62], [0.83, 0.985]];
  const headM = mast(TOP - 0.16).add(V(-0.05, 0, 0)), tackM = goose.clone().add(V(-0.02, 0.1, 0)), clewM = end.clone().add(V(0.07, 0.085, 0));
  const main = sail((t) => tackM.clone().lerp(headM, t), (t) => clewM.clone().lerp(headM.clone().add(V(-0.09, 0, 0.01)), t).add(V(-Math.sin(Math.PI * t ** 0.9) * 0.17, 0, 0)), 0.115, 0.2, cloth({ battens: mainB, reefs: [0.17], number: '28' }), relief(mainB));
  // The jib runs exactly up the forestay and stops short of the mast.
  const stay = (y) => V(3.44, 1.07).lerp(hounds, (y - 1.07) / (hounds.y - 1.07)), headJ = stay(5.4), clewJ = V(1.08, 1.42, 0.55);
  const jib = sail((t) => stay(mix(tackJ.y + 0.1, headJ.y, t)), (t) => clewJ.clone().lerp(headJ.clone().add(V(-0.05, 0, 0.01)), t).add(V(Math.sin(Math.PI * t) * 0.09, 0, 0)), 0.125, 0.24, cloth({ battens: [], reefs: [] }), relief([]));
  if (!small) for (let k = 0; k < 11; k++) thin(add(ring(0.02, 0.006, 4, 10), brass, stay(mix(1.3, 5.3, k / 10)).toArray(), [0, 0.4, 0]));
  if (!small) for (let k = 0; k < 3; k++) for (const face of [0, 1]) thin(add(grid(6, 1, (i, q) => { const j = face ? 1 - q : q, p = jib(0.22 + k * 0.24 + (j - 0.5) * 0.004, 0.1 + i * mix(0.075, 0.13, k / 2)); return [p.x, p.y, p.z + 0.012]; }), k % 2 ? ropeNavy : ropeRed));

  /* running rigging */
  const sag = (a, b, d, r, m) => thin(add(rod([a, a.clone().lerp(b, 0.5).add(V(0, -d, 0)), b], r, { n: 6 }), m));
  // Mainsheet: a block and tackle down to a track behind the cockpit.
  const sheetTop = goose.clone().lerp(end, 0.9).add(V(0, -0.05, 0)), sheetLow = V(-1.86, 0.88, 0.2);
  add(new BoxGeometry(0.035, 0.025, 1.0), alloy, [-1.86, 0.855, 0]);
  for (const [k, p] of [[0, sheetTop], [1, sheetLow]]) { add(new CylinderGeometry(0.036, 0.036, 0.03, 18), dark, [p.x, p.y + (k ? 0.045 : -0.02), p.z], [Math.PI / 2, 0, 0]); }
  for (const d of [-0.026, 0, 0.026]) line(sheetTop.clone().add(V(d, -0.03, 0)), sheetLow.clone().add(V(d, 0.05, 0)), 0.0085, rope);
  sag(sheetLow.clone().add(V(0, 0.05, 0)), V(-1.5, 0.97, C.w + 0.05), 0.05, 0.0085, rope);
  // Jib sheets, vang, topping lift and halyards.
  sag(clewJ.clone().add(V(-0.02, 0, 0)), V(0.3, 0.86, 0.86), 0.06, 0.0075, rope); sag(V(0.3, 0.86, 0.86), V(-0.98, 0.97, C.w + 0.09), 0.02, 0.0075, rope); add(new CylinderGeometry(0.032, 0.032, 0.03, 16), dark, [0.3, 0.86, 0.86], [Math.PI / 2, 0, 0]);
  line(goose.clone().lerp(end, 0.3).add(V(0, -0.04, 0)), mast(1.2).add(V(-0.06, 0, 0)), 0.0085, rope);
  line(end.clone().add(V(-0.02, 0.03, 0)), crown, 0.004, wire);
  for (const [z, m] of [[0.055, rope], [0.075, ropeNavy]]) line(mast(1.35).add(V(0.02, 0, z)), mast(TOP - 0.4).add(V(0.02, 0, z * 0.6)), 0.0062, m);
  if (!small) for (let k = 0; k < 3; k++) thin(add(ring(0.075, 0.011, 5, 20), k % 2 ? ropeNavy : rope, [mx - 0.02 + k * 0.012, 1.4 - k * 0.012, 0.085 + k * 0.014], [0, 0.1, 0], [0.62, 1.25, 1]));
  // Ropes left coiled on deck.
  if (!small) for (let k = 0; k < 3; k++) thin(add(ring(0.1 - k * 0.018, 0.013, 5, 22), rope, [2.62, 0.945 + k * 0.012, 0.12], [Math.PI / 2, 0.02, 0]));

  // Reads as the shade where things meet the deck.
  const shade = new MeshBasicMaterial({ color: '#1c130c', transparent: true, opacity: 0.55, depthWrite: false, side: DoubleSide, alphaMap: texture(128, 128, (c, w, h) => { c.filter = 'blur(12px)'; c.fillStyle = '#000'; c.fillRect(0, 0, w, h); c.fillStyle = '#fff'; c.fillRect(22, 22, w - 44, h - 44); }, false) });
  const deckY = (x, z) => { const [b, top] = at(x); return top - 0.045 + 0.03 * (1 - (z / b) ** 2); };
  for (const [x, z, w, d] of [[px, pz, 0.72, 0.8], [0.4, 0, 2.5, 1.32], [-2.62, -0.38, 0.56, 0.56]]) { const o = thin(add(grid(10, 8, (i, j) => { const u = x + (i - 0.5) * w, q = z + (j - 0.5) * d; return [u, deckY(u, q) + 0.006, q, i, j]; }), shade)); o.renderOrder = 1; }
  // The same in thin strips: inside the toe rail, along the cockpit sides, and in the corners of its floor. Dark at the edge, gone at the other side.
  const strip = (f) => { const o = thin(add(grid(24, 1, (i, j) => [...f(i, j), 0.5, 0.5 + j * 0.42]), shade)); o.renderOrder = 1; };
  for (const s of [-1, 1]) {
    strip((i, j) => { const x = mix(-3.18, 3.3, i), z = Math.max(0, at(x)[0] * 0.96 - j * 0.11); return [x, deckY(x, z) + 0.005, s * z]; });
    strip((i, j) => { const x = mix(C.a - 0.12, C.b, i), z = C.w + 0.045 + j * 0.12; return [x, deckY(x, z) + 0.005, s * z]; });
    strip((i, j) => [mix(C.a, C.b, i), C.floor + 0.02, s * (C.w - 0.26 - j * 0.14)]);
    strip((i, j) => [mix(C.a, C.b, i), C.seat + 0.022, s * (C.w - 0.02 - j * 0.1)]);
  }

  /* diver-down flag, laced to the backstay and streaming aft */
  const flagTex = paint(512, 360, (c, w, h) => { c.fillStyle = '#d5301f'; c.fillRect(0, 0, w, h); c.strokeStyle = '#fff'; c.lineWidth = 84; c.beginPath(); c.moveTo(-40, -28); c.lineTo(w + 40, h + 28); c.stroke(); c.fillStyle = 'rgba(90,20,10,.35)'; c.fillRect(w - 5, 0, 5, h); c.fillStyle = '#efe6d2'; c.fillRect(0, 0, 14, h); });
  const flagMat = new ShaderMaterial({
    side: DoubleSide, uniforms: { ...shared, map: { value: flagTex } },
    vertexShader: /* glsl */ `
      uniform float uTime; varying vec2 vUv; varying float vS;
      void main() {
        vUv = uv; vec3 p = position; float k = uv.x;
        p.z += sin(k * 8.0 - uTime * 5.0 + uv.y) * 0.085 * k; p.y += cos(k * 5.0 - uTime * 4.0) * 0.03 * k - 0.07 * k * k;
        vS = cos(k * 8.0 - uTime * 5.0 + uv.y) * min(1.0, k * 2.0);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D map; varying vec2 vUv; varying float vS;
      void main() {
        gl_FragColor = vec4(texture(map, vUv).rgb * (0.84 + 0.22 * vS), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const lash = (y) => split.clone().lerp(crown, (y - split.y) / (crown.y - split.y)), f0 = lash(3.13), f1 = lash(3.71);
  const flag = add(grid(26, 8, (i, j) => { const p = f0.clone().lerp(f1, j); return [p.x - i * 0.86, p.y, p.z + i * 0.2, i, j]; }), flagMat); flag.userData.thin = flag.userData.keep = true;

  for (const part of [g, wheels, keel]) bake(part);
  const hosePort = new Group(); hosePort.position.set(px - 0.27, py + 0.17, pz + 0.12); g.add(hosePort);
  // Ripples blur the small fittings away and the hull hides the deck, so the water does not reflect them.
  g.traverse((o) => { o.userData.dry = (o.userData.thin && !o.userData.keep) || o.material === deckMat; });
  return { group: g, hosePort, keel, wheels };
}
