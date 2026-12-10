// Renders the contribution graph as an animated "night shift" scan.
// No dependencies. Needs GITHUB_TOKEN. Writes dist/night-shift-dark.svg and dist/night-shift-light.svg.
import fs from 'node:fs';

const USER = process.env.GH_USER || 'soferdani';
const token = process.env.GITHUB_TOKEN;
if (!token) throw new Error('GITHUB_TOKEN missing');

const query = `query($u:String!){user(login:$u){contributionsCollection{contributionCalendar{totalContributions weeks{contributionDays{date contributionCount contributionLevel}}}}}}`;
const res = await fetch('https://api.github.com/graphql', {
  method: 'POST',
  headers: { Authorization: `bearer ${token}`, 'Content-Type': 'application/json', 'User-Agent': 'night-shift' },
  body: JSON.stringify({ query, variables: { u: USER } }),
});
const json = await res.json();
if (!json.data) throw new Error(JSON.stringify(json));
const cal = json.data.user.contributionsCollection.contributionCalendar;
const LEVEL = { NONE: 0, FIRST_QUARTILE: 1, SECOND_QUARTILE: 2, THIRD_QUARTILE: 3, FOURTH_QUARTILE: 4 };

const CELL = 11, GAP = 3, STEP = CELL + GAP, PADX = 24, TOP = 34;
const weeks = cal.weeks;
const W = PADX * 2 + weeks.length * STEP - GAP;
const GRID_H = 7 * STEP - GAP;
const H = TOP + GRID_H + 46;
const CYCLE = 11;             // seconds per loop
const COL_DELAY = 0.055;      // seconds between columns
const SWEEP = weeks.length * COL_DELAY;
const pct = (s) => ((s / CYCLE) * 100).toFixed(2);

const themes = {
  dark: { bg: '#0d1117', empty: '#161b22', lv: ['#161b22', '#2d3d10', '#4f7016', '#86b02b', '#c7f24e'], flash: '#f3ffd1', text: '#8b949e', accent: '#c7f24e', line: 'rgba(199,242,78,.9)' },
  light: { bg: '#ffffff', empty: '#ebedf0', lv: ['#ebedf0', '#dcf2a6', '#b4dd55', '#7fa82a', '#4a6a12'], flash: '#2b3a12', text: '#57606a', accent: '#4a6a12', line: 'rgba(74,106,18,.9)' },
};

function svg(t) {
  const months = [];
  let lastMonth = -1;
  weeks.forEach((w, i) => {
    const d = new Date(w.contributionDays[0].date);
    const m = d.getUTCMonth();
    if (m !== lastMonth && i < weeks.length - 2) {
      months.push(`<text x="${PADX + i * STEP}" y="${TOP - 10}" class="lbl">${d.toLocaleString('en', { month: 'short', timeZone: 'UTC' })}</text>`);
      lastMonth = m;
    }
  });

  const cells = [];
  weeks.forEach((w, i) => {
    w.contributionDays.forEach((day) => {
      const row = new Date(day.date).getUTCDay();
      const lv = LEVEL[day.contributionLevel] ?? 0;
      cells.push(`<rect x="${PADX + i * STEP}" y="${TOP + row * STEP}" width="${CELL}" height="${CELL}" rx="2" class="l${lv}" style="animation-delay:${(i * COL_DELAY).toFixed(3)}s"/>`);
    });
  });

  // keyframes: dark until the line arrives, flash, settle on the level, hold, fade out, rest
  const kf = (lv) => {
    const settle = lv === 0 ? t.empty : t.lv[lv];
    const flash = lv === 0 ? t.lv[1] : t.flash;
    return `@keyframes k${lv}{0%{fill:${t.empty}}1.2%{fill:${flash}}5%{fill:${settle}}${pct(CYCLE - 2.2 - SWEEP)}%{fill:${settle}}${pct(CYCLE - 1.2 - SWEEP)}%{fill:${t.empty}}100%{fill:${t.empty}}}`;
  };

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${USER}: ${cal.totalContributions} contributions in the last year">
<style>
.lbl{font:10px ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;fill:${t.text}}
.cmd{font:12px ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;fill:${t.text}}
.num{font:700 12px ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;fill:${t.accent}}
${[0, 1, 2, 3, 4].map((lv) => `.l${lv}{fill:${t.lv[lv]};animation:k${lv} ${CYCLE}s linear infinite backwards}`).join('\n')}
${[0, 1, 2, 3, 4].map(kf).join('\n')}
.scan{animation:scan ${CYCLE}s linear infinite}
@keyframes scan{0%{transform:translateX(0);opacity:1}${pct(SWEEP)}%{transform:translateX(${weeks.length * STEP}px);opacity:1}${pct(SWEEP + 0.3)}%{opacity:0}100%{transform:translateX(${weeks.length * STEP}px);opacity:0}}
.done{opacity:0;animation:done ${CYCLE}s linear infinite}
@keyframes done{0%,${pct(SWEEP)}%{opacity:0}${pct(SWEEP + 0.4)}%{opacity:1}${pct(CYCLE - 1.2)}%{opacity:1}${pct(CYCLE - 0.6)}%,100%{opacity:0}}
.cur{animation:blink 1s steps(1) infinite}@keyframes blink{50%{opacity:0}}
@media (prefers-reduced-motion:reduce){*{animation:none!important}.done{opacity:1}.scan{opacity:0}}
</style>
<rect width="100%" height="100%" rx="8" fill="${t.bg}"/>
${months.join('\n')}
${cells.join('\n')}
<g class="scan"><rect x="${PADX - 6}" y="${TOP - 4}" width="3" height="${GRID_H + 8}" rx="1.5" fill="${t.line}"/><rect x="${PADX - 30}" y="${TOP - 4}" width="24" height="${GRID_H + 8}" fill="${t.accent}" opacity=".08"/></g>
<text x="${PADX}" y="${TOP + GRID_H + 30}" class="cmd">$ night-shift --scan --last-year</text>
<rect x="${PADX + 246}" y="${TOP + GRID_H + 20}" width="7" height="13" fill="${t.accent}" class="cur"/>
<text x="${W - PADX}" y="${TOP + GRID_H + 30}" text-anchor="end" class="done"><tspan class="cmd">→ </tspan><tspan class="num">${cal.totalContributions.toLocaleString('en')}</tspan><tspan class="cmd"> contributions shipped</tspan></text>
</svg>
`;
}

fs.mkdirSync('dist', { recursive: true });
for (const name of Object.keys(themes)) fs.writeFileSync(`dist/night-shift-${name}.svg`, svg(themes[name]));
console.log(`ok: ${cal.totalContributions} contributions, ${weeks.length} weeks`);
