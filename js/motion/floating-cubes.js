/* Small cubes float up through the page background. They come out of the special objects in the footer world
   (the cube machine and the well), rise slowly, drift toward the page edges and are gone at the top of the page.
   They live in page coordinates, so they move with the scroll like the rest of the page.

   Only the cubes that are on screen get an element; the rest are just numbers. Solid colours (never see-through),
   so two cubes crossing never look brighter. Only transform changes, so it stays cheap. Skipped for
   reduced-motion visitors (see motion.js). If the footer world is switched off, the cubes rise from the page bottom. */

import { PHONE_QUERY } from "../core/device.js";
import { worldIdle } from "./world-pause.js";

const SPEED_MIN = 26;       // px / s
const SPEED_MAX = 46;
const PER_PIXEL = 1 / 190;  // about one cube per this many px of page height
const DRIFT_SECONDS = 14;   // time to drift from the object over to the page edge
const MAX_FRAME = 0.1;      // s, so a slow frame never makes cubes jump

const rand = (a, b) => a + Math.random() * (b - a);
const smooth = (t) => { const c = Math.min(1, Math.max(0, t)); return c * c * (3 - 2 * c); };

export function setupFloatingCubes() {
  const layer = document.createElement("div");
  layer.className = "cube-layer";
  layer.setAttribute("aria-hidden", "true");
  document.body.prepend(layer);

  const mouths = [...document.querySelectorAll(".pet-world .source .mouth")];
  let sources = []; // { x, y } in page coordinates; refreshed when the layout changes
  let cubes = [];   // the numbers for every cube alive, on screen or not
  const nodes = new Map(); // cube -> its element, only while it is on screen
  let carry = 0;

  const measure = () => {
    const found = mouths
      .filter((m) => m.getClientRects().length)
      .map((m) => { const r = m.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + scrollY }; });
    // No objects on the page (footer world off): rise from the bottom of the page instead
    sources = found.length ? found : [{ x: null, y: document.documentElement.scrollHeight }];
  };

  const meanSpeed = (SPEED_MIN + SPEED_MAX) / 2;
  const density = () => PER_PIXEL;

  function spawn(age = 0, forced = null) {
    const index = forced ?? Math.floor(Math.random() * sources.length);
    const size = Math.round(rand(8, 17));
    const width = document.documentElement.clientWidth;
    const source = sources[index];
    const start = source.x === null ? width * rand(0.05, 0.95) : source.x;
    // Drift toward the nearer page edge (most of the time), into the margin where it does not cover the text
    const nearLeft = start < width / 2;
    const left = Math.random() < 0.8 ? nearLeft : !nearLeft;
    const edge = left ? width * rand(0.02, 0.1) : width * rand(0.9, 0.98) - size;
    cubes.push({ index, size, speed: rand(SPEED_MIN, SPEED_MAX), start: start - size / 2, edge, sway: rand(6, 22), phase: rand(0, 6.28), age });
  }

  // Fill the page at the start, spread evenly from the footer to the top, so the background is not empty
  // until the first cubes have risen
  function prefill() {
    cubes = [];
    for (const [i, source] of sources.entries()) {
      const count = Math.round((density() * source.y) / sources.length);
      for (let n = 0; n < count; n += 1) {
        spawn(0, i);
        const cube = cubes[cubes.length - 1];
        cube.age = (source.y - rand(50, source.y)) / cube.speed; // so it is at a random height on its way up
      }
    }
  }

  const phone = matchMedia(PHONE_QUERY);
  let running = false;
  let last = 0;
  function frame(now) {
    // A phone (or a window that became phone-sized), or lite mode (the page was slow): no cubes at all
    if (phone.matches || document.documentElement.classList.contains("lite")) {
      for (const node of nodes.values()) node.remove();
      nodes.clear();
      layer.hidden = true;
      running = false;
      return;
    }
    if (worldIdle()) { running = false; return; } // paused (details / game open, or the tab is hidden): the loop starts again on resume
    const dt = Math.min((now - last) / 1000, MAX_FRAME);
    last = now;

    // New cubes keep coming out of the objects
    carry += dt * density() * meanSpeed;
    while (carry >= 1) { carry -= 1; spawn(0); }

    const viewport = innerHeight;
    const next = [];
    for (const cube of cubes) {
      cube.age += dt;
      const source = sources[cube.index] || sources[0];
      const pageY = source.y - cube.speed * cube.age;
      if (pageY < -40) { // reached the top of the page
        const node = nodes.get(cube);
        if (node) { node.remove(); nodes.delete(cube); }
        continue;
      }
      next.push(cube);

      const y = pageY - scrollY;
      const onScreen = y > -cube.size && y < viewport;
      let node = nodes.get(cube);
      if (!onScreen) {
        if (node) { node.remove(); nodes.delete(cube); }
        continue;
      }
      if (!node) {
        node = document.createElement("span");
        node.className = "cube";
        node.style.width = node.style.height = `${cube.size}px`;
        node.style.setProperty("--size", `${cube.size}px`);
        layer.append(node);
        nodes.set(cube, node);
      }
      const x = cube.start + (cube.edge - cube.start) * smooth(cube.age / DRIFT_SECONDS) + Math.sin(cube.age * 0.8 + cube.phase) * cube.sway;
      // Pops out of its object, and shrinks away on its way up to the top of the page
      const scale = Math.min(1, Math.max(0, cube.age / 1.2)) * Math.min(1, Math.max(0, (pageY - 10) / 90));
      node.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) scale(${scale.toFixed(3)})`;
    }
    cubes = next;
    requestAnimationFrame(frame);
  }

  measure();
  prefill();

  // The page moves around while it loads (images, fonts): follow the objects
  let queued = false;
  const remeasure = () => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => { queued = false; measure(); });
  };
  addEventListener("resize", remeasure, { passive: true });
  addEventListener("load", remeasure);
  new ResizeObserver(remeasure).observe(document.body);

  // Clicking the machine or the well lets out a quick burst (js/motion/world-toys.js sends "cube-burst")
  addEventListener("cube-burst", (e) => {
    if (!running) return;
    const live = mouths.filter((m) => m.getClientRects().length);
    const index = live.indexOf(e.detail?.mouth);
    if (index < 0 || !sources[index]) return;
    for (let n = 0; n < 7; n += 1) {
      spawn(0, index);
      cubes[cubes.length - 1].age = -n * 0.16; // let them out one after another
    }
  });

  function start() {
    if (running || phone.matches) return;
    running = true;
    layer.hidden = false;
    requestAnimationFrame((now) => { last = now; requestAnimationFrame(frame); });
  }
  phone.addEventListener("change", () => {
    if (phone.matches) return; // the frame loop notices and stops
    measure();
    prefill();
    start();
  });
  document.addEventListener("visibilitychange", () => { if (!running && !worldIdle() && !phone.matches) start(); });
  start();
}
