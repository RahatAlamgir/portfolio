/* Sound effects for the mini-game. The sounds are made on the spot (see js/audio/engine.js), no files to download.
   The audio engine starts on the first flap (browsers need a tap or key press first); M or the button mutes it. */

import { createEngine } from "../audio/engine.js";

export function createSound() {
  const engine = createEngine({ key: "miniGameMuted", defaultMuted: false, volume: 0.22 });
  const { tone, noise } = engine;

  return {
    unlock: engine.unlock,
    isMuted: engine.isMuted,
    setMuted: engine.setMuted,
    close: engine.close,

    flap() { tone({ freq: 330, to: 560, time: 0.09, type: "square", volume: 0.28 }); },
    score() { tone({ freq: 660, time: 0.07, type: "triangle", volume: 0.5 }); tone({ freq: 990, time: 0.12, type: "triangle", volume: 0.5, delay: 0.07 }); },
    gem() { [880, 1175, 1568].forEach((f, i) => tone({ freq: f, time: 0.12, type: "sine", volume: 0.5, delay: i * 0.055 })); },
    shield() { tone({ freq: 330, to: 880, time: 0.28, type: "sine", volume: 0.55 }); tone({ freq: 660, to: 1320, time: 0.28, type: "triangle", volume: 0.3 }); },
    shieldPop() { noise({ time: 0.22, volume: 0.45, from: 5000, to: 400 }); tone({ freq: 700, to: 200, time: 0.2, type: "triangle", volume: 0.4 }); },
    die() {
      noise({ time: 0.38, volume: 0.55, from: 2600, to: 120 });
      tone({ freq: 320, to: 55, time: 0.5, type: "sawtooth", volume: 0.4 });
    },
    newBest() { [523, 659, 784, 1047].forEach((f, i) => tone({ freq: f, time: 0.16, type: "square", volume: 0.3, delay: 0.55 + i * 0.1 })); },
    ufoArrive() { tone({ freq: 140, to: 420, time: 0.5, type: "sine", volume: 0.45 }); },
    ufoBeep() { tone({ freq: 980, time: 0.05, type: "square", volume: 0.3 }); },
    ufoFire() {
      tone({ freq: 1500, to: 120, time: 0.3, type: "sawtooth", volume: 0.5 });
      noise({ time: 0.3, volume: 0.35, from: 6000, to: 600 });
    }
  };
}
