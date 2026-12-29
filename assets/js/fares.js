import { fill, reader, safe, line, ink, red, paper } from './chart.js';

// Average U.S. airfare by year: [year, price paid, price in 2024 dollars].
// Computed from the project's route data. The source has no 1995 records.
const FARES = [
  [1993, 212.8, 462.1], [1994, 216.6, 458.3], [1996, 199.4, 398.7], [1997, 203.4, 397.6], [1998, 208.0, 400.3], [1999, 208.1, 391.9],
  [2000, 215.8, 393.1], [2001, 199.1, 352.7], [2002, 191.7, 334.2], [2003, 194.8, 332.2], [2004, 187.2, 310.8], [2005, 185.4, 297.9],
  [2006, 203.5, 316.7], [2007, 200.8, 303.8], [2008, 217.0, 316.2], [2009, 193.0, 282.2], [2010, 211.2, 303.8], [2011, 230.2, 321.0],
  [2012, 238.5, 325.8], [2013, 243.2, 327.5], [2014, 249.7, 330.9], [2015, 245.7, 325.1], [2016, 238.5, 311.7], [2017, 237.3, 303.6],
  [2018, 237.7, 296.9], [2019, 239.7, 294.2], [2020, 192.2, 232.9], [2021, 204.3, 236.5], [2022, 248.1, 266.0], [2023, 248.8, 256.1],
  [2024, 255.2, 255.2],
];
const usd = (v) => `$${Math.round(v)}`;

export function drawFares(box, table) {
  // The labels come from the page, so they can be edited there.
  const [, paid, real] = [...table.querySelectorAll('thead th')].map((th) => safe(th.textContent));
  fill(table, FARES.map(([y, p, r]) => [y, usd(p), usd(r)]));
  const W = Math.max(box.clientWidth, 260), H = Math.min(360, Math.max(250, W * 0.46));
  const m = { t: 22, r: 46, b: 28, l: 44 };
  const x = (y) => m.l + ((y - 1993) / 31) * (W - m.l - m.r), y = (v) => H - m.b - (v / 500) * (H - m.t - m.b);
  const path = (k) => FARES.map((r, i) => `${i && r[0] - FARES[i - 1][0] === 1 ? 'L' : 'M'}${x(r[0]).toFixed(1)} ${y(r[k]).toFixed(1)}`).join('');
  const years = W < 480 ? [1993, 2003, 2013, 2024] : [1993, 1998, 2003, 2008, 2013, 2018, 2024];
  const first = FARES[0], last = FARES[FARES.length - 1];
  box.innerHTML = `
    <div class="key"><span style="--c:${red}">${real}</span><span style="--c:${ink}">${paid}</span></div>
    <svg viewBox="0 0 ${W} ${H}" height="${H}" tabindex="0" role="img" aria-label="${safe(box.dataset.about)}">
      ${[0, 100, 200, 300, 400, 500].map((v) => `<path d="M${m.l} ${y(v)}H${W - m.r}" stroke="${line}" stroke-width="1"/><text x="${m.l - 8}" y="${y(v) + 4}" text-anchor="end">$${v}</text>`).join('')}
      ${years.map((v) => `<text x="${x(v)}" y="${H - 6}" text-anchor="middle">${v}</text>`).join('')}
      <path d="${path(1)}" fill="none" stroke="${ink}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>
      <path d="${path(2)}" fill="none" stroke="${red}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>
      <text class="end" x="${x(1993) + 2}" y="${y(first[2]) - 9}">${usd(first[2])}</text>
      <text class="end" x="${x(1993) + 2}" y="${y(first[1]) - 11}">${usd(first[1])}</text>
      <text class="end" x="${x(2024) + 8}" y="${y(last[1]) + 4}">${usd(last[1])}</text>
      <g class="cross" visibility="hidden"><path d="M0 ${m.t}V${H - m.b}" stroke="${ink}" stroke-width="1"/>
        <circle r="5" fill="${ink}" stroke="${paper}" stroke-width="2"/><circle r="5" fill="${red}" stroke="${paper}" stroke-width="2"/></g>
    </svg><div class="tip" role="status"></div>`;
  const cross = box.querySelector('.cross'), [c1, c2] = cross.querySelectorAll('circle');
  reader(box, W, {
    count: FARES.length,
    nearest: (px) => { const yr = 1993 + ((px - m.l) / (W - m.l - m.r)) * 31; return FARES.reduce((q, r, i) => (Math.abs(r[0] - yr) < Math.abs(FARES[q][0] - yr) ? i : q), 0); },
    mark: (i) => { const r = FARES[i]; cross.setAttribute('transform', `translate(${x(r[0])} 0)`); c1.setAttribute('cy', y(r[1])); c2.setAttribute('cy', y(r[2])); return [x(r[0])]; },
    text: (i) => `<b>${FARES[i][0]}</b>${real}: ${usd(FARES[i][2])}<br>${paid}: ${usd(FARES[i][1])}`,
  });
}
