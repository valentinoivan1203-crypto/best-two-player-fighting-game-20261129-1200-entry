// EMBERFIST — two-player fighting game.
// config.js: every constant that shapes the game — arena, fighters, move data, RNG.
// One clear job: the numbers. Nothing here draws or reads input.

export const VIEW_W = 1280;
export const VIEW_H = 720;
export const GROUND_Y = 620;
export const ARENA_LEFT = 70;
export const ARENA_RIGHT = 1210;
export const ROUND_TIME = 60; // seconds per round
export const ROUNDS_TO_WIN = 2; // first to 2 round wins takes the match
export const METER_MAX = 100;
export const GRAVITY = 0.7;
export const JUMP_VEL = -13.5;

/** A tiny seeded RNG (mulberry32) so screenshot scenes are deterministic. */
export function makeRng(seed) {
  let a = seed >>> 0;
  return function rng() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Move data, in frames at 60fps. startup = frames before the hitbox turns on,
 * active = frames the hitbox is live, recovery = frames after it turns off.
 * range = reach in front of the fighter's centre, dmg = health lost on a clean
 * hit, chip = health lost through a block, hitstop = frozen frames on a hit.
 */
export const MOVES = {
  kira: {
    punch: { startup: 4, active: 3, recovery: 7, range: 62, dmg: 5, chip: 1, hitstun: 10, blockstun: 6, push: 4, hitstop: 3, height: 34 },
    kick: { startup: 8, active: 4, recovery: 13, range: 88, dmg: 9, chip: 2, hitstun: 14, blockstun: 8, push: 8, hitstop: 5, height: 30 },
    special: { startup: 10, active: 8, recovery: 18, range: 130, dmg: 16, chip: 3, hitstun: 20, blockstun: 10, push: 14, hitstop: 7, height: 40, dash: 9 },
  },
  bram: {
    punch: { startup: 6, active: 3, recovery: 10, range: 66, dmg: 7, chip: 1, hitstun: 12, blockstun: 7, push: 6, hitstop: 4, height: 36 },
    kick: { startup: 11, active: 5, recovery: 17, range: 100, dmg: 12, chip: 2, hitstun: 18, blockstun: 10, push: 12, hitstop: 6, height: 32 },
    special: { startup: 15, active: 6, recovery: 24, range: 110, dmg: 20, chip: 4, hitstun: 24, blockstun: 12, push: 18, hitstop: 8, height: 46, dash: 6 },
  },
};

/** Fighter definitions: the two original characters. */
export const FIGHTERS = {
  kira: {
    id: 'kira',
    name: 'KIRA',
    title: 'the Ember Fox',
    body: '#e8641e', // fox orange
    dark: '#a83c08',
    light: '#ffb347',
    accent: '#ffd23e',
    height: 205,
    width: 76,
    walkSpeed: 4.2,
    jumpVel: JUMP_VEL,
    hp: 100,
  },
  bram: {
    id: 'bram',
    name: 'BRAM',
    title: 'the Stone Bear',
    body: '#5b7fa6', // slate blue
    dark: '#33475e',
    light: '#9fc3e8',
    accent: '#7fe0c3',
    height: 240,
    width: 106,
    walkSpeed: 3.0,
    jumpVel: JUMP_VEL - 1,
    hp: 100,
  },
};

/** Keys for each player. P1 left hand, P2 right hand (arrows). */
export const KEYS = {
  p1: { left: 'KeyA', right: 'KeyD', jump: 'KeyW', block: 'KeyS', punch: 'KeyF', kick: 'KeyG', special: 'KeyH' },
  p2: { left: 'ArrowLeft', right: 'ArrowRight', jump: 'ArrowUp', block: 'ArrowDown', punch: 'KeyK', kick: 'KeyL', special: 'KeyM' },
};

/** Colours for the stage and HUD. */
export const COLORS = {
  skyTop: '#1b2340',
  skyMid: '#3b2a55',
  skyBot: '#7a3b4d',
  moon: '#f5e9c8',
  moonGlow: 'rgba(245,233,200,0.25)',
  far: '#241c38',
  near: '#2e2447',
  floor: '#3a2f52',
  floorEdge: '#57437a',
  floorLine: '#6b5594',
  hudBg: 'rgba(10,10,18,0.72)',
  hudBorder: '#8a7bb8',
  hpFull: '#7ee081',
  hpMid: '#ffc93e',
  hpLow: '#ff5a4e',
  hpBack: '#2a1e2e',
  meter: '#ffb347',
  meterFull: '#ffd23e',
  text: '#f5eefc',
  dim: '#b9a8d6',
  ko: '#ffcf3e',
};
