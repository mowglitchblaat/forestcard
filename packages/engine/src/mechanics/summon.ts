// Summon (invocation de créature, December 2026) — V1 (branch invocation-v1).
// See docs/rapports/invocation-v1.md for the rules decided with the author and what is left to wire.
//
// A summon is a temporary creature on a card's side. It is a combat state, never a card: the trio
// fighter / magic / trap does not change. It has no HP in V1 (no direct targeting): an offensive or
// support creature lives `tours` turns of its owner, a protector lives as long as its absorption.
//
// Kinds (`sorte`):
//   - offensive (offensif): deals `val` damage to the opponent at the start of each owner's turn;
//   - protector (protecteur): takes the opponent's strikes first, up to `val` points, then is gone;
//   - support (soutien): heals its owner `val` HP at the start of each owner's turn;
//   - larva (larve): like offensive, but several can stack (cap 3, or `nbmax`, 5 at most).
//
// Rules:
//   - a creature acts from the turn AFTER the one it was summoned in (`born`; summoned before the
//     first turn, it acts on its owner's first turn);
//   - cap per side: 1 (larvae: 3, or `nbmax`, never above SUMMON_HARD_CAP); a summon over the cap is
//     refused (said by an event), except larvae, which refresh the oldest one's duration;
//   - its autonomous acts never trigger the owner's on-hit passives (it does not go through attack());
//   - it is gone when its turns run out, its absorption is spent, or its owner leaves the combat: the
//     state lives in the owner's Side, so a relay or a death takes it away with no extra code;
//   - counter-play through existing mechanics (hooks below, called from their modules once wired):
//       frost on the owner: its creatures skip their act that turn;
//       a burn laid on the owner: its larvae burn (all gone);
//       a breath: hits the creatures first (protector absorption, larvae killed one per breath);
//       a cutting strike (Tranchant I/II/III): cuts 1/2/3 creatures, newest first;
//   - sacrifice (sacrifice_invocation): the owner consumes its newest creature for an effect (`sacrif`):
//       soin: heals `val` HP; puissance: its next strike deals `val` % more; purge: removes one
//       negative status (TODO: through mechanics/purification.ts).
//
// Decided by the author: a stunned owner's creatures still act (area attacks are the counter).

import type { Attack, Strike } from '../combat/attack.ts';
import { emit, id, opponent, type Combat } from '../combat/combat.ts';
import { damage, heal } from '../combat/damage.ts';
import type { EffectContext, EffectRules } from '../combat/effect-context.ts';
import type { Flow, StrikeFlow } from '../combat/flow.ts';
import type { Side } from '../combat/state.ts';
import type { EffectData } from '../model/card.ts';
import type { DomainEvent } from '../events.ts';

export const SUMMON_HARD_CAP = 5;
export const LARVA_CAP = 3;
// Decided by the author (December 1, 2026): a stunned owner's creatures still act.
export const SUMMONS_ACT_WHEN_STUNNED = true;

export type SummonKind = 'offensive' | 'protector' | 'support' | 'larva';

export type Summon = {
  uid: number; // stable id, for the overlays
  kind: SummonKind;
  name: string; // the creature's identity (image key), `nom` in the data
  power: number; // damage, heal or absorption left
  turns: number; // owner's turns left (protector: unused)
  fromPassive: boolean; // called by its owner's passive: replaced when gone (`relance`)
  born: number; // the combat's turn it came in (c.round): it acts from a later one
};

// Its part of a card's status (combat/state.ts).
// summonTurns: the owner's turns since it came into play (its passive's `chaque`); summonRespawns:
// the turns left before each creature its passive replaces (its passive's `relance`).
export type SummonState = {
  summons: Summon[];
  summonBoost: number;
  summonTurns: number;
  summonRespawns: number[];
};
export const summonState = (): SummonState => ({
  summons: [],
  summonBoost: 0,
  summonTurns: 0,
  summonRespawns: [],
});

export type SummonEvent = Extract<DomainEvent, { type: `summon${string}` }>;
const say = (c: Combat, ev: SummonEvent) => emit(c, ev);

const KINDS: Record<string, SummonKind> = {
  offensif: 'offensive',
  protecteur: 'protector',
  soutien: 'support',
  larve: 'larva',
};

const kindOf = (e: EffectData): SummonKind => KINDS[String(e.sorte || '')] || 'offensive';
const turnsOf = (e: EffectData): number => Math.max(1, parseInt(String(e.tours), 10) || 3);
const capOf = (kind: SummonKind, e: EffectData): number => {
  const asked = parseInt(String(e.nbmax), 10);
  const base = kind === 'larva' ? LARVA_CAP : 1;
  return Math.min(SUMMON_HARD_CAP, asked > 0 ? asked : base);
};

const end = (
  c: Combat,
  s: Side,
  z: Summon,
  reason: Extract<SummonEvent, { type: 'summonEnded' }>['reason'],
) => {
  s.status.summons = s.status.summons.filter((y) => y !== z);
  say(c, { type: 'summonEnded', side: id(c, s), uid: z.uid, reason });
  // its passive replaces it after `relance` turns (not when its owner gives it up: sacrifice)
  const delay = z.fromPassive && reason !== 'sacrificed' ? countOf(passiveOf(s)?.relance) : 0;
  if (delay > 0) s.status.summonRespawns.push(delay);
};

const countOf = (v: unknown): number => Math.max(0, parseInt(String(v), 10) || 0);
const passiveOf = (s: Side): EffectData | undefined =>
  s.passives.find((q) => q.type === 'invocation');

// ── Laying ──

export function summon(c: Combat, s: Side, e: EffectData, fromPassive = false): void {
  if (s.hp <= 0) return;
  const kind = kindOf(e);
  const same = s.status.summons.filter((z) => z.kind === kind);
  const turns = turnsOf(e);
  if (same.length >= capOf(kind, e)) {
    // Larvae: the swarm renews itself (oldest one's duration). Others: refused.
    if (kind === 'larva' && same[0]) {
      same[0].turns = Math.max(same[0].turns, turns);
      return;
    }
    say(c, { type: 'summonRefused', side: id(c, s), kind });
    return;
  }
  const z: Summon = {
    uid: ++c.uidSeq,
    kind,
    name: e.nom && e.nom !== 'pictogramme' ? String(e.nom) : kind,
    power: Math.max(0, +(e.val || 0) || defaultPower(kind)),
    turns,
    born: c.round,
    fromPassive,
  };
  s.status.summons.push(z);
  say(c, {
    type: 'summoned',
    side: id(c, s),
    uid: z.uid,
    kind,
    name: z.name,
    power: z.power,
    turns,
  });
}

// The proposal's values, when the admin leaves `val` empty.
function defaultPower(kind: SummonKind): number {
  return kind === 'offensive' ? 8 : kind === 'protector' ? 25 : kind === 'support' ? 5 : 3;
}

// When cards come into play: their summon passive calls their creature, in turn order (after the
// terrain passives: simulate.ts, relay.ts).
export function summonPassives(c: Combat, order: Side[]): void {
  order.forEach((s) => {
    const p = passiveOf(s);
    if (!p) return;
    // `nb` creatures at once (1 by default), within the cap of their kind
    const n = Math.max(1, countOf(p.nb));
    for (let i = 0; i < n; i++) summon(c, s, p, true);
  });
}

export function summonEffect({ e, o, c }: EffectContext): void {
  summon(c, o, e);
}

// Its passive at the start of its owner's turn: a new creature every `chaque` turns, and the
// replacements whose delay is over. They act from its next turn (born now).
function passiveAtStart(c: Combat, s: Side): void {
  const p = passiveOf(s);
  if (!p || s.hp <= 0) return;
  const every = countOf(p.chaque);
  s.status.summonTurns++;
  if (every > 0 && s.status.summonTurns % every === 0) summon(c, s, p, true);
  if (!s.status.summonRespawns.length) return;
  const due = s.status.summonRespawns.map((t) => t - 1);
  s.status.summonRespawns = due.filter((t) => t > 0);
  for (const t of due) if (t <= 0) summon(c, s, p, true);
}

// ── Acting: start of the owner's turn (a step of START_OF_TURN, after regensAtStart) ──

export function summonsAtStart(c: Combat, s: Side): Flow {
  passiveAtStart(c, s);
  if (!s.status.summons.length) return undefined;
  const foe = opponent(c, s);
  const frozen = s.status.frosts.length > 0;
  const stunned = !SUMMONS_ACT_WHEN_STUNNED && s.status.stunTurns > 0;
  for (const z of [...s.status.summons]) {
    if (z.born >= c.round) continue; // just came in: acts from a later turn
    if (z.kind === 'protector') continue; // it acts when struck (summonGuardStrike)
    if (frozen || stunned) {
      say(c, {
        type: 'summonSkipped',
        side: id(c, s),
        uid: z.uid,
        reason: frozen ? 'frost' : 'stun',
      });
      continue;
    }
    if (z.kind === 'support') {
      // Said first: the heal says its own line (healed).
      say(c, { type: 'summonActed', side: id(c, s), uid: z.uid, kind: z.kind, amount: z.power });
      heal(c, s, z.power);
    } else if (foe.hp > 0) {
      const n = damage(c, s, foe, z.power);
      say(c, { type: 'summonActed', side: id(c, s), uid: z.uid, kind: z.kind, amount: n });
    }
  }
  if (s.hp <= 0) return 'stop';
  return undefined;
}

// ── Protecting: a step of STRIKE, right after shieldStrike (before the block and the reductions) ──
// V1: it takes the basic attack's strikes only; poisons, executions and HP costs pass through.

export function summonGuardStrike(c: Combat, { d, idd }: Attack, st: Strike): StrikeFlow {
  if (st.n <= 0) return undefined;
  const z = d.status.summons.find((y) => y.kind === 'protector' && y.power > 0);
  if (!z) return undefined;
  const taken = Math.min(z.power, st.n);
  z.power -= taken;
  st.n -= taken;
  say(c, { type: 'summonAbsorbed', side: idd, uid: z.uid, amount: taken, left: z.power });
  if (z.power <= 0) end(c, d, z, 'spent');
  if (st.n <= 0) st.blocked = true;
  return undefined;
}

// ── Sacrifice: its owner consumes its newest creature ──

export function sacrificeEffect({ c, e, o }: EffectContext): void {
  const z = o.status.summons[o.status.summons.length - 1];
  if (!z) return;
  const mode = e.sacrif === 'puissance' || e.sacrif === 'purge' ? e.sacrif : 'soin';
  const n = Math.max(0, +(e.val || 0) || 0);
  end(c, o, z, 'sacrificed');
  say(c, { type: 'summonSacrificed', side: id(c, o), uid: z.uid, mode, amount: n });
  if (mode === 'soin') heal(c, o, n);
  if (mode === 'puissance') o.status.summonBoost += n;
  // purge: TODO, remove one negative status through mechanics/purification.ts
}

// The boost of a sacrifice, on the owner's next strike (a step of STRIKE, after strikePower).
export function summonBoostStrike(_c: Combat, { a }: Attack, st: Strike): StrikeFlow {
  if (!a.status.summonBoost || st.n <= 0) return undefined;
  st.n = Math.round((st.n * (100 + a.status.summonBoost)) / 100);
  a.status.summonBoost = 0;
  return undefined;
}

// ── End of the owner's turn (a step of END_OF_TURN): durations ──

export function summonsEnd(c: Combat, s: Side): Flow {
  for (const z of [...s.status.summons]) {
    if (z.kind === 'protector') continue;
    if (z.born >= c.round) continue; // its first turn does not count
    if (--z.turns <= 0) end(c, s, z, 'expired');
  }
  return undefined;
}

// ── Counter-play hooks, to call from the existing mechanics once wired ──

// A burn laid on the owner (mechanics/dot.ts, blaze.ts): its larvae burn.
export function summonsBurned(c: Combat, s: Side): void {
  for (const z of s.status.summons.filter((y) => y.kind === 'larva')) end(c, s, z, 'burned');
}

// A breath (mechanics/breath.ts) or a missile volley (mechanics/detonation.ts) on the owner: the creatures take it first. Returns what is left.
export function summonsBreath(c: Combat, s: Side, n: number): number {
  const larva = s.status.summons.find((y) => y.kind === 'larva');
  if (larva) end(c, s, larva, 'breath');
  const guard = s.status.summons.find((y) => y.kind === 'protector');
  if (!guard || n <= 0) return n;
  const taken = Math.min(guard.power, n);
  guard.power -= taken;
  say(c, {
    type: 'summonAbsorbed',
    side: id(c, s),
    uid: guard.uid,
    amount: taken,
    left: guard.power,
  });
  if (guard.power <= 0) end(c, s, guard, 'breath');
  return n - taken;
}

// A cutting strike (Tranchant I/II/III): cuts `level` creatures, newest first, after the links.
export function summonsCut(c: Combat, s: Side, level: number): void {
  for (let i = 0; i < level; i++) {
    const z = s.status.summons[s.status.summons.length - 1];
    if (!z) return;
    end(c, s, z, 'cut');
  }
}

// Its effects (the registry of effects.ts).
export const effects = {
  invocation: { run: summonEffect },
  sacrifice_invocation: { run: sacrificeEffect, withoutTarget: true },
} satisfies EffectRules;
