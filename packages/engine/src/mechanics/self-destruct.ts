// Self-destruct (autodestruction, December 2026: a programming module, mechanics/programming.ts):
// when the card goes down for good (no revive, no reconstruction brought it back), it explodes on
// its opponent for `pctexplo` % of its own max HP (20 when empty). An explosion: a Machine takes more
// (its nature's sensitivity, mechanics/nature.ts); nothing dodges it, nothing blocks it. Once per
// card. The opponent may fall with it: both down at once, as any double knock-out.

import { emit, id, opponent, raw, round, type Combat } from '../combat/combat.ts';
import { damage } from '../combat/damage.ts';
import type { Side } from '../combat/state.ts';
import { natureHit } from './nature.ts';

// Its part of a card's status (combat/state.ts).
export type SelfDestructState = { selfDestructed: boolean };
export const selfDestructState = (): SelfDestructState => ({ selfDestructed: false });

const pctOf = (s: Side): number =>
  s.passives
    .filter((p) => p.type === 'autodestruction')
    .reduce((q, p) => Math.max(q, +raw(p.pctexplo) || 20), 0);

// Right after a lethal hit (combat/damage.ts): played once the revives are settled.
export function selfDestructOnLethal(c: Combat, d: Side): void {
  if (d.status.selfDestructed || !pctOf(d)) return;
  c.pendingEffects.push(() => {
    if (d.hp > 0 || d.status.selfDestructed) return; // brought back meanwhile
    const x = opponent(c, d);
    if (x.hp <= 0) return; // its death may end the combat: it explodes anyway
    d.status.selfDestructed = true;
    const pct = pctOf(d);
    emit(c, { type: 'selfDestructed', side: id(c, d), target: id(c, x), pct });
    const n = natureHit(c, d, x, 'explosion', Math.max(1, round((d.maxHp * pct) / 100)));
    const dealt = damage(c, d, x, n);
    emit(c, { type: 'damaged', side: id(c, x), amount: dealt, cause: 'selfDestruct' });
  });
}
