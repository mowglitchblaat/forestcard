// Combat rules. Keys stay in French: the edge function passes them and the result echoes them
// (`regles`), so they are part of the contract.

import type { Card, EffectData, Num } from './card.ts';
import type { StatusLevels } from './levels.ts';

export type Rules = {
  maxTours: number; // rounds per period (docs/glossaire.md: a round is each card playing once)
  gain: number; // reward for a win
  perte: number; // reward for a loss
  nul: number; // reward for a draw
  plafondEsquive: number; // dodge chance cap, in percent
  essoufflement: number; // winded: dodge points lost per notch of the breath gauge (mechanics/winded.ts); 0: none
  maxProlong: number; // overtimes after the first period
  equipe?: number; // relay combat (relay.ts): fighters per player (3)
  niveaux?: Partial<StatusLevels>; // what each status level does (model/levels.ts); defaults when absent
  // Storm, a combat event (mechanics/storm.ts): at the start of each turn, `chance` % that a bolt
  // strikes a fighter for `degats` damage and a lightning mark. Absent: no storm.
  orage?: { chance: number; degats: number };
  // Terrains (mechanics/terrain.ts): drawn at the start of the combat among `tirage` (weights; a
  // null terrain: none), and each terrain's settings (defaults when absent). No weight: no draw, the
  // combat is unchanged; a card can still invoke a terrain.
  terrain?: {
    tirage?: { terrain: string | null; poids: number }[];
    [terrain: string]: unknown; // each terrain's settings (mechanics/terrain.ts, TERRAIN_DEFAULTS)
  };
  // The game's existing magics and traps (with their image): the creation forge forges one of them
  // (mechanics/forge.ts). Absent or empty: it forges a new card with an effect drawn at random.
  forgeCartes?: Card[];
  // The Arsenal (106-arsenal.sql): the game's equipment, each with its values and its image. An
  // equipment effect naming one (`objet`) takes its values from here (mechanics/equipment.ts); the
  // creation forge draws among the active ones. Absent: the effect's own values.
  arsenal?: ArsenalItem[];
  // The natures' catalogue (mechanics/nature.ts): each nature created in the admin, with its rules.
  // A nature it does not name takes its default rules (NATURE_DEFAULTS).
  natures?: NatureDef[];
};

// A nature of the catalogue (mechanics/nature.ts, its rules).
export type NatureDef = {
  cle: string;
  nom?: string | null;
  proie?: string | null; // the nature it hunts (the cycle of rivalries)
  insensible?: string[] | null;
  sensible?: Record<string, Num> | null; // % more damage by kind (negative: a resistance)
  soins?: Num; // % more heals received
  esquive?: Num; // dodge points
  pisteur?: Num; // dodge points of its target it ignores
  bonus?: Record<string, Num> | null; // % more damage it deals, by kind (souffle…)
  tours?: Record<string, Num> | null; // turns more for a status laid on it (malediction…)
  niveaux?: Record<string, Num> | null; // levels more for a status laid on it (gel…)
  purification?: Num; // % of its max HP each purification costs it
  controle?: Num; // points of control chance more for the threads laid on it
  passifs?: EffectData[] | null; // passives it gives its fighter (the Insecte's venom)
  ultime?: Num; // rounds more before its ultimates fire, and between two uses (the Golem's slowness)
  rage?: { seuil?: Num; ragev?: Num; u?: string; ragetours?: Num } | null; // its natural rage
};

export type ArsenalItem = {
  id: number | string;
  nom: string;
  image?: string | null;
  emplacement: string;
  val?: number | null;
  durabilite?: number | null;
  actif?: boolean | null;
  forgeurs?: (number | string)[] | null; // the cards that can forge it (107-…sql); empty: none
  poids?: number | string | null; // its rarity's weight (text from the database): how often the creation forge draws it
  couleur?: string | null; // its rarity's colour
  rarete?: string | null; // its rarity's name: its aura on the overlays
  proprietes?: unknown; // the passives it gives its wearer (110-arsenal-proprietes.sql)
};

export const DEFAULT_RULES: Rules = {
  maxTours: 10,
  gain: 50,
  perte: 10,
  nul: 20,
  plafondEsquive: 75,
  essoufflement: 10,
  maxProlong: 3,
};
