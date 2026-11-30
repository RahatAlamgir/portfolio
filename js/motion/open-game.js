/* Opens the hidden mini-game. The game code (js/game/ and mini-game.js, about 50 KB) is only downloaded the first time it is needed. */

let opening = false;

export async function openMiniGame(text) {
  if (opening || document.querySelector(".game-overlay")) return;
  opening = true;
  try {
    const { openMiniGame: open } = await import("./mini-game.js");
    open(text);
  } finally {
    opening = false;
  }
}
