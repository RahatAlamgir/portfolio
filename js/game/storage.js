/* The best score is remembered in localStorage when the browser allows it. */

const KEY = "miniGameBest";

export const readBest = () => {
  try { return Number(localStorage.getItem(KEY)) || 0; } catch { return 0; }
};

export const saveBest = (value) => {
  try { localStorage.setItem(KEY, String(value)); } catch { /* storage blocked: the best just is not kept */ }
};
