/* Woodland Ledger: a Root season tracker that reads a published Google Sheet. */
(() => {
  'use strict';

  /* ---------- Settings ---------- */
  const CFG = Object.assign({ csvUrl: '', season: 2027, players: {}, usDates: false, placePoints: [40, 30, 20, 10], startingGames: 10 }, window.LEDGER_CONFIG || {});
  const CSV_URL = String(CFG.csvUrl || '').trim();
  const DEMO = !CSV_URL;
  const OPEN_ON = /^\d{4}$/.test(String(CFG.defaultSeason ?? '')) ? Number(CFG.defaultSeason) : (CFG.defaultSeason === 'all' ? 'all' : 'auto');
  const PAPER = CFG.paperCards === true;
  const CONFIG_PLAYERS = Object.keys(CFG.players || {}).map(n => n.trim()).filter(Boolean);
  const STORE = { data: 'woodland-ledger:data:v1', me: 'woodland-ledger:me', asked: 'woodland-ledger:asked-me' };

  /* ---------- Reference data ---------- */
  const FACTIONS = [
    { name: 'Marquise de Cat', type: 'militant', short: 'Marquise', mono: 'MC', color: '#D9733B', alias: ['marquise', 'cats', 'cat'] },
    { name: 'Eyrie Dynasties', type: 'militant', short: 'Eyrie', mono: 'ED', color: '#3F72B8', alias: ['eyrie', 'birds'] },
    { name: 'Woodland Alliance', type: 'insurgent', short: 'Alliance', mono: 'WA', color: '#4C9A55', alias: ['alliance', 'woodland'] },
    { name: 'Vagabond', type: 'insurgent', short: 'Vagabond', mono: 'VB', color: '#878D96', alias: ['vagabond 2', 'second vagabond'] },
    { name: 'Riverfolk Company', type: 'insurgent', short: 'Riverfolk', mono: 'RC', color: '#2E9FA5', alias: ['riverfolk', 'otters'] },
    { name: 'Lizard Cult', type: 'insurgent', short: 'Lizards', mono: 'LC', color: '#D9B840', alias: ['lizards', 'lizard'] },
    { name: 'Underground Duchy', type: 'militant', short: 'Duchy', mono: 'UD', color: '#B98E62', alias: ['duchy', 'moles'] },
    { name: 'Corvid Conspiracy', type: 'insurgent', short: 'Corvids', mono: 'CC', color: '#6C58A6', alias: ['corvids', 'crows'] },
    { name: 'Lord of the Hundreds', type: 'militant', short: 'Hundreds', mono: 'LH', color: '#BF4339', alias: ['hundreds', 'rats'] },
    { name: 'Keepers in Iron', type: 'militant', short: 'Keepers', mono: 'KI', color: '#6F7E8E', alias: ['keepers', 'badgers'] },
    { name: 'Lilypad Diaspora', type: 'militant', short: 'Lilypads', mono: 'LD', color: '#86B84F', alias: ['lilypad', 'lilypads', 'frogs'] },
    { name: 'Twilight Council', type: 'insurgent', short: 'Council', mono: 'TC', color: '#56498C', alias: ['twilight', 'council', 'bats'] },
    { name: 'Knaves of the Deepwood', type: 'insurgent', short: 'Knaves', mono: 'KD', color: '#AE4E89', alias: ['knaves', 'skunks'] },
  ];
  // Militant and insurgent as in advanced setup (militant setup cards have a red name and a sword).
  const FACTION_TYPES = [['militant', 'Militant'], ['insurgent', 'Insurgent']];
  const FACTION_KEY = new Map();
  FACTIONS.forEach(f => [f.name, f.short, ...f.alias].forEach(k => FACTION_KEY.set(k.toLowerCase(), f)));
  const MAPS = ['Autumn', 'Winter', 'Lake', 'Mountain', 'Marsh', 'Gorge'];
  const PALETTE = ['#7FB2E5', '#EE8F62', '#9CCB76', '#C7A1E0', '#F2C861', '#6FD3C4', '#F08FA0', '#B9C2CF'];
  const WIN_TYPES = [['points', 'Points'], ['dominance', 'Dominance'], ['coalition', 'Coalition']];
  const WIN_LABEL = Object.fromEntries(WIN_TYPES);
  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const MON = MONTHS.map(m => m.slice(0, 3));
  const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

  const BADGES = [
    { id: 'first', name: 'First win', desc: 'Win a game' },
    { id: 'founder', name: 'Day one', desc: "Play in the season's first game" },
    { id: 'dominance', name: 'Dominator', desc: 'Win with a dominance card' },
    { id: 'coalition', name: 'Better together', desc: 'Win as part of a coalition' },
    { id: 'hattrick', name: 'Hat-trick', desc: 'Win three games in a row' },
    { id: 'specialist', name: 'Specialist', desc: 'Win three times as one faction' },
    { id: 'shapeshifter', name: 'Shapeshifter', desc: 'Win with five different factions' },
    { id: 'tour', name: 'Grand tour', desc: 'Play all 13 factions' },
    { id: 'cartographer', name: 'Cartographer', desc: 'Play on all six maps' },
    { id: 'regular', name: 'Regular', desc: 'Play 25 games' },
  ];

  const svg = (d, w = 1.8) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const ICON = {
    refresh: svg('<path d="M20 11.5a8 8 0 1 1-2.4-5.7"/><path d="M20 4.5v5h-5"/>', 2),
    share: svg('<path d="M12 3.5v11"/><path d="M8 7.5l4-4 4 4"/><path d="M6 11.5v7a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2v-7"/>', 2),
    back: svg('<path d="M15 5l-7 7 7 7"/>', 2.2),
    chev: svg('<path d="M9 5l7 7-7 7"/>', 2),
    compare: svg('<path d="M7 4v16M17 4v16"/><path d="M3 8l4-4 4 4"/><path d="M13 16l4 4 4-4"/>', 1.9),
    person: svg('<circle cx="12" cy="8" r="3.6"/><path d="M5 20c.8-3.8 3.6-6 7-6s6.2 2.2 7 6"/>', 1.9),
    first: svg('<path d="M6 21V4"/><path d="M6 4h11l-2.2 4L17 12H6"/>'),
    founder: svg('<path d="M3 18h18"/><path d="M7 18a5 5 0 0 1 10 0"/><path d="M12 6v3M5.6 10.6l2 2M18.4 10.6l-2 2"/>'),
    dominance: svg('<path d="M4 19h16"/><path d="M5 19L4 8l5 4 3-6 3 6 5-4-1 11"/>'),
    coalition: svg('<circle cx="9" cy="12" r="5"/><circle cx="15" cy="12" r="5"/>'),
    hattrick: svg('<path d="M12 21c-4 0-6-2.6-6-6 0-4 4-6 4-10 3 2 4 4 4 6 1-1 1.5-2 1.5-3 2 2 2.5 4.5 2.5 7 0 3.4-2 6-6 6z"/>'),
    specialist: svg('<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="4"/><circle cx="12" cy="12" r=".6" fill="currentColor"/>'),
    shapeshifter: svg('<path d="M4 7h4l8 10h4"/><path d="M4 17h4l2.5-3"/><path d="M13.5 10L16 7h4"/><path d="M18 5l2 2-2 2"/><path d="M18 15l2 2-2 2"/>'),
    tour: svg('<circle cx="12" cy="12" r="9"/><path d="M15.5 8.5l-2 5-5 2 2-5z"/>'),
    cartographer: svg('<path d="M3 6.5l6-2.5 6 2.5 6-2.5v13.5l-6 2.5-6-2.5-6 2.5z"/><path d="M9 4v13.5M15 6.5V20"/>'),
    regular: svg('<rect x="4" y="5" width="16" height="15" rx="2.5"/><path d="M4 10h16M9 3v4M15 3v4"/>'),
  };

  /* ---------- Small helpers ---------- */
  const view = document.getElementById('view');
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const pct = (a, b) => (b ? Math.round((100 * a) / b) : 0);
  const plural = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;
  const ordinal = n => n + (n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');
  const fmt1 = n => (n == null ? '–' : (Math.round(n * 10) / 10).toFixed(1));
  const cap = t => t.charAt(0).toUpperCase() + t.slice(1);
  const fmtPts = n => (n == null ? '–' : String(Math.round(n * 10) / 10));
  const pad = n => String(n).padStart(2, '0');
  const inc = (map, key, by = 1) => map.set(key, (map.get(key) || 0) + by);
  const link = (route, arg) => `#/${route}${arg != null ? '/' + encodeURIComponent(arg) : ''}`;
  const fmtDate = d => (d ? `${d.d} ${MON[d.m - 1]}` : 'No date');
  const fmtDateLong = d => (d ? `${DAYS[new Date(d.t).getUTCDay()]} ${d.d} ${MONTHS[d.m - 1]}` : 'No date');
  const todayT = () => { const d = new Date(); return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()); };
  const dayOf = g => (g.start ? Math.max(1, Math.round((todayT() - g.start.t) / 864e5) + 1) : null);
  const took = g => (g.days == null ? '' : g.days === 0 ? 'same day' : plural(g.days, 'day'));
  const dateRange = g => {
    if (g.start && g.end && g.days > 0) return `${fmtDate(g.start)} to ${fmtDate(g.end)}${g.start.y !== g.end.y ? ' ' + g.end.y : ''}, ${plural(g.days, 'day')}`;
    return fmtDateLong(g.date);
  };
  const listAnd = a => (a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1]);
  const store = {
    get(k) { try { return localStorage.getItem(k); } catch { return null; } },
    set(k, v) { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch { /* storage unavailable */ } },
  };
  const safeColor = c => (/^#[0-9a-f]{3,8}$/i.test(String(c || '')) ? c : null);
  const isLight = hex => {
    const h = hex.replace('#', '');
    const [r, g, b] = [0, 2, 4].map(i => parseInt(h.length === 3 ? h[i / 2] + h[i / 2] : h.slice(i, i + 2), 16) / 255);
    return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.55;
  };

  /* ---------- Reading the sheet ---------- */
  function parseCSV(text) {
    const rows = [];
    let row = [], field = '', quoted = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (quoted) {
        if (c === '"') { if (text[i + 1] === '"') { field += '"'; i++; } else quoted = false; }
        else field += c;
      } else if (c === '"') quoted = true;
      else if (c === ',') { row.push(field); field = ''; }
      else if (c === '\n' || c === '\r') {
        if (c === '\r' && text[i + 1] === '\n') i++;
        row.push(field); rows.push(row); row = []; field = '';
      } else field += c;
    }
    if (field !== '' || row.length) { row.push(field); rows.push(row); }
    return rows.filter(r => r.some(v => v.trim() !== ''));
  }

  function makeDate(y, m, d) {
    if (!(m >= 1 && m <= 12 && d >= 1 && d <= 31 && y > 1900)) return null;
    return { y, m, d, key: `${y}-${pad(m)}-${pad(d)}`, t: Date.UTC(y, m - 1, d) };
  }
  function parseDate(raw) {
    let s = String(raw || '').trim();
    if (!s) return null;
    s = s.replace(/^[A-Za-z]{3,9},?\s+(?=\d)/, '');
    let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
    if (m) return makeDate(+m[1], +m[2], +m[3]);
    m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})$/);
    if (m) {
      let y = +m[3]; if (y < 100) y += 2000;
      return CFG.usDates ? makeDate(y, +m[1], +m[2]) : makeDate(y, +m[2], +m[1]);
    }
    m = s.match(/^(\d{1,2})(?:st|nd|rd|th)?\s+([A-Za-z]{3,})\.?,?\s+(\d{4})$/);
    if (m) { const mi = MON.findIndex(x => x.toLowerCase() === m[2].slice(0, 3).toLowerCase()); if (mi >= 0) return makeDate(+m[3], mi + 1, +m[1]); }
    m = s.match(/^([A-Za-z]{3,})\.?\s+(\d{1,2}),?\s+(\d{4})$/);
    if (m) { const mi = MON.findIndex(x => x.toLowerCase() === m[1].slice(0, 3).toLowerCase()); if (mi >= 0) return makeDate(+m[3], mi + 1, +m[2]); }
    return null;
  }
  function factionInfo(name) {
    const known = FACTION_KEY.get(String(name || '').trim().toLowerCase());
    if (known) return known;
    const n = String(name || '').trim() || 'Unknown';
    const mono = n.split(/\s+/).map(w => w[0]).join('').slice(0, 2).toUpperCase();
    return { name: n, short: n, mono, color: '#7A8077', unknown: true };
  }
  const mapName = s => { const t = String(s || '').trim(); return MAPS.find(m => m.toLowerCase() === t.toLowerCase()) || t; };

  function buildGames(rows) {
    if (!rows.length) return [];
    const head = rows[0].map(h => h.trim().toLowerCase());
    const col = (...names) => {
      for (const n of names) { const i = head.indexOf(n); if (i >= 0) return i; }
      for (const n of names) { const i = head.findIndex(h => h.startsWith(n)); if (i >= 0) return i; }
      return -1;
    };
    const ci = { game: col('game'), start: col('started', 'start', 'date'), end: col('finished', 'finish', 'ended', 'end'), player: col('player'), faction: col('faction'), result: col('result'), score: col('score'), map: col('map'), notes: col('notes', 'note') };
    if (ci.game < 0 || ci.player < 0) throw new Error('format');
    const byKey = new Map();
    let carried = null;
    for (const r of rows.slice(1)) {
      const get = k => (ci[k] >= 0 ? String(r[ci[k]] ?? '').trim() : '');
      const player = get('player'), id = get('game');
      if (!player || !id) continue;
      const res = get('result').toLowerCase();
      const win = /^(won|win|winner|yes|true|1)\b/.test(res);
      const winType = !win ? null : res.includes('dominance') ? 'dominance' : res.includes('coalition') ? 'coalition' : 'points';
      const scoreNum = parseFloat(get('score').replace(/[^\d.-]/g, ''));
      // A row with no date belongs to the year of the last date above it, so game numbers can restart each year.
      const start = parseDate(get('start')), end = parseDate(get('end'));
      const date = end || start;
      if (date) carried = date;
      const year = carried ? carried.y : null;
      const key = `${year ?? 'undated'}-${id}`;
      let g = byKey.get(key);
      if (!g) { g = { id, key, year, num: parseFloat(id), start: null, end: null, after: carried, map: '', notes: [], rows: [] }; byKey.set(key, g); }
      if (!g.start && start) g.start = start;
      if (!g.end && end) g.end = end;
      if (!g.map && get('map')) g.map = mapName(get('map'));
      if (get('notes')) g.notes.push(get('notes'));
      if (g.rows.some(x => x.player === player)) continue;
      g.rows.push({ player, faction: factionInfo(get('faction')).name, win, winType, score: Number.isFinite(scoreNum) ? scoreNum : null });
    }
    const games = [...byKey.values()];
    games.forEach(g => {
      g.date = g.end || g.start;
      g.days = g.start && g.end ? Math.max(0, Math.round((g.end.t - g.start.t) / 864e5)) : null;
    });
    const when = g => (g.date ? g.date.t : g.after ? g.after.t + 1 : Infinity);
    games.sort((a, b) => (when(a) - when(b)) || ((a.num || 0) - (b.num || 0)) || a.id.localeCompare(b.id));
    games.forEach(g => {
      g.rows.sort((a, b) => (b.win - a.win) || ((b.score ?? -1) - (a.score ?? -1)) || a.player.localeCompare(b.player));
      let place = 0, prev;
      g.rows.forEach((r, j) => { const key = r.win ? 'W' : (r.score ?? 'none'); if (key !== prev) place = j + 1; prev = key; r.place = place; });
      g.winners = g.rows.filter(r => r.win);
      g.winType = g.winners[0] ? g.winners[0].winType : null;
      // No winner and no finish date yet: the game is still being played.
      g.live = !g.winners.length && !g.end;
      awardPoints(g);
    });
    return games;
  }

  /* ---------- Working out the numbers ---------- */
  /* ---------- League points ---------- */
  // Points for each finishing place in a game. A game with as many players as the list
  // uses the list as it is (40, 30, 20, 10 for four). Any other size keeps the same points
  // for first and last and spreads the places between evenly.
  const PTS = (Array.isArray(CFG.placePoints) ? CFG.placePoints.map(Number).filter(Number.isFinite) : []).length >= 2 ? CFG.placePoints.map(Number) : [40, 30, 20, 10];
  // Smoothing: everyone starts the season with a few made-up average games, so one lucky (or
  // unlucky) result early on can't put someone top or bottom. Their pull fades as real games add up.
  const GHOST = Math.max(0, Math.round(Number(CFG.startingGames ?? 10)));
  const BASE = PTS.reduce((a, b) => a + b, 0) / PTS.length;
  const leagueScore = p => (p.scored + GHOST ? (p.points + GHOST * BASE) / (p.scored + GHOST) : null);
  function pointsFor(place, players) {
    if (players === PTS.length) return PTS[place - 1];
    const hi = PTS[0], lo = PTS[PTS.length - 1];
    return lo + ((hi - lo) * (players - place)) / (players - 1);
  }
  // Players who finish level (a coalition win, or the same score) share the points for the places they cover.
  const finishKey = r => (r.win ? 'W' : (r.score ?? 'none'));
  function awardPoints(g) {
    g.rows.forEach(r => { r.points = null; });
    const n = g.rows.length;
    if (g.live || n < 2) return;
    for (let j = 0; j < n;) {
      let k = j;
      while (k + 1 < n && finishKey(g.rows[k + 1]) === finishKey(g.rows[j])) k++;
      let sum = 0;
      for (let x = j; x <= k; x++) sum += pointsFor(x + 1, n);
      for (let x = j; x <= k; x++) g.rows[x].points = sum / (k - j + 1);
      j = k + 1;
    }
  }
  // A line under the standings saying how a tie on score was settled.
  function tieNote(group) {
    const score = fmt1(group[0].league);
    if (group.length === 2) {
      const [a, b] = group;
      const h = a.h2h.get(b.name) || { w: 0, l: 0, t: 0 };
      const games = h.w + h.l + h.t;
      if (!games) return `${a.name} and ${b.name} are level on ${score} and haven't played each other yet, so they share ${ordinal(a.rank)}.`;
      if (h.w === h.l) return `${a.name} and ${b.name} are level on ${score} and ${h.w}–${h.l} head to head, so they share ${ordinal(a.rank)}.`;
      return `${a.name} is above ${b.name} on head to head: level on ${score}, but ${h.w}–${h.l} in games together.`;
    }
    const shared = group.every(p => p.tieNet === group[0].tieNet);
    return shared
      ? `${listAnd(group.map(p => p.name))} are level on ${score} and on head to head, so they share ${ordinal(group[0].rank)}.`
      : `${listAnd(group.map(p => p.name))} are level on ${score}, so they're in order of head to head against each other.`;
  }
  const rankText = p => (p.rank ? `${ordinal(p.rank)} place` : 'not ranked yet');
  const SCORE_WORD = GHOST ? 'league score' : 'points a game';
  const r1 = v => Math.round((v ?? -1) * 10);

  function beats(a, b) {
    if (a.win && !b.win) return 'w';
    if (!a.win && b.win) return 'l';
    if (a.win && b.win) return 't';
    if (a.score == null || b.score == null) return null;
    return a.score > b.score ? 'w' : a.score < b.score ? 'l' : 't';
  }

  function trackRecords(p, g, r) {
    const rec = p.rec;
    if (r.win) {
      if (p.streak === 1) p.runStart = g;
      if (p.streak >= 2 && (!rec.run || p.streak > rec.run.v)) rec.run = { v: p.streak, from: p.runStart, g };
      if (g.days != null && (!rec.quick || g.days < rec.quick.v)) rec.quick = { v: g.days, g, faction: r.faction };
      if (r.winType === 'points' && r.score != null) {
        const others = g.rows.filter(x => !x.win && x.score != null).map(x => x.score);
        if (others.length) {
          const margin = r.score - Math.max(...others);
          if (!rec.margin || margin > rec.margin.v) rec.margin = { v: margin, g, faction: r.faction };
        }
      }
      if (g.date) {
        const key = `${g.date.y}-${pad(g.date.m)}`;
        inc(p.monthWins, key);
        const n = p.monthWins.get(key);
        if (!rec.month || n > rec.month.v) rec.month = { v: n, key, g };
      }
    } else if (r.score != null && (!rec.close || r.score > rec.close.v)) {
      rec.close = { v: r.score, g, faction: r.faction };
    }
  }

  // What each record is called, how it reads, and whether higher or lower wins.
  const RECORDS = [
    { id: 'margin', name: 'Biggest win', none: 'No points wins against a score yet', value: x => `Won by ${plural(x.v, 'point')}` },
    { id: 'quick', name: 'Quickest win', none: 'No wins with start and finish dates yet', lower: true, value: x => (x.v === 0 ? 'Won the same day' : `Won in ${plural(x.v, 'day')}`) },
    { id: 'run', name: 'Longest winning run', none: 'No back-to-back wins yet', value: x => `${x.v} wins in a row` },
    { id: 'month', name: 'Best month', none: 'No wins yet', value: x => plural(x.v, 'win') },
    { id: 'close', name: 'Closest call', none: 'No scored losses yet', value: x => `${plural(x.v, 'point')} without winning` },
  ];
  const recordDetail = (id, x) => {
    if (id === 'month') { const [y, m] = x.key.split('-').map(Number); return `${MONTHS[m - 1]} ${y}`; }
    if (id === 'run') return `${fmtDate(x.from.date)} to ${fmtDate(x.g.date)}, ending with game ${x.g.id}`;
    return `Game ${x.g.id}, ${fmtDate(x.g.date)}${x.faction ? `, as ${factionInfo(x.faction).short}` : ''}`;
  };

  function analyse(games) {
    games.forEach((g, i) => { g.seq = i + 1; });
    const players = new Map();
    const P = name => {
      if (!players.has(name)) players.set(name, { name, played: 0, wins: 0, scores: [], points: 0, scored: 0, finishes: new Map(), fPlays: new Map(), fWins: new Map(), fLast: new Map(), maps: new Set(), winTypes: { points: 0, dominance: 0, coalition: 0 }, results: [], streak: 0, bestStreak: 0, h2h: new Map(), badges: {}, games: [], rec: {}, runStart: null, monthWins: new Map() });
      return players.get(name);
    };
    const earn = (p, id, g) => { if (!p.badges[id]) p.badges[id] = { game: g }; };

    for (const g of games) {
      for (const r of g.rows) {
        const p = P(r.player);
        p.played++; p.games.push(g);
        if (r.score != null) p.scores.push(r.score);
        if (r.points != null) { p.points += r.points; p.scored++; inc(p.finishes, r.place); }
        inc(p.fPlays, r.faction); p.fLast.set(r.faction, g.seq);
        if (g.map) p.maps.add(g.map);
        p.results.push(r.win);
        if (r.win) {
          p.wins++; inc(p.fWins, r.faction); p.winTypes[r.winType]++;
          p.streak++; p.bestStreak = Math.max(p.bestStreak, p.streak);
        } else p.streak = 0;
        trackRecords(p, g, r);
        if (p.wins >= 1) earn(p, 'first', g);
        if (g.seq === 1) earn(p, 'founder', g);
        if (r.winType === 'dominance') earn(p, 'dominance', g);
        if (r.winType === 'coalition') earn(p, 'coalition', g);
        if (p.streak >= 3) earn(p, 'hattrick', g);
        if (r.win && p.fWins.get(r.faction) >= 3) earn(p, 'specialist', g);
        if (p.fWins.size >= 5) earn(p, 'shapeshifter', g);
        if (FACTIONS.every(f => p.fPlays.has(f.name))) earn(p, 'tour', g);
        if (MAPS.every(m => p.maps.has(m))) earn(p, 'cartographer', g);
        if (p.played >= 25) earn(p, 'regular', g);
      }
      for (const a of g.rows) for (const b of g.rows) {
        if (a === b) continue;
        const res = beats(a, b);
        if (!res) continue;
        const h = P(a.player).h2h;
        if (!h.has(b.player)) h.set(b.player, { w: 0, l: 0, t: 0 });
        h.get(b.player)[res]++;
      }
    }

    const argmax = (map, tie) => [...map.entries()].sort((x, y) => (y[1] - x[1]) || (tie ? tie(y[0]) - tie(x[0]) : 0))[0];
    for (const p of players.values()) {
      p.winRate = p.played ? p.wins / p.played : 0;
      p.avgScore = p.scores.length ? p.scores.reduce((a, b) => a + b, 0) / p.scores.length : null;
      p.avgPoints = p.scored ? p.points / p.scored : null;
      p.league = p.scored ? leagueScore(p) : null;
      const fav = argmax(p.fPlays, f => p.fLast.get(f));
      p.favourite = fav ? { faction: fav[0], n: fav[1] } : null;
      const best = argmax(p.fWins, f => p.fLast.get(f));
      p.bestFaction = best ? { faction: best[0], n: best[1] } : null;
      p.form = p.results.slice(-5);
      p.badgeCount = Object.keys(p.badges).length;
    }

    // The table: league score (average points a game, smoothed). Anyone with a finished game is ranked.
    const all = [...players.values()];
    all.forEach(p => { p.ranked = p.scored > 0; });
    // Players are level when their scores match as shown (to one decimal place). Level players are
    // split by head to head: who finished ahead of the others more often in games they both played.
    // If that's level too, they share the place.
    const h2hNet = (p, group) => group.reduce((sum, q) => {
      if (q === p) return sum;
      const h = p.h2h.get(q.name) || { w: 0, l: 0 };
      return sum + h.w - h.l;
    }, 0);
    const sorted = all.sort((a, b) => (b.ranked - a.ranked) || (r1(b.league) - r1(a.league)) || a.name.localeCompare(b.name));
    const board = [];
    const tieNotes = [];
    for (let i = 0; i < sorted.length;) {
      let j = i;
      while (j + 1 < sorted.length && sorted[j + 1].ranked && sorted[i].ranked && r1(sorted[j + 1].league) === r1(sorted[i].league)) j++;
      const group = sorted.slice(i, j + 1);
      group.forEach(p => { p.tieNet = group.length > 1 ? h2hNet(p, group) : 0; });
      group.sort((a, b) => (b.tieNet - a.tieNet) || (b.scored - a.scored) || (b.wins - a.wins) || a.name.localeCompare(b.name));
      group.forEach((p, k) => {
        const prev = board[board.length - 1];
        p.rank = !p.ranked ? null : k > 0 && p.tieNet === group[k - 1].tieNet ? prev.rank : board.length + 1;
        board.push(p);
      });
      if (group.length > 1 && group[0].ranked) tieNotes.push(tieNote(group));
      i = j + 1;
    }

    // Factions
    const fStats = new Map();
    const F = name => { if (!fStats.has(name)) fStats.set(name, { info: factionInfo(name), plays: 0, wins: 0, scores: [], by: new Map() }); return fStats.get(name); };
    FACTIONS.forEach(f => F(f.name));
    games.forEach(g => g.rows.forEach(r => { const s = F(r.faction); s.plays++; inc(s.by, r.player); if (r.win) s.wins++; if (r.score != null) s.scores.push(r.score); }));
    const factions = [...fStats.values()].map(s => ({ ...s, rate: s.plays ? s.wins / s.plays : 0, avg: s.scores.length ? s.scores.reduce((a, b) => a + b, 0) / s.scores.length : null, topBy: argmax(s.by) }));

    // Maps
    const mapStats = new Map(MAPS.map(m => [m, { name: m, games: 0, winners: new Map(), wf: new Map() }]));
    games.forEach(g => {
      if (!g.map) return;
      if (!mapStats.has(g.map)) mapStats.set(g.map, { name: g.map, games: 0, winners: new Map(), wf: new Map() });
      const s = mapStats.get(g.map); s.games++;
      g.winners.forEach(w => { inc(s.winners, w.player); inc(s.wf, w.faction); });
    });
    const maps = [...mapStats.values()].map(s => ({ ...s, topPlayer: argmax(s.winners), topFaction: argmax(s.wf) }));

    // Running wins, game by game
    const series = new Map([...players.keys()].map(n => [n, [0]]));
    games.forEach(g => series.forEach((arr, n) => arr.push(arr[arr.length - 1] + (g.rows.some(r => r.player === n && r.win) ? 1 : 0))));

    const winTypeTotals = { points: 0, dominance: 0, coalition: 0 };
    games.forEach(g => { if (g.winType) winTypeTotals[g.winType]++; });
    let top = null;
    games.forEach(g => g.rows.forEach(r => { if (r.score != null && (!top || r.score > top.r.score)) top = { g, r }; }));
    const months = new Map();
    games.forEach(g => { if (g.date) inc(months, `${g.date.y}-${pad(g.date.m)}`); });
    const recentBadges = [];
    players.forEach(p => Object.entries(p.badges).forEach(([id, e]) => recentBadges.push({ p, id, g: e.game })));
    recentBadges.sort((a, b) => b.g.seq - a.g.seq);

    const records = RECORDS.map(def => {
      let best = null;
      board.forEach(p => {
        const x = p.rec[def.id];
        if (!x) return;
        const better = !best || (def.lower ? x.v < best.x.v : x.v > best.x.v) || (x.v === best.x.v && x.g.seq < best.x.g.seq);
        if (better) best = { p, x };
      });
      return { def, best };
    });
    return { games, players, board, ranked: board.filter(p => p.rank), tieNotes, factions, maps, series, winTypeTotals, top, months, recentBadges, records };
  }

  /* ---------- State ---------- */
  const state = { all: [], live: [], years: [], year: null, colours: new Map(), model: null, source: null, at: 0, error: null, loading: false, filters: { player: '', faction: '', map: '' }, intro: true, scroll: {}, lastHash: '', open: new Set() };
  const M = () => state.model;
  const me = () => { const n = store.get(STORE.me); return n && state.colours.has(n) ? n : null; };
  const colour = n => state.colours.get(n) || '#9CA3A0';
  // Everyone the app knows: by standings when there are results, then config.js, then anyone else in the sheet.
  const knownPlayers = () => [...new Set([...(M() ? M().board.map(p => p.name) : []), ...CONFIG_PLAYERS, ...[...state.colours.keys()].sort()])];
  const yearLabel = () => (state.year === 'all' ? 'all time' : String(state.year));

  // Colours stay the same whichever year is showing: config first, then the palette in name order.
  function assignColours(names) {
    const used = new Set(), colours = new Map();
    names.forEach(n => { const c = safeColor(CFG.players && CFG.players[n]); if (c) { colours.set(n, c); used.add(c.toLowerCase()); } });
    let pi = 0;
    names.forEach(n => {
      if (colours.has(n)) return;
      while (pi < PALETTE.length && used.has(PALETTE[pi].toLowerCase())) pi++;
      colours.set(n, PALETTE[pi % PALETTE.length]); pi++;
    });
    return colours;
  }

  // Opens on this year if it has games, otherwise the latest year that does.
  function defaultYear() {
    const now = new Date().getFullYear();
    if (OPEN_ON === 'all') return 'all';
    if (typeof OPEN_ON === 'number') return OPEN_ON;
    return state.years.includes(now) ? now : (state.years[0] ?? now);
  }

  function applyYear() {
    const games = state.year === 'all' ? state.all : state.all.filter(g => g.year === state.year);
    state.live = games.filter(g => g.live);
    state.model = analyse(games.filter(g => !g.live));
    state.filters = { player: '', faction: '', map: '' };
  }

  function setData(csv, at, source) {
    try {
      state.all = buildGames(parseCSV(csv || ''));
      state.years = [...new Set(state.all.map(g => g.year).filter(y => y != null))].sort((a, b) => b - a);
      state.colours = assignColours([...new Set([...CONFIG_PLAYERS, ...state.all.flatMap(g => g.rows.map(r => r.player))])].sort());
      if (state.year == null || (state.year !== 'all' && !state.years.includes(state.year) && state.year !== defaultYear())) state.year = defaultYear();
      applyYear();
      state.source = source; state.at = at;
      if (state.error === 'format') state.error = null;
    } catch (e) {
      state.error = 'format';
    }
  }

  function yearPicker() {
    const opts = [...state.years];
    if (typeof state.year === 'number' && !opts.includes(state.year)) opts.unshift(state.year);
    opts.sort((a, b) => b - a);
    return `<select class="chip year" data-year aria-label="Season">${opts.map(y => `<option value="${y}"${y === state.year ? ' selected' : ''}>${y}</option>`).join('')}<option value="all"${state.year === 'all' ? ' selected' : ''}>All time</option></select>`;
  }

  async function load() {
    if (DEMO) { setData(window.LEDGER_DEMO_CSV || '', Date.now(), 'demo'); render(); return; }
    if (!state.model) {
      try { const c = JSON.parse(store.get(STORE.data) || 'null'); if (c && c.csv) setData(c.csv, c.at, 'cache'); } catch { /* ignore a bad cache */ }
      if (state.model) render();
    }
    state.loading = true; paintRefresh();
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 15000);
      const res = await fetch(CSV_URL + (CSV_URL.includes('?') ? '&' : '?') + 'v=' + Date.now(), { cache: 'no-store', signal: ctrl.signal });
      clearTimeout(timer);
      if (!res.ok) throw new Error('http');
      const text = await res.text();
      if (/^\s*</.test(text)) throw new Error('not-csv');
      setData(text, Date.now(), 'live');
      if (state.error !== 'format') { store.set(STORE.data, JSON.stringify({ csv: text, at: state.at })); state.error = null; }
    } catch (e) {
      state.error = e.message === 'not-csv' ? 'not-csv' : 'offline';
    }
    state.loading = false;
    render();
  }

  /* ---------- Shared pieces ---------- */
  const tok = (name, size = '') => `<span class="tok ${size}" style="--c:${colour(name)}" aria-hidden="true">${esc(String(name).trim().charAt(0).toUpperCase())}</span>`;
  const ftok = (faction, size = '') => {
    const f = factionInfo(faction);
    return `<span class="ftok ${size}${isLight(f.color) ? ' dark' : ''}" style="--c:${f.color}" title="${esc(f.name)}" aria-hidden="true">${esc(f.mono)}</span>`;
  };
  const formDots = results => `<span class="form" role="img" aria-label="Last ${results.length}: ${results.map(w => (w ? 'win' : 'loss')).join(', ')}">${results.map(w => `<i class="${w ? 'w' : ''}"></i>`).join('')}</span>`;
  const you = n => (n === me() ? ' (you)' : '');
  const resultLabel = r => (r.win ? `<span class="pill win">${esc(WIN_LABEL[r.winType])} win</span>` : r.score != null ? `<span class="score">${esc(r.score)}</span>` : '<span class="pill">–</span>');

  function updatedText() {
    if (state.source === 'demo') return 'Sample games';
    if (!state.at) return '';
    const mins = Math.round((Date.now() - state.at) / 60000);
    if (mins < 1) return 'Updated just now';
    if (mins < 60) return `Updated ${plural(mins, 'minute')} ago`;
    const d = new Date(state.at);
    return `Updated ${pad(d.getHours())}:${pad(d.getMinutes())}, ${d.getDate()} ${MON[d.getMonth()]}`;
  }

  function banner() {
    if (state.source === 'demo') return '<p class="banner">These are sample games. Add your Google Sheet link to <b>config.js</b> to show your own.</p>';
    if (state.error === 'not-csv') return '<p class="banner err">The sheet link isn\'t sending game data. In Google Sheets, use File, Share, Publish to web, choose the Games sheet and CSV, then paste that link into config.js.</p>';
    if (state.error === 'format') return '<p class="banner err">The sheet\'s first row needs at least the headings Game and Player, alongside Started, Finished, Faction, Result, Score, Map and Notes.</p>';
    if (state.error === 'offline' && state.model) return `<p class="banner">Couldn't reach the sheet, so these are the results from ${esc(updatedText().replace('Updated ', '').replace(/^just now$/, 'a moment ago'))}.</p>`;
    return '';
  }

  function emptyState() {
    if (state.error === 'offline') return '<div class="empty"><h2>No games to show yet</h2><p>Connect to the internet and refresh to load the season.</p></div>';
    if (state.live.length) return '<div class="empty"><h2>No results yet</h2><p>They appear once a game has a winner. Games in progress are on the Games tab.</p></div>';
    const other = state.years.find(y => y !== state.year);
    if (state.all.length && other) return `<div class="empty"><h2>No ${esc(yearLabel())} games yet</h2><p>They'll appear here once they're in the sheet.</p><button class="btn ghost" style="width:auto;margin-top:16px" data-act="year" data-y="${other}">See ${other}</button></div>`;
    return `<div class="empty"><h2>No games yet</h2><p>Add your first game to the sheet and it'll appear here.</p></div>`;
  }

  /* ---------- Home ---------- */
  function viewHome() {
    const m = M();
    const head = `<header class="lt"><div><h1>Woodland Ledger</h1><p class="sub">${state.all.length ? yearPicker() + ' ' : ''}<span id="updated">${esc(updatedText())}</span></p></div>
      <div style="display:flex;gap:8px"><button class="iconbtn" data-act="who" aria-label="Choose whose phone this is">${ICON.person}</button>${DEMO ? '' : `<button class="iconbtn${state.loading ? ' spin' : ''}" data-act="refresh" aria-label="Refresh">${ICON.refresh}</button>`}</div></header>`;
    if (!m) return head + banner() + (state.loading ? '' : askWho() + emptyState());
    if (!m.games.length) return head + banner() + askWho() + inProgress() + (state.live.length ? '<div class="empty"><h2>No results yet</h2><p>Standings appear here once a game has a winner.</p></div>' : emptyState());
    return head + banner() + askWho() + leaderLine() + podium() + myCard() + inProgress() + standings() + lastGame() + recentBadges();
  }

  function liveItem(g) {
    const d = dayOf(g);
    return `<a class="gitem" href="${link('game', g.key)}"><span class="gno">${esc(g.id)}<small>Game</small></span>
      <span><span class="win"><span class="pill live">In progress</span></span><div class="sub">${g.rows.map(r => esc(r.player) + (r.player === me() ? ' (you)' : '')).join(', ')}</div><div class="others">${g.rows.map(r => ftok(r.faction, 's')).join('')}</div></span>
      <span class="when">${d ? `Day ${d}` : 'Not started'}${g.map ? `<br>${esc(g.map)}` : ''}</span></a>`;
  }

  function inProgress() {
    const live = state.live;
    if (!live.length) return '';
    const mine = me();
    const sorted = [...live].sort((a, b) => (b.rows.some(r => r.player === mine) - a.rows.some(r => r.player === mine)) || ((a.start ? a.start.t : 0) - (b.start ? b.start.t : 0)));
    return `<section class="sec"><h2>In progress</h2><p class="hint">${plural(live.length, 'game')} still being played.</p><div class="glist">${sorted.map(liveItem).join('')}</div></section>`;
  }

  function askWho() {
    if (me() || store.get(STORE.asked) || !knownPlayers().length) return '';
    return `<section class="card padded" style="margin-bottom:18px"><h2 style="font-size:18px;margin:0 0 4px">Whose phone is this?</h2>
      <p style="margin:0 0 12px;color:var(--ink2);font-size:14px">Pick yourself and the app will lead with your stats. You can still see everyone's.</p>
      <div style="display:flex;flex-wrap:wrap;gap:8px">${knownPlayers().map(n => `<button class="pill" style="padding:6px 12px 6px 6px;display:inline-flex;align-items:center;gap:8px;border:0;font-size:14px" data-act="set-me" data-name="${esc(n)}">${tok(n, 's')}${esc(n)}</button>`).join('')}
      <button class="pill" style="border:0;padding:8px 12px;font-size:14px;background:transparent;color:var(--ink2)" data-act="skip-me">Not now</button></div></section>`;
  }

  function leaderLine() {
    const b = M().ranked;
    if (!b.length) return '<p class="leader">No results yet. All to play for.</p>';
    const top = b.filter(p => p.rank === 1);
    const lead = fmt1(top[0].league);
    const mine = me() && M().players.get(me());
    if (mine && mine.rank) {
      if (top.includes(mine)) return `<p class="leader">${top.length > 1 ? `You're level at the top with ${esc(listAnd(top.filter(p => p !== mine).map(p => p.name)))} on ${lead}.` : `You're top of the table on ${lead}.`}</p>`;
      if (r1(mine.league) === r1(top[0].league)) return `<p class="leader">You're ${ordinal(mine.rank)}, level with ${esc(listAnd(top.map(p => p.name)))} on ${lead} but behind on head to head.</p>`;
      const gap = top[0].league - mine.league;
      return `<p class="leader">You're ${ordinal(mine.rank)}, ${fmt1(gap)} behind ${esc(listAnd(top.map(p => p.name)))}.</p>`;
    }
    const runnerUp = b.find(p => p.rank > 1);
    const onH2h = top.length === 1 && runnerUp && r1(runnerUp.league) === r1(top[0].league);
    return `<p class="leader">${top.length > 1 ? `${esc(listAnd(top.map(p => p.name)))} are level on ${lead}.` : `${esc(top[0].name)} leads on ${lead}${onH2h ? `, ahead of ${esc(runnerUp.name)} on head to head` : ''}.`}</p>`;
  }

  function podium() {
    const b = M().ranked.slice(0, 3);
    const spots = [{ x: 50, y: 34, cls: 'first', size: 'xl' }, { x: 19, y: 64, cls: 'second', size: 'l' }, { x: 81, y: 68, cls: 'third', size: 'l' }];
    // Small outlying clearings, each joined to its nearest podium clearing, like paths on the board.
    const extra = [[4, 36, 1], [96, 40, 2], [34, 97, 1], [66, 99, 2], [24, 10, 0], [78, 8, 0]];
    const line = (a, c, o = 1) => `<line x1="${a.x}" y1="${a.y}" x2="${c.x}" y2="${c.y}" opacity="${o}" vector-effect="non-scaling-stroke"/>`;
    const lines = [[0, 1], [0, 2], [1, 2]].filter(([a, c]) => b[a] && b[c]).map(([a, c]) => line(spots[a], spots[c])).join('')
      + extra.filter(e => b[e[2]]).map(([x, y, i]) => line({ x, y }, spots[i], 0.5)).join('');
    const dots = extra.filter(e => b[e[2]]).map(([x, y]) => `<ellipse cx="${x}" cy="${y}" rx="1.6" ry="2.4"/>`).join('');
    const clearings = b.map((p, i) => `<a class="clearing ${spots[i].cls}" href="${link('player', p.name)}" style="left:${spots[i].x}%;top:${spots[i].y}%" aria-label="${esc(ordinal(p.rank))}: ${esc(p.name)}, ${SCORE_WORD} ${fmt1(p.league)}">
        <span class="ring">${tok(p.name, spots[i].size)}</span><span class="nm">${esc(p.name)}</span><span class="wn">${fmt1(p.league)}</span></a>`).join('');
    return `<div class="podium${state.intro ? ' intro' : ''}"><svg class="paths" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
      <g stroke="rgba(240,242,232,.24)" stroke-width="1.6" stroke-dasharray="2 6" stroke-linecap="round" fill="none">${lines}</g>
      <g fill="rgba(240,242,232,.14)">${dots}</g></svg>${clearings}</div>`;
  }

  function myCard() {
    const n = me();
    const p = n && M().players.get(n);
    if (!p) return '';
    const nextBadge = BADGES.find(b => !p.badges[b.id]);
    return `<section class="sec"><h2>Your season</h2><a class="card padded" style="display:block" href="${link('player', n)}">
      <div style="display:flex;align-items:center;gap:14px">${tok(n, 'l')}<div style="flex:1;min-width:0"><div style="font-family:var(--serif);font-size:19px;font-weight:600;line-height:1.2">${cap(SCORE_WORD)} ${fmt1(p.league)}</div>
      <div style="color:var(--ink2);font-size:14px;margin-top:2px">${cap(rankText(p))}, ${fmt1(p.avgPoints)} points a game, ${plural(p.wins, 'win')}</div><div style="margin-top:6px">${formDots(p.form)} <span style="color:var(--ink3);font-size:12.5px;margin-left:4px">last five</span></div></div></div>
      ${nextBadge ? `<p style="margin:12px 0 0;color:var(--ink2);font-size:14px">Next badge: <b style="color:var(--ink)">${esc(nextBadge.name)}</b>. ${esc(nextBadge.desc)}.</p>` : ''}</a></section>`;
  }

  function standings() {
    const m = M();
    const row = p => `<li><a class="row" href="${link('player', p.name)}">
      <span class="rank">${p.rank || '–'}</span>
      <span class="who">${tok(p.name)}<span><span class="nm">${esc(p.name)}${p.name === me() ? ' <span class="pill" style="font-size:11px;padding:1px 7px">You</span>' : ''}</span><br><span class="meta">${plural(p.played, 'game')}, ${plural(p.wins, 'win')}${GHOST ? `, ${fmt1(p.avgPoints)} a game` : ''}</span> ${formDots(p.form)}</span></span>
      <span class="num"><b>${fmt1(p.league)}</b><span>${GHOST ? 'score' : 'pts a game'}</span></span></a></li>`;
    const rule = `${PTS.map(fmtPts).join(', ')} points for ${PTS.length === 4 ? '1st to 4th' : `1st to ${ordinal(PTS.length)}`} in each game.${GHOST ? ` The score is your average, with everyone starting on ${plural(GHOST, 'game')} of ${fmtPts(BASE)} points.` : ' Ranked by average points a game.'}`;
    const notes = m.tieNotes.length ? `<p class="hint tie-note">${m.tieNotes.map(esc).join(' ')}</p>` : '';
    return `<section class="sec"><h2>Standings</h2><p class="hint">${rule} <a href="#/points" style="color:var(--lantern)">How it works</a></p><div class="card"><ol class="rows">${m.ranked.map(row).join('')}</ol></div>${notes}</section>`;
  }

  // A short page explaining the table, linked from the standings.
  function viewPoints() {
    const sizes = [...new Set([PTS.length, 2, 3, 4, 5, 6])].sort((a, b) => a - b);
    const table = sizes.map(n => `<div class="kv"><span>${n} players</span><span class="val">${Array.from({ length: n }, (_, i) => fmtPts(pointsFor(i + 1, n))).join(', ')}</span></div>`).join('');
    return `<a class="back" href="#/home">${ICON.back}Home</a><header class="lt" style="margin-top:4px"><div><h1>How the table works</h1></div></header>
      <div class="card padded"><p style="margin:0 0 10px">Every finished game gives each player points for where they finished. The table ranks everyone by their average points a game, so playing more games doesn't help or hurt you.</p>
      <p style="margin:0 0 10px">Players who finish level share the points for the places they cover. Two coalition winners in a four-player game each get ${fmtPts((pointsFor(1, 4) + pointsFor(2, 4)) / 2)}, for example.</p>
      <p style="margin:0 0 10px">If players are level on score, as shown to one decimal place, whoever has finished ahead of the other more often in games they've both played goes higher. If that's level too, they share the place.</p>
      <p style="margin:0">Wins, win rate and everything else are still on each player's page.</p></div>
      ${GHOST ? `<section class="sec"><h2>The league score</h2><div class="card padded">
        <p style="margin:0 0 10px">Everyone starts the season as if they'd already played ${plural(GHOST, 'game')} and scored ${fmtPts(BASE)}, an average result, in each. Your real games are added on top:</p>
        <p class="formula">(your points + ${fmtPts(GHOST * BASE)}) ÷ (your games + ${GHOST})</p>
        <p style="margin:0 0 10px">So one lucky win only nudges you up and one bad game only nudges you down, and a guest who wins their only game doesn't jump above someone who's played all season. The made-up games matter less with every real one.</p>
        ${ghostExamples()}</div></section>` : ''}
      <section class="sec"><h2>Points by finishing place</h2><p class="hint">From 1st place down. 1st and last always get the same points, and the places between are spread evenly.</p><div class="card">${table}</div></section>`;
  }

  function gameResults(g) {
    return g.rows.map(r => `<a class="result${r.win ? ' won' : ''}" href="${link('player', r.player)}"><span class="place">${r.place}</span>${tok(r.player)}
      <span><span class="nm" style="font-weight:600">${esc(r.player)}${esc(you(r.player))}</span><span class="fac">${ftok(r.faction, 's')}${esc(r.faction)}${r.points != null ? `<span class="pts">${fmtPts(r.points)} pts</span>` : ''}</span></span>${resultLabel(r)}</a>`).join('');
  }

  function lastGame() {
    const g = M().games[M().games.length - 1];
    return `<section class="sec"><h2>Last game</h2><div class="card"><div class="gamehead"><h3>Game ${esc(g.id)}</h3><span>${esc(fmtDateLong(g.date))}${g.map ? ', ' + esc(g.map) : ''}</span></div>
      ${gameResults(g)}${g.notes.length ? `<p class="notes">${esc(g.notes.join(' '))}</p>` : ''}
      <button class="btn" data-act="share-game" data-id="${esc(g.key)}">${ICON.share}Share result</button></div></section>`;
  }

  function recentBadges() {
    const list = M().recentBadges.slice(0, 4);
    if (!list.length) return '';
    return `<section class="sec"><h2>Latest badges</h2><div class="card">${list.map(x => { const b = BADGES.find(y => y.id === x.id); return `<a class="badge-row" href="${link('player', x.p.name)}"><span class="ic">${ICON[b.id]}</span><span style="flex:1"><b>${esc(x.p.name)}</b>: ${esc(b.name)}<br><span class="meta">${esc(b.desc)}, game ${esc(x.g.id)}</span></span>${tok(x.p.name, 's')}</a>`; }).join('')}</div></section>`;
  }

  function recordRow(def, x, holder) {
    const inner = `<span class="rec-l"><span class="rec-n">${esc(def.name)}</span><b>${x ? esc(def.value(x)) : '–'}</b><span class="rec-d">${x ? esc(recordDetail(def.id, x)) : esc(def.none)}</span></span>${holder ? `<span class="rec-h">${tok(holder, 's')}<span>${esc(holder)}${esc(you(holder))}</span></span>` : ''}`;
    return x && def.id !== 'month' ? `<a class="rec" href="${link('game', x.g.key)}">${inner}</a>` : `<div class="rec">${inner}</div>`;
  }

  /* ---------- Players ---------- */
  function viewPlayer(name) {
    const m = M();
    const head = `<header class="lt"><div><h1>Players</h1>${state.all.length ? `<p class="sub">${yearPicker()}</p>` : ''}</div></header>`;
    if (!m || !m.games.length) return head + banner() + emptyState();
    const chosen = name && m.players.has(name) ? name : (me() && m.players.has(me()) ? me() : m.board[0].name);
    const p = m.players.get(chosen);
    const picker = `<div class="filters" role="tablist" aria-label="Choose a player">${m.board.map(x => `<a class="chip${x.name === chosen ? ' on' : ''}" style="background-image:none;padding:6px 14px 6px 6px;display:inline-flex;align-items:center;gap:8px" href="${link('player', x.name)}" role="tab" aria-selected="${x.name === chosen}">${tok(x.name, 's')}${esc(x.name)}${x.name === me() ? ' (you)' : ''}</a>`).join('')}</div>`;

    const known = FACTIONS.filter(f => p.fPlays.has(f.name)).length;
    const grid = FACTIONS.map(f => { const n = p.fPlays.get(f.name) || 0; const w = p.fWins.get(f.name) || 0;
      return `<div class="fcell${n ? '' : ' off'}${w ? ' won' : ''}" title="${esc(f.name)}: ${plural(n, 'game')}, ${plural(w, 'win')}">${ftok(f.name)}${n ? `<span class="ct">${n}</span>` : ''}<span>${esc(f.short)}</span></div>`; }).join('');

    const rivals = m.board.filter(x => x.name !== chosen).map(x => {
      const h = p.h2h.get(x.name) || { w: 0, l: 0, t: 0 }; const tot = h.w + h.l + h.t;
      return `<div class="h2h">${tok(x.name, 's')}<div><div class="top"><span>vs ${esc(x.name)}${esc(you(x.name))}</span><b>${h.w}–${h.l}${h.t ? ` <span style="font-family:var(--sans);font-size:12px;color:var(--ink3)">(${h.t} level)</span>` : ''}</b></div>
        <div class="bar" role="img" aria-label="${h.w} ahead, ${h.l} behind">${tot ? `<i class="w" style="width:${(100 * h.w) / tot}%"></i><i class="t" style="width:${(100 * h.t) / tot}%"></i><i class="l" style="width:${(100 * h.l) / tot}%"></i>` : ''}</div></div></div>`; }).join('');

    const badges = BADGES.map(b => { const e = p.badges[b.id];
      return `<div class="badge${e ? '' : ' locked'}"><span class="ic">${ICON[b.id]}</span><span><b>${esc(b.name)}</b><span>${e ? `Game ${esc(e.game.id)}, ${esc(fmtDate(e.game.date))}` : esc(b.desc)}</span></span></div>`; }).join('');

    // A folded section: its title and a one-line summary show until it's tapped open.
    const fold = (key, title, tease, body) => `<details class="fold" data-fold="${key}"${state.open.has(key) ? ' open' : ''}><summary><span><h2>${title}</h2><span class="tease">${esc(tease)}</span></span>${ICON.chev}</summary><div class="fold-body">${body}</div></details>`;
    const bestRival = m.board.filter(x => x.name !== chosen).map(x => ({ x, h: p.h2h.get(x.name) || { w: 0, l: 0, t: 0 } })).filter(o => o.h.w + o.h.l + o.h.t).sort((a, b) => (b.h.w - b.h.l) - (a.h.w - a.h.l))[0];
    const rivalTease = bestRival ? `Best record: ${bestRival.h.w}–${bestRival.h.l} against ${bestRival.x.name}` : 'No games together yet';
    const latestBadge = Object.entries(p.badges).sort((a, b) => b[1].game.seq - a[1].game.seq)[0];
    const badgeTease = `${p.badgeCount} of ${BADGES.length} earned${latestBadge ? `. Latest: ${BADGES.find(b => b.id === latestBadge[0]).name}` : ''}`;
    const lastGame = p.games[p.games.length - 1];
    const lastRow = lastGame && lastGame.rows.find(x => x.player === chosen);
    const recentTease = lastRow ? `Last: ${lastRow.win ? 'won' : ordinal(lastRow.place)} as ${factionInfo(lastRow.faction).short}, game ${lastGame.id}` : '';
    const others = m.board.map(x => x.name).filter(n => n !== chosen);
    const compareWith = me() && me() !== chosen && m.players.has(me()) ? me() : others[0];
    const swipeHint = !store.get('woodland-ledger:swiped') && m.board.length > 1 ? '<p class="hint" style="margin:6px 2px 0">Swipe left or right to see the next player.</p>' : '';

    const recent = p.games.slice(-6).reverse().map(g => { const r = g.rows.find(x => x.player === chosen);
      return `<li><a class="row" href="${link('game', g.key)}"><span class="rank">${r.place}</span><span class="who">${ftok(r.faction)}<span><span class="nm">${esc(r.faction)}</span><br><span class="meta">Game ${esc(g.id)}, ${esc(fmtDate(g.date))}${g.map ? ', ' + esc(g.map) : ''}</span></span></span>${resultLabel(r)}</a></li>`; }).join('');

    return head + banner() + picker + swipeHint + `<div id="swipe">
      <div class="phead">${tok(chosen, 'xl')}<div style="flex:1;min-width:0"><h1>${esc(chosen)}</h1><p>${cap(rankText(p))}, ${plural(p.wins, 'win')} from ${plural(p.played, 'game')}</p>
        ${compareWith ? `<a class="pill cmp-btn" href="#/compare/${encodeURIComponent(chosen)}/${encodeURIComponent(compareWith)}">${ICON.compare}Compare</a>` : ''}</div></div>
      <div class="tiles">${GHOST ? `<div class="tile"><b>${fmt1(p.league)}</b><span>League score</span></div>` : ''}<div class="tile"><b>${fmt1(p.avgPoints)}</b><span>Points a game</span></div><div class="tile"><b>${pct(p.wins, p.played)}%</b><span>Win rate</span></div>${GHOST ? '' : `<div class="tile"><b>${fmt1(p.avgScore)}</b><span>Average score</span></div>`}</div>
      <section class="sec"><div class="card">
        <div class="kv"><span>Last five games</span><span class="val">${formDots(p.form)}</span></div>
        <div class="kv"><span>Finishes</span><span class="val types">${finishPills(p)}</span></div>
        <div class="kv"><span>Best run of wins</span><span class="val">${plural(p.bestStreak, 'win')}</span></div>
        ${GHOST ? `<div class="kv"><span>Average score</span><span class="val">${fmt1(p.avgScore)}</span></div>` : ''}
        <div class="kv"><span>Favourite faction</span><span class="val">${p.favourite ? `${ftok(p.favourite.faction, 's')}${esc(p.favourite.faction)}` : '–'}</span></div>
        <div class="kv"><span>Most wins as</span><span class="val">${p.bestFaction ? `${ftok(p.bestFaction.faction, 's')}${esc(p.bestFaction.faction)}` : '–'}</span></div>
        <div class="kv"><span>How they win</span><span class="val types">${WIN_TYPES.map(([k, l]) => `<span class="pill">${l} ${p.winTypes[k]}</span>`).join('')}</span></div>
      </div></section>
      <section class="sec"><h2>Personal records</h2><p class="hint">${state.year === 'all' ? 'Across every season.' : `In ${esc(state.year)}.`} Tap one to see the game.</p><div class="card">${RECORDS.map(def => recordRow(def, p.rec[def.id])).join('')}</div></section>
      ${fold('factions', 'Factions', `${known} of 13 played`, `<p class="hint" style="margin:0 2px 10px">A gold ring means they've won with it.</p><div class="card"><div class="fgrid">${grid}</div></div>`)}
      ${rivals ? fold('h2h', 'Head to head', rivalTease, `<p class="hint" style="margin:0 2px 10px">Who finished higher in games they both played.</p><div class="card">${rivals}</div>`) : ''}
      ${fold('badges', 'Badges', badgeTease, `<div class="badges">${badges}</div>`)}
      ${fold('recent', 'Recent games', recentTease, `<div class="card"><ul class="rows">${recent}</ul></div>`)}
      </div>`;
  }

  // Worked examples of the league score, for the explainer page.
  function ghostExamples() {
    const ex = [[1, [PTS[0]], 'Won their only game'], [1, [PTS[PTS.length - 1]], 'Came last in their only game'], [3, [PTS[0], PTS[0], PTS[0]], 'Won all 3 games'], [10, null, '10 games averaging 30'], [30, null, '30 games averaging 30']];
    return `<div class="ghost-ex">${ex.map(([n, list, label]) => {
      const pts = list ? list.reduce((a, b) => a + b, 0) : n * 30;
      const score = (pts + GHOST * BASE) / (n + GHOST);
      return `<div class="kv"><span>${esc(label)}<br><small>(${fmtPts(pts)} + ${fmtPts(GHOST * BASE)}) ÷ ${n + GHOST}</small></span><span class="val">${fmt1(score)}</span></div>`;
    }).join('')}</div>`;
  }

  // How often a player finished 1st, 2nd and so on.
  function finishPills(p) {
    const places = [...p.finishes.keys()].sort((a, b) => a - b);
    return places.length ? places.map(k => `<span class="pill">${ordinal(k)} ${p.finishes.get(k)}</span>`).join('') : '–';
  }

  /* ---------- Compare ---------- */
  function viewCompare(a, b) {
    const m = M();
    const back = `<a class="back" href="${link('player', a || '')}">${ICON.back}Players</a>`;
    const head = back + `<header class="lt" style="margin-top:4px"><div><h1>Compare</h1>${state.all.length ? `<p class="sub">${yearPicker()}</p>` : ''}</div></header>`;
    if (!m || m.board.length < 2) return head + banner() + '<div class="empty"><h2>Not enough players yet</h2><p>Comparing needs two people with games this season.</p></div>';
    const names = m.board.map(p => p.name);
    if (!names.includes(a)) a = me() && names.includes(me()) ? me() : names[0];
    if (!names.includes(b) || b === a) b = names.find(n => n !== a);
    const A = m.players.get(a), B = m.players.get(b);
    const pickerFor = (side, cur, other) => `<select class="chip" data-cmp="${side}" aria-label="${side === 'a' ? 'First' : 'Second'} player">${names.filter(n => n !== other).map(n => `<option value="${esc(n)}"${n === cur ? ' selected' : ''}>${esc(n)}${esc(you(n))}</option>`).join('')}</select>`;

    // Each row: label, how to show it, and which way is better (1 higher, -1 lower, 0 neither).
    const recV = (p, id) => (p.rec[id] ? p.rec[id].v : null);
    const rows = [
      ...(GHOST ? [['League score', p => p.league, 1, fmt1]] : []),
      ['Points a game', p => p.avgPoints, 1, fmt1],
      ['Wins', p => p.wins, 1],
      ['Games', p => p.played, 0],
      ['Win rate', p => (p.played ? p.wins / p.played : null), 1, v => `${Math.round(v * 100)}%`],
      ['Average score', p => p.avgScore, 1, fmt1],
      ['Best run of wins', p => p.bestStreak, 1],
      ['Badges', p => p.badgeCount, 1],
      ['Factions tried', p => FACTIONS.filter(f => p.fPlays.has(f.name)).length, 1],
      ['Biggest win', p => recV(p, 'margin'), 1, v => `+${v}`],
      ['Quickest win', p => recV(p, 'quick'), -1, v => (v === 0 ? 'Same day' : plural(v, 'day'))],
      ['Best month', p => recV(p, 'month'), 1, v => plural(v, 'win')],
      ['Closest call', p => recV(p, 'close'), 1],
    ];
    const cell = (v, show, cls) => `<b class="${cls}">${v == null ? '–' : esc(show ? show(v) : v)}</b>`;
    const statRows = rows.map(([label, get, dir, show]) => {
      const va = get(A), vb = get(B);
      const aBest = dir && va != null && (vb == null || (dir > 0 ? va > vb : va < vb));
      const bBest = dir && vb != null && (va == null || (dir > 0 ? vb > va : vb < va));
      return `<div class="cmp-row">${cell(va, show, aBest ? 'best' : '')}<span>${label}</span>${cell(vb, show, bBest ? 'best' : '')}</div>`;
    }).join('');
    const textRow = (label, fa, fb) => `<div class="cmp-row"><b class="txt">${fa ? `${ftok(fa, 's')} ${esc(factionInfo(fa).short)}` : '–'}</b><span>${label}</span><b class="txt">${fb ? `${esc(factionInfo(fb).short)} ${ftok(fb, 's')}` : '–'}</b></div>`;

    // Games they both played, and who finished higher
    const together = m.games.filter(g => g.rows.some(r => r.player === a) && g.rows.some(r => r.player === b));
    const h = A.h2h.get(b) || { w: 0, l: 0, t: 0 };
    const tot = h.w + h.l + h.t;
    const meetings = together.slice(-8).reverse().map(g => {
      const ra = g.rows.find(r => r.player === a), rb = g.rows.find(r => r.player === b);
      const res = beats(ra, rb);
      const side = (r, won) => `<span class="cmp-meet ${won ? 'won' : ''}">${ftok(r.faction, 's')}${r.win ? 'Won' : ordinal(r.place)}</span>`;
      return `<a class="cmp-row" href="${link('game', g.key)}">${side(ra, res === 'w')}<span>Game ${esc(g.id)}<br><small>${esc(fmtDate(g.date))}</small></span>${side(rb, res === 'l')}</a>`;
    }).join('');

    return head + banner() + `
      <div class="cmp-head">
        <div class="cmp-side">${tok(a, 'l')}${pickerFor('a', a, b)}</div>
        <span class="cmp-vs">vs</span>
        <div class="cmp-side">${tok(b, 'l')}${pickerFor('b', b, a)}</div>
      </div>
      <section class="sec"><h2>Against each other</h2><div class="card padded">
        <div class="cmp-score"><b style="color:${colour(a)}">${h.w}</b><span>${tot ? `${plural(together.length, 'game')} together${h.t ? `, ${h.t} level` : ''}` : 'No games together yet'}</span><b style="color:${colour(b)}">${h.l}</b></div>
        ${tot ? `<div class="bar" style="height:10px;margin-top:10px" role="img" aria-label="${esc(a)} ahead ${h.w} times, ${esc(b)} ahead ${h.l} times"><i style="width:${(100 * h.w) / tot}%;background:${colour(a)}"></i><i class="t" style="width:${(100 * h.t) / tot}%"></i><i style="width:${(100 * h.l) / tot}%;background:${colour(b)}"></i></div>` : ''}
      </div></section>
      <section class="sec"><h2>Side by side</h2><p class="hint">The better figure of each pair is in gold.</p><div class="card">${statRows}${textRow('Favourite faction', A.favourite && A.favourite.faction, B.favourite && B.favourite.faction)}${textRow('Most wins as', A.bestFaction && A.bestFaction.faction, B.bestFaction && B.bestFaction.faction)}</div></section>
      ${meetings ? `<section class="sec"><h2>Recent meetings</h2><p class="hint">Who finished higher, most recent first.</p><div class="card">${meetings}</div></section>` : ''}`;
  }

  /* ---------- Games ---------- */
  function viewGames() {
    const m = M();
    const head = `<header class="lt"><div><h1>Games</h1><p class="sub">${state.all.length ? yearPicker() + ' ' : ''}${m ? plural(m.games.length, 'game') + ' finished' + (state.live.length ? `, ${state.live.length} in progress` : '') : ''}</p></div></header>`;
    if (!m || (!m.games.length && !state.live.length)) return head + banner() + emptyState();
    const f = state.filters;
    const opt = (v, label, cur) => `<option value="${esc(v)}"${v === cur ? ' selected' : ''}>${esc(label)}</option>`;
    const everyGame = [...state.live, ...m.games];
    const players = [...m.board.map(p => p.name), ...new Set(state.live.flatMap(g => g.rows.map(r => r.player)).filter(n => !m.players.has(n)))];
    const facs = [...new Set(everyGame.flatMap(g => g.rows.map(r => r.faction)))].sort();
    const maps = [...new Set(everyGame.map(g => g.map).filter(Boolean))].sort((a, b) => MAPS.indexOf(a) - MAPS.indexOf(b));
    const filters = `<div class="filters">
      <select class="chip${f.player ? ' on' : ''}" data-filter="player" aria-label="Filter by player">${opt('', 'All players', f.player)}${players.map(n => opt(n, n + you(n), f.player)).join('')}</select>
      <select class="chip${f.faction ? ' on' : ''}" data-filter="faction" aria-label="Filter by faction">${opt('', 'All factions', f.faction)}${facs.map(n => opt(n, n, f.faction)).join('')}</select>
      <select class="chip${f.map ? ' on' : ''}" data-filter="map" aria-label="Filter by map">${opt('', 'All maps', f.map)}${maps.map(n => opt(n, n, f.map)).join('')}</select></div>`;
    const keep = g => (!f.player || g.rows.some(r => r.player === f.player)) && (!f.faction || g.rows.some(r => r.faction === f.faction && (!f.player || r.player === f.player))) && (!f.map || g.map === f.map);
    const list = m.games.filter(keep).reverse();
    const live = state.live.filter(keep);
    const mine = me();
    const items = list.map(g => {
      const w = g.winners;
      const winLine = w.length ? `${w.map(r => tok(r.player, 's')).join('')}<span>${esc(listAnd(w.map(r => r.player)))}</span>` : '<span style="color:var(--ink2)">No winner logged</span>';
      const sub = w.length ? `${esc(listAnd(w.map(r => factionInfo(r.faction).short)))}, ${esc(WIN_LABEL[g.winType].toLowerCase())} win` : '';
      const myRow = mine && g.rows.find(r => r.player === mine);
      const myLine = myRow && !myRow.win ? `<div class="sub">You: ${ordinal(myRow.place)} as ${esc(factionInfo(myRow.faction).short)}</div>` : '';
      return `<a class="gitem" href="${link('game', g.key)}"><span class="gno">${esc(g.id)}<small>Game</small></span>
        <span><span class="win">${winLine}</span><div class="sub">${sub}</div>${myLine}<div class="others">${g.rows.map(r => ftok(r.faction, 's')).join('')}</div></span>
        <span class="when">${esc(fmtDate(g.date))}${g.days ? `<br>${esc(took(g))}` : ''}${g.map ? `<br>${esc(g.map)}` : ''}</span></a>`;
    }).join('');
    const liveHtml = live.length ? `<h2 class="glabel">In progress</h2><div class="glist">${live.map(liveItem).join('')}</div>${items ? '<h2 class="glabel">Finished</h2>' : ''}` : '';
    return head + banner() + filters + liveHtml + (items ? `<div class="glist">${items}</div>` : live.length ? '' : '<div class="empty"><h2>No games match</h2><p>Try a different player, faction or map.</p></div>');
  }

  function viewGame(id) {
    const g = state.all.find(x => x.key === id);
    const back = `<a class="back" href="#/games">${ICON.back}Games</a>`;
    if (!g) return back + '<div class="empty"><h2>Game not found</h2><p>It may have been renumbered in the sheet.</p></div>';
    if (g.live) {
      const d = dayOf(g);
      return back + `<header class="lt" style="margin-top:4px"><div><h1>Game ${esc(g.id)}</h1><p class="sub">${g.start ? `Started ${esc(fmtDateLong(g.start))}, now on day ${d}` : 'In progress'}${g.map ? `. Playing on ${esc(g.map)}` : ''}</p></div></header>
      <div class="card">${g.rows.map(r => `<a class="result" style="grid-template-columns:auto 1fr" href="${link('player', r.player)}">${tok(r.player)}<span><span class="nm" style="font-weight:600">${esc(r.player)}${esc(you(r.player))}</span><span class="fac">${ftok(r.faction, 's')}${esc(r.faction)}</span></span></a>`).join('')}${g.notes.length ? `<p class="notes">${esc(g.notes.join(' '))}</p>` : ''}</div>
      <p class="hint" style="margin:12px 2px">Results appear once the winner and finish date are in the sheet.</p>`;
    }
    const when = g.start && g.end && g.days > 0
      ? `Started ${fmtDateLong(g.start)}, finished ${fmtDateLong(g.end)}${g.start.y !== g.end.y ? ' ' + g.end.y : ''}. Took ${plural(g.days, 'day')}`
      : fmtDateLong(g.date);
    return back + `<header class="lt" style="margin-top:4px"><div><h1>Game ${esc(g.id)}</h1><p class="sub">${esc(when)}${g.map ? `${g.days > 0 ? '. Played' : ''} on ${esc(g.map)}` : ''}</p></div></header>
      <div class="card">${gameResults(g)}${g.notes.length ? `<p class="notes">${esc(g.notes.join(' '))}</p>` : ''}</div>
      <button class="btn" data-act="share-game" data-id="${esc(g.key)}">${ICON.share}Share result</button>`;
  }

  /* ---------- Stats ---------- */
  function winsChart() {
    const m = M(), n = m.games.length, mine = me() && M().players.has(me()) ? me() : null;
    const W = 340, H = 210, l = 26, r = 10, t = 10, b = 24;
    const maxY = Math.max(1, ...[...m.series.values()].map(a => a[a.length - 1]));
    const step = maxY <= 5 ? 1 : maxY <= 12 ? 2 : maxY <= 30 ? 5 : 10;
    const top = Math.ceil(maxY / step) * step;
    const x = i => l + (i * (W - l - r)) / Math.max(1, n);
    const y = v => t + (H - t - b) * (1 - v / top);
    let grid = '';
    for (let v = 0; v <= top; v += step) grid += `<line x1="${l}" x2="${W - r}" y1="${y(v)}" y2="${y(v)}" stroke="rgba(240,242,232,${v ? 0.08 : 0.25})"/><text x="${l - 7}" y="${y(v) + 3.5}" text-anchor="end">${v}</text>`;
    let lastX = -99; const ticks = [];
    const byYear = new Set(m.games.map(g => g.year).filter(Boolean)).size > 1;
    let prevTick = null;
    m.games.forEach((g, i) => {
      if (!g.date) return;
      const label = byYear ? String(g.date.y) : MON[g.date.m - 1];
      if (label === prevTick) return;
      prevTick = label;
      const xi = x(i + 1);
      if (xi - lastX > 26) { ticks.push(`<text x="${xi}" y="${H - 6}" text-anchor="middle">${label}</text>`); lastX = xi; }
    });
    const order = [...m.series.keys()].sort((a, c) => (a === mine) - (c === mine));
    const lines = order.map(name => { const a = m.series.get(name); const dim = mine && name !== mine;
      return `<polyline fill="none" stroke="${colour(name)}" stroke-width="${dim ? 1.6 : 2.6}" stroke-opacity="${dim ? 0.55 : 1}" stroke-linejoin="round" points="${a.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ')}"/><circle cx="${x(n)}" cy="${y(a[n])}" r="${dim ? 3 : 4}" fill="${colour(name)}"/>`; }).join('');
    const legend = m.board.map(p => `<span><i style="background:${colour(p.name)}"></i>${esc(p.name)}${esc(you(p.name))} ${p.wins}</span>`).join('');
    return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Running total of wins across ${plural(n, 'game')}">${grid}${ticks.join('')}${lines}</svg><div class="legend">${legend}</div>`;
  }

  function viewStats() {
    const m = M();
    const head = `<header class="lt"><div><h1>Stats</h1><p class="sub">${state.all.length ? yearPicker() + ' ' : ''}Everything across ${state.year === 'all' ? 'every season' : 'the season'}</p></div></header>`;
    if (!m || !m.games.length) return head + banner() + emptyState();
    const fSort = sortChoice('factions');
    const byRate = dir => (a, b) => dir * (a.wins / a.plays - b.wins / b.plays) || (b.plays - a.plays) || a.info.name.localeCompare(b.info.name);
    const fOrder = { played: (a, b) => (b.plays - a.plays) || (b.wins / b.plays - a.wins / a.plays) || a.info.name.localeCompare(b.info.name), 'rate-desc': byRate(-1), 'rate-asc': byRate(1), type: byRate(-1) }[fSort];
    const played = m.factions.filter(f => f.plays).sort(fOrder);
    const unplayed = m.factions.filter(f => !f.plays);
    const frow = f => `<div class="frow">${ftok(f.info.name)}<div><div class="nm">${esc(f.info.name)}</div><div class="meta">${plural(f.plays, 'game')}, average ${fmt1(f.avg)}${f.topBy ? `, mostly ${esc(f.topBy[0])}` : ''}</div>
      <div class="bar mini"><i class="w" style="width:${pct(f.wins, f.plays)}%"></i></div></div><div class="pct">${pct(f.wins, f.plays)}%<span>${plural(f.wins, 'win')}</span></div></div>`;
    // By type: militant factions, then insurgent, each with the group's overall win rate.
    const frows = fSort !== 'type' ? played.map(frow).join('') : FACTION_TYPES.map(([type, label]) => {
      const group = played.filter(f => f.info.type === type);
      if (!group.length) return '';
      const plays = group.reduce((a, f) => a + f.plays, 0), wins = group.reduce((a, f) => a + f.wins, 0);
      return `<div class="fgroup"><b>${label}</b><span>${pct(wins, plays)}% won across ${plural(plays, 'pick')}</span></div>${group.map(frow).join('')}`;
    }).join('');
    const fHint = { played: 'Win rate, most played first.', 'rate-desc': 'Highest win rate first.', 'rate-asc': 'Lowest win rate first.', type: 'Militant factions, then insurgent, each by win rate.' }[fSort];
    const mSort = sortChoice('maps');
    const maps = [...m.maps].sort({ played: (a, b) => (b.games - a.games) || a.name.localeCompare(b.name), least: (a, b) => (a.games - b.games) || a.name.localeCompare(b.name), name: (a, b) => a.name.localeCompare(b.name) }[mSort]);
    const mrows = maps.map(s => `<div class="mrow"><div class="top"><h3>${esc(s.name)}</h3><span style="color:var(--ink2);font-size:14px">${s.games ? plural(s.games, 'game') : 'Not played yet'}</span></div>
      ${s.games ? `<div class="meta">Most wins: ${s.topPlayer ? `${esc(s.topPlayer[0])} (${s.topPlayer[1]})` : '–'}. Best faction: ${s.topFaction ? `${esc(s.topFaction[0])} (${s.topFaction[1]})` : '–'}.</div>` : ''}</div>`).join('');
    const tt = m.winTypeTotals, total = tt.points + tt.dominance + tt.coalition;
    const split = total ? `<div class="split" role="img" aria-label="Points ${tt.points}, dominance ${tt.dominance}, coalition ${tt.coalition}">
      ${tt.points ? `<i style="flex:${tt.points};background:var(--lantern)">${tt.points}</i>` : ''}${tt.dominance ? `<i style="flex:${tt.dominance};background:var(--moss)">${tt.dominance}</i>` : ''}${tt.coalition ? `<i style="flex:${tt.coalition};background:#9FC9D8">${tt.coalition}</i>` : ''}</div>
      <div class="legend"><span><i style="background:var(--lantern)"></i>Points</span><span><i style="background:var(--moss)"></i>Dominance</span><span><i style="background:#9FC9D8"></i>Coalition</span></div>` : '<p class="hint">No wins logged yet.</p>';
    return head + banner() + `
      <section class="sec" style="margin-top:0"><h2>${state.year === 'all' ? 'Wins over time' : 'Wins through the season'}</h2><p class="hint">Running total after each game${me() ? '. Your line is the bold one.' : '.'}</p><div class="card padded" style="padding-bottom:4px">${winsChart()}</div></section>
      <section class="sec">${sortHead('factions', 'Factions')}<p class="hint">${fHint}</p><div class="card">${frows}${unplayed.length ? `<div class="unplayed">Not played yet: ${esc(listAnd(unplayed.map(f => f.info.name)))}</div>` : ''}</div></section>
      <section class="sec">${sortHead('maps', 'Maps')}<div class="card">${mrows}</div></section>
      <section class="sec"><h2>Records</h2><p class="hint">Who holds each one${state.year === 'all' ? ' across every season' : ''}. A tie stays with whoever set it first.</p><div class="card">${m.records.map(({ def, best }) => recordRow(def, best && best.x, best && best.p.name)).join('')}</div></section>
      <section class="sec"><h2>How games were won</h2><div class="card padded">${split}</div></section>${gameLength()}`;
  }

  function gameLength() {
    const timed = M().games.filter(g => g.days != null);
    if (!timed.length) return '';
    const avg = timed.reduce((a, g) => a + g.days, 0) / timed.length;
    const quick = [...timed].sort((a, b) => a.days - b.days)[0];
    const long = [...timed].sort((a, b) => b.days - a.days)[0];
    const kv = (label, g) => `<a class="kv" href="${link('game', g.key)}"><span>${label}</span><span class="val">Game ${esc(g.id)}, ${esc(took(g))}</span></a>`;
    return `<section class="sec"><h2>Game length</h2><p class="hint">From start to finish date, across ${plural(timed.length, 'game')}.</p><div class="card">
      <div class="kv"><span>Average</span><span class="val">${fmt1(avg)} days</span></div>${kv('Quickest', quick)}${kv('Longest', long)}</div></section>`;
  }

  // How the Factions and Maps lists on Stats are ordered. Each phone remembers its choice.
  const SORTS = {
    factions: [['played', 'Most played'], ['rate-desc', 'Win rate, high to low'], ['rate-asc', 'Win rate, low to high'], ['type', 'By type']],
    maps: [['played', 'Most played'], ['least', 'Least played'], ['name', 'A to Z']],
  };
  const sortKey = list => `woodland-ledger:sort-${list}`;
  function sortChoice(list) {
    const v = store.get(sortKey(list));
    return SORTS[list].some(([k]) => k === v) ? v : SORTS[list][0][0];
  }
  function sortHead(list, title) {
    const cur = sortChoice(list);
    return `<div class="sechead"><h2>${title}</h2><select class="chip sort" data-sort="${list}" aria-label="Sort ${title.toLowerCase()}">${SORTS[list].map(([k, label]) => `<option value="${k}"${k === cur ? ' selected' : ''}>${label}</option>`).join('')}</select></div>`;
  }

  /* ---------- Recap ---------- */
  function recapSlides() {
    const m = M(), g = m.games, n = g.length, mine = me() && M().players.has(me()) ? me() : null;
    if (!n) return [];
    const now = new Date();
    const yr = state.year;
    const done = yr !== 'all' && (now.getFullYear() > yr || (now.getFullYear() === yr && now.getMonth() === 11));
    const title = yr === 'all' ? 'All time' : `${yr} ${done ? 'in review' : 'so far'}`;
    const slides = [];
    const fUsed = m.factions.filter(f => f.plays).length, mUsed = m.maps.filter(x => x.games).length;
    slides.push({ title, big: String(n), label: n === 1 ? 'game of Root' : 'games of Root', lines: [`Played across ${plural(m.months.size, 'month')}`, `${fUsed} of 13 factions picked`, `${mUsed} of ${MAPS.length} maps used`] });

    const playerSlide = p => ({ title: p.name === mine ? 'Your year' : `${p.name}'s year`, player: p.name, accent: colour(p.name), big: String(p.wins), label: `${p.wins === 1 ? 'win' : 'wins'} from ${plural(p.played, 'game')}`,
      lines: [p.rank ? `${ordinal(p.rank)} in the standings, ${SCORE_WORD} ${fmt1(p.league)}` : 'Not ranked yet', `${pct(p.wins, p.played)}% of games won`, p.favourite ? `Favourite faction: ${p.favourite.faction}` : 'No favourite faction yet', `Best run: ${plural(p.bestStreak, 'win')} in a row`, `${p.badgeCount} of ${BADGES.length} badges`] });
    if (mine) slides.push(playerSlide(m.players.get(mine)));

    const leaders = m.ranked.filter(p => p.rank === 1);
    const champ = leaders[0];
    if (champ) slides.push(leaders.length > 1
      ? { title: 'Top of the table', big: listAnd(leaders.map(p => p.name)), word: true, label: `level on a ${SCORE_WORD} of ${fmt1(champ.league)}`, lines: leaders.map(p => `${p.name}: ${plural(p.wins, 'win')} from ${plural(p.played, 'game')}`) }
      : { title: 'Top of the table', big: champ.name, word: true, player: champ.name, accent: colour(champ.name), label: `${cap(SCORE_WORD)} ${fmt1(champ.league)}`, lines: [`${fmt1(champ.avgPoints)} points a game`, `${plural(champ.wins, 'win')} from ${plural(champ.played, 'game')}`, champ.bestFaction ? `Won most as ${champ.bestFaction.faction}` : ''] });
    const mostWins = Math.max(0, ...m.board.map(p => p.wins));
    const winners = m.board.filter(p => p.wins === mostWins);
    if (mostWins && !(winners.length === 1 && winners[0] === champ)) slides.push(winners.length > 1
      ? { title: 'Most wins', big: listAnd(winners.map(p => p.name)), word: true, label: `level on ${plural(mostWins, 'win')}`, lines: winners.map(p => `${p.name}: ${pct(p.wins, p.played)}% of ${plural(p.played, 'game')} won`) }
      : { title: 'Most wins', big: winners[0].name, word: true, player: winners[0].name, accent: colour(winners[0].name), label: `${plural(mostWins, 'win')} from ${plural(winners[0].played, 'game')}`, lines: [`${pct(winners[0].wins, winners[0].played)}% win rate`] });
    const rated = m.board.filter(p => p.played >= 5).sort((a, b) => b.winRate - a.winRate)[0];
    if (rated && rated !== champ && rated.wins) slides.push({ title: 'Best win rate', big: `${pct(rated.wins, rated.played)}%`, player: rated.name, accent: colour(rated.name), label: rated.name, lines: [`${plural(rated.wins, 'win')} from ${plural(rated.played, 'game')}`] });

    const fav = [...m.factions].sort((a, b) => b.plays - a.plays)[0];
    const bestF = m.factions.filter(f => f.plays >= 3).sort((a, b) => (b.rate - a.rate) || (b.plays - a.plays))[0];
    if (fav && fav.plays) slides.push({ title: 'Most picked faction', big: fav.info.short, word: true, faction: fav.info.name, accent: fav.info.color, label: `picked ${plural(fav.plays, 'time')}`, lines: [bestF ? `Best win rate: ${bestF.info.name}, ${pct(bestF.wins, bestF.plays)}%` : '', fav.topBy ? `Played most by ${fav.topBy[0]}` : ''] });

    if (m.top) slides.push({ title: 'Highest score', big: String(m.top.r.score), player: m.top.r.player, accent: colour(m.top.r.player), label: `${m.top.r.player} as ${m.top.r.faction}`, lines: [`Game ${m.top.g.id}, ${fmtDate(m.top.g.date)}${m.top.g.map ? ', ' + m.top.g.map : ''}`] });

    const tt = m.winTypeTotals;
    if (tt.points + tt.dominance + tt.coalition) slides.push({ title: 'How games were won', big: String(tt.dominance), label: tt.dominance === 1 ? 'dominance win' : 'dominance wins', accent: '#A7C97A', lines: [`${plural(tt.points, 'game')} won on points`, `${plural(tt.coalition, 'coalition win')}`] });

    const timed = m.games.filter(x => x.days != null);
    if (timed.some(x => x.days > 0)) {
      const long = [...timed].sort((a, b) => b.days - a.days)[0];
      const avg = timed.reduce((a, x) => a + x.days, 0) / timed.length;
      slides.push({ title: 'Longest game', big: String(long.days), label: `days for game ${long.id}`, accent: '#9FC9D8', lines: [`${fmtDate(long.start)} to ${fmtDate(long.end)}`, long.winners.length ? `Won by ${listAnd(long.winners.map(r => r.player))}` : '', `Average game: ${fmt1(avg)} days`] });
    }

    const busy = [...m.months.entries()].sort((a, b) => b[1] - a[1])[0];
    if (busy) { const [by, bm] = busy[0].split('-').map(Number); slides.push({ title: 'Busiest month', big: MONTHS[bm - 1], word: true, label: `${plural(busy[1], 'game')}${state.year === 'all' ? ` in ${by}` : ''}`, lines: [] }); }

    m.board.filter(p => p.name !== mine).forEach(p => slides.push(playerSlide(p)));
    slides.forEach(s => { s.lines = (s.lines || []).filter(Boolean); });
    return slides;
  }

  function viewRecap() {
    const m = M();
    const head = `<header class="lt"><div><h1>Recap</h1><p class="sub">${state.all.length ? yearPicker() + ' ' : ''}Swipe through ${state.year === 'all' ? 'every season' : 'the season'}</p></div></header>`;
    if (!m || !m.games.length) return head + banner() + emptyState();
    const slides = recapSlides();
    state.slides = slides;
    const html = slides.map((s, i) => `<article class="slide${PAPER ? ' paper' : ''}" style="--accent:${s.accent || 'var(--lantern)'}" aria-label="${esc(s.title)}">
      <h3>${esc(s.title)}</h3>${s.player ? tok(s.player, 'l') : s.faction ? `<span style="margin-top:18px">${ftok(s.faction, 'l')}</span>` : ''}
      <div class="big${s.word ? ' word' : ''}">${esc(s.big)}</div><p class="lab">${esc(s.label)}</p>
      ${s.lines.length ? `<ul>${s.lines.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
      <button class="btn ghost" data-act="share-slide" data-i="${i}">${ICON.share}Share</button></article>`).join('');
    return head + banner() + `<div class="deck" id="deck">${html}</div><div class="dots" id="dots" aria-hidden="true">${slides.map((_, i) => `<i class="${i ? '' : 'on'}"></i>`).join('')}</div>`;
  }

  /* ---------- Share images ---------- */
  const C_SERIF = 'ui-serif, "New York", "Iowan Old Style", Georgia, serif';
  const C_SANS = '-apple-system, BlinkMacSystemFont, "SF Pro Text", system-ui, "Segoe UI", Roboto, sans-serif';
  function fitFont(ctx, text, weight, size, family, maxW) {
    let s = size; ctx.font = `${weight} ${s}px ${family}`;
    while (ctx.measureText(text).width > maxW && s > 20) { s -= 4; ctx.font = `${weight} ${s}px ${family}`; }
    return s;
  }
  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }
  // Two looks for share pictures: the app's forest night, or paper and ink.
  const LOOKS = {
    forest: { bg: ['#2B4C34', '#1A2F23', '#0F1B14'], ink: '#F0F2E8', ink2: 'rgba(240,242,232,.66)', ink3: 'rgba(240,242,232,.5)', line: 'rgba(240,242,232,.14)',
      motif: 'rgba(240,242,232,.10)', clearing: 'rgba(240,242,232,.07)', hi: 'rgba(242,184,75,.16)', hiInk: '#F2B84B', discInk: '#18261C', discRing: null, glow: 0x55 },
    paper: { bg: ['#F3EAD3', '#EADDBF', '#DECDA8'], ink: '#2B2419', ink2: 'rgba(43,36,25,.68)', ink3: 'rgba(43,36,25,.5)', line: 'rgba(43,36,25,.24)',
      motif: 'rgba(43,36,25,.13)', clearing: 'rgba(43,36,25,.06)', hi: 'rgba(176,122,34,.15)', hiInk: '#7E5110', discInk: '#22190E', discRing: 'rgba(43,36,25,.55)', glow: 0x2a },
  };
  // Darkens a colour towards the ink, so faction and player colours read on paper.
  const inkMix = (hex, amount) => {
    const h = hex.replace('#', ''); const n = h.length === 3 ? h.split('').map(c => c + c).join('') : h.slice(0, 6);
    const [r, g, b] = [0, 2, 4].map(i => parseInt(n.slice(i, i + 2), 16));
    const t = [43, 36, 25];
    return '#' + [r, g, b].map((v, i) => Math.round(v * (1 - amount) + t[i] * amount).toString(16).padStart(2, '0')).join('');
  };
  function paperGrain(x, W, H) {
    // Speckle and fibres, drawn once onto a tile and repeated.
    const tile = document.createElement('canvas'); tile.width = tile.height = 256;
    const t = tile.getContext('2d');
    let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 2600; i++) { t.fillStyle = `rgba(70,52,28,${0.03 + rnd() * 0.07})`; t.fillRect(rnd() * 256, rnd() * 256, 1 + rnd() * 1.6, 1 + rnd() * 1.6); }
    t.lineWidth = 0.8;
    for (let i = 0; i < 70; i++) { const a = rnd() * Math.PI, l = 6 + rnd() * 16, px = rnd() * 256, py = rnd() * 256; t.strokeStyle = `rgba(90,68,38,${0.05 + rnd() * 0.07})`; t.beginPath(); t.moveTo(px, py); t.lineTo(px + Math.cos(a) * l, py + Math.sin(a) * l); t.stroke(); }
    x.fillStyle = x.createPattern(tile, 'repeat'); x.fillRect(0, 0, W, H);
    const edge = x.createRadialGradient(W / 2, H / 2, H * 0.35, W / 2, H / 2, H * 0.78);
    edge.addColorStop(0, 'rgba(120,88,40,0)'); edge.addColorStop(1, 'rgba(120,88,40,.22)');
    x.fillStyle = edge; x.fillRect(0, 0, W, H);
  }

  function paintCard(spec) {
    const L = PAPER ? LOOKS.paper : LOOKS.forest;
    const W = 1080, H = 1350, c = document.createElement('canvas');
    c.width = W; c.height = H;
    const x = c.getContext('2d');
    const bg = x.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, L.bg[0]); bg.addColorStop(0.5, L.bg[1]); bg.addColorStop(1, L.bg[2]);
    x.fillStyle = bg; x.fillRect(0, 0, W, H);
    const accent = spec.accent || '#F2B84B';
    const glow = x.createRadialGradient(W * 0.85, 0, 0, W * 0.85, 0, 900);
    glow.addColorStop(0, accent + L.glow.toString(16)); glow.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = glow; x.fillRect(0, 0, W, H);
    if (PAPER) {
      paperGrain(x, W, H);
      x.strokeStyle = L.line; x.lineWidth = 2; x.strokeRect(44, 44, W - 88, H - 88);
      x.lineWidth = 1; x.strokeRect(54, 54, W - 108, H - 108);
    }
    // Faint clearings and paths
    const pts = [[880, 1060], [1000, 1220], [760, 1250], [960, 900]];
    x.strokeStyle = L.motif; x.lineWidth = 4; x.setLineDash([10, 18]);
    x.beginPath(); x.moveTo(pts[0][0], pts[0][1]); pts.slice(1).forEach(p => x.lineTo(p[0], p[1])); x.stroke(); x.setLineDash([]);
    pts.forEach(([px, py], i) => { x.beginPath(); x.arc(px, py, i ? 22 : 36, 0, Math.PI * 2); x.fillStyle = L.clearing; x.fill(); if (PAPER) { x.strokeStyle = L.motif; x.lineWidth = 2; x.stroke(); } });

    x.textBaseline = 'alphabetic'; x.textAlign = 'left';
    x.fillStyle = L.ink3; x.font = `${PAPER ? 'italic 500' : '600'} 34px ${PAPER ? C_SERIF : C_SANS}`; x.fillText('Woodland Ledger', 84, 120);
    x.fillStyle = L.ink; fitFont(x, spec.title, 600, 84, C_SERIF, W - 168); x.fillText(spec.title, 84, 225);
    if (spec.subtitle) { x.fillStyle = L.ink2; fitFont(x, spec.subtitle, 400, 40, C_SANS, W - 168); x.fillText(spec.subtitle, 84, 290); }
    if (PAPER) { x.strokeStyle = L.line; x.lineWidth = 2; x.beginPath(); x.moveTo(84, 330); x.lineTo(W - 84, 330); x.stroke(); }

    let y = 380;
    const disc = (cx, cy, r, colour, letter) => {
      x.beginPath(); x.arc(cx, cy, r, 0, Math.PI * 2); x.fillStyle = colour; x.fill();
      if (L.discRing) { x.strokeStyle = L.discRing; x.lineWidth = 3; x.stroke(); }
      x.fillStyle = L.discInk; x.font = `650 ${Math.round(r * 0.9)}px ${C_SERIF}`; x.textAlign = 'center'; x.fillText(letter, cx, cy + r * 0.32); x.textAlign = 'left';
    };
    if (spec.big) {
      y = 470;
      x.fillStyle = PAPER ? inkMix(accent, 0.45) : accent;
      const size = fitFont(x, spec.big, 600, spec.word ? 150 : 230, C_SERIF, W - 168);
      y += Math.round(size * 0.55);
      x.fillText(spec.big, 84, y);
      x.fillStyle = L.ink; fitFont(x, spec.label || '', 400, 48, C_SANS, W - 168); x.fillText(spec.label || '', 84, y + 80);
      y += 170;
      (spec.lines || []).forEach(line => {
        x.strokeStyle = L.line; x.lineWidth = 2;
        if (PAPER) x.setLineDash([6, 8]);
        x.beginPath(); x.moveTo(84, y); x.lineTo(W - 84, y); x.stroke(); x.setLineDash([]);
        x.fillStyle = L.ink2; fitFont(x, line, 400, 38, C_SANS, W - 168); x.fillText(line, 84, y + 58); y += 92;
      });
    }
    (spec.rows || []).forEach(r => {
      const h = 140;
      if (r.highlight) { roundRect(x, 60, y, W - 120, h - 14, 32); x.fillStyle = L.hi; x.fill(); }
      disc(140, y + (h - 14) / 2, 46, r.colour, r.letter);
      x.fillStyle = r.highlight ? L.hiInk : L.ink; fitFont(x, r.name, 600, 52, C_SERIF, 520); x.fillText(r.name, 214, y + 60);
      x.fillStyle = L.ink2; fitFont(x, r.detail, 400, 34, C_SANS, 520); x.fillText(r.detail, 214, y + 104);
      x.textAlign = 'right'; x.fillStyle = r.highlight ? L.hiInk : L.ink;
      x.font = `600 ${r.highlight ? 40 : 56}px ${r.highlight ? C_SANS : C_SERIF}`; x.fillText(r.right, W - 96, y + 80); x.textAlign = 'left';
      y += h;
    });
    if (spec.foot) { x.fillStyle = L.ink3; fitFont(x, spec.foot, 400, 32, C_SANS, W - 168); x.fillText(spec.foot, 84, H - 84); }
    return c;
  }

  function gameSpec(g) {
    return {
      title: `Game ${g.id}`,
      subtitle: `${dateRange(g)}${g.map ? `${g.days > 0 ? ',' : ''} on ${g.map}` : ''}`,
      rows: g.rows.map(r => ({ name: r.player, letter: r.player.charAt(0).toUpperCase(), colour: colour(r.player), detail: r.faction, right: r.win ? `${WIN_LABEL[r.winType]} win` : r.score != null ? String(r.score) : '–', highlight: r.win })),
      foot: g.notes.join(' ').slice(0, 90) || (g.year ? `Root, ${g.year} season` : 'Root'),
    };
  }

  async function share(canvas, name, title) {
    const blob = await new Promise(res => canvas.toBlob(res, 'image/png'));
    if (!blob) return toast('Couldn\'t make the image');
    const file = new File([blob], name, { type: 'image/png' });
    try {
      if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title }); return; }
    } catch (e) { if (e && e.name === 'AbortError') return; }
    const url = URL.createObjectURL(blob);
    const sheet = document.createElement('div');
    sheet.className = 'sheet'; sheet.setAttribute('role', 'dialog'); sheet.setAttribute('aria-label', 'Share image');
    sheet.innerHTML = `<div class="inner"><img alt="${esc(title)}" src="${url}"><p>Press and hold the image to save or share it.</p>
      <a class="btn" download="${esc(name)}" href="${url}">${ICON.share}Download image</a><button class="btn ghost" data-act="close-sheet">Close</button></div>`;
    sheet.addEventListener('click', e => { if (e.target === sheet || e.target.closest('[data-act="close-sheet"]')) { sheet.remove(); URL.revokeObjectURL(url); } });
    document.body.appendChild(sheet);
  }

  /* ---------- Whose phone ---------- */
  function openWho() {
    const cur = me();
    const names = knownPlayers();
    const sheet = document.createElement('div');
    sheet.className = 'sheet'; sheet.setAttribute('role', 'dialog'); sheet.setAttribute('aria-label', 'Whose phone is this');
    sheet.innerHTML = `<div class="inner card padded" style="text-align:left;background:rgba(26,47,35,.96)"><h2 style="font-family:var(--serif);font-weight:600;font-size:24px;margin:0 0 6px">Whose phone is this?</h2>
      <p style="margin:0 0 14px">The app leads with this person's stats. Everyone's stats are still there.</p>
      ${names.length ? '' : '<p style="margin:0 0 10px;color:var(--ink2)">Add players to config.js, or log a game, and they\'ll appear here.</p>'}
      <div class="rows">${names.map(n => `<button class="row" data-act="set-me" data-name="${esc(n)}" style="grid-template-columns:auto 1fr auto"><span class="who">${tok(n)}<span class="nm">${esc(n)}</span></span><span></span>${n === cur ? '<span class="pill win">Selected</span>' : ''}</button>`).join('')}
      <button class="row" data-act="set-me" data-name="" style="grid-template-columns:1fr auto"><span class="nm" style="color:var(--ink2)">No one in particular</span>${!cur ? '<span class="pill win">Selected</span>' : ''}</button></div>
      <button class="btn ghost" data-act="close-sheet" style="margin-top:14px">Done</button></div>`;
    sheet.addEventListener('click', e => { if (e.target === sheet || e.target.closest('[data-act="close-sheet"]')) sheet.remove(); });
    document.body.appendChild(sheet);
  }
  function setMe(name) {
    store.set(STORE.me, name || null);
    store.set(STORE.asked, '1');
    document.querySelectorAll('.sheet').forEach(s => s.remove());
    toast(name ? `Showing ${name}'s stats first` : 'Showing everyone equally');
    render();
  }

  let toastTimer;
  function toast(msg) {
    let t = document.querySelector('.toast');
    if (!t) { t = document.createElement('div'); t.className = 'toast'; t.setAttribute('role', 'status'); document.body.appendChild(t); }
    t.textContent = msg; clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.remove(), 2200);
  }

  /* ---------- Routing and rendering ---------- */
  function parseHash() {
    const h = location.hash.replace(/^#\/?/, '');
    const [route, ...rest] = h.split('/');
    let arg = null;
    try { arg = rest.length ? decodeURIComponent(rest.join('/')) : null; } catch { arg = null; }
    const args = rest.map(x => { try { return decodeURIComponent(x); } catch { return ''; } });
    return { route: route || 'home', arg, args };
  }

  function render() {
    const { route, arg, args } = parseHash();
    const tab = { home: 'home', players: 'players', player: 'players', compare: 'players', games: 'games', game: 'games', stats: 'stats', recap: 'recap' }[route] || 'home';
    let html;
    if (route === 'players') html = viewPlayer(null);
    else if (route === 'player') html = viewPlayer(arg);
    else if (route === 'compare') html = viewCompare(args[0], args[1]);
    else if (route === 'games') html = viewGames();
    else if (route === 'game') html = viewGame(arg);
    else if (route === 'stats') html = viewStats();
    else if (route === 'recap') html = viewRecap();
    else if (route === 'points') html = viewPoints();
    else html = viewHome();
    view.innerHTML = html;
    if (state.enter) { const el = document.getElementById('swipe'); if (el) el.classList.add(state.enter); state.enter = null; }
    document.querySelectorAll('.tab').forEach(a => { if (a.dataset.tab === tab) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
    if (state.model && state.model.games.length) state.intro = false;
    const deck = document.getElementById('deck');
    if (deck) deck.addEventListener('scroll', () => {
      const i = Math.round(deck.scrollLeft / (deck.firstElementChild ? deck.firstElementChild.getBoundingClientRect().width + 12 : 1));
      document.querySelectorAll('#dots i').forEach((d, j) => d.classList.toggle('on', j === i));
    }, { passive: true });
    const chosen = document.querySelector('.filters .chip.on[href]');
    if (chosen && chosen.scrollIntoView) chosen.scrollIntoView({ inline: 'center', block: 'nearest' });
  }

  function paintRefresh() {
    const b = document.querySelector('[data-act="refresh"]');
    if (b) b.classList.toggle('spin', state.loading);
    const u = document.getElementById('updated');
    if (u) u.textContent = updatedText();
  }

  document.addEventListener('toggle', e => {
    const d = e.target;
    if (!d.matches || !d.matches('details[data-fold]')) return;
    if (d.open) state.open.add(d.dataset.fold); else state.open.delete(d.dataset.fold);
  }, true);

  /* ---------- Swiping between players ---------- */
  function neighbour(step) {
    const { route, arg } = parseHash();
    const m = M();
    if (!m || (route !== 'player' && route !== 'players') || m.board.length < 2) return null;
    const names = m.board.map(p => p.name);
    const cur = arg && names.includes(arg) ? arg : (me() && names.includes(me()) ? me() : names[0]);
    return names[(names.indexOf(cur) + step + names.length) % names.length];
  }
  function goToPlayer(step) {
    const next = neighbour(step);
    if (!next) return;
    store.set('woodland-ledger:swiped', '1');
    state.enter = matchMedia('(prefers-reduced-motion: reduce)').matches ? null : (step > 0 ? 'in-right' : 'in-left');
    location.replace(link('player', next));
  }
  let touch = null;
  view.addEventListener('touchstart', e => {
    const { route } = parseHash();
    if ((route !== 'player' && route !== 'players') || e.touches.length !== 1 || e.target.closest('.filters, .fgrid, select')) { touch = null; return; }
    touch = { x: e.touches[0].clientX, y: e.touches[0].clientY, dx: 0, lock: null };
  }, { passive: true });
  view.addEventListener('touchmove', e => {
    if (!touch) return;
    touch.dx = e.touches[0].clientX - touch.x;
    const dy = e.touches[0].clientY - touch.y;
    if (touch.lock == null && (Math.abs(touch.dx) > 10 || Math.abs(dy) > 10)) touch.lock = Math.abs(touch.dx) > Math.abs(dy) * 1.4 ? 'x' : 'y';
    const el = document.getElementById('swipe');
    if (touch.lock === 'x' && el) { el.style.transform = `translateX(${touch.dx * 0.35}px)`; el.style.opacity = String(1 - Math.min(0.35, Math.abs(touch.dx) / 600)); }
  }, { passive: true });
  view.addEventListener('touchend', () => {
    if (!touch) return;
    const el = document.getElementById('swipe');
    if (el) { el.style.transform = ''; el.style.opacity = ''; }
    if (touch.lock === 'x' && Math.abs(touch.dx) > 70) goToPlayer(touch.dx < 0 ? 1 : -1);
    touch = null;
  });
  document.addEventListener('keydown', e => {
    if (e.target.closest && e.target.closest('input, select, textarea')) return;
    if (e.key === 'ArrowRight') goToPlayer(1);
    if (e.key === 'ArrowLeft') goToPlayer(-1);
  });

  const closeSheets = () => document.querySelectorAll('.sheet').forEach(el => el.remove());
  document.addEventListener('keydown', e => { if (e.key === 'Escape') closeSheets(); });

  window.addEventListener('hashchange', () => {
    closeSheets();
    state.scroll[state.lastHash] = window.scrollY;
    render();
    const y = state.scroll[location.hash];
    window.scrollTo(0, y || 0);
    state.lastHash = location.hash;
  });

  document.addEventListener('click', e => {
    const el = e.target.closest('[data-act]');
    if (!el) return;
    const act = el.dataset.act;
    if (act === 'refresh') load();
    else if (act === 'who') openWho();
    else if (act === 'set-me') setMe(el.dataset.name);
    else if (act === 'skip-me') { store.set(STORE.asked, '1'); render(); }
    else if (act === 'year') { state.year = Number(el.dataset.y); applyYear(); render(); window.scrollTo(0, 0); }
    else if (act === 'share-game') {
      const g = state.all.find(x => x.key === el.dataset.id);
      if (g) share(paintCard(gameSpec(g)), `game-${g.id}.png`, `Game ${g.id}`);
    } else if (act === 'share-slide') {
      const s = state.slides && state.slides[+el.dataset.i];
      if (s) share(paintCard({ title: s.title === 'Your year' ? `${s.player}'s year` : s.title, subtitle: state.year === 'all' ? 'Root, all time' : `Root, ${state.year} season`, big: s.big, word: s.word, label: s.label, lines: s.lines, accent: s.accent }), 'recap.png', s.title);
    }
  });

  document.addEventListener('change', e => {
    if (e.target.matches('[data-cmp]')) {
      const { args } = parseHash();
      const pair = [args[0], args[1]];
      pair[e.target.dataset.cmp === 'a' ? 0 : 1] = e.target.value;
      location.replace(`#/compare/${encodeURIComponent(pair[0])}/${encodeURIComponent(pair[1])}`);
      return;
    }
    if (e.target.matches('[data-sort]')) {
      const list = e.target.dataset.sort;
      if (SORTS[list] && SORTS[list].some(([k]) => k === e.target.value)) store.set(sortKey(list), e.target.value);
      const y = window.scrollY;
      render(); window.scrollTo(0, y);
      const again = document.querySelector(`[data-sort="${list}"]`);
      if (again) again.focus({ preventScroll: true });
      return;
    }
    if (e.target.matches('[data-year]')) {
      state.year = e.target.value === 'all' ? 'all' : Number(e.target.value);
      applyYear(); render(); window.scrollTo(0, 0);
      return;
    }
    const sel = e.target.closest('[data-filter]');
    if (!sel) return;
    state.filters[sel.dataset.filter] = sel.value;
    render();
  });

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && !DEMO && Date.now() - state.at > 60000) load();
  });
  setInterval(paintRefresh, 60000);

  if ('serviceWorker' in navigator && window.isSecureContext) {
    navigator.serviceWorker.register('sw.js').catch(() => { /* offline support is optional */ });
  }

  state.colours = assignColours([...CONFIG_PLAYERS].sort());
  state.lastHash = location.hash;
  render();
  load();

  // Exposed for testing only.
  window.__ledger = { parseCSV, parseDate, buildGames, analyse };
})();
