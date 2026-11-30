/* Numbers that shape the hidden mini-game (Flappy Cube). Change them here to tune how it feels. */

export const W = 360;          // canvas size (CSS pixels)
export const H = 540;
export const GROUND = 56;      // height of the ground strip at the bottom
export const FLOOR_Y = H - GROUND;

export const CUBE_X = 96;      // the cube stays at this x; the world scrolls past it
export const CUBE_SIZE = 26;
export const GRAVITY = 0.42;   // per frame (at 60 frames a second)
export const FLAP = -7.2;
export const MAX_FALL = 10.5;

export const TOWER_WIDTH = 58;
export const TOWER_SPACING = 205;
export const GAP_START = 162;  // the opening between the towers; it shrinks as your score grows
export const GAP_MIN = 122;
export const SPEED_START = 2.4;
export const SPEED_MAX = 4.4;
export const RAMP_SCORE = 40;  // the score at which speed and gap reach their hardest values
export const MOVING_FROM = 8;  // from this score on, some towers' openings slide up and down
export const UFO_FROM = 10;    // from this score on, a red UFO may fire a laser across the screen

export const GEM_POINTS = 2;
export const SHIELD_EVERY = 9; // about every this many towers there is a shield bubble

// Medals on the game over screen
export const MEDALS = [
  { name: "gold", score: 30, color: "#fbbf24" },
  { name: "silver", score: 15, color: "#cbd5e1" },
  { name: "bronze", score: 5, color: "#d97706" }
];

// One fixed night palette (the whole site is dark now)
export const COLORS = {
  skyTop: "#050816",
  skyMid: "#0a1530",
  skyLow: "#0e2f3f",
  hillFar: "#0b2235",
  hillNear: "#0d2f3b",
  treeDark: "#0d4a49",
  treeLight: "#14746b",
  trunk: "#3b2e22",
  soil: "#1b2230",
  soilLine: "#262f42",
  grass: "#14746b",
  grassTop: "#2dd4bf",
  towerBase: "#1f2a3c",
  towerLine: "#2c3a55",
  accent: "#2dd4bf",
  text: "#f4f5f7",
  muted: "#9aa3b2",
  warm: "#fde68a",
  danger: "#ef4444"
};
