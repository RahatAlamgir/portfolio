# Rahat Alamgir — Portfolio V2

My portfolio

## Structure

```
index.html                 Empty page shell: one mount point per section
404.html                   Standalone "page not found" page (GitHub Pages serves it automatically)
robots.txt, sitemap.xml    Search engine files (update the URL inside if the site address changes)
admin/                      Private editor at /admin/ (needs a GitHub token with write access to the repo; saves commit to GitHub)
                            Hidden entry from the site: type "admin", or tap the footer copyright 5 times (js/core/admin-link.js)
                            "Assets" tab (js/assets.js): list, upload, replace, rename, delete files in assets/
  js/                       main (entry), editor (screen), fields (forms), uploads (images), github (API), auth, save, state, util
data/
  site.json                Page title, nav, section headings, stats, button/label text, and "effects" (an on/off switch for every animation)
  profile.json             Name, hero text, photo, email, phone, CV, social links
  projects.json            Filters, page size, every project (each may have an icon and a screenshots list)
  ai-projects.json         AI-assisted projects (shown in their own "Built with AI tools" section)
  services.json            "What I do" cards
  skills.json              Languages + skill groups
  education.json           Education list
  learning.json            "Currently learning" strip (topic, detail, progress 0-100)
assets/
  icons.svg                Icon sprite (referenced by name, e.g. "github")
  logo.png (logo and tab icon), profile.jpg, CV, projects/, education/
css/
  main.css                 Imports everything below in order
  base/                    tokens (colours, fonts), reset, layout helpers,
                           motion (animations) and cursor (custom cursor)
  components/              buttons, tags, header, cards, dialog, toast, footer, footer-world, back-to-top
  sections/                hero, stats, learning, projects, ai-projects, videos, services, skills, education, contact
  responsive.css           Breakpoints + reduced motion
js/
  main.js                  Loads the JSON, then renders each part
  core/                    dom helpers, JSON loader, load-error fallback, motion entry point
  motion/                  one file per effect: reveal, glitch, typed text, cursor glow,
                           custom cursor, card tilt, count-up, nav underline, dialog close, secret mini-game,
                           floating cubes, living cube, world toys (machine, well, sign, ball, lamps, chest, bird, campfire, pond), crate (the wooden box: bounces, spins, breaks, burns, and can hit), ufo (can be thrown and broken)...
  components/              header, mobile menu, active nav, dialog, media, project-card, pagination, toast, footer, footer-world (pixel scene; its machine and well are where the floating background cubes come from), back-to-top
  sections/                one renderer per section
```

