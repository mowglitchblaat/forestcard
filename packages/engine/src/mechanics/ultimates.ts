// Ultimates: the card's own, and those it stole or copied. One fires after X rounds (apres_tours),
// when a card activates (sur_carte), on an event or under X % of HP (udecl: mechanics/triggers.ts), with a delay between two uses (delai_tours) and a number of
// uses (utilisations); a programmed ultimate is one more slot (mechanics/programming.ts). An inhibiting rooting holds them until it ends (mechanics/rooting.ts). Effects: steal the opponent's (vol_ultime), copy it (copie_ultime: the
// opponent keeps its own), reset a card's (reset_ultime).

import { gagTnt } from './gag.ts';
import { emit, id, opponent, over, raw, type Combat } from '../combat/combat.ts';
import type { EffectContext, EffectRules } from '../combat/effect-context.ts';
import { applyEffect } from '../combat/effects.ts';
import type { Flow } from '../combat/flow.ts';
import type { Side } from '../combat/state.ts';
import { scan } from '../combat/traps.ts';
import { inhibited } from './rooting.ts';
import { counterUltimate, stateReady, ultimateEffect } from './ultimate-modes.ts';
import { natureUltimateDelay } from './nature.ts';

// 2. The ultimates that can fire do, in the order the card holds them.
export function ultimate(c: Combat, s: Side): Flow {
  if (s.hp <= 0) return 'stop';
  for (const slot of s.ultimates.slice()) {
    const u = slot.effect;
    if (!u || !u.type) continue;
    if (raw(u.utilisations) > 0 && slot.uses >= raw(u.utilisations)) continue;
    const slow = natureUltimateDelay(c, s); // a slow nature (mechanics/nature.ts)
    if (slot.uses > 0 && c.round - slot.lastRound < (u.delai_tours || 0) + slow) continue;
    if (!slot.uses && c.round - slot.lastRound < (u.delai_tours || 0)) continue;
    // The turns it played in the duels before this one count (relay.ts); a programmed ultimate had
    // them taken off its own X already.
    const played = c.round + (slot.programmed ? 0 : s.earlierTurns);
    // State triggers: checked at the start of its turn (mechanics/triggers.ts for the events).
    const state = stateReady(c, s, slot);
    if (
      !(
        (u.apres_tours && played >= u.apres_tours + slow) ||
        (u.sur_carte && s.cardActivated) ||
        slot.triggered ||
        state
      )
    )
      continue;
    // an inhibiting rooting holds it: it waits, its conditions still met, and fires once free
    if (inhibited(s)) {
      emit(c, { type: 'ultimateHeld', side: id(c, s) });
      continue;
    }
    slot.uses++;
    slot.lastRound = c.round;
    s.cardActivated = 0;
    slot.triggered = 0;
    const pg = slot.programmed;
    if (pg)
      emit(c, {
        type: 'programmedUltimate',
        side: id(c, s),
        n: pg.n,
        left: Math.max(0, raw(u.utilisations) - slot.uses),
        label: pg.label,
        effectType: pg.effectType,
        drawn: pg.drawn,
      });
    else emit(c, { type: 'ultimateTriggered', side: id(c, s) });
    // the opponent's counter-ultimate answers it: it does nothing (mechanics/ultimate-modes.ts)
    if (counterUltimate(c, s)) {
      if (over(c)) break;
      continue;
    }
    // a gagged card: a TNT goes off instead of its ultimate (mechanics/gag.ts)
    if (gagTnt(c, s)) {
      if (over(c)) break;
      continue;
    }
    const previousSource = c.source;
    c.source = 'ultime';
    applyEffect(c, ultimateEffect(c, s, slot), s, opponent(c, s));
    c.source = previousSource;
    scan(c, { kind: 'ultimate', by: id(c, s) });
    if (over(c)) break;
  }
  return undefined;
}

// Copy: the opponent KEEPS its ultimate, the card gets a fresh copy.
export function copyUltimateEffect({ c, o, x }: EffectContext): void {
  const slot = x.ultimates.find(
    (z) => z.effect && z.effect.type && z.effect.type !== 'copie_ultime',
  );
  if (!slot) emit(c, { type: 'noUltimateToCopy', side: id(c, x) });
  else if (o.ultimates.some((z) => z.effect === slot.effect || z.copiedFrom === slot.effect))
    emit(c, { type: 'ultimateAlreadyHeld', side: id(c, o) });
  else {
    o.ultimates.push({ effect: slot.effect, uses: 0, lastRound: -99, copiedFrom: slot.effect });
    emit(c, { type: 'ultimateCopied', side: id(c, o), from: id(c, x) });
  }
}

export function stealUltimateEffect({ c, o, x }: EffectContext): void {
  const slot = x.ultimates.find((z) => z.effect && z.effect.type);
  if (slot) {
    x.ultimates = x.ultimates.filter((z) => z !== slot);
    o.ultimates.push({ effect: slot.effect, uses: 0, lastRound: -99 });
    emit(c, { type: 'ultimateStolen', side: id(c, o), from: id(c, x) });
  } else emit(c, { type: 'noUltimateToSteal', side: id(c, x) });
}

export function resetUltimateEffect({ c, target: T }: EffectContext): void {
  T.ultimates.forEach((slot) => {
    slot.uses = 0;
    slot.lastRound = -99;
  });
  emit(c, { type: 'ultimateReset', side: id(c, T) });
}

// Its effects (the registry of effects.ts).
export const effects = {
  copie_ultime: { run: copyUltimateEffect, once: true, withoutTarget: true },
  vol_ultime: { run: stealUltimateEffect, once: true, withoutTarget: true },
  reset_ultime: { run: resetUltimateEffect, once: true },
} satisfies EffectRules;
