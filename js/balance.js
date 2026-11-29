(function balanceFile() {
  /*
=========================================================
FILE: balance.js
PROJECT: Another Tally - A zombie survival game
AUTHOR: Cygnus J. Wiebe
DATE: December 14th, 2026
COURSE: INFS 634 - McGill University
=========================================================
DESCRIPTION:
Every balance number in Another Tally lives in this one file: difficulty,
starting supplies, survivor upkeep, what each skill and trait does, facility
costs and effects, map locations, traders, the horde, events and mini-games.
game.js, minigames.js, new-game.js and how-to-play.html all read from
AT.BALANCE, so changing a number here changes it everywhere at once.

Story events (their costs and gains) stay in js/story.js next to their text.

How to tune:
  1. Open the game with ?debug on the end of the address (for example
     new-game.html?debug). The debug panel (press ` or click the DEBUG tag)
     lets you change any number below while you play. Changes apply at once
     and are kept until you reset them or turn debug off (?debug=off).
  2. When a change feels right, press "Copy balance.js" in the panel and
     paste over this file, or edit the number here by hand.
  3. "Download workbook" in the panel builds Another_Tally_Balance.xlsx from
     this file, with charts-ready tables and every playtest you've run in
     debug mode. Nothing in the workbook needs typing in.

Rules for this file (the debug panel reads its own source to keep these
comments when it writes a new copy, so please keep to them):
  - One setting per line where possible, with its note as a // comment on
    the same line, or on the lines just above it.
  - Numbers can be plain (12, 0.85, -3) or a simple fraction (1 / 6).
  - Don't move the header inside this function: the whole file is
    rebuilt from it.

Note: this file must load right after common.js (it adds to the AT object
common.js creates), and before any page script that uses it.
=========================================================
TABLE OF CONTENTS
Ctrl+F a tag such as "[B3]" to jump to that section.
=========================================================
[B1] Start of a run
[B2] Difficulty
[B3] Survivors: needs and upkeep
[B3b] Morale
[B4] Tasks
[B4b] Medicine and conditions
[B5] Skills
[B6] Traits
[B7] Facilities
[B8] Scavenging and the map
[B9] Traders
[B10] The horde and night raids
[B10b] Ammo and gunfire
[B11] Events, city events and the tally
[B12] Mini-games
[B13] Helpers (text templates, how-to-play numbers)
[B14] Debug mode and saved changes
=========================================================
*/
  "use strict";

  var BALANCE = {
    // #region [B1] Start of a run
    start: {
      // Supplies on day 1. Materials are higher than you might expect because nothing is built yet.
      // Shifted down a step after the Nov 2026 playtests (Easy was too easy):
      // Easy now starts like the old Normal, Normal like the old Hard, and Hard with less again.
      resources: {
        easy: { food: 10, water: 10, materials: 16, medicine: 2, ammo: 5 },
        normal: { food: 8, water: 8, materials: 13, medicine: 1, ammo: 3 },
        hard: { food: 6, water: 6, materials: 11, medicine: 1, ammo: 2 },
      },
      survivors: 3, // size of the starting group rolled on the New Game page
      // Starting survivors' stats: [min, max], rolled for each one.
      health: [60, 100],
      hunger: [20, 50],
      fatigue: [10, 50],
      morale: [50, 90],
      firstTraderStays: 2, // days the first trader (already there on day 1) stays
    },
    // #endregion [B1]

    // #region [B2] Difficulty
    // Shifted down a step after the Nov 2026 playtests: Easy is the old Normal,
    // Normal is the old Hard, and Hard goes a step past the old Hard. The
    // mini-games ([B12]) and autoWin were left as they were for each difficulty.
    // Old values, for going back: easy 0.95/9/18/10/0.1/10/1.0/[2,3],
    // normal 0.85/8/22/15/0.15/15/1.15/[3,4] (yield/threatBase/threatPeak/
    // starveDmg/scavRisk/moraleLoss/tradeMarkup/traderGap).
    difficulty: {
      easy: {
        yield: 0.85, // share of scavenged supplies you actually bring home
        threatBase: 8, // size of the horde on night 1
        threatPeak: 22, // how much the horde grows by the last night (x horde.lengthScale)
        lastNight: 60, // the horde on the last night, before group size and the roll (see horde.rampFrom)
        starveDmg: 15, // health lost per dusk without enough water, or while starving
        scavRisk: 0.15, // chance per danger level that a scavenger gets hurt
        autoWin: 0.7, // chance an auto-resolved mini-game is won
        moraleLoss: 15, // morale lost by everyone when a survivor dies
        tradeMarkup: 1.15, // how much more value traders ask for than they give (1.15 = 15% extra)
        traderGap: [3, 4], // [min, max] days with no trader between visits
      },
      normal: {
        yield: 0.8, // share of scavenged supplies you actually bring home
        threatBase: 7, // size of the horde on night 1
        threatPeak: 23, // how much the horde grows by the last night (x horde.lengthScale)
        lastNight: 65, // the horde on the last night, before group size and the roll (see horde.rampFrom)
        starveDmg: 20, // health lost per dusk without enough water, or while starving
        scavRisk: 0.2, // chance per danger level that a scavenger gets hurt
        autoWin: 0.55, // chance an auto-resolved mini-game is won
        moraleLoss: 20, // morale lost by everyone when a survivor dies
        tradeMarkup: 1.3, // how much more value traders ask for than they give (1.15 = 15% extra)
        traderGap: [4, 6], // [min, max] days with no trader between visits
      },
      hard: {
        yield: 0.75, // share of scavenged supplies you actually bring home
        threatBase: 8, // size of the horde on night 1
        threatPeak: 27, // how much the horde grows by the last night (x horde.lengthScale)
        lastNight: 70, // the horde on the last night, before group size and the roll (see horde.rampFrom)
        starveDmg: 25, // health lost per dusk without enough water, or while starving
        scavRisk: 0.25, // chance per danger level that a scavenger gets hurt
        autoWin: 0.4, // chance an auto-resolved mini-game is won
        moraleLoss: 25, // morale lost by everyone when a survivor dies
        tradeMarkup: 1.45, // how much more value traders ask for than they give (1.15 = 15% extra)
        traderGap: [5, 7], // [min, max] days with no trader between visits
      },
    },
    // #endregion [B2]

    // #region [B3] Survivors: needs and upkeep
    survivors: {
      tired: 80, // fatigue at or above this: can't scavenge, guard or build
      wornOut: 60, // fatigue at or above this shows the "Worn out" warning
      injuredBelow: 60, // health under this: status is Injured (and morale wears faster)
      starvingAt: 80, // hunger at or above this: loses starveDmg health every dusk
      eats: 1, // food each survivor at the shelter eats at dusk
      drinks: 1, // water each survivor at the shelter drinks at dusk
      fed: 10, // hunger a full meal takes away
      unfed: 25, // hunger added when there's nothing at all to eat (short rations land in between)
      shortMorale: 5, // morale everyone loses on a night the food runs short
      // Daily morale wear, the morale bands and the rest of morale are in [B3b].
      joinMorale: 5, // morale everyone gains when a newcomer joins
      // An injured survivor (health under injuredBelow) who works instead of
      // resting, and isn't treated on Heal that day, loses this much health at
      // dusk as the wound gets worse. Medicine (a Heal treatment) stops it. 0 turns it off.
      woundWorsen: 5,
      // Newcomers arrive worn down: [min, max] for each stat.
      newcomer: {
        health: [40, 80],
        hunger: [30, 60],
        fatigue: [30, 60],
        morale: [40, 70],
      },
      // Kicking someone out or executing them (the Survivors tab).
      dismiss: {
        kickMorale: 5, // morale everyone else loses when someone is kicked out
        executeMorale: 25, // morale everyone else loses after an execution
        // Someone kicked out comes back that night to get even. A rested guard
        // on watch (anyone on Guard who can fight) may stop them first.
        guardStops: 0.5, // chance a guard on watch catches them before they do anything
        // What they do, as relative chances (they add up to 1 here, but don't have to).
        odds: { steal: 0.45, hurt: 0.3, wreck: 0.25 },
        steal: [2, 4], // supplies taken from each of the two supplies you have most of
        hurt: [10, 20], // health lost by the one they attack
      },
    },
    // #endregion [B3]

    // #region [B3b] Morale
    // Morale (0-100) puts each survivor in a band. Players see the band's
    // name on the survivor's card, never these numbers.
    morale: {
      // At or above `from`: Inspired. Finds `find` more, adds `guard` more
      // defense on Guard, and every task tires them `fatigue` (negative = less).
      inspired: { from: 75, find: 1, guard: 3, fatigue: -5 },
      // Below `below`: Shaken. Finds `find` less and adds `guard` less defense.
      shaken: { below: 40, find: 1, guard: 3 },
      // Below `below`: Breaking. As Shaken, and they won't scavenge or guard.
      // From the day after the warning, each dusk at the shelter they may
      // desert (`desert` chance by difficulty), taking [min, max] food or ammo.
      breaking: {
        below: 15,
        desert: { easy: 0.35, normal: 0.35, hard: 0.5 },
        takes: [1, 2],
      },
      // Wear at dusk on everyone at the shelter.
      wear: { easy: 1, normal: 2, hard: 3 }, // morale lost each dusk (the days wear on)
      hungryAt: 60, // hunger at or above this costs `hungry` more
      hungry: 3, // extra morale lost while hungry
      hurt: 2, // extra morale lost while injured (health under survivors.injuredBelow)
      exhaustedAt: 80, // fatigue at or above this costs `exhausted` more
      exhausted: 2, // extra morale lost while exhausted
      crowded: 2, // lost by everyone when there are more people than beds
      // Each dusk, everyone's morale moves this share of the way toward the
      // group's average: one happy survivor lifts the rest, one breaking one drags them.
      drift: 0.1,
      // The Talk task: the partner gains `partner`, the talker gains `self`,
      // and a Kind talker gives `kind` more.
      talk: { partner: 8, self: 2, kind: 4 },
      // Event choices marked kind or harsh in story.js: what Kind survivors
      // gain from a kind choice and lose from a harsh one.
      choices: { kindLikes: 3, kindHates: 6 },
      // Reputation: +1 for every kind choice, -1 for every harsh one.
      // At `good` or more, newcomers arrive with `newcomerMorale` more morale.
      // At `bad` or less, traders ask `tradeMarkup` times as much, and people
      // met while scavenging join only `recruitChance` as often.
      reputation: {
        good: 3,
        bad: -3,
        newcomerMorale: 10,
        tradeMarkup: 1.1,
        recruitChance: 0.5,
      },
      // When someone dies, everyone loses difficulty.moraleLoss [B2], times
      // `newcomer` for anyone who joined fewer than `newcomerDays` days ago, and
      // times `friend` for the one survivor closest to them (most days talking
      // or scavenging together). A burial the next morning gives everyone `burial`.
      grief: { newcomerDays: 3, newcomer: 0.5, friend: 2, burial: 5 },
    },
    // #endregion [B3b]

    // #region [B4] Tasks
    tasks: {
      workFatigue: 10, // fatigue a day of Build, Guard, Cook or Heal adds
      tripFatigue: 20, // fatigue each day of a scavenging trip adds (before a Bike Rack)
      minTripFatigue: 5, // a trip day never costs less than this
      guardPower: 5, // night defense one guard adds (see Fighter and Night owl)
      minGuardPower: 1, // a guard who can fight never adds less than this (even when shaken)
      guardNightFatigue: 5, // extra fatigue each guard gains from the night watch
      // What a treatment on Heal does (wound care or medicine) is in [B4b].
      cookMorale: 4, // morale everyone at the shelter gets from a hot meal (anyone on Cook, if there's food for everyone)
      buildPerBuilder: 1, // days of building work each rested survivor on Build does at dusk (pooled across every job, oldest first)
      // Food spoils: each dusk this share of the food above `above` goes off (rounded down). A Root Cellar stops it.
      spoil: { above: 12, rate: 0.1 },
    },
    // #endregion [B4]

    // #region [B4b] Medicine and conditions
    // Medicine is the only medical supply. Someone on Heal gives each patient
    // either free wound care or 1 medicine; medicine is for infections,
    // sickness and big heals. Players see the conditions by name on the card.
    medical: {
      heal: {
        woundCare: 5, // health free wound care restores (stops Bleeding)
        medicine: 30, // health a medicine treatment restores (also cures Sick, and is one Infection dose)
      },
      // Bleeding: from scavenging attacks, breaches and lost mini-games.
      // Loses `damage` health each dusk and won't scavenge. Wound care or
      // medicine stops it, or `restDays` days of Rest.
      bleeding: { chance: 0.5, damage: 5, restDays: 2 },
      // Infected: each zombie bite (Search bites, scavenging attacks, breaches)
      // has `chance` by difficulty. Nothing shows for `hiddenDays` dusks (a Medic
      // spots it at once). Then each dusk: -`damage` health, +`fatigue`
      // fatigue, and Rest doesn't heal them. `doses` medicine on separate days
      // cures it (a Medic or an Apothecary: 1). After `turnsAfter` untreated
      // days they turn in the night: they die and attack someone at the shelter
      // (`turnDamage` health) or, with nobody to attack, join the horde (+`turnHorde`).
      infection: {
        chance: { easy: 0.25, normal: 0.35, hard: 0.45 },
        hiddenDays: 1,
        damage: 10,
        fatigue: 15,
        doses: 2,
        turnsAfter: 4,
        turnDamage: 30,
        turnHorde: 5,
        castOutReturns: 0.25, // chance someone cast out comes back that night (as a grudge)
      },
      // Sick: from fever events, drinking bad water when water runs short
      // (`dirtyWater` chance each), and sleeping crowded (`crowded` chance each
      // dusk). Loses `damage` health each dusk, finds `find` less and adds
      // `guard` less defense on Guard. Each dusk, `spread` chance to pass it to each other survivor at
      // the shelter (not from someone resting in a Sick Bay). 1 medicine cures
      // it, or `restDays` days of Rest (fewer with a Herb Garden).
      sickness: {
        damage: 5,
        find: 1,
        guard: 2, // night defense a sick guard adds less (guards add 5 normally)
        spread: 0.15,
        restDays: 3,
        dirtyWater: 0.2,
        crowded: 0.05,
      },
    },
    // #endregion [B4b]

    // #region [B5] Skills
    // What each skill in common.js does. Players only see the descriptions there.
    // Skills not listed here (Entertainer, Calligraphy...) do nothing.
    skills: {
      Scavenger: { find: 2 }, // extra supplies on every scavenging trip
      Builder: { discount: 2 }, // materials off every upgrade while on Build
      Medic: { woundCare: 15, doses: 1 }, // health their wound care restores; medicine doses they need to cure an infection (and they spot infections at once)
      Fighter: { guard: 10 }, // night defense on Guard (instead of tasks.guardPower)
      Cook: { foodSave: 1 }, // the group eats this much less at dusk while they're on Cook
      Hunter: { food: 2 }, // extra food from every scavenging trip
      Mechanic: { salvage: 2 }, // materials salvaged each day on Build (plus the Workshop's salvage)
      Negotiator: { tradeDiscount: 0.25 }, // share knocked off what the trader asks
      Sharpshooter: { perRound: 5 }, // night defense each round they fire adds (instead of ammo.perRound)
      Survivalist: { drinkEvery: 2 }, // only drinks water every this many days
    },
    // #endregion [B5]

    // #region [B6] Traits
    // What each trait in common.js does. Traits not listed here (Brave...) do nothing.
    // Kind, Loner and Argumentative also react to kind and harsh event choices
    // (morale.choices in [B3b]); Kind also does more on Talk (morale.talk.kind).
    // A skill's `guard` replaces tasks.guardPower; a trait's `guard` is added to it.
    traits: {
      "Night owl": { guard: 5 }, // extra night defense on Guard
      Optimist: { morningHeal: 5 }, // health recovered every morning
      Tough: { damage: 0.5, bleeding: 0.5 }, // share of damage taken (rounded up), and of the chance an injury bleeds
      Lucky: { rolls: 2 }, // rolls the haul this many times and keeps the best
      Loner: { find: 1 }, // extra supplies when they're the only one scavenging
      Extrovert: { find: 1 }, // extra supplies when someone else scavenges the same place
      "Quick healer": { restHeal: 10, restDays: 1 }, // extra health when resting; days less of Rest to get over Bleeding or Sick
      Hoarder: { materials: 1 }, // extra materials from every scavenging trip
      Motivational: { morale: 5 }, // morale the lowest-morale survivor gains each dusk
      Athletic: { fatigue: -5 }, // fatigue added to every task (per trip day, and the night watch)
      // Coward has no numbers: adds no defense on Guard, and is spared when someone gets hurt.
      "Big eater": { eats: 2 }, // food they eat at dusk (instead of survivors.eats)
      Forgetful: { chance: 1 / 6, lose: 2 }, // chance each dusk of misplacing supplies, and how many
      Clumsy: { find: -1 }, // fewer supplies from every scavenging trip
      Smoker: { chance: 1 / 6, horde: 3 }, // chance a coughing fit draws more of the horde, and how many
      Alcoholic: { chance: 1 / 6 }, // chance of staying out an extra day after a trip
      "Drug addict": { chance: 0.25, damage: [5, 10], medicine: 1 / 6 }, // chance of a rough night, the health it costs, and chance each dusk a medicine goes missing
      Argumentative: { chance: 0.25, morale: 10 }, // chance each dusk of a row, and the morale it costs
      Lazy: { fatigue: 5 }, // fatigue added to every task (per trip day, and the night watch)
      Splurger: { tradeMarkup: 1.15 }, // the trader asks this much more with a Splurger in the group
    },
    // #endregion [B6]

    // #region [B7] Facilities
    facilities: {
      // What the shelter has with nothing built. Upgrades add to these (see `gives`).
      base: {
        sleeps: 3, // beds for the group (newcomers need a free one)
        rest: 25, // fatigue a resting survivor recovers at dusk
        restMorale: 3, // morale a resting survivor gains at dusk
        restHeal: 5, // health a resting survivor recovers at dusk
        dailyMorale: 0, // morale everyone at the shelter gains each dusk
        food: 0, // food made every dusk (fractions build up over days)
        water: 0, // water made every dusk
        medicine: 0, // medicine made every dusk
        foodSave: 0, // the group eats this much less food at dusk
        discount: 0, // materials off every build
        fasterBy: 0, // days off every build
        salvage: 0, // extra materials a Mechanic on Build salvages
        scavFatigue: 0, // fatigue taken off every scavenging trip (per day of travel)
        ammoCraft: 0, // ammo made every dusk (a Reloading Bench), if there are materials
        benchCost: 0, // materials each of those rounds costs
        keepFood: 0, // 1 or more: stored food doesn't spoil
        healBonus: 0, // extra health each medicine treatment on Heal gives
        woundCare: 0, // extra health free wound care on Heal gives
        patients: 1, // people one survivor on Heal treats
        quarantine: 0, // 1 or more: a Sick Bay to quarantine the sick and infected in
        sickRest: 0, // days less of Rest to get over being Sick
        oneDose: 0, // 1 or more: one dose of medicine cures an infection
        defense: 0, // night defense from walls
        guardBonus: 0, // extra defense per guard
        meleeBonus: 0, // extra defense from each guard on Hold fire or Conserve
        silencer: 0, // 1 or more: gunfire makes ammo.silencer as much noise
        sharpRound: 0, // extra defense from each round a Sharpshooter fires
        exactHorde: 0, // 1 or more: the Base tab shows tonight's exact horde
        sturdy: 0, // 1 or more: a breach can't damage the walls
      },
      // Room in the shelter: how many upgrades with that `space` fit.
      spaces: { roof: 2, yard: 3, basement: 2 },
      drySpellShare: 0.5, // rain-fed upgrades make this share of their water in a dry spell
      repairShare: 0.5, // a repair costs this share of the upgrade's cost (rounded up)
      repairDays: 1, // days a repair takes
      dismantleShare: 0.5, // tearing an upgrade down gives back this share of its cost (rounded down)
      damagedDismantleShare: 0.25, // ...or this share if it's damaged
      minCost: 1, // no upgrade ever costs less than this
      minDays: 1, // no upgrade ever takes less than this
      // Each upgrade: cost (materials), days (of work), gives (added to the base
      // above) and effect (the line on the card). In the effect, {name} is this
      // upgrade's `gives` value, {total.name} is base + gives, and {every.name}
      // is "every how many days" for fractions like 0.5 medicine.
      // Names, requirements and either/or pairs are in FACILITIES in game.js.
      upgrades: {
        // Beds
        cots: {
          cost: 3,
          days: 1,
          gives: { sleeps: 2, rest: 10 },
          effect: "Sleeps {sleeps} more. Rest recovers {rest} more fatigue.",
        },
        bunks: {
          cost: 4,
          days: 1,
          gives: { sleeps: 2 },
          effect: "Sleeps {sleeps} more.",
        },
        quiet: {
          cost: 5,
          days: 1,
          gives: { rest: 15, restMorale: 3 },
          effect:
            "Rest recovers {rest} more fatigue and {restMorale} more morale.",
        },
        common: {
          cost: 5,
          days: 1,
          gives: { dailyMorale: 2 },
          effect:
            "Everyone at the shelter gains {dailyMorale} morale each dusk.",
        },
        barracks: {
          cost: 6,
          days: 2,
          gives: { sleeps: 3 },
          effect: "Sleeps {sleeps} more.",
        },
        // Kitchen and garden
        campKitchen: {
          cost: 4,
          days: 1,
          gives: { food: 2 },
          effect: "+{food} food a day.",
        },
        vegBeds: {
          cost: 4,
          days: 1,
          gives: { food: 2 },
          effect: "+{food} food a day.",
        },
        greenhouse: {
          cost: 6,
          days: 2,
          gives: { food: 3 },
          effect: "+{food} food a day.",
        },
        smokehouse: {
          cost: 4,
          days: 1,
          gives: { food: 2 },
          effect: "+{food} food a day.",
        },
        rootCellar: {
          cost: 4,
          days: 1,
          gives: { foodSave: 1, keepFood: 1 },
          effect:
            "Food stops spoiling, and the group eats {foodSave} less at dusk.",
        },
        coop: {
          cost: 5,
          days: 1,
          gives: { food: 2, dailyMorale: 1 },
          effect:
            "+{food} food a day and {dailyMorale} morale for everyone each dusk.",
        },
        // Water supply
        barrels: {
          cost: 3,
          days: 1,
          gives: { water: 2 },
          effect: "+{water} water a day (less in a dry spell).",
        },
        catchment: {
          cost: 6,
          days: 2,
          gives: { water: 3 },
          effect: "+{water} water a day (less in a dry spell).",
        },
        well: {
          cost: 5,
          days: 2,
          gives: { water: 2 },
          effect: "+{water} water a day, even in a dry spell.",
        },
        filter: {
          cost: 3,
          days: 1,
          gives: { water: 1 },
          effect: "+{water} water a day, and no more bad water.",
        },
        cistern: {
          cost: 6,
          days: 2,
          gives: { water: 2 },
          effect: "+{water} water a day.",
        },
        // Workshop
        toolBench: {
          cost: 3,
          days: 1,
          gives: { discount: 1 },
          effect: "Builds cost {discount} less material.",
        },
        repairShop: {
          cost: 5,
          days: 1,
          gives: { discount: 1, salvage: 1 },
          effect:
            "Builds cost {discount} less again, and salvage goes further.",
        },
        bikeRack: {
          cost: 4,
          days: 1,
          gives: { scavFatigue: 5 },
          effect: "Scavenging trips cost {scavFatigue} less fatigue a day.",
        },
        fabShop: {
          cost: 8,
          days: 2,
          gives: { discount: 1, fasterBy: 1 },
          effect:
            "Builds cost {discount} less again and take {fasterBy} day less.",
        },
        armory: {
          cost: 6,
          days: 2,
          gives: { ammoCraft: 1, benchCost: 2 },
          effect:
            "Turns {benchCost} materials into {ammoCraft} ammo every dusk.",
        },
        weaponRack: {
          cost: 4,
          days: 1,
          gives: { meleeBonus: 2 },
          effect:
            "Clubs, machetes and spears: guards on Hold fire or Conserve add {meleeBonus} more defense.",
        },
        // Infirmary
        firstAid: {
          cost: 4,
          days: 1,
          gives: { restHeal: 5, woundCare: 5 },
          effect:
            "Resting survivors heal {restHeal} more health. Wound care on Heal heals {woundCare} more.",
        },
        sickBay: {
          cost: 6,
          days: 2,
          gives: { healBonus: 10, quarantine: 1 },
          effect:
            "Medicine on Heal treats {healBonus} more. The sick and infected can be kept apart here: resting in the Sick Bay, they don't spread it or attack if they turn.",
        },
        herbGarden: {
          cost: 4,
          days: 1,
          gives: { medicine: 0.5, sickRest: 1 },
          effect:
            "Makes 1 medicine every {every.medicine} days. Sick survivors get over it {sickRest} day sooner on Rest.",
        },
        fieldHospital: {
          cost: 8,
          days: 2,
          gives: { patients: 1, restHeal: 5 },
          effect:
            "Heal treats {total.patients} people. Resting heals {restHeal} more.",
        },
        apothecary: {
          cost: 6,
          days: 2,
          gives: { medicine: 0.5, oneDose: 1 },
          effect:
            "1 more medicine every {every.medicine} days. One dose of medicine cures an infection.",
        },
        // Walls and watch
        barricades: {
          cost: 4,
          days: 1,
          gives: { defense: 10 },
          effect: "+{defense} night defense.",
        },
        palisade: {
          cost: 6,
          days: 2,
          gives: { defense: 10 },
          effect: "+{defense} night defense.",
        },
        lookout: {
          cost: 3,
          days: 1,
          gives: { exactHorde: 1, guardBonus: 2 },
          effect:
            "Shows the exact horde size. Each guard adds {guardBonus} more.",
        },
        spikePit: {
          cost: 4,
          days: 1,
          gives: { defense: 6 },
          effect: "+{defense} night defense.",
        },
        fortified: {
          cost: 9,
          days: 2,
          gives: { defense: 10, sturdy: 1 },
          effect:
            "+{defense} night defense, and breaches can't damage the walls.",
        },
        gunNests: {
          cost: 7,
          days: 2,
          gives: { guardBonus: 4, sharpRound: 1 },
          effect:
            "Each guard adds {guardBonus} more. Each round a Sharpshooter fires adds {sharpRound} more.",
        },
        silencers: {
          cost: 5,
          days: 1,
          gives: { silencer: 1 },
          effect: "Gunfire draws half as many of the dead.",
        },
      },
    },
    // #endregion [B7]

    // #region [B8] Scavenging and the map
    scavenging: {
      roll: [1, 4], // supplies a trip finds before anything else: [min, max]
      perDanger: 1, // extra supplies for each danger level above 1
      extraPerTripDay: 2, // extra supplies for each extra day of a long trip
      injuryPerDanger: 10, // health a scavenger loses when attacked, x the danger
      revisitLoss: 0.1, // each earlier visit to a place leaves this share less behind
      revisitFloor: 0.5, // ...but a haul never drops below this share of a fresh one
      // Each location: danger (1 to 3: more supplies, more risk), travel (days
      // a trip takes), size (added to every haul) and people (chance of meeting
      // someone who wants to join). Names, places on the map and loot are in
      // LOCATIONS in game.js.
      locations: {
        hospital: { danger: 2, travel: 1, size: 0, people: 0.15 },
        police: { danger: 3, travel: 1, size: 0, people: 0.1 },
        pharmacy: { danger: 2, travel: 1, size: -1, people: 0.1 },
        church: { danger: 1, travel: 1, size: -1, people: 0.3 },
        supermarket: { danger: 2, travel: 1, size: 0, people: 0.12 },
        hardware: { danger: 2, travel: 1, size: 0, people: 0.08 },
        sporting: { danger: 2, travel: 1, size: -1, people: 0.08 },
        waterworks: { danger: 2, travel: 2, size: 0, people: 0.1 },
        gas: { danger: 1, travel: 1, size: 0, people: 0.08 },
        farm: { danger: 1, travel: 2, size: 0, people: 0.25 },
        suburb: { danger: 1, travel: 1, size: 0, people: 0.2 },
        school: { danger: 1, travel: 1, size: 0, people: 0.2 },
        warehouse: { danger: 2, travel: 1, size: 1, people: 0.1 },
        military: { danger: 3, travel: 2, size: 0, people: 0.15 },
      },
      // Cutting through the Military checkpoint fence from the Map tab:
      // cheaper when a Builder or Mechanic is at the shelter.
      fenceCut: { cost: 8, skilledCost: 4 },
    },
    // #endregion [B8]

    // #region [B9] Traders
    trade: {
      // What each resource is worth when trading.
      value: { food: 2, water: 2, materials: 1, medicine: 4, ammo: 4 },
      wantBonus: 1.5, // traders pay this many times the value for what they want
      stockSpread: 1, // each trader's stock varies by up to this much either way
      // The trade bar's colour: under closeShare of what they need is deep red
      // (won't accept), under it is red (almost), from greatShare up is deep
      // green (a really good deal for them), green in between (accepts).
      closeShare: 0.8,
      greatShare: 1.25,
      // Each trader: stock (what they arrive with) and stays ([min, max] days).
      // Names and what they want are in TRADERS in game.js.
      traders: {
        marguerite: {
          stock: { food: 5, water: 5, materials: 6, medicine: 2, ammo: 0 },
          stays: [2, 3],
        },
        rook: {
          stock: { food: 0, water: 0, materials: 4, medicine: 1, ammo: 8 },
          stays: [2, 2],
        },
        ines: {
          stock: { food: 2, water: 4, materials: 0, medicine: 6, ammo: 0 },
          stays: [2, 3],
        },
        abe: {
          stock: { food: 9, water: 7, materials: 2, medicine: 0, ammo: 0 },
          stays: [2, 3],
        },
      },
    },
    // #endregion [B9]

    // #region [B10] The horde and night raids
    horde: {
      // How much bigger the last night's horde is on longer runs (threatPeak x this).
      lengthScale: { 15: 1, 30: 1.15, 45: 1.3 },
      // The late-game ramp (Nov 2026). Until rampFrom (a share of the run) the
      // horde grows in a straight line from threatBase by threatPeak. After it,
      // the horde climbs faster on a curve until it reaches the difficulty's
      // lastNight on the final night: about 60 to 70 before group size and the roll.
      rampFrom: 0.5,
      rampPower: 2, // shape of the climb: 1 is a straight line, 2 starts gently and ends steep
      crowdFrom: 3, // the horde grows for every survivor at the shelter beyond this many
      perSurvivor: 1, // ...by this much each
      roll: 3, // tonight's real horde is the estimate plus or minus up to this
      // What guards fire, and the noise it makes, is in [B10b].
      // A breach: damage = base + perPoint x (horde - defense), capped at max.
      breach: {
        base: 5,
        perPoint: 2,
        max: 50,
        twoHurtAt: 15, // a breach this big or bigger hurts 2 people instead of 1
        wallDamageAt: 15, // a breach this big or bigger damages the newest wall upgrade
      },
    },
    // #endregion [B10]

    // #region [B10b] Ammo and gunfire
    // Each guard has a fire order for the night (picked on their card). Every
    // round they're ordered to fire is fired and used up, whether the horde
    // needed it or not, and only rounds fired count toward defense. If the
    // ammo runs out, the guards after that hold fire. Guards also fight
    // hand-to-hand (tasks.guardPower), which is quiet.
    ammo: {
      orders: {
        hold: 0, // rounds a guard on Hold fire fires
        conserve: 1, // ...on Conserve
        open: 3, // ...on Open fire
      },
      perRound: 3, // night defense each round adds (a Sharpshooter: skills.Sharpshooter.perRound)
      // Gunfire draws the dead: each round fired adds `noisePerRound` to the
      // next night's horde. The noise then fades to `noiseFade` of itself each
      // day (so half carries to the night after). Silencers halve the noise.
      noisePerRound: 1,
      noiseFade: 0.5,
      silencer: 0.5, // noise multiplier with Silencers
      // When a breach comes, guards on Hold fire are the first to get hurt.
      // Auto-resolving the Defense mini-game adds `autoPerRound` to the win
      // chance for each round ordered tonight.
      autoPerRound: 0.03,
      hardFindLess: 1, // on Hard, a haul with ammo in it has this much less
    },
    // #endregion [B10b]

    // #region [B11] Events, city events and the tally
    events: {
      morningChance: 0.3, // chance (0 to 1) of a morning event before a day starts (never day 1)
      minigameLossDamage: 30, // health one survivor loses when an event's mini-game is lost
      // City events (story.js [S4b]). From day 2, each dawn has `chance` of
      // starting one while fewer than `maxActive` are going on. The same one
      // won't come back for `cooldown` days after it ends.
      city: { chance: 0.4, maxActive: 2, cooldown: 5 },
      // Help that always comes (Nov 2026). The guaranteed newcomers and lucky
      // finds land on set days, written in story.js [S5b] like the checkpoints.
      // On top of those, when a run is going badly a rescue (story.js [S5c])
      // takes the morning instead of a random morning event.
      rescue: {
        fromDay: 3, // never before this day
        cooldown: 6, // days after a rescue before another can come
        max: 2, // most rescues in one run
        fewSurvivors: 2, // in trouble with this many survivors or fewer left
        lowHealth: 40, // in trouble when the group's average health is under this
        lowSupplies: 1, // in trouble when food and water together are under this many days' worth
      },
      // Supplies that event choices with `reward` bring in (story.js). A pair
      // [min, max] rolls between them. Lockpick crates use the Lockpick reward
      // in mini-games, and rain also adds what your water supply makes.
      rewards: {
        pantry: { food: [2, 4], water: [1, 2] },
        soldier: { ammo: [2, 4], medicine: [0, 1] },
        rats: { food: 2 },
        rain: { water: 2 },
        raiders: { ammo: 2 },
        cart: { materials: [3, 4] },
        scrap: { materials: [1, 2] },
        deer: { food: [3, 5] },
        tracks: { food: [1, 2] },
        cache: { ammo: [1, 3], medicine: [1, 2] }, // the supply cache a radio message leads to
      },
    },
    // Morale everyone gets from the dawn tally. A clean mark steadies the
    // group; every fifth mark (the slash) more so. A crooked mark shakes them.
    tally: { clean: 2, fifth: 4, crooked: -3 },
    // #endregion [B11]

    // #region [B12] Mini-games
    // Numbers by difficulty are { easy, normal, hard }.
    minigames: {
      // How often events offering a mini-game are picked (Nov 2026). Weights
      // multiply an event's chance of being the one picked tonight.
      offer: {
        weight: 1, // events with a mini-game choice (under 1: they come up less often)
        sameAsLast: 0.4, // ...when it's the same mini-game as the last event that offered one
      },
      defense: {
        seconds: 30, // length of the round
        zombies: { easy: 15, normal: 25, hard: 50 }, // zombies to clear
        crossMs: { easy: 4750, normal: 3000, hard: 2400 }, // ms a zombie takes to reach the wall
        spawnMs: { easy: 800, normal: 700, hard: 500 }, // ms between zombies (varies a little)
        hitDamage: { easy: 25, normal: 35, hard: 45 }, // wall lost when a zombie reaches it
        laneKeys: false, // true: keys 1-4 hit the closest zombie in a lane (playtesters preferred mouse only)
        shoutChance: 0.2, // chance a zombie shouts as it comes out
        shoutVolume: 0.35, // how loud those shouts are (1 = full)
        wallStart: 40, // wall strength with no walls built
        wallPerLevel: 30, // extra wall strength per wall level
        defensePerLevel: 10, // night defense from walls that counts as one wall level
        maxLevel: 3, // highest wall level
        wallMax: 100, // the most wall strength there can be
      },
      lockpick: {
        pins: { easy: 4, normal: 5, hard: 6 },
        seconds: { easy: 25, normal: 20, hard: 18 },
        firstReward: [2, 3], // a win gives this much of one supply...
        secondReward: [1, 2], // ...and this much of another
      },
      search: {
        seconds: 30,
        hidden: 5, // supplies hidden in the room
        need: { easy: 2, normal: 3, hard: 3 }, // finds needed to win
        searches: { easy: 10, normal: 8, hard: 7 }, // searches you get
        zombies: { easy: 1, normal: 2, hard: 3 }, // zombies hiding in the room
        biteDamage: { easy: 10, normal: 15, hard: 20 }, // health lost per bite
        biteSearchCost: 1, // extra searches lost fighting a zombie off
        perFind: [1, 2], // supplies each find is worth
        autoWin: [3, 4], // finds when auto-resolved and won
        autoLose: [0, 2], // finds when auto-resolved and lost
      },
      tally: {
        seconds: 8,
        tries: 3,
        zone: { easy: 0.22, normal: 0.16, hard: 0.11 }, // width of the target (share of the bar)
        fifthZone: 0.75, // every fifth mark's target is this share of the normal width
        period: { easy: 1500, normal: 1200, hard: 950 }, // ms for one sweep of the blade there and back
        fifthPeriod: 0.85, // every fifth mark's blade sweeps this share of the normal time
        // The blade starts slow and speeds up over the run: period is multiplied
        // by rampStart on the first dawn, sliding to rampEnd by the last.
        rampStart: 1.6,
        rampEnd: 0.9,
      },
      // ----- Added Nov 2026: Sneak, Hotwire, Radio, Run, Watch and Fish -----
      sneak: {
        seconds: { easy: 45, normal: 40, hard: 35 },
        cols: { easy: 7, normal: 8, hard: 9 }, // street width in squares
        rows: { easy: 5, normal: 5, hard: 6 }, // street height in squares
        walkers: { easy: 2, normal: 3, hard: 4 }, // the dead standing in the street
        blocks: { easy: 4, normal: 5, hard: 7 }, // cars and rubble: they block the way and the walkers' view
        sight: { easy: 2, normal: 3, hard: 3 }, // how many squares ahead a walker can see
        beatMs: { easy: 1600, normal: 1300, hard: 1050 }, // ms between the walkers turning
        spotted: { easy: 3, normal: 2, hard: 2 }, // times you can be seen; this many and you're caught
        stepMs: 140, // fastest you can move from one square to the next (ms)
      },
      hotwire: {
        seconds: { easy: 45, normal: 40, hard: 35 },
        cols: { easy: 5, normal: 6, hard: 7 }, // wire tiles across
        rows: { easy: 3, normal: 4, hard: 4 }, // wire tiles down
        frayed: { easy: 1, normal: 2, hard: 3 }, // frayed tiles that short out if power reaches them
        shorts: { easy: 3, normal: 2, hard: 2 }, // shorts the battery can take; this many and it's dead
        shortSeconds: { easy: 3, normal: 4, hard: 5 }, // seconds each short costs
      },
      radio: {
        seconds: { easy: 50, normal: 45, hard: 40 }, // tuning and decoding together
        tolerance: { easy: 0.6, normal: 0.4, hard: 0.25 }, // how close (MHz) the dial has to be to lock on
        holdMs: { easy: 600, normal: 800, hard: 1000 }, // ms to hold the dial there to lock on
        drift: { easy: 0, normal: 0.08, hard: 0.15 }, // MHz a second the station wanders while you tune
        letters: { easy: 4, normal: 5, hard: 6 }, // length of the message
        card: { easy: 8, normal: 10, hard: 12 }, // letters on the code card
        wrongSeconds: { easy: 1, normal: 2, hard: 3 }, // seconds a wrong letter costs
      },
      run: {
        // true: losing a Search you played sends you running home. Make it
        // and nobody is hurt; get caught and someone is hurt and you drop
        // dropShare of what you found. false: the usual injury instead.
        afterSearch: true,
        dropShare: 0.5,
        obstacles: { easy: 6, normal: 8, hard: 10 }, // things in the way before you reach the shelter
        crossMs: { easy: 2300, normal: 1850, hard: 1500 }, // ms an obstacle takes to reach you
        spawnMs: { easy: 1500, normal: 1250, hard: 1000 }, // ms between obstacles (varies a little)
        windowMs: { easy: 340, normal: 270, hard: 210 }, // ms either side of reaching you that the right move counts
        gap: { easy: 4, normal: 3, hard: 2 }, // the horde's distance in stumbles; at 0 they catch you
        windedMs: 450, // ms you can't act after a move with nothing in reach
      },
      watch: {
        walkers: { easy: 8, normal: 10, hard: 12 }, // shapes that show up during the watch
        showMs: { easy: 1500, normal: 1100, hard: 800 }, // ms each one stays in sight
        spawnMs: { easy: 2200, normal: 1800, hard: 1500 }, // ms between them (varies a little)
        misses: { easy: 3, normal: 2, hard: 2 }, // shapes you can miss and still win
        falseAlarms: { easy: 5, normal: 4, hard: 3 }, // false alarms before the whole shelter wakes (a loss)
        missHorde: 1, // tonight's horde grows by this much for each shape you miss
        hordeCap: 5, // ...but one watch never adds more than this
      },
      fish: {
        seconds: 75,
        casts: { easy: 4, normal: 3, hard: 3 },
        need: { easy: 1, normal: 2, hard: 2 }, // fish to land to win
        biteMs: [1500, 4000], // ms you wait for a bite: [min, max]
        hookMs: { easy: 900, normal: 700, hard: 500 }, // ms to hook it once the bobber dips
        zone: { easy: 40, normal: 30, hard: 22 }, // width of the green zone on the tension bar (out of 100)
        pull: { easy: 22, normal: 30, hard: 38 }, // how hard the fish fights
        reelSeconds: { easy: 3, normal: 3.5, hard: 4 }, // seconds in the green zone to land a fish
        perFish: [1, 2], // food each fish is worth
        autoWin: [2, 3], // fish when auto-resolved and won
        autoLose: [0, 1], // fish when auto-resolved and lost
      },
    },
    // #endregion [B12]
  };

  // #region [B13] Helpers (text templates, how-to-play numbers)
  // Fills an effect template from BALANCE.facilities.upgrades with numbers:
  //   {rest}          this upgrade's gives.rest
  //   {total.patients} the base value plus this upgrade's (1 + 1 = 2)
  //   {every.medicine} days per whole unit (0.5 a day = every 2 days)
  //   {base.rest}     the base value alone (used by the "without it" lines)
  function fillText(template, gives) {
    var base = BALANCE.facilities.base;
    gives = gives || {};
    return String(template || "").replace(
      /\{(?:(base|total|every)\.)?(\w+)\}/g,
      function (all, kind, key) {
        var own = gives[key] || 0;
        if (kind === "base") return num(base[key] || 0);
        if (kind === "total") return num((base[key] || 0) + own);
        if (kind === "every") return own ? num(1 / own) : "?";
        return num(own);
      },
    );
  }
  // Rounds a number for display (0.30000000000000004 becomes 0.3).
  function num(n) {
    return String(Math.round(n * 100) / 100);
  }
  // The effect line of an upgrade, by id.
  function effect(id) {
    var u = BALANCE.facilities.upgrades[id];
    return u ? fillText(u.effect, u.gives) : "";
  }
  // Picks the value for a difficulty from { easy, normal, hard }.
  function byDifficulty(table, difficulty) {
    return table[difficulty] !== undefined ? table[difficulty] : table.normal;
  }
  // A whole number between a [min, max] pair, using the run's rng.
  function roll(pair, rng) {
    if (!Array.isArray(pair)) return pair;
    return pair[0] + Math.floor(rng() * (pair[1] - pair[0] + 1));
  }
  // Reads a value by path, e.g. get("difficulty.normal.yield") or
  // get(["traits", "Night owl", "guard"]).
  function get(path) {
    var parts = Array.isArray(path) ? path : String(path).split(".");
    return parts.reduce(function (o, k) {
      return o == null ? undefined : o[k];
    }, BALANCE);
  }
  // Fills in numbers on a page (used by how-to-play.html):
  //   <span data-bal="tasks.heal">10</span>          a value
  //   <span data-bal="difficulty.easy.scavRisk" data-bal-as="pct">10%</span>
  //   <td data-bal-effect="cots">...</td>            an upgrade's effect line
  //   <td data-bal-cost="cots">...</td>              "3 materials, 1 day"
  // data-bal-as can also be: pctOver (1.15 shows 15%), days (2 shows
  // "2 days"), danger (2 shows Medium) and total (an upgrade's gives plus
  // the base: fieldHospital.gives.patients shows 2).
  // The text already in the page stays if a path is wrong.
  function fillPage(root) {
    root = root || document;
    root.querySelectorAll("[data-bal]").forEach(function (el) {
      var v = get(el.getAttribute("data-bal"));
      if (typeof v !== "number") return;
      var as = el.getAttribute("data-bal-as");
      if (as === "pct") el.textContent = num(v * 100) + "%";
      else if (as === "pctOver") el.textContent = num((v - 1) * 100) + "%";
      else if (as === "days")
        el.textContent = num(v) + (v === 1 ? " day" : " days");
      else if (as === "danger")
        el.textContent = ["", "Low", "Medium", "High"][v] || num(v);
      else if (as === "total") {
        var key = el.getAttribute("data-bal").split(".").pop();
        el.textContent = num((BALANCE.facilities.base[key] || 0) + v);
      } else el.textContent = num(v);
    });
    root.querySelectorAll("[data-bal-effect]").forEach(function (el) {
      var text = effect(el.getAttribute("data-bal-effect"));
      if (text) el.textContent = text;
    });
    root.querySelectorAll("[data-bal-cost]").forEach(function (el) {
      var u = BALANCE.facilities.upgrades[el.getAttribute("data-bal-cost")];
      if (!u) return;
      el.textContent =
        u.cost +
        " material" +
        (u.cost === 1 ? "" : "s") +
        ", " +
        u.days +
        " day" +
        (u.days === 1 ? "" : "s");
    });
  }
  // #endregion [B13]

  // #region [B14] Debug mode and saved changes
  // ?debug on any page turns debug mode on for this browser tab (it carries on
  // from page to page); ?debug=off turns it off. While it's on, changes made
  // in the debug panel are saved in localStorage and put back on every page.
  var DEBUG_KEY = "anotherTally.debug";
  var CHANGES_KEY = "anotherTally.balanceChanges";
  function storage(kind) {
    try {
      return window[kind];
    } catch (e) {
      return null;
    }
  }
  var session = storage("sessionStorage");
  var local = storage("localStorage");
  var flag = /[?&]debug(?:=([^&#]*))?/.exec(window.location.search);
  if (flag && session) {
    if (flag[1] === "off" || flag[1] === "0") session.removeItem(DEBUG_KEY);
    else session.setItem(DEBUG_KEY, "1");
  }
  var debugOn = Boolean(session && session.getItem(DEBUG_KEY) === "1");

  // A copy of every value as this file has it, before any debug changes.
  var FILE_VALUES = JSON.parse(JSON.stringify(BALANCE));

  // Saved changes: a list of [path, value], e.g. [["tally", "clean"], 3].
  // Paths starting with "story" change js/story.js values (applied by debug.js).
  function savedChanges() {
    try {
      return JSON.parse((local && local.getItem(CHANGES_KEY)) || "[]");
    } catch (e) {
      return [];
    }
  }
  // Sets a value by path, but only where the path already exists.
  function setPath(rootObj, path, value) {
    var parent = rootObj;
    for (var i = 0; i < path.length - 1; i++) {
      parent = parent && parent[path[i]];
    }
    if (!parent || !(path[path.length - 1] in parent)) return false;
    parent[path[path.length - 1]] = value;
    return true;
  }
  if (debugOn) {
    savedChanges().forEach(function (c) {
      if (c[0][0] !== "story") setPath(BALANCE, c[0], c[1]);
    });
  }
  // #endregion [B14]

  var AT = (window.AT = window.AT || {});
  AT.BALANCE = BALANCE;
  AT.balance = {
    effect: effect,
    fillText: fillText,
    fillPage: fillPage,
    byDifficulty: byDifficulty,
    roll: roll,
    get: get,
    setPath: setPath,
    fileValues: FILE_VALUES,
    savedChanges: savedChanges,
    changesKey: CHANGES_KEY,
    debugKey: DEBUG_KEY,
    // This file's own text, so the debug panel can write a new copy of it
    // with your changes and every comment kept.
    source: "(" + balanceFile.toString() + ")();\n",
  };
  AT.debug = debugOn;
  // how-to-play.html (and any page with data-bal numbers) fills itself in.
  if (typeof document !== "undefined" && document.querySelector) {
    if (document.readyState === "loading")
      document.addEventListener("DOMContentLoaded", function () {
        fillPage(document);
      });
    else fillPage(document);
  }
})();
