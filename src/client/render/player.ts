// Plays a fight on a canvas: steps the shared engine at a fixed 60 Hz, turns
// its events into sparks and sounds, freezes the frame for a beat on every
// hit and parry, and draws the whole thing like a weapon-ball video.

import { ARENA, createSim, step, STEP, type FightSetup, type Sim, type SimEvent } from '../../shared/engine/sim.ts';
import type { WeaponId } from '../../shared/engine/weapons.ts';
import { sfx } from '../lib/sound.ts';
import {
  drawArenaFloor,
  drawArenaWalls,
  drawArrow,
  drawBall,
  drawCue,
  drawHeader,
  drawStats,
  drawWhirlpool,
  drawWinner,
  FRAME,
  previewFighter,
  statLines,
  type Cue
} from './draw.ts';

type Spark = { x: number; y: number; vx: number; vy: number; life: number; max: number; color: string; size: number };

export type PlayerHooks = {
  onFrame?: (sim: Sim) => void;
  onEnd?: (sim: Sim) => void;
};

const rand = Math.random;

/** How long the picture holds on an impact, in seconds of real time. */
const HOLD = { hit: 0.05, big: 0.12, crit: 0.2, parry: 0.07, ko: 0.45 };

export class FightPlayer {
  readonly canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private hooks: PlayerHooks;
  sim: Sim | null = null;
  private matchup: { left: WeaponId; right: WeaponId } = { left: 'sword', right: 'dagger' };
  private raf = 0;
  private last = 0;
  private acc = 0;
  private after = 0;
  private hold = 0;
  private sparks: Spark[] = [];
  private cues: Cue[] = [];
  speed = 1;
  muted = false;

  constructor(canvas: HTMLCanvasElement, hooks: PlayerHooks = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d')!;
    this.hooks = hooks;
  }

  setHooks(hooks: PlayerHooks): void {
    this.hooks = hooks;
  }

  showPreview(left: WeaponId, right: WeaponId): void {
    this.stop();
    this.sim = null;
    this.matchup = { left, right };
    this.draw();
  }

  start(setup: FightSetup): void {
    this.stop();
    this.matchup = { left: setup.left, right: setup.right };
    this.sim = createSim({ ...setup, emit: true });
    this.sparks = [];
    this.cues = [];
    this.after = 0;
    this.hold = 0.35;
    this.acc = 0;
    this.last = 0;
    if (!this.muted) sfx.bell();
    this.raf = requestAnimationFrame(this.frame);
  }

  stop(): void {
    if (this.raf) cancelAnimationFrame(this.raf);
    this.raf = 0;
  }

  get running(): boolean {
    return this.raf !== 0;
  }

  /** Jump straight to the end. Same seed, same ending, just no waiting. */
  skip(): void {
    const sim = this.sim;
    if (!sim || !sim.active) return;
    let n = 0;
    while (sim.active && n < 60 * 900) {
      step(sim);
      if (sim.events.length > 64) sim.events.splice(0, sim.events.length - 8);
      n++;
    }
    this.sparks = [];
    this.cues = [];
    const muted = this.muted;
    this.muted = true;
    this.consume(sim);
    this.muted = muted;
    if (!muted) sfx.ko();
    this.hold = 0;
    this.after = 0.6;
  }

  resize(): void {
    const rect = this.canvas.getBoundingClientRect();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.max(1, Math.round(rect.width * dpr));
    const h = Math.max(1, Math.round((rect.width * dpr * FRAME.h) / FRAME.w));
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
    this.draw();
  }

  private frame = (time: number): void => {
    const sim = this.sim;
    if (!sim) {
      this.raf = 0;
      return;
    }
    if (!this.last) this.last = time;
    const dt = Math.min(0.05, (time - this.last) / 1000);
    this.last = time;
    if (this.hold > 0) {
      // Freeze frame: nothing moves, not even the sparks.
      this.hold -= dt;
    } else if (sim.active) {
      this.acc += dt * this.speed;
      let n = 0;
      while (this.acc >= STEP && n < 24 && sim.active) {
        step(sim);
        this.acc -= STEP;
        n++;
        this.consume(sim);
        if (this.hold > 0) {
          this.acc = 0;
          break;
        }
      }
      this.animate(dt);
    } else {
      this.after += dt;
      this.animate(dt);
    }
    this.draw();
    this.hooks.onFrame?.(sim);
    if (!sim.active && this.after > 1.6 && !this.sparks.length) {
      this.raf = 0;
      this.hooks.onEnd?.(sim);
      return;
    }
    this.raf = requestAnimationFrame(this.frame);
  };

  private burst(x: number, y: number, color: string, count: number, force = 1): void {
    for (let i = 0; i < count; i++) {
      const a = rand() * Math.PI * 2;
      const s = (40 + rand() * 170) * force;
      this.sparks.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0.25 + rand() * 0.35, max: 0.6, color, size: 3 + rand() * 3 });
    }
  }

  private freeze(seconds: number): void {
    // At 2x the holds shrink too, but never vanish.
    this.hold = Math.max(this.hold, seconds / Math.sqrt(this.speed));
  }

  private consume(sim: Sim): void {
    const loud = !this.muted;
    for (const e of sim.events) this.handle(e, loud);
    sim.events.length = 0;
  }

  private handle(e: SimEvent, loud: boolean): void {
    switch (e.type) {
      case 'hit': {
        const dx = e.tx - e.ax;
        const dy = e.ty - e.ay;
        const d = Math.hypot(dx, dy) || 1;
        this.burst(e.tx - (dx / d) * e.tr * 0.65, e.ty - (dy / d) * e.tr * 0.65, e.color, e.crit ? 14 : 7, e.crit ? 1.3 : 1);
        this.cues.push({ x: e.tx, y: e.ty, angle: Math.atan2(dy, dx), weaponId: e.weaponId, color: e.color, life: 0.24, max: 0.24 });
        this.freeze(e.crit ? HOLD.crit : e.amount >= 8 ? HOLD.big : HOLD.hit);
        if (loud) sfx.hit(e.weaponId, e.count, e.crit);
        break;
      }
      case 'parry':
      case 'clash':
        this.burst(e.x, e.y, '#f0c242', 9);
        this.freeze(HOLD.parry);
        if (loud) (e.type === 'parry' ? sfx.parry() : sfx.clash());
        break;
      case 'shot':
        if (loud) sfx.shot();
        break;
      case 'wall':
        if (loud) sfx.wall(e.speed);
        break;
      case 'bump':
        if (loud) sfx.bump(e.speed);
        break;
      case 'clone':
        this.burst(e.x, e.y, '#e65ad2', 8);
        break;
      case 'charge':
        this.burst(e.x, e.y, '#e9cf55', 6, 0.6);
        break;
      case 'ko':
        this.burst(e.x, e.y, e.color, 30, 1.4);
        this.freeze(HOLD.ko);
        if (loud) sfx.ko();
        break;
      default:
        break;
    }
  }

  private animate(dt: number): void {
    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const p = this.sparks[i]!;
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 110 * dt;
      p.vx *= 0.96;
      if (p.life <= 0) this.sparks.splice(i, 1);
    }
    for (let i = this.cues.length - 1; i >= 0; i--) {
      const c = this.cues[i]!;
      c.life -= dt;
      if (c.life <= 0) this.cues.splice(i, 1);
    }
  }

  draw(): void {
    const c = this.ctx;
    const scale = this.canvas.width / FRAME.w;
    c.setTransform(scale, 0, 0, scale, -FRAME.x * scale, -FRAME.y * scale);
    drawArenaFloor(c);
    const { left, right } = this.matchup;
    drawHeader(c, left, right);

    c.save();
    c.beginPath();
    c.rect(ARENA.x, ARENA.y, ARENA.w, ARENA.h);
    c.clip();
    const sim = this.sim;
    if (sim) {
      for (const f of sim.fighters) if (f.hp > 0 && f.weapon.id === 'trident') drawWhirlpool(c, f, sim.elapsed);
      for (const a of sim.arrows) drawArrow(c, a.x, a.y, a.vx, a.vy, a.color);
      for (const p of this.sparks) {
        c.globalAlpha = Math.max(0, Math.min(1, p.life / p.max));
        c.fillStyle = p.color;
        c.beginPath();
        c.arc(p.x, p.y, p.size / 2, 0, Math.PI * 2);
        c.fill();
      }
      c.globalAlpha = 1;
      for (const cue of this.cues) drawCue(c, cue);
      for (const f of sim.fighters) if (f.hp > 0) drawBall(c, f);
      if (!sim.active && sim.winnerWeapon) drawWinner(c, sim.winnerWeapon, Math.min(1, this.after * 3 + (this.hold > 0 ? 0 : 0.2)));
    } else {
      drawBall(c, previewFighter(left, 280, 420, -1.2));
      drawBall(c, previewFighter(right, 460, 420, Math.PI + 1.2));
    }
    c.restore();
    drawArenaWalls(c);

    const teams = sim?.teams;
    drawStats(
      c,
      { id: left, lines: statLines(teams?.left ?? [], teams?.right ?? [], left) },
      { id: right, lines: statLines(teams?.right ?? [], teams?.left ?? [], right) }
    );
  }
}
