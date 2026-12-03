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
import { tween } from '../engine/time.ts';
import type { CombatLine } from '../input/combat-message.ts';

type Slot = 'arme' | 'protection';

const BADGE = 92; // px, a square with round corners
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
        );
      case 'equipement_absorbe': {
        const b = this.badges[side].protection;
        if (b) {
          b.val = num(l.raw['reste']);
          this.refresh('protection', b);
          await this.shiver(b);
        }
        return;
      }
      case 'equipement_forge': {
        const b = this.badges[side][slot];
        if (b) {
          b.val = num(l.raw['n']);
          this.refresh(slot, b);
          await tween(360, (u) => b.root.scale.set(1 + 0.3 * Math.sin(Math.PI * u)));
        }
        return;
      }
      case 'equipement_vol': {
        // the thief's line: the item leaves the other side (its own wear line follows)
        const from = num(l.raw['de']) === 0 ? 0 : 1;
        await this.drop(from, slot);
        return;
      }
      case 'equipement_fin':
        return this.drop(side, slot);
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
  ): Promise<void> {
    const old = this.badges[side][slot];
    if (old) old.root.destroy({ children: true });
    const look = LOOK[slot];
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
    // hooked on the card's inner edge, half over it
    const inner = side === 0 ? 1 : -1;
    root.position.set(
      COMBAT.place.fighterX[side]! + inner * (CARD_W / 2),
      COMBAT.place.y + look.dy,
    );
    this.root.addChild(root);
    const b: Badge = { root, label, val, uses };
    this.badges[side][slot] = b;
    root.alpha = 0;
    await tween(
      320,
      (u) => {
        root.alpha = u;
        root.scale.set(0.5 + 0.5 * u);
      },
      'out-back',
    );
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

  clear(side: 0 | 1): void {
    for (const b of Object.values(this.badges[side])) b?.root.destroy({ children: true });
    this.badges[side] = {};
  }
}
