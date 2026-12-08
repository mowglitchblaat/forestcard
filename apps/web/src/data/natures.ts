// Natures (114-natures.sql, packages/engine mechanics/nature.ts): the identity of a fighter (Machine,
// Bête, Mort-vivant…). The catalogue is created in the admin (name, icon, colour, prey in the cycle of
// rivalries, rules in the engine's format); a card holds up to three natures (`cartes.natures`, their
// keys). The encyclopedia explains them, the collection shows them as a badge on each card.

import { z } from 'zod';
import { supabase } from '@/lib/supabase';
import { call } from './admin';
import { imageUrl } from './images';

export const NATURE_MAX = 3;

const Rules = z.record(z.string(), z.unknown()).catch({});

export const Nature = z.object({
  cle: z.string(),
  nom: z.string(),
  icone: z.string().nullable(),
  couleur: z.string().nullable(),
  proie: z.string().nullable(),
  regles: Rules,
  ordre: z.number().catch(0),
  actif: z.boolean(),
});
export type Nature = z.infer<typeof Nature>;

export const natureKeys = { all: ['natures'] as const };

export async function fetchNatures(): Promise<Nature[]> {
  const { data, error } = await supabase.from('natures').select('*').order('ordre');
  if (error) throw new Error(`natures: ${error.message}`);
  return z.array(Nature).parse(data);
}

export async function saveNature(n: Nature): Promise<void> {
  await call(supabase.from('natures').upsert(n));
}

export async function deleteNature(cle: string): Promise<void> {
  await call(supabase.from('natures').delete().eq('cle', cle));
}

// The natures of several cards at once (the admin's bulk assignment).
export async function setCardNatures(ids: number[], natures: string[]): Promise<void> {
  await call(
    supabase
      .from('cartes')
      .update({ natures: natures.slice(0, NATURE_MAX) })
      .in('id', ids),
  );
}

// Its icon: the one uploaded in the admin, else the game's own (assets/cadres/nature-<cle>.webp).
export function natureIcon(n: Pick<Nature, 'cle' | 'icone'>, mirror: Set<string>): string {
  return (n.icone && imageUrl(n.icone, mirror)) || `cadres/nature-${n.cle}.webp`;
}

// ── Its rules, in words ──

// What `insensible` can hold (the engine's database keys), and how it reads.
export const IMMUNITIES: Record<string, string> = {
  saignement: 'saignement',
  poison: 'poison',
  brulure: 'brûlure',
  gel: 'gel',
  foudre: 'marque de foudre',
  charme: 'charme',
  malediction: 'malédiction',
  fatigue: 'fatigue',
  etourdissement: 'étourdissement',
  fracture: 'fracture',
  glas: 'Glas',
  execution: 'exécution',
  evite_mort: '« évite la mort »',
};

// What `sensible` can hold: the kinds of damage, and how each reads.
export const DAMAGE_KINDS: Record<string, string> = {
  attaque: "coups de l'attaque de base",
  critique: 'coups critiques et Headshot',
  brulure: 'brûlure (par tic)',
  saignement: 'saignement (par tic)',
  poison: 'poison (par tic)',
  explosion: 'explosions (détonation, missiles)',
  souffle: 'souffles',
  foudre: 'foudre',
  fracture: 'fracture',
  contre: 'contres et ripostes',
  tranchant: 'coups tranchants (fauche)',
  piege: 'pièges',
};

const num = (v: unknown): number => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};
const signed = (n: number, unit = ' %') => `${n > 0 ? '+' : '−'}${Math.abs(n)}${unit}`;

export type NatureLines = { forces: string[]; faiblesses: string[] };

// Its strengths and weaknesses, one line each, from its rules.
export function natureLines(n: Pick<Nature, 'cle' | 'regles'>): NatureLines {
  const r = n.regles;
  const forces: string[] = [];
  const faiblesses: string[] = [];
  const insensible = Array.isArray(r['insensible']) ? (r['insensible'] as string[]) : [];
  const barred = insensible.filter((k) => k === 'evite_mort');
  const immune = insensible.filter((k) => k !== 'evite_mort');
  if (immune.length)
    forces.push(`Insensible : ${immune.map((k) => IMMUNITIES[k] ?? k).join(', ')}`);
  if (barred.length) faiblesses.push('Ne peut pas bénéficier de « évite la mort »');
  const sens = (r['sensible'] ?? {}) as Record<string, unknown>;
  for (const [k, v] of Object.entries(sens)) {
    const p = num(v);
    if (!p) continue;
    const what = DAMAGE_KINDS[k] ?? k;
    if (p > 0) faiblesses.push(`Sensible : ${what} ${signed(p)}`);
    else forces.push(`Résiste : ${what} ${signed(p)}`);
  }
  const bonus = (r['bonus'] ?? {}) as Record<string, unknown>;
  for (const [k, v] of Object.entries(bonus)) {
    const p = num(v);
    if (!p) continue;
    const what = k === 'vol_de_vie' ? 'vol de vie' : (DAMAGE_KINDS[k] ?? k);
    (p > 0 ? forces : faiblesses).push(`${what[0]?.toUpperCase()}${what.slice(1)} ${signed(p)}`);
  }
  const soins = num(r['soins']);
  if (soins) (soins > 0 ? forces : faiblesses).push(`Soins reçus ${signed(soins)}`);
  const esquive = num(r['esquive']);
  if (esquive) (esquive > 0 ? forces : faiblesses).push(`Esquive ${signed(esquive, ' points')}`);
  const pisteur = num(r['pisteur']);
  if (pisteur) forces.push(`Pisteur : ignore ${pisteur} points d'esquive de sa cible`);
  const purif = num(r['purification']);
  if (purif)
    faiblesses.push(`Toute purification le blesse : ${purif} % de ses PV max, la sienne comprise`);
  const ctrl = num(r['controle']);
  if (ctrl) faiblesses.push(`Fils : +${ctrl} points de chance de prise de contrôle sur lui`);
  const tours = (r['tours'] ?? {}) as Record<string, unknown>;
  for (const [k, v] of Object.entries(tours))
    if (num(v)) faiblesses.push(`${IMMUNITIES[k] ?? k} : +${num(v)} tour sur lui`);
  const niveaux = (r['niveaux'] ?? {}) as Record<string, unknown>;
  for (const [k, v] of Object.entries(niveaux))
    if (num(v)) faiblesses.push(`${IMMUNITIES[k] ?? k} : +${num(v)} niveau à la pose`);
  const ult = num(r['ultime']);
  if (ult) faiblesses.push(`Lenteur : ses ultimes partent ${ult} tour plus tard`);
  const rage = r['rage'] as Record<string, unknown> | undefined;
  if (rage)
    forces.push(
      `Rage naturelle : sous ${num(rage['seuil']) || 30} % de PV, une rage (+${num(rage['ragev']) || 20} %, ${num(rage['ragetours']) || 2} tours), une fois`,
    );
  const passifs = Array.isArray(r['passifs']) ? (r['passifs'] as Record<string, unknown>[]) : [];
  for (const p of passifs)
    if (p['type'] === 'poison')
      forces.push(`Venin : ${num(p['chance'])} % de chances d'empoisonner à l'attaque`);
    else if (p['type'] === 'vol_pct_atq')
      forces.push(`Vol de vie : se soigne de ${num(p['pctatq'])} % des dégâts de ses attaques`);
    else if (typeof p['type'] === 'string') forces.push(`Passif donné : ${p['type']}`);
  if (n.cle === 'arme_vivante') {
    forces.push(
      'Insensible : saignement, poison, gel, marque de foudre',
      'La brûlure la forge au lieu de la brûler ; jusqu’à 6 forges, 50 % de forge double',
    );
    faiblesses.push("Ne porte pas d'équipement : en absorbe la moitié de la puissance");
  }
  return { forces, faiblesses };
}
