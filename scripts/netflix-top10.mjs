// Downloads Netflix's official weekly Top 10 (global + per country) and keeps only the latest week.
// Output: data/netflix-top10.json
import { writeFileSync, mkdirSync } from 'node:fs';

const BASES = ['https://www.netflix.com/tudum/top10/data/', 'https://top10.netflix.com/data/'];
const UA = { 'user-agent': 'Mozilla/5.0 (gledaj top10 fetcher)' };

async function getTsv(name) {
  for (const b of BASES) {
    try {
      const r = await fetch(b + name, { headers: UA, redirect: 'follow' });
      const ct = r.headers.get('content-type') || '';
      const txt = r.ok ? await r.text() : '';
      if (r.ok && txt.startsWith('country_name') || r.ok && txt.startsWith('week')) { console.log(`ok ${b}${name} ${(txt.length / 1e6).toFixed(1)} MB`); return txt; }
      console.log(`skip ${b}${name}: HTTP ${r.status} ${ct} ${txt.slice(0, 60).replace(/\s+/g, ' ')}`);
    } catch (e) { console.log(`fail ${b}${name}: ${e.message}`); }
  }
  throw new Error('Could not download ' + name);
}
function parse(txt) {
  const lines = txt.split(/\r?\n/).filter(Boolean);
  const head = lines.shift().split('\t');
  return lines.map(l => { const c = l.split('\t'); const o = {}; head.forEach((h, i) => o[h] = c[i]); return o; });
}
const clean = s => (!s || s === 'N/A') ? '' : s;

const countries = parse(await getTsv('all-weeks-countries.tsv'));
const cWeek = countries.reduce((m, r) => r.week > m ? r.week : m, '');
const byCountry = {};
for (const r of countries) {
  if (r.week !== cWeek) continue;
  const cc = r.country_iso2;
  const cat = r.category === 'Films' ? 'films' : 'tv';
  ((byCountry[cc] ||= { name: r.country_name, tv: [], films: [] })[cat]).push({
    r: +r.weekly_rank, t: r.show_title, s: clean(r.season_title), w: +r.cumulative_weeks_in_top_10,
  });
}
for (const c of Object.values(byCountry)) { c.tv.sort((a, b) => a.r - b.r); c.films.sort((a, b) => a.r - b.r); }

const global = parse(await getTsv('all-weeks-global.tsv'));
const gWeek = global.reduce((m, r) => r.week > m ? r.week : m, '');
const glob = global.filter(r => r.week === gWeek).map(r => ({
  c: r.category, r: +r.weekly_rank, t: r.show_title, s: clean(r.season_title),
  v: +r.weekly_views || 0, h: +r.weekly_hours_viewed || 0, w: +r.cumulative_weeks_in_top_10,
})).sort((a, b) => a.c.localeCompare(b.c) || a.r - b.r);

mkdirSync('data', { recursive: true });
const out = { updated: new Date().toISOString(), week: cWeek, globalWeek: gWeek, countries: byCountry, global: glob };
writeFileSync('data/netflix-top10.json', JSON.stringify(out));
console.log(`week ${cWeek}: ${Object.keys(byCountry).length} countries, RS present: ${!!byCountry.RS}; global week ${gWeek}: ${glob.length} rows`);
