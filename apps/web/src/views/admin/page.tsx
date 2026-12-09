// The admin's sub-views, one per page (the legacy page's vAdmin tabs). A sub-view not ported yet
// says so.

import type { ReactNode } from 'react';
import type { AdminView } from '@/views';
import { AnnouncementsAdmin } from './announcements';
import { ArsenalAdmin } from './arsenal';
import { NaturesAdmin } from './natures';
import { BacksAdmin } from './backs';
import { VsBannersAdmin } from './vs-banners';
import { AchievementsAdmin } from './achievements';
import { CombatTestAdmin } from './combat-test';
import { LoreAdmin } from './lore';
import { BoostersAdmin } from './boosters';
import { CardsAdmin } from './cards';
import { CollectionsAdmin } from './collections';
import { EffectsAdmin } from './effects';
import { GiftsAdmin } from './gifts';
import { PlayersAdmin } from './players';
import { ProposalsAdmin } from './proposals';
import { RaritiesAdmin } from './rarities';
import { SettingsAdmin } from './settings';
import { RewardsAdmin, TournamentsAdmin } from './tournaments';
import { VotesAdmin } from './votes';

const SUB_VIEWS: Partial<Record<AdminView, () => ReactNode>> = {
  cartes: CardsAdmin,
  collections: CollectionsAdmin,
  boosters: BoostersAdmin,
  effets: EffectsAdmin,
  raretes: RaritiesAdmin,
  cadeaux: GiftsAdmin,
  dos: BacksAdmin,
  bandeaux: VsBannersAdmin,
  succes: AchievementsAdmin,
  arsenal: ArsenalAdmin,
  natures: NaturesAdmin,
  test: CombatTestAdmin,
  reglages: SettingsAdmin,
  joueurs: PlayersAdmin,
  tournois: TournamentsAdmin,
  recompenses: RewardsAdmin,
  annonces: AnnouncementsAdmin,
  lore: LoreAdmin,
  votes: VotesAdmin,
  propos: ProposalsAdmin,
};

export function AdminSubView({ sub }: { sub: AdminView }) {
  const View = SUB_VIEWS[sub];
  return View ? (
    <View />
  ) : (
    <p className="text-muted-foreground">Cette page de l'admin n'est pas encore portée.</p>
  );
}
