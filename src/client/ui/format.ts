import type { Fighter, Sim, Side } from '../../shared/engine/sim.ts';
import { BALANCE, RULES, weapon, type WeaponId } from '../../shared/engine/weapons.ts';

export const money = (n: number): string => Math.floor(n).toLocaleString('en-US');

export function clock(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export function untilNext(ms: number): string {
  const m = Math.max(1, Math.round(ms / 60000));
  if (m < 60) return `${m}m`;
  return `${Math.floor(m / 60)}h ${m % 60}m`;
}

export const sideName = (side: Side): string => (side === 'left' ? 'red' : 'blue');

const fix = (n: number): string => String(Number(n.toFixed(1)));

/** The one number per weapon worth watching, as it grows. */
export function statLine(team: Fighter[], foes: Fighter[], id: WeaponId): string {
  const f = team.find((x) => x.hp > 0 && x.main) ?? team.find((x) => x.hp > 0) ?? team[0];
  const w = weapon(id);
  switch (w.id) {
    case 'sword':
      return `dmg ${fix(f?.combatDamage ?? 1)}`;
    case 'dagger':
      return `spin ${fix(f?.spin ?? w.spin * RULES.spinMultiplier)}`;
    case 'spear':
      return `dmg ${fix(f?.combatDamage ?? 1)} · ${Math.round(f ? f.reach * f.weaponScale : 36)}px`;
    case 'axe':
      return `crit ${fix(f?.critChance ?? 3)}% for ${fix(f?.critDamage ?? 3)}`;
    case 'hammer':
      return `spin ${fix(f?.hammerSpinSpeed ?? 1)} / ${fix(f?.hammerMaxSpin ?? 1)}`;
    case 'scythe':
      return `poison ${foes.reduce((s, x) => s + x.poisonDps, 0).toFixed(2)}/s`;
    case 'chakram':
      return `dmg ${fix(f?.combatDamage ?? 1)} · spin ${fix(f?.spin ?? w.spin * RULES.spinMultiplier)}`;
    case 'trident':
      return `dmg ${fix(f?.combatDamage ?? 1)} · pull ${Math.round(f?.pullPower ?? BALANCE.trident.startingPullPower)}`;
    case 'bow':
      return `${f?.projectileShots ?? 3} arrows a volley`;
    case 'lance':
      return `charge dmg ${fix(f?.combatDamage ?? 1)}`;
    case 'duplicator':
      return `${team.filter((x) => x.hp > 0).length || 1}/${BALANCE.duplicator.cap} balls`;
  }
}

export function teamHp(sim: Sim, side: Side): { hp: number; max: number } {
  const t = sim.teams[side];
  return { hp: t.reduce((s, f) => s + Math.max(0, f.hp), 0), max: t.reduce((s, f) => s + f.maxHp, 0) };
}
