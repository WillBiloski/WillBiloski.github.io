// What the drawn charts share: money and table helpers, and reading a value by pointer or arrow keys.
export const safe = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
export const line = '#c6d8d0', ink = '#08282c', red = '#d5301f', kelp = '#17685b', paper = '#f3f9f5';

export function fill(table, rows) {
  table.tBodies[0].innerHTML = rows.map(([head, ...cells]) => `<tr><th scope="row">${head}</th>${cells.map((c) => `<td>${c}</td>`).join('')}</tr>`).join('');
}

// `nearest(x, y)` picks an item from a point in the drawing, `mark(i)` moves the marker to it and returns where it is,
// and `text(i)` is what the label says. Items run from left to right.
export function reader(box, W, { count, nearest, mark, text }) {
  const svg = box.querySelector('svg'), cross = box.querySelector('.cross'), tip = box.querySelector('.tip');
  let at = -1;
  const show = (i) => {
    at = i; const [x, y] = mark(i), k = svg.clientWidth / W;
    cross.setAttribute('visibility', 'visible');
    tip.innerHTML = text(i); tip.style.visibility = 'visible';
    const px = x * k, w = tip.offsetWidth, left = Math.max(0, px + 14 + w > box.clientWidth ? px - w - 14 : px + 14);
    tip.style.transform = `translate(${left}px, ${y == null ? 0 : Math.max(0, Math.min(svg.clientHeight - tip.offsetHeight - 30, y * k - tip.offsetHeight / 2))}px)`;
  };
  const hide = () => { at = -1; cross.setAttribute('visibility', 'hidden'); tip.style.visibility = 'hidden'; };
  const near = (e) => { const b = svg.getBoundingClientRect(), k = W / b.width; show(nearest((e.clientX - b.left) * k, (e.clientY - b.top) * k)); };
  svg.addEventListener('pointermove', near); svg.addEventListener('pointerdown', near);
  svg.addEventListener('pointerleave', hide); svg.addEventListener('blur', hide);
  svg.addEventListener('keydown', (e) => {
    const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (!d) return;
    e.preventDefault(); show(at < 0 ? (d > 0 ? 0 : count - 1) : Math.min(count - 1, Math.max(0, at + d)));
  });
}
