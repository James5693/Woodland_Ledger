/* Crown of the Woods: a Root season tracker that reads a published Google Sheet. */
(() => {
  'use strict';

  /* ---------- Settings ---------- */
  const CFG = Object.assign({ csvUrl: '', seasonsUrl: '', season: 2027, players: {}, usDates: false, placePoints: [40, 30, 20, 10], startingGames: 10, hiddenPlayers: ['Hidden'] }, window.LEDGER_CONFIG || {});
  const CSV_URL = String(CFG.csvUrl || '').trim();
  // Sample games show while there's no sheet link, or while useSheet is set to false.
  const DEMO = !CSV_URL || CFG.useSheet === false;
  const SEASONS_URL = String(CFG.seasonsUrl || '').trim();
  const OPEN_ON = /^\d{4}$/.test(String(CFG.defaultSeason ?? '')) ? Number(CFG.defaultSeason) : (CFG.defaultSeason === 'all' ? 'all' : 'auto');
  const PAPER = CFG.paperCards === true;
  const TITLES_ON = CFG.titles !== false;
  // Game setup: the rules every game follows, and the maps and card decks the app picks between for the next game.
  const SETUP_RULES = (Array.isArray(CFG.setupRules) ? CFG.setupRules : ['Advanced setup', 'Two landmarks', 'No hirelings excluded', 'No factions excluded', 'The map and card deck the app picks below'])
    .map(r => String(r || '').trim()).filter(Boolean);
  const listOr = (v, fallback) => { const l = [...new Set((Array.isArray(v) ? v : []).map(x => String(x || '').trim().replace(/\s+/g, ' ')).filter(Boolean))]; return l.length ? l : fallback; };
  const SETUP_DECKS = listOr(CFG.setupDecks, ['Standard', 'Exiles and Partisans']);   // Defending champion, Spoon holder and Usurper next to names
  // Someone who plays but doesn't want stats: their row counts for finishing order and points
  // for everyone else, but they never appear anywhere as a player.
  const HIDDEN = new Set((Array.isArray(CFG.hiddenPlayers) ? CFG.hiddenPlayers : [CFG.hiddenPlayers]).map(n => String(n || '').trim().toLowerCase()).filter(Boolean));
  const isHidden = name => HIDDEN.has(String(name || '').trim().toLowerCase());
  const vis = g => g.rows.filter(r => !r.hidden);   // the rows anyone sees
  const CONFIG_PLAYERS = Object.keys(CFG.players || {}).map(n => n.trim()).filter(n => n && !isHidden(n));
  const STORE = { data: 'woodland-ledger:data:v1', seasons: 'woodland-ledger:seasons:v1', me: 'woodland-ledger:me', asked: 'woodland-ledger:asked-me' };

  /* ---------- Reference data ---------- */
  const FACTIONS = [
    { name: 'Marquise de Cat', type: 'militant', set: 'base', short: 'Marquise', mono: 'MC', color: '#D9733B', alias: ['marquise', 'cats', 'cat'] },
    { name: 'Eyrie Dynasties', type: 'militant', set: 'base', short: 'Eyrie', mono: 'ED', color: '#3F72B8', alias: ['eyrie', 'birds'] },
    { name: 'Woodland Alliance', type: 'insurgent', set: 'base', short: 'Alliance', mono: 'WA', color: '#4C9A55', alias: ['alliance', 'woodland'] },
    { name: 'Vagabond', type: 'insurgent', set: 'base', short: 'Vagabond', mono: 'VB', color: '#878D96', alias: ['vagabond 2', 'second vagabond'] },
    { name: 'Riverfolk Company', type: 'insurgent', set: 'riverfolk', short: 'Riverfolk', mono: 'RC', color: '#2E9FA5', alias: ['riverfolk', 'otters'] },
    { name: 'Lizard Cult', type: 'insurgent', set: 'riverfolk', short: 'Lizards', mono: 'LC', color: '#D9B840', alias: ['lizards', 'lizard'] },
    { name: 'Underground Duchy', type: 'militant', set: 'underworld', short: 'Duchy', mono: 'UD', color: '#B98E62', alias: ['duchy', 'moles'] },
    { name: 'Corvid Conspiracy', type: 'insurgent', set: 'underworld', short: 'Corvids', mono: 'CC', color: '#6C58A6', alias: ['corvids', 'crows'] },
    { name: 'Lord of the Hundreds', type: 'militant', set: 'marauder', short: 'Hundreds', mono: 'LH', color: '#BF4339', alias: ['hundreds', 'rats'] },
    { name: 'Keepers in Iron', type: 'militant', set: 'marauder', short: 'Keepers', mono: 'KI', color: '#6F7E8E', alias: ['keepers', 'badgers'] },
    { name: 'Lilypad Diaspora', type: 'militant', set: 'homeland', short: 'Lilypads', mono: 'LD', color: '#86B84F', alias: ['lilypad', 'lilypads', 'frogs'] },
    { name: 'Twilight Council', type: 'insurgent', set: 'homeland', short: 'Council', mono: 'TC', color: '#56498C', alias: ['twilight', 'council', 'bats'] },
    { name: 'Knaves of the Deepwood', type: 'insurgent', set: 'homeland', short: 'Knaves', mono: 'KD', color: '#AE4E89', alias: ['knaves', 'skunks'] },
  ];
  // The Vagabond's characters, from the base game and expansions. "Tinkerer" is a common name for the Tinker.
  const VAGABONDS = [
    ['Thief', 'the base game'], ['Tinker', 'the base game'], ['Ranger', 'the base game'],
    ['Vagrant', 'the Riverfolk expansion'], ['Arbiter', 'the Riverfolk expansion'], ['Scoundrel', 'the Riverfolk expansion'],
    ['Adventurer', 'the Vagabond Pack'], ['Harrier', 'the Vagabond Pack'], ['Ronin', 'the Vagabond Pack'],
    ['Cheat', 'the Homeland expansion'], ['Gladiator', 'the Homeland expansion'], ['Jailor', 'the Homeland expansion'],
  ];
  const VB_ALIAS = { tinkerer: 'Tinker', jailer: 'Jailor' };
  // Militant and insurgent as in advanced setup (militant setup cards have a red name and a sword).
  const FACTION_TYPES = [['militant', 'Militant'], ['insurgent', 'Insurgent']];
  const FACTION_KEY = new Map();
  FACTIONS.forEach(f => [f.name, f.short, ...f.alias].forEach(k => FACTION_KEY.set(k.toLowerCase(), f)));
  const MAPS = ['Autumn', 'Winter', 'Lake', 'Mountain', 'Marsh', 'Gorge'];
  const MAP_COLOURS = { Autumn: '#D9843B', Winter: '#B4CDE2', Lake: '#3E8FB0', Mountain: '#8C8F86', Marsh: '#6E9A5A', Gorge: '#A8694A' };
  const PALETTE = ['#7FB2E5', '#EE8F62', '#9CCB76', '#C7A1E0', '#F2C861', '#6FD3C4', '#F08FA0', '#B9C2CF'];
  const WIN_TYPES = [['points', 'Points'], ['dominance', 'Dominance'], ['coalition', 'Coalition']];
  const WIN_LABEL = Object.fromEntries(WIN_TYPES);
  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const MON = MONTHS.map(m => m.slice(0, 3));
  const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

  // group sorts them on player pages (the shame group is for losing and is never suggested as the next badge);
  // allTime ones count every season, not just the one on screen.
  const BADGES = [
    { id: 'crowned', group: 'crown', name: 'Crowned', desc: 'Finish top of the table when a season ends (all-time)', allTime: true },
    { id: 'backtoback', group: 'crown', name: 'Back to back', desc: 'Win the crown two seasons running (all-time)', allTime: true },
    { id: 'dynasty', group: 'crown', name: 'Dynasty', desc: 'Win three crowns (all-time)', allTime: true },
    { id: 'comeback_kid', group: 'crown', name: 'Comeback kid', desc: 'Win the crown after being bottom of the table that season (all-time)', allTime: true },
    { id: 'moral', group: 'crown', name: 'Moral victory', desc: 'Have the best average score of a season but miss the crown (all-time)', allTime: true },
    { id: 'party', group: 'crown', name: 'Party animal', desc: 'Play the most games in a season (all-time)', allTime: true },
    { id: 'first', group: 'win', name: 'First win', desc: 'Win a game' },
    { id: 'dominance', group: 'win', name: 'Dominator', desc: 'Win with a dominance card' },
    { id: 'coalition', group: 'win', name: 'Better together', desc: 'Win as part of a coalition' },
    { id: 'hattrick', group: 'win', name: 'Hat-trick', desc: 'Win three games in a row' },
    { id: 'photo', group: 'win', name: 'Photo finish', desc: 'Win by 1 point' },
    { id: 'steamroller', group: 'win', name: 'Steamroller', desc: 'Win by 15 points or more' },
    { id: 'overkill', group: 'win', name: 'Overkill', desc: 'Win with 33 or more points' },
    { id: 'comeback', group: 'win', name: 'Comeback', desc: 'Win straight after finishing last' },
    { id: 'drought', group: 'win', name: 'Drought breaker', desc: 'Win after 6 or more games without a win' },
    { id: 'unstoppable', group: 'win', name: 'Unstoppable', desc: 'Win five games in a row' },
    { id: 'firstblood', group: 'win', name: 'First blood', desc: "Win the season's first game" },
    { id: 'closer', group: 'win', name: 'Season closer', desc: "Win the season's last game" },
    { id: 'triple', group: 'win', name: 'Triple threat', desc: 'Win on points, by dominance and in a coalition' },
    { id: 'specialist', group: 'faction', name: 'Specialist', desc: 'Win three times as one faction' },
    { id: 'shapeshifter', group: 'faction', name: 'Shapeshifter', desc: 'Win with five different factions' },
    { id: 'tour', group: 'faction', name: 'Grand tour', desc: 'Play all 13 factions' },
    { id: 'freshface', group: 'faction', name: 'Fresh face', desc: 'Win the first time you play a faction' },
    { id: 'comfort', group: 'faction', name: 'Comfort pick', desc: 'Play the same faction 8 times' },
    { id: 'militant', group: 'faction', name: 'Militant might', desc: 'Win with three different militant factions' },
    { id: 'insurgent', group: 'faction', name: 'Insurgent heart', desc: 'Win with three different insurgent factions' },
    { id: 'basics', group: 'faction', name: 'Back to basics', desc: 'Win with all four base-game factions' },
    { id: 'collector', group: 'faction', name: 'Set collector', desc: 'Win with every faction from one expansion' },
    { id: 'underdog', group: 'faction', name: 'Underdog', desc: "Win with the faction with the lowest win rate so far (at least 5 picks)" },
    { id: 'master', group: 'faction', name: 'Master of the Woodland', desc: 'Win with all 13 factions (all-time)', allTime: true },
    { id: 'cartographer', group: 'map', name: 'Cartographer', desc: 'Play on all six maps' },
    { id: 'hometurf', group: 'map', name: 'Home turf', desc: 'Win three times on the same map' },
    { id: 'wanderer', group: 'map', name: 'Woodland wanderer', desc: 'Win on all six maps' },
    { id: 'toptable', group: 'table', name: 'Top of the table', desc: 'Lead the standings after any game from the 5th on' },
    { id: 'climber', group: 'table', name: 'Climber', desc: 'Go up two or more places in the standings after one game' },
    { id: 'steady', group: 'table', name: 'Steady hand', desc: 'Finish 1st or 2nd in five games in a row' },
    { id: 'giantslayer', group: 'table', name: 'Giant slayer', desc: 'Win while bottom of the standings' },
    { id: 'payback', group: 'table', name: 'Payback', desc: 'Win straight after the same player has beaten you twice in a row' },
    { id: 'founder', group: 'time', name: 'Day one', desc: "Play in the season's first game" },
    { id: 'regular', group: 'time', name: 'Regular', desc: 'Play 25 games' },
    { id: 'blitz', group: 'time', name: 'Blitz', desc: 'Win a game that took a day or less' },
    { id: 'everpresent', group: 'time', name: 'Ever present', desc: 'Play in every game finished in a month (at least 4)' },
    { id: 'nevermissed', group: 'time', name: 'Never missed one', desc: 'Play in every game of a season' },
    { id: 'centurion', group: 'time', name: 'Centurion', desc: 'Play 100 games (all-time)', allTime: true },
    { id: 'fullhouse', group: 'time', name: 'Full house', desc: 'Play in a five- or six-player game' },
    { id: 'spoon', group: 'shame', name: 'Wooden spoon', desc: 'Finish last three games in a row' },
    { id: 'spooned', group: 'shame', name: 'Spooned', desc: 'Finish bottom of the table when a season ends (all-time)', allTime: true },
    { id: 'bottled', group: 'shame', name: 'Bottled it', desc: 'Have the longest spell top of the table in a season but miss the crown (all-time)', allTime: true },
    { id: 'bridesmaid', group: 'shame', name: 'Bridesmaid', desc: 'Finish 2nd three games in a row' },
    { id: 'soclose', group: 'shame', name: 'So close', desc: 'Lose by a single point' },
    { id: 'believing', group: 'shame', name: 'Still believing', desc: 'Play 10 games in a row without a win' },
    { id: 'bogey', group: 'shame', name: 'Bogey player', desc: 'Finish behind the same player five games in a row' },
    { id: 'kingmaker', group: 'shame', name: "Kingmaker's curse", desc: 'Finish 2nd to the same player three times' },
  ];
  const BADGE_GROUPS = [['crown', 'Seasons'], ['win', 'Winning'], ['faction', 'Factions'], ['map', 'Maps'], ['table', 'The table and rivals'], ['time', 'Playing'], ['shame', 'Tough luck']];
  // These can be earned more than once; the badge shows how many times.
  const REPEATABLE = new Set(['crowned', 'backtoback', 'comeback_kid', 'moral', 'party', 'spooned', 'bottled', 'founder', 'dominance', 'coalition', 'hattrick', 'specialist', 'regular', 'photo', 'steamroller', 'overkill', 'comeback',
    'drought', 'unstoppable', 'firstblood', 'closer', 'freshface', 'comfort', 'collector', 'underdog', 'hometurf', 'climber', 'steady', 'giantslayer',
    'payback', 'blitz', 'everpresent', 'nevermissed', 'fullhouse', 'spoon', 'bridesmaid', 'soclose', 'believing', 'bogey', 'kingmaker']);
  // Badges big enough to make the season timeline.
  const TIMELINE_BADGES = new Set(['crowned', 'backtoback', 'dynasty', 'comeback_kid', 'moral', 'party', 'spooned', 'bottled', 'hattrick', 'unstoppable', 'photo', 'triple', 'collector', 'wanderer', 'master', 'centurion', 'spoon', 'believing']);
  const isShame = id => (BADGES.find(b => b.id === id) || {}).group === 'shame';
  const PROUD = BADGES.filter(b => b.group !== 'shame');

  const svg = (d, w = 1.8) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const ICON = {
    refresh: svg('<path d="M20 11.5a8 8 0 1 1-2.4-5.7"/><path d="M20 4.5v5h-5"/>', 2),
    share: svg('<path d="M12 3.5v11"/><path d="M8 7.5l4-4 4 4"/><path d="M6 11.5v7a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2v-7"/>', 2),
    back: svg('<path d="M15 5l-7 7 7 7"/>', 2.2),
    chev: svg('<path d="M9 5l7 7-7 7"/>', 2),
    up: svg('<path d="M4 17l6-6 4 4 6-7"/><path d="M15 8h5v5"/>', 2),
    down: svg('<path d="M4 7l6 6 4-4 6 7"/><path d="M15 16h5v-5"/>', 2),
    crown: '<svg viewBox="0 0 34 20" aria-hidden="true"><path d="M3 18V7l7 5 7-10 7 10 7-5v11z" fill="currentColor"/><circle cx="3" cy="6" r="2.2" fill="currentColor"/><circle cx="17" cy="2.6" r="2.2" fill="currentColor"/><circle cx="31" cy="6" r="2.2" fill="currentColor"/></svg>',
    level: svg('<path d="M4 12h16"/><path d="M16 8l4 4-4 4"/>', 2),
    style: svg('<circle cx="12" cy="12" r="8.5"/><path d="M15.5 8.5l-2 5-5 2 2-5z"/>'),
    spread: svg('<path d="M5 20V12M10 20V6M15 20V10M20 20V15"/>', 2),
    factions: svg('<path d="M12 3.5l7 2.5v5.5c0 4.2-3 7.6-7 9-4-1.4-7-4.8-7-9V6z"/>'),
    medal: svg('<circle cx="12" cy="14.5" r="5"/><path d="M9 9.8L6.5 3.5h4L12 7l1.5-3.5h4L15 9.8"/>'),
    clock: svg('<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>'),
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
    photo: svg('<rect x="3" y="7" width="18" height="13" rx="2.5"/><circle cx="12" cy="13.5" r="3.5"/><path d="M8.5 7l1.5-3h4l1.5 3"/>'),
    steamroller: svg('<circle cx="8" cy="15" r="5"/><circle cx="8" cy="15" r="1.2"/><path d="M13 15h7M18 15V7h-5l-2.5 3.5"/>'),
    overkill: svg('<path d="M12 3l2 5 5-2-2 5 4 3-5 1 1 5-5-3-5 3 1-5-5-1 4-3-2-5 5 2z"/>'),
    comeback: svg('<path d="M5 19c0-7 5-12 12-12"/><path d="M13 3l4 4-4 4"/>'),
    drought: svg('<path d="M12 3c3.5 4.5 6 7.8 6 11a6 6 0 0 1-12 0c0-3.2 2.5-6.5 6-11z"/><path d="M9.5 14.5a2.5 2.5 0 0 0 2.5 2.5"/>'),
    unstoppable: svg('<path d="M13 2L5 13h6l-1 9 8-11h-6z"/>'),
    firstblood: svg('<circle cx="12" cy="12" r="9"/><path d="M10.5 9l2-1.5V17"/>'),
    closer: svg('<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/>'),
    triple: svg('<circle cx="12" cy="6" r="2.5"/><circle cx="6" cy="17" r="2.5"/><circle cx="18" cy="17" r="2.5"/><path d="M10.7 8.2L7.3 14.8M13.3 8.2l3.4 6.6M8.5 17h7"/>'),
    freshface: svg('<path d="M12 4l2 6 6 2-6 2-2 6-2-6-6-2 6-2z"/>'),
    comfort: svg('<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/>'),
    militant: svg('<path d="M5 5l12 12M19 5L7 17"/><path d="M14 19l5-5M10 19l-5-5"/>'),
    insurgent: svg('<path d="M12 21V11"/><path d="M12 11c0-4 3-7 7-7 0 4-3 7-7 7zM12 13c0-3-2.5-5.5-6-5.5 0 3.5 2.5 5.5 6 5.5z"/>'),
    basics: svg('<rect x="4" y="4" width="16" height="16" rx="2.5"/><path d="M4 12h16M12 4v16"/>'),
    collector: svg('<path d="M12 3l8 4-8 4-8-4z"/><path d="M4 12l8 4 8-4M4 17l8 4 8-4"/>'),
    underdog: svg('<path d="M4 20h16"/><path d="M5 16l4-4 3 3 6-7"/><path d="M14 8h4v4"/>'),
    crowned: svg('<path d="M4 17L3 7l5 4 4-7 4 7 5-4-1 10z"/><path d="M4 20.5h16"/>'),
    backtoback: svg('<path d="M3 11l-.6-6.5 3.4 2.6L8.5 2l2.7 5.1 3.4-2.6L14 11z"/><path d="M9.5 21l-.6-6.5 3.4 2.6L15 12l2.7 5.1 3.4-2.6-.6 6.5z"/>'),
    dynasty: svg('<path d="M5 13L4 5l4.5 3.5L12 3l3.5 5.5L20 5l-1 8z"/><path d="M5 16.5h14M6.5 20.5h11"/>'),
    comeback_kid: svg('<path d="M4 20c1.5-8 6.5-13 15-14"/><path d="M14.5 3.5L19 6l-2.5 4.5"/>'),
    moral: svg('<circle cx="12" cy="15" r="5.5"/><path d="M8.5 3l3.5 6.5L15.5 3"/>'),
    party: svg('<path d="M4 20.5L9 8l7.5 7.5z"/><path d="M14 3.5v2.5M19 5.5l-1.8 1.8M20.5 10H18M12.5 8.5c1-1.5 2.5-2 4-1.5"/>'),
    spooned: svg('<ellipse cx="12" cy="7.5" rx="3.5" ry="4.5"/><path d="M12 12v9"/><path d="M5 21h14"/>'),
    bottled: svg('<path d="M10 2.5h4v4l2 3V21H8V9.5l2-3z"/><path d="M8 13.5h8"/>'),
    cards: svg('<rect x="4" y="7" width="11" height="14" rx="2"/><path d="M9 3.5h8.5a2 2 0 0 1 2 2V17"/>', 2),
    check: svg('<path d="M5 12.5l4.5 4.5L19 7.5"/>', 2.2),
    master: svg('<path d="M12 3l6 8h-3l4 5H5l4-5H6z"/><path d="M12 16v5"/>'),
    hometurf: svg('<path d="M12 21s-6-5.4-6-10a6 6 0 0 1 12 0c0 4.6-6 10-6 10z"/><circle cx="12" cy="11" r="2.2"/>'),
    wanderer: svg('<path d="M4 19c4-1 4-5 8-6s4-5 8-6"/><circle cx="4" cy="19" r="1.4"/><circle cx="20" cy="7" r="1.4"/>'),
    toptable: svg('<path d="M7 4h10v5a5 5 0 0 1-10 0z"/><path d="M7 6H4a3 3 0 0 0 3 4M17 6h3a3 3 0 0 1-3 4"/><path d="M12 14v4M8 20h8"/>'),
    climber: svg('<path d="M4 20h5v-5h5v-5h6"/><path d="M15 4h5v5M20 4l-6 6"/>'),
    steady: svg('<circle cx="12" cy="9" r="5"/><path d="M9 13.5L7.5 21l4.5-2.5 4.5 2.5-1.5-7.5"/>'),
    giantslayer: svg('<path d="M20 4L10 14"/><path d="M15 4h5v5"/><path d="M7 12l5 5M5 19l3.5-3.5"/>'),
    payback: svg('<path d="M4 8h13l-3-3M20 16H7l3 3"/>'),
    blitz: svg('<circle cx="12" cy="13" r="7.5"/><path d="M12 13V9M10 3h4M12 3v2.5"/>'),
    everpresent: svg('<rect x="4" y="5" width="16" height="15" rx="2.5"/><path d="M4 10h16M9 3v4M15 3v4M9 15l2 2 4-4"/>'),
    nevermissed: svg('<path d="M12 12c-2-2.7-3.5-4-5.5-4a4 4 0 0 0 0 8c2 0 3.5-1.3 5.5-4zm0 0c2 2.7 3.5 4 5.5 4a4 4 0 0 0 0-8c-2 0-3.5 1.3-5.5 4z"/>'),
    centurion: svg('<path d="M12 3l7 3v5c0 5-3 8.5-7 10-4-1.5-7-5-7-10V6z"/><path d="M9 12l2 2 4-4"/>'),
    fullhouse: svg('<circle cx="8" cy="9.5" r="2.3"/><circle cx="16" cy="9.5" r="2.3"/><circle cx="12" cy="6.5" r="2.3"/><path d="M3.5 18c.5-2.8 2.2-4.3 4.5-4.3M20.5 18c-.5-2.8-2.2-4.3-4.5-4.3M8 19c.6-3 2-4.8 4-4.8s3.4 1.8 4 4.8"/>'),
    spoon: svg('<ellipse cx="12" cy="7.5" rx="3.5" ry="4.5"/><path d="M12 12v9"/>'),
    bridesmaid: svg('<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 0 1 5 0c0 2-5 3.5-5 6.5h5"/>'),
    soclose: svg('<path d="M3 12h6M15 12h6"/><path d="M6 9l3 3-3 3M18 9l-3 3 3 3"/><path d="M12 6v12"/>'),
    believing: svg('<path d="M3 18a9 9 0 0 1 18 0"/><path d="M7 18a5 5 0 0 1 10 0"/>'),
    bogey: svg('<path d="M6 20V11a6 6 0 0 1 12 0v9l-2-1.5-2 1.5-2-1.5-2 1.5-2-1.5z"/><circle cx="10" cy="11" r=".9" fill="currentColor"/><circle cx="14" cy="11" r=".9" fill="currentColor"/>'),
    kingmaker: svg('<path d="M6 15l-1-7 4 2.5L12 6l3 4.5L19 8l-1 7z"/><path d="M6 19h12"/><path d="M4 4l16 16"/>'),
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
  // Which day a game in progress is on; null if it has no start date or starts in the future.
  const dayOf = g => { if (!g.start) return null; const d = Math.round((todayT() - g.start.t) / 864e5) + 1; return d >= 1 ? d : null; };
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
    const t = Date.UTC(y, m - 1, d);
    if (new Date(t).getUTCDate() !== d) return null;   // 31 February and the like
    return { y, m, d, key: `${y}-${pad(m)}-${pad(d)}`, t };
  }
  function parseDate(raw) {
    let s = String(raw || '').trim();
    if (!s) return null;
    s = s.replace(/^(mon|tue|wed|thu|fri|sat|sun)[a-z]*\.?,?\s+/i, '');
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
  // Letters to change to turn one word into another, for matching misspelt factions.
  function editDistance(a, b) {
    let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
    for (let i = 1; i <= a.length; i++) {
      const cur = [i];
      for (let j = 1; j <= b.length; j++) cur.push(Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)));
      prev = cur;
    }
    return prev[b.length];
  }
  const NEAR = new Map();
  // A faction name, short name or nickname in any capitals; a misspelling up to 2 letters off a name of 5 or more letters also counts.
  function knownFaction(raw) {
    const t = String(raw || '').trim().replace(/\s+/g, ' ').toLowerCase();
    if (!t) return null;
    if (FACTION_KEY.has(t)) return FACTION_KEY.get(t);
    if (NEAR.has(t)) return NEAR.get(t);
    let best = null, bestD = 3;
    if (t.length >= 5) FACTION_KEY.forEach((f, k) => { if (k.length >= 5) { const d = editDistance(t, k); if (d < bestD) { bestD = d; best = f; } } });
    NEAR.set(t, best);
    return best;
  }
  // A Vagabond character from its name, allowing a small typo (one letter for short names, two for longer ones).
  function vagabondChar(t, fuzzy = true) {
    if (!t) return null;
    const exact = VAGABONDS.find(([n]) => n.toLowerCase() === t);
    if (exact) return exact[0];
    if (VB_ALIAS[t]) return VB_ALIAS[t];
    if (!fuzzy || t.length < 4) return null;
    let best = null, bestD = t.length >= 5 ? 3 : 2;
    VAGABONDS.forEach(([n]) => { const d = editDistance(t, n.toLowerCase()); if (d < bestD) { bestD = d; best = n; } });
    return best;
  }
  // What the Faction column says: the faction, plus the Vagabond's character when it's given,
  // as in "Vagabond (Tinker)", "Vagabond - Tinker", "Tinker Vagabond" or just "Tinker".
  function readFaction(raw) {
    const lo = String(raw || '').trim().replace(/\s+/g, ' ').toLowerCase();
    if (FACTION_KEY.has(lo)) return { name: FACTION_KEY.get(lo).name, vb: null };
    const words = lo.replace(/[^a-z]+/g, ' ').trim();
    if (/vagabond/.test(lo)) {
      const rest = lo.replace(/vagabond/g, ' ').replace(/[^a-z]+/g, ' ').trim();
      if (!rest) return { name: 'Vagabond', vb: null };
      const ch = vagabondChar(rest);
      if (ch) return { name: 'Vagabond', vb: ch };
    }
    const bare = vagabondChar(words, false);
    if (bare) return { name: 'Vagabond', vb: bare };
    const near = knownFaction(raw);
    if (near) return { name: near.name, vb: null };
    const fuzzy = vagabondChar(words);
    if (fuzzy) return { name: 'Vagabond', vb: fuzzy };
    return { name: factionInfo(raw).name, vb: null };
  }
  // How a row's faction reads: the Vagabond with its character when the sheet gives one.
  const facName = r => (r.vb ? `Vagabond (${r.vb})` : r.faction);
  const facShort = r => (r.vb || factionInfo(r.faction).short);
  function factionInfo(name) {
    const known = knownFaction(name);
    if (known) return known;
    const n = String(name || '').trim() || 'Unknown';
    const mono = n.split(/\s+/).map(w => w[0]).join('').slice(0, 2).toUpperCase();
    return { name: n, short: n, mono, color: '#7A8077', unknown: true };
  }
  const setupMaps = () => [...new Set(listOr(CFG.setupMaps, ['Autumn', 'Winter', 'Lake', 'Mountain']).map(mapName))];
  // The card deck a game used. "E&P", "exiles" and the like read as Exiles and Partisans; "standard", "base" or
  // "normal" as Standard; anything else is kept as typed.
  function readDeck(raw) {
    const t = String(raw || '').trim().replace(/\s+/g, ' '), lo = t.toLowerCase();
    if (!t) return '';
    const exact = SETUP_DECKS.find(d => d.toLowerCase() === lo || `${d.toLowerCase()} deck` === lo);
    if (exact) return exact;
    if (/exile|partisan|^e ?(&|and) ?p\b|^ep$/.test(lo)) return SETUP_DECKS.find(d => /exile|partisan/i.test(d)) || 'Exiles and Partisans';
    if (/standard|base|normal|default|original/.test(lo)) return SETUP_DECKS.find(d => /standard/i.test(d)) || 'Standard';
    return t;
  }
  const mapName = s => {
    const t = String(s || '').trim().replace(/\s+/g, ' '), lo = t.toLowerCase();
    const exact = MAPS.find(m => m.toLowerCase() === lo);
    if (exact || lo.length < 3) return exact || t;
    // A small typo still matches: one letter off for short names, two for longer ones.
    const near = MAPS.map(m => [m, editDistance(lo, m.toLowerCase())]).sort((a, b) => a[1] - b[1])[0];
    return near[1] <= (lo.length >= 6 ? 2 : 1) ? near[0] : t;
  };

  function buildGames(rows) {
    if (!rows.length) return [];
    const head = rows[0].map(h => h.trim().toLowerCase());
    const col = (...names) => {
      for (const n of names) { const i = head.indexOf(n); if (i >= 0) return i; }
      for (const n of names) { const i = head.findIndex(h => h.startsWith(n)); if (i >= 0) return i; }
      return -1;
    };
    const ci = { game: col('game'), start: col('started', 'start', 'date'), end: col('finished', 'finish', 'ended', 'end'), player: col('player'), faction: col('faction'), result: col('result'), score: col('score'), map: col('map'), deck: col('deck'), notes: col('notes', 'note') };
    if (ci.game < 0 || ci.player < 0) throw new Error('format');
    const nameKey = new Map();
    const getter = r => k => (ci[k] >= 0 ? String(r[ci[k]] ?? '').trim() : '');
    // A run of rows with the same game number is one game, even if its dates are on a later row.
    const blocks = [];
    for (const r of rows.slice(1)) {
      const get = getter(r), id = get('game');
      if (!id || !get('player')) continue;
      const last = blocks[blocks.length - 1];
      if (last && last.id === id) last.rows.push(r); else blocks.push({ id, rows: [r] });
    }
    const byKey = new Map();
    const games = [];
    let carried = null;
    for (const b of blocks) {
      let bStart = null, bEnd = null;
      b.rows.forEach(r => { const get = getter(r); bStart = bStart || parseDate(get('start')); bEnd = bEnd || parseDate(get('end')); });
      const own = bEnd || bStart, after = carried;
      if (own) carried = own;
      // A game belongs to the year it finished (or started); an undated one to the year of the last date above it,
      // so game numbers can restart each year.
      const year = own ? own.y : after ? after.y : null;
      const key = `${year ?? 'undated'}-${b.id}`;
      let g = byKey.get(key);
      if (!g) { g = { id: b.id, key, year, num: parseFloat(b.id), start: null, end: null, after, map: '', deck: '', notes: [], rows: [], idx: games.length }; byKey.set(key, g); games.push(g); }
      for (const r of b.rows) {
        const get = getter(r);
        const typed = get('player').replace(/\s+/g, ' ');
        // The same name in different capitals is the same player: use the group list's spelling, or the first one seen.
        const lower = typed.toLowerCase();
        if (!nameKey.has(lower)) nameKey.set(lower, CONFIG_PLAYERS.find(n => n.toLowerCase() === lower) || typed);
        const player = nameKey.get(lower);
        const res = get('result').toLowerCase();
        // A finishing place in the Result column, like "3rd" or "3", sets that row's place without a score.
        // "1st" is a win; a plain "1" already meant won.
        const placeM = res.match(/^(\d+)\s*(st|nd|rd|th)?(\s*place)?$/);
        const placeNum = placeM && (placeM[2] || placeM[1] !== '1') ? parseInt(placeM[1], 10) : null;
        const win = placeNum === 1 || /^(won|win|winner|w|yes|true|1)\b/.test(res) || /^(points|dominance|coalition)\b/.test(res);
        const fixed = placeNum && placeNum > 1 ? placeNum : null;
        const winType = !win ? null : res.includes('dominance') ? 'dominance' : res.includes('coalition') ? 'coalition' : 'points';
        const scoreNum = parseFloat(get('score').replace(/[^\d.-]/g, ''));
        const start = parseDate(get('start')), end = parseDate(get('end'));
        if (!g.start && start) g.start = start;
        if (!g.end && end) g.end = end;
        if (!g.map && get('map')) g.map = mapName(get('map'));
        if (!g.deck && get('deck')) g.deck = readDeck(get('deck'));
        const hidden = isHidden(player);
        if (get('notes') && !hidden) g.notes.push(get('notes'));
        if (!hidden && g.rows.some(x => x.player === player)) continue;
        // A hidden player is only a name and a place: their faction is never kept, and their score only orders the
        // table when no place is given.
        const fac = hidden ? { name: '', vb: null } : readFaction(get('faction'));
        g.rows.push({ player, hidden, faction: fac.name, vb: fac.vb, win, winType, fixed, score: Number.isFinite(scoreNum) ? scoreNum : null });
      }
    }
    games.forEach(g => {
      g.date = g.end || g.start;
      g.days = g.start && g.end ? Math.max(0, Math.round((g.end.t - g.start.t) / 864e5)) : null;
    });
    // A game with no date anywhere above it takes the year of the next dated game and goes just before it.
    // A sheet with no dates at all counts as this year's.
    const dated = games.filter(g => g.date);
    games.forEach(g => {
      if (g.year != null) return;
      const next = dated.find(x => x.idx > g.idx);
      g.year = next ? next.date.y : new Date().getFullYear();
      g.before = next ? next.date : null;
      const key = `${g.year}-${g.id}`;
      if (!byKey.has(key)) { byKey.delete(g.key); g.key = key; byKey.set(key, g); }
    });
    const when = g => (g.date ? g.date.t : g.after ? g.after.t + 1 : g.before ? g.before.t - 1 : 0);
    games.sort((a, b) => (when(a) - when(b)) || ((a.num || 0) - (b.num || 0)) || (a.idx - b.idx));
    games.forEach(g => {
      // Winners first, then by score; rows with a set place go in at that place, after any winners.
      const free = g.rows.filter(r => !r.fixed).sort((a, b) => (b.win - a.win) || ((b.score ?? -1) - (a.score ?? -1)) || a.player.localeCompare(b.player));
      const set = g.rows.filter(r => r.fixed).sort((a, b) => a.fixed - b.fixed);
      const ordered = [];
      while (free.length || set.length) {
        const slotFree = set.length && set[0].fixed <= ordered.length + 1 && !(free[0] && free[0].win);
        ordered.push(slotFree || !free.length ? set.shift() : free.shift());
      }
      g.rows = ordered;
      let place = 0, prev;
      g.rows.forEach((r, j) => { const key = finishKey(r); if (key !== prev) place = j + 1; prev = key; r.place = place; });
      g.winners = g.rows.filter(r => r.win);
      g.winType = g.winners[0] ? g.winners[0].winType : null;
      // No winner and no finish date yet: the game is still being played.
      g.live = !g.winners.length && !g.end;
      awardPoints(g);
    });
    return games;
  }

  /* ---------- Seasons ---------- */
  const DAY = 864e5;
  const fromT = t => { const x = new Date(t); return makeDate(x.getUTCFullYear(), x.getUTCMonth() + 1, x.getUTCDate()); };
  // The same day some months on; the 31st becomes the last day of a shorter month.
  const addMonths = (d, k) => {
    const i = d.y * 12 + (d.m - 1) + k, y = Math.floor(i / 12), m = (i % 12) + 1;
    return makeDate(y, m, Math.min(d.d, new Date(Date.UTC(y, m, 0)).getUTCDate()));
  };
  const todayDate = () => { const n = new Date(); return makeDate(n.getFullYear(), n.getMonth() + 1, n.getDate()); };
  // How long a season lasts, in months: "3 months", "6", "9m", "1 year", "a year". Null if it can't be read.
  function readLength(raw) {
    const s = String(raw || '').trim().toLowerCase().replace(/\s+/g, ' ');
    if (!s) return null;
    if (/^(a |one )?(year|yr)$|^(annual|annually|yearly)$/.test(s)) return 12;
    if (/^(a |one )?quarter$/.test(s)) return 3;
    const m = s.match(/^(\d+(?:\.\d+)?) ?(y|yrs?|years?|m|mos?|mths?|months?)?\.?$/);
    if (!m) return null;
    const months = (m[2] && m[2][0] === 'y' ? 12 : 1) * parseFloat(m[1]);
    return Number.isInteger(months) && months >= 1 && months <= 120 ? months : null;
  }
  const lengthText = n => (n % 12 ? plural(n, 'month') : n === 12 ? '1 year' : `${n / 12} years`);

  // Seasons from the Seasons tab. Each row starts a season on its date and lasts its length (a blank length keeps
  // the one above). A later row ends the season before it; an end date finishes one on that day and leaves a break
  // until the next row. A season that runs its full length is followed straight away by another of the same
  // length, and so on up to today.
  function buildSeasons(rows, upTo) {
    if (!rows.length) return [];
    const head = rows[0].map(h => String(h).trim().toLowerCase());
    const find = (...names) => {
      for (const n of names) { const i = head.indexOf(n); if (i >= 0) return i; }
      for (const n of names) { const i = head.findIndex(h => h.startsWith(n)); if (i >= 0) return i; }
      return -1;
    };
    const ci = { name: find('season', 'name'), start: find('starts', 'start', 'from', 'begins'), len: find('length', 'lasts', 'duration'), end: find('ends', 'end', 'finishes', 'finish', 'until') };
    if (ci.start < 0) throw new Error('format');
    const byStart = new Map();
    for (const r of rows.slice(1)) {
      const cell = i => (i >= 0 ? String(r[i] ?? '').trim() : '');
      const start = parseDate(cell(ci.start));
      if (!start) continue;
      const end = parseDate(cell(ci.end));
      byStart.set(start.key, { name: cell(ci.name).replace(/\s+/g, ' ').slice(0, 40), start, len: readLength(cell(ci.len)), end: end && end.t >= start.t ? end : null });
    }
    const list = [...byStart.values()].sort((a, b) => a.start.t - b.start.t);
    const out = [];
    let len = 12;
    list.forEach((row, i) => {
      len = row.len || len;
      const next = list[i + 1] ? list[i + 1].start : null;
      // Counted from the row's own date each time, so seasons starting on the 31st don't drift.
      for (let k = 0; out.length < 600; k++) {
        const start = k ? addMonths(row.start, k * len) : row.start;
        if (k && (start.t > upTo || (next && start.t >= next.t))) break;
        let end = fromT(addMonths(row.start, (k + 1) * len).t - DAY), how = 'length';
        if (!k && row.end) { end = row.end; how = 'date'; }
        if (next && end.t >= next.t) { end = fromT(next.t - DAY); how = 'next'; }
        out.push({ name: k ? '' : row.name, start, end, len, how, auto: k > 0 });
        if (how !== 'length') break;
      }
    });
    const used = new Set();
    out.forEach((x, i) => {
      let name = x.name || `Season ${i + 1}`;
      if (used.has(name.toLowerCase())) name = `${name} (${MON[x.start.m - 1]} ${x.start.y})`;
      used.add(name.toLowerCase());
      Object.assign(x, { name, n: i + 1, id: 's' + x.start.key, days: Math.round((x.end.t - x.start.t) / DAY) + 1 });
    });
    return out;
  }
  // Without a Seasons tab, each calendar year is a season.
  const yearSeasons = years => [...years].sort((a, b) => a - b).map((y, i) => ({ id: `y${y}`, year: y, name: String(y), n: i + 1, start: makeDate(y, 1, 1), end: makeDate(y, 12, 31), len: 12, how: 'year', auto: false, days: Math.round((Date.UTC(y + 1, 0, 1) - Date.UTC(y, 0, 1)) / DAY) }));
  // Seasons run up to today, or the latest game if one is dated later (but no more than a year ahead).
  const gameDay = g => g.date || g.after || g.before || null;
  const horizon = games => {
    const t = todayDate().t, latest = games.reduce((a, g) => Math.max(a, (gameDay(g) || { t: 0 }).t), 0);
    return Math.max(t, Math.min(t + 366 * DAY, latest));
  };

  // Each game goes in the season its finish date falls in, or the date above it for an undated one. A game still
  // being played belongs to the season going on now (it counts where it finishes), or by its start date during a
  // break. Each season's first and last finished games are marked for the season badges.
  function placeInSeasons(games, seasons) {
    const today = todayDate();
    const inSeason = d => seasons.find(x => x.start.t <= d.t && d.t <= x.end.t) || null;
    const now = inSeason(today);
    games.forEach(g => {
      g.season = g.live && now ? now : inSeason(gameDay(g) || today);
      g.sk = g.season ? g.season.id : null;
    });
    const done = games.filter(g => !g.live);
    const groups = new Map();
    done.forEach(g => {
      Object.assign(g, { seasonFirst: false, seasonLast: false, seasonSize: 0, seasonOver: false });
      if (g.sk == null) return;
      if (!groups.has(g.sk)) groups.set(g.sk, []);
      groups.get(g.sk).push(g);
    });
    groups.forEach(list => {
      const x = list[0].season;
      const over = x.end.t < today.t || done.some(g => g.season && g.season.start.t > x.end.t);
      list[0].seasonFirst = true; list[list.length - 1].seasonLast = true;
      list.forEach(g => { g.seasonSize = list.length; g.seasonOver = over; });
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
  const finishKey = r => (r.win ? 'W' : r.fixed ? `F${r.fixed}` : (r.score ?? 'none'));
  // Second place to a single winner, if their score is known and they're shown. Unknown otherwise, so a margin
  // is never measured against someone who finished lower.
  const runnerUp = g => { const r = g.rows.find(x => !x.win); return r && r.score != null && !r.hidden ? r : null; };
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
    // Otherwise the better finishing place, which already reflects scores, written places and ties.
    if (!a.place || !b.place) return null;
    return a.place < b.place ? 'w' : a.place > b.place ? 'l' : 't';
  }

  function trackRecords(p, g, r) {
    const rec = p.rec;
    if (r.win) {
      if (p.streak === 1) p.runStart = g;
      if (p.streak >= 2 && (!rec.run || p.streak > rec.run.v)) rec.run = { v: p.streak, from: p.runStart, g };
      if (g.days != null && (!rec.quick || g.days < rec.quick.v)) rec.quick = { v: g.days, g, faction: r.faction, vb: r.vb };
      if (r.winType === 'points' && r.score != null) {
        const ru = runnerUp(g);
        if (ru) {
          const margin = r.score - ru.score;
          if (!rec.margin || margin > rec.margin.v) rec.margin = { v: margin, g, faction: r.faction, vb: r.vb };
        }
      }
      if (g.date) {
        const key = `${g.date.y}-${pad(g.date.m)}`;
        inc(p.monthWins, key);
        const n = p.monthWins.get(key);
        if (!rec.month || n > rec.month.v) rec.month = { v: n, key, g };
      }
    } else if (r.score != null && (!rec.close || r.score > rec.close.v)) {
      rec.close = { v: r.score, g, faction: r.faction, vb: r.vb };
    }
  }

  // What each record is called, how it reads, and whether higher or lower wins.
  const RECORDS = [
    { id: 'margin', name: 'Biggest win', none: 'No points wins against a score yet', value: x => `Won by ${plural(x.v, 'point')}` },
    { id: 'quick', name: 'Quickest win', none: 'No wins with start and finish dates yet', lower: true, value: x => (x.v === 0 ? 'Won the same day' : `Won in ${plural(x.v, 'day')}`) },
    { id: 'run', name: 'Longest winning run', none: 'No back-to-back wins yet', value: x => `${x.v} wins in a row` },
    { id: 'month', name: 'Best month', none: 'No wins yet', value: x => plural(x.v, 'win') },
    { id: 'close', name: 'Closest call', none: 'No scored losses yet', value: x => `${plural(x.v, 'point')} without winning` },
    { id: 'reign', name: 'Longest time on top', none: 'No time on top yet', value: x => (x.v ? `${plural(x.v, 'day')} top of the table` : 'Top for less than a day') },
  ];
  const recordDetail = (id, x) => {
    if (id === 'month') { const [y, m] = x.key.split('-').map(Number); return `${MONTHS[m - 1]} ${y}`; }
    if (id === 'run') return `${fmtDate(x.from.date)} to ${fmtDate(x.g.date)}, ending with game ${x.g.id}`;
    if (id === 'reign') {
      const now = todayDate(), ongoing = x.open && x.to.t >= now.t;
      const yrs = x.from.y !== (ongoing ? now.y : x.to.y);
      const from = fmtDate(x.from) + (yrs ? ` ${x.from.y}` : '');
      return `${ongoing ? `Since ${from}` : `${from} to ${fmtDate(x.to)}${yrs ? ` ${x.to.y}` : ''}`}, going top after game ${x.g.id}`;
    }
    return `Game ${x.g.id}, ${fmtDate(x.g.date)}${x.faction ? `, as ${x.vb || factionInfo(x.faction).short}` : ''}`;
  };

  // Badges that count every season: Master of the Woodland and Centurion.
  function allTimeBadges(games) {
    const out = new Map();
    const seen = new Map();
    for (const g of games) for (const r of g.rows) {
      if (r.hidden) continue;
      if (!seen.has(r.player)) seen.set(r.player, { played: 0, won: new Set() });
      const s = seen.get(r.player);
      s.played++;
      if (r.win && r.faction) s.won.add(r.faction);
      if (!out.has(r.player)) out.set(r.player, {});
      const e = out.get(r.player);
      if (s.played >= 100 && !e.centurion) e.centurion = g;
      if (!e.master && FACTIONS.every(f => s.won.has(f.name))) e.master = g;
    }
    return out;
  }

  // endAt: where the view ends (today, or a finished season or year's last day), for a lead still running then.
  function analyse(games, allTime, endAt) {
    games.forEach((g, i) => { g.seq = i + 1; });
    const players = new Map();
    const P = name => {
      if (!players.has(name)) players.set(name, { name, played: 0, wins: 0, scores: [], points: 0, scored: 0, finishes: new Map(), fPlays: new Map(), fWins: new Map(), fLast: new Map(), fScores: new Map(), maps: new Set(), winTypes: { points: 0, dominance: 0, coalition: 0 }, results: [], streak: 0, bestStreak: 0, h2h: new Map(), badges: {}, games: [], rec: {}, runStart: null, monthWins: new Map(), mapWins: new Map(), dry: 0, top2Run: 0, lastRun: 0, secondRun: 0, prevLast: false, prevBeatenBy: [], behind: new Map(), secondTo: new Map() });
      return players.get(name);
    };
    // First time: note the game. A repeatable badge earned again in a later game adds to its count.
    const timeline = [];
    // What each game changed: table moves, badges earned and moments, for its page.
    const gameNotes = new Map();
    const noteFor = g => { if (!gameNotes.has(g.key)) gameNotes.set(g.key, { moves: [], badges: [], moments: [] }); return gameNotes.get(g.key); };
    const moment = (g, icon, html, extra, kind) => {
      timeline.push({ g, icon, html, extra: extra || '' });
      if (kind !== 'badge') noteFor(g).moments.push({ icon, html });
    };
    const earn = (p, id, g) => {
      const e = p.badges[id];
      let got = false;
      if (!e) { p.badges[id] = { game: g, last: g, count: 1 }; got = true; }
      else if (REPEATABLE.has(id) && e.last !== g) { e.count++; e.last = g; got = true; }
      if (got) noteFor(g).badges.push({ player: p.name, id, count: p.badges[id].count });
      if (got && TIMELINE_BADGES.has(id)) {
        const b = BADGES.find(x => x.id === id), n = p.badges[id].count;
        moment(g, id, `<b>${esc(p.name)}</b> earns ${esc(b.name)}${n > 1 ? ` <span class="times">×${n}</span>` : ''}`, b.desc, 'badge');
      }
    };
    // Group records as they're broken, and who's top of the table.
    const best = { margin: null, quick: null, run: 2, score: null };
    let leaders = '';

    // Head to head among a group of level players: games finished ahead of the others, less games finished behind.
    const h2hNet = (p, group) => group.reduce((sum, q) => {
      if (q === p) return sum;
      const h = p.h2h.get(q.name) || { w: 0, l: 0 };
      return sum + h.w - h.l;
    }, 0);
    // Standings at a moment, ranked the same way as the table: league score as shown, then head to head; still level shares a place.
    const standingsNow = () => {
      const list = [...players.values()].filter(p => p.scored > 0).map(p => ({ p, v: r1(leagueScore(p)) })).sort((a, b) => b.v - a.v);
      const ranks = new Map();
      for (let i = 0; i < list.length;) {
        let j = i;
        while (j + 1 < list.length && list[j + 1].v === list[i].v) j++;
        const group = list.slice(i, j + 1).map(x => x.p);
        const net = new Map(group.map(p => [p.name, group.length > 1 ? h2hNet(p, group) : 0]));
        group.sort((a, b) => net.get(b.name) - net.get(a.name));
        group.forEach((p, k) => ranks.set(p.name, k > 0 && net.get(p.name) === net.get(group[k - 1].name) ? ranks.get(group[k - 1].name) : i + k + 1));
        i = j + 1;
      }
      return { ranks, size: list.length, worst: list.length ? Math.max(...ranks.values()) : 0 };
    };
    const endReign = (p, to, open) => {
      const r = p.reignFrom; p.reignFrom = null;
      const v = Math.round((to.t - r.day.t) / DAY);
      if (!p.rec.reign || v > p.rec.reign.v) p.rec.reign = { v, g: r.g, from: r.day, to, open };
    };
    const tops = [];          // who was top after each game, for the Usurper title
    const fRun = new Map();   // faction picks and wins so far, for Underdog
    const today = new Date();
    for (const [gi, g] of games.entries()) {
      const before = standingsNow();
      const scoreBefore = new Map(g.rows.filter(r => !r.hidden).map(r => { const q = players.get(r.player); return [r.player, q && q.scored ? leagueScore(q) : null]; }));
      const lastPlace = Math.max(...g.rows.map(r => r.place || 0));
      const pointsWin = g.winners.length === 1 && g.winners[0].winType === 'points' && g.winners[0].score != null ? g.winners[0] : null;
      const ru = pointsWin ? runnerUp(g) : null;
      const margin = ru ? pointsWin.score - ru.score : null;
      // Lowest win rate so far among factions with at least 5 picks, before this game.
      const rated = [...fRun.entries()].filter(([, v]) => v.plays >= 5).map(([f, v]) => [f, v.wins / v.plays]);
      const lowest = rated.length >= 2 ? Math.min(...rated.map(x => x[1])) : null;
      const nextYear = gi < games.length - 1 ? games[gi + 1].year : null;
      const placed = g.seasonFirst !== undefined;
      const seasonStart = placed ? g.seasonFirst : gi === 0 || games[gi - 1].year !== g.year;
      const seasonOver = placed ? g.seasonLast && g.seasonOver : gi < games.length - 1 ? nextYear !== g.year : g.year != null && g.year < today.getFullYear();
      for (const r of g.rows) {
        if (r.hidden) continue;
        const p = P(r.player);
        p.played++; p.games.push(g);
        if (r.score != null) {
          p.scores.push(r.score);
          if (!p.fScores.has(r.faction)) p.fScores.set(r.faction, []);
          p.fScores.get(r.faction).push(r.score);
        }
        if (r.points != null) { p.points += r.points; p.scored++; inc(p.finishes, r.place); }
        inc(p.fPlays, r.faction); p.fLast.set(r.faction, g.seq);
        if (g.map) p.maps.add(g.map);
        p.results.push({ win: r.win, place: r.place, g });
        if (r.win) {
          p.wins++; inc(p.fWins, r.faction); p.winTypes[r.winType]++;
          p.streak++; p.bestStreak = Math.max(p.bestStreak, p.streak);
        } else p.streak = 0;
        trackRecords(p, g, r);
        if (p.wins >= 1) earn(p, 'first', g);
        if (seasonStart) earn(p, 'founder', g);
        if (r.winType === 'dominance') earn(p, 'dominance', g);
        if (r.winType === 'coalition') earn(p, 'coalition', g);
        if (r.win && p.streak % 3 === 0) earn(p, 'hattrick', g);
        if (r.win && p.fWins.get(r.faction) === 3) earn(p, 'specialist', g);
        if (p.fWins.size >= 5) earn(p, 'shapeshifter', g);
        if (FACTIONS.every(f => p.fPlays.has(f.name))) earn(p, 'tour', g);
        if (MAPS.every(m => p.maps.has(m))) earn(p, 'cartographer', g);
        if (p.played % 25 === 0) earn(p, 'regular', g);

        // Winning
        const info = factionInfo(r.faction);
        if (r.win) {
          if (r === pointsWin && margin === 1) earn(p, 'photo', g);
          if (r === pointsWin && margin >= 15) earn(p, 'steamroller', g);
          if (r.score >= 33) earn(p, 'overkill', g);
          if (p.prevLast) earn(p, 'comeback', g);
          if (p.dry >= 6) earn(p, 'drought', g);
          if (seasonStart) earn(p, 'firstblood', g);
          if (seasonOver) earn(p, 'closer', g);
          if (p.fPlays.get(r.faction) === 1) earn(p, 'freshface', g);
          if (lowest != null && rated.some(([f, v]) => f === r.faction && v === lowest)) earn(p, 'underdog', g);
          inc(p.mapWins, g.map || '');
          if (g.map && p.mapWins.get(g.map) === 3) earn(p, 'hometurf', g);
          if (g.days != null && g.days <= 1) earn(p, 'blitz', g);
          const beatenBy = p.prevBeatenBy;
          if (beatenBy.length === 2 && beatenBy[0] && beatenBy[0] === beatenBy[1] && g.rows.some(x => x.player === beatenBy[0])) earn(p, 'payback', g);
        }
        if (r.win && p.streak % 5 === 0) earn(p, 'unstoppable', g);
        if (p.winTypes.points && p.winTypes.dominance && p.winTypes.coalition) earn(p, 'triple', g);
        if (p.fPlays.get(r.faction) === 8) earn(p, 'comfort', g);
        const wonWith = [...p.fWins.keys()].map(factionInfo);
        if (wonWith.filter(f => f.type === 'militant').length >= 3) earn(p, 'militant', g);
        if (wonWith.filter(f => f.type === 'insurgent').length >= 3) earn(p, 'insurgent', g);
        if (FACTIONS.filter(f => f.set === 'base').every(f => p.fWins.has(f.name))) earn(p, 'basics', g);
        // A set is completed by the first win with its last faction.
        if (r.win && p.fWins.get(r.faction) === 1 && info.set !== 'base' && FACTIONS.filter(f => f.set === info.set).every(f => p.fWins.has(f.name))) earn(p, 'collector', g);
        if (MAPS.every(m => p.mapWins.has(m))) earn(p, 'wanderer', g);
        if (g.rows.length >= 5) earn(p, 'fullhouse', g);

        // Runs of finishes, for Steady hand and the tough-luck badges
        const last = g.rows.length >= 2 && r.place === lastPlace && !r.win;
        p.top2Run = r.place && r.place <= 2 ? p.top2Run + 1 : 0;
        p.lastRun = last ? p.lastRun + 1 : 0;
        p.secondRun = r.place === 2 && !r.win ? p.secondRun + 1 : 0;
        p.dry = r.win ? 0 : p.dry + 1;
        if (p.top2Run && p.top2Run % 5 === 0) earn(p, 'steady', g);
        if (p.lastRun && p.lastRun % 3 === 0) earn(p, 'spoon', g);
        if (p.secondRun && p.secondRun % 3 === 0) earn(p, 'bridesmaid', g);
        if (p.dry && p.dry % 10 === 0) earn(p, 'believing', g);
        if (ru && !r.win && r.place === ru.place && margin === 1) earn(p, 'soclose', g);
        if (r.place === 2 && !r.win && g.winners.length === 1 && !g.winners[0].hidden) {
          inc(p.secondTo, g.winners[0].player);
          if (p.secondTo.get(g.winners[0].player) % 3 === 0) earn(p, 'kingmaker', g);
        }
        g.rows.forEach(x => {
          if (x === r || x.hidden) return;
          const res = beats(x, r);
          if (res == null) return;
          p.behind.set(x.player, res === 'w' ? (p.behind.get(x.player) || 0) + 1 : 0);
          if (p.behind.get(x.player) && p.behind.get(x.player) % 5 === 0) earn(p, 'bogey', g);
        });
        p.prevLast = last;
        p.prevBeatenBy = [...p.prevBeatenBy, !r.win && g.winners.length === 1 && !g.winners[0].hidden ? g.winners[0].player : null].slice(-2);
      }
      vis(g).forEach(r => {
        if (!r.faction) return;
        if (!fRun.has(r.faction)) fRun.set(r.faction, { plays: 0, wins: 0 });
        const v = fRun.get(r.faction); v.plays++; if (r.win) v.wins++;
      });

      // Moments for the timeline
      const seen = g.winners.filter(w => !w.hidden);
      if (seasonStart) moment(g, 'founder', `${g.season && !g.season.year ? `${esc(g.season.name)} starts` : g.year ? `The ${g.year} season starts` : 'The first game'}${seen.length ? `: <b>${esc(listAnd(seen.map(w => w.player)))}</b> ${seen.length > 1 ? 'win' : 'wins'} game ${esc(g.id)}` : ` with game ${esc(g.id)}`}`);
      if ([10, 25, 50, 75, 100, 150, 200].includes(g.seq)) moment(g, 'regular', `${g.seq} games played ${state.year === 'all' ? 'in all' : `this ${periodNoun()}`}`);
      seen.forEach(w => { if (P(w.player).wins === 1 && !(seasonStart && g.seq === 1)) moment(g, 'first', `<b>${esc(w.player)}</b> gets ${state.year === 'all' ? 'their' : `their ${periodNoun()}'s`} first win, as ${esc(facShort(w))}`); });
      if (margin != null && !pointsWin.hidden) {
        if (best.margin != null && margin > best.margin && g.seq > 3) moment(g, 'steamroller', `Biggest win yet: <b>${esc(pointsWin.player)}</b> by ${plural(margin, 'point')}`);
        if (best.margin == null || margin > best.margin) best.margin = margin;
      }
      seen.forEach(w => {
        if (w.score != null && w.score > 30 && (best.score == null || w.score > best.score)) {
          if (best.score != null) moment(g, 'overkill', `Highest score yet: <b>${esc(w.player)}</b> with ${w.score}`);
          best.score = w.score;
        } else if (w.score != null && best.score == null) best.score = w.score;
        const run = P(w.player).streak;
        if (run > best.run && run >= 4) { moment(g, 'hattrick', `Longest winning run yet: <b>${esc(w.player)}</b>, ${run} in a row`); }
        if (run > best.run) best.run = run;
      });
      if (g.days != null && seen.length) {
        if (best.quick != null && g.days < best.quick && g.seq > 3) moment(g, 'blitz', `Quickest win yet: <b>${esc(listAnd(seen.map(w => w.player)))}</b> in ${took(g)}`);
        if (best.quick == null || g.days < best.quick) best.quick = g.days;
      }

      // Head to head from this game, then the table after it
      for (const a of g.rows) for (const b of g.rows) {
        if (a === b || a.hidden || b.hidden) continue;
        const res = beats(a, b);
        if (!res) continue;
        const h = P(a.player).h2h;
        if (!h.has(b.player)) h.set(b.player, { w: 0, l: 0, t: 0 });
        h.get(b.player)[res]++;
      }
      const after = standingsNow();
      noteFor(g).moves = g.rows.filter(r => !r.hidden).map(r => {
        const q = P(r.player);
        return { name: r.player, was: before.ranks.get(r.player) || null, now: after.ranks.get(r.player) || null, from: scoreBefore.get(r.player), to: q.scored ? leagueScore(q) : null };
      });
      const top = [...after.ranks].filter(([, rk]) => rk === 1).map(([n]) => n).sort();
      tops.push({ g, names: top });
      // Bottom of the table at some point from the 5th game on, for Comeback kid.
      if (g.seq >= 5 && after.worst > 1) after.ranks.forEach((rk, n) => { if (rk === after.worst) P(n).hitBottom = true; });
      if (top.length && (g.seq === 5 || (g.seq > 5 && top.join('|') !== leaders))) {
        const who = `<b>${esc(listAnd(top))}</b>`;
        moment(g, 'toptable', g.seq === 5
          ? (top.length > 1 ? `${who} are level at the top after five games` : `${who} leads the table after five games`)
          : (top.length > 1 ? `${who} are level at the top of the table` : `${who} goes top of the table`));
      }
      leaders = top.join('|');
      if (g.seq >= 5) after.ranks.forEach((rk, n) => { if (rk === 1) earn(P(n), 'toptable', g); });
      // Time on top of the table, from the 5th game on: from the day of the game that put them there to the day of
      // the one that didn't.
      const day = gameDay(g);
      if (g.seq >= 5 && day) players.forEach(p => {
        const top = after.ranks.get(p.name) === 1;
        if (top && !p.reignFrom) p.reignFrom = { day, g };
        else if (!top && p.reignFrom) endReign(p, day, false);
      });
      for (const r of g.rows) {
        if (r.hidden) continue;
        const p = P(r.player);
        const now = after.ranks.get(p.name), was = before.ranks.get(p.name);
        if (was && now && was - now >= 2) earn(p, 'climber', g);
        if (r.win && was && before.size >= 3 && was === before.worst && before.worst > 1) earn(p, 'giantslayer', g);
      }
    }

    // A lead still running counts up to the end of the view: today, or the last day of a finished season or year.
    const lastDay = games.reduce((d, g) => { const x = gameDay(g); return x && (!d || x.t > d.t) ? x : d; }, null);
    const closeAt = endAt && lastDay && endAt.t > lastDay.t ? endAt : lastDay;
    players.forEach(p => { if (p.reignFrom) endReign(p, closeAt || p.reignFrom.day, true); });

    // Ever present: played every game finished in a month with at least 4, once that month is over.
    const monthKey = g => (g.date ? `${g.date.y}-${pad(g.date.m)}` : null);
    const thisMonth = `${today.getFullYear()}-${pad(today.getMonth() + 1)}`;
    const byMonth = new Map();
    games.forEach(g => { const k = monthKey(g); if (k) { if (!byMonth.has(k)) byMonth.set(k, []); byMonth.get(k).push(g); } });
    byMonth.forEach((list, k) => {
      const over = k < thisMonth || games.some(g => monthKey(g) && monthKey(g) > k);
      if (!over || list.length < 4) return;
      const lastGame = list[list.length - 1];
      players.forEach(p => { if (list.every(g => g.rows.some(r => r.player === p.name))) earn(p, 'everpresent', lastGame); });
    });
    // Never missed one: played every game of a season that's finished (at least 5 games).
    const bySeason = new Map();
    const seasonKey = g => (g.seasonFirst !== undefined ? g.sk : g.year);
    games.forEach(g => { const k = seasonKey(g); if (k != null) { if (!bySeason.has(k)) bySeason.set(k, []); bySeason.get(k).push(g); } });
    bySeason.forEach((list, y) => {
      // A whole season, finished: in a view that only has part of one, it doesn't count.
      const f = list[0];
      const over = f.seasonFirst !== undefined ? f.seasonOver && list.length === f.seasonSize : y < today.getFullYear() || games.some(g => g.year > y);
      if (!over || list.length < 5) return;
      players.forEach(p => { if (list.every(g => g.rows.some(r => r.player === p.name))) earn(p, 'nevermissed', list[list.length - 1]); });
    });
    // All-time badges, worked out across every season.
    players.forEach(p => { const e = allTime && allTime.get(p.name); if (e) Object.entries(e).forEach(([id, game]) => [].concat(game).forEach(x => earn(p, id, x))); });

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
    games.forEach(g => vis(g).forEach(r => { const s = F(r.faction); s.plays++; if (r.win) s.wins++; inc(s.by, r.player); if (r.score != null) s.scores.push(r.score); }));
    const factions = [...fStats.values()].map(s => ({ ...s, rate: s.plays ? s.wins / s.plays : 0, avg: s.scores.length ? s.scores.reduce((a, b) => a + b, 0) / s.scores.length : null, topBy: argmax(s.by) }));

    // Faction matchups: when two factions are in the same game, which finished higher.
    const matchups = new Map();
    const mu = (a, b) => {
      if (!matchups.has(a)) matchups.set(a, new Map());
      const row = matchups.get(a);
      if (!row.has(b)) row.set(b, { w: 0, l: 0, t: 0 });
      return row.get(b);
    };
    games.forEach(g => vis(g).forEach(a => vis(g).forEach(b => {
      if (a === b || !a.faction || !b.faction || a.faction === b.faction) return;
      const res = beats(a, b);
      if (res) mu(a.faction, b.faction)[res]++;
    })));

    // Winning margins: points wins where the winner and at least one other player have a score.
    const margins = [];
    const winScores = [];
    games.forEach(g => {
      if (g.winners.length !== 1) return;
      const w = g.winners[0];
      if (w.winType !== 'points' || w.score == null || w.hidden) return;
      winScores.push(w.score);
      const ru = runnerUp(g);
      if (ru) margins.push({ g, winner: w, runner: ru, v: w.score - ru.score });
    });

    // Maps
    const mapStats = new Map(MAPS.map(m => [m, { name: m, games: 0, winners: new Map(), wf: new Map() }]));
    games.forEach(g => {
      if (!g.map) return;
      if (!mapStats.has(g.map)) mapStats.set(g.map, { name: g.map, games: 0, winners: new Map(), wf: new Map() });
      const s = mapStats.get(g.map); s.games++;
      g.winners.forEach(w => { if (!w.hidden) { inc(s.winners, w.player); inc(s.wf, w.faction); } });
    });
    const maps = [...mapStats.values()].map(s => ({ ...s, topPlayer: argmax(s.winners), topFaction: argmax(s.wf) }));

    // Running wins, game by game
    const series = new Map([...players.keys()].map(n => [n, [0]]));
    games.forEach(g => series.forEach((arr, n) => arr.push(arr[arr.length - 1] + (g.rows.some(r => r.player === n && r.win) ? 1 : 0))));

    const winTypeTotals = { points: 0, dominance: 0, coalition: 0 };
    games.forEach(g => { if (g.winType && g.winners.some(w => !w.hidden)) winTypeTotals[g.winType]++; });
    let top = null;
    games.forEach(g => g.rows.forEach(r => { if (r.score != null && !r.hidden && (!top || r.score > top.r.score)) top = { g, r }; }));
    const months = new Map();
    games.forEach(g => { if (g.date) inc(months, `${g.date.y}-${pad(g.date.m)}`); });
    const recentBadges = [];
    const inView = new Set(games);
    players.forEach(p => Object.entries(p.badges).forEach(([id, e]) => { if (inView.has(e.last)) recentBadges.push({ p, id, g: e.last, count: e.count }); }));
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
    const inViewTl = new Set(games);
    const tl = timeline.filter(x => inViewTl.has(x.g)).sort((a, b) => a.g.seq - b.g.seq);
    const model = { margins };
    return { goty: gameOfTheYear(model), tops, timeline: tl, gameNotes, games, players, board, ranked: board.filter(p => p.rank), tieNotes, factions, matchups, margins, winScores, maps, series, winTypeTotals, top, months, recentBadges, records };
  }

  /* ---------- State ---------- */
  const state = { all: [], live: [], years: [], year: null, seasons: [], realSeasons: false, seasonsCsv: null, seasonError: null, seasonNote: null, summaries: null, colours: new Map(), model: null, source: null, at: 0, error: null, loading: false, filters: { player: '', faction: '', map: '' }, intro: true, scroll: {}, lastHash: '', open: new Set() };
  const M = () => state.model;
  const me = () => { const n = store.get(STORE.me); return n && state.colours.has(n) ? n : null; };
  const colour = n => state.colours.get(n) || '#9CA3A0';
  // Everyone the app knows: by standings when there are results, then config.js, then anyone else in the sheet.
  const knownPlayers = () => [...new Set([...(M() ? M().board.map(p => p.name) : []), ...CONFIG_PLAYERS, ...[...state.colours.keys()].sort()])];
  // What the app is showing: 'all', a year (a number), or a season from the Seasons tab ('s' and its start date).
  const isSeasonId = v => typeof v === 'string' && v[0] === 's';
  const seasonById = id => state.seasons.find(x => x.id === id) || null;
  const periodKind = (v = state.year) => (v === 'all' ? 'all' : isSeasonId(v) ? 'season' : 'year');
  const periodLabel = (v = state.year) => (v === 'all' ? 'All time' : isSeasonId(v) ? (seasonById(v) || { name: 'Season' }).name : String(v));
  // "the season" in a sentence, or "the year" once seasons aren't calendar years.
  const periodNoun = (v = state.year) => (periodKind(v) === 'year' && state.realSeasons ? 'year' : 'season');
  // A game still being played shows in the current year too, wherever it started.
  const inPeriod = (g, v = state.year) => v === 'all' || (isSeasonId(v) ? g.sk === v : g.year === v || (g.live && v === new Date().getFullYear()));
  const readPeriod = raw => (raw === 'all' ? 'all' : isSeasonId(raw) ? raw : Number(raw));
  const periodExists = v => (isSeasonId(v) ? state.realSeasons && !!seasonById(v) : state.years.includes(v));
  const yearLabel = () => (state.year === 'all' ? 'all time' : periodLabel());
  const gotyName = (v = state.year) => (v === 'all' ? 'Game of all time' : periodKind(v) === 'season' ? 'Game of the season' : 'Game of the year');
  // A season that runs over New Year shows years alongside months.
  const spansYears = (v = state.year) => { const x = isSeasonId(v) && seasonById(v); return !!x && x.start.y !== x.end.y; };
  // The months a view covers, for its bar charts: a year's twelve, or each month of a season.
  function periodMonths(v = state.year) {
    if (v === 'all') return null;
    if (isSeasonId(v)) {
      const x = seasonById(v), out = [];
      if (!x) return [];
      for (let d = makeDate(x.start.y, x.start.m, 1); d && d.t <= x.end.t && out.length < 120; d = addMonths(d, 1)) out.push({ y: d.y, m: d.m });
      return out;
    }
    return MONTHS.map((_, i) => ({ y: v, m: i + 1 }));
  }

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

  // Opens on the season going on now, or the latest one with games; without seasons, on this year if it has games,
  // otherwise the latest year that does.
  function defaultYear() {
    const now = new Date().getFullYear();
    if (OPEN_ON === 'all') return 'all';
    if (typeof OPEN_ON === 'number') return OPEN_ON;
    if (state.realSeasons) {
      const t = todayDate().t;
      const cur = state.seasons.find(x => x.start.t <= t && t <= x.end.t);
      if (cur) return cur.id;
      const latest = [...state.seasons].reverse().find(x => state.all.some(g => g.sk === x.id));
      if (latest) return latest.id;
    }
    return state.years.includes(now) ? now : (state.years[0] ?? now);
  }

  // Where a view ends for anything still running: today, or the last day of a finished season or year.
  function periodEnd(v = state.year) {
    const t = todayDate();
    if (v === 'all') return t;
    const end = isSeasonId(v) ? (seasonById(v) || {}).end : makeDate(v, 12, 31);
    return end && end.t < t.t ? end : t;
  }

  // Bottom of a season's table: the lowest place, when not everyone shares the top.
  const bottomOf = m => { const worst = Math.max(0, ...m.ranked.map(p => p.rank)); return m.ranked.length > 1 && worst > 1 ? m.ranked.filter(p => p.rank === worst).map(p => p.name) : []; };
  // Everyone level on the highest number, unless it's everyone.
  const mostOf = (list, f) => {
    const top = Math.max(...list.map(f));
    const best = list.filter(p => f(p) === top);
    return list.length > 1 && best.length < list.length && top > 0 ? best.map(p => p.name) : [];
  };
  // End-of-season badges, from every finished season and earned on its last game:
  // Crowned for each crown, Back to back for two running (a season with no games doesn't break a run), Dynasty at the
  // third; Comeback kid for a crown after being bottom; Moral victory for the best average score without the crown;
  // Party animal for the most games; Spooned for finishing bottom; Bottled it for the longest spell on top without the crown.
  function addCrownBadges(map) {
    const count = new Map();
    let prev = [];
    const give = (n, id, g, once) => {
      if (!map.has(n)) map.set(n, {});
      const e = map.get(n);
      if (once) { if (!e[id]) e[id] = g; } else (e[id] = e[id] || []).push(g);
    };
    seasonSummaries().filter(v => v.status === 'done' && v.games.length).forEach(v => {
      const last = v.games[v.games.length - 1], names = v.champs.map(p => p.name), m = v.m;
      names.forEach(n => {
        give(n, 'crowned', last);
        if (prev.includes(n)) give(n, 'backtoback', last);
        count.set(n, (count.get(n) || 0) + 1);
        if (count.get(n) === 3) give(n, 'dynasty', last, true);
        if (m.players.get(n).hitBottom) give(n, 'comeback_kid', last);
      });
      prev = names;
      const rated = m.board.filter(p => p.scores.length >= 3);
      mostOf(rated, p => p.avgScore).filter(n => !names.includes(n)).forEach(n => give(n, 'moral', last));
      mostOf(m.board, p => p.played).forEach(n => give(n, 'party', last));
      bottomOf(m).forEach(n => give(n, 'spooned', last));
      mostOf(m.board, p => (p.rec.reign ? p.rec.reign.v : 0)).filter(n => !names.includes(n)).forEach(n => give(n, 'bottled', last));
    });
    return map;
  }

  // Titles that show next to names: last season's champion and bottom, and anyone who has knocked the champion off
  // the top of the current table and is still there.
  function titlesNow() {
    const out = new Map();
    if (!TITLES_ON) return out;
    const add = (n, t) => { if (!out.has(n)) out.set(n, []); if (!out.get(n).includes(t)) out.get(n).push(t); };
    const list = seasonSummaries();
    const last = [...list].reverse().find(v => v.status === 'done' && v.champs.length);
    if (!last) return out;
    const champs = last.champs.map(p => p.name);
    champs.forEach(n => add(n, 'champ'));
    bottomOf(last.m).forEach(n => add(n, 'spoon'));
    const now = list.find(v => v.status === 'now' && v.m);
    if (now) {
      let held = [];
      now.m.tops.forEach((t, i) => {
        if (t.g.seq < 5) return;
        const before = i ? now.m.tops[i - 1].names : [];
        if (before.some(n => champs.includes(n)) && !t.names.some(n => champs.includes(n))) held = t.names.filter(n => !champs.includes(n));
        else held = held.filter(n => t.names.includes(n));
      });
      held.forEach(n => add(n, 'usurper'));
    }
    return out;
  }
  // Titles show in views of now: the season or year going on, or all time.
  function showTitles() {
    if (!TITLES_ON) return false;
    if (state.year === 'all') return true;
    const t = todayDate();
    if (isSeasonId(state.year)) { const x = seasonById(state.year); return !!x && x.start.t <= t.t && t.t <= x.end.t; }
    return state.year === t.y;
  }
  const TITLE = { champ: ['Defending champion', 'crown'], spoon: ['Spoon holder', 'spooned'], usurper: ['Usurper', 'giantslayer'] };
  const titlePills = name => (showTitles() ? (titlesNow().get(name) || []).map(id => `<span class="ttl ttl-${id}">${ICON[TITLE[id][1]]}${TITLE[id][0]}</span>`).join('') : '');

  function applyYear() {
    const games = state.all.filter(g => inPeriod(g));
    state.live = games.filter(g => g.live);
    state.model = analyse(games.filter(g => !g.live), addCrownBadges(allTimeBadges(state.all.filter(g => !g.live))), periodEnd());
    state.filters = { player: '', faction: '', map: '' };
  }

  function setData(csv, at, source) {
    try {
      state.all = buildGames(parseCSV(csv || ''));
      state.years = [...new Set(state.all.map(g => g.year).filter(y => y != null))].sort((a, b) => b - a);
      setSeasons();
      state.colours = assignColours([...new Set([...CONFIG_PLAYERS, ...state.all.flatMap(g => g.rows.filter(r => !r.hidden).map(r => r.player))])].sort());
      checkYear();
      applyYear();
      state.source = source; state.at = at;
      if (state.error === 'format') state.error = null;
    } catch (e) {
      state.error = 'format';
    }
  }

  // Keeps what's showing if it still exists after new data comes in; otherwise goes back to the default.
  function checkYear() {
    if (state.year == null || (state.year !== 'all' && !periodExists(state.year) && state.year !== defaultYear())) state.year = defaultYear();
  }

  // Seasons from the Seasons tab if it has any, otherwise calendar years, and each game placed in one.
  function setSeasons() {
    let seasons = [];
    state.seasonNote = null;
    if (state.seasonsCsv != null) {
      try {
        seasons = buildSeasons(parseCSV(state.seasonsCsv), horizon(state.all));
        if (!seasons.length) state.seasonNote = 'empty';
      } catch { state.seasonNote = 'format'; }
    }
    state.realSeasons = seasons.length > 0;
    state.seasons = state.realSeasons ? seasons : yearSeasons(state.years);
    placeInSeasons(state.all, state.seasons);
    state.summaries = null;
  }

  // One picker for seasons, years and all time. Seasons appear once they've started.
  function yearPicker() {
    const years = [...state.years];
    if (typeof state.year === 'number' && !years.includes(state.year)) years.push(state.year);
    years.sort((a, b) => b - a);
    const opt = (v, label) => `<option value="${esc(v)}"${v === state.year ? ' selected' : ''}>${esc(label)}</option>`;
    if (!state.realSeasons) return `<select class="chip year" data-year aria-label="Season">${years.map(y => opt(y, y)).join('')}${opt('all', 'All time')}</select>`;
    const t = todayDate().t;
    const shown = state.seasons.filter(x => x.id === state.year || state.all.some(g => g.sk === x.id) || (x.start.t <= t && t <= x.end.t)).reverse();
    return `<select class="chip year" data-year aria-label="Season or year">${shown.length ? `<optgroup label="Seasons">${shown.map(x => opt(x.id, x.name)).join('')}</optgroup>` : ''}${years.length ? `<optgroup label="Years">${years.map(y => opt(y, y)).join('')}</optgroup>` : ''}${opt('all', 'All time')}</select>`;
  }

  // One published sheet as text. A page instead of data, or a link that's refused, means it isn't a published CSV.
  async function fetchCsv(url) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 15000);
    try {
      const res = await fetch(url + (url.includes('?') ? '&' : '?') + 'v=' + Date.now(), { cache: 'no-store', signal: ctrl.signal });
      if (!res.ok) throw new Error(res.status >= 400 && res.status < 500 ? 'not-csv' : 'http');
      const text = await res.text();
      if (/^\s*</.test(text)) throw new Error('not-csv');
      return text;
    } finally { clearTimeout(timer); }
  }

  async function load() {
    if (DEMO) { state.seasonsCsv = window.LEDGER_DEMO_SEASONS || null; setData(window.LEDGER_DEMO_CSV || '', Date.now(), 'demo'); render(); return; }
    // A link that isn't a web address can't be a published sheet: say so, rather than blaming the connection.
    if (!/^https?:\/\//i.test(CSV_URL)) { state.error = 'not-csv'; render(); return; }
    const seasonsLink = /^https?:\/\//i.test(SEASONS_URL);
    if (!state.model) {
      try {
        const c = JSON.parse(store.get(STORE.data) || 'null');
        if (c && c.csv) { if (seasonsLink) state.seasonsCsv = store.get(STORE.seasons); setData(c.csv, c.at, 'cache'); }
      } catch { /* ignore a bad cache */ }
      if (state.model) render();
    }
    state.loading = true; paintRefresh();
    const [games, seasons] = await Promise.allSettled([fetchCsv(CSV_URL), seasonsLink ? fetchCsv(SEASONS_URL) : Promise.resolve(null)]);
    // The Seasons tab: what came back, or the last copy that did when the connection failed.
    if (!SEASONS_URL) { state.seasonsCsv = null; state.seasonError = null; }
    else if (!seasonsLink) { state.seasonsCsv = null; state.seasonError = 'not-csv'; }
    else if (seasons.status === 'fulfilled') { state.seasonsCsv = seasons.value; state.seasonError = null; store.set(STORE.seasons, seasons.value); }
    else if (seasons.reason && seasons.reason.message === 'not-csv') { state.seasonsCsv = null; state.seasonError = 'not-csv'; }
    else { state.seasonError = 'offline'; if (state.seasonsCsv == null) state.seasonsCsv = store.get(STORE.seasons); }
    if (games.status === 'fulfilled') {
      const text = games.value;
      setData(text, Date.now(), 'live');
      if (state.error !== 'format') { store.set(STORE.data, JSON.stringify({ csv: text, at: state.at })); state.error = null; }
    } else {
      state.error = games.reason && games.reason.message === 'not-csv' ? 'not-csv' : 'offline';
      // Games from the saved copy, with whatever seasons are known now.
      if (state.all.length) { setSeasons(); checkYear(); applyYear(); }
    }
    state.loading = false;
    render();
  }

  /* ---------- Shared pieces ---------- */
  // A few clearings joined by dotted paths, like the board, drawn faintly behind a page title.
  const TRAILS = [
    [[150, 22, 10], [198, 46, 7], [116, 62, 7], [172, 78, 6]],
    [[128, 26, 8], [178, 16, 10], [206, 60, 7], [150, 74, 8]],
    [[166, 14, 7], [130, 46, 9], [192, 58, 8], [104, 76, 6]],
    [[140, 32, 9], [198, 22, 7], [178, 74, 8], [116, 78, 6]],
  ];
  const TRAIL_LINKS = [[0, 1], [0, 2], [1, 3], [2, 3]];
  function trail(n) {
    const pts = TRAILS[n % TRAILS.length];
    const lines = TRAIL_LINKS.map(([a, b]) => `<line x1="${pts[a][0]}" y1="${pts[a][1]}" x2="${pts[b][0]}" y2="${pts[b][1]}"/>`).join('');
    const rings = pts.map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}"/>`).join('');
    return `<svg class="trail" viewBox="0 0 220 90" aria-hidden="true"><g class="tl-paths">${lines}</g><g class="tl-rings">${rings}</g></svg>`;
  }
  const tok = (name, size = '') => `<span class="tok ${size}" style="--c:${colour(name)}" aria-hidden="true">${esc(String(name).trim().charAt(0).toUpperCase())}</span>`;
  const ftok = (faction, size = '') => {
    const f = factionInfo(faction);
    return `<span class="ftok ${size}${isLight(f.color) ? ' dark' : ''}" style="--c:${f.color}" title="${esc(f.name)}" aria-hidden="true">${esc(f.mono)}</span>`;
  };
  // Each map's badge has a small picture, so it can't be mistaken for a player's letter.
  const MAP_ICONS = {
    Autumn: '<path d="M6 18c0-7 5-12 13-12 0 8-5 13-12 13"/><path d="M6 18l7-7"/>',
    Winter: '<path d="M12 3v18M4.2 7.5l15.6 9M4.2 16.5l15.6-9"/>',
    Lake: '<path d="M3 9c3-2 6 2 9 0s6 2 9 0M3 15c3-2 6 2 9 0s6 2 9 0"/>',
    Mountain: '<path d="M2.5 19l6.5-11 4 6 3-4 5.5 9z"/>',
    Marsh: '<path d="M6 20c0-5 1-9 3-12M12 20V6M18 20c0-5-1-9-3-12M4 20h16"/>',
    Gorge: '<path d="M3 6h5l4 12 4-12h5"/>',
  };
  const mtok = map => {
    const c = MAP_COLOURS[map] || '#7A8077';
    const inner = MAP_ICONS[map] ? svg(MAP_ICONS[map], 2.2) : esc(String(map).charAt(0).toUpperCase());
    return `<span class="ftok mtok${isLight(c) ? ' dark' : ''}" style="--c:${c}" title="${esc(map)}" aria-hidden="true">${inner}</span>`;
  };
  // A player's last few results as small circles with the place they finished; gold is a win.
  const formDots = list => `<span class="fmini" role="img" aria-label="Last ${list.length}: ${list.map(x => (x.win ? 'won' : x.place ? ordinal(x.place) : 'no place')).join(', ')}">${list.map(x => `<i class="${x.win ? 'w' : x.place === 2 ? 'p2' : ''}">${x.win ? 1 : x.place || '–'}</i>`).join('')}</span>`;
  const you = n => (n === me() ? ' (you)' : '');
  // A winner with a score shows the score with how they won under it; a dominance win has no score, so it shows a pill.
  const resultLabel = r => (r.win
    ? (r.score != null ? `<span class="wres"><span class="score">${esc(r.score)}</span><span class="wl">${esc(WIN_LABEL[r.winType])} win</span></span>` : `<span class="pill win">${esc(WIN_LABEL[r.winType])} win</span>`)
    : r.score != null && !r.hidden ? `<span class="score">${esc(r.score)}</span>` : '<span class="pill">–</span>');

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
    if (state.source === 'demo') return CSV_URL
      ? '<p class="banner">These are sample games. Set <b>useSheet</b> to true in <b>config.js</b> to show your own.</p>'
      : '<p class="banner">These are sample games. Add your Google Sheet link to <b>config.js</b> to show your own.</p>';
    if (state.error === 'not-csv') return '<p class="banner err">The sheet link isn\'t sending game data. In Google Sheets, use File, Share, Publish to web, choose the Games sheet and CSV, then paste that link into config.js.</p>';
    if (state.error === 'format') return '<p class="banner err">The sheet\'s first row needs at least the headings Game and Player, alongside Started, Finished, Faction, Result, Score, Map, Deck and Notes.</p>';
    if (state.error === 'offline' && state.model) return `<p class="banner">Couldn't reach the sheet, so these are the results from ${esc(updatedText().replace('Updated ', '').replace(/^just now$/, 'a moment ago'))}.</p>` + seasonBanner();
    return seasonBanner();
  }
  function seasonBanner() {
    if (!SEASONS_URL || !state.all.length) return '';
    if (state.seasonError === 'not-csv') return '<p class="banner err">The seasons link isn\'t sending season data. In Google Sheets, use File, Share, Publish to web, choose the Seasons sheet and CSV, then paste that link into config.js as seasonsUrl. Until then, each year is a season.</p>';
    if (state.seasonNote === 'format') return '<p class="banner err">The Seasons sheet\'s first row needs the headings Season, Starts, Length and Ends. Until then, each year is a season.</p>';
    if (state.seasonNote === 'empty') return '<p class="banner">The Seasons sheet has no start dates yet, so each year is a season for now.</p>';
    if (state.seasonError === 'offline' && !state.realSeasons && state.error !== 'offline') return '<p class="banner">Couldn\'t reach the Seasons sheet, so each year is a season for now.</p>';
    return '';
  }

  function emptyState() {
    if (state.error === 'not-csv' || state.error === 'format') return '<div class="empty"><h2>Nothing to show yet</h2><p>Once the sheet link above is fixed, your games will appear here.</p></div>';
    if (state.error === 'offline') return '<div class="empty"><h2>No games to show yet</h2><p>Connect to the internet and refresh to load the season.</p></div>';
    if (state.live.length) return '<div class="empty"><h2>No results yet</h2><p>They appear once a game has a winner. Games in progress are on the Games tab.</p></div>';
    const other = otherPeriod();
    if (state.all.length && other != null) return `<div class="empty"><h2>No ${esc(yearLabel())} games yet</h2><p>They'll appear here once they're in the sheet.</p><button class="btn ghost" style="width:auto;margin-top:16px" data-act="year" data-y="${esc(other)}">See ${esc(periodLabel(other))}</button></div>`;
    return `<div class="empty"><h2>No games yet</h2><p>Add your first game to the sheet and it'll appear here.</p></div>`;
  }

  // Another season (or year) with games, for an empty view to point to.
  function otherPeriod() {
    if (periodKind() === 'season') {
      const x = [...state.seasons].reverse().find(v => v.id !== state.year && state.all.some(g => g.sk === v.id));
      if (x) return x.id;
    }
    return state.years.find(y => y !== state.year) ?? null;
  }

  /* ---------- Home ---------- */
  function viewHome() {
    const m = M();
    const head = `<header class="lt"><div><h1>Crown of the Woods</h1><p class="sub">${state.all.length ? yearPicker() + ' ' : ''}<span id="updated">${esc(updatedText())}</span></p></div>
      <div style="display:flex;gap:8px"><button class="iconbtn" data-act="who" aria-label="Choose whose phone this is">${ICON.person}</button>${DEMO ? '' : `<button class="iconbtn${state.loading ? ' spin' : ''}" data-act="refresh" aria-label="Refresh">${ICON.refresh}</button>`}</div></header>`;
    if (!m) return head + banner() + (state.loading ? '' : askWho() + emptyState());
    if (!m.games.length) return head + banner() + askWho() + seasonStrip() + inProgress() + (state.live.length ? '<div class="empty"><h2>No results yet</h2><p>Standings appear here once a game has a winner.</p></div>' : emptyState());
    return head + banner() + askWho() + seasonStrip() + leaderLine() + podium() + myCard() + inProgress() + standings() + lastGame() + recentBadges();
  }

  function liveItem(g) {
    const d = dayOf(g);
    return `<a class="gitem" href="${link('game', g.key)}"><span class="gno">${esc(g.id)}<small>Game</small></span>
      <span><span class="win"><span class="pill live">In progress</span></span><div class="pairs">${vis(g).map(r => `<span class="pair">${tok(r.player, 's')}<span>${esc(r.player === me() ? 'You' : r.player)}</span>${ftok(r.faction, 's')}</span>`).join('')}</div></span>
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
        ${p.rank === 1 ? `<span class="crown">${ICON.crown}</span>` : ''}<span class="ring">${tok(p.name, spots[i].size)}</span><span class="nm">${esc(p.name)}</span><span class="wn">${fmt1(p.league)}</span></a>`).join('');
    return `<div class="podium${state.intro ? ' intro' : ''}"><svg class="paths" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
      <g stroke="rgba(240,242,232,.24)" stroke-width="1.6" stroke-dasharray="2 6" stroke-linecap="round" fill="none">${lines}</g>
      <g fill="rgba(240,242,232,.14)">${dots}</g></svg>${clearings}</div>`;
  }

  function myCard() {
    const n = me();
    const p = n && M().players.get(n);
    if (!p) return '';
    const nextBadge = PROUD.find(b => !p.badges[b.id] && !b.allTime);
    return `<section class="sec"><h2>Your ${periodNoun()}</h2><a class="card padded" style="display:block" href="${link('player', n)}">
      <div style="display:flex;align-items:center;gap:14px">${tok(n, 'l')}<div style="flex:1;min-width:0"><div style="font-family:var(--serif);font-size:19px;font-weight:600;line-height:1.2">${cap(SCORE_WORD)} ${fmt1(p.league)}</div>
      <div style="color:var(--ink2);font-size:14px;margin-top:2px">${cap(rankText(p))}, ${fmt1(p.avgPoints)} points a game, ${plural(p.wins, 'win')}</div><div style="margin-top:6px">${formDots(p.form)} <span style="color:var(--ink3);font-size:12.5px;margin-left:4px">last five</span></div></div></div>
      ${nextBadge ? `<p style="margin:12px 0 0;color:var(--ink2);font-size:14px">Next badge: <b style="color:var(--ink)">${esc(nextBadge.name)}</b>. ${esc(nextBadge.desc)}.</p>` : ''}</a></section>`;
  }

  const standingRow = (p, titled) => `<li><a class="row" href="${link('player', p.name)}">
      <span class="rank">${p.rank || '–'}</span>
      <span class="who">${tok(p.name)}<span><span class="nm">${esc(p.name)}${p.name === me() ? ' <span class="pill" style="font-size:11px;padding:1px 7px">You</span>' : ''}${titled === true ? titlePills(p.name) : ''}</span><br><span class="meta">${plural(p.wins, 'win')}, ${fmt1(p.avgPoints)} a game</span><span class="formline">${formDots(p.form)}</span></span></span>
      <span class="num"><b>${fmt1(p.league)}</b><span>${GHOST ? 'score' : 'pts a game'}</span></span></a></li>`;
  function standings() {
    const m = M();
    const row = p => standingRow(p, true);
    const rule = `${PTS.map(fmtPts).join(', ')} points for ${PTS.length === 4 ? '1st to 4th' : `1st to ${ordinal(PTS.length)}`} in each game.${GHOST ? ` The score is your average, with everyone starting on ${plural(GHOST, 'game')} of ${fmtPts(BASE)} points.` : ' Ranked by average points a game.'}`;
    const notes = m.tieNotes.length ? `<p class="hint tie-note">${m.tieNotes.map(esc).join(' ')}</p>` : '';
    return `<section class="sec"><h2>Standings</h2><p class="hint">${rule}</p><p class="hlinks"><a class="slink" href="#/points">How scoring works</a><a class="slink" href="#/setup">${ICON.cards}Game setup</a></p><div class="card"><ol class="rows">${m.ranked.map(row).join('')}</ol></div>${notes}</section>`;
  }

  // A short page explaining the table, linked from the standings.
  function viewPoints() {
    const sizes = [...new Set([PTS.length, 2, 3, 4, 5, 6])].sort((a, b) => a - b);
    const table = sizes.map(n => `<div class="kv"><span>${n} players</span><span class="val">${Array.from({ length: n }, (_, i) => fmtPts(pointsFor(i + 1, n))).join(', ')}</span></div>`).join('');
    return `<a class="back" href="#/home">${ICON.back}Home</a><header class="lt" style="margin-top:4px">${trail(2)}<div><h1>How the table works</h1></div></header>
      <div class="card padded"><p style="margin:0 0 10px">Every finished game gives each player points for where they finished. The table ranks everyone by their average points a game, so playing more games doesn't help or hurt you.</p>
      <p style="margin:0 0 10px">Players who finish level share the points for the places they cover. Two coalition winners in a four-player game each get ${fmtPts((pointsFor(1, 4) + pointsFor(2, 4)) / 2)}, for example.</p>
      <p style="margin:0 0 10px">If players are level on score, as shown to one decimal place, whoever has finished ahead of the other more often in games they've both played goes higher. If that's level too, they share the place.</p>
      <p style="margin:0">Wins, win rate and everything else are still on each player's page.</p></div>
      ${GHOST ? `<section class="sec"><h2>The league score</h2><div class="card padded">
        <p style="margin:0 0 10px">Everyone starts the season as if they'd already played ${plural(GHOST, 'game')} and scored ${fmtPts(BASE)}, an average result, in each. Your real games are added on top:</p>
        <p class="formula">(your points + ${fmtPts(GHOST * BASE)}) ÷ (your games + ${GHOST})</p>
        <p style="margin:0 0 10px">So one lucky win only nudges you up and one bad game only nudges you down, and a guest who wins their only game doesn't jump above someone who's played all season. The made-up games matter less with every real one.</p>
        ${ghostExamples()}</div></section>` : ''}
      <section class="sec"><h2>Points by finishing place</h2><p class="hint">From 1st place down. 1st and last always get the same points, and the places between are spread evenly.</p><div class="card">${table}</div></section>
      <p class="hlinks" style="margin-top:18px"><a class="slink" href="#/setup">${ICON.cards}Game setup</a></p>`;
  }

  // Each player's finish: name (with how they won), faction, then their score with the league points under it.
  function gameResults(g) {
    return vis(g).map(r => `<a class="result${r.win ? ' won' : ''}" href="${link('player', r.player)}"><span class="place">${r.place}</span>${tok(r.player)}
      <span><span class="nm" style="font-weight:600">${esc(r.player)}${esc(you(r.player))}</span>${r.win ? `<span class="wtag">${esc(WIN_LABEL[r.winType])} win</span>` : ''}<span class="fac">${ftok(r.faction, 's')}${esc(facName(r))}</span></span>
      <span class="gsc">${r.score != null ? `<b>${esc(r.score)}</b>` : ''}${r.points != null ? `<small>${fmtPts(r.points)} pts</small>` : ''}</span></a>`).join('');
  }

  // What a game changed: who moved in the table, records and other moments, and badges earned.
  function gameChanges(g) {
    const n = M() && M().gameNotes.get(g.key);
    if (!n) {
      const home = periodKind() === 'season' && g.sk ? g.sk : g.year;
      return home != null && state.year !== 'all' && !inPeriod(g)
        ? `<section class="sec"><h2>After this game</h2><div class="card padded"><p class="hint" style="margin:0 0 12px">This game is from ${esc(periodLabel(home))}, and the app is showing ${esc(periodLabel())}.</p><button class="btn ghost" style="margin:0" data-act="year" data-y="${esc(home)}">Show ${esc(periodLabel(home))}</button></div></section>`
        : '';
    }
    const order = new Map(vis(g).map((r, i) => [r.player, i]));
    const moves = [...n.moves].filter(x => order.has(x.name)).sort((a, b) => order.get(a.name) - order.get(b.name)).map(x => {
      const what = !x.now ? 'Not in the table yet'
        : !x.was ? `Into the table at ${ordinal(x.now)}`
          : x.now < x.was ? `Up to ${ordinal(x.now)}` : x.now > x.was ? `Down to ${ordinal(x.now)}` : `Stays ${ordinal(x.now)}`;
      const dir = x.was && x.now ? (x.now < x.was ? 'up' : x.now > x.was ? 'down' : '') : '';
      const d = x.from != null && x.to != null ? Math.round((x.to - x.from) * 10) / 10 : null;
      return `<a class="mv" href="${link('player', x.name)}">${tok(x.name, 's')}<span><span class="nm">${esc(x.name)}${esc(you(x.name))}</span><span class="mv-what ${dir}">${dir ? ICON[dir] : ''}${what}</span></span>
        <span class="mv-score"><b>${fmt1(x.to)}</b>${d != null ? `<small class="${d > 0 ? 'pos' : d < 0 ? 'neg' : ''}">${d > 0 ? '+' : d < 0 ? '−' : ''}${fmt1(Math.abs(d))}</small>` : ''}</span></a>`;
    }).join('');
    const moments = n.moments.filter(x => x.icon !== 'founder' && x.icon !== 'regular');
    const badges = n.badges.filter(b => order.has(b.player));
    const item = (icon, html, sub) => `<li><span class="ic">${ICON[icon] || ICON.first}</span><span><span>${html}</span>${sub ? `<small>${esc(sub)}</small>` : ''}</span></li>`;
    const list = moments.map(x => item(x.icon, x.html)).join('') + badges.map(b => {
      const def = BADGES.find(x => x.id === b.id);
      return def ? item(b.id, `<b>${esc(b.player)}</b> earned ${esc(def.name)}${b.count > 1 ? ` <span class="times">×${b.count}</span>` : ''}`, def.desc) : '';
    }).join('');
    return `<section class="sec"><h2>After this game</h2><p class="hint">Places and scores in the ${state.year === 'all' ? 'all-time' : esc(periodLabel())} table.</p><div class="card">${moves}</div>
      ${list ? `<ul class="gc-list card">${list}</ul>` : ''}</section>`;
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
    return `<section class="sec"><h2>Latest badges</h2><div class="card">${list.map(x => { const b = BADGES.find(y => y.id === x.id); return `<a class="badge-row" href="${link('player', x.p.name)}"><span class="ic">${ICON[b.id]}</span><span style="flex:1"><b>${esc(x.p.name)}</b>: ${esc(b.name)}${x.count > 1 ? ` <span class="times">×${x.count}</span>` : ''}<br><span class="meta">${esc(b.desc)}, game ${esc(x.g.id)}</span></span>${tok(x.p.name, 's')}</a>`; }).join('')}</div></section>`;
  }

  function recordRow(def, x, holder) {
    const inner = `<span class="rec-l"><span class="rec-n">${esc(def.name)}</span><b>${x ? esc(def.value(x)) : '–'}</b><span class="rec-d">${x ? esc(recordDetail(def.id, x)) : esc(def.none)}</span></span>${holder ? `<span class="rec-h">${tok(holder, 's')}<span>${esc(holder)}${esc(you(holder))}</span></span>` : ''}`;
    return x && def.id !== 'month' ? `<a class="rec" href="${link('game', x.g.key)}">${inner}</a>` : `<div class="rec">${inner}</div>`;
  }

  /* ---------- Players ---------- */
  function viewPlayer(name) {
    const m = M();
    const head = `<header class="lt">${trail(3)}<div><h1>Players</h1>${state.all.length ? `<p class="sub">${yearPicker()}</p>` : ''}</div></header>`;
    if (!m || !m.games.length || !m.board.length) return head + banner() + emptyState();
    const chosen = name && m.players.has(name) ? name : (me() && m.players.has(me()) ? me() : m.board[0].name);
    const p = m.players.get(chosen);
    const picker = `<div class="filters" role="tablist" aria-label="Choose a player">${m.board.map(x => `<a class="chip${x.name === chosen ? ' on' : ''}" style="background-image:none;padding:6px 14px 6px 6px;display:inline-flex;align-items:center;gap:8px" href="${link('player', x.name)}" role="tab" aria-selected="${x.name === chosen}">${tok(x.name, 's')}${esc(x.name)}${x.name === me() ? ' (you)' : ''}</a>`).join('')}</div>`;

    const known = FACTIONS.filter(f => p.fPlays.has(f.name)).length;
    const style = playStyle(p, known);
    const spread = playerSpread(p);
    // Each faction they've played: games, wins, average and best score, most played first.
    const fList = FACTIONS.filter(f => p.fPlays.has(f.name)).map(f => {
      const n = p.fPlays.get(f.name), w = p.fWins.get(f.name) || 0, sc = p.fScores.get(f.name) || [];
      return { f, n, w, sc, avg: sc.length ? sc.reduce((a, b) => a + b, 0) / sc.length : null, best: sc.length ? Math.max(...sc) : null };
    }).sort((a, b) => (b.n - a.n) || (b.w - a.w) || a.f.name.localeCompare(b.f.name));
    const notYet = FACTIONS.filter(f => !p.fPlays.has(f.name));
    const myChars = new Map();
    p.games.forEach(g => g.rows.forEach(r => { if (r.player === p.name && r.vb) myChars.set(r.vb, (myChars.get(r.vb) || 0) + 1); }));
    const charSorted = [...myChars].sort((a, b) => b[1] - a[1]).map(([c, k]) => `${c} ${k}`);
    const charLine = charSorted.length > 3 ? [...charSorted.slice(0, 3), `${charSorted.length - 3} more`] : charSorted;
    const flist = fList.map(x => `<a class="frow" href="${link('faction', x.f.name)}">${ftok(x.f.name)}<div><div class="nm">${esc(x.f.name)}</div><div class="meta">${plural(x.n, 'game')}, ${plural(x.w, 'win')}${x.avg != null ? `, average ${fmt1(x.avg)}, best ${x.best}` : ''}${x.f.name === 'Vagabond' && charLine.length ? `. As ${esc(listAnd(charLine))}` : ''}</div>
      <div class="bar mini"><i class="w" style="width:${pct(x.w, x.n)}%"></i></div></div><div class="pct">${pct(x.w, x.n)}%<span>won</span></div></a>`).join('')
      + (notYet.length ? `<div class="unplayed">Not played yet: ${esc(listAnd(notYet.map(f => f.name)))}</div>` : '');

    const rivals = m.board.filter(x => x.name !== chosen).map(x => {
      const h = p.h2h.get(x.name) || { w: 0, l: 0, t: 0 }; const tot = h.w + h.l + h.t;
      return `<div class="h2h">${tok(x.name, 's')}<div><div class="top"><span>vs ${esc(x.name)}${esc(you(x.name))}</span><b>${h.w}–${h.l}${h.t ? ` <span style="font-family:var(--sans);font-size:12px;color:var(--ink3)">(${h.t} level)</span>` : ''}</b></div>
        <div class="bar" role="img" aria-label="${h.w} ahead, ${h.l} behind">${tot ? `<i class="w" style="width:${(100 * h.w) / tot}%"></i><i class="t" style="width:${(100 * h.t) / tot}%"></i><i class="l" style="width:${(100 * h.l) / tot}%"></i>` : ''}</div></div></div>`; }).join('');

    // Badges in groups, earned ones first in each.
    const badgeCard = b => { const e = p.badges[b.id];
      const when = e ? (e.count > 1 ? `Latest: game ${esc(e.last.id)}, ${esc(fmtDate(e.last.date))}` : `Game ${esc(e.game.id)}, ${esc(fmtDate(e.game.date))}`) : '';
      // Earned badges show when; tapping one swaps to how it's earned.
      return e
        ? `<button type="button" class="badge" data-act="badge-flip" aria-label="${esc(b.name)}: ${esc(b.desc)}"><span class="ic">${ICON[b.id]}${e.count > 1 ? `<i class="times">×${e.count}</i>` : ''}</span><span><b>${esc(b.name)}</b><span class="when">${when}</span><span class="how">${esc(b.desc)}</span></span></button>`
        : `<div class="badge locked"><span class="ic">${ICON[b.id]}</span><span><b>${esc(b.name)}</b><span>${esc(b.desc)}</span></span></div>`; };
    const badgeGroup = ([group, label]) => {
      const list = BADGES.filter(b => b.group === group).sort((a, b) => (!!p.badges[b.id] - !!p.badges[a.id]));
      const got = list.filter(b => p.badges[b.id]).length;
      return `<h3 class="subh">${esc(label)} <span>${got} of ${list.length}</span></h3><div class="badges">${list.map(badgeCard).join('')}</div>`;
    };
    const badges = BADGE_GROUPS.map(badgeGroup).join('');

    // A folded section: its title and a one-line summary show until it's tapped open.
    const FOLD_ICON = { style: ICON.style, spread: ICON.spread, factions: ICON.factions, h2h: ICON.compare, badges: ICON.medal, recent: ICON.clock };
    const fold = (key, title, tease, body) => `<details class="fold" data-fold="${key}"${state.open.has(key) ? ' open' : ''}><summary>${FOLD_ICON[key] ? `<span class="fic">${FOLD_ICON[key]}</span>` : ''}<span class="ftitle"><h2>${title}</h2><span class="tease">${esc(tease)}</span></span>${ICON.chev}</summary><div class="fold-body">${body}</div></details>`;
    const bestRival = m.board.filter(x => x.name !== chosen).map(x => ({ x, h: p.h2h.get(x.name) || { w: 0, l: 0, t: 0 } })).filter(o => o.h.w + o.h.l + o.h.t).sort((a, b) => (b.h.w - b.h.l) - (a.h.w - a.h.l))[0];
    const rivalTease = bestRival ? `Best record: ${bestRival.h.w}–${bestRival.h.l} against ${bestRival.x.name}` : 'No games together yet';
    const latestBadge = Object.entries(p.badges).sort((a, b) => (b[1].last.seq ?? 0) - (a[1].last.seq ?? 0))[0];
    const badgeTease = `${p.badgeCount} of ${BADGES.length} earned${latestBadge ? `. Latest: ${BADGES.find(b => b.id === latestBadge[0]).name}` : ''}`;
    const lastGame = p.games[p.games.length - 1];
    const lastRow = lastGame && lastGame.rows.find(x => x.player === chosen);
    const recentTease = lastRow ? `Last: ${lastRow.win ? 'won' : ordinal(lastRow.place)} as ${factionInfo(lastRow.faction).short}, game ${lastGame.id}` : '';
    const others = m.board.map(x => x.name).filter(n => n !== chosen);
    const compareWith = me() && me() !== chosen && m.players.has(me()) ? me() : others[0];
    const swipeHint = !store.get('woodland-ledger:swiped') && m.board.length > 1 ? '<p class="hint" style="margin:6px 2px 0">Swipe left or right to see the next player.</p>' : '';

    const recent = p.games.slice(-6).reverse().map(g => { const r = g.rows.find(x => x.player === chosen);
      return `<li><a class="row" href="${link('game', g.key)}"><span class="rank">${r.place}</span><span class="who">${ftok(r.faction)}<span><span class="nm">${esc(facName(r))}</span><br><span class="meta">Game ${esc(g.id)}, ${esc(fmtDate(g.date))}${g.map ? ', ' + esc(g.map) : ''}</span></span></span>${resultLabel(r)}</a></li>`; }).join('');

    return head + banner() + picker + swipeHint + `<div id="swipe">
      <div class="phead">${tok(chosen, 'xl')}<div style="flex:1;min-width:0"><h1>${esc(chosen)}</h1><p>${cap(rankText(p))}, ${plural(p.wins, 'win')} from ${plural(p.played, 'game')}</p>${titlePills(chosen) ? `<p class="ttls">${titlePills(chosen)}</p>` : ''}${crownLine(chosen)}
        ${compareWith ? `<a class="pill cmp-btn" href="#/compare/${encodeURIComponent(chosen)}/${encodeURIComponent(compareWith)}">${ICON.compare}Compare</a>` : ''}</div></div>
      <div class="tiles">${GHOST ? `<div class="tile"><b>${fmt1(p.league)}</b><span>League score</span></div>` : ''}<div class="tile"><b>${fmt1(p.avgPoints)}</b><span>Points a game</span></div><div class="tile"><b>${pct(p.wins, p.played)}%</b><span>Win rate</span></div>${GHOST ? '' : `<div class="tile"><b>${fmt1(p.avgScore)}</b><span>Average score</span></div>`}</div>
      <section class="sec"><div class="card">
        <div class="kv"><span>Last five games</span><span class="val">${formDots(p.form)}</span></div>
        <div class="kv"><span>Finishes</span><span class="val types">${finishPills(p)}</span></div>
        <div class="kv"><span>Best run of wins</span><span class="val">${plural(p.bestStreak, 'win')}</span></div>
        ${GHOST ? `<div class="kv"><span>Average score</span><span class="val">${fmt1(p.avgScore)}</span></div>` : ''}
        <div class="kv"><span>Favourite faction</span><span class="val">${p.favourite ? `${ftok(p.favourite.faction, 's')}${esc(p.favourite.faction)}` : '–'}</span></div>
        <div class="kv"><span>Most wins as</span><span class="val">${p.bestFaction ? `${ftok(p.bestFaction.faction, 's')}${esc(p.bestFaction.faction)}` : '–'}</span></div>
        <div class="kv"><span>How they win</span><span class="val types">${WIN_TYPES.filter(([k]) => p.winTypes[k]).map(([k, l]) => `<span class="pill">${l} ${p.winTypes[k]}</span>`).join('') || '<span style="color:var(--ink2);font-weight:500">No wins yet</span>'}</span></div>
      </div></section>
      <section class="sec"><h2>Personal records</h2><p class="hint">${state.year === 'all' ? 'Across every season.' : `In ${esc(periodLabel())}.`} Tap one to see the game.</p><div class="card">${RECORDS.map(def => recordRow(def, p.rec[def.id])).join('')}</div></section>
      ${fold('style', 'Play style', style.title, style.body)}
      ${spread ? fold('spread', 'Score spread', spread.tease, spread.body) : ''}
      ${fold('factions', 'Factions', `${known} of 13 played`, `<p class="hint" style="margin:0 2px 10px">Most played first. Average and best are victory points, from games with a score.</p><div class="card">${flist}</div>`)}
      ${rivals ? fold('h2h', 'Head to head', rivalTease, `<p class="hint" style="margin:0 2px 10px">Who finished higher in games they both played.</p><div class="card">${rivals}</div>`) : ''}
      ${fold('badges', 'Badges', badgeTease, `<p class="hint" style="margin:0 2px 4px">Earned badges show the game they were earned in. Tap one to see how it's earned. A number means it's been earned more than once.</p>${badges}`)}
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

  // A player's habits: militant or insurgent, how many factions they try, maps, finishes and game length.
  function playStyle(p, known) {
    const sum = (map, type) => [...map].filter(([f]) => factionInfo(f).type === type).reduce((a, [, n]) => a + n, 0);
    const milPicks = sum(p.fPlays, 'militant'), insPicks = sum(p.fPlays, 'insurgent');
    const milWins = sum(p.fWins, 'militant'), insWins = sum(p.fWins, 'insurgent');
    const picks = milPicks + insPicks;
    const milShare = picks ? milPicks / picks : 0;
    const topShare = p.favourite ? p.favourite.n / p.played : 0;
    const lean = milShare >= 0.6 ? 'Militant' : milShare <= 0.4 ? 'Insurgent' : 'Balanced';
    const kind = known >= 9 ? 'explorer' : topShare >= 0.35 ? 'specialist' : 'all-rounder';
    const title = p.played < 5 ? 'Too early to tell' : `${lean} ${kind}`;
    const why = p.played < 5 ? `A style shows after 5 games. ${p.name} has played ${p.played}.`
      : `${lean === 'Balanced' ? 'Picks militant and insurgent factions about equally' : `Picks ${lean.toLowerCase()} factions ${pct(lean === 'Militant' ? milPicks : insPicks, picks)}% of the time`}, and ${kind === 'explorer' ? `has tried ${known} of 13 factions` : kind === 'specialist' ? `plays ${p.favourite.faction} in ${pct(p.favourite.n, p.played)}% of games` : `spreads games across ${plural(known, 'faction')}`}.`;
    const mapCount = new Map();
    p.games.forEach(g => { if (g.map) mapCount.set(g.map, (mapCount.get(g.map) || 0) + 1); });
    const top = map => [...map].filter(([k]) => k).sort((a, b) => b[1] - a[1])[0];
    const favMap = top(mapCount), winMap = top(p.mapWins || new Map());
    const places = p.games.map(g => (g.rows.find(r => r.player === p.name) || {}).place).filter(Boolean);
    const timed = p.games.filter(g => g.days != null);
    const bar = picks ? `<div class="split" role="img" aria-label="Militant ${milPicks}, insurgent ${insPicks}">${milPicks ? `<i style="flex:${milPicks};background:#C4673F">${pct(milPicks, picks)}%</i>` : ''}${insPicks ? `<i style="flex:${insPicks};background:#5E9C8F">${pct(insPicks, picks)}%</i>` : ''}</div>
      <div class="legend"><span><i style="background:#C4673F"></i>Militant: won ${pct(milWins, milPicks)}% of ${plural(milPicks, 'game')}</span><span><i style="background:#5E9C8F"></i>Insurgent: won ${pct(insWins, insPicks)}% of ${plural(insPicks, 'game')}</span></div>` : '';
    const body = `<div class="card padded"><p class="style-title">${esc(title)}</p><p style="margin:0 0 14px;color:var(--ink2);font-size:14.5px">${esc(why)}</p>${bar}</div>
      <div class="card" style="margin-top:10px">
        <div class="kv"><span>Factions tried</span><span class="val">${known} of 13</span></div>
        ${favMap ? `<div class="kv"><span>Most played map</span><span class="val">${esc(favMap[0])}, ${plural(favMap[1], 'game')}</span></div>` : ''}
        ${winMap ? `<div class="kv"><span>Best map</span><span class="val">${esc(winMap[0])}, ${plural(winMap[1], 'win')}</span></div>` : ''}
        ${places.length ? `<div class="kv"><span>Average finish</span><span class="val">${fmt1(places.reduce((a, b) => a + b, 0) / places.length)}</span></div>` : ''}
        ${timed.length ? `<div class="kv"><span>Their games last</span><span class="val">${fmt1(timed.reduce((a, g) => a + g.days, 0) / timed.length)} days on average</span></div>` : ''}
      </div>`;
    return { title, body };
  }

  // Scores sorted into ranges, for score spreads.
  const SPREAD = [['Under 15', s => s < 15, '#3B5F86'], ['15 to 24', s => s >= 15 && s < 25, '#3E97A3'], ['25 to 29', s => s >= 25 && s < 30, '#8BC9A6'], ['30 or more', s => s >= 30, '#E4F2C6']];
  const SPREAD_INK = ['#EAF1F7', '#F0F8F8', '#11261C', '#11261C'];
  const spreadOf = scores => SPREAD.map(([label, test, colour]) => ({ label, colour, n: scores.filter(test).length }));
  const median = list => { const s = [...list].sort((a, b) => a - b); const h = s.length >> 1; return s.length ? (s.length % 2 ? s[h] : (s[h - 1] + s[h]) / 2) : null; };
  function spreadBar(scores, label) {
    const b = spreadOf(scores), tot = scores.length;
    return `<div class="split spread" role="img" aria-label="${esc(label)}: ${b.map(x => `${x.label} ${x.n}`).join(', ')}">${b.map((x, i) => ({ ...x, ink: SPREAD_INK[i] })).filter(x => x.n).map(x => `<i style="flex:${x.n};background:${x.colour};color:${x.ink}">${pct(x.n, tot) >= 12 ? `${pct(x.n, tot)}%` : ''}</i>`).join('')}</div>`;
  }
  const spreadLegend = () => `<div class="legend">${SPREAD.map(([label, , colour]) => `<span><i style="background:${colour}"></i>${label}</span>`).join('')}</div>`;

  // Score spread for the whole group, on Stats.
  function spreadSection() {
    const rows = M().board.filter(p => p.scores.length).map(p => `<a class="spread-row" href="${link('player', p.name)}">${tok(p.name, 's')}<div><div class="top"><span class="nm">${esc(p.name)}${esc(you(p.name))}</span><span class="meta">Median ${fmtPts(median(p.scores))}</span></div>${spreadBar(p.scores, p.name)}</div></a>`).join('');
    if (!rows) return '';
    return `<section class="sec" id="s-spread"><h2>Score spread</h2><p class="hint">How often each player scores in each range. Games with no score, like dominance wins, aren't counted.</p><div class="card padded">${spreadLegend()}${rows}</div></section>`;
  }

  // Score spread for one player, on their page.
  function playerSpread(p) {
    if (!p.scores.length) return null;
    const b = spreadOf(p.scores), tot = p.scores.length;
    const common = [...b].sort((x, y) => y.n - x.n)[0];
    const body = `<div class="card padded">${b.map(x => `<div class="sbar"><span class="sl">${x.label}</span><div class="bar"><i style="width:${pct(x.n, tot)}%;background:${x.colour}"></i></div><span class="sn">${x.n}<small>${pct(x.n, tot)}%</small></span></div>`).join('')}</div>
      <div class="card" style="margin-top:10px">
        <div class="kv"><span>Median score</span><span class="val">${fmtPts(median(p.scores))}</span></div>
        <div class="kv"><span>Highest</span><span class="val">${Math.max(...p.scores)}</span></div>
        <div class="kv"><span>Lowest</span><span class="val">${Math.min(...p.scores)}</span></div>
        <div class="kv"><span>Games with a score</span><span class="val">${tot} of ${p.played}</span></div>
      </div>`;
    return { tease: `Most often ${common.label.toLowerCase()}`, body };
  }

  // The standout game: the closest points finish, then the tightest field, then the most players.
  function gameOfTheYear(m) {
    const list = m.margins.map(x => {
      const scored = x.g.rows.filter(r => r.score != null && !r.hidden).map(r => r.score);
      return { ...x, spread: x.winner.score - Math.min(...scored), players: x.g.rows.length };
    });
    return list.sort((a, b) => (a.v - b.v) || (a.spread - b.spread) || (b.players - a.players) || (b.g.seq - a.g.seq))[0] || null;
  }

  // A page for one faction: how it does, who plays it, its matchups and every game it's been in.
  const SET_NAMES = { base: 'the base game', riverfolk: 'the Riverfolk expansion', underworld: 'the Underworld expansion', marauder: 'the Marauder expansion', homeland: 'the Homeland expansion' };
  function viewFaction(asked) {
    // A link in any capitals, or using a short name or nickname, opens the right faction.
    const info = FACTIONS.find(f => f.name === asked) || knownFaction(asked);
    const name = info ? info.name : asked;
    const back = `<a class="back" href="#/stats">${ICON.back}Stats</a>`;
    const m = M();
    const typed = !info && m && m.games.some(g => vis(g).some(r => r.faction === asked));
    if (!info && !typed) return back + '<div class="empty"><h2>Faction not found</h2></div>';
    const shown = info || factionInfo(asked);
    const about = info ? `${cap(info.type)} faction from ${esc(SET_NAMES[info.set] || 'Root')}` : "Not one of Root's factions. Check its spelling in the sheet.";
    const head = `<div class="fhero" style="--fc:${shown.color}">${back}<div class="phead">${ftok(name, 'xl')}<div style="flex:1;min-width:0"><h1>${esc(name)}</h1><p>${about}</p>${state.all.length ? `<p style="margin-top:8px">${yearPicker()}</p>` : ''}</div></div></div>`;
    const plays = [];
    (m ? m.games : []).forEach(g => vis(g).forEach(r => { if (r.faction === name) plays.push({ g, r }); }));
    if (!plays.length) return head + `<div class="empty"><h2>Not played ${state.year === 'all' ? 'yet' : `in ${esc(periodLabel())}`}</h2><p>Its stats will appear once someone picks it.</p></div>`;
    const wins = plays.filter(x => x.r.win);
    const scores = plays.filter(x => x.r.score != null && !x.r.hidden);
    const avgScore = scores.length ? scores.reduce((a, x) => a + x.r.score, 0) / scores.length : null;
    const top = scores.length ? [...scores].sort((a, b) => b.r.score - a.r.score)[0] : null;
    const count = (list, key) => { const c = new Map(); list.forEach(x => { const k = key(x); if (k) c.set(k, (c.get(k) || 0) + 1); }); return [...c].sort((a, b) => b[1] - a[1]); };
    const byPlayer = new Map();
    plays.forEach(({ r }) => {
      if (r.hidden) return;
      if (!byPlayer.has(r.player)) byPlayer.set(r.player, { name: r.player, n: 0, w: 0, sc: [] });
      const x = byPlayer.get(r.player); x.n++; if (r.win) x.w++; if (r.score != null) x.sc.push(r.score);
    });
    const people = [...byPlayer.values()].sort((a, b) => (b.n - a.n) || (b.w - a.w) || a.name.localeCompare(b.name));
    const bestPlayer = [...people].filter(x => x.w).sort((a, b) => (b.w - a.w) || (b.w / b.n - a.w / a.n))[0];
    const types = count(wins, x => WIN_LABEL[x.r.winType]);
    const places = plays.map(x => x.r.place).filter(Boolean);
    const kv = [
      top ? `<a class="kv" href="${link('game', top.g.key)}"><span>Highest score</span><span class="val">${top.r.score}, ${esc(top.r.player)} in game ${esc(top.g.id)}</span></a>` : '',
      people.length ? `<div class="kv"><span>Played most by</span><span class="val">${esc(people[0].name)}, ${plural(people[0].n, 'game')}</span></div>` : '',
      bestPlayer ? `<div class="kv"><span>Most wins with it</span><span class="val">${esc(bestPlayer.name)}, ${bestPlayer.w} of ${bestPlayer.n}</span></div>` : '',
      types.length ? `<div class="kv"><span>How it wins</span><span class="val types">${types.map(([t, n]) => `<span class="pill">${esc(t)} ${n}</span>`).join('')}</span></div>` : '',
      places.length ? `<div class="kv"><span>Average finish</span><span class="val">${fmt1(places.reduce((a, b) => a + b, 0) / places.length)}</span></div>` : '',
    ].join('');
    const prow = x => `<a class="frow" href="${link('player', x.name)}">${tok(x.name)}<div><div class="nm">${esc(x.name)}${esc(you(x.name))}</div><div class="meta">${plural(x.n, 'game')}, ${plural(x.w, 'win')}${x.sc.length ? `, average ${fmt1(x.sc.reduce((a, b) => a + b, 0) / x.sc.length)}, best ${Math.max(...x.sc)}` : ''}</div>
      <div class="bar mini"><i class="w" style="width:${pct(x.w, x.n)}%"></i></div></div><div class="pct">${pct(x.w, x.n)}%<span>won</span></div></a>`;
    const games = [...plays].sort((a, b) => b.g.seq - a.g.seq).map(({ g, r }) => `<li><a class="row" href="${link('game', g.key)}"><span class="rank">${r.place}</span><span class="who">${tok(r.player)}<span><span class="nm">${esc(r.player)}</span><br><span class="meta">Game ${esc(g.id)}, ${esc(fmtDate(g.date))}${g.map ? ', ' + esc(g.map) : ''}${r.vb ? `, as ${esc(r.vb)}` : ''}</span></span></span>${resultLabel(r)}</a></li>`).join('');
    const mu = matchupRows(name);
    const form = factionForm(plays);
    const mapRows = factionMaps(plays);
    const charRows = name === 'Vagabond' ? vagabondChars(plays) : '';
    return head + banner() + `
      <div class="tiles"><div class="tile"><b>${plays.length}</b><span>${plays.length === 1 ? 'Game' : 'Games'}</span></div><div class="tile"><b>${pct(wins.length, plays.length)}%</b><span>Win rate</span></div><div class="tile"><b>${fmt1(avgScore)}</b><span>Average score</span></div></div>
      <div class="card">${kv}</div>
      <section class="sec"><h2>Form</h2><p class="hint">Its last ${plays.length < 10 ? plural(plays.length, 'game') : '10 games'}, oldest first, showing where it finished. Gold is a win. Tap one to open the game.</p><div class="card padded">${form}</div></section>
      ${scores.length ? `<section class="sec"><h2>Score spread</h2><div class="card padded">${spreadLegend()}${spreadBar(scores.map(x => x.r.score), name)}</div></section>` : ''}
      ${people.length ? `<section class="sec"><h2>Players</h2><p class="hint">Everyone who's played it, most games first.</p><div class="card">${people.map(prow).join('')}</div></section>` : ''}
      ${charRows ? `<section class="sec"><h2>Characters</h2><p class="hint">How each Vagabond character does, best win rate first.</p><div class="card">${charRows}</div></section>` : ''}
      ${mapRows ? `<section class="sec"><h2>Maps</h2><p class="hint">How it does on each map, best win rate first.</p><div class="card">${mapRows}</div></section>` : ''}
      ${mu ? `<section class="sec"><h2>Matchups</h2><p class="hint">How often it finishes ahead of each faction it's shared a game with.</p><div class="card">${mu}</div></section>` : ''}
      <section class="sec"><h2>Games</h2><div class="card"><ol class="rows">${games}</ol></div></section>`;
  }

  // A faction's last 10 results as dots, then whether it's winning more or less than it was.
  function factionForm(plays) {
    const inOrder = [...plays].sort((a, b) => a.g.seq - b.g.seq);
    const dots = inOrder.slice(-10).map(({ g, r }) => {
      const what = r.win ? `won as ${ordinal(r.place || 1)}` : r.place ? `finished ${ordinal(r.place)}` : 'no place';
      const cls = r.win ? 'w' : r.place === 2 ? 'p2' : '';
      return `<a class="fdot ${cls}" href="${link('game', g.key)}" aria-label="Game ${esc(g.id)}, ${what}">${r.place || '–'}</a>`;
    }).join('');
    const n = inOrder.length;
    let trend;
    if (n < 6) {
      trend = `<p class="trend">A trend shows once it's been played 6 times.</p>`;
    } else {
      // Its first and last halves, the same size; with an odd number of games the middle one is left out.
      const half = Math.floor(n / 2), early = inOrder.slice(0, half), late = inOrder.slice(n - half);
      const ew = early.filter(x => x.r.win).length, lw = late.filter(x => x.r.win).length;
      const wins = k => (k === 0 ? 'no wins' : k === 1 ? '1 win' : `${k} wins`);
      const steady = Math.abs(lw - ew) / half < 0.1;
      trend = !ew && !lw
        ? `<p class="trend">No wins yet in ${plural(n, 'game')}.</p>`
        : steady
          ? `<p class="trend">${ICON.level}<span><b>Steady.</b> ${cap(wins(ew))} in its first ${half} games and ${lw === ew ? 'the same' : lw} in its last ${half}.</span></p>`
          : `<p class="trend ${lw > ew ? 'up' : 'down'}">${lw > ew ? ICON.up : ICON.down}<span><b>${lw > ew ? 'Winning more.' : 'Winning less.'}</b> ${cap(wins(lw))} in its last ${half} games, ${lw > ew ? 'up' : 'down'} from ${ew} in its first ${half}.</span></p>`;
    }
    return `<div class="fdots" role="list">${dots}</div><div class="fdots-ends"><span>Oldest</span><span>Latest</span></div>${trend}`;
  }

  // The Vagabond's results by character. Games logged as plain "Vagabond" are counted at the end.
  function vagabondChars(plays) {
    const by = new Map();
    plays.forEach(({ r }) => {
      const k = r.vb || '';
      if (!by.has(k)) by.set(k, { name: k, n: 0, w: 0, sc: [] });
      const x = by.get(k); x.n++; if (r.win) x.w++; if (r.score != null) x.sc.push(r.score);
    });
    const named = [...by.values()].filter(x => x.name);
    if (!named.length) return '';
    const order = n => VAGABONDS.findIndex(([v]) => v === n);
    const ctok = n => `<span class="ftok ctok" style="--c:${factionInfo('Vagabond').color}" aria-hidden="true">${esc(n.slice(0, 2).toUpperCase())}</span>`;
    const rows = named.sort((a, b) => (b.w / b.n - a.w / a.n) || (b.n - a.n) || (order(a.name) - order(b.name))).map(x => {
      const from = (VAGABONDS.find(([v]) => v === x.name) || [])[1];
      return `<div class="frow">${ctok(x.name)}<div><div class="nm">${esc(x.name)}</div><div class="meta">${plural(x.n, 'game')}${x.sc.length ? `, average ${fmt1(x.sc.reduce((a, b) => a + b, 0) / x.sc.length)}` : ''}${from ? `, from ${esc(from)}` : ''}</div>
        <div class="bar mini"><i class="w" style="width:${pct(x.w, x.n)}%"></i></div></div><div class="pct">${pct(x.w, x.n)}%<span>${plural(x.w, 'win')}</span></div></div>`;
    }).join('');
    const unnamed = by.get('');
    const notPlayed = VAGABONDS.map(([v]) => v).filter(v => !by.has(v));
    return rows
      + (unnamed ? `<div class="unplayed">${plural(unnamed.n, 'game')} logged without a character</div>` : '')
      + (notPlayed.length ? `<div class="unplayed">Not played yet: ${esc(listAnd(notPlayed))}</div>` : '');
  }

  // A faction's results on each map it's been played on.
  function factionMaps(plays) {
    const byMap = new Map();
    plays.forEach(({ g, r }) => {
      if (!g.map) return;
      if (!byMap.has(g.map)) byMap.set(g.map, { name: g.map, n: 0, w: 0, sc: [] });
      const x = byMap.get(g.map); x.n++; if (r.win) x.w++; if (r.score != null) x.sc.push(r.score);
    });
    if (!byMap.size) return '';
    const order = name => (MAPS.includes(name) ? MAPS.indexOf(name) : 99);
    const rows = [...byMap.values()].sort((a, b) => (b.w / b.n - a.w / a.n) || (b.n - a.n) || (order(a.name) - order(b.name))).map(x =>
      `<div class="frow">${mtok(x.name)}<div><div class="nm">${esc(x.name)}</div><div class="meta">${plural(x.n, 'game')}${x.sc.length ? `, average ${fmt1(x.sc.reduce((a, b) => a + b, 0) / x.sc.length)}` : ''}</div>
        <div class="bar mini"><i class="w" style="width:${pct(x.w, x.n)}%"></i></div></div><div class="pct">${pct(x.w, x.n)}%<span>${plural(x.w, 'win')}</span></div></div>`).join('');
    const playedMaps = M().maps.filter(s => s.games && !byMap.has(s.name)).map(s => s.name).sort((a, b) => order(a) - order(b));
    return rows + (playedMaps.length ? `<div class="unplayed">Not played on ${esc(listAnd(playedMaps))} yet</div>` : '');
  }

  // Each faction's results on each map, as a shaded grid.
  function mapGrid() {
    const m = M();
    const order = name => (MAPS.includes(name) ? MAPS.indexOf(name) : 99);
    const maps = m.maps.filter(s => s.games).map(s => s.name).sort((a, b) => order(a) - order(b));
    if (!maps.length) return '';
    const cells = new Map();
    m.games.forEach(g => {
      if (!g.map) return;
      vis(g).forEach(r => {
        if (!r.faction) return;
        if (!cells.has(r.faction)) cells.set(r.faction, new Map());
        const row = cells.get(r.faction);
        if (!row.has(g.map)) row.set(g.map, { n: 0, w: 0, sc: [] });
        const c = row.get(g.map); c.n++; if (r.win) c.w++; if (r.score != null) c.sc.push(r.score);
      });
    });
    if (!cells.size) return '';
    const show = sortChoice('grid');
    const factions = m.factions.filter(f => cells.has(f.info.name)).sort((a, b) => (b.plays - a.plays) || a.info.name.localeCompare(b.info.name));
    const avg = c => (c.sc.length ? c.sc.reduce((a, b) => a + b, 0) / c.sc.length : null);
    const all = [...cells.values()].flatMap(row => [...row.values()]);
    const avgs = all.map(avg).filter(v => v != null), lo = Math.min(...avgs), hi = Math.max(...avgs);
    const most = Math.max(...all.map(c => c.n));
    const shade = c => (show === 'rate' ? c.w / c.n : show === 'games' ? c.n / most : avg(c) == null ? null : hi > lo ? (avg(c) - lo) / (hi - lo) : 1);
    const td = (fname, map) => {
      const c = cells.get(fname).get(map);
      if (!c) return '<td class="none">–</td>';
      const v = shade(c);
      if (v == null) return `<td class="none">–<small>${c.n}</small></td>`;
      const a = 0.1 + 0.8 * v;
      const mix = (x, y) => Math.round(x + (y - x) * v);
      const rgb = `${mix(167, 242)},${mix(201, 184)},${mix(122, 75)}`;
      const top = show === 'rate' ? `${pct(c.w, c.n)}%` : show === 'games' ? c.n : fmt1(avg(c));
      const sub = show === 'rate' ? `${c.w} of ${c.n}` : show === 'games' ? plural(c.w, 'win') : plural(c.sc.length, 'game');
      return `<td class="${a > 0.55 ? 'deep' : ''}" style="background:rgba(${rgb},${a.toFixed(2)})">${top}<small>${sub}</small></td>`;
    };
    const hint = {
      rate: 'Win rate for each faction on each map. Under it: wins and games played.',
      avg: 'Average score for each faction on each map, brighter is higher. Games with no score, like dominance wins, aren\'t counted.',
      games: 'How often each faction has been played on each map, and how many of those games it won.',
    }[show];
    return `<section class="sec">${sortHead('grid', 'Factions by map', 'Show')}<p class="hint">${hint}</p>
      <div class="card gridcard"><div class="gridwrap"><table class="mgrid${maps.length > 5 ? ' wide' : ''}"><thead><tr><th scope="col"><span class="sr">Faction</span></th>${maps.map(x => `<th scope="col">${mtok(x)}<span>${esc(x)}</span></th>`).join('')}</tr></thead>
      <tbody>${factions.map(f => `<tr><th scope="row"><a href="${link('faction', f.info.name)}">${ftok(f.info.name, 's')}<span>${esc(f.info.short)}</span></a></th>${maps.map(x => td(f.info.name, x)).join('')}</tr>`).join('')}</tbody></table></div></div></section>`;
  }

  // The sets of factions that have shared a game most often.
  function lineupSection() {
    const m = M();
    const pos = name => { const i = FACTIONS.findIndex(f => f.name === name); return i < 0 ? 99 : i; };
    const sorted = list => [...list].sort((a, b) => (pos(a) - pos(b)) || a.localeCompare(b));
    const tally = (pick) => {
      const groups = new Map();
      m.games.forEach(g => {
        const seen = new Set();
        pick(sorted(vis(g).map(r => r.faction).filter(Boolean))).forEach(fs => {
          const k = fs.join('|');
          if (seen.has(k)) return;
          seen.add(k);
          if (!groups.has(k)) groups.set(k, { fs, games: [] });
          groups.get(k).games.push(g);
        });
      });
      return [...groups.values()].filter(x => x.games.length >= 2)
        .sort((a, b) => (b.games.length - a.games.length) || (Math.max(...b.games.map(g => g.seq)) - Math.max(...a.games.map(g => g.seq))));
    };
    const threes = list => { const out = []; for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) for (let k = j + 1; k < list.length; k++) out.push([list[i], list[j], list[k]]); return out; };
    let top = tally(fs => (fs.length >= 2 ? [fs] : [])), hint = 'Games with exactly the same factions, most often first.';
    if (!top.length) {
      top = tally(fs => (fs.length >= 3 ? threes(fs) : []));
      hint = "No full line-up has come up twice yet, so these are the three factions most often in a game together.";
    }
    if (!top.length) return `<section class="sec" id="s-lineups"><h2>Line-ups</h2><div class="card padded"><p class="hint" style="margin:0">No line-up has come up twice yet. Common ones will show here.</p></div></section>`;
    const short = n => factionInfo(n).short || n;
    const rows = top.slice(0, 3).map(({ fs, games }) => {
      const won = new Map();
      games.forEach(g => g.winners.forEach(w => { if (!w.hidden && w.faction) won.set(w.faction, (won.get(w.faction) || 0) + 1); }));
      const winners = [...won].sort((a, b) => (b[1] - a[1]) || (pos(a[0]) - pos(b[0]))).map(([f, k]) => `${short(f)} ${k}`);
      const ids = [...games].sort((a, b) => a.seq - b.seq).map(g => g.id);
      return `<div class="lineup"><div><div class="ltoks">${fs.map(f => ftok(f)).join('')}</div><div class="nm">${esc(listAnd(fs.map(short)))}</div>
        <div class="meta">${winners.length ? `Won by ${esc(winners.join(', '))}. ` : ''}Game${ids.length > 1 ? 's' : ''} ${esc(listAnd(ids))}.</div></div>
        <div class="pct">${games.length}<span>games</span></div></div>`;
    }).join('');
    return `<section class="sec" id="s-lineups"><h2>Line-ups</h2><p class="hint">${hint}</p><div class="card">${rows}</div></section>`;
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
    const head = back + `<header class="lt" style="margin-top:4px">${trail(4)}<div><h1>Compare</h1>${state.all.length ? `<p class="sub">${yearPicker()}</p>` : ''}</div></header>`;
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
    const formRow = `<div class="cmp-row cmp-form"><b class="txt">${formDots(A.form)}</b><span>Last five</span><b class="txt">${formDots(B.form)}</b></div>`;
    const statRows = formRow + rows.map(([label, get, dir, show]) => {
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
  // One finished game in a list: the winner, how they won, your place, and when.
  function gameItem(g) {
    const mine = me();
    const w = g.winners.filter(r => !r.hidden);
    const best = !w.length && g.winners.length ? [...vis(g)].sort((a, b) => a.place - b.place)[0] : null;
    const winLine = w.length ? `${w.map(r => tok(r.player, 's')).join('')}<span>${esc(listAnd(w.map(r => r.player)))}</span>`
      : best ? `${tok(best.player, 's')}<span>${esc(best.player)}</span>` : '<span style="color:var(--ink2)">No winner logged</span>';
    const top = Math.max(...w.map(r => (r.score == null ? -Infinity : r.score)));
    const sub = w.length ? `${esc(listAnd(w.map(facShort)))}, ${esc(WIN_LABEL[g.winType].toLowerCase())} win${Number.isFinite(top) ? ` with ${esc(top)}` : ''}` : best ? `${ordinal(best.place)} as ${esc(facShort(best))}` : '';
    const myRow = mine && g.rows.find(r => r.player === mine);
    const myLine = myRow && !myRow.win ? `<div class="sub">You: ${ordinal(myRow.place)} as ${esc(facShort(myRow))}</div>` : '';
    const edge = w.map(r => factionInfo(r.faction).color);
    const edgeStyle = edge.length ? ` style="--e1:${edge[0]};--e2:${edge[edge.length - 1]}"` : '';
    return `<a class="gitem${edge.length ? ' edged' : ''}" href="${link('game', g.key)}"${edgeStyle}><span class="gno">${esc(g.id)}<small>Game</small></span>
      <span><span class="win">${winLine}</span><div class="sub">${sub}</div>${myLine}<div class="others">${vis(g).map(r => ftok(r.faction, 's')).join('')}</div></span>
      <span class="when">${esc(fmtDate(g.date))}${g.days ? `<br>${esc(took(g))}` : ''}${g.map ? `<br>${esc(g.map)}` : ''}</span></a>`;
  }

  function viewGames() {
    const m = M();
    const head = `<header class="lt">${trail(5)}<div><h1>Games</h1><p class="sub">${state.all.length ? yearPicker() + ' ' : ''}${m ? plural(m.games.length, 'game') + ' finished' + (state.live.length ? `, ${state.live.length} in progress` : '') : ''}</p></div></header>`;
    if (!m || (!m.games.length && !state.live.length)) return head + banner() + emptyState();
    const f = state.filters;
    const opt = (v, label, cur) => `<option value="${esc(v)}"${v === cur ? ' selected' : ''}>${esc(label)}</option>`;
    const everyGame = [...state.live, ...m.games];
    const players = [...m.board.map(p => p.name), ...new Set(state.live.flatMap(g => g.rows.filter(r => !r.hidden).map(r => r.player)).filter(n => !m.players.has(n)))];
    const facs = [...new Set(everyGame.flatMap(g => vis(g).map(r => r.faction)).filter(Boolean))].sort();
    const maps = [...new Set(everyGame.map(g => g.map).filter(Boolean))].sort((a, b) => MAPS.indexOf(a) - MAPS.indexOf(b));
    const filters = `<div class="filters">
      <select class="chip${f.player ? ' on' : ''}" data-filter="player" aria-label="Filter by player">${opt('', 'All players', f.player)}${players.map(n => opt(n, n + you(n), f.player)).join('')}</select>
      <select class="chip${f.faction ? ' on' : ''}" data-filter="faction" aria-label="Filter by faction">${opt('', 'All factions', f.faction)}${facs.map(n => opt(n, n, f.faction)).join('')}</select>
      <select class="chip${f.map ? ' on' : ''}" data-filter="map" aria-label="Filter by map">${opt('', 'All maps', f.map)}${maps.map(n => opt(n, n, f.map)).join('')}</select></div>`;
    const keep = g => (!f.player || g.rows.some(r => r.player === f.player)) && (!f.faction || vis(g).some(r => r.faction === f.faction && (!f.player || r.player === f.player))) && (!f.map || g.map === f.map);
    const list = m.games.filter(keep).reverse();
    const live = state.live.filter(keep);
    const items = list.map(gameItem).join('');
    const liveHtml = live.length ? `<h2 class="glabel">In progress</h2><div class="glist">${live.map(liveItem).join('')}</div>${items ? '<h2 class="glabel">Finished</h2>' : ''}` : '';
    const nx = nextSetup();
    const nextCard = `<a class="sstrip nextup" href="#/setup"><span class="ss-top"><b>Next game</b><span class="ss-all">Game setup</span></span><span class="nu">${mtok(nx.map)}<span>${esc(nx.map)}</span>${dtok(nx.deck)}<span>${esc(nx.deck)}</span></span></a>`;
    return head + banner() + nextCard + filters + liveHtml + (items ? `<div class="glist">${items}</div>` : live.length ? '' : '<div class="empty"><h2>No games match</h2><p>Try a different player, faction or map.</p></div>');
  }

  function viewGame(id) {
    const g = state.all.find(x => x.key === id);
    const back = `<a class="back" href="#/games">${ICON.back}Games</a>`;
    if (!g) return back + '<div class="empty"><h2>Game not found</h2><p>It may have been renumbered in the sheet.</p></div>';
    if (g.live) {
      const d = dayOf(g);
      return back + `<header class="lt" style="margin-top:4px">${trail(6)}<div><h1>Game ${esc(g.id)}</h1><p class="sub">${g.start ? (d ? `Started ${esc(fmtDateLong(g.start))}, now on day ${d}` : `Starts ${esc(fmtDateLong(g.start))}`) : 'In progress'}${g.map ? `. Playing on ${esc(g.map)}` : ''}${g.deck ? `${g.map ? ' with the' : '. Playing with the'} ${esc(g.deck)} deck` : ''}</p></div></header>
      <div class="card">${vis(g).map(r => `<a class="result" style="grid-template-columns:auto 1fr" href="${link('player', r.player)}">${tok(r.player)}<span><span class="nm" style="font-weight:600">${esc(r.player)}${esc(you(r.player))}</span><span class="fac">${ftok(r.faction, 's')}${esc(facName(r))}</span></span></a>`).join('')}${g.notes.length ? `<p class="notes">${esc(g.notes.join(' '))}</p>` : ''}</div>
      <p class="hint" style="margin:12px 2px">Results appear once the winner and finish date are in the sheet.</p>`;
    }
    const when = g.start && g.end && g.days > 0
      ? `Started ${fmtDateLong(g.start)}, finished ${fmtDateLong(g.end)}${g.start.y !== g.end.y ? ' ' + g.end.y : ''}. Took ${plural(g.days, 'day')}`
      : fmtDateLong(g.date);
    const winCols = vis(g).filter(r => r.win).map(r => factionInfo(r.faction).color);
    const hero = winCols.length ? ` style="--c1:${winCols[0]};--c2:${winCols[winCols.length - 1]}"` : '';
    const goty = M() && M().goty && M().goty.g === g ? `<p class="goty">${ICON.toptable}${gotyName()}${state.year === 'all' || seasonDone(state.year) ? '' : ' so far'}</p>` : '';
    return `<div class="ghero${winCols.length ? '' : ' plain'}"${hero}>${back}<header class="lt" style="margin-top:4px">${trail(7)}<div><h1>Game ${esc(g.id)}</h1><p class="sub">${esc(when)}${g.map ? `${g.days > 0 ? '. Played' : ''} on ${esc(g.map)}` : ''}${g.deck ? `${g.map ? ' with the' : '. Played with the'} ${esc(g.deck)} deck` : ''}</p>${goty}</div>${g.map ? mtok(g.map) : ''}</header></div>
      <div class="card">${gameResults(g)}${g.notes.length ? `<p class="notes">${esc(g.notes.join(' '))}</p>` : ''}</div>
      <button class="btn" data-act="share-game" data-id="${esc(g.key)}">${ICON.share}Share result</button>${gameChanges(g)}`;
  }

  /* ---------- Seasons ---------- */
  // Each season's table worked out once per load: who won it, its games, and the facts for its page.
  function seasonSummaries() {
    if (state.summaries) return state.summaries;
    const saved = state.all.map(g => g.seq);   // working out a season renumbers its games; put the view's numbers back after
    const t = todayDate().t;
    const list = state.seasons.map(x => {
      const games = state.all.filter(g => !g.live && g.sk === x.id);
      const live = state.all.filter(g => g.live && g.sk === x.id);
      const m = games.length ? analyse(games, null, x.end.t < t ? x.end : todayDate()) : null;
      const status = x.end.t < t ? 'done' : x.start.t > t ? 'soon' : 'now';
      return { s: x, games, live, m, status, champs: m ? m.ranked.filter(p => p.rank === 1) : [] };
    });
    state.all.forEach((g, i) => { g.seq = saved[i]; });
    state.summaries = list;
    return list;
  }
  const rangeText = x => (x.start.y === x.end.y ? `${fmtDate(x.start)} to ${fmtDate(x.end)} ${x.end.y}` : `${fmtDate(x.start)} ${x.start.y} to ${fmtDate(x.end)} ${x.end.y}`);
  // How far through a season is: finished, not started, or days left.
  function timeLeft(x) {
    const t = todayDate().t;
    if (t > x.end.t) return `Finished ${fmtDate(x.end)} ${x.end.y}`;
    if (t < x.start.t) return `Starts ${fmtDate(x.start)} ${x.start.y}`;
    const left = Math.round((x.end.t - t) / DAY) + 1;
    return left === 1 ? 'Last day' : `${plural(left, 'day')} left`;
  }
  function seasonBar(x) {
    const t = todayDate().t;
    const gone = Math.max(0, Math.min(1, (Math.round((t - x.start.t) / DAY) + 1) / x.days));
    const p = Math.round(gone * 100);
    return `<span class="bar ss" role="img" aria-label="${p}% of ${esc(x.name)} gone"><i class="w" style="width:${p}%"></i></span>`;
  }
  // Ended before its length was up: an end date, or the next season starting early.
  const endedEarly = x => !x.year && x.end.t < fromT(addMonths(x.start, x.len).t - DAY).t;
  // The value the picker uses for a season: its id, or the year when seasons are years.
  const periodOf = x => (x.year ? x.year : x.id);
  const shownInPicker = x => x.year ? state.years.includes(x.year) : state.all.some(g => g.sk === x.id) || (x.start.t <= todayDate().t && todayDate().t <= x.end.t);
  const crowned = (name, size = '') => `<span class="crowned${size ? ' ' + size : ''}">${tok(name, size)}<span class="cr">${ICON.crown}</span></span>`;
  const crownsOf = name => seasonSummaries().filter(v => v.status === 'done' && v.champs.some(p => p.name === name)).map(v => v.s);
  function crownLine(name) {
    const won = crownsOf(name);
    if (!won.length) return '';
    return `<p class="crowns">${ICON.crown}<span>${won.length > 1 ? `${won.length} crowns: ` : 'Crowned in '}${esc(listAnd(won.map(x => x.name)))}</span></p>`;
  }
  const champText = (v, past) => {
    const names = listAnd(v.champs.map(p => p.name)), score = fmt1(v.champs[0].league);
    if (past) return v.champs.length > 1 ? `${names} shared the crown on ${score}` : `${names} took the crown on ${score}`;
    return v.champs.length > 1 ? `${names} are level at the top on ${score}` : `${names} leads on ${score}`;
  };

  // On Home, when a season is showing: its dates and how far through it is.
  function seasonStrip() {
    if (!state.realSeasons || periodKind() !== 'season') return '';
    const x = seasonById(state.year);
    if (!x) return '';
    return `<a class="sstrip" href="#/seasons"><span class="ss-top"><b>${esc(x.name)}</b><span>${esc(rangeText(x))}</span></span>${seasonBar(x)}<span class="ss-foot"><span>${esc(timeLeft(x))}</span><span class="ss-all">All seasons</span></span></a>`;
  }

  function viewSeasons() {
    const real = state.realSeasons;
    const head = `<header class="lt">${trail(10)}<div><h1>Seasons</h1><p class="sub">${real ? 'Who wore the crown, season by season.' : 'Who wore the crown, year by year.'}</p></div></header>`;
    if (!state.all.length && !real) return head + banner() + emptyState();
    const list = seasonSummaries();
    const done = list.filter(v => v.status === 'done');
    const now = list.filter(v => v.status === 'now' && (real || v.games.length || v.live.length));
    const soon = list.filter(v => v.status === 'soon' && (!v.s.auto || v.games.length));
    const crowns = new Map();
    done.forEach(v => v.champs.forEach(p => { if (!crowns.has(p.name)) crowns.set(p.name, []); crowns.get(p.name).push(v.s); }));
    const tally = [...crowns].sort((a, b) => (b[1].length - a[1].length) || (b[1][b[1].length - 1].n - a[1][a[1].length - 1].n) || a[0].localeCompare(b[0]));
    const firstNow = now[0];
    const crownSec = `<section class="sec"><h2>Crowns</h2><p class="hint">Top of the table when a ${real ? 'season' : 'year'} ends wins the crown.</p>${tally.length
      ? `<div class="card">${tally.map(([name, won]) => `<a class="frow" href="${link('player', name)}">${crowned(name)}<div><div class="nm">${esc(name)}${esc(you(name))}</div><div class="meta">${esc(listAnd(won.map(x => x.name)))}</div></div><div class="pct">${won.length}<span>${won.length === 1 ? 'crown' : 'crowns'}</span></div></a>`).join('')}</div>`
      : `<div class="card padded"><p class="hint" style="margin:0">No ${real ? 'season' : 'year'} has finished yet.${firstNow ? ` The first crown goes to whoever tops ${esc(firstNow.s.name)} when it ends on ${esc(fmtDate(firstNow.s.end))} ${firstNow.s.end.y}.` : ''}</p></div>`}</section>`;
    const nowCard = v => {
      const x = v.s, played = v.games.length;
      return `<a class="card padded scur" href="${link('season', x.id)}"><span class="ss-top"><b>${esc(x.name)}</b><span>${x.year ? 'This year' : esc(rangeText(x))}</span></span>${seasonBar(x)}
        <span class="ss-foot"><span>${esc(timeLeft(x))}</span><span>${played ? plural(played, 'game') + ' so far' : 'No games yet'}${v.live.length ? `, ${v.live.length} in progress` : ''}</span></span>
        ${v.champs.length ? `<span class="scur-lead">${crowned(v.champs[0].name, 's')}<span>${esc(champText(v, false))}</span></span>` : ''}</a>`;
    };
    const nowSec = now.length ? `<section class="sec"><h2>This ${real ? 'season' : 'year'}</h2>${now.map(nowCard).join('')}</section>` : '';
    const soonSec = soon.length ? `<section class="sec"><h2>Coming up</h2><div class="card">${soon.map(v => `<div class="kv"><span>${esc(v.s.name)}</span><span class="val">Starts ${esc(fmtDate(v.s.start))} ${v.s.start.y}, ${esc(lengthText(v.s.len))}</span></div>`).join('')}</div></section>` : '';
    const pastRow = v => {
      const x = v.s, c = v.champs;
      const second = v.m ? v.m.ranked.filter(p => p.rank === 2) : [], third = v.m ? v.m.ranked.filter(p => p.rank === 3) : [];
      const others = [second.length ? `${listAnd(second.map(p => p.name))} 2nd` : '', third.length ? `${listAnd(third.map(p => p.name))} 3rd` : ''].filter(Boolean).join(', ');
      const lead = c.length ? crowned(c[0].name) : '<span class="ftok" style="--c:#56605A" aria-hidden="true">–</span>';
      const line1 = c.length ? `${champText(v, true)}.${others ? ` ${others}.` : ''}` : v.games.length ? 'No scored games.' : 'No games played.';
      const line2 = [x.year ? '' : rangeText(x), endedEarly(x) ? 'ended early' : ''].filter(Boolean).join(', ');
      return `<a class="frow srow" href="${link('season', x.id)}">${lead}<div><div class="nm">${esc(x.name)}</div><div class="meta">${esc(line1)}</div>${line2 ? `<div class="meta dim">${esc(line2)}</div>` : ''}</div><div class="pct">${v.games.length}<span>${v.games.length === 1 ? 'game' : 'games'}</span></div></a>`;
    };
    const pastSec = done.length ? `<section class="sec"><h2>Past ${real ? 'seasons' : 'years'}</h2><div class="card">${[...done].reverse().map(pastRow).join('')}</div></section>` : '';
    const how = real
      ? '<p class="hint" style="margin:0">To start a new season, add a row to the Seasons tab with its start date; that ends the one before it. To finish a season early, type an end date, and the next season waits for its own row. When a season runs its full length, the next one starts by itself.</p>'
      : '<p class="hint" style="margin:0">Each season is a calendar year. To choose your own length, like 3 or 6 months, add a Seasons tab to the sheet. The README explains how.</p>';
    return head + banner() + nowSec + crownSec + soonSec + pastSec + `<section class="sec"><h2>How seasons work</h2><div class="card padded">${how}</div></section>`;
  }

  function viewSeason(id) {
    const back = `<a class="back" href="#/seasons">${ICON.back}Seasons</a>`;
    const v = seasonSummaries().find(x => x.s.id === id);
    if (!v) return back + '<div class="empty"><h2>Season not found</h2><p>It may have changed in the sheet.</p></div>';
    const x = v.s, m = v.m;
    const sub = x.year ? (v.status === 'done' ? 'Finished' : timeLeft(x))
      : `${rangeText(x)}. ${lengthText(x.len)}${endedEarly(x) ? ', ended early' : ''}${v.status === 'done' ? ', finished' : `. ${timeLeft(x)}`}`;
    const head = `${back}<header class="lt" style="margin-top:4px">${trail(11)}<div><h1>${esc(x.name)}</h1><p class="sub">${esc(sub)}</p></div></header>`;
    const show = shownInPicker(x) && !(state.year === periodOf(x)) ? `<button class="btn ghost" data-act="period" data-y="${esc(periodOf(x))}">Show ${esc(x.name)} across the app</button>` : '';
    if (!m) {
      const live = v.live.length && v.status !== 'done' ? `<section class="sec"><h2>In progress</h2><div class="glist">${v.live.map(liveItem).join('')}</div></section>` : '';
      return head + `<div class="empty"><h2>No results ${v.status === 'done' ? 'in this season' : 'yet'}</h2><p>${v.status === 'soon' ? 'Games finished once it starts will appear here.' : v.status === 'now' ? 'Games appear here once they have a winner.' : 'No games finished while it ran.'}</p></div>` + live + show;
    }
    const c = v.champs[0];
    const hero = c ? `<div class="card padded shero">${crowned(c.name, 'l')}<div><div class="k">${v.status === 'done' ? 'Crowned' : 'Leading so far'}</div><div class="n">${esc(listAnd(v.champs.map(p => p.name)))}</div><div class="meta">${cap(SCORE_WORD)} ${fmt1(c.league)}, ${plural(c.wins, 'win')} from ${plural(c.played, 'game')}</div></div></div>` : '';
    const mostWins = Math.max(0, ...m.board.map(p => p.wins));
    const winners = m.board.filter(p => p.wins === mostWins);
    const fav = [...m.factions].sort((a, b) => b.plays - a.plays)[0];
    const kv = (label, val, href) => (href ? `<a class="kv" href="${href}"><span>${label}</span><span class="val">${val}</span></a>` : `<div class="kv"><span>${label}</span><span class="val">${val}</span></div>`);
    const facts = [
      kv('Games', esc(plural(v.games.length, 'game')) + (v.live.length && v.status !== 'done' ? `, ${v.live.length} in progress` : '')),
      mostWins ? kv('Most wins', `${esc(listAnd(winners.map(p => p.name)))}, ${plural(mostWins, 'win')}`) : '',
      fav && fav.plays ? kv('Most picked', `${ftok(fav.info.name, 's')}${esc(fav.info.short)}, ${plural(fav.plays, 'time')}`) : '',
      m.top ? kv('Highest score', `${esc(m.top.r.player)}, ${esc(m.top.r.score)}`, link('game', m.top.g.key)) : '',
      m.goty ? kv(v.status === 'done' ? 'Game of the season' : 'Game of the season so far', `Game ${esc(m.goty.g.id)}`, link('game', m.goty.g.key)) : '',
    ].join('');
    const table = `<section class="sec"><h2>${v.status === 'done' ? 'Final table' : 'Table so far'}</h2><div class="card"><ol class="rows">${m.ranked.map(p => standingRow(p)).join('')}</ol></div>${m.tieNotes.length ? `<p class="hint tie-note">${m.tieNotes.map(esc).join(' ')}</p>` : ''}</section>`;
    const games = `<section class="sec"><h2>Games</h2>${v.live.length && v.status !== 'done' ? `<h3 class="subh">In progress</h3><div class="glist">${v.live.map(liveItem).join('')}</div><h3 class="subh">Finished</h3>` : ''}<div class="glist">${[...v.games].reverse().map(gameItem).join('')}</div></section>`;
    return head + hero + show + table + `<section class="sec"><h2>The season in brief</h2><div class="card">${facts}</div></section>` + games;
  }

  /* ---------- Game setup ---------- */
  const DECK_COLOURS = { standard: '#6F8FB0', exiles: '#A0748F' };
  const dtok = deck => {
    const c = /exile|partisan/i.test(deck) ? DECK_COLOURS.exiles : /standard/i.test(deck) ? DECK_COLOURS.standard : '#7A8077';
    return `<span class="ftok mtok dtok" style="--c:${c}" title="${esc(deck)}" aria-hidden="true">${ICON.cards}</span>`;
  };
  // The map and deck for the next game: whichever has been used least in the season going on now (or this year
  // without one), counting games still being played. A tie goes to the deck used least with that map, then to
  // whichever was used longest ago, then the order in config.js.
  function nextSetup() {
    const t = todayDate();
    const cur = state.seasons.find(x => x.start.t <= t.t && t.t <= x.end.t);
    const pool = state.all.filter(g => (cur ? g.sk === cur.id : g.year === t.y));
    const tally = (options, of) => {
      const count = new Map(options.map(o => [o, 0])), last = new Map(options.map(o => [o, -1]));
      pool.forEach((g, i) => { const v = of(g); if (count.has(v)) { count.set(v, count.get(v) + 1); last.set(v, i); } });
      return { count, last };
    };
    const choose = (options, { count, last }, also) => [...options].sort((a, b) => (count.get(a) - count.get(b)) || (also ? also(a) - also(b) : 0) || (last.get(a) - last.get(b)))[0];
    const maps = setupMaps(), m = tally(maps, g => g.map), map = choose(maps, m);
    const d = tally(SETUP_DECKS, g => g.deck), deck = choose(SETUP_DECKS, d, x => pool.filter(g => g.map === map && g.deck === x).length);
    return { map, deck, label: cur ? cur.name : String(t.y), maps: m.count, decks: d.count, games: pool.length, noDecks: pool.length > 0 && !pool.some(g => g.deck) };
  }

  function viewSetup() {
    const n = nextSetup();
    const head = `<a class="back" href="#/home">${ICON.back}Home</a><header class="lt" style="margin-top:4px">${trail(1)}<div><h1>Game setup</h1><p class="sub">The same setup for every game, and what to play next.</p></div></header>`;
    const next = `<section class="sec" style="margin-top:0"><h2>Next game</h2><div class="card padded nextgame">
      <div class="ng-row">${mtok(n.map)}<div><div class="k">Map</div><div class="v">${esc(n.map)}</div></div></div>
      <div class="ng-row">${dtok(n.deck)}<div><div class="k">Card deck</div><div class="v">${esc(n.deck)}</div></div></div>
      <p class="hint" style="margin:2px 0 0">The ones used least in ${esc(n.label)}, counting games still being played, so the maps and decks even out over the season.</p></div></section>`;
    const rules = `<section class="sec"><h2>Rules for every game</h2><div class="card"><ul class="rules">${SETUP_RULES.map(r => `<li>${ICON.check}<span>${esc(r)}</span></li>`).join('')}</ul></div></section>`;
    const rows = (counts, chosen, tokFn) => {
      const top = Math.max(1, ...counts.values());
      return `<div class="card">${[...counts].map(([k, c]) => `<div class="frow">${tokFn(k)}<div><div class="nm">${esc(k)}${k === chosen ? ' <span class="pill nextpill">Next</span>' : ''}</div><div class="bar mini"><i class="w" style="width:${(100 * c) / top}%"></i></div></div><div class="pct">${c}<span>${c === 1 ? 'game' : 'games'}</span></div></div>`).join('')}</div>`;
    };
    const usage = `<section class="sec"><h2>So far in ${esc(n.label)}</h2><p class="hint">${n.games ? `Across ${plural(n.games, 'game')}, including any still being played.` : 'No games yet, so it starts with the first in the list.'}</p>
      <h3 class="subh">Maps</h3>${rows(n.maps, n.map, mtok)}<h3 class="subh">Card decks</h3>${rows(n.decks, n.deck, dtok)}
      ${n.noDecks ? '<p class="hint" style="margin-top:10px">Pick each game\'s deck in the Deck column on the Games tab, so the app can keep the decks even too.</p>' : ''}</section>`;
    return head + next + rules + usage + '<p class="hlinks" style="margin-top:18px"><a class="slink" href="#/points">How scoring works</a></p>';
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
    const byYear = state.year === 'all' && new Set(m.games.map(g => g.year).filter(Boolean)).size > 1;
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
    const head = `<header class="lt">${trail(8)}<div><h1>Stats</h1><p class="sub">${state.all.length ? yearPicker() + ' ' : ''}Everything across ${state.year === 'all' ? 'every season' : `the ${periodNoun()}`}</p></div></header>`;
    if (!m || !m.games.length) return head + banner() + emptyState();
    const fSort = sortChoice('factions');
    const byRate = dir => (a, b) => dir * (a.wins / a.plays - b.wins / b.plays) || (b.plays - a.plays) || a.info.name.localeCompare(b.info.name);
    const fOrder = { played: (a, b) => (b.plays - a.plays) || (b.wins / b.plays - a.wins / a.plays) || a.info.name.localeCompare(b.info.name), 'rate-desc': byRate(-1), 'rate-asc': byRate(1), type: byRate(-1) }[fSort];
    const played = m.factions.filter(f => f.plays).sort(fOrder);
    const unplayed = m.factions.filter(f => !f.plays);
    const frow = f => `<a class="frow" href="${link('faction', f.info.name)}">${ftok(f.info.name)}<div><div class="nm">${esc(f.info.name)}</div><div class="meta">${plural(f.plays, 'game')}, average ${fmt1(f.avg)}${f.topBy ? `, mostly ${esc(f.topBy[0])}` : ''}</div>
      <div class="bar mini"><i class="w" style="width:${pct(f.wins, f.plays)}%"></i></div></div><div class="pct">${pct(f.wins, f.plays)}%<span>${plural(f.wins, 'win')}</span></div></a>`;
    // By type: militant factions, then insurgent, each with the group's overall win rate.
    const frows = fSort !== 'type' ? played.map(frow).join('') : [...FACTION_TYPES, [undefined, 'Not a Root faction']].map(([type, label]) => {
      const group = played.filter(f => f.info.type === type);
      if (!group.length) return '';
      const plays = group.reduce((a, f) => a + f.plays, 0), wins = group.reduce((a, f) => a + f.wins, 0);
      return `<div class="fgroup"><b>${label}</b><span>${pct(wins, plays)}% won across ${plural(plays, 'pick')}</span></div>${group.map(frow).join('')}`;
    }).join('');
    const fHint = { played: 'Win rate, most played first.', 'rate-desc': 'Highest win rate first.', 'rate-asc': 'Lowest win rate first.', type: 'Militant factions, then insurgent, each by win rate.' }[fSort];
    const mSort = sortChoice('maps');
    const maps = [...m.maps].sort({ played: (a, b) => (b.games - a.games) || a.name.localeCompare(b.name), least: (a, b) => (a.games - b.games) || a.name.localeCompare(b.name), name: (a, b) => a.name.localeCompare(b.name) }[mSort]);
    const mrows = maps.map(s => `<div class="frow maprow${s.games ? '' : ' off'}">${mtok(s.name)}<div><div class="nm">${esc(s.name)}</div>
      <div class="meta">${!s.games ? 'Not played yet' : `${s.topPlayer ? `<span class="who-won">${tok(s.topPlayer[0], 'xs')}${esc(s.topPlayer[0])}, ${plural(s.topPlayer[1], 'win')}</span>` : ''}${s.topFaction ? `<span class="who-won">${ftok(s.topFaction[0], 'xs')}${esc(factionInfo(s.topFaction[0]).short)}, ${plural(s.topFaction[1], 'win')}</span>` : ''}`}</div></div>
      <div class="pct">${s.games || '–'}<span>${s.games === 1 ? 'game' : 'games'}</span></div></div>`).join('');
    const tt = m.winTypeTotals, total = tt.points + tt.dominance + tt.coalition;
    const split = total ? `<div class="split" role="img" aria-label="Points ${tt.points}, dominance ${tt.dominance}, coalition ${tt.coalition}">
      ${tt.points ? `<i style="flex:${tt.points};background:var(--lantern)">${tt.points}</i>` : ''}${tt.dominance ? `<i style="flex:${tt.dominance};background:var(--moss)">${tt.dominance}</i>` : ''}${tt.coalition ? `<i style="flex:${tt.coalition};background:#9FC9D8">${tt.coalition}</i>` : ''}</div>
      <div class="legend"><span><i style="background:var(--lantern)"></i>Points</span><span><i style="background:var(--moss)"></i>Dominance</span><span><i style="background:#9FC9D8"></i>Coalition</span></div>` : '<p class="hint">No wins logged yet.</p>';
    const body = `
      <section class="sec" style="margin-top:0"><h2>${state.year === 'all' ? 'Wins over time' : `Wins through the ${periodNoun()}`}</h2><p class="hint">Running total after each game${me() ? '. Your line is the bold one.' : '.'}</p><div class="card padded" style="padding-bottom:4px">${winsChart()}</div></section>
      <section class="sec" id="s-factions">${sortHead('factions', 'Factions')}<p class="hint">${fHint}</p><div class="card">${frows}${unplayed.length ? `<div class="unplayed">Not played yet: ${esc(listAnd(unplayed.map(f => f.info.name)))}</div>` : ''}</div></section>
      ${matchupSection()}
      ${lineupSection()}
      <section class="sec" id="s-maps">${sortHead('maps', 'Maps')}<div class="card">${mrows}</div></section>
      ${mapGrid()}
      ${closeGames()}
      ${spreadSection()}
      <section class="sec" id="s-records"><h2>Records</h2><p class="hint">Who holds each one${state.year === 'all' ? ' across every season' : ''}. A tie stays with whoever set it first.</p><div class="card">${m.records.map(({ def, best }) => recordRow(def, best && best.x, best && best.p.name)).join('')}</div></section>
      <section class="sec"><h2>How games were won</h2><div class="card padded">${split}</div></section>${activitySection()}${gameLength()}`;
    return head + banner() + jumpLinks(body) + body;
  }

  // Shortcuts along the top of Stats to each part of the page; only parts that are showing get one.
  const JUMPS = [['s-factions', 'Factions'], ['s-matchups', 'Matchups'], ['s-lineups', 'Line-ups'], ['s-maps', 'Maps'], ['s-close', 'Close games'], ['s-spread', 'Scores'], ['s-records', 'Records'], ['s-activity', 'Activity']];
  function jumpLinks(body) {
    const have = JUMPS.filter(([id]) => body.includes(`id="${id}"`));
    if (have.length < 2) return '';
    return `<nav class="jump" aria-label="Jump to part of Stats">${have.map(([id, label]) => `<button type="button" class="chip" data-act="jump" data-to="${id}">${label}</button>`).join('')}</nav>`;
  }

  // How one faction does against each other faction it has shared a game with.
  function matchupRows(name) {
    const row = M().matchups.get(name);
    if (!row) return '';
    const n = h => h.w + h.l + h.t;
    return [...row].map(([b, h]) => ({ b, h, n: n(h) })).filter(x => x.n)
      .sort((x, y) => (y.h.w / y.n - x.h.w / x.n) || (y.n - x.n) || x.b.localeCompare(y.b))
      .map(({ b, h, n: tot }) => `<a class="frow" href="${link('faction', b)}">${ftok(b)}<div><div class="nm">vs ${esc(b)}</div><div class="meta">Ahead in ${h.w} of ${plural(tot, 'game')}${h.t ? `, level in ${h.t}` : ''}</div>
        <div class="bar mini"><i class="w" style="width:${pct(h.w, tot)}%"></i></div></div><div class="pct">${pct(h.w, tot)}%<span>ahead</span></div></a>`).join('');
  }

  // Which faction usually finishes higher when two are in the same game.
  function matchupSection() {
    const m = M();
    const withData = FACTIONS.filter(f => m.matchups.has(f.name));
    if (!withData.length) return '';
    const n = h => h.w + h.l + h.t;
    // The most one-sided pairings with at least 3 games together, each pair once.
    const pairs = [];
    withData.forEach(fa => m.matchups.get(fa.name).forEach((h, b) => { if (fa.name < b && n(h) >= 3 && h.w !== h.l) pairs.push(h.w > h.l ? { a: fa.name, b, h } : { a: b, b: fa.name, h: { w: h.l, l: h.w, t: h.t } }); }));
    pairs.sort((x, y) => (y.h.w / n(y.h) - x.h.w / n(x.h)) || (n(y.h) - n(x.h)) || x.a.localeCompare(y.a));
    const oneSided = pairs.slice(0, 3).map(({ a, b, h }) => `<li>${ftok(a, 's')}<span><b>${esc(a)}</b> finishes ahead of <b>${esc(b)}</b> in ${h.w} of ${plural(n(h), 'game')}.</span></li>`).join('');
    const most = [...withData].sort((a, b) => (m.factions.find(x => x.info.name === b.name).plays - m.factions.find(x => x.info.name === a.name).plays))[0].name;
    const saved = store.get('woodland-ledger:matchup');
    const pick = withData.some(f => f.name === saved) ? saved : most;
    const rows = matchupRows(pick);
    return `<section class="sec" id="s-matchups"><h2>Faction matchups</h2><p class="hint">When two factions are in the same game, which one usually finishes higher.</p>
      ${oneSided ? `<div class="card padded onesided"><h3>Most one-sided</h3><ul>${oneSided}</ul></div>` : ''}
      <div class="pickrow"><span>How</span><select class="chip sort" data-matchup aria-label="Choose a faction">${withData.map(f => `<option value="${esc(f.name)}"${f.name === pick ? ' selected' : ''}>${esc(f.name)}</option>`).join('')}</select><span>does against the rest</span></div>
      <div class="card">${rows}</div></section>`;
  }

  // Games decided by a point or two, the biggest wins and the average winning score.
  function closeGames() {
    const m = M();
    if (!m.margins.length) return '';
    const avg = list => list.reduce((a, b) => a + b, 0) / list.length;
    const line = x => `<a class="kv cg" href="${link('game', x.g.key)}"><span>Game ${esc(x.g.id)}: ${esc(x.winner.player)} beat ${esc(x.runner.player)}<br><small>${x.winner.score}–${x.runner.score}${x.g.map ? ` on ${esc(x.g.map)}` : ''}, ${esc(facName(x.winner))}</small></span><span class="val">${x.v ? `by ${x.v}` : 'same score'}</span></a>`;
    const newest = (a, b) => (b.g.seq ?? 0) - (a.g.seq ?? 0);
    const close = m.margins.filter(x => x.v <= 2).sort((a, b) => (a.v - b.v) || newest(a, b));
    const closest = close.length ? close.slice(0, 3) : [...m.margins].sort((a, b) => (a.v - b.v) || newest(a, b)).slice(0, 1);
    const blowouts = [...m.margins].sort((a, b) => (b.v - a.v) || newest(a, b)).slice(0, 3);
    return `<section class="sec" id="s-close"><h2>Close games and blowouts</h2><p class="hint">Games won on points by one player, where the winner and runner-up both have a score. Dominance wins and coalitions aren't included.</p>
      <div class="card">
        <div class="kv"><span>Average winning score</span><span class="val">${fmt1(avg(m.winScores))}</span></div>
        <div class="kv"><span>Average winning margin</span><span class="val">${fmt1(avg(m.margins.map(x => x.v)))} points</span></div>
      </div>
      <h3 class="subh">${close.length ? 'Decided by 2 points or fewer' : 'Closest finish so far'}</h3>
      <div class="card">${closest.map(line).join('')}${close.length > closest.length ? `<details class="more"><summary>Show all ${close.length}</summary>${close.slice(closest.length).map(line).join('')}</details>` : ''}</div>
      <h3 class="subh">Biggest wins</h3>
      <div class="card">${blowouts.map(line).join('')}</div></section>`;
  }

  // How often you play: games per month, the busiest stretch, and games running side by side.
  function activitySection() {
    const m = M();
    const done = m.games.filter(g => g.date);
    if (!done.length) return '';
    const all = state.year === 'all';
    const crossesYear = spansYears();
    const counts = all
      ? [...new Set(done.map(g => g.date.y))].sort().map(y => ({ label: String(y), short: String(y).slice(2), n: done.filter(g => g.date.y === y).length }))
      : periodMonths().map(({ y, m: mo }) => ({ label: MONTHS[mo - 1] + (crossesYear ? ` ${y}` : ''), short: MONTHS[mo - 1][0], n: done.filter(g => g.date.y === y && g.date.m === mo).length }));
    const each = all ? (state.realSeasons ? 'year' : 'season') : 'month';
    const top = Math.max(...counts.map(c => c.n));
    const bars = `<div class="months" role="img" aria-label="${esc(counts.map(c => `${c.label} ${c.n}`).join(', '))}">${counts.map(c => `<div class="mcol${c.n === top && top ? ' top' : ''}"><span class="mn">${c.n || ''}</span><i style="height:${top ? Math.max(c.n ? 6 : 0, (100 * c.n) / top) : 0}%"></i><span class="ml">${esc(c.short)}</span></div>`).join('')}</div>`;
    const busiest = counts.filter(c => c.n === top);
    // Most games on the go at once, counting games still being played.
    const span = [...m.games, ...(state.live || [])].map(g => {
      const a = (g.start || g.end || g.date);
      const b = g.end || (g.live ? { t: Date.now() } : a);
      return a ? [a.t, b.t] : null;
    }).filter(Boolean);
    let most = 0, mostAt = null;
    span.forEach(([a]) => { const n = span.filter(([x, y]) => x <= a && a <= y).length; if (n > most) { most = n; mostAt = a; } });
    const sorted = [...done].sort((a, b) => a.date.t - b.date.t);
    let gap = null;
    for (let i = 1; i < sorted.length; i++) {
      const d = Math.round((sorted[i].date.t - sorted[i - 1].date.t) / 864e5);
      if (!gap || d > gap.d) gap = { d, from: sorted[i - 1], to: sorted[i] };
    }
    const spanDays = sorted.length > 1 ? (sorted[sorted.length - 1].date.t - sorted[0].date.t) / 864e5 : 0;
    const at = t => { const d = new Date(t); return `${d.getUTCDate()} ${MON[d.getUTCMonth()]}`; };
    return `<section class="sec" id="s-activity"><h2>Activity</h2><p class="hint">Games finished each ${each}.</p>
      <div class="card padded">${bars}</div>
      <div class="card act" style="margin-top:10px">
        <div class="kv"><span>Busiest ${each}</span><span class="val">${esc(listAnd(busiest.map(c => c.label)))}, ${plural(top, 'game')}</span></div>
        ${most > 1 ? `<div class="kv"><span>Most games on the go at once</span><span class="val">${most}, around ${esc(at(mostAt))}</span></div>` : ''}
        ${sorted.length > 1 ? `<div class="kv"><span>A game finished every</span><span class="val">${fmt1(spanDays / (sorted.length - 1))} days</span></div>` : ''}
        ${gap && gap.d > 0 ? `<div class="kv"><span>Longest wait for a result</span><span class="val">${plural(gap.d, 'day')}, ${esc(fmtDate(gap.from.date))} to ${esc(fmtDate(gap.to.date))}</span></div>` : ''}
      </div></section>`;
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
    grid: [['rate', 'Win rate'], ['avg', 'Average score'], ['games', 'Games']],
  };
  const sortKey = list => `woodland-ledger:sort-${list}`;
  function sortChoice(list) {
    const v = store.get(sortKey(list));
    return SORTS[list].some(([k]) => k === v) ? v : SORTS[list][0][0];
  }
  function sortHead(list, title, verb = 'Sort') {
    const cur = sortChoice(list);
    return `<div class="sechead"><h2>${title}</h2><select class="chip sort" data-sort="${list}" aria-label="${verb} ${title.toLowerCase()}">${SORTS[list].map(([k, label]) => `<option value="${k}"${k === cur ? ' selected' : ''}>${label}</option>`).join('')}</select></div>`;
  }

  // A season or year counts as done once it's over, or in its last month.
  function seasonDone(v) {
    if (v === 'all') return false;
    const t = todayDate();
    if (isSeasonId(v)) { const x = seasonById(v); return !!x && (t.t > x.end.t || (t.y === x.end.y && t.m === x.end.m)); }
    return t.y > v || (t.y === v && t.m === 12);
  }

  /* ---------- Recap ---------- */
  function recapSlides() {
    const m = M(), g = m.games, n = g.length, mine = me() && M().players.has(me()) ? me() : null;
    if (!n) return [];
    const now = new Date();
    const yr = state.year;
    const done = seasonDone(yr);
    const title = yr === 'all' ? 'All time' : `${periodLabel(yr)} ${done ? 'in review' : 'so far'}`;
    const noun = periodKind(yr) === 'season' ? 'season' : 'year';
    const slides = [];
    const fUsed = m.factions.filter(f => f.plays && !f.info.unknown).length, mUsed = m.maps.filter(x => x.games && MAPS.includes(x.name)).length;
    let byPeriod = [];
    if (yr === 'all') { const per = new Map(); m.months.forEach((c, k) => per.set(k.slice(0, 4), (per.get(k.slice(0, 4)) || 0) + c)); byPeriod = [...per]; }
    else byPeriod = periodMonths(yr).map(({ y, m: mo }) => [MON[mo - 1], m.months.get(`${y}-${pad(mo)}`) || 0]);
    const most = Math.max(1, ...byPeriod.map(x => x[1]));
    const bars = `<div class="s-bars" aria-hidden="true">${byPeriod.map(([label, c]) => `<span><i style="height:${c ? Math.max(8, Math.round((c / most) * 100)) : 4}%" class="${c ? '' : 'none'}"></i><small>${esc(yr === 'all' ? label : label.charAt(0))}</small></span>`).join('')}</div>`;
    const picked = new Set(m.factions.filter(f => f.plays).map(f => f.info.name));
    const toks = `<div class="s-toks" aria-hidden="true">${FACTIONS.map(f => `<span class="${picked.has(f.name) ? '' : 'off'}">${ftok(f.name, 's')}</span>`).join('')}</div>`;
    slides.push({ title, art: bars + toks, big: String(n), label: n === 1 ? 'game of Root' : 'games of Root', lines: [m.months.size ? `Played across ${plural(m.months.size, 'month')}` : '', `${fUsed} of 13 factions picked`, `${mUsed} of ${MAPS.length} maps used`].filter(Boolean) });

    const playerSlide = p => ({ title: p.name === mine ? `Your ${noun}` : `${p.name}'s ${noun}`, player: p.name, accent: colour(p.name), big: String(p.wins), label: `${p.wins === 1 ? 'win' : 'wins'} from ${plural(p.played, 'game')}`,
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

    if (m.goty) {
      const x = m.goty, w = x.winner;
      const others = x.g.rows.filter(r => r !== w && r.score != null && !r.hidden);
      slides.push({ title: `${gotyName(yr)}${yr === 'all' || done ? '' : ' so far'}`, big: `Game ${x.g.id}`, word: true, player: w.player, accent: colour(w.player),
        label: x.v ? `won by ${plural(x.v, 'point')}` : 'won on the same score',
        lines: [`${w.player} beat ${x.runner.player}, ${w.score} to ${x.runner.score}`, `${w.player} as ${facShort(w)}${x.g.map ? ` on ${x.g.map}` : ''}`,
          others.length >= 2 && others.length === x.g.rows.length - 1 ? `All ${x.g.rows.length} players within ${plural(x.spread, 'point')}` : '', x.g.days ? `Took ${took(x.g)}, finished ${fmtDate(x.g.date)}` : fmtDate(x.g.date)] });
    }
    const tt = m.winTypeTotals;
    if (tt.points + tt.dominance + tt.coalition) slides.push({ title: 'How games were won', big: String(tt.dominance), label: tt.dominance === 1 ? 'dominance win' : 'dominance wins', accent: '#A7C97A', lines: [`${plural(tt.points, 'game')} won on points`, `${plural(tt.coalition, 'coalition win')}`] });

    const timed = m.games.filter(x => x.days != null);
    if (timed.some(x => x.days > 0)) {
      const long = [...timed].sort((a, b) => b.days - a.days)[0];
      const avg = timed.reduce((a, x) => a + x.days, 0) / timed.length;
      slides.push({ title: 'Longest game', big: String(long.days), label: `days for game ${long.id}`, accent: '#9FC9D8', lines: [`${fmtDate(long.start)} to ${fmtDate(long.end)}`, long.winners.some(r => !r.hidden) ? `Won by ${listAnd(long.winners.filter(r => !r.hidden).map(r => r.player))}` : '', `Average game: ${fmt1(avg)} days`] });
    }

    const busy = [...m.months.entries()].sort((a, b) => b[1] - a[1])[0];
    if (busy) { const [by, bm] = busy[0].split('-').map(Number); slides.push({ title: 'Busiest month', big: MONTHS[bm - 1], word: true, label: `${plural(busy[1], 'game')}${state.year === 'all' || spansYears() ? ` in ${by}` : ''}`, lines: [] }); }

    m.board.filter(p => p.name !== mine).forEach(p => slides.push(playerSlide(p)));
    slides.forEach(s => { s.lines = (s.lines || []).filter(Boolean); });
    return slides;
  }

  function viewRecap() {
    const m = M();
    const head = `<header class="lt">${trail(9)}<div><h1>Recap</h1><p class="sub">${state.all.length ? yearPicker() + ' ' : ''}Swipe through ${state.year === 'all' ? 'every season' : `the ${periodNoun()}`}</p><p class="sub"><a class="slink" href="#/seasons">${ICON.crown}${state.realSeasons ? 'All seasons' : 'Every season'}</a></p></div></header>`;
    if (!m || !m.games.length) return head + banner() + emptyState();
    const slides = recapSlides();
    state.slides = slides;
    const html = slides.map((s, i) => `<article class="slide${PAPER ? ' paper' : ''}" style="--accent:${s.accent || 'var(--lantern)'}" aria-label="${esc(s.title)}">
      <h3>${esc(s.title)}</h3>${s.art || ''}${s.player ? tok(s.player, 'l') : s.faction ? `<span style="margin-top:18px">${ftok(s.faction, 'l')}</span>` : ''}
      <div class="big${s.word ? ' word' : ''}">${esc(s.big)}</div><p class="lab">${esc(s.label)}</p>
      ${s.lines.length ? `<ul>${s.lines.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
      <button class="btn ghost" data-act="share-slide" data-i="${i}">${ICON.share}Share</button></article>`).join('');
    return head + banner() + `<div class="deck" id="deck">${html}</div><div class="dots" id="dots" aria-hidden="true">${slides.map((_, i) => `<i class="${i ? '' : 'on'}"></i>`).join('')}</div>${timelineSection()}`;
  }

  // The season as a story: first wins, records broken, big badges and changes at the top, month by month.
  function timelineSection() {
    const tl = M().timeline;
    if (!tl.length) return '';
    const months = [];
    tl.forEach(x => {
      const key = x.g.date ? `${x.g.date.y}-${x.g.date.m}` : 'none';
      if (!months.length || months[months.length - 1].key !== key) months.push({ key, d: x.g.date, items: [] });
      months[months.length - 1].items.push(x);
    });
    const label = d => (d ? `${MONTHS[d.m - 1]}${state.year === 'all' || spansYears() ? ` ${d.y}` : ''}` : 'Undated');
    return `<section class="sec"><h2>${state.year === 'all' ? 'Timeline' : `${cap(periodNoun())} timeline`}</h2><p class="hint">The moments that made ${state.year === 'all' ? 'every season' : `the ${periodNoun()}`}, in order. Tap one to see the game.</p>
      <div class="timeline">${months.map(mo => `<h3 class="tl-month">${esc(label(mo.d))}</h3><ol class="tl">${mo.items.map(x => `<li><a href="${link('game', x.g.key)}"><span class="ic">${ICON[x.icon] || ICON.first}</span><span><span class="tl-text">${x.html}</span><span class="tl-meta">${x.extra ? `${esc(x.extra)}. ` : ''}Game ${esc(x.g.id)}, ${esc(fmtDate(x.g.date))}</span></span></a></li>`).join('')}</ol>`).join('')}</div></section>`;
  }

  /* ---------- Share images ---------- */
  const C_SERIF = '"Alegreya", ui-serif, "New York", "Iowan Old Style", Georgia, serif';
  // Shared images can't switch Alegreya to its level figures, so numbers use the phone's serif.
  const C_FIGS = 'ui-serif, "New York", "Iowan Old Style", Georgia, serif';
  // Load the heading font early, so shared images can use it.
  if (document.fonts && document.fonts.load) document.fonts.load('600 40px "Alegreya"').catch(() => {});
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
    // Six-digit colours only, so a transparency can be added to them.
    const accent = (c => { const h = String(c).replace('#', ''); return '#' + (h.length === 3 || h.length === 4 ? h.slice(0, 3).split('').map(x => x + x).join('') : h.slice(0, 6)); })(spec.accent || '#F2B84B');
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
    x.fillStyle = L.ink3; x.font = `${PAPER ? 'italic 500' : '600'} 34px ${PAPER ? C_FIGS : C_SANS}`; x.fillText('Crown of the Woods', 84, 120);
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
      const size = fitFont(x, spec.big, 600, spec.word ? 150 : 230, /\d/.test(spec.big) ? C_FIGS : C_SERIF, W - 168);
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
      if (r.sub) {
        x.font = `600 56px ${C_FIGS}`; x.fillText(r.right, W - 96, y + 66);
        x.font = `600 30px ${C_SANS}`; x.fillText(r.sub, W - 96, y + 106);
      } else {
        x.font = `600 ${r.highlight ? 40 : 56}px ${r.highlight ? C_SANS : C_FIGS}`; x.fillText(r.right, W - 96, y + 80);
      }
      x.textAlign = 'left';
      y += h;
    });
    if (spec.foot) { x.fillStyle = L.ink3; fitFont(x, spec.foot, 400, 32, C_SANS, W - 168); x.fillText(spec.foot, 84, H - 84); }
    return c;
  }

  function gameSpec(g) {
    return {
      title: `Game ${g.id}`,
      subtitle: `${dateRange(g)}${g.map ? `${g.days > 0 ? ',' : ''} on ${g.map}` : ''}`,
      rows: vis(g).map(r => ({ name: r.player, letter: r.player.charAt(0).toUpperCase(), colour: colour(r.player), detail: facName(r), right: r.score != null ? String(r.score) : r.win ? `${WIN_LABEL[r.winType]} win` : '–', sub: r.win && r.score != null ? `${WIN_LABEL[r.winType]} win` : '', highlight: r.win })),
      foot: g.notes.join(' ').slice(0, 90) || (state.realSeasons ? `Root, ${g.season ? g.season.name : g.year}` : g.year ? `Root, ${g.year} season` : 'Root'),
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
    sheet.addEventListener('click', e => { if (e.target === sheet || e.target.closest('[data-act="close-sheet"]')) { sheet.remove(); URL.revokeObjectURL(url); sheetClosed(); } });
    openSheet(sheet);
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
    sheet.addEventListener('click', e => { if (e.target === sheet || e.target.closest('[data-act="close-sheet"]')) { sheet.remove(); sheetClosed(); } });
    openSheet(sheet);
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
    const tab = { home: 'home', players: 'players', player: 'players', compare: 'players', games: 'games', game: 'games', stats: 'stats', faction: 'stats', recap: 'recap', seasons: 'recap', season: 'recap' }[route] || 'home';
    let html;
    if (route === 'players') html = viewPlayer(null);
    else if (route === 'player') html = viewPlayer(arg);
    else if (route === 'compare') html = viewCompare(args[0], args[1]);
    else if (route === 'games') html = viewGames();
    else if (route === 'game') html = viewGame(arg);
    else if (route === 'stats') html = viewStats();
    else if (route === 'recap') html = viewRecap();
    else if (route === 'points') html = viewPoints();
    else if (route === 'setup') html = viewSetup();
    else if (route === 'faction') html = viewFaction(arg);
    else if (route === 'seasons') html = viewSeasons();
    else if (route === 'season') html = viewSeason(arg);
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
    if (document.querySelector('.sheet')) return;
    if (e.key === 'ArrowRight') goToPlayer(1);
    if (e.key === 'ArrowLeft') goToPlayer(-1);
  });

  // Pop-up panels: focus moves into them when they open and back to where it was when they close.
  let sheetFrom = null;
  const openSheet = sheet => {
    sheetFrom = document.activeElement;
    sheet.setAttribute('aria-modal', 'true');
    document.body.appendChild(sheet);
    const first = sheet.querySelector('button, a[href]');
    if (first) first.focus();
  };
  const sheetClosed = () => { if (sheetFrom && document.contains(sheetFrom)) sheetFrom.focus({ preventScroll: true }); sheetFrom = null; };
  const closeSheets = () => { const open = document.querySelectorAll('.sheet'); open.forEach(el => el.remove()); if (open.length) sheetClosed(); };
  document.addEventListener('keydown', e => { if (e.key === 'Escape') closeSheets(); });

  window.addEventListener('hashchange', () => {
    closeSheets();
    state.scroll[state.lastHash] = window.scrollY;
    render();
    const y = state.scroll[location.hash];
    window.scrollTo(0, y || 0);
    state.lastHash = location.hash;
    // Tell screen readers which page opened, without reading the whole page out.
    const h1 = document.querySelector('#view h1'), say = document.getElementById('announce');
    if (say) say.textContent = h1 ? h1.textContent : '';
  });

  let jumpTick = false, jumpHold = 0;
  window.addEventListener('scroll', () => {
    if (jumpTick) return;
    jumpTick = true;
    requestAnimationFrame(() => {
      jumpTick = false;
      const nav = document.querySelector('.jump');
      if (!nav) return;
      nav.classList.toggle('stuck', nav.getBoundingClientRect().top <= parseFloat(getComputedStyle(nav).top) + 0.5);
      if (Date.now() < jumpHold) return;
      const line = nav.getBoundingClientRect().bottom + 40;
      let current = null;
      nav.querySelectorAll('[data-to]').forEach(b => { const t = document.getElementById(b.dataset.to); if (t && t.getBoundingClientRect().top <= line) current = b; });
      nav.querySelectorAll('[data-to]').forEach(b => b.classList.toggle('on', b === current));
      if (current && current.dataset.to !== nav.dataset.shown) {
        nav.dataset.shown = current.dataset.to;
        nav.scrollTo({ left: current.offsetLeft - 18, behavior: 'smooth' });
      }
    });
  }, { passive: true });

  document.addEventListener('click', e => {
    const el = e.target.closest('[data-act]');
    if (!el) return;
    const act = el.dataset.act;
    if (act === 'refresh') load();
    else if (act === 'who') openWho();
    else if (act === 'badge-flip') el.classList.toggle('flip');
    else if (act === 'jump') {
      const target = document.getElementById(el.dataset.to);
      if (target) {
        jumpHold = Date.now() + 1000;
        el.parentNode.querySelectorAll('[data-to]').forEach(b => b.classList.toggle('on', b === el));
        el.parentNode.dataset.shown = el.dataset.to;
      }
      if (target) target.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
    }
    else if (act === 'set-me') setMe(el.dataset.name);
    else if (act === 'skip-me') { store.set(STORE.asked, '1'); render(); }
    else if (act === 'year') { state.year = readPeriod(el.dataset.y); applyYear(); render(); window.scrollTo(0, 0); }
    else if (act === 'period') { state.year = readPeriod(el.dataset.y); applyYear(); state.scroll['#/home'] = 0; location.hash = '#/home'; }
    else if (act === 'share-game') {
      const g = state.all.find(x => x.key === el.dataset.id);
      if (g) share(paintCard(gameSpec(g)), `game-${g.id}.png`, `Game ${g.id}`);
    } else if (act === 'share-slide') {
      const s = state.slides && state.slides[+el.dataset.i];
      const subtitle = state.year === 'all' ? 'Root, all time' : periodKind() === 'season' ? `Root, ${periodLabel()}` : state.realSeasons ? `Root, ${state.year}` : `Root, ${state.year} season`;
      if (s) share(paintCard({ title: s.player && s.title.startsWith('Your ') ? `${s.player}'s ${s.title.slice(5)}` : s.title, subtitle, big: s.big, word: s.word, label: s.label, lines: s.lines, accent: s.accent }), 'recap.png', s.title);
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
    if (e.target.matches('[data-matchup]')) {
      store.set('woodland-ledger:matchup', e.target.value);
      const y = window.scrollY;
      render(); window.scrollTo(0, y);
      const again = document.querySelector('[data-matchup]');
      if (again) again.focus({ preventScroll: true });
      return;
    }
    if (e.target.matches('[data-year]')) {
      state.year = readPeriod(e.target.value);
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
    // When a new version of the app takes over, reload once so its files show straight away.
    const hadOne = !!navigator.serviceWorker.controller;
    let reloading = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (hadOne && !reloading) { reloading = true; location.reload(); } });
    navigator.serviceWorker.register('sw.js').catch(() => { /* offline support is optional */ });
  }

  state.colours = assignColours([...CONFIG_PLAYERS].sort());
  state.lastHash = location.hash;
  render();
  load();

  // Exposed for testing only.
  window.__ledger = { parseCSV, parseDate, buildGames, analyse, allTimeBadges, gameSpec, paintCard, buildSeasons, placeInSeasons, readLength, seasons: () => state.seasons, summaries: () => seasonSummaries(), period: () => state.year, games: () => state.all, model: () => state.model, titles: () => Object.fromEntries(titlesNow()), nextSetup: () => { const n = nextSetup(); return { map: n.map, deck: n.deck, label: n.label, maps: Object.fromEntries(n.maps), decks: Object.fromEntries(n.decks) }; } };
})();
