// The achievements (db/migrations/117-succes.sql): a fixed list of goals, counted from their launch,
// that unlock the « VS » screen's cosmetics: frames, special banners, titles. The player's page lists
// them with their progress (mes_succes) and picks the title shown under their pseudo
// (choisir_titre). The combats count them (the edge function), and the overlay announces them.

import { z } from 'zod';
import { ICONS } from '@/lib/icons';
import { call, uploadImage } from './admin';
import { supabase } from '@/lib/supabase';

export const Achievement = z.object({
  cle: z.string(),
  nom: z.string(),
  description: z.string(),
  categorie: z.enum(['combat', 'championnat', 'collection']).catch('combat'),
  compteur: z.string().catch('victoires'), // what it counts
  image: z.string().nullable().catch(null), // its logo (Admin > Succès), else its counter's icon
  collection: z.string().nullable(),
  seuil: z.number(),
  progres: z.number(),
  debloque_le: z.string().nullable(),
  recompense: z.string().nullable(), // in words: « Cadre Or · Titre « L'Invaincu » »
  titre: z.string().nullable(),
  titre_actif: z
    .boolean()
    .nullable()
    .transform((v) => v === true),
});
export type Achievement = z.infer<typeof Achievement>;

export const CATEGORY_NAMES: Record<Achievement['categorie'], string> = {
  combat: 'Combats',
  championnat: 'Championnat et tournois',
  collection: 'Maîtres de collection',
};

// An achievement's logo while it has no image: its counter's icon.
export const COUNTER_ICONS: Record<string, keyof typeof ICONS> = {
  victoires: 'achievementWins',
  combats: 'achievementFights',
  serie: 'achievementStreak',
  eclair: 'achievementQuick',
  collection: 'achievementMaster',
  maitres: 'achievementMaster',
  ceintures: 'achievementBelt',
  defenses: 'achievementDefense',
  podiums: 'achievementPodium',
  tournois: 'achievementTournament',
};

export async function fetchAchievements(): Promise<Achievement[]> {
  const { data, error } = await supabase.rpc('mes_succes');
  if (error) throw new Error(achievementError(error.message));
  return z.array(Achievement).parse(data ?? []);
}

// key: null for no title.
export async function chooseTitle(key: string | null): Promise<void> {
  const { error } = await supabase.rpc('choisir_titre', { p_succes: key });
  if (error) throw new Error(achievementError(error.message));
}

function achievementError(message: string): string {
  if (/TITRE_NON_DEBLOQUE/.test(message)) return "Ce titre n'est pas encore débloqué.";
  if (/mes_succes|choisir_titre|does not exist/.test(message))
    return "Les succès ne sont pas encore prêts : l'admin doit lancer 117-succes.sql.";
  return message;
}

export const achievementKeys = { mine: ['achievements'] as const };

// ── Admin: each achievement's logo ──

const AdminRow = z.object({
  cle: z.string(),
  nom: z.string(),
  description: z.string(),
  categorie: z.string(),
  compteur: z.string(),
  image: z.string().nullable(),
  ordre: z.number(),
});
export type AchievementRow = z.infer<typeof AdminRow>;

export async function fetchAchievementsAdmin(): Promise<AchievementRow[]> {
  const rows = await call(
    supabase
      .from('succes')
      .select('cle,nom,description,categorie,compteur,image,ordre')
      .order('categorie')
      .order('ordre'),
  );
  return z.array(AdminRow).parse(rows);
}

// A logo: a square picture on a transparent background (kept up to 512 px).
export async function setAchievementImage(key: string, file: File | null): Promise<void> {
  const image = file ? await uploadImage(file, { maxHeight: 512, quality: 0.92 }) : null;
  await call(supabase.from('succes').update({ image }).eq('cle', key));
}

export const achievementAdminKeys = { all: ['admin', 'achievements'] as const };
