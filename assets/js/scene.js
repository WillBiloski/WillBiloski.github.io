// Puts the dive together: camera, light, the diver's path, and his air hose.
import {
  WebGLRenderer, Scene, PerspectiveCamera, Group, Mesh, BufferGeometry, Float32BufferAttribute, DynamicDrawUsage, Color, Vector3,
  SphereGeometry, PlaneGeometry, CylinderGeometry, MeshBasicMaterial, MeshStandardMaterial, ShaderMaterial, PMREMGenerator,
  DirectionalLight, HemisphereLight, SpotLight, NeutralToneMapping, SRGBColorSpace, PCFShadowMap, BackSide, DoubleSide, AdditiveBlending,
  WebGLRenderTarget, HalfFloatType,
} from '../vendor/vendor.js';
import { makeSea, shared, wet } from './sea.js';
import { makeIsland } from './island.js';
import { makeDiver, makeSeabed, POSES, applyPose } from './models.js';
import { makeBoat, WL, beamAt } from './boat.js';
import { Passersby, SpellingSchool, Giants, Bubbles, Silt, makePlankton } from './life.js';
import { Splash } from './splash.js';
import { Pointer } from './swim.js';

const FOV = 32;
const TAN = Math.tan((FOV * Math.PI) / 360);
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const mix = (a, b, t) => a + (b - a) * t;
const TAU = Math.PI * 2;
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };

// Scroll positions, in screen heights, of the beats of the jump.
const JUMP = { crouch: 0.05, spring: 0.17, water: 0.6, settle: 1.35, cam: 1.15 };
// Height of the diver's hips above the soles of his boots.
const HIPS = 1.005;
// How far back he stands on the deck.
const DECK = -0.48;

function studio(renderer) {
  const s = new Scene();
  const add = (w, h, x, y, z, c, k) => {
    const m = new Mesh(new PlaneGeometry(w, h), new MeshBasicMaterial({ color: new Color(c).multiplyScalar(k), side: DoubleSide }));
    m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m);
  };
  s.add(new Mesh(new SphereGeometry(20, 24, 16), new MeshBasicMaterial({ color: '#1d4a44', side: BackSide })));
  add(9, 9, 0, 11, 2, '#f2fff8', 5.5);
  add(3, 10, -10, 2, 5, '#ffe2bd', 4.2);
  add(2, 9, 10, 1, 3, '#a9e6d6', 2.4);
  add(5, 1.6, 2, 2.5, 11, '#ffffff', 1.8);
  add(20, 20, 0, -12, 0, '#0a2a2a', 1);
  const pm = new PMREMGenerator(renderer);
  const t = pm.fromScene(s, 0.02).texture;
  pm.dispose();
  return t;
}

export function createScene(canvas, { small, still }) {
  const renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = NeutralToneMapping;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = PCFShadowMap;
  const scene = new Scene();
  scene.environment = studio(renderer);
  const camera = new PerspectiveCamera(FOV, 1, 0.5, 120);

  const sea = makeSea(); scene.add(sea);
  const boat = makeBoat(small); scene.add(boat.group);
  const diver = makeDiver(small); scene.add(diver.group);
  const seabed = makeSeabed(0, small); scene.add(seabed);
  const island = makeIsland(small); scene.add(island);

  // Above water the light comes from the sun in the sky, lifted so shadows stay short, with a soft fill from the front.
  // Below, the two swap sides so his face stays lit.
  const sky = sea.material.uniforms.uSun.value;
  const SUN = [new Vector3(sky.x - 0.22, 0.5, sky.z + 0.25).normalize(), new Vector3(-4, 7, 6).normalize()];
  const FILL = [new Vector3(2.5, 3.5, 9), new Vector3(3, 5, -6)], FILL_C = [new Color('#f2ead9'), new Color('#9fe8d2')];
  const sun = new DirectionalLight('#fff0d8', 3); scene.add(sun, sun.target);
  const back = new DirectionalLight('#9fe8d2', 1.2); scene.add(back);
  const hemi = new HemisphereLight('#dff5ea', '#0d3b38', 0.7); scene.add(hemi);
  const lampLight = new SpotLight('#ffd9a0', 0, 16, 0.55, 0.8, 1.4);
  scene.add(lampLight, lampLight.target);

  // Both lights always cast shadows, because switching that on or off rebuilds every shader. They are paused when out of view instead.
  const shadows = (light, size, radius, bias, normalBias) => {
    light.castShadow = true;
    Object.assign(light.shadow, { autoUpdate: false, intensity: 0, radius, bias, normalBias });
    light.shadow.mapSize.setScalar(small ? size / 2 : size);
  };
  shadows(sun, 2048, 2.5, -0.0004, 0.018);
  shadows(lampLight, 1024, 2.5, -0.0008, 0.01);
  // The lamp shines from inside its own housing, so nothing this close to it blocks the light.
  lampLight.shadow.camera.near = 0.75;
  const solid = (group, skip = []) => group.traverse((o) => {
    if (!o.isMesh || o.userData.thin) return;
    let q = o; while (q && !skip.includes(q)) q = q.parent;
    if (!q) o.castShadow = o.receiveShadow = true;
  });
  solid(boat.group); solid(diver.group, [diver.lamp]); solid(seabed, [seabed.userData.sand, seabed.userData.glass]);
  seabed.userData.sand.receiveShadow = true;

  // The visible beam of the helmet lamp.
  const beamGeo = new CylinderGeometry(0.05, 1.15, 5, 40, 1, true); beamGeo.translate(0, -2.5, 0); beamGeo.rotateX(-Math.PI / 2);
  const beam = new Mesh(beamGeo, new ShaderMaterial({
    transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide, uniforms: { uOn: shared.uLamp },
    vertexShader: 'varying float vK; varying vec3 vN, vV; void main() { vK = position.z / 5.0; vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }',
    fragmentShader: `uniform float uOn; varying float vK; varying vec3 vN, vV;
      void main() { float f = pow(abs(dot(normalize(vN), normalize(vV))), 1.6); float a = uOn * f * 0.2 * pow(1.0 - vK, 1.7); gl_FragColor = vec4(vec3(1.0, 0.82, 0.55) * a, a);
        #include <colorspace_fragment>
      }`,
  }));
  beam.position.set(0, 0.03, 0.08); diver.lamp.add(beam);

  /* air hose: a tube rebuilt every frame between the helmet and the pump. Its last few rings lie over the stern. */
  const HN = 72, HR = 7, HB = 12;
  const hoseGeo = new BufferGeometry();
  const hp = new Float32BufferAttribute(new Float32Array(HN * HR * 3), 3).setUsage(DynamicDrawUsage);
  const hn = new Float32BufferAttribute(new Float32Array(HN * HR * 3), 3).setUsage(DynamicDrawUsage);
  const hi = [];
  for (let i = 0; i < HN - 1; i++) for (let j = 0; j < HR; j++) {
    const a = i * HR + j, b = i * HR + ((j + 1) % HR), c = a + HR, d = b + HR;
    hi.push(a, b, c, b, d, c);
  }
  hoseGeo.setAttribute('position', hp); hoseGeo.setAttribute('normal', hn); hoseGeo.setIndex(hi);
  const hose = new Mesh(hoseGeo, wet(new MeshStandardMaterial({ color: '#cf4a2c', roughness: 0.55, side: DoubleSide })));
  hose.frustumCulled = false; hose.castShadow = hose.receiveShadow = true; scene.add(hose);

  // The boat, diver and hose are drawn a second time for the water to reflect. They and the lights share a layer of their own.
  // The picture keeps smaller copies of itself (1008 blends between them), so where a ripple squeezes it, fine rigging blurs instead of turning to noise.
  const mirror = { target: small ? null : new WebGLRenderTarget(2, 2, { type: HalfFloatType, generateMipmaps: true, minFilter: 1008 }), cam: new PerspectiveCamera(), layer: 1 };
  mirror.cam.layers.set(mirror.layer);
  // Anything tiny is left out: the ripples blur it away, and each part costs about the same to draw whatever its size.
  for (const g of [boat.group, diver.group, hose, island, sun, back, hemi, lampLight]) g.traverse((o) => { if (!o.userData.dry && !(o.isMesh && o.geometry.index?.count < 600)) o.layers.enable(mirror.layer); });
  if (mirror.target) sea.material.uniforms.uMirror.value = mirror.target.texture;
  // What to give up on slow machines, in order: 1 the reflection, 2 half the plants and passing fish and some of the splash, 3 the shadows.
  let cuts = small ? 1 : 0, share = 1;

  const passers = new Passersby(scene, small);
  const school = new SpellingSchool(scene, small);
  const giants = new Giants(scene, small);
  const bubbles = new Bubbles(scene);
  const splash = new Splash(scene, bubbles.uPx, sea, small), silt = new Silt(scene, bubbles.uPx);
  scene.add(makePlankton(bubbles.uPx, small ? 260 : 520));

  const ctx = { visW: 1, visH: 1, camZ: 11, camY: 0, floorY: -90, px: 999, py: 999, school: { near: false, active: false, x: 0, y: 0, w: 5, h: 1.5, free: 0, words: [] }, quiet: { on: 0, x: 0, y: 0, w: 1, h: 1 }, diver: { x: 0, y: 0 }, pointer: new Pointer() };
  const L = { W: 1, H: 1, wide: true, max: 1, stops: [] };
  const P = { ...POSES.stand };
  const body = { low: 0, high: 0, x: 0, z: 0, up: 0, head: new Vector3() }, calm = {}; // for the splash
  const d = { x: 0, y: 0, z: 0, vx: 0, vy: 0, lastX: null, lastY: null, kick: 0, cue: 0, pump: 0, word: '', walk: still ? 1 : 0 };
  diver.group.rotation.order = 'YXZ';
  let time = 0;

  const camAt = (s) => {
    const { wide } = L;
    const z1 = wide ? 11 : 15, z0 = wide ? 13.4 : 20;
    const v1 = 2 * TAN * z1;
    const k = clamp(s / JUMP.cam), y0 = wide ? 1.5 : 1.9, y1 = wide ? -1.7 : -2.2;
    let y;
    if (s < JUMP.cam) {
      const m1 = -v1 * JUMP.cam, k2 = k * k, k3 = k2 * k;
      y = (2 * k3 - 3 * k2 + 1) * y0 + (-2 * k3 + 3 * k2) * y1 + (k3 - k2) * m1;
    } else y = y1 - (s - JUMP.cam) * v1;
    return { y, z: mix(z0, z1, smooth(0, 1.1, s)) };
  };

  // Where the diver hangs in the frame, blended between sections.
  const anchor = (scroll) => {
    const f = scroll + L.H * 0.5;
    let a = { ...L.stops[0] };
    // How much each section has the diver's attention.
    const on = { [a.id]: 1 };
    for (let i = 1; i < L.stops.length; i++) {
      // Some stops start late, so text above can clear before the diver crosses the page.
      const s = L.stops[i], t = smooth(s.top + L.H * s.from, s.top + L.H * s.to, f);
      if (t <= 0) break;
      a = { x: mix(a.x, s.x, t), y: mix(a.y, s.y, t), yaw: mix(a.yaw, s.yaw, t) };
      for (const k in on) on[k] *= 1 - t;
      on[s.id] = t;
    }
    a.on = on;
    return a;
  };

  function resize(layout) {
    Object.assign(L, layout);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, small ? 1.6 : 1.75) * (layout.quality || 1));
    renderer.setSize(L.W, L.H, false);
    mirror.target?.setSize(Math.ceil(L.W * renderer.getPixelRatio() / 2), Math.ceil(L.H * renderer.getPixelRatio() / 2));
    camera.aspect = L.W / L.H;
    const end = camAt(L.max / L.H), v = 2 * TAN * end.z;
    ctx.floorY = end.y - v * (L.wide ? 0.33 : 0.37);
    shared.uFloorY.value = ctx.floorY;
    seabed.position.y = ctx.floorY;
    seabed.userData.arrange(L.wide);
    seabed.userData.place(L.wide ? 0.3 : -0.5, 0.07, L.wide ? 1.15 : 0.7);
    // In the gap between the buttons and the diver, or at the left edge on a phone.
    island.position.set(L.wide ? -7.6 : -10.8, 0, -80);
    const s = L.wide ? 0.93 : 0.565;
    boat.group.scale.setScalar(s);
    boat.group.position.set(L.wide ? Math.min(2.7, 7.7 * camera.aspect * 0.24) : 0.6, 0, L.wide ? -0.6 : -0.52);
    sea.material.uniforms.uBoat.value.set(boat.group.position.x, boat.group.position.z, s);
    bubbles.uPx.value = (L.H * renderer.getPixelRatio()) / (2 * TAN);
    school.plan(layout.words, layout.box);
  }

  // Points the sun's shadows have to cover. On the boat: rails, bow and anchor, ladder, keel, boom, and mast.
  const REACH = [[-3.3, 1.26, -0.6], [-3.3, -0.58, -0.6], [-3.3, 0.8, 0.62], [-1, 1.25, -1.08], [-1, 1.25, 1.08], [1.2, 1.3, 1], [3.75, 0.8, 0.14], [3.6, 1.58, 0], [-0.9, -1.42, 0.1], [0.6, -1.42, 0.1], [-3, -0.92, 0], [-1.8, 1.72, 0.6], [0.66, 6.12, 0], [2.2, 3.4, 0.6]];
  // On the diver, whose size and jump don't follow the boat's: how far along the jump, room to the side, height, and depth from where he stands.
  const ARC = [[0, 0.4, 3, -0.4], [0, 0.4, 3, 0.4], [0.4, -0.75, 3.7, 0.7], [0.4, -0.4, 3.7, -0.1], [1, -0.6, 2.3, 1.1], [1, -0.6, -1.2, 1.1]];
  const axX = new Vector3(), axY = new Vector3(), UP = new Vector3(0, 1, 0), mid = new Vector3();
  function aimSun(dir) {
    const g = boat.group, far = 14, cam = sun.shadow.camera, s = g.scale.x, leap = L.wide ? 1.5 : 0.7;
    mid.set(g.position.x, 2.2 * s, g.position.z);
    sun.target.position.copy(mid); sun.position.copy(mid).addScaledVector(dir, far);
    // Fit the shadow camera tightly, seen from the sun.
    axX.crossVectors(UP, dir).normalize(); axY.crossVectors(dir, axX);
    let l = 1e3, r = -1e3, b = 1e3, t = -1e3, n = 1e3, f = -1e3;
    const fit = () => {
      const u = tmp.dot(axX), v = tmp.dot(axY), w = far - tmp.dot(dir);
      l = Math.min(l, u); r = Math.max(r, u); b = Math.min(b, v); t = Math.max(t, v); n = Math.min(n, w); f = Math.max(f, w);
    };
    for (const [x, y, z] of REACH) { tmp.set(x * s, (y - 2.2) * s, z * s); fit(); }
    for (const [k, x, y, z] of ARC) { tmp.set(-2.93 * s - leap * k + x, y - mid.y, DECK - g.position.z + z); fit(); }
    Object.assign(cam, { left: l - 0.22, right: r + 0.22, bottom: b - 0.22, top: t + 0.22, near: n - 0.4, far: f + 0.4 });
    cam.updateProjectionMatrix();
  }

  // Draws the reflection with the main camera flipped to the far side of the surface, leaving out anything below the waterline.
  function drawMirror() {
    const y = camera.position.y, m = mirror.cam, e = m.projectionMatrix.copy(camera.projectionMatrix).elements;
    m.position.set(0, -y, camera.position.z);
    e[9] = -e[9]; // the lens shift flips too
    // Tilt the near plane until it lies along the surface.
    const w = 0.004 - y, k = 2 / ((1 + e[9]) / e[5] + (w * (1 + e[10])) / e[14]);
    e[2] = 0; e[6] = k; e[10] = 1; e[14] = k * w;
    m.projectionMatrixInverse.copy(m.projectionMatrix).invert();
    renderer.setClearColor(0, 0); renderer.setRenderTarget(mirror.target);
    renderer.render(scene, m);
    renderer.setRenderTarget(null); renderer.setClearColor(0, 1);
  }

  const pA = new Vector3(), pB = new Vector3(), tmp = new Vector3(), T = new Vector3(), S = new Vector3(), U = new Vector3(), Z = new Vector3(0, 0, 1);
  const line = Array.from({ length: HN }, () => new Vector3()), over = [0, 1, 2].map(() => new Vector3());
  // Where it crosses the stern, on the boat.
  const STERN = [[-3.29, 0.55, 0.06], [-3.31, 1.02, 0.07], [-2.95, 0.72, 0.1]];

  function drawHose() {
    diver.hoseEnd.getWorldPosition(pA); boat.hosePort.getWorldPosition(pB);
    // With him in the water it comes up behind the stern, over the edge, and along the deck to the pump. On deck it hangs straight from it.
    for (let k = 0; k < 3; k++) boat.group.localToWorld(over[k].set(...STERN[k]));
    const wet_ = 1 - smooth(0.6, 1.5, pA.y - over[1].y); for (const q of over) q.lerp(pB, 1 - wet_);
    const total = over[0].y - pA.y, M = HN - HB;
    const long = Math.max(total, 0.01), vis = Math.min(long, ctx.camY + ctx.visH - pA.y + 2);
    const deep = smooth(1.2, 5, total), wob = still ? 0 : time;
    for (let i = 0; i < M; i++) {
      const t = (i / (M - 1)) ** 1.25, h = t * vis;
      // Shallow: a slack line. Deep: a long, slow snake back to the boat.
      const q = line[i].lerpVectors(pA, over[0], t);
      q.y -= Math.sin(Math.PI * t) * 0.55; q.x -= Math.sin(Math.PI * t) * 0.18;
      if (deep > 0) {
        const f = mix((1 - Math.exp(-h * 0.07)) / (1 - Math.exp(-long * 0.07)), 1, smooth(long - 3, long - 0.8, h));
        const w = (1 - Math.exp(-h * 0.8)) * (1 - smooth(long - 2.5, long, h));
        tmp.set(mix(pA.x, over[0].x, f) + (Math.sin(h * 0.62 + wob * 0.45 + 0.6) * 0.42 + Math.sin(h * 1.7 - wob * 0.6) * 0.09) * w,
          pA.y + h, mix(pA.z, over[0].z, f) - (0.55 + Math.sin(h * 0.5 + wob * 0.3) * 0.3) * w);
        q.lerp(tmp, deep);
      }
    }
    for (let i = M; i < HN; i++) {
      const t = (i - M + 1) / HB, u = 1 - t;
      line[i].copy(over[0]).multiplyScalar(u * u * u).addScaledVector(over[1], 3 * u * u * t).addScaledVector(over[2], 3 * u * t * t).addScaledVector(pB, t * t * t);
    }
    // Ease the bend where the two halves meet.
    for (let k = 0; k < 6; k++) for (let i = M - 4; i < M + 4; i++) line[i].lerp(tmp.addVectors(line[i - 1], line[i + 1]).multiplyScalar(0.5), 0.5);
    for (let i = 0; i < HN; i++) {
      T.subVectors(line[Math.min(i + 1, HN - 1)], line[Math.max(i - 1, 0)]).normalize();
      S.crossVectors(T, Z).normalize(); U.crossVectors(S, T);
      for (let j = 0; j < HR; j++) {
        const a = (j / HR) * Math.PI * 2, c = Math.cos(a), k = Math.sin(a), o = i * HR + j, r = 0.027;
        const nx = S.x * c + U.x * k, ny = S.y * c + U.y * k, nz = S.z * c + U.z * k;
        hp.setXYZ(o, line[i].x + nx * r, line[i].y + ny * r, line[i].z + nz * r); hn.setXYZ(o, nx, ny, nz);
      }
    }
    hp.needsUpdate = hn.needsUpdate = true;
  }

  const blend = (a, b, t) => { for (const k in P) P[k] = mix(a[k], b[k], t); };
  const lean = (b, t) => { for (const k in P) P[k] = mix(P[k], b[k], t); };

  // Works out what the camera sees at a scroll position. Runs before anything is placed on screen.
  function aim(scroll) {
    const cam = camAt(scroll / L.H);
    ctx.camY = cam.y; ctx.camZ = cam.z; ctx.visH = 2 * TAN * cam.z; ctx.visW = ctx.visH * camera.aspect;
    return cam;
  }

  function update(dt, scroll, input) {
    time += dt;
    const s = scroll / L.H, cam = aim(scroll);
    shared.uTime.value = time;
    camera.position.set(0, cam.y, cam.z);
    // Drop the horizon to give the sky, and the name on it, more room.
    const shift = (L.wide ? 0.15 : 0.17) * (1 - smooth(0.15, 1.1, s));
    camera.setViewOffset(L.W, L.H, 0, -shift * L.H, L.W, L.H);
    camera.updateMatrixWorld();
    shared.uCam.value.copy(camera.position);
    shared.uGlass.value = cam.z - 5;
    sea.material.uniforms.uPV.value.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    sea.material.uniforms.uInvPV.value.copy(sea.material.uniforms.uPV.value).invert();
    ctx.px = input.x * ctx.visW * 0.5; ctx.pointer.update(dt, input, ctx);

    // Boat, riding the same waves as the waterline.
    const bob = still ? 0 : 1, bs = boat.group.scale.x;
    // It rocks a little more after a splash. He only feels that while he stands on it.
    const sway = splash.sway, ride = Math.sin(time * 0.9) * 0.05 * bob, felt = ride + sway.y * (1 - smooth(JUMP.crouch, JUMP.spring, s));
    boat.group.position.y = ride + sway.y; boat.group.rotation.z = Math.sin(time * 0.72 + 1) * 0.018 * bob + sway.roll; boat.group.rotation.x = 0.05 + Math.sin(time * 0.6) * 0.025 * bob + sway.pitch;
    // Gone for good once the keel is above the top of the view.
    boat.group.visible = cam.y + TAN * (cam.z + 1.8) > -1.7 * bs; island.visible = cam.y > -0.9;
    // Where the water stands on her side, for the line of foam: it moves as she bobs and rolls.
    if (cam.y > 0) WL.forEach((x, i) => { sea.material.uniforms.uHull.value[i] = beamAt(x, 0.9 * boat.group.rotation.x - boat.group.position.y / bs - x * boat.group.rotation.z); });
    // From above, the keel would show as a loose red block under the waterline, so it grows in as the camera goes down.
    boat.keel.scale.y = Math.max(0.01, smooth(0.67, 0.84, s)); boat.keel.visible = s > 0.67;

    /* diver */
    const an = anchor(scroll);
    const deck = { x: boat.group.position.x - 2.93 * bs, y: 0.72 * bs + HIPS + felt, z: DECK };
    const leapX = L.wide ? 1.5 : 0.7, float = still ? 0 : 1;
    // On the seabed he lands a few steps short of the bottle, then walks over to it.
    const far = (L.wide ? 1.15 : 0.5) * (an.on.contact || 0);
    const hang = { x: an.x * ctx.visW + far * (1 - smooth(0, 1, d.walk)) + (Math.sin(time * 0.33) * 0.16 + Math.sin(time * 0.81 + 2) * 0.05) * float * (1 - (an.on.contact || 0)), y: cam.y + an.y * ctx.visH + (Math.sin(time * 0.7) * 0.11 + Math.sin(time * 1.3 + 1) * 0.03) * float, z: 0.2 };
    const footing = ctx.floorY + HIPS + 0.02;
    const landing = smooth(1.5, 0, cam.y + an.y * ctx.visH - footing);
    let yaw;
    if (s < JUMP.spring) {
      const k = smooth(JUMP.crouch, JUMP.spring, s);
      Object.assign(d, { x: deck.x, y: deck.y - 0.3 * Math.sin(k * Math.PI * 0.5), z: deck.z }); blend(POSES.stand, POSES.crouch, k); yaw = -1.25;
    } else if (s < JUMP.water) {
      const u = (s - JUMP.spring) / (JUMP.water - JUMP.spring), y0 = deck.y - 0.3;
      d.x = deck.x - leapX * u; d.y = y0 + (0.1 - y0) * u + 4 * 1.15 * u * (1 - u); d.z = mix(deck.z, 0.2, u);
      blend(POSES.crouch, POSES.leap, smooth(0, 0.3, u)); lean(POSES.plunge, smooth(0.5, 0.95, u)); yaw = mix(-1.25, -0.55, u);
    } else {
      const w = smooth(JUMP.water, JUMP.settle, s), ex = deck.x - leapX;
      d.x = mix(ex, hang.x, w); d.y = mix(0.1 - (s - JUMP.water) * ctx.visH * 0.62, hang.y, w); d.z = 0.2;
      blend(POSES.plunge, POSES.sink, smooth(0.72, 1.3, s)); yaw = mix(-0.55, an.yaw + (Math.sin(time * 0.21) * 0.34 + Math.sin(time * 0.57 + 1) * 0.1) * float, w);
    }
    d.y = Math.max(d.y, footing);

    // How fast he is moving, smoothed so a jerky scroll wheel still looks like swimming.
    if (d.lastY == null) { d.lastY = d.y; d.lastX = d.x; }
    const rate = (v) => clamp(v / Math.max(dt, 0.008), -14, 14), ease = Math.min(1, dt * 5);
    if (still) d.vy = d.vx = 0;
    else { d.vy += (rate(dt > 0 ? d.lastY - d.y : 0) - d.vy) * ease; d.vx += (rate(dt > 0 ? d.x - d.lastX : 0) - d.vx) * ease; }
    d.lastY = d.y; d.lastX = d.x;
    const wet_ = smooth(0.8, 1.35, s), land = landing * wet_, free = wet_ * (1 - land);
    const down = smooth(0.6, 6, d.vy), up = smooth(0.6, 5, -d.vy), effort = clamp(Math.hypot(d.vx * 1.6, d.vy) / 6);

    // Going in: one slow somersault, tucked, that opens out as he rights himself.
    const roll = still ? 0 : smooth(0.66, 1.24, s);
    lean(POSES.tuck, Math.sin(roll * Math.PI) ** 0.7 * 0.9);

    if (float) {
      const on = an.on, t = time, big = free * (1 - effort * 0.8);
      // The sections he passes catch his attention.
      const since = (id, a, b) => { const q = L.stops.find((v) => v.id === id); return q ? 1 - smooth(q.top + L.H * a, q.top + L.H * b, scroll) : 0; };
      lean(POSES.reachL, (on.projects || 0) * since('projects', 0.45, 0.9) * big * (0.82 + 0.18 * Math.sin(t * 1.1)));
      lean(POSES.reachR, (on.experience || 0) * since('experience', 0.45, 0.9) * big * (0.82 + 0.18 * Math.sin(t * 1.1)));
      // He conducts the fish: a wide sweep on every new word, then a gentle beat.
      if (input.word !== d.word) { d.word = input.word; d.cue = 1; }
      d.cue = Math.max(0, d.cue - dt / 1.8);
      const c = (on.skills || 0) * big, sweep = Math.sin(d.cue * Math.PI);
      lean(POSES.conduct, c * (0.45 + 0.55 * sweep));
      P.lz += c * (Math.sin(t * 2.2) * 0.2 + sweep * 0.55); P.lx += c * Math.cos(t * 2.2) * 0.2; P.rx += c * Math.sin(t * 2.2 + 1) * 0.22; P.hy += c * 0.25;
      // In the dark he searches with the lamp.
      const a = (on.about || 0) * free;
      P.hy += a * Math.sin(t * 0.6) * 0.6; P.hx += a * (0.06 + Math.sin(t * 0.43) * 0.14); P.sy += a * Math.sin(t * 0.6 - 0.4) * 0.16;

      // Swimming: he paddles down, climbs back up hand over hand, and always keeps his legs going.
      lean(POSES.drop, down * free * 0.72); lean(POSES.climb, up * free * 0.9);
      d.kick += dt * (1.9 + effort * 6.5);
      const k = d.kick, legs = free * (0.24 + effort * 0.3), arms = free * (0.16 + 0.1 * (1 - effort));
      P.lhx += Math.sin(k) * legs; P.rhx -= Math.sin(k) * legs;
      P.lk += (0.5 - 0.5 * Math.cos(k + 0.6)) * legs * 1.5; P.rk += (0.5 + 0.5 * Math.cos(k + 0.6)) * legs * 1.5;
      P.lz += Math.sin(t * 0.9) * arms; P.rz += Math.sin(t * 0.83 + 0.8) * arms; P.lx += Math.sin(t * 0.7 + 2) * arms; P.rx += Math.cos(t * 0.64) * arms;
      const stroke = down * free * Math.sin(k * 0.5) * 0.45; P.lz += stroke; P.rz += stroke;
      const haul = up * free * Math.sin(k * 0.55) * 0.5; P.lx += haul; P.rx -= haul; P.le += haul * 0.9; P.re -= haul * 0.9;
      P.bz += Math.sin(t * 0.5) * 0.09 * free - clamp(d.vx * 0.1, -0.3, 0.3) * free; P.bx += (Math.sin(t * 0.37 + 1) * 0.08 + effort * 0.1) * free;
      P.sx += Math.sin(t * 1.25) * 0.025 * free; P.hx += Math.sin(t * 0.4) * 0.07 * free; P.sy += Math.sin(t * 0.45) * 0.1 * free;
      // A glance towards the pointer.
      if (Math.abs(input.x) <= 1) P.hy += clamp((ctx.px - d.x) * 0.09, -0.35, 0.35) * free * (1 - (on.about || 0));
    }

    lean(POSES.land, land);
    // Heavy boots across the sand, then a look at the bottle.
    if (!still) d.walk = clamp(d.walk + (land > 0.98 ? dt / 3.4 : -dt / 0.9));
    const pace = land * smooth(0, 0.12, d.walk) * (1 - smooth(0.82, 0.98, d.walk)) * (still ? 0 : 1);
    if (pace > 0) {
      const q = smooth(0, 1, d.walk) * far * 6.2, g = Math.sin(q);
      P.lhx += g * 0.42 * pace; P.rhx -= g * 0.42 * pace; P.lk += Math.max(0, Math.cos(q)) * 0.62 * pace; P.rk += Math.max(0, -Math.cos(q)) * 0.62 * pace;
      P.lx += -g * 0.3 * pace; P.rx += g * 0.3 * pace; P.bz += Math.cos(q) * 0.045 * pace; d.y += Math.abs(Math.cos(q)) * 0.025 * pace; yaw = mix(yaw, -1.3, pace);
    }
    if (float) { P.rx += Math.sin(time * 1.4) * 0.07 * land; P.sx += Math.sin(time * 1.25) * 0.02 * land; P.hy += Math.sin(time * 0.5) * 0.16 * land; }
    diver.group.rotation.x = roll * TAU;
    diver.group.position.set(d.x, d.y, d.z); diver.group.rotation.y = yaw;
    // While he is in the water, somebody has to keep the air coming.
    if (!still) { d.pump += ((s > JUMP.water ? 1 : 0) - d.pump) * Math.min(1, dt * 1.6); if (boat.group.visible) boat.wheels.rotation.z -= dt * 1.7 * d.pump; }
    applyPose(diver.joints, P); diver.fit(still ? 0 : dt, d.vx, d.vy);
    diver.group.updateMatrixWorld(true); boat.group.updateMatrixWorld(true);

    // Going in: spray above, a rush of bubbles below.
    // Where he meets the water: the lowest and highest of his boots and helmet, whichever way up he is.
    if (!still) {
      const { LL, RL, head } = diver.joints; head.getWorldPosition(pA); let low = pA.y - 0.12, high = pA.y + 0.24;
      for (const leg of [LL, RL]) { leg.ankle.getWorldPosition(tmp); low = Math.min(low, tmp.y - 0.12); high = Math.max(high, tmp.y); }
      body.low = low; body.high = high; body.x = d.x; body.z = d.z; body.up = -d.vy; body.head.copy(pA);
      calm.quiet = !d.ready || input.far; calm.camY = cam.y; calm.visH = ctx.visH; calm.glass = shared.uGlass.value; calm.hull = boat.group.position.x - 3.12 * bs - 0.05; calm.side = boat.group.position.z + 0.95 * bs;
      splash.update(dt, time, body, calm);
    }
    const inWater = d.y < -0.6;
    // A last burst of air as he comes upright.
    const upright = s > 1.1;
    if (upright !== d.upright) { if (d.ready && upright && !still && s < 1.6) bubbles.emit(d.x, d.y + 0.5, d.z, 34, 0.38, 1.1); d.upright = upright; }
    // Boots on the sand. He has to lift well clear before it can happen again.
    if (land > 0.98 && !d.down) { if (d.ready && !still) silt.fire(d.x, ctx.floorY, d.z); d.down = true; } else if (land < 0.6) d.down = false;
    d.ready = true;

    /* light */
    const depth = clamp(d.y / ctx.floorY), under = smooth(0.3, -2.5, cam.y);
    const day = mix(1, 0.92 * Math.exp(-depth * 2.6) + 0.1, under), lamp = smooth(0.3, 0.55, depth);
    aimSun(S.lerpVectors(SUN[0], SUN[1], under).normalize());
    shared.uSunDir.value.copy(S); shared.uGlow.value = 0.42 * (1 - under);
    sun.intensity = mix(5.2, 3.1 * day, under); sun.color.setRGB(1, mix(0.84, 1, under), mix(0.62, 0.86, under));
    back.position.lerpVectors(FILL[0], FILL[1], under); back.color.lerpColors(FILL_C[0], FILL_C[1], under);
    back.intensity = mix(1.35, 1.7 * (0.35 + 0.65 * day), under);
    hemi.intensity = mix(0.9, 0.85 * day + 0.06, under);
    scene.environmentIntensity = mix(0.8, 0.95 * day + 0.12, under);
    shared.uLamp.value = lamp; diver.lamp.getWorldPosition(shared.uLampPos.value);
    diver.lampLens.emissiveIntensity = 0.25 + lamp * 5; diver.glass.emissiveIntensity = 0.04 + lamp * 0.5;
    beam.visible = lamp > 0.01;
    diver.lamp.rotation.x = 0.12 + land * 0.42;
    lampLight.intensity = lamp * 60; lampLight.position.copy(shared.uLampPos.value);
    tmp.set(0, -0.15, 5).applyMatrix4(diver.lamp.matrixWorld); lampLight.target.position.copy(tmp); lampLight.target.updateMatrixWorld();
    passers.light(0.25 + 0.95 * day); giants.light(0.3 + 0.8 * day);

    seabed.visible = cam.y - ctx.visH < ctx.floorY + 8;
    if (seabed.visible) seabed.userData.bed.puff.set(d.x, d.z, silt.q.value);
    // Slow machines: half the plants and passing fish slip away over a second or so.
    if (cuts > 1 && share > 0.5) { share = Math.max(0.5, share - dt * 0.4); passers.share = share; seabed.userData.bed.thin(share); }
    if (seabed.visible) [diver.joints.LL, diver.joints.RL].forEach((leg, i) => {
      tmp.set(0, -0.13, 0.07).applyMatrix4(leg.ankle.matrixWorld); seabed.userData.tread(i, tmp.x, tmp.y - ctx.floorY, tmp.z);
    });
    drawHose();
    // Shadows fade out before the boat leaves the frame, then stop updating.
    const boatShade = smooth(-ctx.visH * 0.7, -ctx.visH * 0.2, cam.y), lampShade = seabed.visible ? lamp : 0;
    sun.shadow.intensity = boatShade; sun.shadow.needsUpdate = boatShade > 0 && cuts < 3;
    lampLight.shadow.intensity = lampShade; lampLight.shadow.needsUpdate = lampShade > 0 && cuts < 3;
    if (inWater && !still) { diver.joints.head.getWorldPosition(tmp); bubbles.breathe(dt, tmp.x - 0.15, tmp.y + 0.15, tmp.z + 0.12, Math.max(0, d.vy)); }
    Object.assign(ctx.school, input.school);
    ctx.diver.x = d.x; ctx.diver.y = d.y - cam.y;
    // Water around a word is kept clear, and dimmed a little.
    const q = ctx.quiet, spell = ctx.school, on = spell.active ? 1 : 0;
    q.on = still ? on : q.on + clamp(on - q.on, -dt * 2, dt * 2.6);
    if (spell.near) { q.x = spell.x; q.y = spell.y; q.w = spell.w; q.h = spell.h; }
    sea.material.uniforms.uWordOn.value = q.on; sea.material.uniforms.uWord.value.set([q.x / ctx.visW * 2, q.y / ctx.visH * 2, q.w / ctx.visW * 1.15, q.h / ctx.visH * 1.3]);
    school.mat.uniforms.uLight.value = 1.05 + 0.5 * q.on;
    // Get the letters ready while he waits on deck or once he is well under, never during the jump.
    if (!still && (s > JUMP.settle || (s < 0.004 && s === d.lastS))) school.work(1);
    d.lastS = s;
    passers.update(dt, time, ctx); school.spell(input.word); school.update(dt, time, ctx); giants.update(dt, time, ctx); bubbles.update(dt, time, ctx); silt.update(dt);
    // The top of the surface is out of sight once the camera goes under.
    const shine = cuts < 1 && boat.group.visible ? smooth(0.04, 0.3, cam.y) : 0;
    sea.material.uniforms.uMirrorOn.value = shine;
    if (shine > 0) drawMirror();
    renderer.render(scene, camera);
    return { depth: Math.max(0, -d.y), fraction: clamp(cam.y / ctx.floorY), top: clamp((cam.y + shared.uGlass.value * TAN * 0.93) / ctx.floorY), cam, landed: land > 0.98 };
  }

  // Still mode: nothing moves on its own, only with the scroll.
  function setStill(v) {
    still = ctx.still = v;
    if (v) { splash.clear(); silt.points.visible = false; bubbles.clear(); }
  }

  // Gives up the next extra on a slow machine. Returns false when there is nothing left to drop.
  function trim() {
    if (cuts === 3) return false;
    if (cuts === 1) splash.lite = true;
    if (++cuts === 3) scene.traverse((o) => { if (o.isMesh) o.receiveShadow = false; });
    return true;
  }

  // Everything slow that only happens once: builds each shader, then draws one of each kind of thing while the canvas is
  // still hidden. Left for later, it would freeze the page the first time something new comes into view.
  async function prepare() {
    const gl = renderer.getContext(), pause = () => new Promise((r) => { setTimeout(r, 5); }), lights = [sun, back, hemi, lampLight];
    renderer.compile(scene, camera);
    if (mirror.target) {
      // Whatever the water reflects is drawn to a picture as well, with shaders of its own.
      renderer.setRenderTarget(mirror.target);
      scene.traverse((o) => { if (o.isMesh && o.layers.isEnabled(mirror.layer)) renderer.compile(o, mirror.cam, scene); });
      renderer.setRenderTarget(null);
    }
    // The letters get worked out meanwhile.
    while (!renderer.info.programs.every((q) => q.isReady())) { school.work(6); await pause(); }
    const kinds = new Map(), hidden = [], cam = camera.clone(), LAYER = 2;
    scene.traverse((o) => {
      if (!o.visible) { hidden.push(o); o.visible = true; }
      if (o.isMesh || o.isPoints) kinds.set([o.material.uuid, o.castShadow, o.layers.mask, ...Object.keys(o.geometry.attributes)].join(), o);
    });
    cam.layers.set(LAYER); for (const l of lights) l.layers.enable(LAYER);
    const list = [...kinds.values()];
    for (let i = 0, n = 2; i < list.length;) {
      const from = performance.now(), some = list.slice(i, i + n), culled = some.map((o) => o.frustumCulled);
      for (const o of some) { o.layers.enable(LAYER); o.frustumCulled = false; }
      sun.shadow.needsUpdate = lampLight.shadow.needsUpdate = true;
      renderer.render(scene, cam);
      if (mirror.target) {
        for (const o of some) if (!o.layers.isEnabled(mirror.layer)) o.layers.disable(LAYER);
        renderer.setRenderTarget(mirror.target); renderer.render(scene, cam); renderer.setRenderTarget(null);
      }
      some.forEach((o, k) => { o.layers.disable(LAYER); o.frustumCulled = culled[k]; });
      // Wait for the graphics chip to catch up, so the loader keeps moving.
      const done = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush();
      do await pause(); while (gl.getSyncParameter(done, gl.SYNC_STATUS) === gl.UNSIGNALED);
      gl.deleteSync(done);
      // Larger helpings when it keeps up, which it does on every visit but the first. A tab in the background has slow
      // timers and nobody watching its loader, so there the rest goes in one.
      i += some.length; n = document.hidden ? list.length : performance.now() - from < 60 ? n * 2 : 2;
    }
    for (const l of lights) l.layers.disable(LAYER);
    for (const o of hidden) o.visible = false;
  }
  return { resize, aim, update, setStill, trim, prepare, renderer, ctx };
}
