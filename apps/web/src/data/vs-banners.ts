// The « VS » screen's banners (db/migrations/115-ecran-vs.sql). Before a combat, the overlay shows
// each player's banner (its image, its tier's frame), their showcase of tournament trophies, their
// belts and pseudo. A player has the default banner, those the streamer gave
// them, and rewards: a collection's banner, unlocked by winning with its fighters (25, 100, 300
// wins…). The player's page lists them with their progress (mes_bandeaux) and picks one
// (choisir_bandeau); the admin creates them, gives an image, gives them away.

import { z } from 'zod';
import { supabase } from '@/lib/supabase';
import { call, uploadImage } from './admin';

// A frame around the banner (db 116-ecran-vs-bases.sql, 118-cadres-speciaux.sql), chosen apart from
// it: 'basique' is everyone's (a plain line in the banner's colour, no style); the others are
// achievements' rewards, each with its style: a band of metal (couleur) with a bright thread on it
// (lumiere), sparks (scintille), or an image (a horizontal ornate strip, top and bottom).
export type FrameStyle = {
  couleur: string;
  lumiere: string | null;
  scintille: boolean;
  image: string | null;
  centree: boolean; // its image is a centrepiece, not a strip to repeat
  barre: string | null; // a centrepiece's bar: a slice of it, repeated on each side
};
const Hex = z
  .string()
  .regex(/^#[0-9a-f]{6}$/i)
  .nullable()
  .catch(null);
export const MyFrame = z.object({
  cle: z.string(),
  nom: z.string(),
  couleur: Hex.optional().transform((v) => v ?? null),
  lumiere: Hex.optional().transform((v) => v ?? null),
  scintille: z.boolean().catch(false),
  image: z.string().nullable().catch(null),
  centree: z.boolean().catch(false),
  barre: z.string().nullable().catch(null),
  debloque: z.boolean(),
  actif: z.boolean(),
  succes: z.string().nullable().catch(null), // the achievement that unlocks it
});
export type MyFrame = z.infer<typeof MyFrame>;
export const frameStyle = (f: MyFrame | null | undefined): FrameStyle | null =>
  f?.couleur
    ? {
        couleur: f.couleur,
        lumiere: f.lumiere,
        scintille: f.scintille,
        image: f.image,
        centree: f.centree,
        barre: f.barre,
      }
    : null;

// A player's VS profile (profil_vs): what the « VS » screen shows before their combats, also the
// banner of their profile page.
const Profile = z.object({
  nom: z.string().catch(''),
  image: z.string().nullable().catch(null),
  couleur: z.string().catch('#1e3a2f'),
  cadre_style: z
    .object({
      couleur: z.string(),
      lumiere: z.string().nullable().catch(null),
      scintille: z.boolean().catch(false),
      image: z.string().nullable().catch(null),
      centree: z.boolean().catch(false),
      barre: z.string().nullable().catch(null),
    })
    .nullable()
    .catch(null),
  trophees: z
    .array(z.object({ id: z.number(), image: z.string().nullable(), place: z.number() }))
    .catch([]),
  titre: z.string().nullable().catch(null),
});
export type VsProfile = z.infer<typeof Profile>;

export async function fetchVsProfile(player: string): Promise<VsProfile | null> {
  const { data, error } = await supabase.rpc('profil_vs', { p_joueur: player });
  if (error) return null; // not installed: the profile shows no banner
  return data ? Profile.parse(data) : null;
}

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
  profile: (player: string) => ['vsProfile', player] as const,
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
  couleur: z.string().nullable(),
  lumiere: z.string().nullable(),
  scintille: z.boolean(),
  image: z.string().nullable(),
  image_centree: z.boolean().catch(false),
  image_barre: z.string().nullable().catch(null),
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

// A frame's image: a horizontal ornate strip on a transparent background (its transparency kept, up to 256 px
// high), laid top and bottom of the banner.
export async function setFrameImage(key: string, file: File | null): Promise<void> {
  const image = file ? await uploadImage(file, { maxHeight: 256, quality: 0.92 }) : null;
  await call(supabase.from('cadres_vs').update({ image }).eq('cle', key));
}

// Its image is a centrepiece (laid once, in the middle of each edge) rather than a strip to repeat.
export async function setFrameCentred(key: string, centred: boolean): Promise<void> {
  await call(supabase.from('cadres_vs').update({ image_centree: centred }).eq('cle', key));
}
