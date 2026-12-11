// Card data as stored in the `cartes` table and passed by the edge function. Keys stay in French:
// they are the data contract with the database (docs/glossaire.md).
//
// Numeric fields are typed `Num`: the admin editor writes a number or null, and the legacy engine
// also tolerates an empty string (`x == null || x === ''` checks). The engine never validates or
// normalizes these values: it applies the same JavaScript coercions as the legacy engine, so its
// behaviour stays identical even on unexpected input.

export type Num = number | '' | null | undefined;

export type CardType = 'combattant' | 'magie' | 'piege';

// A single effect, passive, ultimate or trap payload ("brique"). The legacy engine treats them all
// as one loose shape keyed by `type`; the fields below are every field it reads.
export type EffectData = {
  type?: string;
  briques?: (EffectData | null)[];
  terrain?: string; // the terrain an effect or a passive invokes (mechanics/terrain.ts)
  nature?: string; // the nature an executioner or a resistance aims at (mechanics/nature.ts)

  // Targeting: `cible` for stat and swap effects, `ciblem` for statuses ("soi" | "adversaire").
  cible?: string;
  ciblem?: string;

  // Generic amounts. `u` is the unit of `val`: 'pct' (percent of a stat) or 'pts' (points).
  val?: Num;
  u?: string;
  tours?: Num;
  chance?: Num;
  essais?: Num;
  fois?: Num;
  every?: Num;
  max?: Num;
  // Summons (mechanics/summon.ts): the creature's kind, its identity, the cap of its kind on a side,
  // and what a sacrifice gives.
  sorte?: string;
  nom?: string;
  nbmax?: Num;
  nb?: Num; // a summon passive: creatures called when it comes into play (1 by default)
  emplacement?: string; // equipment (mechanics/equipment.ts): arme or protection
  objet?: Num; // equipment: the Arsenal item it gives (its id; mechanics/equipment.ts)
  proprietes?: EffectData | null; // equipment: the passives its item gives its wearer
  fromItem?: string; // engine: a passive an item gives (its slot: arme, protection)
  forme?: Num; // transformation: the form it gives (1 its first form; empty: the first it can take)
  img?: string | null; // equipment: its Arsenal item's image, copied by the admin
  durabilite?: Num; // a weapon's attacks before it breaks (empty: it never wears out)
  catq?: Num; // a summoned creature's ATQ (mechanics/summon.ts)
  cpv?: Num; // a summoned creature's PV (empty: none, it dies at the first blow)
  chaque?: Num; // a summon passive: a new creature every X of its owner's turns
  relance?: Num; // a summon passive: a gone creature comes back after X turns
  sacrif?: string;

  // Revive, rage and fatigue.
  pctrev?: Num;
  ragev?: Num;
  fatniv?: Num; // rage: level of the fatigue it leaves (from its bonus when empty)
  ragetours?: Num;
  fatval?: Num;
  fattours?: Num;

  // Statuses. Since the rework, a leveled status (poison, bleed, burn, fatigue, fracture, knell) reads
  // only its level (`niveau`, 1 to 3: model/levels.ts), its duration and its chance; the old value
  // fields below give the level of cards saved before.
  niveau?: Num;
  variante?: string; // rooting: 'epineux', 'empoisonne' or 'inhibiteur' (mechanics/rooting.ts)
  ptours?: Num; // rooting empoisonne: turns of the poison it lays (2 when empty)
  lames?: Num; // shear: blades laid at once (1 when empty), each `val` damage, striking after `tours`
  pctpv?: Num;
  pctexplo?: Num; // self-destruct: % of its own max HP dealt when it explodes (mechanics/self-destruct.ts)
  calcine?: Num; // burn: % of each tick's damage taken off max HP (100 when empty)
  reducsoin?: Num;
  degtour?: Num;
  annul?: Num;
  stunch?: Num; // old frost (a chance of stun), no longer read
  eclat?: Num; // frost: shatter damage at glaciation (level 3)
  glasv?: Num; // knell: speed of its shadow (% of max HP per turn)
  fchance?: Num;
  degfrac?: Num;

  // Breath: the status laid (`aleatoire`: drawn for each breath), its value, and the chance to
  // breathe again (`rechance` %, `remax` more breaths at most).
  statut?: string;
  sval?: Num;
  // bloque_attaque: strikes blocked, riposte (renvoi: % of the blocked damage; statut: rstatut)
  nbbloque?: Num;
  riposte?: string;
  pctriposte?: Num;
  rstatut?: string;
  rechance?: Num;
  remax?: Num;

  // Detonation and missiles: share of the remaining status damage consumed (`conso` %), bonus %,
  // blast on the detonator (`recul` %); missiles: their status (`mstatut`), their number is `frappes`.
  conso?: Num;
  bonus?: Num;
  recul?: Num;
  mstatut?: string;

  // Programming passive: how many first programmings are passive, and the programmable passives
  // and ultimates. `lib`: an effect's label, given by the admin.
  nbpassif?: Num;
  // and the most uses and turns of delay a programmed ultimate can draw (3 and 2 when empty)
  pumax?: Num;
  pdmax?: Num;
  passifs?: EffectData | null;
  ultimes?: EffectData | null;
  lib?: unknown;

  // Random effect.
  nbalea?: Num;

  // Execution and swallowing.
  seuilexec?: Num;
  nbmarques?: Num;
  statmarque?: string; // marking status: 'saignement', 'brulure', 'poison', 'tous' or 'aucun'
  chancemarque?: Num;
  ratio?: Num;
  pctmache?: Num;
  machebase?: string;
  repos?: Num;

  // Transcendence.
  patq?: Num;
  ppv?: Num;
  vv1?: Num;
  vv2?: Num;
  vv3?: Num;

  // Avoid death (magic): condition and threshold.
  cond?: string;
  seuil?: Num;

  // Passives.
  frappes?: Num;
  pctmax?: Num; // fauche, laser: max bonus, % of the strike (mechanics/scaling-strikes.ts)
  pctatq?: Num; // vol_pct_atq: % of the damage healed; replique: counter-strike, % of its ATQ
  coups?: Num;

  // Card theft, destruction, equipment: which card ("magie" | "piege"), delay and duration.
  carte?: string;
  tourdecl?: Num;
  duree?: Num;

  // Ultimate triggers.
  apres_tours?: Num;
  delai_tours?: Num;
  utilisations?: Num;
  sur_carte?: unknown;
  udecl?: string; // an ULTIMATE_TRIGGER_TYPES key: on an event, or under X % of HP
  udx?: Num; // its X: count, damage or percent
  // Ultimate modes (mechanics/ultimate-modes.ts): a second trigger, both ('et') or either one
  // ('ou', by default); a gauge of `jauge` points filled by `jsource` ('degats_recus' by default,
  // 'degats_infliges', 'coups', 'statuts'); a second effect every other use (`phase2`); up to
  // `desespoir` % stronger as its card loses HP. udecl 'contre': answers the opponent's ultimate.
  udecl2?: string;
  udx2?: Num;
  ulogique?: string;
  jauge?: Num;
  jsource?: string;
  phase2?: EffectData | null;
  desespoir?: Num;

  // Headshot (`pctcrit`: % of the ATQ added to the strike, 50 when empty) and targeting
  // (`consomme`: 'non' keeps the mark after its first headshot).
  pctcrit?: Num;
  consomme?: string;
  // Parasitic link: % of the carrier's heals that goes to the opponent (50 when empty).
  pctlien?: Num;
  nbliens?: Num; // links laid at once (1 when empty)
  // Threads: how many are laid at once (1 when empty), and the control chance at the threshold
  // (20 when empty; + filsPas per thread beyond it).
  nbfils?: Num;
  pctctrl?: Num;
  // Gag (mechanics/gag.ts): each gag's chance and strength (empty: 30, 30, 30, 15, 25, 75).
  marteau?: Num;
  marteaupct?: Num;
  tnt?: Num;
  tntdeg?: Num;
  banane?: Num;
  bananepct?: Num;
  // Skin (mechanics/skin.ts): the status it lays on whoever touches it, and that status's turns.
  pstatut?: string;
  stours?: Num;
  // A magic's timing (on its effect): acts from the start of its X-th turn, for X turns.
  magdebut?: Num;
  magduree?: Num;
  // Magic modes (mechanics/magic-modes.ts), on its effect: waits for a condition (`mdecl`); acts
  // again every X of its turns (`mpulse`); grows by X % a turn (`mcroit`); starts X % stronger and
  // fades by as much a turn (`mconsume`); turns into `mphase2` after `mphase2tours` turns; costs X %
  // of its card's HP for an effect `msacbonus` % stronger (`msacpv`); acts only under X % of HP
  // (`maura`); follows the next fighter in a relay (`mrelais`); acts against the opponent
  // (`mparasite`) or on both cards (`mpartage`); X % chance a turn to change into a random effect
  // (`minstable`); acts only on a terrain, `mterrainbonus` % stronger (`mterrain`); cannot be stolen,
  // cancelled nor destroyed, `mverroumalus` % weaker (`mverrou`).
  mdecl?: TrapCondition | null;
  mpulse?: Num;
  mcroit?: Num;
  mconsume?: Num;
  mphase2?: EffectData | null;
  mphase2tours?: Num;
  msacpv?: Num;
  msacbonus?: Num;
  maura?: Num;
  mrelais?: unknown;
  mparasite?: unknown;
  mpartage?: unknown;
  minstable?: Num;
  mterrain?: string;
  mterrainbonus?: Num;
  mverrou?: unknown;
  mverroumalus?: Num;
  // Insect mutation: level I (ATQ and HP, unit `u`), level II (damage reduction %, bleed on the
  // attack), level III (dodge %, a parasitic link of `lientours` turns; and an instant molt).
  matq?: Num;
  mpv?: Num;
  mreduc?: Num;
  msaignch?: Num;
  msaignpct?: Num;
  msaignniv?: Num; // its bleed's level (from msaignpct when empty)
  msaigntours?: Num;
  mesq?: Num;
  lientours?: Num;
  // Molt: ATQ and HP lost (units `uatq`, `upv`: 'pct' or 'pts').
  mueatq?: Num;
  uatq?: string;
  muepv?: Num;
  upv?: string;
  // Reaction passive: when (`quand`: 'degats' or 'statut'), which stat grows (`stat`), by `val`
  // (unit `u`), up to `plafond` in all.
  quand?: string;
  stat?: string;
  plafond?: Num;

  // Trap payload: when it fires, what it does, how many times.
  condition?: TrapCondition;
  effet?: EffectData | null;
  declenchements?: Num;
  // Trap modes (mechanics/trap-modes.ts): a second condition, both ('et') or either one ('ou', by
  // default); fires at the X-th time (`compte`); X of its owner's turns later (`retard`); re-arms X
  // turns after its last trigger (`rearme`); sets off its card's 'ultime' or 'magie' (`enchaine`);
  // its condition hidden on the card (`cache`).
  condition2?: TrapCondition | null;
  logique?: string;
  compte?: Num;
  retard?: Num;
  rearme?: Num;
  enchaine?: string;
  cache?: unknown;
};

export type TrapCondition = {
  type?: string;
  coups?: Num;
  seuilpv?: Num;
  seuildeg?: Num; // proprio_coup_fort: damage of a single hit
  ntour?: Num; // tour_n: turn of the combat
  nb?: Num; // proprio_statuts, adv_statuts, proprio_fils: how many (1 when empty)
};

export type Card = {
  id?: unknown;
  type: string; // a CardType; other values are kept as stored
  nom: string;
  atq?: Num;
  pv?: Num;
  passif?: EffectData | null;
  ultime?: EffectData | null;
  effet?: EffectData | null;
  image?: string | null;
  imageCombat?: string | null;
  rar?: unknown;
  collection_id?: Num; // its collection (a terrain favours its own: mechanics/terrain.ts)
  formes?: unknown[]; // a fighter's transformations (mechanics/transformation.ts, Form)
  natures?: unknown[] | null; // a fighter's natures, their keys (mechanics/nature.ts)
  // Set on the engine's "no magic" / "no trap" placeholders only.
  vide?: number;
};

export type Player = {
  pseudo: string;
  deck: Card[];
  dos?: string | null;
};
