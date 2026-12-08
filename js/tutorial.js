/*
=========================================================
FILE: tutorial.js
PROJECT: Another Tally - A zombie survival game
AUTHOR: Cygnus J. Wiebe
DATE: December 14th, 2026
COURSE: INFS 634 - McGill University
=========================================================
DESCRIPTION:
  The tutorial for game.html. It can be turned on and off with the ? button
  in the top bar, or with "Tutorial tips" on the Options page (the
  `tutorial` setting in AT.DEFAULTS, common.js).

  There are three parts:
    Guided run   day 1 of the first run is a hands-on walkthrough. Some
                 steps only explain; others wait for the player to do
                 something (open a tab, pick a task, send a scavenger,
                 start a build, end the day) and move on when they have.
                 Every step can be skipped.
    Page tips    a small card beside the part of the screen it explains,
                 with a ring around that part. Also used for the first
                 visit to the Trade and Log tabs, and for a short overview
                 if tips are turned on after day 1.
    Pop-up tips  a strip at the top of a pop-up (the Dusk report, a night
                 event, a mini-game...). The rest of the page can't be
                 clicked while a pop-up is open, so the tip goes inside it.

  Each set of tips (a "chapter") shows once. Which ones have been seen is
  kept in localStorage, so a returning player isn't shown them again.
  "Show all tips again" on the Options page clears that list. Turning tips
  on with the ? button replays the tips for whatever is on screen (on day 1,
  the guided run from the start).

  It needs nothing from game.js: it watches the page (pop-ups opening, the
  phase changing, tabs switching, buttons being clicked) and reacts. The one
  hook is the Report pop-up's data-kind (dusk, dawn or morning), set by
  showReport() in game.js.
=========================================================
TABLE OF CONTENTS
Ctrl+F a tag such as "[S3]" to jump to that section.
Ctrl+K Ctrl+8 folds every region; Ctrl+K Ctrl+9 unfolds them.
=========================================================
[S1] Setup
[S2] Tip Text (edit the wording here)
  [S3a] Guided Run (day 1)
  [S3b] Page Chapters
  [S4] Pop-up Chapters
[S5] On/Off & Seen List
[S6] Page Tips (card and ring)
  [S6a] Moving Between Steps
  [S6b] Waiting for the Player
[S7] Pop-up Tips (strip inside a pop-up)
[S8] Picking What to Show
[S9] The ? Button
[S10] Start-up
=========================================================
*/

(function () {
  "use strict";

  // #region [S1] Setup
  var SETTINGS_KEY = "anotherTally.settings"; // same key as common.js
  var SEEN_KEY = "anotherTally.tutorialSeen";
  var game = document.getElementById("game");
  if (!game || !window.AT) return;

  function $(id) {
    return document.getElementById(id);
  }
  // The first visible match of a list of selectors (so a tip can fall back
  // to a bigger area, or to a tab, if the exact element isn't on screen).
  function find(selectors) {
    if (!selectors) return null;
    var list = [].concat(selectors);
    for (var i = 0; i < list.length; i++) {
      var el = document.querySelector(list[i]);
      if (el && visible(el)) return el;
    }
    return null;
  }
  function visible(el) {
    return !!(el.offsetWidth || el.offsetHeight || el.getClientRects().length);
  }
  function reduceMotion() {
    return document.documentElement.dataset.motion === "reduce";
  }
  // The open tab's id ("tab-base", "tab-survivors"...).
  function selectedTab() {
    var tab = document.querySelector('.tabs [aria-selected="true"]');
    return tab ? tab.id : null;
  }
  function phase() {
    return $("phase-pill").dataset.phase;
  }
  // The day number, read from the top bar ("Day 1 of 30").
  function dayNum() {
    var m = /(\d+)/.exec($("day-label").textContent);
    return m ? Number(m[1]) : 0;
  }
  // #endregion [S1] Setup

  // #region [S2] Tip Text (edit the wording here)
  /*
  ---------- Tip text ----------
  Each chapter: { tab (page tips only: the tab it belongs to), steps: [...] }
  Each step:    { title, text,
                  target   CSS selector or list of them (the first one on
                           screen gets the ring; leave it out for a card in
                           the middle of the screen),
                  wait     (guided run) what the player has to do:
                           { tab: "tab-map" }        open that tab
                           { click: "selector" }     click something matching it
                  inDialog (guided run) a line to show inside a pop-up that
                           opens during this step, by the pop-up's id }
  The text can hold simple HTML (<strong>, <em>).
  Skills and traits are left unexplained on purpose: players find out what
  they do by playing.
  */

  // #region [S3a] Guided Run (day 1)
  var GUIDED = {
    steps: [
      {
        title: "How to Play Another Tally",
        text:
          "Welcome to day 1 of Another Tally. This a short guided tutorial on how to play the game. " +
          "It is strongly recommended that new players read through it all. Hovering over things displays additional info. " +
          "You can skip any step, or turn the tutorial off with the <strong>?</strong> button in the top bar. " +
          "Another tally is played in 4 phases (day, dusk, night, dawn) over each day, for the amount of days you selected.",
      },
      {
        target: "#resources",
        title: "Your supplies",
        text:
          "In this bar you will see your Food, Water, Materials, Medicine and Ammo. " +
          "These are your base's basic resources, you will need to try to balance all of them to increase your chance of surviving. " +
          "Each tile will turn amber when supplies get low, and will turn red at zero. " +
          "Everyday at dusk all your survivors will automatically <strong>eat food</strong> and <strong>drink water</strong>. " +
          "You will need <strong>materials</strong> to expand your base, and fight back the growing horde of Zombies. " +
          "<strong>Medicine</strong> is used to heal your survivors, and to cure any infections or conditions. " +
          "<strong>Ammo</strong> is used to increase your bases defence.",
      },
      {
        target: ".day-info",
        title: "Days and phases",
        text:
          "Survive every day to win the game. Each turn runs <strong>Day → Dusk → Night → Dawn</strong>. " +
          "Day is then you plan out what you are going to do; Dusk reports the results of the decisions you have made; " +
          "Night is when the Zombie horde will attack your base; and Dawn reports the results of the night raid.",
      },
      {
        target: "#tab-survivors",
        wait: { tab: "tab-survivors" },
        title: "Survivors Tab.",
        text: "Open the <strong>Survivors</strong> tab.",
      },
      {
        target: ["#panel-survivors .survivor", "#tab-survivors"],
        title: "Information on Survivor Cards",
        text:
          "In each of the survivor cards, you will see the Health, Fed, Rested, and Morale of each survivor. " +
          "You will want to try and maintain each bar to be as high as possible to make sure your survivors do not die, " +
          "and maintain the highest level of productivity. Each bar will turn amber, then red, as it runs low. " +
          "When Health reaches 0 they will die. When food reaches 0 they will start to take damage. " +
          "When Rest gets to low, they will be to tired to do anything useful. " +
          "When Moral gets to low, they will contemplate leaving your camp every night that it remains still low. " +
          "<strong>Note:</strong> there is no water bar, when you run out of water, they will take immediate damage from <strong>dehydration</strong>.",
      },
      {
        target: ["#panel-survivors .task-picker", "#tab-survivors"],
        wait: { click: "[data-set-task]" },
        title: "Give out a task",
        text:
          "Everyone gets one task a day. Click a task on any card to change it: " +
          "Rest (restores fatigue), Scavenge (to get supplies), Build (to build facilities), Guard (increase base defence against the horde with Ammo), " +
          "Cook (restores the whole groups moral), Heal (fixes conditions with medicine), or Talk (restores individual moral). " +
          "<i> For this tutorial, make one scavenge, and leave the 'Pick a destination' shortcut -blank-.<i>",
      },
      {
        target: ["#panel-survivors .task-desc", "#tab-survivors"],
        title: "What it will do",
        text:
          "The line under the tasks says what that task will do today. " +
          "Every task but Rest is tiring, and a worn-out survivor can't " +
          "scavenge, guard or build, so plan rest days.",
      },
      {
        target: "#tab-map",
        wait: { tab: "tab-map" },
        title: "Scavenging Tab",
        text:
          "Supplies run out fast. Open the <strong>Map</strong> tab to send " +
          "someone out.",
      },
      {
        target: [".map-area", "#tab-map"],
        wait: { click: "[data-loc]" },
        title: "Pick a place",
        text:
          "Click a place on the map to see what is likely to be found, " +
          "see how dangerous the location is, and the chance to meet friendly " +
          "survivors to join your group. The riskier a places is the more resources " +
          "you will likely find, but people get hurt there.",
      },
      {
        target: [".loc-detail .send-list", ".loc-detail", "#tab-map"],
        wait: { click: "[data-send]" },
        title: "Send someone",
        text:
          "Click a survivor to send them here, or click again to call them " +
          "back. They come home at dusk with what they found. " +
          "<strong>Note:</strong> some locations take 2 days to gather supplies from." +
          "<i> If no survivor is clickable, it is probably because you don't have anyone" +
          " scavenging.",
      },
      {
        target: "#tab-base",
        wait: { tab: "tab-base" },
        title: "Your Base",
        text: "Open the <strong>Base</strong> tab. Nothing is built yet.",
      },
      {
        target: [
          '[data-upgrade="barrels"]:not([disabled])',
          '[data-upgrade="campKitchen"]:not([disabled])',
          "#panel-base .up-btn:not([disabled])",
          "#tab-base",
        ],
        wait: { click: "#buildc-go, #build-pick, #build-later" },
        title: "Start a Build",
        text:
          "Press <strong>Build</strong> on an upgrade. Rain Barrels and a " +
          "Camp Kitchen bring in water and food every day. Materials are " +
          "paid up front, and the work only moves on days someone rested " +
          "is assigned the <strong>Build</strong> action.",
        inDialog: {
          "build-dialog":
            "Nobody is on Build yet. <strong>Pick a survivor</strong> takes " +
            "you to the Survivors tab to put someone on Build, or keep " +
            "choosing things to build first.",
          "build-confirm":
            "Check the cost, the days and the room it takes, then press " +
            "<strong>Build it</strong>.",
        },
      },
      {
        // On phones the Today panel is a pull-up sheet (js/mobile.js),
        // so the tip points at the Today button that opens it.
        target: ["html.m-sheet .m-today-btn", ".side"],
        title: "Check the plan",
        text:
          "The Today tab on the right, sums up the takes assigned to each survivor, " +
          "shows how much food and water your group will consume " +
          "at dusk, and tonight's defense against the horde.",
      },
      {
        target: "#end-day",
        wait: { click: "#end-day" },
        title: "End the day",
        text:
          " If you have missed anything important, the 'End Day' will not turn green," +
          " and warnings will show up here in red. <strong>Note:</strong> you can bypass this " +
          "by clicking the gray 'End Day'. When you're happy with the plan, press " +
          "<strong>End day</strong>. Tips keep going through your first dusk, night and dawn.",
      },
    ],
  };
  // #endregion [S3a] Guided Run (day 1)

  // #region [S3b] Page Chapters
  var PAGE = {
    guided: GUIDED,

    // A short overview for anyone who turns tips on after day 1.
    welcome: {
      steps: [
        {
          title: "Tutorial tips are on",
          text:
            "A quick tour of the screen. Turn tips off any time with the " +
            "<strong>?</strong> button in the top bar, or in Options.",
        },
        {
          target: "#resources",
          title: "Your supplies",
          text: GUIDED.steps[1].text,
        },
        {
          target: ".tabs",
          title: "Five tabs",
          text:
            "<strong>Base</strong> to build, <strong>Survivors</strong> to " +
            "give out tasks, <strong>Map</strong> to scavenge, " +
            "<strong>Trade</strong> when a trader visits, and the " +
            "<strong>Log</strong>. A badge means something new is waiting.",
        },
        {
          target: ["html.m-sheet .m-today-btn", ".side"],
          title: "Today",
          text: GUIDED.steps[12].text,
        },
        {
          target: "#end-day",
          title: "End the day",
          text:
            "When the plan is set, end the day. If something won't work, " +
            "you'll get a chance to go back and fix it first.",
        },
      ],
    },

    survivors: {
      tab: "tab-survivors",
      steps: [
        {
          target: ["#panel-survivors .survivor", "#panel-survivors"],
          title: "Your group",
          text: GUIDED.steps[4].text,
        },
        {
          target: ["#panel-survivors .task-picker", "#panel-survivors"],
          title: "Pick a task",
          text:
            "Rest, Scavenge, Build, Guard, Cook, Heal or Talk. The line under the " +
            "buttons says what the task will do today.",
        },
        {
          target: ["#panel-survivors .task-desc", "#panel-survivors"],
          title: "Plan rest days",
          text:
            "Every task but Rest is tiring. A survivor who is too tired can't " +
            "scavenge, guard or build. Each card also shows a skill and a " +
            "trait: what they do is for you to find out.",
        },
      ],
    },

    base: {
      tab: "tab-base",
      steps: [
        {
          target: ["#panel-base h2", "#panel-base"],
          title: "Your base",
          text:
            "Each facility has a few small upgrades that make food or " +
            "water, heal, or hold the walls at night.",
        },
        {
          target: ["#panel-base .facility", "#panel-base"],
          title: "Building",
          text:
            "An upgrade is paid in materials up front, and only moves " +
            "forward on days a rested survivor is on <strong>Build</strong>.",
        },
        {
          target: ["#panel-base", "#tab-base"],
          title: "Choose carefully",
          text:
            "Some upgrades are either/or: starting one rules out the other " +
            "for the whole run. The roof, yard and basement only hold so " +
            "much, so check the room each one takes.",
        },
      ],
    },

    map: {
      tab: "tab-map",
      steps: [
        {
          target: [".map-area", "#panel-map"],
          title: "The city",
          text:
            "Pick a place, then click the survivors who should go. They " +
            "come home at dusk with what they found.",
        },
        {
          target: [".loc-detail", "#panel-map"],
          title: "Danger pays",
          text:
            "Riskier places find more, but scavengers get hurt more often. " +
            "Places run dry the more you go back. Two-day trips keep a " +
            "survivor away overnight.",
        },
        {
          target: ["#panel-map", "#tab-map"],
          title: "Around the city",
          text:
            "Fires, hordes and supply drops come and go. The map marks the " +
            "places they touch: ⛔ closed, ▲ more dangerous, ★ extra supplies.",
        },
      ],
    },

    trade: {
      tab: "tab-trade",
      steps: [
        {
          target: ["#panel-trade .card", "#panel-trade"],
          title: "Trading",
          text:
            "Keep a watch out for traders, as they will come by periodically. You can trade some of your excess items " +
            "for what you're short on. When there is a trader present, the Trade tab will show a badge of how long they will stay while one is here. " +
            "Your camps inventory is on the left, and the traders inventory is on the right. At least one item must be selected from each side to make a trade, " +
            "otherwise the Deal bar will be black. The trader will accept the trade if the total value of the items is each side is equal in value or in benefit to them.",
        },
      ],
    },

    log: {
      tab: "tab-log",
      steps: [
        {
          target: ["#panel-log .card", "#panel-log"],
          title: "The log",
          text:
            "This is your daily log, almost all text within the game is recorded here. If you missed something in " +
            "a report? It's information will be here for your reference.",
        },
      ],
    },
  };
  // #endregion [S3b] Page Chapters

  // #region [S4] Pop-up Chapters
  // One tip per pop-up. The key is worked out by popupChapter() in [S8].
  var POPUP = {
    endcheck: {
      title: "Before night falls",
      text:
        "Something in your plan won't work. Go back to fix it, or end the " +
        "day anyway if you meant it.",
    },
    buildconfirm: {
      title: "Before you build",
      text:
        "Check the cost, the days it takes, the room it uses and anything " +
        "it rules out. Materials are spent as soon as you start.",
    },
    "report-dusk": {
      title: "The Dusk report",
      text:
        "This shows the results of the actions taken during the day phase; " +
        "the supplies that went in and out, the finishing of building actions, and how " +
        "everyone is feeling. Press continue to move on to the night phase.",
    },
    event: {
      title: "Night events",
      text:
        "Every night a random event will occur. Read through the situation, then make a decision on what your group should do. " +
        "<strong>Note:</strong> Some choices require survivors with specific skills, others require you to play a mini-game, and others give you benefits or penalties.",
    },
    mg: {
      title: "Mini-games",
      text:
        "Play it yourself, or <strong>Skip</strong> to roll the result " +
        "instead. Options can skip mini-games for every run.",
    },
    "mg-tally": {
      title: "Carve the tally",
      text:
        "Every morning you will have to carve a mark on the wall to start the day. If you make a clean mark, your group will receive a boost " +
        "to all of their morals. A bad mark will lower their morals. If you skip the mini-game, the result will be random.",
    },
    "report-dawn": {
      title: "The Dawn report",
      text:
        "This shows the results of the night phase: the results of the event, the results of the horde against your walls, and " +
        "if anyone got hurt from the event or horde. Press the 'Carve the tally' button to proceed to the next day.",
    },
    "report-morning": {
      title: "Morning events",
      text: "Some mornings, something happens before the day begins.",
    },
  };
  // #endregion [S4] Pop-up Chapters
  // #endregion [S2] Tip Text (edit the wording here)

  // #region [S5] On/Off & Seen List
  function isOn() {
    return AT.load().tutorial !== false;
  }
  function setOn(on) {
    var s = AT.load();
    s.tutorial = on;
    AT.save(s);
  }
  function seenList() {
    try {
      return JSON.parse(localStorage.getItem(SEEN_KEY) || "[]");
    } catch (e) {
      return [];
    }
  }
  function isSeen(key) {
    return seenList().indexOf(key) !== -1;
  }
  function markSeen(key) {
    var list = seenList();
    if (list.indexOf(key) !== -1) return;
    list.push(key);
    try {
      localStorage.setItem(SEEN_KEY, JSON.stringify(list));
    } catch (e) {
      // storage blocked: tips just show again next time
    }
  }
  function unmark(key) {
    try {
      localStorage.setItem(
        SEEN_KEY,
        JSON.stringify(
          seenList().filter(function (k) {
            return k !== key;
          }),
        ),
      );
    } catch (e) {
      // storage blocked
    }
  }
  // #endregion [S5] On/Off & Seen List

  // #region [S6] Page Tips (card and ring)
  // The ring around the part being explained (clicks pass straight through).
  var ring = document.createElement("div");
  ring.className = "tut-ring";
  ring.hidden = true;
  // The card with the tip, Back/Next and "Turn off tips".
  var card = document.createElement("section");
  card.className = "tut-card card";
  card.setAttribute("role", "dialog");
  card.setAttribute("aria-modal", "false");
  card.setAttribute("aria-labelledby", "tut-title");
  card.hidden = true;
  card.innerHTML =
    '<p class="eyebrow tut-count"><span id="tut-count"></span>' +
    '<span class="tut-turn" id="tut-turn" hidden>Your turn</span></p>' +
    '<h2 class="tut-title" id="tut-title" tabindex="-1"></h2>' +
    '<p class="tut-text" id="tut-text"></p>' +
    '<div class="tut-actions">' +
    '<button class="btn btn-sm btn-quiet" type="button" data-tut="off">Turn off tips</button>' +
    '<span class="tut-nav">' +
    '<button class="btn btn-sm" type="button" data-tut="back">Back</button>' +
    '<button class="btn btn-sm btn-primary" type="button" data-tut="next">Next</button>' +
    "</span></div>";
  // Tells screen readers when tips are turned on or off.
  var live = document.createElement("p");
  live.className = "visually-hidden";
  live.setAttribute("aria-live", "polite");
  game.appendChild(ring);
  game.appendChild(card);
  game.appendChild(live);

  // The chapter on screen: { key, chapter, step (index), done ({ index: true }
  // for guided steps the player has done or skipped) }
  var active = null;
  var paused = false; // a pop-up opened over a page tip

  // #region [S6a] Moving Between Steps
  function startPage(key) {
    active = { key: key, chapter: PAGE[key], step: 0, done: {} };
    markSeen(key);
    // The guided run covers the overview and the first three tabs.
    if (key === "guided")
      ["welcome", "survivors", "base", "map"].forEach(markSeen);
    paused = false;
    goTo(0, true, 1);
  }

  // Shows step i. Going forward (dir 1), an "open the X tab" step is skipped
  // if that tab is already open. Past the last step, the chapter ends.
  function goTo(i, focus, dir) {
    var steps = active.chapter.steps;
    while (dir > 0 && i < steps.length && tabWaitMet(steps[i])) {
      active.done[i] = true;
      i++;
    }
    if (i >= steps.length) return endPage();
    active.step = Math.max(i, 0);
    // A pop-up is open (e.g. a build was just started): wait until it closes.
    if (document.querySelector("#game dialog[open]")) {
      paused = true;
      hidePage();
      return;
    }
    paused = false;
    drawStep(focus);
  }

  // Marks the current step done and moves on.
  function advance() {
    if (!active) return;
    active.done[active.step] = true;
    goTo(active.step + 1, true, 1);
  }

  // True while the current step is waiting for the player.
  function waiting() {
    var step = active.chapter.steps[active.step];
    return !!step.wait && !active.done[active.step];
  }

  function drawStep(focus) {
    var steps = active.chapter.steps;
    var step = steps[active.step];
    var isWaiting = waiting();
    var last = active.step === steps.length - 1;
    var word = active.key === "guided" ? "Step " : "Tip ";
    $("tut-count").textContent =
      steps.length > 1
        ? word + (active.step + 1) + " of " + steps.length
        : "Tip";
    $("tut-turn").hidden = !isWaiting;
    $("tut-title").textContent = step.title;
    $("tut-text").innerHTML = step.text;
    card.classList.toggle("tut-waiting", isWaiting);
    card.querySelector('[data-tut="back"]').hidden = active.step === 0;
    var next = card.querySelector('[data-tut="next"]');
    next.textContent = isWaiting ? "Skip step" : last ? "Got it" : "Next";
    next.classList.toggle("btn-primary", !isWaiting);
    card.hidden = false;
    var target = find(step.target);
    dock = "bottom";
    if (target && phone()) {
      // Phones: the card docks to the top or bottom of the play area, and
      // the target scrolls into the clear space (see place()).
      var r = target.getBoundingClientRect();
      if (pinned(target)) {
        // In a bar that doesn't scroll: dock on the same side, next to it.
        if ((r.top + r.bottom) / 2 < window.innerHeight / 2) dock = "top";
      } else {
        place(); // sizes the spacer first, so there's room to scroll
        window.scrollBy(0, r.top - safeArea().top - 12);
      }
    } else if (target) {
      target.scrollIntoView({
        block: "nearest",
        behavior: reduceMotion() ? "auto" : "smooth",
      });
    }
    place();
    // When the step waits for the player, focus goes to the tip's title
    // (not to Skip, so Enter can't skip by accident).
    if (focus) (isWaiting ? $("tut-title") : next).focus();
  }

  // Phones and other narrow screens (the same breakpoint as style.css).
  function phone() {
    return document.documentElement.clientWidth <= 760;
  }
  // True if el sits in a bar that stays put while the page scrolls (the
  // sticky top bar, or the tabs and Today bar fixed to a phone's bottom).
  function pinned(el) {
    for (var e = el; e && e !== document.body; e = e.parentElement) {
      if (/fixed|sticky/.test(getComputedStyle(e).position)) return true;
    }
    return false;
  }
  // The part of the screen the page scrolls in: below the sticky top bar,
  // and on phones above the bars fixed to the bottom (tabs, Today, End day).
  function safeArea() {
    var vh = window.innerHeight;
    var area = { top: 0, bottom: vh };
    var head = document.querySelector(".game-header");
    if (head) area.top = Math.max(0, head.getBoundingClientRect().bottom);
    if (phone()) {
      [".tabs", ".m-today-btn"].forEach(function (sel) {
        var el = document.querySelector(sel);
        if (!el || !visible(el)) return;
        var t = el.getBoundingClientRect().top;
        if (t > vh / 2) area.bottom = Math.min(area.bottom, t);
      });
    }
    // Wide screens: above the footer bar fixed to the bottom.
    var foot = document.querySelector(".game-footer");
    if (foot && document.documentElement.classList.contains("game-footer-on"))
      area.bottom = Math.min(area.bottom, foot.getBoundingClientRect().top);
    return area;
  }

  // Extra room at the bottom of the page while the card is docked there on
  // a phone, so nothing is stuck underneath it.
  var spacer = document.createElement("div");
  spacer.className = "tut-spacer";
  spacer.setAttribute("aria-hidden", "true");
  game.appendChild(spacer);
  var dock = "bottom"; // phones: "top" or "bottom", picked in drawStep()

  // Puts the ring around the target, and the card next to it: below it (or
  // above it if there's no room) on a wide screen, docked to the top or
  // bottom of the play area on a phone. With no target the card sits in
  // the middle.
  function place() {
    if (!active || card.hidden) return;
    var step = active.chapter.steps[active.step];
    var target = find(step.target);
    var gap = 12;
    var vw = document.documentElement.clientWidth;
    var vh = window.innerHeight;
    var cw = card.offsetWidth;
    var ch = card.offsetHeight;
    var s = safeArea();
    card.classList.toggle("tut-center", !target);
    spacer.style.height =
      target && phone() && dock === "bottom" ? ch + gap + "px" : "0px";
    if (!target) {
      ring.hidden = true;
      card.style.left = card.style.top = "";
      return;
    }
    var r = target.getBoundingClientRect();
    ring.hidden = false;
    ring.style.left = r.left - 6 + "px";
    ring.style.top = r.top - 6 + "px";
    ring.style.width = r.width + 12 + "px";
    ring.style.height = r.height + 12 + "px";

    var top;
    if (phone()) {
      // The left edge and width come from tutorial.css.
      top = dock === "top" ? s.top + gap : s.bottom - ch - gap;
      card.style.top = Math.max(top, gap) + "px";
      return;
    }
    var left = Math.min(Math.max(r.left, gap), vw - cw - gap);
    if (r.bottom + gap + ch < vh)
      top = r.bottom + gap; // below
    else if (r.top - gap - ch > s.top)
      top = r.top - gap - ch; // above
    else top = vh - ch - gap; // big target: bottom of the screen
    // Never under the sticky top bar, never off the bottom.
    top = Math.min(Math.max(top, s.top + gap), vh - ch - gap);
    card.style.left = Math.max(left, gap) + "px";
    card.style.top = Math.max(top, gap) + "px";
  }

  function hidePage() {
    card.hidden = true;
    ring.hidden = true;
    spacer.style.height = "0px";
  }
  // Closes the page tip. The chapter stays marked as seen.
  function endPage() {
    active = null;
    paused = false;
    hidePage();
    schedule();
  }

  card.addEventListener("click", function (e) {
    var b = e.target.closest("[data-tut]");
    if (!b || !active) return;
    var what = b.dataset.tut;
    if (what === "off") return turnOff();
    // Back never skips: an "open the tab" step shows again, as done.
    if (what === "back" && active.step > 0)
      return goTo(active.step - 1, true, -1);
    if (what === "next") advance(); // Next, Got it and Skip step
  });
  // Esc closes the tip instead of opening the pause menu (game.js listens
  // on document, so stopping it here is enough).
  card.addEventListener("keydown", function (e) {
    if (e.key !== "Escape") return;
    e.stopPropagation();
    e.preventDefault();
    endPage();
  });
  window.addEventListener("resize", place);
  window.addEventListener("scroll", place, true);
  // #endregion [S6a] Moving Between Steps

  // #region [S6b] Waiting for the Player
  // An "open the X tab" step that's already done.
  function tabWaitMet(step) {
    return !!(step.wait && step.wait.tab && selectedTab() === step.wait.tab);
  }
  // Clicks the current step is waiting for. Capture phase, so this sees the
  // click before game.js re-draws the panel; the step moves on once
  // game.js has finished with it.
  document.addEventListener(
    "click",
    function (e) {
      if (!active || !waiting()) return;
      var step = active.chapter.steps[active.step];
      if (!step.wait.click) return;
      var hit = e.target.closest && e.target.closest(step.wait.click);
      if (!hit || hit.disabled) return;
      var at = active.step;
      setTimeout(function () {
        if (active && active.step === at) advance();
      }, 0);
    },
    true,
  );
  // #endregion [S6b] Waiting for the Player
  // #endregion [S6] Page Tips (card and ring)

  // #region [S7] Pop-up Tips (strip inside a pop-up)
  // Puts a tip strip at the top of a pop-up. `key` is a POPUP chapter (marked
  // as seen) or "guided" for a line from the guided run's current step.
  function showPopupTip(dlg, key, tip) {
    removePopupTip(dlg);
    var box = document.createElement("aside");
    box.className = "tut-strip";
    box.setAttribute("aria-label", "Tip");
    box.innerHTML =
      '<p class="tut-strip-text"><strong>' +
      tip.title +
      ".</strong> " +
      tip.text +
      "</p>" +
      '<div class="tut-strip-actions">' +
      '<button class="btn btn-sm btn-quiet" type="button" data-tut="off">Turn off tips</button>' +
      '<button class="btn btn-sm" type="button" data-tut="close">Got it</button>' +
      "</div>";
    box.addEventListener("click", function (e) {
      var b = e.target.closest("[data-tut]");
      if (!b) return;
      if (b.dataset.tut === "off") turnOff();
      else box.remove();
    });
    dlg.insertBefore(box, dlg.firstChild);
    dlg.dataset.tutShown = key;
    if (key !== "guided") markSeen(key);
  }
  function removePopupTip(dlg) {
    var old = dlg.querySelector(".tut-strip");
    if (old) old.remove();
  }
  // The tip goes as soon as a mini-game starts, before game.js sizes the
  // board (capture phase, so this runs first).
  $("minigame-dialog").addEventListener(
    "click",
    function (e) {
      if (e.target.closest("#mg-start, #mg-auto")) removePopupTip(this);
    },
    true,
  );
  // #endregion [S7] Pop-up Tips (strip inside a pop-up)

  // #region [S8] Picking What to Show
  // Which pop-up tip fits the open pop-up (null for none, e.g. the pause menu).
  function popupChapter(dlg) {
    switch (dlg.id) {
      case "confirm-dialog":
        return "endcheck";
      case "build-confirm":
        return "buildconfirm";
      case "event-dialog":
        return "event";
      case "report-dialog":
        if (dlg.dataset.final === "true" || !dlg.dataset.kind) return null;
        return "report-" + dlg.dataset.kind;
      case "minigame-dialog":
        return /tally/i.test($("mg-title").textContent) ? "mg-tally" : "mg";
    }
    return null;
  }
  // The open tab's page chapter, if it has one.
  function tabChapter() {
    var id = selectedTab();
    for (var k in PAGE) if (PAGE[k].tab && PAGE[k].tab === id) return k;
    return null;
  }

  // Looks at the page and shows (or hides) the right tip. Runs whenever a
  // pop-up opens or closes, a tab changes, a panel is re-drawn, or the
  // phase changes.
  function check() {
    var dlg = document.querySelector("#game dialog[open]");
    // Pop-ups that closed lose their tip.
    Array.prototype.forEach.call(
      document.querySelectorAll("#game dialog:not([open])[data-tut-shown]"),
      function (d) {
        removePopupTip(d);
        delete d.dataset.tutShown;
      },
    );
    if (game.hidden || !isOn()) {
      hidePage();
      return;
    }
    // The guided run belongs to day 1: once the day is over (End day was
    // pressed before the last step), it stops.
    if (
      active &&
      active.key === "guided" &&
      (phase() !== "day" || dayNum() !== 1)
    ) {
      active = null;
      paused = false;
      hidePage();
    }

    if (dlg) {
      // A pop-up is open: the page tip waits until it closes.
      if (active) {
        paused = true;
        hidePage();
      }
      // The guided run's own line for this pop-up (e.g. while building).
      var line =
        active && waiting() && active.chapter.steps[active.step].inDialog;
      if (line && line[dlg.id]) {
        if (dlg.dataset.tutShown !== "guided") {
          showPopupTip(dlg, "guided", {
            title: active.chapter.steps[active.step].title,
            text: line[dlg.id],
          });
          // Covers the first build, so the general build tip isn't needed.
          if (dlg.id === "build-confirm") markSeen("buildconfirm");
        }
        return;
      }
      var key = popupChapter(dlg);
      if (key && !dlg.dataset.tutShown && !isSeen(key))
        showPopupTip(dlg, key, POPUP[key]);
      return;
    }

    if (active) {
      // A tab chapter ends if the player moves to another tab.
      if (active.chapter.tab && tabChapter() !== active.key) return endPage();
      // A guided step waiting for a tab moves on once it's open.
      if (waiting() && tabWaitMet(active.chapter.steps[active.step]))
        return advance();
      if (paused) {
        paused = false;
        drawStep(false);
      } else place(); // the panel may have been re-drawn under the ring
      return;
    }

    if (phase() !== "day") return;
    if (!isSeen("guided") && dayNum() === 1) return startPage("guided");
    if (!isSeen("guided") && !isSeen("welcome")) return startPage("welcome");
    var t = tabChapter();
    if (t && !isSeen(t)) startPage(t);
  }

  // Several changes often land together, so check once per frame.
  var queued = false;
  function schedule() {
    if (queued) return;
    queued = true;
    requestAnimationFrame(function () {
      queued = false;
      check();
    });
  }
  // Pop-ups, tabs and the phase change attributes; re-drawn panels change
  // the page's children (the ring has to follow the new elements).
  new MutationObserver(schedule).observe(document.body, {
    subtree: true,
    childList: true,
    attributes: true,
    attributeFilter: [
      "open",
      "hidden",
      "aria-selected",
      "data-phase",
      "data-kind",
    ],
  });
  // #endregion [S8] Picking What to Show

  // #region [S9] The ? Button
  var btn = $("tutorial-btn");
  function renderButton() {
    if (!btn) return;
    var on = isOn();
    btn.setAttribute("aria-pressed", String(on));
    btn.title = on
      ? "Tutorial: on (click to turn off)"
      : "Tutorial: off (click to turn on)";
  }
  function turnOff() {
    setOn(false);
    active = null;
    paused = false;
    hidePage();
    Array.prototype.forEach.call(
      document.querySelectorAll("#game dialog"),
      removePopupTip,
    );
    renderButton();
    live.textContent = "Tutorial off. The ? button turns it back on.";
    if (btn) btn.focus();
  }
  // Turning tips on replays the tips for whatever is on screen right now:
  // the open pop-up's tip, the guided run on day 1, or the open tab's tips.
  function turnOn() {
    setOn(true);
    renderButton();
    live.textContent = "Tutorial on.";
    var dlg = document.querySelector("#game dialog[open]");
    if (dlg) {
      var key = popupChapter(dlg);
      if (key) {
        unmark(key);
        delete dlg.dataset.tutShown;
      }
    } else if (phase() === "day" && dayNum() === 1) {
      unmark("guided");
    } else if (isSeen("guided") || isSeen("welcome")) {
      unmark(tabChapter() || "welcome");
    }
    check();
  }
  if (btn) {
    btn.addEventListener("click", function () {
      if (isOn()) turnOff();
      else turnOn();
    });
  }
  // Tips turned on or off on the Options page (opened from the menu in another tab).
  window.addEventListener("storage", function (e) {
    if (e.key !== SETTINGS_KEY && e.key !== SEEN_KEY) return;
    renderButton();
    if (!isOn()) {
      active = null;
      hidePage();
    }
    schedule();
  });
  // #endregion [S9] The ? Button

  // #region [S10] Start-up
  renderButton();
  schedule();
  // #endregion [S10] Start-up
})();
