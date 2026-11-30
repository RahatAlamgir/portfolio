/* The night world behind the game: sky, stars, moon, drifting clouds, two layers of hills, pixel trees,
   lamp posts and the ground. Every layer scrolls at its own speed, so it feels deep. */

import { W, H, FLOOR_Y, GROUND, COLORS } from "./config.js";
import { rand, glow } from "./draw-utils.js";

const pixelHills = (ctx, scroll, color, base, amp, step = 4) => {
  ctx.fillStyle = color;
  for (let x = 0; x < W; x += step) {
    const wave = Math.sin((x + scroll) * 0.012) * amp + Math.sin((x + scroll) * 0.031) * amp * 0.5;
    const top = Math.round(FLOOR_Y - base - wave);
    ctx.fillRect(x, top, step, FLOOR_Y - top);
  }
};

// A pixel spruce tree: three stacked layers on a trunk
const tree = (ctx, x, scale) => {
  const s = scale;
  ctx.fillStyle = COLORS.trunk;
  ctx.fillRect(x - 2 * s, FLOOR_Y - 10 * s, 4 * s, 10 * s);
  const layers = [[28, 10], [20, 10], [12, 10]];
  layers.forEach(([width, height], i) => {
    const y = FLOOR_Y - 10 * s - (i + 1) * 9 * s;
    ctx.fillStyle = i === 2 ? COLORS.treeLight : COLORS.treeDark;
    ctx.fillRect(x - (width / 2) * s, y, width * s, height * s);
  });
};

const lamp = (ctx, x, time) => {
  const flicker = 0.85 + Math.sin(time * 0.05 + x) * 0.08;
  glow(ctx, x, FLOOR_Y - 34, 46, "rgba(253,230,138,0.55)", flicker);
  ctx.fillStyle = "#3b3f4a";
  ctx.fillRect(x - 1, FLOOR_Y - 32, 3, 32);
  ctx.fillStyle = COLORS.warm;
  ctx.fillRect(x - 4, FLOOR_Y - 38, 9, 7);
};

export function createScenery() {
  const stars = Array.from({ length: 52 }, () => ({
    x: rand(0, W), y: rand(0, FLOOR_Y * 0.62), size: Math.random() < 0.2 ? 2 : 1, phase: rand(0, 6.3), rate: rand(0.02, 0.06)
  }));
  const clouds = [{ x: 30, y: 78, w: 70, s: 0.16 }, { x: 210, y: 132, w: 52, s: 0.1 }, { x: 320, y: 40, w: 62, s: 0.13 }];
  let scroll = 0;

  return {
    update(dt, speed) {
      scroll += speed * dt;
      for (const c of clouds) {
        c.x -= c.s * dt;
        if (c.x + c.w < 0) c.x = W + 10;
      }
    },
    draw(ctx, time) {
      // sky
      const sky = ctx.createLinearGradient(0, 0, 0, FLOOR_Y);
      sky.addColorStop(0, COLORS.skyTop);
      sky.addColorStop(0.55, COLORS.skyMid);
      sky.addColorStop(1, COLORS.skyLow);
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, W, H);

      // stars
      for (const s of stars) {
        ctx.globalAlpha = 0.35 + 0.55 * (0.5 + 0.5 * Math.sin(time * s.rate + s.phase));
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(Math.round(s.x), Math.round(s.y), s.size, s.size);
      }
      ctx.globalAlpha = 1;

      // moon
      glow(ctx, 288, 92, 74, "rgba(254,243,199,0.35)");
      ctx.fillStyle = "#fef3c7";
      ctx.beginPath();
      ctx.arc(288, 92, 24, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "rgba(180,160,110,0.35)";
      for (const [cx, cy, r] of [[280, 86, 5], [296, 100, 4], [292, 82, 3]]) {
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.fill();
      }

      // clouds: a few flat pixel bars
      ctx.fillStyle = "rgba(255,255,255,0.07)";
      for (const c of clouds) {
        const x = Math.round(c.x);
        ctx.fillRect(x, c.y, c.w, 8);
        ctx.fillRect(x + 10, c.y - 6, c.w * 0.5, 6);
      }

      // hills and trees, slowly moving past
      pixelHills(ctx, scroll * 0.12, COLORS.hillFar, 78, 24);
      pixelHills(ctx, scroll * 0.3, COLORS.hillNear, 40, 14);
      const treeShift = (scroll * 0.55) % 150;
      for (let i = -1; i < 4; i += 1) tree(ctx, i * 150 + 70 - treeShift, 0.9 + ((i + 5) % 3) * 0.15);

      // ground: soil, grass strip, tile lines, lamps
      ctx.fillStyle = COLORS.soil;
      ctx.fillRect(0, FLOOR_Y, W, GROUND);
      ctx.fillStyle = COLORS.soilLine;
      const tile = 24;
      const off = scroll % tile;
      for (let x = -off; x < W; x += tile) ctx.fillRect(Math.round(x), FLOOR_Y + 12, 2, GROUND - 12);
      ctx.fillRect(0, FLOOR_Y + 30, W, 2);
      ctx.fillStyle = COLORS.grass;
      ctx.fillRect(0, FLOOR_Y, W, 8);
      ctx.fillStyle = COLORS.grassTop;
      ctx.fillRect(0, FLOOR_Y, W, 2);
      const lampShift = scroll % 260;
      lamp(ctx, 130 - lampShift + 260, time);
      lamp(ctx, 130 - lampShift, time);
    }
  };
}
