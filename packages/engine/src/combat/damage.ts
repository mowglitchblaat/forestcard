// Damage and healing, and the order of a lethal hit (legacy/docs/workflow-combat.md, schema 3):
//   0. a form taken at its death (mechanics/transformation.ts), before everything, except an
//      execution and the knell;
//   1. avoid-death, BEFORE everything (revive included): magic, then passive, then trap; the card
//      stays at 1 HP, the damage line shows first, the protection right after
//      (mechanics/avoid-death.ts). While the trap resolves the card is at 1 HP: a counter-trap that
//      kills it then (missiles…) wins, the protection saves nothing;
//   2. no protection: the other "owner dies" traps fire now; a trap holding a revive is kept for the
//      death: the card shatters, the trap is revealed (a counter-trap may destroy or steal it), then
//      the card reforms only if the trap still holds (mechanics/revive.ts);
//   3. otherwise revive, if a source is left; never after detonation damage (c.noRevive), the card is
//      "reduced to ashes" (mechanics/revive.ts).

import { avoidDeath, breakAvoidDeath } from '../mechanics/avoid-death.ts';
import { healReduction } from '../mechanics/bleed.ts';
import { knellCheck } from '../mechanics/knell.ts';
import { furyOnHeal, furyOnLoss } from '../mechanics/fury.ts';
import { weakened } from '../mechanics/contamination.ts';
import { shareHeal, sharedParts } from '../mechanics/parasite.ts';
import { reviveOnLethal, reviveTrapOnLethal, type TrapRevive } from '../mechanics/revive.ts';
import { selfDestructOnLethal } from '../mechanics/self-destruct.ts';
import { transformOnLethal } from '../mechanics/transformation.ts';
import { emit, id, round, type Combat } from './combat.ts';
import type { Side } from './state.ts';
import { scan } from './traps.ts';
import { natureHeal, natureHit } from '../mechanics/nature.ts';

export function heal(c: Combat, s: Side, n: number): void {
  if (s.hp <= 0) return;
  const reduction = healReduction(c, s);
  if (reduction) n = round((n * (100 - reduction)) / 100);
  n = natureHeal(c, s, n); // its natures heal it more, or less (mechanics/nature.ts)
  // parasitic links, both ways: a share of the heal goes to the other card (mechanics/parasite.ts)
  const parts = sharedParts(c, s, n);
  n = Math.min(n - parts.reduce((q, z) => q + z.amount, 0), s.maxHp - s.hp);
  if (n > 0) {
    s.hp += n;
    emit(c, { type: 'healed', side: id(c, s), amount: n, revive: !!c.reviving, stolen: false });
    furyOnHeal(c, s); // an incandescent fury loses a gain (mechanics/fury.ts)
    scan(c, { kind: 'heal', who: id(c, s) });
  }
  shareHeal(c, s, parts, heal);
}

// Life steal (December 2026): n HP taken back raw, not a heal. Nothing reduces it or raises it (healing
// reduction, a nature's heals), nothing shares it (parasite), and it triggers nothing a heal triggers
// (fury, « when … heals » conditions). Only the max HP caps it.
export function steal(c: Combat, s: Side, n: number): void {
  if (s.hp <= 0) return;
  n = Math.min(n, s.maxHp - s.hp);
  if (n <= 0) return;
  s.hp += n;
  emit(c, { type: 'healed', side: id(c, s), amount: n, revive: false, stolen: true });
}

// Applies n damage from src to dst and returns the damage actually dealt. The caller emits the
// `damaged` event, whose flush plays what this function deferred.
export function damage(c: Combat, src: Side, dst: Side, n: number): number {
  n = Math.max(0, round(weakened(dst, n))); // a weak card takes more (mechanics/contamination.ts)
  if (c.source === 'piege') n = natureHit(c, src, dst, 'piege', n); // a trap (mechanics/nature.ts)
  if (dst.hp <= 0) return 0; // already down: no new damage, no avoid-death replayed
  let after: (() => void) | null = null;
  let trapRevive: TrapRevive | null = null;
  if (n >= dst.hp) {
    // A form taken at its death comes first: it stays at 1 HP, the damage line shows, then it takes
    // its form (mechanics/transformation.ts). An execution and the knell still kill it.
    const transform = transformOnLethal(c, dst);
    if (transform) {
      after = transform;
      n = dst.hp - 1;
    }
    // An execution ignores avoid-death, and breaks it; the knell ignores it.
    else if (!c.executing && !c.knelling) {
      // While its protection resolves, the card hangs on at 1 HP: what answers its avoid-death trap
      // (a counter-trap, adv_piege) hits the card the lethal hit left, not its HP from before.
      const before = dst.hp;
      dst.hp = 1;
      after = avoidDeath(c, dst);
      if (dst.hp <= 0) {
        // Finished meanwhile (its death is already played): the lethal hit left it at 1 HP, and
        // `after` only shows the trap's held announcement after the damage line.
        src.damageDealt += before - 1;
        if (after) c.pendingEffects.push(after);
        return before - 1;
      }
      dst.hp = before;
      if (after) n = dst.hp - 1;
    } else if (c.executing) breakAvoidDeath(c, dst);
    if (!after) trapRevive = reviveTrapOnLethal(c, dst);
  }
  const lethal = n >= dst.hp;
  dst.hp = Math.max(0, dst.hp - n); // HP stop at 0, never negative
  if (n > 0) furyOnLoss(c, dst); // an incandescent fury gains (mechanics/fury.ts)
  src.damageDealt += n;
  if (lethal) reviveOnLethal(c, dst, trapRevive);
  if (lethal) selfDestructOnLethal(c, dst); // a machine explodes, once its revives are settled
  if (after) c.pendingEffects.push(after);
  // the knell: HP now under its shadow takes the card, right after the damage line
  if (dst.status.knell && !c.knelling && dst.hp > 0)
    c.pendingEffects.push(() => knellCheck(c, dst));
  c.pendingEffects.push(() => scan(c, { kind: 'hp' })); // effects play right after the damage, not before
  return n;
}
