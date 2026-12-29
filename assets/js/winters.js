// Total snowfall in Ithaca each winter: [year the winter ended, inches]. Worked out from the project's daily NOAA records
// the way its index.qmd does: July to June, leaving out winters missing more than a tenth of their October to May days.
import { fill, reader, safe, line, ink, red, kelp } from './chart.js';

const WINTERS = [
  [1895, 60], [1897, 26.5], [1900, 58.5], [1902, 59.4], [1903, 75.2], [1905, 66], [1906, 44.4], [1908, 69.1], [1910, 62.5], [1914, 67.8], [1919, 25.1], [1920, 66.4],
  [1921, 37.1], [1922, 61.8], [1923, 66.2], [1924, 45.7], [1925, 61.3], [1926, 60.1], [1927, 55], [1929, 54.6], [1930, 45.6], [1931, 74.5], [1932, 60.4], [1933, 35.7],
  [1934, 54.2], [1935, 51.1], [1936, 52], [1937, 51], [1938, 42.3], [1939, 64.3], [1940, 62.4], [1941, 68.7], [1942, 66.9], [1943, 61.4], [1947, 71], [1948, 56.9],
  [1949, 55.8], [1950, 71.6], [1951, 89.2], [1952, 66.9], [1955, 72.7], [1957, 61.8], [1958, 115.1], [1959, 73.8], [1960, 81.8], [1961, 98.1], [1962, 50.3], [1963, 60.6],
  [1964, 67], [1965, 58.6], [1966, 71.5], [1967, 56.6], [1968, 45.5], [1969, 53], [1970, 100.5], [1971, 93.5], [1972, 90.4], [1973, 47.5], [1974, 78], [1975, 55.8],
  [1976, 77.2], [1977, 83.1], [1979, 71.6], [1981, 52.3], [1982, 71.3], [1983, 47.2], [1984, 74.4], [1985, 49.5], [1986, 65.7], [1987, 65.9], [1988, 64.8], [1989, 46.5],
  [1990, 67.7], [1991, 48.3], [1992, 53.8], [1994, 116.6], [1995, 40.7], [1996, 105.9], [1997, 50.7], [1999, 64], [2000, 63.7], [2001, 83.5], [2002, 25.2], [2003, 100.1],
  [2004, 73.6], [2006, 43.3], [2007, 70.3], [2009, 57.6], [2010, 81.7], [2011, 84.4], [2012, 27.1], [2013, 47.4], [2014, 63.8], [2015, 65.8], [2016, 23.9], [2017, 65.5],
  [2018, 60.8], [2019, 56.3], [2020, 56.5], [2021, 77.3], [2022, 58.9], [2023, 41.8], [2024, 29.3], [2025, 31.1], [2026, 45.7],
];
const inches = (v) => `${v.toFixed(1)} in`;
const mean = (rows) => rows.reduce((s, r) => s + r[1], 0) / rows.length;

export function drawWinters(box, table) {
  const [year, snow] = [...table.querySelectorAll('thead th')].map((th) => safe(th.textContent));
  fill(table, WINTERS.map(([y, v]) => [y, inches(v)]));
  const W = Math.max(box.clientWidth, 260), H = Math.min(360, Math.max(250, W * 0.46));
  const m = { t: 12, r: 46, b: 32, l: 48 }, first = WINTERS[0][0], last = WINTERS[WINTERS.length - 1][0], step = (W - m.l - m.r) / (last - first + 1), wide = Math.max(1.4, step * 0.76);
  const x = (y) => m.l + (y - first + 0.5) * step, y = (v) => H - m.b - (v / 120) * (H - m.t - m.b), avg = mean(WINTERS);
  const bar = ([yr, v], color) => `<rect x="${(x(yr) - wide / 2).toFixed(2)}" y="${y(v).toFixed(1)}" width="${wide.toFixed(2)}" height="${(y(0) - y(v)).toFixed(1)}" fill="${color}"/>`;
  box.innerHTML = `
    <svg viewBox="0 0 ${W} ${H}" height="${H}" tabindex="0" role="img" aria-label="${safe(box.dataset.about)}">
      ${[0, 30, 60, 90, 120].map((v) => `<path d="M${m.l} ${y(v)}H${W - m.r}" stroke="${line}" stroke-width="1"/><text x="${m.l - 8}" y="${y(v) + 4}" text-anchor="end">${v} in</text>`).join('')}
      ${(W < 480 ? [1900, 1940, 1980, 2020] : [1900, 1920, 1940, 1960, 1980, 2000, 2020]).map((v) => `<text x="${x(v)}" y="${H - 6}" text-anchor="middle">${v}</text>`).join('')}
      ${WINTERS.map((r, i) => bar(r, i < WINTERS.length - 10 ? kelp : red)).join('')}
      <path d="M${x(WINTERS[WINTERS.length - 10][0]) - wide / 2} ${y(0) + 4}H${x(last) + wide / 2}" stroke="${red}" stroke-width="3"/>
      <path d="M${m.l} ${y(avg)}H${W - m.r}" stroke="${ink}" stroke-width="1.5" stroke-dasharray="6 5"/>
      <text class="end" x="${W - m.r + 6}" y="${y(avg) + 4}">${Math.round(avg)} in</text>
      <g class="cross" visibility="hidden"><path stroke="${ink}" stroke-width="1"/><rect width="${wide}" fill="${ink}"/></g>
    </svg><div class="tip" role="status"></div>`;
  const [rule, on] = box.querySelector('.cross').children;
  reader(box, W, {
    count: WINTERS.length,
    nearest: (px) => { const yr = first + (px - m.l) / step - 0.5; return WINTERS.reduce((q, r, i) => (Math.abs(r[0] - yr) < Math.abs(WINTERS[q][0] - yr) ? i : q), 0); },
    mark: (i) => { const [yr, v] = WINTERS[i]; rule.setAttribute('d', `M${x(yr)} ${m.t}V${y(v)}`); on.setAttribute('x', x(yr) - wide / 2); on.setAttribute('y', y(v)); on.setAttribute('height', y(0) - y(v)); return [x(yr)]; },
    text: (i) => `<b>${year} ${WINTERS[i][0]}</b>${snow}: ${inches(WINTERS[i][1])}`,
  });
}
