// Natures (December 2026, docs/rapports/natures.md): the identity of a fighter (Machine, Bête,
// Mort-vivant…), a small set of rules that apply by themselves in combat. A fighter has up to
// NATURE_MAX natures (card `natures`: their keys). The author creates them in the admin
// (rules.natures, the catalogue); NATURE_DEFAULTS gives the game's first thirteen when the catalogue
// does not name them. A card without a nature is unchanged: no step here draws a random number.
//
// A nature's rules (keys stay in French: they come from the database):
//   - insensible: the statuses and effects never laid on it (`saignement`, `poison`, `brulure`,
//     `gel`, `foudre`, `charme`, `malediction`, `fatigue`, `glas`, `execution`, `evite_mort`,
//     `etourdissement`, `fracture`). The effect is lost, and the event `natureImmune` shows it;
//   - sensible: % more damage (negative: less, a resistance) by kind: `brulure`, `saignement`,
//     `poison` on each tick, `attaque` on each strike of the basic attack, `critique` on a critical
//     strike, `explosion` (detonation, missiles), `souffle`, `fracture` (its own fracture),
//     `contre` (a block's riposte), `tranchant` (the scythe), `foudre` (a bolt, a lightning mark's
//     strike), `piege` (any damage while a trap acts);
//   - soins: % more heals received (negative: less);
//   - esquive: points of dodge more (negative: less), within the dodge cap;
//   - pisteur: points of its target's dodge it ignores;
//   - bonus: % more damage it deals, by kind (`souffle`), and `vol_de_vie`: % more life it steals;
//   - tours, niveaux: turns or levels more for a status laid on it (`malediction`, `gel`);
//   - purification: % of its max HP each purification costs it (its own too);
//   - controle: points of control chance more for the threads laid on it;
//   - passifs: passives it gives its fighter (the Insecte's venom), after the card's own;
//   - rage: its natural rage: the first time its HP fall under `seuil` % (30), at the start of its
//     turn, a rage (`ragev`, `u`, `ragetours`: 20 %, 2 turns) followed by its fatigue;
//   - ultime: rounds more before its ultimates fire (apres_tours) and between two uses (the Golem);
//   - proie: the nature it hunts (the cycle of rivalries): PREY_BONUS % more on each strike against
//     a fighter of that nature.
// Several natures add up. Passives `bourreau` (+`val` % against a `nature`) and `resistance_nature`
// (−`val` % from the cards of a `nature`) add to the strikes and to what natureHit reads with a dealer. On a strike, the total (sensitivity, prey) is held between DAMAGE_FLOOR and
// DAMAGE_CAP.
//
// The living weapon (arme_vivante) is a nature too: a card with its passive counts as having it. Its
// immunities and its forge stay its own rule (mechanics/living-weapon.ts, mechanics/forge.ts).

import type { Strike, StrikeStep } from '../combat/attack.ts';
import { emit, id, opponent, round, type Combat } from '../combat/combat.ts';
import type { Side } from '../combat/state.ts';
import type { NatureAtWork, NatureImmunity, NaturePrey, NatureRole } from '../events.ts';
import { applyEffect } from '../combat/effects.ts';
import type { Flow } from '../combat/flow.ts';
import type { Card, EffectData, Num } from '../model/card.ts';
import type { NatureDef } from '../model/rules.ts';

export const NATURE_MAX = 3;
export const PREY_BONUS = 10;
export const DAMAGE_CAP = 100;
export const DAMAGE_FLOOR = -75;

const def = (cle: string, nom: string, x: Omit<NatureDef, 'cle' | 'nom'>): NatureDef => ({
  cle,
  nom,
  ...x,
});

// The first thirteen natures, as decided with the author on 8 December 2026.
export const NATURE_DEFAULTS: Record<string, NatureDef> = {
  machine: def('machine', 'Machine', {
    proie: 'demon',
    insensible: ['saignement', 'poison', 'evite_mort'],
    sensible: { explosion: 30 },
  }),
  bete: def('bete', 'Bête', {
    proie: 'insecte',
    insensible: ['charme'],
    sensible: { poison: 20 },
    controle: 15,
    rage: { seuil: 30, ragev: 20, u: 'pct', ragetours: 2 },
  }),
  mort_vivant: def('mort_vivant', 'Mort-vivant', {
    proie: 'senshi',
    insensible: ['malediction', 'execution', 'glas'],
    soins: -30,
    purification: 5,
  }),
  arme_vivante: def('arme_vivante', 'Arme vivante', {
    proie: 'chasseur',
    sensible: { fracture: 30, critique: 20 },
  }),
  demon: def('demon', 'Démon', {
    proie: 'celeste',
    insensible: ['brulure'],
    sensible: { foudre: 20 },
    passifs: [{ type: 'vol_pct_atq', chance: 100, pctatq: 10 }],
    purification: 5,
  }),
  celeste: def('celeste', 'Céleste', {
    proie: 'mort_vivant',
    insensible: ['glas'],
    sensible: { poison: 20, saignement: 20 },
    soins: 15,
  }),
  dragon: def('dragon', 'Dragon', {
    proie: 'bete',
    insensible: ['brulure'],
    sensible: { critique: 30 },
    bonus: { souffle: 25 },
    niveaux: { gel: 1 },
  }),
  insecte: def('insecte', 'Insecte', {
    proie: 'sylvestre',
    insensible: ['poison'],
    sensible: { brulure: 30 },
    niveaux: { gel: 1 },
    passifs: [{ type: 'poison', chance: 15, niveau: 1, tours: 3 }],
  }),
  senshi: def('senshi', 'Senshi', {
    proie: 'objet_anime',
    insensible: ['charme'],
    sensible: { poison: 30, contre: 20 },
    esquive: 10,
  }),
  golem: def('golem', 'Golem', {
    proie: 'machine',
    insensible: ['fatigue'],
    sensible: { attaque: -10, fracture: 30 },
    ultime: 1,
  }),
  objet_anime: def('objet_anime', 'Objet animé', {
    proie: 'arme_vivante',
    insensible: ['charme'],
    sensible: { saignement: -50, tranchant: 25, foudre: 20 },
  }),
  sylvestre: def('sylvestre', 'Esprit sylvestre', {
    proie: 'golem',
    soins: 20,
    sensible: { brulure: 30 },
  }),
  chasseur: def('chasseur', 'Chasseur', {
    proie: 'dragon',
    sensible: { saignement: 30, piege: -20 },
    pisteur: 10,
    tours: { malediction: 1 },
  }),
};

const num = (v: Num): number => {
  const n = +(v as number);
  return Number.isFinite(n) ? n : 0;
};

// A nature's rules: the catalogue's, else the default ones.
export function natureDef(c: Combat, key: string): NatureDef | null {
  const own = (c.rules.natures || []).find((n) => n && n.cle === key);
  return own || NATURE_DEFAULTS[key] || null;
}

// A card's own natures (their keys), at most NATURE_MAX.
export function cardNatures(card: Card): string[] {
  const keys = Array.isArray(card.natures)
    ? card.natures.filter((k): k is string => typeof k === 'string' && k !== '')
    : [];
  return [...new Set(keys)].slice(0, NATURE_MAX);
}

// A fighter's natures, the living weapon included (its passive counts as the nature).
export function naturesOf(s: Side): string[] {
  const out = cardNatures(s.fighter);
  if (!out.includes('arme_vivante') && s.passives.some((p) => p.type === 'arme_vivante'))
    out.push('arme_vivante');
  return out;
}

// The passives a fighter's natures give it (combat/combat.ts, newSide).
export function naturePassives(c: Combat, card: Card): EffectData[] {
  return cardNatures(card).flatMap((k) => {
    const d = natureDef(c, k);
    return d && Array.isArray(d.passifs) ? d.passifs.map((p) => ({ ...p })) : [];
  });
}

// Its natural rage, at the start of its turn: once, the first time its HP are under the threshold.
const raged = new WeakSet<Side>();
export function natureRageAtStart(c: Combat, s: Side): Flow {
  if (s.hp <= 0 || raged.has(s)) return undefined;
  const d = defsOf(c, s).find((x) => x.rage);
  if (!d || !d.rage) return undefined;
  const seuil = num(d.rage.seuil) || 30;
  if (s.hp * 100 >= s.maxHp * seuil) return undefined;
  raged.add(s);
  const r = d.rage;
  applyEffect(
    c,
    { type: 'rage', ragev: num(r.ragev) || 20, u: r.u || 'pct', ragetours: num(r.ragetours) || 2 },
    s,
    s,
  );
  return undefined;
}

export const hasNature = (s: Side, key: string): boolean => naturesOf(s).includes(key);

const defsOf = (c: Combat, s: Side): NatureDef[] =>
  naturesOf(s)
    .map((k) => natureDef(c, k))
    .filter((d): d is NatureDef => !!d);

// The nature that makes s immune to `what` (the database key), or null.
function immunityOf(c: Combat, s: Side, what: string): NatureDef | null {
  return defsOf(c, s).find((d) => (d.insensible || []).includes(what)) || null;
}

// The event's name of each immunity, by its database key.
const IMMUNITY: Record<string, NatureImmunity> = {
  saignement: 'bleed',
  poison: 'poison',
  brulure: 'burn',
  gel: 'frost',
  foudre: 'lightning',
  charme: 'charm',
  malediction: 'curse',
  fatigue: 'fatigue',
  glas: 'knell',
  execution: 'execution',
  evite_mort: 'avoidDeath',
  etourdissement: 'stun',
  fracture: 'fracture',
};
const KEY_OF = Object.fromEntries(Object.entries(IMMUNITY).map(([k, v]) => [v, k])) as Record<
  NatureImmunity,
  string
>;

// Before a status or an effect reaches s: true when one of its natures is immune to it (then it is
// lost, and the event shows it). Checked before the mist: an immune card never spends its mist.
export function natureTakes(c: Combat, s: Side, what: NatureImmunity): boolean {
  if (s.hp <= 0 && what !== 'avoidDeath') return false;
  const d = immunityOf(c, s, KEY_OF[what]);
  if (!d) return false;
  emit(c, { type: 'natureImmune', side: id(c, s), nature: d.cle, name: d.nom || d.cle, what });
  return true;
}

// Without an event (a check that shows nothing).
export const natureImmune = (c: Combat, s: Side, what: NatureImmunity): boolean =>
  !!immunityOf(c, s, KEY_OF[what]);

// The sum of a value over s's natures.
const total = (c: Combat, s: Side, pick: (d: NatureDef) => Num): number =>
  defsOf(c, s).reduce((q, d) => q + num(pick(d)), 0);

export const natureSensitivity = (c: Combat, s: Side, kind: string): number =>
  total(c, s, (d) => (d.sensible || {})[kind]);

const clampPct = (p: number): number => Math.max(DAMAGE_FLOOR, Math.min(DAMAGE_CAP, p));

// Damage of a kind dealt by src (null: no dealer) to dst: dst's sensitivity, src's bonus.
export function natureHit(c: Combat, src: Side | null, dst: Side, kind: string, n: number): number {
  const sens = natureSensitivity(c, dst, kind);
  const bonus = src ? total(c, src, (d) => (d.bonus || {})[kind]) : 0;
  const hunt = src ? huntPct(src, dst) : 0;
  const p = sens + bonus + hunt;
  if (p && n > 0) felt(c, src, dst, kind, clampPct(p), { sens, bonus, prey: 0, hunt });
  return p ? Math.max(0, round((n * (100 + clampPct(p))) / 100)) : n;
}

// What makes up a change of damage, in %: dst's sensitivity, src's bonus, src's prey, the passives.
type Parts = { sens: number; bonus: number; prey: number; hunt: number };

// The kinds already felt by each fighter (a fighter of a relay or an overtime starts anew).
const feltBy = new WeakMap<Side, Set<string>>();

// The first time natures change a kind of damage taken by dst (from src): the event natureFelt.
// It draws nothing and changes nothing: the damage is computed by the caller.
function felt(c: Combat, src: Side | null, dst: Side, kind: string, pct: number, x: Parts): void {
  if (!pct) return;
  const from = src ? id(c, src) : null;
  const key = `${kind}|${from ?? '-'}|${pct > 0 ? '+' : '-'}`;
  const seen = feltBy.get(dst) ?? new Set<string>();
  if (seen.has(key)) return;
  seen.add(key);
  feltBy.set(dst, seen);
  const contributions: [NatureRole, number][] = [
    [x.sens > 0 ? 'weakness' : 'resistance', Math.abs(x.sens)],
    ['prey', x.prey],
    ['strength', Math.abs(x.bonus)],
    [x.hunt > 0 ? 'executioner' : 'resistance', Math.abs(x.hunt)],
  ];
  // the main reason, among those going the way of the total
  const role =
    contributions
      .filter(([r, v]) => v > 0 && pct > 0 === (r !== 'resistance'))
      .sort((a, b) => b[1] - a[1])[0]?.[0] ?? (pct > 0 ? 'weakness' : 'resistance');
  const at = (s: Side, pick: (d: NatureDef) => boolean): NatureAtWork[] =>
    defsOf(c, s)
      .filter(pick)
      .map((d) => ({ side: id(c, s), key: d.cle, name: d.nom || d.cle }));
  const theirs = naturesOf(dst);
  const natures = [
    ...(x.sens
      ? at(
          dst,
          (d) =>
            !!num((d.sensible || {})[kind]) ||
            (kind === 'critique' && !!num((d.sensible || {}).attaque)),
        )
      : []),
    ...(src && x.bonus ? at(src, (d) => !!num((d.bonus || {})[kind])) : []),
    ...(src && x.prey ? at(src, (d) => !!d.proie && theirs.includes(d.proie)) : []),
  ];
  emit(c, { type: 'natureFelt', side: id(c, dst), from, kind, pct, role, natures });
}

// Fighters facing each other whose natures hunt one another: the event natureRivalry. At the start
// of a combat, an overtime, and when a fighter enters (simulate.ts, relay.ts).
export function natureRivalry(c: Combat): void {
  const pairs: NaturePrey[] = [];
  [0, 1].forEach((i) => {
    const a = c.sides[i];
    const d = c.sides[1 - i];
    if (!a || !d || a.hp <= 0 || d.hp <= 0) return;
    const theirs = naturesOf(d);
    for (const x of defsOf(c, a)) {
      if (!x.proie || !theirs.includes(x.proie)) continue;
      const prey = natureDef(c, x.proie);
      pairs.push({
        hunter: i,
        prey: 1 - i,
        key: x.cle,
        name: x.nom || x.cle,
        preyKey: x.proie,
        preyName: prey?.nom || x.proie,
      });
    }
  });
  if (!pairs.length) return;
  const mutual = pairs.some((q) => q.hunter === 0) && pairs.some((q) => q.hunter === 1);
  emit(c, { type: 'natureRivalry', pairs, mutual });
}

// The damage of one tick of a status on s (`brulure`, `saignement`, `poison`).
export const natureTick = (c: Combat, s: Side, kind: string, n: number): number =>
  natureHit(c, null, s, kind, n);

// Turns or levels more for a status laid on s (its database key: `malediction`, `gel`).
export const natureExtraTurns = (c: Combat, s: Side, status: string): number =>
  Math.max(
    0,
    total(c, s, (d) => (d.tours || {})[status]),
  );
export const natureExtraLevels = (c: Combat, s: Side, status: string): number =>
  Math.max(
    0,
    total(c, s, (d) => (d.niveaux || {})[status]),
  );

// What a purification costs s (% of its max HP, rounded), and the control points its threads give.
export const naturePurificationCost = (c: Combat, s: Side): number =>
  Math.max(0, round((s.maxHp * total(c, s, (d) => d.purification)) / 100));
export const natureControl = (c: Combat, s: Side): number => total(c, s, (d) => d.controle);

// The life s steals (a Démon steals more).
export function natureLifeSteal(c: Combat, s: Side, n: number): number {
  const p = total(c, s, (d) => (d.bonus || {}).vol_de_vie);
  return p ? Math.max(0, round((n * (100 + clampPct(p))) / 100)) : n;
}
export const natureUltimateDelay = (c: Combat, s: Side): number =>
  Math.max(
    0,
    total(c, s, (d) => d.ultime),
  );

// A heal received by s.
export function natureHeal(c: Combat, s: Side, n: number): number {
  const p = total(c, s, (d) => d.soins);
  return p ? Math.max(0, round((n * (100 + clampPct(p))) / 100)) : n;
}

// The dodge points of s's natures, less those its opponent's natures ignore (the hunter's tracking).
export const natureDodge = (c: Combat, s: Side): number =>
  total(c, s, (d) => d.esquive) - total(c, opponent(c, s), (d) => d.pisteur);

// The executioners and resistances (passives `bourreau`, `resistance_nature`: `nature`, `val` %):
// src's % more against dst's natures, less dst's % of resistance against src's natures.
function huntPct(src: Side, dst: Side): number {
  const theirs = naturesOf(dst);
  const mine = naturesOf(src);
  const more = src.passives
    .filter((p) => p.type === 'bourreau')
    .reduce((q, p) => q + (theirs.includes(String(p.nature)) ? num(p.val) : 0), 0);
  const less = dst.passives
    .filter((p) => p.type === 'resistance_nature')
    .reduce((q, p) => q + (mine.includes(String(p.nature)) ? num(p.val) : 0), 0);
  return more - less;
}

// How many of a's natures hunt one of d's natures (the cycle of rivalries).
function preys(c: Combat, a: Side, d: Side): number {
  const theirs = naturesOf(d);
  return defsOf(c, a).filter((x) => !!x.proie && theirs.includes(x.proie)).length;
}

// Each strike of the basic attack: the target's sensitivity to it and the attacker's prey bonus.
export const natureStrike: StrikeStep = (c: Combat, { a, d }, st: Strike) => {
  if (st.n <= 0) return undefined;
  const prey = preys(c, a, d);
  const crit = st.crit ? natureSensitivity(c, d, 'critique') : 0;
  const sens = natureSensitivity(c, d, 'attaque') + crit;
  const hunt = huntPct(a, d);
  const p = sens + prey * PREY_BONUS + hunt;
  if (!p) return undefined;
  felt(c, a, d, crit ? 'critique' : 'attaque', clampPct(p), {
    sens,
    bonus: 0,
    prey: prey * PREY_BONUS,
    hunt,
  });
  st.n = Math.max(0, round((st.n * (100 + clampPct(p))) / 100));
  return undefined;
};
