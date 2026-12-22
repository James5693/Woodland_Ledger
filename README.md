# Crown of the Woods

Our Root season in an app: a points-based league table, player pages, every game, faction and map stats, badges, a running-wins chart, seasons of any length with a crown for each winner, a season recap and shareable result images.

Games are logged in a Google Sheet that only you can edit. The app reads the sheet each time it opens, so everyone's phone shows the latest results. It works offline with the last results it loaded.

## Set it up (about 15 minutes, once)

### 1. Make the Google Sheet

1. Upload `Crown of the Woods sheet.xlsx` to Google Drive.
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

**Sample games or yours:** `useSheet` at the top of `config.js` switches between them without losing your links. `false` shows the sample games and seasons; `true` shows your sheet.

### 3b. Publish the Seasons tab (optional)

Do this to choose your own season length. Without it, each calendar year is a season.

1. Choose **File > Share > Publish to web** again.
2. On the **Link** tab, choose **Seasons** and **Comma-separated values (.csv)**, then copy the link. If there's a **Publish** button, select it first.
3. Open **Published content & settings** and check that **Seasons** is ticked as well as **Games**. If only Games is ticked, the Seasons link won't load.
4. Paste the link into `config.js` on the `seasonsUrl` line:

```js
seasonsUrl: "https://docs.google.com/spreadsheets/d/e/....../pub?gid=123456&single=true&output=csv",
```

The two links look almost the same; the number after `gid=` is what tells them apart.

### 4. Put it on GitHub Pages

1. Create a new public repository, for example `woodland-ledger`.
2. Upload everything in this folder, keeping the `icons` folder as it is.
3. In the repository, go to **Settings > Pages**, set the source to **Deploy from a branch**, choose `main` and `/ (root)`, and save.
4. After a minute or two the app is at `https://YOUR-USERNAME.github.io/woodland-ledger/`.

### 5. Add it to everyone's home screen

Send the link to Wheeler, Bouncer and Kev. On an iPhone, open it in Safari, tap **Share**, then **Add to Home Screen**. On Android, open it in Chrome and choose **Add to Home screen** from the menu.

It shows on the home screen as **Crown**. If someone added it before the rename, it keeps its old name and icon until they delete it and add it again (their settings carry over).

The first time it opens, each person picks their name under "Whose phone is this?". The app then leads with their stats. They can change it with the person button at the top of Home.

## Logging a game

Add one row per player to the **Games** tab (the Google Sheets app on your phone works well):

| Game | Started | Finished | Player | Faction | Result | Score | Map | Deck | Notes |
|---|---|---|---|---|---|---|---|---|---|
| 12 | 2027-03-01 | 2027-03-09 | Wheeler | Eyrie Dynasties | Won (points) | 30 | Winter | Standard | |
| 12 | | | Bouncer | Marquise de Cat | | 24 | | | |
| 12 | | | James | Vagabond (Tinker) | | 19 | | | |
| 12 | | | Kev | Lizard Cult | | 17 | | | |

- Everyone in the same game shares a game number.
- The start and finish dates, the map and the deck only need to go on the first row of the game.
- **Deck** is the card deck: Standard or Exiles and Partisans ("E&P" works too). It lets the Game setup page keep the decks even. Already using the sheet? Insert a column headed **Deck** anywhere on the Games tab; the app finds columns by their heading.
- Only winners get a result. In a coalition, both players get **Won (coalition)**. The one exception is a Hidden player (see below), whose result is their place, like `3rd`.
- Put in the winner's score for a points win, and both scores for a coalition. Game pages, the games list and shared images show the winning score with how it was won under it. Leave the score blank for a dominance winner.
- Names don't need matching capitals: "james" and "James" are the same player, shown as spelt in `config.js` (or as first typed).
- Factions can be full names, short names or nicknames in any capitals ("cats", "Eyrie", "otters"), and a small typo still matches: "Marquis de Cat" counts as Marquise de Cat. Anything that isn't close to a faction shows as its own grey faction, so it's easy to spot and fix.
- For the Vagabond, pick it with its character in the Faction column, like **Vagabond (Tinker)**. The dropdown lists all 12: Thief, Tinker, Ranger, Vagrant, Arbiter, Scoundrel, Adventurer, Harrier, Ronin, Cheat, Gladiator and Jailor. Typed by hand, "Vagabond - Tinker", "Tinker Vagabond", just "Tinker" or "Tinkerer" work too. An old row that just says "Vagabond" still counts as the Vagabond, without a character.
- If a player is listed twice in the same game, only their first row counts.
- Dates can be typed as 2027-01-05, 5/1/2027, 5 Jan 2027 or January 5, 2027. A date that doesn't exist, like 31/02/2027, is ignored.
- A game's rows should sit together. Its dates and map can go on any of its rows, though the first row is tidiest.
- Results can be Won, W, Won (dominance), Dominance, Won (coalition) or Coalition. The template's dropdowns warn about anything not on their lists but let you keep it.
- Don't rename the Games tab or change its first row.

### Game setup

**Game setup** (next to **How scoring works**, under the table on Home, and at the top of the Games tab) has the rules every game follows and picks the map and card deck for the next game:

- **Rules**: advanced setup, two landmarks, no hirelings excluded, no factions excluded, and the map and deck the app picks.
- **Next game**: the map (Autumn, Winter, Lake or Mountain) and deck (Standard or Exiles and Partisans) used least in the season going on now, counting games still being played, so they even out over the season. A tie goes to the deck used least with that map, then whichever was used longest ago.
- **So far this season**: how many games each map and deck has had.

Everyone's phone shows the same suggestion. Log the map and deck when a game starts and the next suggestion moves on. The rules, maps and decks are set in `config.js` (`setupRules`, `setupMaps`, `setupDecks`), so you can change them.

### Games in progress

Log a game as soon as it starts: game number, start date, players and factions. Leave **Finished** and **Result** blank. The app shows it under "In progress" on Home and the Games tab, with how many days it's been going, and leaves it out of the standings. When it ends, add the finish date and the winner, and it moves into the results.

The app also shows how long each game took, the average, quickest and longest games on the Stats tab, and the longest game in the recap.

**Already using the older sheet with a Date column?** Insert a column straight after Date and head it **Finished**. You can rename Date to Started if you like; the app reads either.

## Seasons

Keep logging every game in the same sheet. Seasons are set on the **Seasons** tab, one row per season:

| Season | Starts | Length | Ends |
|---|---|---|---|
| Season 1 | 2027-01-01 | 6 months | |

- **Season** is a name, or leave it blank for Season 1, Season 2 and so on.
- **Length** is 3 months, 6 months, 9 months or 1 year from the dropdown (other lengths like "4 months" work too). Leave it blank to keep the length of the row above.
- **When a season runs its full length, the next one starts by itself**, with the same length and the next number. You only touch the tab to change something.
- **To end a season and start a new one**, add a row with the new start date. The season before ends the day before, and the new row's length carries on from there.
- **To finish a season early and take a break**, type an **Ends** date. No new season starts until you add the next row; games finished in the break count in their year and All time only.

The picker at the top of each screen lists the seasons that have started, then each year, then **All time**. Everything follows it: the table, player and faction pages, Games, Stats, badges and the recap.

- The app opens on the season going on now. If you haven't set up a Seasons tab, each calendar year is a season, as before.
- A game belongs to the season (and year) it finished in, or the one it started in while it's still going. A row with no dates counts towards the season of the last date above it, so put the dates on the first row of each game.
- Game numbers can restart at 1 each season or year, or keep counting up; either works.
- To always open on a particular year, or on All time, set `defaultSeason` in `config.js` to `2027` or `"all"`.

### The crown and past seasons

Whoever is top of the table when a season ends wins its crown. Players level on score and head to head share it. On Home, a strip under the picker shows the season's dates and how many days are left; tap it, or **All seasons** on the Recap tab, for the Seasons page:

- **This season**: how far through it is, games so far and who's leading.
- **Crowns**: how many seasons each player has won, and which.
- **Past seasons**: each one's winner, 2nd and 3rd, dates and number of games. Tap one for its page, with the final table, a few facts (most wins, most picked faction, highest score, game of the season) and every game. **Show this season across the app** switches the picker to it.

Crowns also show on each player's page.

### Titles

Once a season has finished, a few names carry a title in the table and on their player page:

- **Defending champion**: whoever won the last season's crown.
- **Spoon holder**: whoever finished bottom of the last season, until the next season ends and someone takes it off them.
- **Usurper**: whoever knocks the defending champion off the top of the current table, for as long as they stay there.

Titles show in the season or year going on now, and in All time; not when you look back at an old season. To hide them, set `titles` to `false` in `config.js`.

New games reach the app within about five minutes, because Google refreshes published sheets every few minutes. Reopen the app, or tap the refresh button on Home.

## Updating the app

Replace the files in the repository. Everyone gets the new version the next time they open the app online.

## What's in this folder

| File | What it does |
|---|---|
| `index.html` | The app's layout and styling |
| `app.js` | Reads the sheet and works out every stat, badge and recap card |
| `config.js` | Your settings: the sheet and Seasons links, which season to open on, player colours and league points |
| `demo-data.js` | Sample games, shown only until the sheet link is set |
| `sw.js` | Lets the app open without a connection |
| `manifest.webmanifest`, `icons/` | The home-screen name and icon |
| `fonts/` | Alegreya, the heading font, saved with the app so it works offline. Free to use under the licence in `OFL.txt` |

## Someone who doesn't want stats kept

Add a row with the game number, **Hidden** as the player and their finishing place in the Result column, like `3rd`. If they won, put `Won` instead. Leave everything else blank: no faction, no score. Its faction and notes are ignored. A score on a Hidden row is only used to place them if no place is given.

| Game | Started | Finished | Player | Faction | Result | Score | Map | Notes |
|---|---|---|---|---|---|---|---|---|
| 14 | 2027-01-04 | 2027-01-09 | James | Vagabond | Won | 31 | Lake | |
| 14 | | | Wheeler | Eyrie Dynasties | | 27 | | |
| 14 | | | Hidden | | 3rd | | | |
| 14 | | | Kev | Woodland Alliance | | 18 | | |

The app uses that row only to work out everyone else's places and points. Here Kev is 4th and gets 10 points, even though he's the third person listed. The hidden player doesn't appear anywhere: not on game pages, in shared images, in the games list, in standings or stats. Game pages show everyone else at their real places, so this game lists 1st, 2nd and 4th. If the hidden player wins, the games list shows the best of the rest, for example "Wheeler, 2nd as Eyrie".

When the hidden player is 2nd, the app doesn't know their score, so it doesn't work out a winning margin for that game (it won't count towards Biggest win or Close games).

You can use more than one Hidden row in a game, and change the name in `hiddenPlayers` in `config.js`. A place in the Result column works for anyone else too, if a score is missing.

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

## Game pages

Each finished game shows everyone's place, faction and score, with the league points they got under the score. The top of the page takes on the winning faction's colour, and the map's badge sits beside the title. Under the result, **After this game** shows how each player in that game moved in the table and by how much, any records broken, and every badge earned in that game. It follows the season picker, so in All time it shows the all-time table.

Form everywhere (standings, player pages, Compare) is the last five games as small numbered circles: the place each one finished, with gold for a win.

## Players and comparing

On a player page, swipe left or right (or use the arrow keys on a computer) to move between players in standings order. Factions, head to head, badges and recent games fold away to keep the page short; tap one to open it, and it stays open as you swipe.

**Compare** on a player page puts two players side by side: their record against each other, every stat with the better figure in gold, and their recent games together. Change either player with the menus at the top.

## Records

Each player page lists personal records, and the Stats tab shows who holds each one across the group. They follow the season picker.

**Longest time on top** is the most days in a row someone spent top of the table (shared top counts), from the 5th game of the season on. It runs from the day of the game that put them there to the day of the game that knocked them off. A lead that's still going counts up to today, or to the season's last day once it's over.

On the Stats tab, the Factions list can be sorted by most played, win rate (high to low or low to high) or type, which groups militant and insurgent factions with each group's overall win rate. Maps can be sorted by most played, least played or A to Z. Each phone remembers its choice. Which factions count as militant is set in the faction list at the top of `app.js`.

The Stats tab also has:

- **Faction matchups**: when two factions are in the same game, which one usually finishes higher. It leads with the three most one-sided pairings (at least 3 games together), then lets you pick any faction to see how it does against each of the others.
- **Line-ups**: the sets of factions that have been in a game together most often, with who won and which games. Only line-ups seen at least twice are shown. If no full line-up has repeated yet, it shows the groups of three factions that most often share a game instead.
- **Factions by map**: a grid of every faction on every map that's been played. Pick win rate, average score or games from the menu; the brighter the square, the higher the number. The small line under each number shows the wins and games behind it, so a 100% from one game is easy to spot.
- **Close games and blowouts**: the average winning score and margin, the games decided by 2 points or fewer, and the three biggest wins. These use games won on points by one player, so dominance wins and coalitions aren't included.

A row of shortcuts along the top of Stats jumps to each part (Factions, Matchups, Line-ups, Maps, Close games, Scores, Records and Activity). It stays at the top as you scroll and lights up the part you're in.

The Stats tab ends with **Activity**: games finished each month of the season or year (or each year in All time), the busiest month, the most games on the go at once, how often a game finishes and the longest wait between results.

The Recap tab has a **season timeline** under the slides: the season's first game, each player's first win, who leads after five games and every change at the top, group records as they're broken (biggest win, highest score, longest winning run, quickest win), the bigger badges, and milestones at 10, 25 and 50 games. Tap a moment to see the game.

Tap any faction (on Stats, in matchups or in a player's Factions list) to open its **faction page**: games, win rate and average score, its highest score, who plays it most and wins most with it, how it wins, its form, its score spread, everyone who's played it, how it does on each map, its matchups and every game it's been in.

**Form** on a faction page shows its last 10 games as dots, oldest first, each with the place it finished; gold is a win, and you can tap a dot to open that game. Once a faction has 6 games, it compares wins in the first half of its games with the second half and says whether it's winning more, winning less or steady (both halves are the same size, so with an odd number the middle game is left out). Steady means the gap is under 10%.

The **Vagabond's page** also has **Characters**: games, average score and win rate for each character, best first, plus how many games were logged without one and which characters haven't been played. Everywhere else the character is part of the Vagabond: faction stats, matchups, line-ups, badges and the map grid all count it as the Vagabond, and game pages, the games list, records and shared images show which one it was.

**Maps** on a faction page lists each map it's been played on, with games, average score and win rate, best win rate first, and names any map your group has played that it hasn't been on yet.

**Score spread** shows how often scores land under 15, 15 to 24, 25 to 29, or 30 or more. The Stats tab compares everyone side by side with their median score, and each player page has the detail with their highest and lowest. Games with no score, like dominance wins, aren't counted.

The recap has a **Game of the year** slide: the closest points finish, with ties broken by how tightly the whole table finished, then the most players. That game's page is marked too.

Each player page has a **Play style** section. It gives them a title from their habits, such as "Insurgent explorer" or "Militant specialist", and shows their militant and insurgent split with win rates, factions tried, most played and best maps, average finish and how long their games last. Militant or insurgent comes from picking that type at least 60% of the time; explorer means 9 or more factions tried; specialist means one faction in at least 35% of games. Styles show after 5 games.

On each player page, the Factions section lists every faction they've played with games, wins, win rate, average score and best score.

| Record | What it is |
|---|---|
| Biggest win | Most points ahead of second place in a points win |
| Quickest win | Fewest days from start to finish in a game you won |
| Longest winning run | Most wins in a row, in the order games finished |
| Best month | Most wins in one calendar month |
| Closest call | Highest score in a game you didn't win |

A tie stays with whoever set the record first.

## Badges

Badges are earned within the season on screen, except those marked all-time. Badges marked "Yes" can be earned again: they show ×2, ×3 and so on. Streak badges count each fresh run, so six wins in a row is two hat-tricks. On a player page, tap an earned badge to see how it's earned.

| Badge | How to earn it | Again? |
|---|---|---|
| Crowned | Finish top of the table when a season ends (all-time) | Yes |
| Back to back | Win the crown two seasons running; a season with no games doesn't break the run (all-time) | Yes |
| Dynasty | Win three crowns (all-time) | |
| Comeback kid | Win the crown after being bottom of the table that season, from its 5th game on (all-time) | Yes |
| Moral victory | Have the best average score of a season (at least 3 scores) but miss the crown (all-time) | Yes |
| Party animal | Play the most games in a season, unless everyone played the same (all-time) | Yes |
| Spooned | Finish bottom of the table when a season ends (all-time) | Yes |
| Bottled it | Have the season's longest spell top of the table but miss the crown (all-time) | Yes |
| **Winning** | | |
| First win | Win a game | |
| Dominator | Win with a dominance card | Yes |
| Better together | Win as part of a coalition | Yes |
| Hat-trick | Win three games in a row | Yes |
| Photo finish | Win by 1 point | Yes |
| Steamroller | Win by 15 points or more | Yes |
| Overkill | Win with 33 or more points | Yes |
| Comeback | Win straight after finishing last | Yes |
| Drought breaker | Win after 6 or more games without a win | Yes |
| Unstoppable | Win five games in a row | Yes |
| First blood | Win the season's first game | Yes |
| Season closer | Win the season's last game (awarded once the season is over) | Yes |
| Triple threat | Win on points, by dominance and in a coalition | |
| **Factions** | | |
| Specialist | Win three times as one faction | Yes, per faction |
| Shapeshifter | Win with five different factions | |
| Grand tour | Play all 13 factions | |
| Fresh face | Win the first time you play a faction | Yes |
| Comfort pick | Play the same faction 8 times | Yes, per faction |
| Militant might | Win with three different militant factions | |
| Insurgent heart | Win with three different insurgent factions | |
| Back to basics | Win with all four base-game factions | |
| Set collector | Win with every faction from one expansion | Yes, per expansion |
| Underdog | Win with the faction with the lowest win rate so far (at least 5 picks) | Yes |
| Master of the Woodland | Win with all 13 factions (all-time) | |
| **Maps** | | |
| Cartographer | Play on all six maps | |
| Home turf | Win three times on the same map | Yes, per map |
| Woodland wanderer | Win on all six maps | |
| **The table and rivals** | | |
| Top of the table | Lead the standings after any game from the season's 5th on | |
| Climber | Go up two or more places in the standings after one game | Yes |
| Steady hand | Finish 1st or 2nd in five games in a row | Yes |
| Giant slayer | Win while bottom of the standings | Yes |
| Payback | Win straight after the same player has beaten you twice in a row | Yes |
| **Playing** | | |
| Day one | Play in the season's first game | Yes |
| Regular | Play 25 games | Yes, every 25 |
| Blitz | Win a game that took a day or less | Yes |
| Ever present | Play in every game finished in a month (at least 4, once the month is over) | Yes |
| Never missed one | Play in every game of a season (at least 5, once the season is over) | Yes |
| Centurion | Play 100 games (all-time) | |
| Full house | Play in a five- or six-player game | Yes |
| **Tough luck** | | |
| Wooden spoon | Finish last three games in a row | Yes |
| Bridesmaid | Finish 2nd three games in a row | Yes |
| So close | Lose by a single point | Yes |
| Still believing | Play 10 games in a row without a win | Yes |
| Bogey player | Finish behind the same player five games in a row | Yes |
| Kingmaker's curse | Finish 2nd to the same player three times | Yes |

The Tough luck badges sit with the rest and count towards the total, but the app never suggests one as your next badge.

Head-to-head records count who finished higher in games both players played: a winner beats everyone else, then higher scores beat lower ones.

This is a fan-made tracker. Root and its factions belong to Leder Games.
