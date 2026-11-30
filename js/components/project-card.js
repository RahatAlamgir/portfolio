/* One project card, shared by the "Selected work" and "Built with AI tools" sections. */

import { el, icon, externalLink, fmt } from "../core/dom.js";
import { projectMedia, tagList } from "./media.js";

/** `onOpen()` shows the details dialog for this project. */
export function projectCard(project, ui, onOpen) {
  return el("article", {
    className: "card is-clickable",
    // The whole card opens the details; links and buttons inside keep their own action.
    onclick: (e) => { if (!e.target.closest("a, button")) onOpen(); }
  }, [
    el("div", { className: "card-media" }, [
      projectMedia(project, ui),
      // Optional app icon (project.icon), a small badge in the corner of the picture
      project.icon ? el("img", { className: "card-icon", src: project.icon, alt: "", width: 44, height: 44, loading: "lazy" }) : null
    ]),
    el("div", { className: "card-body" }, [
      el("p", { className: "card-kind", text: project.kind }),
      el("h3", { className: "card-title", text: project.title }),
      el("p", { className: "card-desc", text: project.description }),
      tagList(project.tags),
      el("div", { className: "card-links" }, [
        externalLink(project.repo, null, [icon("code"), ui.sourceCode]),
        project.youtube ? externalLink(project.youtube, "card-demo", [icon("youtube"), ui.watchDemo]) : null,
        el("button", {
          type: "button",
          className: "details-btn",
          "aria-label": fmt(ui.detailsLabel, { title: project.title }),
          onclick: onOpen
        }, [ui.details, icon("arrow-up-right")])
      ])
    ])
  ]);
}
