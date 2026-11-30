/* The obstacles: pairs of stone towers with a grassy cap and an opening between them.
   From a certain score some openings slide up and down. */

import { W, FLOOR_Y, TOWER_WIDTH, TOWER_SPACING, GAP_START, GAP_MIN, RAMP_SCORE, MOVING_FROM, COLORS } from "./config.js";
import { rand, clamp, lerp } from "./draw-utils.js";

const TILE = 14;

export function createTowers() {
  const list = [];
  let lastCentre = FLOOR_Y / 2;

  const gapFor = (score) => lerp(GAP_START, GAP_MIN, clamp(score / RAMP_SCORE, 0, 1));

  /** Add a new tower pair with its opening at x. */
  function spawn(x, score) {
    const gap = gapFor(score);
    const margin = 70 + gap / 2;
    // The next opening is never too far from the last one, so every tower can be reached
    const centre = clamp(lastCentre + rand(-120, 120), margin, FLOOR_Y - margin);
    lastCentre = centre;
    const moving = score >= MOVING_FROM && Math.random() < Math.min(0.7, 0.2 + score * 0.015);
    const tower = { x, base: centre, centre, gap, moving, amp: moving ? rand(18, 42) : 0, phase: rand(0, 6.3), passed: false };
    list.push(tower);
    return tower;
  }

  return {
    list,
    spawn,
    reset() { list.length = 0; lastCentre = FLOOR_Y / 2; },
    /** Move everything; returns how many towers were passed this frame. */
    update(dt, speed, score, time) {
      let passedNow = 0;
      for (const t of list) {
        t.x -= speed * dt;
        if (t.moving) t.centre = clamp(t.base + Math.sin(time * 0.03 + t.phase) * t.amp, 60 + t.gap / 2, FLOOR_Y - 60 - t.gap / 2);
        if (!t.passed && t.x + TOWER_WIDTH < 96) { t.passed = true; passedNow += 1; }
      }
      while (list.length && list[0].x + TOWER_WIDTH < -10) list.shift();
      const last = list[list.length - 1];
      if (!last || last.x < W - TOWER_SPACING) spawn((last ? last.x : W) + TOWER_SPACING, score);
      return passedNow;
    },
    /** Does a box (cx, cy, half-size) touch a tower? */
    hits(cx, cy, half) {
      for (const t of list) {
        const insideX = cx + half > t.x && cx - half < t.x + TOWER_WIDTH;
        if (insideX && (cy - half < t.centre - t.gap / 2 || cy + half > t.centre + t.gap / 2)) return true;
      }
      return false;
    },
    draw(ctx, time) {
      for (const t of list) {
        const topEdge = t.centre - t.gap / 2;
        const bottomEdge = t.centre + t.gap / 2;
        const x = Math.round(t.x);
        for (const [y0, y1, capAtEnd] of [[0, topEdge, true], [bottomEdge, FLOOR_Y, false]]) {
          const y = Math.round(y0);
          const height = Math.round(y1 - y0);
          ctx.fillStyle = COLORS.towerBase;
          ctx.fillRect(x, y, TOWER_WIDTH, height);
          // brick lines
          ctx.fillStyle = COLORS.towerLine;
          for (let row = 0; row < height; row += TILE) {
            const ry = capAtEnd ? y1 - row - 1 : y + row;
            ctx.fillRect(x, Math.round(ry), TOWER_WIDTH, 1);
          }
          ctx.fillRect(x + TOWER_WIDTH / 2, y, 1, height);
          // shade on the right side
          ctx.fillStyle = "rgba(0,0,0,0.22)";
          ctx.fillRect(x + TOWER_WIDTH - 8, y, 8, height);
          // the grassy cap on the end facing the opening
          const capY = capAtEnd ? y1 - 10 : y0;
          ctx.fillStyle = COLORS.grass;
          ctx.fillRect(x - 4, Math.round(capY), TOWER_WIDTH + 8, 10);
          ctx.fillStyle = COLORS.grassTop;
          ctx.fillRect(x - 4, Math.round(capAtEnd ? capY + 8 : capY), TOWER_WIDTH + 8, 2);
        }
        // moving openings get small warning lights on the caps
        if (t.moving) {
          ctx.fillStyle = Math.floor(time / 12) % 2 ? COLORS.warm : "#a16207";
          ctx.fillRect(x + TOWER_WIDTH / 2 - 2, Math.round(topEdge - 14), 4, 4);
          ctx.fillRect(x + TOWER_WIDTH / 2 - 2, Math.round(bottomEdge + 10), 4, 4);
        }
      }
    }
  };
}
