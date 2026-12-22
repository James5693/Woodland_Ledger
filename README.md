# Woodland Ledger

Our Root season in an app: a points-based league table, player pages, every game, faction and map stats, badges, a running-wins chart, a year recap and shareable result images.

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

| Game | Started | Finished | Player | Faction | Result | Score | Map | Notes |
|---|---|---|---|---|---|---|---|---|
| 12 | 2027-03-01 | 2027-03-09 | Wheeler | Eyrie Dynasties | Won (points) | 30 | Winter | |
| 12 | | | Bouncer | Marquise de Cat | | 24 | | |
| 12 | | | James | Vagabond | | 19 | | |
| 12 | | | Kev | Lizard Cult | | 17 | | |

- Everyone in the same game shares a game number.
- The start and finish dates and the map only need to go on the first row of the game.
- Only winners get a result. In a coalition, both players get **Won (coalition)**.
- Leave the score blank for a dominance winner.
- Don't rename the Games tab or change its first row.

### Games in progress

Log a game as soon as it starts: game number, start date, players and factions. Leave **Finished** and **Result** blank. The app shows it under "In progress" on Home and the Games tab, with how many days it's been going, and leaves it out of the standings. When it ends, add the finish date and the winner, and it moves into the results.

The app also shows how long each game took, the average, quickest and longest games on the Stats tab, and the longest game in the recap.

**Already using the older sheet with a Date column?** Insert a column straight after Date and head it **Finished**. You can rename Date to Started if you like; the app reads either.

## Seasons

Keep logging every year's games in the same sheet. The picker at the top of each screen switches between years, plus **All time**.

- The app opens on the current year. If this year has no games yet (say, 1 January), it opens on the latest year that does.
- Game numbers can restart at 1 each January or keep counting up; either works.
- A game belongs to the year it finished, or the year it started while it's still going. A row with no dates counts towards the year of the last date above it, so put the dates on the first row of each game.
- To always open on a particular year, or on All time, set `defaultSeason` in `config.js` to `2027` or `"all"`.

New games reach the app within about five minutes, because Google refreshes published sheets every few minutes. Reopen the app, or tap the refresh button on Home.

## Updating the app

Replace the files in the repository. Everyone gets the new version the next time they open the app online.

## What's in this folder

| File | What it does |
|---|---|
| `index.html` | The app's layout and styling |
| `app.js` | Reads the sheet and works out every stat, badge and recap card |
| `config.js` | Your settings: the sheet link, which season to open on, player colours and league points |
| `demo-data.js` | Sample games, shown only until the sheet link is set |
| `sw.js` | Lets the app open without a connection |
| `manifest.webmanifest`, `icons/` | The home-screen name and icon |

## The standings

The table ranks players by **average league points a game**, not by wins, so someone who plays fewer games isn't left behind.

- In a four-player game, 1st gets 40 points, 2nd 30, 3rd 20 and 4th 10.
- In bigger or smaller games, 1st still gets 40 and last 10, and the places in between are spread evenly. A three-player game gives 40, 25 and 10.
- Players who finish level share the points for those places. Two coalition winners in a four-player game get 35 each, and two players tied on score for 2nd get 25 each.
- Games still in progress don't count.
- The table uses a **league score**: your average, smoothed so one result only nudges the table. Everyone starts as if they'd already played 10 games and scored 25 points in each:

  league score = (your points + 250) ÷ (your games + 10)

  One win from one game gives (40 + 250) ÷ 11 = 26.4, not 40. Ten games averaging 30 give (300 + 250) ÷ 20 = 27.5, and thirty give 28.8. Because the regulars play a similar number of games, the order by the end of a season matches the plain averages.

- If players are level on score, as shown to one decimal place, **head to head** decides: whoever has finished ahead of the other more often in games they've both played goes higher. With three or more level, it's their record against each other. If that's level too, they share the place. A note under the standings says how any tie was settled.

Wins, win rate, average score, finishes and records are all still on each player's page, and the "How it works" link under the standings shows all this with examples. To change the points or the smoothing, edit `placePoints` and `startingGames` in `config.js` (set `startingGames` to 0 for a plain average).

## Players and comparing

On a player page, swipe left or right (or use the arrow keys on a computer) to move between players in standings order. Factions, head to head, badges and recent games fold away to keep the page short; tap one to open it, and it stays open as you swipe.

**Compare** on a player page puts two players side by side: their record against each other, every stat with the better figure in gold, and their recent games together. Change either player with the menus at the top.

## Records

Each player page lists personal records, and the Stats tab shows who holds each one across the group. They follow the season picker.

On the Stats tab, the Factions list can be sorted by most played, win rate (high to low or low to high) or type, which groups militant and insurgent factions with each group's overall win rate. Maps can be sorted by most played, least played or A to Z. Each phone remembers its choice. Which factions count as militant is set in the faction list at the top of `app.js`.

| Record | What it is |
|---|---|
| Biggest win | Most points ahead of second place in a points win |
| Quickest win | Fewest days from start to finish in a game you won |
| Longest winning run | Most wins in a row, in the order games finished |
| Best month | Most wins in one calendar month |
| Closest call | Highest score in a game you didn't win |

A tie stays with whoever set the record first.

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
