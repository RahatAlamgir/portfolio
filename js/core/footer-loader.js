/* Loads the footer world only when the footer is about to be seen. The cubes, the box, the ball, the weapons, the machines, the
   spawn menu and the sound button (and the CSS of the machines) are the biggest part of the site's code, and nobody needs them
   while the footer is far away. The footer's markup itself is already in the page; this only brings it to life.

   The UFOs and the floating cubes are not here: they live all over the page (see js/core/motion.js).
   If the teal UFO projects its hologram cube before the footer was ever seen, the footer world is loaded first and the cube
   is projected right after. */

const AHEAD = "900px 0px"; // start loading this far before the footer comes into view

/** `on(name)` says whether an effect is switched on (data/site.json → effects). */
export function lazyFooterWorld({ on, site, settings }) {
  const world = document.querySelector(".pet-world");
  if (!world) return;
  let started = null;
  let ready = false;

  const addCss = (name) => {
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = new URL(`css/components/${name}.css`, document.baseURI).href;
    document.head.append(link);
  };

  const early = (e) => { // the UFO wants the hologram cube, but the footer world is not here yet
    if (ready) return;
    const detail = e.detail;
    start().then(() => dispatchEvent(new CustomEvent("hologram-cube", { detail })));
  };
  addEventListener("hologram-cube", early);

  function start() {
    if (started) return started;
    started = (async () => {
      if (on("weapons")) addCss("weapons");
      if (on("shieldDome")) addCss("shield-dome");
      if (on("arcade")) addCss("arcade");
      if (on("livingCube")) addCss("robot-cube");
      const [living, toys, sound, weapons, dome, arcade] = await Promise.all([
        on("livingCube") ? import("../motion/living-cube.js") : null,
        on("worldToys") ? import("../motion/world-toys.js") : null,
        on("worldSound") ? import("../motion/world-sound.js") : null,
        on("weapons") ? import("../motion/weapons.js") : null,
        on("shieldDome") ? import("../motion/shield-dome.js") : null,
        on("arcade") ? import("../motion/arcade.js") : null
      ]);
      living?.setupLivingCube(settings.cube);
      toys?.setupWorldToys();
      weapons?.setupWeapons(settings.ufo?.weapons);       // what a broken blue UFO drops
      arcade?.setupArcade(site.ui.game, settings.ufo?.arcade); // what a broken red UFO leaves behind
      dome?.setupShieldDome(settings.ufo?.shield);        // the machine the teal UFO drops
      sound?.setupWorldSound(world, site.footer);          // sound stays off until the visitor switches it on
      ready = true;
      removeEventListener("hologram-cube", early);
    })();
    return started;
  }

  const watcher = new IntersectionObserver((entries) => {
    if (!entries.some((entry) => entry.isIntersecting)) return;
    watcher.disconnect();
    start();
  }, { rootMargin: AHEAD });
  watcher.observe(world);
}
