# Another Tally

Another Tally is a turn-based zombie survival game, that runs within the browser. You are in charge of leading a small group of survivors through the zombie apocalypse. You have the option to choose between 3 different game lengths of 15, 30 or 45 days as you will hand out tasks to survivors, scavenge the city, upgrade your shelter, and guard your the walls against endless hordes of zombies that seem to grow in number every night.

This project is entirely created by C. J. Wiebe and served as the final project submission for **INFS 634: Web System Design & Management** . At McGill University in the School of Information Studies for Fall 2026.

This site was built with plain HTML, CSS, and JavaScript. There is no backend, frameworks, nor databases behind the creation and operation, so it is all running locally.

**YOU CAN PLAY THE GAME HERE:** <https://cjwiebe-portfolio.github.io/>

---

## Table of Contents:

- [How to play](#how-to-play)
- [Features](#features)
- [Running it locally](#running-it-locally)
- [Pages](#pages)
- [Project structure](#project-structure)
- [How a run moves between pages](#how-a-run-moves-between-pages)
- [Game rules and balancing](#game-rules-and-balancing)
- [Mini-games](#mini-games)
- [Known limitations and next steps](#known-limitations-and-next-steps)
- [Credits](#credits)

---

## How to play

Each turn within the game counts as one day, and each day is played in four phases, Day, Dusk, Night, Dawn:

1. **Day:** This is were the primary gameplay takes place. Here, you can give each survivor a task (Rest, Scavenge, Build, Guard, Cook, Heal or Talk), send scavengers to places on the map, start upgrades and trade.
2. **Dusk:** Here, any scavengers that are sent out return to the base (except on 2-day trips, which come back the next dusk). The base also makes food and water, the building of stuctures continue their progress, and the group of survivors eat and drink. This information will be displayed in the **Dusk report** which will pop-up and show what happened .
3. **Night:** In this phase, a random event will take place that will asks you to choose between multiple chooses: use a survivor's skill, pay a cost, or play a mini-game. After this is complete, the horde will attack, and your defense will be tested. The resources that will determine your success will be walls strength, guards assigned to defence, and ammo spent.
4. **Dawn:** Finally, a **Dawn report** will pop-up to provide the summaries of the night before and as the next day starts. Some mornings bring a smaller event before the day begins.

**WINNING CONDITIONS:** The game can be won by keeping at least one survivor alive to the end of the run.
**LOSING CONDITIONS:** The game will be lost when all the survivors are dead.
Survivors die from hunger, thirst, scavenging injuries and night breaches, and a survivor left at breaking point (very low morale) may walk out.

The full rules are on the in-game **How to play** page.

## Features

- Three difficulties and three run lengths, chosen on the New Game page
- Randomly rolled survivors, each with one of 20 skills and one of 30 traits. On the New Game page the player can keep the roll, reroll everyone or one survivor, or change each survivor's portrait, name, skill, trait and gender (which is also their voice). Some help, some hurt and some are just flavour, and the player only ever sees a description, so they have to work out what each one does by playing (the effects and their numbers are in `js/balance.js`)
- 14 map locations in four districts (Downtown, Riverside, Westside, Southside) with different loot, danger, size and travel time. The map is colour-coded: each district's name sits on its sign in the district's colour, and every place's pin carries the same colour and sits on its own building. 2-day trips keep a survivor away overnight for a bigger haul, and the Military checkpoint starts locked (cut the fence or find a keycard)
- 14 city events that run for a few days: they close a place or a whole district, make it more or less dangerous, leave extra supplies, bring out survivors, cause a dry spell, or make some night events more likely after a trip there
- Scavengers can be sent from their own card (a destination list grouped by district) or from the Map (click who goes, click again to call them back)
- New survivors join from scavenging trips and events, if there's a free bed. The player names each newcomer and picks their portrait and gender; their skill and trait stay random
- Help that always comes: a newcomer with their own bedroll, a lucky find and a soldier with a crate of ammo arrive on set mornings, and a rescue (someone new, a passing medic or a food parcel) takes the morning when a run is going badly
- Survivors can be kicked out (they come back that night to steal, hurt someone or wreck an upgrade, unless a guard runs them off) or executed (everyone else takes a big morale hit)
- Six base facilities with 34 small upgrades between them, all built from scratch on every difficulty. Some need others first, six pairs are either/or for the run, and the roof, yard and basement only hold so many, so no two shelters end up the same. Big breaches damage the walls until they're repaired
- A morale system with four bands. Inspired survivors (75+) find more, guard better and tire less; Shaken ones (under 40) find less and guard worse; at breaking point (under 15) they refuse to scavenge or guard and, after a day's warning, may walk out with some food or ammo. Morale wears down for reasons the player can fix (hunger, injury, exhaustion, too few beds), moods spread through the group each dusk, the Talk task lifts one person, deaths hit hardest for the one who was closest to them (with a burial the next morning), and kind or harsh event choices build a reputation that Kind survivors, newcomers and traders all notice. Hunger is slow to recover, and stockpiled food spoils without a Root Cellar
- Medicine and conditions. Survivors can be Bleeding (after attacks, breaches and lost mini-games; won't scavenge), Infected (any zombie bite might; hidden for a day unless a Medic is around, then it eats their health, and after four days without medicine they turn in the night and attack someone) or Sick (fever events, bad water, crowding; it spreads). Heal gives free wound care or uses medicine, with a patient picker and triage order, and the morning after an infection shows, an Infected card offers medicine now, quarantine in a Sick Bay, waiting, mercy or sending them away. Each Infirmary upgrade handles a different problem
- Fire orders and noise. Each guard holds fire, conserves (1 round) or opens fire (3 rounds), picked on their card; every round ordered is fired and used up, and only rounds fired add defense. Gunfire draws more of the dead the next night (fading after), guards holding fire are first in the way when the horde gets in. A Weapon Rack (either/or with the Reloading Bench, which now costs 2 materials a round) arms the guards who aren't firing, Silencers halve the noise, and ammo is worth more at traders and scarcer on Hard
- 39 night events (5 of them only after a trip to a particular district) and 18 morning events with skill, cost and mini-game choices, offered only when they fit the situation (after a story choice, once something is built, while someone is hurt, later in the run...). They're drawn like marbles from a bag: an event doesn't come back until every other event that fits has had its turn. Some only happen once, and some lead into later events and the story checkpoints. Events the story needs (the flare gun) are guaranteed by halfway through the run (`dueBy` in story.js)
- Four wandering traders who come and go, each with their own stock and wants (every trader visits once before any comes back). A new arrival rings the shop bell and lights up the Trade tab, and the trade bar turns from deep red to deep green as the offer gets better for the trader
- Ten mini-games (Defense, Lockpick, Search, the dawn Tally, Sneak, Hotwire, Radio, Run, Watch and Fish). Events offer them in a broader mix (10 Defense, 6 Search, 5 Lockpick, and Sneak, Hotwire, Watch, Radio, Run and Fish), and the same mini-game is less likely to come up two nights running. Each says what winning and losing mean before Start, counts down 3-2-1 when it begins, and has a Skip button; Options can skip every mini-game or just the dawn tally
- A story told through an opening pop-up, four checkpoint events that land on set days for each run length, and six endings that depend on how the run went. The end screen says which ending it was ("Ending 4 of 6") and which ones this browser has found. From the first broadcast on, the Base tab's "Signal for the convoy" card lets the group set up the signal on any day, so the convoy ending is never lost to one morning
- Every event, checkpoint, ending and the opening are written in `js/story.js`, so all the story text can be edited in one place
- Dusk and Dawn report pop-ups in sections (a headline, the night's event, a breakdown of the night raid, supplies in and out, what happened to each survivor, and what to watch next), plus a filterable log of everything that happened
- A seed option in Options for repeatable runs
- Sound: a looping playlist of five ambient music tracks that crossfade into each other and carry on from page to page, looping ambience for each phase, and stacked sound effects for actions, events, mini-games and the night raid. The Options page has a main volume and separate sliders for music, ambience, zombies, sound effects, voices, and menus and typing (`SOUND_GROUPS` in `common.js`)
- Accessibility options: text size, text speed, high contrast and reduce motion. The whole game can be played with the keyboard (the Defense mini-game is mouse or touch only, so keyboard players use Skip), M mutes and unmutes, and screen readers get typed-out text in full straight away.

## Running it locally

Clone the repo and open `index.html` in a browser. Serving the folder works better, because some browsers limit `localStorage` and `sessionStorage` on `file://` pages:

```bash
# from the project folder
python3 -m http.server 8000
# then open http://localhost:8000
```

VS Code's Live Server extension works too. Note that refreshing the game page ends the current run on purpose (see below).

## Pages

| #   | File               | Purpose                                                                                                                                                                           |
| --- | ------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | `index.html`       | Title screen and main menu                                                                                                                                                        |
| 2   | `options.html`     | Difficulty, game length, mini-games, seed, text size, text speed, high contrast, reduce motion, sound and volume for each kind of sound                                           |
| 3   | `how-to-play.html` | Goal, turn order, resources, tasks, scavenging, new survivors, events, night raids, difficulty, skills and traits, mini-games, controls                                           |
| 4   | `new-game.html`    | Shelter name, difficulty, length, 3 starting survivors (random or edited: portrait, name, skill, trait, gender)                                                                   |
| 5   | `game.html`        | The game: top bar, footer bar (resources and End day, wide screens), 5 tabs (Base, Survivors, Map, Trade, Log), side panel, and pop-ups for reports, events, mini-games and pause |
| 6   | `end.html`         | Run summary; Play again or Back to title                                                                                                                                          |
| 7   | `credits.html`     | Credits, assets, contact, accessibility notes                                                                                                                                     |
| 8   | `practice.html`    | Practice mini-games: play any of the ten on any difficulty, outside a run (from the title screen)                                                                                 |

## Project structure

```
├── index.html, options.html, how-to-play.html, new-game.html,
│   game.html, end.html, credits.html, practice.html
├── css/
│   ├── mobile.css       # all styles for when the browser reaches a particular screen size and detects that it should be mobile
│   ├── tutorial.css     # all styles for the tutorials that appear when you start the game
│   └── style.css        # all styles, including the dawn/day/dusk/night colour themes
├── js/
│   ├── common.js        # loaded on every page: settings, page hand-off, seeded RNG, skills, traits and
│   │                    #   names, the music playlist, ambience, sound effects and text speed
│   ├── balance.js       # every balance number (AT.BALANCE): difficulty, upkeep, skills, traits,
│   │                    #   facilities, map, traders, horde, events and mini-games
│   ├── debug.js         # ?debug only: live tuning panel, playtest log, balance.js and workbook export
│   ├── new-game.js      # rolls or edits the starting survivors and hands the setup to the game
│   ├── game.js          # the game: state, rules, tabs, events, reports
│   ├── minigames.js     # Defense, Lockpick, Search, Tally, Sneak, Hotwire, Radio, Run, Watch, Fish
│   ├── practice.js      # the Practice mini-games page: plays any mini-game outside a run
│   ├── story.js         # all story text: the opening pop-up, every night and morning event,
│   │                    #   the checkpoint events, help on set days, rescues and the endings
│   ├── options.js
│   └── end.js
├── Another_Tally_Balance.xlsx  # built from balance.js by the debug panel (don't type into it)
└── assets/
    ├── audio/           # music (MUSIC_TRACKS in common.js), ambience and sound effects (SOUNDS)
    ├── icons/
    │   ├── game/        # site icon
    │   ├── items/       # item, building and barricade icons (backpack, tally board...)
    │   ├── minigames/   # mini-game icons
    │   └── resources/   # food, water, materials, medicine, ammo and free-bed icons
    └── images/          # pictures by name; ART_FOLDERS in common.js says which folder each is in
        ├── events/      # night and morning event art
        ├── game/        # facilities, title screen and ending art
        ├── howto/       # How to play screenshots
        ├── locations/   # map and scavenging locations
        ├── minigames/   # Defense, Lockpick and Search art
        └── people/      # survivors, traders and the zombie
```

## How a run moves between pages

The game itself stays on `game.html`, so a run lives only in that browser tab's memory:

- **Options → every page:** settings are saved in `localStorage` and applied when each page loads (text size, contrast, motion).
- **New game → Game:** the setup is passed in `sessionStorage`. `game.html` reads it once and deletes it, so refreshing or reopening the game page ends the run and shows "No run in progress".
- **Game → End:** the run summary is passed in `sessionStorage` and read by `end.html`.
- **Menu (Esc):** Options and How to play open in a new tab so the run isn't lost. Quit to title ends the run, and the browser warns before a refresh or close.

## Game rules and balancing

Every balance number is in `js/balance.js` and nowhere else. `game.js`, `minigames.js`, `new-game.js` and `how-to-play.html` read them from `AT.BALANCE`, so changing a number there changes the game, the facility cards and the How to play page together. Story events keep their own costs and gains next to their text in `js/story.js`.

### Tuning with ?debug

Add `?debug` to any page's address (e.g. `index.html?debug`) to turn debug mode on for that browser tab; `?debug=off` turns it off. A red DEBUG tag appears in the corner; click it or press `` ` `` for the panel:

- **Tune:** every number in balance.js (and every cost and gain in story.js), with its note. Changes apply straight away and are kept, on every page, until you reset them or turn debug off. Orange numbers differ from the file.
- **Run:** tonight's horde (estimate and real) against your defense, plus shortcuts for testing: add supplies, heal or tire everyone, jump to a day, re-roll the horde, and a notes box for the playtest.
- **Export:** the list of changes with their line numbers, **Copy/Download balance.js** (the whole file with your changes written in and every comment kept), and **Download workbook**.

Every run played in debug mode is logged night by night (horde, defense, supplies, health, morale) in `localStorage`. **Download workbook** builds `Another_Tally_Balance.xlsx` from balance.js, story.js and that log, so the workbook is never filled in by hand: it has difficulty, horde, economy, scavenging, facility, trader, event and mini-game sheets with live formulas, plus Playtests (win rates by difficulty and length) and Nights (every night of every run, ready for a chart).

### Difficulty

`difficulty` and `start.resources` in balance.js ([B1], [B2]):

| Setting       | Easy | Normal | Hard | What it does                                                                                   |
| ------------- | ---- | ------ | ---- | ---------------------------------------------------------------------------------------------- |
| `yield`       | 85%  | 80%    | 75%  | Share of a scavenged haul that makes it home                                                   |
| `threatBase`  | 8    | 7      | 8    | Horde strength on night 1 (+1 for every survivor beyond three)                                 |
| `threatPeak`  | 22   | 23     | 27   | Straight-line growth by the last night (×1.15 on 30-day runs, ×1.3 on 45-day runs)             |
| `lastNight`   | 60   | 65     | 70   | The last night's horde after the late-game ramp (before group size and the roll)               |
| `starveDmg`   | 15   | 20     | 25   | Health lost per day while starving, or with no water at all (short rations take a share of it) |
| `scavRisk`    | 15%  | 20%    | 25%  | Chance of attack per danger level when scavenging                                              |
| `autoWin`     | 70%  | 55%    | 40%  | Chance an auto-resolved mini-game is won                                                       |
| `moraleLoss`  | 15   | 20     | 25   | Morale everyone loses when a survivor dies                                                     |
| `tradeMarkup` | 1.15 | 1.3    | 1.45 | How much more value traders ask than they give                                                 |
| `traderGap`   | 3–4  | 4–6    | 5–7  | Days with no trader between visits                                                             |

The late-game ramp (Nov 2026): until `horde.rampFrom` (half the run) the horde grows in a straight line, as before. After that it climbs faster on a curve (`horde.rampPower`, 2 = gentle at first, steep at the end) until it reaches `lastNight` on the final night, whatever the run length. On a 30-day Normal run that's about 20 on night 15, 33 on night 22, 47 on night 26 and 65 on night 30; the old curve topped out at about 33. `hordeCurve()` in game.js, the Horde sheet in the workbook and the debug panel's Run tab all use the same formula.

After the 25 Nov 2026 playtests every difficulty moved down a step: Easy is the old Normal, Normal the old Hard, and Hard goes a step past the old Hard (starting supplies too). The mini-games and `autoWin` kept their old numbers for each difficulty. The old values are in a comment above `difficulty` in balance.js.

### Rules

The rules that use those numbers, and where to find them in `game.js`:

- **Facilities:** `FACILITIES` lists each facility's upgrades (their cost, days, `gives` and effect line are in balance.js [B7] under the same id). An upgrade has a name, and optionally `needs` / `needsAny` (what must be built first), `excludes` (its either/or partner, written on one side only), `space` (roof, yard or basement, with room set in `facilities.spaces`) and `rain` (halved in a dry spell). `BASE` (`facilities.base`) holds what the shelter has with nothing built, and `bonus(key)` adds up `BASE` and every working upgrade, so the numbers and the descriptions stay in one place. `upgradeState()` says whether an upgrade can be built and why not, and `upgradeCost()` / `buildDays()` apply the Builder and Workshop discounts. Each facility's progress is in `state.facilities` (`built`, `damaged`, `building`).
- **Builders:** an upgrade's days are builder-days. `buildPlan()` shares out today's work (`builderDays()`: `tasks.buildPerBuilder` for each rested survivor on Build) over `jobQueue()`, oldest job first (`job.started`), and `endDay()` applies it. Each facility still runs one job at a time.
- **Dismantling:** `dismantleState()` says whether an upgrade can come down (nothing built needs it, and nobody loses their bed) and what it refunds (`facilities.dismantleShare`, or `damagedDismantleShare` if it's damaged). `dismantle()` takes it off the built list, which frees its room and its either/or partner.
- **Room highlight:** hovering, focusing or tapping a space on the Base tab runs `highlightSpace()`; each upgrade row carries `data-space`. Each row's facts (days, cost, room) are drawn as icons by `upgradeFacts()`.
- **Night defense:** `nightDefense()`. Walls upgrades give their `defense`, each guard gives 5 (10 for a Fighter, more with a Lookout or Gun Nests, 3 more while inspired, 3 less while shaken, nothing at breaking point), plus the most the guards could add with ammo (`ammoReady()`): `horde.roundsPerGuard` rounds for each guard who can fight (`shooters()`), `horde.roundDefense` each (x2 with a Sharpshooter on watch), up to `ammoCap` rounds a night. The horde's random part is rolled at dawn (`state.hordeRoll`) so the Lookout can show the exact size.
- **Night raid:** `nightRaid()`. Walls and guards are compared with the horde first; only if they fall short do the guards fire, and only the rounds it takes (or all they can, to shrink a breach). Only rounds fired are used up. The Dawn report's raid section shows the defense as a stacked bar (walls, guards, ammo) with the horde marked, and a line saying what the ammo changed. A breach injures survivors. A big one damages the newest working walls upgrade (never the last), unless a Fortified Wall is built. `threatTonight()` grows the horde over the run; `horde.lengthScale` makes the last night bigger on longer runs, `horde.perSurvivor` adds to it for a bigger group, and `tasks.guardNightFatigue` is what a night on watch costs a guard.
- **Map and city events:** `LOCATIONS` (each with a `district` and `loot`; danger, travel, size and `people` chance are in balance.js [B8]) and `DISTRICTS` are in game.js; the city events themselves are written in `js/story.js` [S4b]. `cityDawn()` counts them down and starts new ones (`events.city` sets how often), and `cityAt()`, `isClosed()` and `dangerAt()` say what's going on at a place. `pickEvent()` weights night events by the city events' `boost`.
- **Survivor upkeep:** `survivors.fed` (a full meal) and `tasks.spoil` (food going off) are in balance.js [B3] and [B4].
- **Morale:** every number is in balance.js [B3b] (`morale`, `MOR` in game.js). `moraleBand()` puts a survivor in a band (`inspired`, `steady`, `shaken`, `breaking`), and `moraleFind()`, `guardPower()` and `workFatigue()` apply it. `changeMorale()` notes and logs every move into a new band. At dusk `endDay()` applies the wear (`moraleWear()` by difficulty, plus hungry, hurt, exhausted and crowded), then Talk (`talkPartner()`), then the trait rows, then mood drift, then desertion: someone at breaking point who has had a day's warning (`breakingWarned`, set in `startDay()`) may `desert()`. `grieve()` handles a death (`closestTo()` finds the friend from `state.bonds`, which Talk and scavenging together build), and the next morning's grave event (`AT.STORY.grave`, `bury()`) clears `state.graves`. Event choices with `tone: "kind"` or `"harsh"` go through `applyTone()`, which moves `state.reputation` and `reputation()` turns into newcomer morale, trader prices and recruit chance.
- **Skills and traits:** the descriptions players see are in `js/common.js`; what each one does, with its numbers, is in balance.js [B5] and [B6] (`SK` and `TR` in game.js). They're applied where they matter in game.js (search for the skill or trait name). A Survivalist only needs water every few days (`waterNeeded()`). Skills and traits without an effect are never needed by an event choice.
- **Tasks:** every survivor's task is cleared at dawn (`clearTasks()`) unless their `repeat` is on; `lastTask` / `lastTarget` remember yesterday for the card's hint and the "Same as yesterday" button. A survivor with no task (`task: null`) is flagged in the Today panel and rests if the day is ended anyway.
- **Ammo and gunfire:** every number is in balance.js [B10b] (`ammo`, `AM` in game.js). `fireOrder()` reads a guard's order, `firePlan()` works out tonight's rounds, defense and noise (in guard order, holding fire once the ammo runs out), and `nightRaid()` fires them, adds the noise to `state.noise` (fading by `ammo.noiseFade` each night) and puts guards on Hold fire first in the breach. `threatTonight()` includes `noiseTonight()`. `openMinigame()` passes the Defense mini-game its shots (`o.shots`, `o.meleeClicks` in minigames.js), and `autoWinChance()` adds `ammo.autoPerRound` a round when it's skipped.
- **Wounds and medicine:** an injured survivor who works (not Rest) and isn't treated on Heal loses `survivors.woundWorsen` health at dusk (`woundsWorsening()` shows who in the Today panel). Every medical number is in balance.js [B4b] (`medical`, `MED` in game.js). Conditions live in `s.cond` (`bleeding`, `infected`, `sick`): `addCondition()`, `cure()`, `maybeBleed()`, `maybeInfect()` and `maybeSicken()` start and end them, `tickConditions()` runs them at dusk, and `turnInfected()` turns anyone infected too long at the start of `nightRaid()`. `healPlan()` decides each healer's patients (their card's pick first, then `triageRank()`) and whether each gets wound care or medicine (`treatmentFor()`); `treat()` carries it out and `giveDose()` counts infection doses. The Infected card is `AT.STORY.infected` (`infectedCard()`, `infectedChoice()`), and quarantine is `quarantined()`.
- **Dusk:** `endDay()`. Scavenging (including 2-day trips, which set `away` on the survivor), base production (fractions build up in `state.bank`), construction and repairs, healing, fatigue, eating, drinking, spoilage, daily morale wear, Talk, mood drift and desertions. Short food or water is shared out, so the damage and hunger depend on how short the group is. Everyone who rests heals 5 health, more with an Infirmary. `home()` is everyone at the shelter; survivors who are away don't work, eat or get hurt there.
- **New survivors:** `recruit()` and `newSurvivor()`. Each location's `people` value is the chance a scavenger meets someone. A newcomer needs a free bed (`freeBeds()`), unless the event says they bring a bedroll (`bedroll` in story.js, which adds to `state.bedrolls`). Before the next report, `nameNewcomers()` opens the newcomer pop-up (`#recruit-dialog`): the player names them and picks a portrait and gender (also their voice); `renameSurvivor()` puts the new name into the log lines already written. Skill and trait stay as rolled.
- **Kick out and execute:** `dismissControls()`, `dismiss()` and `retaliate()` in game.js [S34b], numbers in balance.js `survivors.dismiss`. Never the last survivor, and not while they're away. Someone kicked out is added to `state.grudges` and comes back that night, before the raid: a rested guard may run them off (`guardStops`), otherwise they steal from the two biggest stocks, hurt someone or wreck a working upgrade (beds are spared), picked by `odds`. Everyone else loses `kickMorale`, or `executeMorale` after an execution. The end screen lists them as kicked out or executed.
- **Help and rescues:** the help events in story.js [S5b] land on set mornings like the checkpoints (`AT.STORY.helpFor()`): a newcomer with a bedroll around a third of the way in, a lucky find past halfway, and a soldier with a crate of ammo before the last climb. `rescueTrouble()` checks each dawn whether the run is going badly (`events.rescue`: too few survivors, low average health, or food and water under a day's worth) and, if so, a rescue from [S5c] takes the morning, at most `max` times a run and `cooldown` days apart.
- **Events:** the events themselves are written in `js/story.js` (the comment above the night events lists every field an event and its choices can use). Named rewards are in balance.js (`events.rewards`); in `game.js`, `REWARDS` holds the two that need working out in code, `pickEvent()` chooses one that fits, and `applyChoice()` carries it out (`applyTone()` for kind and harsh choices). `events.morningChance` sets how often mornings bring one; the morning after a death is always the grave event, unless a checkpoint has the day. `minigames.offer` weights events that offer a mini-game (`weight`), and makes the same mini-game as last time less likely (`sameAsLast`).
- **Pictures and sounds still to add:** every place, event, ending and mini-game now has its own picture. An event's `art` (or a location's `img`) can still list several pictures, and the first one that exists is shown, so new events can name pictures before they're drawn. Sounds the events are waiting for are listed, commented out, under "Sounds still to add" in `common.js`.
- **Locked places:** `isLocked()` and `unlock()`. `scavenging.fenceCut` sets the fence cost.
- **Damage and death:** `hurt()`, `grieve()`, `changeMorale()` and `desert()`.
- **Traders:** the `TRADERS` list holds each trader's name and wants; their stock and length of stay are in balance.js (`trade.traders`). `traderDawn()` runs the schedule each dawn, `buyValue()` adds the bonus (`trade.wantBonus`) for wanted items, and `tradeNeed()` applies the markup and the Negotiator discount. One trade per day stops players from trading the same goods back and forth for profit.

The difficulty was tuned by simulating full runs of the real game code with bots: a good player, a medium one (no trading, a third of event choices at random), a casual player (fixed roles, random event choices, never heals) and one that does nothing. Mini-games were auto-resolved. Win rates from 200 runs each (24 Nov 2026, with the upgrade trees, the bigger map, the city events and the full set of skills and traits). These are from before the difficulty shift and the late-game ramp above, so the bots need running again:

| Bot     | Easy 15 / 30 / 45 | Normal 15 / 30 / 45 | Hard 15 / 30 / 45 |
| ------- | ----------------- | ------------------- | ----------------- |
| Good    | 100 / 100 / 100%  | 92 / 85 / 83%       | 50 / 26 / 39%     |
| Medium  | 99 / 100 / 100%   | 77 / 67 / 72%       | 37 / 23 / 30%     |
| Casual  | 99 / 77 / 73%     | 52 / 14 / 7%        | 7 / 2 / 1%        |
| Nothing | 0 / 0 / 0%        | 0 / 0 / 0%          | 0 / 0 / 0%        |

The new negative traits and the skills that do nothing make every group a little weaker, so Normal and Hard went back to their original hordes (8 + 22 and 7 + 23, with Hard keeping 80% of each haul). Morale now averages about 62 on a 30-day Normal run, against 90 before the upgrade trees, and sits at 80 or more about a quarter of the time. Tested one trait at a time on the whole starting group, Tough, Optimist and Quick healer are the strongest traits and Big eater and Forgetful the most costly.

Earlier on 24 Nov: short rations are shared out instead of hurting everyone at full strength, ammo only counts with someone on Guard, a night on watch costs 5 fatigue instead of 15, resting heals 5 health without an Infirmary, and the last night's horde is bigger on 30- and 45-day runs.

## Mini-games

Built in `js/minigames.js`. Their speed, size and time limits scale with the run's difficulty (balance.js [B12]). Auto-resolve (the button in the mini-game, or Options → Mini-games) rolls a win using the difficulty's `autoWin` chance.

**Practice mini-games** on the title screen (`practice.html`, `js/practice.js`) plays any of them outside a run, in the same frame and with the same code as the game. Pick the difficulty, the wall level for Defense, the day and run length for Tally (every fifth day is the slash) and whether Run starts as a chase, then play, skip to see an auto-resolved roll, or play again. Each card keeps a won/played count and a list shows every result until you leave the page. Add `?debug` (`practice.html?debug`) to change the [B12] numbers in the debug panel between games. The text shown before Start is `AT.minigames.descriptions` in minigames.js, shared by the game and this page.

Ten events offer Defense, six offer Search and five offer Lockpick (it was 10, 3 and 2 before Nov 2026, with only one on a morning), and nine more offer one of the six new games below. `minigames.offer` in [B12] sets how often events with a mini-game are picked (`weight`) and makes the same mini-game less likely twice running (`sameAsLast`).

- **Defense** (raids, the gate, fog, the yard...): zombies walk along 4 lanes toward the wall. Click them (keys 1–4 can be turned back on with `laneKeys` in balance.js [B12]). Their picture is `assets/images/people/zombie.png` once it's there, the 🧟 emoji until then. The wall's strength comes from the walls' defense (every 10 counts as a level), and the game is lost if the wall breaks.
- **Lockpick** (a supply crate, a gun safe, an ambulance, a pharmacy shutter, a locked car): find the hidden pin order. A right pin stays up; a wrong one drops them all. Winning gives loot of 2 resource types.
- **Search** (a house, a drain, a caved-in store, a locker room, a flooded basement, the cat): 5 supplies are hidden in a 5×4 grid and you have limited searches. Empty spots show how many supplies are next to them. You keep everything you find, and finding enough is a win.
- **Tally** (every dawn): stop the sweeping blade over the marked spot to carve the day's mark. The blade starts slow and speeds up over the run (`rampStart` / `rampEnd` in [B12]). Clean marks lift morale, crooked ones lower it.

Six more were added in Nov 2026. Each plays with a mouse, touch or the keyboard, and every layout is rolled from the run's seed when the game opens:

- **Sneak** (The corner shop; A fallen soldier): cross a street grid to the exit while the walkers turn together on a beat. Shaded squares are seen now, dashed ones after the next turn. Every street is checked before it's used: it can always be crossed, and never without some timing.
- **Hotwire** (A van with no keys; A generator in the basement): turn wire tiles to join the battery to the motor. Frayed tiles short out when power reaches them, costing time; too many shorts and the battery's dead.
- **Radio** (Morse in the static): tune the dial and hold it on the station (it drifts on Normal and Hard), then decode a Morse word with the code card. Wrong letters cost time. The words are `RADIO_WORDS` in minigames.js.
- **Run** (Cut off on the way home, and after a lost Search): jump, duck or shove past each obstacle as it reaches you. Stumbles let the horde close in. After a lost Search, making it home means nobody is hurt; getting caught hurts someone and drops half of what you found (`run.afterSearch` and `run.dropShare` in [B12]).
- **Watch** (Shapes past the fence; Fog): click (or press Q W E R / A S D F) where a shape shows in the dark. Each one missed adds 1 to tonight's horde, up to `hordeCap`. Too many false alarms is a loss.
- **Fish** (Fish in the river): hook the fish when the bobber dips, then hold to reel and keep the tension in the green. Each fish is 1–2 food, kept win or lose.

Event choices can now use `horde` (tonight's horde, e.g. `-2`), and a mini-game's `win` can also give `morale` and `horde` (story.js [S2]). The Radio events' supply cache is the `cache` reward in [B11].

Losing a mini-game injures one survivor for 30 health (15 if they're Tough).

## Known limitations and next steps

- No saves or accounts yet. The disabled Continue button and the Options entries are reserved for them.
- The second playtest round (Nov 2026) changed how ammo works (fired only when needed, `horde.roundsPerGuard` / `roundDefense`), how building works (pooled builder-days) and added worsening wounds. The bots haven't been re-run since, so the win rates under "Game rules and balancing" are from before these changes.
- The numbers in `js/balance.js` were tuned with simulated players. Real playtests will still find things the bots don't, especially in the mini-games, which the bots always auto-resolve.

## Credits

- **Design, code, art and sound:** Cygnus J. Wiebe
- **Sounds from Freesound:** "Zombie attack" (#213509) by soykevin, and "Zombie eating a carcass" (#636147, the theme music) by emilybbarrios
- **Ambient music:** the four tracks after the theme (Empty Streets, Ash and Static, Last Light, Night Watch) were synthesized in code for this project, with no outside samples. Each is built to loop without a seam
- **Font:** [Special Elite](https://fonts.google.com/specimen/Special+Elite) via Google Fonts, SIL Open Font License
- **Inspired by:** _This War of Mine_ (11 bit studios) and _State of Decay_ (Undead Labs)

**Contact:** [GitHub](https://github.com/CJWiebe-Portfolio) · [LinkedIn](https://www.linkedin.com/in/cygnus-j-wiebe)
