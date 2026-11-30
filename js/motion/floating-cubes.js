/* A few small pixel cubes (like the ones in the logo) drift slowly upward near the edges of the page,
   and also move with the scroll: scrolling down pushes them up faster, scrolling up brings them back down.
   Each cube has its own depth, so they move at different speeds (a light parallax).
   The cubes are solid (never see-through), so two cubes crossing never look brighter, and they grow / shrink at the
   ends of each trip instead of fading. Only transform changes, so it stays cheap. Skipped for reduced-motion visitors (see motion.js). */

const COUNT_WIDE = 10;
const COUNT_NARROW = 5;
const FADE = 0.12; // share of each trip spent growing in / shrinking out (the cube has no size when it wraps around)

// Deterministic "random" so the layout is the same every visit (and easy to tweak)
const pick = (i, mod, offset = 0) => ((i * 37 + 11) % mod) + offset;

export function setupFloatingCubes() {
  const layer = document.createElement("div");
  layer.className = "cube-layer";
  layer.setAttribute("aria-hidden", "true");

  const count = matchMedia("(max-width: 640px)").matches ? COUNT_NARROW : COUNT_WIDE;
  const cubes = [];
  for (let i = 0; i < count; i += 1) {
    const node = document.createElement("span");
    node.className = "cube";
    const size = pick(i, 12, 9); // 9 to 20 px
    node.style.setProperty(i % 2 === 0 ? "left" : "right", `${pick(i, 9, 2)}%`); // 2% to 10% from the edge
    node.style.setProperty("--size", `${size}px`);
    layer.append(node);
    cubes.push({
      node,
      tripSeconds: pick(i, 18, 26),                    // 26 to 43 s per trip on its own
      start: pick(i + 3, 100) / 100,                   // where on the trip it begins
      sway: (pick(i, 5) - 2) * 14,                     // sideways drift in px
      depth: 0.5 + (pick(i, 7) / 6) * 1.5              // how strongly scrolling moves it (0.5 to 2)
    });
  }
  document.body.prepend(layer);

  let height = innerHeight;
  addEventListener("resize", () => { height = innerHeight; }, { passive: true });

  function frame(now) {
    const seconds = now / 1000;
    const scrolled = scrollY / Math.max(height, 1) * 0.3; // 1 screen of scrolling = 30% of a trip, times depth
    for (const c of cubes) {
      const raw = c.start + seconds / c.tripSeconds + scrolled * c.depth;
      const p = raw - Math.floor(raw);                 // 0..1 progress along the trip, wraps both ways
      const y = height * (1 - p * 1.2);                // from just below the screen to above the top
      const x = Math.sin(p * Math.PI * 2) * c.sway;
      const fade = Math.min(1, p / FADE, (1 - p) / FADE);
      c.node.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) scale(${fade.toFixed(3)})`;
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
