/*
=========================================================
FILE: how-to-play.js
PROJECT: Another Tally - A zombie survival game
AUTHOR: Cygnus J. Wiebe
DATE: December 2026
COURSE: INFS 634 - McGill University
=========================================================
DESCRIPTION:
Small helpers for how-to-play.html. The numbers on the page are filled in
by js/balance.js; this file only does two things:
  1. Marks the section you're reading in the sidebar (aria-current), and
     keeps that link in view on phones, where the sidebar scrolls sideways.
  2. Colours each place's danger pill by its level (data-level="low",
     "medium" or "high"), and again if the ?debug panel changes a number.
=========================================================
*/

(function () {
  "use strict";

  // #region 1. Current section in the sidebar
  var nav = document.querySelector(".htp-nav");
  var links = nav ? Array.prototype.slice.call(nav.querySelectorAll("a")) : [];
  var sections = links
    .map(function (a) {
      return document.getElementById(a.getAttribute("href").slice(1));
    })
    .filter(Boolean);

  function setCurrent(id) {
    links.forEach(function (a) {
      var on = a.getAttribute("href") === "#" + id;
      if (on) {
        a.setAttribute("aria-current", "true");
        // On phones the sidebar is a sideways bar: bring the link into view.
        if (nav.scrollWidth > nav.clientWidth) {
          nav.scrollLeft =
            a.offsetLeft - nav.clientWidth / 2 + a.offsetWidth / 2;
        }
      } else {
        a.removeAttribute("aria-current");
      }
    });
  }

  // The current section is the last one whose top has passed a line a
  // third of the way down the screen.
  function update() {
    var line = window.innerHeight / 3;
    var current = sections[0];
    sections.forEach(function (s) {
      if (s.getBoundingClientRect().top <= line) current = s;
    });
    // At the very bottom, the last section counts even if it's short.
    if (
      window.innerHeight + window.scrollY >=
      document.documentElement.scrollHeight - 2
    ) {
      current = sections[sections.length - 1];
    }
    if (current) setCurrent(current.id);
  }

  if (sections.length) {
    var ticking = false;
    window.addEventListener(
      "scroll",
      function () {
        if (ticking) return;
        ticking = true;
        window.requestAnimationFrame(function () {
          ticking = false;
          update();
        });
      },
      { passive: true },
    );
    window.addEventListener("resize", update);
    update();
  }
  // #endregion 1. Current section in the sidebar

  // #region 2. Danger pills
  function colourPill(el) {
    el.setAttribute("data-level", el.textContent.trim().toLowerCase());
  }
  document.querySelectorAll(".danger").forEach(function (el) {
    colourPill(el);
    // The ?debug panel can change a place's danger while the page is open.
    if (window.MutationObserver) {
      new MutationObserver(function () {
        colourPill(el);
      }).observe(el, { childList: true, characterData: true, subtree: true });
    }
  });
  // #endregion 2. Danger pills
})();
