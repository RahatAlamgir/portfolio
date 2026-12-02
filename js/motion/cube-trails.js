/* The trail a cube leaves behind while it is being carried (by the mouse or the tractor beam) or flies through the air
   after a throw. Every colour has its own: white pixels, teal glitch, red fire, yellow sparkles, purple smoke, green
   healing sparks. Little squares that fade out: no images, like the rest of the footer world. */

const rand = (a, b) => a + Math.random() * (b - a);
const pick = (list) => list[Math.floor(Math.random() * list.length)];

// How thick and visible a trail is: a new burst at most every `every` ms, `bursts` pieces per burst, and every piece `size` times
// bigger, `life` times longer and `reach` times further than its recipe says.
const LOUD = { every: 16, bursts: 2, size: 1.8, life: 1.5, reach: 1.4 };
const STYLES = { holo: { every: 28, bursts: 1, size: 1, life: 1, reach: 1 } }; // the hologram cube keeps its fine, light trail
const MIN_MOVE = 3;    // px: a cube that is held still leaves nothing

// One recipe per kind: `bits` makes the pieces for one burst. A piece = { w, h, color, round?, dx, dy, life, from?, to? }
const RECIPES = {
  white: () => [{ w: rand(3, 5), h: 0, color: pick(["#ffffff", "#e5e7eb", "#cbd5e1"]), dx: rand(-14, 14), dy: rand(4, 22), life: rand(350, 600) }],
  teal: () => {
    const bars = [];
    for (let i = 0; i < 2; i += 1) {
      bars.push({ w: rand(8, 20), h: rand(2, 4), color: pick(["#2dd4bf", "#5eead4", "#f0abfc", "#38bdf8"]), dx: rand(-10, 10), dy: rand(-12, 12), life: rand(160, 300), glitch: true, spread: 14 });
    }
    return bars;
  },
  red: () => [
    { w: rand(5, 9), h: 0, color: pick(["#ef4444", "#f97316", "#fde047", "#b91c1c"]), dx: rand(-8, 8), dy: rand(-48, -22), life: rand(350, 600), shrink: true },
    { w: rand(3, 6), h: 0, color: pick(["#fde047", "#fb923c"]), dx: rand(-12, 12), dy: rand(-60, -30), life: rand(300, 500), shrink: true }
  ],
  yellow: () => [{ w: rand(4, 7), h: 0, color: pick(["#fde047", "#fef9c3", "#fbbf24"]), dx: rand(-18, 18), dy: rand(-18, 18), life: rand(350, 600), twinkle: true }],
  purple: () => [{ w: rand(8, 14), h: 0, color: pick(["rgba(168,85,247,0.7)", "rgba(192,132,252,0.6)", "rgba(126,34,206,0.6)"]), round: true, dx: rand(-10, 10), dy: rand(-26, -8), life: rand(500, 800), grow: true }],
  blue: () => [{ w: rand(3, 6), h: 0, color: pick(["#60a5fa", "#93c5fd", "#dbeafe"]), dx: rand(-14, 14), dy: rand(-40, -16), life: rand(450, 750), shrink: true }],
  // earth: rock chips falling away and a little dust (no glow: it is stone)
  earth: () => [
    { w: rand(3, 6), h: 0, color: pick(["rgb(143,126,111)", "rgb(108,93,80)", "rgb(168,150,127)", "rgb(75,63,53)"]), dx: rand(-12, 12), dy: rand(16, 42), life: rand(450, 750), shrink: true },
    { w: rand(8, 14), h: 0, color: "rgba(168,150,127,0.4)", round: true, dx: rand(-10, 10), dy: rand(-6, 8), life: rand(500, 800), grow: true }
  ],
  // magma: glowing embers that rise
  magma: () => [
    { w: rand(3, 6), h: 0, color: pick(["#f97316", "#fbbf24", "#fde047", "#dc2626"]), dx: rand(-12, 12), dy: rand(-46, -18), life: rand(450, 800), shrink: true },
    { w: rand(2, 4), h: 0, color: pick(["#fde047", "#fff7ed"]), dx: rand(-16, 16), dy: rand(-30, -8), life: rand(300, 500), twinkle: true }
  ],
  // robot: grey and yellow bits of metal and a few blue sparks
  robot: () => [
    { w: rand(3, 6), h: 0, color: pick(["#94a3b8", "#cbd5e1", "#64748b", "#fbbf24"]), dx: rand(-14, 14), dy: rand(10, 40), life: rand(450, 750), shrink: true },
    { w: rand(2, 4), h: 0, color: pick(["#67e8f9", "#e0f2fe"]), dx: rand(-16, 16), dy: rand(-24, -6), life: rand(250, 450), twinkle: true }
  ],
  green: () => [{ w: rand(3, 6), h: 0, color: pick(["#4ade80", "#bbf7d0", "#22c55e"]), dx: rand(-14, 14), dy: rand(-34, -14), life: rand(450, 750), twinkle: true }]
};

// The hologram cube: glowing light pixels rising like projected data, thin scan lines, and a faint outline of the cube left behind
RECIPES.holo = () => {
  const bits = [
    { w: rand(3, 5), h: 0, color: pick(["#5eead4", "#99f6e4", "#67e8f9"]), glow: true, dx: rand(-8, 8), dy: rand(-44, -18), life: rand(700, 1100), shrink: true },
    { w: rand(14, 26), h: 1.5, color: "rgba(153, 246, 228, 0.8)", glow: true, dx: 0, dy: rand(-6, 6), life: rand(400, 600) }
  ];
  if (Math.random() < 0.35) bits.push({ w: 30, h: 30, color: "transparent", outline: true, dx: 0, dy: 0, life: 550, grow: true });
  return bits;
};

/** The trail of one cube. `kind` is its colour ("white", "teal", ...). Call `tick` every frame while it is being carried. */
export function createTrail(stage, kind) {
  const recipe = RECIPES[kind] || RECIPES.white;
  const style = STYLES[kind] || LOUD;
  let lastTime = 0;
  let lastX = null;
  let lastY = null;

  function spawn(cx, cy, bit) {
    const el = document.createElement("span");
    const w = bit.w * style.size;
    const h = (bit.h || bit.w) * (bit.h ? style.size * 0.8 : style.size);
    const life = bit.life * style.life;
    const dx = bit.dx * style.reach;
    const dy = bit.dy * style.reach;
    el.className = "trail-bit";
    const extra = `${bit.glow || (!bit.outline && !bit.glitch && bit.color.startsWith("#")) ? `box-shadow:0 0 7px 1px ${bit.color};` : ""}${bit.outline ? "border:1px solid rgba(153,246,228,0.8);box-shadow:0 0 10px rgba(45,212,191,0.6);" : ""}`;
    el.style.cssText = extra + `left:${(cx - w / 2).toFixed(1)}px;top:${(cy - h / 2).toFixed(1)}px;width:${w.toFixed(1)}px;height:${h.toFixed(1)}px;background:${bit.color};${bit.round ? "border-radius:50%;" : ""}`;
    stage.append(el);
    let frames;
    if (bit.glitch) { // jumps sideways in steps, then is gone
      frames = [
        { transform: "translate(0, 0)", opacity: 1 },
        { transform: `translate(${dx}px, ${dy}px)`, opacity: 1, offset: 0.35 },
        { transform: `translate(${-dx * 0.6}px, ${dy}px)`, opacity: 0.8, offset: 0.7 },
        { transform: `translate(${dx * 1.4}px, ${dy}px)`, opacity: 0 }
      ];
    } else {
      const end = `translate(${dx}px, ${dy}px) ${bit.shrink ? "scale(0.1)" : bit.grow ? (bit.outline ? "scale(1.35)" : "scale(2.4)") : bit.twinkle ? "scale(0.3) rotate(90deg)" : ""}`;
      frames = [{ transform: "translate(0, 0) scale(1)", opacity: 1 }, { transform: end, opacity: 0 }];
    }
    const anim = el.animate(frames, { duration: life, easing: bit.glitch ? "steps(4)" : "ease-out" });
    anim.finished.then(() => el.remove(), () => el.remove());
    setTimeout(() => el.remove(), life + 300);
  }

  return {
    /** `cx`, `cy`: the middle of the cube in scene units (from the top left of the scene) */
    tick(now, cx, cy) {
      if (document.documentElement.classList.contains("lite")) return; // the page was slow: no trails
      if (lastX !== null && Math.hypot(cx - lastX, cy - lastY) < MIN_MOVE) return;
      if (now - lastTime < style.every) return;
      lastTime = now;
      lastX = cx;
      lastY = cy;
      for (let i = 0; i < style.bursts; i += 1) for (const bit of recipe()) spawn(cx, cy, bit);
    },
    /** Forget where it was (when the carrying stops), so the next trail starts fresh */
    reset() { lastX = null; lastY = null; }
  };
}
