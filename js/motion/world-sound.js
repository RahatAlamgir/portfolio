/* Sound effects for the footer world: boings, splashes, thumps, the UFO's laser, clicks on the lamp and the chest...
   Made on the spot with the Web Audio API (js/audio/engine.js), so there are no files to download.

   A page that starts making noise by itself would be rude, so the sound is OFF until the visitor switches it on with
   the small speaker button in the corner of the footer world. The choice is remembered. Other files call sfx("name").
   Sounds only play while the tab is visible and the mini-game is not open (it has its own sound). */

import { createEngine } from "../audio/engine.js";
import { controlBar } from "./world-controls.js";

const engine = createEngine({ key: "worldSound", defaultMuted: true, volume: 0.2 });
const lastPlayed = new Map();

// Each sound is a little recipe. `k` (0..1+) is how strong the event was, for sounds that depend on it.
const SOUNDS = {
  hop:      (k) => engine.tone({ freq: 300, to: 480, time: 0.08, type: "square", volume: 0.12 }),
  land:     (k) => { engine.noise({ time: 0.09, volume: 0.18 * k, from: 900, to: 150 }); engine.tone({ freq: 140, to: 70, time: 0.09, type: "sine", volume: 0.3 * k }); },
  boing:    () => { engine.tone({ freq: 180, to: 760, time: 0.32, type: "sine", volume: 0.5 }); engine.tone({ freq: 360, to: 1100, time: 0.25, type: "triangle", volume: 0.18 }); },
  splash:   (k) => { engine.noise({ time: 0.35, volume: 0.35 * k, from: 4500, to: 500 }); engine.tone({ freq: 420, to: 160, time: 0.16, type: "sine", volume: 0.25 * k }); },
  plop:     () => engine.tone({ freq: 500, to: 220, time: 0.11, type: "sine", volume: 0.4 }),
  stun:     () => { [520, 430, 520, 400].forEach((f, i) => engine.tone({ freq: f, to: f * 0.8, time: 0.1, type: "triangle", volume: 0.35, delay: i * 0.09 })); },
  chirp:    () => { engine.tone({ freq: 880, to: 1180, time: 0.05, type: "square", volume: 0.1 }); engine.tone({ freq: 1180, to: 960, time: 0.05, type: "square", volume: 0.1, delay: 0.06 }); },
  pickup:   () => engine.tone({ freq: 400, to: 640, time: 0.08, type: "triangle", volume: 0.3 }),
  knock:    (k) => { engine.noise({ time: 0.1, volume: 0.35 * k, from: 1500, to: 200 }); engine.tone({ freq: 190, to: 90, time: 0.1, type: "square", volume: 0.2 * k }); },
  crack:    () => { engine.noise({ time: 0.3, volume: 0.5, from: 5000, to: 300 }); engine.tone({ freq: 260, to: 70, time: 0.2, type: "sawtooth", volume: 0.25 }); },
  whoosh:   () => engine.noise({ time: 0.5, volume: 0.35, from: 400, to: 3500, type: "bandpass" }),
  hiss:     () => engine.noise({ time: 0.45, volume: 0.3, from: 6000, to: 1800, type: "highpass" }),
  hiss:     () => engine.noise({ time: 0.55, volume: 0.35, from: 7000, to: 2500 }),
  pop:      () => engine.tone({ freq: 300, to: 900, time: 0.1, type: "triangle", volume: 0.4 }),
  thunk:    () => { engine.noise({ time: 0.12, volume: 0.5, from: 1200, to: 120 }); engine.tone({ freq: 120, to: 60, time: 0.15, type: "sawtooth", volume: 0.35 }); },
  ball:     (k) => engine.tone({ freq: 360 + 160 * k, to: 220, time: 0.09, type: "sine", volume: 0.35 * Math.min(1, k + 0.2) }),
  kick:     () => { engine.noise({ time: 0.07, volume: 0.3, from: 2200, to: 400 }); engine.tone({ freq: 220, to: 110, time: 0.08, type: "triangle", volume: 0.35 }); },
  machine:  () => { [220, 330, 440, 660].forEach((f, i) => engine.tone({ freq: f, time: 0.09, type: "square", volume: 0.2, delay: i * 0.06 })); engine.noise({ time: 0.3, volume: 0.15, from: 1800, to: 600 }); },
  well:     () => { engine.noise({ time: 0.3, volume: 0.2, from: 3000, to: 700 }); [660, 880, 1320].forEach((f, i) => engine.tone({ freq: f, time: 0.2, type: "sine", volume: 0.25, delay: 0.05 + i * 0.07 })); },
  tick:     () => engine.tone({ freq: 700, time: 0.04, type: "square", volume: 0.2 }),
  lamp:     () => { engine.tone({ freq: 1200, time: 0.02, type: "square", volume: 0.3 }); engine.tone({ freq: 800, time: 0.03, type: "square", volume: 0.25, delay: 0.05 }); },
  chest:    () => { engine.tone({ freq: 120, to: 200, time: 0.35, type: "sawtooth", volume: 0.18 }); [880, 1175, 1568, 2093].forEach((f, i) => engine.tone({ freq: f, time: 0.14, type: "sine", volume: 0.28, delay: 0.3 + i * 0.07 })); },
  bird:     () => { for (let i = 0; i < 3; i += 1) engine.tone({ freq: 1500 + i * 150, to: 2100, time: 0.06, type: "sine", volume: 0.25, delay: i * 0.09 }); },
  ufoHum:   () => engine.tone({ freq: 120, to: 340, time: 0.6, type: "sine", volume: 0.3 }),
  ufoBeep:  () => engine.tone({ freq: 980, time: 0.05, type: "square", volume: 0.2 }),
  zap:      () => { engine.tone({ freq: 1500, to: 120, time: 0.3, type: "sawtooth", volume: 0.4 }); engine.noise({ time: 0.3, volume: 0.25, from: 6000, to: 600 }); },
  death:    () => { engine.tone({ freq: 520, to: 70, time: 0.6, type: "sawtooth", volume: 0.35 }); engine.noise({ time: 0.4, volume: 0.35, from: 3500, to: 150 }); [700, 520, 380].forEach((f, i) => engine.tone({ freq: f, time: 0.2, type: "sine", volume: 0.2, delay: 0.5 + i * 0.18 })); },
  ray:      () => { engine.tone({ freq: 1800, to: 300, time: 0.28, type: "sawtooth", volume: 0.3 }); engine.tone({ freq: 900, to: 150, time: 0.28, type: "square", volume: 0.15 }); },
  gunshot:  () => { engine.noise({ time: 0.08, volume: 0.35, from: 5000, to: 600 }); engine.tone({ freq: 160, to: 70, time: 0.07, type: "square", volume: 0.25 }); },
  psy:      () => { engine.tone({ freq: 260, to: 720, time: 0.5, type: "sine", volume: 0.25 }); engine.tone({ freq: 390, to: 1080, time: 0.5, type: "triangle", volume: 0.12, delay: 0.1 }); },
  glitch:   () => { for (let i = 0; i < 6; i += 1) engine.tone({ freq: 200 + Math.random() * 1800, time: 0.05, type: "square", volume: 0.18, delay: i * 0.04 }); engine.noise({ time: 0.25, volume: 0.15, from: 7000, to: 1500, type: "highpass" }); },
  shield:   () => { engine.tone({ freq: 330, to: 880, time: 0.3, type: "sine", volume: 0.45 }); engine.tone({ freq: 660, to: 1320, time: 0.3, type: "triangle", volume: 0.25 }); },
  shieldPop: () => { engine.noise({ time: 0.22, volume: 0.4, from: 5000, to: 400 }); engine.tone({ freq: 700, to: 200, time: 0.2, type: "triangle", volume: 0.35 }); },
  boom:     () => { engine.noise({ time: 0.7, volume: 0.6, from: 4000, to: 80 }); engine.tone({ freq: 200, to: 40, time: 0.6, type: "sawtooth", volume: 0.4 }); }
};

// The same sound is not played again within this many ms (so a ball rolling over a bump does not machine-gun)
const COOLDOWN = { hop: 120, land: 120, ball: 90, knock: 120, boing: 150, splash: 200, chirp: 800, tick: 60, ufoBeep: 70, gunshot: 45 };

/** Play a footer-world sound. Does nothing unless the visitor has switched sound on. */
export function sfx(name, strength = 1) {
  if (!engine.ready || document.hidden || document.querySelector(".game-overlay")) return;
  const now = performance.now();
  if (now - (lastPlayed.get(name) || 0) < (COOLDOWN[name] ?? 40)) return;
  lastPlayed.set(name, now);
  SOUNDS[name]?.(Math.min(1.4, Math.max(0.15, strength)));
}

/** Adds the little speaker button to the world. Sound is off until it is switched on. */
export function setupWorldSound(world, labels) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "world-sound btn btn-outline"; // the same look as the buttons on the rest of the site
  const icon = document.createElement("span");
  icon.className = "ws-icon";
  icon.textContent = "♪";
  const word = document.createElement("span");
  button.append(icon); // icon only: the label is for screen readers (aria-label), not shown

  const sync = () => {
    const off = engine.isMuted();
    button.setAttribute("aria-pressed", String(!off));
    const label = off ? labels.soundOn : labels.soundOff;
    word.textContent = off ? labels.soundWordOff : labels.soundWordOn;
    button.setAttribute("aria-label", label);
    button.title = label;
  };
  button.addEventListener("click", () => {
    engine.setMuted(!engine.isMuted());
    engine.unlock();
    sync();
    if (!engine.isMuted()) SOUNDS.pop();
  });
  controlBar(world).append(button); // the sound button lives in the centred bar under the ground
  sync();

  // Sound was switched on in an earlier visit: the browser still wants a tap or key press before it plays anything
  const wake = () => { if (!engine.isMuted()) engine.unlock(); };
  addEventListener("pointerdown", wake, { once: true });
  addEventListener("keydown", wake, { once: true });
}
