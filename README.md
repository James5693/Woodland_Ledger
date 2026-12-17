# Woodland Ledger

Our Root season in an app: standings, player pages, every game, faction and map stats, badges, a running-wins chart, a year recap and shareable result images.

Games are logged in a Google Sheet that only you can edit. The app reads the sheet each time it opens, so everyone's phone shows the latest results. It works offline with the last results it loaded.

## Set it up (about 15 minutes, once)

### 1. Make the Google Sheet

1. Upload `Woodland Ledger sheet.xlsx` to Google Drive.
2. Open it, then choose **File > Save as Google Sheets**. Use the new Google Sheets copy from now on.
3. Keep it shared with no one, or view-only. Anyone who can edit it can change the results.

### 2. Publish the Games tab

1. In the Google Sheet, choose **File > Share > Publish to web**.
2. On the **Link** tab, change "Entire document" to **Games**, and "Web page" to **Comma-separated values (.csv)**.
3. Select **Publish** and copy the link. It ends in `output=csv`.

The published link is read-only. Anyone who has it can see the game results, but nothing else in your Drive.

### 3. Add the link to the app

Open `config.js` and paste the link between the quotes on the `csvUrl` line:

```js
csvUrl: "https://docs.google.com/spreadsheets/d/e/....../pub?gid=0&single=true&output=csv",
```

You can also change each player's colour there, and which season the app opens on.

### 4. Put it on GitHub Pages

1. Create a new public repository, for example `woodland-ledger`.
2. Upload everything in this folder, keeping the `icons` folder as it is.
3. In the repository, go to **Settings > Pages**, set the source to **Deploy from a branch**, choose `main` and `/ (root)`, and save.
4. After a minute or two the app is at `https://YOUR-USERNAME.github.io/woodland-ledger/`.

### 5. Add it to everyone's home screen

Send the link to Wheeler, Bouncer and Kev. On an iPhone, open it in Safari, tap **Share**, then **Add to Home Screen**. On Android, open it in Chrome and choose **Add to Home screen** from the menu.

The first time it opens, each person picks their name under "Whose phone is this?". The app then leads with their stats. They can change it with the person button at the top of Home.

## Logging a game

Add one row per player to the **Games** tab (the Google Sheets app on your phone works well):

| Game | Date | Player | Faction | Result | Score | Map | Notes |
|---|---|---|---|---|---|---|---|
| 12 | 2027-03-05 | Wheeler | Eyrie Dynasties | Won (points) | 30 | Winter | |
| 12 | | Bouncer | Marquise de Cat | | 24 | | |
| 12 | | James | Vagabond | | 19 | | |
| 12 | | Kev | Lizard Cult | | 17 | | |

- Everyone in the same game shares a game number.
- The date and map only need to go on one row of the game.
- Only winners get a result. In a coalition, both players get **Won (coalition)**.
- Leave the score blank for a dominance winner.
- Don't rename the Games tab or change its first row.

## Seasons

Keep logging every year's games in the same sheet. The picker at the top of each screen switches between years, plus **All time**.

- The app opens on the current year. If this year has no games yet (say, 1 January), it opens on the latest year that does.
- Game numbers can restart at 1 each January or keep counting up; either works.
- A row with no date counts towards the year of the last date above it, so put the date on the first row of each game.
- To always open on a particular year, or on All time, set `defaultSeason` in `config.js` to `2027` or `"all"`.

New games reach the app within about five minutes, because Google refreshes published sheets every few minutes. Reopen the app, or tap the refresh button on Home.

## Updating the app

Replace the files in the repository. Everyone gets the new version the next time they open the app online.

## What's in this folder

| File | What it does |
|---|---|
| `index.html` | The app's layout and styling |
| `app.js` | Reads the sheet and works out every stat, badge and recap card |
| `config.js` | Your settings: the sheet link, which season to open on, and player colours |
| `demo-data.js` | Sample games, shown only until the sheet link is set |
| `sw.js` | Lets the app open without a connection |
| `manifest.webmanifest`, `icons/` | The home-screen name and icon |

## Badges

| Badge | How to earn it |
|---|---|
| First win | Win a game |
| Day one | Play in the season's first game (in All time, the very first game) |
| Dominator | Win with a dominance card |
| Better together | Win as part of a coalition |
| Hat-trick | Win three games in a row |
| Specialist | Win three times as one faction |
| Shapeshifter | Win with five different factions |
| Grand tour | Play all 13 factions |
| Cartographer | Play on all six maps |
| Regular | Play 25 games |

Head-to-head records count who finished higher in games both players played: a winner beats everyone else, then higher scores beat lower ones.

This is a fan-made tracker. Root and its factions belong to Leder Games.
