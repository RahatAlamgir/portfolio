/* The SHIELD BUBBLE MACHINE. A teal UFO drops it when it is broken (see breakUfo in ufo.js), if the footer is on screen.
   It falls, lands on the ground or a platform, and switches on: a bubble of energy around it. A cube inside the bubble
   cannot be attacked by a UFO (the UFOs do not even pick it as a target; a shot that is already on its way hits the bubble
   and nothing else). You can pick the machine up, carry it and throw it, and the bubble goes with it, but it only works
   while the machine stands still: while it is carried, thrown or falling the bubble is switched off (grey and dashed).
   After 30 seconds the machine switches off and pops. One at a time.
   Settings: data/ufo.json → "shield". Style: css/components/shield-dome.css. */

import { GROUND } from "../components/footer-world.js";
import { sfx } from "./world-sound.js";
import { worldIdle } from "./world-pause.js";

const GRAVITY = 1500;
const BOUNCE = 0.3;
const MAX_THROW = 900; // px / s
const MACHINE_W = 26;
const MACHINE_H = 24;
const CUBE = 32;
const ENDING_SECONDS = 5; // the dome blinks this long before it goes

export function setupShieldDome(settings = {}) {
  const world = document.querySelector(".pet-world");
  const stage = world?.querySelector(".pet-stage");
  if (!world || !stage) return;
  const cfg = { lifeSeconds: 30, radius: 130, ...settings };

  let machine = null; // { node, dome, x, h, vx, vy, on, left, held, grab }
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

  const sceneTop = (h, size) => stage.offsetHeight - GROUND - h - size;
  const clamp = (n, min, max) => Math.max(min, Math.min(max, n));
  const toScene = (e) => {
    const r = stage.getBoundingClientRect();
    const k = r.width / stage.offsetWidth || 1;
    return { px: (e.clientX - r.left) / k, ph: (r.bottom - e.clientY) / k - GROUND };
  };

  function spawn(px, h) {
    if (machine) return;
    const node = document.createElement("span");
    node.className = "shield-machine";
    node.setAttribute("aria-hidden", "true");
    for (const part of ["m-base", "m-pole", "m-orb", "m-ring"]) {
      const piece = document.createElement("i");
      piece.className = part;
      node.append(piece);
    }
    stage.append(node);
    machine = { node, dome: null, x: clamp(px - MACHINE_W / 2, 0, width - MACHINE_W), h: Math.max(0, h), vx: 0, vy: 0, on: false, left: cfg.lifeSeconds, held: false, grab: null };
    wire(machine);
    node.style.transform = `translate3d(${machine.x}px, ${-machine.h}px, 0)`;
    sfx("pop");
    wake();
  }

  function switchOn() {
    machine.on = true;
    machine.active = true;
    const dome = document.createElement("span");
    dome.className = "shield-dome";
    const r = cfg.radius;
    const centre = machine.h + MACHINE_H / 2;
    dome.style.cssText = `left:${(machine.x + MACHINE_W / 2 - r).toFixed(1)}px;top:${sceneTop(centre, r).toFixed(1)}px;width:${r * 2}px;height:${r * 2}px`;
    stage.append(dome);
    machine.dome = dome;
    machine.node.classList.add("is-on");
    sfx("shield");
  }

  function switchOff() {
    sfx("shieldPop");
    machine.dome?.classList.add("is-popping");
    const { node, dome } = machine;
    machine = null;
    world.classList.remove("is-high-shield");
    node.remove();
    setTimeout(() => dome?.remove(), 350);
  }

  // Dragging and throwing (like the weapons, the ball and the box). Scrolling lets go.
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
        if (Math.hypot(e.clientX - g.sx, e.clientY - g.sy) < 5) return;
        g.moved = true;
        m.held = true;
        m.vx = m.vy = 0;
        node.classList.add("is-held");
        sfx("pickup");
        wake();
      }
      const p = toScene(e);
      m.x = clamp(p.px - g.offX, 0, width - MACHINE_W);
      m.h = Math.max(0, p.ph - g.offH); // no upper limit
      const t = performance.now();
      g.samples.push({ t, x: m.x, h: m.h });
      while (g.samples.length > 2 && t - g.samples[0].t > 120) g.samples.shift();
    });
    const drop = (throwIt) => {
      const g = m.grab;
      m.grab = null;
      if (!g?.moved) return;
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

  const onSurface = (m) => platforms.some((p) => m.x + MACHINE_W / 2 > p.left && m.x + MACHINE_W / 2 < p.right && Math.abs(m.h - p.top) < 0.5);

  function step(dt) {
    if (!machine) return;
    if (!machine.held) {
      // Falling, or sliding to a stop: it lands on the ground and on top of the platforms (it passes up through them)
      const before = machine.h;
      machine.vy -= GRAVITY * dt;
      machine.h += machine.vy * dt;
      machine.x += machine.vx * dt;
      if (machine.x < 0) { machine.x = 0; machine.vx = Math.abs(machine.vx) * 0.6; }
      if (machine.x > width - MACHINE_W) { machine.x = width - MACHINE_W; machine.vx = -Math.abs(machine.vx) * 0.6; }
      let floor = null;
      if (machine.vy <= 0) {
        const centre = machine.x + MACHINE_W / 2;
        for (const p of platforms) {
          if (centre > p.left && centre < p.right && before >= p.top - 1 && machine.h <= p.top && (floor === null || p.top > floor)) floor = p.top;
        }
        if (floor === null && machine.h <= 0) floor = 0;
      }
      if (floor !== null) {
        machine.h = floor;
        if (machine.vy < -240) { machine.vy = -machine.vy * BOUNCE; sfx("knock", 0.5); } else machine.vy = 0;
        machine.vx *= Math.max(0, 1 - 6 * dt); // friction
        if (Math.abs(machine.vx) < 8) machine.vx = 0;
        if (!machine.on) switchOn(); // the first time it lands it switches on
      }
    }
    machine.node.style.transform = `translate3d(${machine.x.toFixed(1)}px, ${(-machine.h).toFixed(1)}px, 0)`;
    // Is it standing still (on the ground or a platform, not held)? Only then does the bubble work.
    const still = !machine.held && machine.vx === 0 && machine.vy === 0 && (machine.h <= 0 || onSurface(machine));
    if (machine.dome) { // the bubble is a ball around the middle of the machine and goes wherever it goes; the part under the ground is cut off
      const r = cfg.radius;
      const centre = machine.h + MACHINE_H / 2;
      const below = Math.max(0, r - centre);
      machine.dome.style.left = `${(machine.x + MACHINE_W / 2 - r).toFixed(1)}px`;
      machine.dome.style.top = `${sceneTop(centre, r).toFixed(1)}px`;
      machine.dome.style.clipPath = below > 0 ? `inset(-30px -30px ${below.toFixed(1)}px -30px)` : ""; // (the sides stay open so the glow is not cut)
      if (still !== machine.active) {
        machine.active = still;
        machine.dome.classList.toggle("is-off", !still);
        machine.node.classList.toggle("is-idle", !still);
        if (still) sfx("shield"); // it is working again
      }
    }
    world.classList.toggle("is-high-shield", machine.h > stage.offsetHeight - GROUND - 60); // up in the sky it may leave the box of the scene
    if (!machine.on) return;
    machine.left -= dt;
    machine.dome.classList.toggle("is-ending", machine.left < ENDING_SECONDS);
    if (machine.left <= 0) switchOff();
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

  // For the UFO: is this cube inside the bubble? (a circle around the middle of the machine)
  stage.isShielded = (handle) => {
    if (!machine?.on || !machine.active) return false; // (not while it is carried, thrown or falling)
    const s = handle.state();
    const dx = s.x + CUBE / 2 - (machine.x + MACHINE_W / 2);
    const dy = s.height + CUBE / 2 - (machine.h + MACHINE_H / 2);
    return Math.hypot(dx, dy) <= cfg.radius;
  };
  // A UFO shot hit the dome: it flashes
  stage.shieldRipple = () => {
    if (!machine?.dome) return;
    machine.dome.classList.add("is-hit");
    sfx("shieldPop");
    setTimeout(() => machine?.dome?.classList.remove("is-hit"), 350);
  };
  stage.hasShield = () => !!machine;

  // A broken teal UFO drops the machine: `x` (centre) and `h` (height) in screen pixels
  addEventListener("shield-drop", (e) => {
    const r = stage.getBoundingClientRect();
    const k = r.width / stage.offsetWidth || 1;
    spawn(((e.detail?.x ?? r.left + r.width / 2) - r.left) / k, (r.bottom - (e.detail?.y ?? r.top)) / k - GROUND);
  });
}
