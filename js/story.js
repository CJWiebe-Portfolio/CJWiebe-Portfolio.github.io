/*
=========================================================
FILE: story.js
PROJECT: Another Tally - A zombie survival game
AUTHOR: Cygnus J. Wiebe
DATE: December 14th, 2026
COURSE: INFS 634 - McGill University
=========================================================
DESCRIPTION:
Every piece of story text in Another Tally lives in this file, so the plot
and the events can be rewritten without touching the game code.
  - game.js shows the OPENING pop-up when a run starts, picks a NIGHT EVENT
    every night and sometimes a MORNING EVENT, and plays each CHECKPOINT as
    the morning event on its day.
  - HELP events also land on set days (a newcomer, a lucky find), and a
    RESCUE takes the morning when a run is going badly (too few people, the
    group badly hurt, or the stores nearly empty).
  - end.js picks the ENDING that fits how the run went.

All the text below is a first draft. Rewrite it freely.

Placeholders you can use in any text, choice label or outcome
(filled in by fill() at the bottom):
  {shelter}   the shelter's name
  {length}    the run length in days (15, 30 or 45)
  {day}       the current day
  {daysLeft}  days left in the run (0 on the last day)
  {alive}     survivors still alive
  {lost}      survivors lost
  {dead}      who the grave event is for ("Ana" or "Ana and Ben")
  {patient}   who the Infected card is about

Pictures and sounds that aren't in the game yet:
Every event and ending picture is now in assets/images/ (see ART_FOLDERS in common.js). Fallbacks are
kept in case one goes missing:
  - `art` can be a list of picture names. The first one that exists in
    assets/images/ is shown, so ["event_dog", "suburb"] would show
    suburb.png if event_dog.png were ever removed.
  - A sound name that isn't in SOUNDS (common.js) is skipped. The ones these
    events are waiting for are listed, commented out, at the end of the
    sound list in common.js: add the file, remove the // and they play.
=========================================================
TABLE OF CONTENTS
Ctrl+F a tag such as "[S3]" to jump to that section.
Ctrl+K Ctrl+8 folds every region; Ctrl+K Ctrl+9 unfolds them.
=========================================================
[S1] Opening
[S2] Events: how to write one
  [S3] Night events
  [S4] Morning events
  [S4c] The grave
  [S4d] The Infected card
  [S4b] City events
[S5] Checkpoints
  [S5b] Help on set days
  [S5c] Rescues
[S6] Endings
[S7] Helpers
=========================================================
*/

(function () {
  "use strict";

  // #region [S1] Opening
  /*
---------- Opening ----------
Shown once, in a pop-up, before day 1 starts. Each entry in `paragraphs`
is one paragraph. Leave `paragraphs` empty to skip the pop-up.
*/
  var intro = {
    kicker: "Day 01 · Before it begins",
    title: "Another Tally",
    art: "title_screen", // a picture from assets/images/
    paragraphs: [
      "You can’t quite recall how many days it has been since it all started. It feels like forever at this point. Weeks, months, years… it doesn’t make any difference now.",
      "It had all originally started so fast, within a matter of days, it all changed. What started as strange news stories that come out about far away foreign countries, quickly became a present reality.",
      "A strange infection that was spreading, somehow, and no one knew where it came from or how to stop it. Your family… you lost contact with them in what felt like the flick of a light switch, as suddenly all long-distance communication was gone.",
      "The whole city lost power a long time ago and now survivors rely on generators, and that is when the phones lost their connection. Followed by the sirens that not longer screamed as they would race past your window.",
      "It was only then that you realized what was happening, the end of civilization, as you quickly filled every container in your house that could hold water, until it no longer came out of the pipes.",
      "At night, the screams and the sound of gunshots became familiar, until you eventually passed out from exhaustion.",
      "Now, when you look out your window, you see nothing but destruction and death. The dead still stand, shuffling through the streets and attacking anyone and anything that makes a noise.",
      "Eventually, you found some decent folks who share your understanding of what it takes to survive. Your group reached {shelter} just before dark. It will have to do.",
      "As you step inside, it doesn’t take long to realize you have walked into someone else’s camp. Everything is overturned and in a mess, but it doesn’t look like it has been raided, and the few supplies left behind are now essential to your survival.",
      "Someone has scratched tally marks into the wall, one for every day they lasted here. The marks stop at forty-one.",
      "The latest rumour spreading through your group is that the national army is sweeping the city for survivors and will reach this district in about {length} days. Someone takes out a knife and carves a fresh line beside the old ones. Day one. Another tally begins.",
    ],
    button: "Begin day 1",
  };
  // #endregion [S1] Opening

  // #region [S2] Events: how to write one
  /*
---------- Events ----------
One event happens every night (picked from the night events), and some
mornings bring one too (MORNING_EVENT_CHANCE in game.js). An event is only
picked when everything in its "When it can happen" fields is true, and the
same event never comes twice in a row. To add an event, copy one below,
give it a new title and change the text.

Each event has:
  title     shown at the top. Keep every title different.
  text      what the player reads
  art       a picture name from assets/images/ (without .png), or a list
            of names: the first one that exists is shown. Events without art
            show event_generic.
  sounds    played stacked when the event opens. Names are in SOUNDS in
            common.js; ["name", 900] starts that one 900 ms later.
  from      for events that bring someone in: finishes the log line
            "Maya (Medic, tough) joined the group ..." e.g. "at the gate"
  choices   the options, usually three (see below)

When it can happen (all optional; leave them out and it can happen any time):
  needsScavenging  true: only after someone came home from scavenging tonight
                   (night events only)
  needsFreeBed     true: only while there's a free bed (events that bring someone in)
  needsLocked      a map location id: only while that location is still locked
  needsFlag        a story flag: only after a checkpoint or event choice set it
  needsHurt        true: only while someone at the shelter is injured (under 60 health)
  needsBuilt       a facility id: only once it's built. Ids: beds, kitchen,
                   water, workshop, infirmary, walls
  minDay           only on this day or later
  once             true: happens at most once a run
  dueBy            a share of the run, e.g. 0.5: if the event hasn't happened
                   by then, it's picked the next time it can happen. For
                   events the story needs, like the flare gun.
  repeats          true: can come back before every other event has had a
                   turn (see the "bag" in pickEvent() in game.js)
  needsFrom        a district or location id: only after someone came home
                   from there tonight (night events only)
  blockedBy        an upgrade id: never happens once that upgrade is built
  tags             words like "horde" or "loot". City events can make
                   events with a tag more likely (see `boost` in [S4b])

Each choice has a label, and a kind:
  "skill"     needs a rested survivor with that skill at the shelter.
              Skills: Scavenger, Builder, Medic, Fighter, Cook, Hunter,
              Mechanic, Negotiator, Sharpshooter, Survivalist (the other
              skills in common.js do nothing, so no choice should need them)
  "minigame"  plays a mini-game (game: "Defense", "Lockpick", "Search",
              "Sneak", "Hotwire", "Radio", "Run", "Watch" or "Fish")
  "cost"      anyone can pick it, if the group can pay the cost

and any of these (all optional). Resources are food, water, materials,
medicine and ammo.
  cost        resources paid, e.g. { food: 3 }; greyed out if you can't pay
  lose        resources taken, as much as you have (never greyed out)
  gain        resources brought in, e.g. { food: 2 }. A pair of numbers
              rolls between them: { food: [2, 4] } is 2, 3 or 4 food.
  reward      a name from REWARDS in game.js, for supplies worked out there:
              crate, pantry, soldier, rats, rain, raiders, cart, scrap, deer,
              tracks, cache
  fatigue     added to the survivor with the skill
  injure      health the survivor with the skill loses
  hurtOne     health one random survivor at the shelter loses (Cowards are spared)
  healOne     health the most hurt survivor at the shelter gets back
  sickOne     true: one random survivor at the shelter falls Sick (balance.js [B4b])
  needsUpgrade  an upgrade id the choice needs, built and working (e.g. "sickBay")
  fatigueAll  added to everyone at the shelter (negative lets them rest)
  morale      added to everyone (can be negative). On a harsh choice, Loner
              and Argumentative survivors don't take a negative morale.
  tone        "kind" or "harsh": how the choice treats other people (or
              animals). Kind survivors are glad about kind ones and upset by
              harsh ones, and the group's reputation goes up or down by 1
              (balance.js [B3b] morale.reputation). Leave it off for choices
              that are neither.
  recruit     true: a newcomer joins if there's a free bed (the player names
              them and picks their portrait and gender; skill and trait are random)
  bedroll     true: the newcomer brings their own bedroll, so they can join
              without a free bed (+1 bed for the rest of the run). Use with recruit.
  unlock      a location id to open on the map, e.g. "military"
  horde       added to tonight's horde (negative makes it smaller), e.g. -2.
              Night events only: the horde is rolled fresh every dawn.
  flag        a word remembered for the rest of the run, e.g. "dog".
              Later events, checkpoints and endings can check for it.
  needsFlag   greyed out unless that flag was set earlier
  needsNote   what the grey line says is needed, e.g. "a working radio"
  win         minigame choices only: effects applied if the mini-game is won,
              e.g. { recruit: true } or { gain: { ammo: 2 } }. Any of recruit,
              unlock, reward, gain, flag, morale and horde.
  outcome     the line written to the log
  sounds      played stacked when the choice is picked
*/
  // #endregion [S2] Events: how to write one

  // #region [S3] Night events
  // ---------- Night events ----------
  var nightEvents = [
    {
      title: "Knocking on the Gate",
      tags: ["survivor"],
      art: "event_gate",
      text: "Late at night, there is suddenly pounding on the gate. A strange is begging to be let in, they need help! Behind them, you hear sounds of the dead shuffling around in the the dark.",
      from: "at the gate",
      sounds: ["knockSoft", ["knockHard", 1500], ["zombieGroan", 2600]],
      choices: [
        {
          label: "Let them in, and check them out.",
          tone: "kind",
          kind: "skill",
          skill: "Medic",
          cost: { medicine: 1 },
          recruit: true,
          outcome:
            "As soon as you let them in, your medic quickly checks the stranger over for bites.",
          sounds: ["doorOpen", ["pillCap", 600], ["closeJar", 1400]],
        },
        {
          label: "Clear the street behind them.",
          tone: "kind",
          kind: "minigame",
          game: "Defense",
          win: { recruit: true },
        },
        {
          label:
            "You can not risk to let in strangers. But you can give them some supplies to help them along.",
          kind: "cost",
          cost: { food: 3 },
          outcome: "You passed food through the gate. They left.",
          sounds: ["canJiggle", ["footsteps", 600]],
        },
      ],
    },
    {
      title: "Locked Chest",
      art: "event_crate",
      text: "One of your survivors have found a padlocked crate next to camp shelter.",
      sounds: ["rustyMetal"],
      choices: [
        {
          label: "Pry the lock open.",
          kind: "skill",
          skill: "Builder",
          fatigue: 20,
          reward: "crate",
          outcome:
            "Thankfully, your builder was able to force the lock off of the crate.",
          sounds: [
            "woodSplitting",
            ["rustyHinges", 500],
            ["cardboardBox", 1100],
          ],
        },
        { label: "Pick the lock", kind: "minigame", game: "Lockpick" },
        {
          label: "Leave the chest alone.",
          kind: "cost",
          cost: {},
          morale: -5,
          outcome:
            "It is unlikely that anything good would still be left here. No point wasting energy.",
          sounds: ["footsteps"],
        },
      ],
    },
    {
      title: "A Horde is Bashing Against the Gate",
      tags: ["horde"],
      art: "event_raid",
      text: "A crowd of the dead presses against the northern wall. The weight is to much for it to hold, and it will not hold for long.",
      sounds: ["hordeClose", ["zombieAttack", 800], ["knockHard", 1200]],
      choices: [
        {
          label: "Hold the line",
          kind: "skill",
          skill: "Fighter",
          fatigue: 30,
          injure: 10,
          outcome: "Lead the fight against the horde to break them up.",
          sounds: [
            "swing",
            ["swing", 450],
            ["swing", 900],
            ["zombieDying", 1100],
          ],
        },
        { label: "Defend the wall", kind: "minigame", game: "Defense" },
        {
          label: "Fire into the Crowd of Zombies",
          kind: "cost",
          cost: { ammo: 3 },
          outcome: "Start to shoot into the crowd to scatter the horde.",
          sounds: [
            "gunshot",
            ["gunshot", 350],
            ["gunshot", 700],
            ["zombieDying", 1100],
          ],
        },
      ],
    },
    {
      title: "A Untouched Location",
      tags: ["loot"],
      art: "event_house",
      text: "On the way back, your scavenger spotted a location that looks like it has not been touched. However, the dead are not far behind them.",
      needsScavenging: true,
      sounds: ["rustyDoor", ["glassSteps", 900]],
      choices: [
        {
          label: "Search the location room-by-room.",
          kind: "minigame",
          game: "Search",
        },
        {
          label: "Let the expert hide any hidden caches.",
          kind: "skill",
          skill: "Scavenger",
          fatigue: 20,
          reward: "pantry",
          outcome: "Your scavenger found a hidden location with some supplies.",
          sounds: ["carefulWalking", ["drawer", 700], ["searchDesk", 1400]],
        },
        {
          label: "Best to head home.",
          kind: "cost",
          cost: {},
          outcome:
            "This also seems like a perfect spot for an ambush. Perhaps it would be best to leave before you are noticed.",
          sounds: ["footsteps", ["doorClose", 1200]],
        },
      ],
    },
    {
      title: "The Static Turns into Words",
      tags: ["survivor"],
      art: ["event_radio", "school"],
      text: "The old radio's static suddenly turns into words of someone asking for help. They are hiding in the school gym from a horde that is surrounding them. They no longer have any food and are asking if anyone can hear them.",
      from: "from the school gym",
      needsFreeBed: true,
      sounds: ["radioStatic", "lightSwitch", ["zombieGroan", 1400]],
      choices: [
        {
          label: "Send your fighter in case its a trap.",
          tone: "kind",
          kind: "skill",
          skill: "Fighter",
          fatigue: 30,
          injure: 10,
          recruit: true,
          outcome:
            "Thankfully, your fighter was able to cut through a path of zombies and were able to reach the school and brought the friendly survivor(s) back.",
          sounds: [
            "doorOpen",
            ["swing", 700],
            ["swing", 1100],
            ["doorClose", 2000],
          ],
        },
        {
          label: "Clear their path with your guns so they can run for it.",
          tone: "kind",
          kind: "minigame",
          game: "Defense",
          win: { horde: -2 },
        },
        {
          label: "Turn the radio off",
          tone: "harsh",
          kind: "cost",
          cost: {},
          morale: -5,
          outcome:
            "You turned the radio off as it was probably a trap. People slept restlessly with guilt.",
          sounds: ["lightSwitch"],
        },
      ],
    },
    {
      title: "A Fallen Soldier",
      tags: ["loot"],
      art: ["event_fallen_soldier", "military_checkpoint"],
      text: "Near the checkpoint, your scavenger found a soldier slumped against the fence. A keycard hangs from his belt.",
      needsScavenging: true,
      needsLocked: "military",
      sounds: ["glassSteps", ["rustyMetal", 900]],
      choices: [
        {
          label:
            "An attention to detail might be best, making sure you search carefully.",
          kind: "skill",
          skill: "Scavenger",
          fatigue: 10,
          reward: "soldier",
          unlock: "military",
          outcome:
            "Your scavenger found a keycard in a hidden backpack pocket, along with everything useful on him.",
          sounds: ["carefulWalking", ["pillCap", 700], ["reload", 1200]],
        },
        {
          label:
            "The military checkpoint is surrounded by the dead, it might be best to proceed with caution",
          kind: "minigame",
          game: "Sneak",
          win: { reward: "soldier", unlock: "military" },
        },
        {
          label:
            "It would be best to go as fast as possible, best to just run in quick.",
          kind: "cost",
          cost: {},
          hurtOne: 10,
          unlock: "military",
          outcome: "You snatched the keycard as the dead closed in.",
          sounds: ["footsteps", ["zombieShout", 500], ["doorClose", 1400]],
        },
        {
          label: "Best to move on, before someone gets hurt.",
          kind: "cost",
          cost: {},
          outcome: "You left the soldier where he fell.",
          sounds: ["footsteps"],
        },
      ],
    },
    {
      title: "Rats in the Stores",
      art: "kitchen",
      text: "Something has been chewing through the food sacks. Droppings everywhere.",
      sounds: ["rats", "rubbish", ["cardboardBox", 700]],
      choices: [
        {
          label: "Hunt them down.",
          kind: "skill",
          skill: "Hunter",
          fatigue: 10,
          reward: "rats",
          outcome:
            "Your hunter cleared the rats out. Not much meat, but it's food.",
          sounds: ["swing", ["swing", 400], ["stove", 1200]],
        },
        {
          label: "Set traps.",
          kind: "cost",
          cost: { materials: 2 },
          outcome: "You built traps from scrap. The food is safe.",
          sounds: ["buildingHammering"],
        },
        {
          label:
            "There is not much you can do about it, its a zombie apocalypse.",
          kind: "cost",
          cost: {},
          lose: { food: 3 },
          outcome: "The rats got into the food.",
          sounds: ["rubbish", ["rats", 300]],
        },
      ],
    },
    {
      title: "A Storm Rolls In",
      art: ["event_storm", "watercollector"],
      text: "Suddenly, a giant storm rolls in and rain hammers the roof with water dripping through a dozen cracks in the roof. The walls are slick, and the dead are quiet for once.",
      sounds: ["rain", "pourWater", ["rustyMetal", 800]],
      choices: [
        {
          label: "Patch the holes in the roof. While collecting some water.",
          kind: "skill",
          skill: "Builder",
          fatigue: 20,
          cost: { materials: 1 },
          reward: "rain",
          morale: 5,
          outcome:
            "Your builder patched the roof while funneling the water to catch it.",
          sounds: ["buildingHammering", ["pourWater", 900]],
        },
        {
          label: "Put out every pot and pan to collect the free water.",
          kind: "cost",
          cost: {},
          reward: "rain",
          morale: -5,
          outcome: "You caught the rain, but everyone slept cold and wet.",
          sounds: ["pourWater", ["canDrop", 500]],
        },
        {
          label: "Sit it out and find a way to stay dry.",
          kind: "cost",
          cost: {},
          outcome:
            "You waited out the storm, and thankfully did not get that wet.",
          sounds: ["rain"],
        },
      ],
    },
    {
      title: "Fever in the Shelter",
      art: ["event_fever", "infirmary"],
      text: "One of the group is burning up with fever and can barely stand.",
      sounds: ["cough", "footsteps", ["openJar", 900]],
      choices: [
        {
          label: "Have the medic treat them.",
          kind: "skill",
          skill: "Medic",
          cost: { medicine: 1 },
          outcome: "Your medic brought the fever down by morning.",
          sounds: ["pillCap", ["pourWater", 600]],
        },
        {
          label: "Use some medicine to break the fever.",
          kind: "cost",
          cost: { medicine: 2 },
          outcome: "Two doses of medicine broke the fever.",
          sounds: ["pillCap", ["closeJar", 700]],
        },
        {
          label: "Let them sweat it out.",
          kind: "cost",
          cost: {},
          hurtOne: 10,
          sickOne: true,
          outcome: "You kept them warm and hoped for the best.",
          sounds: ["lightSwitch", ["cough", 800]],
        },
      ],
    },
    {
      title: "Raiders at the Gate",
      tags: ["raiders"],
      art: ["event_raiders", "event_gate"],
      text: "Three armed strangers stand at the gate. They want food and water, or they'll come in and take it.",
      sounds: ["knockHard", ["cock", 900]],
      choices: [
        {
          label: "Talk them down",
          kind: "skill",
          skill: "Negotiator",
          reward: "raiders",
          outcome:
            "Your negotiator talked them into a truce. They even left some ammo.",
          sounds: ["doorOpen", ["cardboardBox", 900], ["doorClose", 1800]],
        },
        { label: "Drive them off", kind: "minigame", game: "Defense" },
        {
          label: "Hand over supplies",
          kind: "cost",
          cost: { food: 2, water: 2 },
          outcome: "You handed over food and water. They left you alone.",
          sounds: ["cardboardBox", ["doorClose", 900]],
        },
      ],
    },
    {
      title: "An old guitar",
      art: ["event_guitar", "bedroom"],
      text: "Someone found a battered guitar in the rubble. It's out of tune, but it still plays.",
      sounds: ["cardboardBox", ["guitar", 600]],
      choices: [
        {
          label: "Play quietly by the fire",
          kind: "cost",
          cost: {},
          morale: 10,
          outcome: "For one night, it almost felt normal.",
          sounds: ["match", ["guitar", 400]],
        },
        {
          label: "Trade it for parts",
          kind: "cost",
          cost: {},
          reward: "scrap",
          outcome: "You stripped the guitar for wire and wood.",
          sounds: ["woodSplitting"],
        },
      ],
    },

    // ----- New night events (November 2026) -----
    {
      title: "A dog at the fence",
      art: ["event_dog", "suburb"],
      text: "A thin dog is whining at the fence, ribs showing through its matted coat. It flinches every time a groan drifts in from the street, but it won't leave.",
      sounds: ["dogWhine", ["rustyMetal", 600], ["zombieGroan", 1600]],
      choices: [
        {
          label: "Coax it inside",
          tone: "kind",
          kind: "skill",
          skill: "Hunter",
          fatigue: 10,
          cost: { food: 1 },
          morale: 10,
          flag: "dog", // the "Good dog" morning event needs this
          outcome:
            "Your hunter knelt by the fence for an hour with a strip of jerky. The dog slept by the door that night.",
          sounds: ["carefulWalking", ["doorClose", 1200]],
        },
        {
          label: "Toss it some scraps",
          tone: "kind",
          kind: "cost",
          cost: { food: 1 },
          morale: 5,
          outcome:
            "You threw it some scraps. It ate, then slipped back into the dark.",
          sounds: ["canJiggle"],
        },
        {
          label: "Chase it off",
          tone: "harsh",
          kind: "cost",
          cost: {},
          morale: -5,
          outcome:
            "You rattled the fence until it ran. Nobody looked at each other afterwards.",
          sounds: ["rustyMetal", ["dogWhine", 500]],
        },
      ],
    },
    {
      title: "A bloated one",
      tags: ["horde"],
      art: ["event_bloated", "event_raid"],
      text: "Something huge is dragging itself along the wall: one of the dead, swollen to twice the size of a man. Where it brushes the boards, they come away wet and soft.",
      sounds: ["zombieGroan", ["squelch", 700], ["woodSplitting", 1300]],
      choices: [
        {
          label: "One clean shot",
          kind: "skill",
          skill: "Sharpshooter",
          cost: { ammo: 1 },
          outcome:
            "Your sharpshooter put one round through its head from the roof. It went down without bursting.",
          sounds: ["cock", ["gunshot", 600], ["zombieDying", 1000]],
        },
        {
          label: "Burn it where it stands",
          kind: "cost",
          cost: { materials: 2 },
          morale: -5,
          outcome:
            "You soaked a rag, lit it and threw it. The smell hung over the shelter all night.",
          sounds: ["match", ["fireCrackle", 400], ["zombieScream", 900]],
        },
        {
          label: "Bring it down at the wall",
          kind: "minigame",
          game: "Defense",
        },
      ],
    },
    {
      title: "Bulging cans",
      art: ["event_cans", "kitchen"],
      text: "Half the tins in the stores have puffed up overnight, their lids bulging. Some of them must still be good. Some of them definitely aren't.",
      sounds: ["canJiggle", ["canDrop", 600]],
      choices: [
        {
          label: "Let the cook sort them",
          kind: "skill",
          skill: "Cook",
          fatigue: 10,
          outcome:
            "Your cook went through every tin by candlelight and only threw out the bad ones.",
          sounds: ["canOpen", ["openJar", 700]],
        },
        {
          label: "Throw out every bulging tin",
          kind: "cost",
          cost: {},
          lose: { food: 3 },
          outcome:
            "You didn't take the chance. The bad tins went over the wall.",
          sounds: ["rubbish", ["canDrop", 500]],
        },
        {
          label: "Eat them anyway",
          kind: "cost",
          cost: {},
          hurtOne: 15,
          outcome: "Most of them were fine. One of them wasn't.",
          sounds: ["canOpen", ["stove", 600]],
        },
      ],
    },
    {
      title: "A generator in the basement",
      art: ["event_generator", "workshop"],
      once: true,
      text: "Under a tarp in the basement, someone finds a petrol generator with half a tank left. Real light. Maybe even heat. Also the loudest thing for blocks.",
      sounds: ["searchToolbox", ["rustyMetal", 800]],
      choices: [
        {
          label: "Get it running quietly",
          kind: "skill",
          skill: "Mechanic",
          fatigue: 20,
          cost: { materials: 1 },
          morale: 10,
          outcome:
            "Your mechanic packed the exhaust with scrap and wool until it purred. For one night, the shelter had light.",
          sounds: ["generator", ["lightSwitch", 1200]],
        },
        {
          label: "Run it as it is",
          kind: "cost",
          cost: {},
          morale: 10,
          hurtOne: 10,
          outcome:
            "The lights came on, and so did the dead. They were at the walls within the hour.",
          sounds: ["generator", ["hordeClose", 1500]],
        },
        {
          label: "Wire it up yourself",
          kind: "minigame",
          game: "Hotwire",
          win: { morale: 10 },
        },
        {
          label: "Strip it for parts",
          kind: "cost",
          cost: {},
          gain: { materials: [2, 3] },
          outcome:
            "You took it apart for wire, bolts and a good length of hose.",
          sounds: ["searchToolbox", ["rustyMetal", 600]],
        },
      ],
    },
    {
      title: "A trader after dark",
      art: ["event_trader_night", "trader"],
      text: "A lantern bobs at the gate. A hooded trader, travelling at night while the roads are empty, is offering medicine. The price is ammunition.",
      sounds: ["knockSoft", ["carefulWalking", 700]],
      choices: [
        {
          label: "Haggle",
          kind: "skill",
          skill: "Negotiator",
          cost: { ammo: 1 },
          gain: { medicine: 2 },
          outcome: "Your negotiator talked them down to a single round.",
          sounds: ["cardboardBox", ["pillCap", 700]],
        },
        {
          label: "Pay the asking price",
          kind: "cost",
          cost: { ammo: 3 },
          gain: { medicine: 2 },
          outcome: "You paid what they asked. At least the medicine is real.",
          sounds: ["reload", ["pillCap", 700]],
        },
        {
          label: "Send them on their way",
          kind: "cost",
          cost: {},
          outcome: "The lantern bobbed away down the road.",
          sounds: ["doorClose"],
        },
      ],
    },
    {
      title: "In the yard",
      tags: ["horde"],
      art: ["event_yard", "event_raid"],
      minDay: 5,
      text: "A crash from the yard. A few of the dead found a gap under the fence, and now they're stumbling between the woodpile and the water barrels.",
      sounds: ["glassBreak", ["zombieGroan", 500], ["zombieShout", 1200]],
      choices: [
        {
          label: "Clear them out",
          kind: "skill",
          skill: "Fighter",
          fatigue: 20,
          injure: 10,
          outcome: "Your fighter went out with a crowbar and came back alone.",
          sounds: [
            "doorOpen",
            ["swing", 500],
            ["swing", 900],
            ["zombieDying", 1300],
          ],
        },
        { label: "Fight them off", kind: "minigame", game: "Defense" },
        {
          label: "Bar the doors and wait",
          kind: "cost",
          cost: {},
          lose: { materials: 2, water: 1 },
          morale: -5,
          outcome:
            "By morning they had wandered off, but they knocked over the woodpile and a water barrel on the way.",
          sounds: ["doorClose", ["woodSplitting", 900]],
        },
      ],
    },
    {
      title: "The wound turns",
      art: ["event_wound", "infirmary"],
      needsHurt: true,
      text: "One of the injured has a wound that has started to smell. The skin around it is red and hot to the touch.",
      sounds: ["cough", ["footsteps", 600]],
      choices: [
        {
          label: "Clean it out properly",
          kind: "skill",
          skill: "Medic",
          cost: { medicine: 1 },
          healOne: 20,
          outcome:
            "Your medic cleaned and re-stitched the wound. The fever broke before dawn.",
          sounds: ["pillCap", ["pourWater", 700]],
        },
        {
          label: "Use the medicine",
          kind: "cost",
          cost: { medicine: 2 },
          healOne: 10,
          outcome:
            "You used two doses and kept the wound clean. It will take time.",
          sounds: ["pillCap", ["closeJar", 600]],
        },
        {
          label: "Bandage it and hope",
          kind: "cost",
          cost: {},
          hurtOne: 15,
          sickOne: true,
          morale: -5,
          outcome:
            "You wrapped it tight and waited. By morning, the fever had spread.",
          sounds: ["cough", ["lightSwitch", 900]],
        },
      ],
    },
    {
      title: "The wall is leaning",
      art: ["event_wall", "watchtower"],
      needsBuilt: "walls",
      text: "After the last raid, a whole section of the wall leans inwards. One more push and it'll come down on whoever is standing behind it.",
      sounds: ["woodSplitting", ["rustyMetal", 700]],
      choices: [
        {
          label: "Brace it properly",
          kind: "skill",
          skill: "Builder",
          fatigue: 20,
          cost: { materials: 1 },
          outcome:
            "Your builder set new posts and braced the section before the dead came back.",
          sounds: ["buildingHammering", ["shovel", 800]],
        },
        {
          label: "Patch it with whatever's left",
          kind: "cost",
          cost: { materials: 3 },
          outcome:
            "You nailed every spare board over the weak section. It isn't pretty, but it's standing.",
          sounds: ["buildingHammering", ["woodCutting", 700]],
        },
        {
          label: "It'll hold",
          kind: "cost",
          cost: {},
          hurtOne: 15,
          outcome: "It didn't. The section came down on one of the guards.",
          sounds: ["woodSplitting", ["zombieShout", 600]],
        },
      ],
    },
    {
      title: "Followed home",
      tags: ["horde"],
      art: ["event_followed", "event_house"],
      needsScavenging: true,
      text: "Your scavenger came home out of breath, sure they were followed. Out past the wall, something is shuffling closer, one step at a time.",
      sounds: ["carefulWalking", ["zombieGroan", 1200]],
      choices: [
        {
          label: "Lead them away",
          kind: "skill",
          skill: "Scavenger",
          fatigue: 20,
          outcome:
            "Your scavenger slipped back out, rattled a can three streets over and came home the long way.",
          sounds: ["doorOpen", ["canJiggle", 900], ["carefulWalking", 1500]],
        },
        { label: "Drive them off", kind: "minigame", game: "Defense" },
        {
          label: "Leave the haul outside as bait",
          kind: "cost",
          cost: {},
          lose: { food: 2 },
          outcome:
            "You set the food out by the road. They took the bait and never found the door.",
          sounds: ["cardboardBox", ["zombieGroan", 900]],
        },
      ],
    },
    {
      title: "Missing rations",
      art: ["event_thief", "kitchen"],
      minDay: 6,
      text: "The stores are lighter than they were yesterday. Nobody saw anything. Nobody is looking anyone in the eye, either.",
      sounds: ["drawer", ["arguing", 600]],
      choices: [
        {
          label: "Get everyone talking",
          tone: "kind",
          kind: "skill",
          skill: "Negotiator",
          morale: 5,
          outcome:
            "Your negotiator sat everyone down until it came out: someone had been feeding a friend outside the wall. It's over now.",
          sounds: ["match"],
        },
        {
          label: "Lock up the stores",
          kind: "cost",
          cost: { materials: 2 },
          outcome:
            "You built a lockbox for the rations and kept the key on you.",
          sounds: ["buildingHammering", ["closeJar", 900]],
        },
        {
          label: "Let it go",
          kind: "cost",
          cost: {},
          lose: { food: 2 },
          morale: -5,
          outcome:
            "You let it go. The food kept disappearing for a while, and so did the trust.",
          sounds: ["doorClose"],
        },
      ],
    },
    {
      title: "Fog",
      art: ["event_fog", "watchtower"],
      text: "Fog rolls in thick enough to swallow the far wall. You can hear the dead out there, close, but you can't see a single one.",
      sounds: ["wind", ["zombieGroan", 900], ["zombieGroan", 2200]],
      choices: [
        {
          label: "Listen for them",
          kind: "skill",
          skill: "Hunter",
          fatigue: 20,
          outcome:
            "Your hunter stood on the wall with their eyes shut and called out every one that came close.",
          sounds: ["carefulWalking", ["swing", 1100], ["zombieDying", 1500]],
        },
        { label: "Fight blind", kind: "minigame", game: "Defense" },
        {
          label: "Keep watch through it",
          kind: "minigame",
          game: "Watch",
          win: { horde: -2 },
        },
        {
          label: "Double the watch",
          kind: "cost",
          cost: {},
          fatigueAll: 15,
          outcome:
            "Nobody slept. Everyone took a turn on the wall until the fog lifted.",
          sounds: ["guardReady", ["footsteps", 700]],
        },
      ],
    },
    {
      title: "Kitchen fire",
      art: ["event_fire", "kitchen"],
      needsBuilt: "kitchen",
      text: "A pan of fat catches and the flames jump to the shelf above. Smoke is pouring out the window, and every dead thing for blocks will see it.",
      sounds: ["fireCrackle", ["glassBreak", 700], ["zombieShout", 1600]],
      choices: [
        {
          label: "Smother it",
          kind: "skill",
          skill: "Cook",
          fatigue: 10,
          outcome:
            "Your cook threw a lid on the pan and a wet sack over the shelf. It was out in a minute.",
          sounds: ["canDrop", ["pourWater", 500]],
        },
        {
          label: "Throw the water on it",
          kind: "cost",
          cost: { water: 3 },
          outcome:
            "You emptied the water buckets onto the fire. It went out, and so did tomorrow's water.",
          sounds: ["pourWater", ["pourWater", 400]],
        },
        {
          label: "Get out and let it burn",
          kind: "cost",
          cost: {},
          lose: { food: 2, materials: 2 },
          outcome:
            "It burned itself out. The shelf, the pan and half the pantry went with it.",
          sounds: ["fireCrackle", ["doorClose", 900]],
        },
      ],
    },
    {
      title: "A flare gun",
      art: ["event_flare", "gas_station"],
      needsScavenging: true,
      once: true,
      dueBy: 0.5, // turns up by halfway through the run, so there's time to save it for the convoy
      text: "Your scavenger found an orange flare gun in the glovebox of a wrecked car, with one cartridge still loaded.",
      sounds: ["rustyHinges", ["cock", 800]],
      choices: [
        {
          label: "Save it for the last night",
          kind: "cost",
          cost: {},
          morale: 5,
          flag: "flare", // opens a choice in the "A light on the roof" checkpoint
          outcome:
            "You wrapped the flare gun in a cloth and put it on the shelf. If the convoy is real, they'll see this.",
          sounds: ["cardboardBox"],
        },
        {
          label: "Pry the cartridge open for powder",
          kind: "cost",
          cost: {},
          gain: { ammo: 1 },
          outcome: "You packed the powder into a spare shell. One more round.",
          sounds: ["rustyMetal", ["reload", 600]],
        },
        {
          label: "Leave it in the car",
          kind: "cost",
          cost: {},
          outcome: "You left it in the glovebox for someone else.",
          sounds: ["doorClose"],
        },
      ],
    },
    {
      title: "Another voice on the radio",
      art: ["event_radio", "hospital"],
      needsFlag: "radio", // only after the radio was fixed in "The radio wakes"
      text: "The radio your mechanic fixed picks up a new voice: a group hiding near the hospital. They have a little boy with a fever and nothing left to give him.",
      sounds: ["radioStatic", ["helloWoman", 900]],
      choices: [
        {
          label: "Talk them through it",
          tone: "kind",
          kind: "skill",
          skill: "Medic",
          fatigue: 10,
          morale: 10,
          outcome:
            "Your medic stayed on the radio for an hour: cool cloths, small sips, keep him awake. In the morning, a voice said thank you.",
          sounds: ["radioStatic"],
        },
        {
          label: "Leave medicine where they can find it",
          tone: "kind",
          kind: "cost",
          cost: { medicine: 1 },
          gain: { ammo: [1, 2] },
          morale: 10,
          outcome:
            "You left a dose at the bus stop. In the morning, there were bullets in its place.",
          sounds: ["footsteps", ["doorClose", 1200]],
        },
        {
          label: "Turn it down",
          tone: "harsh",
          kind: "cost",
          cost: {},
          morale: -10,
          outcome:
            "You turned the volume down. You could still hear it anyway.",
          sounds: ["lightSwitch"],
        },
      ],
    },
    {
      title: "Letters from before",
      art: ["event_letters", "bedroom"],
      text: "Under a loose floorboard, someone finds a bundle of letters tied with string, addressed to people who probably aren't alive anymore.",
      sounds: ["searchDesk", ["turnPage", 800]],
      choices: [
        {
          label: "Read them aloud",
          kind: "cost",
          cost: {},
          morale: 10,
          outcome:
            "You read them by candlelight: birthdays, complaints about the weather, a recipe for bread. Everyone listened.",
          sounds: ["turnPage", ["turnPage", 1500]],
        },
        {
          label: "Use them as kindling",
          kind: "cost",
          cost: {},
          fatigueAll: -10,
          outcome:
            "They burned fast and kept the room warm. Everyone slept better than they had in a week.",
          sounds: ["match", ["fireCrackle", 400]],
        },
        {
          label: "Put them back",
          kind: "cost",
          cost: {},
          outcome:
            "You tied the string again and put them back for whoever comes next.",
          sounds: ["searchDesk"],
        },
      ],
    },
    // ---- District events: only after someone came home from that district ----
    {
      title: "An alarm downtown",
      needsFrom: "downtown",
      tags: ["horde"],
      art: ["event_alarm", "event_followed", "event_generic"],
      text: "On the way out of Downtown, {shelter}'s scavenger set off a car alarm. It wailed for an hour, and now a crowd of the dead is drifting this way.",
      sounds: ["zombieGroan", ["horde", 900]],
      choices: [
        {
          label: "Lead them off down the hill",
          kind: "skill",
          skill: "Fighter",
          fatigue: 25,
          outcome:
            "Your fighter banged a pipe on the railings all the way to the river. The crowd followed the noise.",
          sounds: ["footsteps", ["zombieShout", 800]],
        },
        {
          label: "Hold them at the wall",
          kind: "minigame",
          game: "Defense",
        },
        {
          label: "Kill the lights and wait",
          kind: "cost",
          cost: {},
          fatigueAll: 10,
          morale: -5,
          outcome:
            "Nobody slept. The dead pressed past the windows until dawn, then thinned out.",
          sounds: ["lightSwitch", ["zombieGroan", 1200]],
        },
      ],
    },
    {
      title: "A list in the stockroom",
      needsFrom: "market",
      tags: ["loot"],
      art: ["event_notebook", "event_generic"],
      text: "Tucked behind a till on Riverside was a stock list. Someone marked a back room that was never emptied.",
      sounds: ["turnPage"],
      choices: [
        {
          label: "Let the expert go back for it",
          kind: "skill",
          skill: "Scavenger",
          fatigue: 20,
          gain: { materials: [2, 3], food: [1, 2] },
          outcome:
            "Your scavenger went back before dark and came out with both arms full.",
          sounds: ["footsteps", ["cardboardBox", 900]],
        },
        {
          label: "Send someone quickly",
          kind: "cost",
          cost: {},
          gain: { materials: [1, 2] },
          hurtOne: 10,
          outcome:
            "They found the room, and something else found them on the way out.",
          sounds: ["footsteps", ["zombieShout", 700]],
        },
        {
          label: "Not worth the risk",
          kind: "cost",
          cost: {},
          outcome: "You pinned the list to the wall for another day.",
          sounds: ["turnPage"],
        },
      ],
    },
    {
      title: "Smoke from a farmhouse",
      needsFrom: "outskirts",
      needsFreeBed: true,
      tags: ["survivor"],
      from: "from a farmhouse in Westside",
      art: ["event_farmhouse_smoke", "event_fire", "farm"],
      text: "Coming back through Westside, your scavenger saw cooking smoke from a farmhouse chimney. Someone out there is still alive.",
      sounds: ["wind", ["fireCrackle", 600]],
      choices: [
        {
          label: "Invite them to the shelter",
          tone: "kind",
          kind: "cost",
          cost: { food: 2 },
          recruit: true,
          outcome:
            "You left food on the step and a note with directions. Someone knocked the next night.",
          sounds: ["knockSoft", ["doorOpen", 900]],
        },
        {
          label: "Trade with them",
          kind: "skill",
          skill: "Negotiator",
          gain: { water: [2, 3], food: [1, 2] },
          outcome:
            "They had a well and no medicine. Your negotiator made it worth both your whiles.",
          sounds: ["canJiggle", ["pourWater", 700]],
        },
        {
          label: "Leave them be",
          kind: "cost",
          cost: {},
          outcome: "Some people want to be left alone. You let them.",
          sounds: ["wind"],
        },
      ],
    },
    {
      title: "Tracks near the checkpoint",
      needsFrom: "southside",
      tags: ["loot"],
      art: ["event_tracks", "event_body", "military_checkpoint"],
      text: "Boot prints in the mud lead away from the Southside checkpoint to a storm drain. Someone was hiding supplies down there.",
      sounds: ["footsteps", ["rustyMetal", 900]],
      choices: [
        {
          label: "Let the expert follow them",
          kind: "skill",
          skill: "Scavenger",
          fatigue: 20,
          gain: { ammo: [2, 3], medicine: [0, 1] },
          outcome:
            "Your scavenger followed the prints to a duffel bag wrapped in plastic.",
          sounds: ["footsteps", ["cock", 900]],
        },
        {
          label: "Search the drain",
          kind: "minigame",
          game: "Search",
        },
        {
          label: "Leave it",
          kind: "cost",
          cost: {},
          outcome: "Whoever hid it might come back for it. You left it.",
          sounds: ["footsteps"],
        },
      ],
    },
    {
      title: "Something at the window",
      art: ["event_cat", "event_yard"],
      once: true,
      minDay: 3,
      text: "Something is scratching at the boarded window. When you pry a plank loose, a thin grey cat squeezes halfway through, eyes fixed on the food shelf.",
      sounds: ["catMeow", ["rustyHinges", 300]],
      choices: [
        {
          label: "Let it in",
          tone: "kind",
          kind: "cost",
          cost: { food: 1 },
          morale: 5,
          flag: "cat", // "A gift on the doorstep" and "The cat won't stop hissing" need this
          outcome:
            "It ate, washed its face and fell asleep on the warmest bed like it had always lived here.",
          sounds: ["canOpen", ["catMeow", 900]],
        },
        {
          label: "It bolted into the basement: find it",
          kind: "minigame",
          game: "Search",
          win: { flag: "cat" },
        },
        {
          label: "Push the plank back",
          kind: "cost",
          cost: {},
          outcome:
            "It sat on the sill a while, then it was gone. The window stayed quiet after that.",
          sounds: ["woodCutting"],
        },
      ],
    },
    {
      title: "The cat won't stop hissing",
      tags: ["horde"],
      art: ["event_cat_hiss", "event_cat", "event_wall"],
      needsFlag: "cat", // only once the cat lives here ("Something at the window")
      once: true,
      minDay: 6,
      text: "Late at night the cat goes rigid, fur up, hissing at the back wall. A moment later you hear it too: scraping, just on the other side.",
      sounds: ["catHiss", ["zombieGroan", 900], ["woodSplitting", 1600]],
      choices: [
        {
          label: "Get to the wall first",
          kind: "minigame",
          game: "Defense",
          win: { gain: { ammo: 1 } },
        },
        {
          label: "Brace the back wall",
          kind: "cost",
          cost: { materials: 2 },
          outcome:
            "You wedged planks against the wall before they found the weak spot. The cat watched the whole time.",
          sounds: ["buildingHammering", ["zombieGroan", 800]],
        },
        {
          label: "Slip out and deal with it",
          kind: "skill",
          skill: "Fighter",
          fatigue: 15,
          outcome:
            "Your fighter went out the side door and came back a few minutes later. The cat stopped hissing.",
          sounds: ["doorOpen", ["zombieDying", 1400], ["doorClose", 2200]],
        },
      ],
    },

    // ----- Mini-game events (November 2026): Radio, Run and Watch -----
    {
      title: "Morse in the static",
      tags: ["loot"],
      art: ["event_morse", "event_radio"],
      text: "Somewhere between the stations, a steady beeping cuts through the static: the same short message, over and over. Somebody wants it heard.",
      sounds: ["radioStatic", ["lightSwitch", 1200]],
      choices: [
        {
          label: "Let the mechanic boost the signal",
          kind: "skill",
          skill: "Mechanic",
          fatigue: 20,
          reward: "cache",
          outcome:
            "Your mechanic rigged a longer aerial and wrote down every letter. It led to a supply cache, and the cache was still there.",
          sounds: [
            "radioStatic",
            ["searchToolbox", 900],
            ["cardboardBox", 2000],
          ],
        },
        {
          label: "Tune in and decode it",
          kind: "minigame",
          game: "Radio",
          win: { reward: "cache" },
        },
        {
          label: "Switch it off",
          kind: "cost",
          cost: {},
          outcome:
            "You switched the radio off. The beeping carried on in everyone's heads for a while.",
          sounds: ["lightSwitch"],
        },
      ],
    },
    {
      title: "Cut off on the way home",
      tags: ["horde"],
      art: ["event_cut_off", "event_followed"],
      needsScavenging: true,
      text: "Your scavenger was two streets from home when the dead came round the corner behind them. There's no hiding now. Someone has the gate open and everyone is shouting.",
      sounds: ["footsteps", ["zombieShout", 700], ["hordeClose", 1200]],
      choices: [
        {
          label: "Trust their instincts",
          kind: "skill",
          skill: "Survivalist",
          fatigue: 25,
          outcome:
            "Your survivalist cut through a back garden, over a shed roof and in through the side gate.",
          sounds: ["footsteps", ["woodSplitting", 900], ["doorClose", 1600]],
        },
        { label: "Run for the gate", kind: "minigame", game: "Run" },
        {
          label: "Drop the haul and run",
          kind: "cost",
          cost: {},
          lose: { food: 2, materials: 2 },
          outcome:
            "They dropped the bags to run faster. Whatever was in them is lying in the street now.",
          sounds: ["cardboardBox", ["footsteps", 400], ["doorClose", 1400]],
        },
      ],
    },
    {
      title: "Shapes past the fence",
      tags: ["horde"],
      art: ["event_shapes", "event_yard", "watchtower"],
      minDay: 3,
      text: "Something keeps moving out past the fence line, never in the same place twice. If they're gathering out there, you'd rather count them now than meet them later.",
      sounds: ["wind", ["zombieGroan", 1500]],
      choices: [
        {
          label: "Have the hunter count them",
          kind: "skill",
          skill: "Hunter",
          fatigue: 20,
          horde: -2,
          outcome:
            "Your hunter watched from the roof and marked every one. The guards knew exactly where to stand.",
          sounds: ["carefulWalking", ["guardReady", 1200]],
        },
        {
          label: "Keep watch yourself",
          kind: "minigame",
          game: "Watch",
          win: { horde: -3 },
        },
        {
          label: "Turn in early",
          kind: "cost",
          cost: {},
          fatigueAll: -10,
          horde: 2,
          outcome: "You let them gather and got some sleep while you could.",
          sounds: ["lightSwitch"],
        },
      ],
    },

    // ----- Mini-game balance (Nov 2026) -----
    // Ten events offered Defense but only two offered Lockpick and three
    // Search, so these give the other two games their share.
    {
      title: "A gun safe",
      tags: ["loot"],
      art: ["lockpick", "event_crate"],
      text: "Your scavenger dragged a dented gun safe home on a shopping cart. Something heavy slides around inside when you tip it.",
      needsScavenging: true,
      sounds: ["rustyMetal", ["canJiggle", 900]],
      choices: [
        {
          label: "Drill out the hinges",
          kind: "skill",
          skill: "Mechanic",
          fatigue: 20,
          gain: { ammo: [3, 4] },
          outcome:
            "Your mechanic had the door off by midnight: a box of shells and a cleaning kit.",
          sounds: ["buildingHammering", ["rustyHinges", 900], ["reload", 1600]],
        },
        {
          label: "Crack the dial",
          kind: "minigame",
          game: "Lockpick",
          win: { gain: { ammo: 2 } },
        },
        {
          label: "Use it as a doorstop",
          kind: "cost",
          cost: {},
          outcome: "Nobody could open it. It holds the basement door open now.",
          sounds: ["cardboardBox"],
        },
      ],
    },
    {
      title: "An ambulance at the curb",
      art: ["hospital", "event_generic"],
      text: "An ambulance has rolled to a stop against the lamppost outside, back doors locked. The driver is still strapped in, and still moving.",
      sounds: ["glassSteps", ["zombieGroan", 1100]],
      choices: [
        {
          label: "Pick the back doors",
          kind: "minigame",
          game: "Lockpick",
          win: { gain: { medicine: 1 } },
        },
        {
          label: "Let the medic talk you through the kit",
          kind: "skill",
          skill: "Medic",
          fatigue: 10,
          gain: { medicine: [2, 3] },
          outcome:
            "Your medic knew exactly which locker held the drugs, and which ones weren't worth the weight.",
          sounds: ["carefulWalking", ["pillCap", 900], ["closeJar", 1500]],
        },
        {
          label: "Smash the window",
          kind: "cost",
          cost: {},
          gain: { medicine: 1 },
          hurtOne: 10,
          outcome:
            "You got a first-aid bag out through the window. The driver got a hand on someone first.",
          sounds: ["glassBreak", ["zombieAttack", 600]],
        },
      ],
    },
    {
      title: "A caved-in corner store",
      tags: ["loot"],
      art: ["search", "supermarket"],
      text: "On the way home your scavenger passed a corner store whose roof has half come down. Under the rubble, the shelves might still hold something.",
      needsScavenging: true,
      sounds: ["rubbish", ["carefulWalking", 900]],
      choices: [
        { label: "Dig through the rubble", kind: "minigame", game: "Search" },
        {
          label: "Shore up the roof first",
          kind: "skill",
          skill: "Builder",
          fatigue: 20,
          reward: "pantry",
          outcome:
            "Your builder propped the beams before anyone went in. The back shelves were untouched.",
          sounds: ["buildingHammering", ["drawer", 900], ["canJiggle", 1500]],
        },
        {
          label: "Not worth a broken neck",
          kind: "cost",
          cost: {},
          outcome: "You marked it on the map and walked on.",
          sounds: ["footsteps"],
        },
      ],
    },
    {
      title: "The school locker room",
      needsFrom: "southside",
      tags: ["loot"],
      art: ["school", "search"],
      text: "Your scavenger found the school's locker room barricaded from the inside. Rows of lockers, most of them still shut, and a smell nobody wants to name.",
      sounds: ["rustyDoor", ["cabinet", 1000]],
      choices: [
        {
          label: "Go locker by locker",
          kind: "minigame",
          game: "Search",
          win: { gain: { medicine: 1 } },
        },
        {
          label: "Let the expert go straight for the coach's office",
          kind: "skill",
          skill: "Scavenger",
          fatigue: 10,
          gain: { medicine: 1, food: [1, 2] },
          outcome:
            "Your scavenger came out of the coach's office with a first-aid box and a crate of protein bars.",
          sounds: ["carefulWalking", ["searchDesk", 800]],
        },
        {
          label: "Leave the dead in peace",
          kind: "cost",
          cost: {},
          morale: -5,
          outcome:
            "Whoever barricaded that door didn't make it. You left them there.",
          sounds: ["doorClose"],
        },
      ],
    },
  ];
  // #endregion [S3] Night events

  // #region [S4] Morning events
  // ---------- Morning events ----------
  // Same fields as the night events. needsScavenging doesn't work here.
  var morningEvents = [
    {
      title: "A stranger on the road",
      art: ["event_stranger", "event_gate"],
      text: "At first light, a tired stranger waves from the road, hands raised to show they're unarmed.",
      from: "from the road",
      needsFreeBed: true,
      sounds: ["knockSoft"],
      choices: [
        {
          label: "Let them in",
          tone: "kind",
          kind: "cost",
          cost: { food: 1 },
          recruit: true,
          outcome: "You shared a meal and opened the gate.",
          sounds: ["doorOpen", ["footsteps", 500], ["doorClose", 1500]],
        },
        {
          label: "Send them on their way",
          tone: "harsh",
          kind: "cost",
          cost: {},
          outcome: "You pointed them down the road.",
          sounds: ["doorClose"],
        },
      ],
    },
    {
      title: "A broken cart",
      art: ["event_cart", "event_crate"],
      text: "A cart lies tipped over in the road outside, one wheel snapped. Its owner is nowhere to be seen.",
      sounds: ["rustyMetal", ["rustyHinges", 700]],
      choices: [
        {
          label: "Take it apart properly",
          kind: "skill",
          skill: "Mechanic",
          fatigue: 20,
          reward: "cart",
          outcome: "Your mechanic stripped the cart down to every useful bolt.",
          sounds: ["buildingHammering", ["rustyMetal", 600]],
        },
        {
          label: "Grab what you can",
          kind: "cost",
          cost: {},
          reward: "scrap",
          outcome: "You pulled a few boards and nails off the cart.",
          sounds: ["woodSplitting", ["rubbish", 600]],
        },
        {
          label: "Leave it",
          kind: "cost",
          cost: {},
          outcome: "You left the cart in the road.",
          sounds: ["footsteps"],
        },
      ],
    },
    {
      title: "Fresh tracks",
      art: "farm",
      text: "Muddy tracks lead from the walls toward the treeline. Something circled the shelter last night.",
      sounds: ["footsteps", ["zombieGroan", 1200]],
      choices: [
        {
          label: "Send the hunter after them",
          kind: "skill",
          skill: "Hunter",
          fatigue: 20,
          reward: "deer",
          outcome: "They were a deer's. Your hunter brought it home.",
          sounds: ["carefulWalking", ["gunshot", 1500]],
        },
        {
          label: "Follow them together",
          kind: "cost",
          cost: {},
          hurtOne: 10,
          reward: "tracks",
          outcome:
            "The tracks led to a lurker, and a few berry bushes behind it.",
          sounds: ["carefulWalking", ["zombieAttack", 1200], ["swing", 1500]],
        },
        {
          label: "Shore up the gate",
          kind: "cost",
          cost: { materials: 1 },
          morale: 5,
          outcome: "You braced the gate. Everyone breathed easier.",
          sounds: ["buildingHammering"],
        },
      ],
    },

    // ----- New morning events (November 2026) -----
    {
      title: "Good dog",
      art: ["event_good_dog", "event_dog", "suburb"],
      needsFlag: "dog", // only after "Coax it inside" in "A dog at the fence"
      once: true,
      text: "The dog you took in has been scratching at the back fence since sunrise, tail going, looking back at you every few seconds.",
      sounds: ["dogBark", ["shovel", 900]],
      choices: [
        {
          label: "Dig where it's digging",
          kind: "cost",
          cost: {},
          gain: { food: [1, 2], medicine: 1 },
          outcome:
            "Under the fence was a buried cooler: tinned meat and a sealed bottle of pills. Good dog.",
          sounds: ["shovel", ["openJar", 1200]],
        },
        {
          label: "Give it a name",
          kind: "cost",
          cost: {},
          morale: 10,
          outcome:
            "After a long argument, it got a name, and an extra blanket.",
          sounds: ["dogBark"],
        },
      ],
    },
    {
      title: "Frost",
      art: "event_frost",
      text: "Everyone wakes up to frost on the inside of the windows. Breath hangs in the air. Nobody wants to get up.",
      sounds: ["wind", ["freezing", 900]],
      choices: [
        {
          label: "Make something hot",
          kind: "skill",
          skill: "Cook",
          cost: { food: 1 },
          morale: 10,
          outcome:
            "Your cook made a pot of thin soup. It wasn't much, but everyone held the bowl a long time.",
          sounds: ["stove", ["pourWater", 800]],
        },
        {
          label: "Burn some scrap",
          kind: "cost",
          cost: { materials: 2 },
          morale: 5,
          outcome: "You lit a fire in a barrel and everyone crowded round it.",
          sounds: ["match", ["fireCrackle", 400]],
        },
        {
          label: "Wrap up and get on with it",
          kind: "cost",
          cost: {},
          fatigueAll: 10,
          outcome:
            "You pulled on every layer you had and got to work. The cold stayed in your bones all day.",
          sounds: ["snowSteps"],
        },
      ],
    },
    {
      title: "Geese in the lot",
      art: ["event_birds", "farm"],
      text: "A flock of geese has landed in the empty lot across the road, picking through the weeds. The dead haven't noticed them yet.",
      sounds: ["birds", ["carefulWalking", 900]],
      choices: [
        {
          label: "Set snares",
          kind: "skill",
          skill: "Hunter",
          fatigue: 10,
          gain: { food: [2, 3] },
          outcome:
            "Your hunter had snares down before the flock took off. Two of them didn't.",
          sounds: ["carefulWalking", ["birds", 900]],
        },
        {
          label: "Take a shot",
          kind: "skill",
          skill: "Sharpshooter",
          cost: { ammo: 1 },
          gain: { food: [3, 4] },
          outcome: "One shot, one goose. The rest of the flock took off.",
          sounds: ["gunshot", ["birds", 300]],
        },
        {
          label: "Just watch them",
          kind: "cost",
          cost: {},
          morale: 5,
          outcome:
            "You watched them for a while. It was nice to see something alive.",
          sounds: ["birds"],
        },
      ],
    },
    {
      title: "A body in the street",
      art: ["event_body", "suburb"],
      text: "A man is lying face down in the street outside. Not one of the dead: he just never got back up. His backpack is still on his shoulders.",
      sounds: ["carefulWalking", ["zombieGroan", 1500]],
      choices: [
        {
          label: "Let the expert check the pack",
          kind: "skill",
          skill: "Scavenger",
          fatigue: 10,
          gain: { food: [1, 2], ammo: [1, 2] },
          outcome:
            "Your scavenger emptied the pack without a sound: tins and a box of bullets.",
          sounds: ["carefulWalking", ["searchDesk", 700]],
        },
        {
          label: "Bury him",
          tone: "kind",
          kind: "cost",
          cost: {},
          morale: 10,
          outcome:
            "You buried him out back with his pack. Someone said a few words.",
          sounds: ["shovel", ["shovel", 1200]],
        },
        {
          label: "Grab the pack and go",
          kind: "cost",
          cost: {},
          gain: { food: 1 },
          hurtOne: 10,
          outcome:
            "You got the pack, but a lurker came out of the doorway behind it.",
          sounds: ["footsteps", ["zombieAttack", 700]],
        },
      ],
    },
    {
      title: "Something in the water",
      blockedBy: "filter", // a Charcoal Filter keeps the water clean
      art: ["event_water", "watercollector"],
      needsBuilt: "water",
      text: "A dead crow is floating in the rain catcher, and the whole tank smells wrong.",
      sounds: ["pourWater", ["rustyMetal", 700]],
      choices: [
        {
          label: "Rig a filter",
          kind: "skill",
          skill: "Mechanic",
          fatigue: 10,
          cost: { materials: 1 },
          outcome:
            "Your mechanic built a sand-and-charcoal filter. The water came out clear.",
          sounds: ["rustyMetal", ["pourWater", 800]],
        },
        {
          label: "Boil every drop",
          kind: "cost",
          cost: { materials: 2 },
          outcome:
            "You burned scrap all morning to boil it. Safe, but it tastes of smoke.",
          sounds: ["match", ["stove", 500]],
        },
        {
          label: "Dump it",
          kind: "cost",
          cost: {},
          lose: { water: 3 },
          outcome: "You tipped the tank out and scrubbed it clean.",
          sounds: ["pourWater", ["pourWater", 500]],
        },
      ],
    },
    {
      title: "A shuttered pharmacy",
      art: ["event_pharmacy", "hospital"],
      text: "Two streets over, the morning light catches a pharmacy whose steel shutter is still padlocked. Nobody has been inside.",
      sounds: ["carefulWalking", ["rustyMetal", 900]],
      choices: [
        {
          label: "Lever the shutter up",
          kind: "skill",
          skill: "Builder",
          fatigue: 20,
          gain: { medicine: [2, 3] },
          outcome:
            "Your builder levered the shutter up far enough to crawl under. The back shelves were still full.",
          sounds: ["rustyMetal", ["rustyHinges", 600], ["pillCap", 1400]],
        },
        { label: "Pick the padlock", kind: "minigame", game: "Lockpick" },
        {
          label: "Not worth the risk",
          kind: "cost",
          cost: {},
          outcome: "You marked it on the map and went home.",
          sounds: ["footsteps"],
        },
      ],
    },
    {
      title: "A deserter",
      art: ["event_deserter", "military_checkpoint"],
      needsFreeBed: true,
      minDay: 6,
      once: true,
      from: "after deserting the army",
      text: "A young soldier is sitting on the curb outside, rifle across their knees, helmet in the gutter. They say the convoy is real. They also say they're not going back to it.",
      sounds: ["footsteps", ["cock", 900]],
      choices: [
        {
          label: "Let them in",
          tone: "kind",
          kind: "cost",
          cost: { food: 1 },
          recruit: true,
          morale: 5,
          outcome: "You gave them breakfast and a bed.",
          sounds: ["doorOpen", ["footsteps", 500], ["doorClose", 1400]],
        },
        {
          label: "Ask about the convoy",
          kind: "skill",
          skill: "Negotiator",
          morale: 10,
          gain: { ammo: [2, 3] },
          outcome:
            "Your negotiator got the whole story: the route, the timing and a spare magazine. Then the soldier walked on.",
          sounds: ["reload"],
        },
        {
          label: "Send them on",
          tone: "harsh",
          kind: "cost",
          cost: {},
          outcome:
            "They nodded like they expected it and walked off toward the river.",
          sounds: ["footsteps"],
        },
      ],
    },
    {
      title: "A quiet morning",
      art: ["event_quiet", "bedroom"],
      text: "No groans. No gunshots. Just birds and a thin grey sun. For once, nobody is in a hurry to do anything.",
      sounds: ["birds", ["match", 1500]],
      choices: [
        {
          label: "Let everyone sleep in",
          kind: "cost",
          cost: {},
          fatigueAll: -20,
          outcome:
            "Everyone slept until the sun was high. It felt like a holiday.",
          sounds: ["lightSwitch"],
        },
        {
          label: "Hold a proper meeting",
          kind: "cost",
          cost: {},
          morale: 5,
          outcome:
            "You sat everyone down and talked through the next few days. Having a plan helped.",
          sounds: ["turnPage"],
        },
      ],
    },
    {
      title: "Mushrooms by the drain",
      art: ["event_mushrooms", "farm"],
      text: "A cluster of pale mushrooms has sprung up by the drainpipe after the rain. Some look like the ones from the shops. Some don't.",
      sounds: ["footsteps", ["openJar", 900]],
      choices: [
        {
          label: "Let the cook pick",
          kind: "skill",
          skill: "Cook",
          gain: { food: [2, 3] },
          outcome:
            "Your cook knew which ones were safe. Mushroom soup for lunch.",
          sounds: ["stove", ["openJar", 700]],
        },
        {
          label: "Pick them all",
          kind: "cost",
          cost: {},
          gain: { food: [2, 3] },
          hurtOne: 15,
          outcome: "Lunch was good. One of the mushrooms was not.",
          sounds: ["stove"],
        },
        {
          label: "Leave them",
          kind: "cost",
          cost: {},
          outcome: "You left them by the drain.",
          sounds: ["footsteps"],
        },
      ],
    },
    {
      title: "A gift on the doorstep",
      art: ["event_cat", "event_house"],
      needsFlag: "cat", // only once the cat lives here ("Something at the window")
      once: true,
      text: "The cat is sitting by the door with a dead rat at its feet, looking very pleased with itself.",
      sounds: ["catMeow"],
      choices: [
        {
          label: "Scratch its ears",
          kind: "cost",
          cost: {},
          morale: 10,
          outcome:
            "It purred loud enough to hear across the room. For a minute, nobody thought about the walls.",
          sounds: ["catMeow"],
        },
        {
          label: "Follow it downstairs",
          kind: "cost",
          cost: {},
          reward: "rats",
          outcome:
            "It led you to a nest of rats behind the boiler. Not a feast, but it's meat.",
          sounds: ["carefulWalking", ["rats", 700]],
        },
        {
          label: "Toss the rat over the wall",
          kind: "cost",
          cost: {},
          outcome: "The cat looked deeply offended.",
          sounds: ["footsteps"],
        },
      ],
    },

    // ----- Mini-game events (November 2026): Sneak, Hotwire and Fish -----
    {
      title: "The corner shop",
      tags: ["loot"],
      art: ["event_corner_shop", "supermarket"],
      text: "Across the street, the corner shop's door is hanging open and the shelves inside aren't empty. Three of the dead stand in the road between you and it, turning slowly, like they're listening.",
      sounds: ["birds", ["zombieGroan", 1200]],
      choices: [
        {
          label: "Let the expert slip across",
          kind: "skill",
          skill: "Scavenger",
          fatigue: 20,
          gain: { food: [2, 3], water: [1, 2] },
          outcome:
            "Your scavenger crossed between the turns, filled a bag and came back the same way.",
          sounds: ["carefulWalking", ["canJiggle", 1200], ["doorClose", 2200]],
        },
        {
          label: "Sneak across the street",
          kind: "minigame",
          game: "Sneak",
          win: { gain: { food: [2, 3], water: [1, 2] } },
        },
        {
          label: "Not today",
          kind: "cost",
          cost: {},
          outcome:
            "You watched the shop from the window all morning. Nobody went in.",
          sounds: ["footsteps"],
        },
      ],
    },
    {
      title: "A van with no keys",
      tags: ["loot"],
      art: ["event_van", "event_cart"],
      text: "A delivery van has rolled to a stop against the lamp post outside, back doors chained shut, keys gone. If it would start, you could back it up to the gate and cut the chain in safety.",
      sounds: ["rustyMetal", ["carefulWalking", 900]],
      choices: [
        {
          label: "Have the mechanic start it",
          kind: "skill",
          skill: "Mechanic",
          fatigue: 20,
          gain: { food: [1, 2], water: [1, 2], materials: [1, 2] },
          outcome:
            "Your mechanic had the panel off and the engine turning in a minute. The van was half full.",
          sounds: ["searchToolbox", ["generator", 900], ["cardboardBox", 2200]],
        },
        {
          label: "Hotwire it",
          kind: "minigame",
          game: "Hotwire",
          win: { gain: { food: [1, 2], water: [1, 2], materials: [1, 2] } },
        },
        {
          label: "Cut the chain in the street",
          kind: "cost",
          cost: {},
          hurtOne: 10,
          gain: { food: 1, materials: 1 },
          outcome:
            "The chain took forever. You grabbed what you could before the dead closed in.",
          sounds: ["rustyMetal", ["zombieAttack", 1500]],
        },
      ],
    },
    {
      title: "Fish in the river",
      art: ["event_river", "event_water"],
      text: "The river under the bridge is running clear this morning, and something keeps breaking the surface. Someone found an old rod in the shed.",
      sounds: ["birds", ["pourWater", 900]],
      choices: [
        {
          label: "Send the hunter with a net",
          kind: "skill",
          skill: "Hunter",
          fatigue: 15,
          gain: { food: [2, 3] },
          outcome:
            "Your hunter came back wet to the knees with a net full of fish.",
          sounds: ["carefulWalking", ["pourWater", 900]],
        },
        { label: "Try the rod", kind: "minigame", game: "Fish" },
        {
          label: "Leave the river alone",
          kind: "cost",
          cost: {},
          morale: 3,
          outcome:
            "You sat on the bridge for a while and watched the water go by.",
          sounds: ["birds"],
        },
      ],
    },

    // ----- Mini-game balance (Nov 2026): mornings only had one mini-game -----
    {
      title: "Keys on the seat",
      art: ["lockpick", "event_cart"],
      text: "A hatchback sits outside with its doors locked and the keys on the driver's seat. The back is packed with somebody's whole life.",
      sounds: ["carefulWalking", ["rustyMetal", 900]],
      choices: [
        {
          label: "Work the lock",
          kind: "minigame",
          game: "Lockpick",
        },
        {
          label: "Pop it the proper way",
          kind: "skill",
          skill: "Mechanic",
          fatigue: 10,
          gain: { food: [1, 2], water: [1, 2] },
          outcome:
            "Your mechanic slid a wire down the window and had the door open in a minute.",
          sounds: ["rustyMetal", ["lockClick", 700], ["cardboardBox", 1300]],
        },
        {
          label: "Smash the window",
          kind: "cost",
          cost: {},
          gain: { food: 1, water: 1 },
          hurtOne: 10,
          outcome:
            "The glass went everywhere and so did the noise. You grabbed a box and ran, but not fast enough.",
          sounds: ["glassBreak", ["zombieAttack", 800]],
        },
      ],
    },
    {
      title: "Water in the basement",
      art: ["event_water", "search"],
      text: "Last night's rain flooded the basement next door. Boxes float in the black water, and something else moves under it.",
      sounds: ["pourWater", ["zombieGroan", 1300]],
      choices: [
        {
          label: "Feel along the shelves",
          kind: "minigame",
          game: "Search",
        },
        {
          label: "Wade in like you've done this before",
          kind: "skill",
          skill: "Survivalist",
          fatigue: 15,
          gain: { water: [2, 3], materials: 1 },
          outcome:
            "Your survivalist came up with sealed jugs of water and a coil of good rope.",
          sounds: ["pourWater", ["carefulWalking", 800]],
        },
        {
          label: "Pump it out for the water",
          kind: "cost",
          cost: { materials: 1 },
          gain: { water: 2 },
          outcome:
            "You rigged a hose and a filter sock. It was slow, but it was water.",
          sounds: ["rustyMetal", ["pourWater", 900]],
        },
      ],
    },
    {
      // Pays off for ammo kept back (balance.js [B10b]): a shot means meat,
      // and a little noise.
      title: "A deer in the street",
      art: ["event_deer", "event_yard", "farm"],
      text: "A deer is picking its way down the middle of the street, thin and unafraid. It's the most food anyone has seen in weeks.",
      sounds: ["birds", ["footsteps", 800]],
      choices: [
        {
          label: "Let the hunter stalk it",
          kind: "skill",
          skill: "Hunter",
          fatigue: 10,
          gain: { food: [4, 6] },
          outcome: "Your hunter got close without a sound. Nobody heard a thing, and there's meat for days.",
          sounds: ["carefulWalking", ["swing", 1200]],
        },
        {
          label: "Take the shot",
          kind: "cost",
          cost: { ammo: 2 },
          gain: { food: [4, 6] },
          horde: 2,
          outcome: "The second shot brought it down. The echo rolled down every street in town.",
          sounds: ["cock", ["gunshot", 700], ["gunshot", 1300]],
        },
        {
          label: "Watch it go",
          kind: "cost",
          cost: {},
          outcome: "It wandered off toward the park. Somebody said it was nice to see something alive.",
          sounds: ["birds"],
        },
      ],
    },
  ];
  // #endregion [S4] Morning events

  // #region [S4c] The grave
  /*
---------- The grave ----------
When someone dies, the next morning (unless a checkpoint takes it) is this
event. `burial: true` buries them: the most rested survivor at the shelter
digs (a day's work in fatigue) and everyone gains balance.js
morale.grief.burial. Any other choice leaves the grave undug for good.
*/
  var grave = {
    title: "A grave to dig",
    time: "morning",
    grave: true,
    art: ["event_grave", "event_body"],
    text: "The ground behind the shelter is hard, and nobody has slept much. {dead} should be buried before the day starts, if anyone can face it.",
    sounds: ["wind"],
    choices: [
      {
        label: "Bury {dead} properly",
        tone: "kind",
        kind: "cost",
        cost: {},
        burial: true,
        outcome:
          "You dug the grave together and marked it with a board from the wall. Someone said a few words.",
        sounds: ["shovel", ["shovel", 1400]],
      },
      {
        label: "There's no time for graves",
        tone: "harsh",
        kind: "cost",
        cost: {},
        morale: -5,
        outcome:
          "You covered them with a tarp and got on with the day. Nobody looked out the back window.",
        sounds: ["doorClose"],
      },
    ],
  };
  // #endregion [S4c] The grave

  // #region [S4d] The Infected card
  /*
---------- The Infected card ----------
The morning after someone's infected bite shows itself (balance.js [B4b]
medical.infection), unless a checkpoint or a grave takes the morning. The
choices: `dose` (one dose of medicine now, on top of its cost), `quarantine`
(they rest in the Sick Bay until well and can't hurt anyone if they turn),
`mercy` (they die now, before they can turn) and `castOut` (they leave with 1
food, and may come back angry that night). Leaving it is fine too: someone on
Heal can still give them medicine.
*/
  var infected = {
    title: "The bite",
    time: "morning",
    infected: true,
    art: ["event_fever", "infirmary"],
    text: "{patient} is burning up, and the skin around the bite has gone grey. Everyone knows what it means if nothing is done.",
    sounds: ["cough", ["footsteps", 700]],
    choices: [
      {
        label: "Give {patient} medicine now",
        kind: "cost",
        cost: { medicine: 1 },
        dose: true,
        outcome: "You held the cup while {patient} swallowed the pills. The fever eased a little.",
        sounds: ["pillCap", ["pourWater", 600]],
      },
      {
        label: "Keep {patient} in the Sick Bay",
        kind: "cost",
        cost: {},
        needsUpgrade: "sickBay",
        quarantine: true,
        outcome: "You moved {patient} into the Sick Bay and barred the door from the outside, just in case.",
        sounds: ["rustyDoor", ["lockClick", 900]],
      },
      {
        label: "Watch and wait",
        kind: "cost",
        cost: {},
        outcome: "You let {patient} sleep and kept an eye on them. Someone on Heal could still bring medicine.",
        sounds: ["cough"],
      },
      {
        label: "End it before {patient} turns",
        kind: "cost",
        cost: {},
        tone: "harsh",
        mercy: true,
        outcome: "Nobody wanted to be the one. In the end it was quick, and nobody spoke for a long time after.",
        sounds: [["gunshot", 600]],
      },
      {
        label: "Make {patient} leave",
        kind: "cost",
        cost: {},
        tone: "harsh",
        castOut: true,
        outcome: "You gave {patient} a little food and shut the gate behind them. They didn't look back.",
        sounds: ["doorOpen", ["footsteps", 500], ["doorClose", 1500]],
      },
    ],
  };
  // #endregion [S4d] The Infected card

  // #region [S4b] City events
  /*
---------- City events ----------
Things happening around the city that last a few days. Each dawn there's a
chance one starts (CITY in game.js sets how often and how many at once).
They show on the Map tab and in the Dawn report.

Each city event has:
  id        a short unique name
  title     shown on the map and in the report
  text      one or two sentences: what happened
  ended     the line logged when it's over
  where     "city" (everywhere), a district id (downtown, market = Riverside,
            outskirts = Westside, southside) or a location id
  days      [min, max] days it lasts
  minDay    only on this day or later

and what it does there (all optional):
  closed    true: nobody can scavenge there
  danger    added to the danger of every place there (scavenging risk only)
  yield     hauls there are multiplied by this (0.5 = half)
  extra     supplies added to every trip there, e.g. { ammo: 2 }
  people    added to the chance of meeting someone there
  drought   true: rain-fed water upgrades make half as much
  boost     night events with these tags are this many times as likely
            after a trip there, e.g. { horde: 3 }
*/
  var cityEvents = [
    {
      id: "marketFire",
      title: "Smoke over Riverside",
      text: "A fire is burning through the shops on Riverside. Nobody is getting in there until it burns out.",
      ended: "The fire on Riverside has burned out.",
      where: "market",
      days: [2, 3],
      closed: true,
    },
    {
      id: "downtownHorde",
      title: "The dead fill Downtown",
      text: "A horde has drifted into Downtown and isn't moving on. Every trip there is more dangerous, and the dead may follow you home.",
      ended: "The horde has finally moved out of Downtown.",
      where: "downtown",
      days: [3, 4],
      danger: 1,
      boost: { horde: 3 },
    },
    {
      id: "airdrop",
      title: "Crates from the sky",
      text: "A plane flew low over the school and dropped supply crates across the playing field.",
      ended: "The last of the crates at the school have been picked over.",
      where: "school",
      days: [2, 3],
      extra: { ammo: 1, medicine: 1 },
    },
    {
      id: "drySpell",
      title: "A dry spell",
      text: "No rain for days. Rain barrels and rooftop catchment make half as much water until it breaks.",
      ended: "Rain at last. The dry spell is over.",
      where: "city",
      days: [3, 5],
      minDay: 4,
      drought: true,
    },
    {
      id: "riverFlood",
      title: "The river floods",
      text: "The river burst its banks overnight. The waterworks is under water.",
      ended: "The floodwater at the waterworks has gone down.",
      where: "waterworks",
      days: [2, 3],
      closed: true,
    },
    {
      id: "looters",
      title: "Looters at the supermarket",
      text: "Another group has moved into the supermarket. They're stripping the shelves and shooting at strangers.",
      ended: "The looters have left the supermarket. Not much is left.",
      where: "supermarket",
      days: [3, 4],
      danger: 1,
      yield: 0.5,
      boost: { raiders: 3 },
    },
    {
      id: "reliefTruck",
      title: "An overturned relief truck",
      text: "A relief truck has tipped over outside the hospital, its back doors hanging open.",
      ended: "The relief truck outside the hospital has been emptied.",
      where: "hospital",
      days: [2, 3],
      extra: { medicine: 2, food: 1 },
    },
    {
      id: "quietSouth",
      title: "Southside goes quiet",
      text: "Whatever was in Southside has wandered off. It's the safest it's been in weeks, and other survivors are coming out.",
      ended: "The dead are back in Southside.",
      where: "southside",
      days: [2, 3],
      danger: -1,
      people: 0.15,
      boost: { survivor: 2 },
    },
    {
      id: "churchBells",
      title: "Bells at the church",
      text: "Someone is ringing the church bells every evening. Survivors are gathering there, and so are the dead.",
      ended: "The church bells have stopped.",
      where: "church",
      days: [2, 3],
      danger: 1,
      people: 0.3,
      boost: { survivor: 3 },
    },
    {
      id: "policeSiege",
      title: "Gunfire at the police station",
      text: "Someone has barricaded themselves inside the police station and shoots at anything that moves.",
      ended: "The shooting at the police station has stopped.",
      where: "police",
      days: [2, 3],
      closed: true,
    },
    {
      id: "gasLeak",
      title: "A gas leak in Westside",
      text: "The whole gas station reeks of fuel. One spark and it goes up.",
      ended: "The fumes at the gas station have cleared.",
      where: "gas",
      days: [2, 3],
      closed: true,
    },
    {
      id: "rivalCrew",
      title: "Another crew in Southside",
      text: "A well-armed crew is working through Southside. There's less to find, and they've noticed you.",
      ended: "The other crew has moved on from Southside.",
      where: "southside",
      days: [3, 4],
      minDay: 5,
      yield: 0.6,
      boost: { raiders: 3 },
    },
    {
      id: "migration",
      title: "The horde migrates",
      text: "Thousands of the dead are moving across the city from east to west. Every trip is more dangerous while they pass.",
      ended: "The great horde has passed through.",
      where: "city",
      days: [2, 2],
      minDay: 8,
      danger: 1,
      boost: { horde: 2 },
    },
    {
      id: "hardwareTrucks",
      title: "Delivery trucks on Riverside",
      text: "Two delivery trucks sit abandoned outside the hardware store, still loaded.",
      ended: "The trucks on Riverside have been stripped.",
      where: "hardware",
      days: [2, 3],
      extra: { materials: 2 },
    },
  ];
  // #endregion [S4b] City events

  // #region [S5] Checkpoints
  /*
---------- Checkpoints ----------
Story events that always happen on set days, as that day's morning event
(they replace the random morning event). `days` gives the day for each run
length: { 15: day, 30: day, 45: day }. Use "last" for the final day.

Checkpoints use the same fields as the events above ([S2]), including
flag, needsFlag and needsNote on choices.

The convoy signal: every checkpoint choice that sets the "signal" flag is
also offered on the Base tab (the "Signal for the convoy" card), from the
first checkpoint's day until the last day, so missing the checkpoint (or
not having the materials that morning) doesn't lose the run its ending.
*/
  var checkpoints = [
    {
      // Act 1: a reason to hold out.
      title: "The radio wakes",
      days: { 15: 3, 30: 5, 45: 7 },
      art: ["event_broadcast", "event_radio", "event_generic"],
      text: "Static hisses from the old radio on the shelf, then a voice: 'This is Evacuation Command. A convoy will reach your district in {daysLeft} days. Survivors must signal from a rooftop on the final night. Signal, or we will not stop.' The message loops twice, then fades.",
      sounds: ["radioStatic", "lightSwitch", ["helloWoman", 900]],
      choices: [
        {
          label: "Get the radio working properly",
          kind: "skill",
          skill: "Mechanic",
          fatigue: 15,
          flag: "radio",
          morale: 5,
          outcome:
            "Your mechanic rewired the radio. You'll hear it if the plan changes.",
          sounds: ["rustyMetal", ["radioStatic", 900]],
        },
        {
          label: "Mark the day on the wall",
          kind: "cost",
          cost: {},
          morale: 10,
          outcome:
            "You carved a circle around the day the convoy comes. For the first time, there is something to count towards.",
          sounds: ["woodCutting"],
        },
        {
          label: "Strip it for parts",
          kind: "cost",
          cost: {},
          reward: "scrap",
          outcome:
            "You pulled the radio apart. Hope doesn't keep the walls up.",
          sounds: ["rustyMetal", ["cardboardBox", 600]],
        },
      ],
    },
    {
      // Act 2: who kept the first tally.
      title: "The last page",
      days: { 15: 7, 30: 14, 45: 20 },
      art: ["event_last_page", "event_notebook", "event_house"],
      text: "Behind a loose panel under the old tally marks, you find a rusted tin. Inside is a notebook kept by the group who lived here before you. They heard the same broadcast. The last entry reads: 'Day 41. Going to the checkpoint to meet the convoy. Leaving the keycard for whoever comes next.'",
      sounds: ["rustyHinges", ["searchBooks", 700]],
      choices: [
        {
          label: "Take the keycard",
          kind: "cost",
          cost: {},
          unlock: "military",
          outcome: "You took their keycard. It still has a little blood on it.",
          sounds: ["openJar"],
        },
        {
          label: "Read every page aloud",
          tone: "kind",
          kind: "cost",
          cost: {},
          morale: 10,
          outcome:
            "You read their story together and added their names beside the tally.",
          sounds: ["turnPage"],
        },
      ],
    },
    {
      // Act 3: how will the convoy find you?
      title: "A light on the roof",
      days: { 15: 11, 30: 22, 45: 33 },
      art: ["event_roof", "watchtower"],
      text: "The convoy is {daysLeft} days out. To be seen, you'll need a signal on the roof for the final night. But anything bright enough for the convoy will be bright enough for the dead. If you can't manage it today, there's still time before the last night.",
      sounds: ["wind", "footsteps", ["zombieGroan", 1200]],
      choices: [
        {
          label: "Build a signal fire",
          kind: "cost",
          cost: { materials: 6 },
          flag: "signal",
          outcome:
            "You stacked a pyre on the roof, ready to light on the last night.",
          sounds: ["buildingHammering", ["woodSplitting", 700]],
        },
        {
          label: "Answer on the radio",
          kind: "cost",
          cost: {},
          needsFlag: "radio",
          needsNote: "a working radio",
          flag: "signal",
          outcome:
            "You got a reply through. Evacuation Command has your location.",
          sounds: ["radioStatic", "lightSwitch", ["helloWoman", 700]],
        },
        {
          label: "Fire the flare on the last night",
          kind: "cost",
          cost: {},
          needsFlag: "flare", // set by "Save it for the last night" in "A flare gun"
          needsNote: "a flare gun",
          flag: "signal",
          outcome:
            "You took the flare gun down from the shelf. On the last night, you'll fire it straight up.",
          sounds: ["cock"],
        },
        {
          label: "Stay dark",
          kind: "cost",
          cost: {},
          morale: -5,
          outcome:
            "You decided not to risk a light, for now. If you change your mind, the roof is still there (Base tab) until the last night.",
          sounds: ["doorClose"],
        },
      ],
    },
    {
      // Finale: the last morning.
      title: "The last morning",
      days: { 15: "last", 30: "last", 45: "last" },
      art: ["event_last_morning", "defense"],
      text: "This morning the last line went on the wall: {length} of them. Tonight the convoy comes, and so does the biggest horde you've seen. Everyone knows it. Nobody says it.",
      sounds: ["zombieGroan", ["hordeClose", 1500]],
      choices: [
        {
          label: "Share a proper meal",
          kind: "cost",
          cost: { food: 2 },
          morale: 15,
          outcome: "You ate together like it was any other night.",
          sounds: ["stove", ["openJar", 800]],
        },
        {
          label: "Carve your names into the wall",
          kind: "cost",
          cost: {},
          morale: 10,
          outcome:
            "Under both tallies, everyone carved their name. Whatever happens tonight, someone will know you were here.",
          sounds: ["woodCutting"],
        },
      ],
    },
  ];
  // #endregion [S5] Checkpoints

  // #region [S5b] Help on set days
  /*
---------- Help on set days ----------
Help that always comes, however the run is going: a newcomer early on, a
lucky find past halfway, and another pair of hands (or a crate for the walls)
before the horde's last climb. They work like the checkpoints: `days` gives
the morning for each run length, and they never share a day with one. If a
checkpoint ever lands on the same day, the checkpoint wins and the help is
skipped. Every choice helps; the player picks how.

A newcomer here brings a bedroll (`bedroll: true`), so they can join even
when every bed is taken.
*/
  var help = [
    {
      title: "Someone in the stairwell",
      days: { 15: 5, 30: 9, 45: 13 },
      art: ["event_stranger", "event_gate"],
      text: "At first light you find someone asleep in the stairwell, a bedroll under their head and a kitchen knife in their hand. They wake with their hands up. They've watched the shelter for days, they say, and you look like people who last.",
      from: "from the stairwell",
      sounds: ["footsteps", ["knockSoft", 900]],
      choices: [
        {
          label: "Make room for them",
          kind: "cost",
          cost: {},
          recruit: true,
          bedroll: true,
          morale: 5,
          outcome:
            "They unrolled their bedroll in the corner and asked what needed doing.",
          sounds: ["doorOpen", ["footsteps", 500], ["doorClose", 1400]],
        },
        {
          label: "Trade for what they carry",
          kind: "cost",
          cost: {},
          gain: { food: [2, 3], water: [2, 3] },
          outcome:
            "They didn't want to stay anywhere long. They left most of their pack behind and wished you luck.",
          sounds: ["canJiggle", ["footsteps", 700]],
        },
      ],
    },
    {
      title: "Keys in the ignition",
      days: { 15: 9, 30: 17, 45: 26 },
      art: ["event_cart", "event_crate"],
      text: "A delivery van sits crooked across the road, keys still in the ignition and the back still full. Nobody has touched it. Nobody alive, anyway.",
      sounds: ["carefulWalking", ["rustyHinges", 900]],
      choices: [
        {
          label: "Unload the back",
          kind: "cost",
          cost: {},
          gain: { food: [3, 4], water: [3, 4], medicine: 1 },
          outcome:
            "Tinned food, bottled water and a first-aid kit. It took four trips.",
          sounds: ["cardboardBox", ["canJiggle", 800], ["cardboardBox", 1600]],
        },
        {
          label: "Strip it for the walls",
          kind: "cost",
          cost: {},
          gain: { materials: [6, 8] },
          outcome:
            "Panels, bolts and a whole axle. The walls are going to love this van.",
          sounds: ["rustyMetal", ["woodSplitting", 700], ["rustyMetal", 1400]],
        },
      ],
    },
    {
      title: "A white shirt on a stick",
      days: { 15: 12, 30: 25, 45: 38 },
      art: ["event_deserter", "military_checkpoint"],
      text: "A soldier is waving a white shirt from the end of the street, a crate of ammunition at their feet. Cut off from the convoy, they say, and done carrying that crate alone.",
      from: "from the end of the street",
      sounds: ["footsteps", ["cock", 900]],
      choices: [
        {
          label: "Bring them and the crate in",
          kind: "cost",
          cost: {},
          recruit: true,
          bedroll: true,
          gain: { ammo: [2, 3] },
          outcome:
            "They dropped the crate by the wall, rolled out a bedroll and took the first watch without being asked.",
          sounds: ["doorOpen", ["reload", 700], ["doorClose", 1500]],
        },
        {
          label: "Take the crate for the walls",
          kind: "cost",
          cost: {},
          gain: { ammo: [5, 6], materials: [2, 3] },
          outcome:
            "They left you the crate and the lid off a jeep and kept walking.",
          sounds: ["cardboardBox", ["reload", 800]],
        },
      ],
    },
  ];
  // #endregion [S5b] Help on set days

  // #region [S5c] Rescues
  /*
---------- Rescues ----------
Second chances. When a run is going badly, one of these takes the morning
instead of a random morning event. How often, and what counts as going badly,
is in balance.js [B11] (events.rescue). `trouble` says which one fits:
  few      the group is down to a few survivors
  hurt     the group's health is low
  hungry   food and water are nearly gone
If there's more than one kind of trouble, the first in that order is used.
*/
  var rescues = [
    {
      trouble: "few",
      title: "Someone saw your smoke",
      art: ["event_stranger", "event_gate"],
      text: "Someone with a hunting rifle is waiting outside the gate when you open it. They've been alone since the start, they say. They saw your smoke and figured anyone still cooking was worth meeting.",
      from: "after seeing your smoke",
      sounds: ["knockSoft", ["cock", 900]],
      choices: [
        {
          label: "Let them in",
          kind: "cost",
          cost: {},
          recruit: true,
          bedroll: true,
          morale: 10,
          outcome:
            "They brought their own bedroll and a dry sense of humour. The shelter felt less empty.",
          sounds: ["doorOpen", ["footsteps", 500], ["doorClose", 1400]],
        },
      ],
    },
    {
      trouble: "hurt",
      title: "A medic passing through",
      art: ["infirmary", "event_wound"],
      text: "A man with a red cross taped to his sleeve knocks at dawn. He's walking to the coast and won't stay, but he's seen how you're all moving and he has an hour to spare.",
      sounds: ["knockSoft", ["pillCap", 1200]],
      choices: [
        {
          label: "Let him patch everyone up",
          kind: "cost",
          cost: {},
          healOne: 40,
          fatigueAll: -15,
          outcome:
            "He cleaned every wound, stitched the worst one and made everyone lie down for the morning.",
          sounds: ["healing", ["closeJar", 1200]],
        },
        {
          label: "Ask for his spare supplies",
          kind: "cost",
          cost: {},
          gain: { medicine: [3, 4] },
          outcome:
            "He emptied half his bag onto the table and told you how to use all of it.",
          sounds: ["pillCap", ["openJar", 800]],
        },
      ],
    },
    {
      trouble: "hungry",
      title: "A parcel over the wall",
      art: ["event_crate", "event_cans"],
      text: "Something thumps into the yard before dawn: a bundle wrapped in a tarp, tied with wire. A note on top reads: 'From the crew on the hill. We remember being hungry.'",
      sounds: ["cardboardBox", ["footsteps", 900]],
      choices: [
        {
          label: "Open it",
          kind: "cost",
          cost: {},
          gain: { food: [4, 5], water: [4, 5] },
          morale: 5,
          outcome:
            "Tins, oats and four big jugs of water. Someone out there is still decent.",
          sounds: ["canJiggle", ["pourWater", 800]],
        },
      ],
    },
  ];
  // #endregion [S5c] Rescues

  // #region [S6] Endings
  /*
---------- Endings ----------
Checked from top to bottom when a run ends; the first one whose `when`
returns true is shown on the end screen. Keep the last one as a catch-all.
`art` works like it does on events; without a picture, end_win or end_lose
is shown.

`when` gets the run result `r`:
  r.won          true if anyone made it to the end
  r.daysSurvived days survived
  r.length       run length
  r.alive        survivors alive at the end
  r.lost         survivors lost
  r.flags        flags set by event and checkpoint choices, e.g. r.flags.signal
*/
  var endings = [
    {
      title: "The tally stops",
      art: ["end_tally_stops", "end_lose"],
      when: function (r) {
        return !r.won && r.daysSurvived < r.length / 2;
      },
      paragraphs: [
        "The marks on the wall of {shelter} stop at {day}.",
        "One day, another group will find the shelter and count your marks the way you counted the ones before. Maybe they'll last longer.",
      ],
    },
    {
      title: "So close",
      art: ["end_so_close", "end_lose"],
      when: function (r) {
        return !r.won;
      },
      paragraphs: [
        "The convoy was due on day {length}. You made it to day {day}.",
        "When it finally rolls through the district, nobody is on the roof of {shelter}. The tally on the wall stops a few lines short.",
      ],
    },
    {
      title: "The last mark",
      art: ["end_last_mark", "end_win"],
      when: function (r) {
        return r.won && r.alive === 1;
      },
      paragraphs: [
        "You carve the last line alone.",
        "Everyone else is a name on the wall now, under the tally. Whatever comes for {shelter} next, someone has to remember them, so you stay a while longer and keep counting.",
      ],
    },
    {
      title: "The last broadcast",
      art: ["end_convoy", "end_win"],
      when: function (r) {
        return r.won && r.flags.signal;
      },
      paragraphs: [
        "On the final night the signal burns on the roof of {shelter}. Just before dawn, headlights cut through the dark, and the convoy stops.",
        "{alive} survivors climb aboard. Behind you, the tally on the wall stays at {length}. Someone else can finish counting.",
      ],
    },
    {
      title: "Full count",
      art: ["end_full_count", "end_win"],
      when: function (r) {
        return r.won && r.lost === 0;
      },
      paragraphs: [
        "The convoy's lights pass in the distance and don't stop. Nobody signalled.",
        "But everyone who walked into {shelter} on day one is still here. In the morning, someone carves a new first line. Another tally begins.",
      ],
    },
    {
      title: "Another tally",
      art: ["end_another_tally", "end_win"],
      when: function () {
        return true;
      },
      paragraphs: [
        "The convoy's lights pass in the distance and don't stop.",
        "{alive} of you are left. Under the tally, the wall holds the names of everyone you lost. In the morning, someone takes out the knife and starts counting again.",
      ],
    },
  ];
  // #endregion [S6] Endings

  // #region [S7] Helpers
  /*
---------- Helpers ----------
Used by game.js and end.js. Nothing to edit here for the story itself.
*/
  // Every event in one list for game.js, each marked with when it happens.
  var events = nightEvents
    .map(function (ev) {
      return Object.assign({ time: "night" }, ev);
    })
    .concat(
      morningEvents.map(function (ev) {
        return Object.assign({ time: "morning" }, ev);
      }),
    );

  // The day a checkpoint happens on in a run of this length.
  // "last" is the final day; lengths not in `days` fall back to the same
  // share of the run as the 30-day value.
  function checkpointDay(cp, length) {
    var d = cp.days[length];
    if (d === undefined) d = Math.round((cp.days[30] / 30) * length);
    return d === "last" ? length : d;
  }

  // The checkpoint for this day of the run, or null. Checkpoints are
  // morning events, so game.js treats them the same way.
  function checkpointFor(day, length) {
    for (var i = 0; i < checkpoints.length; i++) {
      if (checkpointDay(checkpoints[i], length) === day) {
        return Object.assign(
          { time: "morning", checkpoint: true },
          checkpoints[i],
        );
      }
    }
    return null;
  }

  // The help event set for this day of the run, or null (see [S5b]). Like
  // the checkpoints, they are morning events; a checkpoint on the same day wins.
  function helpFor(day, length) {
    if (checkpointFor(day, length)) return null;
    for (var i = 0; i < help.length; i++) {
      if (checkpointDay(help[i], length) === day) {
        return Object.assign({ time: "morning", help: true }, help[i]);
      }
    }
    return null;
  }

  // The rescue for a kind of trouble ("few", "hurt" or "hungry"), or null (see [S5c]).
  function rescueFor(trouble) {
    for (var i = 0; i < rescues.length; i++) {
      if (rescues[i].trouble === trouble) {
        return Object.assign(
          { time: "morning", help: true, rescue: true },
          rescues[i],
        );
      }
    }
    return null;
  }

  // The first ending whose `when` fits the result.
  function pickEnding(r) {
    var run = Object.assign({ flags: {} }, r);
    for (var i = 0; i < endings.length; i++) {
      if (endings[i].when(run)) return endings[i];
    }
    return null;
  }

  // Swaps {placeholders} in text for values, e.g. fill("Day {day}", { day: 3 }).
  // Unknown placeholders are left as they are so typos are easy to spot.
  function fill(text, values) {
    return String(text).replace(/\{(\w+)\}/g, function (match, key) {
      return values && values[key] !== undefined ? values[key] : match;
    });
  }

  window.AT.STORY = {
    intro: intro,
    events: events,
    cityEvents: cityEvents,
    grave: grave,
    infected: infected,
    checkpoints: checkpoints,
    help: help,
    rescues: rescues,
    endings: endings,
    checkpointDay: checkpointDay,
    checkpointFor: checkpointFor,
    helpFor: helpFor,
    rescueFor: rescueFor,
    pickEnding: pickEnding,
    fill: fill,
  };
  // #endregion [S7] Helpers
})();
