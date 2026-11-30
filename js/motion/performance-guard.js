/* Watches how smooth the page is. When the frame rate stays low for a while (a slow computer, a busy tab, a weak graphics
   card), it switches the page to LITE MODE: the decorative extras are turned off so the page stays smooth.
   Lite mode = the `lite` class on <html> (css/base/lite.css hides the heavy CSS effects) plus the floating cubes and the
   cube trails stop (they check for the class). Everything else keeps working: the footer world, the UFOs, the game.
   You can also force it with ?lite in the address, or switch the guard off with "autoLiteMode": false in data/site.json. */

const WINDOW_MS = 4000;   // how long each measurement lasts
const SLOW_FPS = 38;      // below this (on average) a window counts as slow
const SLOW_WINDOWS = 2;   // this many slow windows in a row switch lite mode on
const JUMP_MS = 1000;     // a gap this long means the tab was in the background: that window is thrown away

export const isLite = () => document.documentElement.classList.contains("lite");

function goLite(reason) {
  if (isLite()) return;
  document.documentElement.classList.add("lite");
  dispatchEvent(new CustomEvent("lite-mode", { detail: { reason } }));
  console.info(`[portfolio] lite mode on (${reason}). Reload the page to try the full effects again.`);
}

export function watchPerformance() {
  if (new URLSearchParams(location.search).has("lite")) return goLite("asked for in the address");

  let slowInARow = 0;
  let frames = 0;
  let start = 0;
  let last = 0;
  let spoiled = false;

  function frame(now) {
    if (isLite()) return; // nothing left to watch
    if (last && now - last > JUMP_MS) spoiled = true; // the tab was hidden, or the page froze for a second
    last = now;
    if (!start) start = now;
    frames += 1;
    if (now - start >= WINDOW_MS) {
      const fps = (frames * 1000) / (now - start);
      if (!spoiled && !document.hidden) slowInARow = fps < SLOW_FPS ? slowInARow + 1 : 0;
      if (slowInARow >= SLOW_WINDOWS) return goLite(`${Math.round(fps)} frames per second`);
      frames = 0;
      start = now;
      spoiled = false;
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
