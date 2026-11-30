/* A tiny sound engine on the Web Audio API: short beeps (tone) and bursts of noise, made on the spot, so there are
   no sound files to download. Used by the mini-game (js/game/sound.js) and the footer world (js/motion/world-sound.js).

   Browsers only allow sound after a tap or key press, so call unlock() from one. The mute choice is remembered in
   localStorage under `key`; `defaultMuted` is what it is until the visitor chooses. */

export function createEngine({ key, defaultMuted = false, volume = 0.22 }) {
  let audio = null;
  let master = null;
  let noiseBuffer = null;
  let muted = (() => {
    try {
      const saved = localStorage.getItem(key);
      return saved === null ? defaultMuted : saved === "1";
    } catch { return defaultMuted; }
  })();

  function ensure() {
    if (audio) return audio;
    const Engine = window.AudioContext || window.webkitAudioContext;
    if (!Engine) return null;
    audio = new Engine();
    master = audio.createGain();
    master.gain.value = volume;
    master.connect(audio.destination);
    return audio;
  }

  return {
    /** Starts (or wakes up) the audio engine. Call it from a tap or a key press. */
    unlock() {
      const ctx = ensure();
      if (ctx && ctx.state === "suspended") ctx.resume().catch(() => {});
    },
    /** Is sound actually able to play right now? */
    get ready() { return !muted && audio !== null && audio.state === "running"; },
    isMuted: () => muted,
    setMuted(value) {
      muted = value;
      try { localStorage.setItem(key, value ? "1" : "0"); } catch { /* the choice just is not kept */ }
    },
    close() { audio?.close?.().catch(() => {}); audio = null; noiseBuffer = null; },

    /** One note: a short beep that can slide from one pitch to another. */
    tone({ freq, to = freq, time = 0.1, type = "square", volume: level = 0.5, delay = 0 }) {
      if (muted) return;
      const ctx = ensure();
      if (!ctx) return;
      const start = ctx.currentTime + delay;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, start);
      osc.frequency.exponentialRampToValueAtTime(Math.max(1, to), start + time);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, level), start + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + time);
      osc.connect(gain).connect(master);
      osc.start(start);
      osc.stop(start + time + 0.03);
    },

    /** A burst of noise (crashes, pops, splashes), with a filter that sweeps from one pitch to another. */
    noise({ time = 0.25, volume: level = 0.4, from = 3000, to = 300, delay = 0, type = "lowpass" }) {
      if (muted) return;
      const ctx = ensure();
      if (!ctx) return;
      if (!noiseBuffer) {
        noiseBuffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
        const data = noiseBuffer.getChannelData(0);
        for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
      }
      const start = ctx.currentTime + delay;
      const source = ctx.createBufferSource();
      source.buffer = noiseBuffer;
      const filter = ctx.createBiquadFilter();
      filter.type = type;
      filter.frequency.setValueAtTime(from, start);
      filter.frequency.exponentialRampToValueAtTime(Math.max(40, to), start + time);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(Math.max(0.0002, level), start);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + time);
      source.connect(filter).connect(gain).connect(master);
      source.start(start);
      source.stop(start + time + 0.03);
    }
  };
}
