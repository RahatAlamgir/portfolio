/* The little pixel world in the footer: ground, floating platforms, trees, bushes, flowers, clouds and the cube.
   This file only builds the scenery (so it is also there for visitors without motion).
   js/motion/living-cube.js makes the cube walk and jump around it. */

import { el } from "../core/dom.js";

export const GROUND = 14;         // px, height of the ground strip (keep in sync with --ground in footer.css)
export const PLATFORM_THICK = 12; // px, height of a platform
const STAGE_HEIGHT = 200;         // px, height of the scene when drawn at full size
const DESIGN_WIDTH = 640;         // px, the narrowest the scene is drawn; narrower screens shrink it instead

// Platforms: `left` in % plus `offset` px (so a platform can sit right next to its neighbour on any screen),
// `width` in px, `top` = height of the walking surface above the ground (px).
// Low platforms (top 64) leave room for the 39 px cube to walk underneath. A high platform (top 120) starts just
// before its low neighbour ends, so the cube can climb: ground -> low -> high.
const PLATFORMS = [
  { left: 14, offset: 0, width: 110, top: 64 },
  { left: 14, offset: 104, width: 120, top: 120 },
  { left: 48, offset: 0, width: 100, top: 64 },
  { left: 62, offset: 0, width: 120, top: 120 },
  { left: 62, offset: 114, width: 100, top: 64 }
];

// Scenery on the ground, `left` in %. `size` scales the pixel unit.
const TREES = [{ left: 27, size: 1.4 }, { left: 61, size: 1.1 }, { left: 79, size: 1.35 }];
const BUSHES = [{ left: 17 }, { left: 70 }];
const FLOWERS = [{ left: 11 }, { left: 29 }, { left: 38 }, { left: 58 }, { left: 74 }, { left: 97 }];
const ROCKS = [{ left: 36 }, { left: 94 }];
// Special objects: the floating cubes in the page background come out of each one (from its `.mouth`, see js/motion/floating-cubes.js)
const MACHINE_LEFT = 33;
const WELL_LEFT = 88;
// Things to play with (js/motion/world-toys.js): a sign that talks, and a ball.
// The trampoline sits where no platform is above it: the cube and the ball bounce high on it (js/motion/living-cube.js)
const TRAMPOLINE_LEFT = 3;
const SIGN_LEFT = 10;
const BALL_LEFT = 43;
// More things: lamp posts switch the whole scene to night; a hut sits on a platform; a treasure chest holds the CV;
// a bird sits in a tree; birds fly by. The sky is always night (stars, moon); the lamps switch the lights and the fireflies.
const LAMPS = [{ left: 20 }, { left: 67 }];
// A campfire (click it to put it out or light it again) and a pond with a fish that jumps
const FIRE_PLATFORM = PLATFORMS[2]; // the campfire burns on the middle low platform
const CRATE_LEFT = 73.5; // a wooden box you can push, drag and throw
const POND_LEFT = 44.5;
const STARS = [[6, 14], [13, 38], [21, 10], [29, 30], [37, 12], [46, 36], [54, 9], [63, 26], [71, 14], [79, 40], [86, 11], [93, 30], [17, 52], [58, 48]];
const FIREFLIES = [{ left: 15, bottom: 34 }, { left: 28, bottom: 52 }, { left: 41, bottom: 30 }, { left: 52, bottom: 60 }, { left: 68, bottom: 40 }, { left: 77, bottom: 70 }, { left: 90, bottom: 36 }];
const CLOUDS = [{ top: 14, delay: -8, size: 1 }, { top: 40, delay: -38, size: 0.7 }];

const at = (className, props, children = []) => {
  const node = el("span", { className }, children);
  for (const [key, value] of Object.entries(props)) node.style.setProperty(key, value);
  return node;
};

/** `text` is site.footer: the labels for the clickable objects (cubeLabel, machineLabel, wellLabel, signLabel, ballLabel,
    lampLabel, chestLabel, birdLabel, cvLabel). `cvUrl` is where the treasure chest's CV link goes. */
export function createFooterWorld(text, cvUrl) {
  const platforms = PLATFORMS.map((p) => {
    const node = at("platform", {
      left: `calc(${p.left}% + ${p.offset}px)`,
      width: `${p.width}px`,
      bottom: `${GROUND + p.top - PLATFORM_THICK}px`
    });
    node.dataset.top = String(p.top);
    return node;
  });

  const trees = TREES.map((t) => at("tree", { left: `${t.left}%`, "--s": String(t.size) }, [
    el("span", { className: "tree-crown c1" }),
    el("span", { className: "tree-crown c2" }),
    el("span", { className: "tree-crown c3" }),
    el("span", { className: "tree-trunk" })
  ]));

  // A hut on the high left platform, a treasure chest (with the CV) on the high right one, a bird in the middle tree
  platforms[1].append(
    el("span", { className: "hut" }, [
      el("span", { className: "h-smoke" }, [el("span"), el("span"), el("span")]),
      el("span", { className: "h-chimney" }),
      el("span", { className: "h-roof" }),
      el("span", { className: "h-body" }),
      el("span", { className: "h-window" }),
      el("span", { className: "h-door" })
    ])
  );
  platforms[3].append(
    el("span", { className: "chest" }, [
      el("span", { className: "c-box" }),
      el("span", { className: "c-lid" }),
      el("span", { className: "c-lock" }),
      el("a", { className: "chest-link", href: cvUrl, target: "_blank", rel: "noopener", hidden: true, text: text.cvLabel })
    ])
  );
  trees[1].append(el("span", { className: "bird perched" }, [el("span", { className: "b-beak" })]));

  const stage = el("div", { className: "pet-stage" }, [
    ...STARS.map(([left, top], i) => at("star", { left: `${left}%`, top: `${top}px`, "animation-delay": `${(i % 5) * -0.7}s` })),
    at("moon", {}),
    at("bird fly f1", {}),
    at("bird fly f2", {}),
    ...CLOUDS.map((c) => at("cloud", { top: `${c.top}px`, "--s": String(c.size), "animation-delay": `${c.delay}s` })),
    ...trees,
    ...BUSHES.map((b) => at("bush", { left: `${b.left}%` })),
    ...FLOWERS.map((f) => at("flower", { left: `${f.left}%` })),
    ...ROCKS.map((r) => at("rock", { left: `${r.left}%` })),
    at("source machine", { left: `${MACHINE_LEFT}%`, }, [
      el("span", { className: "m-chimney" }),
      el("span", { className: "m-body" }),
      el("span", { className: "m-light l1" }),
      el("span", { className: "m-light l2" }),
      el("span", { className: "mouth" })
    ]),
    at("source well", { left: `${WELL_LEFT}%` }, [
      el("span", { className: "w-post p1" }),
      el("span", { className: "w-post p2" }),
      el("span", { className: "w-roof" }),
      el("span", { className: "w-base" }),
      el("span", { className: "w-water" }),
      el("span", { className: "mouth" })
    ]),
    ...FIREFLIES.map((f, i) => at("firefly", { left: `${f.left}%`, bottom: `${GROUND + f.bottom}px`, "animation-delay": `${i * -1.3}s`, "--dx": `${(i % 2 ? 1 : -1) * (10 + i * 3)}px`, "--dy": `${-(8 + (i % 3) * 7)}px` })),
    ...LAMPS.map((l) => at("lamp", { left: `${l.left}%` }, [
      el("span", { className: "l-glow" }),
      el("span", { className: "l-post" }),
      el("span", { className: "l-head" })
    ])),
    // The water in front of the cube: the part of the cube that is under the surface looks wet
    at("pond-front", { left: `${POND_LEFT}%` }),
    el("span", { className: "crate", style: `left:${CRATE_LEFT}%` }),
    at("fire", { left: `calc(${FIRE_PLATFORM.left}% + ${FIRE_PLATFORM.offset + FIRE_PLATFORM.width / 2 - 12}px)`, bottom: `${GROUND + FIRE_PLATFORM.top}px` }, [
      el("span", { className: "f-glow" }),
      el("span", { className: "f-log a" }),
      el("span", { className: "f-log b" }),
      el("span", { className: "f-flame" }),
      el("span", { className: "f-spark s1" }),
      el("span", { className: "f-spark s2" }),
      el("span", { className: "f-smoke" }, [el("span"), el("span"), el("span")])
    ]),
    at("trampoline", { left: `${TRAMPOLINE_LEFT}%` }),
    at("sign", { left: `${SIGN_LEFT}%` }, [
      el("span", { className: "s-post" }),
      el("span", { className: "s-board" }, [el("span", { className: "s-line" }), el("span", { className: "s-line short" })])
    ]),
    el("span", { className: "sign-bubble", hidden: true }),
    ...platforms,
    el("span", { className: "world-ground" }),
    at("pond", { left: `${POND_LEFT}%` }, [
      el("span", { className: "p-reed r1" }),
      el("span", { className: "p-reed r2" }),
      el("span", { className: "p-glint" }),
      el("span", { className: "p-ripple" }),
      el("span", { className: "p-fish" })
    ]),
    at("ball", { left: `${BALL_LEFT}%` }),
    // The cube: the button area follows it around; the cube itself squashes when it lands
    el("button", { type: "button", className: "pet", "aria-label": text.cubeLabel }, [
      el("span", { className: "pet-bob" }, [
        el("span", { className: "pet-cube" }, [
          el("span", { className: "pet-eye" }),
          el("span", { className: "pet-eye" })
        ]),
        el("span", { className: "pet-stars" }, [el("span"), el("span"), el("span")]) // shown when it is stunned
      ]),
      el("span", { className: "pet-shield", "aria-hidden": "true" }), // the bubble the green cube can make
      el("span", { className: "pet-bubble", hidden: true, "aria-hidden": "true" }) // what the cube says now and then
    ])
  ]);

  const button = (selector, label) => {
    const node = stage.querySelector(selector);
    node.setAttribute("role", "button");
    node.setAttribute("tabindex", "0");
    node.setAttribute("aria-label", label);
  };
  stage.querySelector(".sign").dataset.lines = JSON.stringify(text.signTexts || []); // what the sign says, one line per click
  button(".machine", text.machineLabel);
  button(".well", text.wellLabel);
  button(".sign", text.signLabel);
  button(".ball", text.ballLabel);
  for (const lamp of stage.querySelectorAll(".lamp")) { lamp.setAttribute("role", "button"); lamp.setAttribute("tabindex", "0"); lamp.setAttribute("aria-label", text.lampLabel); lamp.setAttribute("aria-pressed", "true"); }
  button(".h-window", text.lampLabel);
  button(".chest", text.chestLabel);
  button(".crate", text.crateLabel);
  button(".fire", text.fireLabel);
  stage.querySelector(".fire").setAttribute("aria-pressed", "true");
  button(".pond", text.pondLabel);
  button(".bird.perched", text.birdLabel);

  // The night sky: a dark blue wash behind the page that fades out towards the top, so it blends with the background
  return el("div", { className: "pet-world is-lit" }, [el("span", { className: "night-sky", "aria-hidden": "true" }), stage]);
}

/** Stretch the world to the full window width and shrink it on narrow screens (everything scales together).
    Call after the footer is in the page and again on resize. */
export function layoutFooterWorld(world) {
  const stage = world.querySelector(".pet-stage");
  const footer = world.parentElement;
  if (!stage || !footer) return;

  const viewport = document.documentElement.clientWidth; // without the scrollbar
  const scale = Math.min(1, viewport / DESIGN_WIDTH);
  const contentLeft = footer.getBoundingClientRect().left + parseFloat(getComputedStyle(footer).paddingLeft);

  world.style.width = `${viewport}px`;
  world.style.height = `${STAGE_HEIGHT * scale}px`;
  world.style.marginLeft = `${-contentLeft}px`; // the ground touches the left and right edge of the window
  stage.style.width = `${viewport / scale}px`;
  stage.style.setProperty("--k", String(scale));
  stage.style.setProperty("--stage-w", `${viewport / scale}px`);
}
