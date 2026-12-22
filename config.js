// Crown of the Woods settings — the only file you need to edit.
window.LEDGER_CONFIG = {
  // false shows sample games and sample seasons, so you can try things out; your links below are kept.
  // Set it to true to show your own games and seasons from the sheet.
  useSheet: false,

  // Paste your Google Sheet's "Publish to web" CSV link between the quotes.
  // Leave it empty (or useSheet false) to see the app with sample games.
  csvUrl: "https://docs.google.com/spreadsheets/d/e/2PACX-1vTvAN-N90w6Em0XZpvgLDEsxwDj3gDk1YPOcE9l7DJKLKdTDBndq84wPPaqRmnSDg/pub?gid=1238481213&single=true&output=csv",

  // The Seasons tab's "Publish to web" CSV link, published the same way as the games link
  // but choosing the Seasons sheet. Leave it empty and each calendar year is a season.
  seasonsUrl: "https://docs.google.com/spreadsheets/d/e/2PACX-1vTvAN-N90w6Em0XZpvgLDEsxwDj3gDk1YPOcE9l7DJKLKdTDBndq84wPPaqRmnSDg/pub?gid=1481091162&single=true&output=csv",

  // Titles next to names: last season's Defending champion and Spoon holder (bottom of the
  // table), and a Usurper who knocks the champion off the top. Set to false to hide them.
  titles: true,

  // Game setup page: the rules every game follows, and the maps and card decks the app picks
  // between for the next game. It suggests whichever has been used least this season.
  setupRules: [
    "Advanced setup",
    "Two landmarks",
    "No hirelings excluded",
    "No factions excluded",
    "The map and card deck the app picks below"
  ],
  setupMaps: ["Autumn", "Winter", "Lake", "Mountain"],
  setupDecks: ["Standard", "Exiles and Partisans"],

  // Which season the app opens on. "auto" opens on the season going on now (or the
  // latest one with games); without a Seasons tab, on this year. Use a year (2027) or
  // "all" to fix it. Everyone can still switch with the picker at the top of each screen.
  defaultSeason: "auto",

  // Your group: these names are offered under "Whose phone is this?" from day one,
  // with each player's colour. Anyone else who turns up in the sheet gets a colour automatically.
  players: {
    Wheeler: "#7FB2E5",
    Bouncer: "#EE8F62",
    James: "#9CCB76",
    Kev: "#C7A1E0"
  },

  // League points for 1st, 2nd, 3rd and 4th in each game. The table ranks players by
  // their average points a game. In games with more or fewer players, 1st and last keep
  // these points and the places between are spread evenly. Level finishes share points.
  placePoints: [40, 30, 20, 10],

  // Smoothing: everyone starts each season as if they'd already played this many games,
  // scoring an average 25 points in each, so one lucky or unlucky result only nudges the
  // table. Its effect fades as real games add up. Lower it for a table that reacts faster
  // (at 3, a guest who wins one game can top a whole season); set 0 for a plain average.
  startingGames: 10,

  // For someone who plays but doesn't want their stats kept. Log a row with this name and
  // their finishing place in the Result column ("3rd"), or "Won" if they won. Nothing else.
  // It only makes sure everyone else gets the right place and points. They don't appear
  // anywhere in the app or in shared images, and nothing about them is counted.
  hiddenPlayers: ['Hidden'],

  // Dates like 03/04/2027 are read as 3 April (UK). Set to true for US order.
  usDates: false,

  // Recap cards and share pictures in a paper-and-ink style. Set to true to turn it on.
  paperCards: true
};
