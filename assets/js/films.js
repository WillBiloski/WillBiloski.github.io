// Video game films through 2025: [title, year, worldwide box office, budget], in millions of 2024 dollars.
// Worked out the way the project's proj2.qmd does, for films with both figures. Prices are adjusted with the World Bank's
// U.S. consumer price index; its 2025 value comes from the bank's Global Economic Monitor, as the main series ends at 2024.
import { fill, reader, safe, line, ink, red, paper } from './chart.js';

const FILMS = [
  ['Super Mario Bros.', 1993, 84.5, 97.7], ['Street Fighter', 1994, 210.4, 74.1], ['Street Fighter II: The Animated Movie', 1994, 33.9, 12.7],
  ['Double Dragon', 1994, 8.8, 16.5], ['Mortal Kombat', 1995, 256.8, 41.2], ['Mortal Kombat Annihilation', 1997, 100.4, 58.6],
  ['Pokémon: The First Movie', 1998, 332.4, 9.6], ['Pokémon: The Movie 2000', 1999, 252.2, 56.5], ['Wing Commander', 1999, 21.8, 49],
  ['Lara Croft: Tomb Raider', 2001, 486.7, 203.7], ['Final Fantasy: The Spirits Within', 2001, 150.8, 242.7], ['Resident Evil', 2002, 179.6, 57.5],
  ['Lara Croft: Tomb Raider – The Cradle of Life', 2003, 266.9, 162], ['House of the Dead', 2003, 23.6, 20.5], ['Resident Evil: Apocalypse', 2004, 214.8, 74.7],
  ['Doom', 2005, 89.9, 104.4], ['Alone in the Dark', 2005, 16.8, 32.1], ['Silent Hill', 2006, 151.9, 77.8], ['DOA: Dead or Alive', 2006, 11.7, 46.7],
  ['BloodRayne', 2006, 5.7, 38.9], ['Resident Evil: Extinction', 2007, 224.5, 68.1], ['Hitman', 2007, 153.2, 36.3], ['Postal', 2007, 0.2, 22.7],
  ['Max Payne', 2008, 124.4, 51], ['In the Name of the King: A Dungeon Siege Tale', 2008, 19.1, 87.4], ['Far Cry', 2008, 1.1, 43.7],
  ['Street Fighter: The Legend of Chun-Li', 2009, 18.7, 73.1], ['Tekken', 2009, 2.5, 43.9], ['Prince of Persia: The Sands of Time', 2010, 483.9, 251.8],
  ['Resident Evil: Afterlife', 2010, 431.9, 86.3], ['Resident Evil: Retribution', 2012, 327.9, 88.8], ['Silent Hill: Revelation', 2012, 71.5, 27.3],
  ['Need for Speed', 2014, 269.4, 87.5], ['Hitman: Agent 47', 2015, 109, 46.3], ['Warcraft', 2016, 573.8, 209.1], ['The Angry Birds Movie', 2016, 460.5, 95.4],
  ["Assassin's Creed", 2016, 314.4, 163.4], ['Ratchet & Clank', 2016, 17.5, 26.1], ['Resident Evil: The Final Chapter', 2017, 399.6, 51.2],
  ['Rampage', 2018, 534.7, 162.4], ['Tomb Raider', 2018, 343.1, 122.4], ['Pokémon Detective Pikachu', 2019, 531.7, 184], ['The Angry Birds Movie 2', 2019, 181.3, 79.8],
  ['Sonic the Hedgehog', 2020, 387.5, 106.1], ['Monster Hunter', 2020, 51.1, 72.7], ['Mortal Kombat', 2021, 96.8, 63.7],
  ['Resident Evil: Welcome to Raccoon City', 2021, 48.5, 28.9], ['Werewolves Within', 2021, 1.1, 7.5], ['Sonic the Hedgehog 2', 2022, 434.6, 107.2],
  ['Uncharted', 2022, 430.6, 128.6], ['The Super Mario Bros. Movie', 2023, 1400.9, 102.9], ["Five Nights at Freddy's", 2023, 305.9, 20.6],
  ['Sonic the Hedgehog 3', 2024, 489.6, 122], ['Borderlands', 2024, 33, 115], ['A Minecraft Movie', 2025, 933.2, 146.2], ["Five Nights at Freddy's 2", 2025, 230.3, 35.1],
  ['Until Dawn', 2025, 48.9, 14.6],
];
const usd = (v) => `$${v < 10 ? v : Math.round(v).toLocaleString('en-US')}M`;
const doubled = ([, , earned, budget]) => earned / budget >= 2;

export function drawFilms(box, table) {
  const [, , earned, budget] = [...table.querySelectorAll('thead th')].map((th) => safe(th.textContent));
  fill(table, FILMS.map(([t, y, e, b]) => [safe(t), y, usd(e), usd(b)]));
  const W = Math.max(box.clientWidth, 260), H = Math.min(440, Math.max(320, W * 0.6)), dot = W < 480 ? 4.5 : 5.5;
  const m = { t: 14, r: 16, b: 30, l: 62 }, x = (y) => m.l + ((y - 1992) / 34) * (W - m.l - m.r), y = (v) => H - m.b - (v / 1500) * (H - m.t - m.b);
  // Straight trend line through every film, by least squares.
  const n = FILMS.length, mx = FILMS.reduce((s, f) => s + f[1], 0) / n, my = FILMS.reduce((s, f) => s + f[2], 0) / n;
  const slope = FILMS.reduce((s, f) => s + (f[1] - mx) * (f[2] - my), 0) / FILMS.reduce((s, f) => s + (f[1] - mx) ** 2, 0), trend = (v) => y(my + slope * (v - mx));
  const top = [...FILMS].sort((a, b) => b[2] - a[2]).slice(0, 3);
  box.innerHTML = `
    <svg viewBox="0 0 ${W} ${H}" height="${H}" tabindex="0" role="img" aria-label="${safe(box.dataset.about)}">
      ${[0, 500, 1000, 1500].map((v) => `<path d="M${m.l} ${y(v)}H${W - m.r}" stroke="${line}" stroke-width="1"/><text x="${m.l - 10}" y="${y(v) + 4}" text-anchor="end">${v ? usd(v) : '$0'}</text>`).join('')}
      ${(W < 480 ? [1995, 2005, 2015, 2025] : [1995, 2000, 2005, 2010, 2015, 2020, 2025]).map((v) => `<text x="${x(v)}" y="${H - 6}" text-anchor="middle">${v}</text>`).join('')}
      <path d="M${x(1993)} ${trend(1993)}L${x(2025)} ${trend(2025)}" stroke="${ink}" stroke-width="1.5" stroke-dasharray="6 5"/>
      ${[...FILMS].sort((a, b) => doubled(a) - doubled(b)).map((f) => `<circle cx="${x(f[1]).toFixed(1)}" cy="${y(f[2]).toFixed(1)}" r="${dot}" ${doubled(f) ? `fill="${red}" stroke="${paper}" stroke-width="1.5"` : `fill="${paper}" fill-opacity="0.6" stroke="${ink}" stroke-width="2"`}/>`).join('')}
      ${top.map((f) => `<text class="end" x="${x(f[1]) - dot - 6}" y="${y(f[2]) + 4}" text-anchor="end">${safe(f[0])}</text>`).join('')}
      <g class="cross" visibility="hidden"><circle r="${dot + 4}" fill="none" stroke="${ink}" stroke-width="2"/></g>
    </svg><div class="tip" role="status"></div>`;
  const ring = box.querySelector('.cross circle'), at = FILMS.map((f) => [x(f[1]), y(f[2])]);
  reader(box, W, {
    count: n,
    nearest: (px, py) => at.reduce((q, [a, b], i) => (Math.hypot(a - px, b - py) < Math.hypot(at[q][0] - px, at[q][1] - py) ? i : q), 0),
    mark: (i) => { ring.setAttribute('cx', at[i][0]); ring.setAttribute('cy', at[i][1]); return at[i]; },
    text: (i) => { const [t, yr, e, b] = FILMS[i]; return `<b>${safe(t)} (${yr})</b>${earned}: ${usd(e)}<br>${budget}: ${usd(b)}`; },
  });
}
