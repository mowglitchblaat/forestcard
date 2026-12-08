// Admin · Combat de test: combats computed in the browser by the current engine (@forestcard/journal),
// with every card (published or not), the status levels, the Arsenal and the creation forge's cards,
// as the edge function would (apps/edge: reglesNiveaux, arsenal, forgeCartes), then played in the
// WebGL overlay (combat-3d.html?site). Nothing is saved: no gold, no history, no stream.

import { simuler, simulerRelais } from '@forestcard/journal';
import { supabase } from '@/lib/supabase';

type Json = Record<string, unknown>;

// A card as the engine takes it, with what the page filters it by.
export type TestCard = {
  id: number;
  nom: string;
  type: 'combattant' | 'magie' | 'piege';
  atq?: number;
  pv?: number;
  passif?: unknown;
  ultime?: unknown;
  effet?: unknown;
  formes?: unknown;
  image: string | null;
  rar: { nom: string; couleur: string | null; poids: number | null } | null;
  collection: string; // 'Basique' when it has none
  actif: boolean;
};

export async function fetchTestCards(): Promise<TestCard[]> {
  const { data, error } = await supabase
    .from('cartes')
    .select(
      'id,nom,type,atq,pv,actif,passif,ultime,effet,formes,natures,collections(nom),raretes(nom,couleur,poids),variantes_carte(nom,image_path)',
    )
    .in('type', ['combattant', 'magie', 'piege'])
    .order('nom');
  if (error) throw new Error(`cartes: ${error.message}`);
  return (data as Json[]).map((c) => {
    const variants = (c['variantes_carte'] as { nom: string; image_path: string | null }[]) ?? [];
    const v = variants.find((x) => x.nom === 'Standard') ?? variants[0];
    const rar = c['raretes'] as TestCard['rar'];
    const col = c['collections'] as { nom: string } | null;
    return {
      id: Number(c['id']),
      nom: String(c['nom']),
      type: c['type'] as TestCard['type'],
      atq: c['atq'] == null ? undefined : Number(c['atq']),
      pv: c['pv'] == null ? undefined : Number(c['pv']),
      passif: c['passif'] ?? null,
      ultime: c['ultime'] ?? null,
      effet: c['effet'] ?? null,
      formes: c['formes'] ?? null,
      image: v?.image_path ?? null,
      rar: rar ?? null,
      collection: col?.nom ?? 'Basique',
      actif: !!c['actif'],
    };
  });
}

// The rules a live combat gets from the base (apps/edge/src/swift-responder.js).
export type TestRules = { niveaux?: unknown; arsenal?: unknown[]; forgeCartes?: unknown[] };

export async function fetchTestRules(): Promise<TestRules> {
  const [levels, arsenal, forge] = await Promise.all([
    supabase.from('reglages_jeu').select('valeur').eq('cle', 'niveaux_statuts').maybeSingle(),
    supabase
      .from('equipements')
      .select(
        'id,nom,image,emplacement,val,durabilite,actif,forgeurs,proprietes,raretes(nom,couleur,poids)',
      ),
    supabase.rpc('forge_cartes', {}),
  ]);
  let niveaux: unknown;
  try {
    const v = (levels.data as { valeur?: string } | null)?.valeur;
    niveaux = v ? JSON.parse(v) : undefined;
  } catch {
    niveaux = undefined;
  }
  const items = ((arsenal.data as Json[] | null) ?? []).map(({ raretes, ...x }) => {
    const r = raretes as { nom?: string; couleur?: string; poids?: number } | null;
    return { ...x, rarete: r?.nom ?? null, couleur: r?.couleur ?? null, poids: r?.poids ?? null };
  });
  const cards =
    Array.isArray(forge.data) && forge.data.length ? (forge.data as unknown[]) : undefined;
  return {
    ...(niveaux && typeof niveaux === 'object' ? { niveaux } : {}),
    arsenal: items,
    ...(cards ? { forgeCartes: cards } : {}),
  };
}

export const testKeys = {
  cards: ['admin', 'combat-test', 'cards'] as const,
  rules: ['admin', 'combat-test', 'rules'] as const,
};

export type TestResult = ReturnType<typeof simuler>;

// One combat: simple (a fighter, a magic, a trap a side) or relay (3 fighters a side, the deck drawn
// as on the stream). The same seed plays the same combat again.
export function runTest(
  a: TestCard[],
  b: TestCard[],
  o: { relay: boolean; seed: number; rules: TestRules },
): TestResult {
  const regles = {
    gain: 0,
    perte: 0,
    nul: 0,
    maxTours: 10,
    ...o.rules,
    ...(o.relay ? { equipe: 3 } : {}),
  };
  const pA = { pseudo: 'Joueur A', deck: a as never[] };
  const pB = { pseudo: 'Joueur B', deck: b as never[] };
  const opt = { seed: o.seed, regles: regles as never };
  return o.relay ? simulerRelais(pA, pB, opt) : simuler(pA, pB, opt);
}

// A deck drawn at random from `pool`: `n` of each type (a type with none: left out).
export function randomDeck(pool: TestCard[], n: number): TestCard[] {
  const out: TestCard[] = [];
  for (const t of ['combattant', 'magie', 'piege'] as const) {
    const list = pool.filter((c) => c.type === t);
    for (let i = 0; i < n && list.length; i++)
      out.push(list.splice(Math.floor(Math.random() * list.length), 1)[0]!);
  }
  return out;
}
