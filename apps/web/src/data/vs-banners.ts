// The « VS » screen's banners (db/migrations/115-ecran-vs.sql). Before a combat, the overlay shows
// each player's banner (its image, its tier's frame), their showcase of tournament trophies, their
// belts and pseudo. A player has the default banner, those the streamer gave
// them, and rewards: a collection's banner, unlocked by winning with its fighters (25, 100, 300
// wins…). The player's page lists them with their progress (mes_bandeaux) and picks one
// (choisir_bandeau); the admin creates them, gives an image, gives them away.

import { z } from 'zod';
import { supabase } from '@/lib/supabase';
import { call, uploadImage } from './admin';

// A frame around the banner (db 116-ecran-vs-bases.sql), chosen apart from it: 'basique' is
// everyone's; the others (bronze, argent, or) are rewards. The overlay draws these keys.
export type VsFrame = 'basique' | 'bronze' | 'argent' | 'or';
const FrameKey = z.enum(['basique', 'bronze', 'argent', 'or']);
export const MyFrame = z.object({
  cle: z.string(),
  nom: z.string(),
  debloque: z.boolean(),
  actif: z.boolean(),
});
export type MyFrame = z.infer<typeof MyFrame>;
export const frameKey = (k: string | null | undefined): VsFrame =>
  FrameKey.catch('basique').parse(k);

export async function fetchMyFrames(): Promise<MyFrame[]> {
  const { data, error } = await supabase.rpc('mes_cadres');
  if (error) throw new Error(bannerError(error.message));
  return z.array(MyFrame).parse(data ?? []);
}

export async function chooseFrame(key: string): Promise<void> {
  const { error } = await supabase.rpc('choisir_cadre', {
    p_cadre: key === 'basique' ? null : key,
  });
  if (error) throw new Error(bannerError(error.message));
}

export const VsBanner = z.object({
  id: z.number(),
  nom: z.string(),
  image: z.string().nullable(),
  couleur: z.string(),
  collection: z.string().nullable(), // its collection's name ('Basique'), null: not a reward
  palier: z.number().nullable(), // the wins it asks for
  progres: z.number().nullable(), // the player's wins in the collection, capped at palier
  debloque: z.boolean(),
  offert: z.boolean(),
  par_defaut: z.boolean(),
  pour_tous: z.boolean().catch(false), // a collection's base banner: everyone has it
  actif: z
    .boolean()
    .nullable()
    .transform((v) => v === true),
});
export type VsBanner = z.infer<typeof VsBanner>;

export async function fetchMyBanners(): Promise<VsBanner[]> {
  const { data, error } = await supabase.rpc('mes_bandeaux');
  if (error) throw new Error(bannerError(error.message));
  return z.array(VsBanner).parse(data ?? []);
}

// id: null for the default banner.
export async function chooseBanner(id: number | null): Promise<void> {
  const { error } = await supabase.rpc('choisir_bandeau', { p_bandeau: id });
  if (error) throw new Error(bannerError(error.message));
}

// The trophies shown on the banner (3 at most, in this order); null: the best ones, chosen by the
// game (podiums first, then the scarves, the latest first).
export async function fetchShowcase(userId: string): Promise<number[] | null> {
  const row = await call(supabase.from('joueurs').select('vitrine_vs').eq('id', userId).single());
  return z.object({ vitrine_vs: z.array(z.number()).nullable() }).parse(row).vitrine_vs;
}

export async function chooseShowcase(ids: number[] | null): Promise<void> {
  const { error } = await supabase.rpc('choisir_vitrine', { p_trophees: ids });
  if (error) throw new Error(bannerError(error.message));
}

function bannerError(message: string): string {
  if (/BANDEAU_NON_DEBLOQUE/.test(message)) return "Ce bandeau n'est pas encore débloqué.";
  if (/CADRE_NON_DEBLOQUE/.test(message)) return "Ce cadre n'est pas encore débloqué.";
  if (/VITRINE_INVALIDE/.test(message)) return 'Trois trophées au plus, parmi les tiens.';
  if (/mes_bandeaux|mes_cadres|choisir_|does not exist/.test(message))
    return "L'écran VS n'est pas encore prêt : l'admin doit lancer 116-ecran-vs-bases.sql.";
  return message;
}

export const vsKeys = {
  mine: ['vsBanners'] as const,
  frames: ['vsFrames'] as const,
  showcase: (userId: string) => ['vsShowcase', userId] as const,
  admin: ['admin', 'vsBanners'] as const,
};

// ── Admin ──

const Row = z.object({
  id: z.number(),
  nom: z.string(),
  image: z.string().nullable(),
  couleur: z.string(),
  collection_id: z.number().nullable(),
  basique: z.boolean(),
  victoires: z.number().nullable(),
  pour_tous: z.boolean(),
  par_defaut: z.boolean(),
  ordre: z.number(),
  actif: z.boolean(),
});
export type VsBannerRow = z.infer<typeof Row>;
const Owner = z.object({ joueur_id: z.string(), bandeau_id: z.number() });

export async function fetchBannersAdmin(): Promise<{
  banners: VsBannerRow[];
  owners: z.infer<typeof Owner>[];
}> {
  const [banners, owners] = await Promise.all([
    call(supabase.from('bandeaux_vs').select('*').order('ordre').order('id')),
    call(supabase.from('joueurs_bandeaux').select('joueur_id,bandeau_id')),
  ]);
  return { banners: z.array(Row).parse(banners), owners: z.array(Owner).parse(owners) };
}

// What the admin fills: the reward, if any (a collection, or Basique, and the wins it asks for).
export type BannerForm = {
  nom: string;
  couleur: string;
  collection: number | 'basique' | null;
  victoires: number | null;
  pour_tous: boolean;
  par_defaut: boolean;
  actif: boolean;
  image?: File | null; // a new image
};

const toRow = (f: BannerForm) => ({
  nom: f.nom.trim(),
  couleur: f.couleur,
  collection_id: typeof f.collection === 'number' ? f.collection : null,
  basique: f.collection === 'basique',
  victoires: f.collection !== null && f.victoires ? f.victoires : null,
  pour_tous: f.pour_tous,
  par_defaut: f.par_defaut,
  actif: f.actif,
});

// Banners are wide pictures: kept up to 1080 px high.
const upload = (file: File) => uploadImage(file, { maxHeight: 1080, quality: 0.88 });

export async function addBanner(f: BannerForm): Promise<void> {
  const row = { ...toRow(f), ...(f.image ? { image: await upload(f.image) } : {}) };
  if (row.par_defaut)
    await call(supabase.from('bandeaux_vs').update({ par_defaut: false }).eq('par_defaut', true));
  await call(supabase.from('bandeaux_vs').insert(row));
}

export async function saveBanner(id: number, f: BannerForm): Promise<void> {
  const row = { ...toRow(f), ...(f.image ? { image: await upload(f.image) } : {}) };
  if (row.par_defaut)
    await call(
      supabase
        .from('bandeaux_vs')
        .update({ par_defaut: false })
        .eq('par_defaut', true)
        .neq('id', id),
    );
  await call(supabase.from('bandeaux_vs').update(row).eq('id', id));
}

export async function removeBannerImage(id: number): Promise<void> {
  await call(supabase.from('bandeaux_vs').update({ image: null }).eq('id', id));
}

export async function deleteBanner(id: number): Promise<void> {
  await call(supabase.from('bandeaux_vs').delete().eq('id', id));
}

// players: the ones to give it to. Returns how many received it (those who had it are skipped).
export async function giveBanner(id: number, players: string[]): Promise<number> {
  if (!players.length) return 0;
  const rows = players.map((joueur_id) => ({ joueur_id, bandeau_id: id }));
  const data = await call(
    supabase
      .from('joueurs_bandeaux')
      .upsert(rows, { onConflict: 'joueur_id,bandeau_id', ignoreDuplicates: true })
      .select('joueur_id'),
  );
  return Array.isArray(data) ? data.length : 0;
}

export async function takeBanner(id: number, player: string): Promise<void> {
  await call(
    supabase.from('joueurs_bandeaux').delete().eq('bandeau_id', id).eq('joueur_id', player),
  );
}

// ── Admin: the frames (cadres_vs), given to players like the banners ──

const FrameRow = z.object({
  cle: z.string(),
  nom: z.string(),
  pour_tous: z.boolean(),
  ordre: z.number(),
  actif: z.boolean(),
});
export type FrameRow = z.infer<typeof FrameRow>;
const FrameOwner = z.object({ joueur_id: z.string(), cadre: z.string() });

export async function fetchFramesAdmin(): Promise<{
  frames: FrameRow[];
  owners: z.infer<typeof FrameOwner>[];
}> {
  const [frames, owners] = await Promise.all([
    call(supabase.from('cadres_vs').select('*').order('ordre')),
    call(supabase.from('joueurs_cadres').select('joueur_id,cadre')),
  ]);
  return { frames: z.array(FrameRow).parse(frames), owners: z.array(FrameOwner).parse(owners) };
}

export async function giveFrame(key: string, players: string[]): Promise<number> {
  if (!players.length) return 0;
  const rows = players.map((joueur_id) => ({ joueur_id, cadre: key }));
  const data = await call(
    supabase
      .from('joueurs_cadres')
      .upsert(rows, { onConflict: 'joueur_id,cadre', ignoreDuplicates: true })
      .select('joueur_id'),
  );
  return Array.isArray(data) ? data.length : 0;
}

export async function takeFrame(key: string, player: string): Promise<void> {
  await call(supabase.from('joueurs_cadres').delete().eq('cadre', key).eq('joueur_id', player));
}

export const frameKeys = { admin: ['admin', 'vsFrames'] as const };
