// Plays a fight on a canvas: steps the shared engine at a fixed 60 Hz, turns
// its events into sparks, labels and sounds, and draws everything.

import { ARENA, createSim, step, STEP, type FightSetup, type Sim, type SimEvent } from '../../shared/engine/sim.ts';
import type { WeaponId } from '../../shared/engine/weapons.ts';
import { sfx } from '../lib/sound.ts';
import {
  drawArenaFloor,
  drawArenaWalls,
  drawArrow,
  drawBall,
  drawCue,
  drawWhirlpool,
  FONT,
  INK,
  PAPER,
  previewFighter,
  VIEW,
  type Cue
} from './draw.ts';

type Spark = { x: number; y: number; vx: number; vy: number; life: number; max: number; color: string; size: number };
type Label = { x: number; y: number; text: string; color: string; life: number; max: number; big: boolean };

export type PlayerHooks = {
  onFrame?: (sim: Sim) => void;
  onEnd?: (sim: Sim) => void;
};

const rand = Math.random;

export class FightPlayer {
  readonly canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private hooks: PlayerHooks;
  sim: Sim | null = null;
  private preview: { left: WeaponId; right: WeaponId } | null = null;
  private raf = 0;
  private last = 0;
  private acc = 0;
  private after = 0;
  private sparks: Spark[] = [];
  private labels: Label[] = [];
  private cues: Cue[] = [];
  private shake = 0;
  muted = false;
  private paused = false;
  private readonly reducedMotion = typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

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
    this.preview = { left, right };
    this.draw();
  }

  start(setup: FightSetup): void {
    this.stop();
    this.preview = null;
    this.paused = false;
    this.sim = createSim({ ...setup, emit: true });
    this.sparks = [];
    this.labels = [];
    this.cues = [];
    this.after = 0;
    this.acc = 0;
    this.last = 0;
    if (!this.muted) sfx.bell();
    this.raf = requestAnimationFrame(this.frame);
  }

  pause(): void {
    if (this.paused) return;
    this.paused = true;
    if (this.raf) cancelAnimationFrame(this.raf);
    this.raf = 0;
  }

  resume(): void {
    if (!this.paused) return;
    this.paused = false;
    this.last = 0;
    if (this.sim?.active && !this.raf) this.raf = requestAnimationFrame(this.frame);
  }

  stop(): void {
    if (this.raf) cancelAnimationFrame(this.raf);
    this.raf = 0;
    this.paused = false;
  }

  get running(): boolean {
    return this.raf !== 0;
  }

  /** Jump straight to the end. Same seed, same ending, just no waiting. */
  skip(): void {
    const sim = this.sim;
    if (!sim || !sim.active) return;
    const muted = this.muted;
    this.muted = true;
    let n = 0;
    while (sim.active && n < 60 * 900) {
      step(sim);
      if (sim.events.length > 64) sim.events.splice(0, sim.events.length - 8);
      n++;
    }
    this.sparks = [];
    this.labels = [];
    this.cues = [];
    this.consume(sim);
    this.muted = muted;
    this.after = 0.6;
    this.paused = false;
    if (!this.raf) this.raf = requestAnimationFrame(this.frame);
  }

  resize(): void {
    const rect = this.canvas.getBoundingClientRect();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const px = Math.max(1, Math.round(rect.width * dpr));
    if (this.canvas.width !== px || this.canvas.height !== px) {
      this.canvas.width = px;
      this.canvas.height = px;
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
    if (sim.active) {
      this.acc += dt;
      let n = 0;
      while (this.acc >= STEP && n < 24 && sim.active) {
        step(sim);
        this.acc -= STEP;
        n++;
      }
      this.consume(sim);
    } else {
      this.after += dt;
    }
    this.animate(dt);
    this.draw();
    this.hooks.onFrame?.(sim);
    if (!sim.active && this.after > 1.4 && !this.sparks.length) {
      this.raf = 0;
      this.hooks.onEnd?.(sim);
      return;
    }
    this.raf = requestAnimationFrame(this.frame);
  };

  private burst(x: number, y: number, color: string, count: number, force = 1): void {
    if (this.reducedMotion) return;
    for (let i = 0; i < count; i++) {
      const a = rand() * Math.PI * 2;
      const s = (35 + rand() * 190) * force;
      this.sparks.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0.35 + rand() * 0.55, max: 0.9, color, size: 2 + rand() * 3.5 });
    }
  }

  private say(x: number, y: number, text: string, color: string, big = false): void {
    if (this.reducedMotion) return;
    // Labels that would stack on the same spot get nudged up instead.
    for (const l of this.labels) if (Math.abs(l.x - x) < 30 && Math.abs(l.y - y) < 12 && l.life > l.max * 0.5) y -= 14;
    this.labels.push({ x, y, text, color, life: big ? 1.4 : 0.85, max: big ? 1.4 : 0.85, big });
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
        this.burst(e.tx - (dx / d) * e.tr * 0.65, e.ty - (dy / d) * e.tr * 0.65, e.color, e.crit ? 18 : 9, e.crit ? 1.3 : 1);
        if (!this.reducedMotion) this.cues.push({ x: e.tx, y: e.ty, angle: Math.atan2(dy, dx), weaponId: e.weaponId, color: e.color, life: 0.24, max: 0.24 });
        const n = Number.isInteger(e.amount) ? String(e.amount) : e.amount.toFixed(1);
        this.say(e.tx, e.ty - 26, `-${n}`, INK, e.amount >= 8);
        if (e.crit) this.say(e.tx, e.ty - 50, 'crit', '#b4432b', true);
        if (e.amount >= 6 && !this.reducedMotion) this.shake = Math.min(7, 2 + e.amount * 0.35);
        if (loud) sfx.hit(e.weaponId, e.count, e.crit);
        break;
      }
      case 'growth':
        this.say(e.x, e.y, e.text, e.color);
        break;
      case 'parry':
        this.burst(e.x, e.y, '#f0c242', 12);
        this.say(e.tx, e.ty - 44, 'parry', '#a77b06');
        if (loud) sfx.parry();
        break;
      case 'clash':
        this.burst(e.x, e.y, '#f0c242', 10);
        this.say(e.x, e.y - 14, 'clang', '#a77b06');
        if (loud) sfx.clash();
        break;
      case 'shot':
        this.burst(e.x, e.y, e.color, 3, 0.5);
        if (loud) sfx.shot();
        break;
      case 'wall':
        if (loud) sfx.wall(e.speed);
        break;
      case 'bump':
        if (loud) sfx.bump(e.speed);
        break;
      case 'clone':
        this.burst(e.x, e.y, '#e65ad2', 10);
        this.say(e.x, e.y - 34, '+1 copy', '#b2329e');
        break;
      case 'swarm-down':
        this.say(e.x, e.y - 46, 'original down', '#b2329e', true);
        break;
      case 'charge':
        this.burst(e.x, e.y, '#e9cf55', 8, 0.7);
        this.say(e.x, e.y - 48, 'charge', '#8a7408');
        break;
      case 'charge-end':
        break;
      case 'poison':
        this.say(e.x, e.y, `-${e.dps.toFixed(2)}/s`, '#3f8f3a');
        break;
      case 'ko':
        this.burst(e.x, e.y, e.color, 40, 1.5);
        this.say(e.x, e.y - 54, 'KNOCKOUT', e.color, true);
        if (!this.reducedMotion) this.shake = 9;
        if (loud) sfx.ko();
        break;
    }
  }

  private animate(dt: number): void {
    if (this.reducedMotion) {
      this.sparks = [];
      this.labels = [];
      this.cues = [];
      this.shake = 0;
      return;
    }
    const g = 520;
    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const p = this.sparks[i]!;
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += g * 0.2 * dt;
      p.vx *= 0.97;
      if (p.life <= 0) this.sparks.splice(i, 1);
    }
    for (let i = this.labels.length - 1; i >= 0; i--) {
      const t = this.labels[i]!;
      t.life -= dt;
      t.y -= 24 * dt;
      if (t.life <= 0) this.labels.splice(i, 1);
    }
    for (let i = this.cues.length - 1; i >= 0; i--) {
      const c = this.cues[i]!;
      c.life -= dt;
      if (c.life <= 0) this.cues.splice(i, 1);
    }
    this.shake = Math.max(0, this.shake - dt * 30);
  }

  draw(): void {
    const c = this.ctx;
    const size = this.canvas.width;
    const scale = size / VIEW.w;
    const sx = !this.reducedMotion && this.shake ? (rand() - 0.5) * this.shake : 0;
    const sy = !this.reducedMotion && this.shake ? (rand() - 0.5) * this.shake : 0;
    c.setTransform(scale, 0, 0, scale, (-VIEW.x + sx) * scale, (-VIEW.y + sy) * scale);
    c.clearRect(VIEW.x - 20, VIEW.y - 20, VIEW.w + 40, VIEW.h + 40);
    drawArenaFloor(c);
    c.save();
    c.beginPath();
    c.rect(ARENA.x, ARENA.y, ARENA.w, ARENA.h);
    c.clip();
    const sim = this.sim;
    if (sim) {
      for (const f of sim.fighters) if (f.hp > 0 && f.weapon.id === 'trident') drawWhirlpool(c, f, this.reducedMotion ? 0 : sim.elapsed);
      for (const a of sim.arrows) drawArrow(c, a.x, a.y, a.vx, a.vy, a.color);
      for (const p of this.sparks) {
        c.globalAlpha = Math.max(0, Math.min(1, p.life / p.max));
        c.fillStyle = p.color;
        c.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
      }
      c.globalAlpha = 1;
      for (const cue of this.cues) drawCue(c, cue);
      for (const f of sim.fighters) {
        if (f.hp <= 0) continue;
        drawBall(c, f);
        if (!sim.active && sim.winner === f.side) {
          c.save();
          c.strokeStyle = '#d29b12';
          c.lineWidth = 2;
          c.setLineDash([3, 3]);
          c.beginPath();
          c.arc(f.x, f.y, f.r + 9, 0, Math.PI * 2);
          c.stroke();
          c.restore();
        }
      }
      for (const t of this.labels) {
        c.globalAlpha = Math.max(0, Math.min(1, (t.life / t.max) * 1.6));
        c.font = `${t.big ? 700 : 600} ${t.big ? 19 : 15}px ${FONT}`;
        c.textAlign = 'center';
        c.lineJoin = 'round';
        c.lineWidth = 3.5;
        c.strokeStyle = PAPER;
        c.strokeText(t.text, t.x, t.y);
        c.fillStyle = t.color;
        c.fillText(t.text, t.x, t.y);
      }
      c.globalAlpha = 1;
    } else if (this.preview) {
      // Squared up, weapons raised.
      drawBall(c, previewFighter(this.preview.left, 280, 420, -1.2));
      drawBall(c, previewFighter(this.preview.right, 460, 420, Math.PI + 1.2));
    }
    c.restore();
    drawArenaWalls(c);
  }
}
