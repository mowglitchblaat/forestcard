// The banner of a player's profile (views/profile): their « VS » screen's banner (profil_vs, db
// 118-cadres-speciaux.sql), framed by their frame, with their title, their showcase of trophies and
// the belts they hold: what the stream shows before their combats. Nothing while it loads, or when
// the VS screen is not installed.

import { useQuery } from '@tanstack/react-query';
import { TrophyArt } from '@/components/tournament';
import { beltKeys, fetchBelts } from '@/data/belts';
import { fetchMirror, imageKeys, imageUrl } from '@/data/images';
import { fetchVsProfile, vsKeys } from '@/data/vs-banners';
import { Framed } from './framed';

const beltImage = (division: string) => `cadres/ceinture-${division}.webp`;

export function ProfileBanner({ player }: { player: string }) {
  const vs = useQuery({
    queryKey: vsKeys.profile(player),
    queryFn: () => fetchVsProfile(player),
    enabled: player !== '',
  });
  const belts = useQuery({ queryKey: beltKeys.all, queryFn: fetchBelts });
  const mirror = useQuery({
    queryKey: imageKeys.mirror,
    queryFn: fetchMirror,
    staleTime: Infinity,
  });
  const v = vs.data;
  if (!v) return null;
  const images = mirror.data ?? new Set<string>();
  const held = (belts.data?.belts ?? [])
    .filter((b) => b.champion === player)
    .map((b) => b.division);
  return (
    <Framed
      className="h-40 w-full rounded-xl sm:h-52"
      colour={v.couleur}
      image={v.image ? imageUrl(v.image, images) : null}
      frame={v.cadre_style}
      frameImage={v.cadre_style?.image ? imageUrl(v.cadre_style.image, images) : null}
      frameBar={v.cadre_style?.barre ? imageUrl(v.cadre_style.barre, images) : null}
    >
      <div className="absolute inset-0 vs-foot" />
      {v.trophees.length > 0 && (
        <div className="absolute top-4 right-4 flex h-1/3 gap-2">
          {v.trophees.slice(0, 3).map((t) => (
            <span key={t.id} className="block aspect-square h-full drop-shadow">
              <TrophyArt image={t.image} place={t.place} />
            </span>
          ))}
        </div>
      )}
      {held.length > 0 && (
        <div className="absolute right-4 bottom-4 flex flex-col-reverse items-end gap-1">
          {held.map((d) => (
            <img
              key={d}
              src={beltImage(d)}
              alt={`Ceinture ${d}`}
              className="w-32 drop-shadow sm:w-40"
            />
          ))}
        </div>
      )}
      {v.titre && (
        <span className="absolute bottom-4 left-4 text-lg font-bold vs-player-title drop-shadow sm:text-xl">
          {v.titre}
        </span>
      )}
    </Framed>
  );
}
