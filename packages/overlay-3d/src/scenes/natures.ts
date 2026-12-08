// The fighters' natures (packages/engine mechanics/nature.ts): their icons laid on each fighter's
// card, never drawn into it, as on the site (apps/web components/nature-badges.tsx): in the frame's
// notch, top centre; on a GGEZ card, whose top holds the word GGEZ, on the drawing, top right. The
// scene reads the players of the lines that start a combat, an overtime or a relay (their fighter's
// natures) and the lines `nature_immunite`: the badge lights up and « Insensible » rises from it.

import { Container, Sprite, Text, type Texture } from 'pixi.js';
import { COMBAT } from '../config/combat.ts';
import { glowTexture } from '../engine/textures.ts';
import { detach, every, tween } from '../engine/time.ts';
import type { CombatLine } from '../input/combat-message.ts';

// A texture's key is its address on the site (assets/cadres).
export const natureKey = (cle: string): string => `cadres/nature-${cle}.webp`;

const SIZE = 58; // px, one icon
const CARD_H = COMBAT.place.fighter;
const CARD_W = (CARD_H * 2) / 3;

type Badges = { fighter: string; root: Container; icons: Map<string, Sprite> };

const isGgez = (rarity: string | null): boolean => !!rarity && /ggez/i.test(rarity);

export class CombatNatures {
  private readonly root = new Container({ label: 'natures' });
  private readonly sides: [Badges | null, Badges | null] = [null, null];
  private readonly resolution: number;
  private readonly textures: Readonly<Record<string, Texture>>;

  constructor(o: {
    parent: Container;
    resolution: number;
    textures: Readonly<Record<string, Texture>>;
  }) {
    this.resolution = o.resolution;
    this.textures = o.textures;
    o.parent.addChild(this.root);
    // the cards' layer is made when the combat deals them, after this scene: the icons stay above
    // whatever is added after them (cards, a new fighter of a relay)
    every(this.root, () => {
      const p = this.root.parent;
      if (p && p.children[p.children.length - 1] !== this.root) p.addChild(this.root);
    });
  }

  line(l: CombatLine): void {
    if (l.players)
      l.players.forEach((p, i) => {
        if (i > 1) return;
        const side = i as 0 | 1;
        if (this.sides[side]?.fighter === p.fighter.name) return;
        this.clear(side);
        this.show(side, p.fighter.name, p.natures ?? [], isGgez(p.fighter.rarity));
      });
    if (l.k === 'nature_immunite' && (l.c === 0 || l.c === 1))
      detach(this.immune(l.c, typeof l.raw['n'] === 'string' ? l.raw['n'] : ''));
  }

  private show(side: 0 | 1, fighter: string, natures: readonly string[], ggez: boolean): void {
    const root = new Container();
    const icons = new Map<string, Sprite>();
    const list = natures.filter((k) => this.textures[natureKey(k)]);
    list.forEach((k, i) => {
      const icon = new Sprite({ texture: this.textures[natureKey(k)]!, anchor: 0.5 });
      icon.width = icon.height = SIZE;
      // side by side in the notch; stacked down the drawing's corner on a GGEZ card
      if (ggez) icon.position.set(0, i * (SIZE + 4));
      else icon.position.set((i - (list.length - 1) / 2) * (SIZE + 4), 0);
      root.addChild(icon);
      icons.set(k, icon);
    });
    const x = COMBAT.place.fighterX[side]!;
    const top = COMBAT.place.y - CARD_H / 2;
    if (ggez) root.position.set(x + CARD_W * 0.36, top + CARD_H * 0.12);
    else root.position.set(x, top + SIZE * 0.42);
    root.alpha = 0;
    this.root.addChild(root);
    this.sides[side] = { fighter, root, icons };
    detach(tween(400, (u) => (root.alpha = u)));
  }

  // A status or an effect its nature keeps off it: the badge lights up, « Insensible » rises.
  private async immune(side: 0 | 1, nature: string): Promise<void> {
    const b = this.sides[side];
    if (!b) return;
    const icon = b.icons.get(nature) ?? [...b.icons.values()][0];
    if (!icon) return;
    const at = { x: b.root.x + icon.x, y: b.root.y + icon.y };
    const halo = new Sprite({ texture: glowTexture(), anchor: 0.5, tint: 0xfde68a });
    halo.blendMode = 'add';
    halo.position.set(at.x, at.y);
    halo.width = halo.height = SIZE * 2.4;
    const word = new Text({
      text: 'Insensible',
      anchor: 0.5,
      resolution: this.resolution,
      style: {
        fontFamily: ['Lilita One', 'Arial Black', 'sans-serif'],
        fontSize: 30,
        fill: 0xfef3c7,
        stroke: { color: 0x000000, width: 5, join: 'round' },
      },
    });
    word.position.set(at.x, at.y - SIZE * 0.7);
    this.root.addChild(halo, word);
    const base = icon.scale.x;
    await tween(900, (u) => {
      halo.alpha = Math.sin(Math.PI * u);
      icon.scale.set(base * (1 + 0.35 * Math.sin(Math.PI * Math.min(1, u * 2))));
      word.alpha = u < 0.7 ? 1 : (1 - u) / 0.3;
      word.y = at.y - SIZE * 0.7 - 50 * u;
    });
    icon.scale.set(base);
    halo.destroy();
    word.destroy();
  }

  clear(side: 0 | 1): void {
    this.sides[side]?.root.destroy({ children: true });
    this.sides[side] = null;
  }

  destroy(): void {
    this.root.destroy({ children: true });
  }
}
