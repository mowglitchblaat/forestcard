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
//
// ATQ and PV (December 2, 2026): a creature given PV (`cpv`) has them, and its ATQ (`catq`, else
// `val`) is its damage per act. It dies at 0 PV; its duration is then optional (`tours` empty: it
// stays until it dies). A creature without PV (`cpv` empty, the cards made before) keeps its V1
// rules: it dies at the first blow. Creatures are hurt by area attacks (breath, missiles), by the
// effects that aim at them (blesse_creatures, tue_creature) and by the other side's creatures.
// The basic attack still aims at the fighter, except when its side has a taunt (provocatrice): the
// taunt takes it, and the other side's creatures aim at it too. A protector (protectrice) takes
// everything else aimed at its owner too (decided by the author, December 2, 2026): ultimates,
// magics, traps, breaths, missiles (summonsShield); statuses and executions pass through.

import type { Attack, Strike } from '../combat/attack.ts';
import { amount, emit, id, opponent, roll, round, type Combat } from '../combat/combat.ts';
import { damage, heal } from '../combat/damage.ts';
import { dodges } from './dodge.ts';
import { chanceOf, skinGroups, skinStatusOf } from './skin.ts';
import { attackSources, mergedSource } from '../combat/sources.ts';
import { at } from '../model/levels.ts';
import { shieldShot } from './earth.ts';
import { reflectTotal } from './reflect.ts';
import type { EffectContext, EffectRules } from '../combat/effect-context.ts';
import type { Flow, StrikeFlow } from '../combat/flow.ts';
import type { Side } from '../combat/state.ts';
import type { EffectData } from '../model/card.ts';
import type { DomainEvent } from '../events.ts';

export const SUMMON_HARD_CAP = 5;
export const LARVA_CAP = 3;
// Decided by the author (December 1, 2026): a stunned owner's creatures still act.
export const SUMMONS_ACT_WHEN_STUNNED = true;

export type SummonKind = 'offensive' | 'protector' | 'support' | 'larva' | 'taunt';

export type Summon = {
  uid: number; // stable id, for the overlays
  kind: SummonKind;
  name: string; // the creature's identity (image key), `nom` in the data
  power: number; // damage, heal or absorption left
  turns: number; // owner's turns left (protector, permanent: unused)
  permanent: boolean; // with PV and no duration: it stays until it dies
  atq: number; // its damage per act (offensive, larva, taunt)
  hp: number; // its PV left (0 and hpMax 0: a creature without PV, V1)
  hpMax: number;
  statuses: CreatureStatus[]; // what it suffers, like a fighter (December 2, 2026)
  charged: boolean; // a lightning bounce charged it: the next one kills it (mechanics/lightning.ts)
  fromPassive: boolean; // called by its owner's passive: replaced when gone (`relance`)
  born: number; // the combat's turn it came in (c.round): it acts from a later one
};

// Its part of a card's status (combat/state.ts).
// A creature's statuses (decided by the author, December 2, 2026: a creature suffers like a fighter).
// The same values as a fighter's (the level tables): burn and bleeding take a % of its max PV, poison
// its damage per tick, the glas a % of its max PV per turn; frost and stun make it skip its act;
// curse and fatigue lower its ATQ; fracture hurts it when it strikes; charm holds its strike back.
// Two of a kind add up their levels (III at most) and keep the longer duration.
export const CREATURE_STATUSES = [
  'brulure',
  'poison',
  'saignement',
  'gel',
  'malediction',
  'fatigue',
  'fracture',
  'glas',
  'charme',
  'etourdir',
] as const;
export type CreatureStatusKind = (typeof CREATURE_STATUSES)[number];
export type CreatureStatus = { kind: CreatureStatusKind; level: number; turns: number };
const isCreatureStatus = (k: unknown): k is CreatureStatusKind =>
  (CREATURE_STATUSES as readonly unknown[]).includes(k);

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
  provocateur: 'taunt',
};

const kindOf = (e: EffectData): SummonKind => KINDS[String(e.sorte || '')] || 'offensive';
const turnsOf = (e: EffectData): number => Math.max(1, parseInt(String(e.tours), 10) || 3);
const isGuard = (z: Summon): boolean => z.kind === 'protector' || z.kind === 'taunt';
// What a guard can still take: its PV, or its absorption (a protector without PV).
const poolOf = (z: Summon): number => (z.hpMax > 0 ? z.hp : z.power);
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
  if (!s.status.summons.includes(z)) return;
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
  const hpMax = countOf(e.cpv) || (kind === 'taunt' ? 30 : 0);
  const permanent = hpMax > 0 && !countOf(e.tours);
  const turns = permanent ? 0 : turnsOf(e);
  if (same.length >= capOf(kind, e)) {
    // Larvae: the swarm renews itself (oldest one's duration). Others: refused.
    if (kind === 'larva' && same[0]) {
      if (!same[0].permanent) same[0].turns = Math.max(same[0].turns, turns);
      return;
    }
    say(c, { type: 'summonRefused', side: id(c, s), kind });
    return;
  }
  const power = Math.max(0, +(e.val || 0) || defaultPower(kind));
  const z: Summon = {
    uid: ++c.uidSeq,
    kind,
    name: e.nom && e.nom !== 'pictogramme' ? String(e.nom) : kind,
    // a protector with PV takes the blows with them
    power: kind === 'protector' && hpMax > 0 ? hpMax : power,
    turns,
    permanent,
    atq: countOf(e.catq) || (kind === 'taunt' ? 0 : power),
    hp: hpMax,
    hpMax,
    statuses: [],
    charged: false,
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
    atq: z.atq,
    hp: z.hpMax,
  });
}

// The proposal's values, when the admin leaves `val` empty.
function defaultPower(kind: SummonKind): number {
  return kind === 'offensive'
    ? 8
    : kind === 'protector'
      ? 25
      : kind === 'support'
        ? 5
        : kind === 'taunt'
          ? 0
          : 3;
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
    creatureTicks(c, s, z); // its burn, poison, bleeding and glas
    if (!s.status.summons.includes(z)) continue; // it died of them
    if (z.born >= c.round) continue; // just came in: acts from a later turn
    if (z.statuses.some((t) => t.kind === 'gel' || t.kind === 'etourdir')) {
      say(c, { type: 'summonSkipped', side: id(c, s), uid: z.uid, reason: 'frost' });
      continue;
    }
    if (z.kind === 'protector') continue; // it acts when struck (summonGuardStrike)
    if (z.kind === 'taunt' && z.atq <= 0) continue; // a taunt without ATQ only takes blows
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
    } else {
      // it aims at the other side's taunt, else at its fighter
      const hit = creatureAtq(c, s, z);
      if (!s.status.summons.includes(z)) continue; // its fracture killed it
      const taunt = foe.status.summons.find((y) => y.kind === 'taunt');
      if (taunt) {
        say(c, { type: 'summonActed', side: id(c, s), uid: z.uid, kind: z.kind, amount: hit });
        hurt(c, foe, taunt, hit);
      } else if (foe.hp > 0) creatureStrike(c, s, z, foe, hit);
    }
  }
  if (s.hp <= 0) return 'stop';
  return undefined;
}

// ── Protecting: a step of STRIKE, right after shieldStrike (before the block and the reductions) ──
// V1: it takes the basic attack's strikes only; poisons, executions and HP costs pass through.

export function summonGuardStrike(c: Combat, { d }: Attack, st: Strike): StrikeFlow {
  if (st.n <= 0) return undefined;
  // the taunt first, else a protector
  const z =
    d.status.summons.find((y) => y.kind === 'taunt' && poolOf(y) > 0) ??
    d.status.summons.find((y) => y.kind === 'protector' && poolOf(y) > 0);
  if (!z) return undefined;
  st.n -= guard(c, d, z, st.n);
  if (st.n <= 0) {
    st.blocked = true;
    if (d.status.summons.includes(z)) st.guardUid = z.uid; // its statuses go on the guard
  }
  return undefined;
}

// A lightning bounce on a creature (mechanics/lightning.ts): it is charged; charged already, it dies,
// as a magic or a trap would be destroyed.
export function lightningOnCreature(c: Combat, s: Side, z: Summon): void {
  if (z.charged) {
    say(c, { type: 'summonLightning', side: id(c, s), uid: z.uid, result: 'killed' });
    end(c, s, z, 'killed');
    return;
  }
  z.charged = true;
  say(c, { type: 'summonLightning', side: id(c, s), uid: z.uid, result: 'charged' });
}

// ── A creature's statuses ──

// Lays a status on a creature (its chance already drawn).
export function layOnCreature(
  c: Combat,
  s: Side,
  z: Summon,
  kind: CreatureStatusKind,
  level: number,
  turns: number,
): void {
  if (!s.status.summons.includes(z)) return;
  const had = z.statuses.find((t) => t.kind === kind);
  const lvl = Math.min(3, Math.max(1, level));
  const t = Math.max(1, turns);
  if (had) {
    had.level = Math.min(3, had.level + lvl);
    had.turns = Math.max(had.turns, t);
  } else z.statuses.push({ kind, level: lvl, turns: t });
  const now = had ?? (z.statuses[z.statuses.length - 1] as CreatureStatus);
  say(c, {
    type: 'summonStatus',
    side: id(c, s),
    uid: z.uid,
    status: kind,
    level: now.level,
    turns: now.turns,
  });
}

const levelOfSource = (q: EffectData): number =>
  Math.min(3, Math.max(1, parseInt(String(q.niveau), 10) || 1));
const turnsOfSource = (q: EffectData): number => Math.max(1, parseInt(String(q.tours), 10) || 1);

// An attack source (a passive or an attack effect of the attacker) on a creature.
function laySource(c: Combat, s: Side, z: Summon, q: EffectData): void {
  const kind = q.type === 'etourdir' ? 'etourdir' : q.type;
  if (isCreatureStatus(kind)) layOnCreature(c, s, z, kind, levelOfSource(q), turnsOfSource(q));
}

// A strike a guard took whole (combat/moments.ts, GUARDED): the attacker's on-hit statuses and stun
// go on that creature instead of its owner.
export function guardStatuses(c: Combat, { a, d }: Attack, st: Strike): StrikeFlow {
  const z = d.status.summons.find((y) => y.uid === st.guardUid);
  if (!z) return undefined;
  for (const g of attackSources(a, (q) => isCreatureStatus(q.type) || q.type === 'etourdir')) {
    const first = g[0] as EffectData;
    const q =
      g.length === 1 ? (roll(c, first.chance ?? 100) ? first : undefined) : mergedSource(c, g, 0);
    if (q) laySource(c, d, z, q);
    if (!d.status.summons.includes(z)) break;
  }
  return undefined;
}

// Its ticks at the start of its owner's turn.
function creatureTicks(c: Combat, s: Side, z: Summon): void {
  const base = z.hpMax > 0 ? z.hpMax : 1;
  for (const t of [...z.statuses]) {
    if (!s.status.summons.includes(z)) return;
    const n =
      t.kind === 'poison'
        ? at(c.levels.poison, t.level)
        : t.kind === 'brulure'
          ? Math.max(1, round((base * at(c.levels.brulure, t.level)) / 100))
          : t.kind === 'saignement'
            ? Math.max(1, round((base * at(c.levels.saignement, t.level)) / 100))
            : t.kind === 'glas'
              ? Math.max(1, round((base * at(c.levels.glas, t.level)) / 100))
              : 0;
    if (n > 0) hurt(c, s, z, n);
  }
}

// Its ATQ for this strike: curses and fatigue lower it, a charm holds it back, a fracture may hurt it.
function creatureAtq(c: Combat, s: Side, z: Summon): number {
  let n = z.hpMax > 0 ? z.atq : z.power;
  for (const t of z.statuses) {
    if (t.kind === 'malediction') n -= c.levels.malediction * t.level;
    if (t.kind === 'fatigue') n -= round((n * at(c.levels.fatigue, t.level)) / 100);
  }
  n = Math.max(0, n);
  if (z.statuses.some((t) => t.kind === 'charme')) n = round((n * c.random() * 65) / 100);
  const fracture = z.statuses.find((t) => t.kind === 'fracture');
  if (fracture && roll(c, at(c.levels.fractureChance, fracture.level)))
    hurt(c, s, z, Math.max(1, round((n * at(c.levels.fractureAtq, fracture.level)) / 100)));
  return n;
}

// A creature strikes the other side's fighter like a card (decided by the author, December 2, 2026):
// the fighter may dodge it, its protector, its sedimentation shield and its damage reductions take
// their share, and its reflections hurt the creature. A creature's strike never sets off its owner's
// on-hit passives (statuses, life steal): it is not its owner's attack.
function creatureStrike(c: Combat, s: Side, z: Summon, foe: Side, hit: number): void {
  const idd = id(c, foe);
  if (dodges(c, foe)) {
    emit(c, { type: 'dodged', side: idd });
    say(c, { type: 'summonActed', side: id(c, s), uid: z.uid, kind: z.kind, amount: 0 });
    return;
  }
  let n = summonsShield(c, foe, hit); // its protector
  n = shieldShot(c, foe, n); // its sedimentation shield
  for (const p of foe.passives.filter((q) => q.type === 'reduc_degats')) {
    if (n > 0 && roll(c, p.chance)) {
      emit(c, { type: 'damageReduced', side: idd });
      n = Math.max(0, n - amount(p, n));
    }
  }
  const dealt = n > 0 ? damage(c, s, foe, n) : 0;
  say(c, {
    type: 'summonActed',
    side: id(c, s),
    uid: z.uid,
    kind: z.kind,
    amount: dealt,
    ...(dealt > 0 ? { struck: true } : {}),
  });
  // its reflections (passive and effects) come back on the creature
  const back = reflectTotal(foe, dealt);
  if (back > 0) hurt(c, s, z, back);
  // the fighter's skin: the creature that touched it takes its status (mechanics/skin.ts)
  for (const g of skinGroups(foe)) {
    if (!s.status.summons.includes(z)) break;
    const first = g[0] as EffectData;
    const q =
      g.length === 1 ? (roll(c, chanceOf(first)) ? first : undefined) : mergedSource(c, g, 100);
    if (!q) continue;
    const status = skinStatusOf(q);
    emit(c, { type: 'skinContact', side: idd, attacker: id(c, s), status });
    if (isCreatureStatus(status))
      layOnCreature(c, s, z, status, levelOfSource(q), turnsOfSource(q));
  }
}

// A guard takes up to n: its PV (dead at 0) or its absorption (spent at 0). Returns what it took.
function guard(c: Combat, s: Side, z: Summon, n: number): number {
  const taken = Math.min(poolOf(z), n);
  if (z.hpMax > 0) z.hp -= taken;
  else z.power -= taken;
  say(c, { type: 'summonAbsorbed', side: id(c, s), uid: z.uid, amount: taken, left: poolOf(z) });
  if (poolOf(z) <= 0) end(c, s, z, z.hpMax > 0 ? 'killed' : 'spent');
  return taken;
}

// A protector takes the blows aimed at its owner (ultimates, magics, traps: every direct hit, the
// basic attack's through summonGuardStrike). Returns what is left for the owner. Statuses (poison,
// bleeding…) and an execution pass through.
export function summonsShield(c: Combat, s: Side, n: number): number {
  if (n <= 0) return n;
  const z = s.status.summons.find((y) => y.kind === 'protector' && poolOf(y) > 0);
  return z ? n - guard(c, s, z, n) : n;
}

// A creature is hurt: it loses PV (dead at 0); a creature without PV dies at the first blow.
export function hurt(
  c: Combat,
  s: Side,
  z: Summon,
  n: number,
  reason: 'killed' | 'breath' = 'killed',
): void {
  if (n <= 0 || !s.status.summons.includes(z)) return;
  if (z.hpMax <= 0) {
    if (z.kind === 'protector') guard(c, s, z, n);
    else end(c, s, z, reason);
    return;
  }
  z.hp = Math.max(0, z.hp - n);
  if (z.kind === 'protector') z.power = z.hp;
  say(c, { type: 'summonHurt', side: id(c, s), uid: z.uid, amount: n, left: z.hp });
  if (z.hp <= 0) end(c, s, z, reason);
}

// ── Effects aimed at the creatures ──

// blesse_creatures: `val` damage to each of the other side's creatures.
export function hurtSummonsEffect({ c, e, x }: EffectContext): void {
  const n = Math.max(0, +(e.val || 0) || 0);
  for (const z of [...x.status.summons]) hurt(c, x, z, n);
}

// tue_creature: kills the other side's strongest creature (most PV, else the newest).
export function killSummonEffect({ c, x }: EffectContext): void {
  const list = x.status.summons;
  if (!list.length) return;
  const z = list.reduce((best, y) => (poolOf(y) > poolOf(best) ? y : best), list[list.length - 1]!);
  end(c, x, z, 'killed');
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
  for (const z of s.status.summons) z.statuses = z.statuses.filter((t) => --t.turns > 0); // its statuses count down
  for (const z of [...s.status.summons]) {
    if (z.kind === 'protector' || z.permanent) continue;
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
// Creatures with PV each take the whole blow (an area attack); among those without PV (V1), one
// larva is swept away. Then a protector takes it for its owner.
export function summonsBreath(c: Combat, s: Side, n: number): number {
  if (n <= 0) return n;
  for (const z of [...s.status.summons]) if (z.hpMax > 0 && !isGuard(z)) hurt(c, s, z, n, 'breath');
  const larva = s.status.summons.find((y) => y.kind === 'larva' && y.hpMax <= 0);
  if (larva) end(c, s, larva, 'breath');
  // the taunt takes the whole blow like any creature; a protector takes it for its owner
  const taunt = s.status.summons.find((y) => y.kind === 'taunt' && y.hpMax > 0);
  if (taunt) hurt(c, s, taunt, n, 'breath');
  const g = s.status.summons.find((y) => y.kind === 'protector');
  if (!g) return n;
  const taken = Math.min(poolOf(g), n);
  if (g.hpMax > 0) g.hp -= taken;
  else g.power -= taken;
  if (g.kind === 'protector' && g.hpMax > 0) g.power = g.hp;
  say(c, { type: 'summonAbsorbed', side: id(c, s), uid: g.uid, amount: taken, left: poolOf(g) });
  if (poolOf(g) <= 0) end(c, s, g, 'breath');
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
  blesse_creatures: { run: hurtSummonsEffect },
  tue_creature: { run: killSummonEffect },
} satisfies EffectRules;
