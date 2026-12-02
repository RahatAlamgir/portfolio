/* Is the animated world (cubes, UFOs, floating cubes, sound) paused? It is when the browser tab is hidden, or when the project
   details or the mini-game are open on top of the page: nobody is looking at the world then, so nothing needs to move.

   Every animation loop asks `worldIdle()` and stops; when the pause ends, a "visibilitychange" event is sent so the loops
   that stopped start again (they already wake up on that event). While paused, <html> has the class `world-paused`
   (css/base/paused.css freezes the CSS animations too). */

let paused = false;

export const worldIdle = () => document.hidden || paused;

const OPEN_THING = "dialog[open], .game-overlay";

/** Starts watching (call once). */
export function watchWorldPause() {
  const check = () => {
    const now = !!document.querySelector(OPEN_THING);
    if (now === paused) return;
    paused = now;
    document.documentElement.classList.toggle("world-paused", now);
    if (!now) document.dispatchEvent(new Event("visibilitychange")); // wake everything that stopped
  };
  const observer = new MutationObserver(check);
  observer.observe(document.body, { childList: true });                      // the mini-game overlay comes and goes
  const dialog = document.getElementById("project-dialog");
  if (dialog) observer.observe(dialog, { attributes: true, attributeFilter: ["open"] }); // the project details
  check();
}
