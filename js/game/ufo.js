/* The red UFO from the footer world visits the game once your score is high enough. It hovers at the right edge,
   follows your height, shows a thin red line (the warning), freezes, and then fires a laser across the whole screen.
   Be somewhere else when it fires. */

import { W, FLOOR_Y, COLORS } from "./config.js";
import { clamp, rand, glow } from "./draw-utils.js";

const AIM = 70;     // frames the UFO follows the cube
const LOCK = 24;    // frames it stays still before firing (the warning gets brighter)
const FIRE = 16;    // frames the laser is on
const HALF_BEAM = 5;

export function createUfo() {
  const ufo = { state: "away", x: W + 60, y: 120, timer: 0, wait: 0, beamY: 0 };

  ufo.reset = () => { ufo.state = "away"; ufo.x = W + 60; ufo.wait = rand(380, 620); };
  ufo.reset();

  ufo.update = (dt, cubeY, active) => {
    switch (ufo.state) {
      case "away":
        if (!active) return;
        ufo.wait -= dt;
        if (ufo.wait <= 0) { ufo.state = "enter"; ufo.y = clamp(cubeY - 17, 50, FLOOR_Y - 90); ufo.x = W + 60; }
        break;
      case "enter":
        ufo.x += (W - 40 - ufo.x) * 0.08 * dt;
        ufo.y += (clamp(cubeY - 17, 50, FLOOR_Y - 90) - ufo.y) * 0.08 * dt;
        if (Math.abs(ufo.x - (W - 40)) < 2) { ufo.state = "aim"; ufo.timer = AIM; }
        break;
      case "aim":
        ufo.y += (clamp(cubeY - 17, 50, FLOOR_Y - 90) - ufo.y) * 0.1 * dt;
        ufo.timer -= dt;
        if (ufo.timer <= 0) { ufo.state = "lock"; ufo.timer = LOCK; ufo.beamY = ufo.y; }
        break;
      case "lock":
        ufo.timer -= dt;
        if (ufo.timer <= 0) { ufo.state = "fire"; ufo.timer = FIRE; }
        break;
      case "fire":
        ufo.timer -= dt;
        if (ufo.timer <= 0) ufo.state = "leave";
        break;
      default: // leave
        ufo.x += 5 * dt;
        ufo.y -= 1.5 * dt;
        if (ufo.x > W + 70) { ufo.state = "away"; ufo.wait = rand(380, 620); }
    }
  };

  /** Is the laser on and touching a box at (cy, half-size)? */
  ufo.hits = (cy, half) => ufo.state === "fire" && Math.abs(cy - (ufo.beamY + 17)) < half + HALF_BEAM;

  /** True while the player should be watching it (the HUD shows a warning). */
  ufo.warning = () => ufo.state === "aim" || ufo.state === "lock";

  ufo.draw = (ctx, time) => {
    if (ufo.state === "away") return;
    const x = ufo.x;
    const y = ufo.y;

    // the warning line, then the laser
    if (ufo.state === "aim" || ufo.state === "lock") {
      const strength = ufo.state === "lock" ? 0.55 + 0.3 * Math.sin(time * 0.6) : 0.18;
      ctx.fillStyle = `rgba(239,68,68,${strength})`;
      ctx.fillRect(0, Math.round((ufo.state === "lock" ? ufo.beamY : y) + 17), x, 1);
      if (ufo.state === "lock") { ctx.fillRect(0, Math.round(ufo.beamY + 13), x, 1); ctx.fillRect(0, Math.round(ufo.beamY + 21), x, 1); }
    }
    if (ufo.state === "fire") {
      glow(ctx, W / 2, ufo.beamY + 17, 190, "rgba(239,68,68,0.55)", 0.9);
      ctx.fillStyle = "#fecaca";
      ctx.fillRect(0, Math.round(ufo.beamY + 17 - HALF_BEAM), x, HALF_BEAM * 2);
      ctx.fillStyle = COLORS.danger;
      ctx.fillRect(0, Math.round(ufo.beamY + 17 - HALF_BEAM - 2), x, 2);
      ctx.fillRect(0, Math.round(ufo.beamY + 17 + HALF_BEAM), x, 2);
    }

    // the saucer
    ctx.save();
    ctx.translate(Math.round(x - 28), Math.round(y + Math.sin(time * 0.1) * 2));
    ctx.fillStyle = "#fecaca";
    ctx.fillRect(18, 0, 20, 12);
    ctx.fillRect(21, -3, 14, 3);
    ctx.fillStyle = "#ef4444";
    ctx.fillRect(0, 10, 56, 14);
    ctx.fillStyle = "#b91c1c";
    ctx.fillRect(2, 20, 52, 4);
    ctx.fillStyle = Math.floor(time / 8) % 2 ? COLORS.warm : "#a16207";
    ctx.fillRect(10, 14, 4, 4);
    ctx.fillRect(26, 14, 4, 4);
    ctx.fillRect(42, 14, 4, 4);
    ctx.fillStyle = ufo.state === "lock" || ufo.state === "fire" ? "#ff5a5a" : "#7f1d1d";
    ctx.fillRect(24, 24, 8, 5);
    ctx.restore();
  };

  return ufo;
}
