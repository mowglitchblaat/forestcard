// The Arsenal (106-arsenal.sql): the game's equipment, created once in the admin (name, image, slot,
// value, durability). A card's equipment effect names one (`objet`: its id, packages/engine
// mechanics/equipment.ts); the creation forge draws among the active ones; the encyclopedia shows
// them with the cards that give them.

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
});
export type ArsenalItem = z.infer<typeof ArsenalItem>;

export const arsenalKeys = { all: ['arsenal'] as const };

export async function fetchArsenal(): Promise<ArsenalItem[]> {
  const { data, error } = await supabase
    .from('equipements')
    .select('id,nom,image,emplacement,val,durabilite,description,actif')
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

// What an item does, in one line.
export const itemText = (i: Pick<ArsenalItem, 'emplacement' | 'val' | 'durabilite'>): string =>
  i.emplacement === 'protection'
    ? `Encaisse ${i.val} dégâts à la place de son porteur`
    : `+${i.val} ATQ à chaque coup${i.durabilite ? `, s'use après ${i.durabilite} attaques` : ''}`;
