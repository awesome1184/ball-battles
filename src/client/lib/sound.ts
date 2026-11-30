// Kenney's Impact Sounds (CC0), bundled with the app. Each cue picks one of a
// few recordings and nudges the pitch so a long fight doesn't sound looped.

import type { WeaponId } from '../../shared/engine/weapons.ts';
import { load, save } from './storage.ts';

const files = import.meta.glob('../sfx/*.mp3', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;

const byName: Record<string, string[]> = {};
for (const [path, url] of Object.entries(files)) {
  const name = path.replace(/^.*\//, '').replace(/_\d{3}\.mp3$/, '');
  (byName[name] ??= []).push(url);
}

const buffers = new Map<string, AudioBuffer>();
let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let loading: Promise<void> | null = null;
let voices = 0;
const lastAt: Record<string, number> = {};

let on = load<boolean>('bb-sound', true);
const listeners = new Set<(on: boolean) => void>();

export function soundOn(): boolean {
  return on;
}

export function onSoundChange(fn: (on: boolean) => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function setSound(next: boolean): void {
  on = next;
  save('bb-sound', next);
  if (master && ctx) master.gain.setTargetAtTime(next ? 1 : 0, ctx.currentTime, 0.01);
  listeners.forEach((fn) => fn(next));
  if (next) unlock();
}

function audio(): AudioContext | null {
  if (!on) return null;
  try {
    if (!ctx) {
      const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return null;
      ctx = new Ctor();
      master = ctx.createGain();
      master.gain.value = 0.8;
      master.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') void ctx.resume().catch(() => undefined);
    return ctx;
  } catch {
    return null;
  }
}

/** Call from a tap: browsers only start audio after a gesture. */
export function unlock(): Promise<void> {
  const c = audio();
  if (!c) return Promise.resolve();
  if (loading) return loading;
  loading = Promise.all(
    Object.values(byName)
      .flat()
      .map(async (url) => {
        try {
          const res = await fetch(url);
          buffers.set(url, await c.decodeAudioData(await res.arrayBuffer()));
        } catch {
          // a missing sound is not worth an error
        }
      })
  ).then(() => undefined);
  return loading;
}

function play(name: string, volume: number, rate: number, gap = 0.04, key = name): void {
  const c = audio();
  if (!c || voices >= 8) return;
  const urls = byName[name];
  if (!urls?.length) return;
  const url = urls[Math.floor(Math.random() * urls.length)]!;
  const buf = buffers.get(url);
  if (!buf) return;
  const now = c.currentTime;
  if (lastAt[key] !== undefined && now - lastAt[key]! < gap) return;
  lastAt[key] = now;
  const src = c.createBufferSource();
  const g = c.createGain();
  src.buffer = buf;
  src.playbackRate.value = rate * (0.96 + Math.random() * 0.08);
  g.gain.value = volume;
  src.connect(g);
  g.connect(master ?? c.destination);
  voices++;
  src.onended = () => {
    voices = Math.max(0, voices - 1);
  };
  src.start(now);
}

const IMPACTS: Record<WeaponId, [string, string]> = {
  sword: ['impactMetal_medium', 'impactPlate_heavy'],
  dagger: ['impactMetal_light', 'impactPunch_medium'],
  spear: ['impactMetal_medium', 'impactWood_medium'],
  axe: ['impactPunch_heavy', 'impactMetal_heavy'],
  hammer: ['impactPlate_heavy', 'impactSoft_heavy'],
  scythe: ['impactMetal_light', 'impactGeneric_light'],
  chakram: ['impactTin_medium', 'impactMetal_heavy'],
  trident: ['impactMetal_medium', 'impactPlate_medium'],
  bow: ['impactWood_light', 'impactGeneric_light'],
  lance: ['impactMetal_heavy', 'impactPlate_heavy'],
  duplicator: ['impactPunch_medium', 'impactSoft_medium']
};

export const sfx = {
  hit(id: WeaponId, count: number, crit: boolean): void {
    const pair = IMPACTS[id];
    const rise = Math.min(1, Math.max(0, count - 1) / 24);
    play(crit ? pair[1] : pair[Math.random() < 0.7 ? 0 : 1], (crit ? 1 : 0.78) + rise * 0.1, 0.95 + rise * 0.05, 0.035, `hit:${id}`);
  },
  parry(): void {
    play('impactBell_heavy', 0.7, 1.08, 0.08);
  },
  clash(): void {
    play('impactMetal_heavy', 0.7, 0.98, 0.08);
    play('impactBell_heavy', 0.25, 1.2, 0.08, 'ring');
  },
  shot(): void {
    play('impactWood_light', 0.3, 1.35, 0.06);
  },
  wall(speed: number): void {
    if (speed < 55) return;
    const s = Math.min(0.24, Math.max(0.06, speed / 720));
    play('impactGeneric_light', 0.18 + s * 0.6, 1.05 + s * 0.6, 0.06, 'wall');
  },
  bump(speed: number): void {
    if (speed < 45) return;
    const s = Math.min(0.32, Math.max(0.06, speed / 800));
    play('impactSoft_medium', 0.2 + s * 0.55, 0.92 + s * 0.15, 0.05, 'bump');
  },
  ko(): void {
    play('impactPunch_heavy', 0.95, 0.82, 0.12);
    play('impactBell_heavy', 0.45, 0.7, 0.12, 'ko-bell');
  },
  bell(): void {
    play('impactBell_heavy', 0.4, 0.82, 0.08, 'start');
  },
  tick(): void {
    play('impactGeneric_light', 0.3, 1.5, 0.05, 'ui');
  },
  coin(): void {
    play('impactTin_medium', 0.35, 1.6, 0.05, 'coin');
  }
};
