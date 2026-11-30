// audio.js: tiny synthesized sound effects (WebAudio, no audio files). A short
// square-wave thump for hits, a metallic tick for blocks, a low boom for KOs.
// Created lazily on the first user gesture (browsers block audio before one),
// and silent when that never happens. One clear job: sound.

export class Sound {
  constructor() {
    this.ctx = null;
    this.enabled = true;
  }

  /** Call from a user gesture (keydown / click) so the browser lets audio run. */
  unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
    } catch {
      this.ctx = null;
    }
  }

  /** A short tone: frequency slide, gain envelope, square wave. */
  blip(freq0, freq1, dur, gain, type = 'square') {
    if (!this.ctx || !this.enabled) return;
    try {
      const t = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq0, t);
      osc.frequency.exponentialRampToValueAtTime(Math.max(1, freq1), t + dur);
      g.gain.setValueAtTime(gain, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      osc.connect(g).connect(this.ctx.destination);
      osc.start(t);
      osc.stop(t + dur + 0.02);
    } catch {
      // Sound is garnish; a failure never breaks the game.
    }
  }

  hit() { this.blip(180, 60, 0.09, 0.22); }
  heavyHit() { this.blip(120, 40, 0.16, 0.3); }
  block() { this.blip(900, 700, 0.05, 0.1, 'triangle'); }
  special() { this.blip(300, 900, 0.18, 0.18, 'sawtooth'); }
  ko() { this.blip(90, 30, 0.5, 0.32); }
  round() { this.blip(520, 780, 0.12, 0.14, 'triangle'); }
}
