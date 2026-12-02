/* The wooden box in the footer world.
   - It falls, bounces a little, spins in the air and settles flat on the ground and on the platforms.
     On the trampoline it bounces high a few times.
   - Drag it and throw it. The living cube pushes it when it walks into it (js/motion/living-cube.js uses
     stage.crateApi / stage.crateState). Dropped in the pond, it floats (and a burning box goes out).
   - It breaks into planks if it lands too hard (a long fall or a hard throw), and a new box drops in a few seconds later.
   - Put it in the campfire and it catches fire; after a few seconds it burns up (a burning box can relight a fire that is out).
   - The box and the ball push each other: the light ball is knocked away, the heavy box gives a little.
   - A thrown box is a weapon: it stuns the cube it hits, and it knocks the UFO out of the air (hard enough, and the UFO
     breaks: js/motion/ufo.js reads stage.crateState and calls stage.crateApi.bounceOff).
   Only runs while the footer is on screen. */

import { GROUND } from "../components/footer-world.js";
import { sfx } from "./world-sound.js";
import { worldIdle } from "./world-pause.js";

const SIZE = 28;           // px
const CUBE = 32;           // px, the living cube
const GRAVITY = 1500;      // px / s²
const BOUNCE = 0.42;       // how much speed it keeps when it lands
const SLIDE_DRAG = 9;      // how fast it stops sliding (per second)
const MAX_THROW = 800;     // px / s
const BREAK_SPEED = 900;   // px / s: landing harder than this breaks it (about a 270 px fall)
const HIT_SPEED = 300;     // px / s: a box moving faster than this hurts what it hits
const BURN_SECONDS = 4.5;
const RESPAWN_SECONDS = 3.5;

const clamp = (n, min, max) => Math.max(min, Math.min(max, n));
const rand = (a, b) => a + Math.random() * (b - a);
const flatAngle = (deg) => Math.round(deg / 90) * 90; // the nearest way it can lie flat

export function setupCrate(world, stage, crate) {
  const pondEl = world.querySelector(".pond");
  const fireEl = world.querySelector(".fire");
  const trampEl = world.querySelector(".trampoline");
  let width = stage.clientWidth;
  let platforms = [];
  let pond = null;
  let fire = null;
  let tramp = null;
  let x = crate.offsetLeft; // where it starts (the page put it at a % from the left); from now on the script moves it
  const startX = x;
  crate.style.left = "0px";
  let height = 0;
  let vx = 0;
  let vy = 0;
  let rot = 0;     // degrees
  let spin = 0;    // degrees / second
  let floating = false;
  let floatTime = 0;
  let trampBounces = 0; // bounces in a row on the trampoline
  let burn = 0;    // seconds of burning left (0 = not burning)
  let broken = false;
  let held = false;
  let mindHeld = false; // held in the air by the blue cube's mind power
  let grab = null;
  let hitCooldown = 0;
  let prevX = x; // where it was last frame (how fast it is really moving, even when it is pushed or carried)
  let inView = false;
  let frameId = 0;
  let last = 0;

  const measure = () => {
    width = stage.clientWidth;
    pond = pondEl ? { left: pondEl.offsetLeft, right: pondEl.offsetLeft + pondEl.offsetWidth } : null;
    fire = fireEl ? { left: fireEl.offsetLeft, right: fireEl.offsetLeft + fireEl.offsetWidth, base: Math.max(0, parseFloat(fireEl.style.bottom) - GROUND) } : null;
    tramp = trampEl ? { left: trampEl.offsetLeft, right: trampEl.offsetLeft + trampEl.offsetWidth } : null;
    platforms = [...world.querySelectorAll(".platform")].map((p) => ({
      left: p.offsetLeft, right: p.offsetLeft + p.offsetWidth, top: Number(p.dataset.top)
    }));
    x = clamp(x, 0, width - SIZE);
  };

  const overPond = () => pond && x + SIZE / 2 > pond.left + 6 && x + SIZE / 2 < pond.right - 6;
  const overTramp = () => tramp && x + SIZE / 2 > tramp.left + 4 && x + SIZE / 2 < tramp.right - 4;
  const inFire = () => fire && fireEl && x + SIZE > fire.left + 6 && x < fire.right - 6 && height >= fire.base - 4 && height < fire.base + 22; // (the fire stands on a platform)

  // Pieces of wood (or ash) fly out of the box
  function shatter(ash) {
    const cx = x + SIZE / 2;
    const base = stage.offsetHeight - GROUND - height - SIZE / 2; // from the top of the scene
    const colors = ash ? ["#3f3f46", "#52525b", "#f97316", "#27272a"] : ["#b45309", "#92400e", "#7c2d12", "#d97706"];
    for (let i = 0; i < 12; i += 1) {
      const piece = document.createElement("span");
      piece.className = "crate-piece";
      const long = Math.random() < 0.5;
      piece.style.cssText = `left:${cx - 6}px;top:${base - 2}px;width:${long ? 12 : 5}px;height:${long ? 4 : 5}px;background:${colors[i % colors.length]}`;
      stage.append(piece);
      const dx = rand(-60, 60);
      const dy = rand(-70, -20);
      const anim = piece.animate([
        { transform: "translate(0, 0) rotate(0deg)", opacity: 1 },
        { transform: `translate(${dx * 0.6}px, ${dy}px) rotate(${rand(-180, 180)}deg)`, opacity: 1, offset: 0.45 },
        { transform: `translate(${dx}px, ${rand(30, 70)}px) rotate(${rand(-360, 360)}deg)`, opacity: 0 }
      ], { duration: rand(700, 1100), easing: "ease-in" });
      anim.finished.then(() => piece.remove(), () => piece.remove());
      setTimeout(() => piece.remove(), 1500);
    }
  }

  function breakCrate(ash = false) {
    if (broken) return;
    shatter(ash);
    sfx("crack");
    broken = true;
    held = false;
    grab = null;
    burn = 0;
    crate.classList.remove("is-burning", "is-held");
    crate.classList.add("is-broken");
    setTimeout(respawn, RESPAWN_SECONDS * 1000);
  }
  // A new box drops in from above, back near where the first one was
  function respawn() {
    broken = false;
    sfx("pop");
    x = clamp(startX, 0, width - SIZE);
    height = 150;
    vx = vy = spin = rot = 0;
    floating = false;
    crate.classList.remove("is-broken");
    crate.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 400 });
    wake();
  }

  function ignite() {
    if (burn > 0) return;
    burn = BURN_SECONDS;
    sfx("whoosh");
    crate.classList.add("is-burning");
  }
  function extinguish() {
    burn = 0;
    crate.classList.remove("is-burning");
  }

  // What the box hits while it is flying: the living cube (it is stunned)
  function hitThings() {
    if (hitCooldown > 0) return;
    for (const other of stage.cubes ?? []) {
      const cube = other.state();
      if (cube.dragging) continue;
      const overlap = x < cube.x + CUBE && x + SIZE > cube.x && height < cube.height + CUBE && height + SIZE > cube.height;
      if (!overlap) continue;
      const direction = Math.sign(vx) || (x + SIZE / 2 < cube.x + CUBE / 2 ? 1 : -1);
      other.hit(direction);
      hitCooldown = 0.8;
      sfx("thunk");
      bounceOffBody(); // the box bounces off whatever it hit
      return;
    }
  }
  function bounceOffBody() {
    vx = -vx * 0.35;
    vy = Math.abs(vy) * 0.25 + 120;
    spin = rand(-260, 260);
  }

  // The ball and the box push each other. The ball is light (mass 1), the box heavy (mass 4); a box you hold does not give way.
  function collideWithBall(dt) {
    const ball = stage.ballState?.();
    if (!ball || broken) return;
    const size = ball.size;
    const overlapX = Math.min(ball.x + size, x + SIZE) - Math.max(ball.x, x);
    const overlapY = Math.min(ball.height + size, height + SIZE) - Math.max(ball.height, height);
    if (overlapX <= 0 || overlapY <= 0) return;
    if (overlapX > overlapY) return; // mostly above or below: the ball lands on top of the box in its own code
    const side = ball.x + size / 2 < x + SIZE / 2 ? -1 : 1; // which side of the box the ball is on
    const boxSpeed = dt > 0 ? clamp((x - prevX) / dt, -900, 900) : vx;
    const v1 = ball.vx;
    const v2 = held || boxSpeed !== 0 ? boxSpeed : vx;
    const approaching = side < 0 ? v1 > v2 || boxSpeed < 0 : v1 < v2 || boxSpeed > 0;
    let nextBallV = v1;
    let nextBoxV = vx;
    if (approaching) {
      const m1 = 1;
      const m2 = held ? 1e6 : 4;
      nextBallV = (((m1 - m2) * v1 + 2 * m2 * v2) / (m1 + m2)) * 0.9;
      nextBoxV = (((m2 - m1) * v2 + 2 * m1 * v1) / (m1 + m2)) * 0.9;
      if (Math.sign(nextBallV) !== side) nextBallV = side * Math.max(Math.abs(nextBallV), 70); // it always ends up moving away
    } else nextBallV = side * Math.max(Math.abs(v1), 40);
    stage.ballApi.shove(ball.x + side * overlapX, nextBallV, Math.max(ball.vy, 90)); // knocked clear, with a little pop
    if (!held) { vx = nextBoxV; spin = clamp(spin + side * -40, -480, 480); }
  }

  function step(dt) {
    if (hitCooldown > 0) hitCooldown -= dt;
    if (!broken && !held) {
      if (floating) {
        // Floating in the pond: bobbing, drifting a little, turning flat
        floatTime += dt;
        vx *= Math.max(0, 1 - 1.4 * dt);
        x = clamp(x + vx * dt, 0, width - SIZE);
        height = -4 + Math.sin(floatTime * 3) * 1.2;
        rot += (flatAngle(rot) - rot) * Math.min(1, 6 * dt);
        if (burn > 0) extinguish(); // the water puts a fire out
        if (!overPond()) { floating = false; height = 0; vy = 0; }
      } else {
        const before = height;
        vy -= GRAVITY * dt;
        height += vy * dt;
        x += vx * dt;
        const wall = stage.earthPush?.(x, SIZE, height); // the big earth cube is a wall
        if (wall != null) { x = wall; vx = -vx * 0.4; }
        rot += spin * dt;
        if (x < 0) { x = 0; vx = Math.abs(vx) * 0.5; spin = -spin * 0.5; }
        if (x > width - SIZE) { x = width - SIZE; vx = -Math.abs(vx) * 0.5; spin = -spin * 0.5; }

        // It lands on the ground and on top of the platforms (it passes through them going up)
        let floor = null;
        if (vy <= 0) {
          const centre = x + SIZE / 2;
          const top = platforms
            .filter((p) => p.top <= before + 0.5 && p.top >= height && centre >= p.left && centre <= p.right)
            .sort((a, b) => b.top - a.top)[0];
          floor = top ? top.top : (height <= 0 ? 0 : null);
        }
        if (floor !== null) {
          const impact = -vy;
          height = floor;
          if (floor === 0 && overPond()) { floating = true; floatTime = 0; vy = 0; spin = 0; }
          else if (floor === 0 && overTramp() && trampBounces < 6) {
            // The trampoline: a big bounce (never a break), a few times in a row
            trampBounces += 1;
            vy = clamp(impact * 1.05 + 80, 420, 760);
            spin = rand(-1, 1) * 360;
            sfx("boing");
            trampEl.animate([{ transform: "scaleY(0.35)" }, { transform: "scaleY(1)" }], { duration: 260, easing: "ease-out" });
          }
          else if (impact > BREAK_SPEED) breakCrate(burn > 0);
          else if (impact > 150) { sfx("knock", impact / 700); vy = impact * BOUNCE; spin = rand(-1, 1) * Math.min(420, impact * 0.6); } // bounces and tumbles
          else {
            vy = 0;
            spin = 0;
            vx *= Math.max(0, 1 - SLIDE_DRAG * dt); // it stops sliding quickly
            if (Math.abs(vx) < 4) vx = 0;
            rot += (flatAngle(rot) - rot) * Math.min(1, 12 * dt); // settles flat
          }
        }
      }

      if (!overTramp()) trampBounces = 0;

      // Fire: it catches fire in the campfire, burns for a few seconds and burns up. A burning box relights a fire that went out.
      if (!broken) {
        if (burn === 0 && fireEl && !fireEl.classList.contains("is-out") && inFire()) ignite();
        if (burn > 0) {
          burn -= dt;
          if (burn <= 0) breakCrate(true);
          else if (fireEl && fireEl.classList.contains("is-out") && inFire()) {
            fireEl.classList.remove("is-out");
            fireEl.setAttribute("aria-pressed", "true");
          }
        }
      }
      if (!broken && Math.hypot(vx, vy) >= HIT_SPEED) hitThings();
    }
    if (!broken) collideWithBall(dt);
    prevX = x;
    if (broken) return;

    // While it is held it hangs a little to the side of where it is carried. The angle is kept in `rot`, so when it is
    // let go it carries on from that angle (it does not jump to another one).
    if (held && grab) {
      const a = grab.samples[0];
      const b = grab.samples[grab.samples.length - 1];
      const speedX = a && b && b.t > a.t ? (b.x - a.x) / ((b.t - a.t) / 1000) : 0;
      rot += (clamp(-speedX * 0.03, -20, 20) - rot) * Math.min(1, 14 * dt);
    }
    // A tilted square is taller than it is wide: lift it so its lowest corner sits on the floor instead of sinking into it
    const radians = (rot * Math.PI) / 180;
    const lift = (SIZE / 2) * (Math.abs(Math.cos(radians)) + Math.abs(Math.sin(radians)) - 1);
    crate.style.transform = `translate3d(${x.toFixed(1)}px, ${(-(height + lift)).toFixed(1)}px, 0) rotate(${rot.toFixed(1)}deg)`;
  }

  function frame(now) {
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    step(dt);
    frameId = inView && !worldIdle() ? requestAnimationFrame(frame) : 0;
  }
  function wake() {
    if (frameId || !inView || worldIdle()) return;
    last = performance.now();
    frameId = requestAnimationFrame(frame);
  }

  // For the living cube and the UFO: where the box is and how it moves; plus ways to push it or bounce it off something
  stage.crateState = () => {
    const speed = Math.hypot(vx, vy);
    return {
      x, height, size: SIZE, held, vx, vy, speed,
      still: !held && !broken && vy === 0,            // resting: the cube treats it as something to push
      flying: !held && !broken && speed > HIT_SPEED,   // moving fast: it hits what it meets
      broken
    };
  };
  stage.crateApi = {
    // The blue cube's mind power holds the box in the air at this spot (`centre`, `bottom` in scene units; `tilt` = angle)
    levitate: (centre, bottom, tilt = 0) => {
      if (broken || (grab && grab.moved)) return false; // gone, or somebody is holding it with the mouse
      if (!mindHeld) { mindHeld = true; floating = false; trampBounces = 0; vx = vy = spin = 0; wake(); }
      held = true;
      x = clamp(centre - SIZE / 2, 0, width - SIZE);
      height = Math.max(0, bottom);
      rot += (tilt - rot) * 0.15;
      return true;
    },
    release: () => {
      if (!mindHeld) return;
      mindHeld = false;
      if (!(grab && grab.moved)) held = false;
      vx = vy = spin = 0;
      wake();
    },
    push: (dx) => {
      if (held || broken) return 0;
      const next = clamp(x + dx, 0, width - SIZE);
      const moved = next - x;
      x = next;
      vx = 0;
      return moved;
    },
    bounceOff: bounceOffBody,
    // The magma cube touches it: it catches fire
    ignite: () => { if (broken) return; ignite(); wake(); },
    // The red cube's super charge slams into the box: it flies off
    kick: (nextVx, nextVy) => {
      if (held || broken) return false;
      vx = nextVx;
      vy = nextVy;
      spin = nextVx * 0.5;
      wake();
      return true;
    }
  };

  // Press and move: pick it up; let go to drop or throw it. (A plain click does nothing.)
  const toScene = (e) => {
    const r = stage.getBoundingClientRect();
    const scale = r.width / stage.offsetWidth || 1;
    return { px: (e.clientX - r.left) / scale, ph: (r.bottom - e.clientY) / scale - GROUND };
  };
  crate.addEventListener("pointerdown", (e) => {
    if (broken || (e.pointerType === "mouse" && e.button !== 0)) return;
    const s = toScene(e);
    grab = { id: e.pointerId, offX: s.px - x, offH: s.ph - height, sx: e.clientX, sy: e.clientY, moved: false, samples: [] };
    try { crate.setPointerCapture(e.pointerId); } catch { /* not a real pointer */ }
  });
  crate.addEventListener("pointermove", (e) => {
    if (!grab || e.pointerId !== grab.id) return;
    if (!grab.moved) {
      if (Math.hypot(e.clientX - grab.sx, e.clientY - grab.sy) < 5) return;
      grab.moved = true;
      held = true;
      floating = false;
      trampBounces = 0;
      vx = vy = spin = 0;
      crate.classList.add("is-held");
      wake();
    }
    const s = toScene(e);
    x = clamp(s.px - grab.offX, 0, width - SIZE);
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
    crate.classList.remove("is-held");
    const a = info.samples[0];
    const b = info.samples[info.samples.length - 1];
    const seconds = a && b ? (b.t - a.t) / 1000 : 0;
    if (throwIt && seconds > 0.01 && performance.now() - b.t < 100) {
      vx = clamp(((b.x - a.x) / seconds) * 0.8, -MAX_THROW, MAX_THROW);
      vy = clamp(((b.h - a.h) / seconds) * 0.8, -MAX_THROW, MAX_THROW);
      spin = clamp(vx * 0.6, -480, 480); // a thrown box tumbles
    } else { vx = vy = spin = 0; }
    wake();
  }
  const letGo = (e) => {
    if (!grab || e.pointerId !== grab.id) return;
    try { crate.releasePointerCapture(e.pointerId); } catch { /* already released */ }
    drop(true);
  };
  crate.addEventListener("pointerup", letGo);
  crate.addEventListener("pointercancel", letGo);
  // Scrolling the page lets go of it, like the cube and the ball
  addEventListener("scroll", () => {
    if (!grab) return;
    try { crate.releasePointerCapture(grab.id); } catch { /* already released */ }
    drop(false);
  }, { passive: true });

  measure();
  addEventListener("resize", measure, { passive: true });
  addEventListener("platforms-changed", measure); // the earth cube grows or shrinks
  document.addEventListener("visibilitychange", wake);
  new IntersectionObserver(([entry]) => { inView = entry.isIntersecting; wake(); }).observe(world);
}
