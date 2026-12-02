/* The GHOST cube. It floats through everything (platforms, the earth cube, the pond), shows up at random and leaves after about
   10 seconds. It is not one of the living cubes: UFOs, the red cube and the spawn limit never see it, and it cannot be killed.
   - Try to grab it and it is banished (it pops away).
   - Sometimes it possesses another cube: it floats into it and the cube starts flying around, carried by the ghost
     (the same hold the teal UFO's tractor beam uses). When the ghost is done it lowers the cube to the ground and leaves.
     If you grab the possessed cube, the ghost leaves at once and the cube is normal again.
   Settings: data/cube.json → "ghost". Style: css/components/footer-world.css (.pet-ghost, .is-possessed). */

import { GROUND } from "../components/footer-world.js";
import { sfx } from "./world-sound.js";
import { worldIdle } from "./world-pause.js";

const SIZE = 32;
const rand = (a, b) => a + Math.random() * (b - a);
const clamp = (n, min, max) => Math.max(min, Math.min(max, n));

/** `template` = a clean cube element to copy, `registry` = the living cubes. Returns { spawn, banish, present }. */
export function setupGhost(world, stage, template, registry, settings = {}) {
  const cfg = { lifeSeconds: 10, everySeconds: [45, 100], possessChance: 0.6, possessSeconds: [4, 5.5], speed: 110, ...settings };
  let ghost = null; // { node, x, h, vx, vh, age, mode, tx, th, retarget, possessAt, victim, left }
  let inView = false;
  let last = 0;

  const maxHeight = () => stage.offsetHeight - GROUND - SIZE - 24;
  const width = () => stage.clientWidth;

  function render(g, bob = 0) {
    g.node.style.transform = `translate3d(${g.x.toFixed(1)}px, ${(-(g.h + bob)).toFixed(1)}px, 0)`;
    g.node.style.setProperty("--ex", `${Math.sign(g.vx) * 2}px`);
  }

  // Float towards a point, smoothly (no gravity, nothing stops it)
  function steer(g, tx, th, speed, dt) {
    const dx = tx - g.x;
    const dh = th - g.h;
    const dist = Math.hypot(dx, dh) || 1;
    const run = Math.min(speed, dist * 2.2);
    g.vx += ((dx / dist) * run - g.vx) * Math.min(1, 4 * dt);
    g.vh += ((dh / dist) * run - g.vh) * Math.min(1, 4 * dt);
    g.x = clamp(g.x + g.vx * dt, 0, width() - SIZE);
    g.h = clamp(g.h + g.vh * dt, 0, maxHeight());
    return dist;
  }

  const wander = (g) => { g.tx = rand(30, width() - 60); g.th = rand(30, maxHeight()); g.retarget = rand(1.4, 3); };

  function chooseVictim() {
    const free = registry.filter((c) => !c.busy() && c.kind !== "earth"); // (the earth cube is too heavy: it turns into a block now and then)
    return free.length ? free[Math.floor(Math.random() * free.length)] : null;
  }

  // The ghost lets the cube go. `grabbed`: somebody took hold of the cube, so the ghost is gone right away.
  function release(g, grabbed) {
    const v = g.victim;
    g.victim = null;
    if (v) {
      v.pet.classList.remove("is-possessed");
      v.unbeam(); // (if the cube is being dragged, this only clears the hold)
      g.x = clamp(v.state().x, 0, width() - SIZE);
      g.h = Math.max(0, v.state().height);
      g.node.style.opacity = "";
      sfx("pop");
    }
    leave(grabbed ? 150 : 700);
  }

  function leave(ms = 700) {
    const g = ghost;
    if (!g || g.leaving) return;
    if (g.victim) return release(g, false);
    g.leaving = true;
    g.node.style.pointerEvents = "none";
    const anim = g.node.animate([{ opacity: 1 }, { opacity: 0, offset: 1 }], { duration: ms, easing: "ease-in", fill: "forwards" });
    const done = () => { g.node.remove(); if (ghost === g) ghost = null; };
    anim.finished.then(done, done);
    setTimeout(done, ms + 300);
  }

  function banish() { // grabbed (or the spawn menu's Kill): it pops away
    if (!ghost || ghost.leaving) return;
    sfx("pop");
    if (ghost.victim) release(ghost, true);
    else leave(150);
  }

  function frame(now) {
    const g = ghost;
    if (!g) return;
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    if (!worldIdle() && !g.leaving) {
      g.age += dt;
      if (g.mode === "float") {
        if ((g.retarget -= dt) <= 0) wander(g);
        steer(g, g.tx, g.th, cfg.speed * 0.6, dt);
        render(g, Math.sin(g.age * 3) * 4);
        if (!g.tried && g.age > g.possessAt) {
          g.tried = true;
          const v = Math.random() < cfg.possessChance ? chooseVictim() : null;
          if (v) { g.victim = v; g.mode = "seek"; }
        }
        if (g.age >= cfg.lifeSeconds) leave();
      } else if (g.mode === "seek") {
        const v = g.victim;
        const s = v.state();
        if (v.busy() || !registry.includes(v)) { g.victim = null; g.mode = "float"; g.tried = false; g.possessAt = g.age + 0.8; } // somebody got there first: pick again
        else if (steer(g, s.x, s.height, cfg.speed * 1.8, dt) < 12 && v.beam(s.x + SIZE / 2, s.height)) { // inside the cube now
          g.mode = "possess";
          g.left = rand(...cfg.possessSeconds);
          g.node.style.opacity = "0";
          v.pet.classList.add("is-possessed");
          sfx("psy");
          wander(g);
        } else if (g.mode === "seek" && g.age > cfg.lifeSeconds) { g.victim = null; leave(); return requestAnimationFrame(frame); }
        else render(g, Math.sin(g.age * 3) * 4);
      } else { // possess / descend: the cube is carried where the ghost goes
        g.left -= dt;
        if (g.mode === "possess") {
          if ((g.retarget -= dt) <= 0) { wander(g); g.th = Math.max(g.th, 40); }
          steer(g, g.tx, g.th, cfg.speed, dt);
          if (g.left <= 0) { g.mode = "descend"; g.tx = g.x; g.th = 0; }
        } else {
          steer(g, g.tx, 0, cfg.speed, dt);
          if (g.h < 2) { release(g, false); return requestAnimationFrame(frame); }
        }
        const bob = g.mode === "possess" ? Math.sin(g.age * 5) * 3 : 0;
        if (!g.victim.beam(g.x + SIZE / 2, Math.max(0, g.h + bob))) { release(g, true); return requestAnimationFrame(frame); } // grabbed
      }
    }
    if (ghost) requestAnimationFrame(frame);
  }

  function spawn() {
    if (ghost) return;
    const node = template.cloneNode(true);
    node.classList.add("pet-ghost");
    node.setAttribute("aria-hidden", "true");
    node.addEventListener("pointerdown", (e) => { e.preventDefault(); banish(); }); // a touch is enough to chase it away
    stage.append(node);
    const g = { node, x: rand(20, width() - 60), h: rand(40, maxHeight()), vx: 0, vh: 0, age: 0, mode: "float", tx: 0, th: 0, retarget: 0, possessAt: rand(1.5, 3), tried: false, victim: null, left: 0, leaving: false };
    wander(g);
    ghost = g;
    render(g);
    node.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 600 });
    sfx("psy");
    last = performance.now();
    requestAnimationFrame(frame);
  }

  // Now and then one drifts by on its own (only while the footer is on screen)
  new IntersectionObserver(([entry]) => { inView = entry.isIntersecting; }).observe(world);
  (async function visits() {
    for (;;) {
      await new Promise((resolve) => setTimeout(resolve, rand(...cfg.everySeconds) * 1000));
      if (inView && !worldIdle() && !ghost) spawn();
    }
  })();

  stage.ghostState = () => (ghost ? { mode: ghost.mode, age: Math.round(ghost.age * 10) / 10, victim: !!ghost.victim, tried: ghost.tried } : null); // (for looking at it from the console)
  return { spawn, banish, present: () => !!ghost && !ghost.leaving };
}
