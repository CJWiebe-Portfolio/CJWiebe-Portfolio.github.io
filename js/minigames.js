/*
=========================================================
FILE: minigames.js
PROJECT: Another Tally - A zombie survival game
AUTHOR: Cygnus J. Wiebe
DATE: December 14th, 2026
COURSE: INFS 634 - McGill University
=========================================================
DESCRIPTION:
  This is the minigames screen JavaScript file for Another Tally. 
  There are ten mini-games: Defense, Lockpick, Search, Tally, Sneak, Hotwire,
  Radio, Run, Watch and Fish. Each has its own logic and UI.
  Tally is played at every dawn to carve the new day's mark on the shelter wall.
  Run also follows a lost Search (see run.afterSearch in balance.js [B12]).
  The minigames can be played in-game or auto-resolved for a quick outcome, and the results are returned in a consistent format.

  How game.js uses this file:
    AT.minigames.create(name, opts) builds a game inside opts.arena and returns
    a controller with start() and stop(). opts also carries the run's seeded
    rng, the difficulty, the walls level, ui callbacks for the timer and stats,
    and done(result), which is called with { won, summary, reward } when the
    game ends (Search adds bites and biteDamage).
    AT.minigames.autoResult(name, won, rng, difficulty) rolls a result without playing.
    AT.minigames.describe(reward) turns { food: 2 } into "2 food".
    AT.minigames.names lists every game, AT.minigames.descriptions holds the
    text shown before Start, and AT.minigames.countdown(arena, done) runs the
    3-2-1-Go over the arena. The Practice page (minigames.html, js/practice.js)
    uses the same calls to play any game outside a run.

  Sounds play on the "minigame" channel (see sfx below), so game.js can cut
  them off when the player leaves the mini-game.
=========================================================
TABLE OF CONTENTS
Ctrl+F a tag such as "[S3]" to jump to that section.
Ctrl+K Ctrl+8 folds every region; Ctrl+K Ctrl+9 unfolds them.
=========================================================
[S1] Shared Utilities
[S2] Defense Mini-game
[S3] Lockpick Mini-game
[S4] Search Mini-game
[S5] Tally Mini-game
[S6] Sneak Mini-game
[S7] Hotwire Mini-game
[S8] Radio Mini-game
[S9] Run Mini-game
[S10] Watch Mini-game
[S11] Fish Mini-game
[S12] Auto-resolve Results, Descriptions & Countdown
=========================================================
*/

// #region [S1] Shared Utilities
/* 
=============================================================== 
---------- Shared Utilities ----------
=============================================================== 
*/

(function () {
  "use strict";

  // resource labels used in the Search and Lockpick minigames
  var RES_IDS = ["food", "water", "materials", "medicine", "ammo"]; // resource IDs used in the Search and Lockpick minigames
  var RES_LABEL = {
    food: "Food",
    water: "Water",
    materials: "Materials",
    medicine: "Medicine",
    ammo: "Ammo",
  };

  // Utility functions for the minigames
  function pick(rng, arr) {
    return arr[Math.floor(rng() * arr.length)];
  }
  // A whole number from min to max (both included).
  function randInt(rng, min, max) {
    return min + Math.floor(rng() * (max - min + 1));
  }
  // Returns a shuffled copy of an array (Fisher-Yates), leaving the original alone.
  function shuffle(rng, arr) {
    var a = arr.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(rng() * (i + 1));
      var t = a[i];
      a[i] = a[j];
      a[j] = t;
    }
    return a;
  }
  // Every number the mini-games use is in js/balance.js [B12], read when a
  // game starts (so changes made in the ?debug panel apply to the next one).
  function tune(name) {
    return AT.BALANCE.minigames[name];
  }
  // Picks the value for the run's difficulty from { easy, normal, hard }.
  function byDifficulty(difficulty, table) {
    return table[difficulty] !== undefined ? table[difficulty] : table.normal;
  }
  // A whole number from a [min, max] pair in balance.js.
  function rollPair(rng, pair) {
    return randInt(rng, pair[0], pair[1]);
  }
  // Adds n of a resource to a reward object, e.g. { food: 2 }.
  function addReward(reward, res, n) {
    reward[res] = (reward[res] || 0) + n;
  }

  // Plays a sound from common.js (see SOUNDS there for the names).
  // Mini-game sounds go on the "minigame" channel unless told otherwise, so
  // game.js can cut them all off when the player leaves the mini-game.
  // Any random choice about sounds uses Math.random, not the run's seeded
  // rng, so sounds never change how a seeded run plays out.
  function sfx(name, opts) {
    opts = opts || {};
    if (!opts.channel) opts.channel = "minigame";
    return window.AT && AT.playSound ? AT.playSound(name, opts) : null;
  }
  // Fades out and stops a sound that sfx() returned.
  function stopSfx(a, ms) {
    if (a && window.AT && AT.stopSound) AT.stopSound(a, ms);
  }

  // Countdown shared by the games. onTick gets whole seconds left; onEnd fires at zero.
  function makeClock(seconds, ui, onEnd) {
    var endAt = 0,
      id = null,
      shown = -1;
    // Runs every 100 ms: updates the timer when the second changes, and ends the game at zero.
    function tick() {
      var left = Math.max(0, Math.ceil((endAt - performance.now()) / 1000));
      if (left !== shown) {
        shown = left;
        ui.timer(left);
      }
      if (left <= 0) {
        stop();
        onEnd();
      }
    }
    // Stops the countdown.
    function stop() {
      clearInterval(id);
      id = null;
    }
    ui.timer(seconds);
    // start() begins the countdown; stop() halts it early; penalty(n) takes
    // n seconds off a running clock (Hotwire's shorts, Radio's wrong letters).
    return {
      start: function () {
        endAt = performance.now() + seconds * 1000;
        id = setInterval(tick, 100);
      },
      stop: stop,
      penalty: function (sec) {
        if (id === null) return;
        endAt -= sec * 1000;
        tick();
      },
    };
  }

  // The zombie picture as SVG or HTML, or the 🧟 emoji until the picture is there.
  // Used by Sneak, Run and Watch (Defense has its own, see [S2]).
  function zombieSvg(x, y, w, h) {
    return zombieArtReady()
      ? '<image href="' +
          ZOMBIE_ART +
          '" x="' +
          x +
          '" y="' +
          y +
          '" width="' +
          w +
          '" height="' +
          h +
          '"/>'
      : '<text x="' +
          (x + w / 2) +
          '" y="' +
          (y + h * 0.8) +
          '" font-size="' +
          h * 0.8 +
          '" text-anchor="middle">🧟</text>';
  }
  function zombieHtml() {
    return zombieArtReady()
      ? '<img src="' + ZOMBIE_ART + '" alt="" draggable="false">'
      : '<span class="mg-emoji">🧟</span>';
  }

  // ---------- Picture slots ----------
  // Optional pictures for the mini-games. Save each one as
  // assets/images/minigames/parts/<name>.png. A game uses a picture once its
  // file is there; until then it keeps its own drawing, so they can be added
  // one at a time. (Missing files show as 404s in the console: that's fine.)
  var PART_DIR = "assets/images/minigames/parts/";
  var PARTS = [
    // Defense
    "defense-ground", "defense-wall", "defense-wall-cracked", "defense-wall-broken",
    // Lockpick
    "lockpick-lock", "lockpick-pin",
    // Search
    "search-tile", "search-floor",
    // Tally
    "tally-wall", "tally-groove", "tally-knife", "tally-mark", "tally-slash",
    // Sneak
    "sneak-street", "sneak-car", "sneak-rubble", "sneak-you",
    // Hotwire
    "hotwire-battery", "hotwire-motor", "hotwire-end", "hotwire-straight",
    "hotwire-bend", "hotwire-tee", "hotwire-cross",
    // Radio
    "radio-panel", "radio-dial",
    // Run
    "run-runner", "run-backdrop", "run-ground", "run-home", "run-fence",
    "run-car-bonnet", "run-bin", "run-sign", "run-pipe", "run-awning",
    // Watch
    "watch-figure", "watch-yard",
    // Fish
    "fish-river", "fish-fish", "fish-bobber",
  ];
  var partImgs = {};
  PARTS.forEach(function (n) {
    var im = new Image();
    im.src = PART_DIR + n + ".png";
    partImgs[n] = im;
  });
  // Is this picture's file there and loaded?
  function partReady(n) {
    var im = partImgs[n];
    return Boolean(im && im.complete && im.naturalWidth > 0);
  }
  function partSrc(n) {
    return PART_DIR + n + ".png";
  }
  // Fish: make the river picture fill its box. When the box is wider than
  // the scene, the whole scene scales up and crops top and bottom (the rod,
  // bobber and fish stay lined up with the picture). When it's narrower
  // (phones), the strips above and below take the picture's own top and
  // bottom colours.
  function fitRiverArt(svg) {
    var r = svg.getBoundingClientRect();
    if (r.width && r.height && r.width / r.height > 300 / 110)
      svg.setAttribute("preserveAspectRatio", "xMidYMid slice");
    try {
      var im = partImgs["fish-river"],
        c = document.createElement("canvas"),
        g = c.getContext("2d");
      c.width = 1;
      c.height = im.naturalHeight;
      g.drawImage(im, im.naturalWidth / 2, 0, 1, im.naturalHeight, 0, 0, 1, im.naturalHeight);
      var top = g.getImageData(0, 2, 1, 1).data,
        bottom = g.getImageData(0, im.naturalHeight - 3, 1, 1).data;
      svg.style.setProperty("--sky", "rgb(" + top[0] + "," + top[1] + "," + top[2] + ")");
      svg.style.setProperty("--water", "rgb(" + bottom[0] + "," + bottom[1] + "," + bottom[2] + ")");
      svg.style.background = "linear-gradient(var(--sky) 0 50%, var(--water) 50%)";
    } catch (e) {
      // Opened straight from disk, the browser won't let the page read the
      // picture's colours; the strips keep the drawn sky and water.
    }
  }

  // The picture as an HTML <img>.
  function partHtml(n) {
    return (
      '<img class="mg-part" src="' + partSrc(n) + '" alt="" draggable="false">'
    );
  }
  // The picture as an SVG <image> (fit: "meet" shows all of it, "slice" fills the box).
  function partSvg(n, x, y, w, h, extra, fit) {
    return (
      '<image href="' + partSrc(n) + '" x="' + x + '" y="' + y +
      '" width="' + w + '" height="' + h +
      '" preserveAspectRatio="xMidYMid ' + (fit || "meet") + '"' +
      (extra ? " " + extra : "") + "/>"
    );
  }
  // Pictures used as CSS backgrounds: for each one that's there, the arena
  // gets --art-<name> (its URL) and the class has-<name>, and style.css
  // section 10m does the rest. Call it after the arena's className is set.
  function partsOn(el, names) {
    names.forEach(function (n) {
      if (!partReady(n)) return;
      el.style.setProperty(
        "--art-" + n,
        'url("' + new URL(partSrc(n), document.baseURI).href + '")',
      );
      el.classList.add("has-" + n);
    });
  }
  // A whole number kept between lo and hi.
  function clamp(n, lo, hi) {
    return Math.max(lo, Math.min(hi, n));
  }
  // 0, 1, 2 ... n-1 as a list.
  function range(n) {
    return Array.apply(null, Array(n)).map(function (_, i) {
      return i;
    });
  }
  // Grid directions, in the order up, right, down, left (Sneak and Hotwire).
  var DIR_R = [-1, 0, 1, 0];
  var DIR_C = [0, 1, 0, -1];

  // This is a reusable function to show a banner at the top of the minigame arena with a success or failure message.
  function showBanner(arena, won, summary) {
    var b = document.createElement("div");
    b.className = "mg-banner " + (won ? "won" : "lost");
    b.setAttribute("role", "status");
    b.innerHTML =
      "<strong>" + (won ? "Success" : "Failed") + "</strong><span></span>";
    b.querySelector("span").textContent = summary;
    arena.appendChild(b);
  }
  // #endregion [S1] Shared Utilities

  // #region [S2] Defense Mini-game
  /* 
=============================================================== 
---------- Defense minigame where players click zombies before they reach the wall ----------
=============================================================== 
*/

  // The zombie picture for the Defense mini-game. Save it as
  // assets/images/people/zombie.png; until it's there, the 🧟 emoji is used.
  var ZOMBIE_ART = "assets/images/people/zombie.png";
  var zombieImg = new Image();
  zombieImg.src = ZOMBIE_ART;
  function zombieArtReady() {
    return zombieImg.complete && zombieImg.naturalWidth > 0;
  }

  // Creates the various elements of the Defense minigame, including the wall, lanes, and zombies.
  function Defense(o) {
    var T = tune("defense");
    var LANES = 4;
    var laneKeys = Boolean(T.laneKeys); // keys 1-4 (off by default: mouse only)
    var total = byDifficulty(o.difficulty, T.zombies);
    var crossMs = byDifficulty(o.difficulty, T.crossMs);
    var spawnMs = byDifficulty(o.difficulty, T.spawnMs);
    var hitDamage = byDifficulty(o.difficulty, T.hitDamage);
    var wallMax = T.wallMax;
    var wall = Math.min(
      wallMax,
      T.wallStart + (o.wallLevel || 0) * T.wallPerLevel,
    );
    var WALL_X = 6; // percent: where a zombie hits the wall
    // Every zombie goes down with one hit by hand. There's no ammo, no jams,
    // and no penalty for missing: a swing at nothing just whiffs.
    // State variable for the zombies, including their position, speed, and lane.
    // The game loop updates these values and checks for collisions with the wall.
    var hordeLoop = null; // the horde growling under the whole game
    var zombies = [],
      spawned = 0,
      cleared = 0,
      killed = 0,
      running = false,
      raf = null,
      spawnTimer = null,
      last = 0;

    o.arena.className = "mg-canvas mg-defense";
    partsOn(o.arena, [
      "defense-ground",
      "defense-wall",
      "defense-wall-cracked",
      "defense-wall-broken",
    ]);
    o.arena.innerHTML =
      '<div class="mg-wall-strip" aria-hidden="true"></div>' +
      Array.apply(null, Array(LANES))
        .map(function (_, i) {
          return (
            '<div class="mg-lane" style="top:' +
            (i * 100) / LANES +
            "%;height:" +
            100 / LANES +
            '%">' +
            (laneKeys
              ? '<span class="mg-lane-key" aria-hidden="true">' +
                (i + 1) +
                "</span>"
              : "") +
            "</div>"
          );
        })
        .join("") +
      (laneKeys
        ? '<p class="mg-hint">Click a zombie to take it down, or press <kbd>1</kbd>–<kbd>' +
          LANES +
          "</kbd> to hit the closest one in that lane.</p>"
        : '<p class="mg-hint">Click a zombie to take it down. One hit each. ' +
          "Playing by keyboard? Use Skip to auto-resolve.</p>");

    // This function updates the UI with the current number of zombies left and the wall's health percentage.
    function stats() {
      o.ui.statA("Zombies left", String(total - cleared).padStart(2, "0"));
      o.ui.statB("Wall", (wall / wallMax) * 100, String(Math.max(0, wall)));
      // The wall picture cracks at two thirds and breaks at one third.
      o.arena.classList.toggle("wall-cracked", wall / wallMax <= 2 / 3);
      o.arena.classList.toggle("wall-broken", wall / wallMax <= 1 / 3);
    }
    stats();

    var clock = makeClock(T.seconds, o.ui, function () {
      finish(wall > 0);
    });

    // This function spawns a new zombie in a random lane and sets its speed based on the difficulty level.
    function spawn() {
      if (!running || spawned >= total) return;
      var lane = Math.floor(o.rng() * LANES);
      var el = document.createElement("button");
      el.type = "button";
      el.className = "mg-zombie";
      el.dataset.sound = "none"; // the swing is played in kill()
      el.tabIndex = -1; // moving targets: keyboard players use the lane keys instead
      el.setAttribute("aria-label", "Zombie in lane " + (lane + 1));
      if (zombieArtReady()) {
        el.classList.add("has-art");
        el.innerHTML =
          '<img src="' + ZOMBIE_ART + '" alt="" draggable="false">';
      } else el.textContent = "🧟";
      el.style.top = ((lane + 0.5) * 100) / LANES + "%";
      var z = {
        el: el,
        lane: lane,
        x: 100,
        speed: (100 - WALL_X) / (crossMs * (0.85 + o.rng() * 0.3)),
      };
      // Pressing on a zombie hits it (pointerdown reacts faster than click).
      el.addEventListener("pointerdown", function (e) {
        e.preventDefault();
        kill(z);
      });
      // Enter or Space also hits, if a screen reader moves focus onto a zombie.
      el.addEventListener("click", function () {
        kill(z);
      });
      zombies.push(z);
      o.arena.appendChild(el);
      spawned += 1;
      // Some of them shout as they come out (not all, or it's a wall of noise).
      // Quieter than they were: playtesters found them much louder than the other zombies.
      if (Math.random() < (T.shoutChance == null ? 0.2 : T.shoutChance))
        sfx("zombieShout", {
          gap: 1200,
          volume: T.shoutVolume == null ? 0.35 : T.shoutVolume,
        });
      if (spawned < total)
        spawnTimer = setTimeout(spawn, spawnMs * (0.6 + o.rng() * 0.8));
    }

    // Takes a zombie out of play (hit, or it reached the wall).
    function remove(z) {
      zombies.splice(zombies.indexOf(z), 1);
      cleared += 1;
    }

    // A swing at nothing: just the sound, no penalty.
    function miss() {
      if (!running) return;
      sfx("swing");
    }

    // A click or tap in the arena that doesn't land on a zombie is a miss.
    // Zombies already going down count as hits.
    function onArenaClick(e) {
      if (e.target.closest(".mg-zombie")) return;
      miss();
    }

    // This function handles the logic for killing a zombie, updating the game state, and removing the zombie from the UI.
    function kill(z) {
      if (!running || zombies.indexOf(z) === -1) return;
      sfx("swing"); // one hit by hand takes it down
      remove(z);
      killed += 1;
      if (Math.random() < 0.4) sfx("zombieDying", { delay: 150, gap: 400 });
      z.el.classList.add("down");
      z.el.disabled = true;
      setTimeout(function () {
        z.el.remove();
      }, 250);
      stats();
      if (cleared >= total) finish(true);
    }

    // This function is the main game loop, updating the position of each zombie and checking for collisions with the wall.
    function frame(now) {
      if (!running) return;
      var dt = Math.min(64, now - last);
      last = now;
      zombies.slice().forEach(function (z) {
        z.x -= z.speed * dt;
        if (z.x <= WALL_X) {
          remove(z);
          z.el.remove();
          wall -= hitDamage;
          // Pounding on the wall, with a bite on top.
          sfx("knockHard", { gap: 700 });
          sfx("zombieAttack", { gap: 1200, volume: 0.8 });
          o.arena.classList.remove("hit");
          void o.arena.offsetWidth; // restart the shake animation
          o.arena.classList.add("hit");
        } else {
          z.el.style.left = z.x + "%";
        }
      });
      stats();
      if (wall <= 0) return finish(false);
      if (cleared >= total) return finish(true);
      raf = requestAnimationFrame(frame);
    }

    // This function handles keyboard input for the Defense minigame.
    function onKey(e) {
      var lane = Number(e.key) - 1;
      if (!(lane >= 0 && lane < LANES)) return;
      e.preventDefault();
      var front = zombies
        .filter(function (z) {
          return z.lane === lane;
        })
        .sort(function (a, b) {
          return a.x - b.x;
        })[0];
      if (front) kill(front);
      else miss(); // nothing in that lane
    }

    // This function stops the game, cancels timers and event listeners, and cleans up the game state.
    function stop() {
      running = false;
      clock.stop();
      clearTimeout(spawnTimer);
      cancelAnimationFrame(raf);
      document.removeEventListener("keydown", onKey);
      o.arena.removeEventListener("pointerdown", onArenaClick);
      stopSfx(hordeLoop, 800);
      hordeLoop = null;
    }

    // This function finishes the game, showing a banner with the result and calling the done callback with the outcome.
    function finish(won) {
      if (!running) return;
      stop();
      zombies.forEach(function (z) {
        z.el.disabled = true;
      });
      var summary = won
        ? "The wall held. You took down " +
          killed +
          " of " +
          total +
          " zombies."
        : "The wall broke. Someone got hurt pushing them back.";
      if (won) sfx("swing");
      else {
        sfx("woodSplitting");
        sfx("zombieScream", { delay: 300 });
      }
      showBanner(o.arena, won, summary);
      o.done({ won: won, summary: summary, reward: {} });
    }

    // This function starts the Defense minigame, initializing the game state, event listeners, and starting the game loop.
    return {
      start: function () {
        running = true;
        last = performance.now();
        if (laneKeys) document.addEventListener("keydown", onKey);
        o.arena.addEventListener("pointerdown", onArenaClick);
        o.arena.querySelector(".mg-hint").classList.add("faded");
        hordeLoop = sfx("hordeClose", { loop: true, volume: 0.5 });
        clock.start();
        spawn();
        raf = requestAnimationFrame(frame);
      },
      stop: stop,
    };
  }
  // #endregion [S2] Defense Mini-game

  // #region [S3] Lockpick Mini-game
  /* 
=============================================================== 
---------- Lockpick minigame where players set the pins in the right order before time runs out ----------
=============================================================== 
*/

  // This function creates the Lockpick minigame.
  function Lockpick(o) {
    var T = tune("lockpick");
    var count = byDifficulty(o.difficulty, T.pins);
    var seconds = byDifficulty(o.difficulty, T.seconds);
    var order = shuffle(
      o.rng,
      Array.apply(null, Array(count)).map(function (_, i) {
        return i;
      }),
    );
    var setCount = 0,
      slips = 0,
      running = false;

    o.arena.className = "mg-canvas mg-lockpick";
    partsOn(o.arena, ["lockpick-lock", "lockpick-pin"]);
    o.arena.innerHTML =
      '<div class="mg-lock">' +
      '<div class="mg-pins" role="group" aria-label="Lock pins">' +
      order
        .map(function (_, i) {
          return (
            '<button type="button" class="mg-pin" data-sound="none" data-pin="' +
            i +
            '" disabled aria-label="Pin ' +
            (i + 1) +
            '"><span class="mg-pin-body" aria-hidden="true"></span><span class="mg-pin-num">' +
            (i + 1) +
            "</span></button>"
          );
        })
        .join("") +
      "</div>" +
      '<p class="mg-msg" aria-live="polite">Each pin clicks into place only in the right order. A wrong pin drops them all.</p>' +
      "</div>";

    var pins = Array.prototype.slice.call(o.arena.querySelectorAll(".mg-pin"));
    var msg = o.arena.querySelector(".mg-msg");

    // This function updates the UI with the current number of pins set and the percentage of the lock that has been unlocked.
    function stats() {
      o.ui.statA("Pins set", setCount + "/" + count);
      o.ui.statB(
        "Lock",
        (setCount / count) * 100,
        Math.round((setCount / count) * 100) + "%",
      );
    }
    stats();

    var clock = makeClock(seconds, o.ui, function () {
      finish(false);
    });

    // This function attempts to set a pin, checking if it is the correct one in the sequence.
    // If it is correct, it updates the game state; if not, it resets the pins and increments the slip count.
    function tryPin(i) {
      if (!running) return;
      var btn = pins[i];
      if (btn.classList.contains("set")) return;
      if (order[setCount] === i) {
        btn.classList.add("set");
        btn.setAttribute("aria-label", "Pin " + (i + 1) + ", set");
        setCount += 1;
        sfx("lockClick"); // a crisp click as the pin sets
        msg.textContent = "Click. Pin " + (i + 1) + " is set.";
        stats();
        if (setCount === count) finish(true);
      } else {
        slips += 1;
        sfx("rustyMetal"); // the pins rattle back down
        pins.forEach(function (p, n) {
          p.classList.remove("set");
          p.setAttribute("aria-label", "Pin " + (n + 1));
        });
        btn.classList.remove("wrong");
        void btn.offsetWidth;
        btn.classList.add("wrong");
        setCount = 0;
        msg.textContent = "Pin " + (i + 1) + " was wrong. The pins drop.";
        stats();
      }
    }

    o.arena.querySelector(".mg-pins").addEventListener("click", function (e) {
      var b = e.target.closest("[data-pin]");
      if (b) tryPin(Number(b.dataset.pin));
    });
    // Number keys 1 to 6 try that pin.
    function onKey(e) {
      var i = Number(e.key) - 1;
      if (i >= 0 && i < count) {
        e.preventDefault();
        tryPin(i);
      }
    }

    // This function stops the game, cancels timers and event listeners, and cleans up the game state.
    function stop() {
      running = false;
      clock.stop();
      document.removeEventListener("keydown", onKey);
      pins.forEach(function (p) {
        p.disabled = true;
      });
    }

    // This function finishes the game, showing a banner with the result and calling the done callback with the outcome.
    function finish(won) {
      if (!running) return;
      stop();
      var reward = {};
      if (won) {
        var kinds = shuffle(o.rng, ["materials", "ammo", "medicine", "food"]);
        addReward(reward, kinds[0], rollPair(o.rng, T.firstReward));
        addReward(reward, kinds[1], rollPair(o.rng, T.secondReward));
      }
      var summary = won
        ? "The lock gave way" +
          (slips
            ? " after " + slips + " slip" + (slips === 1 ? "" : "s")
            : "") +
          ". Inside: " +
          describe(reward) +
          "."
        : "Time ran out with " +
          setCount +
          " of " +
          count +
          " pins set. The noise drew attention.";
      if (won) {
        // The lid creaks open and you dig through the crate.
        sfx("rustyHinges", { delay: 200 });
        sfx("cardboardBox", { delay: 700 });
      } else {
        sfx("glassBreak");
        sfx("zombieSpotted", { delay: 400 }); // the noise got you spotted
      }
      showBanner(o.arena, won, summary);
      o.done({ won: won, summary: summary, reward: reward });
    }

    // The controller game.js uses: start() when the player presses Start,
    // stop() if they auto-resolve instead.
    return {
      start: function () {
        running = true;
        pins.forEach(function (p) {
          p.disabled = false;
        });
        document.addEventListener("keydown", onKey);
        pins[0].focus();
        clock.start();
      },
      stop: stop,
    };
  }
  // #endregion [S3] Lockpick Mini-game

  // #region [S4] Search Mini-game
  /* 
=============================================================== 
---------- Search minigame where players find hidden supplies ----------
=============================================================== 
*/

  // This function creates the Search minigame.
  function Search(o) {
    var COLS = 5,
      ROWS = 4;
    var T = tune("search");
    var hidden = T.hidden;
    var need = byDifficulty(o.difficulty, T.need);
    var searchesMax = byDifficulty(o.difficulty, T.searches);
    var searches = searchesMax;
    // Zombies hide in the room too. Opening one costs an extra search, and each
    // bite hurts a survivor after the mini-game (game.js applies the damage).
    var zombieCount = byDifficulty(o.difficulty, T.zombies);
    var biteDamage = byDifficulty(o.difficulty, T.biteDamage);
    var biteSearchCost = T.biteSearchCost; // extra searches lost fighting a zombie off
    var order = shuffle(
      o.rng,
      Array.apply(null, Array(COLS * ROWS)).map(function (_, i) {
        return i;
      }),
    );
    var spots = order.slice(0, hidden);
    var zombieSpots = order.slice(hidden, hidden + zombieCount);
    var loot = {}; // tile index -> resource id
    spots.forEach(function (i) {
      loot[i] = pick(o.rng, RES_IDS);
    });
    var zombieAt = {}; // tile index -> true
    zombieSpots.forEach(function (i) {
      zombieAt[i] = true;
    });
    var found = [],
      bitten = [],
      running = false;
    // What finding each supply sounds like (stacked on the rummaging).
    var LOOT_SOUNDS = {
      food: "canJiggle",
      water: "canDrop",
      materials: "rubbish",
      medicine: "pillCap",
      ammo: "reload",
    };

    o.arena.className = "mg-canvas mg-search";
    partsOn(o.arena, ["search-tile", "search-floor"]);
    o.arena.innerHTML =
      '<div class="mg-grid" role="group" aria-label="Places to search" style="grid-template-columns:repeat(' +
      COLS +
      ',1fr)">' +
      Array.apply(null, Array(COLS * ROWS))
        .map(function (_, i) {
          var r = Math.floor(i / COLS) + 1,
            c = (i % COLS) + 1;
          return (
            '<button type="button" class="mg-tile" data-sound="none" data-tile="' +
            i +
            '" disabled aria-label="Row ' +
            r +
            ", column " +
            c +
            ', not searched">?</button>'
          );
        })
        .join("") +
      "</div>" +
      '<p class="mg-msg" aria-live="polite">Empty spots show how many supplies are hidden next to them, and 🧟 warns of zombies close by. Find ' +
      need +
      " of " +
      hidden +
      " and watch out for " +
      zombieCount +
      " zombie" +
      (zombieCount === 1 ? "" : "s") +
      ".</p>";

    var tiles = Array.prototype.slice.call(
      o.arena.querySelectorAll(".mg-tile"),
    );
    var msg = o.arena.querySelector(".mg-msg");

    // This function updates the UI with the current number of supplies found and the number of searches left.
    function stats() {
      o.ui.statA("Found", found.length + "/" + hidden);
      o.ui.statB(
        "Searches left",
        (searches / searchesMax) * 100,
        String(searches).padStart(2, "0"),
      );
    }
    stats();

    var clock = makeClock(T.seconds, o.ui, function () {
      finish();
    });

    // This function counts how many hidden supplies are adjacent to a given tile index.
    function nearby(i) {
      var r = Math.floor(i / COLS),
        c = i % COLS,
        n = 0;
      for (var dr = -1; dr <= 1; dr++)
        for (var dc = -1; dc <= 1; dc++) {
          if (!dr && !dc) continue;
          var rr = r + dr,
            cc = c + dc;
          if (rr < 0 || rr >= ROWS || cc < 0 || cc >= COLS) continue;
          if (loot[rr * COLS + cc] && found.indexOf(rr * COLS + cc) === -1) n++;
        }
      return n;
    }

    // This function counts how many zombies that haven't been found yet are next to a tile.
    function nearbyZombies(i) {
      var r = Math.floor(i / COLS),
        c = i % COLS,
        n = 0;
      for (var dr = -1; dr <= 1; dr++)
        for (var dc = -1; dc <= 1; dc++) {
          if (!dr && !dc) continue;
          var rr = r + dr,
            cc = c + dc;
          if (rr < 0 || rr >= ROWS || cc < 0 || cc >= COLS) continue;
          var k = rr * COLS + cc;
          if (zombieAt[k] && bitten.indexOf(k) === -1) n++;
        }
      return n;
    }

    // Refreshes the clues on every opened empty tile (they change as things are found).
    function relabel() {
      tiles.forEach(function (t, n) {
        if (t.classList.contains("open") && !loot[n] && !zombieAt[n]) label(n);
      });
    }

    // This function handles the logic for searching a tile, revealing whether it contains loot or is empty, and updating the game state accordingly.
    function searchTile(i) {
      if (!running || searches <= 0) return;
      var t = tiles[i];
      if (t.classList.contains("open")) return;
      searches -= 1;
      t.classList.add("open");
      var where = t.getAttribute("aria-label").replace(", not searched", "");
      if (zombieAt[i]) {
        bitten.push(i);
        searches = Math.max(0, searches - biteSearchCost);
        t.classList.add("zombie");
        // A scream, the bite, and a swing to fight it off, all at once.
        sfx("zombieScream");
        sfx("zombieAttack", { delay: 200, volume: 0.8 });
        sfx("swing", { delay: 450 });
        t.innerHTML = '<span aria-hidden="true">' + zombieHtml() + "</span>";
        t.setAttribute("aria-label", where + ", a zombie");
        msg.textContent =
          "A zombie! You fought it off, but someone was bitten (-" +
          biteDamage +
          " health, -" +
          biteSearchCost +
          " search).";
        relabel();
      } else if (loot[i]) {
        found.push(i);
        t.classList.add("loot");
        rummage();
        sfx(LOOT_SOUNDS[loot[i]], { delay: 300 });
        t.innerHTML =
          '<img src="assets/icons/resources/' +
          loot[i] +
          '.png" alt="" width="28" height="28">';
        t.setAttribute("aria-label", where + ", found " + RES_LABEL[loot[i]]);
        msg.textContent = "Found " + RES_LABEL[loot[i]].toLowerCase() + "!";
        // Numbers count supplies still hidden, so refresh the open empty tiles.
        relabel();
      } else {
        rummage();
        label(i);
        var n = nearby(i),
          nz = nearbyZombies(i);
        msg.textContent =
          (n === 0
            ? "Nothing here, and no supplies next to it."
            : "Nothing here, but " +
              n +
              " supply" +
              (n === 1 ? " is" : " are") +
              " hidden next to it.") +
          (nz
            ? " You can hear " +
              nz +
              " zombie" +
              (nz === 1 ? "" : "s") +
              " close by."
            : "");
      }
      stats();
      if (found.length === hidden || searches === 0) finish();
    }

    // Searching a new spot cuts off the last spot's rummaging instead of stacking it.
    function rummage() {
      sfx("rummage", { channel: "searching", replace: true, fade: 150 });
    }

    // This function updates the label and text content of a tile to show how many hidden supplies are adjacent to it.
    function label(i) {
      var t = tiles[i],
        n = nearby(i),
        nz = nearbyZombies(i);
      var where = t.getAttribute("aria-label").split(",").slice(0, 2).join(",");
      t.innerHTML =
        '<span class="mg-clue">' +
        (n ? String(n) : "·") +
        (nz ? ' <span class="mg-growl">🧟' + nz + "</span>" : "") +
        "</span>";
      t.dataset.near = n;
      t.setAttribute(
        "aria-label",
        where +
          ", empty, " +
          n +
          " hidden nearby" +
          (nz ? ", " + nz + " zombie" + (nz === 1 ? "" : "s") + " nearby" : ""),
      );
    }

    o.arena.querySelector(".mg-grid").addEventListener("click", function (e) {
      var b = e.target.closest("[data-tile]");
      if (b) searchTile(Number(b.dataset.tile));
    });

    // Stops the clock and locks every tile.
    function stop() {
      running = false;
      clock.stop();
      tiles.forEach(function (t) {
        t.disabled = true;
      });
    }

    // This function finishes the game, showing a banner with the result and calling the done callback with the outcome.
    function finish() {
      if (!running) return;
      stop();
      // Show what was missed.
      spots.forEach(function (i) {
        if (found.indexOf(i) === -1) {
          tiles[i].classList.add("missed");
          tiles[i].innerHTML =
            '<img src="assets/icons/resources/' +
            loot[i] +
            '.png" alt="" width="28" height="28">';
        }
      });
      zombieSpots.forEach(function (i) {
        if (bitten.indexOf(i) === -1) {
          tiles[i].classList.add("zombie", "missed");
          tiles[i].innerHTML =
            '<span aria-hidden="true">' + zombieHtml() + "</span>";
        }
      });
      var won = found.length >= need;
      if (!won) sfx("zombieSpotted", { delay: 300 }); // spotted: the dead caught up
      var reward = {};
      found.forEach(function (i) {
        addReward(reward, loot[i], rollPair(o.rng, T.perFind));
      });
      var summary =
        (found.length
          ? "You found " + describe(reward) + "."
          : "You found nothing.") +
        (won ? "" : " Not enough before the dead caught up.") +
        (bitten.length
          ? " Bitten " +
            bitten.length +
            " time" +
            (bitten.length === 1 ? "" : "s") +
            "."
          : "");
      showBanner(o.arena, won, summary);
      o.done({
        won: won,
        summary: summary,
        reward: reward,
        bites: bitten.length,
        biteDamage: biteDamage,
      });
    }

    // The controller game.js uses: start() when the player presses Start,
    // stop() if they auto-resolve instead.
    return {
      start: function () {
        running = true;
        tiles.forEach(function (t) {
          t.disabled = false;
        });
        tiles[0].focus();
        clock.start();
      },
      stop: stop,
    };
  }

  // This function describes the reward obtained from a minigame, returning a human-readable string.
  function describe(reward) {
    var parts = Object.keys(reward)
      .filter(function (k) {
        return reward[k] > 0;
      })
      .map(function (k) {
        return reward[k] + " " + RES_LABEL[k].toLowerCase();
      });
    if (!parts.length) return "nothing";
    if (parts.length === 1) return parts[0];
    return parts.slice(0, -1).join(", ") + " and " + parts[parts.length - 1];
  }

  var GAMES = {
    Defense: Defense,
    Lockpick: Lockpick,
    Search: Search,
    Tally: Tally,
    Sneak: Sneak,
    Hotwire: Hotwire,
    Radio: Radio,
    Run: Run,
    Watch: Watch,
    Fish: Fish,
  };
  // #endregion [S4] Search Mini-game

  // #region [S5] Tally Mini-game
  /*
===============================================================
---------- Tally minigame where players carve the new day's mark at dawn ----------
===============================================================
A blade sweeps back and forth along a groove. Stop it inside the marked
spot (Space, Enter or a click) to carve a clean mark. Every fifth mark
slashes through the group, so its spot is smaller and the blade faster.
Running out of tries or time still carves the mark, just crooked.

opts.marks is the list of marks already on the wall (true = clean,
false = crooked) and opts.length is the run length in days.
The result adds mark (the new mark's number) and fifth (true for a slash).
*/
  function Tally(o) {
    var marks = (o.marks || []).slice();
    var n = marks.length; // index of the mark being carved
    var fifth = n % 5 === 4;
    var T = tune("tally");
    var zoneW = byDifficulty(o.difficulty, T.zone) * (fifth ? T.fifthZone : 1);
    var period =
      byDifficulty(o.difficulty, T.period) * (fifth ? T.fifthPeriod : 1); // ms for one sweep there and back
    // Slow on the first dawns, faster as the run goes on (rampStart to rampEnd).
    var progress = o.length > 1 ? Math.min(1, n / (o.length - 1)) : 0;
    period *=
      (T.rampStart || 1) + ((T.rampEnd || 1) - (T.rampStart || 1)) * progress;
    var seconds = T.seconds;
    var tries = T.tries;
    var running = false,
      cooling = false,
      raf = null,
      t0 = 0,
      x = 0;
    var zoneL = 0.1 + o.rng() * (0.8 - zoneW);

    o.arena.className = "mg-canvas mg-tally";
    partsOn(o.arena, [
      "tally-wall",
      "tally-groove",
      "tally-knife",
      "tally-mark",
      "tally-slash",
    ]);
    o.arena.innerHTML =
      '<div class="mg-tally-wall" aria-hidden="true">' +
      AT.tallyMarks(marks.concat([true])) +
      "</div>" +
      '<div class="mg-groove" aria-hidden="true">' +
      '<span class="mg-zone" style="left:' +
      zoneL * 100 +
      "%;width:" +
      zoneW * 100 +
      '%"></span><span class="mg-blade"></span></div>' +
      '<p class="mg-msg" aria-live="polite">' +
      (fifth
        ? "Fifth mark: slash through the group. The spot is smaller this time."
        : "Stop the blade over the marked spot.") +
      " Press Space or Enter, or click.</p>";

    var all = o.arena.querySelectorAll(".tally i");
    var newMark = all[all.length - 1];
    newMark.classList.add("ghost");
    var groove = o.arena.querySelector(".mg-groove");
    var blade = o.arena.querySelector(".mg-blade");
    var msg = o.arena.querySelector(".mg-msg");

    // Tries left, and how far through the run this mark takes the group.
    function stats() {
      o.ui.statA("Tries left", String(tries));
      o.ui.statB(
        "Tally",
        o.length ? ((n + 1) / o.length) * 100 : 0,
        n + 1 + (o.length ? " of " + o.length : ""),
      );
    }
    stats();

    var clock = makeClock(seconds, o.ui, function () {
      finish(false);
    });

    // Moves the blade: a steady sweep from one end of the groove to the other and back.
    function frame(now) {
      if (!running) return;
      var t = ((now - t0) % period) / period;
      x = t < 0.5 ? t * 2 : 2 - t * 2;
      blade.style.left = x * 100 + "%";
      raf = requestAnimationFrame(frame);
    }

    // One cut: inside the spot carves the mark, outside costs a try.
    function strike() {
      if (!running || cooling) return;
      if (x >= zoneL && x <= zoneL + zoneW) {
        finish(true);
        return;
      }
      tries -= 1;
      stats();
      sfx("swing");
      groove.classList.remove("slip");
      void groove.offsetWidth;
      groove.classList.add("slip");
      if (tries <= 0) {
        finish(false);
        return;
      }
      msg.textContent =
        "The blade skidded off the wall. " +
        tries +
        (tries === 1 ? " try" : " tries") +
        " left.";
      // A short pause so one held key can't spend every try at once.
      cooling = true;
      setTimeout(function () {
        cooling = false;
      }, 300);
    }

    o.arena.addEventListener("click", strike);
    // Space or Enter cuts.
    function onKey(e) {
      if (e.key === " " || e.key === "Enter") {
        e.preventDefault();
        if (!e.repeat) strike();
      }
    }

    // Stops the blade, the clock and the keys.
    function stop() {
      running = false;
      clock.stop();
      cancelAnimationFrame(raf);
      document.removeEventListener("keydown", onKey);
    }

    // Carves the mark (clean or crooked), shows the result and hands it to game.js.
    function finish(won) {
      if (!running) return;
      stop();
      newMark.classList.remove("ghost");
      newMark.classList.add("fresh");
      if (!won) newMark.classList.add("crooked");
      sfx("tally");
      if (!won) sfx("rustyMetal", { delay: 250 });
      var summary = won
        ? fifth
          ? "Five down. The slash cuts clean through the group: tally " +
            (n + 1) +
            "."
          : "A clean mark. Tally " + (n + 1) + " is on the wall."
        : "The blade slipped. Tally " + (n + 1) + " came out crooked.";
      showBanner(o.arena, won, summary);
      o.done({
        won: won,
        summary: summary,
        reward: {},
        mark: n + 1,
        fifth: fifth,
      });
    }

    // The controller game.js uses: start() when the player presses Start,
    // stop() if they auto-resolve instead.
    return {
      start: function () {
        running = true;
        t0 = performance.now();
        clock.start();
        document.addEventListener("keydown", onKey);
        raf = requestAnimationFrame(frame);
      },
      stop: stop,
    };
  }
  // #endregion [S5] Tally Mini-game

  // #region [S6] Sneak Mini-game
  /*
===============================================================
---------- Sneak minigame where players cross a street past the dead ----------
===============================================================
The street is a grid of squares. You start bottom-left and the way out is
top-right. The walkers stand still and all turn together on a beat. Each one
sees a cone of squares in front of it; cars and rubble block the way and
the view. Shaded squares are what they see now, dashed squares where they'll
look after the next turn. Each time you're seen the noise meter fills; full,
and the street wakes up.

Every layout is checked before it's used: there is always a way across, and
it always needs some timing (no route that avoids every cone at every turn).
*/
  // Builds a street: where the cars and rubble are, where the walkers stand and
  // which way they turn, and which squares they see on each of the 4 beats.
  function sneakLayout(rng, COLS, ROWS, walkersN, blocksN, sight) {
    var N = COLS * ROWS,
      START = (ROWS - 1) * COLS,
      EXIT = COLS - 1;
    function rc(i) {
      return [Math.floor(i / COLS), i % COLS];
    }
    function dist(a, b) {
      var A = rc(a),
        B = rc(b);
      return Math.abs(A[0] - B[0]) + Math.abs(A[1] - B[1]);
    }
    // Squares one walker sees when facing dir (0 up, 1 right, 2 down, 3 left).
    // The cone widens by one square each side every two squares.
    function cone(at, dir, blocked, out) {
      var p = rc(at),
        sr = DIR_R[(dir + 1) % 4],
        sc = DIR_C[(dir + 1) % 4];
      for (var off = -sight; off <= sight; off++) {
        for (var d = 1; d <= sight; d++) {
          if (Math.abs(off) > Math.floor(d / 2)) continue;
          var r = p[0] + DIR_R[dir] * d + sr * off,
            c = p[1] + DIR_C[dir] * d + sc * off;
          if (r < 0 || r >= ROWS || c < 0 || c >= COLS) break;
          var k = r * COLS + c;
          if (blocked[k]) break;
          // Off to the side, the square diagonally behind must be clear too.
          if (off) {
            var back = off - (off > 0 ? 1 : -1),
              br = p[0] + DIR_R[dir] * (d - 1) + sr * back,
              bc = p[1] + DIR_C[dir] * (d - 1) + sc * back;
            if (blocked[br * COLS + bc]) break;
          }
          out[k] = true;
        }
      }
    }
    // Can you get from START to EXIT, moving only through squares nobody is
    // looking at? Each state is (square, beat); you can move while a beat
    // lasts or wait for the next one where you stand.
    function crossable(seen, walkerAt, blocked, ignoreBeats) {
      var vis = {},
        q = [[START, 0]];
      vis[START * 4] = true;
      while (q.length) {
        var cur = q.shift(),
          at = cur[0],
          p = cur[1];
        if (at === EXIT) return true;
        var A = rc(at);
        for (var d = 0; d < 4; d++) {
          var r = A[0] + DIR_R[d],
            c = A[1] + DIR_C[d];
          if (r < 0 || r >= ROWS || c < 0 || c >= COLS) continue;
          var n = r * COLS + c;
          if (blocked[n] || walkerAt[n]) continue;
          var watched = ignoreBeats
            ? seen[0][n] || seen[1][n] || seen[2][n] || seen[3][n]
            : seen[p][n];
          if (watched || vis[n * 4 + p]) continue;
          vis[n * 4 + p] = true;
          q.push([n, p]);
        }
        if (!ignoreBeats) {
          var np = (p + 1) % 4;
          if (!seen[np][at] && !vis[at * 4 + np]) {
            vis[at * 4 + np] = true;
            q.push([at, np]);
          }
        }
      }
      return false;
    }
    var last = null;
    for (var tries = 0; tries < 300; tries++) {
      // After many tries, one walker fewer (a very crowded street).
      var want = tries < 200 ? walkersN : Math.max(1, walkersN - 1);
      var blocked = {},
        walkerAt = {},
        walkers = [];
      var spots = shuffle(rng, range(N));
      var placed = 0;
      spots.forEach(function (i) {
        if (placed >= blocksN) return;
        if (dist(i, START) <= 1 || dist(i, EXIT) <= 1) return;
        blocked[i] = true;
        placed += 1;
      });
      spots.forEach(function (i) {
        if (walkers.length >= want) return;
        if (
          blocked[i] ||
          walkerAt[i] ||
          dist(i, START) < 3 ||
          dist(i, EXIT) < 2
        )
          return;
        var d = randInt(rng, 0, 3);
        var sweep = rng() < 0.4; // looks back and forth instead of turning round
        var spin = rng() < 0.5 ? 1 : 3; // clockwise or anticlockwise
        var dirs = sweep
          ? [d, (d + 2) % 4, d, (d + 2) % 4]
          : [d, (d + spin) % 4, (d + spin * 2) % 4, (d + spin * 3) % 4];
        walkerAt[i] = true;
        walkers.push({ at: i, dirs: dirs });
      });
      var seen = [{}, {}, {}, {}];
      walkers.forEach(function (w) {
        for (var p = 0; p < 4; p++) cone(w.at, w.dirs[p], blocked, seen[p]);
      });
      last = {
        blocked: blocked,
        walkerAt: walkerAt,
        walkers: walkers,
        seen: seen,
      };
      // The start is always safe, there's a way across, and it needs timing.
      if (seen[0][START] || seen[1][START] || seen[2][START] || seen[3][START])
        continue;
      if (!crossable(seen, walkerAt, blocked, false)) continue;
      if (tries < 250 && crossable(seen, walkerAt, blocked, true)) continue;
      return last;
    }
    return last;
  }

  function Sneak(o) {
    var T = tune("sneak");
    var COLS = byDifficulty(o.difficulty, T.cols);
    var ROWS = byDifficulty(o.difficulty, T.rows);
    var beatMs = byDifficulty(o.difficulty, T.beatMs);
    var spottedMax = byDifficulty(o.difficulty, T.spotted);
    var seconds = byDifficulty(o.difficulty, T.seconds);
    var START = (ROWS - 1) * COLS,
      EXIT = COLS - 1;
    var L = sneakLayout(
      o.rng,
      COLS,
      ROWS,
      byDifficulty(o.difficulty, T.walkers),
      byDifficulty(o.difficulty, T.blocks),
      byDifficulty(o.difficulty, T.sight),
    );
    var you = START,
      beat = 0,
      spotted = 0,
      safeBeat = -1, // the beat you were last seen on (so one look counts once)
      nextStep = 0,
      running = false,
      beatTimer = null;
    var startDist = COLS - 1 + (ROWS - 1);

    // Drawn as one SVG, 10 units to a square, so it fits any arena size.
    o.arena.className = "mg-canvas mg-sneak";
    partsOn(o.arena, ["sneak-street"]);
    var svg =
      '<svg class="mg-board" viewBox="0 0 ' +
      COLS * 10 +
      " " +
      ROWS * 10 +
      '" role="img" aria-label="A street ' +
      COLS +
      " squares wide and " +
      ROWS +
      ' deep. You start bottom left; the way out is top right.">';
    if (partReady("sneak-street"))
      svg += partSvg("sneak-street", 0, 0, COLS * 10, ROWS * 10, "", "slice");
    for (var i = 0; i < COLS * ROWS; i++) {
      svg +=
        '<rect class="mg-cell' +
        (L.blocked[i] ? " block" : "") +
        (i === EXIT ? " exit" : "") +
        '" data-i="' +
        i +
        '" x="' +
        ((i % COLS) * 10 + 0.4) +
        '" y="' +
        (Math.floor(i / COLS) * 10 + 0.4) +
        '" width="9.2" height="9.2" rx="1.2"/>';
    }
    // Cars and rubble on the blocked squares, taking turns (car if only one is there).
    var carArt = partReady("sneak-car"),
      rubbleArt = partReady("sneak-rubble");
    for (var bi = 0; bi < COLS * ROWS; bi++) {
      if (!L.blocked[bi] || !(carArt || rubbleArt)) continue;
      var useCar =
        carArt && (!rubbleArt || ((bi % COLS) + Math.floor(bi / COLS)) % 2 === 0);
      svg += partSvg(
        useCar ? "sneak-car" : "sneak-rubble",
        (bi % COLS) * 10 + 0.4,
        Math.floor(bi / COLS) * 10 + 0.4,
        9.2,
        9.2,
        'class="mg-block-art"',
      );
    }
    svg +=
      '<text class="mg-exit-label" x="' +
      ((COLS - 1) * 10 + 5) +
      '" y="6.2" text-anchor="middle">EXIT</text>';
    L.walkers.forEach(function (w, n) {
      var x = (w.at % COLS) * 10 + 5,
        y = Math.floor(w.at / COLS) * 10 + 5;
      w.deg = w.dirs[0] * 90;
      svg +=
        '<g class="mg-walker" transform="translate(' +
        x +
        " " +
        y +
        ')">' +
        '<path class="mg-facing" data-w="' +
        n +
        '" d="M0 -6.4 L-2.6 -3.6 L2.6 -3.6 Z" style="transform: rotate(' +
        w.deg +
        'deg)"/>' +
        '<circle class="mg-walker-disc" r="4.1"/>' +
        zombieSvg(-3.6, -4, 7.2, 8) +
        "</g>";
    });
    var youArt = partReady("sneak-you");
    svg +=
      '<g class="mg-you' +
      (youArt ? " has-art" : "") +
      '" style="transform: translate(' +
      5 +
      "px," +
      ((ROWS - 1) * 10 + 5) +
      'px)">' +
      (youArt
        ? '<circle r="4.4"/>' + partSvg("sneak-you", -4, -4, 8, 8)
        : '<circle r="3"/>') +
      "</g>";
    svg += "</svg>";
    o.arena.innerHTML =
      svg +
      '<p class="mg-msg" aria-live="polite">Move with the arrow keys or WASD, or click a square to step toward it. Dashed squares are where they look next.</p>';

    var board = o.arena.querySelector(".mg-board");
    var cells = Array.prototype.slice.call(board.querySelectorAll(".mg-cell"));
    var facing = Array.prototype.slice.call(
      board.querySelectorAll(".mg-facing"),
    );
    var youEl = board.querySelector(".mg-you");
    var msg = o.arena.querySelector(".mg-msg");

    function rowOf(i) {
      return Math.floor(i / COLS);
    }
    function colOf(i) {
      return i % COLS;
    }
    function left() {
      return rowOf(you) + (COLS - 1 - colOf(you));
    }
    function stats() {
      o.ui.statA("Seen", spotted + "/" + spottedMax);
      o.ui.statB(
        "Way out",
        ((startDist - left()) / startDist) * 100,
        left() + (left() === 1 ? " square" : " squares"),
      );
    }

    // Shades what the walkers see now and dashes what they'll see next.
    function draw() {
      var now = L.seen[beat],
        next = L.seen[(beat + 1) % 4];
      cells.forEach(function (c, n) {
        c.classList.toggle("seen", Boolean(now[n]));
        c.classList.toggle("warn", Boolean(next[n]) && !now[n]);
      });
      youEl.style.transform =
        "translate(" +
        (colOf(you) * 10 + 5) +
        "px," +
        (rowOf(you) * 10 + 5) +
        "px)";
      youEl.classList.toggle("exposed", Boolean(now[you]));
    }
    draw();
    stats();

    var clock = makeClock(seconds, o.ui, function () {
      finish(false, "time");
    });

    // Is a square open to step into?
    function open(n) {
      return !L.blocked[n] && !L.walkerAt[n];
    }
    function stepTo(d) {
      var r = rowOf(you) + DIR_R[d],
        c = colOf(you) + DIR_C[d];
      if (r < 0 || r >= ROWS || c < 0 || c >= COLS) return -1;
      var n = r * COLS + c;
      return open(n) ? n : -1;
    }
    function move(d) {
      if (!running) return;
      var now = performance.now();
      if (now < nextStep) return;
      var n = stepTo(d);
      if (n === -1) return;
      you = n;
      nextStep = now + T.stepMs;
      sfx("carefulWalking", {
        channel: "searching",
        replace: true,
        fade: 120,
        volume: 0.5,
      });
      draw();
      stats();
      if (you === EXIT) return finish(true);
      look();
    }
    // A click or tap steps one square toward it (the longer way first).
    function toward(i) {
      var dr = rowOf(i) - rowOf(you),
        dc = colOf(i) - colOf(you);
      if (!dr && !dc) return;
      var h = dc > 0 ? 1 : 3,
        v = dr > 0 ? 2 : 0;
      var first = Math.abs(dc) >= Math.abs(dr) ? h : v,
        second = first === h ? (dr ? v : -1) : dc ? h : -1;
      if (stepTo(first) === -1 && second !== -1) move(second);
      else move(first);
    }
    // Checks whether anyone is looking at you right now.
    function look() {
      if (!running || safeBeat === beat || !L.seen[beat][you]) return;
      safeBeat = beat;
      spotted += 1;
      sfx("zombieSpotted", { gap: 500 });
      o.arena.classList.remove("hit");
      void o.arena.offsetWidth;
      o.arena.classList.add("hit");
      stats();
      if (spotted >= spottedMax) return finish(false, "seen");
      msg.textContent =
        "One of them saw you! Get out of sight before they turn again (" +
        (spottedMax - spotted) +
        " more and you're caught).";
    }
    // Every walker turns to its next direction.
    function turn() {
      beat = (beat + 1) % 4;
      safeBeat = -1;
      L.walkers.forEach(function (w, n) {
        var from = w.dirs[(beat + 3) % 4],
          to = w.dirs[beat],
          step = (to - from + 4) % 4;
        w.deg += step === 3 ? -90 : step * 90;
        facing[n].style.transform = "rotate(" + w.deg + "deg)";
      });
      if (Math.random() < 0.25) sfx("zombieGroan", { gap: 2500, volume: 0.4 });
      draw();
      look();
    }

    board.addEventListener("pointerdown", function (e) {
      var c = e.target.closest("[data-i]");
      if (!c) return;
      e.preventDefault();
      toward(Number(c.dataset.i));
    });
    var KEYS = {
      ArrowUp: 0,
      w: 0,
      W: 0,
      ArrowRight: 1,
      d: 1,
      D: 1,
      ArrowDown: 2,
      s: 2,
      S: 2,
      ArrowLeft: 3,
      a: 3,
      A: 3,
    };
    function onKey(e) {
      if (!(e.key in KEYS)) return;
      e.preventDefault();
      move(KEYS[e.key]);
    }

    function stop() {
      running = false;
      clock.stop();
      clearInterval(beatTimer);
      document.removeEventListener("keydown", onKey);
    }
    function finish(won, why) {
      if (!running) return;
      stop();
      var summary = won
        ? "You slipped across the street" +
          (spotted
            ? ", though they saw you " +
              (spotted === 1 ? "once" : spotted + " times")
            : " without a sound") +
          "."
        : why === "seen"
          ? "They saw you. The whole street turned your way and you had to run for it."
          : "Time ran out. The street filled up around you and you had to back off.";
      if (won) {
        sfx("doorOpen");
        sfx("doorClose", { delay: 700 });
      } else {
        sfx("zombieShout");
        sfx("zombieScream", { delay: 350 });
      }
      showBanner(o.arena, won, summary);
      o.done({ won: won, summary: summary, reward: {} });
    }

    return {
      start: function () {
        running = true;
        document.addEventListener("keydown", onKey);
        clock.start();
        beatTimer = setInterval(turn, beatMs);
      },
      stop: stop,
    };
  }
  // #endregion [S6] Sneak Mini-game

  // #region [S7] Hotwire Mini-game
  /*
===============================================================
---------- Hotwire minigame where players turn wire tiles to join a circuit ----------
===============================================================
A grid of wire tiles sits between a battery (left) and a motor (right).
Click a tile to turn it a quarter turn (right-click or Shift turns it back).
Power flows from the battery through every joined tile and glows. Join the
battery to the motor to win. Frayed tiles short out when power reaches
them: each short costs time, and too many kill the battery.

Keyboard: arrow keys move the frame, Space or Enter turns the tile, Q turns
it back.
*/
  var BITS = [1, 2, 4, 8]; // the side a wire leaves by: up, right, down, left
  // Turns a tile's wires a quarter turn clockwise, `turns` times.
  function turnBits(m, turns) {
    turns = ((turns % 4) + 4) % 4;
    for (var i = 0; i < turns; i++) m = ((m << 1) | (m >> 3)) & 15;
    return m;
  }
  function oppositeBit(b) {
    return b === 1 ? 4 : b === 4 ? 1 : b === 2 ? 8 : 2;
  }
  // Wire pictures, each drawn one way round and turned to fit the tile:
  // end (right), straight (left-right), bend (right-down), tee (right, down,
  // left), cross (all four).
  var WIRE_ART = [
    [2, "hotwire-end"],
    [10, "hotwire-straight"],
    [6, "hotwire-bend"],
    [14, "hotwire-tee"],
    [15, "hotwire-cross"],
  ];
  // The picture for a tile's wires, or "" to keep the drawn wires.
  function wireArt(m) {
    for (var s = 0; s < WIRE_ART.length; s++) {
      if (!partReady(WIRE_ART[s][1])) continue;
      for (var k = 0; k < 4; k++)
        if (turnBits(WIRE_ART[s][0], k) === m)
          return partSvg(
            WIRE_ART[s][1],
            -5,
            -5,
            10,
            10,
            'transform="rotate(' + k * 90 + ')"',
          );
    }
    return "";
  }

  function Hotwire(o) {
    var T = tune("hotwire");
    var COLS = byDifficulty(o.difficulty, T.cols),
      ROWS = byDifficulty(o.difficulty, T.rows);
    var shortsMax = byDifficulty(o.difficulty, T.shorts);
    var shortSeconds = byDifficulty(o.difficulty, T.shortSeconds);
    var seconds = byDifficulty(o.difficulty, T.seconds);
    var N = COLS * ROWS;
    var startRow = randInt(o.rng, 0, ROWS - 1),
      endRow = randInt(o.rng, 0, ROWS - 1);
    var START = startRow * COLS,
      END = endRow * COLS + COLS - 1;

    // One working route, found by wandering from the battery to the motor
    // (heading left is tried last, so it drifts the right way).
    var path = [],
      visited = {};
    (function walk(i) {
      visited[i] = true;
      path.push(i);
      if (i === END) return true;
      var dirs = shuffle(o.rng, [0, 1, 2]).concat([3]);
      for (var k = 0; k < 4; k++) {
        var r = Math.floor(i / COLS) + DIR_R[dirs[k]],
          c = (i % COLS) + DIR_C[dirs[k]];
        if (r < 0 || r >= ROWS || c < 0 || c >= COLS) continue;
        var n = r * COLS + c;
        if (!visited[n] && walk(n)) return true;
      }
      path.pop();
      return false;
    })(START);
    function dirBetween(a, b) {
      var dr = Math.floor(b / COLS) - Math.floor(a / COLS),
        dc = (b % COLS) - (a % COLS);
      return dr < 0 ? 0 : dc > 0 ? 1 : dr > 0 ? 2 : 3;
    }
    // Each tile's wires as it should sit: route tiles join their neighbours on
    // the route; the rest are spare straights, corners and T-pieces.
    var base = [],
      onPath = {};
    path.forEach(function (i, k) {
      onPath[i] = true;
      var a = k === 0 ? 8 : BITS[dirBetween(i, path[k - 1])];
      var b = k === path.length - 1 ? 2 : BITS[dirBetween(i, path[k + 1])];
      base[i] = a | b;
    });
    var spare = range(N).filter(function (i) {
      return !onPath[i];
    });
    spare.forEach(function (i) {
      base[i] = pick(o.rng, [5, 5, 3, 3, 7]);
    });
    var frayed = {};
    shuffle(o.rng, spare)
      .slice(0, byDifficulty(o.difficulty, T.frayed))
      .forEach(function (i) {
        frayed[i] = true;
      });
    // Scramble every tile.
    var turns = range(N).map(function () {
      return randInt(o.rng, 0, 3);
    });
    function wires(i) {
      return turnBits(base[i], turns[i]);
    }

    // Every tile joined to the battery right now.
    function powered() {
      var on = {};
      if (!(wires(START) & 8)) return on;
      var q = [START];
      on[START] = true;
      while (q.length) {
        var i = q.shift(),
          m = wires(i);
        for (var d = 0; d < 4; d++) {
          if (!(m & BITS[d])) continue;
          var r = Math.floor(i / COLS) + DIR_R[d],
            c = (i % COLS) + DIR_C[d];
          if (r < 0 || r >= ROWS || c < 0 || c >= COLS) continue;
          var n = r * COLS + c;
          if (!on[n] && wires(n) & oppositeBit(BITS[d])) {
            on[n] = true;
            q.push(n);
          }
        }
      }
      return on;
    }
    function solved(on) {
      return Boolean(on[END]) && Boolean(wires(END) & 2);
    }
    // Never start already solved.
    for (var guard = 0; guard < 4 && solved(powered()); guard++)
      turns[START] += 1;

    var shorts = 0,
      running = false,
      cursor = START,
      live = powered();

    // One SVG, 10 units to a tile, with a column each side for the battery and motor.
    o.arena.className = "mg-canvas mg-hotwire";
    var W = (COLS + 2) * 10,
      H = ROWS * 10;
    var EDGE = ["M0 0V-5", "M0 0H5", "M0 0V5", "M0 0H-5"];
    var svg =
      '<svg class="mg-board" viewBox="0 0 ' +
      W +
      " " +
      H +
      '" role="img" aria-label="Wire tiles between a battery on the left and a motor on the right">' +
      '<g class="mg-batt" transform="translate(5 ' +
      (startRow * 10 + 5) +
      ')">' +
      (partReady("hotwire-battery")
        ? partSvg("hotwire-battery", -4.8, -4.8, 9.6, 9.6)
        : '<rect x="-4" y="-3" width="7" height="6" rx="1"/><path d="M3 0H5"/><text y="1" text-anchor="middle">BATT</text>') +
      "</g>" +
      '<g class="mg-motor" transform="translate(' +
      (W - 5) +
      " " +
      (endRow * 10 + 5) +
      ')">' +
      (partReady("hotwire-motor")
        ? partSvg("hotwire-motor", -4.8, -4.8, 9.6, 9.6)
        : '<rect x="-3" y="-3" width="7" height="6" rx="1"/><path d="M-5 0H-3"/><text x="0.5" y="1" text-anchor="middle">MOTOR</text>') +
      "</g>";
    for (var i = 0; i < N; i++) {
      var d = "";
      for (var b = 0; b < 4; b++) if (base[i] & BITS[b]) d += EDGE[b];
      var art = wireArt(base[i]);
      svg +=
        '<g class="mg-wire' +
        (frayed[i] ? " frayed" : "") +
        '" data-i="' +
        i +
        '" transform="translate(' +
        ((i % COLS) * 10 + 15) +
        " " +
        (Math.floor(i / COLS) * 10 + 5) +
        ')">' +
        '<rect class="mg-wire-bg" x="-4.6" y="-4.6" width="9.2" height="9.2" rx="1"/>' +
        '<g class="mg-wire-turn" style="transform: rotate(' +
        turns[i] * 90 +
        'deg)">' +
        (art || '<path d="' + d + '"/><circle r="0.9"/>') +
        "</g>" +
        (frayed[i]
          ? '<path class="mg-fray" d="M2.6 -4.2 L1.4 -2.6 H2.8 L1.6 -1"/>'
          : "") +
        "</g>";
    }
    svg +=
      '<rect class="mg-cursor" x="0" y="0" width="9.8" height="9.8" rx="1.4"/></svg>';
    o.arena.innerHTML =
      svg +
      '<p class="mg-msg" aria-live="polite">Click a tile to turn it (right-click turns it back). Keyboard: arrow keys and Space.</p>';

    var board = o.arena.querySelector(".mg-board");
    var tiles = Array.prototype.slice.call(board.querySelectorAll(".mg-wire"));
    var spins = tiles.map(function (t) {
      return t.querySelector(".mg-wire-turn");
    });
    var cursorEl = board.querySelector(".mg-cursor");
    var msg = o.arena.querySelector(".mg-msg");

    function draw() {
      tiles.forEach(function (t, n) {
        t.classList.toggle("live", Boolean(live[n]));
      });
      board.querySelector(".mg-motor").classList.toggle("live", solved(live));
      cursorEl.setAttribute("x", (cursor % COLS) * 10 + 10.1);
      cursorEl.setAttribute("y", Math.floor(cursor / COLS) * 10 + 0.1);
    }
    function stats() {
      var reached = path.filter(function (i) {
        return live[i];
      }).length;
      o.ui.statA("Shorts", shorts + "/" + shortsMax);
      o.ui.statB(
        "Power",
        (reached / path.length) * 100,
        Math.round((reached / path.length) * 100) + "%",
      );
    }
    draw();
    stats();

    var clock = makeClock(seconds, o.ui, function () {
      finish(false, "time");
    });

    function rotate(i, way) {
      if (!running) return;
      turns[i] += way;
      spins[i].style.transform = "rotate(" + turns[i] * 90 + "deg)";
      sfx("lightSwitch", { volume: 0.35 });
      var before = live;
      live = powered();
      // Power reaching a frayed tile it didn't reach before shorts it out.
      var sparked = Object.keys(frayed).filter(function (k) {
        return live[k] && !before[k];
      });
      draw();
      if (sparked.length) {
        shorts += 1;
        sparked.forEach(function (k) {
          var t = tiles[k];
          t.classList.remove("short");
          t.getBoundingClientRect();
          t.classList.add("short");
        });
        sfx("match");
        sfx("rustyMetal", { delay: 120, volume: 0.6 });
        clock.penalty(shortSeconds);
        stats();
        if (shorts >= shortsMax) return finish(false, "dead");
        msg.textContent =
          "Sparks! A frayed wire shorted out (−" +
          shortSeconds +
          " seconds). Turn it away from the power.";
      }
      stats();
      // The same turn can short a frayed tile and still finish the circuit.
      if (solved(live)) finish(true);
    }

    board.addEventListener("pointerdown", function (e) {
      var t = e.target.closest("[data-i]");
      if (!t) return;
      e.preventDefault();
      cursor = Number(t.dataset.i);
      rotate(cursor, e.button === 2 || e.shiftKey ? -1 : 1);
    });
    board.addEventListener("contextmenu", function (e) {
      e.preventDefault();
    });
    function onKey(e) {
      var k = e.key,
        r = Math.floor(cursor / COLS),
        c = cursor % COLS;
      if (k === "ArrowUp") r = Math.max(0, r - 1);
      else if (k === "ArrowDown") r = Math.min(ROWS - 1, r + 1);
      else if (k === "ArrowLeft") c = Math.max(0, c - 1);
      else if (k === "ArrowRight") c = Math.min(COLS - 1, c + 1);
      else if (k === " " || k === "Enter" || k === "e" || k === "E") {
        e.preventDefault();
        if (!e.repeat) rotate(cursor, e.shiftKey ? -1 : 1);
        return;
      } else if (k === "q" || k === "Q") {
        if (!e.repeat) rotate(cursor, -1);
        return;
      } else return;
      e.preventDefault();
      cursor = r * COLS + c;
      o.arena.classList.add("keys"); // shows the frame
      draw();
    }

    function stop() {
      running = false;
      clock.stop();
      document.removeEventListener("keydown", onKey);
    }
    function finish(won, why) {
      if (!running) return;
      stop();
      var summary = won
        ? "Sparks, a cough, and it caught. It's running" +
          (shorts
            ? " (after " + shorts + " short" + (shorts === 1 ? "" : "s") + ")."
            : ".")
        : why === "dead"
          ? "One short too many. The battery's dead."
          : "Time ran out before you could get it going.";
      if (won) sfx("generator", { volume: 0.8 });
      else sfx("generatorOff");
      showBanner(o.arena, won, summary);
      o.done({ won: won, summary: summary, reward: {} });
    }

    return {
      start: function () {
        running = true;
        document.addEventListener("keydown", onKey);
        clock.start();
      },
      stop: stop,
    };
  }
  // #endregion [S7] Hotwire Mini-game

  // #region [S8] Radio Mini-game
  /*
===============================================================
---------- Radio minigame where players tune in and decode a Morse message ----------
===============================================================
Two parts on one clock. First, turn the dial (drag it, or the arrow keys)
until the static clears, and hold it there to lock on. On Normal and Hard
the station wanders a little. Then decode the message one letter at a time:
find the current pattern on the code card and click it, or type the letter.
A wrong letter costs a few seconds.
*/
  var MORSE = {
    A: ".-",
    B: "-...",
    C: "-.-.",
    D: "-..",
    E: ".",
    F: "..-.",
    G: "--.",
    H: "....",
    I: "..",
    J: ".---",
    K: "-.-",
    L: ".-..",
    M: "--",
    N: "-.",
    O: "---",
    P: ".--.",
    Q: "--.-",
    R: ".-.",
    S: "...",
    T: "-",
    U: "..-",
    V: "...-",
    W: ".--",
    X: "-..-",
    Y: "-.--",
    Z: "--..",
  };
  // Messages by length. Rewrite freely: any word of 4, 5 or 6 capital letters.
  var RADIO_WORDS = {
    4: [
      "HELP",
      "FOOD",
      "SAFE",
      "RAIL",
      "ROOF",
      "WEST",
      "EAST",
      "MEDS",
      "AMMO",
      "DOCK",
      "GATE",
      "PARK",
    ],
    5: [
      "NORTH",
      "SOUTH",
      "WATER",
      "CACHE",
      "TRUCK",
      "RIVER",
      "TOWER",
      "DEPOT",
      "FERRY",
      "STORE",
    ],
    6: [
      "BRIDGE",
      "CONVOY",
      "SUPPLY",
      "CHURCH",
      "CLINIC",
      "CELLAR",
      "SCHOOL",
      "HANGAR",
    ],
  };
  // ".-" as it's shown (· −) and as a screen reader reads it (dot dash).
  function morseText(code) {
    return code.replace(/\./g, "·").replace(/-/g, "−").split("").join(" ");
  }
  function morseSaid(code) {
    return code.replace(/\./g, "dot ").replace(/-/g, "dash ").trim();
  }

  function Radio(o) {
    var T = tune("radio");
    var seconds = byDifficulty(o.difficulty, T.seconds);
    var tol = byDifficulty(o.difficulty, T.tolerance) * 10; // in tenths of a MHz, like the dial
    var holdMs = byDifficulty(o.difficulty, T.holdMs);
    var drift = byDifficulty(o.difficulty, T.drift) * 10;
    var wrongSeconds = byDifficulty(o.difficulty, T.wrongSeconds);
    var len = clamp(byDifficulty(o.difficulty, T.letters), 4, 6);
    var word = pick(o.rng, RADIO_WORDS[len]);
    var letters = word.split("").filter(function (l, i, a) {
      return a.indexOf(l) === i;
    });
    var decoys = shuffle(
      o.rng,
      Object.keys(MORSE).filter(function (l) {
        return letters.indexOf(l) === -1;
      }),
    ).slice(
      0,
      Math.max(0, byDifficulty(o.difficulty, T.card) - letters.length),
    );
    var card = letters.concat(decoys).sort();
    // Where the station is (88.0 to 108.0 MHz, kept in tenths) and where the dial starts.
    var target = 890 + o.rng() * 180;
    var dial =
      target > 980 ? 880 + randInt(o.rng, 0, 40) : 1080 - randInt(o.rng, 0, 40);
    var driftWay = o.rng() < 0.5 ? 1 : -1;
    var part = "tune",
      held = 0,
      signal = 0,
      at = 0, // letters decoded
      wrong = 0,
      running = false,
      raf = null,
      last = 0,
      staticLoop = null,
      staticBase = 0;

    o.arena.className = "mg-canvas mg-radio";
    partsOn(o.arena, ["radio-panel"]);
    var ticks = "";
    for (var f = 88; f <= 108; f++) {
      var x = 10 + (f - 88) * 9;
      ticks += '<path d="M' + x + " " + (f % 2 ? 26 : 22) + 'V30"/>';
      if (f % 4 === 0)
        ticks +=
          '<text x="' + x + '" y="18" text-anchor="middle">' + f + "</text>";
    }
    o.arena.innerHTML =
      '<div class="mg-radio-tune">' +
      '<svg class="mg-dial" viewBox="0 0 200 34" aria-hidden="true"><rect x="1" y="1" width="198" height="32" rx="4"/>' +
      (partReady("radio-dial")
        ? partSvg("radio-dial", 1, 1, 198, 32, "", "slice")
        : "") +
      ticks +
      '<path class="mg-needle" d="M0 3V31"/></svg>' +
      '<svg class="mg-wave" viewBox="0 0 200 30" preserveAspectRatio="none" aria-hidden="true"><path/></svg>' +
      '<label class="mg-tuner"><span>Tune <strong class="mg-freq"></strong> MHz</span>' +
      '<input type="range" min="880" max="1080" step="1" disabled aria-label="Radio dial"></label>' +
      "</div>" +
      '<div class="mg-radio-decode" hidden>' +
      '<div class="mg-morse" aria-hidden="true">' +
      word
        .split("")
        .map(function (l, n) {
          return '<span data-n="' + n + '">' + morseText(MORSE[l]) + "</span>";
        })
        .join("") +
      "</div>" +
      '<div class="mg-decoded" aria-hidden="true">' +
      word
        .split("")
        .map(function () {
          return "<span>?</span>";
        })
        .join("") +
      "</div>" +
      '<div class="mg-codecard" role="group" aria-label="Code card">' +
      card
        .map(function (l) {
          return (
            '<button type="button" data-sound="none" data-letter="' +
            l +
            '" disabled aria-label="' +
            l +
            ": " +
            morseSaid(MORSE[l]) +
            '">' +
            "<b>" +
            l +
            "</b><span>" +
            morseText(MORSE[l]) +
            "</span></button>"
          );
        })
        .join("") +
      "</div></div>" +
      '<p class="mg-msg" aria-live="polite">Turn the dial until the static clears, then hold it there.</p>';

    var tuneBox = o.arena.querySelector(".mg-radio-tune"),
      decodeBox = o.arena.querySelector(".mg-radio-decode"),
      input = o.arena.querySelector("input"),
      needle = o.arena.querySelector(".mg-needle"),
      wave = o.arena.querySelector(".mg-wave path"),
      freq = o.arena.querySelector(".mg-freq"),
      groups = Array.prototype.slice.call(
        o.arena.querySelectorAll(".mg-morse span"),
      ),
      boxes = Array.prototype.slice.call(
        o.arena.querySelectorAll(".mg-decoded span"),
      ),
      keys = Array.prototype.slice.call(
        o.arena.querySelectorAll(".mg-codecard button"),
      ),
      msg = o.arena.querySelector(".mg-msg");
    input.value = Math.round(dial);

    function stats() {
      if (part === "tune") {
        o.ui.statA("Signal", Math.round(signal * 100) + "%");
        o.ui.statB(
          "Lock",
          (held / holdMs) * 100,
          Math.round((held / holdMs) * 100) + "%",
        );
      } else {
        o.ui.statA("Letters", at + "/" + word.length);
        o.ui.statB(
          "Message",
          (at / word.length) * 100,
          wrong ? wrong + " wrong" : "clear",
        );
      }
    }
    function drawDial() {
      var v = Number(input.value);
      freq.textContent = (v / 10).toFixed(1);
      var x = 10 + ((v - 880) / 10) * 9;
      needle.setAttribute("transform", "translate(" + x + " 0)");
    }
    // The waveform: clean when tuned in, buried in noise when not.
    function drawWave(now) {
      var d = "";
      for (var x = 0; x <= 200; x += 4) {
        var y =
          15 +
          Math.sin(x / 7 + now / 140) * 6 * signal +
          (Math.random() - 0.5) * 22 * (1 - signal);
        d += (x ? "L" : "M") + x + " " + y.toFixed(1);
      }
      wave.setAttribute("d", d);
    }
    drawDial();
    drawWave(0);
    stats();

    var clock = makeClock(seconds, o.ui, function () {
      finish(false);
    });

    function frame(now) {
      if (!running || part !== "tune") return;
      var dt = Math.min(64, now - last);
      last = now;
      if (drift) {
        target += driftWay * drift * (dt / 1000);
        if (target < 885 || target > 1075) driftWay *= -1;
      }
      var off = Math.abs(Number(input.value) - target);
      signal = clamp(1 - off / 40, 0, 1);
      held = off <= tol ? held + dt : 0;
      if (staticLoop)
        staticLoop.volume = staticBase * (0.15 + 0.85 * (1 - signal));
      tuneBox.classList.toggle("close", off <= tol);
      drawWave(now);
      stats();
      if (held >= holdMs) return lockOn();
      raf = requestAnimationFrame(frame);
    }
    input.addEventListener("input", drawDial);

    // Locked on: the static drops away and the Morse comes through.
    function lockOn() {
      part = "decode";
      stopSfx(staticLoop, 300);
      staticLoop = null;
      sfx("click");
      input.disabled = true;
      tuneBox.hidden = true;
      decodeBox.hidden = false;
      keys.forEach(function (k) {
        k.disabled = false;
      });
      msg.textContent =
        "Got it! Match each pattern to the code card: click the letter or type it.";
      mark();
      stats();
    }
    function mark() {
      groups.forEach(function (g, n) {
        g.classList.toggle("cur", n === at);
        g.classList.toggle("done", n < at);
      });
    }
    function guess(l) {
      if (!running || part !== "decode") return;
      var btn = o.arena.querySelector('[data-letter="' + l + '"]');
      if (l === word[at]) {
        boxes[at].textContent = l;
        boxes[at].classList.add("got");
        at += 1;
        sfx("lockClick", { volume: 0.5 });
        mark();
        stats();
        if (at === word.length) return finish(true);
        msg.textContent = "“" + word.slice(0, at) + "…”";
      } else {
        wrong += 1;
        if (btn) {
          btn.classList.remove("wrong");
          void btn.offsetWidth;
          btn.classList.add("wrong");
        }
        var hiss = sfx("radioStatic", { volume: 0.5 });
        setTimeout(function () {
          stopSfx(hiss, 150);
        }, 350);
        clock.penalty(wrongSeconds);
        stats();
        msg.textContent =
          "Not that one: static (−" + wrongSeconds + " seconds).";
      }
    }
    o.arena
      .querySelector(".mg-codecard")
      .addEventListener("click", function (e) {
        var b = e.target.closest("[data-letter]");
        if (b) guess(b.dataset.letter);
      });
    function onKey(e) {
      if (part !== "decode" || e.ctrlKey || e.metaKey || e.altKey) return;
      var l = String(e.key || "").toUpperCase();
      if (l.length !== 1 || card.indexOf(l) === -1) return;
      e.preventDefault();
      if (!e.repeat) guess(l);
    }

    function stop() {
      running = false;
      clock.stop();
      cancelAnimationFrame(raf);
      stopSfx(staticLoop, 300);
      staticLoop = null;
      input.disabled = true;
      keys.forEach(function (k) {
        k.disabled = true;
      });
      document.removeEventListener("keydown", onKey);
    }
    function finish(won) {
      if (!running) return;
      stop();
      var summary = won
        ? "The message came through: “" +
          word +
          "”" +
          (wrong
            ? " (after " +
              wrong +
              " wrong letter" +
              (wrong === 1 ? "" : "s") +
              ")."
            : ".")
        : part === "tune"
          ? "You never found the station. The batteries gave out."
          : "The batteries gave out halfway through: “" +
            word.slice(0, at) +
            "…”";
      if (won) sfx("helloWoman", { delay: 200, volume: 0.7 });
      else sfx("lightSwitch");
      showBanner(o.arena, won, summary);
      o.done({
        won: won,
        summary: summary,
        reward: {},
        message: won ? word : "",
      });
    }

    return {
      start: function () {
        running = true;
        input.disabled = false;
        input.focus();
        staticLoop = sfx("radioStatic", { loop: true, volume: 0.6 });
        staticBase = staticLoop ? staticLoop.volume : 0;
        document.addEventListener("keydown", onKey);
        clock.start();
        last = performance.now();
        raf = requestAnimationFrame(frame);
      },
      stop: stop,
    };
  }
  // #endregion [S8] Radio Mini-game

  // #region [S9] Run Mini-game
  /*
===============================================================
---------- Run minigame where players dash for the shelter ahead of the horde ----------
===============================================================
Things come at you on the way home. Press the move shown over each one as
it reaches you: Jump (Space or ↑), Duck (↓ or S) or Shove (→ or D), or the
buttons under the street. A wrong or late move is a stumble and the horde
closes in; a move with nothing in reach winds you for a moment. Reach the
shelter before they catch you.

opts.chase is true when this follows a lost Search (game.js [S45]).
*/
  var RUN_MOVES = [
    {
      id: "jump",
      label: "Jump",
      key: "Space",
      keys: [" ", "ArrowUp", "w", "W"],
      things: ["a fence", "a parked car", "a dumpster", "a park bench"],
    },
    {
      id: "duck",
      label: "Duck",
      key: "↓",
      keys: ["ArrowDown", "s", "S"],
      things: ["a road sign", "a bus shelter roof"],
    },
    {
      id: "shove",
      label: "Shove",
      key: "→",
      keys: ["ArrowRight", "d", "D"],
      things: ["a walker", "a lurker", "one of the dead"],
    },
  ];
  var RUN_X = 26; // % across the street where the runner is
  // The picture for each thing in the way (the dead use zombie.png).
  // File names are from the first plan; the pictures are what's named here.
  var RUN_ART = {
    "a fence": "run-fence",
    "a parked car": "run-car-bonnet",
    "a dumpster": "run-bin",
    "a park bench": "run-pipe",
    "a road sign": "run-sign",
    "a bus shelter roof": "run-awning",
  };

  function Run(o) {
    var T = tune("run");
    var crossMs = byDifficulty(o.difficulty, T.crossMs);
    var spawnMs = byDifficulty(o.difficulty, T.spawnMs);
    var windowMs = byDifficulty(o.difficulty, T.windowMs);
    var gapMax = byDifficulty(o.difficulty, T.gap);
    var count = byDifficulty(o.difficulty, T.obstacles);
    // Everything in the way, worked out now so the run's seed stays the same.
    var t = 700,
      obstacles = [];
    for (var k = 0; k < count; k++) {
      var mv = pick(o.rng, RUN_MOVES);
      obstacles.push({
        move: mv,
        thing: pick(o.rng, mv.things),
        arrive: t + crossMs,
        done: false,
        el: null,
      });
      t += spawnMs * (0.8 + o.rng() * 0.4);
    }
    var homeAt = obstacles[obstacles.length - 1].arrive + 1100;
    var gap = gapMax,
      cleared = 0,
      resolved = 0,
      running = false,
      raf = null,
      t0 = 0,
      windedUntil = 0,
      lastPointer = 0,
      steps = null,
      chasers = null;

    o.arena.className = "mg-canvas mg-run";
    partsOn(o.arena, ["run-backdrop", "run-ground", "run-home"]);
    o.arena.innerHTML =
      '<div class="mg-run-street">' +
      '<div class="mg-run-ground" aria-hidden="true"></div>' +
      '<div class="mg-run-home" aria-hidden="true"><span>HOME</span></div>' +
      '<div class="mg-run-horde" aria-hidden="true">' +
      zombieHtml() +
      zombieHtml() +
      zombieHtml() +
      "</div>" +
      '<div class="mg-runner" aria-hidden="true">' +
      (partReady("run-runner")
        ? partHtml("run-runner")
        : '<svg viewBox="0 0 20 30"><circle cx="11" cy="5" r="3.4"/>' +
          '<path d="M10 9 L8 18 M8 18 L3 24 M8 18 L13 23 L12 29 M9.5 12 L15 15 M9.5 12 L4 13"/></svg>') +
      "</div>" +
      "</div>" +
      '<div class="mg-run-moves">' +
      RUN_MOVES.map(function (m) {
        return (
          '<button type="button" class="btn" data-sound="none" data-move="' +
          m.id +
          '" disabled>' +
          m.label +
          ' <kbd class="mg-key">' +
          m.key +
          "</kbd></button>"
        );
      }).join("") +
      "</div>" +
      '<p class="mg-msg" aria-live="polite">' +
      (o.chase ? "They found you in the house. Run for it! " : "") +
      "Press the move shown over each thing as it reaches you.</p>";

    var street = o.arena.querySelector(".mg-run-street"),
      runner = o.arena.querySelector(".mg-runner"),
      horde = o.arena.querySelector(".mg-run-horde"),
      home = o.arena.querySelector(".mg-run-home"),
      buttons = Array.prototype.slice.call(
        o.arena.querySelectorAll("[data-move]"),
      ),
      msg = o.arena.querySelector(".mg-msg");

    function placeHorde() {
      // Their lead shrinks with every stumble; at 0 they're on you.
      horde.style.left = 1 + ((gapMax - gap) / gapMax) * (RUN_X - 9) + "%";
    }
    function stats() {
      o.ui.statA("Horde gap", String(gap));
      o.ui.statB(
        "Shelter",
        (resolved / count) * 100,
        Math.max(0, (count - resolved) * 15) + " m",
      );
    }
    placeHorde();
    stats();
    o.ui.timer(Math.ceil(homeAt / 1000));

    function pose(name) {
      runner.classList.remove("jump", "duck", "shove", "stumble");
      void runner.offsetWidth;
      runner.classList.add(name);
      clearTimeout(runner.t);
      runner.t = setTimeout(function () {
        runner.classList.remove(name);
      }, 380);
    }
    function stumble(ob, why) {
      if (!running) return;
      gap -= 1;
      pose("stumble");
      if (ob.el) ob.el.classList.add("hit");
      sfx("zombieAttack", { volume: 0.8, gap: 300 });
      placeHorde();
      stats();
      if (gap <= 0) return finish(false);
      msg.textContent =
        (why === "late" ? "You ran into " : "Wrong move! You crashed into ") +
        ob.thing +
        ". The horde is closer (" +
        gap +
        " left).";
    }

    // A move: it counts on the nearest thing within reach.
    function act(id) {
      if (!running) return;
      var now = performance.now();
      if (now < windedUntil) return;
      var at = now - t0,
        target = null;
      obstacles.forEach(function (ob) {
        if (ob.done || Math.abs(at - ob.arrive) > windowMs) return;
        if (!target || Math.abs(at - ob.arrive) < Math.abs(at - target.arrive))
          target = ob;
      });
      if (!target) {
        windedUntil = now + T.windedMs;
        runner.classList.add("winded");
        setTimeout(function () {
          runner.classList.remove("winded");
        }, T.windedMs);
        msg.textContent = "Too early. You lost your stride for a moment.";
        return;
      }
      target.done = true;
      resolved += 1;
      if (target.move.id === id) {
        cleared += 1;
        pose(id);
        target.el.classList.add("cleared");
        if (id === "shove") sfx("swing", { volume: 0.7 });
        else
          sfx("carefulWalking", {
            channel: "searching",
            replace: true,
            fade: 80,
            volume: 0.4,
          });
        msg.textContent = "Cleared " + target.thing + ".";
        stats();
      } else stumble(target, "wrong");
    }

    function frame(now) {
      if (!running) return;
      var at = now - t0;
      obstacles.forEach(function (ob) {
        if (!running) return;
        var x = RUN_X + ((100 - RUN_X) * (ob.arrive - at)) / crossMs;
        if (!ob.el && x <= 104) {
          ob.el = document.createElement("div");
          ob.el.className = "mg-obstacle " + ob.move.id;
          ob.el.innerHTML =
            '<span class="mg-prompt">' +
            ob.move.label +
            ' <kbd class="mg-key">' +
            ob.move.key +
            "</kbd></span>" +
            '<i class="mg-ob-art">' +
            (ob.move.id === "shove"
              ? zombieHtml()
              : partReady(RUN_ART[ob.thing])
                ? partHtml(RUN_ART[ob.thing])
                : "") +
            "</i>";
          if (ob.move.id !== "shove" && partReady(RUN_ART[ob.thing]))
            ob.el.classList.add("has-art");
          street.appendChild(ob.el);
        }
        if (!ob.el) return;
        ob.el.style.left = x + "%";
        ob.el.classList.toggle(
          "now",
          !ob.done && Math.abs(at - ob.arrive) <= windowMs,
        );
        if (!ob.done && at > ob.arrive + windowMs) {
          ob.done = true;
          resolved += 1;
          stumble(ob, "late");
        }
        if (x < -15 && ob.el.parentNode) ob.el.remove();
      });
      if (!running) return;
      home.style.left = RUN_X + ((100 - RUN_X) * (homeAt - at)) / crossMs + "%";
      street.style.setProperty("--run-scroll", (-(at / 6) % 40) + "px");
      o.ui.timer(Math.max(0, Math.ceil((homeAt - at) / 1000)));
      if (at >= homeAt) return finish(true);
      raf = requestAnimationFrame(frame);
    }

    o.arena
      .querySelector(".mg-run-moves")
      .addEventListener("pointerdown", function (e) {
        var b = e.target.closest("[data-move]");
        if (!b || b.disabled) return;
        e.preventDefault();
        lastPointer = performance.now();
        act(b.dataset.move);
      });
    // Enter on a focused button (a pointer press already acted on pointerdown).
    o.arena
      .querySelector(".mg-run-moves")
      .addEventListener("click", function (e) {
        var b = e.target.closest("[data-move]");
        if (!b || performance.now() - lastPointer < 600) return;
        act(b.dataset.move);
      });
    function onKey(e) {
      for (var i = 0; i < RUN_MOVES.length; i++) {
        if (RUN_MOVES[i].keys.indexOf(e.key) !== -1) {
          e.preventDefault();
          if (!e.repeat) act(RUN_MOVES[i].id);
          return;
        }
      }
    }

    function stop() {
      running = false;
      cancelAnimationFrame(raf);
      document.removeEventListener("keydown", onKey);
      buttons.forEach(function (b) {
        b.disabled = true;
      });
      street.classList.remove("running");
      stopSfx(steps, 300);
      stopSfx(chasers, 600);
      steps = chasers = null;
    }
    function finish(won) {
      if (!running) return;
      stop();
      var summary = won
        ? "You made it inside and slammed the gate" +
          (gap < gapMax
            ? ", with the dead right behind you."
            : ". They never got close.")
        : "They caught up with you " +
          Math.max(0, (count - resolved) * 15) +
          " metres from the gate.";
      if (won) sfx("doorClose");
      else {
        sfx("zombieAttack");
        sfx("zombieScream", { delay: 300 });
      }
      showBanner(o.arena, won, summary);
      o.done({ won: won, summary: summary, reward: {} });
    }

    return {
      start: function () {
        running = true;
        t0 = performance.now();
        buttons.forEach(function (b) {
          b.disabled = false;
        });
        street.classList.add("running");
        if (document.activeElement && document.activeElement.blur)
          document.activeElement.blur();
        document.addEventListener("keydown", onKey);
        steps = sfx("footsteps", { loop: true, volume: 0.5 });
        chasers = sfx("hordeClose", { loop: true, volume: 0.35 });
        raf = requestAnimationFrame(frame);
      },
      stop: stop,
    };
  }
  // #endregion [S9] Run Mini-game

  // #region [S10] Watch Mini-game
  /*
===============================================================
---------- Watch minigame where players spot shapes in the dark ----------
===============================================================
The yard past the fence is split into 8 sections. A shape shows up in one
of them for a moment, then it's gone. Click or tap that section while it's
there (or press its key: Q W E R on the top row, A S D F below) to spot it.
A click with nothing there is a false alarm; too many wake the whole
shelter. Each shape you miss joins tonight's horde, up to hordeCap (the
result's `horde`, applied in game.js [S45]).
*/
  var WATCH_KEYS = ["Q", "W", "E", "R", "A", "S", "D", "F"];
  // A shambling figure, just a darker shape against the dark.
  var WATCH_SHAPE =
    '<svg viewBox="0 0 24 34" aria-hidden="true"><path d="M12 1.5a3.6 3.6 0 1 1 0 7.2a3.6 3.6 0 1 1 0-7.2z' +
    'M8.5 9.5h6l1.5 9 4.5 2.5-1 1.6-4.4-2 0.4 13h-2.6l-1.2-9.5-1.6 9.5h-2.6l0.8-13-3.8 3-1.2-1.4z"/></svg>';
  var WATCH_PLACES = [
    "far left",
    "far side",
    "far side",
    "far right",
    "near left",
    "near the fence",
    "near the fence",
    "near right",
  ];

  function Watch(o) {
    var T = tune("watch");
    var count = byDifficulty(o.difficulty, T.walkers);
    var showMs = byDifficulty(o.difficulty, T.showMs);
    var spawnMs = byDifficulty(o.difficulty, T.spawnMs);
    var allowed = byDifficulty(o.difficulty, T.misses);
    var falseMax = byDifficulty(o.difficulty, T.falseAlarms);
    // When and where each shape shows up, worked out now so the seed stays the same.
    var t = 900,
      prev = -1,
      shapes = [];
    for (var k = 0; k < count; k++) {
      var z;
      do z = randInt(o.rng, 0, 7);
      while (z === prev);
      prev = z;
      shapes.push({
        zone: z,
        at: t,
        x: 20 + o.rng() * 60,
        y: 25 + o.rng() * 45,
        state: "waiting",
        el: null,
      });
      t += spawnMs * (0.75 + o.rng() * 0.5);
    }
    var endAt = shapes[count - 1].at + showMs + 500;
    var spotted = 0,
      missed = 0,
      falses = 0,
      running = false,
      timers = [];

    o.arena.className = "mg-canvas mg-watch";
    partsOn(o.arena, ["watch-yard"]);
    o.arena.innerHTML =
      '<div class="mg-yard">' +
      '<svg class="mg-yard-bg" viewBox="0 0 400 200" preserveAspectRatio="none" aria-hidden="true">' +
      '<rect width="400" height="200" class="sky"/><path class="far" d="M0 92 L30 60 L48 92 L70 50 L96 92 L150 92 L172 66 L190 92 L300 92 L320 40 L342 92 L370 70 L400 92 V200 H0Z"/>' +
      '<path class="near" d="M0 120 H400 V200 H0Z"/>' +
      '<path class="fence" d="M0 176 H400 M0 188 H400 M20 166 V200 M70 166 V200 M120 166 V200 M170 166 V200 M220 166 V200 M270 166 V200 M320 166 V200 M370 166 V200"/>' +
      "</svg>" +
      '<div class="mg-zones" role="group" aria-label="The yard, in 8 sections">' +
      range(8)
        .map(function (z) {
          return (
            '<button type="button" class="mg-zone" data-sound="none" data-z="' +
            z +
            '" disabled aria-label="' +
            WATCH_PLACES[z] +
            " (" +
            (z < 4 ? "top" : "bottom") +
            " row " +
            ((z % 4) + 1) +
            "), key " +
            WATCH_KEYS[z] +
            '"><kbd class="mg-key">' +
            WATCH_KEYS[z] +
            "</kbd></button>"
          );
        })
        .join("") +
      "</div></div>" +
      '<p class="mg-msg" aria-live="polite">Watch the dark. Click where you see something move.</p>';

    var zones = Array.prototype.slice.call(
      o.arena.querySelectorAll(".mg-zone"),
    );
    var msg = o.arena.querySelector(".mg-msg");

    function stats() {
      o.ui.statA("Spotted", spotted + "/" + count);
      o.ui.statB(
        "Calm",
        ((falseMax - falses) / falseMax) * 100,
        String(falseMax - falses),
      );
    }
    stats();

    var clock = makeClock(Math.ceil(endAt / 1000), o.ui, function () {
      finish();
    });

    function show(s) {
      if (!running) return;
      s.state = "showing";
      s.el = document.createElement("span");
      s.el.className = "mg-shape";
      s.el.style.left = s.x + "%";
      s.el.style.top = s.y + "%";
      s.el.innerHTML = partReady("watch-figure")
        ? partHtml("watch-figure")
        : WATCH_SHAPE;
      zones[s.zone].appendChild(s.el);
      void s.el.offsetWidth;
      s.el.classList.add("show");
      if (Math.random() < 0.5) sfx("zombieGroan", { volume: 0.3, gap: 900 });
      timers.push(
        setTimeout(function () {
          if (s.state !== "showing") return;
          s.state = "missed";
          missed += 1;
          s.el.classList.remove("show");
          stats();
        }, showMs),
      );
    }
    function check(z) {
      if (!running) return;
      var s = shapes.filter(function (x) {
        return x.state === "showing" && x.zone === z;
      })[0];
      if (s) {
        s.state = "spotted";
        spotted += 1;
        s.el.classList.add("marked");
        sfx("guardReady", { volume: 0.6, gap: 300 });
        msg.textContent = "Marked one " + WATCH_PLACES[z] + ".";
        stats();
        return;
      }
      falses += 1;
      var zone = zones[z];
      zone.classList.remove("false");
      void zone.offsetWidth;
      zone.classList.add("false");
      sfx("arguing", { volume: 0.35, gap: 1500 });
      stats();
      if (falses >= falseMax) return finish("woke");
      msg.textContent =
        "Nothing there. A false alarm (" +
        (falseMax - falses) +
        " more and the whole shelter is up).";
    }
    o.arena
      .querySelector(".mg-zones")
      .addEventListener("pointerdown", function (e) {
        var b = e.target.closest("[data-z]");
        if (!b || b.disabled) return;
        e.preventDefault();
        check(Number(b.dataset.z));
      });
    function onKey(e) {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      var z = WATCH_KEYS.indexOf(String(e.key || "").toUpperCase());
      if (z === -1) return;
      e.preventDefault();
      if (!e.repeat) check(z);
    }

    function stop() {
      running = false;
      clock.stop();
      timers.forEach(clearTimeout);
      timers = [];
      zones.forEach(function (b) {
        b.disabled = true;
      });
      document.removeEventListener("keydown", onKey);
    }
    function finish(why) {
      if (!running) return;
      stop();
      // Anything still showing when the watch ends got away too. (Shapes
      // that never showed only count if the watch ran its full length.)
      shapes.forEach(function (s) {
        if (
          s.state === "showing" ||
          (s.state === "waiting" && why !== "woke")
        ) {
          s.state = "missed";
          missed += 1;
        }
      });
      var won = why !== "woke" && missed <= allowed;
      var horde = Math.min(T.hordeCap, missed * T.missHorde);
      var summary =
        (why === "woke"
          ? "Too many false alarms: the whole shelter is awake and on edge."
          : "You spotted " + spotted + " of " + count + ".") +
        (missed
          ? " " +
            missed +
            " slipped past: tonight's horde is " +
            horde +
            " bigger."
          : why === "woke"
            ? ""
            : " Nothing got past you.");
      if (won) sfx("guardReady");
      else sfx("hordeClose", { volume: 0.6 });
      showBanner(o.arena, won, summary);
      o.done({ won: won, summary: summary, reward: {}, horde: horde });
    }

    return {
      start: function () {
        running = true;
        zones.forEach(function (b) {
          b.disabled = false;
        });
        document.addEventListener("keydown", onKey);
        clock.start();
        shapes.forEach(function (s) {
          timers.push(
            setTimeout(function () {
              show(s);
            }, s.at),
          );
        });
        timers.push(setTimeout(finish, endAt));
      },
      stop: stop,
    };
  }
  // #endregion [S10] Watch Mini-game

  // #region [S11] Fish Mini-game
  /*
===============================================================
---------- Fish minigame where players hook and reel in fish ----------
===============================================================
Each cast waits for a bite. When the bobber dips, click (or press Space) to
hook the fish; too early and you pull the hook out, too late and it takes
the bait. Then hold the button (or Space) to reel: keep the marker in the
green zone to bring the fish in. Hold too long and the line snaps in the
red; let go too long and the fish slips off. You keep every fish you land.
*/
  function Fish(o) {
    var T = tune("fish");
    var casts = byDifficulty(o.difficulty, T.casts);
    var need = byDifficulty(o.difficulty, T.need);
    var hookMs = byDifficulty(o.difficulty, T.hookMs);
    var zoneW = byDifficulty(o.difficulty, T.zone);
    var pull = byDifficulty(o.difficulty, T.pull);
    var reelMs = byDifficulty(o.difficulty, T.reelSeconds) * 1000;
    // How long each cast waits for a bite, worked out now so the seed stays the same.
    var waits = range(casts).map(function () {
      return rollPair(o.rng, T.biteMs);
    });
    var RISE = 60, // tension per second while you hold
      FALL = 48; // tension per second while you don't
    var castsLeft = casts,
      caught = 0,
      state = "idle", // idle, wait, bite, reel, between
      biteAt = 0,
      hookBy = 0,
      tension = 0,
      progress = 0,
      slack = 0,
      holding = false,
      running = false,
      raf = null,
      last = 0,
      wobble = 0,
      nextCast = null;

    o.arena.className = "mg-canvas mg-fish";
    partsOn(o.arena, ["fish-river"]);
    o.arena.innerHTML =
      '<div class="mg-pond">' +
      '<svg class="mg-river" viewBox="0 0 300 110" aria-hidden="true">' +
      (partReady("fish-river")
        ? partSvg("fish-river", 0, 0, 300, 110, 'class="river-art"', "slice")
        : '<rect class="sky" width="300" height="52"/><rect class="water" y="52" width="300" height="58"/>' +
          '<path class="ripples" d="M120 64 h24 M200 80 h30 M60 92 h20 M250 66 h18"/>' +
          '<path class="bank" d="M0 48 L44 48 L32 110 L0 110 Z"/>') +
      '<path class="rod" d="M26 54 L58 16"/>' +
      '<path class="line" d="M58 16 Q130 12 200 54"/>' +
      '<g class="bobber" transform="translate(200 54)"><g class="bob">' +
      (partReady("fish-bobber")
        ? partSvg("fish-bobber", -4, -5, 8, 10)
        : '<circle r="3.4"/><path d="M-3.4 0 H3.4"/>') +
      "</g></g>" +
      (partReady("fish-fish")
        ? partSvg("fish-fish", 0, -5, 21, 10, 'class="fishy" transform="translate(186 70)"')
        : '<path class="fishy" d="M0 0 q8 -5 16 0 q-8 5 -16 0z M16 0 l5 -4 v8z" transform="translate(186 70)"/>') +
      "</svg>" +
      '<div class="mg-reel" aria-hidden="true">' +
      '<div class="mg-tension"><span class="zone"></span><span class="red"></span><span class="mark"></span></div>' +
      '<div class="mg-landing"><span></span></div>' +
      "</div>" +
      '<p class="mg-msg" aria-live="polite">Wait for a bite, then click or press Space. Hold to reel.</p>' +
      "</div>";

    var pond = o.arena.querySelector(".mg-pond"),
      svg = o.arena.querySelector(".mg-river"),
      bobber = svg.querySelector(".bobber"),
      line = svg.querySelector(".line"),
      fishEl = svg.querySelector(".fishy"),
      reel = o.arena.querySelector(".mg-reel"),
      zoneEl = reel.querySelector(".zone"),
      markEl = reel.querySelector(".mark"),
      landing = reel.querySelector(".mg-landing span"),
      msg = o.arena.querySelector(".mg-msg");
    if (partReady("fish-river")) fitRiverArt(svg);
    var redAt = 88;
    reel.querySelector(".red").style.left = redAt + "%";

    function stats() {
      o.ui.statA("Caught", caught + "/" + need);
      o.ui.statB("Casts left", (castsLeft / casts) * 100, String(castsLeft));
    }
    stats();

    var clock = makeClock(T.seconds, o.ui, function () {
      finish();
    });

    // Moves the bobber (and the line to it) to x, y in the scene.
    function bobberTo(x, y) {
      bobber.setAttribute("transform", "translate(" + x + " " + y + ")");
      line.setAttribute("d", "M58 16 Q" + (58 + x) / 2 + " 12 " + x + " " + y);
    }
    function cast() {
      if (!running || castsLeft <= 0) return finish();
      castsLeft -= 1;
      state = "wait";
      biteAt = performance.now() + waits[casts - castsLeft - 1];
      progress = 0;
      tension = 0;
      bobberTo(170 + Math.random() * 60, 56);
      svg.classList.remove("biting", "reeling");
      reel.classList.remove("on");
      sfx("swing", { volume: 0.6 });
      msg.textContent =
        "Cast " +
        (casts - castsLeft) +
        " of " +
        casts +
        ". Wait for the bobber to dip…";
      stats();
    }
    // A cast is over, with or without a fish.
    function endCast(fish, text) {
      state = "between";
      holding = false;
      svg.classList.remove("biting", "reeling");
      reel.classList.remove("on");
      if (fish) {
        caught += 1;
        sfx("pourWater", { volume: 0.7 });
      }
      msg.textContent = text;
      stats();
      nextCast = setTimeout(function () {
        if (!running) return;
        if (castsLeft > 0) cast();
        else finish();
      }, 1200);
    }
    function press() {
      if (!running) return;
      holding = true;
      if (state === "wait")
        return endCast(
          false,
          "Too early. You pulled the hook out of the water.",
        );
      if (state === "bite") {
        state = "reel";
        tension = 45;
        slack = 0;
        svg.classList.remove("biting");
        svg.classList.add("reeling");
        reel.classList.add("on");
        sfx("rustyHinges", { volume: 0.4 });
        msg.textContent =
          "Hooked! Hold to reel, let go to ease off. Keep the marker in the green.";
      }
    }
    function release() {
      holding = false;
    }

    function frame(now) {
      if (!running) return;
      var dt = Math.min(64, now - last) / 1000;
      last = now;
      if (state === "wait" && now >= biteAt) {
        state = "bite";
        hookBy = now + hookMs;
        svg.classList.add("biting");
        sfx("pourWater", { volume: 0.5 });
        msg.textContent = "Bite! Hook it now!";
      } else if (state === "bite" && now > hookBy) {
        endCast(false, "Too slow. It took the bait and swam off.");
      } else if (state === "reel") {
        // The fish fights: a slow tug back and forth, with sudden jerks.
        wobble += dt;
        var fight =
          Math.sin(wobble * 2.6) * pull +
          (Math.random() < 0.02 ? (Math.random() - 0.3) * pull * 6 : 0);
        tension = clamp(
          tension + ((holding ? RISE : -FALL) + fight) * dt,
          0,
          100,
        );
        var mid = 52 + Math.sin(now / 1300) * Math.max(0, (60 - zoneW) * 0.35),
          lo = mid - zoneW / 2,
          hi = mid + zoneW / 2;
        var inside = tension >= lo && tension <= hi;
        progress = clamp(
          progress + (inside ? 1 : -0.6) * ((dt * 1000) / reelMs) * 100,
          0,
          100,
        );
        slack = tension <= 0 ? slack + dt : 0;
        zoneEl.style.left = lo + "%";
        zoneEl.style.width = zoneW + "%";
        markEl.style.left = tension + "%";
        landing.style.width = progress + "%";
        reel.classList.toggle("in", inside);
        reel.classList.toggle("danger", tension >= redAt);
        // The bobber comes in toward the bank as the fish does.
        bobberTo(
          200 - progress * 1.2,
          56 + Math.sin(now / 90) * (holding ? 1.2 : 0.5),
        );
        fishEl.setAttribute(
          "transform",
          "translate(" + (186 - progress * 1.2) + " 70)",
        );
        if (tension >= 100) {
          sfx("rustyMetal", { volume: 0.7 });
          endCast(false, "Snap! The line broke.");
        } else if (slack > 1.2)
          endCast(false, "The line went slack and it slipped off the hook.");
        else if (progress >= 100) endCast(true, "Landed one!");
      }
      raf = requestAnimationFrame(frame);
    }

    pond.addEventListener("pointerdown", function (e) {
      if (!running) return;
      e.preventDefault();
      press();
    });
    ["pointerup", "pointercancel", "pointerleave"].forEach(function (n) {
      pond.addEventListener(n, release);
    });
    function onKey(e) {
      if (e.key !== " " && e.key !== "Enter") return;
      e.preventDefault();
      if (e.type === "keyup") return release();
      if (!e.repeat) press();
    }

    function stop() {
      running = false;
      holding = false;
      clock.stop();
      clearTimeout(nextCast);
      cancelAnimationFrame(raf);
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("keyup", onKey);
    }
    function finish() {
      if (!running) return;
      stop();
      var won = caught >= need;
      var reward = {};
      for (var i = 0; i < caught; i++)
        addReward(reward, "food", rollPair(o.rng, T.perFish));
      var summary =
        (caught
          ? "You landed " + caught + " fish (" + describe(reward) + ")."
          : "Not a single bite worth keeping.") +
        (won ? "" : " Not enough to call it a good morning.");
      if (won) sfx("canJiggle");
      showBanner(o.arena, won, summary);
      o.done({ won: won, summary: summary, reward: reward });
    }

    return {
      start: function () {
        running = true;
        last = performance.now();
        document.addEventListener("keydown", onKey);
        document.addEventListener("keyup", onKey);
        clock.start();
        raf = requestAnimationFrame(frame);
        cast();
      },
      stop: stop,
    };
  }
  // #endregion [S11] Fish Mini-game

  // #region [S12] Auto-resolve Results, Descriptions & Countdown
  /* 
=============================================================== 
---------- Auto-result function for minigames ----------
=============================================================== 
*/
  // difficulty is optional (Watch uses it for how many get past on a loss).
  function autoResult(name, won, rng, difficulty) {
    var reward = {};
    if (name === "Lockpick" && won) {
      var L = tune("lockpick");
      var kinds = shuffle(rng, ["materials", "ammo", "medicine", "food"]);
      addReward(reward, kinds[0], rollPair(rng, L.firstReward));
      addReward(reward, kinds[1], rollPair(rng, L.secondReward));
    }
    if (name === "Search") {
      var S = tune("search");
      var n = rollPair(rng, won ? S.autoWin : S.autoLose);
      for (var i = 0; i < n; i++)
        addReward(reward, pick(rng, RES_IDS), rollPair(rng, S.perFind));
    }
    if (name === "Fish") {
      var F = tune("fish");
      var fish = rollPair(rng, won ? F.autoWin : F.autoLose);
      for (var j = 0; j < fish; j++)
        addReward(reward, "food", rollPair(rng, F.perFish));
    }
    // Watch: an auto-resolved loss lets a few past the fence (tonight's horde).
    var horde = 0;
    if (name === "Watch" && !won) {
      var W = tune("watch");
      horde = Math.min(
        W.hordeCap,
        (byDifficulty(difficulty || "normal", W.misses) + 1) * W.missHorde,
      );
    }
    return { won: won, reward: reward, summary: "", horde: horde };
  }

  // What the player reads before pressing Start, in the game and on the
  // Practice page (minigames.html). Keep each one to what the player does
  // and how to win; game.js adds the stakes (what winning and losing mean).
  var DESCRIPTIONS = {
    Defense:
      "Zombies run at your walls along four lanes. Click or tap each one before it reaches the wall; every one that gets through damages the wall, and if the wall falls you lose. One hit takes a zombie down, and missing costs nothing. Hold the wall until time runs out, or until every zombie is down.",
    Lockpick:
      "Supplies are behind a lock you have to pick. The pins go up in one secret order, which stays the same between attempts. Click the right pin and it clicks into place and turns green; click a wrong one and every pin drops, so you start the order again. Remember which ones failed, and set them all before time runs out.",
    Search:
      "Find enough of the supplies hidden in the room before your searches run out. It works like Minesweeper: each click searches one spot, and an empty spot shows how many supplies are in the squares touching it, in all directions. Zombies (🧟) hide in some spots too, with their own numbers. Click one and it bites one of your survivors, costing some health and a search. Your group keeps every supply you find.",
    Tally:
      "A blade sweeps back and forth across the wall. Stop it over the marked green spot (click, Space or Enter) to carve today's tally. You get three tries. The blade starts slow and gets faster as the run goes on.",
    Sneak:
      "Cross the street to the exit one square at a time (arrow keys or WASD, or click or tap a square to step toward it). The dead turn together on a beat: shaded squares are what they see now, dashed squares where they'll look on the next beat. Every time one sees you, you're penalized. Make it to the exit to win.",
    Hotwire:
      "Build a path of wires from the battery to the motor. Click or tap a wire tile to turn it (right-click or Shift turns it back; arrow keys and Space work too). Join the battery on the left to the motor on the right: live wires glow. Frayed tiles short out if power reaches them, and every short costs time.",
    Radio:
      "Tune the radio to hear the hidden message. First drag the dial (or use the arrow keys) until the static clears, and hold it there to lock on. Then decode the Morse one letter at a time: find the pattern on the code card and click it, or type the letter. A wrong letter costs a few seconds.",
    Run: "Get past a series of obstacles. Press the move button over each obstacle before it reaches you: Jump (Space or ↑), Duck (↓ or S) or Shove (→ or D), or click the buttons with your mouse. Too early and you lose your stride; a wrong or late move is a stumble, and the horde closes in.",
    Watch:
      "Shapes move in the dark for a moment, then they're gone. Click or tap where you saw one, or press the key for that part of the yard (Q W E R on the far side, A S D F near the fence). Too many false alarms wake the whole shelter.",
    Fish: "Wait for the bobber to dip, then click or press Space to hook the fish. Hold the button down to reel and let go to ease off: keep the marker in the green zone to land it. Too long in the red snaps the line.",
  };

  // 3, 2, 1, Go! over the arena, so it's clear when the game has started.
  // Reduce motion shortens it to a single "Go!". done() runs on "Go!".
  function countdown(arena, done) {
    arena.classList.add("counting");
    var box = document.createElement("div");
    box.className = "mg-countdown";
    box.setAttribute("aria-live", "assertive");
    arena.appendChild(box);
    var steps = AT.load().reduceMotion ? ["Go!"] : ["3", "2", "1", "Go!"];
    var i = 0;
    (function next() {
      if (i >= steps.length) {
        box.remove();
        return;
      }
      box.textContent = steps[i];
      box.classList.toggle("go", steps[i] === "Go!");
      box.classList.remove("pop");
      void box.offsetWidth; // restart the pop animation
      box.classList.add("pop");
      if (steps[i] === "Go!") {
        AT.playSound("click");
        arena.classList.remove("counting");
        done();
      } else AT.playSound("tally", { volume: 0.4 });
      i += 1;
      setTimeout(next, steps[i - 1] === "Go!" ? 500 : 550);
    })();
  }

  window.AT = window.AT || {};
  AT.minigames = {
    create: function (name, opts) {
      return GAMES[name](opts);
    },
    autoResult: autoResult,
    describe: describe,
    names: Object.keys(GAMES), // every mini-game, in the order above
    descriptions: DESCRIPTIONS,
    countdown: countdown,
  };
  // #endregion [S12] Auto-resolve Results, Descriptions & Countdown
})();
