/* Little squares that fly out: flap puffs, a trail behind the cube, sparkles when you collect something,
   and the shards when the cube breaks. */

import { rand } from "./draw-utils.js";

export function createParticles(reducedMotion) {
  const list = [];
  const amount = (n) => (reducedMotion ? Math.ceil(n / 3) : n);

  const add = (x, y, vx, vy, life, size, color, gravity = 0.12) => {
    list.push({ x, y, vx, vy, life, max: life, size, color, gravity });
  };

  return {
    /** A burst in every direction. */
    burst(x, y, count, colors, power = 3.2, life = 38) {
      for (let i = 0; i < amount(count); i += 1) {
        const angle = rand(0, Math.PI * 2);
        const speed = rand(0.4, 1) * power;
        add(x, y, Math.cos(angle) * speed, Math.sin(angle) * speed, rand(life * 0.6, life), rand(2, 5), colors[i % colors.length]);
      }
    },
    /** A few pixels puffing out under the cube when it flaps. */
    puff(x, y) {
      for (let i = 0; i < amount(4); i += 1) add(x + rand(-4, 4), y, rand(-1.2, -0.3), rand(0.4, 1.4), rand(14, 22), rand(2, 4), "rgba(244,245,247,0.75)", 0.02);
    },
    /** One tiny teal square left behind the cube as it moves. */
    trail(x, y) {
      if (!reducedMotion) add(x, y, -1.6, rand(-0.2, 0.2), 16, 3, "rgba(45,212,191,0.55)", 0);
    },
    update(dt) {
      for (let i = list.length - 1; i >= 0; i -= 1) {
        const p = list[i];
        p.life -= dt;
        if (p.life <= 0) { list.splice(i, 1); continue; }
        p.vy += p.gravity * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
      }
    },
    draw(ctx) {
      for (const p of list) {
        ctx.globalAlpha = Math.max(0, p.life / p.max);
        ctx.fillStyle = p.color;
        ctx.fillRect(Math.round(p.x), Math.round(p.y), p.size, p.size);
      }
      ctx.globalAlpha = 1;
    },
    clear() { list.length = 0; }
  };
}
