/*
=========================================================
FILE: options.js
PROJECT: Another Tally - A zombie survival game
AUTHOR: Cygnus J. Wiebe
DATE: December 14th, 2026
COURSE: INFS 634 - McGill University
=========================================================
DESCRIPTION:
  This is the options screen JavaScript file for Another Tally.
  It fills the form on options.html from the saved settings and saves every
  change straight away through AT.save() in common.js, which also applies the
  display and sound settings to the page. Moving a volume slider or turning
  Sound on plays a sample so the player can hear the new level, and changing
  the text speed types a sample line at the new speed.
=========================================================
TABLE OF CONTENTS
Ctrl+F a tag such as "[S3]" to jump to that section.
Ctrl+K Ctrl+8 folds every region; Ctrl+K Ctrl+9 unfolds them.
=========================================================
[S1] Setup
[S2] Fill Form From Settings
[S3] Read Form Into Settings
[S4] Save on Change
[S4a] Text Speed Preview
[S5] Reset & Start-up
=========================================================
*/

/* 
=============================================================== 
---------- Options Screen ----------
=============================================================== 
*/

/* Options page: fills the form from saved settings and saves every change straight away. */
(function () {
  "use strict";

  // #region [S1] Setup
  var form = document.getElementById("options-form");
  var msg = document.getElementById("saved-msg");
  // The main volume and the sliders for each kind of sound (see SOUND_GROUPS
  // in common.js). Their names match the settings in AT.DEFAULTS.
  var VOLUMES = [
    "volume",
    "musicVolume",
    "ambienceVolume",
    "zombieVolume",
    "effectsVolume",
    "voicesVolume",
    "interfaceVolume",
  ];
  // Shows each slider's level as a percentage next to its label.
  function showLevels() {
    VOLUMES.forEach(function (k) {
      var out = form.querySelector('output[data-for="' + k + '"]');
      if (out) out.textContent = form.elements[k].value + "%";
    });
  }
  // The sliders do nothing while Sound is off.
  function lockVolumes(soundOn) {
    VOLUMES.forEach(function (k) {
      form.elements[k].disabled = !soundOn;
    });
  }
  // Shows a short message in the bar at the bottom of the page, then clears it,
  // so a second change still reads as new.
  var msgTimer = null;
  function say(text) {
    msg.textContent = text;
    msg.classList.add("is-on");
    clearTimeout(msgTimer);
    msgTimer = setTimeout(function () {
      msg.classList.remove("is-on");
    }, 2500);
  }
  // #endregion [S1] Setup

  // #region [S2] Fill Form From Settings
  // Puts saved settings into the form controls.
  function fill(s) {
    Array.prototype.forEach.call(form.elements, function (el) {
      if (!el.name || !(el.name in s)) return;
      if (el.type === "radio") el.checked = String(s[el.name]) === el.value;
      else if (el.type === "checkbox") el.checked = Boolean(s[el.name]);
      else el.value = s[el.name];
    });
    lockVolumes(s.sound);
    showLevels();
  }
  // #endregion [S2] Fill Form From Settings

  // #region [S3] Read Form Into Settings
  // Reads the form back into a settings object.
  function read() {
    var s = AT.load();
    var data = new FormData(form);
    s.difficulty = data.get("difficulty");
    s.length = Number(data.get("length"));
    s.minigames = data.get("minigames");
    s.seed = String(data.get("seed") || "").trim();
    s.textSize = data.get("textSize");
    s.textSpeed = Number(form.elements.textSpeed.value);
    s.highContrast = form.elements.highContrast.checked;
    s.reduceMotion = form.elements.reduceMotion.checked;
    s.tutorial = form.elements.tutorial.checked;
    s.sound = form.elements.sound.checked;
    VOLUMES.forEach(function (k) {
      s[k] = Number(form.elements[k].value);
    });
    return s;
  }
  // #endregion [S3] Read Form Into Settings

  // #region [S4] Save on Change
  // Saves every change straight away (there is no Save button).
  function onChange(e) {
    var s = read();
    AT.save(s);
    lockVolumes(s.sound);
    say("✓ Saved");
    // Let the player hear the new level (silent if sound was just turned off).
    // The music slider needs no sample: the music is already playing.
    var name = e && e.target.name;
    if (name === "sound" || name === "volume") AT.playSound("click");
    else if (name && e.target.dataset.sample) AT.playSound(e.target.dataset.sample);
    // Show the new text speed straight away.
    if (name === "textSpeed" || name === "reduceMotion") preview();
  }

  // Any change in the form saves; Enter in a field must not reload the page.
  form.addEventListener("change", onChange);
  // The percentages follow a slider while it's being dragged.
  form.addEventListener("input", showLevels);
  form.addEventListener("submit", function (e) {
    e.preventDefault();
  });
  // #endregion [S4] Save on Change

  // #region [S4a] Text Speed Preview
  // Types the sample line at the saved speed, the same way story text types
  // in the game (AT.typeText in common.js). Clicking the line shows it all.
  var sample = document.getElementById("speed-sample");
  var sampleText = sample.textContent.trim();
  var skipTyping = null;
  function preview() {
    if (skipTyping) skipTyping();
    skipTyping = AT.typeText(sample, sampleText, function () {
      skipTyping = null;
    });
  }
  sample.addEventListener("click", function () {
    if (skipTyping) skipTyping();
  });
  document.getElementById("speed-try").addEventListener("click", preview);
  // #endregion [S4a] Text Speed Preview

  // #region [S5] Reset & Start-up
  document.getElementById("reset").addEventListener("click", function () {
    fill(AT.reset());
    say("Options reset to defaults.");
  });

  // "Show all tips again": forgets which tips were seen (js/tutorial.js)
  // and turns the tips back on.
  document
    .getElementById("tutorial-replay")
    .addEventListener("click", function () {
      try {
        localStorage.removeItem("anotherTally.tutorialSeen");
      } catch (e) {
        // storage blocked
      }
      var s = AT.load();
      s.tutorial = true;
      AT.save(s);
      fill(s);
      say("Tips are on, and every tip will show again.");
    });

  fill(AT.load());
  // #endregion [S5] Reset & Start-up
})();
