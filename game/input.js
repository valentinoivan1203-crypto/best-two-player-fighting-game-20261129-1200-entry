// input.js: keyboard and mouse. One clear job: turn raw events into per-player
// intents (move -1/0/1, jump, block, punch, kick, special) plus the menu keys
// (Enter to start, R to rematch). It knows nothing about the fight itself.

import { KEYS } from './config.js';

export class Input {
  constructor(canvas) {
    this.keys = new Set(); // currently held physical codes
    this.pressed = new Set(); // codes pressed since the last read (edge-triggered)
    this.mouse = { x: 0, y: 0, clicked: false };
    this._onKeyDown = (e) => {
      if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space'].includes(e.code)) e.preventDefault();
      if (!e.repeat) this.pressed.add(e.code);
      this.keys.add(e.code);
    };
    this._onKeyUp = (e) => this.keys.delete(e.code);
    this._onBlur = () => { this.keys.clear(); this.pressed.clear(); };
    this._onMouseMove = (e) => {
      const r = canvas.getBoundingClientRect();
      this.mouse.x = (e.clientX - r.left) * (canvas.width / r.width);
      this.mouse.y = (e.clientY - r.top) * (canvas.height / r.height);
    };
    this._onMouseDown = (e) => {
      this._onMouseMove(e);
      this.mouse.clicked = true;
    };
    window.addEventListener('keydown', this._onKeyDown);
    window.addEventListener('keyup', this._onKeyUp);
    window.addEventListener('blur', this._onBlur);
    canvas.addEventListener('mousemove', this._onMouseMove);
    canvas.addEventListener('mousedown', this._onMouseDown);
  }

  /** Was this code pressed since the last read? (Edge-triggered, for attacks.) */
  wasPressed(code) { return this.pressed.has(code); }

  /** Is this code held right now? */
  held(code) { return this.keys.has(code); }

  /** Read and clear the edge-triggered presses and the mouse click. Call once per frame. */
  consume() {
    const out = { pressed: this.pressed, clicked: this.mouse.clicked };
    this.pressed = new Set();
    this.mouse.clicked = false;
    return out;
  }

  /** Per-player intents for this frame, from the keys held/pressed now. */
  playerIntent(which) {
    const k = KEYS[which];
    const move = (this.held(k.left) ? -1 : 0) + (this.held(k.right) ? 1 : 0);
    return {
      move,
      jump: this.wasPressed(k.jump),
      block: this.held(k.block),
      punch: this.wasPressed(k.punch),
      kick: this.wasPressed(k.kick),
      special: this.wasPressed(k.special),
    };
  }

  /** Menu intents: Enter/click to start, R to rematch. */
  menuIntent() {
    return {
      start: this.wasPressed('Enter') || this.wasPressed('Space') || this.mouse.clicked,
      rematch: this.wasPressed('KeyR'),
    };
  }

  destroy() {
    window.removeEventListener('keydown', this._onKeyDown);
    window.removeEventListener('keyup', this._onKeyUp);
    window.removeEventListener('blur', this._onBlur);
  }
}
