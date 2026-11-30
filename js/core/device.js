/* What counts as a phone (or other touch-first device) for the effects.
   Keep the same query in the `@media` rules of css/components/footer-world.css and css/base/effects-off.css. */

export const PHONE_QUERY = "(max-width: 640px), (hover: none) and (pointer: coarse)";
export const isPhone = () => matchMedia(PHONE_QUERY).matches;
