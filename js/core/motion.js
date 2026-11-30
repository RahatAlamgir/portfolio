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
import { setupThemeFade } from "../motion/theme-fade.js";
import { setupFloatingCubes } from "../motion/floating-cubes.js";

// Cursor and click effects only exist for a mouse or trackpad. On phones and tablets they are not even downloaded.
const hasHover = () => matchMedia("(hover: hover) and (pointer: fine)").matches;

export function initMotion(ui) {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  document.documentElement.classList.add("motion");

  if (hasHover()) {
    import("../motion/cursor-glow.js").then((m) => m.setupCursorGlow());
    import("../motion/card-tilt.js").then((m) => m.setupCardTilt());
    import("../motion/custom-cursor.js").then((m) => m.setupCustomCursor());
    import("../motion/click-pixels.js").then((m) => m.setupClickPixels());
  }

  setupReveal();
  setupProgressBar();
  setupGlitch();
  setupCountUp();
  setupNavIndicator();
  setupTyped();
  setupSecretGame(ui.game);
  setupDialogClose();
  setupThemeFade();
  setupFloatingCubes();
}
