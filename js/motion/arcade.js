/* The RED ARCADE MACHINE. Breaking a RED UFO makes one appear where the UFO was (ufo.js sends "arcade-drop").
   - Clicking it opens the hidden mini-game (Flappy Cube).
   - You can drag it around and throw it, like the other toys. It falls, lands on the ground and the platforms.
   - Dropping it from a high place destroys it (it lands faster than data/ufo.json → arcade.breakSpeed).
   - Only ONE machine at a time: while one is there, a broken red UFO makes no new one.
   Style: css/components/arcade.css. */

import { GROUND } from "../components/footer-world.js";
import { sfx } from "./world-sound.js";
import { openMiniGame } from "./open-game.js";
import { worldIdle } from "./world-pause.js";

const GRAVITY = 1500;      // px / s²
const BOUNCE = 0.28;
const MAX_THROW = 900;     // px / s
const W = 30;
const H = 46;
const CLICK_SLOP = 5;      // px of mouse movement that still counts as a click

const clamp = (n, min, max) => Math.max(min, Math.min(max, n));
const rand = (a, b) => a + Math.random() * (b - a);
const pickOne = (list) => list[Math.floor(Math.random() * list.length)];

const PARTS = ["a-base", "a-body", "a-marquee", "a-screen", "a-panel", "a-stick", "a-button", "a-button", "a-slot"];

export function setupArcade(gameText = {}, settings = {}) {
  const world = document.querySelector(".pet-world");
  const stage = world?.querySelector(".pet-stage");
  if (!world || !stage) return;
  const cfg = { breakSpeed: 760, ...settings };

  let machine = null; // { node, x, h, vx, vy, held, grab, fresh }
  let platforms = [];
  let width = stage.clientWidth;
  let running = false;
  let last = 0;

  const measure = () => {
    width = stage.clientWidth;
    platforms = [...world.querySelectorAll(".platform")].map((p) => ({ left: p.offsetLeft, right: p.offsetLeft + p.offsetWidth, top: Number(p.dataset.top) }));
  };
  measure();
  addEventListener("resize", measure, { passive: true });
  addEventListener("platforms-changed", measure); // the earth cube grows or shrinks

  const toScene = (e) => {
    const r = stage.getBoundingClientRect();
    const k = r.width / stage.offsetWidth || 1;
    return { px: (e.clientX - r.left) / k, ph: (r.bottom - e.clientY) / k - GROUND };
  };
  const sceneTop = (h, size) => stage.offsetHeight - GROUND - h - size;

  function pieces(x, h, colors) { // little bits flying off
    for (let i = 0; i < 16; i += 1) {
      const size = 3 + Math.round(Math.random() * 4);
      const bit = document.createElement("span");
      bit.className = "crate-piece";
      bit.style.cssText = `left:${x - size / 2}px;top:${sceneTop(h, 0) - size / 2}px;width:${size}px;height:${size}px;background:${pickOne(colors)}`;
      stage.append(bit);
      const angle = rand(0, Math.PI * 2);
      const dist = rand(20, 70);
      const anim = bit.animate([
        { transform: "translate(0, 0)", opacity: 1 },
        { transform: `translate(${Math.cos(angle) * dist}px, ${Math.sin(angle) * dist - 18}px) rotate(${rand(-200, 200)}deg)`, opacity: 1, offset: 0.5 },
        { transform: `translate(${Math.cos(angle) * dist * 1.2}px, ${Math.sin(angle) * dist + 30}px) rotate(${rand(-400, 400)}deg)`, opacity: 0 }
      ], { duration: rand(500, 900), easing: "ease-out" });
      anim.finished.then(() => bit.remove(), () => bit.remove());
      setTimeout(() => bit.remove(), 1200);
    }
  }

  function destroy() { // dropped from too high: it breaks
    if (!machine) return;
    const { node, x, h } = machine;
    machine = null;
    pieces(x + W / 2, h + H / 2, ["#ef4444", "#b91c1c", "#1f2937", "#67e8f9", "#fde047", "#e5e7eb"]);
    sfx("boom");
    node.remove();
    world.classList.remove("is-high-arcade");
  }

  function spawn(px, h) {
    const node = document.createElement("span");
    node.className = "arcade";
    node.setAttribute("role", "button");
    node.setAttribute("aria-label", gameText.title || "Arcade machine");
    for (const part of PARTS) {
      const piece = document.createElement("i");
      piece.className = part;
      node.append(piece);
    }
    stage.append(node);
    machine = { node, x: clamp(px - W / 2, 0, width - W), h: Math.max(0, h), vx: rand(-40, 40), vy: 120, held: false, grab: null, fresh: true };
    node.style.transform = `translate3d(${machine.x}px, ${-machine.h}px, 0)`;
    wire(machine);
    pieces(machine.x + W / 2, machine.h + H / 2, ["#ef4444", "#fecaca", "#fde047"]);
    sfx("pop");
    wake();
  }

  // Clicking opens the game; dragging moves the machine (like the weapons, the ball and the box). Scrolling lets go.
  function wire(m) {
    const { node } = m;
    node.addEventListener("pointerdown", (e) => {
      if (e.pointerType === "mouse" && e.button !== 0) return;
      const p = toScene(e);
      m.grab = { id: e.pointerId, offX: p.px - m.x, offH: p.ph - m.h, sx: e.clientX, sy: e.clientY, moved: false, samples: [] };
      try { node.setPointerCapture(e.pointerId); } catch { /* not a real pointer */ }
    });
    node.addEventListener("pointermove", (e) => {
      const g = m.grab;
      if (!g || e.pointerId !== g.id) return;
      if (!g.moved) {
        if (Math.hypot(e.clientX - g.sx, e.clientY - g.sy) < CLICK_SLOP) return;
        g.moved = true;
        m.held = true;
        m.vx = m.vy = 0;
        m.fresh = false; // from now on a hard fall breaks it
        node.classList.add("is-held");
        sfx("pickup");
        wake();
      }
      const p = toScene(e);
      m.x = clamp(p.px - g.offX, 0, width - W);
      m.h = Math.max(0, p.ph - g.offH); // no upper limit: carry it as high as you like
      const t = performance.now();
      g.samples.push({ t, x: m.x, h: m.h });
      while (g.samples.length > 2 && t - g.samples[0].t > 120) g.samples.shift();
    });
    const drop = (throwIt) => {
      const g = m.grab;
      m.grab = null;
      if (!g) return;
      if (!g.moved) { if (throwIt) { sfx("pickup"); openMiniGame(gameText); } return; } // a click: the game opens
      m.held = false;
      node.classList.remove("is-held");
      const a = g.samples[0];
      const b = g.samples[g.samples.length - 1];
      const seconds = a && b ? (b.t - a.t) / 1000 : 0;
      if (throwIt && seconds > 0.01 && performance.now() - b.t < 100) {
        m.vx = clamp(((b.x - a.x) / seconds) * 0.8, -MAX_THROW, MAX_THROW);
        m.vy = clamp(((b.h - a.h) / seconds) * 0.8, -MAX_THROW, MAX_THROW);
      } else { m.vx = m.vy = 0; }
      wake();
    };
    const letGo = (e) => {
      if (!m.grab || e.pointerId !== m.grab.id) return;
      try { node.releasePointerCapture(e.pointerId); } catch { /* already released */ }
      drop(true);
    };
    node.addEventListener("pointerup", letGo);
    node.addEventListener("pointercancel", letGo);
    addEventListener("scroll", () => {
      if (!m.grab) return;
      try { node.releasePointerCapture(m.grab.id); } catch { /* already released */ }
      drop(false);
    }, { passive: true });
  }

  function step(dt) {
    if (!machine) return;
    const m = machine;
    if (!m.held) {
      const before = m.h;
      m.vy -= GRAVITY * dt;
      m.h += m.vy * dt;
      m.x += m.vx * dt;
      if (m.x < 0) { m.x = 0; m.vx = Math.abs(m.vx) * 0.6; }
      if (m.x > width - W) { m.x = width - W; m.vx = -Math.abs(m.vx) * 0.6; }
      // It lands on the ground or on top of a platform (it passes up through them)
      let floor = null;
      if (m.vy <= 0) {
        const centre = m.x + W / 2;
        for (const p of platforms) {
          if (centre > p.left && centre < p.right && before >= p.top - 1 && m.h <= p.top && (floor === null || p.top > floor)) floor = p.top;
        }
        if (floor === null && m.h <= 0) floor = 0;
      }
      if (floor !== null) {
        const speed = -m.vy;
        if (!m.fresh && speed > cfg.breakSpeed) return destroy(); // dropped from a high place
        m.h = floor;
        m.fresh = false; // it has landed once: the way down from the UFO never breaks it
        if (speed > 240) { m.vy = speed * BOUNCE; sfx("thunk"); } else m.vy = 0;
        m.vx *= Math.max(0, 1 - 6 * dt); // friction
        if (Math.abs(m.vx) < 8) m.vx = 0;
      }
    }
    m.node.style.transform = `translate3d(${m.x.toFixed(1)}px, ${(-m.h).toFixed(1)}px, 0)`;
    world.classList.toggle("is-high-arcade", m.h > stage.offsetHeight - GROUND - 70); // up in the sky it may leave the box of the scene
  }

  function frame(now) {
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    step(dt);
    running = !!machine && !worldIdle();
    if (running) requestAnimationFrame(frame);
  }
  function wake() {
    if (running || worldIdle()) return;
    running = true;
    last = performance.now();
    requestAnimationFrame(frame);
  }
  document.addEventListener("visibilitychange", wake);

  // A red UFO was broken (ufo.js). The machine takes over opening the game: tell the UFO we handled it, even when one is
  // already standing there (then nothing new appears).
  addEventListener("arcade-drop", (e) => {
    e.preventDefault();
    if (machine) return;
    const r = stage.getBoundingClientRect();
    const k = r.width / stage.offsetWidth || 1;
    spawn(((e.detail?.x ?? r.left + r.width / 2) - r.left) / k, clamp((r.bottom - (e.detail?.y ?? r.top)) / k - GROUND, 0, stage.offsetHeight));
  });
}
