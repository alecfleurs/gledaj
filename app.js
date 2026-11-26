/* Gledaj: what's streaming, where in the world, and is it any good.
   Data: TMDB API (metadata, trending, discover), JustWatch via TMDB (availability), OMDb (IMDb / RT / Metacritic). */
'use strict';
const APP_VERSION = '0.1.0';
const TMDB = 'https://api.themoviedb.org/3';
const IMG = 'https://image.tmdb.org/t/p/';
const $ = (s, el = document) => el.querySelector(s);
const app = $('#app');

/* ---------- storage ---------- */
const store = {
  get(k, d) { try { const v = localStorage.getItem('gledaj.' + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem('gledaj.' + k, JSON.stringify(v)); } catch {} },
};
const DEFAULT_KEY_REGIONS = ['US', 'GB', 'DE', 'FR', 'ES', 'IT', 'NL', 'SE', 'NO', 'DK', 'FI', 'HR', 'SI'];
const prefs = Object.assign({
  tmdb: '', omdb: '', home: 'RS', services: [], keyRegions: DEFAULT_KEY_REGIONS,
  popRegion: 'US', popProvider: null,
}, store.get('prefs', {}));
const savePrefs = () => store.set('prefs', prefs);
let watchlist = store.get('list', []);
const saveList = () => store.set('list', watchlist);

/* ---------- helpers ---------- */
const h = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const regionNames = (() => { try { return new Intl.DisplayNames(['en'], { type: 'region' }); } catch { return null; } })();
const cname = cc => (regionNames && regionNames.of(cc)) || cc;
const flag = cc => /^[A-Z]{2}$/.test(cc) ? String.fromCodePoint(...[...cc].map(c => 0x1F1E6 + c.charCodeAt(0) - 65)) : cc;
const year = d => (d || '').slice(0, 4);
const titleOf = x => x.title || x.name || x.original_title || x.original_name || '';
const dateOf = x => x.release_date || x.first_air_date || '';
const typeOf = x => x.media_type || (x.first_air_date !== undefined || (x.name !== undefined && x.title === undefined) ? 'tv' : 'movie');
const poster = (p, w = 'w342') => p ? IMG + w + p : '';
const scoreCls = v => v >= 7 ? 'g' : v >= 5.5 ? 'y' : 'r';
const fmtN = n => n >= 1e6 ? (n / 1e6).toFixed(1) + 'M' : n >= 1e3 ? Math.round(n / 1e3) + 'k' : String(n || 0);
const fmtDate = d => { if (!d) return ''; const t = new Date(d + 'T00:00:00'); return isNaN(t) ? d : t.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }); };
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('show'), 2200); }

/* ---------- API ---------- */
const mem = new Map();
const TTL = 30 * 60 * 1000;
async function tmdb(path, params = {}) {
  const key = (prefs.tmdb || '').trim();
  if (!key) throw new Error('NOKEY');
  const u = new URL(TMDB + path);
  const bearer = key.startsWith('eyJ');
  if (!bearer) u.searchParams.set('api_key', key);
  if (!('language' in params)) params.language = 'en-US';
  for (const [k, v] of Object.entries(params)) if (v != null && v !== '') u.searchParams.set(k, v);
  const ck = u.toString();
  const hit = mem.get(ck);
  if (hit && Date.now() - hit.t < TTL) return hit.d;
  const r = await fetch(u, { headers: bearer ? { Authorization: 'Bearer ' + key, accept: 'application/json' } : { accept: 'application/json' } });
  if (r.status === 401) throw new Error('BADKEY');
  if (!r.ok) throw new Error('TMDB error ' + r.status);
  const d = await r.json();
  mem.set(ck, { t: Date.now(), d });
  return d;
}
async function omdb(imdbId) {
  const key = (prefs.omdb || '').trim();
  if (!key || !imdbId) return null;
  const ck = 'omdb:' + imdbId;
  const hit = mem.get(ck);
  if (hit) return hit.d;
  try {
    const r = await fetch(`https://www.omdbapi.com/?apikey=${encodeURIComponent(key)}&i=${encodeURIComponent(imdbId)}`);
    const d = await r.json();
    const out = d && d.Response === 'True' ? d : null;
    mem.set(ck, { t: Date.now(), d: out });
    return out;
  } catch { return null; }
}
function errBox(e) {
  if (e.message === 'NOKEY') return onboarding();
  if (e.message === 'BADKEY') return `<div class="err">TMDB rejected the API key. Check it in <a href="#/settings">Settings</a>.</div>`;
  return `<div class="err">Could not load data (${h(e.message)}). Check your connection and try again.</div>`;
}

/* ---------- trending cache (for rank badges) ---------- */
let trendRank = new Map();
async function loadTrending() {
  const d = await tmdb('/trending/all/day');
  trendRank = new Map();
  d.results.filter(x => x.media_type !== 'person').forEach((x, i) => trendRank.set(x.media_type + ':' + x.id, i + 1));
  return d.results.filter(x => x.media_type !== 'person');
}

/* ---------- availability model ---------- */
const STREAM_TYPES = ['flatrate', 'free', 'ads'];
const TYPE_LABEL = { flatrate: 'subscription', free: 'free', ads: 'free with ads', rent: 'rent', buy: 'buy' };
const normProv = n => n.replace(/\s+(Standard|Basic)\s+with\s+Ads$/i, '').replace(/\s+with\s+Ads$/i, '').trim();

function availability(wp) {
  const res = (wp && wp.results) || {};
  const byProv = new Map();
  const streamCountries = new Set(), rentCountries = new Set();
  for (const [cc, r] of Object.entries(res)) {
    for (const t of ['flatrate', 'free', 'ads', 'rent', 'buy']) {
      for (const p of r[t] || []) {
        if (STREAM_TYPES.includes(t)) streamCountries.add(cc); else rentCountries.add(cc);
        if (!STREAM_TYPES.includes(t)) continue;
        const name = normProv(p.provider_name);
        let e = byProv.get(name);
        if (!e) byProv.set(name, e = { name, ids: new Set(), logo: p.logo_path, countries: new Set(), types: new Set(), prio: p.display_priority ?? 99 });
        e.ids.add(p.provider_id); e.countries.add(cc); e.types.add(t);
        e.prio = Math.min(e.prio, p.display_priority ?? 99);
      }
    }
  }
  const key = new Set(prefs.keyRegions);
  const provs = [...byProv.values()].map(e => ({ ...e, keyHits: [...e.countries].filter(c => key.has(c)).length, mine: [...e.ids].some(id => prefs.services.includes(id)) }));
  provs.sort((a, b) => (b.mine - a.mine) || (b.keyHits - a.keyHits) || (b.countries.size - a.countries.size) || (a.prio - b.prio));
  const home = res[prefs.home] || null;
  return { res, provs, streamCountries, rentCountries, home, link: (home && home.link) || (Object.values(res)[0] || {}).link || '' };
}
function homeStreams(av) {
  if (!av.home) return [];
  const out = [];
  for (const t of STREAM_TYPES) for (const p of av.home[t] || []) out.push({ ...p, t });
  return out;
}

/* ---------- verdict (rules, no AI) ---------- */
function parseScores(d, om) {
  const s = { tmdb: d.vote_count >= 20 ? d.vote_average : null, tmdbVotes: d.vote_count || 0 };
  if (om) {
    if (om.imdbRating && om.imdbRating !== 'N/A') s.imdb = parseFloat(om.imdbRating);
    if (om.imdbVotes && om.imdbVotes !== 'N/A') s.imdbVotes = parseInt(om.imdbVotes.replace(/,/g, ''), 10);
    for (const r of om.Ratings || []) {
      if (r.Source === 'Rotten Tomatoes') s.rt = parseInt(r.Value, 10);
      if (r.Source === 'Metacritic') s.mc = parseInt(r.Value, 10);
    }
  }
  return s;
}
function verdict(d, type, s, av) {
  const parts = [];
  const aud = s.imdb ?? s.tmdb;
  const votes = s.imdbVotes ?? s.tmdbVotes;
  const crit = s.rt ?? s.mc;
  const released = dateOf(d);
  const ageDays = released ? (Date.now() - new Date(released)) / 864e5 : 9999;
  if (ageDays < 0) parts.push('<b>Not out yet</b>, arrives ' + fmtDate(released));
  else if (aud == null || votes < 100) parts.push(ageDays < 45 ? '<b>Too new to judge</b>, few ratings so far' : '<b>Little known</b>, very few ratings');
  else {
    const a = aud >= 8 ? 'Audiences love it' : aud >= 7.2 ? 'Well liked by audiences' : aud >= 6.3 ? 'Audiences are mixed to positive' : aud >= 5.3 ? 'Audiences are lukewarm' : 'Poorly received by audiences';
    parts.push('<b>' + a + '</b>');
  }
  if (crit != null) {
    const c = crit >= 85 ? 'critics rave' : crit >= 70 ? 'critics are positive' : crit >= 50 ? 'critics are split' : 'critics are negative';
    parts.push(c);
    if (aud != null && votes >= 100) {
      const gap = crit / 10 - aud;
      if (gap >= 2) parts.push('critics like it more than viewers do');
      else if (gap <= -2) parts.push('viewers like it more than critics do');
    }
  }
  if (type === 'tv' && Array.isArray(d.seasons)) {
    const ss = d.seasons.filter(x => x.season_number > 0 && x.vote_average > 0);
    if (ss.length >= 2) {
      const diff = ss[ss.length - 1].vote_average - ss[0].vote_average;
      if (diff >= 0.6) parts.push('later seasons rated higher');
      else if (diff <= -0.6) parts.push('later seasons rated lower');
    }
  }
  const rank = trendRank.get(type + ':' + d.id);
  if (rank) parts.push(`#${rank} trending worldwide today`);
  const n = av.streamCountries.size;
  if (n === 0) parts.push(av.rentCountries.size ? 'not on any subscription service yet, rent or buy only' : 'not streaming anywhere yet');
  else parts.push(`streams in ${n} ${n === 1 ? 'country' : 'countries'}`);
  const hs = homeStreams(av);
  if (n && !hs.length) parts.push(`<b>not in ${h(cname(prefs.home))}</b>`);
  return parts.join(' · ');
}

/* ---------- cards ---------- */
function card(x, showRank = true) {
  const t = typeOf(x);
  const v = x.vote_count >= 20 ? x.vote_average : null;
  const rank = showRank ? trendRank.get(t + ':' + x.id) : null;
  return `<a class="card" href="#/t/${t}/${x.id}">
    ${x.poster_path ? `<img class="pst" loading="lazy" src="${poster(x.poster_path, 'w185')}" alt="">` : `<span class="pst"></span>`}
    ${v != null ? `<span class="badge ${scoreCls(v)}">★ ${v.toFixed(1)}</span>` : ''}
    ${rank && rank <= 10 ? `<span class="rk">#${rank}</span>` : ''}
    <div class="t">${h(titleOf(x))}</div>
    <div class="m">${year(dateOf(x))}${t === 'tv' ? ' · Series' : ' · Film'}</div></a>`;
}
const row = items => items.length ? `<div class="row">${items.map(x => card(x)).join('')}</div>` : `<p class="muted">Nothing here right now.</p>`;
function listItem(x, note = '', warn = false) {
  const t = typeOf(x);
  const v = x.vote_count >= 20 ? x.vote_average : null;
  return `<a class="it" href="#/t/${t}/${x.id}">
    ${x.poster_path ? `<img loading="lazy" src="${poster(x.poster_path, 'w185')}" alt="">` : `<span class="ph"></span>`}
    <div class="b"><div class="t">${h(titleOf(x))}</div>
    <div class="m">${t === 'tv' ? 'Series' : 'Film'} · ${year(dateOf(x)) || 'TBA'}${v != null ? ` · ★ ${v.toFixed(1)}` : ''}</div>
    ${note ? `<div class="n${warn ? ' warn' : ''}">${note}</div>` : ''}</div></a>`;
}

/* ---------- onboarding ---------- */
function onboarding() {
  return `<h2>Set up Gledaj</h2>
  <p class="ov">Gledaj needs a free TMDB key to fetch titles, trending lists and worldwide streaming availability. Takes about two minutes.</p>
  <ol class="ol">
    <li>Create a free account at <a href="https://www.themoviedb.org/signup" target="_blank" rel="noopener">themoviedb.org</a>.</li>
    <li>Open <a href="https://www.themoviedb.org/settings/api" target="_blank" rel="noopener">Settings → API</a> and request a key (choose "Personal / Developer").</li>
    <li>Copy the <b>API Read Access Token</b> (long, starts with eyJ) or the shorter API Key.</li>
  </ol>
  <div class="fld"><label>TMDB key or read access token</label><input id="k1" placeholder="Paste here"></div>
  <p class="note">Optional, adds IMDb, Rotten Tomatoes and Metacritic scores: a free key from <a href="https://www.omdbapi.com/apikey.aspx" target="_blank" rel="noopener">omdbapi.com</a> (1,000 lookups a day).</p>
  <div class="fld"><label>OMDb key (optional)</label><input id="k2" placeholder="Paste here"></div>
  <button class="btn pri" id="kSave">Save and start</button>
  <p class="note">Keys stay on this device only.</p>`;
}
function bindOnboarding() {
  const b = $('#kSave'); if (!b) return;
  b.onclick = () => {
    prefs.tmdb = $('#k1').value.trim(); prefs.omdb = $('#k2').value.trim(); savePrefs();
    if (!prefs.tmdb) return toast('Paste the TMDB key first');
    route();
  };
}

/* ---------- screens ---------- */
async function homeScreen() {
  app.innerHTML = '<div class="spin"></div>';
  try {
    const [trend, week, onAir] = await Promise.all([
      loadTrending(), tmdb('/trending/all/week'), tmdb('/tv/on_the_air'),
    ]);
    app.innerHTML = `
      <h2>Trending today <span class="sub">worldwide</span></h2>${row(trend)}
      <h2>Popular on</h2>
      <div style="display:flex;gap:8px;align-items:center;margin-bottom:8px"><span class="muted">in</span><select class="reg" id="popReg">${regionOptions(prefs.popRegion)}</select></div>
      <div class="chips" id="popProv"><span class="muted">Loading services…</span></div>
      <div id="popRow"><div class="spin"></div></div>
      <h2>New episodes this week</h2>${row(onAir.results.filter(x => x.poster_path).map(x => ({ ...x, media_type: 'tv' })))}
      <h2>Trending this week</h2>${row(week.results.filter(x => x.media_type !== 'person'))}
      <p class="note" style="margin-top:24px">Streaming data by JustWatch. Metadata by TMDB.</p>`;
    $('#popReg').onchange = e => { prefs.popRegion = e.target.value; prefs.popProvider = null; savePrefs(); loadPopular(); };
    loadPopular();
  } catch (e) { app.innerHTML = errBox(e); bindOnboarding(); }
}
const REGION_LIST = ['RS', 'US', 'GB', 'DE', 'FR', 'ES', 'IT', 'NL', 'BE', 'AT', 'CH', 'SE', 'NO', 'DK', 'FI', 'IS', 'IE', 'PL', 'CZ', 'HU', 'RO', 'BG', 'GR', 'HR', 'SI', 'BA', 'ME', 'MK', 'PT', 'TR', 'CA', 'AU', 'NZ', 'BR', 'MX', 'JP', 'KR', 'IN'];
const regionOptions = sel => REGION_LIST.map(c => `<option value="${c}"${c === sel ? ' selected' : ''}>${flag(c)} ${h(cname(c))}</option>`).join('');

async function regionProviders(cc) {
  const [m, t] = await Promise.all([tmdb('/watch/providers/movie', { watch_region: cc }), tmdb('/watch/providers/tv', { watch_region: cc })]);
  const map = new Map();
  for (const p of [...t.results, ...m.results]) {
    const pr = (p.display_priorities && p.display_priorities[cc]) ?? p.display_priority ?? 99;
    const e = map.get(p.provider_id);
    if (!e || pr < e.pr) map.set(p.provider_id, { id: p.provider_id, name: p.provider_name, logo: p.logo_path, pr });
  }
  return [...map.values()].sort((a, b) => a.pr - b.pr);
}
async function loadPopular() {
  const cc = prefs.popRegion;
  const chips = $('#popProv'), out = $('#popRow');
  if (!chips) return;
  try {
    const all = await regionProviders(cc);
    const mine = all.filter(p => prefs.services.includes(p.id));
    const top = all.filter(p => !prefs.services.includes(p.id) && !/channel/i.test(p.name)).slice(0, 14);
    const shown = [...mine, ...top];
    if (!shown.length) { chips.innerHTML = '<span class="muted">No services listed for this country.</span>'; out.innerHTML = ''; return; }
    if (!shown.some(p => p.id === prefs.popProvider)) prefs.popProvider = shown[0].id;
    chips.innerHTML = shown.map(p => `<button class="chip${p.id === prefs.popProvider ? ' on' : ''}" data-id="${p.id}"><img src="${poster(p.logo, 'w92')}" alt="">${h(p.name)}</button>`).join('');
    chips.onclick = e => { const b = e.target.closest('.chip'); if (!b) return; prefs.popProvider = +b.dataset.id; savePrefs(); loadPopular(); };
    out.innerHTML = '<div class="spin"></div>';
    const q = { watch_region: cc, with_watch_providers: prefs.popProvider, with_watch_monetization_types: 'flatrate|free|ads', sort_by: 'popularity.desc' };
    const [tv, mv] = await Promise.all([tmdb('/discover/tv', q), tmdb('/discover/movie', q)]);
    const mix = [];
    for (let i = 0; i < 10; i++) { if (tv.results[i]) mix.push({ ...tv.results[i], media_type: 'tv' }); if (mv.results[i]) mix.push({ ...mv.results[i], media_type: 'movie' }); }
    out.innerHTML = row(mix);
  } catch (e) { out.innerHTML = errBox(e); }
}

/* ---------- lookup / search ---------- */
const STOP = new Set('the a an of and or to in on at for with from by is are was be now new now streaming stream streams watch where how when what why who review reviews trailer teaser season seasons episode episodes series show tv film movie release date cast official first look premiere premieres finale renewed cancelled canceled netflix hbo max prime video amazon disney disney+ apple paramount peacock hulu skyshowtime sky everything know need you your here its it this that just out coming soon available tonight week weekend full explained ending recap'.split(' '));
function candidatesFrom(raw) {
  const quoted = [...raw.matchAll(/[“"‘'«]([^”"’'»]{2,60})[”"’'»]/g)].map(m => m[1].trim());
  let text = raw.replace(/https?:\/\/\S+/g, ' ').replace(/\s+/g, ' ').trim().split(/\s[|–—-]\s/)[0].trim();
  let slug = '';
  const u = raw.match(/https?:\/\/\S+/);
  if (u) {
    try {
      const segs = new URL(u[0]).pathname.split('/').filter(Boolean).map(x => decodeURIComponent(x).replace(/\.(html?|php|aspx?)$/i, ''));
      const best = segs.filter(x => /[-_]/.test(x) && /[a-z]/i.test(x)).sort((x, y) => y.length - x.length)[0] || '';
      slug = best.replace(/[-_]+/g, ' ').replace(/\b(?=[a-z0-9]*\d)[a-z0-9]{6,}\b/gi, ' ').replace(/\s+/g, ' ').trim();
    } catch {}
  }
  const core = t => t.replace(/[^\p{L}\p{N}' ]/gu, ' ').split(/\s+/).filter(w => w && !STOP.has(w.toLowerCase()) && !/^\d+$/.test(w));
  const ct = core(text), cs = core(slug);
  const out = [...quoted, text, slug, ct.join(' '), cs.join(' '), ct.slice(0, 4).join(' '), cs.slice(0, 4).join(' '), ct.slice(0, 2).join(' ')];
  return [...new Set(out.map(x => (x || '').trim()).filter(x => x.length >= 2))].slice(0, 8);
}
async function searchScreen(raw) {
  $('#q').value = raw;
  app.innerHTML = '<div class="spin"></div>';
  try {
    const tt = raw.match(/tt\d{6,10}/);
    if (tt) {
      const f = await tmdb('/find/' + tt[0], { external_source: 'imdb_id' });
      const hit = f.movie_results[0] ? ['movie', f.movie_results[0]] : f.tv_results[0] ? ['tv', f.tv_results[0]] : null;
      if (hit) { location.replace(`#/t/${hit[0]}/${hit[1].id}`); return; }
    }
    const tm = raw.match(/themoviedb\.org\/(movie|tv)\/(\d+)/);
    if (tm) { location.replace(`#/t/${tm[1]}/${tm[2]}`); return; }
    let used = '', results = [];
    for (const c of candidatesFrom(raw)) {
      const d = await tmdb('/search/multi', { query: c, include_adult: 'false' });
      results = d.results.filter(x => x.media_type === 'movie' || x.media_type === 'tv');
      if (results.length) { used = c; break; }
    }
    if (!results.length) { app.innerHTML = `<div class="empty">No match for “${h(raw)}”.<br>Try just the title.</div>`; return; }
    results.sort((a, b) => scoreMatch(b, used) - scoreMatch(a, used));
    app.innerHTML = `${used !== raw ? `<p class="sq">Searched for “${h(used)}”</p>` : ''}
      <div class="list">${results.slice(0, 20).map(x => listItem(x, x.overview ? h(x.overview.slice(0, 90)) + (x.overview.length > 90 ? '…' : '') : '')).join('')}</div>`;
    app.querySelectorAll('.it .n').forEach(n => { n.style.color = 'var(--tx3)'; });
  } catch (e) { app.innerHTML = errBox(e); bindOnboarding(); }
}
function scoreMatch(x, q) {
  const t = titleOf(x).toLowerCase(), ql = q.toLowerCase();
  let s = Math.log10((x.popularity || 0) + 1) + Math.log10((x.vote_count || 0) + 1) * 0.5;
  if (t === ql) s += 5; else if (t.startsWith(ql) || ql.startsWith(t)) s += 2;
  const y = +year(dateOf(x)); if (y && y >= new Date().getFullYear() - 1) s += 0.8;
  return s;
}

/* ---------- title detail ---------- */
let detailTab = 'service';
async function titleScreen(type, id) {
  app.innerHTML = '<div class="spin"></div>';
  try {
    if (!trendRank.size) loadTrending().catch(() => {});
    const d = await tmdb(`/${type}/${id}`, { append_to_response: 'watch/providers,external_ids,videos,credits,recommendations' });
    const imdbId = d.imdb_id || (d.external_ids && d.external_ids.imdb_id);
    const om = await omdb(imdbId);
    const av = availability(d['watch/providers']);
    const s = parseScores(d, om);
    const inList = watchlist.some(w => w.type === type && w.id === d.id);
    const trailer = (d.videos && d.videos.results || []).find(v => v.site === 'YouTube' && v.type === 'Trailer' && v.official) || (d.videos && d.videos.results || []).find(v => v.site === 'YouTube' && (v.type === 'Trailer' || v.type === 'Teaser'));
    const meta = [];
    meta.push(type === 'tv' ? 'Series' : 'Film');
    if (dateOf(d)) meta.push(year(dateOf(d)) + (type === 'tv' && d.last_air_date && year(d.last_air_date) !== year(dateOf(d)) && d.status !== 'Returning Series' ? '–' + year(d.last_air_date) : ''));
    if (type === 'movie' && d.runtime) meta.push(`${Math.floor(d.runtime / 60)}h ${d.runtime % 60}m`);
    if (type === 'tv' && d.number_of_seasons) meta.push(`${d.number_of_seasons} season${d.number_of_seasons > 1 ? 's' : ''}`);
    if (d.genres && d.genres.length) meta.push(d.genres.slice(0, 3).map(g => g.name).join(', '));
    const origin = type === 'tv' ? (d.networks || []).map(n => n.name).slice(0, 2).join(', ') : (d.production_companies || []).map(n => n.name).slice(0, 2).join(', ');
    const next = type === 'tv' && d.next_episode_to_air;
    const status = type === 'tv' ? (d.status === 'Returning Series' ? (next ? `Next episode S${next.season_number}E${next.episode_number} on ${fmtDate(next.air_date)}` : 'Returning series, next date not announced') : d.status) : (d.status !== 'Released' ? d.status + (d.release_date ? ', ' + fmtDate(d.release_date) : '') : '');

    app.innerHTML = `
      <div class="hero" style="background-image:url('${d.backdrop_path ? IMG + 'w780' + d.backdrop_path : ''}')"><div class="in">
        ${d.poster_path ? `<img src="${poster(d.poster_path)}" alt="">` : ''}
        <div><h1>${h(titleOf(d))}</h1><div class="m">${h(meta.join(' · '))}</div>${origin ? `<div class="m">${h(origin)}</div>` : ''}</div>
      </div></div>
      <div class="verdict">${verdict(d, type, s, av)}</div>
      <div class="scores">
        ${s.imdb != null ? `<div class="sc"><div class="l">IMDb</div><div class="v" style="color:var(--ac)">${s.imdb.toFixed(1)}</div><div class="c">${fmtN(s.imdbVotes)} votes</div></div>` : ''}
        ${s.rt != null ? `<div class="sc"><div class="l">Rotten Tom.</div><div class="v" style="color:${s.rt >= 60 ? 'var(--ac2)' : 'var(--mid)'}">${s.rt}%</div><div class="c">critics</div></div>` : ''}
        ${s.mc != null ? `<div class="sc"><div class="l">Metacritic</div><div class="v">${s.mc}</div><div class="c">critics</div></div>` : ''}
        <div class="sc"><div class="l">TMDB</div><div class="v">${s.tmdb != null ? s.tmdb.toFixed(1) : '–'}</div><div class="c">${fmtN(d.vote_count)} votes</div></div>
      </div>
      <div class="acts">
        <button class="btn ${inList ? 'on' : 'pri'}" id="wl">${inList ? '✓ On watchlist' : '+ Watchlist'}</button>
        ${trailer ? `<a class="btn" href="https://www.youtube.com/watch?v=${trailer.key}" target="_blank" rel="noopener">▶ Trailer</a>` : ''}
        ${imdbId ? `<a class="btn" href="https://www.imdb.com/title/${imdbId}/" target="_blank" rel="noopener">IMDb</a>` : ''}
        ${navigator.share ? `<button class="btn" id="shr">Share</button>` : ''}
      </div>
      ${status ? `<p class="muted">${h(status)}</p>` : ''}
      ${d.overview ? `<p class="ov">${h(d.overview)}</p>` : ''}
      ${whereHtml(av)}
      ${castHtml(d.credits)}
      ${d.recommendations && d.recommendations.results.length ? `<h2>If you like this</h2>${row(d.recommendations.results.filter(x => x.media_type !== 'person'))}` : ''}`;

    $('#wl').onclick = () => {
      const i = watchlist.findIndex(w => w.type === type && w.id === d.id);
      if (i >= 0) { watchlist.splice(i, 1); toast('Removed from watchlist'); }
      else {
        watchlist.unshift({ type, id: d.id, title: titleOf(d), date: dateOf(d), poster: d.poster_path, vote: d.vote_average, votes: d.vote_count, added: Date.now(), ...snapshot(av, d, type) });
        toast('Added to watchlist');
      }
      saveList(); titleScreen(type, id);
    };
    const sh = $('#shr'); if (sh) sh.onclick = () => navigator.share({ title: titleOf(d), url: imdbId ? `https://www.imdb.com/title/${imdbId}/` : `https://www.themoviedb.org/${type}/${d.id}` }).catch(() => {});
    bindWhere(av);
  } catch (e) { app.innerHTML = errBox(e); bindOnboarding(); }
}
function snapshot(av, d, type) {
  return {
    homeProv: homeStreams(av).map(p => normProv(p.provider_name)).filter((v, i, a) => a.indexOf(v) === i),
    world: av.streamCountries.size,
    next: type === 'tv' && d.next_episode_to_air ? d.next_episode_to_air.air_date : null,
    checked: Date.now(),
  };
}

function whereHtml(av) {
  const hs = homeStreams(av);
  const hr = av.home ? [...(av.home.rent || []), ...(av.home.buy || [])] : [];
  const hrNames = [...new Set(hr.map(p => p.provider_name))];
  const homeBox = `<div class="box home"><div class="hd">${flag(prefs.home)} In ${h(cname(prefs.home))}</div>
    ${hs.length ? `<div class="logos">${dedupe(hs).map(p => `<span class="lg"><img src="${poster(p.logo_path, 'w92')}" alt="">${h(normProv(p.provider_name))}${prefs.services.includes(p.provider_id) ? '<span class="mine">yours</span>' : ''}<span class="ty">${TYPE_LABEL[p.t]}</span></span>`).join('')}</div>`
      : `<div class="muted">Not on any subscription service here.</div>`}
    ${hrNames.length ? `<div class="note">Rent or buy: ${h(hrNames.join(', '))}</div>` : ''}
  </div>`;
  const n = av.streamCountries.size;
  return `<h2>Where to watch <span class="sub">streaming in ${n} ${n === 1 ? 'country' : 'countries'}</span></h2>
    ${homeBox}
    ${av.provs.length ? `<div class="seg" id="seg"><button data-v="service" class="${detailTab === 'service' ? 'on' : ''}">By service</button><button data-v="country" class="${detailTab === 'country' ? 'on' : ''}">By country</button></div>
    <div id="whereBody">${detailTab === 'service' ? byServiceHtml(av) : byCountryHtml(av, false)}</div>` : ''}
    <p class="note">Availability data by JustWatch${av.link ? `, <a href="${h(av.link)}" target="_blank" rel="noopener">see all offers</a>` : ''}. Some services are regional (HBO Max content in the UK, for example, usually sits on Sky/NOW).</p>`;
}
function dedupe(ps) { const seen = new Set(); return ps.filter(p => { const k = normProv(p.provider_name); if (seen.has(k)) return false; seen.add(k); return true; }); }
function byServiceHtml(av, all = false) {
  const key = prefs.keyRegions;
  const list = all ? av.provs : av.provs.slice(0, 8);
  return `<div class="box">${list.map((p, i) => {
    const cs = [...p.countries];
    const keyC = key.filter(c => p.countries.has(c));
    const rest = cs.filter(c => !key.includes(c)).sort();
    return `<div class="prov"><img src="${poster(p.logo, 'w92')}" alt=""><div class="b">
      <div class="nm">${h(p.name)}${p.mine ? '<span class="mine">yours</span>' : ''}${p.types.has('flatrate') ? '' : `<span class="ty">${[...p.types].map(t => TYPE_LABEL[t]).join(', ')}</span>`}</div>
      <div class="ct">${cs.length} ${cs.length === 1 ? 'country' : 'countries'}${keyC.length ? ': ' + keyC.map(c => h(cname(c))).slice(0, 5).join(', ') + (keyC.length > 5 ? '…' : '') : ''}</div>
      <div class="fl" title="${h(cs.map(cname).join(', '))}"><span class="k">${keyC.map(flag).join('')}</span>${rest.length ? (keyC.length ? ' · ' : '') + `<span class="xr" data-i="${i}">${rest.length > 12 ? rest.slice(0, 12).map(flag).join('') + ` <a href="#" class="xm" data-i="${i}">+${rest.length - 12}</a>` : rest.map(flag).join('')}</span>` : ''}</div>
    </div></div>`;
  }).join('')}</div>${!all && av.provs.length > 8 ? `<button class="more" id="allSvc">Show all ${av.provs.length} services</button>` : ''}`;
}
function byCountryHtml(av, all) {
  const key = [prefs.home, ...prefs.keyRegions.filter(c => c !== prefs.home)];
  const ccs = all ? [...new Set([...key.filter(c => av.res[c]), ...Object.keys(av.res).sort((a, b) => cname(a).localeCompare(cname(b)))])] : key;
  return `<div class="box">${ccs.map(cc => {
    const r = av.res[cc];
    const st = r ? dedupe(STREAM_TYPES.flatMap(t => (r[t] || []).map(p => ({ ...p, t })))) : [];
    const rb = r ? [...new Set([...(r.rent || []), ...(r.buy || [])].map(p => p.provider_name))] : [];
    return `<div class="ctry"><div class="f">${flag(cc)}</div><div class="b"><div class="nm">${h(cname(cc))}</div>
      <div class="pv">${st.length ? st.map(p => h(normProv(p.provider_name)) + (prefs.services.includes(p.provider_id) ? ' <span class="mine">yours</span>' : '')).join(', ') : '<span class="muted">Not streaming</span>'}${rb.length && !st.length ? `<span class="muted">, rent/buy: ${h(rb.slice(0, 3).join(', '))}</span>` : ''}</div></div></div>`;
  }).join('')}</div>${!all ? `<button class="more" id="allCty">Show all ${Object.keys(av.res).length} countries with any offer</button>` : ''}`;
}
function bindWhere(av) {
  const seg = $('#seg'); if (!seg) return;
  const body = $('#whereBody');
  const wire = () => {
    const a = $('#allSvc'); if (a) a.onclick = () => { body.innerHTML = byServiceHtml(av, true); wire(); };
    const c = $('#allCty'); if (c) c.onclick = () => { body.innerHTML = byCountryHtml(av, true); wire(); };
    body.querySelectorAll('.xm').forEach(x => x.onclick = e => {
      e.preventDefault();
      const p = av.provs[+x.dataset.i];
      const rest = [...p.countries].filter(c => !prefs.keyRegions.includes(c)).sort();
      x.parentElement.innerHTML = rest.map(c => `<span title="${h(cname(c))}">${flag(c)}</span>`).join('');
    });
  };
  seg.onclick = e => {
    const b = e.target.closest('button'); if (!b) return;
    detailTab = b.dataset.v;
    seg.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b));
    body.innerHTML = detailTab === 'service' ? byServiceHtml(av) : byCountryHtml(av, false);
    wire();
  };
  wire();
}
function castHtml(c) {
  const cast = (c && c.cast || []).slice(0, 12);
  if (!cast.length) return '';
  return `<h2>Cast</h2><div class="cast">${cast.map(p => `<div>${p.profile_path ? `<img loading="lazy" src="${IMG}w185${p.profile_path}" alt="">` : '<span class="ph"></span>'}${h(p.name)}<div class="r">${h(p.character || '')}</div></div>`).join('')}</div>`;
}

/* ---------- watchlist ---------- */
function listScreen() {
  if (!watchlist.length) { app.innerHTML = `<div class="empty">Your watchlist is empty.<br>Open any title and tap “+ Watchlist”.</div>`; return; }
  const rows = watchlist.map(w => {
    const x = { id: w.id, media_type: w.type, title: w.type === 'movie' ? w.title : undefined, name: w.type === 'tv' ? w.title : undefined, poster_path: w.poster, vote_average: w.vote, vote_count: w.votes, release_date: w.date, first_air_date: w.date };
    let note = '', warn = false;
    if (w.change) note = '🆕 ' + h(w.change);
    else if (w.homeProv && w.homeProv.length) note = `${flag(prefs.home)} ${h(w.homeProv.join(', '))}`;
    else { note = w.world ? `Not in ${h(cname(prefs.home))}, streams in ${w.world} countries` : 'Not streaming yet'; warn = true; }
    if (w.next) note += ` · next ep ${fmtDate(w.next)}`;
    return listItem(x, note, warn && !w.change);
  }).join('');
  const last = Math.max(...watchlist.map(w => w.checked || 0));
  app.innerHTML = `<h2>Watchlist <span class="sub">${watchlist.length}</span></h2>
    <button class="btn pri" id="chk">↻ Check availability</button>
    <p class="note">${last ? 'Last checked ' + new Date(last).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : ''}</p>
    <div class="list">${rows}</div>`;
  $('#chk').onclick = checkWatchlist;
}
async function checkWatchlist() {
  const b = $('#chk'); b.disabled = true;
  let changes = 0;
  for (let i = 0; i < watchlist.length; i++) {
    const w = watchlist[i];
    b.textContent = `Checking ${i + 1}/${watchlist.length}…`;
    try {
      mem.clear();
      const d = await tmdb(`/${w.type}/${w.id}`, { append_to_response: 'watch/providers' });
      const snap = snapshot(availability(d['watch/providers']), d, w.type);
      const added = snap.homeProv.filter(p => !(w.homeProv || []).includes(p));
      if (added.length) { w.change = `Now in ${cname(prefs.home)}: ${added.join(', ')}`; changes++; }
      else if (snap.world > (w.world || 0) && !(w.homeProv || []).length) { w.change = `Now streams in ${snap.world} countries (was ${w.world || 0})`; changes++; }
      else delete w.change;
      Object.assign(w, snap, { vote: d.vote_average, votes: d.vote_count });
    } catch (e) { if (e.message === 'NOKEY' || e.message === 'BADKEY') break; }
  }
  saveList();
  toast(changes ? `${changes} update${changes > 1 ? 's' : ''} found` : 'No changes');
  listScreen();
}

/* ---------- settings ---------- */
async function settingsScreen() {
  app.innerHTML = `<h2>Settings</h2>
    <div class="fld"><label>Home country</label><select id="sHome">${regionOptions(prefs.home)}</select></div>
    <div class="fld"><label>Countries to highlight elsewhere (codes, comma separated)</label><input id="sKey" value="${h(prefs.keyRegions.join(', '))}"></div>
    <h3>My services</h3>
    <p class="note">Ticked services get a “yours” badge and show first. Pick from your home country and the US list.</p>
    <input id="sFind" class="fld" style="width:100%;background:var(--bg3);border:1px solid var(--line);border-radius:10px;padding:9px" placeholder="Filter services">
    <div class="chips" id="sSvc" style="flex-wrap:wrap;overflow:visible"><span class="muted">${prefs.tmdb ? 'Loading…' : 'Add a TMDB key first.'}</span></div>
    <h3>API keys</h3>
    <div class="fld"><label>TMDB key or read access token</label><input id="sT" value="${h(prefs.tmdb)}"></div>
    <div class="fld"><label>OMDb key (IMDb, Rotten Tomatoes, Metacritic)</label><input id="sO" value="${h(prefs.omdb)}"></div>
    <button class="btn pri" id="sSave">Save</button>
    <h3>About</h3>
    <p class="note">Gledaj ${APP_VERSION}. Streaming availability data by <a href="https://www.justwatch.com" target="_blank" rel="noopener">JustWatch</a>. This product uses the TMDB API but is not endorsed or certified by TMDB. Ratings via OMDb.</p>`;
  $('#sSave').onclick = () => {
    prefs.home = $('#sHome').value;
    prefs.keyRegions = $('#sKey').value.toUpperCase().split(/[^A-Z]+/).filter(c => c.length === 2);
    if (!prefs.keyRegions.length) prefs.keyRegions = DEFAULT_KEY_REGIONS;
    prefs.tmdb = $('#sT').value.trim(); prefs.omdb = $('#sO').value.trim();
    savePrefs(); mem.clear(); toast('Saved'); settingsScreen();
  };
  if (!prefs.tmdb) return;
  try {
    const [a, b] = await Promise.all([regionProviders(prefs.home), prefs.home === 'US' ? [] : regionProviders('US')]);
    const seen = new Set(); const all = [...a, ...b].filter(p => !seen.has(p.id) && seen.add(p.id) && !/channel/i.test(p.name));
    const box = $('#sSvc');
    const draw = f => {
      const fl = f.toLowerCase();
      const items = all.filter(p => !fl || p.name.toLowerCase().includes(fl) || prefs.services.includes(p.id));
      items.sort((x, y) => prefs.services.includes(y.id) - prefs.services.includes(x.id));
      box.innerHTML = items.slice(0, fl ? 60 : 30).map(p => `<button class="chip${prefs.services.includes(p.id) ? ' on' : ''}" data-id="${p.id}"><img loading="lazy" src="${poster(p.logo, 'w92')}" alt="">${h(p.name)}</button>`).join('');
    };
    draw('');
    $('#sFind').oninput = e => draw(e.target.value);
    box.onclick = e => {
      const c = e.target.closest('.chip'); if (!c) return;
      const id = +c.dataset.id, i = prefs.services.indexOf(id);
      if (i >= 0) prefs.services.splice(i, 1); else prefs.services.push(id);
      savePrefs(); c.classList.toggle('on');
    };
  } catch (e) { $('#sSvc').innerHTML = errBox(e); }
}

/* ---------- router ---------- */
function route() {
  const hash = location.hash.slice(1) || '/';
  const [path, qs] = hash.split('?');
  const tab = path.startsWith('/list') ? 'list' : path.startsWith('/settings') ? 'settings' : 'home';
  document.querySelectorAll('nav.tabs a').forEach(a => a.classList.toggle('on', a.dataset.t === tab));
  window.scrollTo(0, 0);
  if (!path.startsWith('/search')) $('#q').value = '';
  if (!prefs.tmdb && !path.startsWith('/settings')) { app.innerHTML = onboarding(); bindOnboarding(); return; }
  let m;
  if ((m = path.match(/^\/t\/(movie|tv)\/(\d+)/))) return titleScreen(m[1], +m[2]);
  if (path.startsWith('/search')) return searchScreen(new URLSearchParams(qs || '').get('q') || '');
  if (path.startsWith('/list')) return listScreen();
  if (path.startsWith('/settings')) return settingsScreen();
  return homeScreen();
}
$('#sbar').onsubmit = e => {
  e.preventDefault();
  const q = $('#q').value.trim();
  if (q) { $('#q').blur(); location.hash = '#/search?q=' + encodeURIComponent(q); }
};
window.addEventListener('hashchange', route);

/* share target: Android "Share → Gledaj" from a news app or browser */
(() => {
  const p = new URLSearchParams(location.search);
  const shared = [p.get('title'), p.get('text'), p.get('url')].filter(Boolean).join(' ').trim();
  if (shared) {
    history.replaceState(null, '', location.pathname + '#/search?q=' + encodeURIComponent(shared));
  }
})();
route();

if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
