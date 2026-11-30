/* Footer: the pixel world with the living cube, the copyright and back to top. */

import { el, fmt } from "../core/dom.js";
import { createFooterWorld, layoutFooterWorld } from "./footer-world.js";

export function renderFooter(mount, { site, profile }) {
  const world = createFooterWorld(site.footer, profile.cv);
  mount.replaceChildren(
    // The scene is a <div>, so `#site-footer > span` is still the copyright line (see js/core/admin-link.js)
    world,
    el("span", { text: fmt(site.footer.copyright, { year: new Date().getFullYear(), name: profile.name }) }),
    el("a", { href: "#top", text: site.footer.backToTop })
  );

  layoutFooterWorld(world);
  addEventListener("resize", () => layoutFooterWorld(world), { passive: true });
}
