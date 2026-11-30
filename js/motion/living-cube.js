/* The cube in the footer lives on its own: it walks around the little world, climbs up onto the platforms,
   hops down again, glances around and rests. Its eyes follow the mouse, and a click or tap makes it hop.
   Only runs while the footer is on screen.

   The cube never passes through a platform: it walks under the low ones, hits its head if a hop is too high,
   and climbs by jumping from beside a platform (never from underneath it).

   You can pick it up with the mouse (or a finger), carry it and let go. A short drop is fine; falling from high
   stuns it for a moment (crossed-out eyes, stars) before it shakes itself off. */

import { GROUND, PLATFORM_THICK } from "../components/footer-world.js";

const SIZE = 32;          // px, width and height of the cube (see .pet in footer-world.css)
const GRAVITY = 1500;     // px / s²
const WALK = 60;          // px / s
const MAX_JUMP_UP = 100;  // px, highest platform it will try to reach
const APEX_MARGIN = 34;   // px, how far above the platform a climbing jump peaks
const MAX_AIR_SPEED = 230; // px / s, sideways speed it will allow itself in a jump
const STUN_SPEED = 600;    // px / s, landing harder than this after being dropped stuns it (about a 120 px fall)
const STUN_SECONDS = 2.4;
const BOUNCE_MIN = 540;    // px / s, the weakest and the strongest bounce on the trampoline
const BOUNCE_MAX = 780;
const SWIM_SPEED = 26;     // px / s
const SUNK = 9;            // px, how far down in the water it floats (its feet are this far below the bank)
const MAX_THROW = 700;     // px / s, the fastest it can be thrown

const clamp = (n, min, max) => Math.max(min, Math.min(max, n));
const rand = (a, b) => a + Math.random() * (b - a);
const pickOne = (list) => list[Math.floor(Math.random() * list.length)];

export function setupLivingCube() {
  const world = document.querySelector(".pet-world");
  const stage = world?.querySelector(".pet-stage");
  const pet = world?.querySelector(".pet");
  const cube = pet?.querySelector(".pet-cube");
  const bob = pet?.querySelector(".pet-bob");
  if (!world || !stage || !pet || !cube || !bob) return;

  let width = stage.clientWidth; // in scene units: the scene is scaled down as a whole on small screens
  let platforms = [];            // { left, right, top }: top = height of the walking surface above the ground
  let x = width * 0.4;
  let height = 0;                // height of the cube's feet above the ground
  let vx = 0;
  let vy = 0;
  let grounded = true;
  let surface = 0;               // height of whatever it stands on
  let mode = "idle";             // idle | walk
  let timer = 1;
  let target = 0;
  let plan = null;               // a climb: walk to the launch spot beside a platform, then jump
  let airSpeed = null;           // sideways speed to start once a climbing jump has cleared the platform top
  let airFrom = 0;
  let facing = 1;
  let dragging = false;          // held by the mouse
  let thrown = false;            // in the air after being let go (only then can a landing stun it)
  let stun = 0;                  // seconds of stun left
  let grab = null;               // the pointer that is holding it
  let justDragged = false;
  let bouncesLeft = 0;           // bounces still to go in the current trampoline series
  let trampCool = 0;             // seconds before it bounces on the trampoline by itself again
  let climbed = false;           // it jumped up onto a platform and has not landed yet
  let lastSay = -1e9;
  let lastPointer = -1e9;
  let inView = false;
  let frameId = 0;
  let last = 0;

  const trampolineEl = world.querySelector(".trampoline");
  const bubble = pet.querySelector(".pet-bubble");
  let comments = {};
  try { comments = JSON.parse(pet.dataset.comments || "{}"); } catch { comments = {}; }
  let bubbleTimer = 0;
  let tramp = null;              // { left, right }: where the trampoline is, in scene units
  const pondEl = world.querySelector(".pond");
  let pond = null;               // { left, right }: where the pond is
  let swimming = false;
  let swimTime = 0;
  let swimLeft = 0;              // seconds left in the water
  let swimDir = 1;
  let pondCool = 0;              // seconds before it can fall into the pond again

  const measure = () => {
    width = stage.clientWidth;
    tramp = trampolineEl ? { left: trampolineEl.offsetLeft, right: trampolineEl.offsetLeft + trampolineEl.offsetWidth } : null;
    pond = pondEl ? { left: pondEl.offsetLeft, right: pondEl.offsetLeft + pondEl.offsetWidth } : null;
    platforms = [...world.querySelectorAll(".platform")].map((p) => ({
      left: p.offsetLeft,
      right: p.offsetLeft + p.offsetWidth,
      top: Number(p.dataset.top)
    }));
    x = clamp(x, 0, width - SIZE);
  };

  const overPond = () => pond && x + SIZE / 2 > pond.left + 8 && x + SIZE / 2 < pond.right - 8;

  // A splash of water drops at the surface of the pond
  function splash(strength = 1) {
    if (!pondEl) return;
    const cx = x + SIZE / 2;
    const base = stage.offsetHeight - GROUND - 1; // the water surface, from the top of the scene
    for (let i = 0; i < 8 * strength; i += 1) {
      const drop = document.createElement("span");
      drop.className = "splash-drop";
      drop.style.left = `${cx - 2}px`;
      drop.style.top = `${base - 2}px`;
      stage.append(drop);
      const dx = rand(-26, 26);
      const up = rand(14, 34) * strength;
      const anim = drop.animate(
        [{ transform: "translate(0, 0)", opacity: 1 }, { transform: `translate(${dx * 0.6}px, ${-up}px)`, opacity: 1, offset: 0.45 }, { transform: `translate(${dx}px, 4px)`, opacity: 0 }],
        { duration: rand(450, 700), easing: "ease-out" }
      );
      anim.finished.then(() => drop.remove(), () => drop.remove());
      setTimeout(() => drop.remove(), 1000);
    }
  }

  // It falls into the pond (walked in, landed in it, or was dropped in it) and swims to a bank
  function fallIn(impact = 300) {
    swimming = true;
    swimTime = 0;
    swimLeft = rand(2.6, 4.2);
    swimDir = x + SIZE / 2 < (pond.left + pond.right) / 2 ? -1 : 1; // swims towards the nearer bank
    if (Math.random() < 0.3) swimDir = -swimDir;
    grounded = false;
    vx = vy = 0;
    plan = null;
    airSpeed = null;
    mode = "idle";
    bouncesLeft = 0;
    thrown = false;
    surface = 0;
    pet.classList.add("is-swimming");
    splash(impact > 450 ? 1.5 : 1);
    say("swim", 0.85);
  }
  // Out of the water: a little hop onto the bank
  function climbOut() {
    swimming = false;
    pet.classList.remove("is-swimming");
    pondCool = 4;
    height = 0;
    x = swimDir > 0 ? pond.right - SIZE / 2 - 6 : pond.left - SIZE / 2 + 6; // right at the edge, so the hop lands on the bank
    jump(330, swimDir * 85);
    splash(0.6);
  }

  const overTramp = () => tramp && x + SIZE / 2 > tramp.left + 6 && x + SIZE / 2 < tramp.right - 6;

  // Now and then the cube says something (a little speech bubble); never twice within a few seconds
  function say(kind, chance = 1) {
    const list = comments[kind];
    if (!bubble || !list?.length || Math.random() > chance) return;
    const now = performance.now();
    if (now - lastSay < 5000) return;
    lastSay = now;
    bubble.textContent = pickOne(list);
    bubble.hidden = false;
    placeBubble();
    clearTimeout(bubbleTimer);
    bubbleTimer = setTimeout(() => { bubble.hidden = true; }, 2800);
  }
  // Keep the bubble inside the scene when the cube is near a side
  function placeBubble() {
    if (!bubble || bubble.hidden) return;
    const bw = bubble.offsetWidth;
    const wanted = x + SIZE / 2 - bw / 2;
    const inside = clamp(wanted, 4, width - bw - 4);
    bubble.style.left = `${(inside - x).toFixed(1)}px`;
    bubble.style.setProperty("--tail", `${clamp(x + SIZE / 2 - inside - 4, 8, bw - 16).toFixed(1)}px`);
  }

  // The wooden box (js/motion/crate.js): on the same level it is solid. Walking into it pushes it; if it cannot move
  // (the edge of the world), the cube is held back instead.
  let lastPush = -1e9;
  function pushCrate() {
    const crate = stage.crateState?.();
    if (!crate || !crate.still || Math.abs(crate.height - height) > 6) return; // a flying box does not touch the cube
    if (!(x + SIZE > crate.x + 2 && x < crate.x + crate.size - 2)) return;
    const crateLeftOfUs = crate.x + crate.size / 2 < x + SIZE / 2;
    const overlap = crateLeftOfUs ? crate.x + crate.size - x : x + SIZE - crate.x; // how far they are inside each other
    const moved = stage.crateApi.push(crateLeftOfUs ? -overlap : overlap);
    const blocked = overlap - Math.abs(moved);
    if (blocked > 0.01) { x += crateLeftOfUs ? blocked : -blocked; mode = "idle"; timer = rand(0.5, 1.2); }
    const now = performance.now();
    if (Math.abs(moved) > 0.5 && now - lastPush > 4000) say("push", 0.5);
    if (Math.abs(moved) > 0.5) lastPush = now;
  }

  // Up on the trampoline: it bounces higher each time, then lands
  function bounceUp(speed) {
    grounded = false;
    vy = speed;
    vx = 0;
    plan = null;
    airSpeed = null;
    mode = "idle";
    squash("scale(0.85, 1.2)");
    trampolineEl?.animate([{ transform: "scaleY(0.35)" }, { transform: "scaleY(1)" }], { duration: 260, easing: "ease-out" });
  }

  const overlaps = (p) => x + SIZE > p.left + 2 && x < p.right - 2; // any part of the cube above the platform
  const standingOn = (top) => platforms.find((p) => p.top === top && overlaps(p));
  const look = (ex, ey) => { pet.style.setProperty("--ex", `${ex}px`); pet.style.setProperty("--ey", `${ey}px`); };

  const squash = (from) => cube.animate(
    [{ transform: from }, { transform: "scale(1, 1)" }],
    { duration: 220, easing: "ease-out" }
  );

  function jump(speedUp, speedSide) {
    grounded = false;
    plan = null;
    airSpeed = null;
    vy = speedUp;
    vx = speedSide;
    if (speedSide) facing = Math.sign(speedSide);
    squash("scale(0.85, 1.2)");
  }

  // What to do next, chosen at random from what is possible right here
  function decide() {
    const here = surface;
    const current = here === 0 ? null : standingOn(here);
    const range = current || { left: 0, right: width };
    const minX = here === 0 ? 0 : range.left;
    const maxX = here === 0 ? width - SIZE : range.right - SIZE;

    // Climbing up: walk to a spot beside the platform, jump straight up, then step over its edge
    const climbs = platforms
      .filter((p) => p.top > here && p.top - here <= MAX_JUMP_UP)
      .map((p) => {
        const diff = p.top - here;
        const speedUp = Math.sqrt(2 * GRAVITY * (diff + APEX_MARGIN));
        const root = Math.sqrt(speedUp * speedUp - 2 * GRAVITY * diff);
        const timeAbove = (2 * root) / GRAVITY; // time spent above the platform top, to get across its edge
        const sides = [
          { launch: p.left - SIZE - 6, land: p.left + 8 },
          { launch: p.right + 6, land: p.right - SIZE - 8 }
        ].filter((s) => s.launch >= minX && s.launch <= maxX)
          .sort((a, b) => Math.abs(a.launch - x) - Math.abs(b.launch - x));
        const side = sides[0];
        if (!side) return null;
        const sideways = (side.land - side.launch) / timeAbove;
        return Math.abs(sideways) <= MAX_AIR_SPEED ? { speedUp, sideways, launch: side.launch, top: p.top } : null;
      })
      .filter(Boolean);

    // Hopping down onto a lower platform
    const drops = platforms
      .filter((p) => p.top < here)
      .map((p) => {
        const diff = p.top - here;
        const speedUp = Math.sqrt(2 * GRAVITY * 26);
        const flight = (speedUp + Math.sqrt(speedUp * speedUp - 2 * GRAVITY * diff)) / GRAVITY;
        const landX = rand(p.left + 6, p.right - SIZE - 6);
        const sideways = (landX - x) / flight;
        return Math.abs(sideways) <= MAX_AIR_SPEED ? { speedUp, sideways } : null;
      })
      .filter(Boolean);

    const roll = Math.random();
    if (roll < 0.34 && climbs.length) {
      plan = pickOne(climbs);
      mode = "walk";
      target = plan.launch;
    } else if (roll < 0.46 && drops.length) {
      const d = pickOne(drops);
      jump(d.speedUp, d.sideways);
    } else if (roll < 0.56 && tramp && here === 0 && trampCool <= 0) {
      mode = "walk"; // go and bounce on the trampoline
      target = (tramp.left + tramp.right) / 2 - SIZE / 2;
    } else if (roll < 0.7) {
      mode = "walk";
      target = rand(minX, maxX);
    } else if (roll < 0.78 && here > 0) {
      mode = "walk"; // walk off the edge: it must clear the platform completely to fall
      target = Math.random() < 0.5 ? range.left - SIZE - 3 : range.right + 3;
    } else if (roll < 0.9) {
      jump(rand(300, 360), 0); // a little hop on the spot (it bumps its head under a low platform)
    } else {
      look(Math.round(rand(-3, 3)), Math.round(rand(-2, 2))); // just look around
      timer = rand(1, 2.5);
      return;
    }
    timer = rand(0.8, 2.2);
  }

  function stunned() {
    stun = STUN_SECONDS;
    mode = "idle";
    pet.classList.add("is-stunned");
    squash("scale(1.6, 0.45)");
    lastSay = -1e9;
    say("stun");
  }
  function recover() {
    stun = 0;
    pet.classList.remove("is-stunned");
    timer = rand(0.8, 1.6);
    look(0, 0);
  }

  function step(dt, now) {
    if (trampCool > 0) trampCool -= dt;
    if (pondCool > 0) pondCool -= dt;
    if (swimming) {
      // Floating at the surface, paddling to the bank, bobbing a little
      swimTime += dt;
      swimLeft -= dt;
      x = clamp(x + swimDir * SWIM_SPEED * dt, 0, width - SIZE);
      height = -SUNK + Math.sin(swimTime * 4.2) * 1.6;
      facing = swimDir;
      const edge = swimDir > 0 ? pond.right - SIZE / 2 - 8 : pond.left - SIZE / 2 + 8;
      if (swimLeft <= 0 || (swimDir > 0 ? x >= edge : x <= edge)) climbOut();
    } else if (dragging) {
      // held by the mouse: x and height come from the pointer (see the handlers below)
    } else if (grounded) {
      if (mode === "walk") {
        const gap = target - x;
        if (Math.abs(gap) < 3) {
          mode = "idle";
          vx = 0;
          timer = rand(0.8, 2.4);
          if (plan) { // arrived at the launch spot: jump
            const climb = plan;
            x = climb.launch;
            jump(climb.speedUp, 0);
            climbed = true;
            airSpeed = climb.sideways;
            airFrom = climb.top;
          }
        } else { facing = Math.sign(gap); vx = facing * WALK; }
      } else {
        vx = 0;
        if (stun > 0) {
          stun -= dt;
          if (stun <= 0) recover();
        } else {
          timer -= dt;
          if (timer <= 0) decide();
        }
      }
      const moved = x;
      x = clamp(x + vx * dt, 0, width - SIZE);
      if (mode === "walk" && vx !== 0 && x === moved) { mode = "idle"; plan = null; timer = rand(0.5, 1.5); } // blocked by the edge of the world
      pushCrate(); // the wooden box is solid: walking into it pushes it
      if (grounded && surface > 0 && !standingOn(surface)) { grounded = false; vy = 0; } // walked clear of the platform: falls
      if (grounded && surface === 0 && stun <= 0 && pondCool <= 0 && pond && overPond()) fallIn(0); // walked into the pond
      if (grounded && surface === 0 && stun <= 0 && trampCool <= 0 && overTramp()) { // stepped onto the trampoline
        bouncesLeft = 2 + Math.floor(Math.random() * 4);
        say("bounce", 0.8);
        bouncesLeft -= 1;
        bounceUp(BOUNCE_MIN + 40);
      }
    } else {
      const before = height;
      vy -= GRAVITY * dt;
      height += vy * dt;

      // A climbing jump goes straight up beside the platform, then moves sideways once it is above the top
      if (airSpeed !== null && height >= airFrom) { vx = airSpeed; facing = Math.sign(vx) || facing; airSpeed = null; }
      x = clamp(x + vx * dt, 0, width - SIZE);

      if (vy > 0) {
        // Head bump: it cannot rise through the underside of a platform
        for (const p of platforms) {
          const underside = p.top - PLATFORM_THICK;
          if (overlaps(p) && before + SIZE <= underside + 0.5 && height + SIZE > underside) {
            height = underside - SIZE;
            vy = 0;
          }
        }
      } else {
        // Platforms catch it from above
        const landing = platforms
          .filter((p) => p.top <= before + 0.5 && p.top >= height && overlaps(p))
          .sort((a, b) => b.top - a.top)[0];
        const landAt = landing ? landing.top : (height <= 0 ? 0 : null);
        if (landAt !== null) {
          const impact = -vy; // how hard it came down
          height = landAt;
          if (landAt === 0 && pond && overPond() && pondCool <= 0) {
            // Landed in the pond: it falls in, no stun
            fallIn(impact);
          } else if (landAt === 0 && overTramp() && (bouncesLeft > 0 || thrown)) {
            // The trampoline: no stun, just a bigger bounce, a few times
            if (bouncesLeft === 0) { bouncesLeft = 2 + Math.floor(Math.random() * 4); say("bounce", 0.8); }
            bouncesLeft -= 1;
            if (bouncesLeft === 0) trampCool = 4;
            thrown = false;
            surface = 0;
            bounceUp(clamp(impact * 0.95 + 160, BOUNCE_MIN, BOUNCE_MAX));
          } else {
            surface = landAt;
            grounded = true;
            vx = 0;
            vy = 0;
            airSpeed = null;
            mode = "idle";
            timer = rand(0.5, 1.6);
            if (thrown && impact > STUN_SPEED) stunned();
            else squash("scale(1.25, 0.75)");
            thrown = false;
            if (climbed && landAt > 0) say("climb", 0.35);
            climbed = false;
          }
        }
      }
    }

    placeBubble();

    // Above the scene (held high, thrown, or falling from up there) the cube may leave the scene box
    world.classList.toggle("is-high", dragging || height > stage.offsetHeight - GROUND - SIZE);

    // Eyes: follow the mouse when it was moved lately, otherwise look where it is going
    if (now - lastPointer > 2500) look(grounded && mode === "walk" ? facing * 2 : 0, 0);

    let bounce = 0;
    let tilt = 0;
    if (dragging) {
      const [a, b] = [grab?.samples[0], grab?.samples[grab.samples.length - 1]];
      const speed = a && b && b.t > a.t ? (b.x - a.x) / ((b.t - a.t) / 1000) : 0;
      tilt = clamp(-speed * 0.025, -14, 14); // it swings as you carry it
    } else if (swimming) {
      bounce = Math.sin(swimTime * 4.2 + 1) * 1.2;
      tilt = Math.sin(swimTime * 3) * 5; // paddling
    } else if (stun > 0) {
      tilt = Math.sin(now / 1000 * 18) * 7 * Math.min(1, stun / 1.2); // wobbles, less and less
    } else if (grounded) {
      bounce = mode === "walk" ? -Math.abs(Math.sin(now / 1000 * 13)) * 2.5 : Math.sin(now / 1000 * 2.4) * -1.5;
    }
    bob.style.transform = `translateY(${bounce.toFixed(2)}px) rotate(${tilt.toFixed(1)}deg)`;
    pet.style.transform = `translate3d(${x.toFixed(1)}px, ${(-height).toFixed(1)}px, 0)`;
  }

  function frame(now) {
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    step(dt, now);
    frameId = inView && !document.hidden ? requestAnimationFrame(frame) : 0;
  }
  function wake() {
    if (frameId || !inView || document.hidden) return;
    last = performance.now();
    frameId = requestAnimationFrame(frame);
  }

  // Click or tap: it hops and squints happily
  pet.addEventListener("click", () => {
    if (justDragged) { justDragged = false; return; } // that was the end of a drag, not a click
    if (!grounded || stun > 0 || dragging) return;
    pet.classList.add("is-happy");
    setTimeout(() => pet.classList.remove("is-happy"), 700);
    jump(520, 0);
  });

  // Pick it up: press on the cube and move; let go to drop (or throw) it
  const toScene = (e) => {
    const r = stage.getBoundingClientRect();
    const scale = r.width / stage.offsetWidth || 1;
    return { px: (e.clientX - r.left) / scale, ph: (r.bottom - e.clientY) / scale - GROUND };
  };
  pet.addEventListener("pointerdown", (e) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    const s = toScene(e);
    grab = { id: e.pointerId, offX: s.px - x, offH: s.ph - height, sx: e.clientX, sy: e.clientY, moved: false, samples: [] };
    try { pet.setPointerCapture(e.pointerId); } catch { /* not a real pointer */ }
  });
  pet.addEventListener("pointermove", (e) => {
    if (!grab || e.pointerId !== grab.id) return;
    if (!grab.moved) {
      if (Math.hypot(e.clientX - grab.sx, e.clientY - grab.sy) < 5) return; // still a click
      grab.moved = true;
      dragging = true;
      grounded = false;
      thrown = false;
      plan = null;
      airSpeed = null;
      mode = "idle";
      vx = vy = 0;
      stun = 0;
      bouncesLeft = 0;
      swimming = false; // fished out of the pond
      pet.classList.remove("is-swimming", "is-stunned");
      pet.classList.add("is-grabbed");
      say("grab", 0.5);
      wake();
    }
    const s = toScene(e);
    x = clamp(s.px - grab.offX, 0, width - SIZE);
    height = Math.max(0, s.ph - grab.offH); // no upper limit: it can be lifted as high as you like
    const t = performance.now();
    grab.samples.push({ t, x, h: height });
    while (grab.samples.length > 2 && t - grab.samples[0].t > 120) grab.samples.shift();
  });
  // Let go of the cube. `thrownLike` = throw it the way the pointer was moving; false = just drop it
  function release(held, thrownLike) {
    dragging = false;
    justDragged = true;
    setTimeout(() => { justDragged = false; }, 0);
    pet.classList.remove("is-grabbed");

    const first = held.samples[0];
    const lastSample = held.samples[held.samples.length - 1];
    const seconds = first && lastSample ? (lastSample.t - first.t) / 1000 : 0;
    if (thrownLike && seconds > 0.01 && performance.now() - lastSample.t < 100) {
      vx = clamp(((lastSample.x - first.x) / seconds) * 0.6, -MAX_THROW, MAX_THROW);
      vy = clamp(((lastSample.h - first.h) / seconds) * 0.6, -MAX_THROW, MAX_THROW);
    } else { vx = vy = 0; }

    // Dropped inside a platform: stand it on top instead of letting it fall through
    for (const p of platforms) {
      if (overlaps(p) && height < p.top && height + SIZE > p.top - PLATFORM_THICK) height = p.top;
    }
    grounded = false;
    thrown = true;
    surface = 0;
    mode = "idle";
    timer = rand(0.8, 1.6);
    wake();
  }
  const letGo = (e) => {
    if (!grab || e.pointerId !== grab.id) return;
    const held = grab;
    grab = null;
    try { pet.releasePointerCapture(e.pointerId); } catch { /* already released */ }
    if (held.moved) release(held, true); // (a plain click is left to the click handler, which makes it hop)
  };
  // Scrolling the page lets go of the cube (it would otherwise jump around as the scene moves under the pointer)
  addEventListener("scroll", () => {
    if (!grab) return;
    const held = grab;
    grab = null;
    try { pet.releasePointerCapture(held.id); } catch { /* already released */ }
    if (held.moved) release(held, false);
  }, { passive: true });
  pet.addEventListener("pointerup", letGo);
  pet.addEventListener("pointercancel", letGo);

  // Mouse: the eyes follow it (mouse devices only)
  if (matchMedia("(hover: hover) and (pointer: fine)").matches) {
    let queued = false;
    let pointer = null;
    addEventListener("pointermove", (e) => {
      if (!inView) return;
      pointer = e;
      if (queued) return;
      queued = true;
      requestAnimationFrame(() => {
        queued = false;
        lastPointer = performance.now();
        const r = cube.getBoundingClientRect();
        const dx = pointer.clientX - (r.left + r.width / 2);
        const dy = pointer.clientY - (r.top + r.height / 2);
        const len = Math.hypot(dx, dy) || 1;
        const reach = Math.min(1, len / 160);
        look((dx / len) * 3 * reach, (dy / len) * 3 * reach);
      });
    }, { passive: true });
  }

  // The ball tells us when the cube kicked it; now and then it also just talks to itself
  addEventListener("ball-kicked", () => say("kick", 0.5));
  addEventListener("ufo-sighted", () => { lastSay = -1e9; say("ufo"); });
  addEventListener("ufo-broken", () => { lastSay = -1e9; say("ufoDown", 0.8); });
  (async function chatter() {
    for (;;) {
      await new Promise((resolve) => setTimeout(resolve, rand(18000, 34000)));
      if (inView && !document.hidden && grounded && !dragging && stun <= 0) say("idle");
    }
  })();

  // Lets the ball (js/motion/world-toys.js) know where the cube is, so the cube can kick it
  stage.cubeState = () => ({ x, height, vx, facing, dragging });

  // The UFO (js/motion/ufo.js): it leaves the cube alone while it is held or already stunned, and a hit stuns it
  stage.cubeApi = {
    busy: () => dragging || stun > 0 || swimming,
    hit: (direction) => {
      if (dragging || stun > 0 || swimming) return false;
      bouncesLeft = 0;
      plan = null;
      airSpeed = null;
      stunned();
      if (grounded) { grounded = false; vy = 340; vx = direction * 90; } // the hit throws it up a little
      pet.classList.add("is-zapped");
      setTimeout(() => pet.classList.remove("is-zapped"), 350);
      return true;
    }
  };

  measure();
  addEventListener("resize", measure, { passive: true });
  document.addEventListener("visibilitychange", wake);
  new IntersectionObserver(([entry]) => { inView = entry.isIntersecting; wake(); }).observe(world);

}
