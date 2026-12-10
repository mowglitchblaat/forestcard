// Life steal:
//   - passive vol_pct_atq: with its chance, a strike that dealt damage takes back a percent of it;
//   - effect vol_vie: direct damage, taken back in full.
// Raw, not a heal (combat/damage.ts, steal).
// (A transcendence's own life steal lives with the transcendence.)

import { summonsShield } from './summon.ts';
import type { Attack, Strike } from '../combat/attack.ts';
import { damage, steal } from '../combat/damage.ts';
import { emit, flush, id, raw, roll, round, type Combat } from '../combat/combat.ts';
import type { EffectContext, EffectRules } from '../combat/effect-context.ts';
import type { StrikeFlow } from '../combat/flow.ts';
import { natureLifeSteal } from './nature.ts';

// A strike that landed and dealt damage.
export function lifeStealOnHit(c: Combat, { a }: Attack, st: Strike): StrikeFlow {
  if (st.n > 0)
    a.passives
      .filter((p) => p.type === 'vol_pct_atq')
      .forEach((p) => {
        if (roll(c, p.chance))
          steal(c, a, natureLifeSteal(c, a, round((st.n * raw(p.pctatq)) / 100)));
      });
  return undefined;
}

export function lifeStealEffect({ c, e, o, x }: EffectContext): void {
  const before = c.pendingEffects.length;
  const n = damage(c, o, x, summonsShield(c, x, raw(e.val))); // a protector takes it first
  // what this damage set off (the victim's trap, an avoided death…) waits for the HP to be taken
  const setOff = c.pendingEffects.splice(before);
  emit(c, { type: 'damaged', side: id(c, x), amount: n, cause: 'lifeSteal' });
  steal(c, o, natureLifeSteal(c, o, n));
  c.pendingEffects.push(...setOff);
  flush(c);
}

// Its effects (the registry of effects.ts).
export const effects = {
  vol_vie: { run: lifeStealEffect, once: true },
} satisfies EffectRules;
