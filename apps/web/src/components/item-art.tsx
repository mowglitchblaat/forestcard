// An Arsenal item's picture and rarity (packages/engine mechanics/equipment.ts): its image framed by
// its rarity, like a card of the collection (index.css tier-frame, tier-shine): a halo in its
// colour, a shine for épique and légendaire, a turning gold border for légendaire, a rainbow for
// GGEZ; and its rarity's badge in its colour.

import { Badge } from '@/components/ui/badge';
import { textOn, tierOf } from '@/lib/rarity';

type ItemRarity = { nom: string; couleur: string | null } | null | undefined;

const tierOfItem = (r: ItemRarity) =>
  r ? tierOf({ nom: r.nom, couleur: r.couleur, poids: null }) : 'autre';

export function ItemArt({
  image,
  slot,
  rarity,
  className = 'size-24',
}: {
  image: string | null;
  slot: 'arme' | 'protection';
  rarity: ItemRarity;
  className?: string;
}) {
  const tier = tierOfItem(rarity);
  return (
    <div
      data-tier={tier}
      className={`relative shrink-0 tier-frame item-frame p-0.5 ${className}`}
      style={{ '--rarity': rarity?.couleur ?? undefined }}
    >
      {image ? (
        <img src={image} alt="" className="size-full rounded-lg object-cover" />
      ) : (
        <div className="flex size-full items-center justify-center rounded-lg bg-muted text-4xl">
          {slot === 'arme' ? '🗡️' : '🛡️'}
        </div>
      )}
      <span aria-hidden data-tier={tier} className="tier-shine" />
    </div>
  );
}

export function ItemRarityBadge({ rarity }: { rarity: ItemRarity }) {
  if (!rarity) return null;
  return (
    <Badge
      variant={rarity.couleur ? 'rarity' : 'outline'}
      style={{ '--rarity': rarity.couleur ?? undefined, '--rarity-ink': textOn(rarity.couleur) }}
    >
      {rarity.nom}
    </Badge>
  );
}
