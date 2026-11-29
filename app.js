/* Gledaj: what's streaming, where in the world, and is it any good.
   Data: TMDB API (metadata, trending, discover), JustWatch via TMDB (availability),
   OMDb (IMDb / RT / Metacritic), Netflix official weekly Top 10 (data/netflix-top10.json, refreshed by a GitHub Action). */
'use strict';
const APP_VERSION = '0.4.0';
const APP_DATE = '2026-11-29';
const TMDB = 'https://api.themoviedb.org/3';
const IMG = 'https://image.tmdb.org/t/p/';
const $ = (s, el = document) => el.querySelector(s);

/* ---------- storage ---------- */
const store = {
  get(k, d) { try { const v = localStorage.getItem('gledaj.' + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem('gledaj.' + k, JSON.stringify(v)); } catch {} },
};
const DEFAULT_KEY_REGIONS = ['US', 'GB', 'DE', 'FR', 'ES', 'IT', 'NL', 'SE', 'NO', 'DK', 'FI', 'HR', 'SI'];
const prefs = Object.assign({
  tmdb: '', omdb: '', home: 'RS', services: [], keyRegions: DEFAULT_KEY_REGIONS,
  popRegion: 'US', popProvider: null, lang: 'sr', genres: [], gType: 'both', gSort: 'pop', gMine: false,
  nfRegion: null, nfCat: 'tv', listSort: 'added', listFilter: 'all', homeTab: null, mineSort: 'pop', topTab: 'netflix',
}, store.get('prefs', {}));
const savePrefs = () => store.set('prefs', prefs);
if (!store.get('srDefault', false)) { prefs.lang = 'sr'; store.set('srDefault', true); savePrefs(); } // 0.3.0: Serbian is the default
let watchlist = store.get('list', []);
let saveList = () => store.set('list', watchlist);

/* ---------- i18n (English keys, Serbian Latin translations) ---------- */
const SR = {
  'what\'s on, where, and is it good': 'šta gledati, gde, i da li vredi',
  'Title, IMDb link or news link': 'Naziv, IMDb link ili link vesti',
  'Discover': 'Otkrij', 'Watchlist': 'Lista', 'Settings': 'Podešavanja',
  'Trending today': 'Popularno danas', 'worldwide': 'u svetu', 'Trending this week': 'Popularno ove nedelje',
  'Popular on': 'Popularno na', 'in': 'u', 'Loading services…': 'Učitavam servise…',
  'No services listed for this country.': 'Za ovu zemlju nema servisa.',
  'New episodes this week': 'Nove epizode ove nedelje', 'Nothing here right now.': 'Trenutno nema ničega.',
  'On my services': 'Na mojim servisima', 'Popular': 'Popularno', 'Newest': 'Najnovije',
  'Pick the services you pay for in Settings to see what\'s on them here.': 'Izaberi servise koje plaćaš u Podešavanjima i ovde ćeš videti šta je na njima.',
  'Choose services': 'Izaberi servise',
  'Netflix Top 10 this week': 'Netflix Top 10 ove nedelje', 'Series': 'Serija', 'Films': 'Filmovi', 'Film': 'Film',
  'Netflix is the only service that publishes official Top 10 lists per country.': 'Netflix je jedini servis koji objavljuje zvanične Top 10 liste po zemljama.',
  'No Netflix Top 10 for this country.': 'Netflix nema Top 10 za ovu zemlju.',
  'Week of {0}': 'Nedelja od {0}',
  'Streaming data by JustWatch. Metadata by TMDB.': 'Podaci o strimingu: JustWatch. Podaci o naslovima: TMDB.',
  'Install Gledaj': 'Instaliraj Gledaj', 'Install': 'Instaliraj',
  'Add it to your home screen and share news links straight into it.': 'Dodaj ga na početni ekran i deli linkove vesti direktno u aplikaciju.',
  'On iPhone: tap Share, then “Add to Home Screen”.': 'Na iPhone-u: dodirni Deli, pa „Dodaj na početni ekran”.',
  'Updated to {0}': 'Ažurirano na {0}', 'What\'s new': 'Šta je novo',
  'TV series': 'Serije', 'Genres': 'Žanrovi', 'Origin': 'Poreklo', 'For you': 'Za tebe', 'Follow': 'Prati', 'Following': 'Pratiš',
  'Follow genres to get your own rows here.': 'Prati žanrove i ovde ćeš dobiti svoje redove.',
  'Top rated': 'Najbolje ocenjeno', 'Both': 'Oba', 'Only my services': 'Samo moji servisi', 'More': 'Još',
  'Following genres fills Discover with your own rows.': 'Praćeni žanrovi pune ekran Otkrij tvojim redovima.',
  'Invite someone': 'Pozovi nekoga', 'Share invite link': 'Podeli link za poziv', 'Link copied': 'Link je kopiran',
  'One-tap setup for family: the link carries your TMDB and OMDb keys, so share it only with people you trust. Their watchlist, services and genres stay their own.': 'Podešavanje jednim dodirom za porodicu: link nosi tvoje TMDB i OMDb ključeve, zato ga deli samo sa ljudima kojima veruješ. Njihova lista, servisi i žanrovi ostaju njihovi.',
  'Gledaj is set up. Pick your services and genres in Settings.': 'Gledaj je podešen. Izaberi svoje servise i žanrove u Podešavanjima.',
  'This invite link is not valid.': 'Ovaj link za poziv nije ispravan.',
  'Gledaj invite': 'Poziv za Gledaj', 'Open this link to set up Gledaj in one tap:': 'Otvori ovaj link da podesiš Gledaj jednim dodirom:',
  'My genres': 'Moji žanrovi',
  'Home': 'Početna', 'Top lists': 'Top liste', 'Today worldwide': 'Danas u svetu', 'This week': 'Ove nedelje', 'New episodes': 'Nove epizode',
  'Follow a few genres and this tab fills with what you like.': 'Prati nekoliko žanrova i ovde će se pojaviti ono što voliš.',
  'All genres': 'Svi žanrovi', 'Genres you follow': 'Žanrovi koje pratiš', 'not available': 'nije dostupno', 'rent or buy only': 'samo iznajmljivanje ili kupovina',
  'Global: #{0}': 'Svet: #{0}',
  // search
  'No match for “{0}”.': 'Nema rezultata za „{0}”.', 'Try just the title.': 'Probaj samo naziv.',
  'Searched for “{0}”': 'Traženo: „{0}”', 'Best match': 'Najbolje poklapanje', 'Other results': 'Ostali rezultati',
  'Likely matches': 'Moguća poklapanja',
  // detail
  'Series ': 'Serija', 'season': 'sezona', 'seasons': 'sezone/a',
  '+ Watchlist': '+ Na listu', '✓ On watchlist': '✓ Na listi', 'Trailer': 'Trejler', 'Share': 'Podeli',
  'Added to watchlist': 'Dodato na listu', 'Removed from watchlist': 'Uklonjeno sa liste',
  'Next episode S{0}E{1} on {2}': 'Sledeća epizoda S{0}E{1}: {2}',
  'Returning series, next date not announced': 'Serija se nastavlja, datum nije najavljen',
  'votes': 'glasova', 'critics': 'kritičari',
  'Where to watch': 'Gde gledati', 'Not on any subscription service here.': 'Nije ni na jednom pretplatnom servisu ovde.',
  'Rent or buy: {0}': 'Iznajmljivanje ili kupovina: {0}', 'By service': 'Po servisu', 'By country': 'Po zemlji',
  'Show all {0} services': 'Prikaži sve servise ({0})', 'Show all {0} countries with any offer': 'Prikaži sve zemlje sa ponudom ({0})',
  'Not streaming': 'Ne strimuje se', 'rent/buy: {0}': 'iznajmi/kupi: {0}', 'yours': 'tvoj',
  'Availability data by JustWatch': 'Podaci o dostupnosti: JustWatch', 'see all offers': 'sve ponude',
  'Some services are regional (HBO Max content in the UK, for example, usually sits on Sky/NOW).': 'Neki servisi su regionalni (HBO Max sadržaj je u Velikoj Britaniji obično na Sky/NOW).',
  'Cast': 'Glumci', 'If you like this': 'Ako ti se dopada',
  'subscription': 'pretplata', 'free': 'besplatno', 'free with ads': 'besplatno uz reklame', 'rent': 'iznajmi', 'buy': 'kupi',
  'Netflix Top 10': 'Netflix Top 10', 'Top 10 in {0}': 'Top 10 u {0}', '#1 in {0}': '#1 u {0}',
  'Global: #{0} in {1}': 'Svet: #{0} u kategoriji {1}', '{0} views': '{0} pregleda', '{0} weeks in Top 10': 'nedelja u Top 10: {0}',
  'Not in any Netflix Top 10 this week.': 'Ove nedelje nije ni u jednoj Netflix Top 10 listi.',
  'Official Netflix data, week of {0}': 'Zvanični Netflix podaci, nedelja od {0}',
  // verdict
  'Not out yet': 'Još nije izašlo', 'arrives {0}': 'stiže {0}', 'Too new to judge': 'Prerano za ocenu', 'few ratings so far': 'malo ocena za sada',
  'Little known': 'Malo poznato', 'very few ratings': 'veoma malo ocena',
  'Audiences love it': 'Publika ga obožava', 'Well liked by audiences': 'Publika ga voli', 'Audiences are mixed to positive': 'Publika je uglavnom zadovoljna',
  'Audiences are lukewarm': 'Publika je mlaka', 'Poorly received by audiences': 'Publika ga loše ocenjuje',
  'critics rave': 'kritičari oduševljeni', 'critics are positive': 'kritike pozitivne', 'critics are split': 'kritike podeljene', 'critics are negative': 'kritike negativne',
  'critics like it more than viewers do': 'kritičari ga vole više od publike', 'viewers like it more than critics do': 'publika ga voli više od kritičara',
  'later seasons rated higher': 'novije sezone bolje ocenjene', 'later seasons rated lower': 'novije sezone slabije ocenjene',
  '#{0} trending worldwide today': '#{0} u svetu danas',
  'Netflix Top 10 in {0}': 'Netflix Top 10 u {0}',
  'not on any subscription service yet, rent or buy only': 'još nije na pretplatnim servisima, samo iznajmljivanje ili kupovina',
  'not streaming anywhere yet': 'još se nigde ne strimuje', 'streams in {0}': 'strimuje se u {0}', 'not available in {0}': '{0}: nije dostupno',
  // watchlist
  'Your watchlist is empty.': 'Lista je prazna.', 'Open any title and tap “+ Watchlist”.': 'Otvori naslov i dodirni „+ Na listu”.',
  'Check availability': 'Proveri dostupnost', 'Last checked {0}': 'Poslednja provera {0}', 'Checking {0}/{1}…': 'Proveravam {0}/{1}…',
  '{0} updates found': 'Pronađeno izmena: {0}', 'No changes': 'Nema izmena',
  'Not in {0}, streams in {1}': '{0}: nije dostupno, strimuje se u {1}', 'Not streaming yet': 'Još se ne strimuje', 'next ep {0}': 'sledeća ep. {0}',
  'Now in {0}: {1}': '{0} sada: {1}', 'Now streams in {0} (was {1})': 'Sada se strimuje u {0} (bilo {1})',
  'Recently added': 'Nedavno dodato', 'Rating': 'Ocena', 'Title': 'Naziv', 'Next episode': 'Sledeća epizoda',
  'All': 'Sve', 'Available here': 'Dostupno ovde', 'Not here': 'Nije ovde', 'Nothing matches this filter.': 'Ništa ne odgovara filteru.',
  // settings
  'Language': 'Jezik', 'Home country': 'Matična zemlja',
  'Countries to highlight elsewhere (codes, comma separated)': 'Zemlje koje se ističu (kodovi, odvojeni zarezom)',
  'My services': 'Moji servisi',
  'Ticked services get a “yours” badge, show first, and feed the “On my services” rows.': 'Označeni servisi dobijaju oznaku „tvoj”, prikazuju se prvi i pune redove „Na mojim servisima”.',
  'Filter services': 'Filtriraj servise', 'Add a TMDB key first.': 'Prvo dodaj TMDB ključ.', 'Loading…': 'Učitavam…',
  'API keys': 'API ključevi', 'TMDB key or read access token': 'TMDB ključ ili read access token',
  'OMDb key (IMDb, Rotten Tomatoes, Metacritic)': 'OMDb ključ (IMDb, Rotten Tomatoes, Metacritic)', 'Save': 'Sačuvaj', 'Saved': 'Sačuvano',
  'App': 'Aplikacija', 'Version {0}': 'Verzija {0}', 'Installed': 'Instalirano',
  'About': 'O aplikaciji',
  'Gledaj shows what is streaming, where in the world, and whether it is worth watching.': 'Gledaj pokazuje šta se strimuje, gde u svetu i da li vredi gledati.',
  'Availability data by JustWatch. This product uses the TMDB API but is not endorsed or certified by TMDB. Ratings via OMDb. Top 10 lists from Netflix.': 'Podaci o dostupnosti: JustWatch. Ovaj proizvod koristi TMDB API, ali ga TMDB ne podržava niti sertifikuje. Ocene preko OMDb. Top 10 liste: Netflix.',
  'New': 'Novo', 'Change': 'Promena', 'Fix': 'Ispravka', 'Back': 'Nazad',
  // onboarding
  'Set up Gledaj': 'Podesi Gledaj',
  'Gledaj needs a free TMDB key to fetch titles, trending lists and worldwide streaming availability. Takes about two minutes.': 'Gledaj traži besplatan TMDB ključ za naslove, popularne liste i dostupnost u svetu. Traje oko dva minuta.',
  'Save and start': 'Sačuvaj i počni', 'Keys stay on this device only.': 'Ključevi ostaju samo na ovom uređaju.', 'Paste here': 'Nalepi ovde',
  'Paste the TMDB key first': 'Prvo nalepi TMDB ključ', 'OMDb key (optional)': 'OMDb ključ (opciono)',
  'TMDB rejected the API key. Check it in Settings.': 'TMDB je odbio ključ. Proveri ga u Podešavanjima.',
  'Could not load data ({0}). Check your connection and try again.': 'Podaci nisu učitani ({0}). Proveri vezu i pokušaj ponovo.',
};
const t = (s, ...a) => {
  let out = prefs.lang === 'sr' && SR[s] != null ? SR[s] : s;
  a.forEach((v, i) => { out = out.split('{' + i + '}').join(v); });
  return out;
};
const plural = (n, en1, enN, sr1, sr2, sr5) => {
  if (prefs.lang !== 'sr') return `${n} ${n === 1 ? en1 : enN}`;
  const m10 = n % 10, m100 = n % 100;
  return `${n} ${m10 === 1 && m100 !== 11 ? sr1 : m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14) ? sr2 : sr5}`;
};
const nCountries = n => plural(n, 'country', 'countries', 'zemlji', 'zemlje', 'zemalja');
const nSeasons = n => plural(n, 'season', 'seasons', 'sezona', 'sezone', 'sezona');
const locale = () => prefs.lang === 'sr' ? 'sr-Latn-RS' : 'en-GB';

/* ---------- helpers ---------- */
const h = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
let regionNames = null;
const cname = cc => {
  if (!regionNames || regionNames.l !== prefs.lang) { try { regionNames = new Intl.DisplayNames([locale()], { type: 'region' }); regionNames.l = prefs.lang; } catch { regionNames = null; } }
  return (regionNames && regionNames.of(cc)) || cc;
};
const flag = cc => /^[A-Z]{2}$/.test(cc) ? String.fromCodePoint(...[...cc].map(c => 0x1F1E6 + c.charCodeAt(0) - 65)) : cc;
const year = d => (d || '').slice(0, 4);
const titleOf = x => x.title || x.name || x.original_title || x.original_name || '';
const dateOf = x => x.release_date || x.first_air_date || '';
const typeOf = x => x.media_type || (x.first_air_date !== undefined || (x.name !== undefined && x.title === undefined) ? 'tv' : 'movie');
const poster = (p, w = 'w342') => p ? IMG + w + p : '';
const scoreCls = v => v >= 7 ? 'g' : v >= 5.5 ? 'y' : 'r';
const fmtN = n => n >= 1e6 ? (n / 1e6).toFixed(1) + 'M' : n >= 1e3 ? Math.round(n / 1e3) + 'k' : String(n || 0);
const fmtDate = d => { if (!d) return ''; const x = new Date(d + 'T00:00:00'); return isNaN(x) ? d : x.toLocaleDateString(locale(), { day: 'numeric', month: 'short', year: 'numeric' }); };
const norm = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').trim();
const today = () => new Date().toISOString().slice(0, 10);
function toast(msg) { const el = $('#toast'); el.textContent = msg; el.classList.add('show'); clearTimeout(toast.t); toast.t = setTimeout(() => el.classList.remove('show'), 2200); }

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
  if (!r.ok) throw new Error('TMDB ' + r.status);
  const d = await r.json();
  mem.set(ck, { t: Date.now(), d });
  return d;
}
async function omdb(imdbId) {
  const key = (prefs.omdb || '').trim();
  if (!key || !imdbId) return null;
  const ck = 'omdb:' + imdbId;
  if (mem.has(ck)) return mem.get(ck).d;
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
  if (e.message === 'BADKEY') return `<div class="err">${h(t('TMDB rejected the API key. Check it in Settings.'))} <a href="#/settings">→</a></div>`;
  return `<div class="err">${h(t('Could not load data ({0}). Check your connection and try again.', e.message))}</div>`;
}

/* ---------- Netflix Top 10 (official weekly data) ---------- */
let nfData = null;
async function loadNetflix() {
  if (nfData) return nfData;
  try {
    const r = await fetch('data/netflix-top10.json', { cache: 'no-cache' });
    if (!r.ok) throw 0;
    const d = await r.json();
    const idx = new Map();
    for (const [cc, c] of Object.entries(d.countries || {})) {
      for (const cat of ['tv', 'films']) for (const e of c[cat]) {
        const k = cat + ':' + norm(e.t);
        if (!idx.has(k)) idx.set(k, []);
        idx.get(k).push({ cc, r: e.r, s: e.s, w: e.w });
      }
    }
    const gidx = new Map();
    for (const g of d.global || []) {
      const k = (g.c.startsWith('TV') ? 'tv' : 'films') + ':' + norm(g.t);
      if (!gidx.has(k) || g.r < gidx.get(k).r) gidx.set(k, g);
    }
    nfData = { ...d, idx, gidx };
  } catch { nfData = { countries: {}, idx: new Map(), gidx: new Map(), missing: true }; }
  return nfData;
}
function netflixFor(d, type) {
  if (!nfData || !nfData.idx.size) return null;
  const cat = type === 'tv' ? 'tv' : 'films';
  for (const name of [d.name || d.title, d.original_name || d.original_title]) {
    const k = cat + ':' + norm(name);
    const hits = nfData.idx.get(k);
    if (hits && hits.length) return { hits: hits.slice().sort((a, b) => a.r - b.r), global: nfData.gidx.get(k) || null };
    const g = nfData.gidx.get(k);
    if (g) return { hits: [], global: g };
  }
  return null;
}

/* ---------- trending cache (for rank badges) ---------- */
let trendRank = new Map();
const weekRank = new Map();
async function loadTrending(span = 'day') {
  const d = await tmdb('/trending/all/' + span);
  const list = d.results.filter(x => x.media_type !== 'person');
  const m = span === 'day' ? (trendRank = new Map()) : weekRank;
  list.forEach((x, i) => m.set(x.media_type + ':' + x.id, i + 1));
  return list;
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
    for (const ty of ['flatrate', 'free', 'ads', 'rent', 'buy']) {
      for (const p of r[ty] || []) {
        if (STREAM_TYPES.includes(ty)) streamCountries.add(cc); else { rentCountries.add(cc); continue; }
        const name = normProv(p.provider_name);
        let e = byProv.get(name);
        if (!e) byProv.set(name, e = { name, ids: new Set(), logo: p.logo_path, countries: new Set(), types: new Set(), prio: p.display_priority ?? 99 });
        e.ids.add(p.provider_id); e.countries.add(cc); e.types.add(ty);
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
  for (const ty of STREAM_TYPES) for (const p of av.home[ty] || []) out.push({ ...p, t: ty });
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
function verdict(d, type, s, av, nf) {
  const parts = [];
  const aud = s.imdb ?? s.tmdb;
  const votes = s.imdbVotes ?? s.tmdbVotes;
  const crit = s.rt ?? s.mc;
  const released = dateOf(d);
  const ageDays = released ? (Date.now() - new Date(released)) / 864e5 : 9999;
  if (ageDays < 0) parts.push(`<b>${t('Not out yet')}</b>, ${t('arrives {0}', fmtDate(released))}`);
  else if (aud == null || votes < 100) parts.push(ageDays < 45 ? `<b>${t('Too new to judge')}</b>, ${t('few ratings so far')}` : `<b>${t('Little known')}</b>, ${t('very few ratings')}`);
  else parts.push('<b>' + t(aud >= 8 ? 'Audiences love it' : aud >= 7.2 ? 'Well liked by audiences' : aud >= 6.3 ? 'Audiences are mixed to positive' : aud >= 5.3 ? 'Audiences are lukewarm' : 'Poorly received by audiences') + '</b>');
  if (crit != null) {
    parts.push(t(crit >= 85 ? 'critics rave' : crit >= 70 ? 'critics are positive' : crit >= 50 ? 'critics are split' : 'critics are negative'));
    if (aud != null && votes >= 100) {
      const gap = crit / 10 - aud;
      if (gap >= 2) parts.push(t('critics like it more than viewers do'));
      else if (gap <= -2) parts.push(t('viewers like it more than critics do'));
    }
  }
  if (type === 'tv' && Array.isArray(d.seasons)) {
    const ss = d.seasons.filter(x => x.season_number > 0 && x.vote_average > 0);
    if (ss.length >= 2) {
      const diff = ss[ss.length - 1].vote_average - ss[0].vote_average;
      if (diff >= 0.6) parts.push(t('later seasons rated higher'));
      else if (diff <= -0.6) parts.push(t('later seasons rated lower'));
    }
  }
  const rank = trendRank.get(type + ':' + d.id);
  if (rank) parts.push(t('#{0} trending worldwide today', rank));
  if (nf && nf.hits.length) parts.push(t('Netflix Top 10 in {0}', nCountries(nf.hits.length)));
  const n = av.streamCountries.size;
  if (n === 0) parts.push(t(av.rentCountries.size ? 'not on any subscription service yet, rent or buy only' : 'not streaming anywhere yet'));
  else parts.push(t('streams in {0}', nCountries(n)));
  if (n && !homeStreams(av).length) parts.push(`<b>${h(t('not available in {0}', cname(prefs.home)))}</b>`);
  return parts.join(' · ');
}

/* ---------- install & updates ---------- */
let deferredPrompt = null;
const isStandalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent);
addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferredPrompt = e; document.querySelectorAll('.installSlot').forEach(s => { s.innerHTML = installCard(s.closest('[data-force]') != null); }); });
addEventListener('appinstalled', () => { deferredPrompt = null; store.set('installDismissed', true); document.querySelectorAll('.installSlot').forEach(s => { s.innerHTML = ''; }); toast(t('Installed')); });
function installCard(force = false) {
  if (isStandalone()) return '';
  if (!force && store.get('installDismissed', false)) return '';
  if (!deferredPrompt && !isIOS) return '';
  return `<div class="box promo"><div class="hd">📲 ${t('Install Gledaj')}${force ? '' : '<button class="x" data-act="dismiss-install" aria-label="×">×</button>'}</div>
    <div class="muted">${t('Add it to your home screen and share news links straight into it.')}</div>
    ${deferredPrompt ? `<button class="btn pri" data-act="install" style="margin-top:8px">${t('Install')}</button>` : `<div class="note">${t('On iPhone: tap Share, then “Add to Home Screen”.')}</div>`}</div>`;
}
document.addEventListener('click', async e => {
  const b = e.target.closest('[data-act]');
  if (!b) return;
  const act = b.dataset.act;
  if (act === 'install' && deferredPrompt) { deferredPrompt.prompt(); const r = await deferredPrompt.userChoice.catch(() => null); if (r && r.outcome === 'accepted') deferredPrompt = null; }
  if (act === 'dismiss-install') { store.set('installDismissed', true); b.closest('.box').remove(); }
  if (act === 'dismiss-update') { store.set('seenVersion', APP_VERSION); b.closest('.box').remove(); }
});
(() => {
  const seen = store.get('seenVersion', null);
  if (seen == null) store.set('seenVersion', prefs.tmdb ? '0.1.0' : APP_VERSION); // existing 0.1.0 installs have no key stored
})();
function updateCard() {
  if (store.get('seenVersion') === APP_VERSION) return '';
  return `<div class="box promo"><div class="hd">✨ ${t('Updated to {0}', APP_VERSION)}<button class="x" data-act="dismiss-update" aria-label="×">×</button></div>
    <a class="btn" href="#/changelog">${t('What\'s new')} →</a></div>`;
}

/* ---------- onboarding ---------- */
function onboarding() {
  return `<div class="seg" style="max-width:220px"><button data-lang="en" class="${prefs.lang === 'en' ? 'on' : ''}">English</button><button data-lang="sr" class="${prefs.lang === 'sr' ? 'on' : ''}">Srpski</button></div>
  <h2>${t('Set up Gledaj')}</h2>
  <p class="ov">${t('Gledaj needs a free TMDB key to fetch titles, trending lists and worldwide streaming availability. Takes about two minutes.')}</p>
  <ol class="ol">
    <li><a href="https://www.themoviedb.org/signup" target="_blank" rel="noopener">themoviedb.org/signup</a></li>
    <li><a href="https://www.themoviedb.org/settings/api" target="_blank" rel="noopener">Settings → API</a> (Developer)</li>
    <li>API Read Access Token (eyJ…)</li>
  </ol>
  <div class="fld"><label>${t('TMDB key or read access token')}</label><input id="k1" placeholder="${t('Paste here')}"></div>
  <div class="fld"><label>${t('OMDb key (optional)')} · <a href="https://www.omdbapi.com/apikey.aspx" target="_blank" rel="noopener">omdbapi.com</a></label><input id="k2" placeholder="${t('Paste here')}"></div>
  <button class="btn pri" id="kSave">${t('Save and start')}</button>
  <p class="note">${t('Keys stay on this device only.')}</p>`;
}

/* ---------- genres & origins ---------- */
// m / tv: TMDB genre ids (pipe = OR). tvKw: TMDB has no such TV genre, so a keyword is used.
const GENRES = [
  { k: 'action', en: 'Action', sr: 'Akcija', m: '28', tv: '10759' },
  { k: 'comedy', en: 'Comedy', sr: 'Komedija', m: '35', tv: '35' },
  { k: 'drama', en: 'Drama', sr: 'Drama', m: '18', tv: '18' },
  { k: 'romance', en: 'Romance', sr: 'Romansa', m: '10749', tvKw: 'romance' },
  { k: 'crime', en: 'Crime', sr: 'Krimi', m: '80', tv: '80' },
  { k: 'thriller', en: 'Thriller', sr: 'Triler', m: '53', tv: '9648|80' },
  { k: 'mystery', en: 'Mystery', sr: 'Misterija', m: '9648', tv: '9648' },
  { k: 'scifi', en: 'Sci-fi', sr: 'Naučna fantastika', m: '878', tv: '10765' },
  { k: 'fantasy', en: 'Fantasy', sr: 'Fantastika', m: '14', tv: '10765' },
  { k: 'horror', en: 'Horror', sr: 'Horor', m: '27', tvKw: 'horror' },
  { k: 'family', en: 'Family', sr: 'Porodično', m: '10751', tv: '10751' },
  { k: 'animation', en: 'Animation', sr: 'Animirano', m: '16', tv: '16' },
  { k: 'documentary', en: 'Documentary', sr: 'Dokumentarno', m: '99', tv: '99' },
  { k: 'reality', en: 'Reality', sr: 'Rijaliti', tv: '10764' },
  { k: 'history', en: 'History & war', sr: 'Istorija i rat', m: '36|10752', tv: '10768' },
  { k: 'kids', en: 'Kids', sr: 'Za decu', m: '16|10751', tv: '10762' },
];
const ORIGINS = [
  { k: 'o-rs', en: 'Serbian', sr: 'Domaće', c: 'RS', f: '🇷🇸' },
  { k: 'o-ex', en: 'Ex-Yu region', sr: 'Region', c: 'HR|BA|ME|MK|SI', f: '🌍' },
  { k: 'o-kr', en: 'Korean', sr: 'Korejsko', c: 'KR', f: '🇰🇷' },
  { k: 'o-tr', en: 'Turkish', sr: 'Tursko', c: 'TR', f: '🇹🇷' },
  { k: 'o-es', en: 'Spanish', sr: 'Špansko', c: 'ES', f: '🇪🇸' },
  { k: 'o-gb', en: 'British', sr: 'Britansko', c: 'GB', f: '🇬🇧' },
  { k: 'o-nordic', en: 'Nordic', sr: 'Skandinavsko', c: 'SE|NO|DK|FI|IS', f: '❄️' },
  { k: 'o-jp', en: 'Japanese', sr: 'Japansko', c: 'JP', f: '🇯🇵' },
];
const gAll = [...GENRES, ...ORIGINS];
const gByKey = k => gAll.find(g => g.k === k);
const gName = g => prefs.lang === 'sr' ? g.sr : g.en;
const kwCache = {};
async function keywordId(word) {
  if (kwCache[word] !== undefined) return kwCache[word];
  try { const d = await tmdb('/search/keyword', { query: word, language: '' }); const x = d.results.find(r => r.name.toLowerCase() === word) || d.results[0]; kwCache[word] = x ? x.id : null; } catch { kwCache[word] = null; }
  return kwCache[word];
}
async function genreQuery(g, type, extra = {}) {
  const q = { ...extra };
  if (g.c) { q.with_origin_country = g.c; return q; }
  if (type === 'movie') { if (!g.m) return null; q.with_genres = g.m; }
  else if (g.tv) q.with_genres = g.tv;
  else if (g.tvKw) { const id = await keywordId(g.tvKw); if (!id) return null; q.with_keywords = id; }
  else return null;
  return q;
}
function sortParams(type, mode) {
  const dk = type === 'tv' ? 'first_air_date' : 'primary_release_date';
  if (mode === 'top') return { sort_by: 'vote_average.desc', 'vote_count.gte': 300 };
  if (mode === 'new') return { sort_by: dk + '.desc', [dk + '.lte']: today(), 'vote_count.gte': 10 };
  return { sort_by: 'popularity.desc' };
}
async function genreResults(g, { type = 'both', sort = 'pop', mine = false, page = 1 } = {}) {
  const base = { page, ...(mine && prefs.services.length ? { watch_region: prefs.home, with_watch_providers: prefs.services.join('|'), with_watch_monetization_types: 'flatrate|free|ads' } : {}) };
  const types = type === 'both' ? ['tv', 'movie'] : [type];
  const res = await Promise.all(types.map(async ty => {
    const q = await genreQuery(g, ty, { ...base, ...sortParams(ty, sort) });
    if (!q) return { results: [], total_pages: 0 };
    return tmdb('/discover/' + ty, q).then(d => ({ ...d, results: d.results.map(x => ({ ...x, media_type: ty })) }));
  }));
  const out = [];
  const n = Math.max(...res.map(r => r.results.length), 0);
  for (let i = 0; i < n; i++) for (const r of res) if (r.results[i]) out.push(r.results[i]);
  return { items: out, more: res.some(r => r.total_pages > page) };
}

/* ---------- invite link (one-tap setup with your keys) ---------- */
const b64u = str => btoa(unescape(encodeURIComponent(str))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64u = str => decodeURIComponent(escape(atob(str.replace(/-/g, '+').replace(/_/g, '/'))));
function inviteLink() {
  const base = location.origin + location.pathname.replace(/index\.html$/, '');
  return base + '#k=' + b64u(JSON.stringify({ t: prefs.tmdb, o: prefs.omdb, l: prefs.lang, h: prefs.home }));
}
function consumeInvite() {
  const m = location.hash.match(/^#k=([\w-]+)/);
  if (!m) return false;
  try {
    const d = JSON.parse(unb64u(m[1]));
    if (!d.t || d.t.length < 20) throw 0;
    prefs.tmdb = d.t; if (d.o) prefs.omdb = d.o; if (d.l) prefs.lang = d.l; if (d.h) prefs.home = d.h;
    savePrefs(); store.set('srDefault', true); store.set('seenVersion', APP_VERSION);
    history.replaceState(null, '', location.pathname + '#/');
    setTimeout(() => toast(t('Gledaj is set up. Pick your services and genres in Settings.')), 600);
  } catch { history.replaceState(null, '', location.pathname + '#/'); setTimeout(() => toast(t('This invite link is not valid.')), 600); }
  return true;
}
async function shareInvite() {
  const url = inviteLink();
  if (navigator.share) { try { await navigator.share({ title: t('Gledaj invite'), text: t('Open this link to set up Gledaj in one tap:'), url }); return; } catch (e) { if (e && e.name === 'AbortError') return; } }
  try { await navigator.clipboard.writeText(url); toast(t('Link copied')); } catch { prompt('', url); }
}

/* ---------- lookup helpers ---------- */
const STOP = new Set('the a an of and or to in on at for with from by is are was be now new streaming stream streams watch where how when what why who review reviews trailer teaser season seasons episode episodes series show tv film movie release date cast official first look premiere premieres finale renewed cancelled canceled netflix hbo max prime video amazon disney apple paramount peacock hulu skyshowtime sky everything know need you your here its it this that just out coming soon available tonight week weekend full explained ending recap i ii iii part'.split(' '));

function candidatesFrom(raw) {
  const quoted = [...raw.matchAll(/[\u201c"\u2018'\u00ab\u201e]([^\u201d"\u2019'\u00bb\u201c]{2,60})[\u201d"\u2019'\u00bb\u201c]/g)].map(m => m[1].trim());
  let text = raw.replace(/https?:\/\/\S+/g, ' ').replace(/\s+/g, ' ').trim().split(/\s[|\u2013\u2014-]\s/)[0].trim();
  let slug = '';
  const u = raw.match(/https?:\/\/\S+/);
  if (u) {
    try {
      const segs = new URL(u[0]).pathname.split('/').filter(Boolean).map(x => decodeURIComponent(x).replace(/\.(html?|php|aspx?)$/i, ''));
      const best = segs.filter(x => /[-_]/.test(x) && /[a-z]/i.test(x)).sort((x, y) => y.length - x.length)[0] || '';
      slug = best.replace(/[-_]+/g, ' ').replace(/\b(?=[a-z0-9]*\d)[a-z0-9]{6,}\b/gi, ' ').replace(/\s+/g, ' ').trim();
    } catch {}
  }
  // Title Case runs ("Stranger Things", "The Night Manager") are strong title hints in headlines
  const caps = [...text.matchAll(/(?:^|[\s(:])((?:[A-Z0-9][\p{L}\p{N}'’.&]*)(?:\s+(?:of|the|and|in|on|a|to|for|&|[A-Z0-9][\p{L}\p{N}'’.&]*))*)/gu)]
    .map(m => m[1].replace(/\s+(of|the|and|in|on|a|to|for|&)$/i, '').trim())
    .filter(s => s.length > 2 && !STOP.has(s.toLowerCase()));
  const core = s => s.replace(/[^\p{L}\p{N}' ]/gu, ' ').split(/\s+/).filter(w => w && !STOP.has(w.toLowerCase()) && !/^\d+$/.test(w));
  const ct = core(text), cs = core(slug);
  const out = [...quoted, ...caps.slice(0, 3), text, slug, ct.join(' '), cs.join(' '), ct.slice(0, 3).join(' '), cs.slice(0, 3).join(' ')];
  return [...new Set(out.map(x => (x || '').trim()).filter(x => x.length >= 2))].slice(0, 8);
}

function matchScore(x, rawNorm, used) {
  const tn = norm(titleOf(x)), on = norm(x.original_title || x.original_name);
  let s = Math.log10(Math.max(0, x.popularity || 0) + 1) + Math.log10(Math.max(0, x.vote_count || 0) + 1) * 0.4;
  const contained = tn.length >= 3 && (' ' + rawNorm + ' ').includes(' ' + tn + ' ');
  if (contained) s += 4 + Math.min(tn.split(' ').length, 5) * 0.6; // longer contained titles are more specific
  else if (on && on.length >= 3 && (' ' + rawNorm + ' ').includes(' ' + on + ' ')) s += 3.5;
  if (norm(used) === tn) s += 1.5;
  const y = +year(dateOf(x)); if (y && y >= new Date().getFullYear() - 1) s += 0.8;
  return { s, contained };
}

/* ---------- title helpers ---------- */
function snapshot(av, d, type) {
  const hs = homeStreams(av);
  return {
    homeProv: [...new Set(hs.map(p => normProv(p.provider_name)))],
    homeIds: [...new Set(hs.map(p => p.provider_id))],
    world: av.streamCountries.size,
    next: type === 'tv' && d.next_episode_to_air ? d.next_episode_to_air.air_date : null,
    checked: Date.now(),
  };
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
      <div class="nm">${h(p.name)}${p.mine ? `<span class="mine">${t('yours')}</span>` : ''}${p.types.has('flatrate') ? '' : `<span class="ty">${[...p.types].map(x => t(TYPE_LABEL[x])).join(', ')}</span>`}</div>
      <div class="ct">${nCountries(cs.length)}${keyC.length ? ': ' + keyC.map(c => h(cname(c))).slice(0, 5).join(', ') + (keyC.length > 5 ? '…' : '') : ''}</div>
      <div class="fl"><span class="k">${keyC.map(flag).join('')}</span>${rest.length ? (keyC.length ? ' · ' : '') + `<span>${rest.length > 12 ? rest.slice(0, 12).map(flag).join('') + ` <a href="#" class="xm" data-i="${i}">+${rest.length - 12}</a>` : rest.map(flag).join('')}</span>` : ''}</div>
    </div></div>`;
  }).join('')}</div>${!all && av.provs.length > 8 ? `<button class="more" id="allSvc">${t('Show all {0} services', av.provs.length)}</button>` : ''}`;
}

function byServiceHtml(av, all = false) {
  const key = prefs.keyRegions;
  const list = all ? av.provs : av.provs.slice(0, 8);
  return `<div class="box">${list.map((p, i) => {
    const cs = [...p.countries];
    const keyC = key.filter(c => p.countries.has(c));
    const rest = cs.filter(c => !key.includes(c)).sort();
    return `<div class="prov"><img src="${poster(p.logo, 'w92')}" alt=""><div class="b">
      <div class="nm">${h(p.name)}${p.mine ? `<span class="mine">${t('yours')}</span>` : ''}${p.types.has('flatrate') ? '' : `<span class="ty">${[...p.types].map(x => t(TYPE_LABEL[x])).join(', ')}</span>`}</div>
      <div class="ct">${nCountries(cs.length)}${keyC.length ? ': ' + keyC.map(c => h(cname(c))).slice(0, 5).join(', ') + (keyC.length > 5 ? '…' : '') : ''}</div>
      <div class="fl"><span class="k">${keyC.map(flag).join('')}</span>${rest.length ? (keyC.length ? ' · ' : '') + `<span>${rest.length > 12 ? rest.slice(0, 12).map(flag).join('') + ` <a href="#" class="xm" data-i="${i}">+${rest.length - 12}</a>` : rest.map(flag).join('')}</span>` : ''}</div>
    </div></div>`;
  }).join('')}</div>${!all && av.provs.length > 8 ? `<button class="more" id="allSvc">${t('Show all {0} services', av.provs.length)}</button>` : ''}`;
}

function byCountryHtml(av, all) {
  const key = [prefs.home, ...prefs.keyRegions.filter(c => c !== prefs.home)];
  const ccs = all ? [...new Set([...key.filter(c => av.res[c]), ...Object.keys(av.res).sort((a, b) => cname(a).localeCompare(cname(b)))])] : key;
  return `<div class="box">${ccs.map(cc => {
    const r = av.res[cc];
    const st = r ? dedupe(STREAM_TYPES.flatMap(ty => (r[ty] || []).map(p => ({ ...p, t: ty })))) : [];
    const rb = r ? [...new Set([...(r.rent || []), ...(r.buy || [])].map(p => p.provider_name))] : [];
    return `<div class="ctry"><div class="f">${flag(cc)}</div><div class="b"><div class="nm">${h(cname(cc))}</div>
      <div class="pv">${st.length ? st.map(p => h(normProv(p.provider_name)) + (prefs.services.includes(p.provider_id) ? ` <span class="mine">${t('yours')}</span>` : '')).join(', ') : `<span class="muted">${t('Not streaming')}</span>`}${rb.length && !st.length ? `<span class="muted">, ${h(t('rent/buy: {0}', rb.slice(0, 3).join(', ')))}</span>` : ''}</div></div></div>`;
  }).join('')}</div>${!all ? `<button class="more" id="allCty">${t('Show all {0} countries with any offer', Object.keys(av.res).length)}</button>` : ''}`;
}

/* ---------- views: every screen keeps its DOM, state and scroll position ---------- */
const main = $('#main');
const views = new Map();
let curKey = null, curView = null, restoring = false;
if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
addEventListener('scroll', () => { if (!restoring && curKey && views.has(curKey)) views.get(curKey).y = scrollY; }, { passive: true });
function openView(key, render, cache = true) {
  for (const v of views.values()) v.el.hidden = true;
  const old = views.get(key);
  if (old && cache) {
    old.el.hidden = false; curKey = key; curView = old.el; old.t = Date.now();
    if (old.onShow) old.onShow();
    restoring = true;
    const y = old.y;
    requestAnimationFrame(() => { scrollTo(0, y); requestAnimationFrame(() => { scrollTo(0, y); restoring = false; }); });
    return;
  }
  if (old) { old.el.remove(); views.delete(key); }
  const el = document.createElement('div');
  el.className = 'view';
  main.appendChild(el);
  const v = { el, y: 0, t: Date.now(), stops: [] };
  views.set(key, v);
  curKey = key; curView = el;
  scrollTo(0, 0);
  render(el, v);
  const MAX = 14;
  if (views.size > MAX) {
    [...views.entries()].filter(([k]) => k !== key).sort((a, b) => a[1].t - b[1].t).slice(0, views.size - MAX)
      .forEach(([k, x]) => { x.stops.forEach(f => f()); x.el.remove(); views.delete(k); });
  }
}
function dropViews(keep) {
  for (const [k, v] of [...views.entries()]) if (k !== keep) { v.stops.forEach(f => f()); v.el.remove(); views.delete(k); }
  if (keep == null) curKey = null;
}
const resetViews = () => dropViews(null);

/* ---------- list rows with lazy home-country availability ---------- */
function rowHtml(x, o = {}) {
  const ty = typeOf(x);
  const v = x.vote_count >= 20 ? x.vote_average : null;
  const img = x.poster_path ? `<img loading="lazy" src="${poster(x.poster_path, 'w185')}" alt="">` : `<span class="ph"></span>`;
  const linked = x.id > 0;
  return `<a class="it"${linked ? ` href="#/t/${ty}/${x.id}" data-av="${ty}:${x.id}"` : ''}>
    <span class="po">${img}${o.rank ? `<span class="rk">#${o.rank}</span>` : ''}</span>
    <div class="b"><div class="t">${h(titleOf(x))}</div>
    <div class="m">${ty === 'tv' ? t('Series') : t('Film')} · ${year(dateOf(x)) || 'TBA'}${v != null ? ` · <span class="st">★ ${v.toFixed(1)}</span>` : ''}</div>
    ${o.note ? `<div class="n ${o.cls || ''}">${o.note}</div>` : ''}
    ${linked && !o.noAv ? `<div class="av">&nbsp;</div>` : ''}</div></a>`;
}
let availCache = store.get('avail', {});
const AV_TTL = 12 * 3600e3;
let avSaveT;
function saveAvail() {
  clearTimeout(avSaveT);
  avSaveT = setTimeout(() => {
    const ks = Object.keys(availCache);
    if (ks.length > 600) ks.sort((a, b) => availCache[a].t - availCache[b].t).slice(0, ks.length - 600).forEach(k => delete availCache[k]);
    store.set('avail', availCache);
  }, 800);
}
const avQueue = [];
let avActive = 0;
const avIO = 'IntersectionObserver' in window ? new IntersectionObserver(es => {
  for (const e of es) if (e.isIntersecting) { avIO.unobserve(e.target); avQueue.push(e.target); pumpAv(); }
}, { rootMargin: '250px' }) : null;
function watchRows(root) {
  root.querySelectorAll('.it[data-av]:not([data-avw])').forEach(el => {
    el.dataset.avw = '1';
    const c = availCache[el.dataset.av + ':' + prefs.home];
    if (c && Date.now() - c.t < AV_TTL) fillAv(el, c);
    else if (avIO) avIO.observe(el);
    else { avQueue.push(el); pumpAv(); }
  });
}
function pumpAv() {
  while (avActive < 4 && avQueue.length) {
    const el = avQueue.shift();
    avActive++;
    getAv(el.dataset.av).then(c => fillAv(el, c)).catch(() => { const a = el.querySelector('.av'); if (a) a.innerHTML = ''; })
      .finally(() => { avActive--; pumpAv(); });
  }
}
async function getAv(k) {
  const ck = k + ':' + prefs.home;
  const c = availCache[ck];
  if (c && Date.now() - c.t < AV_TTL) return c;
  const [ty, id] = k.split(':');
  const d = await tmdb(`/${ty}/${id}/watch/providers`);
  const av = availability(d);
  const hs = homeStreams(av);
  const out = { t: Date.now(), p: [...new Set(hs.map(p => normProv(p.provider_name)))], i: [...new Set(hs.map(p => p.provider_id))], w: av.streamCountries.size, r: !!(av.home && ((av.home.rent || []).length || (av.home.buy || []).length)) };
  availCache[ck] = out; saveAvail();
  return out;
}
function fillAv(el, c) {
  const a = el.querySelector('.av'); if (!a) return;
  const f = flag(prefs.home);
  if (c.p.length) {
    const mine = c.i.some(id => prefs.services.includes(id));
    a.className = 'av ok';
    a.innerHTML = `${f} ${h(c.p.slice(0, 3).join(', '))}${c.p.length > 3 ? ' +' + (c.p.length - 3) : ''}${mine ? ` <span class="mine">${t('yours')}</span>` : ''}`;
  } else {
    a.className = 'av no';
    a.textContent = c.w ? `${f} ${t('not available')} · ${t('streams in {0}', nCountries(c.w))}` : c.r ? `${f} ${t('rent or buy only')}` : t('not streaming anywhere yet');
  }
}
const interleave = arrs => { const out = [], n = Math.max(0, ...arrs.map(a => a.length)); for (let i = 0; i < n; i++) for (const a of arrs) if (a[i]) out.push(a[i]); return out; };
const asType = ty => x => ({ ...x, media_type: ty });

/* infinite vertical feed: fetchPage(page) -> { items, more, ranks? } */
function feed(container, fetchPage, o = {}) {
  let page = 1, busy = false, done = false, stopped = false;
  const seen = new Set();
  const list = document.createElement('div');
  list.className = 'list'; list.setAttribute('data-ctx', '');
  const sent = document.createElement('div'); sent.className = 'sentinel';
  container.append(list, sent);
  const near = () => { const r = sent.getBoundingClientRect(); return r.top < innerHeight + 500 && r.height >= 0 && !sent.closest('[hidden]'); };
  const load = async () => {
    if (busy || done || stopped) return;
    busy = true;
    sent.innerHTML = '<div class="spin" style="margin:12px auto"></div>';
    try {
      const r = await fetchPage(page);
      if (stopped) return;
      const fresh = r.items.filter(x => { const k = typeOf(x) + ':' + x.id + ':' + titleOf(x); if (seen.has(k)) return false; seen.add(k); return true; });
      list.insertAdjacentHTML('beforeend', fresh.map(x => rowHtml(x, o.row ? o.row(x) : {})).join(''));
      watchRows(list);
      page++;
      done = !r.more || page > 20;
      sent.innerHTML = done ? (list.children.length ? (o.end || '') : `<div class="empty"><span class="ic">🎞️</span>${t('Nothing here right now.')}</div>`) : '';
    } catch (e) { sent.innerHTML = errBox(e); done = true; }
    busy = false;
    if (!done && near()) load();
  };
  const obs = 'IntersectionObserver' in window ? new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) load(); }, { rootMargin: '500px' }) : null;
  if (obs) obs.observe(sent);
  load();
  return { stop() { stopped = true; if (obs) obs.disconnect(); } };
}

/* ---------- swipe between titles of the list you opened one from ---------- */
let ctx = store.get('ctx', []);
document.addEventListener('click', e => {
  const a = e.target.closest('a[href^="#/t/"]');
  if (!a) return;
  const box = a.closest('[data-ctx]');
  if (!box) return;
  ctx = [...new Set([...box.querySelectorAll('a[href^="#/t/"]')].map(x => x.getAttribute('href')))];
  store.set('ctx', ctx);
}, true);
let touch = null;
main.addEventListener('touchstart', e => {
  if (!location.hash.startsWith('#/t/') || e.touches.length !== 1 || e.target.closest('.seg,.fl,select,input,.castg')) { touch = null; return; }
  touch = { x: e.touches[0].clientX, y: e.touches[0].clientY, t: Date.now() };
}, { passive: true });
main.addEventListener('touchend', e => {
  if (!touch) return;
  const dx = e.changedTouches[0].clientX - touch.x, dy = e.changedTouches[0].clientY - touch.y;
  const fast = Date.now() - touch.t < 600;
  touch = null;
  if (fast && Math.abs(dx) > 70 && Math.abs(dy) < 50) step(dx < 0 ? 1 : -1);
}, { passive: true });
function step(dir) {
  const i = ctx.indexOf(location.hash.split('?')[0]);
  if (i < 0) return;
  const j = i + dir;
  if (j < 0 || j >= ctx.length) return;
  location.replace(ctx[j]);
}
function navStrip() {
  const i = ctx.indexOf(location.hash.split('?')[0]);
  if (i < 0 || ctx.length < 2) return '';
  return `<div class="nav"><button class="nb" data-d="-1" ${i === 0 ? 'disabled' : ''}>‹</button><span>${i + 1} / ${ctx.length}</span><button class="nb" data-d="1" ${i === ctx.length - 1 ? 'disabled' : ''}>›</button></div>`;
}

/* ---------- home: one vertical feed per sub-tab ---------- */
const HOME_TABS = [['foryou', 'For you'], ['mine', 'My services'], ['episodes', 'New episodes'], ['popular', 'Popular']];
function subtabs(id, tabs, cur) { return `<div class="subtabs" id="${id}">${tabs.map(([k, l]) => `<button data-v="${k}" class="${k === cur ? 'on' : ''}">${t(l)}</button>`).join('')}</div>`; }
function bindTabs(root, id, onPick) {
  const el = root.querySelector('#' + id);
  el.onclick = e => { const b = e.target.closest('button'); if (!b || b.classList.contains('on')) return; el.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); onPick(b.dataset.v); };
}
function homeScreen(root, v) {
  const tab = HOME_TABS.some(x => x[0] === prefs.homeTab) ? prefs.homeTab : (prefs.genres.length ? 'foryou' : prefs.services.length ? 'mine' : 'popular');
  root.innerHTML = `<div class="installSlot">${installCard()}</div>${updateCard()}${subtabs('ht', HOME_TABS, tab)}<div id="hc"></div>`;
  let cur = null;
  const show = k => {
    prefs.homeTab = k; savePrefs();
    if (cur) cur.stop();
    const hc = root.querySelector('#hc'); hc.innerHTML = '';
    cur = homeTab(k, hc);
    scrollTo(0, 0);
  };
  bindTabs(root, 'ht', show);
  v.stops.push(() => cur && cur.stop());
  show(tab);
}
const noop = { stop() {} };
function homeTab(k, hc) {
  if (k === 'foryou') {
    const gs = prefs.genres.map(gByKey).filter(Boolean);
    if (!gs.length) {
      hc.innerHTML = `<div class="empty"><span class="ic">🎬</span>${t('Follow a few genres and this tab fills with what you like.')}</div>
        <div class="tiles">${tilesHtml(GENRES.slice(0, 8))}</div><p style="text-align:center"><a class="btn" href="#/genres">${t('All genres')} ›</a></p>`;
      return noop;
    }
    hc.innerHTML = `<p class="note">${gs.map(g => `<a href="#/g/${g.k}">${h(gName(g))}</a>`).join(' · ')}</p>`;
    return feed(hc, async page => {
      const rs = await Promise.all(gs.slice(0, 6).map(g => genreResults(g, { type: 'both', sort: 'pop', page })));
      return { items: interleave(rs.map(r => r.items)), more: rs.some(r => r.more) };
    });
  }
  if (k === 'mine') {
    if (!prefs.services.length) {
      hc.innerHTML = `<div class="box"><div class="muted">${t('Pick the services you pay for in Settings to see what\'s on them here.')}</div><a class="btn" href="#/settings" style="margin-top:8px">${t('Choose services')}</a></div>`;
      return noop;
    }
    hc.innerHTML = `<div class="ctl"><span class="muted">${flag(prefs.home)} ${h(cname(prefs.home))}</span>
      <div class="seg" id="ms"><button data-v="pop" class="${prefs.mineSort !== 'new' ? 'on' : ''}">${t('Popular')}</button><button data-v="new" class="${prefs.mineSort === 'new' ? 'on' : ''}">${t('Newest')}</button></div></div><div id="mf"></div>`;
    let f;
    const run = () => {
      if (f) f.stop();
      const mf = hc.querySelector('#mf'); mf.innerHTML = '';
      const isNew = prefs.mineSort === 'new';
      const base = { watch_region: prefs.home, with_watch_providers: prefs.services.join('|'), with_watch_monetization_types: 'flatrate|free|ads' };
      f = feed(mf, async page => {
        const [tv, mv] = await Promise.all([
          tmdb('/discover/tv', { ...base, page, ...(isNew ? { sort_by: 'first_air_date.desc', 'first_air_date.lte': today(), 'vote_count.gte': 5 } : { sort_by: 'popularity.desc' }) }),
          tmdb('/discover/movie', { ...base, page, ...(isNew ? { sort_by: 'primary_release_date.desc', 'primary_release_date.lte': today(), 'vote_count.gte': 5 } : { sort_by: 'popularity.desc' }) }),
        ]);
        let items = interleave([tv.results.map(asType('tv')), mv.results.map(asType('movie'))]);
        if (isNew) items = items.sort((a, b) => dateOf(b).localeCompare(dateOf(a)));
        return { items, more: page < Math.max(tv.total_pages || 0, mv.total_pages || 0) };
      });
    };
    hc.querySelector('#ms').onclick = e => { const b = e.target.closest('button'); if (!b) return; prefs.mineSort = b.dataset.v; savePrefs(); hc.querySelectorAll('#ms button').forEach(x => x.classList.toggle('on', x === b)); run(); };
    run();
    return { stop() { if (f) f.stop(); } };
  }
  if (k === 'episodes') {
    return feed(hc, async page => {
      const d = await tmdb('/tv/on_the_air', { page });
      return { items: d.results.map(asType('tv')), more: page < (d.total_pages || 0) && page < 10 };
    });
  }
  // popular on a chosen service in a chosen country
  hc.innerHTML = `<div class="ctl"><select class="reg" id="pr">${regionOptions(prefs.popRegion)}</select><select class="reg" id="pp"><option>${t('Loading services…')}</option></select></div><div id="pf"></div>`;
  let f;
  const pf = hc.querySelector('#pf'), sel = hc.querySelector('#pp');
  const run = () => {
    if (f) f.stop();
    pf.innerHTML = '';
    if (!prefs.popProvider) { pf.innerHTML = `<p class="muted">${t('No services listed for this country.')}</p>`; return; }
    f = feed(pf, async page => {
      const q = { watch_region: prefs.popRegion, with_watch_providers: prefs.popProvider, with_watch_monetization_types: 'flatrate|free|ads', sort_by: 'popularity.desc', page };
      const [tv, mv] = await Promise.all([tmdb('/discover/tv', q), tmdb('/discover/movie', q)]);
      return { items: interleave([tv.results.map(asType('tv')), mv.results.map(asType('movie'))]), more: page < Math.max(tv.total_pages || 0, mv.total_pages || 0) };
    });
  };
  const loadProv = async () => {
    try {
      const all = await regionProviders(prefs.popRegion);
      const shown = [...all.filter(p => prefs.services.includes(p.id)), ...all.filter(p => !prefs.services.includes(p.id) && !/channel/i.test(p.name)).slice(0, 20)];
      if (!shown.some(p => p.id === prefs.popProvider)) prefs.popProvider = shown.length ? shown[0].id : null;
      savePrefs();
      sel.innerHTML = shown.map(p => `<option value="${p.id}"${p.id === prefs.popProvider ? ' selected' : ''}>${h(p.name)}${prefs.services.includes(p.id) ? ' ★' : ''}</option>`).join('');
      run();
    } catch (e) { pf.innerHTML = errBox(e); }
  };
  hc.querySelector('#pr').onchange = e => { prefs.popRegion = e.target.value; prefs.popProvider = null; savePrefs(); loadProv(); };
  sel.onchange = e => { prefs.popProvider = +e.target.value; savePrefs(); run(); };
  loadProv();
  return { stop() { if (f) f.stop(); } };
}
const REGION_LIST = ['RS', 'US', 'GB', 'DE', 'FR', 'ES', 'IT', 'NL', 'BE', 'AT', 'CH', 'SE', 'NO', 'DK', 'FI', 'IS', 'IE', 'PL', 'CZ', 'HU', 'RO', 'BG', 'GR', 'HR', 'SI', 'BA', 'ME', 'MK', 'PT', 'TR', 'CA', 'AU', 'NZ', 'BR', 'MX', 'JP', 'KR', 'IN'];
const regionOptions = sel => REGION_LIST.map(c => `<option value="${c}"${c === sel ? ' selected' : ''}>${flag(c)} ${h(cname(c))}</option>`).join('');
async function regionProviders(cc) {
  const [m, tv] = await Promise.all([tmdb('/watch/providers/movie', { watch_region: cc }), tmdb('/watch/providers/tv', { watch_region: cc })]);
  const map = new Map();
  for (const p of [...tv.results, ...m.results]) {
    const pr = (p.display_priorities && p.display_priorities[cc]) ?? p.display_priority ?? 99;
    const e = map.get(p.provider_id);
    if (!e || pr < e.pr) map.set(p.provider_id, { id: p.provider_id, name: p.provider_name, logo: p.logo_path, pr });
  }
  return [...map.values()].sort((a, b) => a.pr - b.pr);
}

/* ---------- top lists ---------- */
const TOP_TABS = [['netflix', 'Netflix Top 10'], ['today', 'Today worldwide'], ['week', 'This week']];
function topScreen(root, v) {
  const tab = TOP_TABS.some(x => x[0] === prefs.topTab) ? prefs.topTab : 'netflix';
  root.innerHTML = `${subtabs('tt', TOP_TABS, tab)}<div id="tc"></div>`;
  let cur = null;
  const show = k => {
    prefs.topTab = k; savePrefs();
    if (cur) cur.stop();
    const tc = root.querySelector('#tc'); tc.innerHTML = '';
    cur = k === 'netflix' ? netflixTab(tc) : feed(tc, async page => {
      const d = await (page === 1 ? loadTrending(k === 'today' ? 'day' : 'week') : tmdb(`/trending/all/${k === 'today' ? 'day' : 'week'}`, { page }).then(r => r.results.filter(x => x.media_type !== 'person')));
      return { items: d, more: page < 5 };
    }, { row: x => { const r = trendRankOf(k, x); return r ? { rank: r } : {}; } });
    scrollTo(0, 0);
  };
  bindTabs(root, 'tt', show);
  v.stops.push(() => cur && cur.stop());
  show(tab);
}
function trendRankOf(k, x) { const m = k === 'today' ? trendRank : weekRank; const r = m.get(typeOf(x) + ':' + x.id); return r && r <= 20 ? r : 0; }
function netflixTab(tc) {
  let stopped = false;
  (async () => {
    tc.innerHTML = '<div class="spin"></div>';
    await loadNetflix();
    if (stopped) return;
    const regs = Object.keys(nfData.countries || {}).sort((a, b) => cname(a).localeCompare(cname(b)));
    if (!regs.length) { tc.innerHTML = `<p class="muted">${t('No Netflix Top 10 for this country.')}</p>`; return; }
    if (!prefs.nfRegion || !nfData.countries[prefs.nfRegion]) prefs.nfRegion = nfData.countries[prefs.home] ? prefs.home : 'US';
    tc.innerHTML = `<div class="ctl"><select class="reg" id="nfReg">${regs.map(c => `<option value="${c}"${c === prefs.nfRegion ? ' selected' : ''}>${flag(c)} ${h(cname(c))}</option>`).join('')}</select>
      <div class="seg" id="nfCat"><button data-v="tv" class="${prefs.nfCat === 'tv' ? 'on' : ''}">${t('TV series')}</button><button data-v="films" class="${prefs.nfCat === 'films' ? 'on' : ''}">${t('Films')}</button></div></div>
      <div id="nfList"></div><p class="note">${t('Week of {0}', fmtDate(nfData.week))} · ${t('Netflix is the only service that publishes official Top 10 lists per country.')}</p>`;
    const draw = async () => {
      const out = tc.querySelector('#nfList');
      const list = (nfData.countries[prefs.nfRegion] || {})[prefs.nfCat] || [];
      out.innerHTML = '<div class="spin"></div>';
      const type = prefs.nfCat === 'tv' ? 'tv' : 'movie';
      const found = await Promise.all(list.map(async e => {
        const fallback = { id: 0, media_type: type, [type === 'tv' ? 'name' : 'title']: e.t };
        try {
          const d = await tmdb('/search/' + type, { query: e.t });
          const x = d.results.find(r => norm(titleOf(r)) === norm(e.t) || norm(r.original_name || r.original_title) === norm(e.t)) || d.results[0];
          return x ? { ...x, media_type: type, _e: e } : { ...fallback, _e: e };
        } catch { return { ...fallback, _e: e }; }
      }));
      if (stopped) return;
      out.innerHTML = `<div class="list" data-ctx>${found.map(x => rowHtml(x, { rank: x._e.r, note: x._e.s && x._e.s !== x._e.t ? h(x._e.s) : '', cls: 'dim' })).join('')}</div>`;
      watchRows(out);
    };
    tc.querySelector('#nfReg').onchange = e => { prefs.nfRegion = e.target.value; savePrefs(); draw(); };
    tc.querySelector('#nfCat').onclick = e => { const b = e.target.closest('button'); if (!b) return; prefs.nfCat = b.dataset.v; savePrefs(); tc.querySelectorAll('#nfCat button').forEach(x => x.classList.toggle('on', x === b)); draw(); };
    draw();
  })();
  return { stop() { stopped = true; } };
}

/* ---------- genres ---------- */
const GSTYLE = { action: ['💥', 8], comedy: ['😂', 45], drama: ['🎭', 280], romance: ['❤️', 340], crime: ['🕵️', 220], thriller: ['😱', 0], mystery: ['🔍', 250], scifi: ['🚀', 200], fantasy: ['🐉', 160], horror: ['👻', 300], family: ['👨‍👩‍👧', 120], animation: ['🎨', 30], documentary: ['🎥', 190], reality: ['📺', 60], history: ['⚔️', 25], kids: ['🧸', 140] };
function tilesHtml(gs) {
  return gs.map(g => {
    const st = GSTYLE[g.k] || [g.f || '🎬', (g.k.length * 47) % 360];
    return `<a class="tile" href="#/g/${g.k}" style="--h:${st[1]}"><span class="e">${g.f || st[0]}</span><span class="nm">${h(gName(g))}</span>${prefs.genres.includes(g.k) ? '<span class="fv">★</span>' : ''}</a>`;
  }).join('');
}
function genresScreen(root) {
  const fav = prefs.genres.map(gByKey).filter(Boolean);
  root.innerHTML = `${fav.length ? `<h2>${t('Genres you follow')}</h2><div class="tiles">${tilesHtml(fav)}</div>` : ''}
    <h2>${t('Genres')}</h2><div class="tiles">${tilesHtml(GENRES)}</div>
    <h2>${t('Origin')}</h2><div class="tiles">${tilesHtml(ORIGINS)}</div>
    <p class="note" style="margin-top:14px">${t('Following genres fills Discover with your own rows.')}</p>`;
}
function genreScreen(root, v, key) {
  const g = gByKey(key);
  if (!g) { location.replace('#/genres'); return; }
  const following = () => prefs.genres.includes(g.k);
  const seg = (id, opts, cur) => `<div class="seg" id="${id}">${opts.map(([val, l]) => `<button data-v="${val}" class="${val === cur ? 'on' : ''}">${t(l)}</button>`).join('')}</div>`;
  root.innerHTML = `<div class="ghd"><h2 style="margin:8px 0">${g.f || (GSTYLE[g.k] || [''])[0]} ${h(gName(g))}</h2>
      <button class="btn ${following() ? 'on' : ''}" id="gFol">${following() ? '★ ' + t('Following') : '☆ ' + t('Follow')}</button></div>
    <div class="ctl">${seg('gType', [['both', 'Both'], ['tv', 'TV series'], ['movie', 'Films']], prefs.gType)}
      ${seg('gSort', [['pop', 'Popular'], ['top', 'Top rated'], ['new', 'Newest']], prefs.gSort)}
      ${prefs.services.length ? `<button class="tog${prefs.gMine ? ' on' : ''}" id="gMine">${t('Only my services')}</button>` : ''}</div>
    <div id="gf"></div>`;
  let f;
  const run = () => {
    if (f) f.stop();
    const gf = root.querySelector('#gf'); gf.innerHTML = '';
    f = feed(gf, page => genreResults(g, { type: prefs.gType, sort: prefs.gSort, mine: prefs.gMine, page }));
  };
  v.stops.push(() => f && f.stop());
  root.querySelector('#gFol').onclick = () => {
    const i = prefs.genres.indexOf(g.k);
    if (i >= 0) prefs.genres.splice(i, 1); else prefs.genres.push(g.k);
    savePrefs();
    dropViews(curKey);
    const b = root.querySelector('#gFol'), on = i < 0;
    b.className = 'btn' + (on ? ' on' : ''); b.textContent = on ? '★ ' + t('Following') : '☆ ' + t('Follow');
  };
  for (const id of ['gType', 'gSort']) root.querySelector('#' + id).onclick = e => {
    const b = e.target.closest('button'); if (!b) return;
    prefs[id] = b.dataset.v; savePrefs();
    root.querySelectorAll('#' + id + ' button').forEach(x => x.classList.toggle('on', x === b));
    run();
  };
  const gm = root.querySelector('#gMine');
  if (gm) gm.onclick = () => { prefs.gMine = !prefs.gMine; savePrefs(); gm.classList.toggle('on', prefs.gMine); run(); };
  run();
}

/* ---------- lookup / search ---------- */
async function searchScreen(root, raw, auto) {
  $('#q').value = raw;
  root.innerHTML = '<div class="spin"></div>';
  try {
    const tt = raw.match(/tt\d{6,10}/);
    if (tt) {
      const f = await tmdb('/find/' + tt[0], { external_source: 'imdb_id' });
      const hit = f.movie_results[0] ? ['movie', f.movie_results[0]] : f.tv_results[0] ? ['tv', f.tv_results[0]] : null;
      if (hit) { location.replace(`#/t/${hit[0]}/${hit[1].id}`); return; }
    }
    const tm = raw.match(/themoviedb\.org\/(movie|tv)\/(\d+)/);
    if (tm) { location.replace(`#/t/${tm[1]}/${tm[2]}`); return; }
    const cands = candidatesFrom(raw);
    const isNews = /https?:\/\//.test(raw) || raw.split(/\s+/).length > 5;
    const batches = await Promise.all(cands.slice(0, isNews ? 6 : 2).map(c => tmdb('/search/multi', { query: c, include_adult: 'false' }).then(d => ({ c, r: d.results })).catch(() => ({ c, r: [] }))));
    const pool = new Map();
    for (const b of batches) for (const x of b.r) {
      if (x.media_type !== 'movie' && x.media_type !== 'tv') continue;
      const k = x.media_type + ':' + x.id;
      if (!pool.has(k)) pool.set(k, { x, used: b.c });
    }
    if (!pool.size) { root.innerHTML = `<div class="empty"><span class="ic">🔦</span>${h(t('No match for “{0}”.', raw))}<br>${t('Try just the title.')}</div>`; return; }
    const rawNorm = norm(raw);
    const scored = [...pool.values()].map(p => ({ ...p, ...matchScore(p.x, rawNorm, p.used) })).sort((a, b) => b.s - a.s);
    const top = scored[0], second = scored[1];
    const sameTitle = second && norm(titleOf(top.x)) === norm(titleOf(second.x));
    const confident = isNews && top.contained && (!second || !second.contained || top.s - second.s >= 1.2 || (sameTitle && (top.x.vote_count || 0) >= 3 * Math.max(1, second.x.vote_count || 0)));
    if (confident && auto !== false) {
      history.replaceState(null, '', '#/search?q=' + encodeURIComponent(raw) + '&auto=0');
      views.delete(curKey); root.remove();
      location.hash = `#/t/${typeOf(top.x)}/${top.x.id}`;
      return;
    }
    const best = isNews ? scored.filter(p => p.contained).slice(0, 3) : [];
    const rest = scored.filter(p => !best.includes(p)).slice(0, 25);
    root.innerHTML = `${isNews ? `<p class="sq">${h(t('Searched for “{0}”', cands.slice(0, 3).join(' · ')))}</p>` : ''}
      ${best.length ? `<h3>${t(best.length === 1 ? 'Best match' : 'Likely matches')}</h3><div class="list best" data-ctx>${best.map(p => rowHtml(p.x)).join('')}</div>` : ''}
      ${rest.length ? `${best.length ? `<h3>${t('Other results')}</h3>` : ''}<div class="list" data-ctx>${rest.map(p => rowHtml(p.x)).join('')}</div>` : ''}`;
    watchRows(root);
  } catch (e) { root.innerHTML = errBox(e); bindOnboarding(root); }
}

/* ---------- title page ---------- */
let detailTab = 'service';
async function titleScreen(root, v, type, id) {
  root.innerHTML = '<div class="spin"></div>';
  try {
    if (!trendRank.size) loadTrending().catch(() => {});
    const [d] = await Promise.all([tmdb(`/${type}/${id}`, { append_to_response: 'watch/providers,external_ids,videos,credits,recommendations' }), loadNetflix()]);
    const imdbId = d.imdb_id || (d.external_ids && d.external_ids.imdb_id);
    const om = await omdb(imdbId);
    const av = availability(d['watch/providers']);
    const s = parseScores(d, om);
    const nf = netflixFor(d, type);
    const vids = (d.videos && d.videos.results) || [];
    const trailer = vids.find(x => x.site === 'YouTube' && x.type === 'Trailer' && x.official) || vids.find(x => x.site === 'YouTube' && (x.type === 'Trailer' || x.type === 'Teaser'));
    const meta = [type === 'tv' ? t('Series') : t('Film')];
    if (dateOf(d)) meta.push(year(dateOf(d)) + (type === 'tv' && d.last_air_date && year(d.last_air_date) !== year(dateOf(d)) && d.status !== 'Returning Series' ? '–' + year(d.last_air_date) : ''));
    if (type === 'movie' && d.runtime) meta.push(`${Math.floor(d.runtime / 60)}h ${d.runtime % 60}m`);
    if (type === 'tv' && d.number_of_seasons) meta.push(nSeasons(d.number_of_seasons));
    if (d.genres && d.genres.length) meta.push(d.genres.slice(0, 3).map(g => g.name).join(', '));
    const origin = ((type === 'tv' ? d.networks : d.production_companies) || []).map(n => n.name).slice(0, 2).join(', ');
    const next = type === 'tv' && d.next_episode_to_air;
    const status = type === 'tv'
      ? (d.status === 'Returning Series' ? (next ? t('Next episode S{0}E{1} on {2}', next.season_number, next.episode_number, fmtDate(next.air_date)) : t('Returning series, next date not announced')) : d.status)
      : (d.status !== 'Released' ? d.status + (d.release_date ? ', ' + fmtDate(d.release_date) : '') : '');
    const cast = (d.credits && d.credits.cast || []).slice(0, 12);
    const recs = (d.recommendations && d.recommendations.results || []).filter(x => x.media_type !== 'person').slice(0, 9);

    root.innerHTML = `${navStrip()}
      <div class="hero" style="background-image:url('${d.backdrop_path ? IMG + 'w780' + d.backdrop_path : ''}')"><div class="in">
        ${d.poster_path ? `<img src="${poster(d.poster_path)}" alt="">` : ''}
        <div><h1>${h(titleOf(d))}</h1><div class="m">${h(meta.join(' · '))}</div>${origin ? `<div class="m">${h(origin)}</div>` : ''}</div>
      </div></div>
      <div class="verdict">${verdict(d, type, s, av, nf)}</div>
      <div class="scores">
        ${s.imdb != null ? `<div class="sc"><div class="l">IMDb</div><div class="v" style="color:var(--ac)">${s.imdb.toFixed(1)}</div><div class="c">${fmtN(s.imdbVotes)} ${t('votes')}</div></div>` : ''}
        ${s.rt != null ? `<div class="sc"><div class="l">RT</div><div class="v" style="color:${s.rt >= 60 ? 'var(--ac2)' : 'var(--mid)'}">${s.rt}%</div><div class="c">${t('critics')}</div></div>` : ''}
        ${s.mc != null ? `<div class="sc"><div class="l">Metacritic</div><div class="v">${s.mc}</div><div class="c">${t('critics')}</div></div>` : ''}
        <div class="sc"><div class="l">TMDB</div><div class="v">${s.tmdb != null ? s.tmdb.toFixed(1) : '–'}</div><div class="c">${fmtN(d.vote_count)} ${t('votes')}</div></div>
      </div>
      <div class="acts">
        <button class="btn" id="wl"></button>
        ${trailer ? `<a class="btn" href="https://www.youtube.com/watch?v=${trailer.key}" target="_blank" rel="noopener">▶ ${t('Trailer')}</a>` : ''}
        ${imdbId ? `<a class="btn" href="https://www.imdb.com/title/${imdbId}/" target="_blank" rel="noopener">IMDb</a>` : ''}
        ${navigator.share ? `<button class="btn" id="shr">${t('Share')}</button>` : ''}
      </div>
      ${status ? `<p class="muted">${h(status)}</p>` : ''}
      ${d.overview ? `<p class="ov clamp" id="ov">${h(d.overview)}</p>` : ''}
      ${whereHtml(av)}
      ${netflixHtml(nf)}
      ${cast.length ? `<details class="sec"><summary><span class="tt">${t('Cast')}</span><span class="ss">${h(cast.slice(0, 3).map(p => p.name).join(', '))}</span></summary><div class="in"><div class="castg">${cast.map(p => `<div>${p.profile_path ? `<img loading="lazy" src="${IMG}w185${p.profile_path}" alt="">` : '<span class="ph"></span>'}${h(p.name)}<div class="r">${h(p.character || '')}</div></div>`).join('')}</div></div></details>` : ''}
      ${recs.length ? `<h2>${t('If you like this')}</h2><div class="pgrid" data-ctx>${recs.map(x => `<a href="#/t/${typeOf(x)}/${x.id}">${x.poster_path ? `<img loading="lazy" src="${poster(x.poster_path, 'w185')}" alt="">` : '<span class="ph"></span>'}${h(titleOf(x))}</a>`).join('')}</div>` : ''}`;
    root.querySelectorAll('.nav .nb').forEach(b => b.onclick = () => step(+b.dataset.d));
    const ov = root.querySelector('#ov'); if (ov) ov.onclick = () => ov.classList.toggle('clamp');
    const wl = root.querySelector('#wl');
    const paint = () => { const on = watchlist.some(w => w.type === type && w.id === d.id); wl.className = 'btn ' + (on ? 'on' : 'pri'); wl.textContent = on ? t('✓ On watchlist') : t('+ Watchlist'); };
    paint();
    v.onShow = paint;
    wl.onclick = () => {
      const i = watchlist.findIndex(w => w.type === type && w.id === d.id);
      if (i >= 0) { watchlist.splice(i, 1); toast(t('Removed from watchlist')); }
      else { watchlist.unshift({ type, id: d.id, title: titleOf(d), date: dateOf(d), poster: d.poster_path, vote: d.vote_average, votes: d.vote_count, added: Date.now(), ...snapshot(av, d, type) }); toast(t('Added to watchlist')); }
      saveList(); paint();
    };
    const sh = root.querySelector('#shr'); if (sh) sh.onclick = () => navigator.share({ title: titleOf(d), url: imdbId ? `https://www.imdb.com/title/${imdbId}/` : `https://www.themoviedb.org/${type}/${d.id}` }).catch(() => {});
    bindWhere(root, av);
  } catch (e) { root.innerHTML = errBox(e); bindOnboarding(root); }
}
function netflixHtml(nf) {
  if (!nfData || nfData.missing || !nfData.idx.size || !nf) return '';
  const key = [prefs.home, ...prefs.keyRegions];
  const hits = nf.hits;
  const n1 = hits.filter(x => x.r === 1);
  const keyHits = hits.filter(x => key.includes(x.cc)).sort((a, b) => key.indexOf(a.cc) - key.indexOf(b.cc));
  const others = hits.filter(x => !key.includes(x.cc)).sort((a, b) => a.r - b.r);
  const g = nf.global;
  const weeks = Math.max(0, ...hits.map(x => x.w), g ? g.w : 0);
  const homeHit = hits.find(x => x.cc === prefs.home);
  const sum = [homeHit ? `#${homeHit.r} ${cname(prefs.home)}` : '', hits.length ? t('Top 10 in {0}', nCountries(hits.length)) : '', g ? t('Global: #{0}', g.r) : ''].filter(Boolean).join(' · ');
  return `<details class="sec"><summary><span class="tt">🍿 ${t('Netflix Top 10')}</span><span class="ss">${h(sum)}</span></summary><div class="in">
      ${g ? `<div class="nfg"><b>${h(t('Global: #{0} in {1}', g.r, g.c))}</b>${g.s ? ` · ${h(g.s)}` : ''}${g.v ? ` · ${t('{0} views', fmtN(g.v))}` : ''}</div>` : ''}
      ${n1.length ? `<div class="nfg">🥇 ${h(t('#1 in {0}', n1.slice(0, 6).map(x => cname(x.cc)).join(', ') + (n1.length > 6 ? ' +' + (n1.length - 6) : '')))}</div>` : ''}
      ${keyHits.length ? `<div class="nfk">${keyHits.map(x => `<span class="nfc${x.cc === prefs.home ? ' home' : ''}">${flag(x.cc)} <b>#${x.r}</b> ${h(cname(x.cc))}</span>`).join('')}</div>` : ''}
      ${others.length ? `<div class="fl" style="margin-top:6px">${others.map(x => `<span title="${h(cname(x.cc))} #${x.r}">${flag(x.cc)}</span>`).join('')}</div>` : ''}
      <p class="note">${weeks ? t('{0} weeks in Top 10', weeks) + ' · ' : ''}${t('Official Netflix data, week of {0}', fmtDate(nfData.week))}</p>
    </div></details>`;
}
function whereHtml(av) {
  const hs = homeStreams(av);
  const hr = av.home ? [...(av.home.rent || []), ...(av.home.buy || [])] : [];
  const hrNames = [...new Set(hr.map(p => p.provider_name))];
  const n = av.streamCountries.size;
  const homeBox = `<div class="box home"><div class="hd">${flag(prefs.home)} ${t('Where to watch')} · ${h(cname(prefs.home))}</div>
    ${hs.length ? `<div class="logos">${dedupe(hs).map(p => `<span class="lg"><img src="${poster(p.logo_path, 'w92')}" alt="">${h(normProv(p.provider_name))}${prefs.services.includes(p.provider_id) ? `<span class="mine">${t('yours')}</span>` : ''}<span class="ty">${t(TYPE_LABEL[p.t])}</span></span>`).join('')}</div>`
      : `<div class="muted">${t('Not on any subscription service here.')}</div>`}
    ${hrNames.length ? `<div class="note">${h(t('Rent or buy: {0}', hrNames.join(', ')))}</div>` : ''}</div>`;
  if (!av.provs.length) return homeBox;
  const topNames = av.provs.slice(0, 3).map(p => p.name).join(', ');
  return `${homeBox}
    <details class="sec"${hs.length ? '' : ' open'}><summary><span class="tt">🌍 ${t('streams in {0}', nCountries(n))}</span><span class="ss">${h(topNames)}</span></summary><div class="in">
      <div class="seg full" id="seg"><button data-v="service" class="${detailTab === 'service' ? 'on' : ''}">${t('By service')}</button><button data-v="country" class="${detailTab === 'country' ? 'on' : ''}">${t('By country')}</button></div>
      <div id="whereBody">${detailTab === 'service' ? byServiceHtml(av) : byCountryHtml(av, false)}</div>
      <p class="note">${t('Availability data by JustWatch')}${av.link ? `, <a href="${h(av.link)}" target="_blank" rel="noopener">${t('see all offers')}</a>` : ''}. ${t('Some services are regional (HBO Max content in the UK, for example, usually sits on Sky/NOW).')}</p>
    </div></details>`;
}
function bindWhere(root, av) {
  const seg = root.querySelector('#seg'); if (!seg) return;
  const body = root.querySelector('#whereBody');
  const wire = () => {
    const a = body.querySelector('#allSvc'); if (a) a.onclick = () => { body.innerHTML = byServiceHtml(av, true); wire(); };
    const c = body.querySelector('#allCty'); if (c) c.onclick = () => { body.innerHTML = byCountryHtml(av, true); wire(); };
    body.querySelectorAll('.xm').forEach(x => x.onclick = e => {
      e.preventDefault();
      const p = av.provs[+x.dataset.i];
      const rest = [...p.countries].filter(cc => !prefs.keyRegions.includes(cc)).sort();
      x.parentElement.innerHTML = rest.map(cc => `<span title="${h(cname(cc))}">${flag(cc)}</span>`).join('');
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

/* ---------- watchlist ---------- */
let listVer = 0;
const _saveList = saveList;
saveList = () => { listVer++; _saveList(); };
function listScreen(root, v) {
  const draw = () => {
    v.ver = listVer;
    if (!watchlist.length) { root.innerHTML = `<div class="empty"><span class="ic">🎟️</span>${t('Your watchlist is empty.')}<br>${t('Open any title and tap “+ Watchlist”.')}</div>`; return; }
    const f = prefs.listFilter, s = prefs.listSort;
    let items = watchlist.filter(w =>
      f === 'here' ? (w.homeProv || []).length :
      f === 'mine' ? (w.homeIds || []).some(id => prefs.services.includes(id)) :
      f === 'not' ? !(w.homeProv || []).length : true);
    items = items.slice().sort((a, b) =>
      s === 'rating' ? (b.vote || 0) - (a.vote || 0) :
      s === 'title' ? a.title.localeCompare(b.title) :
      s === 'next' ? (a.next || '9999').localeCompare(b.next || '9999') :
      (b.added || 0) - (a.added || 0));
    const rows = items.map(w => {
      const x = { id: w.id, media_type: w.type, title: w.type === 'movie' ? w.title : undefined, name: w.type === 'tv' ? w.title : undefined, poster_path: w.poster, vote_average: w.vote, vote_count: w.votes, release_date: w.date, first_air_date: w.date };
      let note, cls = '';
      if (w.change) note = '🆕 ' + h(w.change);
      else if (w.homeProv && w.homeProv.length) note = `${flag(prefs.home)} ${h(w.homeProv.join(', '))}`;
      else { note = w.world ? h(t('Not in {0}, streams in {1}', cname(prefs.home), nCountries(w.world))) : t('Not streaming yet'); cls = 'warn'; }
      if (w.next) note += ' · ' + t('next ep {0}', fmtDate(w.next));
      return rowHtml(x, { note, cls, noAv: true });
    }).join('');
    const last = Math.max(...watchlist.map(w => w.checked || 0));
    const opt = (val, l, cur) => `<option value="${val}"${val === cur ? ' selected' : ''}>${t(l)}</option>`;
    root.innerHTML = `<h2>${t('Watchlist')} <span class="sub">${watchlist.length}</span></h2>
      <div class="ctl"><button class="btn pri" id="chk">↻ ${t('Check availability')}</button></div>
      <p class="note">${last ? t('Last checked {0}', new Date(last).toLocaleString(locale(), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })) : ''}</p>
      <div class="ctl"><select class="reg" id="lSort">${opt('added', 'Recently added', s)}${opt('rating', 'Rating', s)}${opt('title', 'Title', s)}${opt('next', 'Next episode', s)}</select>
        <select class="reg" id="lFilt">${opt('all', 'All', f)}${opt('here', 'Available here', f)}${opt('mine', 'On my services', f)}${opt('not', 'Not here', f)}</select></div>
      ${items.length ? `<div class="list" data-ctx>${rows}</div>` : `<div class="empty">${t('Nothing matches this filter.')}</div>`}`;
    root.querySelector('#chk').onclick = () => checkWatchlist(root.querySelector('#chk'), draw);
    root.querySelector('#lSort').onchange = e => { prefs.listSort = e.target.value; savePrefs(); draw(); };
    root.querySelector('#lFilt').onchange = e => { prefs.listFilter = e.target.value; savePrefs(); draw(); };
  };
  v.onShow = () => { if (v.ver !== listVer) draw(); };
  draw();
}
async function checkWatchlist(b, done) {
  b.disabled = true;
  let changes = 0;
  for (let i = 0; i < watchlist.length; i++) {
    const w = watchlist[i];
    b.textContent = t('Checking {0}/{1}…', i + 1, watchlist.length);
    try {
      for (const k of [...mem.keys()]) if (k.includes(`/${w.type}/${w.id}?`)) mem.delete(k);
      const d = await tmdb(`/${w.type}/${w.id}`, { append_to_response: 'watch/providers' });
      const snap = snapshot(availability(d['watch/providers']), d, w.type);
      const added = snap.homeProv.filter(p => !(w.homeProv || []).includes(p));
      if (added.length) { w.change = t('Now in {0}: {1}', cname(prefs.home), added.join(', ')); changes++; }
      else if (snap.world > (w.world || 0) && !(w.homeProv || []).length) { w.change = t('Now streams in {0} (was {1})', nCountries(snap.world), w.world || 0); changes++; }
      else delete w.change;
      Object.assign(w, snap, { vote: d.vote_average, votes: d.vote_count });
    } catch (e) { if (e.message === 'NOKEY' || e.message === 'BADKEY') break; }
  }
  saveList();
  toast(changes ? t('{0} updates found', changes) : t('No changes'));
  done();
}

/* ---------- settings ---------- */
function settingsScreen(root) {
  const installed = isStandalone();
  root.innerHTML = `<h2>${t('Settings')}</h2>
    <div class="fld"><label>${t('Language')}</label><div class="seg" id="sLang"><button data-v="sr" class="${prefs.lang === 'sr' ? 'on' : ''}">Srpski</button><button data-v="en" class="${prefs.lang === 'en' ? 'on' : ''}">English</button></div></div>
    <div class="fld"><label>${t('Home country')}</label><select id="sHome">${regionOptions(prefs.home)}</select></div>
    <div class="fld"><label>${t('Countries to highlight elsewhere (codes, comma separated)')}</label><input id="sKey" value="${h(prefs.keyRegions.join(', '))}"></div>
    <h3>${t('My services')}</h3>
    <p class="note">${t('Ticked services get a “yours” badge, show first, and feed the “On my services” rows.')}</p>
    <div class="fld"><input id="sFind" placeholder="${t('Filter services')}"></div>
    <div class="chips" id="sSvc"><span class="muted">${prefs.tmdb ? t('Loading…') : t('Add a TMDB key first.')}</span></div>
    <h3>${t('My genres')}</h3>
    <p class="note">${t('Following genres fills Discover with your own rows.')}</p>
    <div class="chips" id="sGen">${[...GENRES, ...ORIGINS].map(g => `<button class="chip txt${prefs.genres.includes(g.k) ? ' on' : ''}" data-k="${g.k}">${g.f || (GSTYLE[g.k] || [''])[0]} ${h(gName(g))}</button>`).join('')}</div>
    <h3>${t('API keys')}</h3>
    <div class="fld"><label>${t('TMDB key or read access token')}</label><input id="sT" value="${h(prefs.tmdb)}"></div>
    <div class="fld"><label>${t('OMDb key (IMDb, Rotten Tomatoes, Metacritic)')}</label><input id="sO" value="${h(prefs.omdb)}"></div>
    <button class="btn pri" id="sSave">${t('Save')}</button>
    <h3>${t('App')}</h3>
    <div class="box">
      <div class="srow"><span>${t('Version {0}', APP_VERSION)}</span><span class="muted">${fmtDate(APP_DATE)}</span></div>
      <a class="srow" href="#/changelog"><span>${t('What\'s new')}</span><span>›</span></a>
      ${installed ? `<div class="srow"><span>${t('Installed')}</span><span>✓</span></div>` : ''}
    </div>
    ${installed ? '' : `<div class="installSlot" data-force>${installCard(true)}</div>`}
    ${prefs.tmdb ? `<h3>${t('Invite someone')}</h3><p class="note">${t('One-tap setup for family: the link carries your TMDB and OMDb keys, so share it only with people you trust. Their watchlist, services and genres stay their own.')}</p><button class="btn" id="sInv">🔗 ${t('Share invite link')}</button>` : ''}
    <h3>${t('About')}</h3>
    <p class="note">${t('Gledaj shows what is streaming, where in the world, and whether it is worth watching.')}</p>
    <p class="note">${t('Availability data by JustWatch. This product uses the TMDB API but is not endorsed or certified by TMDB. Ratings via OMDb. Top 10 lists from Netflix.')}</p>`;
  const q = s => root.querySelector(s);
  q('#sLang').onclick = e => { const b = e.target.closest('button'); if (!b || b.dataset.v === prefs.lang) return; prefs.lang = b.dataset.v; savePrefs(); applyChrome(); resetViews(); route(); };
  q('#sGen').onclick = e => { const c = e.target.closest('.chip'); if (!c) return; const k = c.dataset.k, i = prefs.genres.indexOf(k); if (i >= 0) prefs.genres.splice(i, 1); else prefs.genres.push(k); savePrefs(); c.classList.toggle('on'); dropViews(curKey); };
  const inv = q('#sInv'); if (inv) inv.onclick = shareInvite;
  q('#sSave').onclick = () => {
    prefs.home = q('#sHome').value;
    prefs.keyRegions = q('#sKey').value.toUpperCase().split(/[^A-Z]+/).filter(c => c.length === 2);
    if (!prefs.keyRegions.length) prefs.keyRegions = DEFAULT_KEY_REGIONS;
    prefs.tmdb = q('#sT').value.trim(); prefs.omdb = q('#sO').value.trim();
    savePrefs(); mem.clear(); toast(t('Saved')); resetViews(); route();
  };
  if (!prefs.tmdb) return;
  (async () => {
    try {
      const [a, b] = await Promise.all([regionProviders(prefs.home), prefs.home === 'US' ? [] : regionProviders('US')]);
      const seen = new Set();
      const all = [...a, ...b].filter(p => !seen.has(p.id) && seen.add(p.id) && !/channel/i.test(p.name));
      const box = q('#sSvc');
      const draw = f => {
        const fl = f.toLowerCase();
        const items = all.filter(p => !fl || p.name.toLowerCase().includes(fl) || prefs.services.includes(p.id));
        items.sort((x, y) => prefs.services.includes(y.id) - prefs.services.includes(x.id));
        box.innerHTML = items.slice(0, fl ? 60 : 30).map(p => `<button class="chip${prefs.services.includes(p.id) ? ' on' : ''}" data-id="${p.id}"><img loading="lazy" src="${poster(p.logo, 'w92')}" alt="">${h(p.name)}</button>`).join('');
      };
      draw('');
      q('#sFind').oninput = e => draw(e.target.value);
      box.onclick = e => {
        const c = e.target.closest('.chip'); if (!c) return;
        const id = +c.dataset.id, i = prefs.services.indexOf(id);
        if (i >= 0) prefs.services.splice(i, 1); else prefs.services.push(id);
        savePrefs(); c.classList.toggle('on'); dropViews(curKey);
      };
    } catch (e) { q('#sSvc').innerHTML = errBox(e); }
  })();
}
async function changelogScreen(root) {
  store.set('seenVersion', APP_VERSION);
  root.innerHTML = '<div class="spin"></div>';
  let log = [];
  try { log = await (await fetch('changelog.json', { cache: 'no-cache' })).json(); } catch {}
  const lab = { new: 'New', change: 'Change', fix: 'Fix' };
  root.innerHTML = `<a class="btn" href="#/settings">‹ ${t('Back')}</a><h2>${t('What\'s new')}</h2>
    ${log.map(x => `<div class="box"><div class="hd">${h(x.v)} <span class="muted" style="font-weight:400">${fmtDate(x.date)}</span></div>
      ${x.items.map(i => `<div class="cl"><span class="tag ${i.k}">${t(lab[i.k] || 'New')}</span>${h(prefs.lang === 'sr' && i.sr ? i.sr : i.en)}</div>`).join('')}</div>`).join('')}`;
}

/* ---------- onboarding binding ---------- */
function bindOnboarding(root) {
  root.querySelectorAll('[data-lang]').forEach(b => b.onclick = () => { prefs.lang = b.dataset.lang; savePrefs(); applyChrome(); resetViews(); route(); });
  const b = root.querySelector('#kSave'); if (!b) return;
  b.onclick = () => {
    prefs.tmdb = root.querySelector('#k1').value.trim(); prefs.omdb = root.querySelector('#k2').value.trim(); savePrefs();
    if (!prefs.tmdb) return toast(t('Paste the TMDB key first'));
    resetViews(); route();
  };
}

/* ---------- chrome & router ---------- */
const TAB_LABEL = { home: 'Home', top: 'Top lists', genres: 'Genres', list: 'Watchlist' };
function applyChrome() {
  document.documentElement.lang = prefs.lang === 'sr' ? 'sr-Latn' : 'en';
  $('#tagline').textContent = t('what\'s on, where, and is it good');
  $('#splashTag').textContent = t('what\'s on, where, and is it good');
  $('#q').placeholder = t('Title, IMDb link or news link');
  document.querySelectorAll('nav.tabs a').forEach(a => { a.querySelector('span').textContent = t(TAB_LABEL[a.dataset.t]); });
}
function tabOf(path) {
  if (path.startsWith('/top')) return 'top';
  if (path.startsWith('/genres') || path.startsWith('/g/')) return 'genres';
  if (path.startsWith('/list')) return 'list';
  if (path.startsWith('/settings') || path.startsWith('/changelog')) return 'settings';
  return 'home';
}
function route() {
  if (location.hash.startsWith('#k=')) { consumeInvite(); applyChrome(); resetViews(); }
  const key = location.hash && location.hash !== '#' ? location.hash : '#/';
  const [path, qs] = (key.slice(1) || '/').split('?');
  const tab = tabOf(path);
  document.querySelectorAll('nav.tabs a').forEach(a => a.classList.toggle('on', a.dataset.t === tab));
  $('#gear').classList.toggle('on', tab === 'settings');
  if (!path.startsWith('/search')) $('#q').value = '';
  if (!prefs.tmdb && tab !== 'settings') return openView('onb', el => { el.innerHTML = onboarding(); bindOnboarding(el); }, false);
  let m;
  if ((m = path.match(/^\/t\/(movie|tv)\/(\d+)/))) return openView(key, (el, v) => titleScreen(el, v, m[1], +m[2]));
  if (path.startsWith('/search')) { const p = new URLSearchParams(qs || ''); return openView(key, el => searchScreen(el, p.get('q') || '', p.get('auto') === '0' ? false : undefined)); }
  if ((m = path.match(/^\/g\/([\w-]+)/))) return openView('#/g/' + m[1], (el, v) => genreScreen(el, v, m[1]));
  if (path.startsWith('/top')) return openView('#/top', (el, v) => topScreen(el, v));
  if (path.startsWith('/genres')) return openView('#/genres', el => genresScreen(el));
  if (path.startsWith('/list')) return openView('#/list', (el, v) => listScreen(el, v));
  if (path.startsWith('/settings')) return openView('settings', el => settingsScreen(el), false);
  if (path.startsWith('/changelog')) return openView('changelog', el => changelogScreen(el), false);
  return openView('#/', (el, v) => homeScreen(el, v));
}
$('#sbar').onsubmit = e => {
  e.preventDefault();
  const q = $('#q').value.trim();
  if (q) { $('#q').blur(); location.hash = '#/search?q=' + encodeURIComponent(q); }
};
// tapping the tab you are already on scrolls back to the top
document.querySelectorAll('nav.tabs a').forEach(a => a.addEventListener('click', e => {
  const cur = location.hash || '#/';
  if (a.getAttribute('href') === cur || (a.dataset.t === 'home' && (cur === '#/' || cur === '#'))) { e.preventDefault(); scrollTo({ top: 0, behavior: 'smooth' }); }
}));
window.addEventListener('hashchange', route);

/* share target: Android "Share → Gledaj" from a news app or browser */
(() => {
  const p = new URLSearchParams(location.search);
  let title = p.get('title') || '';
  const text = p.get('text') || '', url = p.get('url') || '';
  title = title.split(/\s[|–—-]\s(?=[^|–—-]*$)/)[0];
  const shared = [title, text, url].filter(Boolean).join(' ').trim();
  if (shared) history.replaceState(null, '', location.pathname + '#/search?q=' + encodeURIComponent(shared));
})();

/* splash: projector reel, once per app start */
(() => {
  const sp = $('#splash');
  let first = false;
  try { first = !sessionStorage.getItem('gledaj.splash'); sessionStorage.setItem('gledaj.splash', '1'); } catch {}
  if (!first) { sp.remove(); return; }
  const t0 = Date.now();
  addEventListener('load', () => setTimeout(() => { sp.classList.add('out'); setTimeout(() => sp.remove(), 400); }, Math.max(0, 1300 - (Date.now() - t0))));
})();
applyChrome();
route();

if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
