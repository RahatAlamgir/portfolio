/* Admin entry point: sign-out, and starting from a saved token if there is one. */

import { state, anyDirty } from "./state.js";
import { store } from "./util.js";
import { showLogin, signOut } from "./auth.js";
import { start } from "./editor.js";

document.getElementById("logoutBtn").addEventListener("click", signOut);
window.addEventListener("beforeunload", (e) => { if (anyDirty()) e.preventDefault(); });

const savedToken = store.get("adminToken");
if (savedToken) {
  state.token = savedToken;
  try { state.cfg = { ...state.cfg, ...JSON.parse(store.get("adminCfg") || "{}") }; } catch { /* use defaults */ }
  start();
} else {
  showLogin();
}
