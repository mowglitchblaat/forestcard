// The moments of a card's turn, and in what order the steps act at each one. This is the ONLY place
// the order lives, and the order is behaviour: the random draws are one sequence consumed in call
// order, over() flushes deferred effects, and an early stop changes what comes after. Moving a step
// in a list changes combats. The rule tests (packages/engine/test/moteur.regles.js) are the judge.
//
// Where a moment walks the card's own passives (the "every turn" passives, the statuses an attack
// lays), the order is the card's, not a list here: the step walks them.

import { magicModesAtStart } from '../mechanics/magic-modes.ts';
import {
  hit,
  landed,
  statusesOnHit,
  strikePower,
  type Attack,
  type AttackStep,
  type Strike,
  type StrikeStep,
} from './attack.ts';
import { emit, id, inPlay, opponent, standIn, type Combat } from './combat.ts';
import { run, type Flow, type Step } from './flow.ts';
import type { Side } from './state.ts';
import { scan } from './traps.ts';
import { bleedTicks } from '../mechanics/bleed.ts';
import { blockOrReduce, blockedAttack, cancelled } from '../mechanics/block.ts';
import { counterAtStart } from '../mechanics/counter.ts';
import { detonationOnHit } from '../mechanics/detonation.ts';
import { delayedDamages } from '../mechanics/direct-damage.ts';
import { dodge } from '../mechanics/dodge.ts';
import { executionMarks } from '../mechanics/execution.ts';
import { doubleDamageEnd } from '../mechanics/double-damage.ts';
import { lifeStealOnHit } from '../mechanics/life-steal.ts';
import { reflected, reflectsEnd } from '../mechanics/reflect.ts';
import { chain, multiStrike } from '../mechanics/strikes.ts';
import { curseFading, cursedEmbrace, curseTicks } from '../mechanics/curse.ts';
import { dotTicks } from '../mechanics/dot.ts';
import { fatiguesEnd } from '../mechanics/fatigue.ts';
import { fracturesEnd, selfFracture } from '../mechanics/fracture.ts';
import { regensAtStart } from '../mechanics/healing.ts';
import { magicCancelEnd } from '../mechanics/magic-cancel.ts';
import { frostsEnd, frozen } from '../mechanics/frost.ts';
import { programmingAtStart } from '../mechanics/programming.ts';
import { purificationPassives, scheduledPurifications } from '../mechanics/purification.ts';
import { ragesEnd } from '../mechanics/rage.ts';
import { opponentSolidification, solidificationAtStart } from '../mechanics/solidification.ts';
import { asleep, backlashEnd } from '../mechanics/dodge-return.ts';
import { stunOnHit, stunned } from '../mechanics/stun.ts';
import {
  chewing,
  digesting,
  mouthFull,
  swallowAttempt,
  swallowed,
  swallowMark,
} from '../mechanics/swallow.ts';
import { theftsAtStart, timedTheftsEnd } from '../mechanics/theft.ts';
import { trapImmunityEnd } from '../mechanics/trap-immunity.ts';
import {
  transcendenceAtStart,
  transcendenceLifeSteal,
  transcendencePurifies,
} from '../mechanics/transcendence.ts';
import { ultimate } from '../mechanics/ultimates.ts';
import { armourStrike, equipmentEnd, weaponStrike } from '../mechanics/equipment.ts';
import { transformAtStart, transformEnd } from '../mechanics/transformation.ts';
import {
  guardStatuses,
  summonBoostStrike,
  summonGuardStrike,
  summonsAtStart,
  summonsEnd,
} from '../mechanics/summon.ts';
import { aliveAtEnd, aliveAtStart, countTurn, everyTurnPassives } from './turn.ts';
import { knellRises } from '../mechanics/knell.ts';
import { stormAtStart } from '../mechanics/storm.ts';
import { terrainAtStart, terrainStrike } from '../mechanics/terrain.ts';
import { headshotStrike, targetingEnd } from '../mechanics/headshot.ts';
import { moltAtStart, moltWatch, mutationQuiet } from '../mechanics/insect.ts';
import { mistEnd } from '../mechanics/mist.ts';
import { parasiteEnd } from '../mechanics/parasite.ts';
import { gainedDefenses } from '../mechanics/reaction.ts';
import { guardsEnd } from '../mechanics/guard.ts';
import { delayedMagicAtStart, magicDurationEnd } from '../mechanics/magic-timing.ts';
import { rootedStrike, rootingsEnd } from '../mechanics/rooting.ts';
import { contaminationEnd } from '../mechanics/contamination.ts';
import { earthCounters, shieldStrike } from '../mechanics/earth.ts';
import { criticalStrike, updraftEnd } from '../mechanics/critical.ts';
import { bladesTick } from '../mechanics/blades.ts';
import { lightningStrike } from '../mechanics/lightning.ts';
import { laserStrike, scytheStrike } from '../mechanics/scaling-strikes.ts';
import { blazeEnd } from '../mechanics/blaze.ts';
import { leechEnd } from '../mechanics/venom.ts';
import { discharge, dischargeStrike, overloadEnd } from '../mechanics/overload.ts';
import { gagEnd, gagHammer } from '../mechanics/gag.ts';
import { charmedStrike, charmEnd } from '../mechanics/charm.ts';
import { skinContact, skinsEnd } from '../mechanics/skin.ts';
import { natureRageAtStart, natureStrike } from '../mechanics/nature.ts';
import { windedEnd } from '../mechanics/winded.ts';

type TurnStep = Step<Side>;

// 1. Start of its turn, BEFORE its attack.
const START_OF_TURN: TurnStep[] = [
  aliveAtStart,
  transformAtStart, // it may take a form, or go back to its base one (mechanics/transformation.ts)
  stormAtStart, // the storm (a combat event): a bolt may strike either fighter
  terrainAtStart, // the terrain (mechanics/terrain.ts): a bolt, a sting
  natureRageAtStart, // a nature's rage, the first time its HP are under its threshold (mechanics/nature.ts)
  moltAtStart, // the molt, before anything else of its turn
  delayedMagicAtStart, // a magic waiting for this turn acts
  magicModesAtStart, // a magic that pulses, grows, fades, changes (mechanics/magic-modes.ts)
  solidificationAtStart,
  curseFading, // losses come back before the curse ticks again
  curseTicks, // the curse lowers ATQ before the attack
  knellRises, // the knell's shadow rises, and may take the card
  counterAtStart, // reads the hits taken since its last turn, then resets them
  regensAtStart,
  summonsAtStart, // its creatures act (mechanics/summon.ts)
  theftsAtStart,
  transcendenceAtStart, // levels before the attack
  programmingAtStart,
];

// 3. Can it attack? Each stops the attack.
const CAN_ATTACK: AttackStep[] = [
  mouthFull,
  swallowed,
  digesting,
  asleep, // the price of a dodge return (mechanics/dodge-return.ts); a stun waits for the next one
  stunned, // a stun always skips the attack, before cancellation
  cancelled,
  gagHammer, // a gag: the hammer comes down on the attacker instead (mechanics/gag.ts)
  blockedAttack, // not a stop: the attack happens at 0 damage
  frozen, // glaciation (no attack, the ice shatters), or a draw: cancelled
];

// How many strikes: extra strikes first, then the chain retries after them.
const STRIKE_COUNT: AttackStep[] = [multiStrike, chain];

// Once the attack is announced, before the first strike.
const BEFORE_STRIKES: AttackStep[] = [
  cursedEmbrace, // the opponent's cursed embrace tightens the attacker's curses (its ATQ drops now)
  discharge, // a charged accumulator: this attack is the charged one
  selfFracture,
];

// Each strike.
const STRIKE: StrikeStep[] = [
  rootedStrike, // a rooted card pays for each strike it makes, landed or dodged
  dodge, // a dodge cancels the strike and its effects
  swallowAttempt, // third successful attack: swallowing replaces the damage
  strikePower,
  summonBoostStrike, // a sacrificed creature's power, on this strike
  weaponStrike, // its weapon (mechanics/equipment.ts)
  terrainStrike, // the terrain favours this card: more damage
  dischargeStrike, // the charged attack of an accumulator
  headshotStrike, // a headshot (a critical hit) comes before the block and the reductions
  criticalStrike, // else the critical chance; the updraft
  lightningStrike, // a lightning mark (level I) amplifies the next strike taken
  scytheStrike, // a scythe: more on a target that lost HP
  laserStrike, // a laser: more on a target with its HP
  natureStrike, // the target's natures (a critical strike too), the attacker's prey (mechanics/nature.ts)
  charmedStrike, // a charmed card holds back: 0 to 65 % of its strike (mechanics/charm.ts)
  summonGuardStrike, // a protector creature takes the strike first (mechanics/summon.ts)
  armourStrike, // then its protection (mechanics/equipment.ts)
  shieldStrike, // a sedimentation shield takes the strike first, before the block and the reductions
  blockOrReduce,
  gainedDefenses, // block chance and reduction gained (mutation, reaction passive)
  executionMarks, // the mark comes with the hit, before its damage
  hit, // with 3 marks and a hit leaving the target under the threshold, the hit is the execution
  transcendencePurifies,
  reflected,
];

// Each strike that landed (damage dealt, or blocked): what its attack brings.
const LANDED: StrikeStep[] = [
  transcendenceLifeSteal, // the level's life steal, then the passives'
  lifeStealOnHit,
  stunOnHit,
  detonationOnHit, // BEFORE the new statuses: it consumes those already laid
  statusesOnHit,
  skinContact, // the target's skin: whoever touches it takes its status (mechanics/skin.ts)
  earthCounters, // the layers and charges of the card hit; a seismic counter-strike
];

// A strike a guard creature took whole (mechanics/summon.ts): the attacker's statuses go on it.
const GUARDED: StrikeStep[] = [guardStatuses];

// After the landed steps, every strike.
const AFTER_STRIKE: StrikeStep[] = [swallowMark];

// 5. Its "every turn" passives.
const EVERY_TURN: TurnStep[] = [everyTurnPassives];

// 6. Its status damage and the end of the turn's effects.
const END_OF_TURN_EFFECTS: TurnStep[] = [
  aliveAtEnd,
  dotTicks, // burn and poison, in application order
  bleedTicks,
  bladesTick, // the air blades due strike, after the damage over time
  scheduledPurifications,
  purificationPassives,
  delayedDamages,
];

// 7. End of its durations.
const END_OF_TURN: TurnStep[] = [
  countTurn,
  opponentSolidification,
  frostsEnd,
  fracturesEnd,
  rootingsEnd,
  contaminationEnd, // the contamination and the weakness
  updraftEnd,
  blazeEnd, // a blaze burns its card (calcination), then counts down
  overloadEnd, // the overload counts down; a charged attack is spent
  leechEnd, // a toxic leech given by an effect
  fatiguesEnd, // before the rage: the fatigue following a rage starts on the next turn
  ragesEnd,
  doubleDamageEnd,
  magicCancelEnd,
  reflectsEnd,
  timedTheftsEnd,
  trapImmunityEnd,
  mistEnd,
  targetingEnd, // its targeting mark on the opponent
  parasiteEnd,
  moltWatch, // 2 turns ending with a negative status: the molt starts
  mutationQuiet, // 4 turns without one: one level of mutation more
  guardsEnd,
  gagEnd,
  charmEnd,
  skinsEnd, // a skin given for a few turns
  magicDurationEnd, // a magic with a duration is spent
  summonsEnd, // its creatures' turns count down
  equipmentEnd, // a worn-out weapon breaks
  backlashEnd, // a dodge return's tiredness (mechanics/dodge-return.ts)
  transformEnd, // a timed form counts down (mechanics/transformation.ts)
  windedEnd, // its opponent, left alone this turn, gets its breath back (mechanics/winded.ts)
];

// ── The skeletons ──

// Runs a strike's steps; the first exit taken ends them.
function strikes(c: Combat, at: Attack, steps: readonly StrikeStep[], st: Strike) {
  for (const step of steps) {
    const flow = step(c, at, st);
    if (flow) return flow;
  }
  return undefined;
}

// Its target fell: the rest of the attack goes to the fighter taking its place (relay.ts). Elsewhere,
// or with nobody left to send, the attack stops there.
function retarget(c: Combat, at: Attack): boolean {
  const next = standIn(c, at.d);
  if (next === at.d) return false;
  at.d = next;
  at.idd = id(c, next);
  return true;
}

// 3. The attack: whether it can, how many strikes, then each strike; the traps scan once it is done.
export function attack(c: Combat, a: Side): Flow {
  const d = opponent(c, a);
  const at: Attack = {
    a,
    d,
    ia: id(c, a),
    idd: id(c, d),
    blocked: false,
    blockStrikes: Infinity,
    riposte: null,
    strikes: 1,
    base: 1,
    swallowTried: 0,
  };
  if (run(c, at, CAN_ATTACK) || run(c, at, STRIKE_COUNT)) return 'stop';
  a.attacks++;
  emit(c, { type: 'attacked', side: at.ia, strikes: at.base });
  if (run(c, at, BEFORE_STRIKES)) return 'stop';
  for (let k = 0; k < at.strikes; k++) {
    if (at.d.hp <= 0 && !retarget(c, at)) break;
    if (k >= at.base) emit(c, { type: 'extraStrike', side: at.ia });
    else if (at.base > 1) emit(c, { type: 'strike', side: at.ia, index: k + 1, of: at.base });
    const st: Strike = { k, n: 0, blocked: false };
    let flow = strikes(c, at, STRIKE, st);
    // a strike a creature took whole: what the attack brings goes on that creature
    if (!flow && landed(at, st)) flow = strikes(c, at, st.guardUid ? GUARDED : LANDED, st);
    if (!flow) flow = strikes(c, at, AFTER_STRIKE, st);
    // a strike that stops the attack because its target fell: in a relay, the rest goes on
    if ((flow === 'stop' || flow === 'break') && (at.d.hp > 0 || a.hp <= 0 || !retarget(c, at))) {
      if (flow === 'stop') return 'stop';
      break;
    }
  }
  scan(c, { kind: 'attack', by: at.ia });
  return undefined;
}

// A card's steps, while it is in play: in a relay, a fighter that fell and gave way to the next one
// during the sequence (a missile, a detonation, a status tick) gets nothing more (relay.ts).
function runOn(c: Combat, s: Side, steps: readonly Step<Side>[]): Flow {
  for (const step of steps) {
    if (!inPlay(c, s)) return 'stop';
    if (step(c, s) === 'stop') return 'stop';
  }
  return undefined;
}

export const startTurn = (c: Combat, s: Side): Flow => runOn(c, s, START_OF_TURN);
export const everyTurn = (c: Combat, s: Side): Flow => runOn(c, s, EVERY_TURN);
export const endOfTurnEffects = (c: Combat, s: Side): Flow => runOn(c, s, END_OF_TURN_EFFECTS);
export const endTurn = (c: Combat, s: Side): Flow => runOn(c, s, END_OF_TURN);

// A card's turn, in a fixed order (the same for everyone, whether it plays first or second). The
// combat checks for a fallen card between two of them (simulate.ts).
export const TURN: ((c: Combat, s: Side) => Flow)[] = [
  startTurn, // 1. curse, regeneration, thefts, transcendence, programming
  ultimate, // 2.
  attack, // 3. and its effects: statuses, traps…
  chewing, // 4. when swallowing
  everyTurn, // 5. ATQ / HP growth, heal, random
  endOfTurnEffects, // 6. burn, poison, bleed, purifications, delayed damage
  endTurn, // 7. frost, fracture, fatigue, rage, double damage, reflect, trap immunity, timed thefts
];
