/* The cube spawn menu in the footer's control bar: a drop-down (made by hand, so the custom cursor keeps working over it —
   the browser's own select list is drawn by the system and shows the normal cursor) and a Spawn button.
   Only colours that are not on screen yet can be picked. Style: css/components/footer-world.css (.cube-spawner). */

import { controlBar } from "./world-controls.js";

/** `kinds` = all the cube colours, `present()` = a Set of the colours on screen, `spawn(kind)` = make that cube.
    The UFOs (red, blue, teal) are in the list too: they are called with the "ufo-spawn" event (see ufo.js). */
export function setupCubeSpawner(world, { kinds: cubeKinds, present: cubesHere, spawn: spawnCube, kill: killCube }) {
  const ufos = ["red", "blue", "teal"].map((k) => `ufo-${k}`);
  const kinds = [...cubeKinds, ...ufos];
  const present = () => new Set(cubesHere());
  const spawn = (k) => (k.startsWith("ufo-") ? dispatchEvent(new CustomEvent("ufo-spawn", { detail: { kind: k.slice(4) } })) : spawnCube(k));
  const menu = document.createElement("div");
  menu.className = "cube-spawner";
  menu.innerHTML = '<div class="cs-select"><button type="button" class="cs-button" aria-haspopup="listbox" aria-expanded="false" aria-label="Cube to spawn"></button><ul class="cs-list" role="listbox" hidden></ul></div>' +
    '<button type="button" class="btn btn-outline cs-spawn">Spawn</button>';
  const button = menu.querySelector(".cs-button");
  const list = menu.querySelector(".cs-list");
  const spawnButton = menu.querySelector(".cs-spawn");
  const name = (k) => (k.startsWith("ufo-") ? `${k[4].toUpperCase()}${k.slice(5)} UFO` : k[0].toUpperCase() + k.slice(1));
  let value = "";

  const build = () => {
    const here = present();
    if (!value) value = kinds.find((k) => !here.has(k)) || kinds[0];
    button.textContent = name(value);
    // a colour that is already here: the button kills it instead (the last cube cannot be killed)
    const kills = here.has(value);
    spawnButton.textContent = kills ? "Kill" : "Spawn";
    spawnButton.classList.toggle("is-kill", kills);
    list.replaceChildren(...kinds.map((k) => {
      const item = document.createElement("li");
      item.setAttribute("role", "option");
      item.dataset.kind = k;
      item.textContent = name(k) + (here.has(k) ? " (here)" : "");
      item.setAttribute("aria-selected", String(k === value));
      return item;
    }));
  };
  const close = () => { list.hidden = true; button.setAttribute("aria-expanded", "false"); };
  const open = () => { build(); list.hidden = false; button.setAttribute("aria-expanded", "true"); };
  const choose = (k) => { value = k; build(); close(); button.focus(); };

  button.addEventListener("click", (e) => { e.stopPropagation(); if (list.hidden) open(); else close(); });
  list.addEventListener("click", (e) => {
    e.stopPropagation();
    const item = e.target.closest("li");
    if (item) choose(item.dataset.kind);
  });
  document.addEventListener("click", (e) => { if (!menu.contains(e.target)) close(); });
  menu.addEventListener("keydown", (e) => {
    if (e.key === "Escape") { close(); button.focus(); return; }
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    e.preventDefault();
    value = kinds[(kinds.indexOf(value) + (e.key === "ArrowDown" ? 1 : kinds.length - 1)) % kinds.length];
    build();
  });
  // Spam proof: after a press the button rests for a moment
  spawnButton.addEventListener("click", (e) => {
    e.stopPropagation();
    if (!value || spawnButton.disabled) return;
    spawnButton.disabled = true;
    if (present().has(value)) killCube(value); else spawn(value);
    setTimeout(build, 60);
    setTimeout(() => { spawnButton.disabled = false; build(); }, 1500);
  });

  build();
  controlBar(world).append(menu);
}
