// Encyclopédie · Terrains: a short demonstration combat on one terrain, computed in the browser by the
// engine (@forestcard/journal) and played in the stream's overlay (combat-3d.html?site), so the page
// shows the terrain exactly as the stream does. Two plain fighters without effects, the first of the
// terrain's collection (it gets the bonus), the other of none; the terrain is the only one drawn, and
// acts on every turn (the storm on one in two) so that its effect is seen. Nothing is saved.

import { TERRAIN_DEFAULTS } from '@forestcard/engine';
import { simuler } from '@forestcard/journal';

const fighter = (id: number, nom: string, collection: number) => ({
  id,
  nom,
  type: 'combattant',
  atq: 5,
  pv: 260,
  passif: null,
  ultime: null,
  image: null,
  rar: null,
  collection_id: collection,
});

export function terrainDemo(key: string, camp: string, seed: number): unknown {
  const defaults = (TERRAIN_DEFAULTS as Record<string, Record<string, number>>)[key] ?? {};
  const regles = {
    gain: 0,
    perte: 0,
    nul: 0,
    maxTours: 6,
    terrain: {
      tirage: [{ terrain: key, poids: 1 }],
      ...('chance' in defaults
        ? {
            [key]: {
              chance: key === 'orage' ? 50 : 100,
              // the forge: its favoured fighter is forged on every turn too
              ...(key === 'fournaise' ? { bonus: 100 } : {}),
            },
          }
        : {}),
    },
  };
  const result = simuler(
    { pseudo: camp, deck: [fighter(-1, 'Combattant', defaults['collection'] ?? 0)] as never[] },
    { pseudo: 'Adversaire', deck: [fighter(-2, 'Adversaire', -1)] as never[] },
    { seed, regles: regles as never },
  );
  // no seed: the overlay would mark it as a combat shown on the stream (combat_affiche)
  return { ...result, seed: null };
}
