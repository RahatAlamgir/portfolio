/* Hidden mini-game: "Flappy Cube", a night run through the cube world (a nod to the Flappy Bird project).
   Opened from secret-game.js (typing "rahat", or 5 quick taps on the logo / photo), and when the footer UFO breaks.
   This file only builds the overlay window and its controls; the game itself is in js/game/ (start with game.js).
   Space / ArrowUp / W / click / tap to flap, M to mute the sound, Esc to close. */

import { el, icon } from "../core/dom.js";
import { startGame } from "../game/game.js";
import { createSound } from "../game/sound.js";
import { W, H } from "../game/config.js";

export function openMiniGame(text) {
  if (document.querySelector(".game-overlay")) return;

  const previousFocus = document.activeElement;
  const canvas = el("canvas", { className: "game-canvas", "aria-label": text.title });
  const sound = createSound();

  const muteButton = el("button", { className: "icon-btn game-mute", type: "button", onclick: () => toggleMute() }, ["♪"]);
  const syncMute = () => {
    const off = sound.isMuted();
    muteButton.setAttribute("aria-pressed", String(off));
    muteButton.setAttribute("aria-label", off ? text.soundOff : text.soundOn);
    muteButton.setAttribute("title", off ? text.soundOff : text.soundOn);
  };
  function toggleMute() {
    sound.setMuted(!sound.isMuted());
    sound.unlock();
    syncMute();
    if (!sound.isMuted()) sound.score(); // a short blip so you hear that it is on
  }


  const closeButton = el("button", {
    className: "icon-btn game-close",
    type: "button",
    "aria-label": text.close,
    onclick: close
  }, [icon("close")]);

  const overlay = el("div", {
    className: "game-overlay",
    role: "dialog",
    "aria-modal": "true",
    "aria-label": text.title,
    tabindex: "-1"
  }, [
    el("div", { className: "game-card" }, [
      el("p", { className: "label game-title", text: text.title }),
      muteButton,
      closeButton,
      canvas,
      el("p", { className: "muted game-hint", text: text.hint })
    ])
  ]);

  const pageParts = [...document.querySelectorAll("header.site-header, #main, footer.site-footer")];
  let game = null;

  function close() {
    game?.stop();
    sound.close();
    document.removeEventListener("keydown", onKey, true);
    overlay.remove();
    pageParts.forEach((p) => p.removeAttribute("inert"));
    previousFocus?.focus?.();
  }

  function onKey(e) {
    if (e.key === "Escape") { e.preventDefault(); close(); return; }
    if (e.key === "m" || e.key === "M") { e.preventDefault(); toggleMute(); return; }
    if (e.key === " " || e.key === "ArrowUp" || e.key === "w" || e.key === "W") {
      e.preventDefault();
      if (!e.repeat) game?.flap();
    }
  }

  canvas.addEventListener("pointerdown", (e) => { e.preventDefault(); game?.flap(); });
  document.addEventListener("keydown", onKey, true);

  pageParts.forEach((p) => p.setAttribute("inert", ""));
  document.body.append(overlay);
  overlay.focus();

  canvas.style.aspectRatio = `${W} / ${H}`;
  syncMute();
  game = startGame(canvas, text, sound);
}
