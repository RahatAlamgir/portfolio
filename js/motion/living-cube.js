/* The cubes in the footer live on their own (one at first; more arrive the longer you stay, see SPAWN_AFTER_SECONDS; never more than five at a time): it walks around the little world, climbs up onto the platforms,
   hops down again, glances around and rests. Its eyes follow the mouse, and a click or tap makes it hop.
   Only runs while the footer is on screen.

   The cube never passes through a platform: it walks under the low ones, hits its head if a hop is too high,
   and climbs by jumping from beside a platform (never from underneath it).

   You can pick it up with the mouse (or a finger), carry it and let go. A short drop is fine; falling from high
   stuns it for a moment (crossed-out eyes, stars) before it shakes itself off.

   Every cube is made by createLivingCube(); stage.cubes lists them all, for the ball, the box and the UFO.

   Each colour has its own character:
   - white  the normal cube (the one that is there from the start)
   - teal   glitches, and teleports somewhere else every 3 to 10 seconds
   - red    does not like the others and keeps away from them
   - yellow talks too much, and fast
   - purple is the athlete: it runs faster than the others and jumps much higher
   - green  the guardian: it can make a shield (for itself or for a cube a UFO is aiming at), one at a time. The shield
            comes back a minute after it was made, or at once when this cube dies and a new one drops in

   Cubes do not push each other: they walk through one another. */

import { GROUND, PLATFORM_THICK } from "../components/footer-world.js";
import { sfx } from "./world-sound.js";
import { createTrail } from "./cube-trails.js";
import { setupCubeSpawner } from "./cube-spawner.js";
import { raiseEarth, installEarthWall } from "./earth-solid.js";
import { setupGhost } from "./ghost-cube.js";
import { worldIdle } from "./world-pause.js";

const SIZE = 32;          // px, width and height of the cube (see .pet in footer-world.css)
let GRAVITY = 1500;     // px / s²
let WALK = 60;          // px / s
const MAX_JUMP_UP = 100;  // px, highest platform it will try to reach
const APEX_MARGIN = 34;   // px, how far above the platform a climbing jump peaks
const MAX_AIR_SPEED = 230; // px / s, sideways speed it will allow itself in a jump
let STUN_SPEED = 600;    // px / s, landing harder than this after being dropped stuns it (about a 120 px fall)
let STUN_SECONDS = 2.4;
const BOUNCE_MIN = 540;    // px / s, the weakest and the strongest bounce on the trampoline
const BOUNCE_MAX = 780;
const SWIM_SPEED = 26;     // px / s
const SUNK = 9;            // px, how far down in the water it floats (its feet are this far below the bank)
const MAX_THROW = 700;     // px / s, the fastest it can be thrown

// When each new cube joins, in seconds counted from when the page opened: one new cube every 40 seconds
// (the 2nd at 40 s, the 3rd at 80 s, the 4th at 120 s, the 5th at 160 s). Five cubes is the most.
let SPAWN_AFTER_SECONDS = [40, 80, 120, 160];
let MAX_CUBES = 5; // never more than this many cubes at a time
let SHIELD_RECHARGE_SECONDS = 60; // the green cube can make a new shield this long after the last one
// When a cube has been killed (by the red UFO), a new one (of a random kind that is not on screen) drops in after this long
let REPLACE_AFTER_SECONDS = 30;

// The characters. White is first (it is there from the start); every other cube that arrives is a random kind.
const KINDS = ["red", "teal", "yellow", "purple", "green", "blue", "earth", "magma", "robot"]; // (white has no colour class)
let HOLO = { lifeSeconds: 60, letters: ["AI", "R"], letterEverySeconds: [4, 8], letterSeconds: 3 }; // the hologram cube (data/cube.json)
let PERSONALITY = {
  white: {},
  holo: { mute: true },                                                         // the hologram cube: never speaks
  teal: { teleport: [3000, 10000] },                                          // ms between teleports
  red: { avoidDistance: 150, fleeSpeed: 1.5, anger: { perSecond: 1.6, near: 5, grab: 25, ufo: 15, stun: 10, chargeChance: 0.6, range: 520, speed: 6 } }, // keeps this far from the others; the hidden angry meter
  yellow: { sayCooldown: 1000, bubbleMs: 1500, chatter: [1500, 4000], reactChance: 1, spinJump: 0.3, dragSpin: [2.5, 6] }, // talks a lot, fast; spins in the air and while carried
  purple: { walk: 1.8, jumpUp: 190, hopBoost: 1.45 },                          // runs fast; can jump up to the high platforms from the ground
  green: { guardian: true },
  magma: { magma: true, overheat: { everySeconds: [12, 18], redSeconds: 6, warnSeconds: 3.5, radius: 480 } },                                                      // dies in water, sets the wooden box on fire, hurts a red cube that charges it
  robot: { walk: 0.85, jumpUp: 125, robot: { springUp: [430, 500], springUpHigh: [330, 380], breakFall: 230 } }, // rolls on tank treads, jumps on a spring, breaks when it falls from a high place
  earth: { walk: 0.7, earth: { everySeconds: [6, 10], bigSeconds: [6, 10], scale: 3 } }, // grows into a big, solid block now and then
  blue: { psychic: { everySeconds: [8, 15], holdSeconds: [4, 6], liftMin: 55, liftMax: 95, rangeMin: 80, rangeMax: 220 } } // the psychic: lifts and moves things with its mind                                                   // can make one shield
};

const EYE_RANGE = 220; // px (on the screen): the eyes only follow the mouse cursor when it is this close to the cube
const clamp = (n, min, max) => Math.max(min, Math.min(max, n));
const rand = (a, b) => a + Math.random() * (b - a);
const pickOne = (list) => list[Math.floor(Math.random() * list.length)];

/** Brings one `.pet` element to life. `start` = { x, height } where it begins; `registry` is the list of all the cubes. */
function createLivingCube(world, stage, pet, registry, start = {}) {
  const cube = pet.querySelector(".pet-cube");
  const bob = pet.querySelector(".pet-bob");
  const character = pet.classList.contains("pet-holo") ? "holo" : KINDS.find((k) => pet.classList.contains(`pet-${k}`)) || "white";
  const mind = PERSONALITY[character];
  // Listeners on the window and the document: removed again when this cube is gone (killed, taken, banished)
  const off = [];
  const on = (target, type, fn, opts) => { target.addEventListener(type, fn, opts); off.push(() => target.removeEventListener(type, fn, opts)); };
  const teardown = () => { while (off.length) off.pop()(); };
  on(window, "platforms-changed", () => measure()); // (the earth cube grew or shrank)
  const trail = createTrail(stage, character); // what it leaves behind while it is carried or thrown (see cube-trails.js)
  if (mind.dragSpin) for (const side of ["back", "left", "right", "top", "bottom"]) { // the sides of the box, only seen while it spins in 3D
    const face = document.createElement("span");
    face.className = `pet-side pet-side-${side}`;
    cube.append(face);
  }
  let springEl = null;
  if (mind.robot) { // the robot's parts: an antenna with a blinking light, tank treads (a chain over two wheels) and a spring under it
    const part = (cls, kids = []) => { const el = document.createElement("span"); el.className = cls; kids.forEach((k) => el.append(k)); return el; };
    springEl = part("rb-spring");
    bob.append(springEl, part("rb-antenna", [part("rb-ball")]), part("rb-tread"));
  }
  if (mind.guardian) pet.classList.add("has-charge"); // shows that it still has its shield

  let width = stage.clientWidth; // in scene units: the scene is scaled down as a whole on small screens
  let platforms = [];            // { left, right, top }: top = height of the walking surface above the ground
  let x = start.x ?? width * 0.4;
  let height = start.height ?? 0; // height of the cube's feet above the ground
  let vx = 0;
  let vy = 0;
  let grounded = !(start.height > 0); // a cube that arrives from the sky starts in the air
  let surface = 0;               // height of whatever it stands on
  let mode = "idle";             // idle | walk
  let timer = 1;
  let target = 0;
  let plan = null;               // a climb: walk to the launch spot beside a platform, then jump
  let airSpeed = null;           // sideways speed to start once a climbing jump has cleared the platform top
  let airFrom = 0;
  let facing = 1;
  let dragging = false;          // held by the mouse
  let keepAwake = 0;             // the cube keeps moving until this time even when the footer is off screen (it is up in the sky, in view)
  let beamed = false;            // lifted by the teal UFO's tractor beam (its position comes from the UFO, see handle.beam)
  let thrown = false;            // in the air after being let go (only then can a landing stun it)
  let stun = 0;                  // seconds of stun left
  let grab = null;               // the pointer that is holding it
  let justDragged = false;
  let bouncesLeft = 0;           // bounces still to go in the current trampoline series
  let trampCool = 0;             // seconds before it bounces on the trampoline by itself again
  let climbed = false;           // it jumped up onto a platform and has not landed yet
  let lastSay = -1e9;
  let fleeing = false;           // the red cube running away from another cube
  let shielded = false;          // a shield is up around this cube: the next UFO shot is blocked
  let charge = !!mind.guardian;  // green: the one shield it can make (it only comes back when this cube dies and a new one arrives)
  let shieldTimer = 0;
  let dead = false;              // killed by the red UFO: it is gone for good
  let big = false;               // earth: grown big and solid (it cannot move, be moved, stunned or killed)
  let bigLeft = 0;
  let growIn = mind.earth ? rand(...mind.earth.everySeconds) : 0;
  let lowerEarth = null;         // earth: takes its solid body out of the scene again
  let heatIn = mind.overheat ? rand(...mind.overheat.everySeconds) : 0; // magma: seconds until it overheats
  let heatPhase = 0;             // magma: 0 = normal, 1 = red eyes but it moves as usual, 2 = shaking before the blast
  let heating = 0;               // magma: seconds left in the current phase
  let anger = 0;                 // red: the hidden angry meter (0 to 100). Full = it may super charge at something.
  let charging = null;           // red: { dir, left, air } while it is charging
  let spinAngle = 0;             // yellow: the spin (degrees), see spinFor
  let spinRate = 0;
  let spinLeft = 0;
  let dragSpinIn = 0;            // yellow: seconds until the next spin while it is carried
  let lastPointer = -1e9;
  let peak = 0;                  // robot: the highest point of the current fall (it breaks when it lands far below it)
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
  // Steam: a few grey puffs that rise from where the magma cube went into the water
  function steam() {
    const cx = x + SIZE / 2;
    const top = stage.offsetHeight - GROUND - 6;
    for (let i = 0; i < 9; i += 1) {
      const size = rand(8, 16);
      const puff = document.createElement("span");
      puff.className = "steam-puff";
      puff.style.cssText = `left:${cx - size / 2 + rand(-14, 14)}px;top:${top}px;width:${size}px;height:${size}px`;
      stage.append(puff);
      const anim = puff.animate([{ transform: "translateY(0) scale(0.6)", opacity: 0.8 }, { transform: `translateY(${-rand(30, 70)}px) scale(2)`, opacity: 0 }], { duration: rand(700, 1200), delay: i * 40, easing: "ease-out", fill: "backwards" });
      anim.finished.then(() => puff.remove(), () => puff.remove());
      setTimeout(() => puff.remove(), 2200);
    }
  }

  function fallIn(impact = 300) {
    if (mind.magma) {
      if (heatPhase > 0) { stopHeating(); steam(); sfx("hiss"); } // red-hot: the water only cools it down (it swims out normal again)
      else if (handle.kill()) { steam(); splash(1); sfx("hiss"); return; } // otherwise magma and water do not mix (the last cube is spared)
    }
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
    sfx("splash", impact > 450 ? 1.2 : 0.8);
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
    sfx("plop");
  }

  const overTramp = () => tramp && x + SIZE / 2 > tramp.left + 6 && x + SIZE / 2 < tramp.right - 6;

  // Now and then the cube says something (a little speech bubble); never twice within a few seconds
  function say(kind, chance = 1) {
    const list = comments[kind];
    if (mind.mute || !bubble || !list?.length || Math.random() > (mind.reactChance ?? chance)) return;
    const now = performance.now();
    if (now - lastSay < (mind.sayCooldown ?? 5000)) return;
    lastSay = now;
    bubble.textContent = pickOne(list);
    bubble.hidden = false;
    sfx("chirp");
    placeBubble();
    clearTimeout(bubbleTimer);
    bubbleTimer = setTimeout(() => { bubble.hidden = true; }, mind.bubbleMs ?? 2800);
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
    const walkingInto = crateLeftOfUs ? vx < 0 : vx > 0;
    if (!walkingInto) { // just standing there: the box pushes this cube, not the other way round
      x = clamp(x + (crateLeftOfUs ? overlap : -overlap), 0, width - SIZE);
      return;
    }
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
    sfx("boing");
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
    if (springEl) { // the spring squeezes, then shoots out
      springEl.animate([{ transform: "scaleY(0.25)" }, { transform: "scaleY(1.5)", offset: 0.45 }, { transform: "scaleY(1)" }], { duration: 380, easing: "ease-out" });
      sfx("boing");
    } else {
      squash("scale(0.85, 1.2)");
      sfx("hop");
    }
  }

  // The nearest other cube on about the same level, if it is within `distance` (or null)
  function nearestOther(distance) {
    let best = null;
    let bestGap = distance;
    for (const other of registry) {
      if (other.pet === pet) continue;
      const o = other.state();
      if (Math.abs(o.height - height) > 40) continue;
      const gap = Math.abs(o.x - x);
      if (gap < bestGap) { bestGap = gap; best = o; }
    }
    return best;
  }

  // What to do next, chosen at random from what is possible right here
  function decide() {
    const here = surface;
    const current = here === 0 ? null : standingOn(here);
    const range = current || { left: 0, right: width };
    const minX = here === 0 ? 0 : range.left;
    const maxX = here === 0 ? width - SIZE : range.right - SIZE;
    fleeing = false;

    // RED, when the angry meter is full, sometimes super charges at something instead
    if (character === "red" && anger >= 100 && Math.random() < mind.anger.chargeChance && startCharge()) return;

    // RED does not like the others: it walks away from the nearest one (or hops over it when there is no room left)
    if (character === "red") {
      const near = nearestOther(mind.avoidDistance);
      if (near) {
        const away = x + SIZE / 2 < near.x + SIZE / 2 ? -1 : 1;
        const room = away < 0 ? x - minX : maxX - x;
        say("avoid", 0.6);
        if (room < 50) { jump(430, -away * 130); return; } // cornered: over their head
        mode = "walk";
        fleeing = true;
        target = clamp(x + away * rand(140, 260), minX, maxX);
        timer = rand(0.4, 0.9);
        return;
      }
    }

    // Climbing up: walk to a spot beside the platform, jump straight up, then step over its edge
    const climbs = platforms
      .filter((p) => p.top > here && p.top - here <= (mind.jumpUp ?? MAX_JUMP_UP))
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
      .filter((p) => p.top < here && !(mind.robot && here + 26 - p.top >= mind.robot.breakFall)) // (the robot does not jump down from where the fall would break it)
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
    } else if (roll < 0.78 && here > 0 && !(mind.robot && here >= mind.robot.breakFall)) {
      mode = "walk"; // walk off the edge: it must clear the platform completely to fall
      target = Math.random() < 0.5 ? range.left - SIZE - 3 : range.right + 3;
    } else if (roll < 0.9) {
      if (character === "yellow" && Math.random() < mind.spinJump) spinJump();
      else if (mind.robot) jump(rand(...(here === 0 ? mind.robot.springUp : mind.robot.springUpHigh)), 0); // the robot's spring: a big bounce on the spot
      else jump(rand(300, 360) * (mind.hopBoost ?? 1), 0); // a little hop on the spot (it bumps its head under a low platform)
      if (character === "purple") say("fast", 0.35);
    } else {
      look(Math.round(rand(-3, 3)), Math.round(rand(-2, 2))); // just look around
      timer = rand(1, 2.5);
      return;
    }
    timer = rand(0.8, 2.2);
  }

  // ---- YELLOW: spinning. spinFor(direction, seconds) turns it once all the way round.
  function spinFor(direction, seconds) {
    spinLeft = seconds;
    spinRate = (direction * 360) / seconds;
    spinAngle = 0.01;
  }
  function spinJump() {
    const up = rand(380, 470);
    jump(up, Math.random() < 0.5 ? 0 : rand(-90, 90));
    spinFor(Math.random() < 0.5 ? -1 : 1, ((2 * up) / GRAVITY) * 0.85);
    say("fast", 0.4);
  }

  // ---- RED: the hidden angry meter and the super charge. It races at another cube, the UFO, the box or the ball.
  // It only knocks them about: another cube is stunned, the UFO tumbles (it is never broken by it).
  const bump = (amount) => { if (character === "red" && !charging) anger = Math.min(100, anger + amount); };

  function startCharge() {
    const a = mind.anger;
    const cx = x + SIZE / 2;
    const targets = [];
    for (const other of registry) {
      if (other.pet === pet || other.busy()) continue;
      const o = other.state();
      if (Math.abs(o.x - x) < a.range) targets.push({ x: o.x + SIZE / 2, h: o.height });
    }
    const u = stage.ufoRect?.();
    if (u) {
      const r = stage.getBoundingClientRect();
      const k = r.width / stage.offsetWidth || 1;
      const ux = (u.left + u.width / 2 - r.left) / k;
      const uh = (r.bottom - u.bottom) / k - GROUND;
      if (Math.abs(ux - cx) < a.range && uh < 260) targets.push({ x: ux, h: Math.max(0, uh) });
    }
    const box = stage.crateState?.();
    if (box && !box.broken && !box.held && Math.abs(box.x - x) < a.range) targets.push({ x: box.x + box.size / 2, h: box.height });
    const ball = stage.ballState?.();
    if (ball && !ball.held && Math.abs(ball.x - x) < a.range) targets.push({ x: ball.x + ball.size / 2, h: ball.height });
    if (!targets.length) return false;

    const t = pickOne(targets);
    const dir = Math.sign(t.x - cx) || facing;
    facing = dir;
    plan = null;
    airSpeed = null;
    fleeing = false;
    charging = { dir, left: 1.2, air: false };
    pet.classList.remove("is-furious");
    pet.classList.add("is-charging");
    lastSay = -1e9;
    say("charge", 1);
    sfx("ray");
    if (t.h - height > 40) { // it is up high (the UFO): leap at it
      jump(Math.min(Math.sqrt(2 * GRAVITY * (t.h - height + 30)), 820), dir * WALK * a.speed * 1.3);
      charging.air = true;
    } else { // on the same level: race along the ground (or the platform)
      const range = surface === 0 ? { left: 0, right: width } : standingOn(surface) || { left: 0, right: width };
      mode = "walk";
      target = dir > 0 ? range.right - SIZE : range.left;
    }
    return true;
  }
  function endCharge() {
    charging = null;
    anger = 0;
    pet.classList.remove("is-charging", "is-furious");
    if (grounded) { vx = 0; mode = "idle"; timer = rand(1, 1.8); }
  }
  function chargeCheck(dt) {
    if (!charging) return;
    const dir = charging.dir;
    charging.left -= dt;
    if ((charging.air && grounded) || stun > 0 || dragging || beamed || swimming || dead) return endCharge();
    const cx = x + SIZE / 2;
    let hitSomething = false;
    for (const other of registry) { // another cube: stunned
      if (other.pet === pet) continue;
      const o = other.state();
      if (Math.abs(o.x - x) >= SIZE * 0.9 || Math.abs(o.height - height) >= SIZE * 0.9) continue;
      if (other.kind === "magma") { // too hot: the red cube is the one that gets stunned
        pet.classList.add("is-zapped-red");
        setTimeout(() => pet.classList.remove("is-zapped-red"), 350);
        stunned();
        lastSay = -1e9;
        say("burn", 1);
        hitSomething = true;
        break;
      }
      if (other.hit(dir, "red")) { hitSomething = true; break; }
    }
    if (!hitSomething) { // the UFO: knocked about
      const u = stage.ufoRect?.();
      if (u) {
        const me = pet.getBoundingClientRect();
        if (me.left < u.right && me.right > u.left && me.top < u.bottom && me.bottom > u.top) hitSomething = !!stage.ufoKnock(dir);
      }
    }
    if (!hitSomething) {
      const box = stage.crateState?.();
      if (box && !box.broken && !box.held && Math.abs(box.x + box.size / 2 - cx) < (SIZE + box.size) / 2 && Math.abs(box.height - height) < SIZE) hitSomething = stage.crateApi.kick(dir * 520, 300);
    }
    if (!hitSomething) {
      const ball = stage.ballState?.();
      if (ball && !ball.held && Math.abs(ball.x + ball.size / 2 - cx) < (SIZE + ball.size) / 2 && Math.abs(ball.height - height) < SIZE) {
        stage.ballApi.shove(ball.x + dir * 10, dir * 640, 340);
        hitSomething = true;
      }
    }
    if (hitSomething) { sfx("thunk"); squash("scale(1.35, 0.7)"); endCharge(); }
    else if (charging.left <= 0) endCharge();
  }

  function stunned() {
    bump(mind.anger?.stun ?? 0);
    stun = STUN_SECONDS;
    mode = "idle";
    pet.classList.add("is-stunned");
    squash("scale(1.6, 0.45)");
    sfx("stun");
    lastSay = -1e9;
    say("stun");
  }
  function recover() {
    stun = 0;
    pet.classList.remove("is-stunned");
    timer = rand(0.8, 1.6);
    look(0, 0);
  }

  // ---- MAGMA: now and then it gets super hot: the eyes turn red, it shakes, then it blasts and stuns everyone around.
  // Phase 1: the eyes turn red for redSeconds, and it carries on as usual. Phase 2: it stands still and shakes for warnSeconds. Then it blasts.
  function startHeating() {
    heatPhase = 1;
    heating = mind.overheat.redSeconds;
    pet.classList.add("is-hot");
    lastSay = -1e9;
    say("overheat", 1);
    sfx("ray");
  }
  function startShaking() {
    heatPhase = 2;
    heating = mind.overheat.warnSeconds;
    mode = "idle";
    plan = null;
    vx = 0;
    pet.classList.add("is-overheating");
    sfx("ray");
  }
  function stopHeating() { // cooled down (water, or it was grabbed while shaking): normal again
    heatPhase = 0;
    heating = 0;
    heatIn = rand(...mind.overheat.everySeconds);
    pet.classList.remove("is-hot", "is-overheating");
  }
  function blast() {
    const radius = mind.overheat.radius;
    const cx = x + SIZE / 2;
    const cy = stage.offsetHeight - GROUND - height - SIZE / 2; // from the top of the scene
    stopHeating();
    sfx("boom", 1.2);
    squash("scale(1.4, 0.7)");
    const ring = document.createElement("span");
    ring.className = "shock-ring";
    ring.style.cssText = `left:${cx - radius}px;top:${cy - radius}px;width:${radius * 2}px;height:${radius * 2}px`;
    stage.append(ring);
    const anim = ring.animate([{ transform: "scale(0.05)", opacity: 0.95 }, { transform: "scale(1)", opacity: 0 }], { duration: 650, easing: "ease-out" });
    anim.finished.then(() => ring.remove(), () => ring.remove());
    setTimeout(() => ring.remove(), 1000);
    for (const other of registry) { // every cube in reach is stunned and thrown back (the big earth cube does not care)
      if (other.pet === pet) continue;
      const o = other.state();
      const dx = o.x + SIZE / 2 - cx;
      if (Math.hypot(dx, o.height + SIZE / 2 - (height + SIZE / 2)) < radius) other.hit(dx >= 0 ? 1 : -1, "red");
    }
    const u = stage.ufoRect?.(); // a UFO in reach is knocked about
    if (u) {
      const r = stage.getBoundingClientRect();
      const k = r.width / stage.offsetWidth || 1;
      const ux = (u.left + u.width / 2 - r.left) / k;
      const uh = (r.bottom - (u.top + u.height / 2)) / k - GROUND;
      if (Math.hypot(ux - cx, uh - (height + SIZE / 2)) < radius) stage.ufoKnock?.(ux >= cx ? 1 : -1);
    }
    const box = stage.crateState?.();
    if (box && !box.broken && !box.held && Math.abs(box.x + box.size / 2 - cx) < radius) stage.crateApi.kick((box.x >= x ? 1 : -1) * 520, 380);
    const ball = stage.ballState?.();
    if (ball && !ball.held && Math.abs(ball.x + ball.size / 2 - cx) < radius) stage.ballApi.shove(ball.x, (ball.x >= x ? 1 : -1) * 640, 420);
  }
  function magmaTick(dt) {
    if (heatPhase === 1) { // red eyes: it moves normally
      if ((heating -= dt) <= 0 && !dead && !dragging && !beamed && stun <= 0 && !swimming) startShaking();
      return;
    }
    if (heatPhase === 2) {
      if (dragging || beamed || stun > 0 || swimming || dead) return stopHeating(); // grabbed or hurt while shaking: it cools down again
      mode = "idle";
      vx = 0;
      timer = Math.max(timer, 0.5); // it stands still while it shakes
      if ((heating -= dt) <= 0) blast();
      return;
    }
    if (grounded && mode === "idle" && !dragging && !beamed && stun <= 0 && !swimming && !dead && (heatIn -= dt) <= 0) startHeating();
  }

  // ---- EARTH: now and then it grows big. Big, it is a solid block (earth-solid.js) and does not move at all.
  function startBig() {
    const e = mind.earth;
    const half = (SIZE * e.scale) / 2;
    x = clamp(x, half - SIZE / 2, width - half - SIZE / 2); // room to grow on both sides
    big = true;
    bigLeft = rand(...e.bigSeconds);
    mode = "idle";
    plan = null;
    vx = 0;
    pet.classList.add("is-big");
    lowerEarth = raiseEarth(stage, { left: x + SIZE / 2 - half, width: half * 2, height: SIZE * e.scale });
    lastSay = -1e9;
    say("earth", 0.8);
    sfx("boom", 0.8);
  }
  function endBig() {
    big = false;
    growIn = rand(...mind.earth.everySeconds);
    pet.classList.remove("is-big");
    lowerEarth?.();
    lowerEarth = null;
    timer = rand(0.8, 1.6);
    sfx("thunk");
  }
  function earthTick(dt) {
    if (big) { bigLeft -= dt; if (bigLeft <= 0) endBig(); return; }
    if (grounded && surface === 0 && mode === "idle" && !dragging && !beamed && stun <= 0 && !swimming && !dead && (growIn -= dt) <= 0) startBig();
  }

  function step(dt, now) {
    if (mind.robot) peak = grounded || swimming || dragging || beamed ? height : Math.max(peak, height);
    if (mind.earth) earthTick(dt);
    if (mind.overheat) magmaTick(dt);
    if (character === "red" && !charging && anger < 100) {
      anger = Math.min(100, anger + (mind.anger.perSecond + (nearestOther(150) ? mind.anger.near : 0)) * dt);
      if (anger >= 100) pet.classList.add("is-furious"); // (a very small hint, the meter is hidden)
    }
    if (spinLeft > 0) {
      spinLeft -= dt;
      spinAngle += spinRate * dt;
      if (spinLeft <= 0) { spinAngle = 0; spinRate = 0; }
    }
    if (spinAngle !== 0 && grounded && !dragging) { spinAngle = 0; spinLeft = 0; } // it landed: no more spinning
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
    } else if (dragging || beamed || big) {
      // held by the mouse (or the tractor beam): x and height are set from outside (see the handlers below and handle.beam)
      if (dragging && mind.dragSpin) { // yellow sometimes spins while it is carried
        dragSpinIn -= dt;
        if (dragSpinIn <= 0 && spinLeft <= 0) { spinFor(Math.random() < 0.5 ? -1 : 1, 0.55); dragSpinIn = rand(mind.dragSpin[0], mind.dragSpin[1]); sfx("hop"); }
      }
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
        } else { facing = Math.sign(gap); vx = facing * WALK * (mind.walk ?? 1) * (fleeing ? mind.fleeSpeed ?? 1 : 1) * (charging ? mind.anger.speed : 1); }
      } else {
        vx = 0;
        if (stun > 0) {
          stun -= dt;
          if (stun <= 0) recover();
        } else {
          timer -= dt;
          if (character === "red" && nearestOther(90)) timer = 0; // someone is too close: do something about it now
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
            if (mind.robot && peak - landAt >= mind.robot.breakFall && !dead) { if (!handle.kill()) stunned(); } // fell from too high: it breaks apart (the last cube only gets stunned)
            else if (thrown && impact > STUN_SPEED) stunned();
            else { squash("scale(1.25, 0.75)"); if (impact > 260) sfx("land", impact / 700); }
            thrown = false;
            if (climbed && landAt > 0) say("climb", 0.35);
            climbed = false;
          }
        }
      }
    }

    // The big earth cube is a wall: nobody walks through it (standing on top of it is fine)
    const wall = character !== "earth" && !dragging && !beamed ? stage.earthPush?.(x, SIZE, height) : null;
    if (wall != null) {
      x = clamp(wall, 0, width - SIZE);
      vx = 0;
      if (grounded && mode === "walk") { mode = "idle"; plan = null; timer = rand(0.3, 0.8); }
    }
    if (mind.magma && !dead) { // the wooden box burns when the magma cube touches it
      const box = stage.crateState?.();
      if (box && !box.broken && Math.abs(box.x + box.size / 2 - (x + SIZE / 2)) < (SIZE + box.size) / 2 && Math.abs(box.height - height) < SIZE) stage.crateApi.ignite?.();
    }
    chargeCheck(dt);
    placeBubble();

    // Above the scene (held high, thrown, or falling from up there) the cube may leave the scene box
    world.classList.toggle("is-high", dragging || beamed || height > stage.offsetHeight - GROUND - SIZE);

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
      bounce = mind.robot ? (mode === "walk" && vx !== 0 ? Math.sin(now / 1000 * 50) * 0.35 : 0) // the robot rolls: no steps, no breathing, only a small shake
        : mode === "walk" ? -Math.abs(Math.sin(now / 1000 * 13)) * 2.5 : Math.sin(now / 1000 * 2.4) * -1.5;
    }
    if (charging) tilt = charging.dir * 10; // leaning into the charge
    if (mind.robot) { // treads turn while it rolls; the spring shows while it is in the air
      const rolling = grounded && !dragging && mode === "walk" && vx !== 0 && stun <= 0;
      if (pet.classList.contains("is-rolling") !== rolling) pet.classList.toggle("is-rolling", rolling);
      if (pet.classList.contains("roll-left") !== (facing < 0)) pet.classList.toggle("roll-left", facing < 0);
      const air = !grounded && !dragging && !beamed && !swimming;
      if (pet.classList.contains("is-air") !== air) pet.classList.toggle("is-air", air);
    }
    // a spin turns it around its upright axis (a joyful twirl, left to right): it becomes a real box with depth while it turns
    const spinning = spinAngle !== 0;
    if (pet.classList.contains("is-spinning") !== spinning) pet.classList.toggle("is-spinning", spinning);
    bob.style.transform = `${spinning ? "perspective(380px) " : ""}translateY(${bounce.toFixed(2)}px) rotate(${tilt.toFixed(1)}deg)${spinning ? ` translateZ(-16px) rotateY(${spinAngle.toFixed(0)}deg) translateZ(16px)` : ""}`;
    pet.style.transform = `translate3d(${x.toFixed(1)}px, ${(-height).toFixed(1)}px, 0)`;
    // The trail: while it is held, carried by the beam, or flying after a throw
    if (!pet.classList.contains("is-possessed") && (dragging || beamed || charging || (thrown && !grounded && !swimming))) trail.tick(now, x + SIZE / 2, stage.offsetHeight - GROUND - height - SIZE / 2);
    else trail.reset();
  }

  function frame(now) {
    if (dead) return;
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    step(dt, now);
    frameId = (inView || now < keepAwake) && !worldIdle() ? requestAnimationFrame(frame) : 0;
  }
  function wake() {
    if (frameId || !(inView || performance.now() < keepAwake) || worldIdle() || dead) return;
    last = performance.now();
    frameId = requestAnimationFrame(frame);
  }

  // Click or tap: it hops and squints happily
  pet.addEventListener("click", () => {
    if (justDragged) { justDragged = false; return; } // that was the end of a drag, not a click
    if (big || !grounded || stun > 0 || dragging) return;
    pet.classList.add("is-happy");
    setTimeout(() => pet.classList.remove("is-happy"), 700);
    jump(520, 0);
    if (character === "yellow") spinFor(Math.random() < 0.5 ? -1 : 1, ((2 * 520) / GRAVITY) * 0.85); // yellow answers a poke with a spin jump
  });

  // Pick it up: press on the cube and move; let go to drop (or throw) it
  const toScene = (e) => {
    const r = stage.getBoundingClientRect();
    const scale = r.width / stage.offsetWidth || 1;
    return { px: (e.clientX - r.left) / scale, ph: (r.bottom - e.clientY) / scale - GROUND };
  };
  pet.addEventListener("pointerdown", (e) => {
    if (big || (e.pointerType === "mouse" && e.button !== 0)) return; // (big earth cannot be picked up)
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
      sfx("pickup");
      bump(mind.anger?.grab ?? 0);
      if (mind.dragSpin) dragSpinIn = rand(1, 3);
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
  on(window, "scroll", () => {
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
    on(window, "pointermove", (e) => {
      if (!inView) return;
      pointer = e;
      if (queued) return;
      queued = true;
      requestAnimationFrame(() => {
        queued = false;
        const r = cube.getBoundingClientRect();
        const dx = pointer.clientX - (r.left + r.width / 2);
        const dy = pointer.clientY - (r.top + r.height / 2);
        const len = Math.hypot(dx, dy) || 1;
        if (len > EYE_RANGE) { lastPointer = -1e9; return; } // too far away: it looks where it is going again
        lastPointer = performance.now();
        const reach = Math.min(1, len / 160);
        look((dx / len) * 3 * reach, (dy / len) * 3 * reach);
      });
    }, { passive: true });
  }

  // The ball tells us when the cube kicked it; now and then it also just talks to itself
  on(window, "ball-kicked", (e) => { if (e.detail?.pet === pet) say("kick", 0.5); }); // only the cube that kicked it
  on(window, "ufo-sighted", (e) => { if (e.detail?.pet === pet && !dead) { bump(mind.anger?.ufo ?? 0); lastSay = -1e9; say(e.detail.kind === "red" ? "ufoRed" : "ufo"); } }); // only the one it is after
  // GREEN: when a UFO starts aiming at a cube (itself or another), it makes its one shield for that cube
  on(window, "ufo-aim", (e) => {
    if (!mind.guardian || !charge || dead || dragging || stun > 0 || swimming) return;
    const targetHandle = e.detail?.target;
    if (!targetHandle) return;
    setTimeout(() => {
      if (!charge || dead || dragging || stun > 0 || swimming) return;
      charge = false; // used: it is back after a minute (or when a new green cube arrives)
      pet.classList.remove("has-charge");
      setTimeout(() => { if (!dead) { charge = true; pet.classList.add("has-charge"); } }, SHIELD_RECHARGE_SECONDS * 1000);
      pet.classList.add("is-casting");
      setTimeout(() => pet.classList.remove("is-casting"), 500);
      lastSay = -1e9;
      say(targetHandle.pet === pet ? "guardSelf" : "guard");
      targetHandle.giveShield();
    }, 250);
  });
  on(window, "cube-died", (e) => { if (!dead && e.detail?.pet !== pet && Math.random() < 0.5) { lastSay = -1e9; say("mourn"); } });
  on(window, "ufo-broken", () => { if (!dead && Math.random() < 0.4) { lastSay = -1e9; say("ufoDown", 0.8); } });
  (async function chatter() {
    for (;;) {
      await new Promise((resolve) => setTimeout(resolve, rand(...(mind.chatter ?? [18000, 34000]))));
      if (dead) return;
      if (inView && !worldIdle() && grounded && !dragging && stun <= 0) say(character === "yellow" && Math.random() < 0.7 ? "yap" : "idle");
    }
  })();

  // TEAL teleports: a burst of glitching, then it is somewhere else (a platform or the ground; even out of the pond)
  function glitchPixels(atX, atHeight) {
    const cx = atX + SIZE / 2;
    const cy = stage.offsetHeight - GROUND - atHeight - SIZE / 2;
    for (let i = 0; i < 10; i += 1) {
      const bit = document.createElement("span");
      bit.className = "crate-piece";
      const size = 3 + Math.round(Math.random() * 5);
      bit.style.cssText = `left:${cx - size / 2 + rand(-14, 14)}px;top:${cy - size / 2 + rand(-14, 14)}px;width:${size}px;height:${size}px;background:${i % 3 === 0 ? "#f43f5e" : i % 3 === 1 ? "#38bdf8" : "#2dd4bf"}`;
      stage.append(bit);
      const anim = bit.animate([{ opacity: 1, transform: "translate(0, 0)" }, { opacity: 0, transform: `translate(${rand(-20, 20)}px, ${rand(-20, 20)}px)` }], { duration: rand(250, 450), easing: "steps(4)" });
      anim.finished.then(() => bit.remove(), () => bit.remove());
      setTimeout(() => bit.remove(), 700);
    }
  }
  function teleport() {
    sfx("glitch");
    pet.classList.add("is-glitching");
    glitchPixels(x, height);
    setTimeout(() => {
      if (dead) return;
      // somewhere else: a random platform or a spot on the ground (not in the pond)
      const spots = platforms.map((p) => ({ x: rand(p.left, Math.max(p.left, p.right - SIZE)), top: p.top }));
      for (let i = 0; i < 2; i += 1) {
        let gx = rand(0, width - SIZE);
        if (pond && gx + SIZE / 2 > pond.left && gx + SIZE / 2 < pond.right) gx = pond.right + 12;
        spots.push({ x: clamp(gx, 0, width - SIZE), top: 0 });
      }
      const spot = pickOne(spots);
      swimming = false;
      pet.classList.remove("is-swimming");
      x = spot.x;
      height = spot.top;
      surface = spot.top;
      grounded = true;
      vx = vy = 0;
      plan = null;
      airSpeed = null;
      bouncesLeft = 0;
      mode = "idle";
      timer = rand(0.4, 1.2);
      glitchPixels(x, height);
      say("teleport", 0.35);
      setTimeout(() => pet.classList.remove("is-glitching"), 260);
    }, 240);
  }
  // Blue: PSYCHIC. Now and then it stares at the wooden box, the ball or another cube, lifts it into the air with its mind,
  // moves it through the air for a few seconds, and sets it down gently.
  if (mind.psychic) {
    const power = mind.psychic;
    const ease = (t) => t * t * (3 - 2 * t);
    const lerp = (a, b, t) => a + (b - a) * t;

    // Everything it could lift right now. Each target says where it is and how to hold and free it.
    const options = () => {
      const list = [];
      for (const other of registry) {
        if (other === handle || other.busy()) continue;
        list.push({
          node: other.pet, size: SIZE, cube: other,
          get: () => { const s = other.state(); return { cx: s.x + SIZE / 2, h: s.height }; },
          hold: (cx, h) => other.beam(cx, h),
          free: () => other.unbeam()
        });
      }
      const box = stage.crateState?.();
      if (box && !box.held && !box.broken && box.vy === 0) {
        list.push({
          node: stage.querySelector(".crate"), size: box.size,
          get: () => { const s = stage.crateState(); return { cx: s.x + s.size / 2, h: s.height }; },
          hold: (cx, h, tilt) => stage.crateApi.levitate(cx, h, tilt),
          free: () => stage.crateApi.release()
        });
      }
      const ball = stage.ballState?.();
      if (ball && !ball.held) {
        list.push({
          node: stage.querySelector(".ball"), size: ball.size,
          get: () => { const s = stage.ballState(); return { cx: s.x + s.size / 2, h: s.height }; },
          hold: (cx, h) => stage.ballApi.levitate(cx, h),
          free: () => stage.ballApi.release()
        });
      }
      return list;
    };

    const canConcentrate = () => !dead && inView && !worldIdle() && grounded && !dragging && !beamed && stun <= 0 && !swimming;

    function useMind() {
      return new Promise((resolve) => {
        const target = pickOne(options());
        if (!target) return resolve();
        const from = target.get();
        const lift = rand(power.liftMin, power.liftMax);
        const to = clamp(from.cx + (Math.random() < 0.5 ? -1 : 1) * rand(power.rangeMin, power.rangeMax), 24, width - 24);
        const seconds = rand(...power.holdSeconds);
        const landing = Math.min(from.h, 40); // it is set down from here: never a fall that hurts

        // It stops and stares
        mode = "idle";
        vx = 0;
        timer = seconds + 2;
        pet.classList.add("is-focus");
        target.node?.classList.add("psy-aura");
        const link = document.createElement("span"); // a wobbling blue line from its head to the thing it holds
        link.className = "psy-link";
        stage.append(link);
        lastSay = -1e9;
        say("psy", 1);
        sfx("psy");
        target.cube?.speak("lifted");

        let started = 0;
        function finish() {
          target.free();
          target.node?.classList.remove("psy-aura");
          target.cube?.speak("dropped");
          pet.classList.remove("is-focus");
          link.remove();
          timer = rand(0.5, 1);
          if (!dead) { lastSay = -1e9; say("psyDone", 0.6); }
          resolve();
        }
        function tick(now) {
          if (!started) started = now;
          const t = (now - started) / 1000;
          const p = t / seconds;
          if (dead || dragging || beamed || stun > 0 || !grounded || p >= 1) return finish();
          let cx;
          let h;
          if (p < 0.2) { cx = from.cx; h = from.h + lift * ease(p / 0.2); } // lifts it up
          else if (p < 0.8) { cx = lerp(from.cx, to, ease((p - 0.2) / 0.6)); h = from.h + lift + Math.sin(t * 3) * 5; } // carries it across
          else { cx = to; h = lerp(from.h + lift, landing, ease((p - 0.8) / 0.2)); } // sets it down
          if (!target.hold(cx, h, Math.sin(t * 2.2) * 10)) return finish(); // somebody else grabbed it: let go
          // The line from the cube's head to the thing
          const bx = x + SIZE / 2;
          const by = stage.offsetHeight - GROUND - height - SIZE / 2;
          const ty = stage.offsetHeight - GROUND - h - target.size / 2;
          link.style.cssText = `left:${bx.toFixed(1)}px;top:${by.toFixed(1)}px;width:${Math.hypot(cx - bx, ty - by).toFixed(1)}px;transform:rotate(${Math.atan2(ty - by, cx - bx).toFixed(3)}rad)`;
          requestAnimationFrame(tick);
        }
        requestAnimationFrame(tick);
      });
    }

    (async function psychicLoop() {
      for (;;) {
        await new Promise((resolve) => setTimeout(resolve, rand(...power.everySeconds) * 1000));
        if (dead) return;
        if (canConcentrate()) await useMind();
      }
    })();
  }

  if (mind.teleport) {
    (async function glitchLoop() {
      for (;;) {
        await new Promise((resolve) => setTimeout(resolve, rand(...mind.teleport)));
        if (dead) return;
        if (inView && !worldIdle() && !dragging) teleport();
      }
    })();
  }

  // What the others (the ball, the box, the UFO and the other cubes) can ask of this cube
  const handle = {
    pet,
    cube,
    kind: character,
    state: () => ({ x, height, vx, facing, dragging }),
    // the UFO leaves a cube alone while it is held, stunned or swimming; a hit stuns it
    busy: () => dragging || beamed || big || stun > 0 || swimming,
    // Say something from one of the comment groups (the teal UFO makes cubes say things when it lifts or drops them)
    speak(group) { lastSay = -1e9; say(group, 1); },
    // The teal UFO's tractor beam holds the cube at this spot: `centre` is the middle of the cube, `bottom` the height of its feet,
    // both in scene units. Returns false when the cube cannot be held (somebody grabbed it with the mouse, or it is gone).
    beam(centre, bottom) {
      if (dead || dragging || big) return false;
      if (!beamed) {
        beamed = true;
        grounded = false;
        thrown = false;
        plan = null;
        airSpeed = null;
        mode = "idle";
        vx = vy = 0;
        stun = 0;
        bouncesLeft = 0;
        swimming = false;
        pet.classList.remove("is-swimming", "is-stunned");
        pet.classList.add("is-grabbed");
        wake();
      }
      x = clamp(centre - SIZE / 2, 0, width - SIZE);
      height = Math.max(0, bottom);
      pet.style.transform = `translate3d(${x.toFixed(1)}px, ${(-height).toFixed(1)}px, 0)`;
      world.classList.add("is-high");
      return true;
    },
    // The beam lets go: the cube falls (a long fall stuns it, like a drop with the mouse)
    unbeam() {
      if (!beamed) return;
      beamed = false;
      if (dragging || dead) return;
      keepAwake = performance.now() + 8000; // let it fall all the way, even if the footer scrolled off screen
      pet.classList.remove("is-grabbed");
      vx = vy = 0;
      for (const p of platforms) {
        if (overlaps(p) && height < p.top && height + SIZE > p.top - PLATFORM_THICK) height = p.top;
      }
      grounded = false;
      thrown = true;
      surface = 0;
      mode = "idle";
      timer = rand(0.8, 1.6);
      wake();
    },
    // The teal UFO takes the cube away. It is not killed: the same kind comes back later (see "cube-taken" in setupLivingCube).
    // Returns false for the last cube (there is always one cube left) or one that is being held.
    takeAway() {
      if (dead || big || character === "holo" || registry.length < 2 || dragging) return false;
      dead = true;
      cancelAnimationFrame(frameId);
      registry.splice(registry.indexOf(handle), 1);
      teardown();
      pet.remove();
      dispatchEvent(new CustomEvent("cube-taken", { detail: { pet, kind: character } }));
      return true;
    },
    // A shield goes up around this cube (made by the green cube). It stays until a UFO shot hits it, or for a few seconds.
    giveShield() {
      if (dead) return;
      shielded = true;
      pet.classList.add("has-shield");
      sfx("shield");
      clearTimeout(shieldTimer);
      shieldTimer = setTimeout(() => { shielded = false; pet.classList.remove("has-shield"); }, 6000);
    },
    // A UFO shot arrives: if there is a shield, it takes the hit and pops. Returns true when the shot was blocked.
    absorb() {
      if (dead || !shielded) return false;
      shielded = false;
      clearTimeout(shieldTimer);
      pet.classList.remove("has-shield");
      pet.classList.add("shield-popped");
      setTimeout(() => pet.classList.remove("shield-popped"), 400);
      sfx("shieldPop");
      lastSay = -1e9;
      say("thanks", 0.9);
      return true;
    },
    // arriving from the sky: a pop, a few sparks and a greeting
    arrive() {
      pet.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 500 });
      sfx("pop");
      lastSay = -1e9;
      say("hello");
    },
    // A hit stuns it. `flash` is the colour of whatever hit it ("blue" for the blue UFO); the box passes none.
    hit: (direction, flash = null) => {
      if (dead || big || character === "holo" || dragging || stun > 0 || swimming) return false; // (big earth cannot be hurt) // a hologram cannot be hurt
      bouncesLeft = 0;
      plan = null;
      airSpeed = null;
      stunned();
      if (grounded) { grounded = false; vy = 340; vx = direction * 90; } // the hit throws it up a little
      if (flash) {
        pet.classList.add(`is-zapped-${flash}`);
        setTimeout(() => pet.classList.remove(`is-zapped-${flash}`), 350);
      }
      return true;
    },
    // The red UFO kills it: it bursts into pieces and a little ghost floats up. The last cube is never killed.
    kill() {
      if (dead || big || character === "holo" || registry.length < 2 || dragging || beamed) return false; // (big earth cannot be killed) // a hologram cannot be killed
      dead = true;
      cancelAnimationFrame(frameId);
      registry.splice(registry.indexOf(handle), 1);
      const colour = getComputedStyle(cube).backgroundColor;
      const cx = x + SIZE / 2;
      const cy = stage.offsetHeight - GROUND - height - SIZE / 2; // from the top of the scene
      for (let i = 0; i < 14; i += 1) {
        const piece = document.createElement("span");
        piece.className = "crate-piece";
        const size = 4 + Math.round(Math.random() * 5);
        piece.style.cssText = `left:${cx - size / 2}px;top:${cy - size / 2}px;width:${size}px;height:${size}px;background:${i % 4 === 0 ? "#0a0b0d" : colour}`;
        stage.append(piece);
        const dx = rand(-60, 60);
        const anim = piece.animate([
          { transform: "translate(0, 0) rotate(0deg)", opacity: 1 },
          { transform: `translate(${dx * 0.6}px, ${rand(-70, -20)}px) rotate(${rand(-180, 180)}deg)`, opacity: 1, offset: 0.4 },
          { transform: `translate(${dx}px, ${rand(20, 60)}px) rotate(${rand(-360, 360)}deg)`, opacity: 0 }
        ], { duration: rand(700, 1100), easing: "ease-in" });
        anim.finished.then(() => piece.remove(), () => piece.remove());
        setTimeout(() => piece.remove(), 1500);
      }
      const ghost = document.createElement("span"); // a pale little ghost drifting up
      ghost.className = "cube-ghost";
      ghost.style.cssText = `left:${cx - 11}px;top:${cy - 12}px`;
      stage.append(ghost);
      const drift = ghost.animate([{ transform: "translate(0, 0)", opacity: 0.85 }, { transform: "translate(8px, -90px)", opacity: 0 }], { duration: 2200, easing: "ease-out" });
      drift.finished.then(() => ghost.remove(), () => ghost.remove());
      setTimeout(() => ghost.remove(), 2600);
      sfx("death");
      teardown();
      pet.remove();
      dispatchEvent(new CustomEvent("cube-died", { detail: { pet, kind: character } }));
      return true;
    }
  };
  registry.push(handle);

  // The hologram cube: its face turns into a letter now and then, and after a while it glitches away
  if (character === "holo") {
    const letter = document.createElement("span");
    letter.className = "pet-letter";
    cube.append(letter);
    const showLetterLater = () => setTimeout(() => {
      if (dead) return;
      letter.textContent = pickOne(HOLO.letters);
      pet.classList.add("is-letter");
      sfx("glitch");
      setTimeout(() => { pet.classList.remove("is-letter"); showLetterLater(); }, HOLO.letterSeconds * 1000);
    }, rand(...HOLO.letterEverySeconds) * 1000);
    showLetterLater();
    setTimeout(() => {
      if (dead) return;
      dead = true; // it cannot be killed, but it does go away: a glitchy dissolve, then it is gone
      pet.classList.add("is-banishing");
      sfx("glitch");
      setTimeout(() => { registry.splice(registry.indexOf(handle), 1); teardown(); pet.remove(); }, 800);
    }, HOLO.lifeSeconds * 1000);
  }

  measure();
  on(window, "resize", measure, { passive: true });
  on(document, "visibilitychange", wake);
  const watcher = new IntersectionObserver(([entry]) => { inView = entry.isIntersecting; wake(); });
  watcher.observe(world);
  off.push(() => watcher.disconnect());

  return handle;
}

/** Starts the first cube, and brings in the others as time goes by (never more than five in all). */
export function setupLivingCube(settings = {}) {
  // The numbers above are the defaults; data/cube.json overrides them
  GRAVITY = settings.gravity ?? GRAVITY;
  WALK = settings.walkSpeed ?? WALK;
  STUN_SPEED = settings.stunLandingSpeed ?? STUN_SPEED;
  STUN_SECONDS = settings.stunSeconds ?? STUN_SECONDS;
  SPAWN_AFTER_SECONDS = settings.spawnAfterSeconds ?? SPAWN_AFTER_SECONDS;
  MAX_CUBES = settings.maxCubes ?? MAX_CUBES;
  SHIELD_RECHARGE_SECONDS = settings.shieldRechargeSeconds ?? SHIELD_RECHARGE_SECONDS;
  REPLACE_AFTER_SECONDS = settings.replaceAfterSeconds ?? REPLACE_AFTER_SECONDS;
  PERSONALITY = { ...PERSONALITY, ...(settings.personality || {}) };
  HOLO = { ...HOLO, ...(settings.hologram || {}) };
  const world = document.querySelector(".pet-world");
  const stage = world?.querySelector(".pet-stage");
  const first = world?.querySelector(".pet");
  if (!world || !stage || !first) return;

  installEarthWall(stage);
  first.dataset.comments = JSON.stringify(settings.comments || {}); // what the cubes say, by situation (copied to every new cube)
  const registry = [];
  stage.cubes = registry;
  stage.holos = []; // the hologram cubes: kept apart, so they never count as cubes (UFOs ignore them, the limit does not include them)
  const template = first.cloneNode(true); // a clean copy, for the cubes that arrive later
  createLivingCube(world, stage, first, registry);

  const ghosts = setupGhost(world, stage, template, registry, settings.ghost); // the ghost cube (ghost-cube.js)
  const kindOf = (pet) => KINDS.find((k) => pet.classList.contains(`pet-${k}`)) || "white";

  // A new cube drops in from the sky. It has a character of its own (see PERSONALITY), shown by its colour.
  // There is never more than one cube of each kind: `preferred` is used when that kind is not on screen already,
  // otherwise a random kind that is missing is used instead (and if every kind is here, or there are five cubes, nothing arrives).
  function addCharacter(preferred = null, manual = false) {
    if (registry.length >= MAX_CUBES && !manual) return; // (the spawn menu below ignores the limit)
    const present = new Set(registry.map((c) => kindOf(c.pet)));
    const missing = ["white", ...KINDS].filter((k) => !present.has(k));
    if (!missing.length) return;
    const kind = preferred && missing.includes(preferred) ? preferred : missing[Math.floor(Math.random() * missing.length)];
    const pet = template.cloneNode(true);
    if (kind !== "white") pet.classList.add(`pet-${kind}`); // the colour and the character (see footer-world.css); white has none
    stage.append(pet);
    createLivingCube(world, stage, pet, registry, { x: Math.random() * (stage.clientWidth - 40) + 4, height: 190 }).arrive();
  }

  // The spawn menu under the ground: pick a colour and the cube drops in at once (see cube-spawner.js)
  setupCubeSpawner(world, {
    kinds: ["white", ...KINDS, "ghost"],
    present: () => new Set([...registry.map((c) => kindOf(c.pet)), ...(ghosts.present() ? ["ghost"] : [])]),
    spawn: (kind) => (kind === "ghost" ? ghosts.spawn() : addCharacter(kind, true)),
    kill: (kind) => (kind === "ghost" ? ghosts.banish() : registry.find((c) => kindOf(c.pet) === kind)?.kill())
  });

  // There is no fixed order: white is the first (already here), and every cube that arrives later is a RANDOM kind that is not
  // on screen yet. Only five cubes at a time.
  setTimeout(() => addCharacter(null), 600); // the footer starts with two cubes: the white one and one random kind dropping in
  SPAWN_AFTER_SECONDS.slice(0, MAX_CUBES - 2).forEach((seconds) => setTimeout(() => addCharacter(null), seconds * 1000)); // (counted from when the footer world started: footer-loader.js)
  // A killed cube is replaced after a while by a new one of a RANDOM kind that is not on screen right now
  // (the one that was just killed counts too).
  addEventListener("cube-died", () => setTimeout(() => addCharacter(null), REPLACE_AFTER_SECONDS * 1000));
  // The teal UFO projects a hologram cube (one at a time)
  addEventListener("hologram-cube", (e) => {
    if (stage.holos.length) return;
    const pet = template.cloneNode(true);
    pet.classList.add("pet-holo");
    stage.append(pet);
    createLivingCube(world, stage, pet, stage.holos, { x: clamp((e.detail?.x ?? 100) - 16, 0, stage.clientWidth - 32), height: 120 }).arrive();
  });
  // A cube the teal UFO took away comes back after the same time: the very same kind (it is not on screen any more)
  addEventListener("cube-taken", (e) => setTimeout(() => addCharacter(e.detail.kind), REPLACE_AFTER_SECONDS * 1000));
}
