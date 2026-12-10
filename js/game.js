/*
=========================================================
FILE: game.js
PROJECT: Another Tally - A zombie survival game
AUTHOR: Cygnus J. Wiebe
DATE: December 14th, 2026
COURSE: INFS 634 - McGill University
=========================================================
DESCRIPTION:
The game screen (game.html). Everything about a run lives in the `state`
object below, in this tab's memory only, so a refresh ends the run.

How a turn flows:
  Day   - the player picks a task for each survivor (every day, unless
          Repeat is on), builds, trades and sends scavengers out (Base,
          Survivors, Map, Trade and Log tabs).
  Dusk  - End day resolves the tasks: scavengers come home (or keep travelling
          on a 2-day trip), the base makes food and water, building moves
          forward and the group eats. The Dusk report shows what happened.
  Night - one event (sometimes a mini-game from minigames.js), then the horde
          tests the night defense. The Dawn report shows the night.
  Dawn  - the Tally mini-game carves the new day's mark on the wall, then
          sometimes a morning event, then the next day starts.

The story (the opening pop-up, every night and morning event, the
checkpoint events on set days and the endings) is written in js/story.js
and read from AT.STORY.

How this file is laid out:
  1. Static game data (resources, difficulty, facilities, map, event rewards, sounds)
  2. Run state
  3. Helpers (survivors, facilities, recruiting, plan checks)
  4. Rendering for the header, side panel and each tab
  5. End day, reports, events, mini-games and the night raid
  6. Leaving the page, pause menu and start-up

Every balance number (difficulty, upkeep, skills, traits, facility costs,
map locations, traders, the horde...) is in js/balance.js and read from
AT.BALANCE, so this file only holds the rules that use them. Open the game
with ?debug to change them live while you play.
=========================================================
TABLE OF CONTENTS
Ctrl+F a tag such as "[S3]" to jump to that section.
Ctrl+K Ctrl+8 folds every region; Ctrl+K Ctrl+9 unfolds them.
=========================================================
[S1] Game Screen: Start-up
[S2] Static Game Data
  [S3] Facilities
  [S4] Map Locations
  [S5] Events (the events themselves are in js/story.js)
    [S6] Event Rewards
    [S7] Morning Chance, Fence, Trips & City Events
  [S8] Mini-game Descriptions
  [S9] Sounds
  [S10] Log Labels & Filters
[S11] Run State
[S12] Helpers
  [S13] Recruiting
  [S14] Facility Checks
  [S15] Bed Count
  [S16] Guard Count
  [S17] Night Defense
  [S18] Builders & Build Costs
  [S19] Health, Morale & Fatigue
  [S20] Log & Skill Checks
  [S21] Toast & Sound Cues
[S22] Plan checks
  [S23] Lookups
  [S24] Traders
  [S24b] City events
  [S25] Food, Healing & Salvage
  [S26] Task Info
  [S27] Dusk & Tonight Forecasts
  [S28] Plan Warnings
[S29] Header
[S30] Side Panel
[S31] Tab badges
[S32] Base Tab
  [S32b] Dismantling
  [S33] Builder picker
[S34] Survivors Tab
[S35] Map Tab
  [S36] Fence Controls
[S37] Trade Tab
[S38] Log Tab
[S39] Tab Switching
[S40] End Day to Dawn
  [S41] Dusk (endDay)
  [S42] Report pop-up
    [S42a] Report Data
    [S42b] Report Sections
  [S43] Typing
  [S44] Event overlay
  [S45] Mini-game Overlay
  [S46] Night Raid
  [S47] Finish Night, Morning & Start Day
[S48] Leaving, Pause & Start-up
  [S49] Leaving the Page
  [S50] Pause Menu
  [S51] Opening Story
  [S52] Start-up (Go)
=========================================================
*/

// #region [S1] Game Screen: Start-up
/*
=========================================================
---------- Game Screen ----------
========================================================
*/

// This function runs the game screen, which is a single-page app with five tabs and overlays for events and mini-games.
(function () {
  "use strict";

  // This is the start-up and run only exists if new-game.html just handed one over.
  // If not, show a message and don't run the game.
  var setup = AT.handoff.takeSetup();
  if (!setup) {
    document.getElementById("no-run").hidden = false;
    return;
  }
  document.getElementById("game").hidden = false;

  var esc = AT.escapeHtml;
  var rng = AT.makeRng(setup.seed ? setup.seed + ":run" : "");
  var $ = function (id) {
    return document.getElementById(id);
  };
  var pad = function (n) {
    return String(n).padStart(2, "0");
  };
  var randInt = function (min, max) {
    return min + Math.floor(rng() * (max - min + 1));
  };
  // A whole number from a [min, max] pair in balance.js, e.g. [60, 100].
  var rollPair = function (pair) {
    return randInt(pair[0], pair[1]);
  };
  // #endregion [S1] Game Screen: Start-up
  // #region [S2] Static Game Data
  /*
=========================================================
---------- Static game data (the numbers are in js/balance.js) ----------
========================================================
*/
  // Define constants for resources.
  var RESOURCES = [
    { id: "food", label: "Food" },
    { id: "water", label: "Water" },
    { id: "materials", label: "Materials" },
    { id: "medicine", label: "Medicine" },
    { id: "ammo", label: "Ammo" },
  ];
  // Every balance number lives in js/balance.js (AT.BALANCE). The names below
  // point into it instead of copying it, so a change made there (or live in
  // the ?debug panel) is always the one the game uses.
  var B = AT.BALANCE;
  var SK = B.skills; // what each skill does (balance.js [B5])
  var TR = B.traits; // what each trait does (balance.js [B6])
  // Starting supplies and how hard each difficulty is (balance.js [B1], [B2]).
  var START_RESOURCES = B.start.resources;
  var DIFFICULTY = B.difficulty;
  var D = DIFFICULTY[setup.difficulty] || DIFFICULTY.normal;
  // What each resource is worth when trading (balance.js [B9]).
  var TRADE_VALUE = B.trade.value;

  // Makes some fields of a game object read from a table in balance.js, so
  // FACILITIES, LOCATIONS and TRADERS below only hold names, pictures and
  // rules, while their numbers stay in balance.js. `where` names the table
  // in the console message if balance.js is missing it.
  function fromBalance(obj, table, fields, where) {
    if (!table) {
      console.error("js/balance.js has no numbers for " + where + ".");
      table = {};
    }
    fields.forEach(function (f) {
      Object.defineProperty(obj, f, {
        get: function () {
          return table[f];
        },
        enumerable: true,
      });
    });
  }

  // Wandering traders. One visits at a time and the next one is never the same person.
  // What they bring and how long they stay are in balance.js [B9] (trade.traders).
  // wants:  what they pay extra for (trade.wantBonus x value). They never sell what they want.
  var TRADERS = [
    {
      id: "marguerite",
      name: "Old Marguerite",
      title: "General goods",
      wants: ["ammo"],
      greet: "helloWoman", // said when you first visit the Trade tab each day
    },
    {
      id: "rook",
      name: "Rook",
      title: "Gun runner",
      wants: ["food", "water"],
    },
    {
      id: "ines",
      name: "Doc Ines",
      title: "Field medic",
      wants: ["materials"],
      greet: "helloWoman",
    },
    {
      id: "abe",
      name: "Abe Tanner",
      title: "Farmer",
      wants: ["ammo", "medicine"],
    },
  ];
  TRADERS.forEach(function (t) {
    fromBalance(
      t,
      B.trade.traders[t.id],
      ["stock", "stays"],
      "the trader " + t.id,
    );
  });
  // Defines tasks that survivors can be assigned to each day
  var TASKS = ["Rest", "Scavenge", "Build", "Guard", "Cook", "Heal", "Talk"];

  // #region [S3] Facilities
  /*
---------- Facilities [TUNE THESE] ----------
Every facility starts unbuilt. Instead of fixed tiers, each one has a handful
of small upgrades. An upgrade can need others first, some come in either/or
pairs (build one and the other is gone for the run), and some take up room
in the shelter (SPACES), so the roof, yard and basement can't hold everything.

Each upgrade has:
  id        a short unique name, used by `needs` and `excludes`
  name      shown on the card
  needs     upgrades that must be built first (all of them)
  needsAny  upgrades where any one built is enough
  excludes  either/or: once one is built or started, the other can't be
  space     "roof", "yard" or "basement": takes one slot there
  rain      true: makes less in a dry spell (see the city events in story.js)

Its numbers are in balance.js [B7] under the same id: cost (materials),
days (of work), gives (what it adds to the shelter) and effect (the line on
the card, filled in from gives).

"none" says what the base does without the facility. {base.rest} and the
like are filled in from the base values in balance.js.
*/
  // What the shelter has with nothing built. Upgrades add to these. The names
  // (sleeps, rest, defense...) are explained in balance.js [B7].
  var BASE = B.facilities.base;

  // Room in the shelter. Upgrades with a `space` take one slot there. How many
  // slots each has is in balance.js [B7] (facilities.spaces).
  var SPACES = {
    roof: { label: "Roof" },
    yard: { label: "Yard" },
    basement: { label: "Basement" },
  };
  Object.keys(SPACES).forEach(function (k) {
    Object.defineProperty(SPACES[k], "slots", {
      get: function () {
        return B.facilities.spaces[k];
      },
      enumerable: true,
    });
  });

  var FACILITIES = [
    {
      id: "beds",
      sound: "cardboardBox", // plays over the hammering when work starts
      img: "bedroom",
      name: "Beds",
      desc: "Better sleep, room for newcomers, and somewhere to unwind",
      none: "Bedrolls on the floor. Rest recovers {base.rest} fatigue. Sleeps {base.sleeps}.",
      upgrades: [
        {
          id: "cots",
          name: "Salvaged Cots",
        },
        {
          id: "bunks",
          name: "Bunk Room",
          needs: ["cots"],
        },
        {
          id: "quiet",
          name: "Quiet Room",
          needs: ["cots"],
          excludes: ["common"],
          space: "basement",
        },
        {
          id: "common",
          name: "Common Room",
          needs: ["cots"],
          excludes: ["quiet"],
        },
        {
          id: "barracks",
          name: "Barracks",
          needs: ["bunks"],
        },
      ],
    },
    {
      id: "kitchen",
      sound: "shovel", // plays over the hammering when work starts
      img: "kitchen",
      name: "Kitchen and garden",
      desc: "Grows, cooks and keeps food",
      none: "No kitchen. The shelter makes no food.",
      upgrades: [
        {
          id: "campKitchen",
          name: "Camp Kitchen",
        },
        {
          id: "vegBeds",
          name: "Vegetable Beds",
          needs: ["campKitchen"],
          space: "yard",
        },
        {
          id: "greenhouse",
          name: "Rooftop Greenhouse",
          needs: ["campKitchen"],
          space: "roof",
        },
        {
          id: "smokehouse",
          name: "Smokehouse",
          needs: ["campKitchen"],
          excludes: ["rootCellar"],
          space: "yard",
        },
        {
          id: "rootCellar",
          name: "Root Cellar",
          needs: ["campKitchen"],
          excludes: ["smokehouse"],
          space: "basement",
        },
        {
          id: "coop",
          name: "Chicken Coop",
          needsAny: ["vegBeds", "greenhouse"],
          space: "yard",
        },
      ],
    },
    {
      id: "water",
      sound: "rustyMetal", // plays over the hammering when work starts
      img: "watercollector",
      name: "Water supply",
      desc: "Collects, draws and stores water",
      none: "No water supply. The shelter gathers no water.",
      upgrades: [
        {
          id: "barrels",
          name: "Rain Barrels",
          rain: true,
        },
        {
          id: "catchment",
          name: "Rooftop Catchment",
          needs: ["barrels"],
          rain: true,
          space: "roof",
        },
        {
          id: "well",
          name: "Hand-dug Well",
          needs: ["barrels"],
          space: "yard",
        },
        {
          id: "filter",
          name: "Charcoal Filter",
          needs: ["barrels"],
        },
        {
          id: "cistern",
          name: "Cistern",
          needsAny: ["catchment", "well"],
          space: "basement",
        },
      ],
    },
    {
      id: "workshop",
      sound: "woodCutting", // plays over the hammering when work starts
      img: "workshop",
      name: "Workshop",
      desc: "Makes building cheaper, and makes tools for the road",
      none: "No workshop. Builds cost full price.",
      upgrades: [
        {
          id: "toolBench",
          name: "Tool Bench",
        },
        {
          id: "repairShop",
          name: "Repair Shop",
          needs: ["toolBench"],
        },
        {
          id: "bikeRack",
          name: "Bike Rack",
          needs: ["toolBench"],
          space: "yard",
        },
        {
          id: "fabShop",
          name: "Fabrication Shop",
          needs: ["repairShop"],
          excludes: ["armory"],
          space: "basement",
        },
        {
          id: "armory",
          name: "Reloading Bench",
          needs: ["repairShop"],
          excludes: ["fabShop", "weaponRack"],
          space: "basement",
        },
        {
          // Guns or blades: either/or with the Reloading Bench.
          id: "weaponRack",
          name: "Weapon Rack",
          needs: ["repairShop"],
        },
      ],
    },
    {
      id: "infirmary",
      sound: "cabinet", // plays over the hammering when work starts
      img: "infirmary",
      name: "Infirmary",
      desc: "Heals survivors who rest, or grows its own medicine",
      none: "No infirmary. Resting survivors heal {base.restHeal} health at dusk.",
      upgrades: [
        {
          id: "firstAid",
          name: "First Aid Station",
        },
        {
          id: "sickBay",
          name: "Sick Bay",
          needs: ["firstAid"],
          excludes: ["herbGarden"],
        },
        {
          id: "herbGarden",
          name: "Herb Garden",
          needs: ["firstAid"],
          excludes: ["sickBay"],
          space: "yard",
        },
        {
          id: "fieldHospital",
          name: "Field Hospital",
          needs: ["sickBay"],
        },
        {
          id: "apothecary",
          name: "Apothecary",
          needs: ["herbGarden"],
        },
      ],
    },
    {
      id: "walls",
      sound: "woodSplitting", // plays over the hammering when work starts
      img: "watchtower",
      name: "Walls and watch",
      desc: "Raises night defense, or makes your guards count for more",
      none: "No walls. Only guards and ammo hold the horde back.",
      upgrades: [
        {
          id: "barricades",
          name: "Scrap Barricades",
        },
        {
          id: "palisade",
          name: "Palisade",
          needs: ["barricades"],
        },
        {
          id: "lookout",
          name: "Lookout",
          needs: ["barricades"],
          space: "roof",
        },
        {
          id: "spikePit",
          name: "Spike Pit",
          needs: ["barricades"],
          space: "yard",
        },
        {
          id: "fortified",
          name: "Fortified Wall",
          needs: ["palisade"],
          excludes: ["gunNests"],
        },
        {
          id: "gunNests",
          name: "Gun Nests",
          needs: ["palisade"],
          excludes: ["fortified"],
        },
        {
          id: "silencers",
          name: "Silencers",
          needs: ["lookout"],
        },
      ],
    },
  ];
  // Every upgrade by id, each tagged with its facility. Either/or pairs are
  // made to work both ways, so `excludes` only has to be written on one side.
  // Each upgrade's cost, days and gives come from balance.js [B7], and its
  // effect line is filled in from them there.
  var UPGRADES = {};
  FACILITIES.forEach(function (f) {
    f.upgrades.forEach(function (u) {
      u.facility = f.id;
      UPGRADES[u.id] = u;
      fromBalance(
        u,
        B.facilities.upgrades[u.id],
        ["cost", "days", "gives"],
        "the upgrade " + u.id,
      );
      Object.defineProperty(u, "effect", {
        get: function () {
          return AT.balance.effect(u.id);
        },
        enumerable: true,
      });
    });
  });
  Object.keys(UPGRADES).forEach(function (id) {
    (UPGRADES[id].excludes || []).forEach(function (other) {
      var o = UPGRADES[other];
      o.excludes = o.excludes || [];
      if (o.excludes.indexOf(id) === -1) o.excludes.push(id);
    });
  });
  // #endregion [S3] Facilities

  // #region [S4] Map Locations
  /*
---------- Map Locations [TUNE THESE] ----------
The city is split into four districts. City events (story.js) can close a
district or a single place for a few days, make it more dangerous, or leave
extra supplies there.

Each location has:
  district  one of the DISTRICTS ids
  x, y      % across and down the square map.png (0,0 is the top-left corner).
            Each pin sits on or just under its own building in the picture,
            spread out so no two pins touch on a laptop-sized map (Nov 2026).
  loot      what a haul is made of. A kind listed twice turns up twice as often.
  img       picture name(s) in assets/images/; the first one that exists is shown
  locked    starts locked: cut the fence (Map) or find a keycard (event)

Each location's danger, travel days, size and people chance are in
balance.js [B8] (scavenging.locations) under the same id.
*/
  // x, y place each district's name on the map, over the blank sign that
  // map.png draws for it. color is the district's colour: its name on the
  // map, the dot on each of its places, the key under the map and the
  // eyebrow over a place's details. They're deeper shades of the district's
  // ground colour in map.png (pink Westside, sand Downtown, blue Riverside,
  // green Southside), dark enough for white text.
  var DISTRICTS = {
    downtown: { name: "Downtown", x: 39.7, y: 29.3, color: "#8a5a26" },
    market: { name: "Riverside", x: 67, y: 68.7, color: "#1f6f8b" },
    outskirts: { name: "Westside", x: 10.8, y: 29.4, color: "#a3415e" },
    southside: { name: "Southside", x: 47, y: 68.8, color: "#4d7a2e" },
  };

  var LOCATIONS = [
    // Downtown
    {
      id: "hospital",
      district: "downtown",
      name: "Hospital",
      x: 39.5,
      y: 15.5,
      finds: "Medicine, food",
      loot: ["medicine", "food"],
    },
    {
      id: "police",
      district: "downtown",
      img: "police_station",
      name: "Police station",
      x: 55,
      y: 23.5,
      finds: "Ammo, medicine",
      loot: ["ammo", "medicine"],
    },
    {
      id: "pharmacy",
      district: "downtown",
      img: ["pharmacy", "event_pharmacy"],
      name: "Pharmacy",
      x: 70,
      y: 17.2,
      finds: "Medicine, bottled water",
      loot: ["medicine", "water"],
    },
    {
      id: "church",
      district: "downtown",
      img: ["church", "event_letters"],
      name: "Church",
      x: 35,
      y: 37,
      finds: "Food, medicine. People shelter here.",
      loot: ["food", "food", "medicine"],
    },
    // Riverside
    {
      id: "supermarket",
      district: "market",
      name: "Supermarket",
      x: 74,
      y: 53,
      finds: "Food, water",
      loot: ["food", "water"],
    },
    {
      id: "hardware",
      district: "market",
      img: ["hardware", "workshop"],
      name: "Hardware store",
      x: 86,
      y: 44,
      finds: "Materials, some ammo",
      loot: ["materials", "materials", "ammo"], // + ammo so every pair of supplies has a place (playtest)
    },
    {
      id: "sporting",
      district: "market",
      img: ["sporting_goods", "event_deserter"],
      name: "Sporting goods",
      x: 84,
      y: 62,
      finds: "Ammo, food, water",
      loot: ["ammo", "food", "water"], // + water (camping gear) for the ammo and water pair
    },
    {
      id: "waterworks",
      district: "market",
      img: ["waterworks", "event_water"],
      name: "Waterworks",
      x: 87,
      y: 5,
      finds: "Water, materials",
      loot: ["water", "water", "materials"],
    },
    // Westside
    {
      id: "gas",
      district: "outskirts",
      img: "gas_station",
      name: "Gas station",
      x: 11,
      y: 18,
      finds: "Materials, bottled water",
      loot: ["materials", "water"],
    },
    {
      id: "farm",
      district: "outskirts",
      name: "Farm",
      x: 12,
      y: 41,
      finds: "Food, water",
      loot: ["food", "water"],
    },
    {
      id: "suburb",
      district: "outskirts",
      name: "Suburb",
      x: 11,
      y: 69,
      finds: "Materials, food",
      loot: ["materials", "food"],
    },
    // Southside
    {
      id: "school",
      district: "southside",
      name: "School",
      x: 34,
      y: 78.5,
      finds: "Materials, food, medicine",
      loot: ["materials", "materials", "food", "medicine"], // + the nurse's office, for materials and medicine
    },
    {
      id: "warehouse",
      district: "southside",
      img: ["warehouse", "event_crate"],
      name: "Warehouse",
      x: 78,
      y: 95,
      finds: "Food, water, materials",
      loot: ["food", "water", "materials"],
    },
    {
      id: "military",
      district: "southside",
      img: "military_checkpoint",
      name: "Military checkpoint",
      x: 44.5,
      y: 93,
      finds: "Ammo, medicine",
      loot: ["ammo", "medicine"],
      locked: true, // starts locked: cut the fence (Map) or find a keycard (event)
    },
  ];
  LOCATIONS.forEach(function (l) {
    fromBalance(
      l,
      B.scavenging.locations[l.id],
      ["danger", "travel", "size", "people"],
      "the location " + l.id,
    );
  });
  var SHELTER_POS = { x: 41, y: 46 };
  // #endregion [S4] Map Locations

  // #region [S5] Events
  /* 
---------- Events [WORK IN PROGRESS NEEDS TUNING] ----------
Every event (night and morning) is written in js/story.js, along with the
list of fields an event and its choices can use. This file only keeps the
rules behind them: the REWARDS, how often mornings bring an event, and
pickEvent() / applyChoice() further down.
*/
  var EVENTS = AT.STORY.events;

  // #region [S6] Event Rewards
  // Supplies that event choices bring in when they name one with `reward`
  // (simple amounts can be written straight into story.js with `gain`). Most
  // are plain amounts in balance.js [B11] (events.rewards); the two below
  // work something out as well. Each rolls fresh numbers every time, using
  // the run's seeded rng. Add a name to the list in story.js [S2] when you
  // add one to balance.js.
  var REWARDS = {
    // A forced crate holds the same as a picked lock.
    crate: function () {
      return AT.minigames.autoResult("Lockpick", true, rng).reward;
    },
    // A water supply catches more of the storm.
    rain: function () {
      var got = rollGain(B.events.rewards.rain);
      got.water = (got.water || 0) + Math.round(bonus("water"));
      return got;
    },
  };
  // Rolls a reward by name: one of the REWARDS above, or the amounts in balance.js.
  function rollReward(name) {
    if (REWARDS[name]) return REWARDS[name]();
    if (!B.events.rewards[name])
      console.error("No reward called " + name + " in balance.js.");
    return rollGain(B.events.rewards[name]);
  }
  // Rolls a `gain` from story.js: a number is that many, and a pair of
  // numbers [min, max] rolls between them, e.g. { food: [2, 4] }.
  function rollGain(gain) {
    var out = {};
    Object.keys(gain || {}).forEach(function (k) {
      var v = gain[k];
      out[k] = Array.isArray(v) ? randInt(v[0], v[1]) : v;
    });
    return out;
  }
  // #endregion [S6] Event Rewards

  // #region [S7] Morning Chance, Fence, Trips & City Events
  // The chance of a morning event, the fence cut, long trips and how often
  // city events happen are all in balance.js ([B8] and [B11]).
  // Cutting the Military checkpoint fence is cheaper with one of these at the shelter.
  var FENCE_SKILLS = ["Builder", "Mechanic"];
  // City events (written in story.js [S4b]). How often they start is in
  // balance.js [B11] (events.city).
  var CITY_EVENTS = AT.STORY.cityEvents;
  var CITY = B.events.city;
  // #endregion [S7] Morning Chance, Fence, Trips & City Events
  // #endregion [S5] Events

  // #region [S8] Mini-game Descriptions
  /* 
---------- Minigame descriptions ----------
*/
  // What the player reads before pressing Start. The text lives in
  // js/minigames.js (AT.minigames.descriptions) so the Practice page
  // (minigames.html) shows the same words. minigameStakes (below) adds a
  // line saying what winning and losing mean.
  var MINIGAMES = AT.minigames.descriptions;
  // The win/lose line under each description. Numbers come from balance.js.
  function minigameStakes(name) {
    var hurtBy = B.events.minigameLossDamage;
    if (name === "Tally")
      return (
        "Clean mark: everyone +" +
        TALLY.clean +
        " morale (+" +
        TALLY.fifth +
        " on every fifth). Crooked mark: " +
        TALLY.crooked +
        " morale."
      );
    var win = {
      Defense: "the wall holds and the event's reward is yours",
      Lockpick: "the crate opens (two kinds of supplies)",
      Search: "you found enough, and you keep every find either way",
      Sneak: "you get across and the event's reward is yours",
      Hotwire: "it starts and the event's reward is yours",
      Radio: "you get the whole message and the event's reward is yours",
      Run: "you make it home in one piece",
      Watch: "you spot enough of them. Each one you miss joins tonight's horde",
      Fish: "you land enough fish, and you keep every fish either way",
    }[name];
    // Run after a lost Search: getting caught also drops some of the haul.
    if (name === "Run" && state.chase && Object.keys(state.chase.drop).length)
      return (
        "Win: " +
        win +
        ". Lose: one survivor loses " +
        hurtBy +
        " health and you drop " +
        AT.minigames.describe(state.chase.drop) +
        "."
      );
    return "Win: " + win + ". Lose: one survivor loses " + hurtBy + " health.";
  }
  // What carving the dawn tally does to everyone's morale (balance.js [B11]).
  var TALLY = B.tally;
  // Morale: the bands (Inspired, Steady, Shaken, Breaking), daily wear, Talk,
  // mood drift, reputation and grief (balance.js [B3b]).
  var MOR = B.morale;
  // What each band is called on a survivor's card, and its tooltip there.
  var BANDS = {
    inspired: {
      label: "Inspired",
      tip: "In high spirits: finds more, guards better and tires less.",
    },
    steady: { label: "Steady", tip: "" },
    shaken: {
      label: "Shaken",
      tip: "Low morale: finds less and guards worse.",
    },
    breaking: {
      label: "Breaking",
      tip: "At breaking point: won't scavenge or guard, and may walk out. Lift their morale fast.",
    },
  };
  // #endregion [S8] Mini-game Descriptions

  // #region [S9] Sounds
  /* 
---------- Sounds ----------
Sound names are listed in common.js (SOUNDS). A list of names plays them
stacked on top of each other; [name, ms] starts that one a little later.
*/
  // Plays when the player picks a task for a survivor.
  var TASK_SOUNDS = {
    Rest: "lightSwitch",
    Scavenge: "footsteps",
    Build: "buildingHammering",
    Guard: "guardReady",
    Cook: "stove",
    Heal: "openJar",
    Talk: "fireCrackle",
  };
  // Footsteps when sending someone out, by the location's danger (1 to 3).
  var SCAVENGE_STEPS = ["", "footsteps", "carefulWalking", "glassSteps"];
  // Looping ambience for each phase, plus one-off extras layered over it now and
  // then. every: [min, max] seconds between extras.
  var PHASE_SOUNDS = {
    dawn: { ambience: "ambMorning" },
    day: {
      ambience: "ambDay",
      extras: { sounds: ["ambDayExtra"], every: [45, 120] },
    },
    dusk: { ambience: "ambEvening" },
    night: {
      ambience: "ambNight",
      extras: { sounds: ["zombieGroan"], every: [12, 35] },
    },
  };
  // What an auto-resolved mini-game sounds like, won or lost.
  var AUTO_SOUNDS = {
    Defense: {
      won: ["gunshot", ["gunshot", 300], ["zombieDying", 650]],
      lost: ["zombieAttack", ["woodSplitting", 400], ["zombieScream", 800]],
    },
    Lockpick: {
      won: ["lockClick", ["rustyHinges", 400]],
      lost: ["rustyMetal", ["glassBreak", 300], ["zombieSpotted", 700]],
    },
    Search: {
      won: ["rummage", ["canJiggle", 600]],
      lost: ["rummage", ["zombieSpotted", 600]],
    },
    Tally: {
      won: ["tally"],
      lost: ["tally", ["rustyMetal", 250]],
    },
    Sneak: {
      won: ["carefulWalking", ["doorClose", 900]],
      lost: ["carefulWalking", ["zombieSpotted", 600], ["zombieShout", 1000]],
    },
    Hotwire: {
      won: ["lightSwitch", ["generator", 400]],
      lost: ["match", ["generatorOff", 500]],
    },
    Radio: {
      won: ["radioStatic", ["helloWoman", 900]],
      lost: ["radioStatic", ["lightSwitch", 900]],
    },
    Run: {
      won: ["footsteps", ["doorClose", 900]],
      lost: ["footsteps", ["zombieAttack", 600], ["zombieScream", 900]],
    },
    Watch: {
      won: ["guardReady"],
      lost: ["zombieGroan", ["hordeClose", 500]],
    },
    Fish: {
      won: ["swing", ["pourWater", 900]],
      lost: ["swing", ["pourWater", 900]],
    },
  };
  // #endregion [S9] Sounds

  // #region [S10] Log Labels & Filters
  /* 
---------- Logs will record all that happens ----------
*/
  var LOG_LABELS = {
    event: "Event",
    exploring: "Exploring",
    night: "Night raid",
    trade: "Trade",
    base: "Base",
    city: "City",
  };
  var LOG_FILTERS = [
    { id: "all", label: "All" },
    { id: "event", label: "Events" },
    { id: "exploring", label: "Exploring" },
    { id: "night", label: "Night raids" },
    { id: "trade", label: "Trade" },
    { id: "base", label: "Base" },
    { id: "city", label: "City" },
  ];
  // #endregion [S10] Log Labels & Filters
  // #endregion [S2] Static Game Data

  // #region [S11] Run State
  /*
=========================================================
---------- Run State ----------
========================================================
*/
  var state = {
    shelter: setup.shelter,
    difficulty: setup.difficulty,
    length: setup.length,
    day: 1,
    phase: "day",
    // One entry per day carved on the wall: true = clean, false = crooked.
    // Day 1's mark is made on arrival; each dawn's Tally mini-game adds the next.
    tallies: [true],
    resources: Object.assign(
      {},
      START_RESOURCES[setup.difficulty] || START_RESOURCES.normal,
    ),
    // Every facility starts unbuilt (level 0) on every difficulty.
    // Every facility starts unbuilt on every difficulty.
    //   built:    upgrade ids, in the order they were finished
    //   damaged:  built upgrades a breach knocked out (they give nothing until repaired)
    //   building: the job in progress, { id, left, total, repair } or null
    facilities: FACILITIES.map(function (f) {
      return Object.assign({}, f, { built: [], damaged: [], building: null });
    }),
    // Fractions of food, water and medicine made so far (see endDay).
    bank: { food: 0, water: 0, medicine: 0 },
    // City events going on right now: { id, left } (see cityDawn and story.js).
    city: [],
    survivors: setup.survivors.map(function (s, i) {
      return {
        id: "s" + i,
        name: s.name,
        skill: s.skill,
        trait: s.trait,
        avatar: s.avatar || 1,
        voice: s.voice, // picked on the New Game page (see voice())
        gender: s.gender || s.voice,
        health: rollPair(B.start.health),
        hunger: rollPair(B.start.hunger),
        fatigue: rollPair(B.start.fatigue),
        morale: rollPair(B.start.morale),
        status: "Healthy",
        alive: true,
        lostOn: null,
        // Every survivor's task is picked each day (see clearTasks): null
        // means nothing picked yet. Repeat keeps yesterday's task (and
        // destination) for the next day.
        task: null,
        target: null,
        repeat: false,
        lastTask: null, // yesterday's task, shown as a hint on the card
        partner: null, // who they spend the day with on Talk (a survivor id)
        // Medicine (balance.js [B4b]): conditions by id, and their Heal picks.
        cond: {},
        patient: null, // who they treat first on Heal (a survivor id)
        healWith: "auto", // "auto", "wound" or "medicine"
        quarantined: false, // kept in the Sick Bay by an Infected card
        fireOrder: "conserve", // on Guard: "hold", "conserve" or "open" (balance.js [B10b])
        away: 0, // days left on a long trip (see endDay); 0 = at the shelter
        joinedOn: null, // day they joined; null for the group you started with
      };
    }),
    // Morale (balance.js [B3b]):
    reputation: 0, // kind event choices minus harsh ones (see applyTone)
    bonds: {}, // days two survivors spent together, by "s0|s1" (see addBond)
    graves: [], // names of the dead still to bury (a morning event, see dawn)
    infectedNews: [], // ids of survivors whose infection just showed (the Infected card, see dawn)
    cardPatient: null, // who the Infected card on screen is about
    deserted: 0, // survivors who walked out at breaking point (for the debug log)
    noise: 0, // gunfire still drawing the dead: added to the horde (balance.js [B10b])
    jobSeq: 0, // counts build jobs as they start, so builders work the oldest first
    explored: [],
    unlocked: [], // ids of map locations that started locked and have been opened
    recruited: 0, // survivors who joined during the run (shown on the end screen)
    bedrolls: 0, // extra beds from newcomers who brought their own (see bedCount)
    naming: [], // ids of newcomers the player hasn't named yet (see nameNewcomers)
    grudges: [], // survivors kicked out today, who come back tonight (see retaliate)
    rescues: { count: 0, lastDay: -99 }, // rescue events so far (see rescueTrouble)
    lastOffer: "", // the mini-game the last event offered (see pickEvent)
    flags: {}, // story flags set by event and checkpoint choices (see js/story.js), e.g. { signal: true }
    lastEvent: null, // title of the last event, so the same one doesn't come twice in a row
    seenEvents: [], // titles of every event shown this run (for events marked `once`)
    eventBag: { night: [], morning: [] }, // events played since the bag was last emptied (see pickEvent)
    eventTime: "night", // "night" or "morning": what happens after the current event
    currentChoice: null, // the choice picked for the current event (for mini-game wins)
    selectedLocation: "hospital",
    trade: { give: {}, get: {} },
    // The first trader is already here on day 1. See makeTrader() and traderDawn().
    trader: makeTrader(TRADERS[0], B.start.firstTraderStays),
    log: [],
    logFilter: "all",
    eventsFaced: 0,
    suppliesGathered: 0,
    currentEvent: null,
    logSeen: 0, // how many log entries the player has seen on the Log tab (for its badge)
    logOpen: {}, // which days the player has opened or closed in the Log
    hordeRoll: randInt(-B.horde.roll, B.horde.roll), // tonight's horde is threatTonight() + this; rolled each dawn
    traderBag: [TRADERS[0].id], // traders who've visited since the bag was last emptied
    traderNew: false, // a trader arrived this dawn and hasn't been announced yet
    dayStartRes: null, // supplies when the day began (for the +/− on the resource tiles)
    dayDelta: {}, // what changed since the morning before
  };
  state.dayStartRes = Object.assign({}, state.resources);
  var leaving = false; // true once the run is over, so leaving the page doesn't ask "are you sure?"
  // What happened since the last report pop-up, gathered for the next one.
  // See [S42a] Report Data. A new one starts at dusk and with each event.
  var report = newReport();
  // #endregion [S11] Run State

  // #region [S12] Helpers
  /*
=========================================================
---------- Helpers: survivors ----------
=========================================================
*/
  // Everyone still in the group, including anyone away on a long trip.
  function alive() {
    return state.survivors.filter(function (s) {
      return s.alive;
    });
  }
  // Everyone in the group who is at the shelter today. Survivors away on a
  // 2-day trip can't guard, build, cook, heal or be healed, don't eat from the
  // stores, and are safe from whatever happens at the shelter.
  function home() {
    return alive().filter(function (s) {
      return !s.away;
    });
  }
  // True while a map location is still closed to scavengers.
  function isLocked(loc) {
    return Boolean(loc.locked) && state.unlocked.indexOf(loc.id) === -1;
  }
  // Opens a locked map location and logs it.
  function unlock(id, cat) {
    var loc = findLoc(id);
    if (!loc || !isLocked(loc)) return;
    state.unlocked.push(id);
    addLog(
      cat || "exploring",
      "The " + loc.name + " is open. Scavengers can go there now.",
      "good",
    );
  }
  // Free beds: beds the facility provides minus everyone in the group.
  function freeBeds() {
    return bedCount() - alive().length;
  }
  // Picks one survivor at the shelter to take a hit, sparing Cowards when
  // anyone else is there. Returns undefined if no one is home.
  function pickVictim() {
    var pool = home().filter(function (s) {
      return s.trait !== "Coward";
    });
    if (!pool.length) pool = home();
    return pool[Math.floor(rng() * pool.length)];
  }

  // #region [S13] Recruiting
  /*
---------- Recruiting ----------
New survivors join from scavenging trips (each location's `people` chance) and
from some events (`recruit` on a choice). They need a free bed: without one
they can't stay. Names, skills, traits and portraits come from common.js.
*/
  // Makes a new survivor with a name nobody in this run has had, and the
  // portrait used by the fewest people in the group.
  function newSurvivor() {
    var taken = state.survivors.map(function (s) {
      return s.name;
    });
    var names = AT.NAMES.filter(function (n) {
      return taken.indexOf(n) === -1;
    });
    if (!names.length) names = AT.NAMES;
    var skills = Object.keys(AT.SKILLS);
    var traits = Object.keys(AT.TRAITS);
    var avatar = AT.AVATARS.slice().sort(function (a, b) {
      return countAvatar(a) - countAvatar(b);
    })[0];
    return {
      id: "s" + state.survivors.length,
      name: names[Math.floor(rng() * names.length)],
      skill: skills[Math.floor(rng() * skills.length)],
      trait: traits[Math.floor(rng() * traits.length)],
      avatar: avatar,
      // Newcomers arrive worn down, so they usually rest on their first day.
      health: rollPair(B.survivors.newcomer.health),
      hunger: rollPair(B.survivors.newcomer.hunger),
      fatigue: rollPair(B.survivors.newcomer.fatigue),
      // A group known for helping people gets newcomers who arrive hopeful.
      morale: Math.min(
        100,
        rollPair(B.survivors.newcomer.morale) +
          (reputation() === "good" ? MOR.reputation.newcomerMorale : 0),
      ),
      status: "Healthy",
      alive: true,
      lostOn: null,
      task: null, // picked tomorrow, like everyone else's
      target: null,
      repeat: false,
      lastTask: null,
      partner: null,
      cond: {},
      patient: null,
      healWith: "auto",
      quarantined: false,
      fireOrder: "conserve",
      away: 0,
      joinedOn: state.day,
    };
  }
  // How many people in the group use a portrait.
  function countAvatar(n) {
    return alive().filter(function (s) {
      return s.avatar === n;
    }).length;
  }

  // ---------- Naming newcomers ----------
  // Before the report that says someone joined, the player names them and
  // picks their portrait and gender (the voice of their grunts and cries).
  // Their skill and trait stay as rolled. game.html has the pop-up
  // (#recruit-dialog); new-game.js has the same editor for the starting group.
  var naming = null; // the newcomer being named: { s, done }
  // True if a newcomer who is still with the group hasn't been named yet.
  function newcomersToName() {
    state.naming = state.naming.filter(function (id) {
      var s = findSurvivor(id);
      return s && s.alive;
    });
    return state.naming.length > 0;
  }
  // Names every waiting newcomer, one pop-up each, then calls done.
  function nameNewcomers(done) {
    if (!newcomersToName()) {
      done();
      return;
    }
    var s = findSurvivor(state.naming[0]);
    naming = { s: s, done: done, rolled: s.name };
    renderRecruit();
    $("recruit-dialog").showModal();
    // On a phone, focusing the name box would throw the keyboard up over the
    // pop-up, so Welcome gets the focus there instead.
    if (window.matchMedia && matchMedia("(pointer: coarse)").matches) {
      $("recruit-done").focus();
    } else {
      $("recruit-name").focus();
      $("recruit-name").select();
    }
  }
  // Fills the pop-up for the newcomer being named.
  function renderRecruit() {
    var s = naming.s;
    $("recruit-title").textContent = "Someone new: who are they?";
    $("recruit-where").textContent = s.joinedFrom
      ? "They joined the group " + s.joinedFrom + "."
      : "They joined the group.";
    $("recruit-face").src = "assets/images/people/survivor-" + s.avatar + ".png";
    $("recruit-name").value = s.name;
    $("recruit-name").placeholder = naming.rolled;
    $("recruit-gender").value = s.gender || voice(s);
    $("recruit-error").textContent = "";
    $("recruit-portraits").innerHTML = AT.AVATARS.map(function (a) {
      // A face someone else in the group has is shown faded, but can still be picked.
      var taken = alive().some(function (o) {
        return o !== s && o.avatar === a;
      });
      return (
        '<label class="pic-option' +
        (taken ? " taken-soft" : "") +
        '"><input class="visually-hidden" type="radio" name="recruit-avatar" value="' +
        a +
        '"' +
        (s.avatar === a ? " checked" : "") +
        '><img src="assets/images/people/survivor-' +
        a +
        '.png" alt="Portrait ' +
        a +
        (taken ? ", someone in the group has it" : "") +
        '"></label>'
      );
    }).join("");
    $("recruit-perks").innerHTML =
      "<li><strong>Skill: " +
      esc(s.skill) +
      "</strong> " +
      esc(AT.SKILLS[s.skill] || "") +
      "</li><li><strong>Trait: " +
      esc(s.trait) +
      "</strong> " +
      esc(AT.TRAITS[s.trait] || "") +
      "</li>";
  }
  // Picking a face shows it at the top straight away.
  $("recruit-portraits").addEventListener("change", function (e) {
    if (!naming || e.target.name !== "recruit-avatar") return;
    $("recruit-face").src =
      "assets/images/people/survivor-" + e.target.value + ".png";
  });
  // Names keep to letters, numbers, spaces and a little punctuation (as on the New Game page).
  function cleanName(text) {
    return String(text || "")
      .replace(/[^\p{L}\p{N} '.-]/gu, "")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 20);
  }
  // "Welcome them": checks the name is free, saves the choices, then names
  // the next newcomer (or carries on to the report).
  $("recruit-form").addEventListener("submit", function (e) {
    e.preventDefault();
    if (!naming) return;
    var s = naming.s;
    var name = cleanName($("recruit-name").value) || naming.rolled;
    var clash = state.survivors.some(function (o) {
      return o !== s && o.name.toLowerCase() === name.toLowerCase();
    });
    if (clash) {
      $("recruit-error").textContent =
        "Someone in this run is already called " +
        name +
        ". Give them a different name.";
      $("recruit-name").focus();
      return;
    }
    var picked = $("recruit-portraits").querySelector("input:checked");
    if (picked) s.avatar = Number(picked.value);
    s.gender = $("recruit-gender").value === "Female" ? "Female" : "Male";
    s.voice = s.gender;
    renameSurvivor(s, name);
    state.naming = state.naming.filter(function (id) {
      return id !== s.id;
    });
    var done = naming.done;
    naming = null;
    $("recruit-dialog").close();
    renderAll();
    nameNewcomers(done);
  });
  // Esc doesn't skip naming: Welcome keeps the rolled name if the box is empty.
  $("recruit-dialog").addEventListener("cancel", function (e) {
    e.preventDefault();
  });
  // Changes a survivor's name everywhere it has been written this run: their
  // log lines and the report being built. Names are whole words in the log.
  function renameSurvivor(s, name) {
    var old = s.name;
    if (old === name) return;
    var re = new RegExp(
      "\\b" + old.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\\b",
      "g",
    );
    state.log.slice(s.joinedAt || 0).forEach(function (entry) {
      entry.text = entry.text.replace(re, name);
    });
    ["died", "left", "hurt", "joined", "built"].forEach(function (k) {
      report[k] = report[k].map(function (n) {
        return n === old ? name : n;
      });
    });
    if (report.raid && report.raid.hurt)
      report.raid.hurt = report.raid.hurt.map(function (n) {
        return n === old ? name : n;
      });
    s.name = name;
  }

  // Adds a newcomer if there's a free bed. `cat` is the log category and
  // `where` finishes the sentence about where they came from. Returns the new
  // survivor, or null if there was no bed for them.
  function recruit(cat, where) {
    if (freeBeds() <= 0) {
      addLog(
        cat,
        "A survivor " +
          where +
          " wanted to join, but there was no free bed. Build more beds to take people in.",
        "bad",
      );
      return null;
    }
    var s = newSurvivor();
    if (s.health < B.survivors.injuredBelow) s.status = "Injured";
    // A rolled name and look for now: the player names them, and picks their
    // portrait and gender, before the next report (see nameNewcomers).
    s.voice = voice(s);
    s.gender = s.voice;
    s.joinedAt = state.log.length; // their log lines start here (for a rename)
    state.survivors.push(s);
    state.naming.push(s.id);
    state.recruited += 1;
    note(s, "Joined the group", "good");
    report.joined.push(s.name);
    s.joinedFrom = where;
    addLog(
      cat,
      s.name +
        " (" +
        s.skill +
        ", " +
        s.trait.toLowerCase() +
        ") joined the group " +
        where +
        ".",
      "good",
      true,
    );
    // A new face lifts everyone a little.
    alive().forEach(function (o) {
      if (o !== s) changeMorale(o, B.survivors.joinMorale);
    });
    cue("knockSoft", 3400); // a knock at the door with the next report
    return s;
  }

  // Adds a set of supplies (e.g. { food: 2 }) to the stores and logs it.
  // Only events and mini-games use this, so the report shows it with the event.
  function gainSupplies(cat, gained) {
    var total = 0;
    Object.keys(gained || {}).forEach(function (k) {
      if (gained[k] > 0) {
        changeSupply(k, gained[k]);
        total += gained[k];
      }
    });
    if (!total) return;
    state.suppliesGathered += total;
    report.effects = report.effects.concat(supplyPills(gained, "good"));
    addLog(
      cat,
      "Brought back " + AT.minigames.describe(gained) + ".",
      "good",
      true,
    );
  }
  // #endregion [S13] Recruiting
  // #region [S14] Facility Checks
  // ---------- Facilities and their upgrades ----------
  function facility(id) {
    return state.facilities.find(function (f) {
      return f.id === id;
    });
  }
  // Looks up an upgrade by id (see FACILITIES). Each one knows its facility.
  function upgrade(id) {
    return UPGRADES[id];
  }
  // Built upgrades count toward `needs` even while damaged; damaged ones give nothing.
  function isBuilt(id) {
    var u = UPGRADES[id];
    return Boolean(u) && facility(u.facility).built.indexOf(id) !== -1;
  }
  function isDamaged(id) {
    var u = UPGRADES[id];
    return Boolean(u) && facility(u.facility).damaged.indexOf(id) !== -1;
  }
  // True while an upgrade is being built (or repaired).
  function isBuilding(id) {
    var u = UPGRADES[id];
    var job = u && facility(u.facility).building;
    return Boolean(job) && job.id === id;
  }
  // How many upgrades a facility has built (0 = not built yet).
  function builtCount(f) {
    return f.built.length;
  }
  // Every built upgrade that isn't damaged.
  function workingUpgrades() {
    var list = [];
    state.facilities.forEach(function (f) {
      f.built.forEach(function (id) {
        if (f.damaged.indexOf(id) === -1) list.push(UPGRADES[id]);
      });
    });
    return list;
  }
  // What the shelter has for one of the BASE names: the base value plus what
  // every working upgrade gives. Rain-fed upgrades give less in a dry spell.
  function bonus(key) {
    var dry = cityHas("drought");
    return workingUpgrades().reduce(function (sum, u) {
      var g = (u.gives && u.gives[key]) || 0;
      return sum + (u.rain && dry ? g * B.facilities.drySpellShare : g);
    }, BASE[key] || 0);
  }
  // Upgrades built, being built, or being repaired in one of the SPACES.
  function spaceUsers(space) {
    return Object.keys(UPGRADES)
      .map(function (id) {
        return UPGRADES[id];
      })
      .filter(function (u) {
        return u.space === space && (isBuilt(u.id) || isBuilding(u.id));
      });
  }
  // Where an upgrade stands, and why it can't be built if it can't:
  // { status, reason }. status is "built", "damaged", "building", "open",
  // "busy" (another upgrade here is in progress), "locked" (needs something
  // first), "excluded" (its either/or partner was chosen) or "full" (no room).
  function upgradeState(u) {
    var f = facility(u.facility);
    if (isBuilding(u.id))
      return {
        status: "building",
        reason: f.building.repair ? "Being repaired" : "In progress",
      };
    if (isBuilt(u.id))
      return isDamaged(u.id)
        ? {
            status: "damaged",
            reason: "Damaged in a breach. Repair it to use it again.",
          }
        : { status: "built", reason: "" };
    var rival = (u.excludes || []).filter(function (id) {
      return isBuilt(id) || isBuilding(id);
    })[0];
    if (rival)
      return {
        status: "excluded",
        reason: "Can't have both. You chose the " + UPGRADES[rival].name + ".",
      };
    var missing = (u.needs || []).filter(function (id) {
      return !isBuilt(id);
    });
    if (missing.length)
      return {
        status: "locked",
        reason:
          "Needs the " +
          nameList(
            missing.map(function (id) {
              return UPGRADES[id].name;
            }),
            "and",
          ) +
          ".",
      };
    if (
      u.needsAny &&
      !u.needsAny.some(function (id) {
        return isBuilt(id);
      })
    )
      return {
        status: "locked",
        reason:
          "Needs the " +
          nameList(
            u.needsAny.map(function (id) {
              return UPGRADES[id].name;
            }),
            "or",
          ) +
          ".",
      };
    if (u.space) {
      var users = spaceUsers(u.space);
      if (users.length >= SPACES[u.space].slots)
        return {
          status: "full",
          reason:
            "The " +
            SPACES[u.space].label.toLowerCase() +
            " is full (" +
            users
              .map(function (x) {
                return x.name;
              })
              .join(", ") +
            ").",
        };
    }
    if (f.building)
      return {
        status: "busy",
        reason: "Finish the " + UPGRADES[f.building.id].name + " first.",
      };
    return { status: "open", reason: "" };
  }
  // #endregion [S14] Facility Checks
  // #region [S15] Bed Count
  // ---------- Checks the number of available beds ----------
  function bedCount() {
    // Newcomers who brought a bedroll (`bedroll` in story.js) add one each.
    return bonus("sleeps") + state.bedrolls;
  }
  // #endregion [S15] Bed Count
  // #region [S16] Guard Count
  // ---------- Checks the number of available guards ----------
  function guards() {
    return home().filter(function (s) {
      return s.task === "Guard";
    }).length;
  }
  // Guards who will actually fight tonight (not too tired, not hiding).
  function shooters() {
    return home().filter(function (s) {
      return guardPower(s) > 0;
    }).length;
  }
  // #endregion [S16] Guard Count
  // #region [S17] Night Defense
  // ---------- Checks the night defense value ----------
  // How much night defense one survivor adds. Skills/traits are defined in common.js.
  // Morale changes it (balance.js [B3b]): an Inspired guard adds more, a
  // Shaken one less, and someone at breaking point won't stand watch at all.
  function guardPower(s) {
    if (
      s.task !== "Guard" ||
      s.trait === "Coward" ||
      s.fatigue >= B.survivors.tired ||
      breaking(s)
    )
      return 0;
    var power = s.skill === "Fighter" ? SK.Fighter.guard : B.tasks.guardPower;
    if (s.trait === "Night owl") power += TR["Night owl"].guard;
    if (shaken(s)) power -= MOR.shaken.guard;
    if (moraleBand(s) === "inspired") power += MOR.inspired.guard;
    if (has(s, "sick")) power -= MED.sickness.guard; // sick guards fight a little worse
    // A Weapon Rack (balance.js [B10b]) arms guards who aren't firing much.
    if (fireOrder(s) !== "open") power += bonus("meleeBonus");
    return Math.max(B.tasks.minGuardPower, power + bonus("guardBonus"));
  }
  // Calculates the total night defense value based on walls, guards, and ammo.
  //  Skills and traits are defined in common.js.
  // Pass ahead = true for the Today panel: it counts walls that will finish at dusk,
  // since they'll be up before the horde arrives.
  function nightDefense(ahead) {
    return defenseParts(ahead).total;
  }
  // The same defense split into its three parts, so the Dawn report can show
  // where it came from: { walls, guards, ammo, total }. ammo is what the
  // guards' fire orders will add tonight (see firePlan).
  function defenseParts(ahead) {
    var ammo = ammoReady().defense;
    var guardTotal = home().reduce(function (sum, s) {
      return sum + guardPower(s);
    }, 0);
    var soon = ahead ? defenseFinishingToday() : null;
    var wallTotal = bonus("defense") + (soon ? soon.gives.defense : 0);
    return {
      walls: wallTotal,
      guards: guardTotal,
      ammo: ammo,
      total: wallTotal + guardTotal + ammo,
    };
  }
  /*
---------- Ammo ----------
Each guard has a fire order for the night (balance.js [B10b] ammo.orders):
Hold fire, Conserve or Open fire, picked on their card. Every round ordered is
fired and used up, whether the horde needed it or not, and only rounds fired
add defense. Guards take the rounds in the order they're listed; when the
ammo runs out, the rest hold fire. Gunfire is loud: the rounds fired add to
the next night's horde (state.noise), which fades a little each day.
*/
  var AM = B.ammo;
  var ORDERS = {
    hold: { label: "Hold fire", hint: "quiet" },
    conserve: { label: "Conserve", hint: "" },
    open: { label: "Open fire", hint: "loud" },
  };
  // A guard's fire order ("hold", "conserve" or "open"). Conserve unless picked.
  function fireOrder(s) {
    return ORDERS[s.fireOrder] ? s.fireOrder : "conserve";
  }
  // Defense one round adds when this guard fires it.
  function roundDefense(s) {
    return s.skill === "Sharpshooter"
      ? SK.Sharpshooter.perRound + bonus("sharpRound")
      : AM.perRound;
  }
  // Tonight's fire plan: { rounds, defense, noise, guards: [{ s, order,
  // rounds, defense }] }. Only guards who can fight fire.
  function firePlan() {
    var left = state.resources.ammo;
    var out = { rounds: 0, defense: 0, noise: 0, guards: [], short: 0 };
    home().forEach(function (s) {
      if (s.task !== "Guard" || guardPower(s) <= 0) return;
      var want = AM.orders[fireOrder(s)] || 0;
      var rounds = Math.min(want, left);
      left -= rounds;
      out.short += want - rounds;
      out.guards.push({
        s: s,
        order: fireOrder(s),
        rounds: rounds,
        defense: rounds * roundDefense(s),
      });
      out.rounds += rounds;
      out.defense += rounds * roundDefense(s);
    });
    out.noise = out.rounds * AM.noisePerRound * (bonus("silencer") ? AM.silencer : 1);
    return out;
  }
  // The old shape some of the UI reads: { rounds, per, defense }. per is the
  // defense of an ordinary round.
  function ammoReady() {
    var plan = firePlan();
    return {
      rounds: plan.rounds,
      per: plan.rounds ? Math.round(plan.defense / plan.rounds) : AM.perRound,
      defense: plan.defense,
      noise: plan.noise,
      short: plan.short,
    };
  }
  // The noise still hanging over the shelter from earlier gunfire, as whole
  // extra zombies tonight.
  function noiseTonight() {
    return Math.round(state.noise || 0);
  }
  // A walls upgrade (or repair) that will be finished at dusk today, if any.
  function defenseFinishingToday() {
    var job = facility("walls").building;
    if (!job || !buildPlan().done[job.id]) return null;
    var u = UPGRADES[job.id];
    return u.gives.defense ? u : null;
  }
  // #endregion [S17] Night Defense

  // #region [S18] Builders & Build Costs
  // Survivors on Build who are rested enough to work.
  function builders() {
    return home().filter(function (s) {
      return s.task === "Build" && s.fatigue < B.survivors.tired;
    });
  }

  /*
---------- Builder-days ----------
Building is limited by builders, not by how many jobs are open. Each rested
survivor on Build gives tasks.buildPerBuilder days of work at dusk. That work
is pooled and goes to the jobs in the order they were started: the oldest job
gets it first and anything left over moves on to the next. So three one-day
jobs take one builder three days, or three builders one day.
*/
  // Days of building work the group does at dusk today.
  function builderDays() {
    return builders().length * B.tasks.buildPerBuilder;
  }
  // Every job in progress (builds and repairs), oldest first:
  // [{ f, job, u }]. job.started is the order it was started in.
  function jobQueue() {
    return inProgress()
      .map(function (f) {
        return { f: f, job: f.building, u: UPGRADES[f.building.id] };
      })
      .sort(function (a, b) {
        return (a.job.started || 0) - (b.job.started || 0);
      });
  }
  // How today's builder-days will be shared out at dusk, without changing
  // anything: { work: { id: days }, done: { id: true }, spare, needed }.
  // spare is work left over once every job is covered; needed is the work
  // every job still needs, in builder-days.
  function buildPlan() {
    var pool = builderDays();
    var plan = { work: {}, done: {}, spare: 0, needed: 0 };
    jobQueue().forEach(function (q) {
      var w = Math.min(pool, q.job.left);
      plan.work[q.job.id] = w;
      if (w && w === q.job.left) plan.done[q.job.id] = true;
      plan.needed += q.job.left;
      pool -= w;
    });
    plan.spare = pool;
    return plan;
  }
  // Roughly how many days until a job is done with today's builders: its own
  // days left plus every older job's, shared between them. 0 = nobody on Build.
  function daysUntilDone(id) {
    var perDay = builderDays();
    if (!perDay) return 0;
    var ahead = 0;
    var queue = jobQueue();
    for (var i = 0; i < queue.length; i++) {
      ahead += queue[i].job.left;
      if (queue[i].job.id === id) break;
    }
    return Math.ceil(ahead / perDay);
  }

  // Checks if a survivor is on a specific task with a specific skill.
  function onTask(task, skill) {
    return home().some(function (s) {
      return s.task === task && s.skill === skill;
    });
  }
  // Cost of an upgrade (or part of it to repair one): less with a Builder on
  // Build, and less again with a Workshop. Never below facilities.minCost.
  function upgradeCost(u, repair) {
    var F = B.facilities;
    var base = repair ? Math.ceil(u.cost * F.repairShare) : u.cost;
    return Math.max(
      F.minCost,
      base -
        (onTask("Build", "Builder") ? SK.Builder.discount : 0) -
        bonus("discount"),
    );
  }
  // Days of work for an upgrade. A Fabrication Shop saves a day; repairs take
  // facilities.repairDays. Never below facilities.minDays.
  function buildDays(u, repair) {
    var F = B.facilities;
    return repair
      ? F.repairDays
      : Math.max(F.minDays, u.days - bonus("fasterBy"));
  }
  // #endregion [S18] Builders & Build Costs

  // #region [S19] Health, Morale & Fatigue
  // Heals a survivor by a specified amount, ensuring health does not exceed 100 and updating status if health is above 60.
  function heal(s, amount) {
    s.health = Math.min(100, s.health + amount);
    if (s.health >= B.survivors.injuredBelow) s.status = "Healthy";
  }

  // ---------- Conditions (balance.js [B4b] medical) ----------
  // A survivor can be Bleeding, Infected and/or Sick, kept in s.cond by id.
  // Infection stays hidden at first (cond.infected.seen is false).
  var MED = B.medical;
  var CONDITIONS = {
    bleeding: {
      label: "Bleeding",
      tip: "Losing health every dusk and won't scavenge. Wound care or medicine on Heal stops it, or a couple of days' rest.",
      starts: "started bleeding",
      ends: "stopped bleeding",
    },
    infected: {
      label: "Infected",
      tip: "The bite is infected: losing health and tiring every dusk, and rest won't heal them. Medicine on Heal is the cure. Left too long, they'll turn.",
      starts: "has an infected bite",
      ends: "fought off the infection",
    },
    sick: {
      label: "Sick",
      tip: "Losing health every dusk, finds less, and it spreads. One medicine cures it, or a few days' rest.",
      starts: "fell sick",
      ends: "got over the sickness",
    },
  };
  function has(s, id) {
    return Boolean(s && s.cond && s.cond[id]);
  }
  // An infection the group knows about (a Medic spots one at once).
  function seenInfected(s) {
    return has(s, "infected") && s.cond.infected.seen;
  }
  // Conditions the player can see, in the order Heal deals with them.
  function shownConditions(s) {
    return ["infected", "bleeding", "sick"].filter(function (id) {
      return id === "infected" ? seenInfected(s) : has(s, id);
    });
  }
  // In the Sick Bay's quarantine: kept there by an Infected card, or Sick or
  // infected and resting while there's a Sick Bay. They don't spread sickness
  // and can't hurt anyone if they turn.
  function quarantined(s) {
    if (!bonus("quarantine") || !s.alive || s.away) return false;
    if (s.quarantined) return true;
    return s.task === "Rest" && (has(s, "sick") || seenInfected(s));
  }
  // Gives a survivor a condition (nothing if they already have it).
  function addCondition(s, id, cat, why) {
    if (!s || !s.alive || has(s, id)) return false;
    s.cond = s.cond || {};
    if (id === "infected") {
      s.cond.infected = { days: 0, doses: 0, lastDose: null, seen: false };
      // A Medic at the shelter (or the bitten Medic themself) spots it at once.
      var medicNear = (s.away ? [s] : home().concat([s])).some(function (o) {
        return o.alive && o.skill === "Medic";
      });
      if (medicNear) announceInfection(s, cat);
      return true;
    }
    s.cond[id] = { rest: 0 };
    note(s, CONDITIONS[id].label, "bad", why);
    addLog(
      cat,
      s.name + " " + CONDITIONS[id].starts + " (" + why + ").",
      "bad",
      true,
    );
    if (id === "sick" && !cued("cough")) cue("cough", 1800);
    return true;
  }
  // The group learns about an infection: on the card from now on, and the
  // Infected card comes the next morning (see dawn).
  function announceInfection(s, cat) {
    var inf = s.cond.infected;
    if (!inf || inf.seen) return;
    inf.seen = true;
    note(s, "Infected", "bad", "the bite is infected");
    addLog(
      cat || "base",
      s.name +
        "'s bite is infected. Without medicine, they'll turn in a few days.",
      "bad",
      true,
    );
    if (state.infectedNews.indexOf(s.id) === -1) state.infectedNews.push(s.id);
    if (!cued("cough")) cue("cough", 1800);
  }
  function cure(s, id, how) {
    if (!has(s, id)) return;
    delete s.cond[id];
    if (id === "infected") s.quarantined = false;
    if (id === "sick" && !has(s, "infected")) s.quarantined = false;
    note(s, CONDITIONS[id].label + " cured", "good", how);
    addLog(
      "base",
      s.name + " " + CONDITIONS[id].ends + " (" + how + ").",
      "good",
      true,
    );
  }
  // An injury may bleed (Tough survivors less often).
  function maybeBleed(s, cat, why) {
    if (!s || !s.alive) return;
    var chance =
      MED.bleeding.chance * (s.trait === "Tough" ? TR.Tough.bleeding : 1);
    if (rng() < chance) addCondition(s, "bleeding", cat, why);
  }
  // Each zombie bite may infect them (balance.js medical.infection.chance).
  function maybeInfect(s, bites, cat) {
    if (!s || !s.alive || has(s, "infected")) return;
    var p = AT.balance.byDifficulty(MED.infection.chance, state.difficulty);
    if (rng() < 1 - Math.pow(1 - p, bites || 1))
      addCondition(s, "infected", cat, "bitten");
  }
  function maybeSicken(s, chance, cat, why) {
    if (s && s.alive && !has(s, "sick") && rng() < chance)
      addCondition(s, "sick", cat, why);
  }
  // Medicine doses an infection needs: 1 with a Medic treating or an Apothecary.
  function dosesNeeded(byMedic) {
    return byMedic || bonus("oneDose")
      ? SK.Medic.doses
      : MED.infection.doses;
  }
  // One dose of medicine for an infection. Two doses on the same day count
  // as one. Returns true if it cured them.
  function giveDose(p, byMedic, how) {
    var inf = p.cond && p.cond.infected;
    if (!inf || inf.lastDose === state.day) return false;
    inf.doses += 1;
    inf.lastDose = state.day;
    if (inf.doses >= dosesNeeded(byMedic)) {
      cure(p, "infected", how);
      return true;
    }
    note(
      p,
      "Dose " + inf.doses + " of " + dosesNeeded(byMedic),
      "good",
      "for the infection",
    );
    return false;
  }

  // Each dusk (after the day's treatments): bleeding and sickness cost
  // health unless rested off, infections get worse (and show themselves
  // after a day), and sickness spreads (balance.js [B4b]).
  function tickConditions() {
    alive().forEach(function (s) {
      if (!s.cond) return;
      var rested = s.task === "Rest" && !s.away;
      var quick =
        s.trait === "Quick healer" ? TR["Quick healer"].restDays : 0;
      if (s.cond.bleeding) {
        if (rested) s.cond.bleeding.rest += 1;
        if (s.cond.bleeding.rest >= Math.max(1, MED.bleeding.restDays - quick))
          cure(s, "bleeding", "rested");
        else hurt(s, MED.bleeding.damage, "base", "is bleeding");
      }
      if (s.alive && s.cond.sick) {
        if (rested) s.cond.sick.rest += 1;
        var sickDays = Math.max(
          1,
          MED.sickness.restDays - bonus("sickRest") - quick,
        );
        if (s.cond.sick.rest >= sickDays) cure(s, "sick", "rested it off");
        else hurt(s, MED.sickness.damage, "base", "is sick");
      }
      var inf = s.alive && s.cond.infected;
      if (inf) {
        if (!inf.seen && inf.days >= MED.infection.hiddenDays)
          announceInfection(s, "base");
        if (inf.seen) {
          hurt(s, MED.infection.damage, "base", "is feverish from the bite");
          tire(s, MED.infection.fatigue);
        }
        // A day with a dose doesn't count toward turning.
        if (inf.lastDose !== state.day) inf.days += 1;
        if (s.alive && inf.days >= MED.infection.turnsAfter) inf.turning = true;
      }
    });
    // Sickness spreads to others at the shelter (not from quarantine).
    var spreaders = home().filter(function (s) {
      return s.alive && has(s, "sick") && !quarantined(s);
    });
    spreaders.forEach(function (src) {
      home().forEach(function (o) {
        if (o !== src && !quarantined(o))
          maybeSicken(o, MED.sickness.spread, "base", "caught it from " + src.name);
      });
    });
  }

  // In the night, anyone left infected too long dies and comes back as one of
  // them: they attack someone at the shelter, or join the horde if there's
  // nobody to attack. Quarantine in a Sick Bay keeps everyone safe.
  function turnInfected() {
    alive()
      .filter(function (s) {
        return s.cond && s.cond.infected && s.cond.infected.turning;
      })
      .forEach(function (s) {
        var away = s.away > 0;
        var penned = quarantined(s);
        s.alive = false;
        s.lostOn = state.day;
        s.status = "Turned";
        note(s, "Turned", "bad", "the infection took them");
        report.died.push(s.name);
        addLog(
          "night",
          away
            ? s.name + " never came back. The bite took them out there."
            : s.name + " died in the night and came back as one of them.",
          "bad",
          true,
        );
        if (!cued("zombieGroan")) cue("zombieGroan", 1200);
        grieve(s);
        if (away) return;
        if (penned) {
          addLog(
            "night",
            "The Sick Bay door held. Nobody else was hurt.",
            "good",
            true,
          );
          return;
        }
        var others = home();
        if (others.length) {
          var v = others[Math.floor(rng() * others.length)];
          hurt(
            v,
            MED.infection.turnDamage,
            "night",
            "was attacked by " + s.name + ", who had turned",
          );
          maybeInfect(v, 1, "night");
          if (!cued("zombieAttack")) cue("zombieAttack", 1600);
        } else {
          changeHorde(MED.infection.turnHorde, "night", s.name + " turned");
        }
      });
  }

  // ---------- Treatment on Heal ----------
  // Patients in the order Heal deals with them: a known infection first,
  // then bleeding, then sickness, then whoever has the least health.
  function triageRank(p) {
    if (seenInfected(p)) return 0;
    if (has(p, "bleeding")) return 1;
    if (has(p, "sick")) return 2;
    return 3;
  }
  // Anyone at the shelter who needs treating: hurt, or with a condition.
  function needsCare(p) {
    return p.health < 100 || shownConditions(p).length > 0;
  }
  // What a healer gives a patient: "medicine" (1 medicine) or "wound" (free
  // wound care). The card's treatment pick: "auto" uses medicine only on an
  // infection or sickness.
  function treatmentFor(healer, p, medsLeft) {
    var pick = healer.healWith || "auto";
    if (medsLeft <= 0 || pick === "wound") return "wound";
    if (pick === "medicine") return "medicine";
    // An infection already dosed today (by the Infected card) waits for tomorrow.
    var dosedToday = seenInfected(p) && p.cond.infected.lastDose === state.day;
    return (seenInfected(p) && !dosedToday) || has(p, "sick")
      ? "medicine"
      : "wound";
  }
  // True if a survivor's infection has had its dose today.
  function dosedToday(p) {
    return has(p, "infected") && p.cond.infected.lastDose === state.day;
  }
  // Health a treatment restores.
  function treatAmount(healer, how) {
    if (how === "medicine") return MED.heal.medicine + bonus("healBonus");
    return (
      (healer.skill === "Medic" ? SK.Medic.woundCare : MED.heal.woundCare) +
      bonus("woundCare")
    );
  }
  // Today's treatments, as [{ healer, patient, how, amount }], in the order
  // they happen at dusk. Each healer treats up to bonus("patients") people:
  // the one picked on their card first, then by triage. Medicine runs out as
  // it's used, after which it's wound care.
  function healPlan() {
    var medsLeft = state.resources.medicine;
    var taken = [];
    var plan = [];
    home().forEach(function (h) {
      if (h.task !== "Heal" || !h.alive) return;
      var list = home()
        .filter(function (p) {
          return needsCare(p) && taken.indexOf(p) === -1;
        })
        .sort(function (a, b) {
          return triageRank(a) - triageRank(b) || a.health - b.health;
        });
      var picked = list.filter(function (p) {
        return p.id === h.patient;
      })[0];
      if (picked) list = [picked].concat(list.filter(function (p) { return p !== picked; }));
      list.slice(0, bonus("patients")).forEach(function (p) {
        var how = treatmentFor(h, p, medsLeft);
        if (how === "medicine") medsLeft -= 1;
        taken.push(p);
        plan.push({ healer: h, patient: p, how: how, amount: treatAmount(h, how) });
      });
    });
    return plan;
  }
  // Carries out one treatment at dusk.
  function treat(t) {
    var h = t.healer;
    var p = t.patient;
    if (!p.alive) return;
    var how = t.how;
    if (how === "medicine" && state.resources.medicine < 1) how = "wound";
    var amount = treatAmount(h, how);
    if (how === "medicine") changeSupply("medicine", -1);
    heal(p, amount);
    note(p, "+" + amount + " health", "good", (how === "medicine" ? "medicine from " : "wound care from ") + h.name);
    if (p !== h) note(h, "Treated " + p.name, "");
    addLog(
      "base",
      h.name +
        (how === "medicine" ? " gave " + p.name + " medicine" : " dressed " + p.name + "'s wounds") +
        " (+" + amount + " health).",
      "",
      true,
    );
    if (!cued("healing")) cue("healing", 2000);
    if (how === "medicine" && !cued("pillCap")) cue("pillCap", 1400);
    cure(p, "bleeding", how === "medicine" ? "treated" : "wound care");
    if (how === "medicine") {
      cure(p, "sick", "medicine");
      giveDose(p, h.skill === "Medic", "medicine from " + h.name);
    }
  }
  // "Male" or "Female", for voice sounds like hurtMale or dyingFemale.
  // AT.NAMES alternates (Liam, Olivia, Noah, Emma...), so odd places are female.
  function voice(s) {
    if (s.voice) return s.voice; // chosen on the New Game page
    return AT.NAMES.indexOf(s.name) % 2 === 1 ? "Female" : "Male";
  }
  // Hurts a survivor. At 0 health they die, and everyone else loses morale.
  function hurt(s, amount, cat, why) {
    if (!s || !s.alive) return;
    if (s.trait === "Tough") amount = Math.ceil(amount * TR.Tough.damage);
    s.health = Math.max(0, s.health - amount);
    // "is dehydrated" becomes "dehydrated" on the survivor's row in the report.
    var reason = why.replace(/^(is|was) /, "");
    if (s.health > 0) {
      if (s.health < B.survivors.injuredBelow) s.status = "Injured";
      note(s, "−" + amount + " health", "bad", reason);
      report.hurt.push(s.name);
      addLog(
        cat,
        s.name + " " + why + " (-" + amount + " health).",
        "bad",
        true,
      );
      // A pained grunt plays with the next report (just one, however many are hurt).
      if (!cued("hurtMale") && !cued("hurtFemale"))
        cue("hurt" + voice(s), 1500);
      return;
    }
    s.alive = false;
    s.lostOn = state.day;
    s.status = "Dead";
    note(s, "Did not survive", "bad", reason);
    report.died.push(s.name);
    addLog(cat, s.name + " " + why + " and did not survive.", "bad", true);
    grieve(s);
    // Their last breath, then whoever is left buries them: both play with the next report.
    if (!cued("dying" + voice(s))) cue("dying" + voice(s), 1000);
    if (alive().length && !cued("shovel")) cue("shovel", 3000);
  }

  // Everyone left loses morale when someone dies (difficulty.moraleLoss):
  // less for newcomers who barely knew them, more for their closest friend
  // (balance.js [B3b] grief). Whoever is left buries them the next morning.
  function grieve(dead) {
    var G = MOR.grief;
    var friend = closestTo(dead);
    alive().forEach(function (o) {
      var loss = D.moraleLoss;
      if (o.joinedOn != null && state.day - o.joinedOn < G.newcomerDays)
        loss *= G.newcomer;
      if (o === friend) {
        loss *= G.friend;
        note(o, "Lost a friend", "bad", dead.name);
        addLog(
          "base",
          o.name + " took " + dead.name + "'s death hardest of all.",
          "bad",
          true,
        );
      }
      changeMorale(o, -Math.round(loss));
    });
    if (alive().length) state.graves.push(dead.name);
  }

  // Bonds: how many days two survivors have spent together on Talk or
  // scavenging the same place. The one with the most is their closest friend.
  function bondKey(a, b) {
    return a.id < b.id ? a.id + "|" + b.id : b.id + "|" + a.id;
  }
  function addBond(a, b) {
    if (!a || !b || a === b) return;
    var k = bondKey(a, b);
    state.bonds[k] = (state.bonds[k] || 0) + 1;
  }
  // The survivor still alive who is closest to s, or null if nobody is.
  function closestTo(s) {
    var best = null,
      most = 0;
    alive().forEach(function (o) {
      if (o === s) return;
      var n = state.bonds[bondKey(s, o)] || 0;
      if (n > most) {
        most = n;
        best = o;
      }
    });
    return best;
  }

  // Who a survivor on Talk spends the day with: the partner picked on their
  // card if they're at the shelter, otherwise whoever's morale is lowest.
  // null if no one else is home.
  function talkPartner(s) {
    var others = home().filter(function (o) {
      return o !== s && o.alive;
    });
    if (!others.length) return null;
    var picked = others.filter(function (o) {
      return o.id === s.partner;
    })[0];
    return (
      picked ||
      others.reduce(function (a, b) {
        return b.morale < a.morale ? b : a;
      })
    );
  }

  // Someone at breaking point walks out, taking a little food or ammo with
  // them (balance.js morale.breaking.takes).
  function desert(s) {
    var kinds = ["food", "ammo"].filter(function (k) {
      return state.resources[k] > 0;
    });
    var took = {};
    if (kinds.length) {
      var k = kinds[Math.floor(rng() * kinds.length)];
      took[k] = Math.min(state.resources[k], rollPair(MOR.breaking.takes));
      changeSupply(k, -took[k]);
    }
    s.alive = false;
    s.lostOn = state.day;
    s.status = "Left";
    state.deserted += 1;
    note(s, "Left the group", "bad", "couldn't take any more");
    report.left.push(s.name);
    addLog(
      "base",
      s.name +
        " couldn't take any more and walked out" +
        (k ? ", taking " + AT.minigames.describe(took) : "") +
        ".",
      "bad",
      true,
    );
    if (!cued("doorClose")) cue("doorClose", 2000);
  }

  // Changes morale (0-100). Moving into a new band is noted on the
  // survivor's row in the next report and in the log.
  function changeMorale(s, amount) {
    if (!s.alive || !amount) return;
    var before = moraleBand(s);
    s.morale = Math.max(0, Math.min(100, s.morale + amount));
    var after = moraleBand(s);
    if (after === before) return;
    // Morale can bob across a line and back in one go (a rest, then the
    // dusk wear): only note each band once per phase of the day.
    var key = after + "@" + state.day + state.phase;
    if (s.bandNoted === key) return;
    s.bandNoted = key;
    if (after === "breaking") {
      // They get a day's warning: desertion only starts once they've been
      // at breaking point since the start of a day (see startDay, endDay).
      note(s, "At breaking point", "bad", "won't scavenge or guard");
      addLog(
        "base",
        s.name +
          " is at breaking point. They won't scavenge or guard, and they may walk out.",
        "bad",
        true,
      );
      if (!cued("doorClose") && !cued("arguing")) cue("arguing", 1800);
    } else if (after === "shaken" && before !== "breaking") {
      note(s, "Shaken", "bad", "low morale");
      addLog(
        "base",
        s.name +
          " is shaken. They'll find less and guard worse until morale recovers.",
        "bad",
        true,
      );
    } else if (after === "inspired") {
      note(s, "Inspired", "good", "high morale");
      addLog(
        "base",
        s.name + " is in high spirits. They'll work better for it.",
        "good",
        true,
      );
    } else if (before === "breaking") {
      note(s, "Pulled back from the edge", "good");
      addLog(
        "base",
        s.name + " is no longer at breaking point.",
        "good",
        true,
      );
    }
  }

  // Changes fatigue, keeping it between 0 and 100.
  function tire(s, amount) {
    s.fatigue = Math.max(0, Math.min(100, s.fatigue + amount));
  }
  // #endregion [S19] Health, Morale & Fatigue

  // #region [S20] Log & Skill Checks
  // Adds an entry to the game log with the current day, category, and text.
  // tone is optional: "good" or "bad" adds a coloured marker in the Log tab.
  // shown is optional: pass true when a section of the report pop-up already
  // shows this line (a survivor's row, the supplies, the event or the raid).
  // Every other line is listed under "Also" in the next report, so nothing is missed.
  function addLog(cat, text, tone, shown) {
    var entry = { day: state.day, cat: cat, text: text, tone: tone || "" };
    state.log.push(entry);
    if (!shown) report.news.push(entry);
  }
  // Checks if any survivor has a specific skill, returning true if at least one survivor possesses that skill.
  function hasSkill(skill) {
    return home().some(function (s) {
      return s.skill === skill;
    });
  }
  // True if anyone in the group (home or away) has this trait.
  function hasTrait(trait) {
    return alive().some(function (s) {
      return s.trait === trait;
    });
  }
  // How tiring a task is for this survivor (Athletic and Lazy change it).
  function workFatigue(s, amount) {
    if (s.trait === "Athletic") amount += TR.Athletic.fatigue;
    if (s.trait === "Lazy") amount += TR.Lazy.fatigue;
    // Inspired survivors tire less (balance.js [B3b]).
    if (moraleBand(s) === "inspired") amount += MOR.inspired.fatigue;
    return Math.max(0, amount);
  }
  // Water the group drinks at dusk: survivors.drinks each, but a Survivalist
  // only needs it every few days (skills.Survivalist.drinkEvery).
  function waterNeeded() {
    return home().reduce(function (sum, s) {
      var skip =
        s.skill === "Survivalist" &&
        state.day % SK.Survivalist.drinkEvery === 0;
      return sum + (skip ? 0 : B.survivors.drinks);
    }, 0);
  }

  // The least tired living survivor with a skill (or undefined if none can act).
  function skilled(skill) {
    return home()
      .filter(function (s) {
        return s.skill === skill && s.fatigue < B.survivors.tired;
      })
      .sort(function (a, b) {
        return a.fatigue - b.fatigue;
      })[0];
  }
  // #endregion [S20] Log & Skill Checks

  // #region [S21] Toast & Sound Cues
  // Displays a toast notification with the specified text.
  function toast(text) {
    var t = $("toast");
    t.textContent = text;
    t.hidden = false;
    clearTimeout(toast.timer);
    toast.timer = setTimeout(function () {
      t.hidden = true;
    }, 3500);
  }

  // Sounds saved up for the next report pop-up, so they play while the player
  // reads what happened (e.g. the rooster at dawn). cue("rooster", 2500)
  // queues a sound to start 2.5 seconds after the report opens.
  var cues = [];
  // Queues a sound for the next report.
  function cue(name, delay) {
    cues.push([name, delay || 0]);
  }
  // True if a sound is already queued, so one event doesn't queue it twice.
  function cued(name) {
    return cues.some(function (c) {
      return c[0] === name;
    });
  }

  // Sounds for the story (reports, night events, the raid) share the "scene"
  // channel. Clicking on to the next step cuts them off, so sounds from dusk
  // never drag on into the night, and the night never drags into the day.
  function sceneSounds(list) {
    AT.playSounds(list, { channel: "scene" });
  }
  // Cuts off the scene's sounds, including any still waiting to start.
  function endScene() {
    AT.stopChannel("scene");
  }
  // Sounds for the player's own actions (building, sending someone out,
  // trading). A new action replaces the last one's sound instead of stacking.
  function actionSounds(list) {
    AT.playSounds(list, { channel: "action", replace: true, fade: 150 });
  }

  // Keeps the ambience matching the phase. Safe to call often:
  // if the track is already playing it just keeps going.
  function phaseSound() {
    var p = PHASE_SOUNDS[state.phase];
    if (p) AT.setAmbience(p.ambience, p.extras);
  }
  // #endregion [S21] Toast & Sound Cues
  // #endregion [S12] Helpers

  // #region [S22] Plan checks
  /* 
=============================================================== 
---------- Plan checks ----------
=============================================================== 
These look at today's plan without changing anything. The Today panel,
the tab badges, the survivor cards and the End day check all use them,
so they always agree with each other.
*/
  // #region [S23] Lookups
  var DANGER_LABELS = ["", "Low", "Medium", "High"];

  // "1 day", "2 days": a number with its word, plural when needed.
  function plural(n, word) {
    return n + " " + word + (n === 1 ? "" : "s");
  }
  // Looks up a map location by its id.
  function findLoc(id) {
    return LOCATIONS.find(function (l) {
      return l.id === id;
    });
  }
  // A city event by id (see story.js [S4b]).
  function cityEvent(id) {
    return CITY_EVENTS.find(function (c) {
      return c.id === id;
    });
  }
  // The city events going on at a location right now: city-wide ones, ones in
  // its district, and ones at the place itself.
  function cityAt(loc) {
    return state.city
      .map(function (c) {
        return cityEvent(c.id);
      })
      .filter(function (c) {
        return (
          c.where === "city" || c.where === loc.district || c.where === loc.id
        );
      });
  }
  // True while any city event going on has this effect (e.g. "drought").
  function cityHas(flag) {
    return state.city.some(function (c) {
      return cityEvent(c.id)[flag];
    });
  }
  // Days left on a city event that's going on.
  function cityLeft(id) {
    var c = state.city.find(function (x) {
      return x.id === id;
    });
    return c ? c.left : 0;
  }
  // True while a city event has closed a location.
  function isClosed(loc) {
    return cityAt(loc).some(function (c) {
      return c.closed;
    });
  }
  // A location's danger right now (1 to 3): its own, raised or lowered by city events.
  function dangerAt(loc) {
    var d = cityAt(loc).reduce(function (sum, c) {
      return sum + (c.danger || 0);
    }, loc.danger);
    return Math.max(1, Math.min(3, d));
  }
  // Can a scavenger set out for this location today?
  function canVisit(loc) {
    return !isLocked(loc) && !isClosed(loc);
  }
  // True if a scavenger came home tonight from this district or location
  // (for night events with `needsFrom`).
  function cameFrom(where) {
    return (state.cameBack || []).some(function (id) {
      return id === where || findLoc(id).district === where;
    });
  }
  // Looks up a survivor by id (living or not).
  function findSurvivor(id) {
    return state.survivors.find(function (s) {
      return s.id === id;
    });
  }
  // Facilities with work in progress.
  function inProgress() {
    return state.facilities.filter(function (f) {
      return f.building;
    });
  }
  // Survivors heading to a location today.
  function headingTo(locId) {
    return alive().filter(function (s) {
      return s.task === "Scavenge" && s.target === locId;
    });
  }
  // #endregion [S23] Lookups
  // #region [S24] Traders
  // True while a trader is visiting.
  function traderHere() {
    return state.trader.leaves > 0;
  }

  // Sets up a trader's visit: fresh stock and how long they stay.
  function makeTrader(t, stays) {
    var stock = {};
    RESOURCES.forEach(function (r) {
      var base = t.stock[r.id] || 0;
      var spread = B.trade.stockSpread;
      stock[r.id] = base ? Math.max(1, base + randInt(-spread, spread)) : 0;
    });
    return {
      id: t.id,
      name: t.name,
      title: t.title,
      wants: t.wants.slice(),
      stock: stock,
      leaves: stays || randInt(t.stays[0], t.stays[1]),
      nextIn: 0, // days until the next trader arrives (only counts down while no one is here)
      greet: t.greet || null, // sound name for their hello, if they say one
      greeted: false, // the shop bell has rung today
    };
  }

  // What the trader will pay for one of a resource you give: more for what they want.
  function buyValue(id) {
    var wanted = state.trader.wants.indexOf(id) !== -1;
    return wanted
      ? Math.round(TRADE_VALUE[id] * B.trade.wantBonus)
      : TRADE_VALUE[id];
  }

  // Runs every dawn: the trader's stay counts down; when no one is here, the next
  // trader's arrival counts down. Arrivals and departures go into the Dawn report.
  function traderDawn() {
    var t = state.trader;
    t.greeted = false;
    if (t.leaves > 0) {
      t.leaves -= 1;
      if (t.leaves === 0) {
        addLog("trade", t.name + " packed up and moved on.");
        state.trade = { give: {}, get: {} };
        t.nextIn = randInt(D.traderGap[0], D.traderGap[1]);
      } else if (t.leaves === 1) {
        addLog(
          "trade",
          t.name + " is leaving after today. Last chance to trade.",
        );
      }
      return;
    }
    t.nextIn -= 1;
    if (t.nextIn > 0) return;
    // The marble bag again: every trader visits once before anyone comes back
    // (and never the same one twice in a row).
    var bag = state.traderBag;
    var choices = TRADERS.filter(function (x) {
      return x.id !== t.id && bag.indexOf(x.id) === -1;
    });
    if (!choices.length) {
      bag.length = 0;
      choices = TRADERS.filter(function (x) {
        return x.id !== t.id;
      });
    }
    var next = makeTrader(choices[Math.floor(rng() * choices.length)]);
    bag.push(next.id);
    state.trader = next;
    state.traderNew = true; // announced when the day starts (see startDay)
    cue("knock", 5500); // someone new at the door, after the rooster
    addLog(
      "trade",
      next.name +
        " (" +
        next.title.toLowerCase() +
        ") arrived and will stay " +
        plural(next.leaves, "day") +
        ". Pays extra for " +
        next.wants.join(" and ") +
        ".",
      "good",
    );
  }
  // #endregion [S24] Traders
  // #region [S24b] City events
  // Runs every dawn: city events count down, and sometimes a new one starts
  // (see CITY). Anyone planning a trip somewhere that just closed has to
  // pick somewhere else.
  function cityDawn() {
    state.cityPast = state.cityPast || {};
    state.city = state.city.filter(function (c) {
      c.left -= 1;
      if (c.left > 0) return true;
      state.cityPast[c.id] = state.day;
      addLog("city", cityEvent(c.id).ended, "good");
      return false;
    });
    if (state.city.length >= CITY.maxActive || rng() >= CITY.chance) return;
    var pool = CITY_EVENTS.filter(function (c) {
      var spot = findLoc(c.where);
      return (
        !cityLeft(c.id) &&
        state.day - (state.cityPast[c.id] || -99) > CITY.cooldown &&
        (!c.minDay || state.day >= c.minDay) &&
        // Nothing happens at a place nobody can reach yet.
        (!spot || !isLocked(spot))
      );
    });
    if (!pool.length) return;
    var c = pool[Math.floor(rng() * pool.length)];
    var days = randInt(c.days[0], c.days[1]);
    state.city.push({ id: c.id, left: days });
    var good = !c.closed && !(c.danger > 0) && !c.drought && !(c.yield < 1);
    addLog(
      "city",
      c.title + ". " + c.text + " (" + plural(days, "day") + ")",
      good ? "good" : "bad",
      true, // the report's "Around the city" section shows it
    );
    report.city.push(c.id);
    alive().forEach(function (s) {
      if (
        s.task === "Scavenge" &&
        !s.away &&
        s.target &&
        !canVisit(findLoc(s.target))
      ) {
        s.target = null;
        addLog(
          "city",
          s.name + " needs somewhere else to scavenge today.",
          "bad",
        );
      }
    });
  }
  // A short line saying what a city event does, for the Map tab and reports.
  function cityEffectText(c) {
    var parts = [];
    if (c.closed) parts.push("closed");
    if (c.danger > 0) parts.push("more dangerous");
    if (c.danger < 0) parts.push("safer");
    if (c.yield && c.yield < 1) parts.push("less to find");
    if (c.yield && c.yield > 1) parts.push("more to find");
    if (c.extra) parts.push("extra " + Object.keys(c.extra).join(" and "));
    if (c.people) parts.push("more people about");
    if (c.drought) parts.push("rain catchers make half as much");
    return parts.join(", ");
  }
  // Where a city event is, in words: "Downtown", "the Hospital" or "the whole city".
  function cityWhere(c) {
    if (c.where === "city") return "the whole city";
    if (DISTRICTS[c.where]) return DISTRICTS[c.where].name;
    var loc = findLoc(c.where);
    return loc ? "the " + loc.name : c.where;
  }
  // #endregion [S24b] City events
  // #region [S25] Food, Healing & Salvage
  // Food the group eats at dusk (also used by the dusk itself).
  // Survivors away on a trip live off what they find, so only those at home eat.
  function foodNeeded() {
    var need = home().reduce(function (sum, s) {
      return (
        sum +
        (s.trait === "Big eater" ? TR["Big eater"].eats : B.survivors.eats)
      );
    }, 0);
    if (onTask("Cook", "Cook")) need -= SK.Cook.foodSave;
    return Math.max(0, need - bonus("foodSave"));
  }
  // Whole units of food, water or medicine the shelter will make at dusk
  // (fractions carry over to the next day).
  function madeTonight(k) {
    return Math.floor(state.bank[k] + bonus(k) + 1e-9);
  }
  // Who will be treated at dusk today (see healPlan).
  function treatedToday() {
    return healPlan().map(function (t) {
      return t.patient;
    });
  }
  // An injured survivor working today (not resting, not away) whose wound
  // will get worse at dusk because nobody is treating them.
  function woundWorsens(s) {
    return (
      B.survivors.woundWorsen > 0 &&
      !s.away &&
      s.task &&
      s.task !== "Rest" &&
      s.health < B.survivors.injuredBelow
    );
  }
  function woundsWorsening() {
    var treated = treatedToday();
    return home().filter(function (s) {
      return woundWorsens(s) && treated.indexOf(s) === -1;
    });
  }
  // Fatigue a scavenging trip costs per day of travel (less with a Bike Rack).
  function tripFatigue() {
    return Math.max(
      B.tasks.minTripFatigue,
      B.tasks.tripFatigue - bonus("scavFatigue"),
    );
  }
  // Which morale band a survivor is in (balance.js [B3b]):
  // "inspired", "steady", "shaken" or "breaking".
  function moraleBand(s) {
    if (s.morale < MOR.breaking.below) return "breaking";
    if (s.morale < MOR.shaken.below) return "shaken";
    if (s.morale >= MOR.inspired.from) return "inspired";
    return "steady";
  }
  // Shaken or worse: finds less and guards worse.
  function shaken(s) {
    var band = moraleBand(s);
    return band === "shaken" || band === "breaking";
  }
  // At breaking point: won't scavenge or guard, and may desert.
  function breaking(s) {
    return moraleBand(s) === "breaking";
  }
  // Supplies a scavenger finds on top of the haul for their morale: more when
  // Inspired, less when Shaken or Breaking.
  function moraleFind(s) {
    var band = moraleBand(s);
    if (band === "inspired") return MOR.inspired.find;
    if (shaken(s)) return -MOR.shaken.find;
    return 0;
  }
  // Base wear on morale each dusk, by difficulty.
  function moraleWear() {
    return AT.balance.byDifficulty(MOR.wear, state.difficulty);
  }
  // Reputation: kind event choices minus harsh ones (see applyTone).
  // "good", "bad" or "" in between.
  function reputation() {
    var R = MOR.reputation;
    if (state.reputation >= R.good) return "good";
    if (state.reputation <= R.bad) return "bad";
    return "";
  }
  // Materials a Mechanic on Build salvages each day.
  function salvageAmount() {
    return SK.Mechanic.salvage + bonus("salvage");
  }
  // #endregion [S25] Food, Healing & Salvage

  // #region [S26] Task Info
  // What a survivor's task will actually do today.
  // Returns { text, level, fix }:
  //   level is "" (fine), "info" (does nothing useful) or "bad" (needs fixing)
  //   fix is an optional link { label, goto (tab), who (survivor id) } to where it can be fixed
  function taskInfo(s) {
    var tired = s.fatigue >= B.survivors.tired;
    // Away on a long trip: nothing to decide until they're back.
    if (s.away) {
      return {
        text:
          "Away at the " +
          findLoc(s.target).name +
          ". Back at dusk " +
          (s.away === 1 ? "today" : "in " + plural(s.away, "day")) +
          ".",
        level: "",
      };
    }
    if (!s.task) {
      return {
        text: "No task picked yet. Will rest if the day ends now.",
        level: "bad",
        none: true, // collapsed into one warning (see planWarnings)
      };
    }
    if (s.task === "Rest") {
      var restHeal =
        s.health < 100 && !has(s, "infected")
          ? (s.trait === "Quick healer" ? TR["Quick healer"].restHeal : 0) +
            bonus("restHeal")
          : 0;
      // Quarantine (balance.js [B4b]): they rest in the Sick Bay.
      var inQuarantine = quarantined(s);
      return {
        text:
          (s.quarantined && inQuarantine
            ? "In quarantine in the Sick Bay until they're well. "
            : inQuarantine
              ? "Resting in the Sick Bay, kept apart. "
              : "") +
          (seenInfected(s) ? "Rest won't heal the infection; they need medicine. " : "") +
          "Recovers " +
          bonus("rest") +
          " fatigue and " +
          bonus("restMorale") +
          " morale" +
          (restHeal ? ", +" + restHeal + " health" : "") +
          "." +
          restCountdown(s),
        level: "",
      };
    }
    if (s.task === "Scavenge") {
      if (breaking(s))
        return {
          text: "At breaking point. Won't go out. Lift their morale first.",
          level: "bad",
        };
      if (has(s, "bleeding"))
        return {
          text: "Bleeding. Won't go out until it's treated or rested off.",
          level: "bad",
        };
      if (tired)
        return { text: "Too tired to scavenge. Will stay home.", level: "bad" };
      if (!s.target) {
        return {
          text: "No destination picked.",
          level: "bad",
          fix: { label: "Pick on the map", goto: "map", who: s.id },
        };
      }
      var loc = findLoc(s.target);
      if (!canVisit(loc))
        return {
          text: "The " + loc.name + " is closed. Pick somewhere else.",
          level: "bad",
          fix: { label: "Choose destination", goto: "map", who: s.id },
        };
      return {
        text:
          "Heading to the " +
          loc.name +
          " (" +
          DANGER_LABELS[dangerAt(loc)].toLowerCase() +
          " danger)." +
          (loc.travel > 1
            ? " A " +
              loc.travel +
              "-day trip: away until dusk " +
              (loc.travel === 2
                ? "tomorrow"
                : "in " + plural(loc.travel - 1, "day")) +
              "."
            : ""),
        level: "",
      };
    }
    if (s.task === "Build") {
      if (tired)
        return {
          text: "Too tired to build. Work won't move forward.",
          level: "bad",
        };
      var queue = jobQueue();
      if (!queue.length) {
        return {
          text: "Nothing is being built.",
          level: "info",
          fix: { label: "Pick an upgrade", goto: "base" },
        };
      }
      // Builder-days go to the oldest job first. Builders past what the
      // jobs need today add nothing.
      var plan = buildPlan();
      var place = builders().indexOf(s);
      if (place * B.tasks.buildPerBuilder >= plan.needed)
        return {
          text: "Today's building is already covered. No extra effect.",
          level: "info",
        };
      var worked = queue.filter(function (q) {
        return plan.work[q.job.id];
      });
      return {
        text:
          "Builds with " +
          plural(builders().length, "builder") +
          ": " +
          worked
            .map(function (q) {
              var left = q.job.left - plan.work[q.job.id];
              return (
                (q.job.repair ? "repairing the " : "the ") +
                q.u.name +
                (left ? " (" + plural(left, "day") + " left after)" : " (done)")
              );
            })
            .join(", ") +
          ".",
        level: "",
      };
    }
    if (s.task === "Guard") {
      if (breaking(s))
        return {
          text: "At breaking point. Won't stand watch. Adds no defense.",
          level: "bad",
        };
      if (tired)
        return { text: "Too tired to guard. Adds no defense.", level: "bad" };
      var mine = firePlan().guards.filter(function (g) {
        return g.s === s;
      })[0];
      var wanted = AM.orders[fireOrder(s)];
      return {
        text:
          "+" +
          guardPower(s) +
          " defense tonight" +
          (has(s, "sick") ? " (−" + MED.sickness.guard + " for being sick)" : "") +
          (fireOrder(s) === "hold"
            ? ", hand-to-hand and quiet. First in the way if the horde gets in."
            : mine && mine.rounds
              ? ", and fires " +
                plural(mine.rounds, "round") +
                " (+" +
                mine.defense +
                ", loud)" +
                (mine.rounds < wanted ? ". Not enough ammo for all " + wanted : "") +
                "."
              : ". No ammo left to fire.") ,
        level: mine && fireOrder(s) !== "hold" && mine.rounds < wanted ? "info" : "",
      };
    }
    if (s.task === "Cook") {
      var firstCook = home().filter(function (o) {
        return o.task === "Cook";
      })[0];
      if (firstCook && firstCook !== s)
        return {
          text: firstCook.name + " is already cooking. No extra effect.",
          level: "info",
        };
      if (duskForecast().food.after < 0)
        return {
          text: "Not enough food for a proper meal. No morale lift.",
          level: "info",
        };
      return {
        text:
          "Cooks a hot meal: everyone +" +
          B.tasks.cookMorale +
          " morale at dusk.",
        level: "",
      };
    }
    if (s.task === "Heal") {
      // Healers before this one get first pick (see healPlan).
      var mine = healPlan().filter(function (t) {
        return t.healer === s;
      });
      if (!mine.length)
        return {
          text: home().some(needsCare)
            ? "Everyone who needs it is already being treated. No effect."
            : "Everyone is at full health. No effect.",
          level: "info",
        };
      var meds = mine.filter(function (t) {
        return t.how === "medicine";
      }).length;
      return {
        text:
          mine
            .map(function (t) {
              var who = t.patient === s ? "themself" : t.patient.name;
              var what =
                t.how === "medicine"
                  ? "medicine for " + who + " (+" + t.amount + " health" +
                    (seenInfected(t.patient) && dosedToday(t.patient)
                      ? ", already had today's dose"
                      : seenInfected(t.patient)
                      ? ", dose " +
                        (t.patient.cond.infected.doses + 1) +
                        " of " +
                        dosesNeeded(s.skill === "Medic")
                      : has(t.patient, "sick")
                        ? ", cures the sickness"
                        : "") +
                    ")"
                  : "wound care for " + who + " (+" + t.amount + " health" +
                    (has(t.patient, "bleeding") ? ", stops the bleeding" : "") +
                    ")";
              return what;
            })
            .join("; ")
            .replace(/^./, function (c) {
              return c.toUpperCase();
            }) +
          (meds ? ". Uses " + meds + " medicine." : "."),
        level: "",
      };
    }
    if (s.task === "Talk") {
      var p = talkPartner(s);
      if (!p)
        return {
          text: "No one else is at the shelter to talk to. No effect.",
          level: "info",
        };
      return {
        text:
          "Spends the day with " +
          p.name +
          ": " +
          p.name +
          " +" +
          (MOR.talk.partner + (s.trait === "Kind" ? MOR.talk.kind : 0)) +
          " morale, " +
          s.name +
          " +" +
          MOR.talk.self +
          ".",
        level: "",
      };
    }
    return { text: "", level: "" };
  }
  // #endregion [S26] Task Info

  // #region [S27] Dusk & Tonight Forecasts
  // What dusk will do to food and water, before anything scavengers bring home.
  function duskForecast() {
    var food = {
      have: state.resources.food,
      made: madeTonight("food"),
      need: foodNeeded(),
    };
    var water = {
      have: state.resources.water,
      made: madeTonight("water"),
      need: waterNeeded(),
    };
    [food, water].forEach(function (r) {
      r.after = r.have + r.made - r.need;
    });
    return { food: food, water: water };
  }

  // Night defense against tonight's horde. The real horde is up to horde.roll bigger or smaller.
  // With a lookout (walls tier 2+) the exact horde size is known.
  function tonightOdds() {
    var def = nightDefense(true),
      exact = bonus("exactHorde") > 0,
      threat = exact ? hordeSize() : threatTonight();
    var level = exact
      ? def >= threat
        ? "good"
        : "bad"
      : def >= threat + B.horde.roll
        ? "good"
        : def >= threat - B.horde.roll
          ? "info"
          : "bad";
    return {
      def: def,
      threat: threat,
      exact: exact,
      level: level,
      label: {
        good: "Walls should hold",
        info: "Could go either way",
        bad: "Likely breach",
      }[level],
    };
  }
  // #endregion [S27] Dusk & Tonight Forecasts

  // #region [S28] Plan Warnings
  // Everything worth fixing before the day ends. These show in the Today
  // panel, and End day asks "end anyway?" while any are left.
  function planWarnings() {
    var list = [];
    // Everyone still without a task today goes into one line.
    var idle = alive().filter(function (s) {
      return taskInfo(s).none;
    });
    if (idle.length)
      list.push({
        text:
          "No task yet for " +
          nameList(
            idle.map(function (s) {
              return s.name;
            }),
          ) +
          ". Anyone without one rests.",
        fix: { label: "Pick tasks", goto: "survivors" },
      });
    alive().forEach(function (s) {
      var info = taskInfo(s);
      if (info.level === "bad" && !info.none) {
        list.push({ text: s.name + ": " + info.text, fix: info.fix });
      }
    });
    // Injured and working: the wound gets worse at dusk unless someone treats it.
    woundsWorsening().forEach(function (s) {
      list.push({
        soft: true,
        text:
          s.name +
          " is injured and working. −" +
          B.survivors.woundWorsen +
          " health at dusk unless they rest or get treated.",
      });
    });
    // A known infection with no medicine planned for it today (balance.js [B4b]).
    var dosed = healPlan()
      .filter(function (t) {
        return t.how === "medicine";
      })
      .map(function (t) {
        return t.patient;
      });
    home().forEach(function (s) {
      if (!seenInfected(s) || dosed.indexOf(s) !== -1 || dosedToday(s)) return;
      var inf = s.cond.infected;
      var left = MED.infection.turnsAfter - inf.days;
      list.push({
        text:
          s.name +
          " is infected and nobody is giving them medicine today. " +
          (left <= 1
            ? "They'll turn tonight."
            : "They'll turn in " + plural(left, "day") + " without it."),
        fix: { label: "Put someone on Heal", goto: "survivors" },
      });
    });
    if (!builders().length) {
      inProgress().forEach(function (f) {
        list.push({
          text: f.name + " won't progress. No one rested is on Build.",
          fix: { label: "Assign someone", goto: "survivors" },
        });
      });
    }
    var fc = duskForecast();
    [
      ["Food", "food", fc.food],
      ["Water", "water", fc.water],
    ].forEach(function (pair) {
      if (pair[2].after >= 0) return;
      // Someone heading home tonight from a place that has it: a heads-up,
      // not something that has to be fixed.
      var finders = bringingHome(pair[1]);
      if (finders.length) {
        list.push({
          soft: true,
          text:
            pair[0] +
            " is short by " +
            -pair[2].after +
            " unless " +
            nameList(
              finders.map(function (f) {
                return f.name;
              }),
              "or",
            ) +
            " brings some home tonight.",
        });
        return;
      }
      list.push({
        text: pair[0] + " will run short at dusk by " + -pair[2].after + ".",
        fix: traderHere()
          ? { label: "Trade", goto: "trade" }
          : { label: "Scavenge", goto: "map" },
      });
    });
    var odds = tonightOdds();
    if (odds.level === "bad") {
      list.push({
        text:
          "Night defense " +
          odds.def +
          (odds.exact
            ? " is below the horde (" + odds.threat
            : " is well below the horde (" + hordeRange()) +
          ").",
        fix: { label: "Add guards", goto: "survivors" },
        defense: true,
      });
    }
    return list;
  }

  // Survivors who will be home at dusk tonight from somewhere that has this
  // resource (a Hunter always brings food).
  function bringingHome(res) {
    return alive().filter(function (s) {
      if (s.task !== "Scavenge" || !s.target) return false;
      var loc = findLoc(s.target);
      if (!loc) return false;
      var hasIt =
        loc.loot.indexOf(res) !== -1 ||
        (res === "food" && s.skill === "Hunter");
      if (!hasIt) return false;
      if (s.away) return s.away === 1; // on a long trip, back tonight
      return s.fatigue < B.survivors.tired && canVisit(loc) && loc.travel === 1;
    });
  }

  // A small "fix it" link that jumps to the right tab (see the data-goto handler).
  function fixLink(fix) {
    return (
      '<button type="button" class="link-btn" data-goto="' +
      fix.goto +
      '"' +
      (fix.who ? ' data-who="' + fix.who + '"' : "") +
      ">" +
      fix.label +
      " →</button>"
    );
  }
  // One warning line, with its fix link if it has one. Soft ones are heads-ups.
  function warnItem(w) {
    return (
      '<li class="warn' +
      (w.soft ? " soft" : "") +
      '" title="' +
      esc(w.text) +
      '"><span>' +
      esc(w.text) +
      "</span>" +
      (w.fix ? fixLink(w.fix) : "") +
      "</li>"
    );
  }
  // #endregion [S28] Plan Warnings
  // #endregion [S22] Plan checks

  // #region [S29] Header
  /* 
=============================================================== 
---------- Header ----------
=============================================================== 
*/
  // Display names for each phase. Their colours live in css/style.css (02. Phase themes).
  var PHASE_LABELS = { dawn: "Dawn", day: "Day", dusk: "Dusk", night: "Night" };

  // What each supply is for, in the hover text on its tile (numbers from balance.js).
  function resourceUse(id) {
    var H = B.horde;
    return {
      food: "Everyone at the shelter eats at dusk. Short meals build hunger.",
      water:
        "Everyone at the shelter drinks at dusk. Running short hurts everyone.",
      materials: "Pays for building, repairing and cutting the fence.",
      medicine:
        "Someone on Heal can use 1 on a patient: +" +
        MED.heal.medicine +
        " health, cures sickness, and is a dose for an infected bite. Wound care on Heal is free but only +" +
        MED.heal.woundCare +
        " health.",
      ammo:
        "Guards fire it on their fire orders (Conserve " +
        AM.orders.conserve +
        ", Open fire " +
        AM.orders.open +
        " rounds a night): +" +
        AM.perRound +
        " defense a round, and every round is used up. Gunfire draws more of the dead the next night.",
    }[id];
  }

  // The top bar: day, phase, resources and the tab title.
  function renderHeader() {
    var night = state.phase === "night";
    // The top bar shows the day as a number; the tally marks themselves are on
    // a strip of "wall" at the top of the Today panel.
    var dayText =
      (night ? "Night " : "Day ") + state.day + " of " + state.length;
    var label = $("day-label");
    label.title = dayText;
    label.innerHTML =
      (night ? "Night " : "Day ") +
      "<strong>" +
      state.day +
      '</strong><span class="muted">of ' +
      state.length +
      "</span>";
    var left = state.length - state.day;
    $("wall-tally").innerHTML =
      AT.tallyMarks(state.tallies) +
      '<span class="wall-count">' +
      (left ? left + " to go" : "last day") +
      "</span>";
    $("wall-tally").title = dayText;
    var pill = $("phase-pill");
    pill.textContent = PHASE_LABELS[state.phase] + " phase";
    pill.dataset.phase = state.phase;
    // Re-colours the whole page for the current phase.
    document.documentElement.dataset.phase = state.phase;
    // Each resource: icon, name and amount. A tile turns amber when food or
    // water won't cover tonight's meal, red at zero. During the day a small
    // +/− shows what changed since yesterday morning.
    var need = { food: foodNeeded(), water: waterNeeded() };
    var delta = state.phase === "day" ? state.dayDelta || {} : {};
    $("resources").innerHTML = RESOURCES.map(function (r) {
      var n = state.resources[r.id];
      var tone = n <= 0 ? " out" : need[r.id] && n < need[r.id] ? " low" : "";
      var d = delta[r.id] || 0;
      return (
        '<li class="res-' +
        r.id +
        tone +
        '" title="' +
        esc(
          r.label +
            ": " +
            n +
            (d
              ? " (" +
                (d > 0 ? "+" : "−") +
                Math.abs(d) +
                " since yesterday morning)"
              : "") +
            ". " +
            resourceUse(r.id),
        ) +
        '"><img src="assets/icons/resources/' +
        r.id +
        '.png" alt="" width="24" height="24">' +
        '<span class="res-label">' +
        r.label +
        "</span><strong>" +
        pad(n) +
        "</strong>" +
        (d
          ? '<span class="res-delta ' +
            (d > 0 ? "good" : "bad") +
            '" aria-hidden="true">' +
            (d > 0 ? "+" : "−") +
            Math.abs(d) +
            "</span>"
          : "") +
        "</li>"
      );
    }).join("") +
      // One caption for all the +/− badges, shown only while there are some.
      (RESOURCES.some(function (r) {
        return delta[r.id];
      })
        ? '<li class="res-legend" aria-hidden="true" title="What changed since yesterday morning: dusk, the night and dawn">' +
          '<span class="res-delta good">+</span><span class="res-delta bad">−</span>' +
          '<span class="res-legend-text">since yesterday</span></li>'
        : "");
    document.title = state.shelter + " · Day " + state.day + " — Another Tally";
  }
  // #endregion [S29] Header

  // #region [S30] Side Panel
  /* 
=============================================================== 
---------- Side Panel ----------
=============================================================== 
*/
  function renderSide() {
    // Who is doing what, and what it will actually do.
    $("today-list").innerHTML = alive()
      .map(function (s) {
        var info = taskInfo(s);
        return (
          '<li class="plan-row' +
          (info.level ? " " + info.level : "") +
          '"><span class="plan-name">' +
          esc(s.name) +
          '</span><span class="task-tag' +
          (s.task || s.away ? "" : " none") +
          '">' +
          (s.away ? "Away" : s.task || "No task") +
          (s.repeat
            ? ' <span class="repeat-mark" title="Repeats tomorrow" aria-label="repeats tomorrow">↻</span>'
            : "") +
          '</span><span class="plan-detail">' +
          esc(info.text) +
          "</span></li>"
        );
      })
      .join("");

    // Food and water at dusk: a verdict first (✓ enough, ! enough tonight
    // only, ✕ short), then the sum: have + made − eaten (or drunk, for water).
    var fc = duskForecast();
    function row(id, label, r) {
      var used = id === "water" ? "drunk" : "eaten";
      var tone = r.after < 0 ? "bad" : r.after < r.need ? "warn" : "good";
      var verdict =
        tone === "bad"
          ? "Short by " + -r.after
          : tone === "warn"
            ? pad(r.after) + " left · short tomorrow"
            : pad(r.after) + " left";
      var calcText =
        r.have + " have" + (r.made ? " + " + r.made + " made" : "") + " − " + r.need + " " + used +
        ", before anything scavengers bring home";
      return (
        '<li class="fc-row ' +
        tone +
        '" title="' +
        esc(calcText) +
        '"><img src="assets/icons/resources/' +
        id +
        '.png" alt="" width="22" height="22"><span class="fc-name">' +
        label +
        '</span><span class="fc-verdict"><span class="fc-sym" aria-hidden="true">' +
        { good: "✓", warn: "!", bad: "✕" }[tone] +
        "</span> " +
        verdict +
        '</span><span class="fc-calc" title="Have + made − ' + used + '">' +
        r.have +
        ' have<span class="fc-plus">' +
        (r.made ? " + " + r.made + " made" : "") +
        '</span> <span class="fc-minus">− ' +
        r.need +
        " " +
        used +
        "</span></span></li>"
      );
    }
    $("dusk-forecast").innerHTML =
      '<ul class="forecast">' +
      row("food", "Food", fc.food) +
      row("water", "Water", fc.water) +
      "</ul>";

    // Defense against tonight's horde, with the ammo the guards' fire orders
    // will use (see firePlan).
    var odds = tonightOdds();
    var ready = ammoReady();
    $("tonight").innerHTML =
      '<div class="odds"><span><strong>' +
      pad(odds.def) +
      "</strong> defense</span>" +
      '<span class="muted">vs</span><span><strong>' +
      (odds.exact ? pad(odds.threat) : hordeRange()) +
      "</strong> horde</span></div>" +
      '<p class="odds-label ' +
      odds.level +
      '">' +
      odds.label +
      ' <span class="muted">· ' +
      (odds.exact ? "horde spotted from the lookout · " : "") +
      plural(guards(), "guard") +
      (defenseFinishingToday()
        ? " · counts the " + defenseFinishingToday().name + " finishing at dusk"
        : "") +
      "</span></p>" +
      ammoLine(ready);

    // Things to fix before ending the day. Until the must-fix ones are
    // sorted, End day is greyed out (it still opens the check, so the day
    // can always be ended anyway).
    var warnings = planWarnings();
    // In the footer only two lines fit: with more than two, the first shows
    // and the rest fold into a "+N more" line (css hides .extra down there).
    $("warnings").innerHTML =
      warnings
        .map(function (w, i) {
          var li = warnItem(w);
          return warnings.length > 2 && i > 0 ? li.replace('<li class="warn', '<li class="warn extra') : li;
        })
        .join("") +
      (warnings.length > 2
        ? '<li class="warn warn-more" title="Click End day to see them all"><span>+' +
          (warnings.length - 1) +
          " more to check. End day lists them all.</span></li>"
        : "");
    var mustFix = warnings.filter(function (w) {
      return !w.soft;
    }).length;
    var endBtn = $("end-day");
    endBtn.classList.toggle("needs-fix", mustFix > 0);
    endBtn.textContent = mustFix
      ? "End day · " + plural(mustFix, "thing") + " to check"
      : "End day";

    // A free bed is easy to miss, so it gets a line of its own.
    var free = freeBeds();
    $("bed-note").hidden = free <= 0;
    $("bed-note").innerHTML =
      '<img src="assets/icons/resources/free-bed.png" alt="" width="28" height="28"><span><strong>' +
      plural(free, "free bed") +
      "</strong> · scavengers and some events can bring someone home.</span>";
  }

  // The ammo line under tonight's odds: the rounds the guards' fire orders
  // will use, what they add, and the noise (balance.js [B10b]).
  function ammoLine(ready) {
    var stock = state.resources.ammo;
    var text;
    if (!shooters())
      text = stock
        ? "Nobody on Guard to fire the " + plural(stock, "round") + " in stock."
        : "No ammo, and nobody on Guard to fire it.";
    else if (!ready.rounds)
      text = stock
        ? "The guards are holding fire: quiet, and the ammo keeps."
        : "No ammo: the guards fight hand-to-hand.";
    else
      text =
        "Includes +" +
        ready.defense +
        " from ammo: " +
        plural(ready.rounds, "round") +
        " on the guards' fire orders, all of them used up. " +
        "About " +
        Math.max(1, Math.round(ready.noise)) +
        " more of the dead will come tomorrow for the noise." +
        (ready.short ? " Short " + plural(ready.short, "round") + " of what's ordered." : "");
    if (noiseTonight())
      text += " Earlier gunfire adds " + noiseTonight() + " to tonight's horde.";
    var pips = "";
    for (var i = 0; i < Math.min(ready.rounds, 12); i++)
      pips +=
        '<img src="assets/icons/resources/ammo.png" alt="" width="14" height="14">';
    return (
      '<p class="ammo-line small' +
      (ready.rounds ? "" : " none") +
      '">' +
      (pips ? '<span class="ammo-pips" aria-hidden="true">' + pips + "</span>" : "") +
      "<span>" +
      esc(text) +
      "</span></p>"
    );
  }

  // Tonight's horde as the range it can really be (the estimate, give or take
  // horde.roll), unless a lookout has spotted it exactly.
  function hordeRange() {
    var t = threatTonight();
    return pad(Math.max(0, t - B.horde.roll)) + "–" + pad(t + B.horde.roll);
  }
  // #endregion [S30] Side Panel

  // #region [S31] Tab badges
  /* 
=============================================================== 
---------- Tab badges ----------
=============================================================== 
Small counts on the tabs show where something needs a look.
*/
  function setBadge(id, text, srText, tone) {
    var b = $("badge-" + id);
    b.hidden = !text;
    b.className = "tab-badge" + (tone ? " " + tone : "");
    b.innerHTML = text
      ? esc(String(text)) +
        '<span class="visually-hidden"> ' +
        srText +
        "</span>"
      : "";
  }

  // Updates every tab badge: survivors needing attention, scavengers without a
  // destination, how long the trader stays, and unread log entries.
  function renderBadges() {
    var needs = home().filter(function (s) {
      return (
        taskInfo(s).level === "bad" ||
        s.status === "Injured" ||
        breaking(s) ||
        shownConditions(s).length > 0
      );
    }).length;
    setBadge(
      "survivors",
      needs,
      needs === 1 ? "survivor needs attention" : "survivors need attention",
      "alert",
    );

    var lost = alive().filter(function (s) {
      return s.task === "Scavenge" && !s.target;
    }).length;
    setBadge(
      "map",
      lost,
      lost === 1
        ? "scavenger needs a destination"
        : "scavengers need a destination",
      "alert",
    );

    $("tab-trade").classList.toggle("quiet", !traderHere());
    if (!traderHere()) $("tab-trade").classList.remove("arrived");
    if ($("tab-trade").getAttribute("aria-selected") === "true")
      $("tab-trade").classList.remove("arrived");
    var fresh = $("tab-trade").classList.contains("arrived");
    setBadge(
      "trade",
      traderHere() ? (fresh ? "New" : state.trader.leaves + "d") : "",
      fresh
        ? "trader just arrived"
        : "trader leaves in " + plural(state.trader.leaves, "day"),
      fresh ? "alert" : "",
    );

    if ($("tab-log").getAttribute("aria-selected") === "true") {
      state.logSeen = state.log.length;
    }
    var unseen = state.log.length - state.logSeen;
    setBadge(
      "log",
      unseen > 0 ? unseen : "",
      unseen === 1 ? "new entry" : "new entries",
    );
  }
  // #endregion [S31] Tab badges

  // #region [S32] Base Tab
  /* 
=============================================================== 
---------- Base Tab ----------
=============================================================== 
*/
  // The mark beside each upgrade, and what it means (shown as a key on the Base tab).
  var UPGRADE_MARKS = {
    built: "✓",
    building: "⚒",
    open: "+",
    busy: "…",
    damaged: "!",
    locked: "🔒",
    full: "▢",
    excluded: "✕",
  };
  var UPGRADE_MARK_LABELS = {
    built: "Built",
    building: "Being built",
    open: "Can build",
    busy: "Waiting for this facility's current job",
    damaged: "Damaged",
    locked: "Needs another upgrade first",
    full: "No room left",
    excluded: "Lost to its either/or partner",
  };
  function marksKey() {
    return (
      '<p class="marks-key small muted">' +
      Object.keys(UPGRADE_MARKS)
        .map(function (k) {
          return (
            '<span class="up-' +
            k +
            '"><span class="up-mark" aria-hidden="true">' +
            UPGRADE_MARKS[k] +
            "</span> " +
            UPGRADE_MARK_LABELS[k] +
            "</span>"
          );
        })
        .join("") +
      "</p>"
    );
  }

  // Icons for the roof, yard and basement, on the room summary and on every
  // upgrade that takes a slot there.
  var SPACE_ICONS = { roof: "🏠", yard: "🌳", basement: "🧱" };

  // One row in a facility's upgrade list: its name, what it gives, its facts
  // as icons (days of work, cost, room it takes), why it can't be built yet
  // (if it can't), and a Build, Repair or Dismantle button.
  function upgradeRow(u) {
    var st = upgradeState(u);
    // One symbol per state, explained by the key under the room summary
    // (UPGRADE_MARKS). The Build buttons use the same ⚒ as work in progress.
    var marks = UPGRADE_MARKS;
    var tags = [];
    if (u.excludes && st.status !== "excluded" && st.status !== "built")
      tags.push({
        text:
          "⇄ Either/or: " +
          u.excludes
            .map(function (id) {
              return UPGRADES[id].name;
            })
            .join(", "),
        cls: "either",
      });
    var button = "";
    var notBuilt = !isBuilt(u.id);
    if (
      st.status === "open" ||
      st.status === "busy" ||
      st.status === "damaged"
    ) {
      var repair = st.status === "damaged";
      var cost = upgradeCost(u, repair);
      var short = cost - state.resources.materials;
      var blocked =
        st.status === "busy" ||
        short > 0 ||
        (repair && facility(u.facility).building);
      button =
        '<button class="btn btn-sm up-btn" type="button" data-sound="none" data-upgrade="' +
        u.id +
        '"' +
        (repair ? ' data-repair="1"' : "") +
        (blocked ? " disabled" : "") +
        ' aria-label="' +
        (repair ? "Repair " : "Build ") +
        u.name +
        ", " +
        plural(cost, "material") +
        ", " +
        plural(buildDays(u, repair), "builder-day") +
        '"><span aria-hidden="true">⚒</span> ' +
        (repair ? "Repair" : "Build") +
        ' · <img src="assets/icons/resources/materials.png" alt="" width="16" height="16"> ' +
        cost +
        "</button>";
      if (short > 0 && st.status !== "busy")
        st = {
          status: st.status,
          reason:
            (st.reason ? st.reason + " " : "") +
            "Need " +
            short +
            " more materials.",
        };
    }
    // Built (or damaged) upgrades can be torn down for some materials back.
    if (st.status === "built" || st.status === "damaged") {
      var ds = dismantleState(u);
      button +=
        '<button class="btn btn-sm btn-quiet up-dismantle" type="button" data-sound="none" data-dismantle="' +
        u.id +
        '"' +
        (ds.ok ? "" : ' disabled title="' + esc(ds.reason) + '"') +
        ' aria-label="Dismantle ' +
        u.name +
        (ds.ok
          ? ", get back " + plural(ds.refund, "material")
          : ". " + esc(ds.reason)) +
        '">Dismantle</button>';
    }
    return (
      '<li class="up up-' +
      st.status +
      '"' +
      (u.space ? ' data-space="' + u.space + '"' : "") +
      '><span class="up-mark" aria-hidden="true">' +
      marks[st.status] +
      '</span><span class="up-text"><strong>' +
      u.name +
      "</strong>" +
      (tags.length
        ? ' <span class="up-tags">' +
          tags
            .map(function (t) {
              return (
                '<span class="chip ' + t.cls + '">' + esc(t.text) + "</span>"
              );
            })
            .join("") +
          "</span>"
        : "") +
      '<span class="up-effect">' +
      u.effect +
      "</span>" +
      upgradeFacts(u, st, notBuilt && !button && st.status !== "building") +
      (st.reason ? '<span class="up-why">' + esc(st.reason) + "</span>" : "") +
      '<span class="visually-hidden"> (' +
      st.status +
      ")</span></span>" +
      (button ? '<span class="up-actions">' + button + "</span>" : "") +
      "</li>"
    );
  }

  // The icon row under an upgrade's effect: ⏳ days of work (or days left),
  // the cost when there's no Build button to show it, and the room it takes.
  function upgradeFacts(u, st, showCost) {
    var facts = [];
    var job = facility(u.facility).building;
    if (st.status === "building" && job) {
      facts.push({
        icon: "⏳",
        text: plural(job.left, "day") + " left",
        tip: "Builder-days of work left",
      });
    } else if (!isBuilt(u.id)) {
      facts.push({
        icon: "⏳",
        text: plural(buildDays(u), "day"),
        tip:
          "Days of work for one builder. More builders on Build finish it sooner.",
      });
    }
    if (showCost)
      facts.push({
        img: "materials",
        text: String(upgradeCost(u)),
        tip: "Costs " + plural(upgradeCost(u), "material"),
      });
    if (u.space) {
      var used = spaceUsers(u.space).length;
      facts.push({
        icon: SPACE_ICONS[u.space],
        text: SPACES[u.space].label,
        tip:
          "Takes a " +
          SPACES[u.space].label.toLowerCase() +
          " slot (" +
          used +
          " of " +
          SPACES[u.space].slots +
          " used)",
        cls: "space-fact",
      });
    }
    if (!facts.length) return "";
    return (
      '<span class="up-facts">' +
      facts
        .map(function (f) {
          return (
            '<span class="up-fact' +
            (f.cls ? " " + f.cls : "") +
            '" title="' +
            esc(f.tip) +
            '">' +
            (f.img
              ? '<img src="assets/icons/resources/' +
                f.img +
                '.png" alt="" width="14" height="14">'
              : '<span aria-hidden="true">' + f.icon + "</span>") +
            " " +
            esc(f.text) +
            '<span class="visually-hidden">: ' +
            esc(f.tip) +
            "</span></span>"
          );
        })
        .join("") +
      "</span>"
    );
  }

  // One facility card: what's built, the job in progress, and every upgrade.
  function facilityCard(f) {
    var count = builtCount(f);
    var job = f.building;
    var progress = "";
    if (job) {
      var done = job.total - job.left;
      var ju = UPGRADES[job.id];
      progress =
        '<div class="build-progress"><div class="row small"><span>' +
        (job.repair ? "Repairing" : "Building") +
        " <strong>" +
        ju.name +
        "</strong></span><span>" +
        done +
        " of " +
        plural(job.total, "day") +
        '</span></div><span class="meter" role="progressbar" aria-label="Build progress" aria-valuemin="0" aria-valuemax="' +
        job.total +
        '" aria-valuenow="' +
        done +
        '"><span style="width:' +
        Math.round((done / job.total) * 100) +
        '%"></span></span>' +
        jobNote(job) +
        "</div>";
    }
    return (
      '<article class="card facility' +
      (count ? "" : " unbuilt") +
      (count === f.upgrades.length ? " maxed" : "") +
      '">' +
      '<img class="fac-art" src="' +
      AT.artSrc(f.img) +
      '" alt="">' +
      '<div class="row"><h3>' +
      f.name +
      '</h3><span class="fac-level">' +
      (count ? count + " of " + f.upgrades.length + " built" : "Not built") +
      "</span></div>" +
      '<p class="fac-current">' +
      (count
        ? esc(f.desc) + "."
        : '<span class="muted">' +
          esc(AT.balance.fillText(f.none)) +
          "</span>") +
      "</p>" +
      progress +
      upgradeList(f) +
      (state.showBuildTree ? "" : lockedNote(f)) +
      "</article>"
    );
  }

  // Under a job's progress bar: when it'll be done with today's builders,
  // or why it won't move.
  function jobNote(job) {
    if (!builders().length)
      return '<p class="fac-note bad">Stalled. Put someone rested on Build.</p>';
    var plan = buildPlan();
    var work = plan.work[job.id] || 0;
    var crew = plural(builders().length, "builder");
    if (plan.done[job.id])
      return '<p class="fac-note good">Done at dusk today (' + crew + ").</p>";
    if (!work) {
      var first = jobQueue()[0];
      return (
        '<p class="fac-note">In line behind the ' +
        esc(first.u.name) +
        ". About " +
        plural(daysUntilDone(job.id), "day") +
        " with " +
        crew +
        ".</p>"
      );
    }
    return (
      '<p class="fac-note">+' +
      work +
      " today · about " +
      plural(daysUntilDone(job.id), "day") +
      " with " +
      crew +
      ".</p>"
    );
  }

  // The upgrade list: what's built first, then anything damaged or being
  // built, then what can be built next. With the full build tree showing (the
  // Base tab's toggle), the rest follows: needs something first, and, folded
  // away at the bottom, upgrades the run can no longer have (lost to an
  // either/or pick, no room left, or needing one of those).
  var UPGRADE_ORDER = [
    "built",
    "damaged",
    "building",
    "open",
    "busy",
    "locked",
  ];
  // Statuses shown with the full tree hidden: built, and what's next.
  var ALWAYS_SHOWN = ["built", "damaged", "building", "open", "busy"];
  function upgradeList(f) {
    var shown = [],
      gone = [];
    var open = Boolean(state.showBuildTree);
    f.upgrades.forEach(function (u) {
      if (!open) {
        if (ALWAYS_SHOWN.indexOf(upgradeState(u).status) !== -1) shown.push(u);
      } else if (outOfReach(u)) gone.push(u);
      else shown.push(u);
    });
    if (!shown.length && !gone.length) return "";
    shown.sort(function (a, b) {
      return (
        UPGRADE_ORDER.indexOf(upgradeState(a).status) -
        UPGRADE_ORDER.indexOf(upgradeState(b).status)
      );
    });
    return (
      '<ul class="upgrade-list">' +
      shown.map(upgradeRow).join("") +
      "</ul>" +
      (gone.length
        ? '<details class="upgrades-gone"><summary>No longer available (' +
          gone.length +
          ')</summary><ul class="upgrade-list">' +
          gone.map(upgradeRow).join("") +
          "</ul></details>"
        : "")
    );
  }
  // With the full tree hidden: a link to the upgrades that need something
  // built first, so the player knows there's more.
  function lockedNote(f) {
    var later = f.upgrades.filter(function (u) {
      return upgradeState(u).status === "locked" && !outOfReach(u);
    }).length;
    if (!later) return "";
    return (
      '<button type="button" class="link-btn fac-ready" data-build-tree="open">+ ' +
      plural(later, "more upgrade") +
      " later in the tree</button>"
    );
  }

  // True for an upgrade this run can't get any more: its either/or partner
  // was chosen, its space is full, or it needs something that's out of reach.
  function outOfReach(u, seen) {
    seen = seen || {};
    if (seen[u.id]) return false;
    seen[u.id] = true;
    var st = upgradeState(u).status;
    if (st === "excluded" || st === "full") return true;
    if (st !== "locked") return false;
    var needGone = (u.needs || []).some(function (id) {
      return !isBuilt(id) && outOfReach(UPGRADES[id], seen);
    });
    var anyGone =
      u.needsAny &&
      u.needsAny.every(function (id) {
        return !isBuilt(id) && outOfReach(UPGRADES[id], seen);
      });
    return needGone || Boolean(anyGone);
  }

  // How full the roof, yard and basement are, for the top of the Base tab.
  // Hovering (or focusing, or tapping) one highlights every upgrade using it,
  // and the ones that could, on the cards below (see highlightSpace).
  function spacesSummary() {
    return (
      '<ul class="spaces" aria-label="Room in the shelter">' +
      Object.keys(SPACES)
        .map(function (k) {
          var users = spaceUsers(k);
          var full = users.length >= SPACES[k].slots;
          var who = users.length
            ? users
                .map(function (u) {
                  return u.name;
                })
                .join(", ")
            : "Empty";
          return (
            '<li class="space' +
            (full ? " full" : "") +
            (spaceHl === k ? " on" : "") +
            '" tabindex="0" role="button" aria-pressed="' +
            (spaceHl === k) +
            '" data-space-key="' +
            k +
            '" title="' +
            esc(who + " · hover or tap to highlight on the cards") +
            '"><span class="space-icon" aria-hidden="true">' +
            SPACE_ICONS[k] +
            "</span><strong>" +
            SPACES[k].label +
            "</strong> " +
            users.length +
            " of " +
            SPACES[k].slots +
            '<span class="visually-hidden">: ' +
            esc(who) +
            "</span>" +
            '<span class="space-slots" aria-hidden="true">' +
            Array.apply(null, Array(SPACES[k].slots))
              .map(function (_, i) {
                return (
                  '<span class="' + (i < users.length ? "on" : "") + '"></span>'
                );
              })
              .join("") +
            "</span></li>"
          );
        })
        .join("") +
      "</ul>"
    );
  }

  // ---------- Signal for the convoy ----------
  // Every checkpoint choice in story.js that sets the "signal" flag (signal
  // fire, radio, flare) is offered here too, from the first checkpoint's day
  // (the broadcast) until the last day. Without this the roof checkpoint was
  // the only chance, and a run short on materials that morning lost the
  // convoy ending for good.
  var SIGNALS = [];
  AT.STORY.checkpoints.forEach(function (cp) {
    (cp.choices || []).forEach(function (c) {
      if (c.flag === "signal") SIGNALS.push({ title: cp.title, choice: c });
    });
  });
  // True once the convoy has been announced (the first checkpoint's day).
  function convoyKnown() {
    if (!SIGNALS.length) return false;
    var first = Math.min.apply(
      null,
      AT.STORY.checkpoints.map(function (cp) {
        return AT.STORY.checkpointDay(cp, state.length);
      }),
    );
    return state.day >= first;
  }
  // The card at the top of the Base tab: what's ready, or the ways to signal.
  function signalCard() {
    if (!convoyKnown()) return "";
    var ready = Boolean(state.flags.signal);
    var lastDay = state.day >= state.length;
    return (
      '<article class="card signal-card' +
      (ready ? " ready" : "") +
      '"><div class="row"><h3>Signal for the convoy</h3><span class="fac-level">' +
      (lastDay
        ? "Tonight"
        : "Day " +
          state.length +
          " · " +
          plural(state.length - state.day, "day") +
          " left") +
      "</span></div>" +
      (ready
        ? '<p class="good">✓ Ready. ' +
          esc(storyText(state.signalNote || "A signal is set on the roof.")) +
          "</p>"
        : "<p>The convoy comes on the last night. Without a signal on the roof, it won't stop. " +
          "You can set one up any day before then.</p>" +
          '<div class="signal-choices">' +
          SIGNALS.map(function (sg, i) {
            var c = sg.choice;
            var ok = choiceOk(c);
            return (
              '<button class="event-choice" type="button" data-sound="none" data-signal="' +
              i +
              '"' +
              (ok ? "" : " disabled") +
              "><strong>" +
              esc(storyText(c.label)) +
              "</strong><span>" +
              choiceNote(c) +
              (ok ? "" : " — not available") +
              "</span></button>"
            );
          }).join("") +
          "</div>") +
      "</article>"
    );
  }
  // Setting up a signal from the Base tab: pay for it and remember it.
  $("panel-base").addEventListener("click", function (e) {
    var btn = e.target.closest("[data-signal]");
    if (!btn || btn.disabled || state.flags.signal) return;
    var sg = SIGNALS[Number(btn.dataset.signal)];
    var c = sg && sg.choice;
    if (!c || !choiceOk(c)) return;
    Object.keys(c.cost || {}).forEach(function (k) {
      changeSupply(k, -c.cost[k]);
    });
    state.flags.signal = true;
    state.signalNote = c.outcome;
    actionSounds(c.sounds || ["buildingHammering"]);
    addLog("base", storyText(c.outcome), "good");
    toast("The convoy signal is ready.");
    renderAll();
  });

  // Beds used, at the top of the Base tab between the shelter's name and the
  // build tree button: amber when full, red when there aren't enough.
  function baseStats() {
    var used = alive().length,
      beds = bedCount();
    var tone = used > beds ? "bad" : used === beds ? "warn" : "good";
    var note =
      used > beds
        ? "Not enough beds"
        : used === beds
          ? "Full · no room for newcomers"
          : plural(beds - used, "free bed");
    return (
      '<div class="stat-tile ' + tone + '" title="Everyone needs a bed. Newcomers can only join if there\'s a free one; too few beds costs morale.">' +
      '<span class="stat-label">Beds used</span>' +
      '<strong class="stat-value">' + used + " / " + beds + "</strong>" +
      '<span class="stat-note">' + note + "</span></div>"
    );
  }

  // The Base tab: shelter summary, room left, and one card per facility.
  function renderBase() {
    var p = $("panel-base");
    var anyBuilt = state.facilities.some(function (f) {
      return builtCount(f) > 0;
    });
    p.innerHTML =
      '<div class="panel-head"><h2>' +
      esc(state.shelter) +
      "</h2>" +
      baseStats() +
      // Shows or hides every upgrade that isn't built yet (hidden by default).
      '<button type="button" class="btn btn-sm build-tree-toggle" id="build-tree-toggle" data-build-tree="toggle" data-sound="menu" aria-expanded="' +
      Boolean(state.showBuildTree) +
      '">' +
      (state.showBuildTree
        ? "Hide full build tree"
        : "Show full build tree") +
      "</button></div>" +
      signalCard() +
      spacesSummary() +
      (state.showBuildTree
        ? legendOpen("base") + "<summary>Key</summary>" + marksKey() + "</details>"
        : "") +
      (anyBuilt
        ? ""
        : state.showBuildTree
          ? '<p class="card base-intro">Nothing is built yet. Each facility has a handful of upgrades. ' +
            "Some need others first, some are either/or, and some take room on the roof, in the yard or in the basement, " +
            "so you can't have everything. Pay the materials, then someone on Build works on it until it's done.</p>"
          : '<p class="card base-intro">Nothing is built yet. Each card shows what you can build now. ' +
            "Press <strong>Show full build tree</strong> to see what those lead to.</p>") +
      '<div class="grid-3">' +
      state.facilities.map(facilityCard).join("") +
      "</div>";
    // A space tapped (pinned) before this redraw stays highlighted.
    highlightSpace(spaceHl);
  }

  // The full build tree toggle, and the "+N more upgrades later" links on the cards.
  $("panel-base").addEventListener("click", function (e) {
    var t = e.target.closest("[data-build-tree]");
    if (!t) return;
    state.showBuildTree = t.dataset.buildTree === "open" ? true : !state.showBuildTree;
    renderBase();
    var again = $("build-tree-toggle");
    if (again) again.focus();
  });

  // ---------- Space highlight ----------
  // spaceHl: the space pinned by a click or tap (stays on through redraws).
  // Hovering or focusing a space shows it for as long as the pointer is there.
  var spaceHl = null;
  // Marks every upgrade row for a space: hl-use (built, being built or
  // damaged there), hl-could (would take a slot there) and hl-dim (the rest).
  // Pass null to clear.
  function highlightSpace(key) {
    var p = $("panel-base");
    p.classList.toggle("space-hl", Boolean(key));
    p.querySelectorAll(".up").forEach(function (row) {
      var here = Boolean(key) && row.dataset.space === key;
      var using =
        here &&
        (row.classList.contains("up-built") ||
          row.classList.contains("up-building") ||
          row.classList.contains("up-damaged"));
      row.classList.toggle("hl-use", using);
      row.classList.toggle("hl-could", here && !using);
      row.classList.toggle("hl-dim", Boolean(key) && !here);
    });
    p.querySelectorAll(".facility").forEach(function (card) {
      card.classList.toggle(
        "hl-dim",
        Boolean(key) && !card.querySelector('.up[data-space="' + key + '"]'),
      );
    });
  }
  $("panel-base").addEventListener("mouseover", function (e) {
    var sp = e.target.closest("[data-space-key]");
    if (sp) highlightSpace(sp.dataset.spaceKey);
  });
  $("panel-base").addEventListener("mouseout", function (e) {
    var sp = e.target.closest("[data-space-key]");
    if (sp && !sp.contains(e.relatedTarget)) highlightSpace(spaceHl);
  });
  $("panel-base").addEventListener("focusin", function (e) {
    var sp = e.target.closest("[data-space-key]");
    if (sp) highlightSpace(sp.dataset.spaceKey);
  });
  $("panel-base").addEventListener("focusout", function (e) {
    if (e.target.closest("[data-space-key]")) highlightSpace(spaceHl);
  });
  // A click, tap, Enter or Space pins the highlight (again to unpin).
  function toggleSpacePin(key) {
    spaceHl = spaceHl === key ? null : key;
    renderBase();
    var again = $("panel-base").querySelector('[data-space-key="' + key + '"]');
    if (again) again.focus();
  }
  $("panel-base").addEventListener("click", function (e) {
    var sp = e.target.closest("[data-space-key]");
    if (sp) toggleSpacePin(sp.dataset.spaceKey);
  });
  $("panel-base").addEventListener("keydown", function (e) {
    var sp = e.target.closest("[data-space-key]");
    if (!sp || (e.key !== "Enter" && e.key !== " ")) return;
    e.preventDefault();
    toggleSpacePin(sp.dataset.spaceKey);
  });

  // Build and Repair buttons ask first (cost, days, room, and what an
  // either/or pick rules out). With nobody on Build, the "Who builds this?"
  // picker asks instead, with the same facts.
  $("panel-base").addEventListener("click", function (e) {
    var tear = e.target.closest("[data-dismantle]");
    if (tear && !tear.disabled) {
      actionSounds(["menu"]);
      openDismantleConfirm(UPGRADES[tear.dataset.dismantle]);
      return;
    }
    var btn = e.target.closest("[data-upgrade]");
    if (!btn || btn.disabled) return;
    var u = UPGRADES[btn.dataset.upgrade];
    var repair = Boolean(btn.dataset.repair);
    actionSounds(["menu"]);
    if (builders().length) openBuildConfirm(u, repair);
    else openBuildPicker(u, repair);
  });

  // The facts about a build, for the confirm and the builder picker.
  function buildFacts(u, repair) {
    var cost = upgradeCost(u, repair);
    var facts = [
      "Costs " +
        plural(cost, "material") +
        " (you have " +
        state.resources.materials +
        ", " +
        (state.resources.materials - cost) +
        " left after).",
      "Takes " +
        plural(buildDays(u, repair), "builder-day") +
        ": " +
        plural(buildDays(u, repair), "day") +
        " for one rested survivor on Build, less with more of them." +
        (inProgress().length && !repair
          ? " Builders finish the " +
            nameList(
              jobQueue().map(function (q) {
                return q.u.name;
              }),
            ) +
            " first."
          : ""),
    ];
    if (!repair && u.space) {
      var used = spaceUsers(u.space).length;
      facts.push(
        "Uses a " +
          SPACES[u.space].label.toLowerCase() +
          " slot (" +
          (used + 1) +
          " of " +
          SPACES[u.space].slots +
          " after this).",
      );
    }
    if (!repair && u.excludes) {
      var lost = u.excludes.filter(function (id) {
        return !isBuilt(id);
      });
      if (lost.length)
        facts.push(
          "Either/or: the " +
            nameList(
              lost.map(function (id) {
                return UPGRADES[id].name;
              }),
              "and",
            ) +
            " can't be built for the rest of the run.",
        );
    }
    return facts;
  }
  // The build confirm pop-up also asks before dismantling (mode "dismantle").
  var confirmFor = null;
  function openBuildConfirm(u, repair) {
    confirmFor = { u: u, mode: repair ? "repair" : "build" };
    $("build-confirm").classList.remove("dismantle");
    $("buildc-kicker").textContent = "Before you build";
    $("buildc-title").textContent =
      (repair ? "Repair" : "Build") + " the " + u.name + "?";
    $("buildc-effect").textContent = repair ? "Damaged in a breach." : u.effect;
    $("buildc-facts").innerHTML = buildFacts(u, repair)
      .map(function (t) {
        return (
          "<li" +
          (/^Either\/or/.test(t) ? ' class="either"' : "") +
          ">" +
          esc(t) +
          "</li>"
        );
      })
      .join("");
    $("buildc-go").textContent = repair ? "Repair it" : "Build it";
    $("build-confirm").showModal();
    $("buildc-go").focus();
  }
  $("buildc-go").addEventListener("click", function () {
    var c = confirmFor;
    confirmFor = null;
    $("build-confirm").close();
    if (!c) return;
    if (c.mode === "dismantle") dismantle(c.u);
    else startWork(c.u, c.mode === "repair");
  });
  $("buildc-cancel").addEventListener("click", function () {
    confirmFor = null;
    $("build-confirm").close();
  });

  // Materials are paid now; the work finishes after buildDays(u) days with someone on Build.
  function startWork(u, repair) {
    var f = facility(u.facility);
    var st = upgradeState(u).status;
    if (repair ? st !== "damaged" || f.building : st !== "open") return;
    var cost = upgradeCost(u, repair);
    if (state.resources.materials < cost) return;
    state.resources.materials -= cost;
    // Hammering, stacked with a sound for what is being built.
    actionSounds(["buildingHammering", [f.sound, 250]]);
    var days = buildDays(u, repair);
    state.jobSeq += 1;
    f.building = {
      id: u.id,
      left: days,
      total: days,
      repair: Boolean(repair),
      started: state.jobSeq, // builders work the oldest job first (see buildPlan)
    };
    addLog(
      "base",
      "Work started " +
        (repair ? "repairing" : "on") +
        " the " +
        u.name +
        " (" +
        plural(days, "day") +
        ").",
    );
    toast(
      "Work started " + (repair ? "repairing" : "on") + " the " + u.name + ".",
    );
    renderAll();
  }

  // #region [S32b] Dismantling
  /*
---------- Dismantling ----------
A built upgrade can be torn down for part of its materials back
(facilities.dismantleShare, less if it's damaged). It frees its room on the
roof, yard or basement, and its either/or partner can be built again. It
can't come down while another upgrade needs it, or if the group would be
left without enough beds.
*/
  // { ok, reason, refund } for tearing an upgrade down.
  function dismantleState(u) {
    var F = B.facilities;
    var damaged = isDamaged(u.id);
    var refund = Math.floor(
      u.cost * (damaged ? F.damagedDismantleShare : F.dismantleShare),
    );
    var out = { ok: false, reason: "", refund: refund };
    if (!isBuilt(u.id) || isBuilding(u.id)) {
      out.reason = "Only finished upgrades can be dismantled.";
      return out;
    }
    // Anything built (or being built) that needs this one keeps it standing.
    var needers = Object.keys(UPGRADES)
      .map(function (id) {
        return UPGRADES[id];
      })
      .filter(function (o) {
        if (o.id === u.id || !(isBuilt(o.id) || isBuilding(o.id))) return false;
        if ((o.needs || []).indexOf(u.id) !== -1) return true;
        return (
          o.needsAny &&
          o.needsAny.indexOf(u.id) !== -1 &&
          !o.needsAny.some(function (id) {
            return id !== u.id && isBuilt(id);
          })
        );
      });
    if (needers.length) {
      out.reason =
        "The " +
        nameList(
          needers.map(function (o) {
            return o.name;
          }),
        ) +
        " need" +
        (needers.length === 1 ? "s" : "") +
        " it. Dismantle " +
        (needers.length === 1 ? "that" : "those") +
        " first.";
      return out;
    }
    // Nobody sleeps on the floor because of a teardown.
    var sleeps = (!damaged && u.gives.sleeps) || 0;
    if (sleeps && bedCount() - sleeps < alive().length) {
      out.reason =
        "Everyone needs a bed: " +
        plural(alive().length, "survivor") +
        ", " +
        plural(bedCount() - sleeps, "bed") +
        " after.";
      return out;
    }
    out.ok = true;
    return out;
  }

  // Asks before tearing an upgrade down: what comes back, what's lost, and
  // what it opens up again.
  function openDismantleConfirm(u) {
    var ds = dismantleState(u);
    if (!ds.ok) return;
    confirmFor = { u: u, mode: "dismantle" };
    var facts = [
      "Gives back " +
        plural(ds.refund, "material") +
        (isDamaged(u.id) ? " (less, as it's damaged)." : "."),
    ];
    if (!isDamaged(u.id)) facts.push("You lose: " + u.effect);
    if (u.space)
      facts.push(
        "Frees a " +
          SPACES[u.space].label.toLowerCase() +
          " slot (" +
          (spaceUsers(u.space).length - 1) +
          " of " +
          SPACES[u.space].slots +
          " used after).",
      );
    (u.excludes || []).forEach(function (id) {
      facts.push("Either/or: the " + UPGRADES[id].name + " can be built again.");
    });
    facts.push(
      "Building it again later costs " +
        plural(upgradeCost(u), "material") +
        " and " +
        plural(buildDays(u), "builder-day") +
        ".",
    );
    $("build-confirm").classList.add("dismantle");
    $("buildc-kicker").textContent = "Tear it down";
    $("buildc-title").textContent = "Dismantle the " + u.name + "?";
    $("buildc-effect").textContent = facility(u.facility).name + ".";
    $("buildc-facts").innerHTML = facts
      .map(function (t) {
        return (
          "<li" +
          (/^Either\/or/.test(t) ? ' class="either"' : "") +
          ">" +
          esc(t) +
          "</li>"
        );
      })
      .join("");
    $("buildc-go").textContent = "Dismantle it";
    $("build-confirm").showModal();
    $("buildc-cancel").focus(); // the safe choice has focus
  }

  // Tears an upgrade down: materials back, its room freed, and it's off the
  // built (and damaged) lists, so anything it ruled out is open again.
  function dismantle(u) {
    var ds = dismantleState(u);
    if (!ds.ok) return;
    var f = facility(u.facility);
    f.built.splice(f.built.indexOf(u.id), 1);
    var d = f.damaged.indexOf(u.id);
    if (d !== -1) f.damaged.splice(d, 1);
    if (ds.refund) state.resources.materials += ds.refund;
    actionSounds(["woodSplitting", ["rustyMetal", 300]]);
    addLog(
      "base",
      "Dismantled the " +
        u.name +
        (ds.refund
          ? " and got " + plural(ds.refund, "material") + " back."
          : "."),
    );
    toast(
      "The " +
        u.name +
        " is down." +
        (ds.refund ? " +" + plural(ds.refund, "material") + "." : ""),
    );
    renderAll();
  }
  // #endregion [S32b] Dismantling

  // #region [S33] Builder picker
  // ---------- Builder picker ----------
  var buildFor = null;
  // Opens the "Who builds this?" pop-up for an upgrade when nobody is on Build.
  function openBuildPicker(u, repair) {
    buildFor = { u: u, repair: repair };
    $("build-title").textContent =
      "Who " + (repair ? "repairs" : "builds") + " the " + u.name + "?";
    $("build-text").textContent =
      "No one is on Build. Choose a survivor to do the build action tonight, or keep choosing things to build. " +
      facility(u.facility).name +
      ". " +
      buildFacts(u, repair).join(" ");
    $("build-dialog").showModal();
  }

  // Pick a survivor: starts the work and goes to the Survivors tab to put
  // someone on Build.
  $("build-pick").addEventListener("click", function () {
    if (!buildFor) return;
    var job = buildFor;
    buildFor = null;
    $("build-dialog").close();
    startWork(job.u, job.repair);
    selectTab($("tab-survivors"), true);
    toast("Work started on the " + job.u.name + ". Put someone on Build to work on it tonight.");
  });
  // Keep choosing things to build: starts the work (and pays for it) with
  // nobody on Build yet. The next Build button asks again, until someone is on Build.
  $("build-later").addEventListener("click", function () {
    if (!buildFor) return;
    var job = buildFor;
    buildFor = null;
    $("build-dialog").close();
    startWork(job.u, job.repair);
    toast(
      "Work started " + (job.repair ? "repairing" : "on") + " the " + job.u.name +
        ". Nobody is on Build yet, so it won't move until someone is.",
    );
  });
  // Cancel closes the picker without building.
  $("build-cancel").addEventListener("click", function () {
    buildFor = null;
    $("build-dialog").close();
  });
  // #endregion [S33] Builder picker
  // #endregion [S32] Base Tab

  // #region [S34] Survivors Tab
  /* 
=============================================================== 
---------- Survivors Tab ----------
=============================================================== 
*/
  // One stat bar. Every bar reads "full is good"; low values turn amber, then red.
  function statRow(label, value, tip) {
    var tone = value < 30 ? " low" : value < 60 ? " mid" : "";
    return (
      '<span title="' +
      tip +
      '">' +
      label +
      '</span><span class="meter' +
      tone +
      '" aria-hidden="true"><span style="width:' +
      value +
      '%"></span></span>' +
      '<output aria-label="' +
      label +
      '">' +
      pad(value) +
      "</output>"
    );
  }

  // Short hints shown when hovering a task button.
  var TASK_HINTS = {
    Rest: "Recover fatigue and morale",
    Scavenge: "Search a location on the map",
    Build: "Work on a facility",
    Guard: "Add night defense, and fire ammo on their fire order",
    Cook: "Cook a hot meal that lifts everyone's morale",
    Heal: "Treat someone: free wound care, or medicine for infection and sickness",
    Talk: "Spend the day with someone who needs it",
  };

  // The Survivors tab: a card per survivor with their stats, task buttons and
  // what their task will do, plus a "Free bed" card when there's room.
  function renderSurvivors() {
    var list = alive();
    var free = bedCount() - list.length;
    var p = $("panel-survivors");
    // Survivors still without a task who had one yesterday: one button gives
    // them all yesterday's task back.
    var same = list.filter(function (s) {
      return !s.task && !s.away && s.lastTask;
    });
    var idle = list.filter(function (s) {
      return !s.task && !s.away;
    }).length;
    p.innerHTML =
      '<div class="panel-head"><h2>Survivors</h2><p class="muted">' +
      plural(list.length, "survivor") +
      (free > 0
        ? ' · <span class="bed-chip"><img src="assets/icons/resources/free-bed.png" alt="" width="20" height="20">' +
          plural(free, "free bed") +
          "</span>"
        : " · no free beds") +
      (idle
        ? ' · <strong class="need-task">' +
          idle +
          " still need" +
          (idle === 1 ? "s" : "") +
          " a task</strong>"
        : "") +
      "</p>" +
      (same.length
        ? '<button type="button" class="btn btn-sm" data-same-tasks data-sound="menu">↻ Same as yesterday for ' +
          plural(same.length, "survivor") +
          "</button>"
        : "") +
      "</div>" +
      '<div class="grid-3">' +
      list
        .map(function (s) {
          var injured = s.status !== "Healthy";
          var tired = s.fatigue >= B.survivors.tired;
          var info = taskInfo(s);
          return (
            '<article class="card survivor' +
            (!s.task && !s.away ? " no-task" : "") +
            '">' +
            '<div class="top"><img class="avatar portrait" src="assets/images/people/survivor-' +
            s.avatar +
            '.png" alt="">' +
            "<div><h3>" +
            esc(s.name) +
            '</h3><div class="tags">' +
            tipChip("Skill", s.skill, AT.SKILLS[s.skill]) +
            tipChip("Trait", s.trait, AT.TRAITS[s.trait]) +
            "</div></div>" +
            statusBadge(s) +
            "</div>" +
            tiredAlert(s) +
            conditionChips(s) +
            '<div class="stats">' +
            statRow("Health", s.health, "At 0 they die.") +
            statRow(
              "Fed",
              100 - s.hunger,
              "Drops when food runs short. Near empty, they starve.",
            ) +
            statRow(
              "Rested",
              100 - s.fatigue,
              "Drops with work. Below " +
                (100 - B.survivors.tired) +
                ", they can't scavenge, guard or build.",
            ) +
            statRow(
              "Morale",
              s.morale,
              "Too low and they won't scavenge or guard, and may walk out.",
            ) +
            "</div>" +
            '<div class="task-head"><p class="task-label" id="task-label-' +
            s.id +
            '">Task today' +
            (!s.task && !s.away
              ? ' <span class="need-task">Pick one</span>'
              : "") +
            (s.lastTask && !s.away
              ? ' <span class="muted small">· yesterday: ' +
                s.lastTask +
                "</span>"
              : "") +
            "</p>" +
            // Repeat keeps today's task (and destination) for tomorrow too.
            '<label class="repeat-toggle" title="Keep this task tomorrow instead of picking again">' +
            '<input type="checkbox" data-repeat="' +
            s.id +
            '"' +
            (s.repeat ? " checked" : "") +
            '> <span aria-hidden="true">↻</span> Repeat</label></div>' +
            '<div class="task-picker" role="group" aria-labelledby="task-label-' +
            s.id +
            '">' +
            TASKS.map(function (t) {
              return (
                '<button type="button" class="task-btn" data-who="' +
                s.id +
                '" data-set-task="' +
                t +
                '" data-sound="' +
                TASK_SOUNDS[t] +
                '" aria-pressed="' +
                (t === s.task) +
                '"' +
                // Tasks are locked while the survivor is away on a trip, and
                // anyone kept in quarantine can only rest.
                (s.away || (t !== "Rest" && s.quarantined && quarantined(s))
                  ? " disabled"
                  : "") +
                ' title="' +
                TASK_HINTS[t] +
                '">' +
                t +
                "</button>"
              );
            }).join("") +
            "</div>" +
            (s.task === "Scavenge" && !s.away ? destinationPicker(s) : "") +
            (s.task === "Talk" && !s.away ? partnerPicker(s) : "") +
            (s.task === "Heal" && !s.away ? healPicker(s) : "") +
            (s.task === "Guard" && !s.away ? firePicker(s) : "") +
            '<p class="task-desc ' +
            info.level +
            '" aria-live="polite">' +
            esc(info.text) +
            (info.fix ? " " + fixLink(info.fix) : "") +
            "</p>" +
            dismissControls(s, list) +
            "</article>"
          );
        })
        .join("") +
      (free > 0
        ? '<div class="card free-bed"><img class="avatar portrait" src="assets/icons/resources/free-bed.png" alt=""><h3>Free bed</h3>' +
          '<p class="small muted">Scavengers sometimes meet survivors who want to join, and so do some events.</p>' +
          '<button class="btn btn-sm" type="button" data-goto="map">Go to map</button></div>'
        : "") +
      "</div>";
  }

  // #region [S34b] Kick Out & Execute
  // The last line of a survivor's card: send them away, or worse. Both ask
  // first (#dismiss-dialog). Someone kicked out comes back that night to get
  // even (see retaliate); an execution costs everyone a lot of morale.
  // Numbers: balance.js [B3] (survivors.dismiss).
  function dismissControls(s, list) {
    if (list.length < 2) return ""; // never the last one left
    var why = s.away ? "Away on a trip: wait until they're back." : "";
    return (
      '<div class="dismiss-row">' +
      '<button type="button" class="link-btn dismiss-btn" data-dismiss="kick" data-who="' +
      s.id +
      '" data-sound="none"' +
      (why ? " disabled" : "") +
      ">Kick out</button>" +
      '<button type="button" class="link-btn dismiss-btn danger" data-dismiss="execute" data-who="' +
      s.id +
      '" data-sound="none"' +
      (why ? " disabled" : "") +
      ">Execute</button>" +
      (why ? '<span class="small muted">' + why + "</span>" : "") +
      "</div>"
    );
  }

  var dismissing = null; // { s, how } while the dialog is open
  // Opens the "are you sure?" pop-up, saying what will happen.
  function openDismiss(s, how) {
    var DS = B.survivors.dismiss;
    dismissing = { s: s, how: how };
    var kick = how === "kick";
    $("dismiss-kicker").textContent = kick ? "Kick out" : "Execute";
    $("dismiss-title").textContent = kick
      ? "Kick " + s.name + " out?"
      : "Execute " + s.name + "?";
    $("dismiss-text").innerHTML = kick
      ? "<li>" +
        esc(s.name) +
        " leaves the group today, and won't go quietly. Tonight they'll be back to take supplies, hurt someone or wreck part of the shelter.</li>" +
        "<li>A rested guard on watch may stop them first.</li>" +
        "<li>Everyone else loses <strong>" +
        DS.kickMorale +
        " morale</strong>.</li>"
      : "<li>" +
        esc(s.name) +
        " is gone for good, and nobody can come back at you.</li>" +
        "<li>Everyone else loses <strong>" +
        DS.executeMorale +
        " morale</strong>. Anyone already close to the edge may walk out.</li>";
    $("dismiss-go").textContent = kick ? "Kick them out" : "Do it";
    $("dismiss-dialog").showModal();
    $("dismiss-cancel").focus();
  }
  $("dismiss-cancel").addEventListener("click", function () {
    dismissing = null;
    $("dismiss-dialog").close();
  });
  $("dismiss-go").addEventListener("click", function () {
    var d = dismissing;
    dismissing = null;
    $("dismiss-dialog").close();
    if (d && d.s.alive && !d.s.away && alive().length > 1) dismiss(d.s, d.how);
  });

  // Sends a survivor away ("kick") or executes them ("execute").
  function dismiss(s, how) {
    var DS = B.survivors.dismiss;
    var kick = how === "kick";
    s.alive = false;
    s.lostOn = state.day;
    s.status = kick ? "Kicked out" : "Executed";
    s.task = "Rest";
    s.target = null;
    state.naming = state.naming.filter(function (id) {
      return id !== s.id;
    });
    if (kick) {
      state.grudges.push({ id: s.id, name: s.name });
      addLog(
        "base",
        "You kicked " + s.name + " out of the group. They'll be back tonight.",
        "bad",
      );
      actionSounds(["doorOpen", ["footsteps", 400], ["doorClose", 1600]]);
    } else {
      addLog(
        "base",
        "You executed " + s.name + ". Nobody will look anyone in the eye today.",
        "bad",
      );
      actionSounds(["cock", ["gunshot", 900]]);
    }
    var loss = kick ? DS.kickMorale : DS.executeMorale;
    alive().forEach(function (o) {
      changeMorale(o, -loss);
    });
    toast(
      (kick ? s.name + " is gone. " : s.name + " is dead. ") +
        "Everyone else −" +
        loss +
        " morale." +
        (kick ? " Watch the walls tonight." : ""),
    );
    // Losing morale can make others leave; with no one left, the run is over.
    if (!alive().length) {
      endRun(false);
      return;
    }
    renderAll();
  }

  // Tonight, before the horde: everyone kicked out today comes back to get
  // even. A rested guard may run them off; if not, they steal, hurt someone
  // or wreck an upgrade (balance.js survivors.dismiss.odds).
  function retaliate() {
    var DS = B.survivors.dismiss;
    var list = state.grudges;
    state.grudges = [];
    list.forEach(function (g) {
      if (!home().length) return;
      if (shooters() > 0 && rng() < DS.guardStops) {
        cue("knockHard", 900);
        addLog(
          "night",
          g.name +
            " came back in the dark, but the guard on watch saw them and ran them off.",
          "good",
        );
        return;
      }
      // What they can do here: steal needs supplies, wreck needs a working
      // upgrade (not beds: nobody loses their bed), hurt needs someone home.
      var stock = RESOURCES.filter(function (r) {
        return state.resources[r.id] > 0;
      });
      var wreckable = workingUpgrades().filter(function (u) {
        return !u.gives.sleeps;
      });
      var options = [];
      if (stock.length) options.push("steal");
      if (home().length) options.push("hurt");
      if (wreckable.length) options.push("wreck");
      var total = options.reduce(function (t, k) {
        return t + (DS.odds[k] || 0);
      }, 0);
      var roll = rng() * total;
      var kind = options[options.length - 1];
      for (var i = 0; i < options.length; i++) {
        roll -= DS.odds[options[i]] || 0;
        if (roll < 0) {
          kind = options[i];
          break;
        }
      }
      if (kind === "steal") {
        // The two supplies you have most of.
        var taken = {};
        stock
          .slice()
          .sort(function (a, b) {
            return state.resources[b.id] - state.resources[a.id];
          })
          .slice(0, 2)
          .forEach(function (r) {
            var n = Math.min(state.resources[r.id], rollPair(DS.steal));
            if (n > 0) {
              taken[r.id] = n;
              changeSupply(r.id, -n);
            }
          });
        cue("rummage", 900);
        cue("doorClose", 2200);
        addLog(
          "night",
          g.name +
            " came back in the night and helped themselves: " +
            AT.minigames.describe(taken) +
            " gone.",
          "bad",
        );
      } else if (kind === "hurt") {
        var victim = pickVictim();
        cue("swing", 900);
        addLog(
          "night",
          g.name + " came back in the night with a grudge and a length of pipe.",
          "bad",
        );
        hurt(victim, rollPair(DS.hurt), "night", "was attacked by " + g.name);
      } else if (kind === "wreck") {
        var u = wreckable[Math.floor(rng() * wreckable.length)];
        facility(u.facility).damaged.push(u.id);
        cue("woodSplitting", 900);
        cue("glassBreak", 1500);
        addLog(
          "night",
          g.name +
            " came back in the night and wrecked the " +
            u.name +
            ". Repair it on the Base tab.",
          "bad",
        );
      }
    });
  }

  // Kick out / Execute on a survivor's card.
  $("panel-survivors").addEventListener("click", function (e) {
    var btn = e.target.closest("[data-dismiss]");
    if (!btn || btn.disabled) return;
    var s = findSurvivor(btn.dataset.who);
    if (s && s.alive && !s.away) openDismiss(s, btn.dataset.dismiss);
  });
  // #endregion [S34b] Kick Out & Execute

  // A skill or trait chip that shows its description on hover, focus or tap
  // (the old title tooltips were easy to miss). Only the description shows,
  // as before: what it actually does is still for the player to find out.
  function tipChip(kind, name, desc) {
    return (
      '<span class="chip has-tip" tabindex="0" data-tip="' +
      esc(desc || "") +
      '"><span class="chip-kind">' +
      kind +
      "</span> " +
      esc(name) +
      '<span class="visually-hidden">: ' +
      esc(desc || "") +
      "</span></span>"
    );
  }

  // Tasks that need someone rested (Rest, Cook and Heal don't).
  var NEEDS_REST = ["Scavenge", "Build", "Guard"];
  function tooTiredFor(s) {
    return (
      !s.away &&
      s.fatigue >= B.survivors.tired &&
      NEEDS_REST.indexOf(s.task) !== -1
    );
  }
  // A red banner on the card when someone is on a task they're too tired for.
  function tiredAlert(s) {
    if (!tooTiredFor(s)) return "";
    return (
      '<p class="tired-alert" role="alert"><span><strong>Too tired to ' +
      s.task.toLowerCase() +
      ".</strong> They'll do nothing today. " +
      plural(Math.ceil((s.fatigue - B.survivors.tired + 1) / bonus("rest")), "night") +
      " on Rest and they can work again.</span>" +
      '<button type="button" class="btn btn-sm" data-rest="' +
      s.id +
      '">Put on Rest</button></p>'
    );
  }

  // Gives a survivor yesterday's task back (and yesterday's destination, if
  // it's still open). Returns true if it did.
  function sameAsYesterday(s) {
    if (s.away || s.task || !s.lastTask) return false;
    s.task = s.lastTask;
    if (
      s.task === "Scavenge" &&
      s.lastTarget &&
      canVisit(findLoc(s.lastTarget))
    )
      s.target = s.lastTarget;
    return true;
  }

  // Clicking a task button gives the survivor that task (not while they're away).
  $("panel-survivors").addEventListener("click", function (e) {
    if (e.target.closest("[data-same-tasks]")) {
      var n = alive().filter(sameAsYesterday).length;
      if (n) toast(plural(n, "survivor") + " back on yesterday's tasks.");
      renderAll();
      return;
    }
    var rest = e.target.closest("[data-rest]");
    if (rest) {
      var r = findSurvivor(rest.dataset.rest);
      if (r && !r.away) {
        if (r.target) r.lastTarget = r.target;
        r.task = "Rest";
        r.target = null;
        actionSounds([TASK_SOUNDS.Rest]);
        renderAll();
      }
      return;
    }
    var btn = e.target.closest("[data-set-task]");
    if (!btn || btn.disabled) return;
    var s = findSurvivor(btn.dataset.who);
    if (s.away) return;
    s.task = btn.dataset.setTask;
    if (tooTiredFor(s)) {
      toast(
        s.name +
          " is too tired to " +
          s.task.toLowerCase() +
          ". They'll do nothing unless they rest.",
      );
      actionSounds(["hurt" + voice(s)]); // a tired grunt, so it's heard as well as seen
    }
    if (s.task !== "Scavenge") {
      if (s.target) s.lastTarget = s.target;
      s.target = null;
    } else if (!s.target && s.lastTarget && canVisit(findLoc(s.lastTarget))) {
      // Back to scavenging: same place as last time, if it's still open.
      s.target = s.lastTarget;
    }
    renderAll();
    var again = $("panel-survivors").querySelector(
      '[data-who="' + s.id + '"][data-set-task="' + s.task + '"]',
    );
    if (again) again.focus();
  });
  // Picking a destination on a survivor's card sends them there, and picking
  // who to talk to sets their Talk partner.
  $("panel-survivors").addEventListener("change", function (e) {
    var fireSel = e.target.closest("[data-fire]");
    if (fireSel) {
      var gs = findSurvivor(fireSel.dataset.fire);
      if (!gs || gs.away) return;
      gs.fireOrder = fireSel.value;
      actionSounds([fireSel.value === "hold" ? "click" : "cock"]);
      renderAll();
      var fb = $("fire-" + gs.id);
      if (fb) fb.focus();
      return;
    }
    var care = e.target.closest("[data-patient], [data-heal-with]");
    if (care) {
      var hs = findSurvivor(care.dataset.patient || care.dataset.healWith);
      if (!hs || hs.away) return;
      if (care.dataset.patient) hs.patient = care.value || null;
      else hs.healWith = care.value || "auto";
      var focusId = care.id;
      renderAll();
      var again = $(focusId);
      if (again) again.focus();
      return;
    }
    var talk = e.target.closest("[data-partner]");
    if (talk) {
      var t = findSurvivor(talk.dataset.partner);
      if (!t || t.away) return;
      t.partner = talk.value || null;
      renderAll();
      var back = $("partner-" + t.id);
      if (back) back.focus();
      return;
    }
    var rep = e.target.closest("[data-repeat]");
    if (rep) {
      var who = findSurvivor(rep.dataset.repeat);
      who.repeat = rep.checked;
      actionSounds(["click"]);
      renderAll();
      var box = $("panel-survivors").querySelector(
        '[data-repeat="' + who.id + '"]',
      );
      if (box) box.focus();
      return;
    }
    var sel = e.target.closest("[data-dest]");
    if (!sel) return;
    var s = findSurvivor(sel.dataset.dest);
    var loc = findLoc(sel.value);
    if (!s || s.away) return;
    if (!loc) {
      s.target = null;
    } else if (canVisit(loc)) {
      s.target = loc.id;
      s.lastTarget = loc.id;
      actionSounds(["doorOpen", [SCAVENGE_STEPS[dangerAt(loc)], 300]]);
    }
    renderAll();
    var again = $("dest-" + s.id);
    if (again) again.focus();
  });

  // ---------- Status help ----------
  // Everything that limits a survivor gets a chip (or the status badge) that
  // says on hover or tap: what it is, what it does, and exactly how to get rid
  // of it, with a live countdown. The short countdown also shows on the chip.
  // Each entry: { label, count, tone, what, does, fix }.

  // Health a dusk on Rest gives back (none while an infection is known).
  function restMend(s) {
    if (has(s, "infected")) return 0;
    return (
      bonus("restHeal") +
      (s.trait === "Quick healer" ? TR["Quick healer"].restHeal : 0)
    );
  }
  // Dusks on Rest still needed to rest off Bleeding or Sick. They add up:
  // the days don't have to be in a row.
  function restLeft(s, id) {
    var quick = s.trait === "Quick healer" ? TR["Quick healer"].restDays : 0;
    var need =
      id === "bleeding"
        ? Math.max(1, MED.bleeding.restDays - quick)
        : Math.max(1, MED.sickness.restDays - bonus("sickRest") - quick);
    return Math.max(1, need - ((s.cond[id] && s.cond[id].rest) || 0));
  }
  // Free wound care on Heal, from someone who isn't a Medic and from a Medic.
  function woundCareText() {
    return (
      "+" +
      (MED.heal.woundCare + bonus("woundCare")) +
      " health, or +" +
      (SK.Medic.woundCare + bonus("woundCare")) +
      " from a Medic"
    );
  }
  function medsText() {
    var m = state.resources.medicine || 0;
    return m ? "you have " + m + " medicine" : "you have no medicine";
  }
  function nights(n) {
    return plural(n, "night") + " on Rest";
  }
  // How many more days of work before a survivor is too tired.
  function workDaysLeft(s) {
    var room = B.survivors.tired - s.fatigue;
    return {
      work: Math.max(1, Math.ceil(room / B.tasks.workFatigue)),
      trip: Math.max(1, Math.ceil(room / B.tasks.tripFatigue)),
    };
  }

  // On the Rest task: how many more nights on Rest until each problem is gone.
  function restCountdown(s) {
    var SV = B.survivors;
    var parts = [];
    if (has(s, "bleeding")) parts.push("bleeding stops in " + plural(restLeft(s, "bleeding"), "night"));
    if (has(s, "sick")) parts.push("over the sickness in " + plural(restLeft(s, "sick"), "night"));
    if (s.fatigue >= SV.tired)
      parts.push("rested enough to work in " + plural(Math.ceil((s.fatigue - SV.tired + 1) / bonus("rest")), "night"));
    var mend = restMend(s);
    if (s.health < SV.injuredBelow && mend)
      parts.push("no longer Injured in " + plural(Math.ceil((SV.injuredBelow - s.health) / mend), "night"));
    if (!parts.length) return "";
    var line = parts.join(", ");
    return " On Rest: " + line.charAt(0).toUpperCase() + line.slice(1) + ".";
  }

  function statusList(s) {
    var SV = B.survivors;
    var list = [];

    if (s.away)
      list.push({
        label: "Away",
        count: s.away === 1 ? "back tonight" : "back in " + plural(s.away, "day"),
        tone: "plain",
        what: "On a scavenging trip to the " + findLoc(s.target).name + ".",
        does: "Can't take a task, eat from the stores, or be healed until they're home.",
        fix: "Comes home at dusk " + (s.away === 1 ? "today" : "in " + plural(s.away, "day")) + ".",
      });

    if (s.health < SV.injuredBelow) {
      var gap = SV.injuredBelow - s.health;
      var mend = restMend(s);
      var wc = MED.heal.woundCare + bonus("woundCare");
      var med = MED.heal.medicine + bonus("healBonus");
      list.push({
        label: "Injured",
        count: mend ? nights(Math.ceil(gap / mend)) : "needs Heal",
        tone: "warn",
        what: "Health " + s.health + ", under " + SV.injuredBelow + ".",
        does:
          "Loses " + MOR.hurt + " extra morale each dusk." +
          (SV.woundWorsen
            ? " On any task but Rest, the wound gets worse: −" +
              SV.woundWorsen +
              " health at dusk unless someone on Heal treats them."
            : ""),
        fix:
          (mend
            ? "Rest: +" + mend + " health a dusk, so " + nights(Math.ceil(gap / mend)) + "."
            : "Rest won't heal them while they're infected.") +
          " Or someone on Heal: free wound care gives " + woundCareText() +
          ", so " + plural(Math.ceil(gap / wc), "treatment") + "; medicine gives +" + med +
          ", so " + plural(Math.ceil(gap / med), "dose") + " (" + medsText() + ").",
      });
    }

    if (woundsWorsening().indexOf(s) !== -1)
      list.push({
        label: "Wound worsening",
        count: "−" + SV.woundWorsen + " at dusk",
        tone: "warn",
        what: "Injured and working today.",
        does: "Loses " + SV.woundWorsen + " health at dusk.",
        fix: "Put them on Rest today, or have someone on Heal treat them.",
      });

    if (s.fatigue >= SV.tired) {
      var need = Math.ceil((s.fatigue - SV.tired + 1) / bonus("rest"));
      list.push({
        label: "Too tired",
        count: nights(need),
        tone: "warn",
        what: "Rested " + (100 - s.fatigue) + ", under " + (100 - SV.tired) + ".",
        does:
          "Can't Scavenge, Guard or Build (Rest, Cook, Heal and Talk still work), and loses " +
          MOR.exhausted + " extra morale each dusk.",
        fix:
          "Rest: +" + bonus("rest") + " Rested a dusk, so " + nights(need) +
          " to work again" +
          (s.fatigue - bonus("rest") * need >= SV.wornOut ? " (still Worn out after)" : "") +
          ".",
      });
    } else if (s.fatigue >= SV.wornOut) {
      var left = workDaysLeft(s);
      list.push({
        label: "Worn out",
        count: plural(left.work, "work day") + " left",
        tone: "warn",
        what: "Rested " + (100 - s.fatigue) + ". Too tired below " + (100 - SV.tired) + ".",
        does:
          "No effect yet. About " + plural(left.work, "more day") + " of Build, Guard, Cook or Heal (" +
          plural(left.trip, "day") + " scavenging) before they're too tired to work.",
        fix:
          "Rest: +" + bonus("rest") + " Rested a dusk, so " +
          nights(Math.ceil((s.fatigue - SV.wornOut + 1) / bonus("rest"))) + " clears it.",
      });
    }

    if (s.hunger >= MOR.hungryAt) {
      var starving = s.hunger >= SV.starvingAt;
      var meals = Math.ceil((s.hunger - MOR.hungryAt + 1) / SV.fed);
      list.push({
        label: starving ? "Starving" : "Hungry",
        count: plural(meals, "full meal"),
        tone: starving ? "bad" : "warn",
        what: "Hunger " + s.hunger + " (Fed " + (100 - s.hunger) + ").",
        does:
          "Loses " + MOR.hungry + " extra morale each dusk." +
          (starving
            ? " Starving: −" + D.starveDmg + " health each dusk."
            : " At hunger " + SV.starvingAt + " they start starving (−" + D.starveDmg + " health each dusk)."),
        fix:
          "Eat at dusk: a full meal takes off " + SV.fed + " hunger, so " + plural(meals, "full meal") +
          ". Each person eats " + SV.eats + " food a dusk; you have " + (state.resources.food || 0) + ".",
      });
    }

    if (has(s, "bleeding")) {
      var bl = restLeft(s, "bleeding");
      list.push({
        label: "Bleeding",
        count: "Heal, or " + nights(bl),
        tone: "bad",
        what: "An open wound from an attack.",
        does: "−" + MED.bleeding.damage + " health each dusk, and won't go scavenging.",
        fix:
          "Any treatment on Heal stops it that dusk (free wound care is enough). Or " +
          plural(bl, "more night") + " on Rest (they don't have to be in a row).",
      });
    }

    if (has(s, "sick")) {
      var sk = restLeft(s, "sick");
      list.push({
        label: "Sick",
        count: "1 medicine, or " + nights(sk),
        tone: "bad",
        what: "A fever, from bad water, crowding or someone else who's sick.",
        does:
          "−" + MED.sickness.damage + " health each dusk, finds " + MED.sickness.find +
          " less, adds " + MED.sickness.guard + " less defense on Guard, and a " +
          Math.round(MED.sickness.spread * 100) + "% chance each dusk to pass it to each person at the shelter.",
        fix:
          "1 medicine on Heal cures it that dusk (" + medsText() + "). Or " + plural(sk, "more night") +
          " on Rest (they don't have to be in a row)." +
          (bonus("quarantine") ? " Resting in the Sick Bay stops it spreading." : ""),
      });
    }

    if (seenInfected(s)) {
      var inf = s.cond.infected;
      var dosesLeft = Math.max(1, dosesNeeded(false) - inf.doses);
      var medicLeft = Math.max(1, dosesNeeded(true) - inf.doses);
      var turnsIn = Math.max(1, MED.infection.turnsAfter - inf.days);
      list.push({
        label: "Infected",
        count: plural(dosesLeft, "dose") + " · turns in " + plural(turnsIn, "day"),
        tone: "bad",
        what: "An infected zombie bite.",
        does:
          "−" + MED.infection.damage + " health and −" + MED.infection.fatigue +
          " Rested each dusk, and Rest won't heal them. After " + plural(turnsIn, "more dusk") +
          " without a dose, they turn in the night.",
        fix:
          "Medicine on Heal, one dose a day: " + plural(dosesLeft, "more dose") +
          (medicLeft < dosesLeft ? " (" + plural(medicLeft, "dose") + " from a Medic)" : "") +
          ". A day with a dose doesn't count toward turning. " + medsText().charAt(0).toUpperCase() +
          medsText().slice(1) + ".",
      });
    }

    if (s.quarantined && quarantined(s))
      list.push({
        label: "Quarantined",
        count: "until cured",
        tone: "plain",
        what: "Kept apart in the Sick Bay.",
        does: "Can only Rest. Can't spread sickness, or hurt anyone if they turn.",
        fix: "Let out once their sickness or infection is cured.",
      });

    var band = moraleBand(s);
    if (band === "shaken" || band === "breaking") {
      var target = band === "breaking" ? MOR.breaking.below : MOR.shaken.below;
      var short = target - s.morale;
      list.push({
        label: BANDS[band].label,
        count: "+" + short + " morale",
        tone: band === "breaking" ? "bad" : "warn",
        what:
          "Morale " + s.morale + " (" +
          (band === "breaking" ? "Breaking under " + MOR.breaking.below : "Shaken under " + MOR.shaken.below) + ").",
        does:
          band === "breaking"
            ? "Won't Scavenge or Guard, and may walk out with supplies."
            : "Finds " + MOR.shaken.find + " less and adds " + MOR.shaken.guard + " less defense on Guard.",
        fix:
          "Needs +" + short + " morale to reach " + (band === "breaking" ? "Shaken" : "Steady") +
          ". Someone on Talk with them gives +" + MOR.talk.partner + ", Rest +" + bonus("restMorale") +
          " a dusk, a hot meal from someone on Cook +" + B.tasks.cookMorale +
          " for everyone. Everyone loses " + moraleWear() + " each dusk as the days wear on.",
      });
    } else if (band === "inspired")
      list.push({
        label: BANDS.inspired.label,
        count: "",
        tone: "good",
        what: "Morale " + s.morale + " (" + MOR.inspired.from + " or more).",
        does:
          "Finds " + MOR.inspired.find + " more, adds " + MOR.inspired.guard +
          " more defense on Guard, and tires less.",
        fix: "Lasts while morale stays at " + MOR.inspired.from + " or more.",
      });

    var friend = closestTo(s);
    if (friend)
      list.push({
        label: "Close to " + friend.name,
        count: "",
        tone: "plain",
        what: "They've spent the most days together.",
        does: "Losing " + friend.name + " would hit them hardest.",
        fix: "",
      });
    return list;
  }

  // The hover/tap text for one status: what it is, what it does, how to fix it.
  function statusTip(c) {
    return [c.what, c.does, c.fix ? "To fix: " + c.fix : ""]
      .filter(Boolean)
      .join("\n");
  }
  function statusChip(c, extra) {
    var tip = statusTip(c);
    return (
      '<span class="chip status-chip has-tip ' + (c.tone || "warn") + (extra || "") +
      '" tabindex="0" data-tip="' + esc(tip) + '">' +
      esc(c.label) +
      (c.count ? '<span class="chip-count">' + esc(c.count) + "</span>" : "") +
      '<span class="visually-hidden">. ' + esc(tip) + "</span></span>"
    );
  }

  // The status badge (top right of the card): Healthy, or Injured / Too tired
  // / Away, each with its countdown and the same tooltip as the chips.
  var BADGE_STATUSES = ["Injured", "Too tired", "Away"];
  function statusBadge(s) {
    var lines = statusList(s).filter(function (c) {
      return BADGE_STATUSES.indexOf(c.label) !== -1;
    });
    var cls = lines.some(function (c) { return c.label !== "Away"; }) ? " injured" : "";
    if (s.away) cls += " away";
    if (!lines.length) return '<span class="status">' + esc(s.status) + "</span>";
    return (
      '<span class="status' + cls + '">' +
      lines
        .map(function (c) {
          var tip = statusTip(c);
          return (
            '<span class="status-line has-tip tip-right" tabindex="0" data-tip="' + esc(tip) + '">' +
            esc(c.label) +
            (c.count ? '<span class="status-count">' + esc(c.count) + "</span>" : "") +
            '<span class="visually-hidden">. ' + esc(tip) + "</span></span>"
          );
        })
        .join("") +
      "</span>"
    );
  }

  // Small chips on a survivor's card: every status that limits or helps them,
  // each with its countdown and a tooltip (see statusList).
  function conditionChips(s) {
    var list = statusList(s).filter(function (c) {
      return BADGE_STATUSES.indexOf(c.label) === -1; // these are on the status badge
    });
    if (!list.length) return "";
    return (
      '<div class="conditions">' +
      list
        .map(function (c) {
          return statusChip(c);
        })
        .join("") +
      "</div>"
    );
  }

  // Who a survivor on Heal treats first and with what, picked on their card
  // (balance.js [B4b]). "Whoever needs it most" follows triage: a known
  // infection, then bleeding, then sickness, then the least health.
  function healPicker(s) {
    var others = home().filter(needsCare);
    var pick = s.healWith || "auto";
    var opt = function (value, text, on) {
      return (
        '<option value="' + value + '"' + (on ? " selected" : "") + ">" + text + "</option>"
      );
    };
    return (
      '<label class="visually-hidden" for="patient-' + s.id + '">Who ' + esc(s.name) + " treats first</label>" +
      '<select class="dest-select" id="patient-' + s.id + '" data-patient="' + s.id + '">' +
      opt("", "Whoever needs it most", !s.patient) +
      others
        .map(function (o) {
          var conds = shownConditions(o).map(function (id) {
            return CONDITIONS[id].label.toLowerCase();
          });
          return opt(
            o.id,
            esc(o === s ? o.name + " (themself)" : o.name) +
              " · health " + o.health +
              (conds.length ? " (" + conds.join(", ") + ")" : ""),
            s.patient === o.id,
          );
        })
        .join("") +
      "</select>" +
      '<label class="visually-hidden" for="healwith-' + s.id + '">What ' + esc(s.name) + " treats with</label>" +
      '<select class="dest-select" id="healwith-' + s.id + '" data-heal-with="' + s.id + '">' +
      opt("auto", "Medicine if infected or sick", pick === "auto") +
      opt("wound", "Wound care only", pick === "wound") +
      opt("medicine", "Always use medicine (" + state.resources.medicine + " left)", pick === "medicine") +
      "</select>"
    );
  }

  // A guard's fire order for the night, picked on their card (balance.js [B10b]).
  function firePicker(s) {
    return (
      '<label class="visually-hidden" for="fire-' + s.id + '">' + esc(s.name) + "'s fire order</label>" +
      '<select class="dest-select" id="fire-' + s.id + '" data-fire="' + s.id + '">' +
      Object.keys(ORDERS)
        .map(function (k) {
          return (
            '<option value="' + k + '"' + (fireOrder(s) === k ? " selected" : "") + ">" +
            ORDERS[k].label +
            (AM.orders[k] ? " · " + plural(AM.orders[k], "round") : "") +
            (ORDERS[k].hint ? " (" + ORDERS[k].hint + ")" : "") +
            "</option>"
          );
        })
        .join("") +
      "</select>"
    );
  }

  // Who a survivor on Talk spends the day with, picked on their card.
  // "Whoever needs it most" picks the lowest morale at dusk.
  function partnerPicker(s) {
    var others = home().filter(function (o) {
      return o !== s;
    });
    return (
      '<label class="visually-hidden" for="partner-' +
      s.id +
      '">Who ' +
      esc(s.name) +
      " talks with</label>" +
      '<select class="dest-select" id="partner-' +
      s.id +
      '" data-partner="' +
      s.id +
      '">' +
      '<option value=""' +
      (s.partner ? "" : " selected") +
      ">Whoever needs it most</option>" +
      others
        .map(function (o) {
          return (
            '<option value="' +
            o.id +
            '"' +
            (s.partner === o.id ? " selected" : "") +
            ">" +
            esc(o.name) +
            " · morale " +
            o.morale +
            (moraleBand(o) !== "steady"
              ? " (" + BANDS[moraleBand(o)].label.toLowerCase() + ")"
              : "") +
            "</option>"
          );
        })
        .join("") +
      "</select>"
    );
  }
  // #endregion [S34] Survivors Tab

  // #region [S35] Map Tab
  /* 
=============================================================== 
---------- Map Tab ----------
=============================================================== 
*/
  // The Map tab: districts and locations on the map, what's going on around
  // the city, and details for the selected place with who's going there.
  function renderMap() {
    var loc = findLoc(state.selectedLocation);
    var visits = state.explored.filter(function (id) {
      return id === loc.id;
    }).length;
    var explored = LOCATIONS.filter(function (l) {
      return state.explored.indexOf(l.id) !== -1;
    }).length;
    var danger = dangerAt(loc);
    var risk = Math.round(Math.min(1, D.scavRisk * danger) * 100);
    var here = cityAt(loc);
    var p = $("panel-map");
    p.innerHTML =
      '<div class="panel-head"><h2>Map</h2><p class="muted">Explored ' +
      explored +
      " of " +
      LOCATIONS.length +
      " locations</p></div>" +
      '<div class="map-wrap"><div class="map-col">' +
      cityNews() +
      mapKey() +
      '<div class="map-area" role="group" aria-label="Map of locations">' +
      Object.keys(DISTRICTS)
        .map(function (d) {
          return (
            '<span class="district-label" aria-hidden="true" style="left:' +
            DISTRICTS[d].x +
            "%;top:" +
            DISTRICTS[d].y +
            "%;--district:" +
            DISTRICTS[d].color +
            '">' +
            DISTRICTS[d].name +
            "</span>"
          );
        })
        .join("") +
      '<span class="loc home" style="left:' +
      SHELTER_POS.x +
      "%;top:" +
      SHELTER_POS.y +
      '%">' +
      esc(state.shelter) +
      "</span>" +
      LOCATIONS.map(mapPin).join("") +
      "</div>" +
      "</div>" +
      '<div class="card loc-detail" aria-live="polite" style="--district:' +
      DISTRICTS[loc.district].color +
      '">' +
      '<p class="eyebrow district-eyebrow"><span class="district-dot" aria-hidden="true"></span>' +
      DISTRICTS[loc.district].name +
      "</p><h3>" +
      loc.name +
      "</h3>" +
      '<img class="loc-art" alt="">' +
      (here.length
        ? '<ul class="loc-city">' +
          here
            .map(function (c) {
              return (
                "<li><strong>" +
                esc(c.title) +
                "</strong> " +
                esc(cityEffectText(c)) +
                ' <span class="muted">· ' +
                plural(cityLeft(c.id), "day") +
                " left</span></li>"
              );
            })
            .join("") +
          "</ul>"
        : "") +
      '<dl><dt>Danger</dt><dd><span class="danger-label">' +
      DANGER_LABELS[danger] +
      (danger !== loc.danger
        ? " (usually " + DANGER_LABELS[loc.danger].toLowerCase() + ")"
        : "") +
      '</span> <span class="danger" aria-hidden="true">' +
      [1, 2, 3]
        .map(function (n) {
          return '<span class="' + (n <= danger ? "on" : "") + '"></span>';
        })
        .join("") +
      "</span></dd>" +
      "<dt>Injury risk</dt><dd>" +
      risk +
      "%</dd>" +
      "<dt>Travel</dt><dd>" +
      plural(loc.travel, "day") +
      ' <span class="muted">(+' +
      tripFatigue() * loc.travel +
      " fatigue" +
      (loc.travel > 1
        ? ", away overnight, +" +
          B.scavenging.extraPerTripDay * (loc.travel - 1) +
          " supplies"
        : "") +
      ")</span></dd>" +
      "<dt>Likely finds</dt><dd>" +
      loc.finds +
      (loc.size > 0 ? ' <span class="muted">(a big site)</span>' : "") +
      (loc.size < 0 ? ' <span class="muted">(a small place)</span>' : "") +
      "</dd>" +
      "<dt>Meet survivors</dt><dd>" +
      Math.round(peopleAt(loc) * 100) +
      "% a trip" +
      (freeBeds() > 0 ? "" : ' <span class="muted">(no free bed)</span>') +
      "</dd>" +
      "<dt>Supplies left</dt><dd>" +
      (visits
        ? "About " +
          Math.round(leftAt(loc) * 100) +
          '% <span class="muted">(' +
          plural(visits, "visit") +
          ")</span>"
        : "Untouched") +
      "</dd></dl>" +
      (isLocked(loc)
        ? fenceControls()
        : isClosed(loc)
          ? '<p class="small bad-text">Closed for now. Nobody can scavenge here until it reopens.</p>'
          : sendControls(loc)) +
      "</div></div>";
    AT.showArt(p.querySelector(".loc-art"), loc.img || loc.id, "map");
  }

  // The chance a scavenger meets someone who wants to join, a trip (city
  // events like a relief camp add to it).
  function peopleAt(loc) {
    return Math.min(
      1,
      cityAt(loc).reduce(function (p, c) {
        return p + (c.people || 0);
      }, loc.people || 0),
    );
  }
  // The share of a fresh haul still there after earlier visits
  // (scavenging.revisitLoss a visit, never below revisitFloor).
  function leftAt(loc) {
    var visits = state.explored.filter(function (id) {
      return id === loc.id;
    }).length;
    return Math.max(
      B.scavenging.revisitFloor,
      1 - visits * B.scavenging.revisitLoss,
    );
  }

  // One location button on the map, with markers for what's going on there.
  function mapPin(l) {
    var seen = state.explored.indexOf(l.id) !== -1;
    var who = headingTo(l.id);
    var events = cityAt(l).filter(function (c) {
      return c.where !== "city";
    });
    var closed = isClosed(l);
    var riskier = dangerAt(l) > l.danger;
    var extra = events.some(function (c) {
      return c.extra || c.yield > 1;
    });
    var sr =
      (seen ? ", explored" : ", not explored yet") +
      (isLocked(l) ? ", locked" : "") +
      (closed ? ", closed" : "") +
      ", " +
      DISTRICTS[l.district].name +
      (riskier ? ", more dangerous" : "") +
      (extra ? ", extra supplies" : "") +
      (who.length
        ? ", " +
          who
            .map(function (s) {
              return s.name;
            })
            .join(" and ") +
          " heading here"
        : "");
    return (
      '<button type="button" class="loc' +
      (isLocked(l) ? " locked" : "") +
      (closed ? " closed" : "") +
      (seen ? "" : " unseen") +
      '" data-loc="' +
      l.id +
      '"' +
      (isLocked(l) ? ' data-sound="rustyDoor"' : "") +
      ' style="left:' +
      l.x +
      "%;top:" +
      l.y +
      "%;--district:" +
      DISTRICTS[l.district].color +
      '"' +
      ' aria-pressed="' +
      (l.id === state.selectedLocation) +
      '">' +
      (isLocked(l) ? '<span aria-hidden="true">🔒</span> ' : "") +
      (closed ? '<span aria-hidden="true">⛔</span> ' : "") +
      l.name +
      (riskier
        ? ' <span class="loc-flag bad" aria-hidden="true">▲</span>'
        : "") +
      (extra
        ? ' <span class="loc-flag good" aria-hidden="true">★</span>'
        : "") +
      (seen ? ' <span class="seen" aria-hidden="true">✓</span>' : "") +
      who
        .map(function (s) {
          return (
            '<span class="pin-who" aria-hidden="true" title="' +
            esc(s.name) +
            ' is heading here">' +
            esc(s.name.charAt(0)) +
            "</span>"
          );
        })
        .join("") +
      '<span class="visually-hidden">' +
      esc(sr) +
      "</span></button>"
    );
  }

  // The map and Base keys fold away. Opening one keeps it open through redraws.
  var legendsOpen = {};
  function legendOpen(id) {
    return (
      '<details class="legend-box" data-legend="' + id + '"' + (legendsOpen[id] ? " open" : "") + ">"
    );
  }
  document.addEventListener(
    "toggle",
    function (e) {
      var d = e.target;
      if (d.dataset && d.dataset.legend) legendsOpen[d.dataset.legend] = d.open;
    },
    true,
  );

  // The map's key, folded away until it's needed: the pins (drawn with the
  // same styles as the real ones) and the district colours.
  function mapKey() {
    return (
      legendOpen("map") +
      "<summary>Map key</summary>" +
      '<div class="legend-cols"><div><p class="eyebrow">Places</p><p class="map-legend small muted">' +
      '<span><span class="loc">Place <span class="seen">✓</span></span> Explored</span>' +
      '<span><span class="loc unseen">Place</span> Not explored yet</span>' +
      '<span><span class="loc locked"><span aria-hidden="true">🔒</span> Place</span> Locked</span>' +
      '<span><span class="loc closed"><span aria-hidden="true">⛔</span> Place</span> Closed</span>' +
      '<span><span class="loc-flag bad">▲</span> More dangerous</span>' +
      '<span><span class="loc-flag good">★</span> Extra supplies</span>' +
      '<span><span class="pin-who" aria-hidden="true"></span> Survivor heading there</span></p>' +
      "</div><div>" +
      // The districts' colours, the same as their names and the dots on the map.
      '<p class="eyebrow">Districts</p><p class="map-districts small muted"><span class="visually-hidden">Districts: </span>' +
      Object.keys(DISTRICTS)
        .map(function (d) {
          return (
            '<span class="district-key" style="--district:' +
            DISTRICTS[d].color +
            '"><span class="district-dot" aria-hidden="true"></span>' +
            DISTRICTS[d].name +
            "</span>"
          );
        })
        .join("") +
      "</p>" +
      "</div></div></details>"
    );
  }

  // Everything going on around the city, above the map.
  function cityNews() {
    if (!state.city.length)
      return '<p class="city-news quiet small muted"><strong>Around the city:</strong> quiet, for now.</p>';
    return (
      '<div class="card city-news"><h3 class="eyebrow">Around the city</h3><ul>' +
      state.city
        .map(function (x) {
          var c = cityEvent(x.id);
          return (
            "<li><strong>" +
            esc(c.title) +
            "</strong> · " +
            esc(cityWhere(c)) +
            ': <span class="small">' +
            esc(cityEffectText(c)) +
            '</span> <span class="small muted">(' +
            plural(x.left, "day") +
            " left)</span></li>"
          );
        })
        .join("") +
      "</ul></div>"
    );
  }

  // Who's going to a location: one button per survivor on the Scavenge task
  // (give someone that task on the Survivors tab first). Click to send them
  // here, click again to call them back (they stay on Scavenge, with no
  // destination picked).
  function sendControls(loc) {
    var scavengers = alive().filter(function (s) {
      return s.task === "Scavenge";
    });
    if (!scavengers.length)
      return (
        '<p class="small" id="send-label"><strong>Who goes?</strong></p>' +
        '<p class="small muted">Nobody is on the Scavenge task. Give someone Scavenge on the Survivors tab, then pick where they go here.</p>' +
        '<button type="button" class="btn btn-sm" data-goto="survivors">Go to Survivors</button>'
      );
    return (
      '<p class="small" id="send-label"><strong>Who goes?</strong> Survivors on Scavenge. Click to send here or call back.</p>' +
      '<div class="send-list" role="group" aria-labelledby="send-label">' +
      scavengers
        .map(function (s) {
          var going = s.task === "Scavenge" && s.target === loc.id;
          var tired = s.fatigue >= B.survivors.tired;
          var why = s.away
            ? "Away at the " + findLoc(s.target).name
            : tired
              ? "Too tired"
              : going
                ? "Going here"
                : s.target
                  ? "Going to the " + findLoc(s.target).name
                  : "No destination yet · " + (100 - s.fatigue) + " rested";
          return (
            '<button type="button" class="who-chip' +
            (going ? " going" : "") +
            '" data-send="' +
            s.id +
            '" data-sound="none" aria-pressed="' +
            going +
            '"' +
            (s.away || (tired && !going) ? " disabled" : "") +
            '><img class="avatar" src="assets/images/people/survivor-' +
            s.avatar +
            '.png" alt=""><span><strong>' +
            esc(s.name) +
            "</strong> " +
            s.skill +
            '<span class="small muted">' +
            esc(why) +
            "</span></span></button>"
          );
        })
        .join("") +
      "</div>" +
      '<p class="small muted" style="margin-top:.5rem">' +
      (loc.travel > 1
        ? "A " + loc.travel + "-day trip: they're away until dusk tomorrow. "
        : "") +
      "May trigger an event or a mini-game.</p>"
    );
  }

  // Sends a survivor to scavenge a location, or calls them back if they were
  // already going there.
  function toggleSend(s, loc) {
    if (!s || s.away || !canVisit(loc)) return;
    if (s.task === "Scavenge" && s.target === loc.id) {
      // Stays on Scavenge (so they stay in the Map's list), with nowhere picked.
      s.lastTarget = s.target;
      s.target = null;
      actionSounds(["doorClose"]);
      toast(s.name + " isn't going anywhere yet. Pick a place, or change their task on the Survivors tab.");
      return;
    }
    s.task = "Scavenge";
    s.target = loc.id;
    s.lastTarget = loc.id;
    // Out the door, then footsteps that get quieter the more dangerous the place.
    actionSounds(["doorOpen", [SCAVENGE_STEPS[dangerAt(loc)], 300]]);
    toast(s.name + " will scavenge the " + loc.name + " today.");
  }

  // A drop-down of places to scavenge, grouped by district, for a survivor's card.
  function destinationPicker(s) {
    return (
      '<label class="visually-hidden" for="dest-' +
      s.id +
      '">Destination for ' +
      esc(s.name) +
      "</label>" +
      '<select class="dest-select" id="dest-' +
      s.id +
      '" data-dest="' +
      s.id +
      '">' +
      '<option value=""' +
      (s.target ? "" : " selected") +
      ">Pick a destination…</option>" +
      Object.keys(DISTRICTS)
        .map(function (d) {
          return (
            '<optgroup label="' +
            DISTRICTS[d].name +
            '">' +
            LOCATIONS.filter(function (l) {
              return l.district === d;
            })
              .map(function (l) {
                var why = isLocked(l)
                  ? " (locked)"
                  : isClosed(l)
                    ? " (closed)"
                    : "";
                return (
                  '<option value="' +
                  l.id +
                  '"' +
                  (s.target === l.id ? " selected" : "") +
                  (why ? " disabled" : "") +
                  ">" +
                  l.name +
                  " · " +
                  l.finds.split(".")[0].toLowerCase() +
                  " · " +
                  DANGER_LABELS[dangerAt(l)].toLowerCase() +
                  " risk" +
                  (l.travel > 1 ? " · " + l.travel + " days" : "") +
                  why +
                  "</option>"
                );
              })
              .join("") +
            "</optgroup>"
          );
        })
        .join("") +
      "</select>"
    );
  }

  // #region [S36] Fence Controls
  // Materials it takes to cut through a locked location's fence: less with a
  // Builder or Mechanic at the shelter (balance.js [B8], scavenging.fenceCut).
  function fenceCost() {
    var handy = home().some(function (s) {
      return FENCE_SKILLS.indexOf(s.skill) !== -1;
    });
    var cut = B.scavenging.fenceCut;
    return handy ? cut.skilledCost : cut.cost;
  }
  // What the location panel shows for a locked place: how to get in, and a
  // button to cut the fence (greyed out without enough materials).
  function fenceControls() {
    var cost = fenceCost();
    var short = cost - state.resources.materials;
    return (
      '<p class="small muted">Locked. Cut through the fence, or keep scavenging nearby: someone may turn up a way in.</p>' +
      '<button class="btn btn-block" type="button" id="cut-fence" data-sound="none"' +
      (short > 0 ? " disabled" : "") +
      ">Cut the fence · " +
      plural(cost, "material") +
      "</button>" +
      '<p class="small ' +
      (short > 0 ? "bad-text" : "muted") +
      '" style="margin-top:.5rem">' +
      (short > 0
        ? "Need " + short + " more materials."
        : cost === B.scavenging.fenceCut.skilledCost
          ? "Someone here knows their way around tools."
          : "Someone handy with tools could do it for less.") +
      "</p>"
    );
  }

  // Map clicks: cut the fence, select a location, or send someone to scavenge.
  $("panel-map").addEventListener("click", function (e) {
    // Cut the fence on a locked location.
    if (e.target.id === "cut-fence") {
      var place = findLoc(state.selectedLocation);
      var cost = fenceCost();
      if (!isLocked(place) || state.resources.materials < cost) return;
      state.resources.materials -= cost;
      unlock(place.id, "exploring");
      actionSounds([
        "rustyMetal",
        ["woodSplitting", 400],
        ["rustyHinges", 900],
      ]);
      toast("The fence is down. The " + place.name + " is open.");
      renderAll();
      return;
    }
    var locBtn = e.target.closest("[data-loc]");
    if (locBtn) {
      state.selectedLocation = locBtn.dataset.loc;
      renderMap();
      var again = $("panel-map").querySelector(
        '[data-loc="' + state.selectedLocation + '"]',
      );
      if (again) again.focus();
      return;
    }
    var chip = e.target.closest("[data-send]");
    if (chip && !chip.disabled) {
      toggleSend(
        findSurvivor(chip.dataset.send),
        findLoc(state.selectedLocation),
      );
      renderAll();
      var again = $("panel-map").querySelector(
        '[data-send="' + chip.dataset.send + '"]',
      );
      if (again) again.focus();
    }
  });
  // #endregion [S36] Fence Controls
  // #endregion [S35] Map Tab

  // #region [S37] Trade Tab
  /* 
=============================================================== 
---------- Trade Tab ----------
=============================================================== 
*/
  // Value of one side of the offer. What you give is valued at the trader's buy price
  // (extra for what they want); what you get is valued at the normal price.
  function tradeValue(side) {
    return RESOURCES.reduce(function (sum, r) {
      var each = side === "give" ? buyValue(r.id) : TRADE_VALUE[r.id];
      return sum + (state.trade[side][r.id] || 0) * each;
    }, 0);
  }

  // Share of the trader's value you must offer: the difficulty's markup,
  // lowered if someone in the group is a Negotiator, raised by a Splurger.
  function tradeNeed() {
    return (
      D.tradeMarkup *
      (hasSkill("Negotiator") ? 1 - SK.Negotiator.tradeDiscount : 1) *
      (hasTrait("Splurger") ? TR.Splurger.tradeMarkup : 1) *
      // Word gets around about a group that turns people away (balance.js [B3b]).
      (reputation() === "bad" ? MOR.reputation.tradeMarkup : 1)
    );
  }

  // The Trade tab: the trader, both sides of the offer, and whether they'll accept.
  function renderTrade() {
    // No trader around: say so instead of showing an empty trade screen.
    var t = state.trader;
    if (!traderHere()) {
      $("panel-trade").innerHTML =
        '<div class="panel-head"><h2>Trade</h2></div>' +
        '<div class="card trade-empty"><h3>No trader nearby</h3><p class="muted">' +
        esc(t.name) +
        " has moved on. Word is the next trader will pass by in about " +
        plural(t.nextIn, "day") +
        ".</p></div>";
      return;
    }
    // Wanted items as readable labels, e.g. "Food and Water".
    var wantLabels = t.wants
      .map(function (w) {
        return RESOURCES.find(function (r) {
          return r.id === w;
        }).label;
      })
      .join(" and ");
    var markupPct = Math.round((D.tradeMarkup - 1) * 100);
    var give = tradeValue("give"),
      get = tradeValue("get");
    var need = Math.ceil(get * tradeNeed());
    var share = give + get === 0 ? 0 : Math.round((give / (give + get)) * 100);

    // How good the deal is for the trader, for the bar's colour:
    // deep red (won't take it), red (almost), green (accepts), deep green
    // (a really good deal for them).
    var deal = !get
      ? ""
      : give < need * B.trade.closeShare
        ? "deal-no"
        : give < need
          ? "deal-close"
          : give < need * B.trade.greatShare
            ? "deal-yes"
            : "deal-great";
    var DEAL_LABELS = {
      "deal-no": "Won't accept",
      "deal-close": "Almost",
      "deal-yes": "Accepts",
      "deal-great": "A great deal for them",
    };

    // Plain-language status of the offer.
    var msg,
      ok = false;
    if (!get) {
      msg =
        "Pick what you want from " +
        t.name +
        "'s side. You can make as many trades as you like while they're here.";
    } else if (give < need) {
      msg =
        t.name +
        " wants " +
        (need - give) +
        " more value. Add more to your side.";
    } else {
      ok = true;
      msg =
        t.name +
        " will accept this trade." +
        (give > need
          ? " You're offering " + (give - need) + " more value than needed."
          : "");
    }

    // One side of the trade: a row per resource with − and + steppers.
    function column(side, title, haveLabel, head) {
      return (
        '<div class="card trade-side">' +
        (head || "") +
        '<h3 class="eyebrow">' +
        title +
        "</h3>" +
        '<div class="trade-row trade-head small muted"><span>Item</span><span>' +
        haveLabel +
        "</span><span></span><span>Pick</span><span></span></div>" +
        RESOURCES.map(function (r) {
          var n = state.trade[side][r.id] || 0;
          var have = side === "give" ? state.resources[r.id] : t.stock[r.id];
          var wanted = side === "give" && t.wants.indexOf(r.id) !== -1;
          var worth = side === "give" ? buyValue(r.id) : TRADE_VALUE[r.id];
          // How many there are, and how many will be left after this offer.
          // A trader with none left shows "Sold out" instead of 00.
          var soldOut = side === "get" && have === 0;
          var haveCell = soldOut
            ? '<span class="have sold-out-tag">Sold out</span>'
            : '<span class="have"><strong>' +
              pad(have) +
              "</strong>" +
              (n > 0
                ? '<span class="left">' + pad(have - n) + " left</span>"
                : "") +
              "</span>";
          return (
            '<div class="trade-row' +
            (soldOut ? " sold-out" : "") +
            '"><span class="res-name"><img src="assets/icons/resources/' +
            r.id +
            '.png" alt="" width="20" height="20">' +
            r.label +
            '<span class="worth' +
            (wanted ? " wanted" : "") +
            '">worth ' +
            worth +
            (wanted ? " · wanted" : "") +
            "</span>" +
            "</span>" +
            haveCell +
            '<button class="stepper" type="button" data-side="' +
            side +
            '" data-res="' +
            r.id +
            '" data-delta="-1"' +
            (n <= 0 ? " disabled" : "") +
            ' aria-label="' +
            (side === "give" ? "Give" : "Get") +
            " one less " +
            r.label +
            '">−</button>' +
            '<output aria-label="' +
            r.label +
            " to " +
            side +
            '">' +
            n +
            "</output>" +
            '<button class="stepper" type="button" data-side="' +
            side +
            '" data-res="' +
            r.id +
            '" data-delta="1"' +
            (n >= have ? " disabled" : "") +
            ' aria-label="' +
            (side === "give" ? "Give" : "Get") +
            " one more " +
            r.label +
            '">+</button></div>'
          );
        }).join("") +
        "</div>"
      );
    }
    // Each side has a picture on top: your backpack over your stores, the
    // trader over theirs.
    var yourHead =
      '<div class="trade-who"><img class="avatar portrait" src="assets/images/minigames/tool_backpack.png" alt=""><div><h3>Your stores</h3>' +
      '<p class="small muted">What ' +
      esc(state.shelter) +
      " can spare.</p></div></div>";
    var theirHead =
      '<div class="trade-who trader"><img class="avatar portrait" src="assets/images/people/trader.png" alt=""><div><h3>' +
      esc(t.name) +
      "</h3>" +
      '<p class="small muted">' +
      esc(t.title) +
      " · leaves in " +
      plural(t.leaves, "day") +
      " · pays extra for " +
      wantLabels +
      (markupPct
        ? " · asks " + markupPct + "% more than things are worth"
        : "") +
      "</p></div></div>";
    $("panel-trade").innerHTML =
      '<div class="panel-head"><h2>Trade</h2></div>' +
      '<div class="trade-cols">' +
      column("give", "You give", "You have", yourHead) +
      column("get", "You get", "In stock", theirHead) +
      "</div>" +
      '<div class="card trade-bar"><div>' +
      '<div class="labels"><span>Your offer · value ' +
      pad(give) +
      "</span><span>" +
      esc(t.name) +
      "'s offer · value " +
      pad(get) +
      "</span></div>" +
      '<div class="balance ' +
      deal +
      '" style="--accept:' +
      Math.round((tradeNeed() / (1 + tradeNeed())) * 100) +
      '%" role="meter" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' +
      share +
      '" aria-label="Your share of the trade"><span style="width:' +
      share +
      '%"></span></div>' +
      '<p class="trade-msg ' +
      (ok ? "good" : get ? "bad" : "") +
      '" aria-live="polite">' +
      (deal
        ? '<span class="deal-tag ' +
          deal +
          '">' +
          DEAL_LABELS[deal] +
          "</span> "
        : "") +
      msg +
      "</p></div>" +
      '<div class="choices"><button class="btn btn-quiet" type="button" id="trade-clear">Clear</button>' +
      '<button class="btn btn-primary" type="button" id="trade-propose"' +
      (ok ? "" : " disabled") +
      ">Propose trade</button></div></div>";
    // Each trader has their own portrait (trader_<id>.png); trader.png if it's missing.
    AT.showArt(
      $("panel-trade").querySelector(".trade-who.trader .avatar"),
      "trader_" + t.id,
      "trader",
    );
  }
  // Trade clicks: the steppers, Clear, and Propose trade.
  $("panel-trade").addEventListener("click", function (e) {
    var step = e.target.closest("[data-delta]");
    if (step) {
      var side = state.trade[step.dataset.side];
      side[step.dataset.res] = Math.max(
        0,
        (side[step.dataset.res] || 0) + Number(step.dataset.delta),
      );
      renderTrade();
      var same = $("panel-trade").querySelector(
        '[data-side="' +
          step.dataset.side +
          '"][data-res="' +
          step.dataset.res +
          '"][data-delta="' +
          step.dataset.delta +
          '"]',
      );
      if (same && !same.disabled) same.focus();
      return;
    }
    if (e.target.id === "trade-clear") {
      state.trade = { give: {}, get: {} };
      renderTrade();
    }
    if (e.target.id === "trade-propose") {
      var give = tradeValue("give"),
        get = tradeValue("get");
      if (get === 0) {
        toast("Pick something you want from the trader first.");
        return;
      }
      var t = state.trader;
      if (give < Math.ceil(get * tradeNeed())) {
        toast(t.name + " shakes their head. Offer more.");
        return;
      }
      var gaveList = {},
        gotList = {};
      RESOURCES.forEach(function (r) {
        var gave = state.trade.give[r.id] || 0,
          got = state.trade.get[r.id] || 0;
        state.resources[r.id] += got - gave;
        t.stock[r.id] -= got;
        // Traders keep what they wanted; anything else goes into their stock to sell on.
        if (t.wants.indexOf(r.id) === -1) t.stock[r.id] += gave;
        if (gave) gaveList[r.id] = gave;
        if (got) gotList[r.id] = got;
      });
      addLog(
        "trade",
        "Traded with " +
          t.name +
          ": gave " +
          AT.minigames.describe(gaveList) +
          ", got " +
          AT.minigames.describe(gotList) +
          ".",
        "good",
      );
      toast("Trade accepted.");
      actionSounds(["cardboardBox", ["canJiggle", 350]]);
      state.trade = { give: {}, get: {} };
      renderAll();
    }
  });
  // #endregion [S37] Trade Tab

  // #region [S38] Log Tab
  /* 
=============================================================== 
---------- Log Tab ----------
=============================================================== 
*/
  function renderLog() {
    var entries = state.log.filter(function (l) {
      return state.logFilter === "all" || l.cat === state.logFilter;
    });
    var days = [];
    entries
      .slice()
      .reverse()
      .forEach(function (l) {
        var group = days.find(function (d) {
          return d.day === l.day;
        });
        if (!group) {
          group = { day: l.day, items: [] };
          days.push(group);
        }
        group.items.push(l);
      });
    // Each day folds open. Today (or the latest day shown) starts open,
    // older days start closed, and the player's own choices are remembered.
    $("panel-log").innerHTML =
      '<div class="panel-head"><h2>Log</h2></div>' +
      '<p class="small muted log-intro">The full history of this run. Dawn and dusk reports show each day as it happens.</p>' +
      '<div class="filters" role="group" aria-label="Filter the log">' +
      LOG_FILTERS.map(function (f) {
        return (
          '<button class="filter" type="button" data-filter="' +
          f.id +
          '" aria-pressed="' +
          (f.id === state.logFilter) +
          '">' +
          f.label +
          "</button>"
        );
      }).join("") +
      "</div>" +
      (days.length === 0
        ? '<p class="card empty">Nothing here yet.</p>'
        : days
            .map(function (d, i) {
              var open =
                d.day in state.logOpen ? state.logOpen[d.day] : i === 0;
              return (
                '<details class="log-day" data-day="' +
                d.day +
                '"' +
                (open ? " open" : "") +
                '><summary><span class="eyebrow">Day ' +
                pad(d.day) +
                '</span><span class="small muted">' +
                d.items.length +
                (d.items.length === 1 ? " entry" : " entries") +
                "</span></summary><ol>" +
                d.items
                  .map(function (l) {
                    return (
                      '<li class="' +
                      l.tone +
                      '"><span class="chip">' +
                      LOG_LABELS[l.cat] +
                      "</span><span>" +
                      esc(l.text) +
                      "</span></li>"
                    );
                  })
                  .join("") +
                "</ol></details>"
              );
            })
            .join(""));
  }

  // Log clicks: opening or closing a day, and the category filters.
  $("panel-log").addEventListener("click", function (e) {
    // Remember which days the player opens or closes. (The click lands
    // before the day folds, so the new state is the opposite of now.)
    var sum = e.target.closest("summary");
    if (sum) {
      var d = sum.parentElement;
      state.logOpen[d.dataset.day] = !d.open;
      actionSounds(["turnPage"]);
      return;
    }
    var f = e.target.closest("[data-filter]");
    if (!f) return;
    state.logFilter = f.dataset.filter;
    renderLog();
    $("panel-log")
      .querySelector('[data-filter="' + state.logFilter + '"]')
      .focus();
  });
  // #endregion [S38] Log Tab

  // #region [S39] Tab Switching
  /* 
=============================================================== 
---------- Tabs (ARIA tabs pattern: click, or Left/Right/Home/End) ----------
=============================================================== 
*/
  var tabs = Array.prototype.slice.call(
    document.querySelectorAll('[role="tab"]'),
  );

  // The shop bell rings the first time the player visits the trader each day,
  // and some traders say hello on top of it.
  function greetTrader() {
    var t = state.trader;
    if (!traderHere() || t.greeted) return;
    t.greeted = true;
    AT.playSounds(["shopBell"].concat(t.greet ? [[t.greet, 700]] : []), {
      channel: "trader",
      replace: true,
    });
  }

  // Shows one tab's panel and hides the rest. Opening the Log marks it read;
  // opening Trade rings the shop bell (once a day).
  function selectTab(tab, focus) {
    tabs.forEach(function (t) {
      var on = t === tab;
      t.setAttribute("aria-selected", on);
      t.tabIndex = on ? 0 : -1;
      $(t.getAttribute("aria-controls")).hidden = !on;
    });
    if (tab.id === "tab-log") state.logSeen = state.log.length;
    if (tab.id === "tab-trade") greetTrader();
    renderBadges();
    if (focus) tab.focus();
  }

  tabs.forEach(function (tab, i) {
    // Each tab opens on click.
    tab.addEventListener("click", function () {
      selectTab(tab);
    });
    // Arrow keys, Home and End move between tabs (the ARIA tabs pattern).
    tab.addEventListener("keydown", function (e) {
      var next = {
        ArrowRight: i + 1,
        ArrowLeft: i - 1,
        Home: 0,
        End: tabs.length - 1,
      }[e.key];
      if (next === undefined) return;
      e.preventDefault();
      selectTab(tabs[(next + tabs.length) % tabs.length], true);
    });
  });

  // Links that jump to another tab. data-who preselects that survivor on the Map.
  // Used inside pop-ups too (End day check), so close the pop-up first.
  document.addEventListener("click", function (e) {
    var go = e.target.closest("[data-goto]");
    if (!go) return;
    var dlg = go.closest("dialog");
    if (dlg) dlg.close();
    selectTab($("tab-" + go.dataset.goto), true);
  });
  // #endregion [S39] Tab Switching

  // #region [S40] End Day to Dawn
  /* 
---------- End day → dusk → night event → (mini-game) → dawn ----------
*/
  // End day checks the plan first. If anything won't work, it lists the
  // problems and lets the player go back or end the day anyway.
  // On wide screens the resources, the warnings and End day live in the
  // footer bar fixed to the bottom of the screen (resources on the left,
  // End day on the right). On small ones the resources go back to the top
  // bar and End day to the Today panel (where css/mobile.css floats it at
  // the bottom of the screen above the Today sheet).
  var endDayHome = $("end-day").parentNode;
  var endDayNext = $("end-day").nextSibling;
  var warnNext = $("warnings").nextSibling;
  var resHome = $("resources").parentNode;
  var resNext = $("resources").nextSibling;
  // Not on short screens (a phone or small tablet on its side), where a
  // second bar would leave almost no room for the game.
  var wideScreen = window.matchMedia("(min-width: 961px) and (min-height: 501px)");
  function moveToFooter() {
    var btn = $("end-day"),
      warns = $("warnings"),
      res = $("resources");
    if (wideScreen.matches) {
      $("footer-res").appendChild(res);
      $("footer-end").appendChild(warns);
      $("footer-end").appendChild(btn);
    } else {
      resHome.insertBefore(res, resNext);
      endDayHome.insertBefore(warns, warnNext);
      endDayHome.insertBefore(btn, endDayNext);
    }
    document.documentElement.classList.toggle("game-footer-on", wideScreen.matches);
  }
  moveToFooter();
  if (wideScreen.addEventListener) wideScreen.addEventListener("change", moveToFooter);

  $("end-day").addEventListener("click", function () {
    // Heads-ups (soft warnings) don't stop the day.
    var problems = planWarnings().filter(function (w) {
      return !w.soft;
    });
    if (!problems.length) {
      endDay();
      return;
    }
    actionSounds(["menu"]);
    $("confirm-list").innerHTML = problems.map(warnItem).join("");
    $("confirm-dialog").showModal();
    $("confirm-back").focus();
  });
  // "Go back" closes the check so the player can fix things.
  $("confirm-back").addEventListener("click", function () {
    $("confirm-dialog").close();
  });
  // "End day anyway" goes ahead despite the warnings.
  $("confirm-end").addEventListener("click", function () {
    $("confirm-dialog").close();
    endDay();
  });

  // #region [S41] Dusk (endDay)
  // Dusk: works out everything the day's tasks did, then shows the Dusk report.
  // Continue on the report moves on to the night event.
  function endDay() {
    // A match is struck as the light goes. The rest of dusk's sounds are cued
    // below and play with the Dusk report.
    endScene();
    sceneSounds(["match"]);
    // Everything logged from here on goes into the Dusk report pop-up.
    var duskMark = state.log.length;
    beginReport();
    // This is dusk where the results come in.
    // What each skill and trait does, with its numbers, is in balance.js [B5] and [B6].
    var scavenged = false; // true if anyone came home tonight (some events need it)
    state.cameBack = []; // where tonight's scavengers came home from (for needsFrom)
    // Anyone the player didn't give a task to today rests.
    var idle = home().filter(function (s) {
      return !s.task;
    });
    idle.forEach(function (s) {
      s.task = "Rest";
      note(s, "Rested", "", "no task picked");
    });
    if (idle.length)
      addLog(
        "base",
        nameList(
          idle.map(function (s) {
            return s.name;
          }),
        ) + " had no task today and rested.",
        "",
        true,
      );
    // Injured survivors working today (checked now, so a scavenger hurt on
    // today's trip isn't hit twice). Their wound gets worse at dusk unless
    // someone on Heal treats them (see below).
    // Anyone kept in quarantine (an Infected card) rests, whatever their card said.
    home().forEach(function (s) {
      if (s.quarantined && quarantined(s)) {
        s.task = "Rest";
        s.target = null;
      }
    });
    var woundedWorking = home().filter(woundWorsens);
    var treated = [];
    var scavengers = alive().filter(function (s) {
      return s.task === "Scavenge" && s.target;
    });
    var cameHome = []; // scavengers who came home with a haul tonight
    scavengers.forEach(function (s) {
      var loc = findLoc(s.target);

      // Already away on a long trip: one day closer to home. They only bring
      // their haul back on the day the trip ends (away reaches 0).
      if (s.away) {
        s.away -= 1;
        if (s.away > 0) {
          note(s, "Still out", "", "at the " + loc.name);
          addLog(
            "exploring",
            s.name + " is still out at the " + loc.name + ".",
            "",
            true,
          );
          return;
        }
      } else {
        // At breaking point they won't set foot outside (balance.js [B3b]).
        if (breaking(s)) {
          note(s, "Refused to go out", "bad", "at breaking point");
          addLog(
            "exploring",
            s.name + " refused to go out. They're at breaking point.",
            "bad",
            true,
          );
          return;
        }
        // Bleeding, they'd leave a trail for the dead (balance.js [B4b]).
        if (has(s, "bleeding")) {
          note(s, "Stayed home", "bad", "still bleeding");
          addLog(
            "exploring",
            s.name + " stayed home. They're still bleeding.",
            "bad",
            true,
          );
          return;
        }
        if (s.fatigue >= B.survivors.tired) {
          note(s, "Too tired to scavenge", "bad", "stayed home");
          addLog(
            "exploring",
            s.name + " was too tired to scavenge and stayed home.",
            "",
            true,
          );
          return;
        }
        // A city event closed the place since it was picked.
        if (!canVisit(loc)) {
          note(
            s,
            "Couldn't get through",
            "bad",
            "the " + loc.name + " is closed",
          );
          addLog(
            "exploring",
            s.name +
              " couldn't get through to the " +
              loc.name +
              " and came back.",
            "",
            true,
          );
          return;
        }
        // Setting out on a long trip: away from tonight until dusk on the last day.
        if (loc.travel > 1) {
          s.away = loc.travel - 1;
          var back = s.away === 1 ? "tomorrow" : "in " + plural(s.away, "day");
          note(s, "Set out", "", "for the " + loc.name + ", back " + back);
          addLog(
            "exploring",
            s.name +
              " set out for the " +
              loc.name +
              ". Back at dusk " +
              back +
              ".",
            "",
            true,
          );
          return;
        }
      }
      // Some days a scavenger finds a bottle and doesn't make it back until
      // tomorrow. They bring the haul home then.
      if (
        s.trait === "Alcoholic" &&
        !s.lingered &&
        rng() < TR.Alcoholic.chance
      ) {
        s.lingered = true;
        s.away = 1;
        note(s, "Didn't come back", "bad", "still at the " + loc.name);
        addLog(
          "exploring",
          s.name + " didn't come back from the " + loc.name + " tonight.",
          "bad",
          true,
        );
        return;
      }
      s.lingered = false;
      scavenged = true;
      state.cameBack.push(loc.id);
      var events = cityAt(loc);
      // Riskier places hold more, bigger places more again, and longer trips
      // bring back more, but every trip wears survivors out.
      var SC = B.scavenging;
      var haulRoll = function () {
        return (
          rollPair(SC.roll) + SC.perDanger * (loc.danger - 1) + (loc.size || 0)
        );
      };
      var found = haulRoll() + SC.extraPerTripDay * (loc.travel - 1);
      // Lucky rolls again (traits.Lucky.rolls in all) and keeps the best.
      if (s.trait === "Lucky")
        for (var r = 1; r < TR.Lucky.rolls; r++)
          found = Math.max(found, haulRoll());
      if (s.skill === "Scavenger") found += SK.Scavenger.find;
      if (s.trait === "Loner" && scavengers.length === 1)
        found += TR.Loner.find;
      if (
        s.trait === "Extrovert" &&
        scavengers.some(function (o) {
          return o !== s && o.target === s.target;
        })
      )
        found += TR.Extrovert.find;
      if (s.trait === "Clumsy") found += TR.Clumsy.find;
      // Morale: Inspired scavengers find more, Shaken ones less.
      found += moraleFind(s);
      if (has(s, "sick")) found -= MED.sickness.find;
      // Came home from here today (for bonds, after the loop).
      cameHome.push(s);
      // City events: looters, rival crews and so on leave less behind.
      events.forEach(function (c) {
        if (c.yield) found *= c.yield;
      });
      found = Math.max(0, Math.round(found * D.yield));
      // Each visit to the same place leaves less behind (down to revisitFloor).
      var visits = state.explored.filter(function (id) {
        return id === loc.id;
      }).length;
      found = Math.round(
        found * Math.max(SC.revisitFloor, 1 - visits * SC.revisitLoss),
      );
      var haul = {};
      for (var i = 0; i < found; i++) {
        var kind = loc.loot[Math.floor(rng() * loc.loot.length)];
        haul[kind] = (haul[kind] || 0) + 1;
      }
      // Ammo is scarcer on Hard (balance.js [B10b] ammo.hardFindLess).
      if (haul.ammo && state.difficulty === "hard")
        haul.ammo = Math.max(0, haul.ammo - AM.hardFindLess) || undefined;
      if (!haul.ammo) delete haul.ammo;
      if (s.skill === "Hunter") haul.food = (haul.food || 0) + SK.Hunter.food;
      if (s.trait === "Hoarder")
        haul.materials = (haul.materials || 0) + TR.Hoarder.materials;
      // City events can leave extra supplies (an airdrop, a relief truck...).
      events.forEach(function (c) {
        Object.keys(c.extra || {}).forEach(function (k) {
          haul[k] = (haul[k] || 0) + c.extra[k];
        });
      });
      var total = 0;
      Object.keys(haul).forEach(function (k) {
        changeSupply(k, haul[k]);
        total += haul[k];
      });
      state.suppliesGathered += total;
      state.explored.push(loc.id);
      if (total) {
        supplyPills(haul, "good").forEach(function (p) {
          note(s, p.text, p.tone, "", p.icon);
        });
      } else {
        note(s, "Found nothing", "", "at the " + loc.name);
      }
      addLog(
        "exploring",
        s.name +
          " scavenged the " +
          loc.name +
          (total
            ? " and brought back " + AT.minigames.describe(haul) + "."
            : " but found nothing."),
        "",
        true,
      );
      tire(s, workFatigue(s, tripFatigue()) * loc.travel);
      // City events can make a place more (or less) dangerous for the trip.
      var danger = dangerAt(loc);
      if (rng() < D.scavRisk * danger) {
        hurt(
          s,
          SC.injuryPerDanger * danger,
          "exploring",
          "was attacked at the " + loc.name,
        );
        // An attack can leave them bleeding, and a bite can infect (balance.js [B4b]).
        maybeBleed(s, "exploring", "attacked at the " + loc.name);
        maybeInfect(s, 1, "exploring");
      }
      // Sometimes they meet someone out there who wants to join (needs a free bed).
      var people = events.reduce(function (p, c) {
        return p + (c.people || 0);
      }, loc.people || 0);
      // A group known for turning people away meets fewer who want to join.
      if (reputation() === "bad") people *= MOR.reputation.recruitChance;
      if (s.alive && rng() < people) {
        recruit("exploring", "that " + s.name + " met at the " + loc.name);
      }
    });

    // Scavenging the same place together brings people closer (see closestTo).
    cameHome.forEach(function (a, i) {
      cameHome.slice(i + 1).forEach(function (b) {
        if (a.target === b.target) addBond(a, b);
      });
    });

    // The scavengers come home and unpack.
    if (scavenged) {
      cue("doorClose", 1200);
      cue("rummage", 1700);
    }

    // Facilities that make something every day. Fractions (an Herb Garden's
    // half a medicine, rain barrels in a dry spell) build up until they're whole.
    var MADE_BY = {
      water: "water supply",
      food: "kitchen and garden",
      medicine: "infirmary",
    };
    ["water", "food", "medicine"].forEach(function (k) {
      var made = madeTonight(k);
      state.bank[k] = state.bank[k] + bonus(k) - made;
      if (!made) return;
      changeSupply(k, made);
      addLog(
        "base",
        "The " +
          MADE_BY[k] +
          " made " +
          made +
          " " +
          k +
          (k === "water" && cityHas("drought") ? " (a dry spell)" : "") +
          ".",
      );
    });
    // A Reloading Bench turns materials into ammo.
    // The Reloading Bench: each round costs benchCost materials (balance.js [B7]).
    var perRound = Math.max(1, bonus("benchCost"));
    var crafted = Math.min(
      bonus("ammoCraft"),
      Math.floor(state.resources.materials / perRound),
    );
    if (crafted) {
      changeSupply("materials", -crafted * perRound);
      changeSupply("ammo", crafted);
      addLog(
        "base",
        "The Reloading Bench turned " +
          plural(crafted * perRound, "material") +
          " into " +
          plural(crafted, "round") +
          ".",
      );
    }

    // Construction: every rested builder gives tasks.buildPerBuilder days of
    // work, pooled and spent on the oldest job first (see buildPlan).
    // A finished upgrade works from tomorrow on.
    var plan = buildPlan();
    jobQueue().forEach(function (q) {
      var f = q.f;
      var job = q.job;
      var u = q.u;
      var work = plan.work[job.id] || 0;
      if (!work) {
        addLog(
          "base",
          builders().length
            ? "The " + u.name + " waited: the builders were busy on older jobs."
            : "No one worked on the " + u.name + " today.",
        );
        return;
      }
      job.left -= work;
      if (job.left > 0) return;
      f.building = null;
      cue(f.sound, 2000);
      report.built.push(u.name);
      if (job.repair) {
        f.damaged.splice(f.damaged.indexOf(u.id), 1);
        addLog("base", "The " + u.name + " is repaired.", "good");
        return;
      }
      f.built.push(u.id);
      addLog("base", f.name + ": " + u.name + " built. " + u.effect, "good");
    });

    // Who gets treated on Heal, and how (see healPlan), now everyone's home.
    var dayPlan = healPlan();
    // Each survivor at the shelter does their task.
    home().forEach(function (s) {
      if (
        s.task === "Build" &&
        s.skill === "Mechanic" &&
        s.fatigue < B.survivors.tired
      ) {
        changeSupply("materials", salvageAmount());
        note(
          s,
          "+" + salvageAmount() + " materials",
          "good",
          "salvaged",
          "materials",
        );
        addLog(
          "base",
          s.name + " salvaged " + salvageAmount() + " materials.",
          "",
          true,
        );
      }
      if (s.task === "Rest" && s.health < 100 && has(s, "infected")) {
        // An infection stops rest doing any good (balance.js [B4b]).
        if (seenInfected(s))
          note(s, "Rest didn't help", "bad", "the infection needs medicine");
      } else if (s.task === "Rest" && s.health < 100) {
        // Everyone mends a little with rest; an infirmary helps a lot more,
        // and Quick healers mend faster still.
        var mend =
          (s.trait === "Quick healer" ? TR["Quick healer"].restHeal : 0) +
          bonus("restHeal");
        if (mend) {
          heal(s, mend);
          var where = builtCount(facility("infirmary"))
            ? " in the infirmary"
            : "";
          note(s, "+" + mend + " health", "good", "rested" + where);
          addLog(
            "base",
            s.name + " rested" + where + " and recovered " + mend + " health.",
            "",
            true,
          );
        }
      }
      if (s.task === "Heal") {
        // Wound care or medicine for each of their patients (see healPlan).
        dayPlan
          .filter(function (t) {
            return t.healer === s;
          })
          .forEach(function (t) {
            treat(t);
            treated.push(t.patient);
          });
      }
      // Rest lowers fatigue (more with better beds); every other task raises it
      // (scavenging was counted above).
      if (s.task === "Rest") {
        tire(s, -bonus("rest"));
        changeMorale(s, bonus("restMorale"));
      } else if (s.task !== "Scavenge") {
        tire(s, workFatigue(s, B.tasks.workFatigue));
      }
    });

    // Untreated wounds get worse on anyone who worked through them today.
    woundedWorking.forEach(function (s) {
      if (!s.alive || treated.indexOf(s) !== -1) return;
      hurt(
        s,
        B.survivors.woundWorsen,
        "base",
        "worked through an untreated wound and it got worse",
      );
    });

    // Bleeding, sickness and infections run their course (balance.js [B4b]).
    tickConditions();

    // A Drug addict sometimes helps themself to the medicine cabinet.
    home().forEach(function (s) {
      if (
        s.alive &&
        s.trait === "Drug addict" &&
        state.resources.medicine > 0 &&
        rng() < TR["Drug addict"].medicine
      ) {
        changeSupply("medicine", -1);
        addLog("base", "1 medicine is missing from the cabinet.", "bad");
      }
    });

    // Dinner. Anyone away on a trip lives off the land and isn't counted.
    var needFood = foodNeeded();
    var eaten = Math.min(state.resources.food, needFood);
    var needWater = waterNeeded();
    var drunk = Math.min(state.resources.water, needWater);
    changeSupply("food", -eaten);
    changeSupply("water", -drunk);
    // Dinner: a can cracked open, then water poured out.
    if (drunk) {
      cue("canOpen", 2700);
      cue("pourWater", 3100);
    }
    addLog(
      "base",
      "The group ate " + eaten + " food and drank " + drunk + " water at dusk.",
      "",
      true,
    );

    // Big stockpiles of food go off unless there's somewhere cool to keep them.
    var spoiled = bonus("keepFood")
      ? 0
      : Math.floor(
          Math.max(0, state.resources.food - B.tasks.spoil.above) *
            B.tasks.spoil.rate,
        );
    if (spoiled) {
      changeSupply("food", -spoiled);
      addLog(
        "base",
        plural(spoiled, "food") + " spoiled in the stores.",
        "bad",
      );
    }

    // Going short on food builds hunger; going short on water hurts right away.
    // What there is gets shared out, so it matters how short the group is:
    // 1 water short among 4 people costs each of them a quarter of starveDmg,
    // and with nothing at all to drink everyone takes the full amount.
    var shortFood = needFood - eaten;
    var shortWater = needWater - drunk;
    var foodShare = needFood ? shortFood / needFood : 0; // 0 = everyone ate, 1 = nobody did
    var thirst =
      shortWater > 0 ? Math.ceil((D.starveDmg * shortWater) / needWater) : 0;
    if (shortFood > 0) {
      report.short.food = shortFood;
      addLog("base", "There was not enough food for everyone.", "bad", true);
    }
    if (shortWater > 0) {
      report.short.water = shortWater;
      addLog("base", "There was not enough water for everyone.", "bad", true);
    }
    // A hot meal: anyone on Cook lifts everyone's morale, as long as there
    // was food for everyone (tasks.cookMorale). One cook is enough.
    var cooks = home().filter(function (s) {
      return s.task === "Cook";
    });
    if (cooks.length && eaten > 0 && shortFood <= 0) {
      home().forEach(function (s) {
        changeMorale(s, B.tasks.cookMorale);
      });
      cue("stove", 2000);
      addLog(
        "base",
        cooks[0].name +
          " cooked a hot meal. Everyone +" +
          B.tasks.cookMorale +
          " morale.",
        "good",
      );
    }
    home().forEach(function (s) {
      // Fed: hunger drops by survivors.fed. Nothing to eat: + survivors.unfed.
      // Short rations land in between.
      var SV = B.survivors;
      s.hunger = Math.max(
        0,
        Math.min(
          100,
          s.hunger + Math.round(-SV.fed + (SV.unfed + SV.fed) * foodShare),
        ),
      );
      if (shortFood > 0) changeMorale(s, -SV.shortMorale);
      if (thirst) {
        hurt(s, thirst, "base", "is dehydrated");
        // Short of water, some drink whatever they can find (balance.js [B4b]).
        maybeSicken(s, MED.sickness.dirtyWater, "base", "drank bad water");
      }
      if (s.alive && s.hunger >= SV.starvingAt)
        hurt(s, D.starveDmg, "base", "is starving");
    });

    // Another day wears on everyone at the shelter (balance.js [B3b]): a
    // little morale goes, more if they're hungry, hurt or exhausted or there
    // aren't enough beds, and comforts (a Common Room, chickens) give some back.
    var crowded = alive().length > bedCount();
    if (crowded) {
      addLog(
        "base",
        "There aren't enough beds. People slept on the floor, and tempers are short.",
        "bad",
      );
      // Packed in together, sickness gets going (balance.js [B4b]).
      home().forEach(function (s) {
        maybeSicken(s, MED.sickness.crowded, "base", "slept crowded on the floor");
      });
    }
    home().forEach(function (s) {
      changeMorale(
        s,
        bonus("dailyMorale") -
          moraleWear() -
          (s.hunger >= MOR.hungryAt ? MOR.hungry : 0) -
          (s.health < B.survivors.injuredBelow ? MOR.hurt : 0) -
          (s.fatigue >= MOR.exhaustedAt ? MOR.exhausted : 0) -
          (crowded ? MOR.crowded : 0),
      );
    });

    // Talk: a day spent with someone lifts them, and the talker a little.
    // A Kind talker does more (balance.js morale.talk).
    var talked = false;
    home().forEach(function (s) {
      if (s.task !== "Talk" || !s.alive) return;
      var p = talkPartner(s);
      if (!p) {
        note(s, "No one to talk to", "", "everyone else is out");
        return;
      }
      var T = MOR.talk;
      var lift = T.partner + (s.trait === "Kind" ? T.kind : 0);
      changeMorale(p, lift);
      changeMorale(s, T.self);
      addBond(s, p);
      talked = true;
      note(p, "+" + lift + " morale", "good", "talked with " + s.name);
      note(s, "+" + T.self + " morale", "good", "talked with " + p.name);
      addLog(
        "base",
        s.name + " spent the day talking with " + p.name + ".",
        "good",
        true,
      );
    });
    if (talked) cue("fireCrackle", 1500);

    // The people in the group get to each other, for better and worse.
    home().forEach(function (s) {
      if (!s.alive) return;
      var others = home().filter(function (o) {
        return o !== s && o.alive;
      });
      if (s.trait === "Motivational" && others.length) {
        var low = others.reduce(function (a, b) {
          return b.morale < a.morale ? b : a;
        });
        if (low.morale < 100) {
          changeMorale(low, TR.Motivational.morale);
          note(
            low,
            "+" + TR.Motivational.morale + " morale",
            "good",
            "a talk with " + s.name,
          );
          addLog(
            "base",
            s.name + " sat up late talking with " + low.name + ".",
            "good",
          );
        }
      }
      if (
        s.trait === "Argumentative" &&
        others.length &&
        rng() < TR.Argumentative.chance
      ) {
        var target = others[Math.floor(rng() * others.length)];
        changeMorale(target, -TR.Argumentative.morale);
        note(
          target,
          "−" + TR.Argumentative.morale + " morale",
          "bad",
          "a row with " + s.name,
        );
        addLog(
          "base",
          s.name + " and " + target.name + " got into a shouting match.",
          "bad",
          true,
        );
      }
      if (s.trait === "Forgetful" && rng() < TR.Forgetful.chance) {
        var lost = {};
        for (var n = 0; n < TR.Forgetful.lose; n++) {
          var pool = Object.keys(state.resources).filter(function (k) {
            return state.resources[k] - (lost[k] || 0) > 0;
          });
          if (!pool.length) break;
          var k = pool[Math.floor(rng() * pool.length)];
          lost[k] = (lost[k] || 0) + 1;
        }
        if (Object.keys(lost).length) {
          Object.keys(lost).forEach(function (k) {
            changeSupply(k, -lost[k]);
          });
          addLog(
            "base",
            "Nobody can find " +
              AT.minigames.describe(lost) +
              ". " +
              s.name +
              " was the last one to have it.",
            "bad",
            true,
          );
        }
      }
    });

    // Moods spread: everyone at the shelter moves a little toward the group's
    // average (balance.js morale.drift).
    var group = home();
    if (group.length > 1) {
      var avg =
        group.reduce(function (t, s) {
          return t + s.morale;
        }, 0) / group.length;
      group
        .map(function (s) {
          return [s, Math.round((avg - s.morale) * MOR.drift)];
        })
        .forEach(function (pair) {
          changeMorale(pair[0], pair[1]);
        });
    }

    // At breaking point, once the player has had a day's warning, someone may
    // walk out in the night (balance.js morale.breaking).
    var desertChance = AT.balance.byDifficulty(
      MOR.breaking.desert,
      state.difficulty,
    );
    home().forEach(function (s) {
      if (s.alive && breaking(s) && s.breakingWarned && rng() < desertChance)
        desert(s);
    });

    // Switch to Dusk and show what happened today. Continue moves on to the night.
    state.phase = "dusk";
    renderAll();
    var duskEntries = state.log.slice(duskMark);
    if (!alive().length) {
      showReport({
        kind: "dusk",
        final: true,
        kicker: "Dusk · Day " + pad(state.day),
        title: "No one is left",
        art: "end_lose",
        entries: duskEntries,
        button: "See how it ended",
        next: function () {
          endRun(false);
        },
      });
      return;
    }
    var tonight = pickEvent("night", scavenged);
    showReport({
      kind: "dusk",
      kicker: "Dusk · Day " + pad(state.day),
      title: "Dusk report",
      entries: duskEntries,
      button: "Continue to night",
      next: function () {
        state.phase = "night";
        renderAll();
        if (tonight) openEvent(tonight, "night");
        else {
          eventMark = state.log.length;
          beginReport();
          state.eventTime = "night";
          finishNight();
        }
      },
    });
  }
  // #endregion [S41] Dusk (endDay)

  // #region [S42] Report pop-up
  // ---------- Report pop-up ----------
  // Shows what happened in sections (see [S42b]) and waits for Continue before
  // running opts.next.
  // opts = { kind: "dusk" | "dawn" | "morning", kicker, title, entries (the log
  // lines, for the Full log), art (optional image name), button, next,
  // final (true when the run ends next: no tips), headline (optional override) }
  var reportNext = null;
  // Fills in and opens the report pop-up.
  function showReport(opts) {
    // Anyone who joined since the last report is named first (not when the
    // run is ending).
    if (!opts.final && newcomersToName()) {
      nameNewcomers(function () {
        showReport(opts);
      });
      return;
    }
    $("report-kicker").textContent = opts.kicker;
    $("report-title").textContent = opts.title;
    var art = $("report-art");
    art.hidden = !opts.art;
    if (opts.art) art.src = AT.artSrc(opts.art);
    $("report-body").innerHTML = reportHtml(opts);
    $("report-body").scrollTop = 0;
    $("report-continue").textContent = opts.button || "Continue";
    reportNext = opts.next;
    // Which report this is, for the tutorial tips (js/tutorial.js).
    $("report-dialog").dataset.kind = opts.kind || "";
    $("report-dialog").dataset.final = opts.final ? "true" : "false";
    $("report-dialog").showModal();
    $("report-continue").focus();
    // Only the story types out (at the Text speed setting; click it to skip).
    // Numbers and everything else show straight away.
    var story = $("report-body").querySelector(".rp-story-text");
    skipTyping = story ? AT.typeText(story, report.story.text) : function () {};
    // Paper for the report, with everything cued since the last one stacked on top.
    sceneSounds(["turnPage"].concat(cues));
    cues = [];
  }

  // Continue closes the report and runs whatever comes next (opts.next).
  $("report-continue").addEventListener("click", function () {
    var next = reportNext;
    reportNext = null;
    // Moving on: cut off whatever this report was still playing (or about to
    // play), and finish any text still being typed.
    endScene();
    skipTyping();
    $("report-dialog").close();
    if (next) next();
  });

  // #region [S42a] Report Data
  /*
---------- What goes into the next report ----------
Each report pop-up covers one stretch of the turn: dusk (endDay), the night
(the night event and the raid) or a morning event. While that stretch plays
out, the game fills in `report` as well as writing the log:
  startAlive  ids of everyone in the group when it began
  gained      supplies that came in, e.g. { food: 4 }
  spent       supplies that went out (eaten, used, paid, lost or fired)
  short       how much food or water dusk was short by
  notes       pills for each survivor's row, by survivor id (see note())
  story       the event and what the choice did (the only text that types out)
  effects     what the choice did to supplies and morale, as pills
  raid        the night raid: the defense in parts, the horde and the result
  died, left, hurt, joined, built   names for the headline
  news        log lines no other section shows (traders, buildings, unlocks...)
*/
  function newReport() {
    return {
      startAlive: alive().map(function (s) {
        return s.id;
      }),
      gained: {},
      spent: {},
      short: {},
      notes: {},
      story: null,
      effects: [],
      city: [], // city events that started (shown in the Dawn report)
      raid: null,
      died: [],
      left: [],
      hurt: [],
      joined: [],
      built: [],
      news: [],
    };
  }
  // Starts a new report: everything from here on goes into the next pop-up.
  function beginReport() {
    report = newReport();
  }
  // Changes a supply and counts it as coming in or going out for the next report.
  // Dusk and the night use this instead of changing state.resources directly.
  function changeSupply(k, n) {
    if (!n) return;
    state.resources[k] += n;
    var book = n > 0 ? report.gained : report.spent;
    book[k] = (book[k] || 0) + Math.abs(n);
  }
  // Adds a pill to a survivor's row in the next report. text is the main part
  // ("+10 health"), why the smaller part after it ("rested"), and icon an
  // optional resource id for its picture.
  function note(s, text, tone, why, icon) {
    if (!report.notes[s.id]) report.notes[s.id] = [];
    report.notes[s.id].push({
      text: text,
      tone: tone || "",
      why: why || "",
      icon: icon || "",
    });
  }
  // Pills for a set of supplies: { food: 3 } becomes "+3 food" with the food
  // icon. With tone "bad" they read as losses ("−3 food").
  function supplyPills(set, tone) {
    return RESOURCES.filter(function (r) {
      return (set || {})[r.id] > 0;
    }).map(function (r) {
      return {
        text: (tone === "bad" ? "−" : "+") + set[r.id] + " " + r.id,
        tone: tone,
        icon: r.id,
      };
    });
  }
  // Joins names into a sentence: "Liam", "Liam and Noah", "Liam, Noah and Emma".
  // word swaps "and" for something else, e.g. "or".
  function nameList(names, word) {
    if (names.length < 2) return names.join("");
    return (
      names.slice(0, -1).join(", ") +
      " " +
      (word || "and") +
      " " +
      names[names.length - 1]
    );
  }
  // The same names without repeats (someone can be hurt twice in one night).
  function uniqueNames(names) {
    return names.filter(function (n, i) {
      return names.indexOf(n) === i;
    });
  }
  // #endregion [S42a] Report Data

  // #region [S42b] Report Sections
  /*
---------- Report sections ----------
The pop-up is built from these sections, top to bottom. Each one only shows
when it has something to say:
  headline   the one thing that mattered most, in a coloured box
  story      the night or morning event: what you chose and what it did
  raid       your defense against the horde, and where that defense came from
  supplies   at dusk: each supply now, with what came in and what went out
             (after the night, the event and raid sections already show it)
  group      a row per survivor, with pills for what happened to them
  also       any other news (traders, finished buildings, the base's production)
  ahead      what to watch next: tonight's odds at dusk, the plan warnings at dawn
  full log   every log line, folded away
*/
  function reportHtml(opts) {
    return [
      reportHeadline(opts),
      reportStory(opts.kind),
      reportRaid(),
      reportCity(),
      reportSupplies(opts.kind),
      reportGroup(opts.kind),
      reportAlso(),
      opts.final ? "" : reportAhead(opts.kind),
      reportFullLog(opts.entries),
    ].join("");
  }

  // A section with a small heading. aside is optional muted text beside it.
  function rpSection(title, body, aside) {
    return (
      '<section class="rp-section"><h3>' +
      title +
      (aside ? ' <span class="rp-note">' + aside + "</span>" : "") +
      "</h3>" +
      body +
      "</section>"
    );
  }

  // One pill: "+4 food" with its icon, or "−15 health" with its reason after it.
  function rpPill(p) {
    return (
      '<span class="rp-pill ' +
      (p.tone || "") +
      '">' +
      (p.icon
        ? '<img src="assets/icons/resources/' +
          p.icon +
          '.png" alt="" width="18" height="18">'
        : "") +
      esc(p.text) +
      (p.why ? ' <span class="rp-why">' + esc(p.why) + "</span>" : "") +
      "</span>"
    );
  }
  function rpPills(list) {
    return '<span class="rp-pills">' + list.map(rpPill).join("") + "</span>";
  }

  // ---------- Headline ----------
  // A mark for each tone: the colour is never the only signal.
  var HEADLINE_MARKS = { bad: "!", good: "✓", "": "•" };
  function reportHeadline(opts) {
    var h = opts.headline || pickHeadline(opts.kind);
    if (!h) return "";
    return (
      '<p class="rp-headline ' +
      h.tone +
      '"><span class="rp-mark" aria-hidden="true">' +
      HEADLINE_MARKS[h.tone] +
      "</span><span>" +
      esc(h.text) +
      "</span></p>"
    );
  }
  // The one thing that mattered most. Deaths and people leaving come first,
  // then a breach, running out of food or water and injuries, then good news.
  function pickHeadline(kind) {
    var r = report;
    var hurt = uniqueNames(r.hurt);
    var were = function (list) {
      return list.length > 1 ? " were" : " was";
    };
    if (r.died.length)
      return { tone: "bad", text: nameList(r.died) + " did not survive." };
    if (r.left.length)
      return {
        tone: "bad",
        text: nameList(r.left) + " couldn't take any more and walked out.",
      };
    if (r.raid && !r.raid.held)
      return {
        tone: "bad",
        text:
          "The horde broke through." +
          (r.raid.hurt.length
            ? " " + nameList(r.raid.hurt) + were(r.raid.hurt) + " hurt."
            : ""),
      };
    if (r.short.food && r.short.water)
      return {
        tone: "bad",
        text: "Food and water ran out. Everyone at the shelter is dehydrated.",
      };
    if (r.short.water)
      return {
        tone: "bad",
        text: "The water ran out. Everyone at the shelter is dehydrated.",
      };
    if (r.short.food)
      return {
        tone: "bad",
        text: "There wasn't enough food for everyone. Hunger is building.",
      };
    if (hurt.length)
      return { tone: "bad", text: nameList(hurt) + were(hurt) + " hurt." };
    if (r.raid)
      return {
        tone: "good",
        text: "The horde couldn't get in. Everyone made it through the night.",
      };
    if (r.joined.length)
      return { tone: "good", text: nameList(r.joined) + " joined the group." };
    if (r.built.length)
      return { tone: "good", text: "Finished: " + nameList(r.built) + "." };
    if (kind === "dusk") return { tone: "", text: "A quiet day." };
    return null;
  }

  // ---------- Story (the night or morning event) ----------
  function reportStory(kind) {
    var st = report.story;
    if (!st && !report.effects.length) return "";
    return rpSection(
      kind === "morning" ? "This morning" : "Last night",
      '<div class="rp-story">' +
        (st
          ? "<strong>" +
            esc(st.title) +
            '</strong><p class="rp-story-text">' +
            esc(st.text) +
            "</p>"
          : "") +
        (report.effects.length ? rpPills(report.effects) : "") +
        "</div>",
    );
  }

  // ---------- Night raid ----------
  // Defense vs horde as a scoreboard, a bar built from walls, guards and ammo
  // with the horde marked on it, then where the defense came from and what
  // the ammo did.
  function reportRaid() {
    var r = report.raid;
    if (!r) return "";
    var p = r.parts;
    var scale = Math.max(r.threat, r.def, 1);
    var pct = function (n) {
      return Math.round((n / scale) * 1000) / 10;
    };
    var seg = function (n, cls) {
      return n
        ? '<span class="seg ' + cls + '" style="width:' + pct(n) + '%"></span>'
        : "";
    };
    var ammoWhy = r.shots
      ? "Fired " + plural(r.shots, "round") + " on their fire orders"
      : r.ammoIdle
        ? "No one on guard to fire it"
        : p.guards
          ? "Held fire"
          : "None to fire";
    var why = [
      ["Walls", p.walls, r.walls || "Not built yet", "walls"],
      [
        "Guards",
        p.guards,
        r.guards.length ? r.guards.join(", ") : "No one on guard",
        "guards",
      ],
      ["Ammo", p.ammo, ammoWhy, "ammo"],
    ]
      .map(function (w) {
        return (
          '<li class="part-' +
          w[3] +
          (w[1] ? "" : " zero") +
          '"><b><span class="part-swatch" aria-hidden="true"></span>' +
          w[0] +
          " " +
          w[1] +
          "</b>" +
          esc(w[2]) +
          "</li>"
        );
      })
      .join("");
    // One icon per round the guards could fire: solid if fired, faded if saved.
    var rounds = "";
    for (var i = 0; i < Math.min(r.ready, 12); i++)
      rounds +=
        '<img class="' +
        (i < r.shots ? "fired" : "saved") +
        '" src="assets/icons/resources/ammo.png" alt="" width="16" height="16">';
    // What the ammo changed, in one line.
    var ammoEffect = "";
    if (r.shots && r.held && r.without >= r.threat)
      ammoEffect =
        "Walls and guards would have held on their own. The " +
        plural(r.shots, "round") +
        " only made noise.";
    else if (r.shots && r.held && r.without < r.threat)
      ammoEffect =
        "Without ammo it was " +
        r.without +
        " vs " +
        r.threat +
        ": the horde would have got in. The guards' " +
        plural(r.shots, "round") +
        " held the wall.";
    else if (r.shots && !r.held)
      ammoEffect =
        "The guards' " +
        plural(r.shots, "round") +
        " cut the breach from " +
        (r.threat - r.without) +
        " to " +
        (r.threat - r.def) +
        ", so it hurt less.";
    else if (!r.shots && r.held && p.guards)
      ammoEffect = "They held fire and kept quiet, and the ammo is still there.";
    else if (!r.held && !r.shots && p.guards)
      ammoEffect =
        "No rounds fired. Each round would have added +" +
        r.per +
        " (Open fire is " +
        plural(AM.orders.open, "round") +
        " a guard).";
    if (r.short)
      ammoEffect +=
        (ammoEffect ? " " : "") +
        "The ammo ran out with " +
        plural(r.short, "round") +
        " still ordered.";
    if (r.noise)
      ammoEffect +=
        (ammoEffect ? " " : "") +
        "The gunfire will draw about " +
        Math.round(r.noise) +
        " more of them tomorrow.";
    if (r.heard)
      ammoEffect +=
        (ammoEffect ? " " : "") +
        "Earlier gunfire drew " +
        r.heard +
        " more of them tonight.";
    var result =
      (r.cougher ? r.cougher + "'s coughing drew more of them. " : "") +
      (r.held
        ? "Held by " + (r.def - r.threat) + ". The horde dispersed."
        : "Short by " +
          (r.threat - r.def) +
          "." +
          (r.hurt.length
            ? " " + nameList(r.hurt) + " got caught in the breach."
            : ""));
    if (r.wallsDown)
      result += " The " + r.wallsDown + " was damaged and needs repairing.";
    return rpSection(
      "The raid",
      '<div class="rp-raid">' +
        '<div class="rp-vs"><span><span class="rp-side">Your defense</span><span class="rp-big">' +
        r.def +
        '</span></span><span class="rp-vs-word" aria-hidden="true">vs</span>' +
        '<span class="rp-right"><span class="rp-side">Horde</span><span class="rp-big">' +
        r.threat +
        "</span></span></div>" +
        '<div class="rp-bar stacked" role="img" aria-label="Defense ' +
        r.def +
        " (walls " +
        p.walls +
        ", guards " +
        p.guards +
        ", ammo " +
        p.ammo +
        ") against a horde of " +
        r.threat +
        '">' +
        seg(p.walls, "walls") +
        seg(p.guards, "guards") +
        seg(p.ammo, "ammo") +
        '<span class="rp-horde-mark" style="left:' +
        pct(r.threat) +
        '%"></span></div>' +
        '<ul class="rp-parts">' +
        why +
        "</ul>" +
        (rounds || ammoEffect
          ? '<p class="rp-ammo">' +
            (rounds
              ? '<span class="rp-rounds" aria-hidden="true">' +
                rounds +
                "</span>"
              : "") +
            "<span>" +
            esc(ammoEffect) +
            "</span></p>"
          : "") +
        '<p class="rp-result ' +
        (r.held ? "good" : "bad") +
        '">' +
        esc(result) +
        "</p></div>",
    );
  }

  // ---------- Supplies ----------
  // A tile per supply: how much there is now, and what came in and went out.
  function reportSupplies(kind) {
    if (kind !== "dusk") return "";
    var r = report;
    var changed = RESOURCES.some(function (res) {
      return r.gained[res.id] || r.spent[res.id] || r.short[res.id];
    });
    if (!changed) return "";
    var tiles = RESOURCES.map(function (res) {
      var k = res.id,
        got = r.gained[k] || 0,
        used = r.spent[k] || 0,
        short = r.short[k] || 0;
      var shown =
        (got ? '<span class="up">+' + got + "</span> " : "") +
        (used ? '<span class="down">−' + used + "</span> " : "") +
        (short ? '<span class="down">short ' + short + "</span>" : "");
      // Screen readers get the tile as one sentence.
      var said =
        res.label +
        ": " +
        state.resources[k] +
        (got ? ", " + got + " in" : "") +
        (used ? ", " + used + " out" : "") +
        (short ? ", short by " + short : "");
      return (
        '<div class="rp-res' +
        (short ? " alert" : "") +
        '"><span class="visually-hidden">' +
        said +
        '</span><span aria-hidden="true"><img src="assets/icons/resources/' +
        k +
        '.png" alt="" width="26" height="26"><span class="rp-n">' +
        state.resources[k] +
        '</span><span class="rp-d">' +
        (shown || "&nbsp;") +
        '</span><span class="rp-lbl">' +
        res.label +
        "</span></span></div>"
      );
    }).join("");
    return rpSection(
      "Supplies after dinner",
      '<div class="rp-supplies">' + tiles + "</div>",
    );
  }

  // ---------- Your group ----------
  // At dusk everyone gets a row with their task. After the night or a morning
  // event, only the people something happened to.
  function reportGroup(kind) {
    var r = report;
    var dusk = kind === "dusk";
    var rows = state.survivors
      .filter(function (s) {
        var was = r.startAlive.indexOf(s.id) !== -1;
        return dusk ? was || r.notes[s.id] : r.notes[s.id];
      })
      .map(function (s) {
        var pills = (r.notes[s.id] || []).slice();
        if (dusk && s.alive && !s.away && s.task === "Guard")
          pills.push(guardPill(s));
        return (
          '<li class="rp-person' +
          (s.alive ? "" : " gone") +
          '"><img class="rp-face" src="assets/images/people/survivor-' +
          s.avatar +
          '.png" alt=""><span class="rp-who">' +
          esc(s.name) +
          "<small>" +
          esc(personLine(s, dusk)) +
          "</small></span>" +
          (pills.length
            ? rpPills(pills)
            : '<span class="rp-none">Nothing to report</span>') +
          "</li>"
        );
      });
    var made = "";
    if (kind === "dawn") {
      var safe = r.startAlive.filter(function (id) {
        return state.survivors.some(function (s) {
          return s.id === id && s.alive;
        });
      }).length;
      made = safe + " of " + r.startAlive.length + " made it through the night";
    }
    if (!rows.length && !made) return "";
    return rpSection(
      "Your group",
      rows.length
        ? '<ul class="rp-people">' + rows.join("") + "</ul>"
        : '<p class="rp-none">No one was hurt.</p>',
      made,
    );
  }
  // The small line under a name: what they did at dusk, or how they are now.
  function personLine(s, dusk) {
    if (!s.alive) return s.status === "Dead" ? "Died" : s.status; // Left, Kicked out, Executed
    if (report.startAlive.indexOf(s.id) === -1)
      return "New · " + s.skill + ", " + s.trait.toLowerCase();
    if (s.away) return "Away at the " + findLoc(s.target).name;
    if (!dusk) return "Health " + s.health;
    if (s.task === "Scavenge" && s.target)
      return "Scavenge · " + findLoc(s.target).name;
    if (s.task === "Talk") {
      var p = talkPartner(s);
      if (p) return "Talk · with " + p.name;
    }
    return s.task;
  }
  // At dusk, a guard's row says what they'll add tonight.
  function guardPill(s) {
    if (breaking(s))
      return { text: "Won't stand watch", tone: "bad", why: "at breaking point" };
    if (s.fatigue >= B.survivors.tired)
      return { text: "Too tired to guard", tone: "bad" };
    if (s.trait === "Coward") return { text: "Adds no defense", why: "hid" };
    return { text: "+" + guardPower(s) + " defense", why: "tonight" };
  }

  // ---------- Also ----------
  // Log lines no other section shows, so nothing is lost.
  // City events that started this dawn: what, where, for how long.
  function reportCity() {
    if (!report.city.length) return "";
    return rpSection(
      "Around the city",
      '<ul class="rp-news rp-city">' +
        report.city
          .map(function (id) {
            var c = cityEvent(id);
            return (
              "<li><span><strong>" +
              esc(c.title) +
              "</strong> · " +
              esc(cityWhere(c)) +
              ", " +
              plural(cityLeft(id), "day") +
              ". " +
              esc(c.text) +
              (cityEffectText(c)
                ? ' <span class="muted">(' + esc(cityEffectText(c)) + ")</span>"
                : "") +
              "</span></li>"
            );
          })
          .join("") +
        "</ul>",
    );
  }
  function reportAlso() {
    if (!report.news.length) return "";
    return rpSection(
      "Also",
      '<ul class="rp-news">' +
        report.news
          .map(function (e) {
            return (
              '<li class="' +
              e.tone +
              '"><span class="rp-dot" aria-hidden="true">' +
              HEADLINE_MARKS[e.tone] +
              "</span><span>" +
              esc(e.text) +
              "</span></li>"
            );
          })
          .join("") +
        "</ul>",
    );
  }

  // ---------- Ahead ----------
  // At dusk: tonight's odds (too late to change, but good to know) and any
  // food or water that will run short tomorrow. At dawn and in the morning:
  // the same warnings as the Today panel, since the day's plan comes next.
  function reportAhead(kind) {
    var lines = [];
    if (kind === "dusk") {
      var odds = tonightOdds();
      lines.push({
        label: "Tonight",
        tone: odds.level,
        text:
          "Defense " +
          odds.def +
          " vs a horde of " +
          (odds.exact ? odds.threat : hordeRange()) +
          ". " +
          odds.label +
          ".",
      });
      var fc = duskForecast();
      [
        ["Water", "water", fc.water],
        ["Food", "food", fc.food],
      ].forEach(function (f) {
        if (f[2].after < 0) {
          lines.push({
            label: "Tomorrow",
            tone: "bad",
            text:
              f[0] +
              " will run short by " +
              -f[2].after +
              " at dusk. " +
              whereToFind(f[1]),
          });
        }
      });
    } else {
      // Before anyone has a task, tonight's defense is bound to look short:
      // the "No task yet" line covers it.
      var idle = alive().some(function (s) {
        return !s.task && !s.away;
      });
      planWarnings()
        .filter(function (w) {
          return !(idle && w.defense);
        })
        .slice(0, 3)
        .forEach(function (w) {
          lines.push({
            label: "Today",
            tone: w.soft ? "info" : "bad",
            text: w.text,
          });
        });
    }
    if (!lines.length) return "";
    return (
      '<ul class="rp-ahead">' +
      lines
        .map(function (l) {
          return (
            '<li class="' +
            l.tone +
            '"><b>' +
            l.label +
            ":</b> <span>" +
            esc(l.text) +
            "</span></li>"
          );
        })
        .join("") +
      "</ul>"
    );
  }
  // Where to get more of a supply: open map locations that have it, the
  // facility that makes it, and the trader if one is here.
  function whereToFind(k) {
    var places = LOCATIONS.filter(function (loc) {
      return !isLocked(loc) && !isClosed(loc) && loc.loot.indexOf(k) !== -1;
    }).map(function (loc) {
      return loc.name;
    });
    var ways = [];
    if (places.length) ways.push("scavenge the " + nameList(places, "or"));
    var maker = { water: "water", food: "kitchen", medicine: "infirmary" }[k];
    var f = maker && facility(maker);
    var more =
      f &&
      f.upgrades.some(function (u) {
        return u.gives[k] && upgradeState(u).status === "open";
      });
    if (more)
      ways.push((builtCount(f) ? "add to the " : "build the ") + f.name);
    if (traderHere()) ways.push("trade with " + state.trader.name);
    if (!ways.length) return "";
    // "Scavenge the Farm or Supermarket, or build the Water supply."
    var text =
      ways.length > 1
        ? ways.slice(0, -1).join(", ") + ", or " + ways[ways.length - 1]
        : ways[0];
    return text.charAt(0).toUpperCase() + text.slice(1) + ".";
  }

  // ---------- Full log ----------
  // Every line, as the Log tab shows them, folded away at the bottom.
  function reportFullLog(entries) {
    if (!entries.length) return "";
    return (
      '<details class="rp-full"><summary>Full log (' +
      plural(entries.length, "line") +
      ')</summary><ol class="report-list">' +
      entries
        .map(function (l) {
          return (
            '<li class="' +
            l.tone +
            '"><span class="chip">' +
            LOG_LABELS[l.cat] +
            "</span><span>" +
            esc(l.text) +
            "</span></li>"
          );
        })
        .join("") +
      "</ol></details>"
    );
  }
  // #endregion [S42b] Report Sections
  // #endregion [S42] Report pop-up

  // #region [S43] Typing
  // ---------- Typing ----------
  // Skips whatever text is still being typed (see AT.typeText in common.js).
  // Replaced each time new text starts typing.
  var skipTyping = function () {};
  // Clicking the text being typed shows it all at once.
  $("report-body").addEventListener("click", function (e) {
    if (e.target.closest(".rp-story")) skipTyping();
  });
  $("event-text").addEventListener("click", function () {
    skipTyping();
  });
  // #endregion [S43] Typing

  // #region [S44] Event overlay
  // ---------- Event overlay ----------
  // Picks an event for "night" or "morning" that fits the run right now
  // (see "When it can happen" in js/story.js), avoiding the last one shown.
  // Returns null when nothing fits.
  function pickEvent(time, scavenged) {
    var pool = EVENTS.filter(function (ev) {
      return (
        (ev.time || "night") === time &&
        (!ev.needsScavenging || scavenged) &&
        (!ev.needsFreeBed || freeBeds() > 0) &&
        (!ev.needsLocked || isLocked(findLoc(ev.needsLocked))) &&
        (!ev.needsFlag || Boolean(state.flags[ev.needsFlag])) &&
        (!ev.needsHurt || someoneHurt()) &&
        (!ev.needsBuilt ||
          builtCount(facility(ev.needsBuilt) || { built: [] }) > 0) &&
        (!ev.blockedBy || !isBuilt(ev.blockedBy)) &&
        (!ev.needsFrom || cameFrom(ev.needsFrom)) &&
        (!ev.minDay || state.day >= ev.minDay) &&
        (!ev.once || state.seenEvents.indexOf(ev.title) === -1)
      );
    });
    if (!pool.length) return null;
    // Events the story needs (`dueBy` in story.js) come first once they're overdue.
    var due = pool.filter(function (ev) {
      return (
        ev.dueBy &&
        state.seenEvents.indexOf(ev.title) === -1 &&
        state.day >= Math.ceil(ev.dueBy * state.length)
      );
    });
    if (due.length) return due[0];
    var fresh = pool.filter(function (ev) {
      return ev.title !== state.lastEvent;
    });
    if (fresh.length) pool = fresh;
    // The marble bag: an event doesn't come back until every other event that
    // fits has had its turn. Then the bag is emptied and they all go back in.
    // Events marked `repeats` in story.js skip the bag.
    var bag = state.eventBag[time] || (state.eventBag[time] = []);
    var unplayed = pool.filter(function (ev) {
      return ev.repeats || bag.indexOf(ev.title) === -1;
    });
    if (!unplayed.length) {
      bag.length = 0;
      unplayed = pool;
    }
    pool = unplayed;
    // City events can make tagged events more likely (`boost` in story.js):
    // city-wide ones always, others after a trip to where they're happening.
    // Events with a mini-game choice are weighted too (balance.js [B12],
    // minigames.offer), so the same mini-game doesn't come up night after night.
    var weights = pool.map(function (ev) {
      var game = offeredGame(ev);
      var start = ev.weight || 1;
      if (game) {
        start *= B.minigames.offer.weight;
        if (game === state.lastOffer) start *= B.minigames.offer.sameAsLast;
      }
      return (ev.tags || []).reduce(function (w, tag) {
        state.city.forEach(function (c) {
          var ce = cityEvent(c.id);
          if (
            ce.boost &&
            ce.boost[tag] &&
            (ce.where === "city" || cameFrom(ce.where))
          )
            w *= ce.boost[tag];
        });
        return w;
      }, start);
    });
    var total = weights.reduce(function (a, b) {
      return a + b;
    }, 0);
    var roll = rng() * total;
    for (var i = 0; i < pool.length; i++) {
      roll -= weights[i];
      if (roll < 0) return pool[i];
    }
    return pool[pool.length - 1];
  }

  // The mini-game an event offers ("Defense", "Lockpick" or "Search"), or "".
  function offeredGame(ev) {
    var c = (ev.choices || []).find(function (x) {
      return x.kind === "minigame";
    });
    return c ? c.game : "";
  }

  // The small grey line under each choice: what it needs and what it does.
  function choiceNote(c) {
    var cost = c.cost || {};
    var costParts = Object.keys(cost).map(function (k) {
      return cost[k] + " " + k;
    });
    var parts = [];
    if (c.kind === "skill") parts.push("Requires: " + c.skill);
    if (c.needsFlag) parts.push("Requires: " + (c.needsNote || c.needsFlag));
    if (c.needsUpgrade) parts.push("Requires: " + UPGRADES[c.needsUpgrade].name);
    if (c.kind === "minigame") parts.push("Starts a mini-game");
    if (costParts.length) parts.push("Costs: " + costParts.join(", "));
    else if (c.kind === "cost") parts.push("No cost");
    if (c.lose)
      parts.push(
        "Lose " +
          Object.keys(c.lose)
            .map(function (k) {
              return c.lose[k] + " " + k;
            })
            .join(", "),
      );
    if (c.fatigue) parts.push("Tiring");
    if (c.fatigueAll)
      parts.push(c.fatigueAll < 0 ? "Everyone rests" : "Tires everyone");
    if (c.injure || c.hurtOne) parts.push("Risky");
    if (c.healOne) parts.push("Treats the worst hurt");
    if (c.sickOne) parts.push("Someone may fall sick");
    if (c.dose) parts.push("A dose for the infection");
    if (c.quarantine) parts.push("They rest apart until they're well");
    if (c.mercy) parts.push("They die now, before they can turn");
    if (c.castOut) parts.push("They leave the group");
    if (c.burial) parts.push("Someone digs (tiring)", "Lifts morale");
    if (c.morale) parts.push(c.morale < 0 ? "Hurts morale" : "Lifts morale");
    if (c.reward || c.gain) parts.push("Brings supplies");
    if (c.horde) parts.push(c.horde < 0 ? "Smaller horde tonight" : "Bigger horde tonight");
    if (c.win && (c.win.reward || c.win.gain)) parts.push("Win: supplies");
    if (c.win && c.win.morale) parts.push("Win: lifts morale");
    if (c.win && c.win.horde) parts.push("Win: smaller horde tonight");
    if (c.recruit || (c.win && c.win.recruit))
      parts.push(
        c.bedroll
          ? "They join you (with their own bedroll)"
          : freeBeds() > 0
            ? "They join you"
            : "No free bed for them",
      );
    if (c.unlock || (c.win && c.win.unlock))
      parts.push("Opens the " + findLoc(c.unlock || c.win.unlock).name);
    return parts.join(" · ");
  }

  // Can the group pick this choice right now? Skill choices need a rested
  // survivor with that skill at the shelter; anything with a cost needs the supplies.
  function choiceOk(c) {
    // Story choices can need a flag set by an earlier checkpoint.
    if (c.needsFlag && !state.flags[c.needsFlag]) return false;
    // ...or a working upgrade (the Sick Bay, for quarantine).
    if (c.needsUpgrade && !(isBuilt(c.needsUpgrade) && !isDamaged(c.needsUpgrade)))
      return false;
    var cost = c.cost || {};
    var affordable = Object.keys(cost).every(function (k) {
      return state.resources[k] >= cost[k];
    });
    if (c.kind === "skill") return Boolean(skilled(c.skill)) && affordable;
    return affordable;
  }

  // Everything logged from the event on goes into the next report pop-up.
  var eventMark = 0;
  // Shows an event. time is "night" or "morning" and decides what comes after
  // it: the night raid and Dawn report, or the Morning report and the day.
  function openEvent(ev, time) {
    eventMark = state.log.length;
    beginReport();
    state.currentEvent = ev;
    state.currentChoice = null;
    state.eventTime = time || "night";
    state.lastEvent = ev.title;
    if (state.seenEvents.indexOf(ev.title) === -1)
      state.seenEvents.push(ev.title);
    // The mini-game it offers, so the next pick can lean away from it.
    if (offeredGame(ev)) state.lastOffer = offeredGame(ev);
    // Rescues are counted (balance.js events.rescue).
    if (ev.rescue) {
      state.rescues.count += 1;
      state.rescues.lastDay = state.day;
    }
    // Into the bag, so it waits until the others have had a turn (see pickEvent).
    // Checkpoints, help and rescues come on their own terms and stay out of it.
    if (!ev.checkpoint && !ev.help) {
      var bag =
        state.eventBag[state.eventTime] ||
        (state.eventBag[state.eventTime] = []);
      if (bag.indexOf(ev.title) === -1) bag.push(ev.title);
    }
    state.eventsFaced += 1;
    $("event-kicker").textContent = ev.checkpoint
      ? "Day " + pad(state.day) + " · Story"
      : ev.help
        ? "Day " + pad(state.day) + " · Help arrives"
        : state.eventTime === "morning"
        ? "Day " + pad(state.day) + " · Morning"
        : "Night " + pad(state.day) + " · Event";
    $("event-title").textContent = storyText(ev.title);
    // Event pictures live in assets/images/ (see ART_FOLDERS in common.js). `art` can be a list: the first
    // picture that exists is shown, and event_generic if none do.
    AT.showArt($("event-art"), ev.art, "event_generic");
    $("event-choices").innerHTML = ev.choices
      .map(function (c, i) {
        var ok = choiceOk(c);
        return (
          '<button class="event-choice" type="button" data-choice="' +
          i +
          '"' +
          (c.sounds ? ' data-sound="none"' : "") +
          (ok ? "" : " disabled") +
          ">" +
          "<strong>" +
          esc(storyText(c.label)) +
          "</strong><span>" +
          choiceNote(c) +
          (ok ? "" : " — not available") +
          "</span></button>"
        );
      })
      .join("");
    $("event-dialog").showModal();
    // The story text types out at the Text speed setting.
    skipTyping = AT.typeText($("event-text"), storyText(ev.text));
    sceneSounds(ev.sounds);
  }

  // Picking a choice: mini-game choices open the mini-game (or auto-resolve it),
  // every other choice is carried out straight away.
  $("event-choices").addEventListener("click", function (e) {
    var btn = e.target.closest("[data-choice]");
    if (!btn || btn.disabled) return;
    var ev = state.currentEvent;
    var c = ev.choices[Number(btn.dataset.choice)];
    skipTyping();
    $("event-dialog").close();
    // Kind and harsh choices stay with the group (reputation, Kind survivors).
    applyTone(c);
    // The event's own sounds stop; the choice's sounds take over.
    endScene();
    sceneSounds(c.sounds);
    if (c.kind === "minigame") {
      // The report tells the story as the choice the player made.
      report.story = {
        title: storyText(ev.title),
        text: storyText(c.label) + ".",
      };
      state.currentChoice = c; // its `win` effects apply in resolveMinigame()
      if (AT.load().minigames === "auto") autoResolve(c.game);
      else openMinigame(c.game);
      return;
    }
    applyChoice(ev, c);
    afterEvent();
  });

  // Carries out a picked choice: pays its cost, writes the outcome to the log,
  // then applies each of its effects (see the field list in js/story.js [S2]).
  function applyChoice(ev, c) {
    // Who does the work for a skill choice (read before costs change anything).
    var who = c.kind === "skill" ? skilled(c.skill) : null;
    Object.keys(c.cost || {}).forEach(function (k) {
      changeSupply(k, -c.cost[k]);
    });
    report.effects = report.effects.concat(supplyPills(c.cost, "bad"));
    report.story = { title: storyText(ev.title), text: storyText(c.outcome) };
    addLog("event", storyText(ev.title + ": " + c.outcome), "", true);
    if (c.flag) state.flags[c.flag] = true; // remembered for later checkpoints and the ending
    if (c.flag === "signal") state.signalNote = c.outcome; // shown on the Base tab's convoy card
    if (who && c.fatigue) tire(who, c.fatigue);
    if (who && c.injure) hurt(who, c.injure, "event", "was hurt");
    // Losses take as much as there is.
    if (c.lose) {
      var lost = {};
      Object.keys(c.lose).forEach(function (k) {
        lost[k] = Math.min(state.resources[k], c.lose[k]);
        changeSupply(k, -lost[k]);
      });
      report.effects = report.effects.concat(supplyPills(lost, "bad"));
      addLog("event", "Lost " + AT.minigames.describe(lost) + ".", "bad", true);
    }
    if (c.reward) gainSupplies("event", rollReward(c.reward));
    if (c.gain) gainSupplies("event", rollGain(c.gain));
    if (c.healOne) treatWorstHurt(c.healOne, "event");
    if (c.fatigueAll) tireEveryone(c.fatigueAll, "event");
    if (c.recruit) {
      // A newcomer with their own bedroll doesn't need a free bed.
      if (c.bedroll) {
        state.bedrolls += 1;
        addLog("event", "They brought their own bedroll (+1 bed).", "good", true);
      }
      recruit("event", ev.from || "after the " + ev.title.toLowerCase());
    }
    if (c.unlock) unlock(c.unlock, "event");
    // The grave event: bury the dead (or don't). Either way it's done.
    if (ev.grave) {
      if (c.burial) bury();
      else state.graves = [];
    }
    if (c.horde) changeHorde(c.horde, "event", storyText(ev.title));
    if (c.morale) {
      alive().forEach(function (s) {
        // Loners and the argumentative don't lose sleep over a harsh call.
        if (c.tone === "harsh" && c.morale < 0 && shrugsOff(s)) return;
        changeMorale(s, c.morale);
      });
      report.effects.push({
        text: "Morale " + (c.morale < 0 ? "−" + -c.morale : "+" + c.morale),
        tone: c.morale < 0 ? "bad" : "good",
      });
      addLog(
        "event",
        (c.morale < 0 ? "Morale dropped (" : "Morale rose (+") +
          c.morale +
          ").",
        c.morale < 0 ? "bad" : "good",
        true,
      );
    }
    if (c.hurtOne) {
      var victim = pickVictim();
      if (victim) hurt(victim, c.hurtOne, "event", "was hurt");
    }
    // Fever and bad wounds can leave someone Sick (balance.js [B4b]).
    if (c.sickOne) {
      var feverish = pickVictim();
      if (feverish) addCondition(feverish, "sick", "event", "the fever took hold");
    }
    if (ev.infected) infectedChoice(c);
  }

  // The Infected card (story.js `infected`): the morning after an infection
  // shows itself, the group decides what to do about it.
  function infectedCard() {
    while (state.infectedNews.length) {
      var s = findSurvivor(state.infectedNews.shift());
      if (s && s.alive && !s.away && seenInfected(s)) {
        state.cardPatient = s.id;
        return AT.STORY.infected;
      }
    }
    return null;
  }
  function infectedChoice(c) {
    var s = findSurvivor(state.cardPatient);
    state.cardPatient = null;
    if (!s || !s.alive) return;
    if (c.dose) {
      var medic = skilled("Medic");
      heal(s, MED.heal.medicine + bonus("healBonus"));
      giveDose(s, Boolean(medic), "medicine");
    }
    if (c.quarantine) {
      s.quarantined = true;
      s.task = "Rest";
      s.target = null;
      note(s, "Quarantined", "", "in the Sick Bay");
    }
    if (c.mercy) {
      s.alive = false;
      s.lostOn = state.day;
      s.status = "Dead";
      note(s, "Given mercy", "bad", "before they could turn");
      report.died.push(s.name);
      addLog("event", s.name + " was put to rest before they could turn.", "bad", true);
      grieve(s);
    }
    if (c.castOut) {
      var food = Math.min(1, state.resources.food);
      if (food) changeSupply("food", -food);
      s.alive = false;
      s.lostOn = state.day;
      s.status = "Cast out";
      note(s, "Cast out", "bad", "infected");
      report.left.push(s.name);
      addLog("event", s.name + " was sent away with " + (food ? "1 food" : "nothing") + ".", "bad", true);
      // Some come back in the night, angry (the same as being kicked out).
      if (rng() < MED.infection.castOutReturns)
        state.grudges.push({ id: s.id, name: s.name });
    }
  }

  // Event choices marked `tone: "kind"` or `"harsh"` in story.js
  // (balance.js [B3b]): reputation goes up or down by 1, Kind survivors are
  // glad or upset, and crossing a reputation line is written in the log.
  function applyTone(c) {
    if (c.tone !== "kind" && c.tone !== "harsh") return;
    var kind = c.tone === "kind";
    var was = reputation();
    state.reputation += kind ? 1 : -1;
    var C = MOR.choices;
    alive().forEach(function (s) {
      if (s.trait !== "Kind") return;
      var lift = kind ? C.kindLikes : -C.kindHates;
      changeMorale(s, lift);
      note(
        s,
        (lift > 0 ? "+" : "−") + Math.abs(lift) + " morale",
        kind ? "good" : "bad",
        kind ? "glad you helped" : "hated that call",
      );
    });
    var now = reputation();
    if (now === was) return;
    if (now === "good")
      addLog(
        "event",
        "Word is getting around that " + state.shelter + " helps people.",
        "good",
      );
    else if (now === "bad")
      addLog(
        "event",
        "Word is getting around that " +
          state.shelter +
          " turns people away. Traders drive harder bargains.",
        "bad",
      );
  }
  // Loners and Argumentative survivors don't take harsh choices to heart.
  function shrugsOff(s) {
    return s.trait === "Loner" || s.trait === "Argumentative";
  }

  // A burial (the grave event, story.js): whoever is closest to the dead and
  // at the shelter (or the most rested) digs, which costs them a day's work in
  // fatigue, and everyone gets some peace (balance.js morale.grief.burial).
  function bury() {
    var names = state.graves.slice();
    state.graves = [];
    var diggers = home().filter(function (s) {
      return s.alive;
    });
    if (!diggers.length) return;
    var digger = diggers.reduce(function (a, b) {
      return b.fatigue < a.fatigue ? b : a;
    });
    var dug = workFatigue(digger, B.tasks.workFatigue);
    tire(digger, dug);
    note(digger, "+" + dug + " fatigue", "", "dug the grave");
    alive().forEach(function (s) {
      changeMorale(s, MOR.grief.burial);
    });
    report.effects.push({
      text: "Morale +" + MOR.grief.burial,
      tone: "good",
    });
    addLog(
      "event",
      digger.name +
        " dug the grave. Everyone said goodbye to " +
        listNames(names) +
        " (+" +
        MOR.grief.burial +
        " morale).",
      "good",
      true,
    );
  }
  // "Ana", "Ana and Ben", "Ana, Ben and Cal".
  function listNames(names) {
    if (names.length < 2) return names.join("");
    return names.slice(0, -1).join(", ") + " and " + names[names.length - 1];
  }

  // True while anyone at the shelter is injured (under survivors.injuredBelow health).
  function someoneHurt() {
    return home().some(function (s) {
      return s.health < B.survivors.injuredBelow;
    });
  }

  // Event `healOne`: the most hurt survivor at the shelter gets health back.
  function treatWorstHurt(amount, cat) {
    var patient = home()
      .filter(function (s) {
        return s.health < 100;
      })
      .sort(function (a, b) {
        return a.health - b.health;
      })[0];
    if (!patient) return;
    var before = patient.health;
    heal(patient, amount);
    note(
      patient,
      "+" + (patient.health - before) + " health",
      "good",
      "treated",
    );
    addLog(
      cat,
      patient.name +
        " was treated (+" +
        (patient.health - before) +
        " health).",
      "good",
      true,
    );
  }

  // Event `fatigueAll`: everyone at the shelter gets more tired (or rests, if negative).
  function tireEveryone(amount, cat) {
    home().forEach(function (s) {
      tire(s, amount);
    });
    report.effects.push({
      text: amount < 0 ? "Everyone rested" : "Everyone +" + amount + " fatigue",
      tone: amount < 0 ? "good" : "bad",
    });
    addLog(
      cat,
      amount < 0
        ? "Everyone got some rest (" + amount + " fatigue)."
        : "Everyone is worn out (+" + amount + " fatigue).",
      amount < 0 ? "good" : "bad",
      true,
    );
  }

  // After an event (and any mini-game): the night raid for night events, or
  // the Morning report for morning events.
  function afterEvent() {
    if (state.eventTime === "morning") finishMorning();
    else finishNight();
  }
  // #endregion [S44] Event overlay

  // #region [S45] Mini-game Overlay
  //Mini-game overlay. The games themselves live in js/minigames.js.
  // mg = { name, game (controller), phase: 'ready' | 'playing' | 'done', result }
  var mg = null;
  var mgUi = {
    timer: function (sec) {
      $("mg-timer").textContent =
        "Time " + Math.floor(sec / 60) + ":" + pad(sec % 60);
    },
    statA: function (label, text) {
      $("mg-a-label").textContent = label;
      $("mg-left").textContent = text;
    },
    statB: function (label, percent, text) {
      $("mg-b-label").textContent = label;
      $("mg-wall").style.width = Math.max(0, Math.min(100, percent)) + "%";
      $("mg-wall-num").textContent = text;
    },
  };

  // Opens the mini-game overlay and creates the game controller.
  function openMinigame(name) {
    $("mg-title").textContent =
      name === "Tally"
        ? "Carve the tally"
        : name === "Run" && state.chase
          ? "Run for it"
          : name;
    $("mg-instructions").innerHTML =
      esc(MINIGAMES[name]) +
      '<span class="mg-stakes">' +
      esc(minigameStakes(name)) +
      "</span>";
    $("minigame-dialog").dataset.game = name;
    $("minigame-dialog").classList.remove("playing");
    $("mg-start").textContent = "Start";
    $("mg-start").disabled = false;
    $("mg-auto").disabled = false;
    // Skip is offered up front, with the odds, so nobody feels made to play.
    $("mg-auto").textContent =
      "Skip (" + Math.round(autoWinChance(name) * 100) + "% to win)";
    $("mg-skip-note").textContent =
      "Not in the mood? Skip rolls the result instead. " +
      (name === "Tally"
        ? "Options can skip the dawn tally every day."
        : "Options can skip every mini-game.");
    mg = { name: name, phase: "ready", result: null };
    mg.game = AT.minigames.create(name, {
      arena: $("mg-canvas"),
      rng: rng,
      difficulty: state.difficulty,
      wallLevel: Math.min(
        B.minigames.defense.maxLevel,
        Math.round(bonus("defense") / B.minigames.defense.defensePerLevel),
      ),
      marks: state.tallies, // Tally: the marks already on the wall
      length: state.length,
      chase: Boolean(state.chase), // Run: straight after a lost Search
      ui: mgUi,
      done: function (result) {
        mg.phase = "done";
        mg.result = result;
        $("mg-start").textContent = "Continue";
        $("mg-start").disabled = false;
        $("mg-start").focus();
      },
    });
    $("minigame-dialog").showModal();
    $("mg-start").focus();
  }

  // The mini-game's main button: Start begins the game; once it's over the
  // same button reads Continue and applies the result.
  $("mg-start").addEventListener("click", function () {
    if (!mg) return;
    if (mg.phase === "ready") {
      mg.phase = "playing";
      $("mg-start").disabled = true;
      $("mg-start").textContent = "Playing…";
      $("mg-auto").disabled = true;
      countdown(function () {
        if (!mg || mg.phase !== "playing") return;
        $("minigame-dialog").classList.add("playing");
        mg.game.start();
      });
    } else if (mg.phase === "done") {
      var r = mg.result;
      mg = null;
      resolveMinigame(
        $("minigame-dialog").dataset.game,
        r.won,
        false,
        r.reward,
        r,
      );
    }
  });
  // 3, 2, 1, Go! over the arena, so it's clear when the game has started
  // (shared with the Practice page, see minigames.js [S12]).
  function countdown(done) {
    AT.minigames.countdown($("mg-canvas"), done);
  }

  // Auto-resolve skips the mini-game and rolls the result instead.
  $("mg-auto").addEventListener("click", function () {
    if (!mg || mg.phase !== "ready") return;
    mg.game.stop();
    mg = null;
    autoResolve($("minigame-dialog").dataset.game);
  });

  // Auto-resolve a mini-game with a D.autoWin chance of winning (depends on difficulty), and a reward based on the game.
  // Defense goes better with rounds on order tonight (balance.js [B10b]).
  function autoWinChance(name) {
    if (name !== "Defense") return D.autoWin;
    return Math.min(0.95, D.autoWin + firePlan().rounds * AM.autoPerRound);
  }
  function autoResolve(name) {
    var r = AT.minigames.autoResult(name, rng() < autoWinChance(name), rng, state.difficulty);
    var sounds = AUTO_SOUNDS[name];
    if (sounds) sceneSounds(r.won ? sounds.won : sounds.lost);
    resolveMinigame(name, r.won, true, r.reward, r);
  }

  // Which part of the log each mini-game's result goes in (others: "event").
  var MINIGAME_LOG = {
    Defense: "night",
    Watch: "night",
    Search: "exploring",
    Sneak: "exploring",
    Run: "exploring",
    Fish: "exploring",
  };
  // Changes tonight's horde by n (Watch, and event choices with `horde`).
  // Only tonight's: the roll is made fresh every dawn.
  function changeHorde(n, cat, why) {
    if (!n) return;
    state.hordeRoll += n;
    report.effects.push({
      text: "Horde tonight " + (n < 0 ? "−" + -n : "+" + n),
      tone: n < 0 ? "good" : "bad",
    });
    addLog(cat, why + " (horde tonight " + (n < 0 ? n : "+" + n) + ").", n < 0 ? "good" : "bad", true);
  }

  // Close the mini-game overlay, log the result, apply any reward, then carry on
  // to the night raid (or the Morning report for a morning event).
  // result is the mini-game's full result (optional). Search adds bites and biteDamage.
  function resolveMinigame(name, won, auto, reward, result) {
    if ($("minigame-dialog").open) $("minigame-dialog").close();
    // Leaving the mini-game cuts off its sounds (see minigames.js).
    AT.stopChannel("minigame");
    AT.stopChannel("searching");
    // The dawn tally isn't part of an event: it has its own ending (see finishTally).
    if (name === "Tally") {
      finishTally(won, auto);
      return;
    }
    var how = auto ? " (auto-resolved)" : "";
    var cat = MINIGAME_LOG[name] || "event";
    var from = state.currentEvent ? state.currentEvent.title + ": " : "";
    report.effects.push({
      text: name + " mini-game " + (won ? "won" : "lost") + how,
      tone: won ? "good" : "bad",
    });
    addLog(
      cat,
      from + name + " mini-game " + (won ? "won" : "lost") + how + ".",
      won ? "good" : "bad",
      true,
    );
    reward = reward || {};
    var gained = 0;
    Object.keys(reward).forEach(function (k) {
      changeSupply(k, reward[k]);
      gained += reward[k];
    });
    if (gained) {
      state.suppliesGathered += gained;
      report.effects = report.effects.concat(supplyPills(reward, "good"));
      addLog(
        cat,
        "Brought back " + AT.minigames.describe(reward) + ".",
        "good",
        true,
      );
    }
    // A won mini-game can carry extra effects from the event choice
    // (e.g. covering a newcomer as they run in means they join).
    var choice = state.currentChoice;
    state.currentChoice = null;
    if (won && choice && choice.win) {
      var ev = state.currentEvent || {};
      if (choice.win.reward) gainSupplies(cat, rollReward(choice.win.reward));
      if (choice.win.gain) gainSupplies(cat, rollGain(choice.win.gain));
      if (choice.win.recruit) {
        recruit(
          cat,
          ev.from || "after the " + (ev.title || "fight").toLowerCase(),
        );
      }
      if (choice.win.unlock) unlock(choice.win.unlock, cat);
      if (choice.win.flag) state.flags[choice.win.flag] = true;
      if (choice.win.morale) {
        alive().forEach(function (s) {
          changeMorale(s, choice.win.morale);
        });
        report.effects.push({
          text: "Morale " + (choice.win.morale < 0 ? "−" + -choice.win.morale : "+" + choice.win.morale),
          tone: choice.win.morale < 0 ? "bad" : "good",
        });
      }
      if (choice.win.horde) changeHorde(choice.win.horde, cat, "Ready for them");
    }
    // Watch: every shape that got past joins tonight's horde.
    if (result && result.horde) changeHorde(result.horde, cat, "Some of them got past the watch");
    // Zombie bites from the Search mini-game all land on one survivor (Cowards are spared if possible).
    if (result && result.bites) {
      var bittenOne = pickVictim();
      hurt(
        bittenOne,
        result.bites * result.biteDamage,
        cat,
        "was bitten " +
          (result.bites === 1 ? "once" : result.bites + " times") +
          " while searching",
      );
      // Every bite might infect them (balance.js [B4b]).
      maybeInfect(bittenOne, result.bites, cat);
    }
    // A lost Search you played: run for it instead of the usual injury
    // (balance.js [B12] run.afterSearch). Getting caught hurts someone and
    // drops part of what you found; making it home costs nothing.
    if (
      name === "Search" &&
      !won &&
      !auto &&
      B.minigames.run.afterSearch &&
      AT.load().minigames !== "auto"
    ) {
      var drop = {};
      Object.keys(reward).forEach(function (k) {
        var n = Math.floor(reward[k] * B.minigames.run.dropShare);
        if (n > 0) drop[k] = n;
      });
      state.chase = { drop: drop };
      openMinigame("Run");
      return;
    }
    var chase = name === "Run" ? state.chase : null;
    if (name === "Run") state.chase = null;
    if (!won) {
      // A loss injures one survivor at the shelter (Cowards are spared if
      // anyone else is around). Tough survivors take half damage inside hurt().
      var injured = pickVictim();
      hurt(injured, B.events.minigameLossDamage, cat, "was injured");
      maybeBleed(injured, cat, "injured");
      // Caught after a Search: some of the haul is left in the street.
      if (chase && Object.keys(chase.drop).length) {
        var lost = {};
        Object.keys(chase.drop).forEach(function (k) {
          lost[k] = Math.min(state.resources[k], chase.drop[k]);
          changeSupply(k, -lost[k]);
        });
        report.effects = report.effects.concat(supplyPills(lost, "bad"));
        addLog(cat, "Dropped " + AT.minigames.describe(lost) + " running for home.", "bad", true);
      }
    }
    afterEvent();
  }
  // #endregion [S45] Mini-game Overlay

  // #region [S46] Night Raid
  // The horde grows over the run. It starts at threatBase and grows in a
  // straight line by threatPeak x horde.lengthScale. From horde.rampFrom (a
  // share of the run) the late-game ramp adds more on a curve, so the last
  // night's horde reaches the difficulty's lastNight (about 60 to 70).
  // A bigger group makes more noise too.
  function threatTonight() {
    // Earlier gunfire draws more of them (balance.js [B10b]).
    return hordeCurve(state.day, state.length, home().length) + noiseTonight();
  }
  // The horde estimate for any night (before the roll), so the debug panel and
  // the workbook can draw the whole curve. See balance.js [B2] and [B10].
  function hordeCurve(day, length, group) {
    var H = B.horde;
    var scale = H.lengthScale[length] || 1 + (length - 15) / 100;
    var t = day / length;
    var straight = D.threatBase + D.threatPeak * scale * t;
    // How far the straight line falls short of lastNight on the last night.
    var gap = Math.max(0, (D.lastNight || 0) - (D.threatBase + D.threatPeak * scale));
    var from = Math.min(0.95, Math.max(0, H.rampFrom || 0));
    var ramp =
      t > from ? Math.pow((t - from) / (1 - from), H.rampPower || 1) * gap : 0;
    var crowd = Math.max(0, group - H.crowdFrom) * H.perSurvivor;
    return Math.round(straight + ramp + crowd);
  }
  // The real horde tonight: the estimate plus tonight's roll (re-rolled each dawn).
  function hordeSize() {
    return Math.max(1, threatTonight() + state.hordeRoll);
  }

  // Every night the horde tests your defense. Guards use up ammo, and a breach
  // injures survivors and can knock the walls down a level.
  function nightRaid() {
    if (!alive().length) return;
    // The infected who've gone too long turn first (balance.js [B4b]).
    turnInfected();
    if (!alive().length) return;
    var threat = hordeSize();
    // A coughing fit in the dark carries a long way.
    var cougher = home().filter(function (s) {
      return s.trait === "Smoker" && rng() < TR.Smoker.chance;
    })[0];
    // Some nights are harder than others for anyone fighting their demons.
    home().forEach(function (s) {
      if (
        s.trait === "Drug addict" &&
        s.alive &&
        rng() < TR["Drug addict"].chance
      )
        hurt(
          s,
          rollPair(TR["Drug addict"].damage),
          "night",
          "had a rough night, shaking and sweating",
        );
    });
    if (cougher) {
      threat += TR.Smoker.horde;
      addLog(
        "night",
        cougher.name +
          " couldn't stop coughing, and more of the dead came to see.",
        "bad",
        true,
      );
    }
    var parts = defenseParts();
    // Every guard fires what their fire order says, needed or not (see firePlan).
    var fire = firePlan();
    var ready = ammoReady();
    var without = parts.walls + parts.guards;
    var shots = fire.rounds;
    parts.ammo = fire.defense;
    parts.total = without + parts.ammo;
    var def = parts.total;
    // Who was on guard and what each added, for the raid section of the report.
    var guardNotes = home()
      .filter(function (s) {
        return s.task === "Guard";
      })
      .map(function (s) {
        if (breaking(s)) return s.name + " wouldn't stand watch";
        if (s.fatigue >= B.survivors.tired) return s.name + " was too tired";
        if (s.trait === "Coward") return s.name + " hid";
        var mine = fire.guards.filter(function (g) {
          return g.s === s;
        })[0];
        return (
          s.name +
          " +" +
          guardPower(s) +
          (has(s, "sick") ? " (sick)" : "") +
          (mine && mine.rounds
            ? " (" + ORDERS[mine.order].label.toLowerCase() + ")"
            : " (hand-to-hand)")
        );
      });
    changeSupply("ammo", -shots);
    // The noise carries: tomorrow's horde is bigger (balance.js [B10b]).
    var heardBefore = noiseTonight();
    state.noise = (state.noise || 0) * AM.noiseFade + fire.noise;
    var wallNames = workingUpgrades()
      .filter(function (u) {
        return u.gives.defense;
      })
      .map(function (u) {
        return u.name;
      });
    report.raid = {
      def: def,
      threat: threat,
      parts: parts,
      walls: wallNames.join(", "),
      guards: guardNotes,
      shots: shots,
      ready: shots, // rounds ordered and fired
      per: ready.per, // defense an ordinary round added
      without: without, // the defense before any ammo
      noise: fire.noise, // extra horde tomorrow from tonight's shots (before it fades)
      heard: heardBefore, // horde tonight drawn by earlier gunfire
      short: fire.short, // rounds ordered that there wasn't ammo for
      cougher: cougher ? cougher.name : "",
      ammoIdle: !shooters() && state.resources.ammo > 0, // ammo left unused: no one to fire it
      held: def >= threat,
      hurt: [],
      wallsDown: "",
    };
    // Raid sounds play with the Dawn report, after the night event's own sounds.
    // One gunshot per bullet the guards fire (up to 4 you can hear).
    for (var shot = 0; shot < Math.min(shots, 4); shot++) {
      cue("gunshot", 1500 + shot * 350);
    }
    if (shots)
      addLog(
        "night",
        "The guards fired " +
          plural(shots, "round") +
          " (+" +
          parts.ammo +
          " defense). The noise will draw more of them tomorrow.",
        "",
        true,
      );
    if (fire.short)
      addLog(
        "night",
        "The ammo ran out: " +
          plural(fire.short, "round") +
          " ordered couldn't be fired.",
        "bad",
        true,
      );
    home().forEach(function (s) {
      if (s.task === "Guard")
        tire(s, workFatigue(s, B.tasks.guardNightFatigue));
    });
    if (def >= threat) {
      cue("horde", 1300);
      cue("zombieDying", 2700);
      addLog(
        "night",
        "The horde hit the walls but could not break through, then dispersed (defense " +
          def +
          " vs " +
          threat +
          ").",
        "good",
        true,
      );
      return;
    }
    var breach = threat - def;
    cue("hordeClose", 1300);
    cue("zombieAttack", 2000);
    cue("glassBreak", 2300);
    addLog(
      "night",
      "The horde broke through (defense " + def + " vs " + threat + ").",
      "bad",
      true,
    );
    // Bigger breaches catch more people. Anyone away on a trip is safe.
    var BR = B.horde.breach;
    var hits = breach >= BR.twoHurtAt ? 2 : 1;
    // Guards fighting hand-to-hand on Hold fire are first in the way (balance.js [B10b]).
    var upClose = fire.guards
      .filter(function (g) {
        return g.order === "hold";
      })
      .map(function (g) {
        return g.s;
      });
    for (var i = 0; i < hits && home().length; i++) {
      var list = home();
      var front = upClose.filter(function (g) {
        return g.alive && list.indexOf(g) !== -1;
      });
      var v = front.length
        ? front[Math.floor(rng() * front.length)]
        : list[Math.floor(rng() * list.length)];
      upClose = upClose.filter(function (g) {
        return g !== v;
      });
      if (report.raid.hurt.indexOf(v.name) === -1)
        report.raid.hurt.push(v.name);
      hurt(
        v,
        Math.min(BR.max, BR.base + breach * BR.perPoint),
        "night",
        "was caught in the breach",
      );
      // The dead bite, and wounds bleed (balance.js [B4b]).
      maybeBleed(v, "night", "caught in the breach");
      maybeInfect(v, 1, "night");
    }
    // A big breach damages the newest working part of the walls (never the
    // last one standing). A Fortified Wall can't be damaged.
    var walls = facility("walls");
    var standing = walls.built.filter(function (id) {
      return !isDamaged(id) && UPGRADES[id].gives.defense;
    });
    if (breach >= BR.wallDamageAt && standing.length > 1 && !bonus("sturdy")) {
      var hit = UPGRADES[standing[standing.length - 1]];
      walls.damaged.push(hit.id);
      cue("woodSplitting", 2800);
      report.raid.wallsDown = hit.name;
      addLog(
        "night",
        "The " + hit.name + " was damaged. Repair it on the Base tab.",
        "bad",
        true,
      );
    }
  }
  // What the night looked like, for the ?debug playtest log (js/debug.js).
  function nightSnapshot() {
    var r = report.raid || {};
    var parts = r.parts || {};
    var group = alive();
    var avg = function (key) {
      if (!group.length) return 0;
      var sum = group.reduce(function (t, s) {
        return t + s[key];
      }, 0);
      return Math.round(sum / group.length);
    };
    return {
      day: state.day,
      horde: r.threat || 0,
      defense: r.def || 0,
      walls: parts.walls || 0,
      guards: parts.guards || 0,
      ammoDefense: parts.ammo || 0,
      rounds: r.shots || 0, // rounds fired on fire orders (balance.js [B10b])
      noise: Math.round(state.noise || 0), // horde the gunfire will add tomorrow
      held: Boolean(r.held),
      breach: Math.max(0, (r.threat || 0) - (r.def || 0)),
      food: state.resources.food,
      water: state.resources.water,
      materials: state.resources.materials,
      medicine: state.resources.medicine,
      ammo: state.resources.ammo,
      alive: group.length,
      health: avg("health"),
      morale: avg("morale"),
      hunger: avg("hunger"),
      fatigue: avg("fatigue"),
      built: workingUpgrades().length,
      // How many are in each morale band (balance.js [B3b]), and reputation.
      inspired: group.filter(function (s) {
        return moraleBand(s) === "inspired";
      }).length,
      shaken: group.filter(function (s) {
        return moraleBand(s) === "shaken";
      }).length,
      breaking: group.filter(breaking).length,
      reputation: state.reputation,
      // Conditions (balance.js [B4b]).
      infected: group.filter(function (s) {
        return has(s, "infected");
      }).length,
      sick: group.filter(function (s) {
        return has(s, "sick");
      }).length,
      bleeding: group.filter(function (s) {
        return has(s, "bleeding");
      }).length,
    };
  }
  // #endregion [S46] Night Raid

  // #region [S47] Finish Night, Morning & Start Day
  // Runs after the night event (and any mini-game) is resolved: the horde
  // attacks, then the Dawn report shows the whole night before the new day.
  function finishNight() {
    state.currentEvent = null;
    retaliate(); // anyone kicked out today comes back first (see [S34b])
    nightRaid();
    // In ?debug mode, every night goes into the playtest log (js/debug.js).
    if (AT.debugLog) AT.debugLog.night(nightSnapshot());
    var kicker = "Night " + pad(state.day) + " · Results";

    if (!alive().length) {
      renderAll();
      showReport({
        kind: "dawn",
        final: true,
        kicker: kicker,
        title: "No one survived the night",
        art: "end_lose",
        entries: state.log.slice(eventMark),
        button: "See how it ended",
        next: function () {
          endRun(false);
        },
      });
      return;
    }
    if (state.day >= state.length) {
      addLog("base", "The group survived the last night.", "good", true);
      cue("rooster", 4000);
      renderAll();
      showReport({
        kind: "dawn",
        final: true,
        headline: { tone: "good", text: "The group survived the last night." },
        kicker: kicker,
        title: "You made it",
        art: "end_win",
        entries: state.log.slice(eventMark),
        button: "See how it ended",
        next: function () {
          endRun(true);
        },
      });
      return;
    }

    state.day += 1;
    state.phase = "dawn";
    cue("rooster", 4000);
    state.hordeRoll = randInt(-B.horde.roll, B.horde.roll);
    clearTasks();
    traderDawn();
    cityDawn(); // after clearTasks, so a repeater's closed destination is caught
    alive().forEach(function (s) {
      if (s.trait === "Optimist" && s.health < 100) {
        var lift = TR.Optimist.morningHeal;
        heal(s, lift);
        note(s, "+" + lift + " health", "good", "woke up hopeful");
        addLog(
          "base",
          s.name + " woke up hopeful (+" + lift + " health).",
          "good",
          true,
        );
      }
    });
    addLog(
      "base",
      alive().length +
        " survivor" +
        (alive().length === 1 ? "" : "s") +
        " made it through the night.",
      "",
      true, // the report's group section says how many made it
    );
    renderAll();
    // A story checkpoint (js/story.js) always takes the morning on its day,
    // then help on its set day, then a rescue if the run is going badly.
    // Other mornings sometimes bring an event before the day starts.
    // Someone who died is buried the next morning (story.js grave event).
    var trouble = rescueTrouble();
    var morning =
      AT.STORY.checkpointFor(state.day, state.length) ||
      (state.graves.length ? AT.STORY.grave : null) ||
      infectedCard() ||
      AT.STORY.helpFor(state.day, state.length) ||
      (trouble ? AT.STORY.rescueFor(trouble) : null) ||
      (rng() < B.events.morningChance ? pickEvent("morning") : null);
    showReport({
      kind: "dawn",
      kicker: "Dawn · Day " + pad(state.day),
      title: "Dawn report",
      entries: state.log.slice(eventMark),
      button: "Carve the tally",
      next: function () {
        carveTally(function () {
          if (morning) openEvent(morning, "morning");
          else startDay();
        });
      },
    });
  }

  // A new day's plan starts empty: every survivor at the shelter needs a task
  // picked again, unless Repeat is on for them (then yesterday's task and
  // destination carry over). Survivors away on a trip keep going.
  function clearTasks() {
    alive().forEach(function (s) {
      if (s.away) return;
      if (s.task) s.lastTask = s.task;
      if (s.target) s.lastTarget = s.target;
      if (s.repeat && s.task) return;
      s.task = null;
      s.target = null;
    });
  }

  // Is the run going badly enough for a rescue this morning (story.js [S5c])?
  // Returns "few", "hurt" or "hungry" (the first that fits), or "" when it
  // isn't, or when a rescue came too recently. Numbers: balance.js events.rescue.
  function rescueTrouble() {
    var R = B.events.rescue;
    var group = alive();
    if (!group.length || state.day < R.fromDay) return "";
    if (state.rescues.count >= R.max) return "";
    if (state.day - state.rescues.lastDay <= R.cooldown) return "";
    if (group.length <= R.fewSurvivors) return "few";
    var health =
      group.reduce(function (t, s) {
        return t + s.health;
      }, 0) / group.length;
    if (health < R.lowHealth) return "hurt";
    var daily = home().length * (B.survivors.eats + B.survivors.drinks);
    if (state.resources.food + state.resources.water < daily * R.lowSupplies)
      return "hungry";
    return "";
  }

  // Dawn: carve the new day's mark with the Tally mini-game (or auto-resolve it,
  // following the Mini-games option), then carry on with next().
  var tallyNext = null;
  function carveTally(next) {
    tallyNext = next;
    state.currentEvent = null;
    state.currentChoice = null;
    // Options: "auto" skips every mini-game, "tally" only the dawn tally.
    var setting = AT.load().minigames;
    if (setting === "auto" || setting === "tally") autoResolve("Tally");
    else openMinigame("Tally");
  }

  // Adds the mark to the wall, applies its morale and moves on.
  function finishTally(won, auto) {
    var number = state.tallies.length + 1;
    var fifth = number % 5 === 0;
    state.tallies.push(won);
    var lift = won ? (fifth ? TALLY.fifth : TALLY.clean) : TALLY.crooked;
    alive().forEach(function (s) {
      changeMorale(s, lift);
    });
    var how = auto ? " (auto-resolved)" : "";
    var text = won
      ? (fifth ? "Slashed through five: tally " : "Carved tally ") +
        number +
        " on the wall. Morale +" +
        lift +
        "."
      : "The blade slipped. Tally " +
        number +
        " came out crooked. Morale " +
        lift +
        ".";
    addLog("base", text + how, won ? "good" : "bad");
    toast(text);
    renderAll();
    // If no one is left, the run ends.
    if (!alive().length) {
      endRun(false);
      return;
    }
    var next = tallyNext;
    tallyNext = null;
    if (next) next();
  }

  // Runs after a morning event: shows what it led to, then starts the day.
  function finishMorning() {
    state.currentEvent = null;
    renderAll();
    var entries = state.log.slice(eventMark);
    if (!alive().length) {
      showReport({
        kind: "morning",
        final: true,
        kicker: "Day " + pad(state.day) + " · Morning",
        title: "No one is left",
        art: "end_lose",
        entries: entries,
        button: "See how it ended",
        next: function () {
          endRun(false);
        },
      });
      return;
    }
    showReport({
      kind: "morning",
      kicker: "Day " + pad(state.day) + " · Morning",
      title: "This morning",
      entries: entries,
      button: "Start day " + state.day,
      next: startDay,
    });
  }

  // The day begins: the player can plan again. What changed since yesterday
  // morning shows on the resource tiles (renderHeader) and in a toast.
  function startDay() {
    state.phase = "day";
    // Anyone at breaking point as the day starts has had their warning: if
    // they're still there at dusk, they may walk out (see endDay).
    alive().forEach(function (s) {
      s.breakingWarned = breaking(s);
    });
    var before = state.dayStartRes || {};
    state.dayDelta = {};
    var parts = [];
    RESOURCES.forEach(function (r) {
      var d = state.resources[r.id] - (before[r.id] || 0);
      if (d) {
        state.dayDelta[r.id] = d;
        parts.push((d > 0 ? "+" : "−") + Math.abs(d) + " " + r.id);
      }
    });
    state.dayStartRes = Object.assign({}, state.resources);
    // A new trader lights up the Trade tab (set before drawing, so the
    // tab's "New" badge shows straight away).
    var arrived = state.traderNew && traderHere();
    state.traderNew = false;
    if (arrived) $("tab-trade").classList.add("arrived");
    renderAll();
    if (arrived) {
      // ...with the shop bell and a toast.
      var tr = state.trader;
      AT.playSounds(["shopBell"].concat(tr.greet ? [[tr.greet, 700]] : []), {
        channel: "action",
      });
      tr.greeted = true;
      toast(
        "A trader is here: " +
          tr.name +
          " (" +
          tr.title.toLowerCase() +
          "), staying " +
          plural(tr.leaves, "day") +
          ". See the Trade tab.",
      );
    } else if (parts.length)
      toast("Since yesterday morning: " + parts.join(", ") + ".");
    // The tiles pop once so the change is noticed.
    var bar = $("resources");
    bar.classList.remove("fresh");
    void bar.offsetWidth;
    bar.classList.add("fresh");
  }
  // #endregion [S47] Finish Night, Morning & Start Day
  // #endregion [S40] End Day to Dawn

  // #region [S48] Leaving, Pause & Start-up
  // #region [S49] Leaving the Page
  // ---------- Leaving the page ----------
  function endRun(won) {
    var group = state.survivors.map(function (s) {
      return {
        name: s.name,
        avatar: s.avatar,
        fate: s.alive
          ? "Alive"
          : s.status === "Kicked out"
            ? "Kicked out on day " + pad(s.lostOn)
            : s.status === "Executed"
              ? "Executed on day " + pad(s.lostOn)
              : "Lost on day " + pad(s.lostOn),
      };
    });
    var result = {
      won: won,
      shelter: state.shelter,
      length: state.length,
      daysSurvived: won ? state.length : state.day - 1,
      // The marks for every day fully survived (clean or crooked), for the Final Tally.
      tallies: state.tallies.slice(0, won ? state.length : state.day - 1),
      alive: alive().length,
      lost: state.survivors.length - alive().length,
      supplies: state.suppliesGathered,
      explored: LOCATIONS.filter(function (l) {
        return state.explored.indexOf(l.id) !== -1;
      }).length,
      locations: LOCATIONS.length,
      events: state.eventsFaced,
      found: state.recruited,
      flags: state.flags, // picks the ending on end.html (js/story.js)
      group: group,
    };
    AT.handoff.setResult(result);
    // In ?debug mode, the run goes into the playtest log (js/debug.js).
    if (AT.debugLog) AT.debugLog.end(result, state);
    leaving = true;
    location.href = "end.html";
  }

  // Warn before a refresh, close or back button throws the run away.
  window.addEventListener("beforeunload", function (e) {
    if (leaving) return;
    e.preventDefault();
    e.returnValue = "";
  });
  // #endregion [S49] Leaving the Page

  // #region [S50] Pause Menu
  // ---------- Pause menu ----------
  var pauseDialog = $("pause-dialog");
  // True if any pop-up is open (Esc only pauses when none is).
  function anyDialogOpen() {
    return document.querySelector("dialog[open]") !== null;
  }

  // ---------- Mute ----------
  // The speaker button in the top bar (or the M key) flips the Sound setting
  // from the Options page, so music, ambience and effects all stop together.
  function renderMute() {
    var on = AT.load().sound;
    $("mute-btn").setAttribute("aria-pressed", String(!on));
    $("mute-btn").title = on ? "Mute (M)" : "Unmute (M)";
    $("mute-btn").querySelector(".visually-hidden").textContent = on
      ? "Mute"
      : "Unmute";
    $("mute-icon").textContent = on ? "🔊" : "🔇";
  }
  function toggleMute() {
    var s = AT.load();
    s.sound = !s.sound;
    AT.save(s);
    if (!s.sound) {
      ["scene", "action", "minigame", "searching", "ambienceExtras"].forEach(
        function (ch) {
          AT.stopChannel(ch);
        },
      );
    }
    renderMute();
    toast(s.sound ? "Sound on." : "Sound off.");
  }
  $("mute-btn").addEventListener("click", toggleMute);
  document.addEventListener("keydown", function (e) {
    if (e.key !== "m" && e.key !== "M") return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    var t = e.target;
    if (
      t &&
      (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))
    )
      return;
    toggleMute();
  });
  // Sound turned on or off on the Options page (opened from the menu in another tab).
  window.addEventListener("storage", renderMute);
  renderMute();

  // Opens the menu, with the day and shelter name under the title.
  function openPause() {
    $("pause-sub").textContent =
      (state.phase === "night" ? "Night " : "Day ") +
      pad(state.day) +
      " of " +
      state.length +
      " · " +
      state.shelter;
    pauseDialog.showModal();
  }
  // The Menu button and the Esc key open the menu (the run waits while it's open).
  $("pause-btn").addEventListener("click", openPause);
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape" && !anyDialogOpen()) {
      e.preventDefault();
      openPause();
    }
  });
  // Resume closes the pause menu.
  $("resume").addEventListener("click", function () {
    pauseDialog.close();
  });
  // Options and How to play open in a new tab so the run keeps going here.
  pauseDialog.addEventListener("click", function (e) {
    var open = e.target.closest("[data-open]");
    if (open) window.open(open.dataset.open + "?from=game", "_blank");
  });
  // Quit to title ends the run without the "are you sure?" warning.
  $("quit").addEventListener("click", function () {
    leaving = true;
    location.href = "index.html";
  });

  // Events, mini-games and reports must be answered; Esc does not dismiss them.
  ["story-dialog", "event-dialog", "minigame-dialog", "report-dialog"].forEach(
    function (id) {
      $(id).addEventListener("cancel", function (e) {
        e.preventDefault();
      });
    },
  );
  // #endregion [S50] Pause Menu

  // #region [S51] Opening Story
  // ---------- Opening story ----------
  // Fills {shelter}, {day} and the other placeholders in story text
  // (see the top of js/story.js).
  function storyText(text) {
    return AT.STORY.fill(text, {
      shelter: state.shelter,
      length: state.length,
      day: state.day,
      daysLeft: state.length - state.day,
      alive: alive().length,
      lost: state.survivors.length - alive().length,
      dead: listNames(state.graves), // who the grave event is for
      patient: state.cardPatient ? findSurvivor(state.cardPatient).name : "", // who the Infected card is about
    });
  }

  // Shows the opening story once, before day 1. With no paragraphs in
  // js/story.js the pop-up is skipped.
  function openIntro() {
    var intro = AT.STORY.intro;
    if (!intro || !intro.paragraphs || !intro.paragraphs.length) {
      AT.playSound("doorClose");
      return;
    }
    $("story-kicker").textContent = storyText(intro.kicker || "");
    $("story-title").textContent = storyText(intro.title || "");
    var art = $("story-art");
    art.hidden = !intro.art;
    if (intro.art) art.src = AT.artSrc(intro.art);
    // One <p> per paragraph, typed out one after another.
    var box = $("story-text");
    box.innerHTML = "";
    var paras = intro.paragraphs.map(function () {
      return box.appendChild(document.createElement("p"));
    });
    $("story-continue").textContent = intro.button || "Begin day 1";
    $("story-dialog").showModal();
    $("story-continue").focus();
    skipTyping = AT.typeLines(paras, intro.paragraphs.map(storyText));
  }
  // Clicking the story shows it all at once.
  $("story-text").addEventListener("click", function () {
    skipTyping();
  });
  // Begin closes the story, and the door shuts behind the group.
  $("story-continue").addEventListener("click", function () {
    skipTyping();
    $("story-dialog").close();
    AT.playSound("doorClose");
  });
  // #endregion [S51] Opening Story

  // #region [S52] Start-up (Go)
  // ---------- Go ----------
  function renderAll() {
    renderHeader();
    renderSide();
    renderBase();
    renderSurvivors();
    renderMap();
    renderTrade();
    renderLog();
    renderBadges();
    phaseSound();
  }

  // Tells the CSS how tall the sticky header is, so the side panel and
  // map details can stick just below it (see --header-h in style.css).
  var gameHeader = document.querySelector(".game-header");
  if (gameHeader && window.ResizeObserver) {
    new ResizeObserver(function () {
      document.documentElement.style.setProperty(
        "--header-h",
        gameHeader.offsetHeight + "px",
      );
    }).observe(gameHeader);
  }
  // The same for the footer bar on wide screens, so the page leaves room
  // for it at the bottom (see --footer-h in style.css).
  var gameFooter = $("game-footer");
  if (gameFooter && window.ResizeObserver) {
    new ResizeObserver(function () {
      document.documentElement.style.setProperty(
        "--footer-h",
        gameFooter.offsetHeight + "px",
      );
    }).observe(gameFooter);
  }

  // ?debug mode (js/debug.js): the debug panel can look at the run, change
  // it, and redraw the screen after a balance change.
  if (AT.debug) {
    AT.debugHooks = {
      state: state,
      setup: setup,
      renderAll: renderAll,
      toast: toast,
      heal: heal,
      changeMorale: changeMorale,
      threatTonight: threatTonight,
      hordeCurve: hordeCurve,
      homeCount: function () {
        return home().length;
      },
      nightDefense: nightDefense,
      data: {
        FACILITIES: FACILITIES,
        LOCATIONS: LOCATIONS,
        TRADERS: TRADERS,
        DISTRICTS: DISTRICTS,
        REWARDS: Object.keys(REWARDS),
      },
    };
  }

  addLog("base", "The group settled into " + state.shelter + ".");
  state.logSeen = state.log.length; // the opening line doesn't count as news
  // Load the game's sounds now so the first gunshot or footstep isn't late,
  // and start loading the ambience so each phase can switch in straight away.
  AT.preloadSounds();
  AT.preloadAmbience(
    Object.keys(PHASE_SOUNDS).map(function (p) {
      return PHASE_SOUNDS[p].ambience;
    }),
  );
  renderAll();
  // The opening story, then the door shuts behind the group as they settle in.
  openIntro();
  // #endregion [S52] Start-up (Go)
  // #endregion [S48] Leaving, Pause & Start-up
})();
