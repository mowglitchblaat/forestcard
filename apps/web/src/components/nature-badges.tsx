// A fighter's natures on its card (data/natures.ts): their icons, laid over the image, never drawn
// into it. In the frame's notch, top centre; on a GGEZ card, whose top holds the word GGEZ, on the
// drawing, top right. A click on the card shows the rules (the details); the title names them.

import { useQuery } from '@tanstack/react-query';
import { fetchMirror, imageKeys } from '@/data/images';
import { fetchNatures, natureIcon, natureKeys } from '@/data/natures';

export function NatureBadges({ natures, ggez }: { natures: string[]; ggez: boolean }) {
  const catalogue = useQuery({
    queryKey: natureKeys.all,
    queryFn: fetchNatures,
    staleTime: 60_000,
  });
  const mirror = useQuery({
    queryKey: imageKeys.mirror,
    queryFn: fetchMirror,
    staleTime: Infinity,
  });
  if (!natures.length || !catalogue.data) return null;
  const images = mirror.data ?? new Set<string>();
  const list = natures
    .map((k) => catalogue.data.find((n) => n.cle === k && n.actif))
    .filter((n) => !!n);
  if (!list.length) return null;
  return (
    <span
      aria-label={list.map((n) => n.nom).join(', ')}
      title={list.map((n) => n.nom).join(' · ')}
      className={
        ggez
          ? 'pointer-events-none absolute top-1/12 right-1/12 flex flex-col gap-0.5'
          : 'pointer-events-none absolute top-0 left-1/2 flex -translate-x-1/2 gap-0.5'
      }
    >
      {list.map((n) => (
        <img
          key={n.cle}
          src={natureIcon(n, images)}
          alt=""
          draggable={false}
          className="aspect-square w-6 object-contain drop-shadow-md sm:w-8"
        />
      ))}
    </span>
  );
}
