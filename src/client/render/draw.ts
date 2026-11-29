// Drawing the arena. Visual only: plain Math is fine in here.

import { ARENA, type Fighter, type Sim } from '../../shared/engine/sim.ts';
import {
  BALANCE,
  BALL_RADIUS,
  baseWeaponReach,
  STARTING_HP,
  WEAPON_BASE_LENGTH,
  weapon,
  type Weapon,
  type WeaponId
} from '../../shared/engine/weapons.ts';
import { spriteCanvas } from './sprites.ts';

export const INK = '#1b1a17';
export const PAPER = '#fbf7ea';

/** The part of the engine's world the canvas shows: the arena plus a lip. */
export const VIEW = { x: ARENA.x - 8, y: ARENA.y - 8, w: ARENA.w + 16, h: ARENA.h + 16 };

const ART_UNIT = WEAPON_BASE_LENGTH / 35;

export const FONT = '"Barlow Condensed", "Arial Narrow", sans-serif';

type Drawable = Pick<
  Fighter,
  'x' | 'y' | 'r' | 'angle' | 'reach' | 'baseReach' | 'weaponScale' | 'hp' | 'flash' | 'parryFlash' | 'poisonDps' | 'lanceCharging' | 'clone' | 'spearLength'
> & { weapon: Weapon };

export function drawWeapon(c: CanvasRenderingContext2D, f: Drawable): void {
  const w = f.weapon;
  if (w.duplicator) return;
  const art = spriteCanvas(w.id);
  if (!art) return;
  c.save();
  c.translate(f.x, f.y);
  c.rotate(f.angle);
  // Never paint over the ball itself.
  c.beginPath();
  c.rect(-1000, -1000, 2000, 2000);
  c.arc(0, 0, f.r + 1.5, 0, Math.PI * 2, true);
  c.clip('evenodd');
  c.imageSmoothingEnabled = false;
  // Sword and spear art is scaled to their real reach so what you see is what hits.
  const reachFit = w.id === 'spear' || w.id === 'sword' ? baseWeaponReach(w) / WEAPON_BASE_LENGTH : 1;
  const unit = ART_UNIT * (w.artScale ?? 1) * f.weaponScale * reachFit;
  const length = w.id === 'spear' ? f.spearLength : 1;
  c.translate(f.r - 2 * unit * length, 0);
  c.scale(unit, unit);
  if (w.id === 'spear') c.scale(length, BALANCE.spear.visualWidth);
  c.drawImage(art, 0, -12);
  c.restore();
}

function cloneStar(c: CanvasRenderingContext2D, r: number): void {
  c.save();
  c.translate(r * 0.72, -r * 0.76);
  c.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const rad = i % 2 === 0 ? 5.6 : 2.5;
    if (i === 0) c.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
    else c.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
  }
  c.closePath();
  c.fillStyle = '#ffd64d';
  c.strokeStyle = INK;
  c.lineWidth = 1.4;
  c.lineJoin = 'round';
  c.fill();
  c.stroke();
  c.restore();
}

export function drawBall(c: CanvasRenderingContext2D, f: Drawable, label = true): void {
  const r = f.r;
  c.save();
  c.translate(f.x, f.y);
  c.fillStyle = f.weapon.ball;
  c.beginPath();
  c.arc(0, 0, r, 0, Math.PI * 2);
  c.fill();
  c.strokeStyle = INK;
  c.lineWidth = Math.max(2, r * 0.08);
  c.stroke();
  if (f.weapon.duplicator && f.clone) cloneStar(c, r);
  if (f.poisonDps > 0) {
    c.strokeStyle = '#5aa64f';
    c.lineWidth = 3;
    c.setLineDash([5, 4]);
    c.beginPath();
    c.arc(0, 0, r + 5, 0, Math.PI * 2);
    c.stroke();
    c.setLineDash([]);
  }
  if (f.lanceCharging) {
    c.globalAlpha = 0.2;
    c.fillStyle = '#4ba9f1';
    c.beginPath();
    c.arc(0, 0, r + 2, 0, Math.PI * 2);
    c.fill();
    c.globalAlpha = 0.95;
    c.strokeStyle = '#268edb';
    c.lineWidth = Math.max(2.5, r * 0.11);
    c.beginPath();
    c.arc(0, 0, r + 5, 0, Math.PI * 2);
    c.stroke();
    c.globalAlpha = 1;
  }
  if (f.parryFlash > 0) {
    c.strokeStyle = '#f0c242';
    c.lineWidth = 4;
    c.globalAlpha = Math.min(1, f.parryFlash * 4);
    c.beginPath();
    c.arc(0, 0, r + 7, 0, Math.PI * 2);
    c.stroke();
    c.globalAlpha = 1;
  }
  if (label) {
    const text = String(Math.max(0, Math.ceil(f.hp)));
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.font = `700 ${r > 23 ? 21 : 16}px ${FONT}`;
    c.lineJoin = 'round';
    c.lineWidth = 3;
    c.strokeStyle = PAPER;
    c.strokeText(text, 0, 1);
    c.fillStyle = INK;
    c.fillText(text, 0, 1);
  }
  if (f.flash > 0) {
    c.fillStyle = `rgba(255,255,255,${Math.min(0.72, f.flash * 4)})`;
    c.beginPath();
    c.arc(0, 0, r, 0, Math.PI * 2);
    c.fill();
  }
  c.restore();
  drawWeapon(c, f);
}

export function drawWhirlpool(c: CanvasRenderingContext2D, f: Fighter, t: number): void {
  const tip = f.r + f.reach * f.weaponScale;
  c.save();
  c.translate(f.x + Math.cos(f.angle) * tip, f.y + Math.sin(f.angle) * tip);
  c.rotate(-t * 2.2);
  c.strokeStyle = '#2f9d96';
  c.lineWidth = 1.5;
  c.globalAlpha = 0.25;
  c.setLineDash([3, 6]);
  c.beginPath();
  c.arc(0, 0, f.pullRadius, 0, Math.PI * 2);
  c.stroke();
  c.setLineDash([]);
  c.globalAlpha = 0.45;
  c.lineWidth = 3;
  for (let i = 0; i < 3; i++) {
    const a = (i * Math.PI * 2) / 3;
    c.beginPath();
    c.arc(0, 0, 82 + i * 13, a + t * 0.35, a + 1.35 + t * 0.35);
    c.stroke();
  }
  c.globalAlpha = 0.12;
  c.fillStyle = '#59d8cb';
  c.beginPath();
  c.arc(0, 0, 48, 0, Math.PI * 2);
  c.fill();
  c.restore();
}

export type Cue = { x: number; y: number; angle: number; weaponId: WeaponId; color: string; life: number; max: number };

/** The short slash / thrust / ring drawn where a hit lands. */
export function drawCue(c: CanvasRenderingContext2D, e: Cue): void {
  const t = Math.max(0, Math.min(1, e.life / e.max));
  const r = 17 + (1 - t) * 26;
  c.save();
  c.translate(e.x, e.y);
  c.rotate(e.angle);
  c.globalAlpha = t * 0.9;
  c.strokeStyle = e.color;
  c.fillStyle = e.color;
  c.lineCap = 'square';
  if (e.weaponId === 'spear' || e.weaponId === 'lance') {
    c.lineWidth = 4;
    c.beginPath();
    c.moveTo(-23, 0);
    c.lineTo(30, 0);
    c.stroke();
    c.beginPath();
    c.moveTo(30, 0);
    c.lineTo(20, -7);
    c.lineTo(20, 7);
    c.closePath();
    c.fill();
  } else if (e.weaponId === 'hammer') {
    c.lineWidth = 4;
    c.beginPath();
    c.arc(0, 0, r * 0.9, 0, Math.PI * 2);
    c.stroke();
    c.lineWidth = 2;
    c.beginPath();
    c.arc(0, 0, r * 0.55, 0, Math.PI * 2);
    c.stroke();
  } else if (e.weaponId === 'trident') {
    c.lineWidth = 3;
    for (let k = -1; k <= 1; k++) {
      c.beginPath();
      c.moveTo(-15, k * 8);
      c.lineTo(27, k * 8);
      c.stroke();
    }
  } else if (e.weaponId === 'bow') {
    c.lineWidth = 2.5;
    for (let k = 0; k < 8; k++) {
      const a = (k * Math.PI) / 4;
      c.beginPath();
      c.moveTo(Math.cos(a) * 7, Math.sin(a) * 7);
      c.lineTo(Math.cos(a) * r * 0.8, Math.sin(a) * r * 0.8);
      c.stroke();
    }
  } else {
    c.lineWidth = e.weaponId === 'axe' ? 5 : 3;
    c.beginPath();
    c.arc(0, 0, r, -0.95, 0.95);
    c.stroke();
    c.beginPath();
    c.arc(0, 0, r * 0.68, -0.65, 0.65);
    c.stroke();
  }
  c.restore();
}

export function drawArrow(c: CanvasRenderingContext2D, x: number, y: number, vx: number, vy: number, color: string): void {
  c.save();
  c.translate(x, y);
  c.rotate(Math.atan2(vy, vx));
  c.strokeStyle = INK;
  c.lineWidth = 4.5;
  c.beginPath();
  c.moveTo(-17, 0);
  c.lineTo(13, 0);
  c.stroke();
  c.fillStyle = color;
  c.beginPath();
  c.moveTo(22, 0);
  c.lineTo(9, -7);
  c.lineTo(9, 7);
  c.closePath();
  c.fill();
  c.lineWidth = 1.8;
  c.beginPath();
  c.moveTo(-17, 0);
  c.lineTo(-22, -5);
  c.moveTo(-17, 0);
  c.lineTo(-22, 5);
  c.stroke();
  c.restore();
}

export function drawArenaFloor(c: CanvasRenderingContext2D): void {
  c.fillStyle = PAPER;
  c.fillRect(ARENA.x, ARENA.y, ARENA.w, ARENA.h);
  // Faint floor lines, like a gym floor drawn in pencil.
  c.save();
  c.strokeStyle = 'rgba(27,26,23,0.07)';
  c.lineWidth = 1;
  for (let y = ARENA.y + 42; y < ARENA.y + ARENA.h; y += 42) {
    c.beginPath();
    c.moveTo(ARENA.x, y);
    c.lineTo(ARENA.x + ARENA.w, y);
    c.stroke();
  }
  c.beginPath();
  c.arc(ARENA.x + ARENA.w / 2, ARENA.y + ARENA.h / 2, 46, 0, Math.PI * 2);
  c.stroke();
  c.restore();
}

export function drawArenaWalls(c: CanvasRenderingContext2D): void {
  c.strokeStyle = INK;
  c.lineWidth = 3;
  c.strokeRect(ARENA.x, ARENA.y, ARENA.w, ARENA.h);
}

export function previewFighter(id: WeaponId, x: number, y: number, angle: number): Drawable {
  const w = weapon(id);
  return {
    weapon: w,
    x,
    y,
    r: BALL_RADIUS,
    angle,
    reach: baseWeaponReach(w),
    baseReach: baseWeaponReach(w),
    weaponScale: 1,
    hp: STARTING_HP,
    flash: 0,
    parryFlash: 0,
    poisonDps: 0,
    lanceCharging: false,
    clone: false,
    spearLength: 1
  };
}

/** A ball with its weapon cocked up and to the right, fitted to a square canvas. */
export function drawIcon(canvas: HTMLCanvasElement, id: WeaponId, flip = false): void {
  const c = canvas.getContext('2d');
  if (!c) return;
  const size = canvas.width;
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.clearRect(0, 0, size, size);
  const w = weapon(id);
  const r = BALL_RADIUS;
  const a = -0.75;
  // The unarmed duplicator gets the same frame as a sword so it isn't drawn huge.
  const len = r + (w.duplicator ? 72 : baseWeaponReach(w) * (w.artScale ?? 1));
  const pad = 9;
  const tipX = Math.cos(a) * len;
  const tipY = Math.sin(a) * len;
  const minX = -r;
  const maxX = Math.max(r, tipX + pad);
  const minY = Math.min(-r, tipY - pad);
  const maxY = r;
  const scale = (size * 0.9) / Math.max(maxX - minX, maxY - minY);
  c.save();
  if (flip) {
    c.translate(size, 0);
    c.scale(-1, 1);
  }
  c.translate(size / 2 - (scale * (minX + maxX)) / 2, size / 2 - (scale * (minY + maxY)) / 2);
  c.scale(scale, scale);
  drawBall(c, previewFighter(id, 0, 0, a), false);
  c.restore();
}

export function liveFighters(sim: Sim): Fighter[] {
  return sim.fighters.filter((f) => f.hp > 0);
}
