// The admin's short notes sent with a gift (55-cadeaux-messages.sql, 56-cadeaux-cartes.sql): shown
// once, at sign-in, then marked read.

import { z } from 'zod';
import { supabase } from '@/lib/supabase';

const Num = z.union([z.number(), z.string()]).transform(Number);

const GiftNote = z.looseObject({
  id: Num,
  message: z.string(),
  booster: z.string().nullable().optional(),
  carte: z.string().nullable().optional(),
  version: z.string().nullable().optional(),
  quantite: Num.nullable().optional(),
});
export type GiftNote = z.infer<typeof GiftNote>;

// Unread notes; none when the function is missing.
export async function fetchGiftNotes(): Promise<GiftNote[]> {
  const { data, error } = await supabase.rpc('cadeaux_non_lus');
  if (error || !Array.isArray(data)) return [];
  return z.array(GiftNote).parse(data);
}

export async function markGiftNotesRead(ids: number[]): Promise<void> {
  await supabase.rpc('cadeaux_lus', { p_ids: ids });
}

export const giftKeys = { unread: ['giftNotes'] as const };

// The advent calendar (105-calendrier-avent.sql): today's gift, given at most once a day by the
// call itself; null when there is none today or it was already received.
// A surprise pouch's prize (112-calendrier-coffre-pochette.sql, pochette_lots): what it is, how
// many, its name, and the glow of its tier.
const PouchPrize = z.looseObject({
  objet: z.string(),
  n: Num,
  nom: z.string(),
  eclat: z.string(),
});
export type PouchPrize = z.infer<typeof PouchPrize>;

const AdventGift = z.looseObject({
  jour: Num,
  gold: Num,
  booster: z.string().nullable().optional(),
  quantite: Num.nullable().optional(),
  coffre: z.string().nullable().optional(),
  pochette: PouchPrize.nullable().optional(),
  // several pouches the same day (113-calendrier-pochettes.sql): every prize, the first one also in
  // pochette
  pochettes: z.array(PouchPrize).nullable().optional(),
  message: z.string().nullable().optional(),
});
export type AdventGift = z.infer<typeof AdventGift>;

export async function receiveAdventGift(): Promise<AdventGift | null> {
  const { data, error } = await supabase.rpc('calendrier_recevoir');
  if (error || !data) return null;
  return AdventGift.parse(data);
}

export const adventKeys = { today: ['adventGift'] as const };
