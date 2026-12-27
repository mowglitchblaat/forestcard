// Domain events: what happens during a combat, as typed facts. No text: the French journal is a
// projection of these events (packages/journal). Rules (docs/adr/0001-un-moteur-des-evenements-une-projection.md):
//   1. no free text in an event: a variant of a sentence is a distinct type or an enumerated field;
//   2. an event carries facts, not wording (`stacked: true`, never `suffix: ' encore plus'`);
//   3. a consumer reads the CombatView only during the onEvent call, without keeping it;
//   4. a missing field shows up in the iso run: the projected text diverges.
//
// `side` is the index (0 or 1) of the card the event is about. Amounts that come straight from card
// data keep their raw value (`Num`): the journal prints them as the legacy engine did.

import type { StatusBadge } from './combat/badges.ts';
import type { Card, Num } from './model/card.ts';

export type SideIndex = number;

// Why a control ends (mechanics/threads.ts).
export type ControlEndReason = 'defeated' | 'unpaid' | 'end';

// Read-only view of the combat, valid during the onEvent call only.
export type SideView = {
  readonly pseudo: string;
  readonly dos: string | null;
  readonly fighter: Card;
  readonly magic: Card;
  readonly trap: Card;
  readonly hp: number;
  readonly maxHp: number;
  readonly atq: number;
  // Temporary damage boosts of the card's strikes, for the live ATQ shown during a combat:
  // bonus of its strikes (sum of its rages, and its blaze; 0 without) and double damages (double_degats) still running (they
  // stack: strikes × 2 ** doublings).
  readonly rage: number;
  readonly doublings: number;
  // The statuses it carries, one badge each (combat/badges.ts), for the overlay.
  readonly statuses: readonly StatusBadge[];
};
export type CombatView = { readonly round: number; readonly sides: readonly SideView[] };

// The terrains (mechanics/terrain.ts).
export type Terrain =
  | 'orage'
  | 'essaim'
  | 'foret'
  | 'cathedrale'
  | 'lune'
  | 'sakura'
  | 'grimoire'
  | 'theatre'
  | 'fournaise';

export type StatusKind =
  | 'curse'
  | 'bleed'
  | 'poison'
  | 'burn'
  | 'frost'
  | 'knell'
  | 'fracture'
  | 'stun'
  | 'rage'
  | 'fatigue'
  | 'solid'
  | 'contamination'
  | 'weakness'
  | 'gag'
  | 'charm';

// A negative status a mist takes (mechanics/mist.ts).
export type MistedStatus =
  | 'curse'
  | 'bleed'
  | 'poison'
  | 'burn'
  | 'frost'
  | 'knell'
  | 'fracture'
  | 'stun'
  | 'fatigue'
  | 'parasite'
  | 'rooting'
  | 'contamination'
  | 'gag'
  | 'charm';

// The status a skin lays on whoever touches it (mechanics/skin.ts, SKIN_STATUSES).
export type SkinStatus =
  | 'brulure'
  | 'saignement'
  | 'gel'
  | 'poison'
  | 'malediction'
  | 'fracture'
  | 'foudre';

// A strike whose bonus depends on the target's HP (mechanics/scaling-strikes.ts).
export type ScalingKind = 'fauche' | 'laser';

// A status a living weapon is immune to (mechanics/living-weapon.ts).
export type LivingWeaponImmunity = 'bleed' | 'poison' | 'frost' | 'lightning';

// Why natures change a damage (mechanics/nature.ts, natureFelt): the target's weakness or
// resistance, the dealer's prey, the dealer's natural strength (bonus), an executioner's passive.
export type NatureRole = 'weakness' | 'resistance' | 'prey' | 'strength' | 'executioner';
// A nature at work: the fighter (side) that has it, its key and name.
export type NatureAtWork = { side: SideIndex; key: string; name: string };
// A hunter's nature and the prey's (natureRivalry).
export type NaturePrey = {
  hunter: SideIndex;
  prey: SideIndex;
  key: string;
  name: string;
  preyKey: string;
  preyName: string;
};

// What a fighter's nature keeps off it (mechanics/nature.ts).
export type NatureImmunity =
  | 'bleed'
  | 'poison'
  | 'burn'
  | 'frost'
  | 'lightning'
  | 'charm'
  | 'curse'
  | 'fatigue'
  | 'knell'
  | 'execution'
  | 'avoidDeath'
  | 'stun'
  | 'fracture';

// A status removed by a purification, or moved away by a swallow (legacy keys, shown as such).
export type DispelledStatus =
  | 'poison'
  | 'brulure'
  | 'malediction'
  | 'saignement'
  | 'gel'
  | 'glas'
  | 'fatigue'
  | 'fracture'
  | 'enracinement'
  | 'contamination'
  | 'foudre'
  | 'gag'
  | 'charme'
  | 'annule';

// A positive status copied from the opponent (mechanics/status-sharing.ts).
export type CopiedStatus =
  | 'renvoi'
  | 'reduction'
  | 'double'
  | 'rage'
  | 'esquive'
  | 'brume'
  | 'insensible';

// Why an attack, max HP or ATQ changed.
export type StatCause =
  | 'effect' // atq_mod / pv_mod: signed amount
  | 'calcination' // max HP burnt away by a burn tick
  | 'growth' // atq_tours / pv_tours passives
  | 'transcendence'
  | 'fatigue' // loss when a fatigue starts or grows
  | 'fatigueRemoved' // a magic fatigue undone
  | 'fatigueEnded'
  | 'fatigueLifted' // by a purification
  | 'curseTick' // loss on a curse tick
  | 'curseFading' // a curse loss coming back
  | 'curseLifted' // by a purification
  | 'curseRemoved' // the magic that laid it is gone
  | 'statusesLeft' // statuses moved to the swallower
  | 'mutation' // insect mutation, level I
  | 'molt' // a molt: ATQ and max HP lost
  | 'reaction' // reaction passive: a stat grows when the card takes damage or a status
  | 'backlash' // tired by its dodge return (mechanics/dodge-return.ts)
  | 'backlashEnded'
  | 'curseEmbrace'; // cursed embrace: the attacker's curses take more ATQ (mechanics/curse.ts)

export type DamageCause =
  | 'direct'
  | 'dodgeReturn' // the damage it dodged, given back (mechanics/dodge-return.ts)
  | 'selfDestruct' // a machine's self-destruct, at its death (mechanics/self-destruct.ts)
  | 'lifeSteal'
  | 'breath'
  | 'poison'
  | 'burn'
  | 'bleed'
  | 'selfFracture'
  | 'gag' // a gag played on the gagged card (mechanics/gag.ts)
  | 'attack'
  | 'reflect'
  | 'execution'
  | 'chew'
  | 'delayed'
  | 'detonation' // a detonation's explosion
  | 'missile' // a missile's explosion
  | 'blast' // a share of an explosion, on the cards around it
  | 'missileReturned' // a reflected missile exploding on its shooter
  | 'shatter' // the ice of a frost shattering (glaciation, or a fracture)
  | 'thermalShock' // fire on ice: a burn laid on a frozen card
  | 'storm' // a bolt of the storm (mechanics/storm.ts)
  | 'fauche' // a scythe strike, as an effect (mechanics/scaling-strikes.ts)
  | 'laser' // a laser shot, as an effect (mechanics/scaling-strikes.ts)
  | 'thorns' // a thorny rooting: the rooted card's own strike hurts it
  | 'seismic' // a seismic counter-strike (mechanics/earth.ts)
  | 'blades' // air blades striking (mechanics/blades.ts)
  | 'venom' // a virulent injection on a level III poison (mechanics/venom.ts)
  | 'overload' // an overload: the card electrocutes itself (mechanics/overload.ts)
  | 'willBreak' // a will break (mechanics/curse.ts)
  | 'knell' // the knell takes the card
  | 'purification'; // a purification hurts its nature (mechanics/nature.ts)

export type CannotAttackReason =
  | 'mouthFull'
  | 'swallowed'
  | 'digesting'
  | 'asleep' // after its dodge return (mechanics/dodge-return.ts)
  | 'stunned'
  | 'frozen'
  | 'glaciation'; // frost level 3: caught in the ice

// Keys of the random effect pool (randomEffect in simulate.ts).
export type RandomEffectKey =
  | 'atqUp'
  | 'atqDown'
  | 'maxHpUp'
  | 'maxHpDown'
  | 'heal'
  | 'directDamage'
  | 'lifeSteal'
  | 'attackCancelled'
  | 'doubleDamage'
  | 'reflect'
  | 'trapImmunity'
  | 'delayedDamage'
  | 'swapAtq'
  | 'swapHp'
  | 'swapAll'
  | 'swapAtqHp'
  | 'poison'
  | 'burn'
  | 'stun'
  | 'curse'
  | 'bleed'
  | 'breath'
  | 'executionAttack'
  | 'executionMarks'
  | 'transcendence'
  | 'solidification'
  | 'frost'
  | 'fracture'
  | 'fatigue'
  | 'rage'
  | 'purification'
  | 'regen'
  | 'dodgeUp'
  | 'stealUltimate'
  | 'copyUltimate'
  | 'resetUltimate'
  | 'cancelMagic'
  | 'destroyMagic'
  | 'destroyTrap'
  | 'stealMagic'
  | 'stealTrap'
  | 'revive'
  | 'attackBleed'
  | 'attackFrost'
  | 'attackChain';

// Keys of the random passive pool (randomPassivePool, for a programming without a list).
export type RandomPassiveKey =
  | 'dodge'
  | 'lifeSteal'
  | 'burn'
  | 'poison'
  | 'bleed'
  | 'curse'
  | 'stun'
  | 'multiStrike'
  | 'chain'
  | 'damageReduction'
  | 'reflect'
  | 'regen'
  | 'atqRise'
  | 'detonation';

// What a programming without a list drew: a passive of the passive pool, or an ultimate of the
// random effect pool. The journal names it from the key.
// The triggers a programmed ultimate can draw (mechanics/programming.ts): keys of the ultimate's
// trigger (udecl), plus apres_tours and sur_carte.
export type ProgrammedTrigger =
  | 'apres_tours'
  | 'sur_carte'
  | 'pv_sous'
  | 'adv_pv_sous'
  | 'coups_recus'
  | 'attaques'
  | 'coup_fort'
  | 'inflige_coup_fort'
  | 'statut'
  | 'adv_statut';

// The programming's modules (mechanics/programming.ts, December 2026): what a programming without
// a list draws.
export type ProgrammingModuleKey =
  | 'breath'
  | 'missiles'
  | 'reflect'
  | 'multiStrike'
  | 'stun'
  | 'repair'
  | 'skin'
  | 'atqBoost'
  | 'hpBoost'
  | 'selfDestruct'
  | 'shield'
  | 'laser'
  | 'aim'
  | 'jammer';
export type ProgrammedDraw =
  | { pool: 'passives'; key: RandomPassiveKey }
  | { pool: 'effects'; key: RandomEffectKey }
  | { pool: 'modules'; key: ProgrammingModuleKey };

// Forge (mechanics/forge.ts): which of the forging card's cards, and what grew on it.
export type ForgeSlot = 'fighter' | 'magic' | 'trap';
export type ForgeField =
  | 'atq'
  | 'maxHp'
  | 'declenchements'
  | 'chance'
  | 'tours'
  | 'niveau'
  | 'val'
  | 'pctatq'
  | 'pctcrit'
  | 'pctlien'
  | 'pctriposte'
  | 'bonus'
  | 'ragev'
  | 'eclat'
  | 'matq'
  | 'mpv'
  | 'sval';

export type DomainEvent =
  // Combat flow
  // team: relay combat, fighters per player; storm: the storm event is on (mechanics/storm.ts)
  | { type: 'combatStarted'; first: number; team?: number; storm?: true }
  // a bolt of the storm falls on this fighter; immune: a lightning card on the storm terrain, it does
  // nothing
  | { type: 'stormStruck'; side: SideIndex; immune?: true }
  // The terrain (mechanics/terrain.ts): drawn at the start, or invoked by a card (by) with an effect
  // or a passive
  | {
      type: 'terrainChanged';
      terrain: Terrain;
      cause: 'tirage' | 'effet' | 'passif';
      by?: SideIndex;
    }
  // The terrain acts on the card playing (a sting, a curse, a heal, a programming, a random effect,
  // an ember of the forge; forged: the forge favours it, and forges it instead of burning it)
  | {
      type: 'terrainActs';
      terrain: Exclude<Terrain, 'orage' | 'sakura'>;
      side: SideIndex;
      forged?: true;
    }
  | { type: 'turnStarted'; side: SideIndex; turn: number }
  | { type: 'overtimeStarted'; period: number; first: number }
  // Relay combat (relay.ts): the next fighter of a player enters (index: its rank, of: team size)
  | { type: 'fighterEntered'; side: SideIndex; index: number; of: number }
  | { type: 'fighterExhausted'; side: SideIndex } // relay safety cap: falls, worn out
  | { type: 'combatEnded'; winner: number | null; rewards: number[] }
  // Cards
  | { type: 'magicRevealed'; side: SideIndex }
  | { type: 'magicCancelled'; side: SideIndex; turns: number | undefined }
  | { type: 'magicBack'; side: SideIndex }
  | { type: 'magicDestroyed'; side: SideIndex }
  | { type: 'trapFired'; side: SideIndex }
  | { type: 'trapNullified'; side: SideIndex; target: SideIndex; exhausted: boolean }
  | { type: 'trapDestroyed'; side: SideIndex; by?: 'execution' } // by: sliced by an execution
  | { type: 'trapRearmed'; side: SideIndex }
  | { type: 'ultimateTriggered'; side: SideIndex }
  | { type: 'ultimateCopied'; side: SideIndex; from: SideIndex }
  | { type: 'ultimateAlreadyHeld'; side: SideIndex }
  | { type: 'noUltimateToCopy'; side: SideIndex }
  | { type: 'ultimateStolen'; side: SideIndex; from: SideIndex }
  | { type: 'noUltimateToSteal'; side: SideIndex }
  | { type: 'ultimateReset'; side: SideIndex }
  | { type: 'theftScheduled'; side: SideIndex; carte: string | undefined; turn: number }
  | {
      type: 'magicStolen';
      side: SideIndex;
      from: SideIndex;
      card: Card;
      slot: string;
      turns: number;
    }
  | { type: 'trapStolen'; side: SideIndex; from: SideIndex; card: Card; turns: number }
  | {
      type: 'magicReturned';
      side: SideIndex;
      from: SideIndex;
      card: Card;
      slot: string;
      uncovered: Card | null | undefined;
      ok: boolean;
    }
  | {
      type: 'trapReturned';
      side: SideIndex;
      from: SideIndex;
      card: Card;
      uncovered: Card | null | undefined;
      ok: boolean;
      exhausted: boolean;
    }
  | { type: 'equipped'; side: SideIndex; card: Card }
  // Forge: a card improved (level: its forges now, of max), or nothing left to forge; a new magic
  // or trap forged (effect: its effect, drawn in the random pool; condition: a trap's condition)
  | {
      type: 'forged';
      side: SideIndex;
      slot: ForgeSlot;
      card: Card;
      level: number;
      max: number;
      field: ForgeField;
      effectType: string | undefined;
      from: number;
      to: number;
      double?: true; // the second forge of a living weapon (passive arme_vivante)
    }
  | { type: 'forgeIdle'; side: SideIndex }
  // Living weapon (mechanics/living-weapon.ts): a status it is immune to; a burn that forges it
  // (forged: false, it is at its forge max: the burn does nothing).
  | { type: 'livingWeaponImmune'; side: SideIndex; status: LivingWeaponImmunity }
  | { type: 'livingWeaponBurned'; side: SideIndex; forged: boolean }
  // A fighter's nature keeps a status or an effect off it: lost (mechanics/nature.ts).
  | { type: 'natureImmune'; side: SideIndex; nature: string; name: string; what: NatureImmunity }
  // The first time, in a combat, that natures change a kind of damage taken by side (mechanics/
  // nature.ts): from the dealer (null: a status tick), kind (database key: `attaque`, `critique`,
  // `brulure`…), pct the net change (capped), role the main reason, natures the ones at work.
  | {
      type: 'natureFelt';
      side: SideIndex;
      from: SideIndex | null;
      kind: string;
      pct: number;
      role: NatureRole;
      natures: NatureAtWork[];
    }
  // Fighters facing each other whose natures hunt one another (the cycle of rivalries, +PREY_BONUS %
  // a strike): at the start of a combat, an overtime, or when a fighter enters. mutual: both hunt.
  | { type: 'natureRivalry'; pairs: NaturePrey[]; mutual: boolean }
  // Scythe and laser (mechanics/scaling-strikes.ts): side strikes target; bonus: damage added; pct:
  // the target's missing HP (scythe) or HP left (laser), in % of its max HP; active: the effect (a
  // strike apart), else a strike of an attack.
  | {
      type: 'scaled';
      kind: ScalingKind;
      side: SideIndex;
      target: SideIndex;
      bonus: number;
      pct: number;
      active: boolean;
    }
  // Reconstruction (passive, mechanics/revive.ts): the chance rolled at a death failed.
  | { type: 'reconstructionFailed'; side: SideIndex; chance: number }
  // Threads and control (mechanics/threads.ts). side: the card the threads are laid on; threads: its
  // total now; of: the threshold from which a control can be taken.
  | { type: 'threadsLaid'; side: SideIndex; count: number; threads: number; of: number }
  // The puppeteer (side) takes the opponent's fighter (puppet, now on side `side`); the opponent
  // (from) sends another fighter (now on side `from`). threads: the threads it took.
  | { type: 'controlTaken'; side: SideIndex; from: SideIndex; puppet: Card; threads: number }
  // The puppeteer, off the field, pays the threads at the start of its side's turn.
  | {
      type: 'puppeteerPaid';
      side: SideIndex;
      puppeteer: Card;
      amount: number;
      hp: number;
      maxHp: number;
    }
  // The control ends: the puppet fell, or the puppeteer can no longer pay, or the combat ends.
  // The puppeteer is back on side `side`; a puppet still standing goes back to its player (from).
  | {
      type: 'controlEnded';
      side: SideIndex;
      from: SideIndex;
      puppet: Card;
      reason: ControlEndReason;
    }
  | {
      type: 'forgeCreated';
      side: SideIndex;
      kind: 'magie' | 'piege';
      card: Card;
      effect?: RandomEffectKey; // absent: one of the game's existing cards (rules.forgeCartes)
      replaced: boolean;
      condition?: string;
    }
  | { type: 'unknownEffect'; effectType: string | undefined }
  | { type: 'randomEffectDrawn'; side: SideIndex; effect: RandomEffectKey }
  // Attack
  | {
      type: 'cannotAttack';
      side: SideIndex;
      reason: CannotAttackReason;
      swallower?: SideIndex;
      stillStunned?: boolean;
    }
  | { type: 'attackCancelled'; side: SideIndex; defender: SideIndex }
  | { type: 'attacked'; side: SideIndex; strikes: number }
  | { type: 'extraStrike'; side: SideIndex }
  | { type: 'strike'; side: SideIndex; index: number; of: number }
  | { type: 'dodged'; side: SideIndex }
  | { type: 'damageReduced'; side: SideIndex }
  | { type: 'nextAttackCancelled'; side: SideIndex }
  | { type: 'nextAttackBlocked'; side: SideIndex }
  | { type: 'attackBlocked'; side: SideIndex; defender: SideIndex } // the attack lands at 0 damage
  | { type: 'blockRiposte'; side: SideIndex; target: SideIndex; kind: 'renvoi' | 'statut' } // side: the blocker, once per block
  // factor: the multiplier of its strikes now (2, then 4, 8… when double damages stack)
  | { type: 'damageDoubled'; side: SideIndex; factor: number }
  | { type: 'counterPrepared'; side: SideIndex }
  // Damage, healing, death
  | {
      type: 'damaged';
      side: SideIndex;
      amount: number;
      cause: DamageCause;
      from?: SideIndex; // reflect: the card whose reflect hit
      by?: SideIndex; // chew: the swallower
      bite?: number; // chew: bite number
      bites?: number; // chew: bites before spitting out
      single?: boolean; // chew: a single bite (statuses transferred)
    }
  | {
      type: 'healed';
      side: SideIndex;
      amount: number;
      revive: boolean;
      stolen: boolean; // life steal: HP taken back raw, not a heal (combat/damage.ts, steal)
    }
  | { type: 'deathAvoided'; side: SideIndex; source: 'magic' | 'passive' | 'trap' }
  | { type: 'avoidDeathBroken'; side: SideIndex } // an execution spends it without saving the card
  | { type: 'avoidDeathGranted'; side: SideIndex }
  | { type: 'reviveGranted'; side: SideIndex; pct: Num }
  | { type: 'shattered'; side: SideIndex }
  // Self-destruct (mechanics/self-destruct.ts): down for good, the card explodes on its opponent.
  | { type: 'selfDestructed'; side: SideIndex; target: SideIndex; pct: number }
  // Dodge return (mechanics/dodge-return.ts): a dodged strike stored, the store given back, the sleep
  // it costs (`attacks` skipped).
  | { type: 'dodgeStored'; side: SideIndex; amount: number; total: number }
  | {
      type: 'dodgeReturned';
      side: SideIndex;
      target: SideIndex;
      stored: number;
      power: number;
    }
  | { type: 'fellAsleep'; side: SideIndex; attacks: number }
  // Winded (mechanics/winded.ts): its breath gauge, in notches (0 to 3), after a dodge / a recovery.
  | { type: 'winded'; side: SideIndex; level: number; pts: number }
  | { type: 'breathRecovered'; side: SideIndex; level: number; pts: number }
  | { type: 'revived'; side: SideIndex; hp: number; pct: Num }
  | { type: 'reviveDenied'; side: SideIndex; by?: 'knell' } // killed by a detonation or the knell: no revive
  // Stats
  | { type: 'statChanged'; side: SideIndex; stat: 'atq' | 'max'; delta: number; cause: StatCause }
  | { type: 'dodgeChanged'; side: SideIndex; delta: number }
  | { type: 'statsSwapped'; side: SideIndex; with: SideIndex; what: 'atq' | 'hp' | 'all' }
  | { type: 'attackAndHpSwapped'; side: SideIndex }
  // Statuses
  | { type: 'statusEnded'; side: SideIndex; status: StatusKind }
  | { type: 'statusDispelled'; side: SideIndex; status: DispelledStatus }
  | { type: 'purified'; side: SideIndex; removedSomething: boolean; stunned: boolean }
  | { type: 'rageStarted'; side: SideIndex; bonus: number; turns: number }
  | { type: 'regenStarted'; side: SideIndex; amount: number; turns: number }
  | { type: 'regenEnded'; side: SideIndex }
  // curse: no level; amount: ATQ this curse takes, count: curses on the card now
  | {
      type: 'curseApplied';
      side: SideIndex;
      stacked: boolean;
      amount: number;
      count: number;
      turns: number;
    }
  // leveled statuses (model/levels.ts): level after this one is laid (levels add up, III at most), and
  // what that level does
  | {
      type: 'bleedApplied';
      side: SideIndex;
      stacked: boolean;
      level: number;
      pct: number;
      healReduction: number;
      turns: number;
    }
  // value: poison damage per tick, or burn % of max HP per tick
  | {
      type: 'dotApplied';
      side: SideIndex;
      kind: 'poison' | 'burn';
      stacked: boolean;
      level: number;
      value: number;
      turns: number;
    }
  | {
      type: 'fatigueApplied';
      side: SideIndex;
      stacked: boolean;
      level: number;
      pct: number; // % of ATQ at that level
      amount: number; // ATQ the fatigue holds in all
      turns: number;
      afterRage: boolean;
    }
  // frost: its level (1 to 3), the chance an attack is cancelled at that level; held: a solidified card
  // stays at level 2
  | {
      type: 'frozen';
      side: SideIndex;
      level: number;
      cancelChance: number;
      turns: number;
      held: boolean;
    }
  | { type: 'frostShattered'; side: SideIndex; cause: 'glaciation' | 'fracture' }
  | { type: 'thawed'; side: SideIndex; level: number } // fire melts the ice: frost one level down
  | { type: 'fireExtinguished'; side: SideIndex } // ice puts the fire out: burn gone, no frost laid
  // the knell: laid (speed, % of max HP per turn), its shadow rising, pushed back, and taking the card
  | { type: 'knellLaid'; side: SideIndex; level: number; speed: number; stacked: boolean }
  | { type: 'knellRose'; side: SideIndex; threshold: number }
  | { type: 'knellReceded'; side: SideIndex; threshold: number; skulls: number }
  | { type: 'knelled'; side: SideIndex }
  // rooting (mechanics/rooting.ts): its variant, and its values (val: thorns damage, level: the
  // poison it lays)
  | {
      type: 'rooted';
      side: SideIndex;
      variant: 'epineux' | 'empoisonne' | 'inhibiteur';
      stacked: boolean;
      turns: number;
      val: number;
      level: number;
    }
  | { type: 'rootEnded'; side: SideIndex; variant: 'epineux' | 'empoisonne' | 'inhibiteur' }
  | { type: 'ultimateHeld'; side: SideIndex } // an inhibiting rooting holds its ultimate
  // contamination (mechanics/contamination.ts): prolonged, how many statuses gained a turn
  | { type: 'contaminated'; side: SideIndex; stacked: boolean; turns: number; prolonged: number }
  | { type: 'vaporized'; side: SideIndex; what: 'burn' | 'blaze' | 'both' } // water on fire: what went up in steam
  // earth skills (mechanics/earth.ts): layers and shield, charges and counter-strike
  | { type: 'layerGained'; side: SideIndex; layers: number }
  | { type: 'shieldRaised'; side: SideIndex; amount: number; total: number }
  | { type: 'shieldAbsorbed'; side: SideIndex; amount: number; left: number }
  | { type: 'chargeGained'; side: SideIndex; charges: number }
  | { type: 'seismicStrike'; side: SideIndex; target: SideIndex; dodged: boolean }
  // critical hits (mechanics/critical.ts): side is the attacker; the updraft that follows
  | { type: 'criticalHit'; side: SideIndex; target: SideIndex; bonus: number }
  | {
      type: 'updraft';
      side: SideIndex;
      amplified: number;
      stacks: number;
      power: number;
      turns: number;
    }
  | { type: 'updraftEnded'; side: SideIndex }
  // shear (mechanics/blades.ts): a packet of air blades laid on side; packets: how many it carries
  | {
      type: 'bladesLaid';
      side: SideIndex;
      blades: number;
      damage: number;
      turns: number;
      packets: number;
    }
  | { type: 'bladesStruck'; side: SideIndex; blades: number; total: number; dodged: boolean }
  // lightning mark (mechanics/lightning.ts): side is the marked card; struck: side is the attacker
  | { type: 'lightningMarked'; side: SideIndex; level: number }
  | { type: 'lightningStruck'; side: SideIndex; target: SideIndex; bonus: number }
  | {
      type: 'lightningBounced';
      side: SideIndex;
      slot: 'magie' | 'piege';
      result: 'charged' | 'destroyed' | 'empty';
    }
  | { type: 'lightningFaded'; side: SideIndex }
  // blaze (mechanics/blaze.ts): side is the card ablaze; again: it was already, its turns start again
  | {
      type: 'blazeStarted';
      side: SideIndex;
      again: boolean;
      turns: number;
      atqPct: number;
      burnLevel: number;
      burnTurns: number;
    }
  // by: its turns ran out, or the ice or the water (a contamination: vaporisation) put it out
  | { type: 'blazeEnded'; side: SideIndex; by: 'time' | 'ice' | 'water' }
  // incandescent fury (mechanics/fury.ts): pct, the % of ATQ its strikes gain now; up: it rose
  | { type: 'furyGiven'; side: SideIndex }
  | { type: 'furyChanged'; side: SideIndex; pct: number; up: boolean }
  // toxic leech and virulent injection (mechanics/venom.ts): side is the card holding the skill
  | { type: 'leechGiven'; side: SideIndex; turns: number }
  | { type: 'leechEnded'; side: SideIndex }
  | { type: 'poisonLeeched'; side: SideIndex; target: SideIndex; pct: number; amount: number }
  | {
      type: 'venomInjected';
      side: SideIndex;
      target: SideIndex;
      result: 'laid' | 'raised' | 'burst'; // no poison: one laid; else one level up; level III: damage
    }
  // overload and accumulator (mechanics/overload.ts)
  | {
      type: 'overloaded';
      side: SideIndex;
      again: boolean;
      turns: number;
      atqPct: number;
      chainPct: number;
      strikes: number;
    }
  | { type: 'overloadEnded'; side: SideIndex }
  | { type: 'voltCharged'; side: SideIndex; charges: number; need: number; full: boolean }
  | { type: 'discharged'; side: SideIndex; pct: number }
  // will break (mechanics/curse.ts): lost, the ATQ the target lost to curses in the whole combat
  | { type: 'embraceGiven'; side: SideIndex } // the cursed embrace given by a magic or a trap
  | { type: 'willBroken'; side: SideIndex; target: SideIndex; lost: number; amount: number }
  // total lock and held aim (mechanics/headshot.ts): side is the targeted card
  | { type: 'targetLocked'; side: SideIndex; by: SideIndex; uses: number }
  | { type: 'targetKept'; side: SideIndex; by: SideIndex }
  | { type: 'weakened'; side: SideIndex; stacked: boolean; pct: number; turns: number }
  // fracture: at its level, the chance to get hurt when attacking and the damage, % of its own ATQ
  | {
      type: 'fractured';
      side: SideIndex;
      stacked: boolean;
      level: number;
      chance: number;
      atqPct: number;
      turns: number;
    }
  | { type: 'solidified'; side: SideIndex; turns: number }
  | { type: 'solidBroken'; side: SideIndex }
  | { type: 'stunned'; side: SideIndex; turns: number; by: 'effect' | 'attack' }
  | { type: 'stunResisted'; side: SideIndex; chance: number; attempts: number }
  | { type: 'stunBlockedBySolid'; side: SideIndex }
  | { type: 'breathed'; side: SideIndex; target: SideIndex; element: string; index: number } // index: 1, then 2, 3… for chained breaths
  | { type: 'breathResisted'; side: SideIndex; chance: number }
  | { type: 'breathDodged'; side: SideIndex }
  | { type: 'breathBlocked'; side: SideIndex; by: SideIndex } // side: the target, by: the breather
  // Missiles and detonation
  | {
      type: 'missileFired';
      side: SideIndex; // the target
      from: SideIndex;
      index: number;
      of: number;
      returned: boolean; // reflected: it flies back to its shooter
    }
  | { type: 'missileDodged'; side: SideIndex }
  | { type: 'missileBlocked'; side: SideIndex; by: SideIndex } // side: the target, by: the shooter
  | {
      type: 'detonated';
      side: SideIndex; // where it explodes
      from: SideIndex;
      parts: ('brulure' | 'poison' | 'saignement')[]; // the statuses consumed
      explosion: 'detonation' | 'missile' | 'missileBeside' | 'missileReturned';
    }
  | { type: 'statusExploded'; side: SideIndex; status: 'brulure' | 'poison' | 'saignement' }
  | { type: 'detonationEmpty'; side: SideIndex } // no status to detonate, no raw damage
  | { type: 'detonationDampened'; side: SideIndex } // solidified: half of the status damage
  // Attack effects
  | { type: 'attackEffectGranted'; side: SideIndex; effect: string; chance: Num }
  | { type: 'executionPrepared'; side: SideIndex; chance: Num }
  | { type: 'markReceived'; side: SideIndex; marks: number }
  | { type: 'marksLost'; side: SideIndex; count: number; marks: number }
  | { type: 'executed'; side: SideIndex }
  // Swallowing
  | { type: 'swallowPrepared'; side: SideIndex }
  | { type: 'swallowMarkReceived'; side: SideIndex; marks: number }
  | { type: 'swallowFailed'; side: SideIndex; target: SideIndex; ratio: number }
  | { type: 'swallowed'; side: SideIndex; target: SideIndex }
  | { type: 'statusesTransferred'; side: SideIndex; from: SideIndex; kinds: DispelledStatus[] }
  // Status sharing (mechanics/status-sharing.ts): side plays the effect against `with`. given: the
  // negative statuses side passes on (swap) or copies (share) to `with`; taken: those it takes from
  // `with` (swap); copied: the positive statuses of `with` copied on side (copy).
  | {
      type: 'statusesShared';
      side: SideIndex;
      with: SideIndex;
      mode: 'swap' | 'share' | 'copy';
      given: DispelledStatus[];
      taken: DispelledStatus[];
      copied: CopiedStatus[];
    }
  // Gag (mechanics/gag.ts): laid on side; one of its gags plays (hammer, TNT, banana, anvil).
  | {
      type: 'gagged';
      side: SideIndex;
      stacked: boolean;
      turns: number;
      hammer: number;
      tnt: number;
      banana: number;
    }
  | { type: 'gagSprung'; side: SideIndex; gag: 'marteau' | 'tnt' | 'banane' | 'enclume' }
  // Charm (mechanics/charm.ts): side is charmed (stacked: it already was; turns: its turns now); its
  // target resisted an effect's charm (by: the card that tried); a charmed card's strike holds back
  // (side: the charmed attacker; pct: the share of its damage it still deals, 0 to 65; before, after:
  // the strike's damage).
  // Summon (mechanics/summon.ts): a creature appears on side (uid: its id; kind; name: its identity;
  // power: damage, heal or absorption; turns), is refused (over the cap), acts (amount dealt or
  // healed), skips its act (its owner frozen or stunned), absorbs a strike (left: absorption left), is
  // gone (reason), or is sacrificed by its owner (mode, amount).
  | {
      type: 'summoned';
      side: SideIndex;
      uid: number;
      kind: 'offensive' | 'protector' | 'support' | 'larva' | 'taunt';
      name: string;
      power: number;
      turns: number;
      atq: number; // its damage per act
      hp: number; // its PV (0: none, it dies at the first blow)
    }
  | {
      type: 'summonRefused';
      side: SideIndex;
      kind: 'offensive' | 'protector' | 'support' | 'larva' | 'taunt';
    }
  | {
      type: 'summonActed';
      side: SideIndex;
      uid: number;
      kind: 'offensive' | 'protector' | 'support' | 'larva' | 'taunt';
      amount: number;
      // struck: its blow reached the other side's fighter (not dodged, not taken by a creature)
      struck?: true;
    }
  | { type: 'summonSkipped'; side: SideIndex; uid: number; reason: 'frost' | 'stun' }
  // Equipment (mechanics/equipment.ts): an item worn (replaced: one was there; forged: made by a
  // creation forge), a protection taking a blow, an item broken, stolen (side: the thief), forged.
  | {
      type: 'itemWorn';
      side: SideIndex;
      slot: 'arme' | 'protection';
      name: string;
      image: string | null;
      color: string | null; // its rarity's colour
      rarity: string | null; // its rarity's name
      val: number;
      uses: number;
      replaced: boolean;
      forged?: true;
    }
  // a living weapon absorbed half of an item's power (gain: ATQ for a weapon, PV for a protection)
  | {
      type: 'itemAbsorbed';
      side: SideIndex;
      slot: 'arme' | 'protection';
      name: string;
      gain: number;
    }
  | { type: 'equipmentAbsorbed'; side: SideIndex; amount: number; left: number }
  | {
      type: 'equipmentBroken';
      side: SideIndex;
      slot: 'arme' | 'protection';
      reason: 'used' | 'spent' | 'destroyed';
    }
  | { type: 'equipmentStolen'; side: SideIndex; from: SideIndex; slot: 'arme' | 'protection' }
  | {
      type: 'equipmentForged';
      side: SideIndex;
      slot: 'arme' | 'protection';
      from: number;
      to: number;
      level: number;
      max: number;
    }
  // Transformation (mechanics/transformation.ts): side takes form `form` (-1: back to its base form),
  // its card's name and image, its ATQ and PV after it.
  | {
      type: 'transformed';
      side: SideIndex;
      form: number;
      name: string;
      image: string | null;
      atq: number;
      hp: number;
      maxHp: number;
      back: boolean;
      dying?: true; // taken by the hit that would have brought it down
      anim: string | null; // the form's animation on the overlays (`anim`)
    }
  | { type: 'summonLightning'; side: SideIndex; uid: number; result: 'charged' | 'killed' }
  | {
      type: 'summonStatus';
      side: SideIndex;
      uid: number;
      status:
        | 'brulure'
        | 'poison'
        | 'saignement'
        | 'gel'
        | 'malediction'
        | 'fatigue'
        | 'fracture'
        | 'glas'
        | 'charme'
        | 'etourdir';
      level: number;
      turns: number;
    }
  | { type: 'summonHurt'; side: SideIndex; uid: number; amount: number; left: number }
  | { type: 'summonAbsorbed'; side: SideIndex; uid: number; amount: number; left: number }
  | {
      type: 'summonEnded';
      side: SideIndex;
      uid: number;
      reason: 'expired' | 'spent' | 'burned' | 'breath' | 'cut' | 'sacrificed' | 'killed';
    }
  | {
      type: 'summonSacrificed';
      side: SideIndex;
      uid: number;
      mode: 'soin' | 'puissance' | 'purge';
      amount: number;
    }
  | { type: 'charmed'; side: SideIndex; stacked: boolean; turns: number }
  | { type: 'charmResisted'; side: SideIndex; by: SideIndex }
  // side's rage broke its charm (mechanics/rage.ts)
  | { type: 'charmBroken'; side: SideIndex }
  | {
      type: 'charmHeld';
      side: SideIndex;
      target: SideIndex;
      pct: number;
      before: number;
      after: number;
    }
  // Skin (mechanics/skin.ts): side wears a skin laying `status` on whoever touches it (turns: 0 for the
  // whole combat; chance: its chance per strike); the attacker touched side's skin (the status laid
  // follows as its own event); side's skin is gone.
  | { type: 'skinGained'; side: SideIndex; status: SkinStatus; turns: number; chance: number }
  | { type: 'skinContact'; side: SideIndex; attacker: SideIndex; status: SkinStatus }
  | { type: 'skinEnded'; side: SideIndex; status: SkinStatus }
  // Distortion (mechanics/status-sharing.ts): `by` turns side's positive statuses against it. loss: the
  // % of strength the weakened ones lose; turned: rages (now fatigues) and double damages (now
  // curses); removed: mist, trap immunity.
  | {
      type: 'distorted';
      side: SideIndex;
      by: SideIndex;
      loss: number;
      turned: CopiedStatus[];
      weakened: CopiedStatus[];
      removed: CopiedStatus[];
    }
  | { type: 'statusLostToSwallower'; side: SideIndex; status: DispelledStatus }
  | { type: 'spatOut'; side: SideIndex; target: SideIndex }
  | { type: 'digestionStarted'; side: SideIndex; turns: number }
  // Transcendence
  | { type: 'transcendenceArmed'; side: SideIndex; turn: number }
  | { type: 'transcendenceLost'; side: SideIndex }
  | { type: 'transcended'; side: SideIndex; level: number; lifeSteal: number | undefined }
  // Headshot and targeting (mechanics/headshot.ts): side is the attacker for a headshot, the target
  // for a targeting mark.
  | { type: 'headshot'; side: SideIndex; target: SideIndex; bonus: number; forced: boolean }
  | { type: 'targeted'; side: SideIndex; by: SideIndex; turns: number; consume: boolean }
  | { type: 'targetMissed'; side: SideIndex; by: SideIndex }
  | { type: 'targetEnded'; side: SideIndex }
  // Mist (mechanics/mist.ts): level 1 takes the negative statuses, level 2 sends them back once.
  | { type: 'mistRaised'; side: SideIndex; level: number; turns: number }
  | { type: 'mistMissed'; side: SideIndex }
  | { type: 'mistBlocked'; side: SideIndex; status: MistedStatus }
  | { type: 'mistReturned'; side: SideIndex; to: SideIndex; status: MistedStatus }
  | { type: 'mistFaded'; side: SideIndex }
  // Parasitic link (mechanics/parasite.ts): side is the carrier, `to` the card its heals feed.
  | {
      type: 'parasiteLinked';
      side: SideIndex;
      to: SideIndex;
      turns: number;
      pct: number;
      links: number; // the carrier's links now
      stacked: boolean;
    }
  | { type: 'parasiteFed'; side: SideIndex; to: SideIndex; amount: number; links: number }
  | { type: 'parasiteEnded'; side: SideIndex; links: number } // links: those left
  // Insect mutation and molt (mechanics/insect.ts).
  | { type: 'mutated'; side: SideIndex; level: number }
  | { type: 'moltStarted'; side: SideIndex; turns: number }
  | { type: 'molted'; side: SideIndex; instant: boolean }
  // Damage reduction given by an effect (mechanics/guard.ts): value % (or points), turns 0 = whole combat.
  | {
      type: 'reductionGranted';
      side: SideIndex;
      chance: number;
      value: number;
      points: boolean;
      turns: number;
    }
  | { type: 'reductionEnded'; side: SideIndex }
  // A magic's timing (mechanics/magic-timing.ts): waiting for its turn, acting then, spent.
  | { type: 'magicDelayed'; side: SideIndex; turn: number }
  | { type: 'magicActivated'; side: SideIndex }
  | { type: 'magicExpired'; side: SideIndex }
  // A stolen magic that had not acted yet (mechanics/theft.ts): it waits for the thief's turn
  // `turn` (its own start turn), then acts for the thief.
  | { type: 'stolenMagicDelayed'; side: SideIndex; card: Card; turn: number }
  | { type: 'stolenMagicActivated'; side: SideIndex; card: Card }
  // Trap modes (mechanics/trap-modes.ts): its condition met count times out of `of`; due in `turns`
  // turns; its card's ultimate or magic set off.
  | { type: 'trapCounted'; side: SideIndex; count: number; of: number }
  | { type: 'trapPrimed'; side: SideIndex; turns: number }
  | { type: 'trapChained'; side: SideIndex; to: 'ultime' | 'magie' }
  // Ultimate modes (mechanics/ultimate-modes.ts): its gauge full; its second phase; despair (+bonus
  // %); a counter-ultimate (side) answering the opponent's (target).
  | { type: 'gaugeFilled'; side: SideIndex }
  | { type: 'ultimatePhase'; side: SideIndex }
  | { type: 'ultimateDesperate'; side: SideIndex; bonus: number }
  | { type: 'ultimateCountered'; side: SideIndex; target: SideIndex }
  // Magic modes (mechanics/magic-modes.ts)
  | { type: 'magicWaiting'; side: SideIndex; why: 'condition' | 'aura' | 'terrain' }
  | { type: 'magicDormant'; side: SideIndex; why: 'aura' | 'terrain' }
  | { type: 'magicSacrifice'; side: SideIndex; amount: number }
  | { type: 'magicTwist'; side: SideIndex; how: 'parasite' | 'partage' }
  | { type: 'magicPulse'; side: SideIndex }
  | { type: 'magicScaled'; side: SideIndex; pct: number; grows: boolean }
  | { type: 'magicPhase'; side: SideIndex }
  | { type: 'magicUnstable'; side: SideIndex }
  | { type: 'magicLocked'; side: SideIndex; what: 'vol' | 'annulation' | 'destruction' }
  | { type: 'magicFollows'; side: SideIndex }
  | { type: 'magicMirrored'; side: SideIndex; from: SideIndex; copied: boolean }
  // Damage reduction (%) or block chance (%) gained (mutation, reaction passive).
  | { type: 'defenseChanged'; side: SideIndex; kind: 'block' | 'reduce'; delta: number }
  // Programming passive. label / effectType: the programmed effect's own label (`lib`, card data)
  // and type, from which the journal writes its name; drawn: what a programming without a list
  // drew, named from its key instead.
  | {
      type: 'programmed';
      side: SideIndex;
      what: 'p' | 'u';
      n: number; // its rank among all that the card programmed
      label: unknown;
      effectType: unknown;
      drawn: ProgrammedDraw | undefined;
    }
  // A stunned card misses a defence it would have had: a dodge (only when it had a chance), a
  // block's riposte, a counter (bonus_frappe) it would have prepared.
  | { type: 'stunnedCannot'; side: SideIndex; what: 'dodge' | 'riposte' | 'counter' }
  | { type: 'programmingActivated'; side: SideIndex }
  | { type: 'programmedPassivesAwake'; side: SideIndex; count: number }
  // A programmed ultimate installed at an activation: its uses, its delay between two uses (turns)
  // and its trigger (x: the trigger's value: turns, % of HP, attacks, damage; 0 without one).
  | {
      type: 'programmedUltimateInstalled';
      side: SideIndex;
      n: number;
      label: unknown;
      effectType: unknown;
      drawn: ProgrammedDraw | undefined;
      uses: number;
      delay: number;
      trigger: ProgrammedTrigger;
      x: number;
    }
  // An installed programmed ultimate fires (instead of ultimateTriggered); left: its uses left.
  | {
      type: 'programmedUltimate';
      side: SideIndex;
      n: number;
      left: number;
      label: unknown;
      effectType: unknown;
      drawn: ProgrammedDraw | undefined;
    };

export type EventType = DomainEvent['type'];

export type OnEvent = (event: DomainEvent, view: CombatView) => void;
