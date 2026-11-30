/* Shared horizontal slide helpers (project dialog and project pages).
   Smoothness comes from: only transform + opacity animate (compositor), images are decoded before
   anything moves, the page ignores the pointer meanwhile, and old/new content move together. */

export const motionOn = () => {
  const root = document.documentElement.classList;
  return root.contains("motion") && !root.contains("no-fx-slide-animations"); // effects.slideAnimations in site.json
};

export const EASE = "cubic-bezier(0.45, 0, 0.15, 1)"; // gentle start, soft landing

/** Slide `nodes` from translateX(from) to translateX(to) px, fading at the off-screen end. */
export function playSlide(nodes, from, to, ms, easing = EASE) {
  // The timer is a safety net: animations do not progress in a hidden tab, and callers must never get stuck.
  return Promise.race([
    Promise.all([].concat(nodes).map((node) =>
      node.animate(
        [{ transform: `translateX(${from}px)`, opacity: from === 0 ? 1 : 0 }, { transform: `translateX(${to}px)`, opacity: to === 0 ? 1 : 0 }],
        { duration: ms, easing, fill: "forwards" }
      ).finished.catch(() => {})
    )),
    new Promise((resolve) => setTimeout(resolve, ms + 150))
  ]);
}

export const clearSlide = (nodes) => [].concat(nodes).forEach((n) => n.getAnimations().forEach((a) => a.cancel()));

/** Load and decode every image inside `root` so nothing pops in while it slides. */
export function decodeImages(root, maxWait = 350) {
  const images = [...root.querySelectorAll("img")];
  images.forEach((img) => { img.loading = "eager"; });
  // Images already in the cache only need decoding, which is quick: do not make the click wait long for them
  const wait = images.every((img) => img.complete && img.naturalWidth) ? Math.min(maxWait, 120) : maxWait;
  return Promise.race([
    Promise.all(images.map((img) => (img.decode ? img.decode().catch(() => {}) : null))),
    new Promise((resolve) => setTimeout(resolve, wait))
  ]);
}

/** Hint the browser to give these nodes their own layers, only while they move. */
export const setMoving = (nodes, on) => [].concat(nodes).forEach((n) => { n.style.willChange = on ? "transform, opacity" : ""; });
