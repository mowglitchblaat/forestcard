// A card's details: the image (leaning toward the pointer, turning over to the player's back),
// rarity and type, stat bars, the shared effect texts (packages/describe, keywords coloured), the
// description, and for a card of the player (with prices) its copies and the recycling of its
// duplicates.

import { describeCard, formTexts, type Section } from '@forestcard/describe';
import { useQuery } from '@tanstack/react-query';
import { ICONS, type LucideIcon } from '@/lib/icons';
import { Keywords } from '@/components/keywords';
import { TiltCard } from '@/components/tilt-card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { backKeys, fetchBacks } from '@/data/backs';
import type { CollectionEntry } from '@/data/cards';
import { fetchMirror, imageKeys, imageUrl } from '@/data/images';
import { fragmentsOffered, gainOf, type Prices } from '@/data/recycling';
import { textOn, tierOf } from '@/lib/rarity';
import { collectionOf, num, TYPE_LABELS } from './model';
import { RecycleBlock } from './recycle';
import { fetchNatures, natureIcon, natureKeys, natureLines } from '@/data/natures';

const SECTION_ICONS: Record<Section['kind'], LucideIcon> = {
  passives: ICONS.passives,
  ultimate: ICONS.ultimate,
  magic: ICONS.magic,
  trap: ICONS.trap,
};

export function RarityBadge({ entry }: { entry: CollectionEntry }) {
  const { nom, couleur } = entry.card.raretes;
  return (
    <Badge
      variant={couleur ? 'rarity' : 'default'}
      style={{ '--rarity': couleur ?? undefined, '--rarity-ink': textOn(couleur) }}
    >
      {nom}
    </Badge>
  );
}

export function CardImage({
  entry,
  image,
  className,
}: {
  entry: CollectionEntry;
  image: string | null;
  className?: string;
}) {
  return image ? (
    <img
      loading="lazy"
      src={image}
      alt={entry.card.nom}
      className={`aspect-5/7 w-full rounded-lg object-cover ${className ?? ''}`}
    />
  ) : (
    <div
      className={`flex aspect-5/7 w-full items-center justify-center rounded-lg bg-muted p-3 text-center font-semibold ${className ?? ''}`}
    >
      {entry.card.nom}
    </div>
  );
}

export function CardDetails({
  entry,
  image,
  maxAtq,
  maxPv,
  prices,
  onStep,
  large = false,
}: {
  entry: CollectionEntry;
  image: string | null;
  maxAtq: number;
  maxPv: number;
  // None in the catalogue: no copies, nothing to recycle.
  prices?: Prices;
  onStep: ((step: 1 | -1) => void) | null;
  // In the collection's big window: the card large on one side, its details on the other.
  large?: boolean;
}) {
  const { card, variant, quantite } = entry;
  const gain = prices ? gainOf(entry, prices) : null;
  const meta = [TYPE_LABELS[card.type].one, collectionOf(entry), variant.nom].filter(Boolean);
  // The back the card turns over to: the one in use, else the game's own (legacy dosActif).
  const backs = useQuery({ queryKey: backKeys.mine, queryFn: fetchBacks });
  const mirror = useQuery({
    queryKey: imageKeys.mirror,
    queryFn: fetchMirror,
    staleTime: Infinity,
  });
  const inUse = backs.data?.find((b) => b.actif);
  const back = imageUrl(inUse?.image ?? null, mirror.data ?? new Set());
  const backName = !backs.data
    ? null
    : back && inUse
      ? `Dos équipé : ${inUse.nom}`
      : 'Dos standard du jeu';

  const nav = (
    <div className="flex items-center justify-between gap-2">
      <Button
        variant="ghost"
        size="icon"
        aria-label="Carte précédente"
        disabled={!onStep}
        onClick={() => onStep?.(-1)}
      >
        <ICONS.previous />
      </Button>
      <h2 className="text-center text-lg font-semibold">{card.nom}</h2>
      <Button
        variant="ghost"
        size="icon"
        aria-label="Carte suivante"
        disabled={!onStep}
        onClick={() => onStep?.(1)}
      >
        <ICONS.next />
      </Button>
    </div>
  );
  const picture = (
    <div className={`mx-auto w-full ${large ? 'max-w-sm' : 'max-w-64'}`}>
      {/* A new card per entry: each one opens face up. */}
      <TiltCard
        key={variant.id}
        front={<CardImage entry={entry} image={image} />}
        back={back}
        backName={backName}
        glow={card.raretes.couleur ?? '#888'}
        tier={tierOf(card.raretes)}
      />
    </div>
  );
  const info = (
    <>
      <div className="flex flex-wrap items-center justify-center gap-2 text-sm">
        <RarityBadge entry={entry} />
        <span className="text-muted-foreground">{meta.join(' · ')}</span>
        {prices &&
          (quantite > 0 ? (
            <Badge variant="secondary">×{quantite}</Badge>
          ) : (
            <Badge variant="outline">Pas encore dans ta collection</Badge>
          ))}
      </div>
      {card.type === 'combattant' && (card.atq != null || card.pv != null) && (
        <div className="flex flex-col gap-2">
          <StatBar icon={ICONS.attack} label="ATQ" value={card.atq} max={maxAtq} />
          <StatBar icon={ICONS.hp} label="PV" value={card.pv} max={maxPv} />
        </div>
      )}
      <Natures entry={entry} mirror={mirror.data ?? new Set()} />
      <Effects entry={entry} />
      <Summons entry={entry} />
      <Forms entry={entry} mirror={mirror.data ?? new Set()} />
      <Equipment entry={entry} />
      {card.description && (
        <p className="text-sm text-muted-foreground italic">{card.description}</p>
      )}
      {/* A new block per card: what it paid stays with the card recycled. */}
      {gain && quantite > 0 && (
        <RecycleBlock
          key={entry.variant.id}
          variantId={entry.variant.id}
          gain={gain}
          offered={!!prices && fragmentsOffered(prices)}
        />
      )}
    </>
  );

  return large ? (
    <div className="flex flex-col gap-4">
      {nav}
      <div className="grid items-start gap-6 md:grid-cols-2">
        {picture}
        <div className="flex flex-col gap-4">{info}</div>
      </div>
    </div>
  ) : (
    <div className="flex flex-col gap-4">
      {nav}
      {picture}
      {info}
    </div>
  );
}

function StatBar({
  icon: Icon,
  label,
  value,
  max,
}: {
  icon: LucideIcon;
  label: string;
  value: number | string | null;
  max: number;
}) {
  return (
    <div className="grid layout-label-bar-value-sm items-center gap-2 text-sm">
      <span className="flex items-center gap-1">
        <Icon className="size-4" /> {label}
      </span>
      <Progress value={Math.min(100, Math.round((num(value) / max) * 100))} />
      <b className="text-right">{value == null ? '?' : String(value)}</b>
    </div>
  );
}

export function Effects({ entry }: { entry: CollectionEntry }) {
  const sections = describeCard(entry.card);
  if (!sections.length)
    return (
      <p className="text-sm text-muted-foreground">Cette carte n'a pas d'effet particulier.</p>
    );
  return (
    <div className="flex flex-col gap-3">
      {sections.map((s, i) => {
        const Icon = SECTION_ICONS[s.kind];
        return (
          <div key={i} className="rounded-lg border p-3">
            <h3 className="flex items-center gap-2 font-semibold">
              <Icon className="size-4" /> {s.title}
            </h3>
            {s.meta && <p className="text-xs text-muted-foreground">{s.meta}</p>}
            <ul className="mt-1 list-disc pl-5 text-sm">
              {s.items.map((item, j) => (
                <li key={j}>
                  <Keywords text={item.text} />
                </li>
              ))}
            </ul>
          </div>
        );
      })}
    </div>
  );
}

// The creatures the card summons (packages/engine mechanics/summon.ts): its passive, its ultimate,
// or its magic or trap effect. Their drawing is assets/cadres/creature-<nom>.webp (the same image as
// the combat overlay's small cards); without one, the kind's pictogram.
const SUMMON_KINDS: Record<string, { label: string; icon: string; base: number; what: string }> = {
  offensif: { label: 'Offensive', icon: '⚔️', base: 8, what: 'dégâts par tour' },
  protecteur: {
    label: 'Protectrice',
    icon: '🛡️',
    base: 25,
    what: 'dégâts encaissés pour son maître',
  },
  soutien: { label: 'Soutien', icon: '💚', base: 5, what: 'PV soignés par tour' },
  larve: { label: 'Larve', icon: '🐛', base: 3, what: 'dégâts par tour' },
  provocateur: { label: 'Provocatrice', icon: '🗿', base: 0, what: 'attire les coups' },
};
const CREATURE_NAMES: Record<string, string> = {
  'larve-mille-vies': 'Larve de Mille-Vies',
  zombie: 'Zombie',
};
type SummonFx = {
  type?: unknown;
  sorte?: unknown;
  val?: unknown;
  tours?: unknown;
  nom?: unknown;
  catq?: unknown;
  cpv?: unknown;
};
const SOURCES = [
  ['passif', 'Passif'],
  ['ultime', 'Ultime'],
  ['effet', 'Effet'],
] as const;

// Its natures (data/natures.ts): icon, name, strengths and weaknesses.
export function Natures({ entry, mirror }: { entry: CollectionEntry; mirror: Set<string> }) {
  const catalogue = useQuery({ queryKey: natureKeys.all, queryFn: fetchNatures });
  const list = (catalogue.data ?? []).filter((n) => n.actif && entry.card.natures.includes(n.cle));
  if (!list.length) return null;
  return (
    <div className="rounded-lg border p-3">
      <h3 className="font-semibold">{list.length > 1 ? 'Natures' : 'Nature'}</h3>
      <div className="mt-2 flex flex-col gap-3">
        {list.map((n) => {
          const { forces, faiblesses } = natureLines(n);
          return (
            <div key={n.cle} className="flex gap-3">
              <img src={natureIcon(n, mirror)} alt="" className="size-10 shrink-0 object-contain" />
              <div className="flex flex-col gap-1 text-sm">
                <b>{n.nom}</b>
                {forces.map((l) => (
                  <span key={l}>➕ {l}</span>
                ))}
                {faiblesses.map((l) => (
                  <span key={l}>➖ {l}</span>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function Summons({ entry }: { entry: CollectionEntry }) {
  const card = entry.card as unknown as Record<string, SummonFx | null | undefined>;
  const found = SOURCES.flatMap(([key, source]) => {
    const fx = card[key];
    return fx && fx.type === 'invocation' ? [{ fx, source }] : [];
  });
  if (!found.length) return null;
  return (
    <div className="rounded-lg border p-3">
      <h3 className="font-semibold">Invocations</h3>
      <div className="mt-2 flex flex-wrap gap-3">
        {found.map(({ fx, source }, i) => {
          const kind = SUMMON_KINDS[String(fx.sorte)] ?? SUMMON_KINDS['offensif']!;
          const nom = typeof fx.nom === 'string' && fx.nom !== 'pictogramme' ? fx.nom : '';
          const value = num(fx.val) || kind.base;
          const turns = num(fx.tours) || 3;
          const pv = num(fx.cpv) || (fx.sorte === 'provocateur' ? 30 : 0);
          const atq = num(fx.catq) || (fx.sorte === 'provocateur' ? 0 : value);
          return (
            <div key={i} className="flex w-28 flex-col items-center gap-1 text-center text-xs">
              {nom ? (
                <img
                  loading="lazy"
                  src={`cadres/creature-${nom}.webp`}
                  alt={CREATURE_NAMES[nom] ?? nom}
                  className="aspect-3/4 w-full rounded-md border object-cover"
                />
              ) : (
                <div className="flex aspect-3/4 w-full items-center justify-center rounded-md border bg-muted text-3xl">
                  {kind.icon}
                </div>
              )}
              <b className="text-sm">{CREATURE_NAMES[nom] ?? kind.label}</b>
              <span className="text-muted-foreground">
                {kind.label} · {source}
              </span>
              <span>
                {pv > 0
                  ? `${fx.sorte === 'soutien' ? `soigne ${value}` : atq > 0 ? `${atq} ATQ` : kind.what} · ${pv} PV${num(fx.tours) ? ` · ${turns} tours` : ''}`
                  : `${value} ${kind.what}${fx.sorte === 'protecteur' ? '' : ` · ${turns} tours`}`}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// The forms the fighter can take (packages/engine mechanics/transformation.ts): their image, when
// each is taken, and what changes.
export function Forms({ entry, mirror }: { entry: CollectionEntry; mirror: Set<string> }) {
  const forms = formTexts(entry.card.formes, entry.card.nom);
  if (!forms.length) return null;
  return (
    <div className="rounded-lg border p-3">
      <h3 className="font-semibold">Transformations</h3>
      <div className="mt-2 grid grid-cols-2 gap-3 sm:grid-cols-3">
        {forms.map((f, i) => {
          const src = imageUrl(f.image, mirror);
          return (
            <div key={i} className="flex flex-col gap-1 text-xs">
              {src ? (
                <img
                  loading="lazy"
                  src={src}
                  alt={f.name}
                  className="aspect-5/7 w-full rounded-md border object-cover"
                />
              ) : (
                <div className="flex aspect-5/7 w-full items-center justify-center rounded-md border bg-muted text-3xl">
                  🦋
                </div>
              )}
              <b className="text-sm">{f.name}</b>
              <span className="text-muted-foreground">{f.when}</span>
              {f.changes.map((c, j) => (
                <span key={j}>{c}</span>
              ))}
            </div>
          );
        })}
      </div>
    </div>
  );
}

// The equipment the card gives itself or takes (packages/engine mechanics/equipment.ts).
type EquipFx = { type?: unknown; emplacement?: unknown; val?: unknown; durabilite?: unknown };
const EQUIP_TYPES: Record<string, string> = {
  equipement: '',
  vol_equipement: 'Désarmement',
  brise_equipement: 'Brise-armure',
};

export function Equipment({ entry }: { entry: CollectionEntry }) {
  const card = entry.card as unknown as Record<string, EquipFx | null | undefined>;
  const found = SOURCES.flatMap(([key, source]) => {
    const fx = card[key];
    return fx && typeof fx.type === 'string' && fx.type in EQUIP_TYPES ? [{ fx, source }] : [];
  });
  if (!found.length) return null;
  return (
    <div className="rounded-lg border p-3">
      <h3 className="font-semibold">Équipement</h3>
      <ul className="mt-2 flex flex-col gap-1 text-sm">
        {found.map(({ fx, source }, i) => {
          const armour = fx.emplacement === 'protection';
          const what =
            fx.type === 'equipement'
              ? armour
                ? `🛡️ Protection : encaisse ${num(fx.val) || 20} dégâts`
                : `🗡️ Arme : +${num(fx.val) || 4} ATQ à chaque coup${num(fx.durabilite) ? `, ${num(fx.durabilite)} attaques` : ''}`
              : `${EQUIP_TYPES[String(fx.type)]} : ${fx.emplacement === 'arme' ? "l'arme" : armour ? 'la protection' : 'un équipement'} adverse`;
          return (
            <li key={i}>
              {what} <span className="text-muted-foreground">· {source}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
