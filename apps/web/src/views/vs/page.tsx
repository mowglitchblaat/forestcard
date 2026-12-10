// Écran VS: the banner a player shows before each of their combats on the stream (db 115-ecran-vs.
// sql, overlay scenes/versus.ts). On top, the « VS » screen as it will show, with the banner tried;
// below, every banner: the ones unlocked, and the rewards to win, by collection, with the player's
// progress (wins with that collection's fighters). Trying a banner writes nothing; only « Utiliser
// ce bandeau » does. The frame is chosen apart (everyone has Basique; the others are rewards). The belts the player holds show on their panel by themselves (3 places); the
// showcase holds 3 of their tournament trophies, chosen here (none chosen: the best ones).

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { PageSkeleton } from '@/components/skeletons';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { beltKeys, fetchBelts } from '@/data/belts';
import { fetchMirror, imageKeys, imageUrl } from '@/data/images';
import { achievementKeys, fetchAchievements } from '@/data/achievements';
import { fetchPlayer, playerKeys } from '@/data/player';
import { fetchTrophies, PLACES, tournamentKeys, type Trophy } from '@/data/tournaments';
import {
  chooseBanner,
  chooseFrame,
  chooseShowcase,
  fetchMyBanners,
  fetchMyFrames,
  frameStyle,
  fetchShowcase,
  type VsBanner,
  vsKeys,
} from '@/data/vs-banners';
import { TrophyArt } from '@/components/tournament';
import { ICONS } from '@/lib/icons';
import { useSession } from '@/lib/session';
import { Framed } from './framed';
import { VsPreview } from './preview';

// The opponent of the preview: a stranger, in the default banner's colours.
const OPPONENT = {
  pseudo: 'Adversaire',
  banner: '',
  colour: '#334155',
  image: null,
  frame: null,
  trophies: [],
  belts: [],
};

// A trophy as the showcase knows it: one with an id (installed with 47-trophees-par-place.sql).
type Shown = Trophy & { id: number };
// The best ones, when none are chosen (as _vitrine_de): podiums first, then scarves, latest first.
const best = (list: Shown[]): Shown[] =>
  [...list]
    .sort(
      (a, b) =>
        Number(a.place === 0) - Number(b.place === 0) ||
        a.place - b.place ||
        b.le.localeCompare(a.le),
    )
    .slice(0, 3);

export function VsPage() {
  const session = useSession();
  const me = session?.user.id ?? '';
  const client = useQueryClient();
  const banners = useQuery({ queryKey: vsKeys.mine, queryFn: fetchMyBanners, enabled: !!me });
  const belts = useQuery({ queryKey: beltKeys.all, queryFn: fetchBelts, enabled: !!me });
  const player = useQuery({
    queryKey: playerKeys.player(me),
    queryFn: () => fetchPlayer(me),
    enabled: !!me,
  });
  const mirror = useQuery({
    queryKey: imageKeys.mirror,
    queryFn: fetchMirror,
    staleTime: Infinity,
  });
  const trophies = useQuery({
    queryKey: tournamentKeys.trophies(me),
    queryFn: () => fetchTrophies(me),
    enabled: !!me,
  });
  const showcase = useQuery({
    queryKey: vsKeys.showcase(me),
    queryFn: () => fetchShowcase(me),
    enabled: !!me,
  });
  const frames = useQuery({ queryKey: vsKeys.frames, queryFn: fetchMyFrames, enabled: !!me });
  // the title chosen (Succès page): none while the achievements are not installed
  const achievements = useQuery({
    queryKey: achievementKeys.mine,
    queryFn: fetchAchievements,
    enabled: !!me,
  });
  const [tried, setTried] = useState<number | null>(null);
  const [triedFrame, setTriedFrame] = useState<string | null>(null);
  const useFrame = useMutation({
    mutationFn: chooseFrame,
    onSuccess: () => client.invalidateQueries({ queryKey: vsKeys.frames }),
  });
  // the showcase being composed (null: untouched, the one saved)
  const [picking, setPicking] = useState<number[] | null>(null);
  const saveShowcase = useMutation({
    mutationFn: chooseShowcase,
    onSuccess: async () => {
      setPicking(null);
      await client.invalidateQueries({ queryKey: vsKeys.showcase(me) });
    },
  });
  const use = useMutation({
    mutationFn: chooseBanner,
    onSuccess: () => client.invalidateQueries({ queryKey: vsKeys.mine }),
  });

  if (session === null)
    return <p className="text-muted-foreground">Connecte-toi pour personnaliser ton écran VS.</p>;
  if (banners.error)
    return <p role="alert">Écran VS indisponible pour le moment : {banners.error.message}</p>;
  if (!banners.data) return <PageSkeleton />;

  const list = banners.data;
  const images = mirror.data ?? new Set<string>();
  const inUse = list.find((b) => b.actif) ?? list.find((b) => b.par_defaut) ?? null;
  const shown = list.find((b) => b.id === tried) ?? inUse;
  const pseudo = player.data?.pseudo ?? 'Toi';
  const held = (belts.data?.belts ?? []).filter((b) => b.champion === me).map((b) => b.division);

  const mine = (trophies.data ?? []).filter((t): t is Shown => typeof t.id === 'number');
  const saved = showcase.data ?? null;
  const chosenIds = picking ?? saved;
  const shelf = chosenIds ? chosenIds.flatMap((id) => mine.filter((t) => t.id === id)) : best(mine);
  const toggle = (id: number) => {
    const now = picking ?? saved ?? [];
    setPicking(
      now.includes(id) ? now.filter((x) => x !== id) : now.length < 3 ? [...now, id] : now,
    );
  };

  const frameList = frames.data ?? [];
  const frameInUse = frameList.find((f) => f.actif)?.cle ?? 'basique';
  const frameShown =
    frameList.find((f) => f.cle === triedFrame) ?? frameList.find((f) => f.cle === frameInUse);

  const unlocked = list.filter((b) => b.debloque);
  // the rewards to win, by collection
  const byCollection = new Map<string, VsBanner[]>();
  for (const b of list.filter((x) => x.palier !== null)) {
    const k = b.collection ?? '?';
    byCollection.set(k, [...(byCollection.get(k) ?? []), b]);
  }

  return (
    <div className="flex flex-col gap-8">
      <section className="flex flex-col gap-3">
        <p className="text-muted-foreground">
          Avant chacun de tes combats sur le stream, l'écran VS montre ton bandeau, ta vitrine de
          trophées, tes ceintures de champion (trois places) et ton pseudo. Tes cartes restent
          secrètes jusqu'à leur retournement.
        </p>
        <VsPreview
          left={{
            pseudo,
            banner: shown?.nom ?? '',
            colour: shown?.couleur ?? '#1e3a2f',
            image: shown?.image ? imageUrl(shown.image, images) : null,
            frame: frameStyle(frameShown),
            frameImage: frameShown?.image ? imageUrl(frameShown.image, images) : null,
            frameBar: frameShown?.barre ? imageUrl(frameShown.barre, images) : null,
            title: achievements.data?.find((a) => a.titre_actif)?.titre ?? null,
            trophies: shelf.map((t) => ({ id: t.id, image: t.image ?? null, place: t.place })),
            belts: held,
          }}
          right={OPPONENT}
        />
        <div className="flex flex-wrap items-center gap-3">
          <b>{shown?.nom ?? 'Bandeau par défaut'}</b>
          {shown && shown.id === inUse?.id ? (
            <Button disabled variant="secondary">
              <ICONS.done /> Utilisé
            </Button>
          ) : shown?.debloque ? (
            <Button disabled={use.isPending} onClick={() => use.mutate(shown.id)}>
              {use.isPending ? 'Enregistrement…' : 'Utiliser ce bandeau'}
            </Button>
          ) : shown ? (
            <Badge variant="outline">
              <ICONS.closed /> À débloquer : {shown.palier} victoires avec {shown.collection}
            </Badge>
          ) : null}
          {held.length === 0 && (
            <span className="text-sm text-muted-foreground">
              Gagne une ceinture pour l'afficher sur ton bandeau.
            </span>
          )}
        </div>
        {use.error && (
          <p role="alert" className="text-sm text-destructive">
            {use.error.message}
          </p>
        )}
      </section>

      <section className="flex flex-col gap-3">
        <div>
          <h2 className="text-lg font-semibold">Mes cadres</h2>
          <p className="text-sm text-muted-foreground">
            Le cadre borde ton bandeau. Les autres se gagnent avec les succès.
          </p>
        </div>
        <div className="grid grid-tiles gap-3">
          {frameList.map((f) => (
            <button
              key={f.cle}
              type="button"
              aria-pressed={f.cle === frameShown?.cle}
              onClick={() => setTriedFrame(f.cle)}
              className="group flex flex-col gap-1.5 text-left"
            >
              <Framed
                className={`block aspect-video rounded-lg transition group-hover:-translate-y-1 ${f.cle === frameShown?.cle ? 'ring-4 ring-primary' : ''} ${f.debloque ? '' : 'opacity-60 grayscale'}`}
                colour={shown?.couleur ?? '#1e3a2f'}
                image={shown?.image ? imageUrl(shown.image, images) : null}
                frame={frameStyle(f)}
                frameImage={f.image ? imageUrl(f.image, images) : null}
                frameBar={f.barre ? imageUrl(f.barre, images) : null}
              >
                {!f.debloque && (
                  <span className="absolute inset-0 flex items-center justify-center text-3xl">
                    <ICONS.closed />
                  </span>
                )}
                {f.cle === frameInUse && (
                  <Badge variant="success" className="absolute top-1.5 right-1.5">
                    <ICONS.done /> Utilisé
                  </Badge>
                )}
              </Framed>
              <b className="text-sm leading-tight">{f.nom}</b>
              <span className="text-xs text-muted-foreground">
                {f.debloque ? 'Débloqué' : f.succes ? `Succès « ${f.succes} »` : 'À débloquer'}
              </span>
            </button>
          ))}
        </div>
        {frameShown && frameShown.cle !== frameInUse && frameShown.debloque && (
          <Button
            className="self-start"
            disabled={useFrame.isPending}
            onClick={() => useFrame.mutate(frameShown.cle)}
          >
            {useFrame.isPending ? 'Enregistrement…' : `Utiliser le cadre ${frameShown.nom}`}
          </Button>
        )}
        {useFrame.error && (
          <p role="alert" className="text-sm text-destructive">
            {useFrame.error.message}
          </p>
        )}
      </section>

      <section className="flex flex-col gap-3">
        <div>
          <h2 className="text-lg font-semibold">Ma vitrine</h2>
          <p className="text-sm text-muted-foreground">
            Choisis jusqu'à 3 trophées de tournoi à montrer, dans l'ordre. Sans choix, tes meilleurs
            y sont : les podiums d'abord, puis les écharpes.
          </p>
        </div>
        {mine.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Pas encore de trophée : participe à un tournoi pour remplir ta vitrine.
          </p>
        ) : (
          <>
            <div className="grid grid-tiles gap-3">
              {mine.map((t) => {
                const rank = (chosenIds ?? []).indexOf(t.id);
                return (
                  <button
                    key={t.id}
                    type="button"
                    aria-pressed={rank >= 0}
                    onClick={() => toggle(t.id)}
                    className="group flex flex-col items-center gap-1 text-center"
                  >
                    <span
                      className={`relative block aspect-square w-full rounded-lg bg-muted p-2 transition group-hover:-translate-y-1 ${rank >= 0 ? 'ring-4 ring-primary' : ''}`}
                    >
                      <TrophyArt image={t.image} place={t.place} />
                      {rank >= 0 && <Badge className="absolute top-1.5 left-1.5">{rank + 1}</Badge>}
                    </span>
                    <b className="text-xs leading-tight">{t.nom}</b>
                    <span className="text-xs text-muted-foreground">
                      {PLACES[t.place]?.label ?? `${t.place}e place`}
                    </span>
                  </button>
                );
              })}
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                disabled={picking === null || saveShowcase.isPending}
                onClick={() => saveShowcase.mutate(picking?.length ? picking : null)}
              >
                <ICONS.save />
                Enregistrer ma vitrine
              </Button>
              <Button
                variant="outline"
                disabled={saveShowcase.isPending || (saved === null && picking === null)}
                onClick={() => saveShowcase.mutate(null)}
              >
                Mes meilleurs, automatiquement
              </Button>
            </div>
            {saveShowcase.error && (
              <p role="alert" className="text-sm text-destructive">
                {saveShowcase.error.message}
              </p>
            )}
          </>
        )}
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">Mes bandeaux ({unlocked.length})</h2>
        <div className="grid grid-tiles-lg gap-3">
          {unlocked.map((b) => (
            <BannerTile
              key={b.id}
              banner={b}
              image={b.image ? imageUrl(b.image, images) : null}
              picked={b.id === shown?.id}
              onPick={() => setTried(b.id)}
            />
          ))}
        </div>
      </section>

      {byCollection.size > 0 && (
        <section className="flex flex-col gap-4">
          <div>
            <h2 className="text-lg font-semibold">Récompenses à gagner</h2>
            <p className="text-sm text-muted-foreground">
              Gagne des combats avec les combattants d'une collection pour débloquer ces bandeaux.
            </p>
          </div>
          {[...byCollection.entries()].map(([collection, tiers]) => (
            <div key={collection} className="flex flex-col gap-2">
              <h3 className="font-semibold">{collection}</h3>
              <div className="grid grid-tiles-lg gap-3">
                {tiers.map((b) => (
                  <BannerTile
                    key={b.id}
                    banner={b}
                    image={b.image ? imageUrl(b.image, images) : null}
                    picked={b.id === shown?.id}
                    onPick={() => setTried(b.id)}
                  />
                ))}
              </div>
            </div>
          ))}
        </section>
      )}
    </div>
  );
}

function BannerTile({
  banner,
  image,
  picked,
  onPick,
}: {
  banner: VsBanner;
  image: string | null;
  picked: boolean;
  onPick: () => void;
}) {
  const style = {
    '--banner': banner.couleur,
    '--banner-image': image ? `url("${image}")` : 'none',
  } as React.CSSProperties;
  return (
    <button
      type="button"
      aria-pressed={picked}
      onClick={onPick}
      className="group flex flex-col gap-1.5 text-left"
    >
      <span
        className={`relative block aspect-video overflow-hidden rounded-lg transition group-hover:-translate-y-1 ${image ? 'vs-banner-image' : 'vs-banner'} ${picked ? 'ring-4 ring-primary' : ''} ${banner.debloque ? '' : 'opacity-60 grayscale'}`}
        style={style}
      >
        {!banner.debloque && (
          <span className="absolute inset-0 flex items-center justify-center text-3xl">
            <ICONS.closed />
          </span>
        )}
        {banner.actif && (
          <Badge variant="success" className="absolute top-1.5 right-1.5">
            <ICONS.done /> Utilisé
          </Badge>
        )}
      </span>
      <b className="text-sm leading-tight">{banner.nom}</b>
      {banner.palier !== null ? (
        <span className="flex flex-col gap-1">
          <Progress value={(100 * (banner.progres ?? 0)) / banner.palier} />
          <span className="text-xs text-muted-foreground">
            {banner.progres ?? 0} / {banner.palier} victoires
          </span>
        </span>
      ) : (
        <span className="text-xs text-muted-foreground">
          {banner.par_defaut
            ? 'Bandeau par défaut'
            : banner.pour_tous
              ? 'Bandeau de base'
              : 'Bandeau spécial'}
        </span>
      )}
    </button>
  );
}
