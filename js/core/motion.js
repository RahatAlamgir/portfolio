/* Motion layer entry point. Each effect lives in its own file in js/motion/.
   Pure progressive enhancement: with reduced motion (or no JS) nothing here runs
   and the page stays fully visible and static. */

import { setupReveal } from "../motion/reveal.js";
import { setupProgressBar } from "../motion/scroll-progress.js";
import { setupGlitch } from "../motion/glitch.js";
import { setupCountUp } from "../motion/count-up.js";
import { setupNavIndicator } from "../motion/nav-indicator.js";
import { setupSecretGame } from "../motion/secret-game.js";
import { setupTyped } from "../motion/typed.js";
import { setupDialogClose } from "../motion/dialog-close.js";
import { isPhone } from "./device.js";
import { lazyFooterWorld } from "./footer-loader.js";
import { watchWorldPause } from "../motion/world-pause.js";

// Which effects are on. data/site.json → "effects": { "cursorGlow": false, ... }. A missing key means "on".
const kebab = (name) => name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);

/** Mark every switched-off effect on <html> as `no-fx-<name>`, so the CSS-only effects can be turned off too.
    Call this before the page renders, so there is no flash of an effect that is off. */
export function applyEffectFlags(effects = {}) {
  for (const [name, value] of Object.entries(effects)) {
    if (value === false) document.documentElement.classList.add(`no-fx-${kebab(name)}`);
  }
}

// Cursor and click effects only exist for a mouse or trackpad. On phones and tablets they are not even downloaded.
const hasHover = () => matchMedia("(hover: hover) and (pointer: fine)").matches;

// Phones (and touch-first devices) get no effects at all: no animations, no floating cubes, no footer scene
// (it is hidden in footer-world.css).

export function initMotion(site, profile = {}, settings = {}) {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  const fx = site.effects || {};
  const on = (name) => fx[name] !== false;

  if (isPhone()) {
    if (on("secretGame")) setupSecretGame(site.ui.game); // the hidden mini-game is not an effect: it stays (5 taps on the logo)
    return;
  }
  document.documentElement.classList.add("motion");
  watchWorldPause(); // the cubes and UFOs stand still while the project details or the game are open
  if (on("autoLiteMode")) import("../motion/performance-guard.js").then((m) => m.watchPerformance()); // slow page: turn the extras off by itself

  if (hasHover()) {
    if (on("cursorGlow")) import("../motion/cursor-glow.js").then((m) => m.setupCursorGlow());
    if (on("cardHover")) import("../motion/card-tilt.js").then((m) => m.setupCardTilt());
    if (on("customCursor")) import("../motion/custom-cursor.js").then((m) => m.setupCustomCursor());
    if (on("clickPixels")) import("../motion/click-pixels.js").then((m) => m.setupClickPixels());
  }

  if (on("scrollReveal")) setupReveal();
  if (on("scrollProgressBar")) setupProgressBar();
  if (on("headingGlitch")) setupGlitch();
  if (on("countUpNumbers")) setupCountUp();
  if (on("navUnderline")) setupNavIndicator();
  if (on("typedText")) setupTyped();
  if (on("secretGame")) setupSecretGame(site.ui.game);
  if (on("dialogAnimations")) setupDialogClose();
  // Two parts, both downloaded only when they are needed:
  // - the floating cubes and the UFOs live all over the page: they start when the browser is idle after the page is shown;
  // - the footer world (cubes, box, ball, weapons, machines, spawn menu, sound button) waits until the footer is about to come into
  //   view (js/core/footer-loader.js).
  const startPage = async () => {
    const [floating, ufo] = await Promise.all([
      on("floatingCubes") ? import("../motion/floating-cubes.js") : null,
      on("ufo") ? import("../motion/ufo.js") : null
    ]);
    floating?.setupFloatingCubes();
    ufo?.setupUfo(site.ui.game, settings.ufo, profile);
  };
  lazyFooterWorld({ on, site, settings });
  (window.requestIdleCallback || ((fn) => setTimeout(fn, 300)))(startPage, { timeout: 1500 });
}
