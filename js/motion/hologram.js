/* The hologram the teal UFO projects: a glowing teal panel under the UFO that types out a message, or shows a button
   (a link or an action). It stays for a few seconds, longer while the mouse is over it. Styles: css/base/ufo.css. */

const WIDTH = 270;          // px, see .holo in ufo.css
const TYPE_SPEED = 38;      // letters per second
const HOLD_BASE = 3;        // s the finished message stays
const HOLD_PER_LETTER = 0.05;
const HOLD_LINK = 8;        // s a button stays (it needs time to be clicked)

const clamp = (n, min, max) => Math.max(min, Math.min(max, n));

/** `content` is { text } for a message, or { link: { label, href?, newTab?, run? } } for a button:
    `href` opens a link, `run` is a function to call instead. */
export function createHologram(layer, content) {
  const link = content.link || null;
  const label = link ? link.label : content.text;

  const el = document.createElement("div");
  el.className = "holo";
  const cone = document.createElement("span");
  cone.className = "holo-cone";

  let panel;
  if (link?.href) {
    panel = document.createElement("a");
    panel.href = link.href;
    if (link.newTab) { panel.target = "_blank"; panel.rel = "noopener noreferrer"; }
  } else if (link) {
    panel = document.createElement("button");
    panel.type = "button";
    panel.addEventListener("click", () => link.run?.());
  } else {
    panel = document.createElement("div");
  }
  panel.className = `holo-panel${link ? " is-link" : ""}`;
  if (link) panel.tabIndex = -1; // the layer is hidden from screen readers: keep it out of the tab order too

  const shown = document.createElement("span");
  const rest = document.createElement("span"); // the letters still to come: invisible, but they keep the panel its final size
  rest.className = "holo-rest";
  rest.textContent = label;
  panel.append(shown, rest);
  el.append(cone, panel);
  layer.append(el);

  let age = 0;
  let idle = 0;
  let typed = 0;
  let hovered = false;
  let closed = false;
  panel.addEventListener("pointerenter", () => { hovered = true; });
  panel.addEventListener("pointerleave", () => { hovered = false; });
  const hold = link ? HOLD_LINK : HOLD_BASE + label.length * HOLD_PER_LETTER;

  return {
    el,
    /** Put the hologram under the UFO: `cx` is the middle of the UFO, `y` the top of the beam, both in screen px */
    place(cx, y) {
      const width = el.offsetWidth || WIDTH;
      const left = clamp(cx - width / 2, 8, innerWidth - width - 8);
      el.style.transform = `translate3d(${left.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
      cone.style.left = `${(cx - left).toFixed(1)}px`;
    },
    /** Call every frame. Returns true when the hologram has been there long enough. */
    tick(dt) {
      age += dt;
      const count = Math.min(label.length, Math.floor(age * TYPE_SPEED));
      if (count !== typed) {
        typed = count;
        shown.textContent = label.slice(0, typed);
        rest.textContent = label.slice(typed);
      }
      if (typed >= label.length && !hovered) idle += dt;
      return idle >= hold;
    },
    close() {
      if (closed) return;
      closed = true;
      el.classList.add("is-closing");
      setTimeout(() => el.remove(), 260);
    }
  };
}
