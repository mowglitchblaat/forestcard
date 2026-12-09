// Écran VS: the banner a player shows before each of their combats on the stream (db 115-ecran-vs.
// sql, overlay scenes/versus.ts). On top, the « VS » screen as it will show, with the banner tried;
// below, every banner: the ones unlocked, and the rewards to win, by collection, with the player's
// progress (wins with that collection's fighters). Trying a banner writes nothing; only « Utiliser
// ce bandeau » does. The belts the player holds show on their panel by themselves.

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { PageSkeleton } from '@/components/skeletons';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { beltKeys, fetchBelts } from '@/data/belts';
import { fetchMirror, imageKeys, imageUrl } from '@/data/images';
import { fetchPlayer, playerKeys } from '@/data/player';
import { chooseBanner, fetchMyBanners, type VsBanner, vsKeys } from '@/data/vs-banners';
import { ICONS } from '@/lib/icons';
import { useSession } from '@/lib/session';
import { VsPreview } from './preview';

// The opponent of the preview: a stranger, in the default banner's colours.
const OPPONENT = { pseudo: 'Adversaire', banner: '', colour: '#334155', image: null, belts: [] };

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
  const [tried, setTried] = useState<number | null>(null);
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
          Avant chacun de tes combats sur le stream, l'écran VS montre ton bandeau, ton pseudo et
          tes ceintures de champion. Tes cartes restent secrètes jusqu'à leur retournement.
        </p>
        <VsPreview
          left={{
            pseudo,
            banner: shown?.nom ?? '',
            colour: shown?.couleur ?? '#1e3a2f',
            image: shown?.image ? imageUrl(shown.image, images) : null,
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

      <section className="flex flex-col gap-4">
        <div>
          <h2 className="text-lg font-semibold">Récompenses à gagner</h2>
          <p className="text-sm text-muted-foreground">
            Gagne des combats avec les combattants d'une collection pour débloquer ses bandeaux :
            Bronze, Argent, puis Or.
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
          {banner.par_defaut ? 'Bandeau de base' : 'Offert par le streamer'}
        </span>
      )}
    </button>
  );
}
