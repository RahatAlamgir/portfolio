/* A UFO visits the screen every 20 to 30 seconds. There are two kinds:
   - the BLUE one only stuns a cube
   - the RED one kills a cube, so it only comes when there are two cubes or more (the last cube is never killed)
   The chance of the red one grows with the number of cubes: see RED_CHANCE_BY_CUBES.
   If it can see a cube in the footer it flies over, aims, shoots it and leaves. If no cube is on screen, it just flies
   across and goes.

   You can grab the UFO with the mouse and throw it. Let it go gently and its engines catch it; fling it hard
   into the edge of the screen (or drop it from high up) and it breaks. Breaking the RED one opens the hidden mini-game.
   Skipped for reduced-motion visitors and on phones (see motion.js). */

import { openMiniGame } from "./mini-game.js";
import { GROUND } from "../components/footer-world.js";
import { sfx } from "./world-sound.js";

// The chance a visit is the red UFO, by how many cubes there are: 1 cube 0%, 2 cubes 40%, 3 cubes 60%, 4 cubes 80%, 5 cubes 100% (the rest is blue)
const RED_CHANCE_BY_CUBES = [0, 0, 0.4, 0.6, 0.8, 1];
const MIN_WAIT = 20000; // ms between visits
const MAX_WAIT = 30000;
const SIZE_W = 56;      // px, the UFO
const SIZE_H = 34;
const SPEED = 420;      // px / s when flying to the cube
const CROSS_SPEED = 230; // px / s when just passing by
const AIM_SECONDS = 0.8;
const LASER_SECONDS = 0.22;

const GRAVITY = 2400;     // px / s², once it is let go
const BREAK_SPEED = 1000; // px / s, hitting the screen edge faster than this breaks it
const SAVE_AFTER = 0.3;   // s after letting go: if it is slower than SAVE_SPEED by then, its engines catch it
const SAVE_SPEED = 900;   // px / s
const MAX_THROW = 3000;   // px / s
const CRATE_BREAKS_UFO = 650; // px / s: a thrown wooden box hitting the UFO at least this fast breaks it

const rand = (a, b) => a + Math.random() * (b - a);
const clamp = (n, min, max) => Math.max(min, Math.min(max, n));
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export function setupUfo(gameText) {
  const layer = document.createElement("div");
  layer.className = "ufo-layer";
  layer.setAttribute("aria-hidden", "true");
  document.body.append(layer);

  const world = document.querySelector(".pet-world");
  const stage = world?.querySelector(".pet-stage");

  // A cube on screen that it can go after, or null when there is none (footer off screen, or every cube is being held,
  // stunned or swimming). `prefer` is the cube it is already after: it keeps that one while it can.
  function cubeTarget(prefer = null) {
    if (!world || world.getClientRects().length === 0) return null;
    const options = [];
    for (const handle of stage?.cubes ?? []) {
      if (handle.busy()) continue;
      const r = handle.cube.getBoundingClientRect();
      if (r.width === 0 || r.bottom < 0 || r.top > innerHeight || r.right < 0 || r.left > innerWidth) continue;
      options.push({ handle, x: r.left + r.width / 2, y: r.top + r.height / 2, top: r.top });
    }
    return options.find((o) => o.handle === prefer) || options[Math.floor(Math.random() * options.length)] || null;
  }

  function buildUfo(kind) {
    const ufo = document.createElement("div");
    ufo.className = `ufo ufo-${kind}`;
    for (const cls of ["ufo-dome", "ufo-body", "ufo-emitter"]) {
      const part = document.createElement("span");
      part.className = cls;
      ufo.append(part);
    }
    const lights = document.createElement("span");
    lights.className = "ufo-lights";
    for (let i = 0; i < 3; i += 1) lights.append(document.createElement("i"));
    ufo.append(lights);
    layer.append(ufo);
    return ufo;
  }

  const pixel = (x, y, size, color) => {
    const node = document.createElement("span");
    node.className = "ufo-spark";
    node.style.cssText = `left:${x - size / 2}px;top:${y - size / 2}px;width:${size}px;height:${size}px;${color ? `background:${color}` : ""}`;
    layer.append(node);
    return node;
  };

  function shoot(from, to, kind) {
    sfx("zap");
    // The laser: a red bar from the UFO's emitter to the cube
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const bolt = document.createElement("div");
    bolt.className = `ufo-laser ufo-laser-${kind}`;
    bolt.style.cssText = `left:${from.x}px;top:${from.y - 2}px;width:${Math.hypot(dx, dy)}px;transform:rotate(${Math.atan2(dy, dx)}rad)`;
    layer.append(bolt);
    setTimeout(() => bolt.remove(), LASER_SECONDS * 1000);

    // A few red pixels where it hits
    for (let i = 0; i < 9; i += 1) {
      const spark = pixel(to.x, to.y, 3 + Math.round(Math.random() * 3), kind === "blue" ? "#60a5fa" : "");
      const angle = rand(0, Math.PI * 2);
      const distance = rand(16, 42);
      const anim = spark.animate(
        [{ transform: "translate(0, 0)", opacity: 1 }, { transform: `translate(${Math.cos(angle) * distance}px, ${Math.sin(angle) * distance}px)`, opacity: 0 }],
        { duration: rand(350, 550), easing: "ease-out" }
      );
      anim.finished.then(() => spark.remove(), () => spark.remove());
      setTimeout(() => spark.remove(), 800);
    }
  }

  // The UFO breaks: a flash and a shower of red pieces. Then the hidden mini-game opens.
  function explode(cx, cy, kind) {
    const flash = document.createElement("div");
    flash.className = "ufo-flash";
    flash.style.cssText = `left:${cx}px;top:${cy}px`;
    layer.append(flash);
    flash.animate([{ transform: "translate(-50%, -50%) scale(0.2)", opacity: 0.9 }, { transform: "translate(-50%, -50%) scale(2.4)", opacity: 0 }], { duration: 420, easing: "ease-out" });
    setTimeout(() => flash.remove(), 500);

    const colors = kind === "blue" ? ["#3b82f6", "#1d4ed8", "#dbeafe", "#fde047", "#3b82f6"] : ["#ef4444", "#b91c1c", "#fecaca", "#fde047", "#ef4444"];
    for (let i = 0; i < 22; i += 1) {
      const piece = pixel(cx, cy, 4 + Math.round(Math.random() * 6), colors[i % colors.length]);
      const angle = rand(0, Math.PI * 2);
      const power = rand(60, 220);
      const dx = Math.cos(angle) * power;
      const dy = Math.sin(angle) * power;
      const anim = piece.animate([
        { transform: "translate(0, 0) rotate(0deg)", opacity: 1 },
        { transform: `translate(${dx * 0.6}px, ${dy * 0.6 - 40}px) rotate(${rand(-200, 200)}deg)`, opacity: 1, offset: 0.4 },
        { transform: `translate(${dx}px, ${dy + 150}px) rotate(${rand(-400, 400)}deg)`, opacity: 0 }
      ], { duration: rand(700, 1100), easing: "ease-in" });
      anim.finished.then(() => piece.remove(), () => piece.remove());
      setTimeout(() => piece.remove(), 1500);
    }
  }

  let visiting = false;

  // The hero section is the first thing people see: no UFO while any real part of it is on screen,
  // and one that is already flying leaves as soon as the hero comes into view
  const hero = document.querySelector("#top");
  const heroOnScreen = () => {
    if (!hero) return false;
    const r = hero.getBoundingClientRect();
    return r.bottom > 40 && r.top < innerHeight - 40;
  };

  function visit(kind) {
    return new Promise((resolve) => {
      const ufo = buildUfo(kind);
      sfx("ufoHum");
      const target = cubeTarget();
      const fromLeft = Math.random() < 0.5;
      let x = fromLeft ? -SIZE_W - 20 : innerWidth + 20;
      let y = rand(50, 140);
      let vx = 0;
      let vy = 0;
      let rot = 0;
      let spin = 0;
      let state = target ? "chase" : "cross";
      let aim = 0;
      let fired = false;
      let last = performance.now();
      let age = 0;
      let leaveDir = fromLeft ? -1 : 1;
      const crossDir = fromLeft ? 1 : -1;
      let sighted = false;
      let chosen = target ? target.handle : null; // the cube it is after
      let grab = null;
      let tumbleTime = 0;
      let done = false;

      const finish = () => { if (done) return; done = true; ufo.remove(); resolve(); };

      function breakUfo() {
        if (done) return;
        state = "broken";
        sfx("boom");
        explode(x + SIZE_W / 2, y + SIZE_H / 2, kind);
        if (kind === "red") {
          dispatchEvent(new CustomEvent("ufo-broken")); // the cubes have something to say about it
          setTimeout(() => { if (!document.querySelector(".game-overlay")) openMiniGame(gameText); }, 900); // only the red one opens the game
        }
        finish();
      }

      // Grab it, carry it, let go (a gentle release: its engines catch it; a hard throw: it breaks on the edge)
      ufo.addEventListener("pointerdown", (e) => {
        if (state === "broken" || (e.pointerType === "mouse" && e.button !== 0)) return;
        e.preventDefault();
        grab = { id: e.pointerId, offX: e.clientX - x, offY: e.clientY - y, samples: [] };
        state = "held";
        sfx("pickup");
        ufo.classList.remove("is-charging");
        ufo.classList.add("is-held");
        try { ufo.setPointerCapture(e.pointerId); } catch { /* not a real pointer */ }
      });
      ufo.addEventListener("pointermove", (e) => {
        if (!grab || e.pointerId !== grab.id) return;
        x = clamp(e.clientX - grab.offX, -SIZE_W / 2, innerWidth - SIZE_W / 2);
        y = clamp(e.clientY - grab.offY, -SIZE_H / 2, innerHeight - SIZE_H / 2);
        const t = performance.now();
        grab.samples.push({ t, x, y });
        while (grab.samples.length > 2 && t - grab.samples[0].t > 120) grab.samples.shift();
      });
      const letGo = (e) => {
        if (!grab || e.pointerId !== grab.id) return;
        const held = grab;
        grab = null;
        try { ufo.releasePointerCapture(e.pointerId); } catch { /* already released */ }
        ufo.classList.remove("is-held");
        const a = held.samples[0];
        const b = held.samples[held.samples.length - 1];
        const seconds = a && b ? (b.t - a.t) / 1000 : 0;
        if (seconds > 0.01 && performance.now() - b.t < 100) {
          vx = clamp((b.x - a.x) / seconds, -MAX_THROW, MAX_THROW);
          vy = clamp((b.y - a.y) / seconds, -MAX_THROW, MAX_THROW);
        } else { vx = vy = 0; }
        spin = clamp(vx * 0.2, -600, 600);
        tumbleTime = 0;
        state = "tumble";
      };
      ufo.addEventListener("pointerup", letGo);
      ufo.addEventListener("pointercancel", letGo);

      function frame(now) {
        if (done) return;
        const dt = Math.min((now - last) / 1000, 0.05);
        last = now;
        if (state !== "held") age += dt;
        if (age > 40) return finish(); // safety net

        const cubeNow = state === "cross" || state === "leave" || state === "held" || state === "tumble" ? null : cubeTarget(chosen);
        if (cubeNow) chosen = cubeNow.handle;
        // Scrolled back up to the hero while it is flying: it leaves at once (a UFO you are holding stays in your hand)
        if ((state === "chase" || state === "aim" || state === "cross") && heroOnScreen()) {
          state = "leave";
          ufo.classList.remove("is-charging");
        }
        // A thrown wooden box hits it: it is knocked out of the air (hard enough, and it breaks)
        if ((state === "chase" || state === "aim" || state === "cross" || state === "leave") && stage?.crateState) {
          const crate = stage.crateState();
          if (crate.flying) {
            const sr = stage.getBoundingClientRect();
            const k = sr.width / stage.offsetWidth || 1;
            const size = crate.size * k;
            const cx = sr.left + crate.x * k;
            const cy = sr.bottom - (GROUND + crate.height) * k - size;
            if (cx < x + SIZE_W && cx + size > x && cy < y + SIZE_H && cy + size > y) {
              const speed = crate.speed * k;
              stage.crateApi.bounceOff();
              if (speed >= CRATE_BREAKS_UFO) return breakUfo();
              ufo.classList.remove("is-charging");
              vx = crate.vx * k * 0.9 + (crate.vx >= 0 ? 80 : -80);
              vy = -crate.vy * k * 0.9;
              spin = clamp(vx * 0.3, -600, 600);
              tumbleTime = 0;
              state = "tumble";
            }
          }
        }
        let tilt = null; // set by the states that rotate the UFO by hand

        if (state === "held") {
          const first = grab?.samples[0];
          const lastSample = grab?.samples[grab.samples.length - 1];
          const speedX = first && lastSample && lastSample.t > first.t ? (lastSample.x - first.x) / ((lastSample.t - first.t) / 1000) : 0;
          rot = clamp(speedX * 0.03, -28, 28); // it swings as you carry it
          tilt = rot;
        } else if (state === "tumble") {
          tumbleTime += dt;
          vy += GRAVITY * dt;
          x += vx * dt;
          y += vy * dt;
          rot += spin * dt;
          tilt = rot;

          // Screen edges: a hard hit breaks it, a soft one bounces
          let impact = 0;
          if (x < 0) { impact = Math.max(impact, -vx); x = 0; vx = Math.abs(vx) * 0.45; }
          if (x > innerWidth - SIZE_W) { impact = Math.max(impact, vx); x = innerWidth - SIZE_W; vx = -Math.abs(vx) * 0.45; }
          if (y < 0) { impact = Math.max(impact, -vy); y = 0; vy = Math.abs(vy) * 0.45; }
          if (y > innerHeight - SIZE_H) { impact = Math.max(impact, vy); y = innerHeight - SIZE_H; vy = -Math.abs(vy) * 0.45; }
          if (impact > BREAK_SPEED) return breakUfo();

          // Its engines catch it if it is not going too fast
          if (tumbleTime >= SAVE_AFTER && Math.hypot(vx, vy) < SAVE_SPEED) {
            state = "leave";
            leaveDir = vx >= 0 ? 1 : -1;
            rot = 0;
            vy = 0;
          }
        } else if (state === "cross") {
          x += crossDir * CROSS_SPEED * dt;
          y += Math.sin(age * 2.2) * 18 * dt;
          vx = crossDir * CROSS_SPEED;
          if ((crossDir > 0 && x > innerWidth + 30) || (crossDir < 0 && x < -SIZE_W - 30)) return finish();
        } else if (state === "chase" || state === "aim") {
          if (!cubeNow) { state = "leave"; ufo.classList.remove("is-charging"); }
          else {
            // Hover above the cube (or at the top of the screen when the cube is high up)
            const hoverX = cubeNow.x - SIZE_W / 2;
            const hoverY = clamp(cubeNow.top - 140, 6, innerHeight - 200);
            const dx = hoverX - x;
            const dy = hoverY - y;
            const dist = Math.hypot(dx, dy);
            const step = Math.min(dist, (state === "aim" ? SPEED * 0.55 : SPEED) * dt);
            if (dist > 0.5) { x += (dx / dist) * step; y += (dy / dist) * step; }
            vx = dist > 0.5 ? (dx / dist) * SPEED : 0;
            if (!sighted) {
              sighted = true;
              dispatchEvent(new CustomEvent("ufo-sighted", { detail: { pet: cubeNow.handle.pet, kind } })); // the cube it is after notices it
            }
            if (state === "chase" && dist < 18) {
              state = "aim"; aim = 0; ufo.classList.add("is-charging"); sfx("ufoBeep");
              dispatchEvent(new CustomEvent("ufo-aim", { detail: { target: cubeNow.handle, kind } })); // the green cube may put up a shield
            }
            else if (state === "aim") {
              aim += dt;
              if (aim >= AIM_SECONDS && !fired) {
                fired = true;
                const from = { x: x + SIZE_W / 2, y: y + SIZE_H - 4 };
                shoot(from, cubeNow, kind);
                const direction = Math.sign(cubeNow.x - from.x) || 1;
                // A shield takes the shot. Otherwise: red kills (if it can: there must be another cube left); blue, or a red one that cannot, only stuns
                if (!cubeNow.handle.absorb() && !(kind === "red" && cubeNow.handle.kill(direction))) cubeNow.handle.hit(direction, kind === "red" ? "red" : "blue");
                ufo.classList.remove("is-charging");
                state = "leave";
                leaveDir = -(Math.sign(cubeNow.x - from.x) || (fromLeft ? -1 : 1)); // flies off the way it does not point
                age = Math.min(age, 30);
              }
            }
          }
        }
        if (state === "leave") {
          vx = leaveDir * 560;
          x += vx * dt;
          y -= 260 * dt;
          if (x < -SIZE_W - 40 || x > innerWidth + 40 || y < -SIZE_H - 40) return finish();
        }

        const bob = state === "held" || state === "tumble" ? 0 : Math.sin(age * 5) * 2;
        const angle = tilt !== null ? tilt : clamp(vx * 0.018, -14, 14);
        ufo.style.transform = `translate3d(${x.toFixed(1)}px, ${(y + bob).toFixed(1)}px, 0) rotate(${angle.toFixed(1)}deg)`;
        requestAnimationFrame(frame);
      }
      ufo.style.transform = `translate3d(${x}px, ${y}px, 0)`;
      requestAnimationFrame((t) => { last = t; requestAnimationFrame(frame); });
    });
  }

  (async function schedule() {
    for (;;) {
      await wait(rand(MIN_WAIT, MAX_WAIT));
      // Not while the tab is in the background, a project popup or the mini-game is open, or a visit is going on
      while (heroOnScreen()) await wait(1500); // still reading the hero: wait until they have scrolled on
      if (visiting || document.hidden || document.querySelector("dialog[open], .game-overlay")) continue;
      visiting = true;
      const cubes = stage?.cubes?.length ?? 0;
      const red = cubes >= 2 && Math.random() < (RED_CHANCE_BY_CUBES[cubes] ?? 1); // never red when there is only one cube
      try { await visit(red ? "red" : "blue"); } finally { visiting = false; }
    }
  })();
}
