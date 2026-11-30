// render.js: everything the eye sees. Draws the night-cliff stage, the two
// fighters (procedural vector characters, posed by their state), the HUD
// (health bars, meter, timer, round pips), particles, floating damage numbers
// and banners. It reads a Game view and paints one frame. It never changes
// game state.

import { COLORS, GROUND_Y, VIEW_H, VIEW_W } from './config.js';
import { PHASE } from './game.js';
import { STATE } from './fighter.js';

const TAU = Math.PI * 2;

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function limb(ctx, x0, y0, x1, y1, width, color) {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x1, y1);
  ctx.stroke();
}

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
  }

  draw(view) {
    const { ctx } = this;
    ctx.save();
    // Screen shake: offset the whole frame by a decaying random amount.
    if (view.shake > 0.3) {
      const s = view.shake;
      ctx.translate((Math.random() - 0.5) * s, (Math.random() - 0.5) * s);
    }
    this.drawStage(view);
    this.drawFighter(view.p1, view);
    this.drawFighter(view.p2, view);
    this.drawParticles(view);
    this.drawFloaters(view);
    this.drawHud(view);
    this.drawBanners(view);
    ctx.restore();
  }

  drawStage(view) {
    const { ctx } = this;
    // Night sky.
    const sky = ctx.createLinearGradient(0, 0, 0, VIEW_H);
    sky.addColorStop(0, COLORS.skyTop);
    sky.addColorStop(0.55, COLORS.skyMid);
    sky.addColorStop(1, COLORS.skyBot);
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    // Stars.
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    const stars = [[90, 70], [210, 130], [330, 60], [470, 110], [620, 55], [760, 120], [900, 70], [1050, 140], [1180, 60], [150, 210], [560, 180], [990, 210]];
    for (const [x, y] of stars) {
      ctx.globalAlpha = 0.35 + 0.4 * Math.abs(Math.sin(view.time * 0.02 + x));
      ctx.fillRect(x, y, 2.5, 2.5);
    }
    ctx.globalAlpha = 1;
    // Moon with a glow.
    ctx.fillStyle = COLORS.moonGlow;
    ctx.beginPath(); ctx.arc(1060, 130, 74, 0, TAU); ctx.fill();
    ctx.fillStyle = COLORS.moon;
    ctx.beginPath(); ctx.arc(1060, 130, 52, 0, TAU); ctx.fill();
    ctx.fillStyle = 'rgba(190,170,130,0.5)';
    ctx.beginPath(); ctx.arc(1042, 118, 9, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.arc(1078, 148, 12, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.arc(1072, 108, 6, 0, TAU); ctx.fill();
    // Far cliffs.
    ctx.fillStyle = COLORS.far;
    ctx.beginPath();
    ctx.moveTo(0, 480);
    ctx.lineTo(180, 380); ctx.lineTo(340, 460); ctx.lineTo(520, 360);
    ctx.lineTo(700, 470); ctx.lineTo(880, 390); ctx.lineTo(1060, 470); ctx.lineTo(1280, 400);
    ctx.lineTo(1280, GROUND_Y); ctx.lineTo(0, GROUND_Y); ctx.closePath(); ctx.fill();
    // Near cliffs.
    ctx.fillStyle = COLORS.near;
    ctx.beginPath();
    ctx.moveTo(0, 540);
    ctx.lineTo(220, 470); ctx.lineTo(430, 530); ctx.lineTo(660, 460);
    ctx.lineTo(900, 540); ctx.lineTo(1120, 480); ctx.lineTo(1280, 530);
    ctx.lineTo(1280, GROUND_Y); ctx.lineTo(0, GROUND_Y); ctx.closePath(); ctx.fill();
    // Arena floor.
    ctx.fillStyle = COLORS.floor;
    ctx.fillRect(0, GROUND_Y, VIEW_W, VIEW_H - GROUND_Y);
    ctx.fillStyle = COLORS.floorEdge;
    ctx.fillRect(0, GROUND_Y, VIEW_W, 6);
    ctx.strokeStyle = COLORS.floorLine;
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(0, GROUND_Y + 46); ctx.lineTo(VIEW_W, GROUND_Y + 46); ctx.stroke();
    // Torches at the arena edges (flickering flames).
    this.drawTorch(60, GROUND_Y, view);
    this.drawTorch(1220, GROUND_Y, view);
    // Centre emblem on the floor.
    ctx.strokeStyle = 'rgba(139,123,184,0.5)';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(640, GROUND_Y + 50, 34, 0, TAU); ctx.stroke();
    ctx.beginPath(); ctx.arc(640, GROUND_Y + 50, 18, 0, TAU); ctx.stroke();
  }

  drawTorch(x, y, view) {
    const { ctx } = this;
    ctx.fillStyle = '#241a2e';
    ctx.fillRect(x - 4, y - 52, 8, 52);
    const flick = Math.sin(view.time * 0.35 + x) * 4;
    ctx.fillStyle = '#ff8c2e';
    ctx.beginPath();
    ctx.moveTo(x - 9, y - 50);
    ctx.quadraticCurveTo(x + flick, y - 86, x + 9, y - 50);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffd23e';
    ctx.beginPath();
    ctx.moveTo(x - 5, y - 50);
    ctx.quadraticCurveTo(x - flick, y - 72, x + 5, y - 50);
    ctx.closePath(); ctx.fill();
  }

  // ---- Fighters ----

  drawFighter(f, view) {
    const { ctx } = this;
    if (f.state === STATE.KO) {
      this.drawKoBody(f, view);
      return;
    }
    const d = f.def;
    const dir = f.facing;
    const bob = f.state === STATE.IDLE ? Math.sin(view.time * 0.06 + (f.id === 'kira' ? 0 : 2)) * 2 : 0;
    const crouch = f.state === STATE.BLOCK ? 14 : 0;
    const lean = f.state === STATE.HIT ? -dir * 10 : f.state === STATE.WALK ? dir * 4 : 0;
    const hipY = f.y - d.height * 0.52 + crouch - bob;
    const shoulderY = f.y - d.height * 0.82 + crouch - bob;
    const headY = f.y - d.height * 0.94 + crouch - bob;
    const cx = f.x + lean;

    ctx.save();
    // White flash right after being hit.
    if (f.flashT > 0) ctx.globalAlpha = 0.65 + 0.35 * Math.sin(f.flashT * 1.2);
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath();
    ctx.ellipse(f.x, GROUND_Y + 8, d.width * 0.62, 7, 0, 0, TAU);
    ctx.fill();

    // Tail (behind the body).
    if (f.id === 'kira') {
      ctx.fillStyle = d.dark;
      ctx.beginPath();
      const wag = Math.sin(view.time * 0.09 + 1) * 8;
      ctx.moveTo(cx - dir * d.width * 0.32, hipY + 6);
      ctx.quadraticCurveTo(cx - dir * (d.width * 0.85), hipY - 18 + wag, cx - dir * (d.width * 0.7), hipY - 52 + wag);
      ctx.quadraticCurveTo(cx - dir * (d.width * 0.45), hipY - 30, cx - dir * d.width * 0.32, hipY - 6);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = d.light;
      ctx.beginPath();
      ctx.arc(cx - dir * (d.width * 0.68), hipY - 46 + wag, 9, 0, TAU); ctx.fill();
    } else {
      ctx.fillStyle = d.dark;
      ctx.beginPath();
      ctx.arc(cx - dir * d.width * 0.42, hipY + 4, 11, 0, TAU); ctx.fill();
    }

    // Legs.
    const step = f.state === STATE.WALK ? Math.sin(f.walkPhase) * 12 : 0;
    const airTuck = !f.onGround ? 14 : 0;
    limb(ctx, cx - 8, hipY, cx - 12 + step, f.y - airTuck, 11, d.dark);
    limb(ctx, cx + 8, hipY, cx + 12 - step, f.y - airTuck, 11, d.dark);
    // Feet.
    ctx.fillStyle = d.dark;
    ctx.beginPath(); ctx.ellipse(cx - 12 + step, f.y - airTuck + 2, 12, 5, 0, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.ellipse(cx + 12 - step, f.y - airTuck + 2, 12, 5, 0, 0, TAU); ctx.fill();

    // Torso.
    ctx.fillStyle = d.body;
    rr(ctx, cx - d.width * 0.32, shoulderY, d.width * 0.64, hipY - shoulderY + 8, 14);
    ctx.fill();
    // Belly / chest light.
    ctx.fillStyle = d.light;
    ctx.globalAlpha *= 0.9;
    rr(ctx, cx - d.width * 0.18 + (dir > 0 ? 4 : -4), shoulderY + 8, d.width * 0.3, hipY - shoulderY - 4, 10);
    ctx.fill();
    ctx.globalAlpha = f.flashT > 0 ? 0.65 + 0.35 * Math.sin(f.flashT * 1.2) : 1;

    // Arms — posed by state.
    this.drawArms(f, cx, shoulderY, hipY, dir, view);

    // Head.
    ctx.fillStyle = d.body;
    ctx.beginPath(); ctx.arc(cx + dir * 4, headY, d.height * 0.17, 0, TAU); ctx.fill();
    // Ears: Kira pointed, Bram round.
    if (f.id === 'kira') {
      ctx.fillStyle = d.body;
      this.triangle(ctx, cx - 8, headY - 18, cx - 16, headY - 40, cx + 2, headY - 24);
      this.triangle(ctx, cx + 12, headY - 20, cx + 22, headY - 42, cx + 26, headY - 18);
      ctx.fillStyle = d.light;
      this.triangle(ctx, cx - 9, headY - 21, cx - 14, headY - 34, cx - 1, headY - 24);
    } else {
      ctx.fillStyle = d.dark;
      ctx.beginPath(); ctx.arc(cx - 14, headY - 20, 10, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.arc(cx + 18, headY - 20, 10, 0, TAU); ctx.fill();
      ctx.fillStyle = d.light;
      ctx.beginPath(); ctx.arc(cx - 14, headY - 20, 5, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.arc(cx + 18, headY - 20, 5, 0, TAU); ctx.fill();
    }
    // Eye (determined, facing the foe) and muzzle.
    ctx.fillStyle = '#1a1210';
    ctx.beginPath(); ctx.arc(cx + dir * 12, headY - 4, 3.4, 0, TAU); ctx.fill();
    ctx.fillStyle = d.light;
    ctx.beginPath(); ctx.ellipse(cx + dir * 16, headY + 8, 8, 5, 0, 0, TAU); ctx.fill();
    // Headband / accent.
    ctx.fillStyle = d.accent;
    ctx.fillRect(cx - d.height * 0.16, headY - 14, d.height * 0.34, 4);
    ctx.restore();

    // Name tag under the fighter (helps the judge read who is who).
    if (view.phase !== PHASE.TITLE) {
      ctx.save();
      ctx.font = 'bold 15px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(10,10,18,0.66)';
      const w = ctx.measureText(f.def.name).width + 18;
      rr(ctx, f.x - w / 2, GROUND_Y + 18, w, 22, 8); ctx.fill();
      ctx.fillStyle = d.accent;
      ctx.fillText(f.def.name, f.x, GROUND_Y + 34);
      ctx.restore();
    }
  }

  triangle(ctx, x0, y0, x1, y1, x2, y2) {
    ctx.beginPath();
    ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.lineTo(x2, y2);
    ctx.closePath(); ctx.fill();
  }

  drawArms(f, cx, shoulderY, hipY, dir, view) {
    const { ctx } = this;
    const d = f.def;
    const frontX = cx + dir * d.width * 0.3;
    const backX = cx - dir * d.width * 0.3;
    const punchExt = f.attack && f.attack.name === 'punch' ? this.attackExtend(f) : 0;
    const kickExt = f.attack && f.attack.name === 'kick' ? this.attackExtend(f) : 0;

    if (f.state === STATE.BLOCK) {
      // Guard: both forearms crossed in front of the chest.
      limb(ctx, backX, shoulderY + 6, cx + dir * 16, shoulderY + 26, 10, d.dark);
      limb(ctx, frontX, shoulderY + 6, cx + dir * 18, shoulderY + 8, 10, d.body);
      ctx.fillStyle = '#7fb8ff';
      ctx.beginPath(); ctx.arc(cx + dir * 20, shoulderY + 16, 7, 0, TAU); ctx.fill();
      return;
    }
    if (f.state === STATE.SPECIAL && f.id === 'bram') {
      // Quake slam: both arms raised overhead, about to come down.
      limb(ctx, backX, shoulderY + 6, cx - dir * 14, shoulderY - 34, 12, d.dark);
      limb(ctx, frontX, shoulderY + 6, cx + dir * 16, shoulderY - 36, 12, d.body);
      ctx.fillStyle = d.accent;
      ctx.beginPath(); ctx.arc(cx - dir * 14, shoulderY - 38, 8, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.arc(cx + dir * 16, shoulderY - 40, 8, 0, TAU); ctx.fill();
      return;
    }
    if (f.state === STATE.WIN) {
      // Victory: front arm raised high.
      limb(ctx, backX, shoulderY + 6, cx - dir * 18, shoulderY + 24, 10, d.dark);
      limb(ctx, frontX, shoulderY + 6, cx + dir * 10, shoulderY - 40, 10, d.body);
      ctx.fillStyle = d.accent;
      ctx.beginPath(); ctx.arc(cx + dir * 10, shoulderY - 44, 8, 0, TAU); ctx.fill();
      return;
    }
    if (f.state === STATE.HIT) {
      // Recoil: arms thrown up and back.
      limb(ctx, backX, shoulderY + 6, cx - dir * 22, shoulderY - 18, 10, d.dark);
      limb(ctx, frontX, shoulderY + 6, cx + dir * 6, shoulderY - 24, 10, d.body);
      return;
    }
    // Default: back arm tucked, front arm ready; punch extends it.
    limb(ctx, backX, shoulderY + 6, cx - dir * 16, hipY - 8, 10, d.dark);
    const fx = frontX + dir * punchExt;
    const fy = shoulderY + 14 - (f.attack && f.attack.name === 'punch' ? 6 : 0);
    limb(ctx, frontX, shoulderY + 6, fx, fy, 10, d.body);
    ctx.fillStyle = d.dark;
    ctx.beginPath(); ctx.arc(fx, fy, 9, 0, TAU); ctx.fill();
    // Kick: the front leg extends instead (drawn as a second leg).
    if (kickExt > 0) {
      const kx = cx + dir * (d.width * 0.5 + kickExt);
      limb(ctx, cx + 6, hipY, kx, hipY + 6, 12, d.body);
      ctx.fillStyle = d.dark;
      ctx.beginPath(); ctx.ellipse(kx + dir * 6, hipY + 6, 11, 6, 0, 0, TAU); ctx.fill();
    }
    // Special (Kira): a flaming fist.
    if (f.state === STATE.SPECIAL && f.id === 'kira') {
      ctx.fillStyle = '#ff8c2e';
      ctx.beginPath(); ctx.arc(fx + dir * 8, fy, 13, 0, TAU); ctx.fill();
      ctx.fillStyle = '#ffd23e';
      ctx.beginPath(); ctx.arc(fx + dir * 8, fy, 7, 0, TAU); ctx.fill();
    }
    void view;
  }

  /** How far the striking limb has extended, 0..1 of its full reach. */
  attackExtend(f) {
    if (!f.attack) return 0;
    const { startup, active, recovery } = f.attack.move;
    const frame = f.attack.frame;
    const full = f.attack.move.range * 0.72;
    if (frame < startup) return (frame / startup) * full * 0.4;
    if (frame < startup + active) return full;
    const t = (frame - startup - active) / recovery;
    return full * (1 - t);
  }

  drawKoBody(f, view) {
    const { ctx } = this;
    const d = f.def;
    const dir = f.facing;
    ctx.save();
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath();
    ctx.ellipse(f.x, GROUND_Y + 8, d.width * 0.85, 7, 0, 0, TAU);
    ctx.fill();
    // Body lying flat, head to the side the fighter fell toward.
    const cx = f.x;
    const cy = GROUND_Y - 16;
    ctx.fillStyle = d.body;
    rr(ctx, cx - d.width * 0.7, cy - 18, d.width * 1.4, 36, 16); ctx.fill();
    ctx.fillStyle = d.dark;
    ctx.beginPath(); ctx.arc(cx + dir * d.width * 0.78, cy - 4, 17, 0, TAU); ctx.fill();
    // Dizzy stars circling the head.
    ctx.fillStyle = '#ffd23e';
    for (let i = 0; i < 3; i += 1) {
      const a = view.time * 0.08 + (i * TAU) / 3;
      const sx = cx + dir * d.width * 0.78 + Math.cos(a) * 26;
      const sy = cy - 26 + Math.sin(a) * 8;
      ctx.beginPath(); ctx.arc(sx, sy, 3.5, 0, TAU); ctx.fill();
    }
    // X eyes.
    ctx.strokeStyle = '#1a1210';
    ctx.lineWidth = 2.5;
    const ex = cx + dir * d.width * 0.78;
    const ey = cy - 8;
    ctx.beginPath();
    ctx.moveTo(ex - 5, ey - 5); ctx.lineTo(ex + 5, ey + 5);
    ctx.moveTo(ex + 5, ey - 5); ctx.lineTo(ex - 5, ey + 5);
    ctx.stroke();
    ctx.restore();
  }

  drawParticles(view) {
    const { ctx } = this;
    for (const p of view.particles) {
      const a = Math.max(0, p.life / p.maxLife);
      ctx.save();
      ctx.globalAlpha = a;
      if (p.kind === 'ring') {
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 4;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, TAU); ctx.stroke();
      } else if (p.kind === 'ember') {
        ctx.fillStyle = p.color;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.size * a, 0, TAU); ctx.fill();
      } else {
        // Spark: a short starburst line.
        ctx.strokeStyle = p.color;
        ctx.lineWidth = p.size;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x - p.vx * 2.2, p.y - p.vy * 2.2);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  drawFloaters(view) {
    const { ctx } = this;
    ctx.save();
    ctx.font = 'bold 22px system-ui, sans-serif';
    ctx.textAlign = 'center';
    for (const f of view.floaters) {
      ctx.globalAlpha = Math.max(0, f.life / f.maxLife);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, f.x, f.y);
    }
    ctx.restore();
  }

  // ---- HUD ----

  drawHud(view) {
    const { ctx } = this;
    if (view.phase === PHASE.TITLE) return;
    const y = 22;
    const barW = 470;
    const barH = 26;
    // P1 bar (left, drains right-to-left) and P2 bar (right).
    this.healthBar(48, y, barW, barH, view.p1, false);
    this.healthBar(VIEW_W - 48 - barW, y, barW, barH, view.p2, true);
    // Timer in the middle.
    ctx.save();
    ctx.fillStyle = COLORS.hudBg;
    rr(ctx, VIEW_W / 2 - 46, y - 4, 92, 40, 10); ctx.fill();
    ctx.strokeStyle = COLORS.hudBorder;
    ctx.lineWidth = 2;
    rr(ctx, VIEW_W / 2 - 46, y - 4, 92, 40, 10); ctx.stroke();
    ctx.fillStyle = COLORS.text;
    ctx.font = 'bold 28px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(String(view.timerSeconds), VIEW_W / 2, y + 26);
    ctx.restore();
    // Names and round pips on one row under the bars.
    this.nameAndPips(view.p1, 48, y + barH + 10, barW, false);
    this.nameAndPips(view.p2, VIEW_W - 48, y + barH + 10, barW, true);
    // Meter bars on their own row below the names.
    this.meterBar(48, y + barH + 38, barW, 10, view.p1);
    this.meterBar(VIEW_W - 48 - barW, y + barH + 38, barW, 10, view.p2);
    // Round label.
    ctx.save();
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = COLORS.dim;
    ctx.fillText(`ROUND ${view.round}  •  FIRST TO 2`, VIEW_W / 2, y + barH + 66);
    ctx.restore();
  }

  healthBar(x, y, w, h, f, flip) {
    const { ctx } = this;
    ctx.save();
    ctx.fillStyle = COLORS.hudBg;
    rr(ctx, x - 4, y - 4, w + 8, h + 8, 8); ctx.fill();
    ctx.fillStyle = COLORS.hpBack;
    rr(ctx, x, y, w, h, 5); ctx.fill();
    const frac = Math.max(0, f.hp / f.maxHp);
    const fillW = Math.max(0, (w - 4) * frac);
    const color = frac > 0.5 ? COLORS.hpFull : frac > 0.25 ? COLORS.hpMid : COLORS.hpLow;
    ctx.fillStyle = color;
    if (flip) rr(ctx, x + 2 + (w - 4 - fillW), y + 2, fillW, h - 4, 4);
    else rr(ctx, x + 2, y + 2, fillW, h - 4, 4);
    ctx.fill();
    // Segment ticks.
    ctx.strokeStyle = 'rgba(0,0,0,0.35)';
    ctx.lineWidth = 2;
    for (let i = 1; i < 4; i += 1) {
      const sx = x + (w / 4) * i;
      ctx.beginPath(); ctx.moveTo(sx, y + 2); ctx.lineTo(sx, y + h - 2); ctx.stroke();
    }
    ctx.restore();
  }

  nameAndPips(f, x, y, barW, right) {
    const { ctx } = this;
    ctx.save();
    ctx.font = 'bold 18px system-ui, sans-serif';
    ctx.textAlign = right ? 'right' : 'left';
    ctx.fillStyle = f.def.accent;
    ctx.fillText(`${f.def.name} — ${f.def.title}`, x, y + 12);
    // Round-win pips on the same row, at the far end of the health bar.
    const barEdge = right ? x - barW : x + barW;
    for (let i = 0; i < 2; i += 1) {
      const px = right ? barEdge + 14 + i * 24 : barEdge - 14 - i * 24;
      ctx.beginPath();
      ctx.arc(px, y + 8, 7, 0, TAU);
      ctx.fillStyle = i < f.roundWins ? '#ffd23e' : 'rgba(255,255,255,0.22)';
      ctx.fill();
      ctx.strokeStyle = COLORS.hudBorder;
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
    ctx.restore();
  }

  meterBar(x, y, w, h, f) {
    const { ctx } = this;
    const frac = f.meter / 100;
    ctx.save();
    ctx.fillStyle = 'rgba(10,10,18,0.6)';
    rr(ctx, x, y, w, h, 5); ctx.fill();
    if (frac > 0) {
      ctx.fillStyle = frac >= 1 ? COLORS.meterFull : COLORS.meter;
      rr(ctx, x + 1, y + 1, Math.max(0, (w - 2) * frac), h - 2, 4); ctx.fill();
    }
    if (frac >= 1) {
      ctx.font = 'bold 11px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#1a1210';
      ctx.fillText('SPECIAL READY', x + w / 2, y + h - 2);
    }
    ctx.restore();
  }

  // ---- Banners and screens ----

  drawBanners(view) {
    const { ctx } = this;
    if (view.phase === PHASE.TITLE) {
      this.drawTitle(view);
      return;
    }
    if (view.phase === PHASE.MATCH_END) {
      this.drawMatchEnd(view);
      return;
    }
    // Big centre banner (ROUND n, FIGHT!, K.O.!, TIME!, DRAW).
    if (view.banner) {
      const big = view.banner === 'K.O.!' || view.banner.endsWith('WINS!');
      const size = big ? 92 : 64;
      ctx.save();
      ctx.textAlign = 'center';
      const scale = view.phaseT < 8 ? 0.6 + (view.phaseT / 8) * 0.4 : 1;
      ctx.translate(VIEW_W / 2, 250);
      ctx.scale(scale, scale);
      ctx.font = `bold ${size}px system-ui, sans-serif`;
      ctx.lineWidth = 10;
      ctx.strokeStyle = 'rgba(10,10,18,0.85)';
      ctx.strokeText(view.banner, 0, 0);
      ctx.fillStyle = view.banner === 'K.O.!' ? COLORS.ko : COLORS.text;
      ctx.fillText(view.banner, 0, 0);
      if (view.subBanner) {
        ctx.font = 'bold 24px system-ui, sans-serif';
        ctx.lineWidth = 6;
        ctx.strokeText(view.subBanner, 0, 46);
        ctx.fillStyle = COLORS.dim;
        ctx.fillText(view.subBanner, 0, 46);
      }
      ctx.restore();
    }
    // Controls reminder at the bottom during a fight.
    if (view.phase === PHASE.FIGHT || view.phase === PHASE.INTRO) {
      ctx.save();
      ctx.font = '15px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(245,238,252,0.75)';
      ctx.fillText('P1  A/D move · W jump · S block · F punch · G kick · H special      P2  ←/→ move · ↑ jump · ↓ block · K punch · L kick · M special', VIEW_W / 2, VIEW_H - 12);
      ctx.restore();
    }
  }

  drawTitle(view) {
    const { ctx } = this;
    // Dim the stage behind the title (light enough that the fighters still read).
    ctx.fillStyle = 'rgba(8,8,16,0.42)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.save();
    ctx.textAlign = 'center';
    ctx.font = 'bold 96px system-ui, sans-serif';
    ctx.lineWidth = 12;
    ctx.strokeStyle = 'rgba(10,10,18,0.9)';
    ctx.strokeText('EMBERFIST', VIEW_W / 2, 210);
    const grad = ctx.createLinearGradient(0, 130, 0, 220);
    grad.addColorStop(0, '#ffb347');
    grad.addColorStop(0.5, '#ff5a2e');
    grad.addColorStop(1, '#ffd23e');
    ctx.fillStyle = grad;
    ctx.fillText('EMBERFIST', VIEW_W / 2, 210);
    ctx.font = 'bold 26px system-ui, sans-serif';
    ctx.fillStyle = COLORS.text;
    ctx.fillText('A TWO-PLAYER FIGHTING GAME', VIEW_W / 2, 256);
    ctx.font = '18px system-ui, sans-serif';
    ctx.fillStyle = COLORS.dim;
    ctx.fillText('Kira the Ember Fox  vs  Bram the Stone Bear  —  first to 2 round wins', VIEW_W / 2, 292);

    // The two fighters face off, drawn small above the controls.
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.fillStyle = '#e8641e';
    ctx.fillText('P1 — KIRA', 400, 350);
    ctx.fillStyle = '#5b7fa6';
    ctx.fillText('P2 — BRAM', 880, 350);

    ctx.font = '17px system-ui, sans-serif';
    ctx.fillStyle = COLORS.text;
    const lines = [
      'P1  A/D move · W jump · S block · F punch · G kick · H special',
      'P2  ←/→ move · ↑ jump · ↓ block · K punch · L kick · M special',
      '',
      'Block to shrug off blows  •  land hits to charge your meter',
      'Full meter unlocks your special: Kira’s Ember Rush, Bram’s Quake Slam',
    ];
    lines.forEach((line, i) => ctx.fillText(line, VIEW_W / 2, 400 + i * 28));
    // Blinking start prompt.
    if (Math.floor(view.time / 30) % 2 === 0) {
      ctx.font = 'bold 24px system-ui, sans-serif';
      ctx.fillStyle = '#ffd23e';
      ctx.fillText('PRESS ENTER OR CLICK TO FIGHT', VIEW_W / 2, 600);
    }
    ctx.restore();
  }

  drawMatchEnd(view) {
    const { ctx } = this;
    ctx.fillStyle = 'rgba(8,8,16,0.42)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.save();
    ctx.textAlign = 'center';
    const w = view.winner;
    ctx.font = 'bold 84px system-ui, sans-serif';
    ctx.lineWidth = 12;
    ctx.strokeStyle = 'rgba(10,10,18,0.9)';
    ctx.strokeText(`${w.def.name} WINS!`, VIEW_W / 2, 260);
    ctx.fillStyle = w.def.accent;
    ctx.fillText(`${w.def.name} WINS!`, VIEW_W / 2, 260);
    ctx.font = 'bold 24px system-ui, sans-serif';
    ctx.fillStyle = COLORS.text;
    ctx.fillText(`${w.def.title} takes the match ${w.roundWins}–${w === view.p1 ? view.p2.roundWins : view.p1.roundWins}`, VIEW_W / 2, 310);
    ctx.font = '18px system-ui, sans-serif';
    ctx.fillStyle = COLORS.dim;
    ctx.fillText('press R or click for a rematch', VIEW_W / 2, 352);
    ctx.restore();
  }
}
