/* What the TEAL UFO does. It is the friendly one:
   - anywhere on the page (except the footer) it hovers and projects a hologram: a message that fits the section you are
     reading ("Welcome!" on the hero) or, now and then, a button (CV, contact, the secret game, LinkedIn, YouTube...)
   - in the footer it only comes now and then (see ufo.js). There it either shows a message, or does something to a cube:
     carries it to another spot, lifts it high and drops it, or takes it away (the same cube comes back later).

   Each job is a generator: it `yield`s one step at a time (fly here, wait, ...) and ufo.js carries the steps out frame
   by frame. `c` is what ufo.js gives it (fly, wait, hologram, tractor beam...). The texts live in data/site.json → "hologram". */

import { openMiniGame } from "./open-game.js";

const pickOne = (list) => list[Math.floor(Math.random() * list.length)];
const rand = (a, b) => a + Math.random() * (b - a);

// The sections of the page, top to bottom: the message depends on which one the visitor is looking at
const SECTION_IDS = ["top", "stats", "work", "github", "ai-work", "videos", "services", "skills", "learning", "education", "contact", "site-footer"];

/** The id of the section in the middle of the screen */
export function sectionOnScreen() {
  const middle = innerHeight * 0.45;
  let best = "top";
  let bestGap = Infinity;
  for (const id of SECTION_IDS) {
    const el = document.getElementById(id);
    if (!el || el.hidden) continue;
    const r = el.getBoundingClientRect();
    if (r.height === 0) continue;
    if (r.top <= middle && r.bottom > middle) return id;
    const gap = Math.min(Math.abs(r.top - middle), Math.abs(r.bottom - middle));
    if (gap < bestGap) { best = id; bestGap = gap; }
  }
  return best;
}

/** Turn the buttons from data/site.json ("hologram.links") into something a hologram can show.
    Types: cv, anchor (href is an #id on this page), game (the hidden mini-game), social (id from profile.json), email. */
export function resolveLinks(entries = [], profile = {}, gameText = {}) {
  const links = [];
  for (const entry of entries) {
    if (entry.type === "cv" && profile.cv) links.push({ label: entry.label, href: profile.cv, newTab: true });
    else if (entry.type === "anchor" && entry.href) links.push({ label: entry.label, href: entry.href });
    else if (entry.type === "game") links.push({ label: entry.label, run: () => { if (!document.querySelector(".game-overlay")) openMiniGame(gameText); } });
    else if (entry.type === "email" && profile.email) links.push({ label: entry.label, href: `mailto:${profile.email}` });
    else if (entry.type === "social") {
      const found = (profile.social || []).find((s) => s.id === entry.id);
      if (found?.url) links.push({ label: entry.label, href: found.url, newTab: true });
    }
  }
  return links;
}


// ---- Where to hover: it looks for an empty place first, and picks any spot when there is none ----
const HOLO_W = 250; // px, the area the hologram will need under the UFO
const HOLO_H = 100;
const TRIES = 40;

// Anywhere on the screen (low enough to keep the hologram under it on screen)
const randomSpot = () => ({ x: rand(0.08, 0.92) * innerWidth, y: rand(50, Math.max(120, innerHeight - 170)) });

// Is something worth reading or clicking at this point of the screen? (text, pictures, buttons, cards)
function occupied(x, y) {
  const el = document.elementFromPoint(x, y);
  if (!el || el === document.body || el === document.documentElement) return false;
  if (el.closest("img, svg, canvas, video, a, button, input, textarea, select, .pet-world, [class*='card'], .site-header")) return true;
  for (const node of el.childNodes) if (node.nodeType === 3 && node.textContent.trim()) return true; // it has text of its own
  return false;
}

// Try random spots; the first one whose hologram area has nothing in it wins
function findEmptySpot() {
  for (let i = 0; i < TRIES; i += 1) {
    const spot = randomSpot();
    const left = spot.x - HOLO_W / 2;
    const top = spot.y + 50; // the hologram starts under the UFO
    let free = true;
    for (let gx = 0; gx <= 3 && free; gx += 1) {
      for (let gy = 0; gy <= 3 && free; gy += 1) {
        const px = left + (HOLO_W * gx) / 3;
        const py = top + (HOLO_H * gy) / 3;
        if (px < 0 || px > innerWidth || py > innerHeight) continue;
        if (occupied(px, py)) free = false;
      }
    }
    if (free) return spot;
  }
  return null;
}

// A message, or (now and then) a button
function* showHologram(c, footer = false) {
  const spot = findEmptySpot() || randomSpot(); // an empty place if there is one, otherwise anywhere
  yield c.go(spot, 380);
  const useLink = c.links.length > 0 && Math.random() < c.linkChance;
  const section = footer ? "site-footer" : sectionOnScreen(); // in the footer the message is about the cube world
  const list = c.messages[section] || c.messages.default || ["Hello!"];
  const holo = c.hologram(useLink ? { link: pickOne(c.links) } : { text: pickOne(list) });
  yield c.until((dt) => holo.tick(dt));
  holo.close();
}

// Fly to a cube, hold it in the tractor beam and then do something with it
function* cubeJob(c, mode, footer) {
  const first = c.pickCube();
  if (!first) return yield* showHologram(c, footer);
  const cube = first.handle;
  yield c.go(() => { const v = c.view(cube); return { x: v.x, y: Math.max(8, v.top - 150) }; }, 430);
  if (!c.attach(cube)) return;
  yield c.wait(0.9);

  if (mode === "move") {
    // Carry it to another place in the footer and put it down gently
    const here = c.pos().x;
    let to = c.randomSceneX();
    for (let tries = 0; tries < 6 && Math.abs(to - here) < 220; tries += 1) to = c.randomSceneX();
    yield c.go({ x: to, y: c.pos().y }, 280);
    yield c.go(() => ({ x: to, y: c.ufoYForCubeHeight(20) }), 180); // asked again each frame: the footer moves when you scroll
    c.detach("dropped");
    yield c.wait(0.8);
  } else if (mode === "drop") {
    // Lift it as high as the screen allows and let go: a long fall stuns it
    yield c.go({ x: c.pos().x, y: 4 }, 300);
    yield c.wait(0.5);
    c.detach("dropped");
    yield c.wait(0.8);
  } else {
    // Take it away: up and out of the screen. It is gone for a while.
    cube.speak("taken");
    yield c.go({ x: c.pos().x, y: -120 }, 320);
    c.takeAway();
    yield c.wait(0.3);
  }
}

// Project a hologram cube above the footer: it drops in, shows letters on its face and vanishes after a minute
function* projectJob(c) {
  const to = c.randomSceneX();
  if (c.footerVisible()) {
    yield c.go(() => ({ x: to, y: c.ufoYForCubeHeight(270) }), 380);
    yield c.wait(0.3);
    c.rayOn();             // a ray shines down...
    yield c.wait(0.9);
    c.projectCube(to);     // ...and the cube appears at the end of it
    yield c.wait(1.3);
    c.rayOff();
    yield c.wait(0.3);
    return;
  }
  // The footer is not on screen: make the cube anyway, and point the way with a button
  const spot = findEmptySpot() || randomSpot();
  yield c.go(spot, 380);
  c.projectCube(to);
  const holo = c.hologram({ link: { label: c.notice, href: "#site-footer" } });
  yield c.until((dt) => holo.tick(dt));
  holo.close();
}

/** The whole visit. `footer` is true when it came while the footer is on screen. */
export function* tealScript(c, { footer, job: forced }) {
  if (forced === "project") return yield* projectJob(c); // the scheduled visit that makes the hologram cube (see ufo.js)
  if (!footer) return yield* showHologram(c);
  const jobs = ["message", "move", "drop"];
  if (c.cubeCount() >= 2) jobs.push("take"); // the last cube is never taken
  const job = pickOne(c.cubeCount() >= 1 ? jobs : ["message"]);
  if (job === "message") return yield* showHologram(c, true);
  yield* cubeJob(c, job, true);
}
