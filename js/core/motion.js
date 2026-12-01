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
  // The footer world, the floating cubes and the UFOs are the biggest part of the code: they are downloaded after the page
  // is shown (when the browser is idle), all at once, and then started in this order.
  const startWorld = async () => {
    const [floating, living, toys, ufo, sound, weapons, dome, arcade] = await Promise.all([
      on("floatingCubes") ? import("../motion/floating-cubes.js") : null,
      on("livingCube") ? import("../motion/living-cube.js") : null,
      on("worldToys") ? import("../motion/world-toys.js") : null,
      on("ufo") ? import("../motion/ufo.js") : null,
      on("worldSound") ? import("../motion/world-sound.js") : null,
      on("weapons") ? import("../motion/weapons.js") : null,
      on("shieldDome") ? import("../motion/shield-dome.js") : null,
      on("arcade") ? import("../motion/arcade.js") : null
    ]);
    floating?.setupFloatingCubes();
    living?.setupLivingCube(settings.cube);
    toys?.setupWorldToys();
    weapons?.setupWeapons(settings.ufo?.weapons); // what a broken blue UFO drops
    arcade?.setupArcade(site.ui.game, settings.ufo?.arcade); // what a broken red UFO leaves behind
    dome?.setupShieldDome(settings.ufo?.shield);  // the machine the teal UFO drops
    ufo?.setupUfo(site.ui.game, settings.ufo, profile);
    const world = document.querySelector(".pet-world");
    if (world) sound?.setupWorldSound(world, site.footer); // sound stays off until the visitor switches it on
  };
  (window.requestIdleCallback || ((fn) => setTimeout(fn, 300)))(startWorld, { timeout: 1500 });
}
