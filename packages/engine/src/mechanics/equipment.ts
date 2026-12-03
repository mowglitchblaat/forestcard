// Equipment (équipement, December 2026): a weapon and a protection a fighter wears in combat. Rules
// decided by the author (December 3, 2026):
//   - two slots per fighter: weapon (arme) and protection; a new item in a taken slot replaces the
//     old one;
//   - weapon: +`val` ATQ on each strike of its owner's basic attack; it wears out with its attacks
//     (`durabilite` attacks, then it breaks; empty: it never wears out);
//   - protection: takes `val` damage in all before breaking (the basic attack's strikes, breaths and
//     missiles), after a protector creature and before a sedimentation shield;
//   - an equipment effect is given by an ultimate, a magic, a trap, or a passive (worn when its
//     fighter comes into play); stealing one (vol_equipement) moves it to the thief's side,
//     replacing what was there; breaking one (brise_equipement) destroys it;
//   - a forge may improve an item worn (forge.ts): its value grows, 3 forges per item at most;
//   - it belongs to its fighter: a relay or a death takes it away with its card's state;
//   - the Arsenal (rules.arsenal, 106-arsenal.sql): an effect naming an item (`objet`) takes its
//     current values and image from it; the creation forge draws among its active items;
//   - a living weapon (arme_vivante) never wears an item: it absorbs half of its power instead, a
//     weapon's +ATQ as ATQ, a protection's value as PV (max and current), for the whole combat, and
//     its properties with their chances and values halved;
//   - properties (`proprietes`, decided December 3, 2026): an item may give its wearer any passive
//     of the game (statuses on its strikes, a skin, a reflection, a dodge…), while it is worn; they
//     go with it when it breaks or is stolen;
//   - a protection without a value (`val` empty, with properties) takes no damage: it wears out
//     after `durabilite` hits taken (empty: never).

import type { Attack, Strike } from '../combat/attack.ts';
import { emit, id, round, type Combat } from '../combat/combat.ts';
import type { EffectContext, EffectRules } from '../combat/effect-context.ts';
import type { Flow, StrikeFlow } from '../combat/flow.ts';
import type { Side } from '../combat/state.ts';
import { normalizePassives } from '../combat/state.ts';
import type { EffectData } from '../model/card.ts';

export type EquipSlot = 'arme' | 'protection';
export const EQUIP_FORGE_MAX = 3;

export type Equip = {
  slot: EquipSlot;
  name: string; // its name (`nom`)
  image: string | null; // its Arsenal image (a path in the cards' storage)
  color: string | null; // its rarity's colour (Arsenal)
  rarity: string | null; // its rarity's name (Arsenal): its aura on the overlays
  val: number; // weapon: ATQ more per strike; protection: damage it can still take
  uses: number; // weapon: attacks left; protection without a value: hits left (0: never wears out)
  forged: number; // forges it took
  spent: boolean; // a weapon with no attack left: it breaks at the end of its owner's turn
  absorbs: boolean; // a protection with a value: it takes damage (else only its properties)
  passives: EffectData[]; // its properties: the passives it gives its wearer
};

// Its part of a card's status (combat/state.ts).
export type EquipmentState = { weapon: Equip | null; armour: Equip | null };
export const equipmentState = (): EquipmentState => ({ weapon: null, armour: null });

const countOf = (v: unknown): number => Math.max(0, parseInt(String(v), 10) || 0);
const slotOf = (e: EffectData): EquipSlot =>
  e.emplacement === 'protection' ? 'protection' : 'arme';
const itemIn = (s: Side, slot: EquipSlot): Equip | null =>
  slot === 'arme' ? s.status.weapon : s.status.armour;
// Puts item in s's slot (null: empties it): the old item's properties leave its passives, the new
// one's come in (marked with their slot: a forge's copy keeps the mark).
const put = (s: Side, slot: EquipSlot, item: Equip | null) => {
  if (slot === 'arme') s.status.weapon = item;
  else s.status.armour = item;
  s.passives = s.passives.filter((p) => p.fromItem !== slot);
  if (!item?.passives.length) return;
  s.passives = [...s.passives, ...item.passives.map((p) => ({ ...p, fromItem: slot }))];
  s.status.reacts ||= item.passives.some((p) =>
    ['reaction', 'mutation', 'mue'].includes(String(p.type)),
  );
  if (item.passives.some((p) => p.type === 'evite_mort'))
    s.status.avoidDeathCharges = Math.max(s.status.avoidDeathCharges, 1);
};

// The passives s holds from its items (a transformation keeps them: transformation.ts).
export const gearPassives = (s: Side): EffectData[] => s.passives.filter((p) => !!p.fromItem);

// Half of a property, for a living weapon: its chances and values halved (1 at least).
const HALVED = ['chance', 'val', 'pctpv', 'degtour', 'niveau'] as const;
function halved(p: EffectData): EffectData {
  const q: Record<string, unknown> = { ...p };
  for (const k of HALVED) {
    const v = Number(q[k]);
    if (Number.isFinite(v) && v > 0) q[k] = Math.max(1, round(v / 2));
  }
  return q as EffectData;
}

// The values a new item gets when the admin leaves `val` empty.
const DEFAULT_VAL: Record<EquipSlot, number> = { arme: 4, protection: 20 };

// ── Wearing ──

export function wear(c: Combat, s: Side, item: Equip, forged = false): void {
  if (s.hp <= 0) return;
  if (s.passives.some((q) => q.type === 'arme_vivante')) {
    // a living weapon absorbs half of its power
    const gain = Math.max(1, round(item.val / 2));
    if (item.slot === 'arme') s.atq += gain;
    else if (item.absorbs) {
      s.maxHp += gain;
      s.hp += gain;
    }
    // and its properties, halved, for the whole combat
    if (item.passives.length) s.passives = [...s.passives, ...item.passives.map(halved)];
    emit(c, { type: 'itemAbsorbed', side: id(c, s), slot: item.slot, name: item.name, gain });
    return;
  }
  const replaced = !!itemIn(s, item.slot);
  put(s, item.slot, item);
  emit(c, {
    type: 'itemWorn',
    side: id(c, s),
    slot: item.slot,
    name: item.name,
    image: item.image,
    color: item.color,
    rarity: item.rarity,
    val: item.val,
    uses: item.uses,
    replaced,
    ...(forged ? { forged: true as const } : {}),
  });
}

// The item an equipment effect gives: its Arsenal item's current values when it names one, else its
// own.
export function itemOf(e: EffectData, c?: Combat): Equip {
  const ref = e.objet != null && e.objet !== '' ? String(e.objet) : '';
  const a = ref ? c?.rules.arsenal?.find((k) => String(k.id) === ref) : undefined;
  const src: EffectData = a
    ? {
        ...e,
        nom: a.nom,
        emplacement: a.emplacement,
        val: a.val ?? 0,
        durabilite: a.durabilite ?? 0,
        proprietes: (a.proprietes ?? null) as EffectData | null,
      }
    : e;
  const slot = slotOf(src);
  const passives = normalizePassives(src.proprietes);
  // an item with properties and no value gives only them (a protection then takes no damage)
  const val = countOf(src.val) || (passives.length ? 0 : DEFAULT_VAL[slot]);
  const absorbs = slot === 'protection' && val > 0;
  return {
    slot,
    name: src.nom && src.nom !== 'pictogramme' ? String(src.nom) : slot,
    image: a ? (a.image ?? null) : typeof e.img === 'string' ? e.img : null,
    color: a?.couleur ?? null,
    rarity: a?.rarete ?? null,
    val,
    uses: slot === 'arme' || !absorbs ? countOf(src.durabilite) : 0,
    forged: 0,
    spent: false,
    absorbs,
    passives,
  };
}

export function equipEffect({ c, e, o }: EffectContext): void {
  wear(c, o, itemOf(e, c));
}

// When cards come into play: their equipment passive gives them their item (simulate.ts, relay.ts).
export function equipmentPassives(c: Combat, order: Side[]): void {
  order.forEach((s) => {
    for (const p of s.passives.filter((q) => q.type === 'equipement')) wear(c, s, itemOf(p, c));
  });
}

// ── Breaking, stealing ──

function breakItem(
  c: Combat,
  s: Side,
  slot: EquipSlot,
  reason: 'used' | 'spent' | 'destroyed',
): void {
  if (!itemIn(s, slot)) return;
  put(s, slot, null);
  emit(c, { type: 'equipmentBroken', side: id(c, s), slot, reason });
}

// The slot an effect aims at on x: its `emplacement`, or at random among those worn.
function aimed(c: Combat, x: Side, e: EffectData): EquipSlot | null {
  if (e.emplacement === 'arme' || e.emplacement === 'protection')
    return itemIn(x, e.emplacement) ? e.emplacement : null;
  const worn = (['arme', 'protection'] as const).filter((k) => itemIn(x, k));
  if (worn.length < 2) return worn[0] ?? null;
  return c.random() < 0.5 ? 'arme' : 'protection';
}

export function stealEquipmentEffect({ c, e, o, x }: EffectContext): void {
  const slot = aimed(c, x, e);
  const item = slot ? itemIn(x, slot) : null;
  if (!slot || !item) return;
  put(x, slot, null);
  emit(c, { type: 'equipmentStolen', side: id(c, o), from: id(c, x), slot });
  wear(c, o, item);
}

export function breakEquipmentEffect({ c, e, x }: EffectContext): void {
  const slot = aimed(c, x, e);
  if (slot) breakItem(c, x, slot, 'destroyed');
}

// ── In the attack ──

// The weapon: +val on each strike of its owner's basic attack (a step of STRIKE, after strikePower);
// its first strike counts one attack.
export function weaponStrike(_c: Combat, { a }: Attack, st: Strike): StrikeFlow {
  const w = a.status.weapon;
  if (!w || w.spent || st.n <= 0) return undefined;
  st.n += w.val;
  if (st.k === 0 && w.uses > 0 && --w.uses <= 0) w.spent = true;
  return undefined;
}

// The protection: it takes the strike, up to what it can still take (a step of STRIKE, after a
// protector creature, before a sedimentation shield).
export function armourStrike(c: Combat, { d }: Attack, st: Strike): StrikeFlow {
  if (st.n <= 0) return undefined;
  st.n = armourShot(c, d, st.n);
  if (st.n <= 0) st.blocked = true;
  return undefined;
}

// The protection against a breath or missiles (block.ts reduce), or a strike. Returns what is left.
export function armourShot(c: Combat, d: Side, n: number): number {
  const p = d.status.armour;
  if (!p || n <= 0) return n;
  if (!p.absorbs) {
    // it takes no damage: a hit wears it
    if (p.uses > 0 && --p.uses <= 0) breakItem(c, d, 'protection', 'used');
    return n;
  }
  const taken = Math.min(p.val, n);
  p.val -= taken;
  emit(c, { type: 'equipmentAbsorbed', side: id(c, d), amount: taken, left: p.val });
  if (p.val <= 0) breakItem(c, d, 'protection', 'spent');
  return n - taken;
}

// End of its owner's turn (a step of END_OF_TURN): a worn-out weapon breaks.
export function equipmentEnd(c: Combat, s: Side): Flow {
  if (s.status.weapon?.spent) breakItem(c, s, 'arme', 'used');
  return undefined;
}

// ── Forge (forge.ts) ──

// The items o can still forge.
export const forgeableItems = (o: Side): Equip[] =>
  [o.status.weapon, o.status.armour].filter((k): k is Equip => !!k && k.forged < EQUIP_FORGE_MAX);

// A forge on an item: its value grows by 15 to 35 % (1 at least).
export function forgeItem(c: Combat, o: Side, item: Equip): void {
  const from = item.val;
  const gain = Math.max(1, round((from * (15 + c.random() * 20)) / 100));
  item.val = from + gain;
  item.forged++;
  emit(c, {
    type: 'equipmentForged',
    side: id(c, o),
    slot: item.slot,
    from,
    to: item.val,
    level: item.forged,
    max: EQUIP_FORGE_MAX,
  });
}

// Its effects (the registry of effects.ts).
export const effects = {
  equipement: { run: equipEffect, withoutTarget: true },
  vol_equipement: { run: stealEquipmentEffect },
  brise_equipement: { run: breakEquipmentEffect },
} satisfies EffectRules;
