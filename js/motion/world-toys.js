/* Things to play with in the footer world:
   - the cube machine and the well: click one and it lets out a burst of floating cubes
   - the sign: click it and it says something (site.json → footer.signTexts)
   - the ball: click it to pop it up, or pick it up, throw it and watch it bounce and roll; the cube kicks it too.
   Only runs while the footer is on screen. */

import { GROUND } from "../components/footer-world.js";
import { setupCrate } from "./crate.js";
import { sfx } from "./world-sound.js";
import { worldIdle } from "./world-pause.js";

const GRAVITY = 1500;   // px / s²
const BOUNCE = 0.62;    // how much speed the ball keeps after a bounce
const ROLL_DRAG = 2.2;  // how fast it slows down on the ground (per second)
const BALL = 16;        // px
const CUBE = 32;        // px, the living cube
const MAX_THROW = 800;

const clamp = (n, min, max) => Math.max(min, Math.min(max, n));
const rand = (a, b) => a + Math.random() * (b - a);

export function setupWorldToys() {
  const world = document.querySelector(".pet-world");
  const stage = world?.querySelector(".pet-stage");
  if (!world || !stage) return;

  // A click, or Enter / Space on a focused object
  const onPress = (node, action) => {
    node.addEventListener("click", action);
    node.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") { e.preventDefault(); action(e); }
    });
  };
  const flash = (node) => {
    node.classList.remove("is-active");
    void node.offsetWidth; // restart the animation
    node.classList.add("is-active");
    setTimeout(() => node.classList.remove("is-active"), 600);
  };

  // ---- Machine and well: a burst of floating cubes
  for (const source of stage.querySelectorAll(".source")) {
    onPress(source, () => {
      flash(source);
      sfx(source.classList.contains("machine") ? "machine" : "well");
      dispatchEvent(new CustomEvent("cube-burst", { detail: { mouth: source.querySelector(".mouth") } }));
    });
  }

  // ---- Sign: says the next line
  const sign = stage.querySelector(".sign");
  const bubble = stage.querySelector(".sign-bubble");
  const lines = JSON.parse(sign?.dataset.lines || "[]");
  if (sign && bubble && lines.length) {
    let next = 0;
    let hideTimer = 0;
    onPress(sign, () => {
      flash(sign);
      sfx("tick");
      bubble.textContent = lines[next % lines.length];
      next += 1;
      bubble.hidden = false;
      bubble.style.left = `${sign.offsetLeft + sign.offsetWidth / 2 - 24}px`;
      bubble.style.bottom = `${GROUND + sign.offsetHeight + 8}px`;
      clearTimeout(hideTimer);
      hideTimer = setTimeout(() => { bubble.hidden = true; }, 4200);
    });
  }

  // ---- Lamps and the hut window: switch the lights (the sky stays dark: stars and moon are always there)
  const lamps = [...stage.querySelectorAll(".lamp")];
  const toggleLights = () => {
    const lit = world.classList.toggle("is-lit");
    for (const lamp of lamps) lamp.setAttribute("aria-pressed", String(lit));
  };
  for (const node of [...lamps, stage.querySelector(".h-window")]) {
    if (node) onPress(node, () => { if (node.classList.contains("lamp")) flash(node); sfx("lamp"); toggleLights(); });
  }

  // ---- The wooden box
  const crate = stage.querySelector(".crate");
  if (crate) setupCrate(world, stage, crate);

  // ---- Treasure chest: opens to show a link to the CV, with a few sparkles
  const chest = stage.querySelector(".chest");
  if (chest) {
    const link = chest.querySelector(".chest-link");
    link?.addEventListener("click", (e) => e.stopPropagation()); // following the link must not close the chest
    onPress(chest, (e) => {
      if (e.target === link) return;
      const open = chest.classList.toggle("is-open");
      if (link) link.hidden = !open;
      chest.setAttribute("aria-expanded", String(open));
      sfx(open ? "chest" : "tick");
      if (open) sparkle(chest);
    });
  }

  // ---- Campfire: put it out (smoke) or light it again
  const fire = stage.querySelector(".fire");
  if (fire) {
    onPress(fire, () => {
      const out = fire.classList.toggle("is-out");
      fire.setAttribute("aria-pressed", String(!out));
      sfx(out ? "hiss" : "whoosh");
      if (!out) sparkle(fire);
    });
  }

  // ---- Pond: click and the fish jumps, with a ripple
  const pond = stage.querySelector(".pond");
  if (pond) {
    onPress(pond, () => {
      pond.classList.remove("is-splash");
      void pond.offsetWidth;
      pond.classList.add("is-splash");
      sfx("splash", 0.7);
      setTimeout(() => pond.classList.remove("is-splash"), 1100);
    });
  }

  // ---- The bird in the tree flies away when you click it, and comes back a few seconds later
  const bird = stage.querySelector(".bird.perched");
  if (bird) {
    onPress(bird, () => {
      if (bird.classList.contains("is-gone")) return;
      bird.classList.add("is-gone");
      sfx("bird");
      setTimeout(() => bird.classList.remove("is-gone"), 6500);
    });
  }

  // ---- Ball
  const ball = stage.querySelector(".ball");
  if (ball) setupBall(world, stage, ball);
}

/** A few little pixels pop up above `node`. */
function sparkle(node) {
  const r = node.getBoundingClientRect();
  for (let i = 0; i < 8; i += 1) {
    const dot = document.createElement("span");
    dot.className = "sparkle";
    node.append(dot);
    const dx = rand(-22, 22);
    const dy = rand(-46, -16);
    const anim = dot.animate(
      [{ transform: "translate(0, 0) scale(1)", opacity: 1 }, { transform: `translate(${dx}px, ${dy}px) scale(0.4)`, opacity: 0 }],
      { duration: rand(500, 800), easing: "ease-out", delay: i * 40 }
    );
    anim.finished.then(() => dot.remove(), () => dot.remove());
    setTimeout(() => dot.remove(), 1400);
  }
  return r;
}

function setupBall(world, stage, ball) {
  let width = stage.clientWidth;
  let platforms = [];
  const trampolineEl = world.querySelector(".trampoline");
  let tramp = null;
  let x = ball.offsetLeft; // where it starts (the page put it at a % from the left); from now on the script moves it
  ball.style.left = "0px";
  let height = 0;
  let vx = 0;
  let vy = 0;
  let inView = false;
  let frameId = 0;
  let last = 0;
  let kickedAt = 0;
  let grab = null;
  let held = false;
  let mindHeld = false; // held in the air by the blue cube's mind power
  let justDragged = false;

  const measure = () => {
    width = stage.clientWidth;
    tramp = trampolineEl ? { left: trampolineEl.offsetLeft, right: trampolineEl.offsetLeft + trampolineEl.offsetWidth } : null;
    platforms = [...world.querySelectorAll(".platform")].map((p) => ({
      left: p.offsetLeft, right: p.offsetLeft + p.offsetWidth, top: Number(p.dataset.top)
    }));
    x = clamp(x, 0, width - BALL);
  };

  function step(dt, now) {
    if (!held) {
      const before = height;
      vy -= GRAVITY * dt;
      height += vy * dt;
      x += vx * dt;
      const wall = stage.earthPush?.(x, BALL, height); // the big earth cube is a wall
      if (wall != null) { x = wall; vx = -vx * 0.7; }

      if (x < 0) { x = 0; vx = Math.abs(vx) * 0.7; }
      if (x > width - BALL) { x = width - BALL; vx = -Math.abs(vx) * 0.7; }

      // It lands on the ground and on top of the platforms (it passes through them going up)
      let floor = null;
      if (vy <= 0) {
        const centre = x + BALL / 2;
        // The wooden box counts as a surface too: the ball can land on top of it
        const box = stage.crateState?.();
        const surfaces = box && !box.held && !box.broken
          ? platforms.concat({ left: box.x, right: box.x + box.size, top: box.height + box.size })
          : platforms;
        const top = surfaces
          .filter((p) => p.top <= before + 0.5 && p.top >= height && centre >= p.left && centre <= p.right)
          .sort((a, b) => b.top - a.top)[0];
        floor = top ? top.top : (height <= 0 ? 0 : null);
      }
      if (floor !== null) {
        height = floor;
        if (floor === 0 && tramp && x + BALL / 2 > tramp.left && x + BALL / 2 < tramp.right) {
          vy = clamp(Math.max(-vy * 1.15, 420), 0, 780); // the trampoline gives it a big bounce, every time
          sfx("boing");
          trampolineEl.animate([{ transform: "scaleY(0.4)" }, { transform: "scaleY(1)" }], { duration: 240, easing: "ease-out" });
        } else if (-vy > 90) { sfx("ball", -vy / 600); vy = -vy * BOUNCE; } else vy = 0;
      }
      if (floor !== null && vy === 0) vx *= Math.max(0, 1 - ROLL_DRAG * dt); // rolling on the floor slows down

      // The living cube kicks it when they meet
      for (const other of stage.cubes ?? []) {
        const cube = other.state();
        if (cube.dragging || now - kickedAt <= 350) continue;
        const dx = x + BALL / 2 - (cube.x + CUBE / 2);
        if (Math.abs(dx) < (BALL + CUBE) / 2 && cube.height < height + BALL && cube.height + CUBE > height) {
          const side = dx === 0 ? (cube.facing || 1) : Math.sign(dx);
          vx = side * Math.max(110, Math.abs(cube.vx) * 1.6 + 70);
          vy = Math.max(vy, 260);
          kickedAt = now;
          dispatchEvent(new CustomEvent("ball-kicked", { detail: { pet: other.pet } }));
          sfx("kick");
        }
      }
    }
    world.classList.toggle("is-high-ball", held || height > stage.offsetHeight - GROUND - BALL);
    ball.style.transform = `translate3d(${x.toFixed(1)}px, ${(-height).toFixed(1)}px, 0)`;
  }

  function frame(now) {
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    step(dt, now);
    frameId = inView && !worldIdle() ? requestAnimationFrame(frame) : 0;
  }
  function wake() {
    if (frameId || !inView || worldIdle()) return;
    last = performance.now();
    frameId = requestAnimationFrame(frame);
  }

  // Click: pop it up. Press and move: pick it up; let go to throw it.
  ball.addEventListener("click", () => {
    if (justDragged) { justDragged = false; return; }
    vy = 520;
    sfx("ball", 0.7);
    vx = rand(-140, 140);
    wake();
  });
  ball.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); vy = 520; vx = rand(-140, 140); wake(); }
  });

  const toScene = (e) => {
    const r = stage.getBoundingClientRect();
    const scale = r.width / stage.offsetWidth || 1;
    return { px: (e.clientX - r.left) / scale, ph: (r.bottom - e.clientY) / scale - GROUND };
  };
  ball.addEventListener("pointerdown", (e) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    const s = toScene(e);
    grab = { id: e.pointerId, offX: s.px - x, offH: s.ph - height, sx: e.clientX, sy: e.clientY, moved: false, samples: [] };
    try { ball.setPointerCapture(e.pointerId); } catch { /* not a real pointer */ }
  });
  ball.addEventListener("pointermove", (e) => {
    if (!grab || e.pointerId !== grab.id) return;
    if (!grab.moved) {
      if (Math.hypot(e.clientX - grab.sx, e.clientY - grab.sy) < 5) return;
      grab.moved = true;
      held = true;
      vx = vy = 0;
      ball.classList.add("is-held");
      wake();
    }
    const s = toScene(e);
    x = clamp(s.px - grab.offX, 0, width - BALL);
    height = Math.max(0, s.ph - grab.offH); // no upper limit
    const t = performance.now();
    grab.samples.push({ t, x, h: height });
    while (grab.samples.length > 2 && t - grab.samples[0].t > 120) grab.samples.shift();
  });
  function drop(throwIt) {
    const info = grab;
    grab = null;
    if (!info?.moved) return;
    held = false;
    justDragged = true;
    setTimeout(() => { justDragged = false; }, 0);
    ball.classList.remove("is-held");
    const a = info.samples[0];
    const b = info.samples[info.samples.length - 1];
    const seconds = a && b ? (b.t - a.t) / 1000 : 0;
    if (throwIt && seconds > 0.01 && performance.now() - b.t < 100) {
      vx = clamp(((b.x - a.x) / seconds) * 0.8, -MAX_THROW, MAX_THROW);
      vy = clamp(((b.h - a.h) / seconds) * 0.8, -MAX_THROW, MAX_THROW);
    } else { vx = vy = 0; }
    wake();
  }
  const letGo = (e) => {
    if (!grab || e.pointerId !== grab.id) return;
    try { ball.releasePointerCapture(e.pointerId); } catch { /* already released */ }
    drop(true);
  };
  ball.addEventListener("pointerup", letGo);
  ball.addEventListener("pointercancel", letGo);
  // Scrolling the page lets go of it, like the cube
  addEventListener("scroll", () => {
    if (!grab) return;
    try { ball.releasePointerCapture(grab.id); } catch { /* already released */ }
    drop(false);
  }, { passive: true });

  // For the wooden box (js/motion/crate.js): where the ball is, and a way to shove it
  stage.ballState = () => ({ x, height, vx, vy, size: BALL, held });
  stage.ballApi = {
    // The blue cube's mind power holds the ball in the air at this spot (scene units)
    levitate: (centre, bottom) => {
      if (grab && grab.moved) return false;
      if (!mindHeld) { mindHeld = true; vx = vy = 0; wake(); }
      held = true;
      x = clamp(centre - BALL / 2, 0, width - BALL);
      height = Math.max(0, bottom);
      return true;
    },
    release: () => {
      if (!mindHeld) return;
      mindHeld = false;
      if (!(grab && grab.moved)) held = false;
      vx = vy = 0;
      wake();
    },
    shove: (nextX, nextVx, nextVy) => {
      x = clamp(nextX, 0, width - BALL);
      vx = nextVx;
      vy = nextVy;
      wake();
    }
  };

  measure();
  addEventListener("resize", measure, { passive: true });
  addEventListener("platforms-changed", measure); // the earth cube grows or shrinks
  document.addEventListener("visibilitychange", wake);
  new IntersectionObserver(([entry]) => { inView = entry.isIntersecting; wake(); }).observe(world);
}
