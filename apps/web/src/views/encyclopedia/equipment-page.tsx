// Encyclopédie · Équipements (106-arsenal.sql, packages/engine mechanics/equipment.ts): the Arsenal's
// active items, weapons then protections, each with its image, what it does, and the cards that give
// it (an equipment effect naming it) or can forge it (the creation forge cards ticked for it, each
// with its chance of forging it: forgeChance, data/arsenal.ts).

import { useQuery } from '@tanstack/react-query';
import { ItemArt, ItemRarityBadge } from '@/components/item-art';
import { PageSkeleton } from '@/components/skeletons';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import {
  type ArsenalItem,
  arsenalKeys,
  fetchArsenal,
  forgeChance,
  itemText,
  percent,
} from '@/data/arsenal';
import { cardKeys, fetchGameCardsFull, type GameCardFull } from '@/data/cards';
import { fetchMirror, imageKeys, imageUrl } from '@/data/images';

// The effects of a card, every brick of every slot (passive, ultimate, magic or trap effect).
function effectsOf(card: GameCardFull): Record<string, unknown>[] {
  const out: Record<string, unknown>[] = [];
  const walk = (e: unknown): void => {
    if (!e || typeof e !== 'object') return;
    if (Array.isArray(e)) return e.forEach(walk);
    const o = e as Record<string, unknown>;
    if (typeof o['type'] === 'string') out.push(o);
    walk(o['briques']);
    walk(o['effet']);
    walk(o['effets']);
  };
  walk(card.passif);
  walk(card.ultime);
  walk(card.effet);
  return out;
}

export function EquipmentPage() {
  const items = useQuery({ queryKey: arsenalKeys.all, queryFn: fetchArsenal });
  const cards = useQuery({ queryKey: cardKeys.gameCardsFull, queryFn: fetchGameCardsFull });
  const mirror = useQuery({
    queryKey: imageKeys.mirror,
    queryFn: fetchMirror,
    staleTime: Infinity,
  });
  if (items.error) throw items.error;
  if (!items.data || !cards.data) return <PageSkeleton />;
  const images = mirror.data ?? new Set<string>();
  const all = items.data;
  const active = all.filter((i) => i.actif);
  // the cards ticked in the Arsenal (107-arsenal-forgerons-rarete.sql), published ones only
  const forgersOf = (i: ArsenalItem) =>
    cards.data.filter((k) => i.forgeurs.some((f) => String(f) === String(k.id)));
  const givers = (i: ArsenalItem) =>
    cards.data.filter((k) =>
      effectsOf(k).some((e) => e['type'] === 'equipement' && String(e['objet']) === String(i.id)),
    );

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold">Équipements</h1>
        <p className="text-sm text-muted-foreground">
          Les armes et protections que les combattants peuvent porter en combat. Une arme ajoute de
          l'ATQ à chaque coup de son porteur ; une protection encaisse des dégâts à sa place. Un
          nouvel objet remplace l'ancien, et une arme vivante absorbe la moitié de leur puissance au
          lieu de les porter.
        </p>
        <p className="text-sm text-muted-foreground">
          Forge de création : à chaque forge, la carte fabrique au hasard, à parts égales, ce
          qu'elle peut : une magie si la sienne est épuisée, un piège si le sien l'est, un
          équipement si elle a le droit d'en forger (une chance sur trois, sur deux, ou à coup sûr).
          Quand c'est un équipement, il est tiré parmi ceux qu'elle peut forger, au poids de leur
          rareté : le pourcentage affiché à côté de chaque carte est sa chance d'obtenir cet objet.
          Si plusieurs de ses cartes en jeu sont forgeronnes, leurs objets sont tirés ensemble.
        </p>
      </header>
      {active.length === 0 ? (
        <p className="text-muted-foreground">
          L'Arsenal est encore vide : les premiers objets arrivent bientôt.
        </p>
      ) : (
        (['arme', 'protection'] as const).map((slot) => {
          const list = active.filter((i) => i.emplacement === slot);
          if (!list.length) return null;
          return (
            <section key={slot} className="flex flex-col gap-3">
              <h2 className="text-lg font-semibold">
                {slot === 'arme' ? '🗡️ Armes' : '🛡️ Protections'}
              </h2>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
                {list.map((i) => {
                  const image = imageUrl(i.image, images);
                  const by = givers(i);
                  const forgers = forgersOf(i);
                  return (
                    <Card key={i.id}>
                      <CardContent className="flex flex-col gap-3">
                        <div className="flex gap-3">
                          <ItemArt image={image} slot={slot} rarity={i.raretes} />
                          <div className="flex flex-col items-start gap-1">
                            <b className="text-base">{i.nom}</b>
                            <ItemRarityBadge rarity={i.raretes} />
                            <span className="text-sm">{itemText(i)}</span>
                          </div>
                        </div>
                        {i.description && (
                          <p className="text-sm text-muted-foreground">{i.description}</p>
                        )}
                        <div className="flex flex-col gap-1 text-sm">
                          <span className="font-medium">Donné par</span>
                          {by.length ? (
                            <div className="flex flex-wrap gap-1">
                              {by.map((k) => (
                                <Badge key={k.id} variant="outline">
                                  {k.nom}
                                </Badge>
                              ))}
                            </div>
                          ) : (
                            <span className="text-muted-foreground">
                              Aucune carte pour l'instant
                            </span>
                          )}
                          {forgers.length > 0 && (
                            <>
                              <span className="mt-1 font-medium">Peut être forgé par</span>
                              <div className="flex flex-wrap gap-1">
                                {forgers.map((k) => (
                                  <Badge key={k.id} variant="secondary">
                                    {k.nom} · {percent(forgeChance(i, k.id, all))}
                                  </Badge>
                                ))}
                              </div>
                            </>
                          )}
                        </div>
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
            </section>
          );
        })
      )}
    </div>
  );
}
