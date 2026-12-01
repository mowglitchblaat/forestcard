// The advent calendar's gift of the day, received when the player comes to the site (once a day).

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { Gold } from '@/components/money';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { adventKeys, receiveAdventGift } from '@/data/gifts';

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
  return (
    <Dialog open onOpenChange={(o) => !o && setOpen(false)}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>🎄 Calendrier de l'Avent · Jour {g.jour}</DialogTitle>
          <DialogDescription>Ton cadeau du jour pour être passé sur le site !</DialogDescription>
        </DialogHeader>
        <div className="flex flex-col items-center gap-2 py-2 text-2xl font-bold">
          {g.gold > 0 && <Gold n={g.gold} sign />}
          {g.booster && <span className="text-lg">{`${n > 1 ? `${n}× ` : ''}${g.booster}`}</span>}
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
