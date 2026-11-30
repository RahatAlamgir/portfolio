/* Stats strip. Every number is counted live from projects.json (or ai-projects.json):
     countCategories   → projects in ANY of these categories (each project once)
     excludeCategories → projects in NONE of these categories
   countAiProjects   → every project in ai-projects.json
   addAiProjects     → with countCategories: also add the projects in ai-projects.json
   A fixed `value` can still be given for a stat that isn't a project count. */

import { el } from "../core/dom.js";
import { countProjects, countProjectsExcluding } from "../core/data.js";

function statValue(stat, items, aiItems) {
  if (stat.value !== undefined) return stat.value;
  if (stat.countAiProjects) return aiItems.length;
  if (stat.excludeCategories) return countProjectsExcluding(items, stat.excludeCategories);
  const count = countProjects(items, stat.countCategories);
  return stat.addAiProjects ? count + aiItems.length : count;
}

export function renderStats(mount, { site, projects, aiProjects }) {
  mount.setAttribute("aria-label", site.ui.statsLabel);
  mount.replaceChildren(
    el("dl", { className: "stats" }, site.stats.map((stat) =>
      el("div", {}, [
        el("dt", { text: stat.label }),
        el("dd", { text: String(statValue(stat, projects.items, aiProjects.items)) })
      ])
    ))
  );
}
