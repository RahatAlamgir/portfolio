/* The player: the same cube as in the footer world. It squashes and stretches when it flaps, tilts with its speed,
   blinks, and its eyes look up or down. */

import { H, CUBE_X, CUBE_SIZE, GRAVITY, FLAP, MAX_FALL } from "./config.js";
import { clamp, roundRect, glow } from "./draw-utils.js";

export function createCube() {
  const cube = { y: 0, vy: 0, rot: 0, stretch: 0, blinkIn: 120, blink: 0, shield: false, invulnerable: 0 };

  cube.reset = () => {
    cube.y = H / 2 - 70;
    cube.vy = 0;
    cube.rot = 0;
    cube.stretch = 0;
    cube.shield = false;
    cube.invulnerable = 0;
  };

  cube.flap = () => {
    cube.vy = FLAP;
    cube.stretch = 1;
  };

  cube.centre = () => ({ x: CUBE_X + CUBE_SIZE / 2, y: cube.y + CUBE_SIZE / 2 });

  /** In the ready screen the cube just floats up and down. */
  cube.idle = (time) => {
    cube.y = H / 2 - 70 + Math.sin(time * 0.06) * 6;
    cube.rot = Math.sin(time * 0.06) * 0.06;
  };

  cube.update = (dt) => {
    cube.vy = Math.min(cube.vy + GRAVITY * dt, MAX_FALL);
    cube.y += cube.vy * dt;
    cube.rot += (clamp(cube.vy / 12, -0.45, 0.9) - cube.rot) * Math.min(1, 0.2 * dt);
    cube.stretch *= Math.pow(0.86, dt);
    if (cube.invulnerable > 0) cube.invulnerable -= dt;
  };

  cube.blinkStep = (dt) => {
    cube.blinkIn -= dt;
    if (cube.blinkIn <= 0) { cube.blink = 7; cube.blinkIn = 110 + Math.random() * 140; }
    if (cube.blink > 0) cube.blink -= dt;
  };

  cube.draw = (ctx, time, dead = false) => {
    if (cube.invulnerable > 0 && Math.floor(time / 4) % 2 === 0) return; // flickers after a shield breaks
    const { x, y } = cube.centre();
    glow(ctx, x, y, 34, "rgba(45,212,191,0.45)");

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(cube.rot);
    ctx.scale(1 - cube.stretch * 0.18, 1 + cube.stretch * 0.28);
    const half = CUBE_SIZE / 2;
    roundRect(ctx, -half, -half, CUBE_SIZE, CUBE_SIZE, 6);
    ctx.fillStyle = "#f1f5f9";
    ctx.fill();
    ctx.fillStyle = "rgba(100,116,139,0.28)"; // a little shade along the bottom
    ctx.fillRect(-half + 3, half - 5, CUBE_SIZE - 6, 3);

    // eyes
    const look = clamp(cube.vy / 8, -1, 1) * 2;
    ctx.fillStyle = "#0a0b0d";
    if (dead) {
      ctx.fillRect(-9, -7, 7, 2); ctx.fillRect(2, -7, 7, 2); // squeezed shut
    } else if (cube.blink > 0) {
      ctx.fillRect(-8, -4 + look, 5, 2); ctx.fillRect(3, -4 + look, 5, 2);
    } else {
      ctx.fillRect(-8, -7 + look, 5, 8); ctx.fillRect(3, -7 + look, 5, 8);
    }
    ctx.restore();

    if (cube.shield) {
      ctx.strokeStyle = `rgba(45,212,191,${0.6 + 0.3 * Math.sin(time * 0.15)})`;
      ctx.fillStyle = "rgba(45,212,191,0.14)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x, y, 24, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  };

  cube.reset();
  return cube;
}
