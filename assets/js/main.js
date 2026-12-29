// Page behaviour: tabs, bubbles, details, and the loop that drives the dive.
import { gsap, ScrollTrigger } from '../vendor/vendor.js';
import { createScene } from './scene.js';
import { cssWater } from './sea.js';
import { drawFares } from './fares.js';
import { drawWinters } from './winters.js';
import { drawFilms } from './films.js';

const $ = (s, el = document) => el.querySelector(s), $$ = (s, el = document) => [...el.querySelectorAll(s)];
const root = document.documentElement, bar = $('.bar');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
root.classList.add('js');
gsap.registerPlugin(ScrollTrigger);
ScrollTrigger.config({ ignoreMobileResize: true });

const canvas = $('#sea');
const sections = $$('main > section');
// Places on the page that tell the diver where to float.
const stops = $$('[data-diver-small]');
let still = reduced.matches, dirty = true;

/* ---------- the ocean ---------- */

const small = matchMedia('(max-width: 900px), (pointer: coarse)').matches;
let scene = null;
try {
  if (!matchMedia('(forced-colors: active)').matches) scene = createScene(canvas, { small, still });
} catch (e) {
  scene = null; // No WebGL: the page keeps its painted background and plain lists.
}
root.classList.toggle('sea', !!scene);
const loaded = () => root.classList.remove('loading');
if (!scene) loaded();
canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); scene = null; root.classList.remove('sea'); loaded(); measure(); });

const layout = { W: 0, H: 0, max: 0, stops: [], wide: true };
let quality = 1;
function measure() {
  layout.W = canvas.clientWidth || root.clientWidth; layout.H = canvas.clientHeight || innerHeight;
  layout.max = Math.max(1, root.scrollHeight - innerHeight);
  const wide = layout.W / layout.H > 0.95 && layout.W > 900;
  layout.wide = wide; layout.quality = quality; layout.words = input.school.words; layout.box = schoolBox.offsetHeight / schoolBox.offsetWidth;
  layout.stops = stops.filter((s) => s.dataset[wide ? 'diver' : 'diverSmall']).map((s) => {
    const [x, y, yaw] = s.dataset[wide ? 'diver' : 'diverSmall'].split(',').map(Number);
    // When he makes the move, in screens either side of the stop's top edge.
    const [from, to] = ((!wide && s.dataset.whenSmall) || s.dataset.when || '-0.45,0.4').split(',').map(Number);
    return { id: s.id || s.className, x, y, yaw, top: middle(s) - s.offsetHeight / 2, from, to };
  });
  if (scene && spelling()) {
    // What the loose fish have to swim around, measured from the middle of the word in page widths: left, bottom, right, top.
    const o = schoolBox.getBoundingClientRect(), cx = o.left + o.width / 2, cy = o.top + o.height / 2, text = document.createRange();
    input.school.keep = [$('h2', skills), ...picks, ...$$('.skillset li, .also', skills)].map((el) => {
      text.selectNodeContents(el); const q = el.tagName === 'BUTTON' ? el.getBoundingClientRect() : text.getBoundingClientRect();
      return [(q.left - cx) / layout.W, (cy - q.bottom) / layout.W, (q.right - cx) / layout.W, (cy - q.top) / layout.W];
    });
    const top = stage.getBoundingClientRect().top, below = $('.panel', skills).getBoundingClientRect().top;
    input.school.keep.push([-1, (cy - top - bar.offsetHeight) / layout.W, 1, 1]);
    if (!wide) input.school.keep.push([-1, -9, 1, (cy - below) / layout.W]); // on a phone, all of it from the buttons down
    input.school.rest = 0.5 - (cy - top) / layout.H;
  }
  scene?.resize(layout);
  dirty = true;
}

/* ---------- keeping your place ---------- */

// Zooming or resizing changes the page's length. This remembers what was on screen, so it can be put back.
const marks = $$('main h1, main h2, .bubbles .bubble, .porthole, .mail');
// The middle of an element, ignoring any sway or drift.
const middle = (el) => { let y = el.offsetHeight / 2; for (let e = el; e; e = e.offsetParent) y += e.offsetTop; return y; };
let place = null;
function notePlace() {
  const y = scrollY, max = root.scrollHeight - innerHeight;
  if (y < 4) { place = { top: true }; return; }
  if (y > max - 4) { place = { end: true }; return; }
  const p = (y - skills.offsetTop) / span();
  if (spelling() && p >= 0 && p <= 1) { place = { p }; return; }
  let best = Infinity;
  for (const el of marks) {
    const at = (middle(el) - y) / innerHeight, d = Math.abs(at - 0.45);
    if (d < best) { best = d; place = { el, at }; }
  }
}
function backToPlace() {
  if (!place) return;
  stopDive();
  if (place.top) scrollTo(0, 0);
  else if (place.end) scrollTo(0, root.scrollHeight);
  else if (place.p != null) scrollTo(0, skills.offsetTop + place.p * span());
  else scrollTo(0, middle(place.el) - place.at * innerHeight);
  noted = scrollY; // Only the visitor's own scrolling sets a new place.
}

/* ---------- moving between depths ---------- */

const pos = { y: 0 };
let dive = null;
function stopDive() { dive?.kill(); dive = null; input.far = false; root.classList.remove('diving'); }
function goTo(y, instant) {
  stopDive();
  y = Math.min(Math.max(0, Math.round(y)), root.scrollHeight - innerHeight);
  const screens = Math.abs(y - scrollY) / innerHeight;
  if (instant || still || reduced.matches || screens < 0.02) { scrollTo(0, y); return; }
  // Long trips clear the page so only the water rushes past.
  if (screens > 1.3) root.classList.add('diving');
  input.far = screens > 1.3; // too far for a splash on the way past
  pos.y = scrollY;
  dive = gsap.to(pos, {
    y, duration: Math.min(2.4, 0.75 + screens * 0.13), ease: 'power2.inOut',
    onUpdate() { scrollTo(0, pos.y); if (this.progress() > 0.86) root.classList.remove('diving'); }, onComplete: stopDive,
  });
}
for (const ev of ['wheel', 'touchstart', 'pointerdown']) addEventListener(ev, () => dive && stopDive(), { passive: true });
addEventListener('keydown', (e) => { if (dive && ['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' ', 'Escape'].includes(e.key)) stopDive(); });

// Where a section reads best when jumped to.
function sectionY(id) {
  const s = document.getElementById(id);
  if (id === 'top') return 0;
  if (id === 'contact') return root.scrollHeight;
  if (id === 'skills' && spelling()) return s.offsetTop + 2;
  const h = $('h2', s), wide = layout.wide;
  const lead = id === 'about' && wide ? innerHeight * 0.3 : innerHeight * 0.15;
  return h.getBoundingClientRect().top + scrollY - Math.max(lead, 84);
}
function toSection(id, instant) {
  goTo(sectionY(id), instant);
  $('h1, h2', document.getElementById(id)).focus({ preventScroll: true });
}

/* ---------- waiting ---------- */

// Puts the porthole over a figure until its picture or live report arrives.
let copies = 0;
function wait(figure, items, event) {
  const el = $('body > .loader').cloneNode(true), id = `glass${++copies}`;
  // Each copy needs its own round glass, because a hidden one can't be shared.
  $('clipPath', el).id = id; $('[clip-path]', el).setAttribute('clip-path', `url(#${id})`);
  for (const t of $$('[data-text]', el)) delete t.dataset.text; // The original holds the words from content.md.
  figure.append(el); figure.classList.add('waiting');
  let left = items.length;
  const done = () => { if (--left > 0) return; el.remove(); figure.classList.remove('waiting'); };
  for (const i of items) { i.addEventListener(event, done, { once: true }); if (event === 'load') i.addEventListener('error', done, { once: true }); }
  return el;
}
// Charts drawn here replace their pictures, which stay in the page for visitors without JavaScript.
for (const d of $$('.drawn')) { $('img', d.parentNode).remove(); d.hidden = false; }
for (const f of $$('main figure, dialog figure')) {
  const late = $$('img', f).filter((i) => !i.complete);
  if (late.length) wait(f, late, 'load');
}

/* ---------- details ---------- */

let open = null, opener = null, pushed = false;
const live = $$('.live');
for (const f of live) {
  // A live copy only loads when asked for, and only where there is room to use it.
  const b = document.createElement('button');
  b.type = 'button'; b.className = 'btn quiet preview'; b.textContent = f.dataset.load;
  b.addEventListener('click', () => {
    const i = document.createElement('iframe');
    i.src = f.dataset.src; i.title = f.dataset.title; i.loading = 'eager';
    f.replaceChildren(i); i.focus();
    const el = wait(f, [i], 'load'), late = $('.late', el);
    $('a', late).href = f.dataset.src;
    setTimeout(() => { late.hidden = false; }, 10000);
  });
  f.append(b);
}

const charts = { 'projects/airfare': drawFares, 'projects/winters': drawWinters, 'projects/movies': drawFilms };
function draw() {
  const box = open && $('.plot', open); // gone once the live version has loaded
  if (box) charts[open.id](box, $('table', open));
}
function show(dialog, from) {
  if (open === dialog) return;
  if (open) hide();
  open = dialog; opener = from || null;
  dialog.showModal(); dialog.scrollTop = 0;
  root.classList.add('locked');
  $('h2', dialog).focus({ preventScroll: true });
  draw();
  const sheet = $('article', dialog);
  gsap.killTweensOf(sheet);
  if (from && !reduced.matches) {
    // The bubble itself opens up into the sheet.
    const a = from.getBoundingClientRect(), b = sheet.getBoundingClientRect();
    const x = a.left + a.width / 2 - b.left, y = a.top + a.height / 2 - b.top;
    const far = Math.hypot(Math.max(x, b.width - x), Math.max(y, Math.min(b.height, innerHeight) - y, innerHeight - a.top));
    gsap.fromTo(sheet, { clipPath: `circle(${a.width / 2}px at ${x}px ${y}px)` }, { clipPath: `circle(${far}px at ${x}px ${y}px)`, duration: 0.5, ease: 'power3.inOut', clearProps: 'clipPath' });
  }
}
function hide() {
  if (!open) return;
  const d = open; open = null;
  gsap.killTweensOf($('article', d)); gsap.set($('article', d), { clearProps: 'clipPath' });
  d.close(); root.classList.remove('locked');
  opener?.focus({ preventScroll: true }); opener = null; dirty = true;
}
// Closing puts the address back to the section the bubble belongs to.
function dismiss() {
  if (!open) return;
  if (pushed) { pushed = false; history.back(); } else history.replaceState(null, '', `#${open.id.split('/')[0]}`);
  hide();
}
for (const d of $$('dialog')) {
  d.addEventListener('cancel', (e) => { e.preventDefault(); dismiss(); });
  d.addEventListener('click', (e) => { if (e.target === d) dismiss(); });
  $('.close', d).addEventListener('click', dismiss);
}

/* ---------- links and addresses ---------- */

const bubbleFor = (id) => $(`.bubble[href="#${id}"]`);
document.addEventListener('click', (e) => {
  const a = e.target.closest?.('a[href^="#"]');
  if (!a || e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button) return;
  const id = a.hash.slice(1), el = document.getElementById(id);
  if (!el) return;
  e.preventDefault();
  if (el.tagName === 'DIALOG') {
    history.pushState(null, '', a.hash); pushed = true; show(el, a);
  } else {
    if (location.hash !== a.hash) history.pushState(null, '', id === 'top' ? location.pathname + location.search : a.hash);
    toSection(id);
  }
});
addEventListener('popstate', () => {
  const el = document.getElementById(decodeURIComponent(location.hash.slice(1)));
  if (el?.tagName === 'DIALOG') { pushed = false; show(el, bubbleFor(el.id)); } else { pushed = false; hide(); }
});
function arrive() {
  const id = decodeURIComponent(location.hash.slice(1)), el = id && document.getElementById(id);
  if (!el) return;
  if (el.tagName === 'DIALOG') {
    const b = bubbleFor(id), r = b.getBoundingClientRect();
    scrollTo(0, r.top + scrollY - (innerHeight - r.height) / 2);
    show(el); opener = b;
  } else if (sections.includes(el)) toSection(id, true);
}

/* ---------- tabs ---------- */

const tabs = $$('.bar nav a');
let current = null;
function markTab() {
  const mid = scrollY + innerHeight * 0.55;
  let id = 'top';
  for (const s of sections) if (s.offsetTop <= mid) id = s.id;
  if (scrollY >= root.scrollHeight - innerHeight - 4) id = 'contact';
  if (id === current) return;
  current = id;
  for (const t of tabs) t.hash === `#${id}` ? t.setAttribute('aria-current', 'true') : t.removeAttribute('aria-current');
}

/* ---------- skills ---------- */

const skills = $('#skills'), stage = $('.stage'), schoolBox = $('.school'), picks = $$('.picks button'), items = $$('.skillset li');
let word = 0;
// Short screens get the plain list, with no room for fish.
const spelling = () => !!scene && schoolBox.offsetHeight > 60;
const span = () => skills.offsetHeight - stage.offsetHeight;
const wordY = (i) => skills.offsetTop + ((i + 0.5) / picks.length) * span();
function setWord(i) {
  if (i === word) return;
  word = i;
  picks.forEach((b, k) => b.setAttribute('aria-pressed', k === i));
  items.forEach((l, k) => l.classList.toggle('on', k === i));
}
picks.forEach((b, i) => b.addEventListener('click', () => goTo(wordY(i))));
items.forEach((l, i) => l.addEventListener('focusin', () => { if (spelling() && i !== word) goTo(wordY(i), true); }));

/* ---------- motion switch ---------- */

const stillBtn = $('.still'), [pauseText, playText] = stillBtn.children;
function setStill(v) {
  still = v; dirty = true;
  scene?.setStill(v);
  root.classList.toggle('moving', !v);
  pauseText.hidden = v; playText.hidden = !v;
  stillBtn.classList.toggle('paused', v);
}
stillBtn.addEventListener('click', () => setStill(!still));
reduced.addEventListener('change', () => setStill(reduced.matches));

const mm = gsap.matchMedia();
mm.add('(prefers-reduced-motion: no-preference)', () => {
  // Bubbles rise a little faster than the page.
  $$('.bubbles li').forEach((li, i) => {
    const d = 34 + (i % 3) * 16;
    gsap.fromTo(li, { y: d }, { y: -d, ease: 'none', scrollTrigger: { trigger: li, start: 'top bottom', end: 'bottom top', scrub: true } });
  });
});

/* ---------- pointer ---------- */

const input = { x: 9, y: 9, word: '', school: { near: false, active: false, x: 0, y: 0, w: 5, h: 1.5, free: 0, keep: [], rest: 0, words: picks.map((b) => b.textContent) } };
addEventListener('pointermove', (e) => { if (e.pointerType === 'touch') return; input.x = (e.clientX / layout.W) * 2 - 1; input.y = 1 - (e.clientY / layout.H) * 2; }, { passive: true });
document.addEventListener('pointerleave', () => { input.x = input.y = 9; });

function placeSchool(scroll) {
  const s = input.school, top = skills.offsetTop, H = layout.H, { visW, visH } = scene.ctx;
  s.near = scroll > top - H * 1.1 && scroll < top + skills.offsetHeight && spelling();
  if (!s.near) { s.active = false; return; }
  const p = Math.min(0.9999, Math.max(0, (scroll - top) / span()));
  setWord(Math.floor(p * picks.length));
  s.active = scroll > top - H * 0.35 && scroll < top + span() + H * 0.12;
  input.word = picks[word].textContent;
  const b = schoolBox.getBoundingClientRect(), u = visW / layout.W;
  s.x = ((b.left + b.width / 2) / layout.W - 0.5) * visW; s.y = (0.5 - (b.top + b.height / 2) / H) * visH; s.free = s.y;
  s.w = b.width * u; s.h = b.height * u;
}

/* ---------- the loop ---------- */

const gaugeDot = $('.gauge i'), gaugeNum = $('.gauge b');
let last = 0, noted = -1, lastScroll = -1, ready = false, drawn = false, feet = -1, waterCss = '', slow = 0, seen = 0, rest = 0;
function chrome(under, fraction, depth) {
  root.classList.toggle('under', under);
  root.classList.toggle('away', scrollY > layout.H * 0.12);
  // The bar takes the colour of whatever is behind it: sky first, then water, a shade darker for contrast.
  const w = under ? cssWater(fraction).map((v) => Math.round(v * 0.72)).join(' ') : '184 201 194';
  // Set on the bar alone: on the whole page, every change would restyle everything.
  if (w !== waterCss) bar.style.setProperty('--water', (waterCss = w));
  const f = Math.round(depth * 3.281);
  if (f !== feet) { feet = f; gaugeNum.textContent = `${f} ft`; }
  gaugeDot.style.top = `${((scrollY / layout.max) * 100).toFixed(2)}%`;
}
function frame(now) {
  requestAnimationFrame(frame);
  const raw = now - last; last = now;
  const scroll = scrollY;
  markTab();
  if (Math.abs(scroll - noted) > 2) { noted = scroll; notePlace(); }
  if (!scene || !ready) {
    if (scroll !== lastScroll) { lastScroll = scroll; chrome(scroll > innerHeight * 0.62, scroll / layout.max, 0); }
    return;
  }
  if (open && drawn) return;
  if (still && !dirty && scroll === lastScroll) return;
  rest = scroll === lastScroll ? rest + raw : 0;
  lastScroll = scroll; dirty = false;
  scene.aim(scroll);
  placeSchool(scroll);
  const out = scene.update(still ? 0 : Math.min(raw / 1000, 0.05), scroll, input);
  chrome(out.top > 0, out.top, out.depth);
  if (!drawn) { drawn = true; root.classList.add('afloat'); loaded(); }
  // On slower machines, drop the reflection, then half the plants and passing fish, then the shadows, and only then some sharpness.
  if (!still && raw < 250) {
    seen++; if (raw > 26) slow++;
    // Never during the jump, and never in the middle of a scroll: changing the size of the canvas costs a frame of its own.
    if (seen >= 90 && slow <= seen * 0.45) seen = slow = 0;
    else if (seen >= 90 && rest > 400 && (scroll < layout.H * 0.04 || scroll > layout.H * 1.45)) {
      if (!scene.trim() && quality > 0.55) { quality *= 0.75; measure(); }
      seen = slow = 0;
    }
  }
}

setStill(still);
measure();
markTab();
// The loader stays until the first dive can run without a hitch.
scene?.prepare().catch(() => {}).then(() => { ready = dirty = true; });
new ResizeObserver(() => { measure(); }).observe(document.body);
let resizeTimer;
addEventListener('resize', () => {
  // A phone's address bar sliding away changes the height a little, which isn't worth a jump.
  const W = layout.W, H = layout.H; measure();
  if (W !== layout.W || H !== layout.H) { backToPlace(); measure(); }
  clearTimeout(resizeTimer); resizeTimer = setTimeout(draw, 150); });
arrive();
// Late fonts can change the page's length, so land on the linked section again unless the visitor has already moved.
let moved = false;
for (const ev of ['wheel', 'touchstart', 'pointerdown', 'keydown']) addEventListener(ev, () => { moved = true; }, { passive: true, once: true });
function settle() {
  measure(); ScrollTrigger.refresh();
  const el = document.getElementById(decodeURIComponent(location.hash.slice(1)));
  if (!moved && el && sections.includes(el)) toSection(el.id, true);
}
Promise.all([document.fonts.load('400 16px Archivo'), document.fonts.load('900 40px Archivo')]).then(settle, () => {});
addEventListener('load', settle);
requestAnimationFrame(frame);

// The headline settles in once, on arrival.
if (!still && scrollY < 10) gsap.from('.intro > *', { y: 26, opacity: 0, duration: 0.8, stagger: 0.09, ease: 'power3.out', clearProps: 'all' });
