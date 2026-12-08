// Encyclopédie · Natures (114-natures.sql, packages/engine mechanics/nature.ts): each nature with its
// icon, its strengths and weaknesses (data/natures.ts, natureLines), its place in the cycle of
// rivalries (the nature it hunts, the one that hunts it) and the published cards that have it. On top,
// the cycle as an animated wheel (nature-cycle.tsx).

import { useQuery } from '@tanstack/react-query';
import { PageSkeleton } from '@/components/skeletons';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { cardKeys, fetchGameCardsFull } from '@/data/cards';
import { fetchMirror, imageKeys } from '@/data/images';
import { fetchNatures, natureIcon, natureKeys, natureLines } from '@/data/natures';
import { NatureCycle } from './nature-cycle';

export function NaturesPage() {
  const natures = useQuery({ queryKey: natureKeys.all, queryFn: fetchNatures });
  const cards = useQuery({ queryKey: cardKeys.gameCardsFull, queryFn: fetchGameCardsFull });
  const mirror = useQuery({
    queryKey: imageKeys.mirror,
    queryFn: fetchMirror,
    staleTime: Infinity,
  });
  if (natures.error) throw natures.error;
  if (!natures.data || !cards.data) return <PageSkeleton />;
  const images = mirror.data ?? new Set<string>();
  const list = natures.data.filter((n) => n.actif);
  const name = (cle: string | null) => list.find((n) => n.cle === cle)?.nom ?? null;

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold">Natures</h1>
        <p className="text-sm text-muted-foreground">
          La nature est l'identité d'un combattant : Machine, Bête, Mort-vivant… Elle lui donne des
          forces et des faiblesses qui jouent toutes seules en combat, sans prendre la place d'un
          passif. Un combattant peut avoir jusqu'à trois natures, qui s'additionnent ; sans nature,
          il est neutre.
        </p>
        <p className="text-sm text-muted-foreground">
          Le cycle des rivalités : chaque nature chasse une autre nature et fait +10 % de dégâts
          contre elle. Les sensibilités, les résistances et ce bonus s'additionnent, sans dépasser
          +100 % ni descendre sous −75 %. Certaines cartes sont aussi des bourreaux (plus de dégâts
          contre une nature) ou résistent à une nature.
        </p>
      </header>
      <Card>
        <CardContent>
          <NatureCycle natures={list} cards={cards.data} images={images} />
        </CardContent>
      </Card>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {list.map((n) => {
          const { forces, faiblesses } = natureLines(n);
          const hunter = list.find((x) => x.proie === n.cle);
          const holders = cards.data.filter((k) => k.natures.includes(n.cle));
          return (
            <Card key={n.cle}>
              <CardContent className="flex flex-col gap-3">
                <div className="flex items-center gap-3">
                  <img
                    src={natureIcon(n, images)}
                    alt=""
                    className="size-14 shrink-0 object-contain"
                  />
                  <b className="text-lg">{n.nom}</b>
                </div>
                <div className="flex flex-col gap-1 text-sm">
                  <span className="font-medium">Forces</span>
                  {forces.length ? (
                    <ul className="list-disc pl-5">
                      {forces.map((l) => (
                        <li key={l}>{l}</li>
                      ))}
                    </ul>
                  ) : (
                    <span className="text-muted-foreground">Aucune</span>
                  )}
                  <span className="mt-1 font-medium">Faiblesses</span>
                  {faiblesses.length ? (
                    <ul className="list-disc pl-5">
                      {faiblesses.map((l) => (
                        <li key={l}>{l}</li>
                      ))}
                    </ul>
                  ) : (
                    <span className="text-muted-foreground">Aucune</span>
                  )}
                </div>
                <div className="flex flex-col gap-1 text-sm">
                  {name(n.proie) && <span>🎯 Chasse : {name(n.proie)} (+10 %)</span>}
                  {hunter && <span>⚠️ Chassé par : {hunter.nom}</span>}
                </div>
                <div className="flex flex-col gap-1 text-sm">
                  <span className="font-medium">Cartes ({holders.length})</span>
                  {holders.length ? (
                    <div className="flex flex-wrap gap-1">
                      {holders.map((k) => (
                        <Badge key={k.id} variant="outline">
                          {k.nom}
                        </Badge>
                      ))}
                    </div>
                  ) : (
                    <span className="text-muted-foreground">Aucune carte pour l'instant</span>
                  )}
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
