// Dodge return (retour_esquive, « Retour de bambou », December 2026), decided by the author: what a card
// dodges is not lost. While it holds this effect (in one of its forms, its ultimate, its magic or its
// trap), each strike it dodges stores the damage that strike was about to deal: the attacker's ATQ
// with its boosts (rage, blaze, fury, doubling), before any block, reduction or critical hit.
//
// The effect gives it back at once: `val` % of the store (100), `plafond` at most (80), as direct
// damage (a protector creature takes it first); the store is empty after it.
//
// It has a price, the card's own: it falls asleep and skips its next attack (`tours`, 1), then wakes
// up tired, its ATQ down by a fatigue's level (`niveau`, II) for `fattours` of its turns (2). It is
// not a status: no purification, mist or nature takes it. An empty store gives nothing back, and
// costs nothing.

import type { Attack } from '../combat/attack.ts';
import { emit, id, round, type Combat } from '../combat/combat.ts';
import { damage } from '../combat/damage.ts';
import type { EffectContext, EffectRules } from '../combat/effect-context.ts';
import type { Flow } from '../combat/flow.ts';
import type { Side } from '../combat/state.ts';
import type { EffectData, Num } from '../model/card.ts';
import { levelOf } from '../model/levels.ts';
import { blazeBonus } from './blaze.ts';
import { damageFactor } from './double-damage.ts';
import { fatiguePct } from './fatigue.ts';
import { furyBonus } from './fury.ts';
import { overloadMalus } from './overload.ts';
import { rageBonus } from './rage.ts';
import { summonsShield } from './summon.ts';

// asleep: attacks still to skip; pct, turns: the tiredness to come, then under way; lost: ATQ it took
export type Backlash = { asleep: number; pct: number; turns: number; lost: number };

// Its part of a card's status (combat/state.ts).
export type DodgeReturnState = {
  dodgeStore: number; // damage dodged, not given back yet
  backlash: Backlash | null;
};
export const dodgeReturnState = (): DodgeReturnState => ({ dodgeStore: 0, backlash: null });

const DEFAULTS = { val: 100, plafond: 80, tours: 1, fattours: 2 } as const;
const or = (v: Num, fallback: number): number =>
  v === null || v === undefined || v === '' ? fallback : Math.max(0, +v || 0);

const names = (e: EffectData | null | undefined): boolean =>
  !!e && (e.type === 'retour_esquive' || !!e.briques?.some((b) => b?.type === 'retour_esquive'));

// Does it hold the effect, in a form, its ultimate, its magic or its trap?
function stores(s: Side): boolean {
  const base = s.status.transformBase?.fighter ?? s.fighter;
  const forms = (base as { formes?: unknown }).formes;
  if (
    Array.isArray(forms) &&
    forms.some(
      (f: { effets?: EffectData[] | null; ultime?: EffectData | null } | null) =>
        names(f?.ultime) || (Array.isArray(f?.effets) && f.effets.some(names)),
    )
  )
    return true;
  return (
    s.ultimates.some((u) => names(u.effect)) || names(s.magic.effet) || names(s.trap.effet?.effet)
  );
}

// A strike of the attack was dodged: what it was about to deal goes to the store. Returns whether the
// card stores its dodges.
export function storeDodge(c: Combat, { a, d, idd }: Attack): boolean {
  if (!stores(d)) return false;
  const amount = Math.max(
    0,
    round(
      a.atq * damageFactor(a) +
        rageBonus(a) +
        blazeBonus(c, a) +
        furyBonus(c, a) -
        overloadMalus(c, a),
    ),
  );
  if (amount > 0) {
    d.status.dodgeStore += amount;
    emit(c, { type: 'dodgeStored', side: idd, amount, total: d.status.dodgeStore });
  }
  return true;
}

function dodgeReturnEffect({ c, e, o, x }: EffectContext): void {
  const stored = o.status.dodgeStore;
  if (stored <= 0 || x.hp <= 0) return;
  o.status.dodgeStore = 0;
  const power = Math.min(
    or(e.plafond, DEFAULTS.plafond),
    round((stored * or(e.val, DEFAULTS.val)) / 100),
  );
  const asleep = or(e.tours, DEFAULTS.tours);
  const turns = or(e.fattours, DEFAULTS.fattours);
  tired(c, o); // a former tiredness ends before the new one
  o.status.backlash =
    asleep > 0 || turns > 0
      ? {
          asleep,
          pct: fatiguePct(c, e.niveau ? levelOf('fatigue', e) : 2),
          turns,
          lost: 0,
        }
      : null;
  emit(c, { type: 'dodgeReturned', side: id(c, o), target: id(c, x), stored, power });
  const dealt = damage(c, o, x, summonsShield(c, x, power));
  emit(c, { type: 'damaged', side: id(c, x), amount: dealt, cause: 'dodgeReturn' });
  if (asleep > 0 && o.hp > 0) emit(c, { type: 'fellAsleep', side: id(c, o), attacks: asleep });
}

// The ATQ a tiredness took comes back.
function tired(c: Combat, s: Side): void {
  const b = s.status.backlash;
  s.status.backlash = null;
  if (!b || b.lost <= 0) return;
  s.atq += b.lost;
  emit(c, {
    type: 'statChanged',
    side: id(c, s),
    stat: 'atq',
    delta: b.lost,
    cause: 'backlashEnded',
  });
}

// Can it attack: asleep, it does not (a step of CAN_ATTACK).
export function asleep(c: Combat, { a, ia }: Attack): Flow {
  const b = a.status.backlash;
  if (!b || b.asleep <= 0) return undefined;
  b.asleep--;
  emit(c, { type: 'cannotAttack', side: ia, reason: 'asleep' });
  return 'stop';
}

// End of its turn (a step of END_OF_TURN): awake, the tiredness starts, then counts down.
export function backlashEnd(c: Combat, s: Side): Flow {
  const b = s.status.backlash;
  if (!b || b.asleep > 0) return undefined;
  if (b.lost > 0) {
    if (--b.turns <= 0) tired(c, s);
    return undefined;
  }
  b.lost = b.turns > 0 ? Math.min(s.atq, round((s.atq * b.pct) / 100)) : 0;
  if (b.lost <= 0) {
    s.status.backlash = null;
    return undefined;
  }
  s.atq -= b.lost;
  emit(c, { type: 'statChanged', side: id(c, s), stat: 'atq', delta: -b.lost, cause: 'backlash' });
  return undefined;
}

// Its effects (the registry of effects.ts).
export const effects = {
  retour_esquive: { run: dodgeReturnEffect, once: true, withoutTarget: true },
} satisfies EffectRules;
