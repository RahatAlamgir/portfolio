/* Entry point: load the JSON content, then render each part of the page. */

import { $ } from "./core/dom.js";
import { loadContent } from "./core/data.js";
import { renderLoadError } from "./core/load-error.js";
import { initMotion, applyEffectFlags } from "./core/motion.js";
import { setupAdminLink } from "./core/admin-link.js";

import { renderHeader } from "./components/header.js";
import { renderFooter } from "./components/footer.js";
import { renderBackToTop } from "./components/back-to-top.js";
import { createProjectDialog } from "./components/dialog.js";

import { renderHero } from "./sections/hero.js";
import { renderStats } from "./sections/stats.js";
import { renderLearning } from "./sections/learning.js";
import { renderProjects } from "./sections/projects.js";
import { renderAiProjects } from "./sections/ai-projects.js";
import { renderGithub } from "./sections/github.js";
import { renderVideos } from "./sections/videos.js";
import { renderServices } from "./sections/services.js";
import { renderSkills } from "./sections/skills.js";
import { renderEducation } from "./sections/education.js";
import { renderContact } from "./sections/contact.js";

function applyMeta({ meta, ui }) {
  document.title = meta.title;
  $('meta[name="description"]').setAttribute("content", meta.description);
  $("#skip-link").textContent = ui.skipLink;
}

async function start() {
  let content;
  try {
    content = await loadContent();
  } catch (error) {
    renderLoadError(error);
    return;
  }

  applyEffectFlags(content.site.effects); // before anything renders
  applyMeta(content.site);
  renderHeader($("#site-header"), content);

  const openDialog = createProjectDialog($("#project-dialog"), content.site.ui);

  renderHero($("#top"), content);
  renderStats($("#stats"), content);
  renderProjects($("#work"), content, openDialog);
  renderAiProjects($("#ai-work"), content, openDialog);
  renderVideos($("#videos"), content);
  renderServices($("#services"), content);
  renderSkills($("#skills"), content);
  renderLearning($("#learning"), content);
  renderEducation($("#education"), content);
  renderContact($("#contact"), content);
  renderFooter($("#site-footer"), content);
  renderBackToTop(content.site);

  document.body.classList.add("is-ready");
  initMotion(content.site, content.profile, { cube: content.cube, ufo: content.ufo });
  setupAdminLink();

  // Live data from an outside service: loads in the background and
  // stays hidden if the service is unavailable.
  renderGithub($("#github"), content);

  // Content was rendered after load, so re-apply a #hash link (e.g. /#contact)
  if (location.hash) document.querySelector(location.hash)?.scrollIntoView();
}

start();
