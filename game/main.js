// main.js: boot and the game loop. Reads ?shot=<name> to stage a screenshot
// scene (title, fight, ko, win) instead of the title screen; otherwise runs
// the live game at a fixed 60fps step, with hit/block/KO sounds on events.
// One clear job: wiring the pieces together and pumping frames.

import { Game, PHASE } from './game.js';
import { Input } from './input.js';
import { Renderer } from './render.js';
import { Sound } from './audio.js';
import { stageShot } from './shots.js';
import { VIEW_H, VIEW_W } from './config.js';

const canvas = document.getElementById('game');
canvas.width = VIEW_W;
canvas.height = VIEW_H;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const status = document.getElementById('status');

if (shot) {
  // Screenshot mode: stage the scene once and draw exactly one frame.
  const game = stageShot(shot);
  const renderer = new Renderer(canvas);
  renderer.draw(game.view());
  status.textContent = `Emberfist screenshot scene: ${shot}.`;
  // Tell automation the frame is ready (used by the screenshot script).
  document.title = `EMBERFIST — shot ${shot}`;
  window.__shotReady = true;
} else {
  const game = new Game();
  const input = new Input(canvas);
  const renderer = new Renderer(canvas);
  const sound = new Sound();

  // Unlock audio on the first gesture.
  window.addEventListener('keydown', () => sound.unlock(), { once: true });
  canvas.addEventListener('mousedown', () => sound.unlock(), { once: true });

  const STEP = 1000 / 60;
  let acc = 0;
  let last = performance.now();

  function frame(now) {
    requestAnimationFrame(frame);
    acc += Math.min(100, now - last);
    last = now;
    // Read the intents once per animation frame, run the fixed steps with
    // them, then clear the edge-triggered presses (consume) so a single
    // keypress fires exactly one attack.
    const intents = {
      p1: input.playerIntent('p1'),
      p2: input.playerIntent('p2'),
      menu: input.menuIntent(),
    };
    let steps = 0;
    while (acc >= STEP && steps < 4) {
      acc -= STEP;
      steps += 1;
      const before = { phase: game.phase, p1hp: game.p1.hp, p2hp: game.p2.hp };
      game.step(intents);
      // Sounds on the events that matter.
      if (game.phase === PHASE.FIGHT) {
        if (game.p1.hp < before.p1hp || game.p2.hp < before.p2hp) {
          const heavy = Math.abs(game.p1.hp - before.p1hp) >= 12 || Math.abs(game.p2.hp - before.p2hp) >= 12;
          if (heavy) sound.heavyHit();
          else sound.hit();
        }
      }
      if (before.phase !== game.phase) {
        if (game.phase === PHASE.FIGHT) sound.round();
        if (game.banner === 'K.O.!') sound.ko();
        if (game.phase === PHASE.MATCH_END) sound.ko();
      }
    }
    input.consume();
    renderer.draw(game.view());
    // Screen-reader status line.
    const text = game.phase === PHASE.FIGHT
      ? `Round ${game.round}. ${game.p1.def.name} ${game.p1.hp} health, ${game.p2.def.name} ${game.p2.hp} health, ${game.timerSeconds} seconds left.`
      : game.phase === PHASE.MATCH_END
        ? `${game.winner ? game.winner.def.name : 'Nobody'} wins the match. Press R for a rematch.`
        : game.phase === PHASE.TITLE
          ? 'Emberfist. A two-player fighting game. Press Enter to fight.'
          : game.banner;
    if (status.textContent !== text) status.textContent = text;
  }
  requestAnimationFrame(frame);
}
