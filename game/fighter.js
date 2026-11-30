// fighter.js: one fighter. Holds position, health, meter, and the state machine
// (idle, walk, jump, punch, kick, special, block, hit, ko, win). Knows how to
// move, attack, take a hit, and be knocked out. It does not draw itself and
// does not know about the other fighter — game.js resolves the fight.

import { ARENA_LEFT, ARENA_RIGHT, FIGHTERS, GRAVITY, GROUND_Y, METER_MAX, MOVES } from './config.js';

export const STATE = {
  IDLE: 'idle',
  WALK: 'walk',
  JUMP: 'jump',
  PUNCH: 'punch',
  KICK: 'kick',
  SPECIAL: 'special',
  BLOCK: 'block',
  HIT: 'hit',
  KO: 'ko',
  WIN: 'win',
};

const ATTACK_STATE = { punch: STATE.PUNCH, kick: STATE.KICK, special: STATE.SPECIAL };

export class Fighter {
  constructor(id, x, facing) {
    const def = FIGHTERS[id];
    this.def = def;
    this.id = id;
    this.x = x;
    this.y = GROUND_Y;
    this.vx = 0;
    this.vy = 0;
    this.facing = facing; // 1 = faces right, -1 = faces left
    this.onGround = true;
    this.state = STATE.IDLE;
    this.stateT = 0; // frames spent in this state
    this.hp = def.hp;
    this.maxHp = def.hp;
    this.meter = 0;
    this.roundWins = 0;
    this.attack = null; // active attack: { move, name, hasHit, frame }
    this.blocking = false;
    this.walkPhase = 0; // for the walk-cycle drawing
    this.flashT = 0; // white flash frames after being hit
  }

  get width() { return this.def.width; }
  get height() { return this.def.height; }

  /** Can this fighter start a new action right now? */
  get busy() {
    return this.state === STATE.PUNCH || this.state === STATE.KICK || this.state === STATE.SPECIAL
      || this.state === STATE.HIT || this.state === STATE.KO || this.state === STATE.WIN;
  }

  get alive() { return this.hp > 0 && this.state !== STATE.KO; }

  reset(x, facing) {
    this.x = x;
    this.y = GROUND_Y;
    this.vx = 0;
    this.vy = 0;
    this.facing = facing;
    this.onGround = true;
    this.state = STATE.IDLE;
    this.stateT = 0;
    this.hp = this.maxHp;
    this.meter = 0;
    this.attack = null;
    this.blocking = false;
    this.flashT = 0;
  }

  /** Start an attack. Returns false when it cannot (busy, airborne, no meter). */
  startAttack(name) {
    if (this.busy || !this.onGround) return false;
    const move = MOVES[this.id][name];
    if (name === 'special' && this.meter < METER_MAX) return false;
    if (name === 'special') this.meter = 0;
    this.state = ATTACK_STATE[name];
    this.stateT = 0;
    this.attack = { move, name, hasHit: false, frame: 0 };
    return true;
  }

  startBlock() {
    if (this.busy || !this.onGround) return false;
    this.state = STATE.BLOCK;
    this.stateT = 0;
    this.blocking = true;
    return true;
  }

  stopBlock() {
    if (this.state === STATE.BLOCK) {
      this.state = STATE.IDLE;
      this.stateT = 0;
    }
    this.blocking = false;
  }

  jump() {
    if (this.busy || !this.onGround) return false;
    this.vy = this.def.jumpVel;
    this.onGround = false;
    this.state = STATE.JUMP;
    this.stateT = 0;
    return true;
  }

  /** Take a hit. Returns the damage actually dealt (chip when blocking). */
  takeHit(move, attackerFacing) {
    if (this.state === STATE.KO) return 0;
    const blocking = this.state === STATE.BLOCK && this.facing === -attackerFacing;
    const dmg = blocking ? move.chip : move.dmg;
    this.hp = Math.max(0, this.hp - dmg);
    this.meter = Math.min(METER_MAX, this.meter + 5);
    this.attack = null;
    this.blocking = false;
    if (this.hp <= 0) {
      this.state = STATE.KO;
      this.stateT = 0;
      this.vy = -6;
      this.onGround = false;
    } else if (blocking) {
      this.state = STATE.BLOCK;
      this.stateT = -move.blockstun; // negative counts up to 0: blockstun
      this.vx = attackerFacing * move.push * 0.4;
    } else {
      this.state = STATE.HIT;
      this.stateT = 0;
      this.hitstunT = move.hitstun;
      this.vx = attackerFacing * move.push;
      this.flashT = 5;
    }
    return dmg;
  }

  gainMeter(n) {
    this.meter = Math.min(METER_MAX, this.meter + n);
  }

  /** Advance one fixed step (1/60s). `move` is -1, 0 or 1 from input. */
  step(move) {
    this.stateT += 1;
    if (this.flashT > 0) this.flashT -= 1;

    // Attack timing: when the active window ends, the attack is spent.
    if (this.attack) {
      this.attack.frame += 1;
      const { startup, active, recovery } = this.attack.move;
      if (this.attack.frame >= startup + active + recovery) {
        this.attack = null;
        if (this.state === STATE.PUNCH || this.state === STATE.KICK || this.state === STATE.SPECIAL) {
          this.state = STATE.IDLE;
          this.stateT = 0;
        }
      }
    }

    // Hitstun runs its course, then releases.
    if (this.state === STATE.HIT) {
      if (this.stateT >= (this.hitstunT ?? 10)) {
        this.state = STATE.IDLE;
        this.stateT = 0;
      }
    }
    if (this.state === STATE.BLOCK && this.stateT >= 0 && !this.blocking) {
      this.state = STATE.IDLE;
      this.stateT = 0;
    }

    // Walking: only when idle and on the ground.
    if (!this.busy && this.onGround) {
      if (move !== 0) {
        this.state = STATE.WALK;
        this.vx = move * this.def.walkSpeed;
        this.walkPhase += 0.25;
      } else if (this.state === STATE.WALK) {
        this.state = STATE.IDLE;
        this.stateT = 0;
        this.vx = 0;
      }
    }
    if (this.state === STATE.WALK && move === 0) {
      this.state = STATE.IDLE;
      this.stateT = 0;
      this.vx = 0;
    }

    // Special dash: Kira rushes forward, Bram stomps forward during the active window.
    if (this.attack && this.attack.name === 'special' && this.attack.move.dash) {
      const { startup, active } = this.attack.move;
      if (this.attack.frame >= startup && this.attack.frame < startup + active) {
        this.vx = this.facing * this.attack.move.dash;
      }
    }

    // Gravity and landing.
    if (!this.onGround) {
      this.vy += GRAVITY;
      this.y += this.vy;
      if (this.y >= GROUND_Y) {
        this.y = GROUND_Y;
        this.vy = 0;
        this.onGround = true;
        if (this.state === STATE.JUMP) {
          this.state = STATE.IDLE;
          this.stateT = 0;
        }
      }
    }

    // Horizontal motion and the arena walls.
    this.x += this.vx;
    if (this.state !== STATE.HIT && this.state !== STATE.KO) {
      // Friction when not being knocked back.
      if (this.onGround && this.state !== STATE.WALK) this.vx *= 0.6;
    } else {
      this.vx *= 0.86; // knockback decays
    }
    const half = this.width / 2;
    if (this.x - half < ARENA_LEFT) { this.x = ARENA_LEFT + half; this.vx = 0; }
    if (this.x + half > ARENA_RIGHT) { this.x = ARENA_RIGHT - half; this.vx = 0; }
  }

  /** Is the attack's hitbox live on this frame? */
  attackLive() {
    if (!this.attack) return false;
    const { startup, active } = this.attack.move;
    return this.attack.frame >= startup && this.attack.frame < startup + active;
  }

  /** The attack's hitbox in world coordinates, or null when not live. */
  attackBox() {
    if (!this.attackLive()) return null;
    const m = this.attack.move;
    const reach = m.range;
    const x0 = this.facing === 1 ? this.x + this.width / 2 - 6 : this.x - this.width / 2 + 6 - reach;
    const y0 = this.y - this.height + (this.height - m.height) / 2 - 6;
    return { x: x0, y: y0, w: reach, h: m.height };
  }

  /** The defender's hurtbox in world coordinates. */
  hurtBox() {
    return { x: this.x - this.width / 2, y: this.y - this.height, w: this.width, h: this.height };
  }
}
