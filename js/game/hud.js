/* Everything written or drawn on top of the game: the score, the warning, the start screen, the game over panel
   with its medal, and the little "+2" texts that float up. */

import { W, H, COLORS, MEDALS } from "./config.js";
import { roundRect, outlinedText } from "./draw-utils.js";

const TITLE_FONT = '700 44px "Inter Tight", Inter, system-ui, sans-serif';
const BIG_FONT = '700 26px "Inter Tight", Inter, system-ui, sans-serif';
const MONO = '600 13px "JetBrains Mono", ui-monospace, Consolas, monospace';

export const medalFor = (score) => MEDALS.find((m) => score >= m.score) || null;

function drawMedal(ctx, x, y, medal) {
  ctx.fillStyle = "#3b82f6"; // the ribbon
  ctx.fillRect(x - 10, y - 26, 8, 18);
  ctx.fillStyle = "#ef4444";
  ctx.fillRect(x + 2, y - 26, 8, 18);
  ctx.fillStyle = medal.color;
  ctx.beginPath();
  ctx.arc(x, y + 4, 15, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "rgba(0,0,0,0.28)";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(x, y + 4, 10, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = "rgba(255,255,255,0.8)"; // a shine
  ctx.fillRect(x - 8, y - 6, 4, 4);
}

export function createHud(text) {
  const popups = [];

  return {
    /** A short text that floats up from (x, y), like "+2". */
    pop(x, y, label, color = COLORS.accent) {
      popups.push({ x, y, label, color, life: 46 });
    },
    update(dt) {
      for (let i = popups.length - 1; i >= 0; i -= 1) {
        popups[i].life -= dt;
        popups[i].y -= 0.7 * dt;
        if (popups[i].life <= 0) popups.splice(i, 1);
      }
    },
    clear() { popups.length = 0; },

    drawPopups(ctx) {
      ctx.textAlign = "center";
      ctx.font = BIG_FONT;
      for (const p of popups) {
        ctx.globalAlpha = Math.min(1, p.life / 20);
        outlinedText(ctx, p.label, p.x, p.y, p.color, "#050816", 4);
      }
      ctx.globalAlpha = 1;
    },

    drawPlaying(ctx, { score, best, shield, warning, time }) {
      ctx.textAlign = "center";
      ctx.font = TITLE_FONT;
      outlinedText(ctx, String(score), W / 2, 66, COLORS.text, "#050816", 6);

      ctx.textAlign = "left";
      ctx.font = MONO;
      outlinedText(ctx, `${text.best} ${best}`, 14, 24, COLORS.muted, "#050816", 4);
      if (shield) {
        ctx.fillStyle = COLORS.accent;
        ctx.beginPath();
        ctx.arc(22, 46, 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.textAlign = "left";
        outlinedText(ctx, text.shield, 34, 51, COLORS.accent, "#050816", 4);
      }
      if (warning && Math.floor(time / 10) % 2 === 0) {
        ctx.textAlign = "right";
        outlinedText(ctx, `! ${text.warning}`, W - 14, 24, COLORS.danger, "#050816", 4);
      }
    },

    drawReady(ctx, time) {
      ctx.textAlign = "center";
      ctx.font = TITLE_FONT;
      outlinedText(ctx, "FLAPPY CUBE", W / 2, 122, COLORS.text, "#050816", 6);
      ctx.font = MONO;
      outlinedText(ctx, text.tagline, W / 2, 148, COLORS.accent, "#050816", 4);
      if (Math.floor(time / 30) % 2 === 0) outlinedText(ctx, text.start, W / 2, H / 2 + 86, COLORS.text, "#050816", 4);
      ctx.fillStyle = COLORS.muted;
      outlinedText(ctx, text.rules, W / 2, H / 2 + 128, COLORS.muted, "#050816", 4);
    },

    drawOver(ctx, { score, best, isNew, canRetry, time }) {
      ctx.fillStyle = "rgba(5,8,22,0.62)";
      ctx.fillRect(0, 0, W, H);
      roundRect(ctx, 40, 140, W - 80, 242, 14);
      ctx.fillStyle = "rgba(15,23,42,0.92)";
      ctx.fill();
      ctx.strokeStyle = "rgba(45,212,191,0.5)";
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.textAlign = "center";
      ctx.font = BIG_FONT;
      ctx.fillStyle = COLORS.text;
      ctx.fillText(text.over, W / 2, 178);

      ctx.font = TITLE_FONT;
      ctx.fillStyle = COLORS.accent;
      ctx.fillText(String(score), W / 2, 232);
      ctx.font = MONO;
      ctx.fillStyle = COLORS.muted;
      ctx.fillText(`${text.best}: ${best}`, W / 2, 256);
      if (isNew && Math.floor(time / 12) % 2 === 0) {
        ctx.fillStyle = COLORS.warm;
        ctx.fillText(text.newBest, W / 2, 278);
      }

      const medal = medalFor(score);
      if (medal) drawMedal(ctx, W / 2, 322, medal);
      else { ctx.fillStyle = COLORS.muted; ctx.fillText(text.noMedal, W / 2, 322); }

      ctx.fillStyle = canRetry ? COLORS.text : COLORS.muted;
      ctx.fillText(text.retry, W / 2, 366);
    },

    drawPaused(ctx) {
      ctx.fillStyle = "rgba(5,8,22,0.6)";
      ctx.fillRect(0, 0, W, H);
      ctx.textAlign = "center";
      ctx.font = BIG_FONT;
      ctx.fillStyle = COLORS.text;
      ctx.fillText(text.paused, W / 2, H / 2);
      ctx.font = MONO;
      ctx.fillStyle = COLORS.muted;
      ctx.fillText(text.resume, W / 2, H / 2 + 28);
    }
  };
}
