// Winded (essoufflement, December 2026): dodging tires. Each dodge (a strike, a breath, a missile,
// a blade…) adds one notch to the card's breath gauge, up to WINDED_MAX; each notch takes the rules'
// `essoufflement` points (10) off its dodge chance (mechanics/dodge.ts); at 0, no gauge at all. The card gets its breath back one notch at a time:
// each strike it takes (even blocked), and each opponent's turn in which nothing tried to hit it.
// Never for good: a fighter coming in (relay) starts fresh, and nothing carries over between combats.

import { emit, id, opponent, type Combat } from '../combat/combat.ts';
import type { Flow } from '../combat/flow.ts';
import type { Side } from '../combat/state.ts';

export const WINDED_MAX = 3;

// Its part of a card's status (combat/state.ts).
export type WindedState = {
  winded: number; // notches of the breath gauge, 0 to WINDED_MAX
  windedTargeted: boolean; // something tried to hit it during the opponent's current turn
};
export const windedState = (): WindedState => ({ winded: 0, windedTargeted: false });

// Points off its dodge chance.
export const windedMalus = (c: Combat, d: Side): number => d.status.winded * c.rules.essoufflement;

// A dodge is tried on it (dodges(), mechanics/dodge.ts): it is being attacked this turn.
export function windedTargeted(d: Side): void {
  d.status.windedTargeted = true;
}

// It dodged: one notch more.
export function windedOnDodge(c: Combat, d: Side): void {
  if (c.rules.essoufflement <= 0 || d.status.winded >= WINDED_MAX) return;
  d.status.winded++;
  // said after the dodge itself (its caller emits it): played with the effects that follow
  const level = d.status.winded,
    pts = windedMalus(c, d);
  c.pendingEffects.push(() => emit(c, { type: 'winded', side: id(c, d), level, pts }));
}

function recover(c: Combat, d: Side): void {
  if (d.status.winded <= 0 || d.hp <= 0) return;
  d.status.winded--;
  emit(c, {
    type: 'breathRecovered',
    side: id(c, d),
    level: d.status.winded,
    pts: windedMalus(c, d),
  });
}

// It takes a strike (combat/attack.ts, hit): one notch back.
export function windedOnHit(c: Combat, d: Side): void {
  recover(c, d);
}

// End of a card's turn (combat/moments.ts): its opponent, left alone this turn, gets one notch back.
export function windedEnd(c: Combat, s: Side): Flow {
  const d = opponent(c, s);
  if (!d.status.windedTargeted) recover(c, d);
  d.status.windedTargeted = false;
  return undefined;
}
