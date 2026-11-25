/* Selected work: filters, project cards, pagination. */

import { el, icon, externalLink, fmt, sectionHeading } from "../core/dom.js";
import { countProjects } from "../core/data.js";
import { projectMedia, tagList } from "../components/media.js";
import { createPager } from "../components/pagination.js";
import { motionOn, playSlide, clearSlide, decodeImages, setMoving } from "../core/slide.js";

export function renderProjects(mount, { site, projects }, openDialog) {
  const { ui } = site;
  const state = { filter: projects.filters[0] || "All", page: 1, list: [] };

  const filtersEl = el("div", { className: "filters", role: "group", "aria-label": ui.filterProjects });
  let grid = el("div", { className: "project-grid", "aria-live": "polite" });
  const stage = el("div", { className: "project-stage" }, [grid]);
  const head = el("div", { className: "section-head" }, [el("div", {}, sectionHeading(site.sections.work)), filtersEl]);
  // Next page: old cards leave to the left while the new ones arrive from the right (previous page: reversed).
  // Both grids move at the same time, which looks smoother than "out, then in".
  let sliding = false;
  const SLIDE_PX = 140;
  const pager = createPager(ui, async (page) => {
    if (sliding) return;
    const direction = page > state.page ? 1 : -1;
    state.page = page;
    if (!motionOn() || !grid.children.length) { update({ scroll: true }); return; }

    sliding = true;
    const leaving = grid;
    const arriving = el("div", { className: "project-grid", "aria-live": "polite" }, pageCards().map(card));
    await decodeImages(arriving); // images ready before anything moves, so nothing pops in

    keepSectionInView();
    stage.style.pointerEvents = "none"; // no hover / tilt work while moving
    stage.classList.add("is-sliding");
    leaving.classList.add("is-leaving");
    stage.append(arriving);
    grid = arriving;
    pager.update(state.page, pageCount());
    setMoving([leaving, arriving], true);

    await Promise.all([
      playSlide(leaving, 0, -direction * SLIDE_PX, 420),
      playSlide(arriving, direction * SLIDE_PX, 0, 420)
    ]);

    leaving.remove();
    clearSlide(arriving);
    setMoving(arriving, false);
    stage.classList.remove("is-sliding");
    stage.style.pointerEvents = "";
    sliding = false;
  });

  function card(project) {
    return el("article", {
      className: "card is-clickable",
      // The whole card opens the details; links and buttons inside keep their own action.
      onclick: (e) => { if (!e.target.closest("a, button")) openDialog(project, state.list); }
    }, [
      el("div", { className: "card-media" }, [projectMedia(project, ui)]),
      el("div", { className: "card-body" }, [
        el("p", { className: "card-kind", text: project.kind }),
        el("h3", { className: "card-title", text: project.title }),
        el("p", { className: "card-desc", text: project.description }),
        tagList(project.tags),
        el("div", { className: "card-links" }, [
          externalLink(project.repo, null, [icon("code"), ui.sourceCode]),
          project.youtube ? externalLink(project.youtube, null, [icon("youtube"), ui.watchDemo]) : null,
          el("button", {
            type: "button",
            className: "details-btn",
            "aria-label": fmt(ui.detailsLabel, { title: project.title }),
            onclick: () => openDialog(project, state.list)
          }, [ui.details, icon("arrow-up-right")])
        ])
      ])
    ]);
  }

  function renderFilters() {
    filtersEl.replaceChildren(...projects.filters.map((name) =>
      el("button", {
        type: "button",
        className: "filter-btn",
        "aria-pressed": String(state.filter === name),
        onclick: () => { state.filter = name; state.page = 1; update({ animate: true }); }
      }, [name, el("span", { className: "count", text: String(countProjects(projects.items, name)) })])
    ));
  }

  const filtered = () => (state.filter === "All"
    ? projects.items
    : projects.items.filter((p) => p.categories.includes(state.filter)));
  const pageCount = () => Math.max(1, Math.ceil(filtered().length / projects.pageSize));
  const pageCards = () => {
    const start = (state.page - 1) * projects.pageSize;
    return filtered().slice(start, start + projects.pageSize);
  };

  /** Bring the top of the section back into view (instantly, so it does not fight the slide). */
  function keepSectionInView() {
    if (head.getBoundingClientRect().top < 0) head.scrollIntoView({ behavior: "instant", block: "start" });
  }

  function update({ animate = false, scroll = false } = {}) {
    renderFilters();
    state.list = filtered();
    state.page = Math.min(state.page, pageCount());

    if (state.list.length) {
      const cards = pageCards().map(card);
      if (animate) cards.forEach((c, i) => { c.classList.add("enter"); c.style.setProperty("--i", String(i)); });
      grid.replaceChildren(...cards);
    } else {
      grid.replaceChildren(el("p", { className: "empty-state", text: ui.noProjects }));
    }

    pager.update(state.page, pageCount());
    if (scroll) keepSectionInView();
  }

  mount.replaceChildren(head, stage, pager.element);
  update();

  // Warm the cache for the other pages' images once the browser is idle, so sliding to them never waits
  const preload = () => projects.items.forEach((p) => { if (p.image) new Image().src = p.image; });
  (window.requestIdleCallback || ((fn) => setTimeout(fn, 1500)))(preload);
}
