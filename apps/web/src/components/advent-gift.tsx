// The advent calendar's gift of the day, received when the player comes to the site (once a day).
// A surprise pouch day (pochette) draws a prize for each player: it opens with its own animation,
// in the glow of the prize's tier. A day can give several (pochettes), each opened on its own.

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { Fragments, Gold } from '@/components/money';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { adventKeys, receiveAdventGift, type PouchPrize } from '@/data/gifts';
import { ICONS } from '@/lib/icons';
import { GIGA_DRILL, MINI_DOOR } from '@/views/lore/vault-art';

export function AdventGift() {
  const client = useQueryClient();
  const gift = useQuery({
    queryKey: adventKeys.today,
    queryFn: receiveAdventGift,
    staleTime: Infinity,
    retry: false,
  });
  const [open, setOpen] = useState(true);
  useEffect(() => {
    // The gold and boosters are already given: refresh the purse and the stock.
    if (gift.data) {
      void client.invalidateQueries({ predicate: (q) => q.queryKey[0] !== adventKeys.today[0] });
    }
  }, [gift.data, client]);
  const g = gift.data;
  if (!g || !open) return null;
  const n = g.quantite ?? 1;
  const chest = g.coffre ? CHEST_NAMES[g.coffre] : null;
  const pouches = g.pochettes?.length ? g.pochettes : g.pochette ? [g.pochette] : [];
  return (
    <Dialog open onOpenChange={(o) => !o && setOpen(false)}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>🎄 Calendrier de l'Avent · Jour {g.jour}</DialogTitle>
          <DialogDescription>Ton cadeau du jour pour être passé sur le site !</DialogDescription>
        </DialogHeader>
        {pouches.length > 0 && (
          <div className={`grid gap-6 pb-4 ${pouches.length > 1 ? 'grid-cols-2' : 'grid-cols-1'}`}>
            {pouches.map((p, i) => (
              <Pouch key={i} prize={p} />
            ))}
          </div>
        )}
        <div className="flex flex-col items-center gap-2 py-2 text-2xl font-bold">
          {g.gold > 0 && <Gold n={g.gold} sign />}
          {g.booster && <span className="text-lg">{`${n > 1 ? `${n}× ` : ''}${g.booster}`}</span>}
          {chest && <span className="text-lg">{chest}</span>}
        </div>
        {g.message && <p className="text-lg italic">« {g.message} »</p>}
        <p className="text-sm text-muted-foreground">
          Reviens demain pour le cadeau suivant, jusqu'à Noël !
        </p>
        <DialogFooter>
          <Button onClick={() => setOpen(false)}>Merci !</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

const CHEST_NAMES: Record<string, string> = {
  bleu: 'Un coffre bleu dans ton inventaire',
  violet: 'Un coffre violet dans ton inventaire',
  or: 'Un coffre légendaire dans ton inventaire',
};

const COMMON = { glow: 'pochette-eclat-commun', name: 'Commun' };
const TIERS: Record<string, { glow: string; name: string }> = {
  commun: COMMON,
  rare: { glow: 'pochette-eclat-rare', name: 'Rare' },
  epique: { glow: 'pochette-eclat-epique', name: 'Épique' },
  legendaire: { glow: 'pochette-eclat-legendaire', name: 'Gros lot !' },
};

// Sparks and confetti, spread evenly with a little jitter (the same every time).
const SPARKS = Array.from({ length: 18 }, (_, i) => ({
  a: `${i * 20 + ((i * 7) % 11)}deg`,
  r: 0.7 + ((i * 13) % 7) / 10,
  d: ((i * 5) % 4) / 40,
}));
const CONFETTI_COLOURS = [
  'pochette-c1',
  'pochette-c2',
  'pochette-c3',
  'pochette-c4',
  'pochette-c5',
];
const CONFETTI = Array.from({ length: 26 }, (_, i) => ({
  id: i,
  x: `${((i * 37) % 21) - 10}rem`,
  s: `${((i * 53) % 9) * 90 - 360}deg`,
  d: ((i * 3) % 5) / 25,
  c: CONFETTI_COLOURS[i % CONFETTI_COLOURS.length] as string,
  left: `${44 + ((i * 11) % 13)}%`,
}));
const COINS = Array.from({ length: 10 }, (_, i) => ({
  id: i,
  left: `${8 + i * 9 + ((i * 7) % 5)}%`,
  d: ((i * 7) % 10) / 6,
}));

type Phase = 'wait' | 'shake' | 'burst' | 'prize';

function Pouch({ prize }: { prize: PouchPrize }) {
  const [phase, setPhase] = useState<Phase>('wait');
  useEffect(() => {
    if (phase === 'shake') {
      const t = setTimeout(() => setPhase('burst'), 900);
      return () => clearTimeout(t);
    }
    if (phase === 'burst') {
      const t = setTimeout(() => setPhase('prize'), 450);
      return () => clearTimeout(t);
    }
  }, [phase]);
  const tier = TIERS[prize.eclat] ?? COMMON;
  const opened = phase === 'burst' || phase === 'prize';
  const big = prize.eclat === 'legendaire';
  return (
    <div className={`relative mx-auto aspect-square w-full max-w-64 ${tier.glow}`}>
      {phase === 'prize' && (
        <>
          <span aria-hidden className="pochette-rays absolute inset-0 rounded-full" />
          <span aria-hidden className="pochette-glow absolute inset-0 rounded-full" />
        </>
      )}
      {big && phase === 'prize' && (
        <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
          {COINS.map((c) => (
            <span
              key={c.id}
              style={{ '--d': c.d, '--left': c.left }}
              className="pochette-coin absolute top-0 text-2xl"
            >
              🪙
            </span>
          ))}
        </div>
      )}
      {phase !== 'prize' && (
        <button
          type="button"
          disabled={phase !== 'wait'}
          onClick={() => setPhase('shake')}
          aria-label="Ouvrir la pochette surprise"
          className={`absolute inset-0 cursor-pointer disabled:cursor-default ${phase === 'wait' ? 'pochette-wait' : ''} ${phase === 'shake' ? 'pochette-shake' : ''}`}
        >
          <svg viewBox="0 0 200 200" className="size-full drop-shadow-xl">
            <g className={opened ? 'pochette-body-off' : ''}>
              <rect x="32" y="88" width="136" height="98" rx="6" className="pochette-papier" />
              <rect x="32" y="88" width="136" height="14" className="pochette-papier-ombre" />
              <rect x="90" y="88" width="20" height="98" className="pochette-ruban" />
              <rect x="90" y="88" width="20" height="14" className="pochette-ruban-ombre" />
            </g>
            <g className={opened ? 'pochette-lid-off' : ''}>
              <rect x="22" y="64" width="156" height="30" rx="5" className="pochette-papier" />
              <rect x="88" y="64" width="24" height="30" className="pochette-ruban" />
              <ellipse
                cx="76"
                cy="52"
                rx="26"
                ry="14"
                transform="rotate(-20 76 52)"
                className="pochette-ruban"
              />
              <ellipse
                cx="124"
                cy="52"
                rx="26"
                ry="14"
                transform="rotate(20 124 52)"
                className="pochette-ruban"
              />
              <ellipse
                cx="76"
                cy="54"
                rx="12"
                ry="6"
                transform="rotate(-20 76 54)"
                className="pochette-ruban-ombre"
              />
              <ellipse
                cx="124"
                cy="54"
                rx="12"
                ry="6"
                transform="rotate(20 124 54)"
                className="pochette-ruban-ombre"
              />
              <circle cx="100" cy="60" r="10" className="pochette-ruban-ombre" />
            </g>
          </svg>
        </button>
      )}
      {opened && (
        <div aria-hidden className="pointer-events-none absolute inset-0">
          <span className="pochette-flash absolute inset-0 rounded-full" />
          {SPARKS.map((s) => (
            <span
              key={s.a}
              style={{ '--a': s.a, '--r': s.r, '--d': s.d }}
              className="pochette-spark absolute top-1/2 left-1/2 size-2 rounded-full"
            />
          ))}
          {CONFETTI.map((c) => (
            <span
              key={c.id}
              style={{ '--x': c.x, '--s': c.s, '--d': c.d, '--left': c.left }}
              className={`pochette-confetti absolute top-1/2 h-3 w-1.5 rounded-sm ${c.c}`}
            />
          ))}
        </div>
      )}
      {phase === 'prize' && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2">
          <div className="pochette-prize">
            <div className="pochette-prize-float flex items-center justify-center">
              <PrizeArt prize={prize} />
            </div>
          </div>
          <div className="pochette-label flex flex-col items-center text-center">
            <span className="text-xs font-semibold tracking-widest text-muted-foreground uppercase">
              {tier.name}
            </span>
            {prize.objet !== 'gold' && prize.objet !== 'fragments' && (
              <span className="text-xl font-bold">{prize.nom}</span>
            )}
          </div>
        </div>
      )}
      {phase === 'wait' && (
        <p className="absolute inset-x-0 -bottom-2 text-center text-sm text-muted-foreground">
          Clique sur la pochette pour l'ouvrir !
        </p>
      )}
    </div>
  );
}

function PrizeArt({ prize }: { prize: PouchPrize }) {
  switch (prize.objet) {
    case 'gold':
      return (
        <span className="text-3xl font-bold">
          <Gold n={prize.n} sign />
        </span>
      );
    case 'fragments':
      return (
        <span className="text-3xl font-bold">
          <Fragments n={prize.n} sign />
        </span>
      );
    case 'foreuse':
      return (
        <img src="cadres/foreuse.webp" alt="" draggable={false} className="w-28 select-none" />
      );
    case 'perce_abime':
      return <img src={GIGA_DRILL} alt="" draggable={false} className="w-32 select-none" />;
    case 'coffre_bleu':
    case 'coffre_violet':
      return (
        <img
          src={MINI_DOOR[prize.objet === 'coffre_bleu' ? 'bleu' : 'violet'].src}
          alt=""
          draggable={false}
          className="w-24 select-none"
        />
      );
    default: {
      const Box = ICONS.boosterBox;
      return <Box className="size-20" />;
    }
  }
}
