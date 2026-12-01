/* The little bar of controls under the footer world's ground, centred: the sound button and the cube spawn menu both sit in it.
   `controlBar(world)` makes the bar the first time and gives the same one back afterwards. Style: css/components/footer-world.css. */

export function controlBar(world) {
  let bar = world.nextElementSibling;
  if (!bar?.classList.contains("world-controls")) {
    bar = document.createElement("div");
    bar.className = "world-controls";
    world.after(bar);
  }
  return bar;
}
