/* Things to collect, floating in the openings between the towers:
   - a glowing gem cube (worth bonus points)
   - a shield bubble (it takes one hit for you) */

import { TOWER_WIDTH, GEM_POINTS, SHIELD_EVERY } from "./config.js";
import { glow, roundRect } from "./draw-utils.js";

export function createPickups() {
  const list = [];
  let towersSinceShield = 0;

  return {
    list,
    reset() { list.length = 0; towersSinceShield = 0; },
    /** Maybe put something in the opening of a new tower. */
    maybeAdd(tower) {
      towersSinceShield += 1;
      if (towersSinceShield >= SHIELD_EVERY) {
        towersSinceShield = 0;
        list.push({ type: "shield", tower, dy: 0, phase: Math.random() * 6 });
      } else if (Math.random() < 0.55) {
        list.push({ type: "gem", tower, dy: (Math.random() - 0.5) * (tower.gap - 60), phase: Math.random() * 6 });
      }
    },
    pos(item, time) {
      return { x: item.tower.x + TOWER_WIDTH / 2, y: item.tower.centre + item.dy + Math.sin(time * 0.07 + item.phase) * 4 };
    },
    update() {
      for (let i = list.length - 1; i >= 0; i -= 1) if (list[i].tower.x + TOWER_WIDTH < -20) list.splice(i, 1);
    },
    /** Collect whatever the cube touches; returns what it picked up. */
    collect(cx, cy, time) {
      const got = [];
      for (let i = list.length - 1; i >= 0; i -= 1) {
        const p = this.pos(list[i], time);
        if (Math.hypot(p.x - cx, p.y - cy) < 22) {
          got.push({ type: list[i].type, x: p.x, y: p.y, points: list[i].type === "gem" ? GEM_POINTS : 0 });
          list.splice(i, 1);
        }
      }
      return got;
    },
    draw(ctx, time) {
      for (const item of list) {
        const { x, y } = this.pos(item, time);
        if (item.type === "gem") {
          glow(ctx, x, y, 22, "rgba(45,212,191,0.6)", 0.7 + 0.3 * Math.sin(time * 0.12 + item.phase));
          ctx.save();
          ctx.translate(x, y);
          ctx.rotate(Math.sin(time * 0.05 + item.phase) * 0.35);
          roundRect(ctx, -6, -6, 12, 12, 3);
          ctx.fillStyle = "#e6fffb";
          ctx.fill();
          ctx.fillStyle = "#2dd4bf";
          ctx.fillRect(2, 2, 4, 4);
          ctx.restore();
        } else {
          glow(ctx, x, y, 26, "rgba(45,212,191,0.45)");
          ctx.strokeStyle = "#2dd4bf";
          ctx.fillStyle = "rgba(45,212,191,0.18)";
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(x, y, 11, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = "#e6fffb"; // a little shine
          ctx.fillRect(x - 5, y - 6, 3, 3);
          ctx.fillStyle = "#2dd4bf"; // a plus sign
          ctx.fillRect(x - 1, y - 4, 2, 8);
          ctx.fillRect(x - 4, y - 1, 8, 2);
        }
      }
    }
  };
}
