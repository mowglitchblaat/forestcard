// Transformation (December 2026) — V1 DRAFT on the branch `transformation`, not online. Decided by the
// author (December 2-3, 2026): a fighter card can have one or several forms (`formes`), each with its
// own illustration and its own condition; a form is open, everything can change: its ATQ, its PV,
// its passives, its ultimate; whether it goes back to the base form when its condition no longer
// holds is set form by form (`retour`). Several forms: one card may have a single transformation
// (at 5 % of its PV) or several (one per status, for instance).
//
// V1 rules (defaults to confirm with the author, docs/rapports/transformation.md):
//   - checked at the start of its owner's turn, before anything else of the turn (right after the
//     life check): the first form (in the card's order) whose condition holds and that is not the
//     current one takes over; a current form with `retour` whose condition no longer holds goes
//     back to the base form (or to the next form that holds);
//   - conditions (`condition.type`): pv_sous (its PV at or under `val` % of its max PV), statut (it
//     suffers `statut`: brulure, poison, saignement, gel, malediction, fatigue, etourdi, charme),
//     tours (it played at least `val` turns);
//   - what changes: its card's name and image (`nom`, `image`); its ATQ (`atq`: the form's ATQ,
//     empty: unchanged); its PV (`pv`: the form's max PV, its PV kept in proportion; empty:
//     unchanged); its passives (`passif`: replaced, empty: kept); its ultimate (`ultime`: replaced,
//     uses and gauge from zero, empty: kept);
//   - its statuses, creatures and equipment stay through a transformation.

import { emit, id, raw, round, type Combat } from '../combat/combat.ts';
import type { Flow } from '../combat/flow.ts';
import { normalizePassives, type Side } from '../combat/state.ts';
import type { Card, EffectData, Num } from '../model/card.ts';

export type FormCondition = { type?: string; val?: Num; statut?: string };
export type Form = {
  nom?: string;
  image?: string | null;
  condition?: FormCondition | null;
  retour?: boolean | number | null;
  atq?: Num;
  pv?: Num;
  passif?: EffectData | null;
  ultime?: EffectData | null;
};

// Its part of a card's status (combat/state.ts): the form it has taken (-1: its base form), and its
// base card and values, to go back to.
export type TransformState = {
  transformForm: number;
  transformBase: { fighter: Card; atq: number; maxHp: number; passives: EffectData[] } | null;
};
export const transformState = (): TransformState => ({ transformForm: -1, transformBase: null });

const formsOf = (s: Side): Form[] =>
  Array.isArray((s.fighter as { formes?: unknown }).formes)
    ? ((s.fighter as { formes?: Form[] }).formes as Form[])
    : ((s.status.transformBase?.fighter as { formes?: Form[] } | undefined)?.formes ?? []);

const STATUS_OF: Record<string, (s: Side) => boolean> = {
  brulure: (s) => s.status.dots.some((d) => d.kind === 'brûlure' && d.turns > 0),
  poison: (s) => s.status.dots.some((d) => d.kind === 'poison' && d.turns > 0),
  saignement: (s) => s.status.bleeds.length > 0,
  gel: (s) => s.status.frosts.length > 0,
  malediction: (s) => s.status.curses.length > 0,
  fatigue: (s) => s.status.fatigues.length > 0,
  etourdi: (s) => s.status.stunTurns > 0,
  charme: (s) => !!s.status.charm,
};

// Does form f's condition hold for s now?
export function holds(s: Side, f: Form): boolean {
  const k = f.condition;
  if (!k || !k.type) return false;
  const v = raw(k.val);
  switch (k.type) {
    case 'pv_sous':
      return s.maxHp > 0 && s.hp > 0 && (s.hp * 100) / s.maxHp <= v;
    case 'statut':
      return !!STATUS_OF[String(k.statut)]?.(s);
    case 'tours':
      return s.status.turnsPlayed >= v;
    default:
      return false;
  }
}

// s takes form index i (-1: back to its base form).
function become(c: Combat, s: Side, i: number): void {
  const st = s.status;
  if (!st.transformBase)
    st.transformBase = { fighter: s.fighter, atq: s.atq, maxHp: s.maxHp, passives: s.passives };
  const base = st.transformBase;
  const f = i >= 0 ? formsOf(s)[i] : undefined;
  const back = i < 0;
  // its card: the form's name and image on its base card (its type, rarity, collection kept)
  s.fighter = f
    ? { ...base.fighter, nom: f.nom || base.fighter.nom, image: f.image || base.fighter.image }
    : base.fighter;
  // ATQ: the form's, or the base one when it goes back; its gains and losses of the combat are kept
  const atqTo = f && f.atq != null && f.atq !== '' ? raw(f.atq) : base.atq;
  const atqFrom = st.transformForm >= 0 ? currentAtq(s, st.transformForm, base) : base.atq;
  s.atq = Math.max(0, s.atq + (atqTo - atqFrom));
  // PV: the form's max PV, its PV kept in proportion
  const maxTo = f && f.pv != null && f.pv !== '' ? Math.max(1, raw(f.pv)) : base.maxHp;
  if (maxTo !== s.maxHp && s.maxHp > 0) {
    const ratio = s.hp / s.maxHp;
    s.maxHp = maxTo;
    s.hp = Math.max(1, round(maxTo * ratio));
  }
  // passives: the form's replace them; back: its base ones
  s.passives = f?.passif ? normalizePassives(f.passif) : back ? base.passives : s.passives;
  // ultimate: the form's, from zero
  const ult = f?.ultime ?? (back ? base.fighter.ultime : undefined);
  if (ult !== undefined && (f?.ultime || back))
    s.ultimates = [{ effect: ult, uses: 0, lastRound: -99 }];
  st.transformForm = i;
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
  });
}

// The ATQ form i set (or the base one), to move from it to another form's.
const currentAtq = (s: Side, i: number, base: { atq: number }): number => {
  const f = formsOf(s)[i];
  return f && f.atq != null && f.atq !== '' ? raw(f.atq) : base.atq;
};

// Start of its owner's turn (a step of START_OF_TURN, right after the life check).
export function transformAtStart(c: Combat, s: Side): Flow {
  const forms = formsOf(s);
  if (!forms.length || s.hp <= 0) return undefined;
  const cur = s.status.transformForm;
  const curForm = cur >= 0 ? forms[cur] : undefined;
  // the current form still holds, or does not go back: it stays
  const keep = curForm && (holds(s, curForm) || !curForm.retour);
  if (keep) {
    // a later form with its condition met may still take over (one form after another)
    const next = forms.findIndex((f, i) => i !== cur && holds(s, f));
    if (next >= 0 && next > cur) become(c, s, next);
    return undefined;
  }
  const next = forms.findIndex((f, i) => i !== cur && holds(s, f));
  if (next >= 0) become(c, s, next);
  else if (cur >= 0) become(c, s, -1); // its condition gone, `retour`: back to its base form
  return undefined;
}
