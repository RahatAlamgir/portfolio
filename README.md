# Rahat Alamgir — Portfolio V2

My portfolio webside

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
  (no main.css: index.html links every stylesheet below in order, so the browser loads them all at once)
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
                           floating cubes, living cubes (more arrive over time, five at most; a killed cube is replaced by a random kind; each colour has its own character: white normal, teal teleports, red avoids, yellow talks, purple runs and jumps high, green makes a shield that comes back after a minute; blue is psychic and lifts and moves the box, the ball and other cubes with its mind; cubes do not push each other; a see-through hologram cube (made by the teal UFO) shows "AI" and "R" on its face and vanishes after a minute; each leaves its own trail when carried or thrown: white pixels, teal glitch, red fire, yellow sparkles, purple smoke, green sparks), world toys (machine, well, sign, ball, lamps, chest, bird, campfire, pond), crate (the wooden box: bounces, spins, breaks, burns, and can hit), ufo (three kinds: teal shows holograms anywhere on the page and, rarely, carries, drops or takes a cube in the footer; blue stuns and red kills a cube in the footer; all can be thrown and broken; a broken red UFO leaves a red arcade machine (arcade.js: click it for the hidden game, drag it, a hard drop breaks it, one at a time); a broken blue UFO drops a weapon, see weapons.js: a ray turret (shoots a UFO that comes close, one use) or a machine turret (click it to fire one burst); both draggable. A broken teal UFO drops a shield bubble machine (shield-dome.js, teal like the UFO that drops it): cubes inside its dome cannot be attacked by a UFO, for 30 seconds; it can be dragged and thrown and the dome goes with it, and all scroll with the page; settings and hologram texts in data/ufo.json; cube settings and comments in data/cube.json), world-sound (footer sound effects, off until switched on), performance-guard (watches the frame rate; on a slow page it switches to lite mode, see css/base/lite.css; force it with ?lite in the address)...
  components/              header, mobile menu, active nav, dialog, media, project-card, pagination, toast, footer, footer-world (pixel scene; its machine and well are where the floating background cubes come from), back-to-top
  sections/                one renderer per section
  audio/                   engine.js: tiny Web Audio sound maker (beeps and noise) shared by the game and the footer world
  game/                    the hidden mini-game "Flappy Cube", one small file per job:
                           game (the loop and rules), config (all the numbers), scenery (night sky, hills, trees),
                           cube (the player), towers (obstacles), pickups (gems, shields), ufo (the red UFO and its laser),
                           particles, hud (score, start and game over screens, medals), sound (effects made with Web Audio), draw-utils, storage (best score).
                           The overlay window around it is js/motion/mini-game.js.
```



- Red cube: a hidden angry meter (data/cube.json → personality.red.anger). When it is full it sometimes super charges at a cube (stuns it), the UFO (knocks it about, never breaks it), the box or the ball.
- Yellow cube: sometimes does a spin jump, and sometimes spins while you carry it (personality.yellow.spinJump / dragSpin).

- Earth cube (cracked grey-brown stone): every 6 to 10 seconds it grows three times bigger for a few seconds (data/cube.json → personality.earth). Big, it cannot move, be picked up, stunned or killed; cubes cannot walk through it, and things dropped on it stay on top (js/motion/earth-solid.js).

- Magma cube (dark red with glowing lava): dies in water (steam), sets the wooden box on fire when it touches it, and a red cube that super charges it is stunned instead.

- Ghost cube (js/motion/ghost-cube.js, data/cube.json → ghost): floats through everything, shows up at random and leaves after about 10 seconds. It cannot be killed; grabbing it banishes it. Sometimes it possesses another cube, which then flies around until the ghost lowers it again (or you grab it).

- Magma cube overheats now and then (data/cube.json → personality.magma.overheat): the eyes turn red, it shakes, then it blasts and stuns every cube close by.

- Magma overheating has two steps: red eyes for 6 s (it moves as usual, and water cools it down instead of killing it), then 3.5 s of shaking, then the blast.

## Loading and pausing (speed)

- The footer world (cubes, box, ball, weapons, machines, spawn menu, sound button and the machines' CSS) is only downloaded when the
  footer is about 900 px from the screen: `js/core/footer-loader.js`. Its timers (cube arrivals) count from that moment.
  The UFOs and the floating cubes live all over the page, so they still start when the browser is idle (`js/core/motion.js`).
  A UFO treats the footer as absent until the footer world has loaded.
- When the project details or the mini-game are open (or the tab is hidden), the cubes, UFOs, floating cubes and the world's
  sounds stand still and use no CPU: `js/motion/world-pause.js` (every loop asks `worldIdle()`) and `css/base/paused.css`.

- Robot cube (`css/components/robot-cube.css`, parts added in `js/motion/living-cube.js`): rolls on tank treads (no steps), jumps on a spring, has an antenna, and breaks apart when it is dropped from a very high place (`personality.robot.breakFall`, 230 px; a drop of about 120 px only stuns it in `data/cube.json`).
