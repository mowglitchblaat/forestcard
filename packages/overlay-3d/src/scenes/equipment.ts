// The fighters' equipment (packages/engine mechanics/equipment.ts): two badges hooked on the inner
// edge of each fighter's card, the side facing the opponent: the weapon above, the protection under
// it. The scene reads the journal's lines (k: equipement, equipement_absorbe, equipement_fin,
// equipement_vol, equipement_forge) and draws nothing else.
//
// Each badge shows the item's pictogram and its numbers: the weapon's +ATQ, the protection's damage
// still to take. It shudders when the protection takes a blow, glows when a
// forge improves it, and fades when the item breaks or is stolen.

import { Container, Graphics, Sprite, Text, type Texture } from 'pixi.js';
import { COMBAT } from '../config/combat.ts';
import { glowTexture } from '../engine/textures.ts';
import { every, tween } from '../engine/time.ts';
import { ringTexture } from '../kit/draw.ts';
import type { CombatLine } from '../input/combat-message.ts';
import { MiniFx } from './mini-fx.ts';

type Slot = 'arme' | 'protection';

const BADGE = 92; // px, a square with round corners

// Its rarity's aura (the Arsenal), by tier, as on the site (index.css tier-frame): none for common;
// a soft halo for rare; a breathing halo and a ring of its colour turning for épique; for légendaire, a brighter breathing halo and a
// golden ring turning around it; for GGEZ, a halo whose colour runs through the rainbow.
type Tier = 'commun' | 'rare' | 'epique' | 'legendaire' | 'ggez' | 'autre';
const TIERS = ['ggez', 'legendaire', 'epique', 'rare', 'commun'] as const;
const tierOf = (name: string): Tier => {
  const n = name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
  return TIERS.find((k) => n.includes(k)) ?? 'autre';
};
const RAINBOW = [0xff3b6b, 0xffb703, 0x5eead4, 0x60a5fa, 0xc084fc];
function aura(root: Container, tier: Tier, tint: number): void {
  if (tier === 'commun' || tier === 'autre') return;
  const halo = new Sprite({ texture: glowTexture(), anchor: 0.5, tint });
  halo.blendMode = 'add';
  halo.width = halo.height = BADGE * 1.9;
  halo.alpha = tier === 'rare' ? 0.35 : 0.5;
  root.addChildAt(halo, 0);
  if (tier === 'rare') return;
  // épique: a ring in its colour; légendaire: golden; GGEZ: rainbow
  const ring =
    tier === 'epique'
      ? new Sprite({ texture: ringTexture(), anchor: 0.5, tint })
      : tier === 'legendaire' || tier === 'ggez'
        ? new Sprite({
            texture: ringTexture(),
            anchor: 0.5,
            tint: tier === 'ggez' ? 0xffffff : 0xffd166,
          })
        : null;
  if (ring) {
    ring.blendMode = 'add';
    ring.width = ring.height = BADGE * 1.45;
    ring.alpha = 0.55;
    root.addChildAt(ring, 1);
  }
  every(root, (_dt, t) => {
    const k = tier === 'epique' ? 0.5 : 0.55;
    halo.alpha = k + 0.25 * Math.sin(t * (tier === 'epique' ? 2.6 : 3.2));
    if (ring) ring.rotation = t * 0.9;
    if (tier === 'ggez') {
      const i = Math.floor(t * 1.5) % RAINBOW.length;
      halo.tint = RAINBOW[i]!;
      if (ring) ring.tint = RAINBOW[(i + 2) % RAINBOW.length]!;
    }
  });
}
const CARD_W = (COMBAT.place.fighter * 2) / 3; // a card is 2 wide for 3 high
const LOOK: Record<Slot, { fill: number; edge: number; icon: string; dy: number }> = {
  arme: { fill: 0x7c2d12, edge: 0xfb923c, icon: '🗡️', dy: -130 },
  protection: { fill: 0x1e3a5f, edge: 0x7dd3fc, icon: '🛡️', dy: -26 },
};

type Badge = { root: Container; label: Text; val: number; uses: number };

const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
const slotOf = (v: unknown): Slot => (v === 'protection' ? 'protection' : 'arme');

export class CombatEquipment {
  private readonly root = new Container({ label: 'equipment' });
  private readonly badges: [Partial<Record<Slot, Badge>>, Partial<Record<Slot, Badge>>] = [{}, {}];
  private fighters: [string, string] = ['', ''];
  private readonly resolution: number;
  private readonly textures: Readonly<Record<string, Texture>>;
  private readonly imageKey: (path: string) => string;

  constructor(o: {
    parent: Container;
    resolution: number;
    textures: Readonly<Record<string, Texture>>;
    imageKey: (path: string) => string;
  }) {
    this.resolution = o.resolution;
    this.textures = o.textures;
    this.imageKey = o.imageKey;
    o.parent.addChild(this.root);
    this.fx = new MiniFx(o.parent); // over the badges
  }
  private readonly fx: MiniFx;

  // Where a side's badge of a slot hangs: on its card's inner edge.
  private spot(side: 0 | 1, slot: Slot): { x: number; y: number } {
    const inner = side === 0 ? 1 : -1;
    return {
      x: COMBAT.place.fighterX[side]! + inner * (CARD_W / 2),
      y: COMBAT.place.y + LOOK[slot].dy,
    };
  }

  async line(l: CombatLine): Promise<void> {
    // a new fighter on a side: its equipment left with the one before
    if (l.players)
      l.players.forEach((p, i) => {
        if (i > 1) return;
        if (this.fighters[i] && this.fighters[i] !== p.fighter.name) this.clear(i as 0 | 1);
        this.fighters[i] = p.fighter.name;
      });
    if (!l.k?.startsWith('equipement') || (l.c !== 0 && l.c !== 1)) return;
    const side = l.c;
    const slot = slotOf(l.raw['s']);
    switch (l.k) {
      case 'equipement':
        return this.wear(
          side,
          slot,
          num(l.raw['n']),
          num(l.raw['tours']),
          typeof l.raw['img'] === 'string' ? l.raw['img'] : '',
          typeof l.raw['coul'] === 'string' ? l.raw['coul'] : '',
          typeof l.raw['rar'] === 'string' ? l.raw['rar'] : '',
        );
      case 'equipement_absorbe': {
        const b = this.badges[side].protection;
        if (b) {
          b.val = num(l.raw['reste']);
          this.refresh('protection', b);
          this.fx.shield(b.root.x, b.root.y, LOOK.protection.edge, BADGE);
          await this.shiver(b);
        }
        return;
      }
      case 'equipement_forge': {
        const b = this.badges[side][slot];
        if (b) {
          b.val = num(l.raw['n']);
          this.refresh(slot, b);
          this.fx.forge(b.root.x, b.root.y, BADGE);
          await tween(360, (u) => b.root.scale.set(1 + 0.3 * Math.sin(Math.PI * u)));
        }
        return;
      }
      case 'equipement_vol': {
        // the thief's line: the item leaves the other side (its own wear line follows)
        const from = num(l.raw['de']) === 0 ? 0 : 1;
        await this.fly(from, side, slot);
        return;
      }
      case 'equipement_fin': {
        const b = this.badges[side][slot];
        // destroyed or spent: it shatters; worn out: it fades
        if (b) this.fx.end(b.root.x, b.root.y, LOOK[slot].edge, BADGE, l.raw['r'] !== 'used');
        return this.drop(side, slot);
      }
      case 'equipement_absorbee':
        return this.absorbed(side, slot);
    }
  }

  private text(slot: Slot, b: Pick<Badge, 'val' | 'uses'>): string {
    // the weapon's attacks left are not followed (no line per attack): its bonus only
    return slot === 'arme' ? `+${b.val}` : `${b.val}`;
  }

  private refresh(slot: Slot, b: Badge): void {
    b.label.text = this.text(slot, b);
  }

  private async wear(
    side: 0 | 1,
    slot: Slot,
    val: number,
    uses: number,
    image: string,
    color = '', // its rarity's colour (the Arsenal): its edge
    rarity = '', // its rarity's name (the Arsenal): its aura
  ): Promise<void> {
    const old = this.badges[side][slot];
    if (old) old.root.destroy({ children: true });
    const hex = /^#?[0-9a-f]{6}$/i.test(color) ? parseInt(color.replace('#', ''), 16) : null;
    const look = { ...LOOK[slot], ...(hex != null ? { edge: hex } : {}) };
    const root = new Container();
    const face = new Graphics()
      .roundRect(-BADGE / 2, -BADGE / 2, BADGE, BADGE, 18)
      .fill(look.fill)
      .stroke({ color: look.edge, width: 4 });
    const icon = new Text({
      text: look.icon,
      anchor: 0.5,
      resolution: this.resolution,
      style: { fontSize: 38 },
    });
    icon.y = -12;
    const label = new Text({
      text: this.text(slot, { val, uses }),
      anchor: 0.5,
      resolution: this.resolution,
      style: {
        fontFamily: ['Lilita One', 'Arial Black', 'sans-serif'],
        fontSize: 22,
        fill: 0xffffff,
        stroke: { color: 0x000000, width: 4, join: 'round' },
      },
    });
    label.y = BADGE / 2 - 20;
    // its Arsenal image, when it has one: it fills the badge, under its edge and its number
    const tex = image ? this.textures[this.imageKey(image)] : undefined;
    if (tex) {
      const art = new Sprite({ texture: tex, anchor: 0.5 });
      art.scale.set(Math.max((BADGE - 8) / tex.width, (BADGE - 8) / tex.height));
      const mask = new Graphics()
        .roundRect(-BADGE / 2 + 4, -BADGE / 2 + 4, BADGE - 8, BADGE - 8, 14)
        .fill(0xffffff);
      art.mask = mask;
      const edge = new Graphics()
        .roundRect(-BADGE / 2, -BADGE / 2, BADGE, BADGE, 18)
        .stroke({ color: look.edge, width: 4 });
      root.addChild(face, art, mask, edge, label);
    } else root.addChild(face, icon, label);
    aura(root, tierOf(rarity), look.edge);
    // hooked on the card's inner edge, half over it: it falls in from above, lands with a flash
    const at = this.spot(side, slot);
    root.position.set(at.x, at.y - 160);
    this.root.addChild(root);
    const b: Badge = { root, label, val, uses };
    this.badges[side][slot] = b;
    root.alpha = 0;
    await tween(
      300,
      (u) => {
        root.alpha = Math.min(1, u * 2);
        root.y = at.y - 160 * (1 - u) * (1 - u);
        root.rotation = 0.5 * (1 - u);
      },
      'in-out-quad',
    );
    this.fx.appear(at.x, at.y, look.edge, BADGE);
    await tween(160, (u) => root.scale.set(1 + 0.18 * Math.sin(Math.PI * u)));
  }

  private async shiver(b: Badge): Promise<void> {
    const x = b.root.x;
    await tween(240, (u) => (b.root.x = x + 6 * Math.sin(u * Math.PI * 6) * (1 - u)));
  }

  private async drop(side: 0 | 1, slot: Slot): Promise<void> {
    const b = this.badges[side][slot];
    if (!b) return;
    delete this.badges[side][slot];
    const y = b.root.y;
    await tween(300, (u) => {
      b.root.alpha = 1 - u;
      b.root.y = y + 30 * u;
      b.root.rotation = 0.4 * u;
    });
    b.root.destroy({ children: true });
  }

  // A stolen item: its badge flies across to the thief, a streak behind it (the thief's own badge
  // comes with its wear line).
  private async fly(from: 0 | 1, to: 0 | 1, slot: Slot): Promise<void> {
    const b = this.badges[from][slot];
    if (!b) return;
    delete this.badges[from][slot];
    const a = { x: b.root.x, y: b.root.y };
    const z = this.spot(to, slot);
    this.fx.trail(a.x, a.y, z.x, z.y, LOOK[slot].edge, 18);
    await tween(
      420,
      (u) => {
        b.root.position.set(
          a.x + (z.x - a.x) * u,
          a.y + (z.y - a.y) * u - Math.sin(Math.PI * u) * 120,
        );
        b.root.rotation = Math.PI * 2 * u;
      },
      'in-out-quad',
    );
    b.root.destroy({ children: true });
  }

  // A living weapon takes an item into itself: its pictogram comes down into the card's heart and melts
  // in a glow.
  private async absorbed(side: 0 | 1, slot: Slot): Promise<void> {
    const look = LOOK[slot];
    const icon = new Text({
      text: look.icon,
      anchor: 0.5,
      resolution: this.resolution,
      style: { fontSize: 64 },
    });
    const at = this.spot(side, slot);
    const cx = COMBAT.place.fighterX[side]!,
      cy = COMBAT.place.y;
    icon.position.set(at.x, at.y - 140);
    this.root.addChild(icon);
    await tween(
      520,
      (u) => {
        icon.position.set(at.x + (cx - at.x) * u, at.y - 140 + (cy - at.y + 140) * u);
        icon.alpha = 1 - u * 0.6;
        icon.scale.set(1 - 0.5 * u);
      },
      'in-out-quad',
    );
    this.fx.glow(cx, cy, look.edge, CARD_W * 1.2);
    this.fx.forge(cx, cy, BADGE);
    icon.destroy();
  }

  clear(side: 0 | 1): void {
    for (const b of Object.values(this.badges[side])) b?.root.destroy({ children: true });
    this.badges[side] = {};
  }
}
