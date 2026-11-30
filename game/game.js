// game.js: the match. Owns the two fighters, the round timer, the phases
// (title, intro, fight, roundEnd, matchEnd), hit resolution, hit-stop,
// particles, floating damage numbers and screen shake. It does not draw
// (render.js does) and does not read keys (input.js does) — it takes intents.

import { Fighter, STATE } from './fighter.js';
import { GROUND_Y, METER_MAX, ROUND_TIME, ROUNDS_TO_WIN, VIEW_H, VIEW_W } from './config.js';

export const PHASE = {
  TITLE: 'title',
  INTRO: 'intro',
  FIGHT: 'fight',
  ROUND_END: 'roundEnd',
  MATCH_END: 'matchEnd',
};

const P1_START_X = 300;
const P2_START_X = 980;

export class Game {
  constructor() {
    this.p1 = new Fighter('kira', P1_START_X, 1);
    this.p2 = new Fighter('bram', P2_START_X, -1);
    this.phase = PHASE.TITLE;
    this.phaseT = 0; // frames in this phase
    this.round = 1;
    this.timer = ROUND_TIME * 60; // frames
    this.timerSeconds = ROUND_TIME;
    this.hitstop = 0; // frozen frames after a hit lands
    this.shake = 0; // screen-shake magnitude, decays
    this.particles = []; // {x,y,vx,vy,life,maxLife,size,color,kind}
    this.floaters = []; // floating damage numbers {x,y,text,life,color}
    this.winner = null; // fighter who won the round / match
    this.roundWinner = null;
    this.banner = ''; // centre-screen banner text
    this.subBanner = '';
    this.time = 0; // total frames since boot (drives idle animation)
  }

  /** Start a fresh match from the title screen. */
  startMatch() {
    this.p1.roundWins = 0;
    this.p2.roundWins = 0;
    this.round = 1;
    this.startRound();
  }

  /** Set up a round: fighters back to their marks, timer full, intro banner. */
  startRound() {
    this.p1.reset(P1_START_X, 1);
    this.p2.reset(P2_START_X, -1);
    this.timer = ROUND_TIME * 60;
    this.timerSeconds = ROUND_TIME;
    this.particles = [];
    this.floaters = [];
    this.hitstop = 0;
    this.shake = 0;
    this.winner = null;
    this.roundWinner = null;
    this.phase = PHASE.INTRO;
    this.phaseT = 0;
    this.banner = `ROUND ${this.round}`;
    this.subBanner = 'first to 2 round wins';
  }

  /** One fixed step (1/60s). Intents are {p1, p2, menu} from input.js. */
  step(intents) {
    this.time += 1;
    this.phaseT += 1;
    if (this.shake > 0) this.shake = Math.max(0, this.shake - 0.7);
    this.updateParticles();
    this.updateFloaters();

    switch (this.phase) {
      case PHASE.TITLE:
        if (intents.menu.start) this.startMatch();
        this.idleStep();
        break;
      case PHASE.INTRO:
        this.idleStep();
        if (this.phaseT >= 70) {
          this.phase = PHASE.FIGHT;
          this.phaseT = 0;
          this.banner = 'FIGHT!';
          this.subBanner = '';
        }
        break;
      case PHASE.FIGHT: {
        if (this.hitstop > 0) {
          this.hitstop -= 1;
          break; // frozen: nobody moves, nobody acts
        }
        if (this.phaseT === 50) { this.banner = ''; }
        this.timer -= 1;
        this.timerSeconds = Math.max(0, Math.ceil(this.timer / 60));
        this.applyIntents(intents);
        this.resolveHits();
        this.separateBodies();
        this.faceEachOther();
        this.p1.step(intents.p1.move);
        this.p2.step(intents.p2.move);
        if (this.p1.hp <= 0 || this.p2.hp <= 0) this.endRound(this.p1.hp <= 0 ? this.p2 : this.p1, true);
        else if (this.timer <= 0) this.endRoundOnTime();
        break;
      }
      case PHASE.ROUND_END:
        this.idleStep();
        if (this.phaseT >= 150) {
          if (this.p1.roundWins >= ROUNDS_TO_WIN || this.p2.roundWins >= ROUNDS_TO_WIN) {
            this.endMatch(this.p1.roundWins >= ROUNDS_TO_WIN ? this.p1 : this.p2);
          } else if (this.roundWinner === null) {
            // A drawn round replays with the same round number.
            this.startRound();
          } else {
            this.round += 1;
            this.startRound();
          }
        }
        break;
      case PHASE.MATCH_END:
        this.idleStep();
        if (intents.menu.rematch || intents.menu.start) this.startMatch();
        break;
      default:
        break;
    }
  }

  /** During non-fight phases the fighters idle (and the KO'd one stays down). */
  idleStep() {
    for (const f of [this.p1, this.p2]) {
      if (f.state === STATE.KO || f.state === STATE.WIN) continue;
      if (f.state !== STATE.IDLE) { f.state = STATE.IDLE; f.stateT = 0; }
      f.step(0);
    }
  }

  /** Turn raw intents into fighter actions. */
  applyIntents(intents) {
    const acts = [
      [this.p1, intents.p1],
      [this.p2, intents.p2],
    ];
    for (const [f, it] of acts) {
      if (!f.alive) continue;
      if (it.punch) f.startAttack('punch');
      else if (it.kick) f.startAttack('kick');
      else if (it.special) f.startAttack('special');
      else if (it.jump) f.jump();
      if (it.block) f.startBlock();
      else f.stopBlock();
    }
  }

  /** Check live attack hitboxes against the other fighter's hurtbox. */
  resolveHits() {
    const pairs = [
      [this.p1, this.p2],
      [this.p2, this.p1],
    ];
    for (const [att, def] of pairs) {
      if (!att.attack || att.attack.hasHit || !att.attackLive()) continue;
      const box = att.attackBox();
      if (!box) continue;
      const hurt = def.hurtBox();
      if (this.overlaps(box, hurt)) {
        att.attack.hasHit = true;
        const move = att.attack.move;
        const wasBlocking = def.state === STATE.BLOCK && def.facing === -att.facing;
        const dmg = def.takeHit(move, att.facing);
        att.gainMeter(wasBlocking ? 2 : 8);
        this.hitstop = move.hitstop;
        this.shake = Math.max(this.shake, move.dmg >= 12 ? 7 : 3);
        const cx = def.x - def.facing * def.width * 0.3;
        const cy = def.y - def.height * 0.62;
        this.spawnSparks(cx, cy, wasBlocking ? '#7fb8ff' : att.def.accent, wasBlocking ? 8 : 16);
        this.floaters.push({
          x: cx, y: cy - 26, text: wasBlocking ? `${dmg} chip` : `${dmg}`,
          life: 42, maxLife: 42, color: wasBlocking ? '#9fc3e8' : '#ffffff',
        });
        if (att.attack.name === 'special') this.spawnSpecialFx(att, def);
      }
    }
  }

  overlaps(a, b) {
    return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
  }

  /** Keep the fighters from standing inside each other. */
  separateBodies() {
    const a = this.p1;
    const b = this.p2;
    const minGap = (a.width + b.width) / 2 - 6;
    const gap = b.x - a.x;
    if (Math.abs(gap) < minGap && a.onGround && b.onGround) {
      const push = (minGap - Math.abs(gap)) / 2;
      const dir = gap >= 0 ? 1 : -1;
      if (a.state !== STATE.HIT && a.state !== STATE.KO) a.x -= dir * push;
      if (b.state !== STATE.HIT && b.state !== STATE.KO) b.x += dir * push;
    }
  }

  /** Fighters always face each other while both are standing. */
  faceEachOther() {
    if (!this.p1.alive || !this.p2.alive) return;
    if (this.p1.busy || this.p2.busy) return;
    const dir = this.p2.x >= this.p1.x ? 1 : -1;
    this.p1.facing = dir;
    this.p2.facing = -dir;
  }

  endRound(winner, byKo) {
    this.roundWinner = winner;
    winner.roundWins += 1;
    winner.state = STATE.WIN;
    winner.stateT = 0;
    this.phase = PHASE.ROUND_END;
    this.phaseT = 0;
    this.banner = byKo ? 'K.O.!' : 'TIME!';
    this.subBanner = `${winner.def.name} takes round ${this.round}`;
    this.shake = 9;
    this.spawnSparks(winner.x, winner.y - winner.height * 0.7, winner.def.accent, 26);
  }

  endRoundOnTime() {
    if (this.p1.hp === this.p2.hp) {
      // A drawn round: nobody scores, replay it.
      this.phase = PHASE.ROUND_END;
      this.phaseT = 0;
      this.roundWinner = null;
      this.banner = 'DRAW';
      this.subBanner = `round ${this.round} replayed`;
      return;
    }
    this.endRound(this.p1.hp > this.p2.hp ? this.p1 : this.p2, false);
  }

  endMatch(winner) {
    this.winner = winner;
    this.phase = PHASE.MATCH_END;
    this.phaseT = 0;
    this.banner = `${winner.def.name} WINS!`;
    this.subBanner = 'press R or click for a rematch';
  }

  spawnSparks(x, y, color, n) {
    for (let i = 0; i < n; i += 1) {
      const a = (i / n) * Math.PI * 2 + Math.random() * 0.6;
      const speed = 2 + Math.random() * 5;
      this.particles.push({
        x, y,
        vx: Math.cos(a) * speed,
        vy: Math.sin(a) * speed - 1,
        life: 14 + Math.floor(Math.random() * 12),
        maxLife: 26,
        size: 2 + Math.random() * 3,
        color,
        kind: 'spark',
      });
    }
  }

  spawnSpecialFx(att, def) {
    if (att.id === 'kira') {
      // Ember trail behind the rushing fox.
      for (let i = 0; i < 18; i += 1) {
        this.particles.push({
          x: att.x - att.facing * (20 + i * 6), y: att.y - 40 - Math.random() * 90,
          vx: -att.facing * (1 + Math.random() * 2), vy: -Math.random() * 2,
          life: 20 + Math.floor(Math.random() * 14), maxLife: 34,
          size: 3 + Math.random() * 4, color: i % 2 ? '#ff8c2e' : '#ffd23e', kind: 'ember',
        });
      }
    } else {
      // Quake ring at Bram's feet.
      this.particles.push({
        x: def.x, y: GROUND_Y, vx: 0, vy: 0, life: 22, maxLife: 22,
        size: 10, color: '#7fe0c3', kind: 'ring',
      });
      this.shake = Math.max(this.shake, 10);
    }
  }

  updateParticles() {
    for (const p of this.particles) {
      p.x += p.vx;
      p.y += p.vy;
      if (p.kind === 'spark' || p.kind === 'ember') p.vy += 0.22;
      if (p.kind === 'ring') p.size += 7;
      p.life -= 1;
    }
    this.particles = this.particles.filter((p) => p.life > 0);
  }

  updateFloaters() {
    for (const f of this.floaters) {
      f.y -= 1.1;
      f.life -= 1;
    }
    this.floaters = this.floaters.filter((f) => f.life > 0);
  }

  /** Snapshot of everything render.js needs, in one object. */
  view() {
    return {
      p1: this.p1,
      p2: this.p2,
      phase: this.phase,
      phaseT: this.phaseT,
      round: this.round,
      timerSeconds: this.timerSeconds,
      banner: this.banner,
      subBanner: this.subBanner,
      particles: this.particles,
      floaters: this.floaters,
      shake: this.shake,
      time: this.time,
      winner: this.winner,
      roundWinner: this.roundWinner,
    };
  }

  get width() { return VIEW_W; }
  get height() { return VIEW_H; }
}
