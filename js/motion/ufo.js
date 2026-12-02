/* A UFO visits the screen every 20 to 25 seconds. There are three kinds:
   - the TEAL one (the friendly one) can come anywhere on the page: it projects a hologram with a message for the section
     you are reading, or a button (CV, contact, the secret game...). In the footer it comes by chance (FOOTER_CHANCES) and
     then it shows a message or does something to a cube. What it does is in ufo-teal.js.
   - the BLUE one only stuns a cube; the RED one kills a cube (so it only comes when there are two cubes or more:
     the last cube is never killed). These two only come when the footer is on screen.
     Which colour comes in the footer depends on the number of cubes: see FOOTER_CHANCES.
   If it can see a cube in the footer it flies over, aims, shoots it and leaves. If no cube is on screen, it just flies
   across and goes.
   Every UFO stays where it is on the PAGE: when you scroll, it scrolls with the page (and is gone once it is off screen).

   You can grab the UFO with the mouse and throw it. Let it go gently and its engines catch it; fling it hard
   into the edge of the screen (or drop it from high up) and it breaks. Breaking the RED one leaves a red arcade machine (arcade.js): clicking it opens the hidden mini-game.
   Skipped for reduced-motion visitors and on phones (see motion.js). */

import { openMiniGame } from "./open-game.js";
import { GROUND } from "../components/footer-world.js";
import { sfx } from "./world-sound.js";
import { createHologram } from "./hologram.js";
import { tealScript, resolveLinks } from "./ufo-teal.js";
import { worldIdle } from "./world-pause.js";

// The chance a visit is the red UFO, by how many cubes there are: 1 cube 0%, 2 cubes 40%, 3 cubes 60%, 4 cubes 80%, 5 cubes 100% (the rest is blue)
// Which UFO comes when the footer is on screen, by the number of cubes (percent; data/ufo.json → footerChances).
// Red kills a cube, so it never comes when there is only one cube.
let FOOTER_CHANCES = {
  1: { red: 0, blue: 50, teal: 50 },
  2: { red: 20, blue: 40, teal: 40 },
  3: { red: 33, blue: 33, teal: 33 },
  4: { red: 33, blue: 33, teal: 33 },
  5: { red: 70, blue: 10, teal: 20 }
};
let MIN_WAIT = 20000; // ms between visits
let MAX_WAIT = 25000;
let HOLO_CUBE_EVERY = 180; // s: a teal UFO makes a hologram cube this often, whatever the other rules say
const SIZE_W = 56;      // px, the UFO
const SIZE_H = 34;
let SPEED = 420;      // px / s when flying to the cube
let CROSS_SPEED = 230; // px / s when just passing by
let AIM_SECONDS = 0.8;
const CUBE = 32;         // px, the cube in the footer scene (see living-cube.js)
const BEAM_GAP = 18;     // px between the UFO and the cube it carries
const LASER_SECONDS = 0.22;

const GRAVITY = 2400;     // px / s², once it is let go
let BREAK_SPEED = 1000; // px / s, hitting the screen edge faster than this breaks it
const SAVE_AFTER = 0.3;   // s after letting go: if it is slower than SAVE_SPEED by then, its engines catch it
const SAVE_SPEED = 900;   // px / s
const MAX_THROW = 3000;   // px / s
let CRATE_BREAKS_UFO = 650; // px / s: a thrown wooden box hitting the UFO at least this fast breaks it

const rand = (a, b) => a + Math.random() * (b - a);
const clamp = (n, min, max) => Math.max(min, Math.min(max, n));
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export function setupUfo(gameText, settings = {}, profile = {}) {
  // The numbers above are the defaults; data/ufo.json overrides them
  const holoData = settings.hologram || {};
  FOOTER_CHANCES = settings.footerChances ?? FOOTER_CHANCES;
  if (settings.minWaitSeconds != null) MIN_WAIT = settings.minWaitSeconds * 1000;
  if (settings.maxWaitSeconds != null) MAX_WAIT = settings.maxWaitSeconds * 1000;
  HOLO_CUBE_EVERY = settings.hologramCubeEverySeconds ?? HOLO_CUBE_EVERY;
  SPEED = settings.flySpeed ?? SPEED;
  CROSS_SPEED = settings.crossSpeed ?? CROSS_SPEED;
  AIM_SECONDS = settings.aimSeconds ?? AIM_SECONDS;
  BREAK_SPEED = settings.breakSpeed ?? BREAK_SPEED;
  CRATE_BREAKS_UFO = settings.crateBreaksUfoSpeed ?? CRATE_BREAKS_UFO;
  const links = resolveLinks(holoData.links, profile, gameText);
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
      if (handle.busy() || stage.isShielded?.(handle)) continue; // (a cube inside the shield dome cannot be attacked)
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

  // The UFO breaks: a flash and a shower of red pieces. A red one leaves an arcade machine (see breakUfo).
  function explode(cx, cy, kind) {
    const flash = document.createElement("div");
    flash.className = "ufo-flash";
    flash.style.cssText = `left:${cx}px;top:${cy}px`;
    layer.append(flash);
    flash.animate([{ transform: "translate(-50%, -50%) scale(0.2)", opacity: 0.9 }, { transform: "translate(-50%, -50%) scale(2.4)", opacity: 0 }], { duration: 420, easing: "ease-out" });
    setTimeout(() => flash.remove(), 500);

    const colors = kind === "teal" ? ["#14b8a6", "#0f766e", "#ccfbf1", "#fde047", "#2dd4bf"] : kind === "blue" ? ["#3b82f6", "#1d4ed8", "#dbeafe", "#fde047", "#3b82f6"] : ["#ef4444", "#b91c1c", "#fecaca", "#fde047", "#ef4444"];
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

  // Is the footer scene on screen? (the red and blue UFOs only come then)
  const footerOnScreen = () => {
    if (!stage?.cubes || world.getClientRects().length === 0) return false; // (the footer world loads when the footer comes near: footer-loader.js)
    const r = world.getBoundingClientRect();
    return r.top < innerHeight - 80 && r.bottom > 80;
  };

  // The platforms and the ground of the footer scene, as rectangles on the screen (empty when the footer is off screen)
  function solidRects() {
    if (!footerOnScreen()) return [];
    const sr = stage.getBoundingClientRect();
    const k = sr.width / stage.offsetWidth || 1;
    const list = [{ left: sr.left, right: sr.right, top: sr.bottom - GROUND * k, bottom: sr.bottom + 400 }]; // the ground
    for (const platform of world.querySelectorAll(".platform")) {
      const r = platform.getBoundingClientRect();
      if (r.width > 0) list.push({ left: r.left, right: r.right, top: r.top, bottom: r.bottom });
    }
    return list;
  }

  function visit(kind, { footer = false, job = null } = {}) {
    return new Promise((resolve) => {
      const ufo = buildUfo(kind);
      sfx("ufoHum");
      const target = kind === "teal" ? null : cubeTarget();
      const fromLeft = Math.random() < 0.5;
      let x = fromLeft ? -SIZE_W - 20 : innerWidth + 20;
      let y = rand(50, innerHeight * 0.5); // somewhere between the top and the middle of the screen
      let vx = 0;
      let vy = 0;
      let rot = 0;
      let spin = 0;
      let state = kind === "teal" ? "script" : target ? "chase" : "cross";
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
      let lastScroll = scrollY;
      let gen = null;      // the teal UFO's job (see ufo-teal.js) and the step it is on
      let cmd = null;
      let carry = null;    // the cube it holds in its tractor beam
      let tractor = null;
      let ray = null;      // the projector ray the teal UFO shines down when it makes the hologram cube
      const holos = [];    // its holograms
      const cleanups = []; // what to undo when the visit ends or is interrupted (close the hologram, let the cube go)
      const runCleanups = () => { while (cleanups.length) cleanups.pop()(); };

      const finish = () => { if (done) return; done = true; if (stage) stage.ufoRect = stage.ufoKnock = undefined; removeEventListener("ufo-shot", onShot); runCleanups(); ufo.remove(); resolve(); };
      // A turret's ray (weapons.js) hit it: it breaks
      function onShot() { if (state !== "broken") breakUfo(); }
      addEventListener("ufo-shot", onShot);
      // Grabbed, hit or broken: the job is over
      const interrupt = () => { runCleanups(); cmd = null; gen = null; };

      // For the red cube's super charge (living-cube.js): where this UFO is, and a way to knock it. It is only knocked about, never broken by it.
      const canBeCharged = () => !done && (state === "chase" || state === "aim" || state === "cross" || state === "leave" || state === "script");
      if (stage) {
        stage.ufoRect = () => (canBeCharged() ? ufo.getBoundingClientRect() : null);
        stage.ufoKnock = (direction) => {
          if (!canBeCharged()) return false;
          interrupt();
          ufo.classList.remove("is-charging");
          vx = direction * 520;
          vy = -260;
          spin = direction * 360;
          tumbleTime = 0;
          state = "tumble";
          sfx("thunk");
          return true;
        };
      }

      const sceneInfo = () => { const sr = stage.getBoundingClientRect(); return { sr, k: sr.width / stage.offsetWidth || 1 }; };
      function releaseCarry() {
        if (carry) { carry.handle.unbeam(); carry = null; }
        tractor?.remove();
        tractor = null;
      }

      // What the teal UFO's job can ask for: every step is something that takes a while, and the frame loop ticks it
      const ctx = {
        links,
        messages: holoData.messages || {},
        linkChance: holoData.linkChance ?? 0.35,
        pos: () => ({ x: x + SIZE_W / 2, y }),
        // fly to a point (x is the middle of the UFO); `target` may be a function when the point moves
        // A fixed point stays where it is on the PAGE (so scrolling does not drag the UFO away from it);
        // a function is asked again every frame (a point on the screen that moves, like a cube)
        go(target, speed = SPEED) {
          const pageY = typeof target === "function" ? 0 : target.y + scrollY;
          return {
            tick(dt) {
              const t = typeof target === "function" ? target() : { x: target.x, y: pageY - scrollY };
              const dx = t.x - (x + SIZE_W / 2);
              const dy = t.y - y;
              const dist = Math.hypot(dx, dy);
              const step = Math.min(dist, speed * dt);
              if (dist > 0.5) { x += (dx / dist) * step; y += (dy / dist) * step; }
              vx = dist > 0.5 ? (dx / dist) * speed : 0;
              return dist < 8;
            }
          };
        },
        wait(seconds) { let t = 0; return { tick(dt) { t += dt; vx = 0; return t >= seconds; } }; },
        until(test) { return { tick(dt) { vx = 0; return test(dt); } }; },
        hologram(content) {
          const holo = createHologram(layer, content);
          holos.push(holo);
          cleanups.push(() => { holo.close(); holos.splice(holos.indexOf(holo), 1); });
          sfx("ufoBeep");
          return holo;
        },
        pickCube: () => cubeTarget(),
        footerVisible: footerOnScreen,
        // The projector ray: a teal beam from the UFO down to the place where the hologram cube appears
        rayOn() {
          ray = document.createElement("div");
          ray.className = "ufo-ray";
          layer.append(ray);
          cleanups.push(() => ctx.rayOff());
          sfx("ufoHum");
        },
        rayOff() {
          const old = ray;
          ray = null;
          if (!old) return;
          old.classList.add("is-closing");
          setTimeout(() => old.remove(), 300);
        },
        notice: holoData.cubeNotice || "Hologram cube below!",
        hasHologramCube: () => (stage?.holos?.length ?? 0) > 0,
        // the teal UFO makes a hologram cube appear under it: `x` is a screen x, the cube is made at that place in the scene
        projectCube(x) { const { sr, k } = sceneInfo(); sfx("ufoBeep"); dispatchEvent(new CustomEvent("hologram-cube", { detail: { x: (x - sr.left) / k } })); },
        cubeCount: () => stage?.cubes?.length ?? 0,
        view(handle) { const r = handle.cube.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, top: r.top }; },
        randomSceneX() { const { sr, k } = sceneInfo(); return clamp(sr.left + rand(60, stage.offsetWidth - 60) * k, 40, innerWidth - 40); },
        // the UFO's top, when the cube it carries has its feet this high above the ground of the scene
        ufoYForCubeHeight(h) { const { sr, k } = sceneInfo(); return sr.bottom - (GROUND + h + CUBE) * k - BEAM_GAP - SIZE_H + 2; },
        attach(handle) {
          if (handle.busy()) return false;
          const v = ctx.view(handle);
          carry = { handle, sx: v.x, sy: v.top, t: 0 };
          tractor = document.createElement("div");
          tractor.className = "ufo-tractor";
          layer.append(tractor);
          cleanups.push(releaseCarry);
          sfx("ufoHum");
          handle.speak("lifted");
          return true;
        },
        detach(group) { const handle = carry?.handle; releaseCarry(); if (handle) { sfx("pop"); handle.speak(group); } },
        takeAway() {
          const handle = carry?.handle;
          if (!handle?.takeAway()) return releaseCarry();
          carry = null;
          tractor?.remove();
          tractor = null;
          sfx("pop");
        }
      };
      if (kind === "teal") gen = tealScript(ctx, { footer, job });

      // The cube hangs under the UFO: it rises into the beam, then follows the UFO wherever it goes
      function updateCarry(dt) {
        carry.t += dt;
        const e = Math.min(1, carry.t / 0.7);
        const ease = e * e * (3 - 2 * e);
        const ex = x + SIZE_W / 2;
        const ey = y + SIZE_H - 2;
        const cx = carry.sx + (ex - carry.sx) * ease;
        const top = carry.sy + (ey + BEAM_GAP - carry.sy) * ease;
        const { sr, k } = sceneInfo();
        const held = carry.handle.beam((cx - sr.left) / k, (sr.bottom - top) / k - GROUND - CUBE);
        if (!held) return releaseCarry(); // somebody grabbed it with the mouse
        tractor.style.cssText = `left:${ex - 17}px;top:${ey}px;height:${Math.max(0, top - ey)}px`;
      }

      function breakUfo() {
        if (done) return;
        state = "broken";
        sfx("boom");
        explode(x + SIZE_W / 2, y + SIZE_H / 2, kind);
        // A broken teal UFO drops the shield bubble machine (shield-dome.js), when the footer is on screen to see it
        if (kind === "teal" && footerOnScreen()) dispatchEvent(new CustomEvent("shield-drop", { detail: { x: x + SIZE_W / 2, y: y + SIZE_H / 2 } }));
        if (kind === "blue") dispatchEvent(new CustomEvent("weapon-drop", { detail: { x: x + SIZE_W / 2, y: y + SIZE_H / 2 } })); // a broken blue UFO drops a weapon (weapons.js)
        if (kind === "red") {
          dispatchEvent(new CustomEvent("ufo-broken")); // the cubes have something to say about it
          // A broken red UFO leaves a red arcade machine (arcade.js): clicking it opens the hidden game. If the arcade
          // is switched off (no one handles the event), the game opens straight away, as it used to.
          const handled = !dispatchEvent(new CustomEvent("arcade-drop", { cancelable: true, detail: { x: x + SIZE_W / 2, y: y + SIZE_H / 2 } }));
          if (!handled) setTimeout(() => { if (!document.querySelector(".game-overlay")) openMiniGame(gameText); }, 900);
        }
        finish();
      }

      // Grab it, carry it, let go (a gentle release: its engines catch it; a hard throw: it breaks on the edge)
      ufo.addEventListener("pointerdown", (e) => {
        if (state === "broken" || (e.pointerType === "mouse" && e.button !== 0)) return;
        e.preventDefault();
        interrupt();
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
        if (worldIdle()) { last = now; requestAnimationFrame(frame); return; } // the project details or the game are open: stand still
        const dt = Math.min((now - last) / 1000, 0.05);
        last = now;
        if (state !== "held") age += dt;
        if (age > 40) return finish(); // safety net

        // The UFO stays where it is on the PAGE: scrolling carries it along (and it is gone once it is off screen)
        const scrolled = scrollY - lastScroll;
        lastScroll = scrollY;
        if (state !== "held") y -= scrolled;
        if (state !== "held" && state !== "tumble" && (y > innerHeight + 40 || y < -SIZE_H - 160)) return finish();

        const cubeNow = state === "cross" || state === "leave" || state === "held" || state === "tumble" || state === "script" ? null : cubeTarget(chosen);
        if (cubeNow) chosen = cubeNow.handle;
        // A thrown wooden box hits it: it is knocked out of the air (hard enough, and it breaks)
        if ((state === "chase" || state === "aim" || state === "cross" || state === "leave" || state === "script") && stage?.crateState) {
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
              interrupt();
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
          // The platforms and the ground of the footer scene are solid too: a UFO thrown at them bounces, or breaks when it is fast
          let knocked = false;
          for (const solid of solidRects()) {
            if (x + SIZE_W <= solid.left || x >= solid.right || y + SIZE_H <= solid.top || y >= solid.bottom) continue;
            // push it out on the side it went in from (the smallest overlap)
            const sides = [[x + SIZE_W - solid.left, "left"], [solid.right - x, "right"], [y + SIZE_H - solid.top, "top"], [solid.bottom - y, "bottom"]].sort((a, b) => a[0] - b[0]);
            const [depth, side] = sides[0];
            if (side === "top") { y -= depth; impact = Math.max(impact, vy); vy = -Math.abs(vy) * 0.45; }
            else if (side === "bottom") { y += depth; impact = Math.max(impact, -vy); vy = Math.abs(vy) * 0.45; }
            else if (side === "left") { x -= depth; impact = Math.max(impact, vx); vx = -Math.abs(vx) * 0.45; }
            else { x += depth; impact = Math.max(impact, -vx); vx = Math.abs(vx) * 0.45; }
            spin *= 0.6;
            knocked = true;
          }
          if (knocked && impact > 250 && impact <= BREAK_SPEED) sfx("thunk");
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
                if (stage.isShielded?.(cubeNow.handle)) stage.shieldRipple?.(); // the shot hits the dome
                else if (!cubeNow.handle.absorb() && !(kind === "red" && cubeNow.handle.kill(direction))) cubeNow.handle.hit(direction, kind === "red" ? "red" : "blue");
                ufo.classList.remove("is-charging");
                state = "leave";
                leaveDir = -(Math.sign(cubeNow.x - from.x) || (fromLeft ? -1 : 1)); // flies off the way it does not point
                age = Math.min(age, 30);
              }
            }
          }
        }
        if (state === "script") {
          // The teal UFO's job: carry out one step after the other
          for (let i = 0; i < 6 && state === "script"; i += 1) {
            if (!cmd) {
              const next = gen.next();
              if (next.done) {
                runCleanups();
                state = "leave";
                leaveDir = x + SIZE_W / 2 < innerWidth / 2 ? -1 : 1;
                break;
              }
              cmd = next.value;
            }
            if (!cmd.tick(dt)) break;
            cmd = null;
          }
        }
        if (state === "leave") {
          vx = leaveDir * 560;
          x += vx * dt;
          y -= 260 * dt;
          if (x < -SIZE_W - 40 || x > innerWidth + 40 || y < -SIZE_H - 40) return finish();
        }

        if (carry) updateCarry(dt);
        if (ray) { // from the UFO down to where the cube appears (a little above the ground of the scene)
          const { sr, k } = sceneInfo();
          const ex = x + SIZE_W / 2;
          const ey = y + SIZE_H - 2;
          const endY = sr.bottom - (GROUND + 120 + CUBE / 2) * k;
          ray.style.cssText = `left:${(ex - 24).toFixed(1)}px;top:${ey.toFixed(1)}px;height:${Math.max(0, endY - ey).toFixed(1)}px`;
        }
        const holoY = y + SIZE_H + 4;
        for (const holo of holos) holo.place(x + SIZE_W / 2, holoY);
        const bob = state === "held" || state === "tumble" ? 0 : Math.sin(age * 5) * 2;
        const angle = tilt !== null ? tilt : clamp(vx * 0.018, -14, 14);
        ufo.style.transform = `translate3d(${x.toFixed(1)}px, ${(y + bob).toFixed(1)}px, 0) rotate(${angle.toFixed(1)}deg)`;
        requestAnimationFrame(frame);
      }
      ufo.style.transform = `translate3d(${x}px, ${y}px, 0)`;
      requestAnimationFrame((t) => { last = t; requestAnimationFrame(frame); });
    });
  }

  // Every few minutes (HOLO_CUBE_EVERY) a teal UFO makes the hologram cube. This ignores the other rules: it comes wherever
  // you are on the page, and waits only until no other UFO is flying and no popup or game is open.
  (async function hologramCubeSchedule() {
    for (;;) {
      await wait(HOLO_CUBE_EVERY * 1000);
      while (visiting || worldIdle() || document.querySelector("dialog[open], .game-overlay")) await wait(1000);
      visiting = true;
      try { await visit("teal", { footer: footerOnScreen(), job: "project" }); } finally { visiting = false; }
    }
  })();

  // The spawn menu in the footer (cube-spawner.js) can call a UFO: it comes as soon as no other UFO is flying
  let manualQueued = false; // only one called UFO waits at a time (pressing the button again and again does not pile them up)
  addEventListener("ufo-spawn", async (e) => {
    const kind = e.detail?.kind;
    if (!["red", "blue", "teal"].includes(kind) || manualQueued) return;
    manualQueued = true;
    while (visiting || document.querySelector(".game-overlay")) await wait(400);
    visiting = true;
    manualQueued = false;
    try { await visit(kind, { footer: footerOnScreen() }); } finally { visiting = false; }
  });

  // Draw red, blue or teal using the chances for this many cubes
  function drawKind(cubes) {
    const chances = FOOTER_CHANCES[clamp(cubes, 1, 5)] || FOOTER_CHANCES[5];
    const red = cubes >= 2 ? chances.red || 0 : 0; // never red when there is only one cube
    const total = red + (chances.blue || 0) + (chances.teal || 0);
    if (total <= 0) return "blue";
    let roll = Math.random() * total;
    if ((roll -= red) < 0) return "red";
    if ((roll -= chances.blue || 0) < 0) return "blue";
    return "teal";
  }

  (async function schedule() {
    for (;;) {
      await wait(rand(MIN_WAIT, MAX_WAIT));
      // Not while the tab is in the background, a project popup or the mini-game is open, or a visit is going on
      if (visiting || worldIdle() || document.querySelector("dialog[open], .game-overlay")) continue;
      // Away from the footer it is always the teal UFO; in the footer the colour is drawn by chance (FOOTER_CHANCES)
      const footer = footerOnScreen();
      const cubes = stage?.cubes?.length ?? 0;
      const kind = footer ? drawKind(cubes) : "teal";
      visiting = true;
      try { await visit(kind, { footer }); } finally { visiting = false; }
    }
  })();
}
