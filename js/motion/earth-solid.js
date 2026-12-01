/* The EARTH cube's big body is solid (living-cube.js makes it grow). While it is big:
   - it is a platform: cubes, the box, the ball, the machines and the UFOs land on top of it and stay there. It is a real
     ".platform" element (hidden), so everything that already knows about platforms finds it after a "platforms-changed" event;
   - it is a wall: cubes, the box and the ball cannot walk or roll through it (stage.earthPush tells them where to stand instead).
   Style: css/components/footer-world.css (.earth-solid). */

import { GROUND } from "../components/footer-world.js";

const announce = () => dispatchEvent(new Event("platforms-changed")); // every part of the world measures the platforms again

/** Puts the solid body in the scene: `left` and `width` in scene px, `height` above the ground. Returns the function that takes it away. */
export function raiseEarth(stage, { left, width, height }) {
  const node = document.createElement("span");
  node.className = "platform earth-solid";
  node.dataset.top = String(height);
  node.style.cssText = `left:${left}px;width:${width}px;bottom:${GROUND}px;height:${height}px`;
  stage.append(node);
  stage.earth = { left, right: left + width, top: height };
  announce();
  return () => { node.remove(); stage.earth = null; announce(); };
}

/** Gives the stage the wall check: where should a thing at `left` (width `size`, feet at `height`) stand? `null` = it is not in the way. */
export function installEarthWall(stage) {
  stage.earth = null;
  stage.earthPush = (left, size, height) => {
    const e = stage.earth;
    if (!e || height >= e.top - 4 || left + size <= e.left || left >= e.right) return null;
    return left + size / 2 < (e.left + e.right) / 2 ? e.left - size : e.right;
  };
}
