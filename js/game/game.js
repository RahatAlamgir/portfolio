/* The game itself: ties the cube, the towers, the pickups, the UFO, the scenery and the HUD together.
   States: ready (waiting for the first flap), playing, over. `startGame` returns a small controller for the overlay. */

import {
  W, H, FLOOR_Y, CUBE_X, CUBE_SIZE, TOWER_SPACING, SPEED_START, SPEED_MAX, RAMP_SCORE, UFO_FROM, COLORS
} from "./config.js";
import { lerp, clamp, rand } from "./draw-utils.js";
import { readBest, saveBest } from "./storage.js";
import { createScenery } from "./scenery.js";
import { createCube } from "./cube.js";
import { createTowers } from "./towers.js";
import { createPickups } from "./pickups.js";
import { createUfo } from "./ufo.js";
import { createParticles } from "./particles.js";
import { createHud } from "./hud.js";

const RETRY_DELAY = 550; // ms after the game is over before a tap starts a new one (so a late flap does not skip the result)

export function startGame(canvas, text, sound) {
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const ratio = Math.min(devicePixelRatio || 1, 2);
  canvas.width = W * ratio;
  canvas.height = H * ratio;
  const ctx = canvas.getContext("2d");
  ctx.scale(ratio, ratio);

  const scenery = createScenery();
  const cube = createCube();
  const towers = createTowers();
  const pickups = createPickups();
  const ufo = createUfo();
  const particles = createParticles(reducedMotion);
  const hud = createHud(text);

  let state = "ready"; // ready | playing | over
  let paused = false;
  let score = 0;
  let best = readBest();
  let isNewBest = false;
  let time = 0;        // frames (60 a second) since the game opened
  let shake = 0;
  let overAt = 0;
  let trailTimer = 0;
  let lastTower = null;
  let prevUfo = "away";
  let beepTimer = 0;
  let frameId = 0;
  let last = performance.now();

  const half = CUBE_SIZE / 2 - 3; // a slightly forgiving hit box
  const speedNow = () => lerp(SPEED_START, SPEED_MAX, clamp(score / RAMP_SCORE, 0, 1));

  function addTowerPickups() {
    const newest = towers.list[towers.list.length - 1];
    if (newest && newest !== lastTower) { lastTower = newest; pickups.maybeAdd(newest); }
  }

  function reset() {
    score = 0;
    isNewBest = false;
    shake = 0;
    cube.reset();
    towers.reset();
    pickups.reset();
    ufo.reset();
    particles.clear();
    hud.clear();
    lastTower = null;
    towers.spawn(W + 110, 0);
    addTowerPickups();
    towers.spawn(W + 110 + TOWER_SPACING, 0);
    addTowerPickups();
  }

  function die() {
    state = "over";
    overAt = performance.now();
    if (score > best) { best = score; isNewBest = true; saveBest(best); }
    if (!reducedMotion) shake = 14;
    const { x, y } = cube.centre();
    particles.burst(x, y, 30, ["#f1f5f9", "#2dd4bf", "#cbd5e1"], 4.4, 46);
    sound?.die();
    if (isNewBest) sound?.newBest();
  }

  // The shield takes one hit: it pops, and the cube is safe for a moment (it can fly through a tower)
  function useShield() {
    cube.shield = false;
    cube.invulnerable = 80;
    const { x, y } = cube.centre();
    particles.burst(x, y, 18, ["#2dd4bf", "#e6fffb"], 3.2, 30);
    hud.pop(x + 10, y - 22, text.shieldBroke, COLORS.accent);
    sound?.shieldPop();
    if (!reducedMotion) shake = 6;
  }

  function hurt() {
    if (cube.invulnerable > 0) return;
    if (cube.shield) useShield();
    else die();
  }

  function flap() {
    sound?.unlock(); // the first tap or key press is what lets the browser play sound
    if (paused) { paused = false; last = performance.now(); return; }
    if (state === "ready") { reset(); state = "playing"; }
    else if (state === "over") {
      if (performance.now() - overAt < RETRY_DELAY) return;
      reset();
      state = "playing";
    }
    cube.flap();
    sound?.flap();
    const { x, y } = cube.centre();
    particles.puff(x - 6, y + 12);
  }

  function updatePlaying(dt) {
    const speed = speedNow();
    cube.update(dt);
    scenery.update(dt, speed);
    const passed = towers.update(dt, speed, score, time);
    addTowerPickups();
    if (passed) {
      score += passed;
      const { x, y } = cube.centre();
      hud.pop(x + 16, y - 24, "+1", COLORS.text);
      sound?.score();
    }
    pickups.update();
    ufo.update(dt, cube.centre().y, score >= UFO_FROM);
    if (ufo.state !== prevUfo) { // the UFO changed what it is doing: say so with a sound
      if (ufo.state === "enter") sound?.ufoArrive();
      if (ufo.state === "lock") beepTimer = 0;
      if (ufo.state === "fire") sound?.ufoFire();
      prevUfo = ufo.state;
    }
    if (ufo.state === "lock") { beepTimer -= dt; if (beepTimer <= 0) { sound?.ufoBeep(); beepTimer = 8; } } // beeping faster means it is about to fire

    const { x: cx, y: cy } = cube.centre();

    // the ceiling just stops the cube; the ground ends the run (or the shield bounces it)
    if (cy - half < 0) { cube.y = -(CUBE_SIZE / 2 - half) - 0; cube.vy = Math.max(cube.vy, 0); }
    if (cy + half > FLOOR_Y) {
      cube.y = FLOOR_Y - half - CUBE_SIZE / 2;
      if (cube.shield) { useShield(); cube.vy = -9; } else { die(); return; }
    }
    if (towers.hits(cx, cy, half) && cube.invulnerable <= 0) { hurt(); if (state !== "playing") return; }
    if (ufo.hits(cy, half) && cube.invulnerable <= 0) { hurt(); if (state !== "playing") return; }

    for (const got of pickups.collect(cx, cy, time)) {
      if (got.type === "gem") {
        score += got.points;
        hud.pop(got.x, got.y - 14, `+${got.points}`, COLORS.accent);
        particles.burst(got.x, got.y, 10, ["#e6fffb", "#2dd4bf"], 2.4, 26);
        sound?.gem();
      } else {
        cube.shield = true;
        hud.pop(got.x, got.y - 16, text.shield + "!", COLORS.accent);
        particles.burst(got.x, got.y, 14, ["#2dd4bf", "#e6fffb"], 2.8, 30);
        sound?.shield();
      }
    }

    trailTimer -= dt;
    if (trailTimer <= 0) { particles.trail(CUBE_X + 2, cy + rand(-3, 3)); trailTimer = 3; }
  }

  function update(dt) {
    time += dt;
    if (paused) return;
    cube.blinkStep(dt);
    hud.update(dt);
    particles.update(dt);
    if (shake > 0) shake -= dt;

    if (state === "ready") {
      cube.idle(time);
      scenery.update(dt, 1.1);
    } else if (state === "playing") {
      updatePlaying(dt);
    } else {
      // over: the world stops; the cube drops to the ground, and the UFO finishes what it was doing and leaves
      cube.update(dt);
      ufo.update(dt, cube.centre().y, false);
      const floorY = FLOOR_Y - CUBE_SIZE;
      if (cube.y > floorY) { cube.y = floorY; cube.vy = 0; }
    }
  }

  function draw() {
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    if (shake > 0) ctx.translate(rand(-1, 1) * Math.min(6, shake * 0.6), rand(-1, 1) * Math.min(6, shake * 0.6));

    scenery.draw(ctx, time);
    towers.draw(ctx, time);
    pickups.draw(ctx, time);
    ufo.draw(ctx, time);
    particles.draw(ctx);
    cube.draw(ctx, time, state === "over");
    hud.drawPopups(ctx);
    ctx.restore();

    if (state === "playing") hud.drawPlaying(ctx, { score, best, shield: cube.shield, warning: ufo.warning(), time });
    else if (state === "ready") hud.drawReady(ctx, time);
    else hud.drawOver(ctx, { score, best, isNew: isNewBest, canRetry: performance.now() - overAt >= RETRY_DELAY, time });
    if (paused) hud.drawPaused(ctx);
  }

  function loop(now) {
    // dt is "frames at 60 a second", so the game runs at the same speed on 60 Hz and 144 Hz screens
    const dt = Math.min((now - last) / 16.667, 2.5);
    last = now;
    update(dt);
    draw();
    frameId = requestAnimationFrame(loop);
  }

  const onHidden = () => { if (document.hidden && state === "playing") paused = true; };
  document.addEventListener("visibilitychange", onHidden);
  addEventListener("blur", onHidden);

  reset();
  frameId = requestAnimationFrame(loop);

  return {
    flap,
    stop() {
      cancelAnimationFrame(frameId);
      document.removeEventListener("visibilitychange", onHidden);
      removeEventListener("blur", onHidden);
    },
    // for tests: run the game by hand
    step(dt = 1) { update(dt); },
    render: draw,
    get info() { return { state, score, best, y: cube.y, shield: cube.shield, ufo: ufo.state, towers: towers.list.length }; },
    cube, towers, ufo, pickups
  };
}
