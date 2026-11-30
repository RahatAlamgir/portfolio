/* Project details dialog (native <dialog>). */

import { el, icon, externalLink, fmt } from "../core/dom.js";
import { projectMedia, tagList, galleryImages } from "./media.js";
import { motionOn, playSlide, clearSlide, decodeImages, setMoving } from "../core/slide.js";

export function createProjectDialog(dialog, ui) {
  const closeButton = el("button", {
    className: "icon-btn dialog-close",
    type: "button",
    "aria-label": ui.dialogClose,
    onclick: () => dialog.close()
  }, [icon("close")]);

  // Previous / next project (only shown when there is more than one in the list)
  let list = [];
  let index = 0;
  let sliding = false;
  const SLIDE_PX = 56;

  // Old project slides out to one side, the new one slides in from the other.
  // Only the content moves: the arrows, counter and close button stay where they are.
  const step = async (delta) => {
    if (list.length < 2 || sliding) return;
    index = (index + delta + list.length) % list.length;

    if (!motionOn()) { show(list[index]); return; }

    sliding = true;
    dialog.style.overflowX = "hidden"; // no horizontal scrollbar while content is off to the side
    dialog.style.pointerEvents = "none";
    const moving = () => [media.firstElementChild, strip, body];

    setMoving(moving(), true);
    await playSlide(moving(), 0, -delta * SLIDE_PX, 180);
    clearSlide([body]);
    show(list[index]);
    // hold the new content invisible until its image is decoded, then slide it in
    moving().forEach((n) => { n.style.opacity = "0"; });
    await decodeImages(media);
    moving().forEach((n) => { n.style.opacity = ""; });
    setMoving(moving(), true);
    await playSlide(moving(), delta * SLIDE_PX, 0, 320);
    clearSlide(moving());
    setMoving(moving(), false);
    dialog.style.overflowX = "";
    dialog.style.pointerEvents = "";
    sliding = false;
  };
  const prevButton = el("button", {
    className: "icon-btn dialog-nav dialog-prev",
    type: "button",
    "aria-label": ui.dialogPrev,
    onclick: () => step(-1)
  }, [icon("arrow-left")]);
  const nextButton = el("button", {
    className: "icon-btn dialog-nav dialog-next",
    type: "button",
    "aria-label": ui.dialogNext,
    onclick: () => step(1)
  }, [icon("arrow-right")]);
  const counter = el("span", { className: "dialog-counter label", "aria-live": "polite" });

  const media = el("div", { className: "dialog-media" });
  const strip = el("div", { className: "dialog-thumbs", role: "group", "aria-label": ui.dialogScreenshots, hidden: true });
  const body = el("div", { className: "dialog-body" });
  dialog.setAttribute("aria-labelledby", "dialog-title");
  dialog.replaceChildren(media, strip, body);

  // Clicking the dimmed backdrop (outside the box) closes the dialog
  dialog.addEventListener("click", (e) => {
    const r = dialog.getBoundingClientRect();
    const inside = e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
    if (!inside) dialog.close();
  });

  // Arrow keys move between projects while the dialog is open
  dialog.addEventListener("keydown", (e) => {
    if (e.key === "ArrowLeft") step(-1);
    else if (e.key === "ArrowRight") step(1);
  });

  function show(project) {
    const multiple = list.length > 1;
    counter.textContent = `${index + 1} / ${list.length}`;
    const images = galleryImages(project);
    const mainImage = projectMedia({ ...project, image: images[0] || "" }, ui, { eager: true });
    media.replaceChildren(
      mainImage,
      closeButton,
      ...(multiple ? [prevButton, nextButton, counter] : [])
    );
    dialog.scrollTop = 0; // new project: start from the top

    // Several screenshots: a strip of thumbnails under the picture swaps the big image
    strip.hidden = images.length < 2;
    strip.replaceChildren(...(images.length < 2 ? [] : images.map((src, i) => {
      const thumb = el("button", {
        type: "button",
        className: "dialog-thumb",
        "aria-label": fmt(ui.dialogScreenshotN, { n: i + 1 }),
        "aria-pressed": String(i === 0),
        onclick: () => {
          if (mainImage.tagName === "IMG") mainImage.src = src;
          strip.querySelectorAll(".dialog-thumb").forEach((b) => b.setAttribute("aria-pressed", String(b === thumb)));
        }
      }, [el("img", { src, alt: "", width: 96, height: 60, loading: "lazy", decoding: "async" })]);
      return thumb;
    })));

    const highlights = project.highlights || [];
    body.replaceChildren(
      el("div", { className: "dialog-head" }, [
        project.icon ? el("img", { className: "dialog-icon", src: project.icon, alt: "", width: 64, height: 64 }) : null,
        el("div", {}, [
          el("p", { className: "card-kind", text: project.kind }),
          el("h2", { id: "dialog-title", text: project.title })
        ])
      ]),
      el("p", { className: "dialog-desc", text: project.longDescription || project.description }),
      el("div", { className: "dialog-columns" }, [
        highlights.length
          ? el("div", {}, [
              el("p", { className: "label", text: ui.dialogHighlights }),
              el("ul", {}, highlights.map((h) => el("li", { text: h })))
            ])
          : null,
        el("div", {}, [el("p", { className: "label", text: ui.dialogStack }), tagList(project.tags)])
      ]),
      el("div", { className: "btn-row" }, [
        project.release ? externalLink(project.release, "btn btn-accent", [icon("download"), ui.downloadApp]) : null,
        externalLink(project.repo, project.release ? "btn btn-outline" : "btn btn-accent", [icon("code"), ui.viewSource]),
        project.youtube ? externalLink(project.youtube, "btn btn-outline", [icon("youtube"), ui.watchOnYoutube]) : null
      ])
    );
    if (project.release) body.append(el("p", { className: "dialog-release-note", text: ui.releaseNote }));
  }

  /** Open a project; pass the visible list so the arrows can step through it. */
  return function open(project, projects = [project]) {
    list = projects;
    index = Math.max(0, projects.indexOf(project));
    show(project);
    if (!dialog.open) {
      dialog.showModal();
      closeButton.focus();
    }
  };
}
