// Transformation (December 2026), decided by the author (docs/rapports/transformation.md). A fighter
// card can have one or several forms (`formes`), each with its own illustration and conditions; a
// form is open, everything can change: its ATQ, its PV, its passives, its ultimate, and effects
// played as it takes over.
//
// Conditions (`conditions`, combined by `logique`: `ou` by default, `et`; the draft's single
// `condition` still reads):
//   - pv_sous: its PV at or under `val` % of its max PV;
//   - statut: it suffers `statut` (brulure, poison, saignement, gel, malediction, fatigue, etourdi,
//     charme, foudre: a lightning mark);
//   - tours: it played `val` turns;
//   - ultime: it cast its ultimate `val` times (1 by default);
//   - creature_morte: `val` of its creatures died (1 by default; a creature whose turns ran out
//     does not count);
//   - allie_mort: `val` fighters of its player fell before it (relay);
//   - coups_recus, coups_donnes, esquives, critiques: `val` hits taken (with damage), hits landed,
//     dodges, critical hits;
//   - mort: the hit that would bring it down transforms it instead (before avoid-death and revive;
//     an execution and the knell still kill it).
// The counted ones (tours, ultime, creature_morte, allie_mort, coups_*, esquives, critiques) count
// since its last change of form (since the combat started, for the first one). A form with no
// condition is only taken by the effect `transformation`.
//
// When: as soon as a condition holds (after the line that made it true: a damage, a status, a
// creature's death…), on its turn or the opponent's. The first form of the list whose conditions
// hold and that it can take wins. Taking a form never costs its turn.
// The most recent status wins (`recent` on its forms, the elemental cards): among the forms whose
// conditions hold, the one whose status it received last takes over, whatever their order (burnt:
// its fire form; frozen then: its ice form, even burning still; the ice gone: back to its fire form
// if it still burns). Forms of equal recency (no status condition): the list's order.
// From where (`depuis`, numbers: 0 its base form, 1 its first form…; empty: from anywhere): forms
// chain without limit (A → B → C). While its current form still holds, only a later form of the
// list (or one naming it in `depuis`) takes over: two forms holding at once do not swap back and
// forth.
// How long: `duree` turns (its own turns), or, with `retour`, as long as its conditions hold; then
// back to its base form. A form whose turns ran out is not taken again until its conditions stopped
// holding once.
// What changes (empty: unchanged): its name and image (`nom`, `image`); its ATQ (`atq`: its gains
// and losses of the combat are kept); its max PV (`pv`) and its PV (`pv_mode`: `proportion` by
// default, the same share of its max; `complet`, full; `soin`, the same share plus `pv_soin` % of
// its max; a form taken at its death: full by default); its passives (`passif`: replaced); its
// ultimate (`ultime`: replaced, its gauge kept, its uses from zero); and `effets`, played as it
// takes over (like a magic: invocation, equipment, terrain, heal, damage…).
// What stays: its statuses, boosts and losses, creatures, equipment, threads, stolen things.

import { applyEffect } from '../combat/effects.ts';
import { emit, id, opponent, round, type Combat } from '../combat/combat.ts';
import type { EffectContext, EffectRules } from '../combat/effect-context.ts';
import type { Flow } from '../combat/flow.ts';
import { normalizePassives, type Side } from '../combat/state.ts';
import { gearPassives } from './equipment.ts';
import type { DomainEvent } from '../events.ts';
import type { Card, EffectData, Num } from '../model/card.ts';

export type FormCondition = { type?: string; val?: Num; statut?: string };
export type Form = {
  nom?: string;
  image?: string | null;
  conditions?: FormCondition[] | null;
  condition?: FormCondition | null; // the draft's single condition
  logique?: string | null; // 'et' | 'ou'
  depuis?: Num[] | null;
  duree?: Num;
  retour?: boolean | number | null;
  atq?: Num;
  pv?: Num;
  pv_mode?: string | null; // 'proportion' | 'complet' | 'soin'
  pv_soin?: Num;
  passif?: EffectData | null;
  ultime?: EffectData | null;
  effets?: EffectData[] | null;
  anim?: string | null; // its animation on the overlays (eclat, fondu, onde)
  recent?: boolean | null; // the most recent status wins
};

const COUNTED = [
  'tours',
  'ultime',
  'creature_morte',
  'allie_mort',
  'coups_recus',
  'coups_donnes',
  'esquives',
  'critiques',
] as const;
type Counted = (typeof COUNTED)[number];
const noCounts = (): Record<Counted, number> =>
  Object.fromEntries(COUNTED.map((k) => [k, 0])) as Record<Counted, number>;

// Its part of a card's status (combat/state.ts).
export type TransformState = {
  transformForm: number; // the form it has taken (-1: its base form)
  transformBase: { fighter: Card; atq: number; maxHp: number; passives: EffectData[] } | null;
  transformLeft: number; // turns left of a timed form (0: not timed)
  transformCounts: Record<Counted, number>;
  transformSpent: number[]; // timed forms run out, not taken again while their conditions hold
  transformSeen: number[]; // forms taken once (an avoid-death passive charges once per form)
  transformQueued: boolean; // a check waits in the pending effects
  transformRound: number[]; // [round, changes in it]: a safety cap against endless swaps
  transformOnsets: Record<string, number>; // when each status it suffers began (a sequence number)
  transformSeq: number;
};
export const transformState = (): TransformState => ({
  transformForm: -1,
  transformBase: null,
  transformLeft: 0,
  transformCounts: noCounts(),
  transformSpent: [],
  transformSeen: [],
  transformQueued: false,
  transformRound: [0, 0],
  transformOnsets: {},
  transformSeq: 0,
});

const MAX_CHANGES_PER_ROUND = 8;

const formsOf = (s: Side): Form[] => {
  const own = (s.fighter as { formes?: unknown }).formes;
  if (Array.isArray(own)) return own as Form[];
  const base = (s.status.transformBase?.fighter as { formes?: unknown } | undefined)?.formes;
  return Array.isArray(base) ? (base as Form[]) : [];
};
export const hasForms = (s: Side): boolean => formsOf(s).length > 0;

const num = (v: Num | undefined): number | null => {
  const n = v === null || v === undefined || v === '' ? NaN : Number(v);
  return Number.isFinite(n) ? n : null;
};

const conditionsOf = (f: Form): FormCondition[] =>
  Array.isArray(f.conditions) && f.conditions.length
    ? f.conditions.filter((k) => k && k.type)
    : f.condition && f.condition.type
      ? [f.condition]
      : [];

const STATUS_OF: Record<string, (s: Side) => boolean> = {
  brulure: (s) => s.status.dots.some((d) => d.kind === 'brûlure' && d.turns > 0),
  poison: (s) => s.status.dots.some((d) => d.kind === 'poison' && d.turns > 0),
  saignement: (s) => s.status.bleeds.length > 0,
  gel: (s) => s.status.frosts.length > 0,
  malediction: (s) => s.status.curses.length > 0,
  fatigue: (s) => s.status.fatigues.length > 0,
  etourdi: (s) => s.status.stunTurns > 0,
  charme: (s) => !!s.status.charm,
  foudre: (s) => !!s.status.lightning,
};

// Notes when each status it suffers began, and forgets those gone.
function trackOnsets(s: Side): void {
  const st = s.status;
  for (const [k, on] of Object.entries(STATUS_OF))
    if (!on(s)) delete st.transformOnsets[k];
    else if (!(k in st.transformOnsets)) st.transformOnsets[k] = ++st.transformSeq;
}

// How recent form f's status conditions are (0: none of them began).
const recency = (s: Side, f: Form): number =>
  Math.max(
    0,
    ...conditionsOf(f)
      .filter((k) => k.type === 'statut')
      .map((k) => s.status.transformOnsets[String(k.statut)] ?? 0),
  );

// One condition, now (`dying`: the hit that would bring it down is landing).
function one(s: Side, k: FormCondition, dying: boolean): boolean {
  const v = num(k.val) ?? 0;
  switch (k.type) {
    case 'pv_sous':
      return dying || (s.maxHp > 0 && s.hp > 0 && (s.hp * 100) / s.maxHp <= v);
    case 'statut':
      return !!STATUS_OF[String(k.statut)]?.(s);
    case 'mort':
      return dying;
    default:
      return (COUNTED as readonly string[]).includes(String(k.type))
        ? s.status.transformCounts[k.type as Counted] >= Math.max(1, num(k.val) ?? 1)
        : false;
  }
}

// Do form f's conditions hold for s now?
export function holds(s: Side, f: Form, dying = false): boolean {
  const ks = conditionsOf(f);
  if (!ks.length) return false;
  if (!dying && ks.some((k) => k.type === 'mort')) {
    // a form taken at its death: only then (with its other conditions, in `et`)
    if (f.logique === 'et') return false;
    return ks.some((k) => k.type !== 'mort' && one(s, k, false));
  }
  return f.logique === 'et' ? ks.every((k) => one(s, k, dying)) : ks.some((k) => one(s, k, dying));
}

// Can s take form i from where it is (`depuis`)?
function reachable(s: Side, f: Form, i: number): boolean {
  const cur = s.status.transformForm;
  if (i === cur) return false;
  const from = Array.isArray(f.depuis) ? f.depuis.map((d) => num(d)) : [];
  return !from.length || from.includes(cur + 1);
}

// The form it takes now, or -1.
function candidate(s: Side, dying = false): number {
  const forms = formsOf(s);
  const cur = s.status.transformForm;
  if (!dying && forms.some((f) => f.recent)) {
    // the most recent status wins: the current form stays while it is the most recent one
    let best = -1,
      bestAt = -1;
    forms.forEach((f, i) => {
      if (i !== cur && (!reachable(s, f, i) || s.status.transformSpent.includes(i))) return;
      if (!holds(s, f)) return;
      const at = recency(s, f);
      if (at > bestAt) [best, bestAt] = [i, at];
    });
    return best === cur ? -1 : best;
  }
  const curForm = cur >= 0 ? forms[cur] : undefined;
  const curHolds = !!curForm && (holds(s, curForm) || !curForm.retour);
  return forms.findIndex((f, i) => {
    if (!reachable(s, f, i) || s.status.transformSpent.includes(i)) return false;
    if (!holds(s, f, dying)) return false;
    if (!curHolds || i > cur) return true;
    return Array.isArray(f.depuis) && f.depuis.map((d) => num(d)).includes(cur + 1);
  });
}

// s takes form index i (-1: back to its base form).
function become(c: Combat, s: Side, i: number, dying = false): void {
  const st = s.status;
  const [r = 0, n = 0] = st.transformRound;
  st.transformRound = r === c.round ? [r, n + 1] : [c.round, 1];
  if (!st.transformBase)
    st.transformBase = {
      fighter: s.fighter,
      atq: s.atq,
      maxHp: s.maxHp,
      passives: s.passives.filter((p) => !p.fromItem), // its items' properties stay apart
    };
  const base = st.transformBase;
  const forms = formsOf(s);
  const f = i >= 0 ? forms[i] : undefined;
  const left = st.transformForm >= 0 ? forms[st.transformForm] : undefined;
  const back = i < 0;
  // its card: the form's name and image on its base card (its type, rarity, collection kept)
  s.fighter = f
    ? { ...base.fighter, nom: f.nom || base.fighter.nom, image: f.image || base.fighter.image }
    : base.fighter;
  // ATQ: the form's, or the base one when it goes back; its gains and losses of the combat are kept
  const atqOf = (g: Form | undefined) => (g ? (num(g.atq) ?? base.atq) : base.atq);
  const atqFrom = atqOf(st.transformForm >= 0 ? forms[st.transformForm] : undefined);
  s.atq = Math.max(0, s.atq + (atqOf(f) - atqFrom));
  // PV: its max PV, and its PV after it
  const maxTo = f ? Math.max(1, num(f.pv) ?? base.maxHp) : base.maxHp;
  const ratio = s.maxHp > 0 ? Math.max(0, s.hp) / s.maxHp : 1;
  const mode = f?.pv_mode || (dying ? 'complet' : 'proportion');
  s.maxHp = maxTo;
  let hp = round(maxTo * ratio);
  if (mode === 'complet') hp = maxTo;
  else if (mode === 'soin') hp += round((maxTo * (num(f?.pv_soin) ?? 0)) / 100);
  s.hp = Math.min(maxTo, Math.max(1, hp));
  // passives: the form's replace them; back: its base ones
  if (f?.passif || back) {
    // what its items give stays with it (equipment.ts)
    s.passives = [...(f?.passif ? normalizePassives(f.passif) : base.passives), ...gearPassives(s)];
    st.reacts = s.passives.some(
      (p) => p.type === 'reaction' || p.type === 'mutation' || p.type === 'mue',
    );
    if (f && !st.transformSeen.includes(i) && s.passives.some((p) => p.type === 'evite_mort'))
      st.avoidDeathCharges = Math.max(st.avoidDeathCharges, 1);
  }
  // ultimate: the form's (back: its base one), its gauge kept, its uses from zero
  const ult = f?.ultime || (back ? base.fighter.ultime : undefined);
  if (ult) {
    const old = s.ultimates[0];
    s.ultimates = [
      {
        effect: ult,
        uses: 0,
        lastRound: old?.lastRound ?? -99,
        ...(old?.gauge ? { gauge: old.gauge } : {}),
      },
    ];
  }
  st.transformForm = i;
  st.transformLeft = f ? Math.max(0, num(f.duree) ?? 0) : 0;
  st.transformCounts = noCounts();
  if (i >= 0 && !st.transformSeen.includes(i)) st.transformSeen.push(i);
  emit(c, {
    type: 'transformed',
    side: id(c, s),
    form: i,
    name: s.fighter.nom,
    image: s.fighter.image ?? null,
    atq: s.atq,
    hp: s.hp,
    maxHp: s.maxHp,
    back,
    anim: (f ?? left)?.anim ?? null, // back: the animation of the form it leaves
    ...(dying ? { dying: true as const } : {}),
  });
  // what it brings as it takes over
  if (f && Array.isArray(f.effets)) {
    const previous = c.source;
    c.source = 'transformation';
    for (const e of f.effets) if (s.hp > 0) applyEffect(c, e, s, opponent(c, s));
    c.source = previous;
  }
}

// Checks s now: a form takes over, or its current one ends (`retour`).
function check(c: Combat, s: Side): void {
  const forms = formsOf(s);
  if (!forms.length || s.hp <= 0 || !c.sides.includes(s)) return;
  const st = s.status;
  trackOnsets(s);
  for (let guard = 0; guard <= forms.length; guard++) {
    const [r = 0, n = 0] = st.transformRound;
    if (r === c.round && n >= MAX_CHANGES_PER_ROUND) return;
    // a timed form ran out: taken again only once its conditions stopped holding
    st.transformSpent = st.transformSpent.filter((i) => forms[i] && holds(s, forms[i]!));
    const next = candidate(s);
    const cur = st.transformForm;
    if (next >= 0) become(c, s, next);
    else if (cur >= 0 && forms[cur]?.retour && !holds(s, forms[cur]!)) become(c, s, -1);
    else return;
    if (s.hp <= 0) return;
  }
}

// A check, after what is being played (its line first): the pending effects (combat.ts).
function queue(c: Combat, s: Side): void {
  if (s.status.transformQueued || !hasForms(s)) return;
  s.status.transformQueued = true;
  c.pendingEffects.push(() => {
    s.status.transformQueued = false;
    check(c, s);
  });
}

const bump = (c: Combat, side: number, k: Counted): void => {
  const s = c.sides[side];
  if (s && hasForms(s)) s.status.transformCounts[k]++;
};

// Every event (combat.ts, emit): the counts, then a check of the cards holding forms.
export function transformOnEvent(c: Combat, e: DomainEvent): void {
  if (!c.sides.some(hasForms)) return;
  switch (e.type) {
    case 'ultimateTriggered':
    case 'programmedUltimate':
      bump(c, e.side, 'ultime');
      break;
    case 'summonEnded':
      if (e.reason !== 'expired') bump(c, e.side, 'creature_morte');
      break;
    case 'damaged':
      if (e.cause === 'attack' && e.amount > 0) {
        bump(c, e.side, 'coups_recus');
        bump(c, 1 - e.side, 'coups_donnes');
      }
      break;
    case 'dodged':
      bump(c, e.side, 'esquives');
      break;
    case 'criticalHit':
      bump(c, e.side, 'critiques');
      break;
    case 'fighterEntered': {
      const s = c.sides[e.side];
      if (s && hasForms(s)) s.status.transformCounts.allie_mort = Math.max(0, e.index - 1);
      break;
    }
    case 'transformed':
      return;
  }
  c.sides.forEach((s) => queue(c, s));
}

// The hit that would bring it down (combat/damage.ts, before avoid-death): a form taken at its
// death. Returns what to play after the damage line (it stays at 1 HP until then), or null.
export function transformOnLethal(c: Combat, s: Side): (() => void) | null {
  if (!hasForms(s) || c.executing || c.knelling) return null;
  const i = candidate(s, true);
  if (i < 0 || !conditionsOf(formsOf(s)[i]!).some((k) => k.type === 'mort')) return null;
  return () => {
    if (s.hp > 0 && c.sides.includes(s)) become(c, s, i, true);
  };
}

// Start of its owner's turn (a step of START_OF_TURN, right after the life check).
export function transformAtStart(c: Combat, s: Side): Flow {
  check(c, s);
  return undefined;
}

// End of its turn (a step of END_OF_TURN): one turn more; a timed form counts down.
export function transformEnd(c: Combat, s: Side): Flow {
  if (!hasForms(s) || s.hp <= 0) return undefined;
  const st = s.status;
  st.transformCounts.tours++;
  if (st.transformForm >= 0 && st.transformLeft > 0 && --st.transformLeft === 0) {
    st.transformSpent.push(st.transformForm);
    become(c, s, -1);
  }
  check(c, s);
  return undefined;
}

// The effect `transformation` (ultimate, magic, trap, passive): its caster takes form `forme`
// (1 its first form…; empty: the first form it can take from where it is), whatever its conditions.
function transformEffect({ c, e, o }: EffectContext): void {
  const forms = formsOf(o);
  if (!forms.length || o.hp <= 0) return;
  const n = num(e.forme) ?? 0;
  const i =
    n > 0 ? (n - 1 < forms.length ? n - 1 : -1) : forms.findIndex((f, j) => reachable(o, f, j));
  if (i >= 0 && i !== o.status.transformForm) become(c, o, i);
}

// Its effects (the registry of effects.ts).
export const effects = {
  transformation: { run: transformEffect, withoutTarget: true },
} satisfies EffectRules;
