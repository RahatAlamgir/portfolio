/* "Built with AI tools": projects where AI wrote much of the code, kept apart from the hand-written work.
   One row is shown at first; a button reveals the rest. */

import { el, fmt, sectionHeading } from "../core/dom.js";
import { projectCard } from "../components/project-card.js";

export function renderAiProjects(mount, { site, aiProjects }, openDialog) {
  const { ui } = site;
  const copy = site.sections.aiWork;
  const items = aiProjects.items;
  const firstRow = copy.visibleCount || 4;

  // Nothing to show: hide the section and its nav link
  if (!items.length) {
    mount.hidden = true;
    document.querySelectorAll('a[href="#ai-work"]').forEach((a) => (a.hidden = true));
    return;
  }

  const cards = items.map((project) => projectCard(project, ui, () => openDialog(project, items)));
  const grid = el("div", { className: "project-grid" }, cards);
  const extra = cards.slice(firstRow);
  let expanded = false;

  const toggle = el("button", { type: "button", className: "btn btn-outline", "aria-expanded": "false" });
  const more = el("div", { className: "ai-more" }, [toggle]);

  function apply() {
    extra.forEach((card, i) => {
      card.hidden = !expanded;
      if (expanded) { card.classList.add("enter"); card.style.setProperty("--i", String(i)); }
      else card.classList.remove("enter");
    });
    toggle.setAttribute("aria-expanded", String(expanded));
    toggle.textContent = expanded ? copy.showLess : fmt(copy.showMore, { count: extra.length });
  }
  toggle.addEventListener("click", () => {
    expanded = !expanded;
    apply();
    // Collapsing from far down: bring the section back into view
    if (!expanded && mount.getBoundingClientRect().top < 0) mount.scrollIntoView({ behavior: "instant", block: "start" });
  });
  apply();

  mount.replaceChildren(
    el("div", { className: "section-head" }, [el("div", {}, sectionHeading(copy))]),
    el("p", { className: "ai-note", text: copy.note }),
    grid,
    extra.length ? more : null
  );
}
