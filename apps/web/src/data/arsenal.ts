// The Arsenal (106-arsenal.sql): the game's equipment, created once in the admin (name, image, slot,
// value, durability). A card's equipment effect names one (`objet`: its id, packages/engine
// mechanics/equipment.ts); the creation forge draws among the active ones; the encyclopedia shows
// them with the cards that give them.

import { fxPassif } from '@forestcard/describe';
import { z } from 'zod';
import { supabase } from '@/lib/supabase';
import { call, uploadImage } from './admin';

const Num = z.union([z.number(), z.string()]).transform(Number);
const NumOrNull = z
  .union([z.number(), z.string(), z.null()])
  .transform((v) => (v == null || v === '' ? 0 : Number(v)));

export const ArsenalItem = z.object({
  id: Num,
  nom: z.string(),
  image: z.string().nullable(),
  emplacement: z.enum(['arme', 'protection']),
  val: NumOrNull,
  durabilite: NumOrNull,
  description: z.string().nullable(),
  actif: z.boolean(),
  // the cards that can forge it (107-arsenal-forgerons-rarete.sql): none ticked, nobody
  forgeurs: z
    .array(Num)
    .nullable()
    .transform((v) => v ?? []),
  rarete_id: z
    .union([z.number(), z.string(), z.null()])
    .transform((v) => (v == null || v === '' ? null : Number(v))),
  raretes: z.object({ nom: z.string(), couleur: z.string().nullable() }).nullable().optional(),
  // the passives it gives its wearer (110-arsenal-proprietes.sql): one, or { briques: [...] }
  proprietes: z.unknown().optional(),
});
export type ArsenalItem = z.infer<typeof ArsenalItem>;

export const arsenalKeys = { all: ['arsenal'] as const };

export async function fetchArsenal(): Promise<ArsenalItem[]> {
  const { data, error } = await supabase
    .from('equipements')
    .select(
      'id,nom,image,emplacement,val,durabilite,description,actif,forgeurs,proprietes,rarete_id,raretes(nom,couleur)',
    )
    .order('emplacement')
    .order('nom');
  if (error) throw new Error(`equipements: ${error.message}`);
  return z.array(ArsenalItem).parse(data);
}

export type ArsenalDraft = {
  nom: string;
  emplacement: 'arme' | 'protection';
  val: number;
  durabilite: number;
  description: string;
  actif: boolean;
  forgeurs: number[];
  rarete_id: number | null;
  proprietes: unknown;
};

export async function addArsenalItem(d: ArsenalDraft, file: File | null): Promise<void> {
  const image = file ? await uploadImage(file, { maxHeight: 600, prefix: 'equipements/' }) : null;
  await call(supabase.from('equipements').insert({ ...d, image }));
}

export async function updateArsenalItem(
  id: number,
  d: Partial<ArsenalDraft>,
  file: File | null,
): Promise<void> {
  const image = file
    ? await uploadImage(file, { maxHeight: 600, prefix: 'equipements/' })
    : undefined;
  await call(
    supabase
      .from('equipements')
      .update({ ...d, ...(image ? { image } : {}) })
      .eq('id', id),
  );
}

export async function deleteArsenalItem(id: number): Promise<void> {
  await call(supabase.from('equipements').delete().eq('id', id));
}

type Passive = Parameters<typeof fxPassif>[0];
// Its properties, one text each.
export function propertyTexts(proprietes: unknown): string[] {
  const p = proprietes as { briques?: Passive[] } | Passive | null | undefined;
  const list = !p ? [] : 'briques' in p && p.briques ? p.briques : [p as Passive];
  return list.filter((q): q is Passive => !!q && !!q.type).map((q) => fxPassif(q));
}

// What an item does, in one line.
export function itemText(
  i: Pick<ArsenalItem, 'emplacement' | 'val' | 'durabilite'> & { proprietes?: unknown },
): string {
  const props = propertyTexts(i.proprietes);
  const base =
    i.emplacement === 'protection'
      ? i.val > 0
        ? `Encaisse ${i.val} dégâts à la place de son porteur`
        : i.durabilite
          ? `S'use après ${i.durabilite} coups reçus`
          : ''
      : i.val > 0
        ? `+${i.val} ATQ à chaque coup${i.durabilite ? `, s'use après ${i.durabilite} attaques` : ''}`
        : i.durabilite
          ? `S'use après ${i.durabilite} attaques`
          : '';
  return [base, ...props].filter(Boolean).join(' · ');
}

// The cards that have a creation forge, in any slot (a fighter's passive or ultimate, a magic's or a
// trap's effect): the ones an Arsenal item can be forged by. Every card, published or not (admin).
export type ForgerCard = { id: number; nom: string; type: string };
export async function fetchForgerCards(): Promise<ForgerCard[]> {
  const { data, error } = await supabase
    .from('cartes')
    .select('id,nom,type,passif,ultime,effet')
    .order('nom');
  if (error) throw new Error(`cartes: ${error.message}`);
  return (data as Record<string, unknown>[])
    .filter((k) =>
      JSON.stringify([k['passif'], k['ultime'], k['effet']]).includes('forge_creation'),
    )
    .map((k) => ({ id: Number(k['id']), nom: String(k['nom']), type: String(k['type']) }));
}
export const forgerKeys = { all: ['arsenal', 'forgers'] as const };
