// Woodland Ledger settings — the only file you need to edit.
window.LEDGER_CONFIG = {
  // Paste your Google Sheet's "Publish to web" CSV link between the quotes.
  // Leave it empty to see the app with sample games.
  csvUrl: "https://docs.google.com/spreadsheets/d/e/2PACX-1vTvAN-N90w6Em0XZpvgLDEsxwDj3gDk1YPOcE9l7DJKLKdTDBndq84wPPaqRmnSDg/pub?gid=1238481213&single=true&output=csv",

  // Only games dated in this year are counted. Set to null to count every game.
  season: 2027,

  // Each player's colour in the app. Anyone not listed gets a colour automatically.
  players: {
    Wheeler: "#7FB2E5",
    Bouncer: "#EE8F62",
    James: "#9CCB76",
    Kev: "#C7A1E0"
  },

  // Dates like 03/04/2027 are read as 3 April (UK). Set to true for US order.
  usDates: false
};
