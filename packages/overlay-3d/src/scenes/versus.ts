// The « VS » screen, before a combat's first deal: like a fighting game's. Two slanted panels slide
// in from each edge, each in its fighter's rarity colour, with its drawing, its player, its name and
// its natures' badges; a white slash splits them; « VS » slams down in the middle (a flash, a ring,
// sparks, the screen shakes); then everything slides away and the cards are dealt.
//
// Its parts, by time: panels in (PANEL_IN ms), the slam, a hold (HOLD ms), panels out (PANEL_OUT ms).
// Positions are on the 1920 x 1080 stream.

import { Container, Graphics, Rectangle, Sprite, Text, Texture } from 'pixi.js';
import { RARITIES } from '../config/rarities.ts';
import { particleCount } from '../config/quality.ts';
import { Particles } from '../engine/particles.ts';
import { glowTexture } from '../engine/textures.ts';
import { detach, tween, wait } from '../engine/time.ts';
import { natureKey } from './natures.ts';

const W = 1920;
const H = 1080;
const PANEL_IN = 650;
const HOLD = 1900;
const PANEL_OUT = 500;
const SLANT = 160; // px: how far a panel's inner edge leans
const PANEL_W = W / 2 + SLANT; // each panel reaches past the middle, under the slash
const BAND_Y = 210; // the panels' band, top and height
const BAND_H = 660;

// What the screen shows of one side.
export type VersusSide = {
  pseudo: string;
  fighter: string;
  rarity: string | null; // raretes.nom
  drawing: Texture | null; // the fighter's drawing, when loaded
  flat?: boolean; // the drawing is the card's flattened image: only its art (its top) shows
  natures: readonly string[];
};

// A rarity's colour, by its name (config/rarities.ts); a common's grey when unknown.
function colourOf(rarity: string | null): number {
  const n = (rarity ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase();
  const tier = (['ggez', 'legendaire', 'epique', 'rare', 'commun'] as const).find((k) =>
    n.includes(k),
  );
  const hex = (tier && RARITIES[tier]?.colour) || RARITIES.commun.colour;
  return parseInt(hex.slice(1), 16);
}

export class CombatVersus {
  private readonly root = new Container({ label: 'versus' });
  private readonly resolution: number;
  private readonly textures: Readonly<Record<string, Texture>>;
  private readonly shake: (amp: number, ms: number) => void;

  constructor(o: {
    parent: Container;
    resolution: number;
    textures: Readonly<Record<string, Texture>>;
    shake: (amp: number, ms: number) => void;
  }) {
    this.resolution = o.resolution;
    this.textures = o.textures;
    this.shake = o.shake;
    o.parent.addChild(this.root);
  }

  private text(text: string, size: number, fill: number, stroke = 8, edge = 0x000000): Text {
    return new Text({
      text,
      resolution: this.resolution,
      style: {
        fontFamily: ['Lilita One', 'Arial Black', 'sans-serif'],
        fontSize: size,
        fill,
        stroke: { color: edge, width: stroke, join: 'round' },
        dropShadow: { color: 0x000000, alpha: 0.7, blur: 6, distance: 6, angle: Math.PI / 3 },
      },
    });
  }

  // One side's panel: a parallelogram from its edge past the middle, its drawing inside.
  private panel(side: 0 | 1, s: VersusSide): Container {
    const c = new Container();
    const colour = colourOf(s.rarity);
    const left = side === 0;
    // the shape, in the panel's own frame (x from 0 at the outer edge toward the middle)
    const shape = (g: Graphics) => {
      if (left)
        g.poly([0, BAND_Y, PANEL_W, BAND_Y, PANEL_W - SLANT, BAND_Y + BAND_H, 0, BAND_Y + BAND_H]);
      else
        g.poly([
          W - PANEL_W + SLANT,
          BAND_Y,
          W,
          BAND_Y,
          W,
          BAND_Y + BAND_H,
          W - PANEL_W,
          BAND_Y + BAND_H,
        ]);
      return g;
    };
    const base = shape(new Graphics()).fill({ color: 0x0b1020, alpha: 0.96 });
    const tint = shape(new Graphics()).fill({ color: colour, alpha: 0.28 });
    c.addChild(base, tint);
    // the drawing, big, toward the middle, cut by the shape
    if (s.drawing) {
      // a flattened card: its art only, above the plaque and the text
      const tex = s.flat
        ? new Texture({
            source: s.drawing.source,
            frame: new Rectangle(
              s.drawing.frame.x,
              s.drawing.frame.y + s.drawing.frame.height * 0.06,
              s.drawing.frame.width,
              s.drawing.frame.height * 0.46,
            ),
          })
        : s.drawing;
      const art = new Sprite({ texture: tex, anchor: 0.5 });
      const k = Math.max(
        (BAND_H * 1.15) / art.texture.height,
        (PANEL_W * 0.75) / art.texture.width,
      );
      art.scale.set(k);
      art.position.set(left ? PANEL_W * 0.5 : W - PANEL_W * 0.5, BAND_Y + BAND_H * 0.5);
      art.alpha = 0.9;
      const mask = shape(new Graphics()).fill({ color: 0xffffff });
      art.mask = mask;
      c.addChild(art, mask);
    }
    // its colour's glow along the band, and a bright edge
    const glow = new Sprite({ texture: glowTexture(), anchor: 0.5, tint: colour });
    glow.blendMode = 'add';
    glow.position.set(left ? 260 : W - 260, BAND_Y + BAND_H * 0.75);
    glow.width = 900;
    glow.height = 500;
    glow.alpha = 0.55;
    const edge = new Graphics();
    if (left)
      edge
        .moveTo(0, BAND_Y)
        .lineTo(PANEL_W, BAND_Y)
        .moveTo(0, BAND_Y + BAND_H)
        .lineTo(PANEL_W - SLANT, BAND_Y + BAND_H);
    else
      edge
        .moveTo(W, BAND_Y)
        .lineTo(W - PANEL_W + SLANT, BAND_Y)
        .moveTo(W, BAND_Y + BAND_H)
        .lineTo(W - PANEL_W, BAND_Y + BAND_H);
    edge.stroke({ width: 6, color: colour, alpha: 1 });
    c.addChild(glow, edge);
    // the player, the fighter, its natures: on the outer side, low
    const x0 = left ? 70 : W - 70;
    const pseudo = this.text(s.pseudo, 76, 0xffffff, 10);
    pseudo.anchor.set(left ? 0 : 1, 1);
    pseudo.position.set(x0, BAND_Y + BAND_H - 120);
    const name = this.text(s.fighter, 46, 0xfef3c7, 9);
    name.anchor.set(left ? 0 : 1, 1);
    name.position.set(x0, BAND_Y + BAND_H - 60);
    c.addChild(pseudo, name);
    s.natures
      .filter((k) => this.textures[natureKey(k)])
      .forEach((k, i) => {
        const icon = new Sprite({ texture: this.textures[natureKey(k)]!, anchor: 0.5 });
        icon.width = icon.height = 72;
        icon.position.set(left ? x0 + 36 + i * 84 : x0 - 36 - i * 84, BAND_Y + BAND_H - 230);
        c.addChild(icon);
      });
    return c;
  }

  // The whole screen, awaited: the deal starts once it is gone.
  async show(sides: readonly [VersusSide, VersusSide]): Promise<void> {
    this.root.parent?.addChild(this.root); // above the cards
    const back = new Graphics().rect(0, 0, W, H).fill({ color: 0x000000 });
    back.alpha = 0;
    const panels = [this.panel(0, sides[0]), this.panel(1, sides[1])] as const;
    const slash = new Graphics();
    slash.blendMode = 'add';
    this.root.addChild(back, panels[0], panels[1], slash);
    const away = [-PANEL_W - 40, PANEL_W + 40];
    panels.forEach((p, i) => (p.x = away[i]!));
    // in: the backdrop darkens, the panels slide in, fast at the end
    await tween(PANEL_IN, (u) => {
      back.alpha = 0.6 * u;
      const e = 1 - (1 - u) * (1 - u) * (1 - u);
      panels.forEach((p, i) => (p.x = away[i]! * (1 - e)));
    });
    // the slash between them, drawn top to bottom
    const sx0 = W / 2 + SLANT / 2;
    const sx1 = W / 2 - SLANT / 2;
    detach(
      tween(160, (u) => {
        slash.clear();
        const x = sx0 + (sx1 - sx0) * u;
        const y = BAND_Y - 60 + (BAND_H + 120) * u;
        slash.moveTo(sx0, BAND_Y - 60).lineTo(x, y);
        slash.stroke({ width: 22, color: 0xffffff, alpha: 0.25, cap: 'round' });
        slash.moveTo(sx0, BAND_Y - 60).lineTo(x, y);
        slash.stroke({ width: 6, color: 0xffffff, alpha: 1, cap: 'round' });
      }),
    );
    await wait(120);
    await this.slam();
    await wait(HOLD);
    // out: the panels slide back, the rest fades
    await tween(PANEL_OUT, (u) => {
      const e = u * u;
      panels.forEach((p, i) => (p.x = away[i]! * e));
      back.alpha = 0.6 * (1 - u);
      slash.alpha = 1 - u;
    });
    this.root.removeChildren().forEach((c) => c.destroy({ children: true }));
  }

  // « VS » slams down in the middle: a flash, a ring, sparks, the screen shakes.
  private async slam(): Promise<void> {
    const cx = W / 2;
    const cy = BAND_Y + BAND_H / 2;
    const vs = this.text('VS', 240, 0xfde047, 22, 0x7c2d12);
    vs.anchor.set(0.5);
    vs.position.set(cx, cy);
    const halo = new Sprite({ texture: glowTexture(), anchor: 0.5, tint: 0xfde68a });
    halo.blendMode = 'add';
    halo.position.set(cx, cy);
    const ring = new Graphics();
    ring.blendMode = 'add';
    ring.position.set(cx, cy);
    this.root.addChild(halo, ring, vs);
    vs.alpha = 0;
    await tween(180, (u) => {
      vs.alpha = u;
      vs.scale.set(3 - 2 * u * u);
    });
    this.shake(18, 380);
    const ps = new Particles(this.root);
    const n = particleCount(80);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = 400 + Math.random() * 900;
      ps.add({
        x: cx,
        y: cy,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v - 150,
        life: 0.5 + Math.random() * 0.6,
        size: 10 + Math.random() * 10,
        tint: i % 3 ? 0xfde68a : 0xffffff,
        gravity: 800,
        drag: 2,
        stretch: 4,
      });
    }
    detach(wait(1500).then(() => ps.stop()));
    detach(
      tween(600, (u) => {
        halo.width = halo.height = 300 + 900 * u;
        halo.alpha = 1 - u;
        ring.clear();
        ring
          .circle(0, 0, 80 + 520 * u)
          .stroke({ width: 18 * (1 - u) + 2, color: 0xffffff, alpha: 1 - u });
      }),
    );
    // VS breathes a little while it stays
    detach(
      tween(HOLD + 200, (u) => {
        if (!vs.destroyed) vs.scale.set(1 + 0.04 * Math.sin(u * Math.PI * 4));
      }),
    );
  }

  destroy(): void {
    this.root.destroy({ children: true });
  }
}
