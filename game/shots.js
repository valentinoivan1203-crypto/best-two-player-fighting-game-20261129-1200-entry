// shots.js: the screenshot scenes behind ?shot=title|fight|ko|win. Each scene
// plays the REAL rules forward from a fresh match for a fixed number of steps,
// steered by a scripted input plan (walk in, trade blows, block, special), so
// the frame is what a real game looks like and the same seed always gives the
// same frame. Nothing here is a mock: the match, the fighters, the particles
// and the banners are all the game's own.

import { Game, PHASE } from './game.js';

/** An empty intent (no keys). */
function idle() {
  return { move: 0, jump: false, block: false, punch: false, kick: false, special: false };
}

/** Run the game forward `steps` frames, feeding each frame's intents from `plan`. */
function runSteps(game, steps, plan) {
  for (let i = 0; i < steps; i += 1) {
    const p1 = plan.p1 ? plan.p1(i, game) : idle();
    const p2 = plan.p2 ? plan.p2(i, game) : idle();
    game.step({ p1, p2, menu: { start: false, rematch: false } });
  }
}

/** Walk toward the foe until in range, then attack. A simple scripted pilot. */
function approachAndAttack(move, attackAt, attack) {
  return (i, game) => {
    const me = move === 'p1' ? game.p1 : game.p2;
    const foe = move === 'p1' ? game.p2 : game.p1;
    const it = idle();
    const dist = Math.abs(foe.x - me.x);
    const inRange = dist < (attack === 'special' ? 150 : attack === 'kick' ? 105 : 80);
    if (game.phase !== PHASE.FIGHT) return it;
    if (i < attackAt) {
      it.move = foe.x > me.x ? 1 : -1;
      return it;
    }
    if (!inRange) {
      it.move = foe.x > me.x ? 1 : -1;
      return it;
    }
    // In range: throw the attack on a rhythm, block sometimes.
    const cycle = (i - attackAt) % 48;
    if (cycle === 0) it[attack] = true;
    if (cycle === 24) it.punch = true;
    if (cycle >= 30 && cycle < 40) it.block = true;
    return it;
  };
}

/**
 * Stage the named scene and return the Game to draw. Names: title, fight, ko, win.
 * Any other name is title.
 */
export function stageShot(name) {
  const game = new Game();
  if (name !== 'fight' && name !== 'ko' && name !== 'win') {
    // Title: idle on the title screen (60 steps: the start prompt's blink is on).
    runSteps(game, 60, {});
    return game;
  }

  // Start the match and get to the fight.
  game.startMatch();
  runSteps(game, 75, {}); // intro banner

  if (name === 'fight') {
    // A real mid-fight: both walk in and trade blows for ~4 seconds.
    runSteps(game, 240, {
      p1: approachAndAttack('p1', 10, 'kick'),
      p2: approachAndAttack('p2', 26, 'punch'),
    });
    return game;
  }

  if (name === 'ko') {
    // Wear Bram down to a sliver, then Kira lands the finishing kick.
    game.p2.hp = 9;
    runSteps(game, 200, {
      p1: approachAndAttack('p1', 8, 'kick'),
      p2: (i) => {
        const it = idle();
        if (i > 60 && i < 120) it.block = true;
        return it;
      },
    });
    // Step a few frames into the K.O. banner so it reads in the shot.
    runSteps(game, 26, {});
    return game;
  }

  // win: play out a full match — Kira takes round 1, then round 2 — by script.
  game.p2.hp = 9;
  runSteps(game, 200, {
    p1: approachAndAttack('p1', 8, 'kick'),
    p2: (i) => {
      const it = idle();
      if (i > 60 && i < 120) it.block = true;
      return it;
    },
  });
  // Round end -> round 2 intro -> fight again.
  runSteps(game, 160, {});
  runSteps(game, 75, {});
  game.p2.hp = 9;
  game.p1.meter = 100; // a full meter, so the scripted special can actually fire
  runSteps(game, 200, {
    p1: approachAndAttack('p1', 8, 'special'),
    p2: (i) => {
      const it = idle();
      if (i > 40 && i < 100) it.block = true;
      return it;
    },
  });
  // Through the round end into the match-end screen.
  runSteps(game, 170, {});
  return game;
}
