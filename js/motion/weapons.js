/* Weapons. When a BLUE UFO is broken it drops one at random:
   - RAY TURRET: drag it where you like and let go. Once it stands on something it arms itself, waits for a UFO, locks on,
     fires one ray that breaks the UFO, and falls apart. (Break a red UFO that way and the hidden game opens, as always.)
   - MACHINE TURRET: click it to fire one burst of bullets the way it faces (carry or throw it to turn it around). Every cube
     that is hit is stunned. Then it falls apart.
   The turrets are ONE USE. They fall, land on the ground and the platforms, and can be dragged and thrown (scrolling lets go).
   A turret nobody used fades away after a while (data/ufo.json → "weapons"). Style: css/components/weapons.css. */

import { GROUND } from "../components/footer-world.js";
import { sfx } from "./world-sound.js";
import { worldIdle } from "./world-pause.js";

const GRAVITY = 1500;      // px / s²
const BOUNCE = 0.32;
const MAX_THROW = 900;     // px / s
const CUBE = 32;           // px, the cubes in the scene
const BURST = 10;          // bullets in the machine turret's one burst
const BURST_GAP = 60;      // ms between bullets
const BULLET_SPEED = 760;  // px / s
const LOCK_SECONDS = 0.35; // the ray turret aims this long before it fires
const RANGE = 260;         // px on the screen: the ray turret only shoots a UFO this close (data/ufo.json → weapons.rangePx)
const BULLET_RANGE = 520;  // px in the scene: a bullet of the machine turret flies this far (weapons.bulletRange)
const GUN_PIVOT = 12;      // px from the top of the turret to the middle of its gun

const SIZES = { ray: { w: 30, h: 44 }, machine: { w: 40, h: 44 } };
const PARTS = { // the pieces each weapon is drawn from (see weapons.css); the gun parts sit inside .t-gun, which turns
  ray: ["t-base", "t-pole", ["t-gun", ["t-body", "t-dish", "t-core"]], "t-light"],
  machine: ["t-base", "t-pole", ["t-gun", ["t-body", "t-jacket", "t-barrel", "t-muzzle", "t-drum", "t-belt"]], "t-light"]
};

const clamp = (n, min, max) => Math.max(min, Math.min(max, n));
const rand = (a, b) => a + Math.random() * (b - a);
const pickOne = (list) => list[Math.floor(Math.random() * list.length)];

function build(parts, into) {
  for (const part of parts) {
    const piece = document.createElement("i");
    if (Array.isArray(part)) { piece.className = part[0]; build(part[1], piece); } else piece.className = part;
    into.append(piece);
  }
}

export function setupWeapons(settings = {}) {
  const world = document.querySelector(".pet-world");
  const stage = world?.querySelector(".pet-stage");
  if (!world || !stage) return;
  const cfg = { lifeSeconds: 180, max: 3, types: ["ray", "machine"], rangePx: RANGE, bulletRange: BULLET_RANGE, ...settings };

  const items = [];   // the turrets lying around or being carried
  const bullets = []; // the machine turret's bullets in the air
  let width = stage.clientWidth;
  let platforms = [];
  let running = false;
  let last = 0;

  const measure = () => {
    width = stage.clientWidth;
    platforms = [...world.querySelectorAll(".platform")].map((p) => ({ left: p.offsetLeft, right: p.offsetLeft + p.offsetWidth, top: Number(p.dataset.top) }));
  };
  measure();
  addEventListener("resize", measure, { passive: true });
  addEventListener("platforms-changed", measure); // the earth cube grows or shrinks

  const scale = () => { const r = stage.getBoundingClientRect(); return { r, k: r.width / stage.offsetWidth || 1 }; };
  const toScene = (e) => {
    const { r, k } = scale();
    return { px: (e.clientX - r.left) / k, ph: (r.bottom - e.clientY) / k - GROUND };
  };
  const sceneTop = (h, size) => stage.offsetHeight - GROUND - h - size; // from the top of the scene, for a thing whose feet are at height h

  function burst(x, h, colors) { // a few little pieces flying off
    for (let i = 0; i < 7; i += 1) {
      const size = 3 + Math.round(Math.random() * 3);
      const piece = document.createElement("span");
      piece.className = "crate-piece";
      piece.style.cssText = `left:${x - size / 2}px;top:${sceneTop(h, 0) - size / 2}px;width:${size}px;height:${size}px;background:${pickOne(colors)}`;
      stage.append(piece);
      const angle = rand(0, Math.PI * 2);
      const dist = rand(14, 38);
      const anim = piece.animate([{ transform: "translate(0, 0)", opacity: 1 }, { transform: `translate(${Math.cos(angle) * dist}px, ${Math.sin(angle) * dist}px)`, opacity: 0 }], { duration: rand(300, 520), easing: "ease-out" });
      anim.finished.then(() => piece.remove(), () => piece.remove());
      setTimeout(() => piece.remove(), 800);
    }
  }

  const cubesNow = () => stage.cubes || [];

  // ---- Removing a turret ----
  function removeItem(item) { // fades away unused
    if (!items.includes(item)) return;
    items.splice(items.indexOf(item), 1);
    item.node.classList.add("is-fading");
    setTimeout(() => item.node.remove(), 400);
  }
  function fallApart(item) { // used up: it breaks into pieces
    if (!items.includes(item)) return;
    items.splice(items.indexOf(item), 1);
    burst(item.x + item.w / 2, item.h + item.hgt / 2, ["#3b82f6", "#1d4ed8", "#93c5fd", "#e5e7eb"]);
    sfx("crack");
    item.node.remove();
  }

  // ---- The ray turret: aims at a UFO and fires one ray ----
  // Is there a UFO to shoot? (its middle on the screen, and not in somebody's hand)
  // `from` is the screen position of the turret's gun: only a UFO within its range counts
  function findUfo(from) {
    const node = document.querySelector(".ufo-layer .ufo:not(.is-held)");
    if (!node) return null;
    const r = node.getBoundingClientRect();
    const ufo = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    if (Math.hypot(ufo.x - from.x, ufo.y - from.y) > cfg.rangePx) return null;
    return ufo;
  }

  function aimAndFire(item, dt) {
    const gun = item.node.querySelector(".t-gun");
    const { k } = scale();
    const r = item.node.getBoundingClientRect();
    const pivot = { x: r.left + r.width / 2, y: r.top + GUN_PIVOT * k };
    const ufo = findUfo(pivot);
    if (!ufo || item.held || !item.grounded) { // nothing to shoot in range (or it is being carried): the gun rests
      item.lock = 0;
      item.node.classList.remove("is-charging");
      if (gun) gun.style.transform = "";
      return;
    }
    const dx = ufo.x - pivot.x;
    const dy = ufo.y - pivot.y;
    item.dir = dx >= 0 ? 1 : -1;
    item.node.style.transform = `translate3d(${item.x.toFixed(1)}px, ${(-item.h).toFixed(1)}px, 0) scaleX(${item.dir})`;
    if (gun) gun.style.transform = `rotate(${Math.atan2(dy, Math.abs(dx)).toFixed(3)}rad)`; // (flipped with the turret, so always measured to the right)
    if (item.lock === 0) sfx("ufoBeep");
    item.lock += dt;
    item.node.classList.add("is-charging");
    if (item.lock < LOCK_SECONDS) return;

    // Fire: a ray from the gun to the UFO, and the UFO breaks
    item.armed = false;
    sfx("ray");
    const len = Math.hypot(dx, dy);
    const startX = pivot.x + (dx / len) * 16;
    const startY = pivot.y + (dy / len) * 16;
    const layer = document.querySelector(".ufo-layer") || document.body;
    const beam = document.createElement("span");
    beam.className = "weapon-beam is-fixed";
    beam.style.cssText = `left:${startX}px;top:${startY - 2}px;width:${Math.max(0, len - 16)}px;transform:rotate(${Math.atan2(dy, dx)}rad)`;
    layer.append(beam);
    setTimeout(() => beam.remove(), 400);
    dispatchEvent(new CustomEvent("ufo-shot")); // ufo.js: the UFO that is flying breaks
    setTimeout(() => fallApart(item), 350);
  }

  // ---- The machine turret: one burst when it is clicked ----
  function fireMachine(item) {
    if (!item.armed) return;
    item.armed = false;
    item.node.classList.add("is-firing");
    for (let i = 0; i < BURST; i += 1) {
      setTimeout(() => {
        if (!items.includes(item)) return;
        sfx("gunshot");
        const node = document.createElement("span");
        node.className = "weapon-bullet";
        stage.append(node);
        bullets.push({ node, dir: item.dir, travelled: 0, x: item.x + item.w / 2 + item.dir * 36, h: item.h + item.hgt - GUN_PIVOT + rand(-2, 2) });
        item.vx -= item.dir * 10;
        wake();
      }, i * BURST_GAP);
    }
    setTimeout(() => fallApart(item), BURST * BURST_GAP + 500); // used up
  }

  function removeBullet(b) {
    b.node.remove();
    bullets.splice(bullets.indexOf(b), 1);
  }

  // ---- The turrets themselves ----
  function spawn(x, h) {
    const type = pickOne(cfg.types);
    const size = SIZES[type];
    const node = document.createElement("span");
    node.className = `weapon weapon-${type}`;
    node.setAttribute("aria-hidden", "true");
    build(PARTS[type], node);
    stage.append(node);
    if (items.length >= cfg.max) removeItem(items[0]); // the oldest one goes
    const item = {
      type, node, w: size.w, hgt: size.h,
      x: clamp(x - size.w / 2, 0, width - size.w), h: Math.max(0, h),
      vx: rand(-50, 50), vy: 160, dir: Math.random() < 0.5 ? 1 : -1,
      held: false, grab: null, age: 0, grounded: false, armed: true, lock: 0
    };
    items.push(item);
    node.style.transform = `translate3d(${item.x}px, ${-item.h}px, 0) scaleX(${item.dir})`;
    wire(item);
    burst(item.x + size.w / 2, item.h + size.h / 2, ["#60a5fa", "#dbeafe", "#fde047"]);
    sfx("pop");
    wake();
  }

  // Dragging and clicking (the same way as the ball and the box)
  function wire(item) {
    const { node } = item;
    node.addEventListener("pointerdown", (e) => {
      if (e.pointerType === "mouse" && e.button !== 0) return;
      const s = toScene(e);
      item.grab = { id: e.pointerId, offX: s.px - item.x, offH: s.ph - item.h, sx: e.clientX, sy: e.clientY, moved: false, samples: [] };
      try { node.setPointerCapture(e.pointerId); } catch { /* not a real pointer */ }
    });
    node.addEventListener("pointermove", (e) => {
      const g = item.grab;
      if (!g || e.pointerId !== g.id) return;
      if (!g.moved) {
        if (Math.hypot(e.clientX - g.sx, e.clientY - g.sy) < 5) return; // still a click
        g.moved = true;
        item.held = true;
        item.vx = item.vy = 0;
        node.classList.add("is-held");
        sfx("pickup");
        wake();
      }
      const s = toScene(e);
      const nextX = clamp(s.px - g.offX, 0, width - item.w);
      if (Math.abs(nextX - item.x) > 1) item.dir = nextX > item.x ? 1 : -1; // it faces the way it is carried
      item.x = nextX;
      item.h = Math.max(0, s.ph - g.offH); // no upper limit
      const t = performance.now();
      g.samples.push({ t, x: item.x, h: item.h });
      while (g.samples.length > 2 && t - g.samples[0].t > 120) g.samples.shift();
    });
    const drop = (throwIt) => {
      const g = item.grab;
      item.grab = null;
      if (!g) return;
      if (!g.moved) { if (throwIt && item.type === "machine") fireMachine(item); return; } // a plain click fires the machine turret
      item.held = false;
      node.classList.remove("is-held");
      const a = g.samples[0];
      const b = g.samples[g.samples.length - 1];
      const seconds = a && b ? (b.t - a.t) / 1000 : 0;
      if (throwIt && seconds > 0.01 && performance.now() - b.t < 100) {
        item.vx = clamp(((b.x - a.x) / seconds) * 0.8, -MAX_THROW, MAX_THROW);
        item.vy = clamp(((b.h - a.h) / seconds) * 0.8, -MAX_THROW, MAX_THROW);
        if (Math.abs(item.vx) > 80) item.dir = Math.sign(item.vx);
      } else { item.vx = item.vy = 0; }
      wake();
    };
    const letGo = (e) => {
      if (!item.grab || e.pointerId !== item.grab.id) return;
      try { node.releasePointerCapture(e.pointerId); } catch { /* already released */ }
      drop(true);
    };
    node.addEventListener("pointerup", letGo);
    node.addEventListener("pointercancel", letGo);
    addEventListener("scroll", () => {
      if (!item.grab) return;
      try { node.releasePointerCapture(item.grab.id); } catch { /* already released */ }
      drop(false);
    }, { passive: true });
  }

  // ---- The loop (only runs while there is something to move) ----
  function step(dt) {
    for (const item of [...items]) {
      item.age += dt;
      if (item.age > cfg.lifeSeconds && !item.held && item.armed) { removeItem(item); continue; }
      if (!item.held) {
        const before = item.h;
        item.vy -= GRAVITY * dt;
        item.h += item.vy * dt;
        item.x += item.vx * dt;
        if (item.x < 0) { item.x = 0; item.vx = Math.abs(item.vx) * 0.6; }
        if (item.x > width - item.w) { item.x = width - item.w; item.vx = -Math.abs(item.vx) * 0.6; }
        // It lands on the ground or on top of a platform (it passes up through them)
        let floor = null;
        if (item.vy <= 0) {
          const centre = item.x + item.w / 2;
          for (const p of platforms) {
            if (centre > p.left && centre < p.right && before >= p.top - 1 && item.h <= p.top && (floor === null || p.top > floor)) floor = p.top;
          }
          if (floor === null && item.h <= 0) floor = 0;
        }
        item.grounded = false;
        if (floor !== null) {
          item.h = floor;
          if (item.vy < -240) { item.vy = -item.vy * BOUNCE; sfx("knock", 0.5); } else { item.vy = 0; item.grounded = true; }
          item.vx *= Math.max(0, 1 - 6 * dt); // friction
          if (Math.abs(item.vx) < 8) item.vx = 0;
        }
      }
      item.node.style.transform = `translate3d(${item.x.toFixed(1)}px, ${(-item.h).toFixed(1)}px, 0) scaleX(${item.dir})`;
      if (item.type === "ray" && item.armed) aimAndFire(item, dt);
    }
    world.classList.toggle("is-high-weapon", items.some((item) => item.h > stage.offsetHeight - GROUND - 60)); // up in the sky it may leave the box of the scene

    for (const b of [...bullets]) {
      b.x += b.dir * BULLET_SPEED * dt;
      b.travelled += BULLET_SPEED * dt;
      if (b.x < -10 || b.x > width + 10 || b.travelled > cfg.bulletRange) { removeBullet(b); continue; } // (short range)
      let hit = null;
      for (const handle of cubesNow()) {
        const s = handle.state();
        if (b.x > s.x && b.x < s.x + CUBE && b.h > s.height && b.h < s.height + CUBE) { hit = handle; break; }
      }
      if (hit) {
        hit.hit(b.dir, "blue");
        burst(b.x, b.h, ["#fde047", "#f59e0b", "#ffffff"]);
        removeBullet(b);
        continue;
      }
      b.node.style.cssText = `left:${(b.dir > 0 ? b.x - 7 : b.x).toFixed(1)}px;top:${sceneTop(b.h, 3).toFixed(1)}px`;
    }
  }

  function frame(now) {
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    step(dt);
    running = (items.length > 0 || bullets.length > 0) && !worldIdle();
    if (running) requestAnimationFrame(frame);
  }
  function wake() {
    if (running || worldIdle()) return;
    running = true;
    last = performance.now();
    requestAnimationFrame(frame);
  }
  document.addEventListener("visibilitychange", wake);

  // A blue UFO was broken: it drops a turret where it was (ufo.js sends the screen position)
  addEventListener("weapon-drop", (e) => {
    const { r, k } = scale();
    const px = ((e.detail?.x ?? r.left + r.width / 2) - r.left) / k;
    const h = (r.bottom - (e.detail?.y ?? r.top)) / k - GROUND;
    spawn(px, h);
  });
}
