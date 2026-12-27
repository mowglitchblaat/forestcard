// Projection of domain events into the legacy combat journal: one line per event, with the exact
// French text (`txt`), the fields the OBS overlay animates from (`t`, `k`, `c`, `n`, `from`…), the
// round (`tour`) and the HP / max HP / ATQ snapshots of both cards. This file is the only place the
// journal wording lives. The iso run compares its output with the legacy engine's journal.
//
// The view is read only during the call (docs/adr/0001-un-moteur-des-evenements-une-projection.md, rule 3).

import type {
  Card,
  CombatView,
  DomainEvent,
  LivingWeaponImmunity,
  NatureImmunity,
  MistedStatus,
  ProgrammedDraw,
  ProgrammingModuleKey,
  ProgrammedTrigger,
  RandomEffectKey,
  ForgeField,
  RandomPassiveKey,
  SkinStatus,
  StatusKind,
} from '@forestcard/engine';
import { PREY_BONUS as PREY } from '@forestcard/engine';

// A fighter's natures for the players of a line: their keys, absent when it has none.
const natureField = (v: unknown): { natures?: string[] } => {
  const keys = Array.isArray(v) ? v.filter((k): k is string => typeof k === 'string' && !!k) : [];
  return keys.length ? { natures: keys.slice(0, 3) } : {};
};
// The terrains (packages/engine/src/mechanics/terrain.ts): their name, and their rule in one line.
const TERRAIN_NAMES = {
  orage: "l'Orage",
  essaim: "l'Essaim",
  foret: 'la Forêt Enchantée',
  cathedrale: 'la Cathédrale de programmation',
  lune: 'la Lune de sang',
  sakura: 'le Jardin de sakura',
  grimoire: 'le Grimoire ouvert',
  theatre: 'le Grand Théâtre',
  fournaise: 'la Fournaise de Ferrum',
} as const;
const TERRAIN_RULES = {
  orage:
    'Des éclairs peuvent frapper les combattants ; les cartes de foudre y sont insensibles et frappent plus fort.',
  essaim:
    "L'essaim pique les combattants (saignement) ; les Xénoptera sont épargnés et frappent plus fort.",
  foret: 'La sève soigne les combattants à chaque tour ; les cartes Basique se soignent davantage.',
  cathedrale:
    'Les combattants peuvent lancer une programmation à chaque tour ; les cartes Mécanique et Technologie davantage.',
  lune: 'La lune maudit les combattants ; les Horreurs & Chasseurs sont épargnés et frappent plus fort.',
  sakura: 'Les combattants esquivent plus souvent ; les cartes Nihon Densetsu encore plus.',
  grimoire:
    "Une page du grimoire peut donner un effet au hasard ; les cartes de la Bibliothèque de l'Auteur plus souvent.",
  theatre:
    'Des fils tombent des cintres sur les combattants ; les cartes de Marionnettia y échappent et contrôlent plus facilement.',
  fournaise:
    'Des braises tombent sur les combattants (brûlure) ; les cartes de Ferrum y échappent et la forge les améliore.',
} as const;
const TERRAIN_ACTS = {
  essaim: (n: string) => `🐝 L'essaim pique ${n} !`,
  foret: (n: string) => `🌿 La sève de la forêt soigne ${n}`,
  cathedrale: (n: string) => `⛪ La cathédrale programme ${n}`,
  lune: (n: string) => `🌕 La lune de sang maudit ${n} !`,
  grimoire: (n: string) => `📖 Une page du grimoire s'envole vers ${n}`,
  theatre: (n: string) => `🎭 Un fil tombe des cintres sur ${n}`,
  fournaise: (n: string) => `🔥 Une braise de la fournaise tombe sur ${n} !`,
} as const;

export type JournalLine = {
  t: string;
  txt: string;
  tour: number;
  pv: number[];
  max: number[];
  atq: number[];
  [field: string]: unknown;
};

type Line = { t: string; txt: string; o?: Record<string, unknown> };

// Swallow marks (fork, then knife), written as escapes: the source stays emoji-free.
const FORK = '\u{1F374}';
const KNIFE = '\u{1F52A}';

const turns = (n: number) => `${n} tour${n > 1 ? 's' : ''}`;
// A status level, in roman numerals (model/levels.ts in the engine).
const lvl = (n: number) => ['I', 'II', 'III'][Math.min(3, Math.max(1, n)) - 1] as string;

// What a forge raised (mechanics/forge.ts).
const FORGE_FIELD_LABELS: Record<ForgeField, string> = {
  atq: 'ATQ',
  maxHp: 'PV max',
  declenchements: 'déclenchements',
  chance: 'chance (%)',
  tours: 'durée (tours)',
  niveau: 'niveau',
  val: 'puissance',
  pctatq: 'puissance (%)',
  pctcrit: 'puissance du headshot (%)',
  pctlien: 'part du lien (%)',
  pctriposte: 'riposte (%)',
  bonus: 'bonus (%)',
  ragev: 'bonus de rage',
  eclat: "dégâts d'éclat",
  matq: 'ATQ de mutation',
  mpv: 'PV de mutation',
  sval: 'valeur du statut',
};
// The condition a forged trap gets.
const FORGE_CONDITION_LABELS: Record<string, string> = {
  adv_attaque: "quand l'adversaire attaque",
  adv_ultime: "quand l'adversaire lance son ultime",
  proprio_pv_sous: 'quand ses PV baissent',
  adv_soigne: "quand l'adversaire se soigne",
  proprio_statut: 'quand il reçoit un statut',
};

const RANDOM_EFFECT_LABELS: Record<RandomEffectKey, string> = {
  atqUp: 'ATQ en hausse',
  atqDown: 'ATQ adverse en baisse',
  maxHpUp: 'PV max en hausse',
  maxHpDown: 'PV max adverse en baisse',
  heal: 'Soin',
  directDamage: 'Dégâts directs',
  lifeSteal: 'Vol de vie',
  attackCancelled: 'Attaque adverse annulée',
  doubleDamage: 'Dégâts doublés',
  reflect: 'Renvoi de dégâts',
  trapImmunity: 'Insensible aux pièges',
  delayedDamage: 'Dégâts différés',
  swapAtq: 'Échange des ATQ',
  swapHp: 'Échange des PV',
  swapAll: 'Échange ATQ et PV',
  swapAtqHp: 'ATQ et défense adverses échangés',
  poison: 'Poison',
  burn: 'Brûlure',
  stun: 'Étourdissement',
  curse: 'Malédiction',
  bleed: 'Saignement',
  breath: 'Souffle élémentaire',
  executionAttack: 'Exécution (attaque)',
  executionMarks: 'Exécution (marques)',
  transcendence: 'Transcendance',
  solidification: 'Solidification',
  frost: 'Gel',
  fracture: 'Fracture',
  fatigue: 'Fatigue adverse',
  rage: 'Rage',
  purification: 'Purification',
  regen: 'Régénération',
  dodgeUp: 'Esquive en hausse',
  stealUltimate: "Vol de l'ultime adverse",
  copyUltimate: "Copie de l'ultime adverse",
  resetUltimate: 'Ultime rechargé',
  cancelMagic: 'Magie adverse annulée',
  destroyMagic: 'Magie adverse détruite',
  destroyTrap: 'Piège adverse détruit',
  stealMagic: 'Magie adverse volée',
  stealTrap: 'Piège adverse volé',
  revive: 'Réanimation',
  attackBleed: 'Attaque de base : saignement',
  attackFrost: 'Attaque de base : gel',
  attackChain: 'Attaque de base : enchaînement',
};

// The statuses a status sharing moves or copies (statusesShared), as the journal names them.
const SHARED_NAMES: Record<string, string> = {
  poison: 'poison',
  brulure: 'brûlure',
  malediction: 'malédiction',
  saignement: 'saignement',
  gel: 'gel',
  fatigue: 'fatigue',
  fracture: 'fracture',
  enracinement: 'enracinement',
  contamination: 'contamination',
  renvoi: 'renvoi',
  reduction: 'réduction des dégâts',
  double: 'double dégâts',
  rage: 'rage',
  esquive: 'esquive',
  brume: 'brume',
  insensible: 'insensible aux pièges',
  gag: 'gag',
};

const ATTACK_EFFECT_VERBS: Record<string, string> = {
  fatigue: 'fatiguer',
  enchainement: 'enchaîner les frappes',
  brulure: 'brûler',
  poison: 'empoisonner',
  etourdir: 'étourdir',
  saignement: 'faire saigner',
  malediction: 'maudire',
  fracture: 'fracturer',
  gel: 'geler',
  headshot: 'faire un headshot',
  enracinement: 'enraciner',
  contamination: 'contaminer',
  cisaillement: "poser des lames d'air",
  critique: 'faire un coup critique',
  foudre: 'poser la marque de foudre',
  charme: 'charmer',
};

// The statuses a mist takes, with their article.
const MISTED_ART: Record<MistedStatus, string> = {
  curse: 'la malédiction',
  bleed: 'le saignement',
  poison: 'le poison',
  burn: 'la brûlure',
  frost: 'le gel',
  knell: 'le Glas',
  fracture: 'la fracture',
  stun: "l'étourdissement",
  fatigue: 'la fatigue',
  parasite: 'le lien parasitaire',
  rooting: "l'enracinement",
  contamination: 'la contamination',
  gag: 'le gag',
  charm: 'le charme',
};

// The statuses a living weapon is immune to, with their article.
const LIVING_WEAPON_ART: Record<LivingWeaponImmunity, string> = {
  bleed: 'le saignement',
  poison: 'le poison',
  frost: 'le gel',
  lightning: 'la marque de foudre',
};

const NATURE_ART: Record<NatureImmunity, string> = {
  bleed: 'le saignement ne prend pas',
  poison: 'le poison ne prend pas',
  burn: 'la brûlure ne prend pas',
  frost: 'le gel ne prend pas',
  lightning: 'la marque de foudre ne prend pas',
  charm: 'le charme ne prend pas',
  curse: 'la malédiction ne prend pas',
  fatigue: 'la fatigue ne prend pas',
  knell: 'le Glas ne sonne pas pour lui',
  execution: "la marque d'exécution ne prend pas",
  avoidDeath: '« évite la mort » ne peut rien pour lui',
  stun: "l'étourdissement ne prend pas",
  fracture: 'la fracture ne prend pas',
};

// What a nature changes (natureFelt), by the kind of damage (its database key).
const NATURE_KIND: Record<string, string> = {
  attaque: 'sur les coups',
  critique: 'sur les coups critiques',
  brulure: 'de brûlure',
  poison: 'de poison',
  saignement: 'de saignement',
  explosion: 'des explosions',
  souffle: 'du souffle',
  fracture: 'de sa fracture',
  contre: 'de la riposte',
  tranchant: 'de la fauche',
  foudre: 'de la foudre',
  piege: 'des pièges',
};
const natureKind = (k: string) => NATURE_KIND[k] || `(${k})`;
const signed = (n: number) => (n > 0 ? `+${n}` : `−${-n}`);

// Explosion mark, written as an escape: the source stays emoji-free.
const BOOM = '\u{1F4A5}';
const EXPLODED: Record<'brulure' | 'poison' | 'saignement', string> = {
  brulure: 'La brûlure',
  poison: 'Le poison',
  saignement: 'Le saignement',
};
// Names of the random passive pool (legacy: poolPassifs), for a programming without a list.
const RANDOM_PASSIVE_LABELS: Record<RandomPassiveKey, string> = {
  dodge: 'Esquive',
  lifeSteal: 'Vol de vie',
  burn: 'Brûlure',
  poison: 'Poison',
  bleed: 'Saignement',
  curse: 'Malédiction',
  stun: 'Étourdissement',
  multiStrike: 'Multi-frappe',
  chain: 'Enchaînement',
  damageReduction: 'Réduction de dégâts',
  reflect: 'Renvoi de dégâts',
  regen: 'Régénération',
  atqRise: 'ATQ qui monte',
  detonation: 'Détonation',
};

// Names of the programming's modules (mechanics/programming.ts, December 2026).
const MODULE_LABELS: Record<ProgrammingModuleKey, string> = {
  breath: 'Souffle de feu',
  missiles: 'Missiles',
  reflect: 'Renvoi de dégâts',
  multiStrike: 'Multi-attaque',
  stun: 'Étourdissement',
  repair: 'Réparation',
  skin: 'Peau à pics',
  atqBoost: "Boost d'ATQ",
  hpBoost: 'Boost de PV',
  selfDestruct: 'Autodestruction',
  shield: 'Bouclier',
  laser: 'Laser',
  aim: 'Visée',
  jammer: 'Brouilleur',
};

// A programmed ultimate's trigger, as the journal says it (x: its drawn value).
const programTrigger = (t: ProgrammedTrigger, x: number): string => {
  const s = x > 1 ? 's' : '';
  switch (t) {
    case 'apres_tours':
      return `se lance dans ${x} tour${s}`;
    case 'sur_carte':
      return "se lance quand une de ses cartes s'active";
    case 'pv_sous':
      return `se lance sous ${x} % de ses PV`;
    case 'adv_pv_sous':
      return `se lance quand l'adversaire passe sous ${x} % de PV`;
    case 'coups_recus':
      return `se lance toutes les ${x} attaques reçues`;
    case 'attaques':
      return `se lance toutes les ${x} attaques qu'il fait`;
    case 'coup_fort':
      return `se lance quand il subit un coup d'au moins ${x}`;
    case 'inflige_coup_fort':
      return `se lance quand il inflige un coup d'au moins ${x}`;
    case 'statut':
      return 'se lance quand il reçoit un statut';
    case 'adv_statut':
      return "se lance quand l'adversaire reçoit un statut";
  }
};

// A programmed effect's name: the name of what was drawn (programming without a list), else its
// admin label, else its type with spaces (legacy: lib).
const programLabel = (label: unknown, effectType: unknown, drawn: ProgrammedDraw | undefined) =>
  drawn
    ? drawn.pool === 'modules'
      ? MODULE_LABELS[drawn.key]
      : drawn.pool === 'passives'
        ? RANDOM_PASSIVE_LABELS[drawn.key]
        : RANDOM_EFFECT_LABELS[drawn.key]
    : String((label || String(effectType).replace(/_/g, ' ')) as string);

const BREATH_NAMES: Record<string, string> = {
  brulure: 'de feu',
  gel: 'de glace',
  malediction: 'maudit',
  poison: 'empoisonné',
  saignement: 'de sang',
  fatigue: "d'épuisement",
  foudre: 'de foudre',
};

// Status end: [legacy key, sentence].
const STATUS_ENDED: Record<StatusKind, [string, (name: string) => string]> = {
  curse: ['malediction', (n) => `La malédiction de ${n} se termine`],
  bleed: ['saignement', (n) => `Le saignement de ${n} s'arrête`],
  poison: ['poison', (n) => `poison de ${n} se termine`],
  burn: ['brulure', (n) => `brûlure de ${n} se termine`],
  frost: ['gel', (n) => `${n} n'est plus gelé`],
  knell: ['glas', (n) => `Le Glas de ${n} s'est tu`],
  fracture: ['fracture', (n) => `La fracture de ${n} guérit`],
  stun: ['etourdi', (n) => `${n} n'est plus étourdi`],
  rage: ['rage', (n) => `La rage de ${n} retombe`],
  fatigue: ['fatigue', (n) => `La fatigue de ${n} se dissipe`],
  solid: ['solide', (n) => `${n} n'est plus solidifié`],
  contamination: ['contamination', (n) => `La contamination de ${n} se dissipe`],
  weakness: ['faiblesse', (n) => `${n} n'est plus affaibli`],
  gag: ['gag', (n) => `Le gag de ${n} est fini`],
  charm: ['charme', (n) => `${n} n'est plus charmé`],
};

// Rooting variants (mechanics/rooting.ts in the engine).
const ROOT_NAMES: Record<'epineux' | 'empoisonne' | 'inhibiteur', string> = {
  epineux: 'épineux',
  empoisonne: 'empoisonné',
  inhibiteur: 'inhibiteur',
};

const DISPELLED_LABELS: Record<string, string> = {
  annule: "annulation d'attaque",
  brulure: 'brûlure',
  malediction: 'malédiction',
  glas: 'Glas',
  enracinement: 'enracinement',
  foudre: 'marque de foudre',
  charme: 'charme',
};

// Skins (mechanics/skin.ts in the engine): what each is made of.
const SKIN_NAMES: Record<SkinStatus, string> = {
  brulure: 'peau de lave',
  saignement: "écorce d'épines",
  gel: 'peau de givre',
  poison: 'peau toxique',
  malediction: 'peau maudite',
  fracture: 'peau de pierre',
  foudre: 'peau électrique',
};
// With its article: "la peau de lave", "l'écorce d'épines".
const theSkin = (k: SkinStatus) => (k === 'saignement' ? 'l’' : 'la ') + SKIN_NAMES[k];
const TheSkin = (k: SkinStatus) => theSkin(k).charAt(0).toUpperCase() + theSkin(k).slice(1);

// A number written the French way (decimal comma).
const fr = (n: number): string => String(n).replace('.', ',');

const leftCard = (c: Card | null | undefined) =>
  c && !c.vide ? { nom: c.nom, img: c.image || null } : null;

// Summons (mechanics/summon.ts): the default name of each kind, and what its power means.
const SUMMON_NAMES = {
  offensive: 'une créature offensive',
  protector: 'une créature protectrice',
  support: 'une créature de soutien',
  larva: 'une larve',
  taunt: 'une créature provocatrice',
} as const;
const SUMMON_POWER = {
  offensive: (n: number) => `${n} dégâts par tour`,
  protector: (n: number) => `absorbe ${n} dégâts`,
  support: (n: number) => `soigne ${n} PV par tour`,
  larva: (n: number) => `${n} dégâts par tour`,
  taunt: () => 'attire les coups',
} as const;
const CREATURE_STATUS_NAMES = {
  brulure: 'une brûlure',
  poison: 'un poison',
  saignement: 'un saignement',
  gel: 'le gel',
  malediction: 'une malédiction',
  fatigue: 'la fatigue',
  fracture: 'une fracture',
  glas: 'le Glas',
  charme: 'un charme',
  etourdir: 'un étourdissement',
} as const;
const SUMMON_ENDS = {
  expired: 'disparaît',
  spent: "s'effondre, sa protection est épuisée",
  burned: 'part en fumée',
  breath: 'est balayée par le souffle',
  cut: 'est tranchée',
  sacrificed: 'est sacrifiée',
  killed: 'meurt',
} as const;

export function project(event: DomainEvent, view: CombatView): JournalLine | null {
  const sides = view.sides;
  const at = (i: number) => sides[i] as (typeof sides)[number];
  const name = (i: number) => at(i).fighter.nom;
  const pseudo = (i: number) => at(i).pseudo;
  const players = () =>
    sides.map((s) => ({
      pseudo: s.pseudo,
      dos: s.dos,
      carte: s.fighter.nom,
      image: s.fighter.image || null,
      imageCombat: s.fighter.imageCombat || null,
      rar: s.fighter.rar || null,
      magie: s.magic.nom,
      piege: s.trap.nom,
      magieImg: s.magic.image || null,
      piegeImg: s.trap.image || null,
      ids: [s.fighter.id, s.magic.id, s.trap.id],
      // its fighter's natures (mechanics/nature.ts), only when it has some: the overlay's badges
      ...natureField(s.fighter.natures),
    }));

  const line = toLine(event, { name, pseudo, at, players });
  if (!line) return null;
  return {
    t: line.t,
    txt: line.txt,
    ...line.o,
    tour: view.round,
    pv: sides.map((s) => s.hp),
    max: sides.map((s) => s.maxHp),
    atq: sides.map((s) => s.atq),
    // Only while a card has a rage or double damage running: [rage bonus, double damages running]
    // per card, for the live ATQ of the overlay (atq × 2 per double damage, + rage).
    ...(sides.some((s) => s.rage || s.doublings)
      ? { boost: sides.map((s) => [s.rage, s.doublings]) }
      : {}),
    // Only while a card carries a status: per card, [key, number] for each status (the level for
    // the statuses with levels), for the badges of the overlay.
    ...(sides.some((s) => s.statuses.length)
      ? { etats: sides.map((s) => s.statuses.map((b) => [b.key, b.n])) }
      : {}),
  };
}

type Lookups = {
  name: (i: number) => string;
  pseudo: (i: number) => string;
  at: (i: number) => CombatView['sides'][number];
  players: () => unknown[];
};

function toLine(e: DomainEvent, { name, pseudo, at, players }: Lookups): Line | null {
  switch (e.type) {
    // ── Combat flow ──
    case 'combatStarted':
      return {
        t: 'debut',
        txt: 'Le combat commence !',
        o: {
          joueurs: players(),
          premier: e.first,
          ...(e.team ? { equipe: e.team } : {}),
          ...(e.storm ? { orage: 1 } : {}),
        },
      };
    case 'fighterEntered':
      return {
        t: 'relais',
        txt: `${pseudo(e.side)} envoie son combattant ${e.index}/${e.of} : ${name(e.side)} !`,
        o: { c: e.side, n: e.index, of: e.of, joueurs: players() },
      };
    case 'fighterExhausted':
      return {
        t: 'statut',
        txt: `${name(e.side)} s'effondre, à bout de forces !`,
        o: { c: e.side, k: 'epuise' },
      };
    case 'turnStarted':
      return { t: 'tour', txt: `Tour ${e.turn}`, o: { c: e.side } };
    case 'overtimeStarted':
      return {
        t: 'prolongation',
        txt: `Prolongation${e.period > 1 ? ' ' + e.period : ''} ! Chacun tire 3 nouvelles cartes`,
        o: { joueurs: players(), premier: e.first, manche: e.period },
      };
    case 'combatEnded':
      return {
        t: 'fin',
        txt: e.winner === null ? 'Match nul !' : `${pseudo(e.winner)} remporte le combat !`,
        o: { gagnant: e.winner, recompenses: e.rewards },
      };

    // ── Cards ──
    case 'magicRevealed': {
      const magic = at(e.side).magic;
      return {
        t: 'magie',
        txt: `Magie de ${pseudo(e.side)} : ${magic.nom}`,
        o: { c: e.side, carte: magic.nom, img: magic.image || null },
      };
    }
    case 'magicCancelled':
      return {
        t: 'statut',
        txt: `La magie de ${pseudo(e.side)} est annulée${e.turns ? ` (${turns(e.turns)})` : ''}`,
        o: { c: e.side, k: 'magie_annulee' },
      };
    case 'magicBack':
      return {
        t: 'statut',
        txt: `La magie de ${pseudo(e.side)} revient : ${at(e.side).magic.nom}`,
        o: { c: e.side, k: 'magie_retour' },
      };
    case 'magicDelayed':
      return {
        t: 'statut',
        txt: `La magie de ${pseudo(e.side)} attend : elle agira au début de son tour ${e.turn}`,
        o: { c: e.side, k: 'magie_attente', n: e.turn },
      };
    case 'magicActivated': {
      const magic = at(e.side).magic;
      return {
        t: 'magie',
        txt: `La magie de ${pseudo(e.side)} agit : ${magic.nom}`,
        o: { c: e.side, carte: magic.nom, img: magic.image || null },
      };
    }
    case 'stolenMagicDelayed':
      return {
        t: 'statut',
        txt: `La magie volée par ${pseudo(e.side)} attend : ${e.card.nom} agira au début de son tour ${e.turn}`,
        o: { c: e.side, k: 'vol_attente', carte: e.card.nom, n: e.turn },
      };
    case 'stolenMagicActivated':
      return {
        t: 'magie',
        txt: `La magie volée par ${pseudo(e.side)} agit : ${e.card.nom}`,
        o: { c: e.side, k: 'vol_agit', carte: e.card.nom, img: e.card.image || null },
      };
    case 'magicExpired':
      return {
        t: 'statut',
        txt: `La magie de ${pseudo(e.side)} s'épuise : ses effets prennent fin`,
        o: { c: e.side, k: 'magie_annulee' },
      };
    // ── Trap modes ──
    case 'trapCounted':
      return {
        t: 'statut',
        txt: `Le piège de ${pseudo(e.side)} se charge (${e.count}/${e.of})`,
        o: { c: e.side, k: 'piege_compte', n: e.count, max: e.of },
      };
    case 'trapPrimed':
      return {
        t: 'statut',
        txt: `Le piège de ${pseudo(e.side)} s'enclenche… il se déclenchera dans ${turns(e.turns)}`,
        o: { c: e.side, k: 'piege_amorce', n: e.turns },
      };
    case 'trapChained':
      return {
        t: 'statut',
        txt:
          e.to === 'ultime'
            ? `Le piège de ${pseudo(e.side)} réveille l'ultime de ${name(e.side)} !`
            : `Le piège de ${pseudo(e.side)} relance sa magie !`,
        o: { c: e.side, k: 'piege_chaine', to: e.to },
      };
    // ── Ultimate modes ──
    case 'gaugeFilled':
      return {
        t: 'statut',
        txt: `La jauge d'ultime de ${name(e.side)} est pleine !`,
        o: { c: e.side, k: 'jauge_pleine' },
      };
    case 'ultimatePhase':
      return {
        t: 'statut',
        txt: `${name(e.side)} passe à la seconde phase de son ultime !`,
        o: { c: e.side, k: 'ultime_phase' },
      };
    case 'ultimateDesperate':
      return {
        t: 'statut',
        txt: `Ultime désespéré : ${name(e.side)} frappe ${e.bonus} % plus fort !`,
        o: { c: e.side, k: 'ultime_desespoir', n: e.bonus },
      };
    case 'ultimateCountered':
      return {
        t: 'ultime',
        txt: `CONTRE-ULTIME de ${name(e.side)} ! L'ultime de ${name(e.target)} est annulé !`,
        o: { c: e.side, k: 'contre_ultime', cible: e.target },
      };
    // ── Magic modes ──
    case 'magicWaiting':
      return {
        t: 'statut',
        txt:
          e.why === 'condition'
            ? `La magie de ${pseudo(e.side)} attend son heure…`
            : e.why === 'aura'
              ? `La magie de ${pseudo(e.side)} sommeille : elle s'éveillera quand ${name(e.side)} faiblira`
              : `La magie de ${pseudo(e.side)} sommeille : ce n'est pas son terrain`,
        o: { c: e.side, k: 'magie_attente', why: e.why },
      };
    case 'magicDormant':
      return {
        t: 'statut',
        txt:
          e.why === 'aura'
            ? `La magie de ${pseudo(e.side)} s'endort : ${name(e.side)} a repris des forces`
            : `La magie de ${pseudo(e.side)} s'endort : le terrain a changé`,
        o: { c: e.side, k: 'magie_annulee', why: e.why },
      };
    case 'magicSacrifice':
      return {
        t: 'degats',
        txt: `${name(e.side)} sacrifie ${e.amount} PV pour sa magie`,
        o: { c: e.side, k: 'sacrifice', n: e.amount },
      };
    case 'magicTwist':
      return {
        t: 'statut',
        txt:
          e.how === 'parasite'
            ? `La magie de ${pseudo(e.side)} se retourne contre l'adversaire !`
            : `La magie de ${pseudo(e.side)} agit sur les deux combattants !`,
        o: { c: e.side, k: e.how === 'parasite' ? 'magie_parasite' : 'magie_partagee' },
      };
    case 'magicPulse':
      return {
        t: 'magie',
        txt: `La magie de ${pseudo(e.side)} pulse et agit à nouveau : ${at(e.side).magic.nom}`,
        o: { c: e.side, carte: at(e.side).magic.nom, img: at(e.side).magic.image || null },
      };
    case 'magicScaled':
      return {
        t: 'statut',
        txt: e.grows
          ? `La magie de ${pseudo(e.side)} grandit (${e.pct} %)`
          : `La magie de ${pseudo(e.side)} se consume (${e.pct} %)`,
        o: { c: e.side, k: 'magie_puissance', n: e.pct },
      };
    case 'magicPhase':
      return {
        t: 'magie',
        txt: `La magie de ${pseudo(e.side)} se transforme !`,
        o: { c: e.side, carte: at(e.side).magic.nom, img: at(e.side).magic.image || null },
      };
    case 'magicUnstable':
      return {
        t: 'statut',
        txt: `La magie de ${pseudo(e.side)} est instable : elle change de forme !`,
        o: { c: e.side, k: 'magie_instable' },
      };
    case 'magicLocked':
      return {
        t: 'statut',
        txt: `La magie de ${pseudo(e.side)} est verrouillée : ${
          e.what === 'vol'
            ? 'impossible de la voler'
            : e.what === 'annulation'
              ? "impossible de l'annuler"
              : 'impossible de la détruire'
        } !`,
        o: { c: e.side, k: 'magie_verrou', what: e.what },
      };
    case 'magicFollows':
      return {
        t: 'statut',
        txt: `La magie de ${pseudo(e.side)} suit ${name(e.side)} au combat`,
        o: { c: e.side, k: 'magie_relais' },
      };
    case 'magicMirrored':
      return {
        t: 'statut',
        txt: e.copied
          ? `${name(e.side)} copie la magie de ${pseudo(e.from)} : ${at(e.from).magic.nom}`
          : `${name(e.side)} n'a aucune magie à copier`,
        o: { c: e.side, k: 'magie_miroir', from: e.from },
      };
    case 'magicDestroyed':
      return {
        t: 'vol',
        txt: `La magie de ${pseudo(e.side)} est détruite`,
        o: { c: e.side, k: 'magie_annulee' },
      };
    case 'trapFired': {
      const trap = at(e.side).trap;
      return {
        t: 'piege',
        txt: `Piège de ${pseudo(e.side)} : ${trap.nom} !`,
        o: { c: e.side, carte: trap.nom, img: trap.image || null },
      };
    }
    case 'trapNullified': {
      const trap = at(e.side).trap;
      return {
        t: 'piege',
        txt: `Le piège de ${pseudo(e.side)} se déclenche mais ${name(e.target)} est insensible${e.exhausted ? ' : piège épuisé' : ''}`,
        o: { c: e.side, k: 'bloque', carte: trap.nom, img: trap.image || null },
      };
    }
    case 'trapDestroyed': {
      const trap = at(e.side).trap;
      return {
        t: 'vol',
        txt:
          e.by === 'execution'
            ? `Le piège de ${pseudo(e.side)} est tranché par l'exécution`
            : `Le piège de ${pseudo(e.side)} est détruit`,
        o: {
          c: e.side,
          k: 'piege_detruit',
          carte: trap.nom,
          img: trap.image || null,
          ...(e.by === 'execution' ? { tranche: 1 } : {}),
        },
      };
    }
    case 'trapRearmed':
      return {
        t: 'statut',
        txt: `Le piège de ${pseudo(e.side)} redevient actif`,
        o: { c: e.side, k: 'piege_rearme' },
      };
    case 'ultimateTriggered':
      return { t: 'ultime', txt: `ULTIME de ${name(e.side)} !`, o: { c: e.side } };
    case 'ultimateCopied':
      return {
        t: 'vol',
        txt: `${pseudo(e.side)} copie l'ultime de ${pseudo(e.from)}`,
        o: { k: 'copie_ultime', from: e.from, c: e.side },
      };
    case 'ultimateAlreadyHeld':
      return { t: 'statut', txt: `${name(e.side)} a déjà cet ultime` };
    case 'noUltimateToCopy':
      return { t: 'statut', txt: `${pseudo(e.side)} n'a aucun ultime à copier` };
    case 'ultimateStolen':
      return {
        t: 'vol',
        txt: `${pseudo(e.side)} vole l'ultime de ${pseudo(e.from)}`,
        o: { k: 'vol_ultime', from: e.from, c: e.side },
      };
    case 'noUltimateToSteal':
      return { t: 'statut', txt: `${pseudo(e.side)} n'a aucun ultime à voler` };
    case 'ultimateReset':
      return {
        t: 'statut',
        txt: `L'ultime de ${name(e.side)} est réinitialisé !`,
        o: { c: e.side },
      };
    case 'theftScheduled':
      return {
        t: 'statut',
        txt: `${name(e.side)} volera ${e.carte === 'piege' ? 'le piège' : 'la magie'} adverse au début de son tour ${e.turn}`,
        o: { c: e.side, k: 'vol_prevu' },
      };
    case 'magicStolen':
      return {
        t: 'vol',
        txt: `${pseudo(e.side)} vole la magie de ${pseudo(e.from)} : ${e.card.nom}${e.turns ? ` (${turns(e.turns)})` : ''}`,
        o: {
          c: e.side,
          k: 'vol_carte',
          from: e.from,
          to: e.side,
          de: 'magie',
          sur: e.slot,
          carte: e.card.nom,
          img: e.card.image || null,
          duree: e.turns,
        },
      };
    case 'trapStolen':
      return {
        t: 'vol',
        txt: `${pseudo(e.side)} vole le piège de ${pseudo(e.from)} : ${e.card.nom}${e.turns ? ` (${turns(e.turns)})` : ''}`,
        o: {
          c: e.side,
          k: 'vol_carte',
          from: e.from,
          to: e.side,
          de: 'piege',
          sur: 'piege',
          carte: e.card.nom,
          img: e.card.image || null,
          duree: e.turns,
        },
      };
    case 'magicReturned':
      return {
        t: 'vol',
        txt: `${e.ok ? 'La magie retourne à ' + pseudo(e.side) : 'La magie volée disparaît'} : ${e.card.nom}`,
        o: {
          c: e.side,
          k: 'vol_retour',
          from: e.from,
          to: e.side,
          de: e.slot,
          sur: 'magie',
          carte: e.card.nom,
          img: e.card.image || null,
          reste: leftCard(e.uncovered),
          ok: e.ok ? 1 : 0,
        },
      };
    case 'trapReturned':
      return {
        t: 'vol',
        txt: `${e.ok ? 'Le piège retourne à ' + pseudo(e.side) : 'Le piège volé disparaît'} : ${e.card.nom}`,
        o: {
          c: e.side,
          k: 'vol_retour',
          from: e.from,
          to: e.side,
          de: 'piege',
          sur: 'piege',
          carte: e.card.nom,
          img: e.card.image || null,
          reste: leftCard(e.uncovered),
          ok: e.ok ? 1 : 0,
          epuise: e.exhausted ? 1 : 0,
        },
      };
    case 'equipped':
      return { t: 'vol', txt: `${name(e.side)} équipe ${e.card.nom}` };
    case 'unknownEffect':
      return { t: 'inconnu', txt: `Effet non géré par le moteur : ${e.effectType}` };
    case 'forged': {
      const what =
        e.slot === 'fighter'
          ? 'se forge'
          : `forge ${e.slot === 'magic' ? 'la magie' : 'le piège'} ${e.card.nom}`;
      return {
        t: 'statut',
        txt: `${e.double ? 'DOUBLE FORGE' : 'FORGE'} ! ${name(e.side)} ${what} (${e.level}/${e.max}) : ${FORGE_FIELD_LABELS[e.field]} ${fr(e.from)} → ${fr(e.to)}`,
        o: { c: e.side, k: 'forge', s: e.slot, f: e.field, n: e.level, m: e.max, d: e.to - e.from },
      };
    }
    case 'livingWeaponImmune':
      return {
        t: 'statut',
        txt: `${name(e.side)} est une arme vivante : ${LIVING_WEAPON_ART[e.status]} ne prend pas !`,
        o: { c: e.side, k: 'arme_immunite', s: e.status },
      };
    case 'natureFelt': {
      const names = (side: number) =>
        e.natures
          .filter((x) => x.side === side)
          .map((x) => x.name)
          .join(', ');
      const own = names(e.side);
      const theirs = e.from === null ? '' : names(e.from);
      const pct = `${signed(e.pct)} % ${natureKind(e.kind)}`;
      const txt =
        e.role === 'weakness'
          ? `Faiblesse de nature ! ${name(e.side)}${own ? ` (${own})` : ''} prend ${pct}`
          : e.role === 'resistance'
            ? `Résistance de nature : ${name(e.side)}${own ? ` (${own})` : ''} prend ${pct}`
            : e.role === 'prey' && e.from !== null
              ? `Proie ! ${name(e.from)}${theirs ? ` (${theirs})` : ''} chasse ${name(e.side)} : ${pct}`
              : e.from !== null
                ? `${e.role === 'executioner' ? 'Bourreau' : 'Force de nature'} : ${name(e.from)}${theirs ? ` (${theirs})` : ''} frappe ${name(e.side)} à ${pct}`
                : `${name(e.side)} prend ${pct}`;
      return {
        t: 'statut',
        txt,
        o: {
          c: e.side,
          k: 'nature_effet',
          r: e.role,
          s: e.kind,
          n: e.pct,
          ...(e.from === null ? {} : { f: e.from }),
          m: e.natures.map((x) => ({ c: x.side, n: x.key })),
        },
      };
    }
    case 'natureRivalry': {
      const p = e.pairs[0] as (typeof e.pairs)[number];
      const txt = e.mutual
        ? `Rivalité ! ${e.pairs.map((q) => `${name(q.hunter)} (${q.name}) chasse ${name(q.prey)} (${q.preyName})`).join(', et ')} : +${PREY} % par coup`
        : `Prédateur ! ${e.pairs.map((q) => `${name(q.hunter)} (${q.name}) chasse ${name(q.prey)} (${q.preyName})`).join(', ')} : +${PREY} % par coup`;
      return {
        t: 'statut',
        txt,
        o: {
          c: p.hunter,
          k: 'nature_rivalite',
          f: e.mutual ? 1 : 0,
          m: e.pairs.map((q) => ({ c: q.hunter, n: q.key, v: q.prey, p: q.preyKey })),
        },
      };
    }
    case 'natureImmune':
      return {
        t: 'statut',
        txt: `${name(e.side)} est de nature ${e.name} : ${NATURE_ART[e.what]} !`,
        o: { c: e.side, k: 'nature_immunite', s: e.what, n: e.nature },
      };
    case 'livingWeaponBurned':
      return {
        t: 'statut',
        txt: e.forged
          ? `Le feu ne brûle pas ${name(e.side)} : il le forge !`
          : `${name(e.side)} est forgé au maximum : le feu ne lui fait plus rien`,
        o: { c: e.side, k: 'arme_feu', f: e.forged ? 1 : 0 },
      };
    case 'stormStruck':
      return {
        t: 'statut',
        txt: e.immune
          ? `⚡ ORAGE ! Un éclair frappe ${name(e.side)}, mais la foudre ne lui fait rien !`
          : `⚡ ORAGE ! Un éclair frappe ${name(e.side)} !`,
        o: { c: e.side, k: 'orage' },
      };
    case 'terrainChanged': {
      const terrain = TERRAIN_NAMES[e.terrain];
      const txt =
        e.by === undefined
          ? `Terrain : ${terrain} ! ${TERRAIN_RULES[e.terrain]}`
          : `${name(e.by)} invoque ${terrain}${e.cause === 'passif' ? ' en entrant en jeu' : ''} ! ${TERRAIN_RULES[e.terrain]}`;
      return {
        t: 'terrain',
        txt,
        o: { terrain: e.terrain, cause: e.cause, ...(e.by === undefined ? {} : { c: e.by }) },
      };
    }
    case 'terrainActs':
      return {
        t: 'statut',
        txt: e.forged
          ? `⚒️ La fournaise forge ${name(e.side)}`
          : TERRAIN_ACTS[e.terrain](name(e.side)),
        o: { c: e.side, k: e.terrain, ...(e.forged ? { f: 1 } : {}) },
      };
    case 'scaled': {
      const scythe = e.kind === 'fauche';
      const what = scythe
        ? `${e.active ? 'fauche' : 'déchire'} ${name(e.target)} (${e.pct} % de PV manquants)`
        : `${e.active ? 'tire au laser sur' : 'transperce'} ${name(e.target)} (${e.pct} % de PV)`;
      return {
        t: 'statut',
        txt: `${scythe ? 'FAUCHE' : 'TIR LASER'} ! ${name(e.side)} ${what} : +${e.bonus} dégâts`,
        o: { c: e.side, k: e.kind, cible: e.target, n: e.bonus, p: e.pct, a: e.active ? 1 : 0 },
      };
    }
    case 'reconstructionFailed':
      return {
        t: 'statut',
        txt: `${name(e.side)} tente de se reconstruire (${e.chance} %)… en vain !`,
        o: { c: e.side, k: 'reconstruction_ratee', n: e.chance },
      };
    case 'forgeIdle':
      return {
        t: 'statut',
        txt: `${name(e.side)} frappe l'enclume, mais plus rien n'est à forger`,
        o: { c: e.side, k: 'forge_vide' },
      };
    // ── Threads and control (mechanics/threads.ts) ──
    case 'threadsLaid':
      return {
        t: 'statut',
        txt:
          (e.count > 1
            ? `${e.count} fils s'accrochent à ${name(e.side)}`
            : `Un fil s'accroche à ${name(e.side)}`) + ` (${e.threads}/${e.of})`,
        o: { c: e.side, k: 'fils', n: e.threads, of: e.of },
      };
    case 'controlTaken':
      return {
        t: 'controle',
        txt: `MARIONNETTE ! ${pseudo(e.side)} prend le contrôle de ${e.puppet.nom} ! ${pseudo(e.from)} envoie ${name(e.from)} au combat`,
        o: { c: e.side, from: e.from, n: e.threads, joueurs: players() },
      };
    case 'puppeteerPaid':
      return {
        t: 'statut',
        txt: `${e.puppeteer.nom} tire les fils dans l'ombre : -${e.amount} PV (${e.hp}/${e.maxHp})`,
        o: { c: e.side, k: 'fils_cout', n: e.amount, hp: e.hp, m: e.maxHp },
      };
    case 'controlEnded':
      return {
        t: 'controle_fin',
        txt:
          e.reason === 'defeated'
            ? `La marionnette ${e.puppet.nom} est brisée : ${name(e.side)} revient sur le terrain`
            : e.reason === 'unpaid'
              ? `${name(e.side)} n'a plus la force de tirer les fils : ${e.puppet.nom} retourne auprès de ${pseudo(e.from)}, ${name(e.side)} revient sur le terrain`
              : `Les fils se relâchent : ${e.puppet.nom} retourne auprès de ${pseudo(e.from)}, ${name(e.side)} revient sur le terrain`,
        o: { c: e.side, from: e.from, raison: e.reason, joueurs: players() },
      };
    case 'forgeCreated': {
      // a new card with a drawn effect, or one of the game's existing cards (its name, its image)
      const what = e.effect ? RANDOM_EFFECT_LABELS[e.effect] : e.card.nom;
      const armed = FORGE_CONDITION_LABELS[e.condition ?? ''];
      return {
        t: 'statut',
        txt:
          e.kind === 'magie'
            ? `FORGE ! ${name(e.side)} forge une nouvelle magie${e.replaced ? ' (elle remplace la sienne)' : ''} : ${what} !`
            : `FORGE ! ${name(e.side)} forge un nouveau piège${e.replaced ? ' (il remplace le sien)' : ''}${armed ? `, armé ${armed}` : ''} : ${what}`,
        o: {
          c: e.side,
          k: 'forge_creation',
          s: e.kind,
          r: e.replaced ? 1 : 0,
          ...(e.effect ? {} : { carte: e.card.nom, img: e.card.image || null }),
        },
      };
    }
    case 'randomEffectDrawn':
      return {
        t: 'statut',
        txt: `Effet aléatoire de ${name(e.side)} : ${RANDOM_EFFECT_LABELS[e.effect]} !`,
        o: { c: e.side, k: 'alea' },
      };

    // ── Attack ──
    case 'cannotAttack':
      switch (e.reason) {
        case 'mouthFull':
          return {
            t: 'statut',
            txt: `${name(e.side)} a la bouche pleine : il n'attaque pas`,
            o: { c: e.side, k: 'av_bloque' },
          };
        case 'swallowed':
          return {
            t: 'statut',
            txt: `${name(e.side)} est dans le ventre de ${name(e.swallower as number)} : il n'attaque pas`,
            o: { c: e.side, k: 'av_bloque' },
          };
        case 'digesting':
          return {
            t: 'statut',
            txt: `${name(e.side)} digère : il n'attaque pas`,
            o: { c: e.side, k: 'digere' },
          };
        case 'asleep':
          return {
            t: 'statut',
            txt: `${name(e.side)} dort : il n'attaque pas`,
            o: { c: e.side, k: 'dodo_tour' },
          };
        case 'stunned':
          return {
            t: 'statut',
            txt: `${name(e.side)} est étourdi, il n'attaque pas`,
            o: { c: e.side, k: e.stillStunned ? 'etourdi_tour' : 'etourdi_fin' },
          };
        case 'frozen':
          return {
            t: 'statut',
            txt: `${name(e.side)} est gelé : son attaque est annulée !`,
            o: { c: e.side, k: 'gel_bloque' },
          };
        case 'glaciation':
          return {
            t: 'statut',
            txt: `${name(e.side)} est prisonnier de la glace : il n'attaque pas !`,
            o: { c: e.side, k: 'glaciation' },
          };
      }
      return null;
    case 'attackCancelled':
      return { t: 'bloque', txt: `L'attaque de ${name(e.side)} est annulée`, o: { c: e.defender } };
    case 'attacked':
      return {
        t: 'attaque',
        txt: `${name(e.side)} attaque${e.strikes > 1 ? ` (${e.strikes} frappes)` : ''}`,
        o: { c: e.side },
      };
    case 'extraStrike':
      return {
        t: 'attaque',
        txt: `${name(e.side)} enchaîne une frappe de plus !`,
        o: { c: e.side, k: 'enchaine' },
      };
    case 'strike':
      return { t: 'frappe', txt: `Frappe ${e.index}/${e.of} de ${name(e.side)}`, o: { c: e.side } };
    case 'dodged':
      return { t: 'esquive', txt: `${name(e.side)} esquive !`, o: { c: e.side } };
    case 'damageReduced':
      return { t: 'bloque', txt: `${name(e.side)} bloque une partie des dégâts`, o: { c: e.side } };
    case 'nextAttackCancelled':
      return {
        t: 'statut',
        txt: `La prochaine attaque de ${name(e.side)} est annulée`,
        o: { c: e.side },
      };
    case 'nextAttackBlocked':
      return {
        t: 'statut',
        txt: `La prochaine attaque de ${name(e.side)} sera bloquée`,
        o: { c: e.side },
      };
    case 'attackBlocked':
      return { t: 'bloque', txt: `L'attaque de ${name(e.side)} est bloquée`, o: { c: e.defender } };
    case 'blockRiposte':
      return {
        t: 'statut',
        txt: `${name(e.side)} riposte au blocage${e.kind === 'renvoi' ? ' et renvoie les dégâts' : ''} !`,
        o: { c: e.side, k: 'riposte', cible: e.target, quoi: e.kind },
      };
    case 'damageDoubled':
      return {
        t: 'statut',
        txt:
          e.factor > 2
            ? `${name(e.side)} double encore ses dégâts (×${e.factor})`
            : `${name(e.side)} double ses dégâts`,
        o: { c: e.side, n: e.factor },
      };
    case 'counterPrepared':
      return {
        t: 'statut',
        txt: `${name(e.side)} prépare une contre-attaque renforcée`,
        o: { c: e.side, k: 'bonus' },
      };

    // ── Damage, healing, death ──
    case 'damaged': {
      if (e.amount === 0) return null; // nothing to show for 0 damage
      const n = e.amount;
      const c = e.side;
      switch (e.cause) {
        case 'direct':
          return { t: 'degats', txt: `${name(c)} subit ${n} dégâts directs`, o: { c, n } };
        case 'dodgeReturn':
          return {
            t: 'degats',
            txt: `${name(c)} subit ${n} dégâts (retour de bambou)`,
            o: { c, n, k: 'bambou' },
          };
        case 'selfDestruct':
          return {
            t: 'degats',
            txt: `${name(c)} subit ${n} dégâts (autodestruction)`,
            o: { c, n, k: 'autodestruction' },
          };
        case 'lifeSteal':
        case 'attack':
          return { t: 'degats', txt: `${name(c)} subit ${n} dégâts`, o: { c, n } };
        case 'breath':
          return {
            t: 'degats',
            txt: `${name(c)} subit ${n} dégâts (souffle)`,
            o: { c, n, k: 'souffle' },
          };
        case 'poison':
          return { t: 'degats', txt: `${name(c)} subit ${n} (poison)`, o: { c, n, k: 'poison' } };
        case 'burn':
          return { t: 'degats', txt: `${name(c)} subit ${n} (brûlure)`, o: { c, n, k: 'brûlure' } };
        case 'bleed':
          return {
            t: 'degats',
            txt: `${name(c)} subit ${n} (saignement)`,
            o: { c, n, k: 'saignement' },
          };
        case 'gag':
          return { t: 'degats', txt: `${name(c)} subit ${n} dégâts (gag)`, o: { c, n, k: 'gag' } };
        case 'purification':
          return {
            t: 'degats',
            txt: `${name(c)} subit ${n} dégâts : la purification le blesse`,
            o: { c, n, k: 'purification' },
          };
        case 'storm':
          return {
            t: 'degats',
            txt: `${name(c)} subit ${n} dégâts (éclair de l'orage)`,
            o: { c, n, k: 'orage' },
          };
        case 'fauche':
          return {
            t: 'degats',
            txt: `${name(c)} subit ${n} dégâts (fauche)`,
            o: { c, n, k: 'fauche' },
          };
        case 'laser':
          return {
            t: 'degats',
            txt: `${name(c)} subit ${n} dégâts (tir laser)`,
            o: { c, n, k: 'laser' },
          };
        case 'selfFracture':
          return {
            t: 'degats',
            txt: `${name(c)} se blesse en attaquant (fracture) : ${n} dégâts`,
            o: { c, n, k: 'fracture' },
          };
        case 'reflect':
          return {
            t: 'degats',
            txt: `${name(c)} subit ${n} dégâts renvoyés`,
            o: { c, n, k: 'renvoi', from: e.from },
          };
        case 'execution':
          return {
            t: 'degats',
            txt: `${name(c)} subit ${n} dégâts (exécution)`,
            o: { c, n, k: 'execution' },
          };
        case 'detonation':
          return {
            t: 'degats',
            txt: `${name(c)} subit ${n} dégâts (détonation)`,
            o: { c, n, k: 'detonation' },
          };
        case 'missile':
          return {
            t: 'degats',
            txt: `${name(c)} subit ${n} dégâts (missile)`,
            o: { c, n, k: 'detonation' },
          };
        case 'blast':
          return {
            t: 'degats',
            txt: `${name(c)} subit ${n} dégâts (souffle de l'explosion)`,
            o: { c, n, k: 'detonation' },
          };
        case 'missileReturned':
          return {
            t: 'degats',
            txt: `${name(c)} subit ${n} dégâts (missile renvoyé)`,
            o: { c, n, k: 'detonation' },
          };
        case 'knell':
          return {
            t: 'degats',
            txt: `${name(c)} subit ${n} dégâts (le Glas)`,
            o: { c, n, k: 'glas' },
          };
        case 'blades':
          return {
            t: 'degats',
            txt: `Les lames d'air tranchent ${name(c)} : ${n} dégâts`,
            o: { c, n, k: 'lames' },
          };
        case 'seismic':
          return {
            t: 'degats',
            txt: `RÉPLIQUE SISMIQUE ! ${name(c)} subit ${n} dégâts`,
            o: { c, n, k: 'replique' },
          };
        case 'thorns':
          return {
            t: 'degats',
            txt: `${name(c)} se blesse sur ses épines (enracinement) : ${n} dégâts`,
            o: { c, n, k: 'epines' },
          };
        case 'venom':
          return {
            t: 'degats',
            txt: `Le venin explose dans les veines de ${name(c)} : ${n} dégâts`,
            o: { c, n, k: 'poison' },
          };
        case 'overload':
          return {
            t: 'degats',
            txt: `${name(c)} s'électrocute (surcharge) : ${n} dégâts`,
            o: { c, n, k: 'surcharge' },
          };
        case 'willBreak':
          return {
            t: 'degats',
            txt: `${name(c)} subit ${n} dégâts (brisure de volonté)`,
            o: { c, n, k: 'brisure' },
          };
        case 'thermalShock':
          return {
            t: 'degats',
            txt: `${name(c)} subit ${n} dégâts (choc thermique)`,
            o: { c, n, k: 'choc' },
          };
        case 'shatter':
          return {
            t: 'degats',
            txt: `${name(c)} subit ${n} dégâts (éclat de glace)`,
            o: { c, n, k: 'gel' },
          };
        case 'chew':
          return {
            t: 'degats',
            txt: `${name(e.by as number)} mâche ${name(c)} : ${n} dégâts${e.single ? '' : ` (${e.bite}/${e.bites})`}`,
            o: { c, n, k: 'mache', by: e.by },
          };
        case 'delayed':
          return { t: 'degats', txt: `${name(c)} subit ${n} (dégâts différés)`, o: { c, n } };
      }
      return null;
    }
    case 'healed':
      return {
        t: 'soin',
        txt: `${name(e.side)} récupère ${e.amount} PV`,
        o: { c: e.side, n: e.amount, k: e.revive ? 'revive' : undefined },
      };
    case 'deathAvoided': {
      const how = { magic: '(1 PV)', passive: '(passif)', trap: '(piège)' }[e.source];
      return { t: 'protege', txt: `${name(e.side)} évite la mort ${how} !`, o: { c: e.side } };
    }
    case 'avoidDeathBroken':
      return {
        t: 'statut',
        txt: `L'exécution brise la protection de ${name(e.side)} : il n'évitera plus la mort`,
        o: { c: e.side, k: 'protection_brisee' },
      };
    case 'avoidDeathGranted':
      return {
        t: 'statut',
        txt: `${name(e.side)} est protégé : il évitera la mort une fois`,
        o: { c: e.side },
      };
    case 'reviveGranted':
      return {
        t: 'statut',
        txt: `${name(e.side)} sera réanimé s'il meurt (${e.pct} % des PV max)`,
        o: { c: e.side, rp: 1 },
      };
    case 'shattered':
      return { t: 'reanim_mort', txt: `${name(e.side)} est détruit !`, o: { c: e.side } };
    case 'dodgeStored':
      return {
        t: 'statut',
        txt: `${name(e.side)} garde en réserve les ${e.amount} dégâts esquivés (réserve : ${e.total})`,
        o: { c: e.side, k: 'bambou_reserve', n: e.total },
      };
    case 'dodgeReturned':
      return {
        t: 'statut',
        txt: `RETOUR DE BAMBOU ! ${name(e.side)} rend à ${name(e.target)} les coups esquivés (${e.power} dégâts sur ${e.stored} en réserve) !`,
        o: { c: e.side, k: 'bambou', to: e.target, n: e.power, r: e.stored },
      };
    case 'fellAsleep':
      return {
        t: 'statut',
        txt: `Gros coup de barre : ${name(e.side)} s'endort (${e.attacks > 1 ? `${e.attacks} attaques sautées` : 'prochaine attaque sautée'})`,
        o: { c: e.side, k: 'dodo', n: e.attacks },
      };
    case 'winded':
      return e.level >= 3
        ? {
            t: 'essouffle',
            txt: `${name(e.side)} est à bout de souffle ! (esquive −${e.pts})`,
            o: { c: e.side, lvl: e.level },
          }
        : {
            t: 'essouffle',
            txt: `${name(e.side)} s'essouffle (esquive −${e.pts})`,
            o: { c: e.side, lvl: e.level },
          };
    case 'breathRecovered':
      return {
        t: 'reprise',
        txt: e.level
          ? `${name(e.side)} reprend son souffle (esquive −${e.pts})`
          : `${name(e.side)} a repris tout son souffle`,
        o: { c: e.side, lvl: e.level },
      };
    case 'selfDestructed':
      return {
        t: 'autodestruction',
        txt: `💥 AUTODESTRUCTION ! ${name(e.side)} explose sur ${name(e.target)} (${e.pct} % de ses PV max) !`,
        o: { c: e.side, to: e.target, k: 'autodestruction' },
      };
    case 'revived':
      return {
        t: 'reanim',
        txt: `${name(e.side)} est réanimé avec ${e.hp} PV (${e.pct} %) !`,
        o: { c: e.side, n: e.hp, k: 'reanim' },
      };
    case 'reviveDenied':
      return {
        t: 'statut',
        txt:
          e.by === 'knell'
            ? `Le Glas a emporté ${name(e.side)} : pas de réanimation !`
            : `${name(e.side)} est réduit en cendres : pas de réanimation !`,
        o: { c: e.side, k: e.by === 'knell' ? 'glas_rea' : 'anti_rea' },
      };

    // ── Stats ──
    case 'statChanged': {
      const d = e.delta;
      if (d === 0) return null; // nothing to show for an unchanged stat
      const label = e.stat === 'atq' ? 'ATQ' : 'PV max';
      const who = `${label} de ${name(e.side)}`;
      const mod = { c: e.side, k: 'mod', s: label, d };
      switch (e.cause) {
        case 'effect':
          return { t: 'stat', txt: `${who} ${d >= 0 ? '+' : ''}${d}`, o: mod };
        case 'growth':
        case 'transcendence':
          return { t: 'stat', txt: `${who} +${d}`, o: mod };
        case 'fatigue':
          return { t: 'stat', txt: `${who} −${-d} (fatigue)`, o: mod };
        case 'backlash':
          return { t: 'stat', txt: `${who} −${-d} (mal réveillé)`, o: mod };
        case 'backlashEnded':
          return { t: 'stat', txt: `${who} +${d} (bien réveillé)`, o: mod };
        case 'fatigueRemoved':
          return { t: 'stat', txt: `${who} +${d} (fatigue retirée)`, o: mod };
        case 'fatigueEnded':
          return { t: 'stat', txt: `${who} +${d} (fatigue dissipée)`, o: mod };
        case 'fatigueLifted':
          return { t: 'stat', txt: `${who} +${d} (fatigue levée)`, o: mod };
        case 'calcination':
          return {
            t: 'stat',
            txt: `${who} −${-d} (calcination)`,
            o: { ...mod, k: 'calcine' },
          };
        case 'curseTick':
          return {
            t: 'stat',
            txt: `${who} −${-d} (malédiction)`,
            o: { ...mod, k: 'malediction_tick' },
          };
        case 'curseFading':
          return { t: 'stat', txt: `${who} +${d} (la malédiction s'estompe)`, o: mod };
        case 'curseLifted':
          return { t: 'stat', txt: `${who} +${d} (malédiction levée)`, o: mod };
        case 'curseRemoved':
          return { t: 'stat', txt: `${who} +${d} (malédiction retirée)`, o: mod };
        case 'statusesLeft':
          return { t: 'stat', txt: `${who} +${d} (statuts partis)`, o: mod };
        case 'mutation':
          return { t: 'stat', txt: `${who} +${d} (mutation)`, o: mod };
        case 'reaction':
          return { t: 'stat', txt: `${who} +${d} (réaction)`, o: mod };
        case 'molt':
          return { t: 'stat', txt: `${who} −${-d} (mue)`, o: mod };
        case 'curseEmbrace':
          return {
            t: 'stat',
            txt: `${who} −${-d} (étreinte maudite)`,
            o: { ...mod, k: 'malediction_tick' },
          };
      }
      return null;
    }
    case 'dodgeChanged': {
      const d = e.delta;
      if (d === 0) return null;
      return {
        t: 'stat',
        txt: `Esquive de ${name(e.side)} ${d >= 0 ? '+' : ''}${d} %`,
        o: { c: e.side, k: 'esq', d },
      };
    }
    case 'statsSwapped': {
      const [txt, col] = {
        atq: ['échangent leur ATQ', 'bleu'],
        hp: ['échangent leurs PV', 'rouge'],
        all: ['échangent ATQ et PV', 'mixte'],
      }[e.what];
      return {
        t: 'stat',
        txt: `${name(e.side)} et ${name(e.with)} ${txt}`,
        o: { k: 'echange', cs: [e.side, e.with], col },
      };
    }
    case 'attackAndHpSwapped':
      return {
        t: 'stat',
        txt: `${name(e.side)} : ATQ et PV échangés`,
        o: { k: 'echange', c: e.side },
      };

    // ── Statuses ──
    case 'statusEnded': {
      const [k, sentence] = STATUS_ENDED[e.status];
      return { t: 'finstatut', txt: sentence(name(e.side)), o: { c: e.side, k } };
    }
    case 'statusDispelled':
      return {
        t: 'finstatut',
        txt: `${DISPELLED_LABELS[e.status] || e.status} dissipé${e.status === 'annule' ? 'e' : ''}`,
        o: { c: e.side, k: e.status === 'annule' ? 'etourdi' : e.status },
      };
    case 'purified': {
      const detail = e.removedSomething
        ? e.stunned
          ? " (sauf l'étourdissement)"
          : ''
        : e.stunned
          ? " (l'étourdissement reste)"
          : ' (rien à retirer)';
      return {
        t: 'statut',
        txt: `${name(e.side)} est purifié${detail} !`,
        o: { c: e.side, k: 'purif' },
      };
    }
    case 'rageStarted':
      return {
        t: 'statut',
        txt: `${name(e.side)} entre en rage ! (+${e.bonus} dégâts par coup, ${turns(e.turns)})`,
        o: { c: e.side, k: 'rage' },
      };
    case 'regenStarted':
      return {
        t: 'statut',
        txt: `${name(e.side)} se régénère (+${e.amount} PV par tour, ${turns(e.turns)})`,
        o: { c: e.side, k: 'regen' },
      };
    case 'regenEnded':
      return { t: 'statut', txt: `La régénération de ${name(e.side)} se termine` };
    case 'curseApplied':
      return {
        t: 'statut',
        txt: `${name(e.side)} est maudit${e.stacked ? ' à nouveau' : ''} (ATQ −${e.amount} pendant ${turns(e.turns)}${e.count > 1 ? `, ${e.count} malédictions` : ''}) !`,
        o: { c: e.side, k: 'malediction', n: e.count },
      };
    case 'bleedApplied':
      return {
        t: 'statut',
        txt: `${name(e.side)} saigne${e.stacked ? ' encore plus' : ''} (saignement ${lvl(e.level)} : ${fr(e.pct)} % des PV max par tour, soins −${e.healReduction} %, ${turns(e.turns)}) !`,
        o: { c: e.side, k: 'saignement', n: e.level },
      };
    case 'dotApplied':
      return {
        t: 'statut',
        txt:
          e.kind === 'poison'
            ? `${name(e.side)} est empoisonné${e.stacked ? ' encore plus fort' : ''} (poison ${lvl(e.level)} : ${fr(e.value)} dégâts par tour, ${turns(e.turns)}) !`
            : `${name(e.side)} brûle${e.stacked ? ' encore plus fort' : ''} (brûlure ${lvl(e.level)} : ${fr(e.value)} % des PV max par tour, ${turns(e.turns)}) !`,
        o: { c: e.side, k: e.kind === 'poison' ? 'poison' : 'brulure', n: e.level },
      };
    case 'fatigueApplied':
      return {
        t: 'statut',
        txt: `${name(e.side)} est fatigué${e.stacked ? ' encore plus' : ''} (fatigue ${lvl(e.level)} : ATQ −${e.amount}, soit ${fr(e.pct)} %, ${turns(e.turns)})${e.afterRage ? ' après la rage' : ''} !`,
        o: { c: e.side, k: 'fatigue', n: e.level },
      };
    case 'frozen':
      return {
        t: 'statut',
        txt:
          e.level >= 3
            ? `${name(e.side)} est pris dans la glace (gel 3/3) : il n'attaquera pas à son prochain tour, puis la glace éclatera !`
            : e.level === 2
              ? `${name(e.side)} est gelé (gel 2/3${e.held ? ', solidifié : la glace ne peut pas le prendre' : ''} : ${e.cancelChance} % d'attaque annulée, esquive −${e.cancelChance} %, ${turns(e.turns)}) !`
              : `${name(e.side)} se couvre de givre (gel 1/3 : ${e.cancelChance} % d'attaque annulée, esquive −${e.cancelChance} %, ${turns(e.turns)}) !`,
        o: { c: e.side, k: 'gel', n: e.level },
      };
    case 'knellLaid':
      return {
        t: 'statut',
        txt: e.stacked
          ? `Le Glas de ${name(e.side)} sonne plus fort (Glas ${lvl(e.level)}) : son ombre avance de ${fr(e.speed)} % de ses PV max par tour !`
          : `Le Glas sonne pour ${name(e.side)} (Glas ${lvl(e.level)}) : une ombre avance sur sa vie (${fr(e.speed)} % de ses PV max par tour) !`,
        o: { c: e.side, k: 'glas', v: e.speed, n: 3, s: e.level },
      };
    case 'knellRose':
      return {
        t: 'statut',
        txt: `L'ombre du Glas avance sur ${name(e.side)} : ${fr(e.threshold)} % de ses PV max`,
        o: { c: e.side, k: 'glas_monte', s: e.threshold },
      };
    case 'knellReceded':
      return {
        t: 'statut',
        txt: `La purification fait reculer l'ombre du Glas de ${name(e.side)} (${fr(e.threshold)} %, encore ${e.skulls} crâne${e.skulls > 1 ? 's' : ''})`,
        o: { c: e.side, k: 'glas_recul', s: e.threshold, n: e.skulls },
      };
    case 'knelled':
      return {
        t: 'statut',
        txt: `LE GLAS A SONNÉ : ${name(e.side)} est emporté par la mort !`,
        o: { c: e.side, k: 'glas_mort' },
      };
    case 'thawed':
      return {
        t: 'statut',
        txt:
          e.level > 0
            ? `Le feu fait fondre la glace de ${name(e.side)} (gel ${e.level}/3) !`
            : `Le feu fait fondre la glace de ${name(e.side)} !`,
        o: { c: e.side, k: 'degel', n: e.level },
      };
    case 'fireExtinguished':
      return {
        t: 'statut',
        txt: `La glace éteint le feu de ${name(e.side)} !`,
        o: { c: e.side, k: 'feu_eteint' },
      };
    case 'frostShattered':
      return {
        t: 'statut',
        txt:
          e.cause === 'fracture'
            ? `La fracture brise la glace de ${name(e.side)} : elle éclate !`
            : `La glace de ${name(e.side)} éclate !`,
        o: { c: e.side, k: 'eclat_glace' },
      };
    case 'rooted':
      return {
        t: 'statut',
        txt:
          e.variant === 'epineux'
            ? `${name(e.side)} est enraciné${e.stacked ? ' plus longtemps' : ''} (enracinement épineux : ${e.val} dégâts à chaque frappe qu'il porte, ${turns(e.turns)}) !`
            : e.variant === 'empoisonne'
              ? `${name(e.side)} est enraciné${e.stacked ? ' plus longtemps' : ''} (enracinement empoisonné : chaque frappe qu'il porte l'empoisonne, poison ${lvl(e.level)}, ${turns(e.turns)}) !`
              : `${name(e.side)} est enraciné${e.stacked ? ' plus longtemps' : ''} (enracinement inhibiteur : pas d'ultime, ${turns(e.turns)}) !`,
        o: { c: e.side, k: 'enracinement', s: e.variant },
      };
    case 'rootEnded':
      return {
        t: 'finstatut',
        txt: `L'enracinement ${ROOT_NAMES[e.variant]} de ${name(e.side)} se défait`,
        o: { c: e.side, k: 'enracinement', s: e.variant },
      };
    case 'ultimateHeld':
      return {
        t: 'statut',
        txt: `Les racines retiennent ${name(e.side)} : son ultime attend`,
        o: { c: e.side, k: 'ultime_retenu' },
      };
    case 'contaminated':
      return {
        t: 'statut',
        txt: `${name(e.side)} est contaminé${e.stacked ? ' à nouveau' : ''} (ses statuts négatifs durent un tour de plus, ${turns(e.turns)})${e.prolonged ? ` : ${e.prolonged} statut${e.prolonged > 1 ? 's' : ''} prolongé${e.prolonged > 1 ? 's' : ''}` : ''} !`,
        o: { c: e.side, k: 'contamination', n: e.prolonged },
      };
    case 'vaporized':
      return {
        t: 'statut',
        txt: `VAPORISATION ! L'eau et le feu se rencontrent sur ${name(e.side)} : ${{ burn: 'la brûlure part', blaze: "l'embrasement part", both: "l'embrasement et la brûlure partent" }[e.what]} en vapeur`,
        o: { c: e.side, k: 'vaporisation' },
      };
    case 'layerGained':
      return {
        t: 'statut',
        txt: `${name(e.side)} se couvre de roche (sédimentation ${e.layers}/3)`,
        o: { c: e.side, k: 'couche', n: e.layers },
      };
    case 'shieldRaised':
      return {
        t: 'statut',
        txt: `La roche de ${name(e.side)} se fait bouclier : +${e.amount} (bouclier ${e.total})`,
        o: { c: e.side, k: 'bouclier', n: e.amount, v: e.total },
      };
    case 'shieldAbsorbed':
      return {
        t: 'statut',
        txt: `Le bouclier de ${name(e.side)} encaisse ${e.amount} dégâts${e.left > 0 ? ` (reste ${e.left})` : ' et se brise'}`,
        o: { c: e.side, k: 'bouclier_encaisse', n: e.amount, v: e.left },
      };
    case 'chargeGained':
      return {
        t: 'statut',
        txt: `La terre gronde sous ${name(e.side)} (charge sismique ${e.charges}/3)`,
        o: { c: e.side, k: 'charge', n: e.charges },
      };
    case 'seismicStrike':
      return {
        t: 'statut',
        txt: e.dodged
          ? `La terre frappe sous ${name(e.target)}, qui l'esquive !`
          : `La terre se soulève sous ${name(e.target)} : réplique sismique de ${name(e.side)} !`,
        o: { c: e.side, k: e.dodged ? 'replique_esquivee' : 'replique', to: e.target },
      };
    case 'weakened':
      return {
        t: 'statut',
        txt: `${name(e.side)} est affaibli${e.stacked ? ' plus longtemps' : ''} (dégâts reçus +${fr(e.pct)} %, ${turns(e.turns)}) !`,
        o: { c: e.side, k: 'faiblesse' },
      };
    case 'fractured':
      return {
        t: 'statut',
        txt: `${name(e.side)} est fracturé${e.stacked ? ' encore plus' : ''} (fracture ${lvl(e.level)} : ${fr(e.chance)} % de se blesser en attaquant, ${fr(e.atqPct)} % de son ATQ, ${turns(e.turns)}) !`,
        o: { c: e.side, k: 'fracture', n: e.level },
      };
    case 'solidified':
      return {
        t: 'statut',
        txt: `${name(e.side)} se solidifie (${turns(e.turns)}) : insensible à l'étourdissement`,
        o: { c: e.side, k: 'solide' },
      };
    case 'solidBroken':
      return {
        t: 'statut',
        txt: `La solidification de ${name(e.side)} se brise !`,
        o: { c: e.side, k: 'solide_brise' },
      };
    case 'stunned':
      return {
        t: 'statut',
        txt:
          e.by === 'effect'
            ? `${name(e.side)} est étourdi (${turns(e.turns)}) !`
            : `${name(e.side)} est étourdi${e.turns > 1 ? ` (${e.turns} tours)` : ''} !`,
        o: { c: e.side, k: 'etourdi' },
      };
    case 'stunResisted':
      return {
        t: 'statut',
        txt: `${name(e.side)} résiste à l'étourdissement (${e.chance} % de chances${e.attempts > 1 ? ', ' + e.attempts + ' tentatives' : ''})`,
        o: { c: e.side },
      };
    case 'stunBlockedBySolid':
      return {
        t: 'statut',
        txt: `${name(e.side)} est solidifié : l'étourdissement n'a aucun effet`,
        o: { c: e.side, k: 'solide_bloque' },
      };
    case 'breathed':
      return {
        t: 'souffle',
        txt: `${name(e.side)} crache un souffle ${BREATH_NAMES[e.element]}${e.index > 1 ? ` (souffle n°${e.index})` : ''} !`,
        o: { c: e.target, from: e.side, el: e.element, ...(e.index > 1 ? { n: e.index } : {}) },
      };
    case 'breathDodged':
      return { t: 'esquive', txt: `${name(e.side)} esquive le souffle !`, o: { c: e.side } };
    case 'breathBlocked':
      return { t: 'bloque', txt: `Le souffle de ${name(e.by)} est bloqué`, o: { c: e.side } };

    // ── Missiles and detonation ──
    case 'missileFired':
      return e.returned
        ? {
            t: 'missile',
            txt: `${name(e.from)} renvoie le missile !`,
            o: { c: e.side, from: e.from, n: e.index, tot: e.of, retour: 1 },
          }
        : {
            t: 'missile',
            txt: `${name(e.from)} tire un missile${e.of > 1 ? ` (${e.index}/${e.of})` : ''} !`,
            o: { c: e.side, from: e.from, n: e.index, tot: e.of },
          };
    case 'missileDodged':
      return {
        t: 'esquive',
        txt: `${name(e.side)} esquive le missile : il explose à côté !`,
        o: { c: e.side, k: 'missile_esq' },
      };
    case 'missileBlocked':
      return { t: 'bloque', txt: `Le missile de ${name(e.by)} est bloqué`, o: { c: e.side } };
    case 'detonated': {
      const o = { c: e.side, from: e.from, parts: e.parts };
      switch (e.explosion) {
        case 'detonation':
          return { t: 'detonation', txt: `${BOOM} DÉTONATION sur ${name(e.side)} !`, o };
        case 'missile':
          return {
            t: 'detonation',
            txt: `${BOOM} Le missile explose sur ${name(e.side)} !`,
            o: { ...o, mis: 1 },
          };
        case 'missileBeside':
          return {
            t: 'detonation',
            txt: `${BOOM} Le missile explose à côté de ${name(e.side)} !`,
            o: { ...o, mis: 1, esq: 1 },
          };
        case 'missileReturned':
          return {
            t: 'detonation',
            txt: `${BOOM} Le missile renvoyé explose sur ${name(e.side)} !`,
            o: { ...o, mis: 1 },
          };
      }
      return null;
    }
    case 'statusExploded':
      return {
        t: 'finstatut',
        txt: `${EXPLODED[e.status]} de ${name(e.side)} explose`,
        o: { c: e.side, k: e.status },
      };
    case 'detonationEmpty':
      return {
        t: 'statut',
        txt: `${name(e.side)} n'a aucun statut à faire exploser`,
        o: { c: e.side, k: 'deto_rien' },
      };
    case 'detonationDampened':
      return {
        t: 'statut',
        txt: `${name(e.side)} est solidifié : la détonation est amortie de moitié`,
        o: { c: e.side, k: 'solide_bloque' },
      };
    case 'breathResisted':
      return {
        t: 'statut',
        txt: `${name(e.side)} résiste au souffle (${e.chance} % de chances)`,
        o: { c: e.side },
      };

    // ── Attack effects ──
    case 'attackEffectGranted':
      return {
        t: 'statut',
        txt: `L'attaque de ${name(e.side)} peut maintenant ${ATTACK_EFFECT_VERBS[e.effect]} (${e.chance} %)`,
      };
    case 'executionPrepared':
      return {
        t: 'statut',
        txt: `L'attaque de ${name(e.side)} peut maintenant marquer la cible (${e.chance} %)`,
        o: { c: e.side, k: 'exec_prep' },
      };
    case 'markReceived':
      return {
        t: 'statut',
        txt: `${name(e.side)} reçoit une marque d'exécution (${e.marks}/3)`,
        o: { c: e.side, k: 'marque', n: e.marks },
      };
    case 'marksLost':
      return {
        t: 'finstatut',
        txt: `${name(e.side)} perd ${e.count} marque${e.count > 1 ? 's' : ''} d'exécution (${e.marks}/3)`,
        o: { c: e.side, k: 'marque', n: e.marks },
      };
    case 'executed':
      return {
        t: 'statut',
        txt: `${name(e.side)} est EXÉCUTÉ !`,
        o: { c: e.side, k: 'execution' },
      };

    // ── Swallowing ──
    case 'swallowPrepared':
      return {
        t: 'statut',
        txt: `L'attaque de ${name(e.side)} peut maintenant préparer un avalage`,
        o: { c: e.side, k: 'aval_prep' },
      };
    case 'swallowMarkReceived':
      return {
        t: 'statut',
        txt: `${name(e.side)} reçoit ${e.marks === 1 ? `la fourchette ${FORK}` : `le couteau ${KNIFE}`} (avalage ${e.marks}/2)`,
        o: { c: e.side, k: 'av_marque', n: e.marks },
      };
    case 'swallowFailed':
      return {
        t: 'statut',
        txt: `${name(e.side)} n'a pas assez de PV pour avaler ${name(e.target)} (il faut ${e.ratio} × son ATQ) : les marques tombent`,
        o: { c: e.target, k: 'av_rate' },
      };
    case 'swallowed':
      return {
        t: 'statut',
        txt: `${name(e.side)} AVALE ${name(e.target)} !`,
        o: { c: e.side, k: 'avale', cible: e.target },
      };
    case 'statusesTransferred':
      return {
        t: 'statut',
        txt: `Les statuts de ${name(e.from)} passent à ${name(e.side)}, plus forts (un niveau de plus) !`,
        o: { c: e.side, k: 'av_transfert', from: e.from, ks: e.kinds },
      };
    case 'statusesShared': {
      const list = (ks: readonly string[]) => ks.map((k) => SHARED_NAMES[k] ?? k).join(', ');
      const txt =
        e.mode === 'swap'
          ? e.given.length || e.taken.length
            ? `${name(e.side)} et ${name(e.with)} échangent leurs statuts négatifs${e.given.length ? ` (${list(e.given)} passent à ${name(e.with)})` : ''}${e.taken.length ? ` (${list(e.taken)} passent à ${name(e.side)})` : ''} !`
            : `${name(e.side)} veut échanger les statuts négatifs, mais aucun n'en a`
          : e.mode === 'share'
            ? e.given.length
              ? `${name(e.side)} partage ses statuts négatifs avec ${name(e.with)} (${list(e.given)}) !`
              : `${name(e.side)} n'a aucun statut négatif à partager`
            : e.copied.length
              ? `${name(e.side)} copie les statuts de ${name(e.with)} (${list(e.copied)}) !`
              : `${name(e.with)} n'a aucun statut à copier`;
      return {
        t: 'statut',
        txt,
        o: {
          c: e.side,
          k: 'partage_statuts',
          with: e.with,
          mode: e.mode,
          given: e.given,
          taken: e.taken,
          copied: e.copied,
        },
      };
    }
    case 'gagged':
      return {
        t: 'statut',
        txt: `${name(e.side)} est piégé par un gag${e.stacked ? ' (encore plus longtemps)' : ''} : marteau ${e.hammer} %, TNT ${e.tnt} %, peau de banane ${e.banana} % (${turns(e.turns)}) !`,
        o: { c: e.side, k: 'gag' },
      };
    case 'summoned':
      return {
        t: 'statut',
        txt:
          e.hp > 0
            ? `${name(e.side)} invoque ${SUMMON_NAMES[e.kind]} (${e.kind === 'support' ? `soigne ${e.power} PV par tour` : e.kind === 'protector' ? 'protège son maître' : `${e.atq} ATQ`}, ${e.hp} PV${e.turns > 0 ? `, ${turns(e.turns)}` : ''})`
            : `${name(e.side)} invoque ${SUMMON_NAMES[e.kind]} (${SUMMON_POWER[e.kind](e.power)}${e.kind === 'protector' ? '' : `, ${turns(e.turns)}`})`,
        o: {
          c: e.side,
          k: 'invocation',
          id: e.uid,
          s: e.kind,
          nom: e.name,
          n: e.power,
          tours: e.turns,
          // not atq / pv: the line's fighter bars (atq, pv, max) would overwrite them
          catq: e.atq,
          cpv: e.hp,
        },
      };
    case 'transformed':
      return {
        t: 'statut',
        txt: e.back
          ? `${name(e.side)} reprend sa forme d'origine`
          : e.dying
            ? `Au lieu de tomber, la carte se transforme ! ${e.name} entre en scène (${e.atq} ATQ, ${e.hp}/${e.maxHp} PV)`
            : `Transformation ! ${e.name} entre en scène (${e.atq} ATQ, ${e.hp}/${e.maxHp} PV)`,
        o: {
          c: e.side,
          k: 'transformation',
          id: e.form,
          nom: e.name,
          img: e.image,
          anim: e.anim,
          ...(e.dying ? { mort: 1 } : {}),
        },
      };
    case 'itemWorn':
      return {
        t: 'statut',
        txt: `${name(e.side)} ${e.forged ? 'forge et ' : ''}s'équipe ${e.slot === 'arme' ? (e.val > 0 ? `d'une arme (+${e.val} ATQ${e.uses > 0 ? `, ${e.uses} attaques` : ''})` : "d'une arme") : e.val > 0 ? `d'une protection (${e.val})` : "d'une protection"}${e.replaced ? ", qui remplace l'ancienne" : ''}`,
        o: {
          c: e.side,
          k: 'equipement',
          s: e.slot,
          nom: e.name,
          img: e.image,
          coul: e.color,
          rar: e.rarity,
          n: e.val,
          tours: e.uses,
          f: e.forged ? 1 : 0,
        },
      };
    case 'itemAbsorbed':
      return {
        t: 'statut',
        txt: `${name(e.side)}, arme vivante, absorbe ${e.slot === 'arme' ? "l'arme" : 'la protection'} : +${e.gain} ${e.slot === 'arme' ? 'ATQ' : 'PV'}`,
        o: { c: e.side, k: 'equipement_absorbee', s: e.slot, n: e.gain },
      };
    case 'equipmentAbsorbed':
      return {
        t: 'bloque',
        txt: `La protection de ${name(e.side)} encaisse ${e.amount} dégâts (reste ${e.left})`,
        o: { c: e.side, k: 'equipement_absorbe', n: e.amount, reste: e.left },
      };
    case 'equipmentBroken':
      return {
        t: 'finstatut',
        txt: `${e.slot === 'arme' ? "L'arme" : 'La protection'} de ${name(e.side)} ${e.reason === 'destroyed' ? 'est brisée' : e.reason === 'used' ? 'est usée et se brise' : 'cède'}`,
        o: { c: e.side, k: 'equipement_fin', s: e.slot, r: e.reason },
      };
    case 'equipmentStolen':
      return {
        t: 'statut',
        txt: `${name(e.side)} vole ${e.slot === 'arme' ? "l'arme" : 'la protection'} de ${name(e.from)}`,
        o: { c: e.side, k: 'equipement_vol', s: e.slot, de: e.from },
      };
    case 'equipmentForged':
      return {
        t: 'statut',
        txt: `${name(e.side)} forge ${e.slot === 'arme' ? 'son arme' : 'sa protection'} : ${e.from} → ${e.to} (forge ${e.level}/${e.max})`,
        o: { c: e.side, k: 'equipement_forge', s: e.slot, n: e.to, de: e.from },
      };
    case 'summonLightning':
      return {
        t: 'statut',
        txt:
          e.result === 'charged'
            ? `L'éclair rebondit sur la créature de ${name(e.side)} et la charge`
            : `L'éclair frappe la créature déjà chargée de ${name(e.side)}`,
        o: { c: e.side, k: 'invocation_foudre', id: e.uid, r: e.result },
      };
    case 'summonStatus':
      return {
        t: 'statut',
        txt: `La créature de ${name(e.side)} subit ${CREATURE_STATUS_NAMES[e.status]} (niveau ${['I', 'II', 'III'][e.level - 1] ?? e.level}, ${turns(e.turns)})`,
        o: {
          c: e.side,
          k: 'invocation_statut',
          id: e.uid,
          s: e.status,
          n: e.level,
          tours: e.turns,
        },
      };
    case 'summonHurt':
      return {
        t: 'degats',
        txt: `La créature de ${name(e.side)} perd ${e.amount} PV (reste ${e.left})`,
        o: { c: e.side, k: 'invocation_blessee', id: e.uid, n: e.amount, reste: e.left },
      };
    case 'summonRefused':
      return {
        t: 'statut',
        txt: `${name(e.side)} ne peut pas invoquer une créature de plus`,
        o: { c: e.side, k: 'invocation_refusee', s: e.kind },
      };
    case 'summonActed':
      return {
        t: e.kind === 'support' ? 'statut' : 'degats',
        txt:
          e.kind === 'support'
            ? `La créature de ${name(e.side)} le soigne`
            : `La créature de ${name(e.side)} attaque : ${e.amount} dégâts`,
        // c: the creature's side (its owner); cible: the fighter its blow reached, if it did
        o: {
          c: e.side,
          k: 'invocation_action',
          id: e.uid,
          s: e.kind,
          n: e.amount,
          ...(e.struck ? { cible: e.side === 0 ? 1 : 0 } : {}),
        },
      };
    case 'summonSkipped':
      return {
        t: 'statut',
        txt: `La créature de ${name(e.side)} ${e.reason === 'frost' ? 'est prise dans la glace' : 'est étourdie'} et n'agit pas`,
        o: { c: e.side, k: 'invocation_bloquee', id: e.uid, r: e.reason },
      };
    case 'summonAbsorbed':
      return {
        t: 'bloque',
        txt: `La créature protectrice de ${name(e.side)} encaisse ${e.amount} dégâts (reste ${e.left})`,
        o: { c: e.side, k: 'invocation_absorbe', id: e.uid, n: e.amount, reste: e.left },
      };
    case 'summonEnded':
      return {
        t: 'finstatut',
        txt: `La créature de ${name(e.side)} ${SUMMON_ENDS[e.reason]}`,
        o: { c: e.side, k: 'invocation_fin', id: e.uid, r: e.reason },
      };
    case 'summonSacrificed':
      return {
        t: 'statut',
        txt: `${name(e.side)} sacrifie sa créature${e.mode === 'puissance' ? ` : +${e.amount} % sur son prochain coup` : e.mode === 'soin' ? '' : ' pour se purifier'}`,
        o: { c: e.side, k: 'invocation_sacrifice', id: e.uid, m: e.mode, n: e.amount },
      };
    case 'charmed':
      return {
        t: 'statut',
        txt: `${name(e.side)} est charmé${e.stacked ? ' encore plus longtemps' : ''} (${turns(e.turns)}) : il n'ose plus frapper de toutes ses forces`,
        o: { c: e.side, k: 'charme', n: e.turns, st: e.stacked ? 1 : 0 },
      };
    case 'charmResisted':
      return {
        t: 'statut',
        txt: `${name(e.side)} résiste au charme de ${name(e.by)} !`,
        o: { c: e.side, k: 'charme_rate', by: e.by },
      };
    case 'charmBroken':
      return {
        t: 'finstatut',
        txt: `La rage de ${name(e.side)} brise le charme !`,
        o: { c: e.side, k: 'charme' },
      };
    case 'charmHeld':
      return {
        t: 'statut',
        txt: `CHARMÉ ! ${name(e.side)} n'ose pas frapper ${name(e.target)} : ${e.pct} % de son coup (${e.before} → ${e.after})`,
        o: { c: e.side, k: 'charme_coup', cible: e.target, p: e.pct, n: e.after },
      };
    case 'skinGained':
      return {
        t: 'statut',
        txt: `${name(e.side)} se couvre d'une ${SKIN_NAMES[e.status]} (${e.chance} % par coup reçu${e.turns ? `, ${turns(e.turns)}` : ''}) : qui la touche le paie !`,
        o: { c: e.side, k: 'peau', s: e.status, n: e.turns },
      };
    case 'skinContact':
      return {
        t: 'statut',
        txt: `CONTACT ! ${name(e.attacker)} touche ${theSkin(e.status)} de ${name(e.side)}`,
        o: { c: e.side, k: 'peau_contact', s: e.status, to: e.attacker },
      };
    case 'skinEnded':
      return {
        t: 'finstatut',
        txt: `${TheSkin(e.status)} de ${name(e.side)} tombe`,
        o: { c: e.side, k: 'peau', s: e.status },
      };
    case 'gagSprung':
      return {
        t: 'statut',
        txt: {
          marteau: `GAG ! Un marteau géant s'abat sur ${name(e.side)} au lieu de son attaque !`,
          tnt: `GAG ! Une TNT explose sous ${name(e.side)} : son ultime part en fumée !`,
          banane: `GAG ! ${name(e.side)} esquive… et glisse sur une peau de banane !`,
          enclume: `GAG ! ${name(e.side)} bloque… et une enclume lui tombe dessus !`,
        }[e.gag],
        o: { c: e.side, k: `gag_${e.gag}` },
      };
    case 'distorted': {
      const list = (ks: readonly string[]) => ks.map((k) => SHARED_NAMES[k] ?? k).join(', ');
      const parts = [
        e.turned.length ? `${list(e.turned)} se retournent contre lui` : '',
        e.weakened.length ? `${list(e.weakened)} perdent ${e.loss} %` : '',
        e.removed.length ? `${list(e.removed)} disparaissent` : '',
      ].filter(Boolean);
      return {
        t: 'statut',
        txt: parts.length
          ? `${name(e.by)} déforme la réalité de ${name(e.side)} : ${parts.join(' ; ')} !`
          : `${name(e.by)} tente une distorsion, mais ${name(e.side)} n'a aucun bonus à déformer`,
        o: {
          c: e.side,
          k: 'distorsion',
          by: e.by,
          loss: e.loss,
          turned: e.turned,
          weakened: e.weakened,
          removed: e.removed,
        },
      };
    }
    case 'statusLostToSwallower':
      return {
        t: 'finstatut',
        txt: `${name(e.side)} perd son statut (${e.status})`,
        o: { c: e.side, k: e.status },
      };
    case 'spatOut':
      return {
        t: 'statut',
        txt: `${name(e.side)} recrache ${name(e.target)} !`,
        o: { c: e.side, k: 'recrache', cible: e.target },
      };
    case 'digestionStarted':
      return {
        t: 'statut',
        txt: `${name(e.side)} digère : il n'attaquera pas pendant ${turns(e.turns)}`,
        o: { c: e.side, k: 'digere_debut' },
      };

    // ── Transcendence ──
    case 'transcendenceArmed':
      return {
        t: 'statut',
        txt: `${name(e.side)} porte la Transcendance : elle transcendera au début de son tour ${e.turn}`,
        o: { c: e.side, k: 'transc_prep' },
      };
    case 'transcendenceLost':
      return {
        t: 'finstatut',
        txt: `${name(e.side)} perd la Transcendance`,
        o: { c: e.side, k: 'transc_prep' },
      };
    // ── Programming ──
    case 'programmed':
      return {
        t: 'statut',
        txt: `${name(e.side)} se programme : ${e.what === 'p' ? 'passif' : 'ultime'} « ${programLabel(e.label, e.effectType, e.drawn)} » (en attente)`,
        o: {
          c: e.side,
          k: 'prog',
          quoi: e.what,
          n: e.n,
          lib: programLabel(e.label, e.effectType, e.drawn),
          ...(e.drawn?.pool === 'modules' ? { m: e.drawn.key } : {}),
        },
      };
    case 'stunnedCannot':
      return {
        t: 'statut',
        txt: `${name(e.side)} est étourdi : ${e.what === 'dodge' ? "impossible d'esquiver" : e.what === 'riposte' ? 'pas de riposte' : 'pas de contre-attaque'}`,
        o: { c: e.side, k: 'etourdi_bloque', quoi: e.what },
      };
    case 'programmingActivated':
      return {
        t: 'statut',
        txt: `${name(e.side)} : PROGRAMMATION ACTIVE !`,
        o: { c: e.side, k: 'prog_act' },
      };
    case 'programmedPassivesAwake': {
      const n = e.count;
      return {
        t: 'statut',
        txt: `${n} passif${n > 1 ? 's' : ''} programmé${n > 1 ? 's' : ''} de ${name(e.side)} ${n > 1 ? "s'activent" : "s'active"}`,
        o: { c: e.side, k: 'prog_on' },
      };
    }
    case 'programmedUltimateInstalled': {
      const u = `${e.uses} utilisation${e.uses > 1 ? 's' : ''}`;
      const d = `${e.delay} tour${e.delay > 1 ? 's' : ''} entre deux`;
      return {
        t: 'statut',
        txt: `Ultime programmé de ${name(e.side)} installé : « ${programLabel(e.label, e.effectType, e.drawn)} », ${programTrigger(e.trigger, e.x)} (${u}, ${d})`,
        o: { c: e.side, k: 'prog_ult_pret', n: e.n, reste: e.uses },
      };
    }
    case 'programmedUltimate':
      return {
        t: 'ultime',
        txt: `ULTIME programmé de ${name(e.side)} : ${programLabel(e.label, e.effectType, e.drawn)} !`,
        o: { c: e.side, k: 'prog_ult', n: e.n, reste: e.left },
      };

    // ── Headshot, targeting ──
    case 'headshot':
      return {
        t: 'statut',
        txt: `HEADSHOT de ${name(e.side)} : +${e.bonus} dégâts${e.forced ? ' (cible verrouillée)' : ''} !`,
        o: { c: e.side, k: 'headshot', cible: e.target, n: e.bonus },
      };
    case 'criticalHit':
      return {
        t: 'statut',
        txt: `COUP CRITIQUE de ${name(e.side)} : +${e.bonus} dégâts !`,
        o: { c: e.side, k: 'critique', cible: e.target, n: e.bonus },
      };
    case 'updraft':
      return {
        t: 'statut',
        txt: `Courant ascendant : le critique de ${name(e.side)} s'envole (+${e.amplified} dégâts), puissance critique ${fr(e.power)} % (×${e.stacks}, ${turns(e.turns)})`,
        o: { c: e.side, k: 'courant', n: e.amplified, s: e.stacks, v: e.power },
      };
    case 'updraftEnded':
      return {
        t: 'finstatut',
        txt: `Le courant ascendant de ${name(e.side)} retombe`,
        o: { c: e.side, k: 'courant' },
      };
    case 'bladesLaid':
      return {
        t: 'statut',
        txt: `${e.blades} lame${e.blades > 1 ? 's' : ''} d'air se plante${e.blades > 1 ? 'nt' : ''} dans ${name(e.side)} (${e.blades} × ${fr(e.damage)} dégâts dans ${turns(e.turns)})${e.packets > 1 ? ` : ${e.packets} vagues en attente` : ''}`,
        o: { c: e.side, k: 'lames', n: e.blades, v: e.damage, s: e.turns },
      };
    case 'bladesStruck':
      return {
        t: e.dodged ? 'esquive' : 'statut',
        txt: e.dodged
          ? `${name(e.side)} esquive les lames d'air !`
          : `CISAILLEMENT ! ${e.blades} lame${e.blades > 1 ? 's' : ''} d'air frappe${e.blades > 1 ? 'nt' : ''} ${name(e.side)}`,
        o: { c: e.side, k: e.dodged ? 'lames_esquivees' : 'cisaillement', n: e.total },
      };
    case 'lightningMarked':
      return {
        t: 'statut',
        txt:
          e.level >= 2
            ? `La marque de foudre de ${name(e.side)} passe au niveau II : l'éclair rebondit !`
            : `${name(e.side)} porte la marque de foudre (niveau I : son prochain coup reçu est amplifié)`,
        o: { c: e.side, k: 'foudre', n: e.level },
      };
    case 'lightningStruck':
      return {
        t: 'statut',
        txt: `La foudre frappe ${name(e.target)} : +${e.bonus} dégâts !`,
        o: { c: e.side, k: 'foudre_coup', cible: e.target, n: e.bonus },
      };
    case 'lightningBounced':
      return {
        t: 'statut',
        txt:
          e.result === 'empty'
            ? `L'éclair rebondit vers ${e.slot === 'magie' ? 'la magie' : 'le piège'} de ${name(e.side)}, mais il n'y a rien à frapper`
            : e.result === 'charged'
              ? `L'éclair charge ${e.slot === 'magie' ? 'la magie' : 'le piège'} de ${name(e.side)}`
              : `L'éclair frappe ${e.slot === 'magie' ? 'la magie' : 'le piège'} déjà chargé${e.slot === 'magie' ? 'e' : ''} de ${name(e.side)} : détruit${e.slot === 'magie' ? 'e' : ''} !`,
        o: { c: e.side, k: 'foudre_rebond', s: e.slot, r: e.result },
      };
    case 'lightningFaded':
      return {
        t: 'finstatut',
        txt: `La marque de foudre de ${name(e.side)} s'éteint`,
        o: { c: e.side, k: 'foudre' },
      };
    case 'blazeStarted':
      return {
        t: 'statut',
        txt: e.again
          ? `${name(e.side)} s'embrase de nouveau (${turns(e.turns)}) !`
          : `${name(e.side)} s'embrase : ATQ +${fr(e.atqPct)} %, chaque coup brûle (brûlure ${lvl(e.burnLevel)}, ${turns(e.burnTurns)}), et se calcine (${turns(e.turns)}) !`,
        o: { c: e.side, k: 'embrasement', n: e.turns, v: e.atqPct },
      };
    case 'furyGiven':
      return {
        t: 'statut',
        txt: `${name(e.side)} entre en fureur incandescente : chaque PV perdu le rend plus fort !`,
        o: { c: e.side, k: 'fureur', n: 0 },
      };
    case 'furyChanged':
      return {
        t: 'statut',
        txt: e.up
          ? `La fureur de ${name(e.side)} monte : ATQ +${fr(e.pct)} % !`
          : e.pct > 0
            ? `La fureur de ${name(e.side)} retombe : ATQ +${fr(e.pct)} %`
            : `La fureur de ${name(e.side)} s'apaise`,
        o: { c: e.side, k: 'fureur', n: e.pct, up: e.up ? 1 : 0 },
      };
    case 'leechGiven':
      return {
        t: 'statut',
        txt: `${name(e.side)} devient une sangsue toxique (${turns(e.turns)}) : chaque tic de poison de l'adversaire le soigne !`,
        o: { c: e.side, k: 'sangsue' },
      };
    case 'leechEnded':
      return {
        t: 'finstatut',
        txt: `La sangsue toxique de ${name(e.side)} se détache`,
        o: { c: e.side, k: 'sangsue' },
      };
    case 'poisonLeeched':
      return {
        t: 'statut',
        txt: `Sangsue toxique : ${name(e.side)} aspire ${fr(e.pct)} % du poison de ${name(e.target)}`,
        o: { c: e.side, k: 'sangsue_soin', cible: e.target, n: e.amount },
      };
    case 'venomInjected':
      return {
        t: 'statut',
        txt:
          e.result === 'burst'
            ? `INJECTION VIRULENTE ! ${name(e.side)} injecte son venin à ${name(e.target)}, déjà au poison III : le venin explose !`
            : `INJECTION VIRULENTE ! ${name(e.side)} injecte son venin à ${name(e.target)}`,
        o: { c: e.target, k: 'injection', by: e.side, r: e.result },
      };
    case 'overloaded':
      return {
        t: 'statut',
        txt: e.again
          ? `${name(e.side)} se surcharge de nouveau (${turns(e.turns)}) !`
          : `SURCHARGE ! ${name(e.side)} s'électrocute : ATQ −${fr(e.atqPct)} %, ${fr(e.chainPct)} % de chances d'enchaîner (jusqu'à ${e.strikes} coups), chaque coup pose la foudre (${turns(e.turns)})`,
        o: { c: e.side, k: 'surcharge', n: e.turns },
      };
    case 'overloadEnded':
      return {
        t: 'finstatut',
        txt: `La surcharge de ${name(e.side)} retombe`,
        o: { c: e.side, k: 'surcharge' },
      };
    case 'voltCharged':
      return {
        t: 'statut',
        txt: e.full
          ? `L'accumulateur de ${name(e.side)} est plein (${e.charges}/${e.need}) : sa prochaine attaque est chargée !`
          : `${name(e.side)} accumule une charge (${e.charges}/${e.need})`,
        o: { c: e.side, k: 'volt', n: e.charges, plein: e.full ? 1 : 0 },
      };
    case 'discharged':
      return {
        t: 'statut',
        txt: `DÉCHARGE ! L'attaque de ${name(e.side)} fait +${fr(e.pct)} % de dégâts`,
        o: { c: e.side, k: 'decharge' },
      };
    case 'embraceGiven':
      return {
        t: 'statut',
        txt: `${name(e.side)} resserre son étreinte maudite : chaque attaque de l'adversaire maudit lui coûte de l'ATQ !`,
        o: { c: e.side, k: 'etreinte' },
      };
    case 'willBroken':
      return {
        t: 'statut',
        txt:
          e.lost > 0
            ? `BRISURE DE VOLONTÉ ! ${name(e.target)} a perdu ${e.lost} ATQ aux malédictions : ${name(e.side)} le brise (${e.amount} dégâts)`
            : `Brisure de volonté : ${name(e.target)} n'a rien perdu aux malédictions, rien à briser`,
        o: { c: e.target, k: 'brisure', by: e.side },
      };
    case 'targetLocked':
      return {
        t: 'statut',
        txt: `VERROUILLAGE TOTAL ! ${name(e.side)} est verrouillé : les ${e.uses} prochains coups de ${name(e.by)} sont des headshots`,
        o: { c: e.side, k: 'cible', by: e.by, n: e.uses },
      };
    case 'targetKept':
      return {
        t: 'statut',
        txt: `Visée maintenue : ${name(e.by)} garde ${name(e.side)} dans son viseur !`,
        o: { c: e.side, k: 'visee', by: e.by },
      };
    case 'blazeEnded':
      return {
        t: 'finstatut',
        txt:
          e.by === 'ice'
            ? `La glace éteint l'embrasement de ${name(e.side)} !`
            : e.by === 'water'
              ? `L'eau éteint l'embrasement de ${name(e.side)} !`
              : `L'embrasement de ${name(e.side)} s'éteint`,
        o: { c: e.side, k: 'embrasement', s: e.by },
      };
    case 'targeted':
      return {
        t: 'statut',
        txt: `${name(e.by)} prend ${name(e.side)} pour cible (${turns(e.turns)}) : ses coups seront des headshots${e.consume ? ' (la marque saute au premier)' : ''}`,
        o: { c: e.side, k: 'cible', from: e.by, n: e.turns },
      };
    case 'targetMissed':
      return {
        t: 'statut',
        txt: `${name(e.by)} manque sa cible`,
        o: { c: e.side, k: 'cible_rate', from: e.by },
      };
    case 'targetEnded':
      return {
        t: 'finstatut',
        txt: `${name(e.side)} n'est plus ciblé`,
        o: { c: e.side, k: 'cible' },
      };

    // ── Mist ──
    case 'mistRaised':
      return {
        t: 'statut',
        txt:
          e.level >= 2
            ? `La brume de ${name(e.side)} tourbillonne : vent tourné (le prochain statut sera renvoyé, ${turns(e.turns)})`
            : `${name(e.side)} s'entoure de brume : protégé des statuts négatifs (${turns(e.turns)})`,
        o: { c: e.side, k: 'brume', n: e.level },
      };
    case 'mistMissed':
      return {
        t: 'statut',
        txt: `La brume de ${name(e.side)} ne prend pas`,
        o: { c: e.side, k: 'brume_rate' },
      };
    case 'mistBlocked':
      return {
        t: 'statut',
        txt: `La brume protège ${name(e.side)} : ${MISTED_ART[e.status]} se dissipe !`,
        o: { c: e.side, k: 'brume_bloque', s: e.status },
      };
    case 'mistReturned':
      return {
        t: 'statut',
        txt: `Vent tourné ! La brume de ${name(e.side)} renvoie ${MISTED_ART[e.status]} à ${name(e.to)}`,
        o: { c: e.side, k: 'brume_renvoi', to: e.to, s: e.status },
      };
    case 'mistFaded':
      return {
        t: 'finstatut',
        txt: `La brume de ${name(e.side)} se dissipe`,
        o: { c: e.side, k: 'brume' },
      };

    // ── Parasitic link ──
    case 'parasiteLinked':
      return {
        t: 'statut',
        txt: e.stacked
          ? `Un lien parasitaire de plus s'accroche à ${name(e.side)} (${e.links} liens) : encore ${e.pct} % de ses soins iront à ${name(e.to)} (${turns(e.turns)})`
          : `Un lien parasitaire s'accroche à ${name(e.side)} : ${e.pct} % de ses soins iront à ${name(e.to)} (${turns(e.turns)})`,
        o: { c: e.side, k: 'lien', to: e.to, n: e.turns, nb: e.links },
      };
    case 'parasiteFed':
      return {
        t: 'statut',
        txt: `${e.links > 1 ? `Les ${e.links} liens parasitaires détournent` : 'Le lien parasitaire détourne'} ${e.amount} PV de soin de ${name(e.side)} vers ${name(e.to)}`,
        o: { c: e.side, k: 'lien_soin', to: e.to, n: e.amount, nb: e.links },
      };
    case 'parasiteEnded':
      return {
        t: 'finstatut',
        txt: e.links
          ? `Un lien parasitaire de ${name(e.side)} se détache (encore ${e.links})`
          : `Le lien parasitaire de ${name(e.side)} se détache`,
        o: { c: e.side, k: 'lien', nb: e.links },
      };

    // ── Insect mutation, molt ──
    case 'mutated':
      return {
        t: 'statut',
        txt: `${name(e.side)} MUTE (niveau ${['I', 'II', 'III'][e.level - 1]}) !`,
        o: { c: e.side, k: 'mutation', niv: e.level },
      };
    case 'moltStarted':
      return {
        t: 'statut',
        txt: `${name(e.side)} entre en mue : elle aura lieu dans ${turns(e.turns)}`,
        o: { c: e.side, k: 'mue_debut', n: e.turns },
      };
    case 'molted':
      return {
        t: 'statut',
        txt: `${name(e.side)} MUE${e.instant ? ' instantanément' : ''} : statuts et marques retirés !`,
        o: { c: e.side, k: 'mue' },
      };
    case 'defenseChanged': {
      const d = e.delta;
      if (d === 0) return null;
      return {
        t: 'stat',
        txt: `${e.kind === 'block' ? 'Chance de blocage' : 'Réduction des dégâts'} de ${name(e.side)} +${d} %`,
        o: { c: e.side, k: 'defense', s: e.kind, d },
      };
    }

    case 'reductionGranted':
      return {
        t: 'statut',
        txt: `${name(e.side)} se protège : ${e.chance < 100 ? `${e.chance} % de chances de réduire` : 'réduit'} les dégâts reçus de ${e.value}${e.points ? '' : ' %'}${e.turns ? ` (${turns(e.turns)})` : ''}`,
        o: { c: e.side, k: 'garde', n: e.value },
      };
    case 'reductionEnded':
      return {
        t: 'finstatut',
        txt: `La protection de ${name(e.side)} se dissipe`,
        o: { c: e.side, k: 'garde' },
      };

    case 'transcended':
      return {
        t: 'statut',
        txt: `${name(e.side)} TRANSCENDE (niveau ${['I', 'II', 'III'][e.level - 1]}) : vol de vie ${e.lifeSteal} %`,
        o: { c: e.side, k: 'transc', niv: e.level },
      };
  }
}
