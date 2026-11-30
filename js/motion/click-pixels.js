/* Mouse click: a small burst of pixels (teal and white squares) flies out from the cursor and fades.
   Mouse / trackpad only (loaded from motion.js only when the device has one). */

const COUNT = 9;
const COLORS = ["var(--accent)", "var(--accent)", "var(--text)"];

export function setupClickPixels() {
  document.addEventListener("pointerdown", (e) => {
    if (e.pointerType !== "mouse" || e.button !== 0) return;
    // An open dialog sits above the page, so the pixels must live inside it to be seen
    const parent = e.target.closest?.("dialog[open]") || document.body;

    for (let i = 0; i < COUNT; i += 1) {
      const size = 3 + Math.round(Math.random() * 4);          // 3 to 7 px
      const angle = (Math.PI * 2 * i) / COUNT + Math.random() * 0.6;
      const distance = 22 + Math.random() * 30;                // 22 to 52 px
      const dx = Math.cos(angle) * distance;
      const dy = Math.sin(angle) * distance;

      const pixel = document.createElement("span");
      pixel.setAttribute("aria-hidden", "true");
      Object.assign(pixel.style, {
        position: "fixed",
        left: `${e.clientX - size / 2}px`,
        top: `${e.clientY - size / 2}px`,
        width: `${size}px`,
        height: `${size}px`,
        background: COLORS[i % COLORS.length],
        pointerEvents: "none",
        zIndex: "10000"
      });
      parent.append(pixel);

      const move = pixel.animate(
        [
          { transform: "translate(0, 0) scale(1)", opacity: 1 },
          { transform: `translate(${dx}px, ${dy + 14}px) scale(0.3)`, opacity: 0 }
        ],
        { duration: 420 + Math.random() * 200, easing: "cubic-bezier(0.2, 0.7, 0.3, 1)", fill: "forwards" }
      );
      const remove = () => pixel.remove();
      move.finished.then(remove, remove);
      setTimeout(remove, 900); // safety net: animations do not progress in a hidden tab
    }
  });
}
