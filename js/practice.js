/*
=========================================================
FILE: practice.js
PROJECT: Another Tally - A zombie survival game
AUTHOR: Cygnus J. Wiebe
DATE: December 14th, 2026
COURSE: INFS 634 - McGill University
=========================================================
DESCRIPTION:
  The mini-game practice page (practice.html). It draws a card for every
  mini-game in js/minigames.js and plays them in the same frame and with the
  same code as the game screen, so what you practise here is what you get in
  a run. Nothing here touches a run, and the results only last until you
  leave the page.

  The settings at the top stand in for what a run would hand a mini-game:
  the difficulty, the wall level (Defense), how many tally marks are already
  on the wall and the run length (Tally), and whether Run starts as a chase.
  Every number still comes from js/balance.js [B12], so with ?debug on the
  debug panel can change a number and the next game uses it.
=========================================================
TABLE OF CONTENTS
Ctrl+F a tag such as "[S3]" to jump to that section.
Ctrl+K Ctrl+8 folds every region; Ctrl+K Ctrl+9 unfolds them.
=========================================================
[S1] Setup
[S2] Settings
[S3] Cards
[S4] Playing a Mini-game
[S5] Results
[S6] Start-up
=========================================================
*/

(function () {
  "use strict";
  // #region [S1] Setup
  var AT = window.AT;
  if (!AT || !AT.minigames || !AT.BALANCE) return;
  var B = AT.BALANCE;
  var esc = AT.escapeHtml;
  var $ = function (id) {
    return document.getElementById(id);
  };
  var pad = function (n) {
    return String(n).padStart(2, "0");
  };
  var NAMES = AT.minigames.names;

  // Each game's picture (assets/images/minigames/, the same ones how-to-play.html uses).
  var ART = {
    Defense: { src: "assets/images/minigames/defense.png" },
    Lockpick: { src: "assets/images/minigames/lockpick.png" },
    Search: { src: "assets/images/minigames/search.png" },
    Tally: { src: "assets/images/minigames/tally_board.png" },
    Sneak: { src: "assets/images/minigames/sneak.png" },
    Hotwire: { src: "assets/images/minigames/hotwire.png" },
    Radio: { src: "assets/images/minigames/radio.png" },
    Run: { src: "assets/images/minigames/run.png" },
    Watch: { src: "assets/images/minigames/watch.png" },
    Fish: { src: "assets/images/minigames/fish.png" },
  };

  // A one-line summary for each card (the same as how-to-play.html). The full
  // instructions show in the frame when the game opens.
  var BLURBS = {
    Defense: "Click the zombies before they reach the wall. Missing costs nothing.",
    Lockpick: "Find the pins' secret order before time runs out.",
    Search: "Search a room like Minesweeper. Find supplies, avoid zombies.",
    Tally: "Stop the sweeping blade over the marked spot. Three tries.",
    Sneak: "Cross a street of the dead without being seen.",
    Hotwire: "Turn wire tiles to join the battery to the motor.",
    Radio: "Tune out the static, then decode the Morse.",
    Run: "Jump, duck or shove past everything in your way.",
    Watch: "Spot the shapes moving in the dark.",
    Fish: "Hook the fish, then keep the marker in the green.",
  };

  // How many times each game was played and won on this visit.
  var tally = {};
  NAMES.forEach(function (n) {
    tally[n] = { played: 0, won: 0 };
  });
  // #endregion [S1] Setup

  // #region [S2] Settings
  // What a run would hand the mini-game, read fresh every time one opens.
  function settings() {
    var picked = document.querySelector('input[name="difficulty"]:checked');
    var length = Number($("practice-length").value) || 30;
    var day = Math.max(1, Math.min(length, Math.round(Number($("practice-day").value) || 1)));
    var marks = [];
    for (var i = 1; i < day; i++) marks.push(true); // clean marks already carved
    return {
      difficulty: picked ? picked.value : "normal",
      wallLevel: Number($("practice-wall").value) || 0,
      length: length,
      day: day,
      marks: marks,
      chase: $("practice-chase").checked,
    };
  }
  // Says which kind of mark the Tally will carve on the chosen day.
  function tallyNote() {
    var s = settings();
    $("practice-day").max = s.length;
    if (Number($("practice-day").value) > s.length) $("practice-day").value = s.length;
    $("practice-tally-note").textContent =
      "Tally carves day " +
      s.day +
      " of " +
      s.length +
      (s.day % 5 === 0
        ? ": a fifth mark (the slash), with a smaller spot and a faster blade."
        : ". Every fifth day is the slash, with a smaller spot and a faster blade.");
  }
  function fillSettings() {
    var saved = AT.load();
    var diff = document.querySelector('input[name="difficulty"][value="' + (saved.difficulty || "normal") + '"]');
    (diff || document.querySelector('input[name="difficulty"][value="normal"]')).checked = true;
    var wall = $("practice-wall");
    for (var lv = 0; lv <= B.minigames.defense.maxLevel; lv++) {
      var opt = document.createElement("option");
      opt.value = lv;
      opt.textContent = lv === 0 ? "No walls built" : "Level " + lv;
      wall.appendChild(opt);
    }
    $("practice-length").value = String(saved.length || 30);
    tallyNote();
    ["practice-length", "practice-day"].forEach(function (id) {
      $(id).addEventListener("input", tallyNote);
    });
    document.querySelectorAll('input[name="difficulty"]').forEach(function (r) {
      r.addEventListener("change", renderCards);
    });
  }
  // #endregion [S2] Settings

  // #region [S3] Cards
  // One card per mini-game: picture, name, description, this visit's record
  // and a Play button.
  function renderCards() {
    var d = settings().difficulty;
    $("practice-grid").innerHTML = NAMES.map(function (name) {
      var art = ART[name];
      var t = tally[name];
      return (
        '<article class="card practice-card">' +
        (art
          ? '<img class="mg-card-art' + (art.crop ? " mg-card-art-crop" : "") + '" src="' + art.src + '" alt="" loading="lazy">'
          : "") +
        "<h3>" + esc(name) + "</h3>" +
        '<p class="small muted">' + esc(BLURBS[name] || AT.minigames.descriptions[name] || "") + "</p>" +
        '<div class="practice-card-foot">' +
        '<span class="chip ' + (t.played ? (t.won ? "good" : "bad") : "plain") + '">' +
        (t.played ? t.won + " of " + t.played + " won" : "Not played yet") +
        "</span>" +
        '<button class="btn btn-primary btn-sm" type="button" data-play="' + name + '" data-sound="click">Play<span class="visually-hidden"> ' + esc(name) + " on " + d + "</span></button>" +
        "</div></article>"
      );
    }).join("");
    totals();
  }
  // The line under "Results this visit": games played and won in total.
  function totals() {
    var played = 0,
      won = 0;
    NAMES.forEach(function (n) {
      played += tally[n].played;
      won += tally[n].won;
    });
    $("practice-totals").textContent = played
      ? played + " played · " + won + " won (" + Math.round((won / played) * 100) + "%)"
      : "";
  }
  $("practice-grid").addEventListener("click", function (e) {
    var b = e.target.closest("[data-play]");
    if (b) openGame(b.dataset.play);
  });
  // #endregion [S3] Cards

  // #region [S4] Playing a Mini-game
  // mg = { name, game (controller), phase: 'ready' | 'playing' | 'done', opts }
  var mg = null;
  var dialog = $("minigame-dialog");
  var ui = {
    timer: function (sec) {
      $("mg-timer").textContent = "Time " + Math.floor(sec / 60) + ":" + pad(sec % 60);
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
  // The chance an auto-resolved game is won on a difficulty (balance.js [B2]).
  function autoWin(difficulty) {
    var D = B.difficulty[difficulty] || B.difficulty.normal;
    return D.autoWin;
  }
  function label(difficulty) {
    return difficulty.charAt(0).toUpperCase() + difficulty.slice(1);
  }

  // Opens the frame and builds a fresh game with the current settings.
  function openGame(name) {
    stopGame();
    var s = settings();
    var arena = $("mg-canvas");
    arena.className = "mg-canvas";
    arena.innerHTML = "";
    $("mg-title").textContent = name === "Tally" ? "Carve the tally" : name === "Run" && s.chase ? "Run for it" : name;
    $("mg-eyebrow").textContent = "Practice · " + label(s.difficulty);
    $("mg-instructions").textContent = AT.minigames.descriptions[name] || "";
    dialog.dataset.game = name;
    dialog.classList.remove("playing");
    $("mg-start").textContent = "Start";
    $("mg-start").disabled = false;
    $("mg-auto").disabled = false;
    $("mg-auto").textContent = "Skip (" + Math.round(autoWin(s.difficulty) * 100) + "% to win)";
    $("mg-close").textContent = "Back to the list";
    mg = { name: name, phase: "ready", opts: s };
    mg.game = AT.minigames.create(name, {
      arena: arena,
      rng: Math.random,
      difficulty: s.difficulty,
      wallLevel: s.wallLevel,
      marks: s.marks,
      length: s.length,
      chase: s.chase,
      ui: ui,
      done: function (result) {
        if (!mg) return;
        finish(result, false);
      },
    });
    if (!dialog.open) dialog.showModal();
    $("mg-start").focus();
  }

  // Start runs the countdown, then the game. Once it's over the same button
  // reads Play again.
  $("mg-start").addEventListener("click", function () {
    if (!mg) return;
    if (mg.phase === "ready") {
      mg.phase = "playing";
      $("mg-start").disabled = true;
      $("mg-start").textContent = "Playing…";
      $("mg-auto").disabled = true;
      $("mg-close").textContent = "Stop";
      var current = mg;
      AT.minigames.countdown($("mg-canvas"), function () {
        if (mg !== current || mg.phase !== "playing") return;
        dialog.classList.add("playing");
        mg.game.start();
      });
    } else if (mg.phase === "done") {
      openGame(mg.name);
    }
  });

  // Skip rolls the result the way a run does when it's auto-resolved.
  $("mg-auto").addEventListener("click", function () {
    if (!mg || mg.phase !== "ready") return;
    mg.game.stop();
    var s = mg.opts;
    var r = AT.minigames.autoResult(mg.name, Math.random() < autoWin(s.difficulty), Math.random, s.difficulty);
    var arena = $("mg-canvas");
    var banner = document.createElement("div");
    banner.className = "mg-banner " + (r.won ? "won" : "lost");
    banner.setAttribute("role", "status");
    banner.innerHTML = "<strong>" + (r.won ? "Success" : "Failed") + "</strong><span></span>";
    banner.querySelector("span").textContent = "Auto-resolved" + (rewardText(r) ? ": " + rewardText(r) : ".");
    arena.appendChild(banner);
    finish(r, true);
  });

  // Back to the list (or Stop, mid-game) closes the frame. So does Esc.
  $("mg-close").addEventListener("click", function () {
    dialog.close();
  });
  dialog.addEventListener("close", stopGame);

  // Stops the game and cuts off its sounds.
  function stopGame() {
    if (mg && mg.game) mg.game.stop();
    mg = null;
    dialog.classList.remove("playing");
    AT.stopChannel("minigame");
    AT.stopChannel("searching");
  }

  // A game ended (played or skipped): record it and offer another go.
  function finish(result, auto) {
    var name = mg.name;
    mg.phase = "done";
    dialog.classList.remove("playing");
    $("mg-start").textContent = "Play again";
    $("mg-auto").disabled = true;
    $("mg-close").textContent = "Back to the list";
    // A short pause before Play again works, so a key still being pressed
    // for the game (Space in Tally, Fish or Run) doesn't skip the result.
    var current = mg;
    setTimeout(function () {
      if (mg !== current) return;
      $("mg-start").disabled = false;
      $("mg-start").focus();
    }, 800);
    tally[name].played += 1;
    if (result.won) tally[name].won += 1;
    logResult(name, mg.opts, result, auto);
    renderCards();
  }
  // #endregion [S4] Playing a Mini-game

  // #region [S5] Results
  // What a result would have meant in a run, in a few words.
  function rewardText(r) {
    var bits = [];
    var got = AT.minigames.describe(r.reward || {});
    if (got) bits.push(got);
    if (r.horde) bits.push("horde +" + r.horde);
    if (r.bites) bits.push(r.bites + " bite" + (r.bites === 1 ? "" : "s") + (r.biteDamage ? " (−" + r.biteDamage + " health)" : ""));
    if (r.fifth) bits.push("the fifth mark");
    return bits.join(", ");
  }
  function logResult(name, s, r, auto) {
    var li = document.createElement("li");
    li.className = r.won ? "good" : "bad";
    var when = new Date();
    var extra = rewardText(r);
    li.innerHTML =
      '<span class="practice-log-time muted small">' + pad(when.getHours()) + ":" + pad(when.getMinutes()) + "</span>" +
      "<strong>" + esc(name) + "</strong>" +
      '<span class="chip plain">' + label(s.difficulty) + "</span>" +
      '<span class="chip ' + (r.won ? "good" : "bad") + '">' + (r.won ? "Won" : "Lost") + (auto ? " (auto)" : "") + "</span>" +
      '<span class="small">' + esc([r.summary, extra].filter(Boolean).join(" · ")) + "</span>";
    $("practice-log").insertBefore(li, $("practice-log").firstChild);
    $("practice-empty").hidden = true;
    $("practice-clear").hidden = false;
  }
  $("practice-clear").addEventListener("click", function () {
    $("practice-log").innerHTML = "";
    $("practice-empty").hidden = false;
    $("practice-clear").hidden = true;
    NAMES.forEach(function (n) {
      tally[n] = { played: 0, won: 0 };
    });
    renderCards();
  });
  // #endregion [S5] Results

  // #region [S6] Start-up
  fillSettings();
  renderCards();
  // #endregion [S6] Start-up
})();
