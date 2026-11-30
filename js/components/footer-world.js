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
const TREES = [{ left: 27, size: 1.1 }, { left: 55, size: 0.9 }, { left: 79, size: 1.2 }];
const BUSHES = [{ left: 17 }, { left: 70 }];
const FLOWERS = [{ left: 11 }, { left: 22 }, { left: 47 }, { left: 62 }, { left: 74 }, { left: 97 }];
const ROCKS = [{ left: 51 }, { left: 94 }];
// Special objects: the floating cubes in the page background come out of each one (from its `.mouth`, see js/motion/floating-cubes.js)
const MACHINE_LEFT = 33;
const WELL_LEFT = 88;
// Things to play with (js/motion/world-toys.js): a sign that talks, and a ball.
// The trampoline sits where no platform is above it: the cube and the ball bounce high on it (js/motion/living-cube.js)
const TRAMPOLINE_LEFT = 3;
const SIGN_LEFT = 10;
const BALL_LEFT = 43;
const CLOUDS = [{ top: 14, delay: -8, size: 1 }, { top: 40, delay: -38, size: 0.7 }];

const at = (className, props, children = []) => {
  const node = el("span", { className }, children);
  for (const [key, value] of Object.entries(props)) node.style.setProperty(key, value);
  return node;
};

/** `text` is site.footer: the labels for the clickable objects (cubeLabel, machineLabel, wellLabel, signLabel, ballLabel). */
export function createFooterWorld(text) {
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

  const stage = el("div", { className: "pet-stage" }, [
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
    at("trampoline", { left: `${TRAMPOLINE_LEFT}%` }),
    at("sign", { left: `${SIGN_LEFT}%` }, [
      el("span", { className: "s-post" }),
      el("span", { className: "s-board" }, [el("span", { className: "s-line" }), el("span", { className: "s-line short" })])
    ]),
    el("span", { className: "sign-bubble", hidden: true }),
    ...platforms,
    el("span", { className: "world-ground" }),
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
      el("span", { className: "pet-bubble", hidden: true, "aria-hidden": "true" }) // what the cube says now and then
    ])
  ]);

  const button = (selector, label) => {
    const node = stage.querySelector(selector);
    node.setAttribute("role", "button");
    node.setAttribute("tabindex", "0");
    node.setAttribute("aria-label", label);
  };
  stage.querySelector(".pet").dataset.comments = JSON.stringify(text.cubeComments || {}); // what the cube says, by situation
  stage.querySelector(".sign").dataset.lines = JSON.stringify(text.signTexts || []); // what the sign says, one line per click
  button(".machine", text.machineLabel);
  button(".well", text.wellLabel);
  button(".sign", text.signLabel);
  button(".ball", text.ballLabel);

  return el("div", { className: "pet-world" }, [stage]);
}

/** Stretch the world to the full window width and shrink it on narrow screens (everything scales together).
    Call after the footer is in the page and again on resize. */
export function layoutFooterWorld(world) {
  const stage = world.firstElementChild;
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
