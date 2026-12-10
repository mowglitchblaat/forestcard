// The « VS » screen, before a combat's first deal: like a fighting game's. Two slanted panels slide
// in from each edge, one per player: the banner they chose (db 115-ecran-vs.sql: an image, or its
// colour when it has none, edged by the player's frame: Basique a plain line in its colour; Bronze,
// Argent, Or in metal, the gold sparkling: db 116-ecran-vs-bases.sql), their
// showcase of tournament trophies (top, 3 at most), the belts they hold (low, one per row, 3 at
// most), their pseudo and the banner's name.
// Never their cards: those are revealed when they turn. A white slash splits the panels; « VS » slams
// down in the middle (a flash, a ring, sparks, the screen shakes); then everything slides away.
//
// Its parts, by time: panels in (PANEL_IN ms), the slam, a hold (HOLD ms), panels out (PANEL_OUT ms).
// Positions are on the 1920 x 1080 stream.

import { Container, Graphics, Sprite, Text, type Texture, TilingSprite } from 'pixi.js';
import { particleCount } from '../config/quality.ts';
import { Particles } from '../engine/particles.ts';
import { glowTexture } from '../engine/textures.ts';
import { detach, tween, wait } from '../engine/time.ts';
import { beltKey } from './belts.ts';

const W = 1920;
const H = 1080;
const PANEL_IN = 650;
const HOLD = 1900;
const PANEL_OUT = 500;
const SLANT = 160; // px: how far a panel's inner edge leans
const PANEL_W = W / 2 + SLANT; // each panel reaches past the middle, under the slash
// Where the panels meet: a slash through the screen's middle, leaning SLANT over the band's height
// (SLANT / 2 right of the middle at its top, SLANT / 2 left at its bottom), so both players get the
// same room. The right panel lies over the left one along it.
const junction = (y: number): number => W / 2 + SLANT / 2 - (SLANT * (y - BAND_Y)) / BAND_H;
const BAND_Y = 210; // the panels' band, top and height
const BAND_H = 660;

// What the screen shows of one side.
export type VersusSide = {
  pseudo: string;
  banner: string; // the banner's name ('' : none shown)
  colour: string; // #rrggbb: the banner's colour, its whole look when it has no image
  image: Texture | null; // the banner's image (no text on it), when loaded
  frame: 'bronze' | 'argent' | 'or' | null; // the player's frame (null: Basique)
  trophies: readonly { image: Texture; place: number }[]; // shown, 3 at most (place 0: a scarf)
  belts: readonly string[]; // the belts the player holds: 'rare', 'epique', 'libre'
  title: string | null; // the title chosen (an achievement's), under the pseudo instead of the banner's name
  // the frame's own style (db 118-cadres-speciaux.sql), over the key's: its metal, its thread, its
  // sparks, its ornate strip (laid along the top edge, and turned over along the bottom one)
  frameStyle: {
    colour: string;
    light: string | null;
    sparkle: boolean;
    image: Texture | null;
    centred: boolean; // the image is a centrepiece: laid once in the middle of each edge
    bar: Texture | null; // a slice of the centrepiece's bar, repeated on each side of it
  } | null;
};

// A tier's metal: the edge's colour and its highlight.
const METAL = {
  bronze: { edge: 0xb06a2c, light: 0xf2b27a },
  argent: { edge: 0xaeb8c6, light: 0xffffff },
  or: { edge: 0xe0a612, light: 0xfff1a8 },
} as const;
// the light under a trophy, by place
const PODIUM: Record<number, number> = { 1: 0xfde047, 2: 0xe2e8f0, 3: 0xf2a65a };
const TROPHY_H = 170; // px: a trophy's height in the showcase
const BELT_W = 420; // px: a belt's width (they are long and thin)

const hex = (c: string): number => parseInt(c.slice(1), 16) || 0x1e3a2f;
// a colour, lighter (k > 0) or darker (k < 0)
const shade = (c: number, k: number): number => {
  const f = (v: number) =>
    Math.max(0, Math.min(255, Math.round(k > 0 ? v + (255 - v) * k : v * (1 + k))));
  return (f((c >> 16) & 255) << 16) | (f((c >> 8) & 255) << 8) | f(c & 255);
};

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

  // One side's panel: a parallelogram from its edge past the middle, the banner inside.
  private panel(side: 0 | 1, s: VersusSide): Container {
    const c = new Container();
    const colour = hex(s.colour);
    const left = side === 0;
    // the shape, in screen space (x from the outer edge to past the middle)
    const shape = (g: Graphics) => {
      if (left)
        g.poly([0, BAND_Y, PANEL_W, BAND_Y, PANEL_W - SLANT, BAND_Y + BAND_H, 0, BAND_Y + BAND_H]);
      else
        g.poly([
          junction(BAND_Y),
          BAND_Y,
          W,
          BAND_Y,
          W,
          BAND_Y + BAND_H,
          junction(BAND_Y + BAND_H),
          BAND_Y + BAND_H,
        ]);
      return g;
    };
    const inside = new Container();
    const mask = shape(new Graphics()).fill({ color: 0xffffff });
    inside.mask = mask;
    c.addChild(inside, mask);
    inside.addChild(shape(new Graphics()).fill({ color: shade(colour, -0.65) }));
    if (s.image) {
      // the banner's image, covering the panel
      const art = new Sprite({ texture: s.image, anchor: 0.5 });
      art.scale.set(Math.max(BAND_H / art.texture.height, PANEL_W / art.texture.width));
      art.position.set(left ? PANEL_W / 2 : W - PANEL_W / 2, BAND_Y + BAND_H / 2);
      inside.addChild(art);
    } else {
      // no image: its colour, lit from the outer side, crossed by slanted streaks
      const glow = new Sprite({ texture: glowTexture(), anchor: 0.5, tint: colour });
      glow.blendMode = 'add';
      glow.position.set(left ? 220 : W - 220, BAND_Y + BAND_H * 0.45);
      glow.width = 1500;
      glow.height = 1100;
      const streaks = new Graphics();
      for (let i = -4; i < 14; i++) {
        const x = (left ? 0 : W - PANEL_W) + i * 110;
        streaks.poly([
          x,
          BAND_Y,
          x + 46,
          BAND_Y,
          x + 46 - SLANT,
          BAND_Y + BAND_H,
          x - SLANT,
          BAND_Y + BAND_H,
        ]);
      }
      streaks.fill({ color: shade(colour, 0.35), alpha: 0.12 });
      inside.addChild(glow, streaks);
    }
    // a shade at the bottom, for the text
    const foot = new Sprite({ texture: glowTexture(), anchor: 0.5, tint: 0x000000 });
    foot.position.set(left ? 260 : W - 260, BAND_Y + BAND_H - 60);
    foot.width = 1100;
    foot.height = 420;
    foot.alpha = 0.75;
    inside.addChild(foot);
    // the edge: in its tier's metal (a wide band, a bright thread on it), else a bright line in its
    // colour
    const metal = s.frameStyle
      ? { edge: hex(s.frameStyle.colour), light: hex(s.frameStyle.light ?? s.frameStyle.colour) }
      : s.frame
        ? METAL[s.frame]
        : null;
    // the frame's decorations, cut along where the panels meet (junction): they go past it and a
    // mask cuts them on that slant, above and below the band
    const deco = new Container();
    const cut = new Graphics()
      .poly(
        left
          ? [0, 0, junction(0), 0, junction(H), H, 0, H]
          : [junction(0), 0, W, 0, W, H, junction(H), H],
      )
      .fill({ color: 0xffffff });
    deco.mask = cut;
    c.addChild(deco, cut);
    const far = SLANT + 120; // past the junction, whatever the edge
    const rim = (g: Graphics) =>
      left
        ? g
            .moveTo(0, BAND_Y)
            .lineTo(W / 2 + far, BAND_Y)
            .moveTo(0, BAND_Y + BAND_H)
            .lineTo(W / 2 + far, BAND_Y + BAND_H)
        : g
            .moveTo(W, BAND_Y)
            .lineTo(W / 2 - far, BAND_Y)
            .moveTo(W, BAND_Y + BAND_H)
            .lineTo(W / 2 - far, BAND_Y + BAND_H);
    const strip = s.frameStyle?.image ?? null;
    // each edge's visible length, up to the junction (for a centrepiece's middle)
    const topLen = left ? junction(BAND_Y) : W - junction(BAND_Y);
    const bottomLen = left ? junction(BAND_Y + BAND_H) : W - junction(BAND_Y + BAND_H);
    if (strip && s.frameStyle?.centred && metal) {
      // a centrepiece in the middle of each edge (turned over at the bottom), its bar prolonged on
      // each side: a slice of it repeated (as high as the piece, scaled alike), else bright rails
      // around a core in the frame's colour
      const scaleOf = (len: number) => Math.min(130 / strip.height, (len * 0.7) / strip.width);
      const bar = s.frameStyle.bar;
      if (bar) {
        const along = (y: number, len: number, flip: boolean) => {
          const k = scaleOf(len) * (strip.height / bar.height);
          const t = new TilingSprite({ texture: bar, width: W / 2 + far, height: bar.height * k });
          t.tileScale.set(k);
          t.anchor.set(left ? 0 : 1, 0.5);
          t.position.set(left ? 0 : W, y);
          if (flip) t.scale.y = -1;
          deco.addChild(t);
        };
        along(BAND_Y, topLen, false);
        along(BAND_Y + BAND_H, bottomLen, true);
      } else
        deco.addChild(
          rim(new Graphics()).stroke({ width: 30, color: shade(metal.light, 0.55) }),
          rim(new Graphics()).stroke({ width: 24, color: metal.light }),
          rim(new Graphics()).stroke({ width: 16, color: shade(metal.edge, 0.5) }),
          rim(new Graphics()).stroke({ width: 10, color: metal.edge }),
        );
      const piece = (y: number, len: number, flip: boolean) => {
        const p = new Sprite({ texture: strip, anchor: 0.5 });
        const k = scaleOf(len);
        p.scale.set(k, flip ? -k : k);
        p.position.set(left ? len / 2 : W - len / 2, y);
        deco.addChild(p);
      };
      piece(BAND_Y, topLen, false);
      piece(BAND_Y + BAND_H, bottomLen, true);
    } else if (strip) {
      // the ornate strip: tiled along the top edge, and turned over along the bottom one
      const h = 46;
      const along = (y: number, flip: boolean) => {
        const t = new TilingSprite({ texture: strip, width: W / 2 + far, height: h });
        t.tileScale.set(h / strip.height);
        t.anchor.set(left ? 0 : 1, 0.5);
        t.position.set(left ? 0 : W, y);
        if (flip) t.scale.y = -1;
        deco.addChild(t);
      };
      along(BAND_Y, false);
      along(BAND_Y + BAND_H, true);
    } else if (metal) {
      deco.addChild(rim(new Graphics()).stroke({ width: 16, color: metal.edge }));
      const thread = rim(new Graphics()).stroke({ width: 4, color: metal.light });
      thread.blendMode = 'add';
      deco.addChild(thread);
    } else deco.addChild(rim(new Graphics()).stroke({ width: 6, color: shade(colour, 0.45) }));

    const x0 = left ? 70 : W - 70;
    const towardIn = left ? 1 : -1;
    // the showcase, high on the outer side: the trophies, each on a light of its place
    s.trophies.slice(0, 3).forEach((t, i) => {
      const k = TROPHY_H / t.image.height;
      const w = t.image.width * k;
      const x = x0 + towardIn * (i * 190 + w / 2);
      const y = BAND_Y + 40 + TROPHY_H;
      const tint = PODIUM[t.place];
      if (tint) {
        const halo = new Sprite({ texture: glowTexture(), anchor: 0.5, tint });
        halo.blendMode = 'add';
        halo.alpha = 0.6;
        halo.width = 240;
        halo.height = 240;
        halo.position.set(x, y - TROPHY_H / 2);
        c.addChild(halo);
      }
      const art = new Sprite({ texture: t.image, anchor: { x: 0.5, y: 1 } });
      art.scale.set(k);
      art.position.set(x, y);
      c.addChild(art);
    });
    // the player and the banner's name, low; the belts above them, one per row
    const pseudo = this.text(s.pseudo, 92, 0xffffff, 12);
    pseudo.anchor.set(left ? 0 : 1, 1);
    pseudo.position.set(x0, BAND_Y + BAND_H - 92);
    c.addChild(pseudo);
    if (s.title || s.banner) {
      const name = this.text(
        s.title ?? s.banner,
        s.title ? 44 : 38,
        s.title ? 0xfde047 : metal ? metal.light : 0xfef3c7,
        8,
      );
      name.anchor.set(left ? 0 : 1, 1);
      name.position.set(x0, BAND_Y + BAND_H - 42);
      c.addChild(name);
    }
    let y = BAND_Y + BAND_H - 210;
    for (const d of s.belts.slice(0, 3)) {
      const tex = this.textures[beltKey(d)];
      if (!tex) continue;
      const belt = new Sprite({ texture: tex, anchor: { x: left ? 0 : 1, y: 1 } });
      const k = BELT_W / tex.width;
      belt.scale.set(k);
      belt.position.set(x0, y);
      const halo = new Sprite({ texture: glowTexture(), anchor: 0.5, tint: 0xfde68a });
      halo.blendMode = 'add';
      halo.alpha = 0.5;
      halo.width = BELT_W + 80;
      halo.height = 150;
      halo.position.set(x0 + towardIn * (BELT_W / 2), y - (tex.height * k) / 2);
      c.addChild(halo, belt);
      y -= tex.height * k + 14;
    }
    return c;
  }

  // The whole screen, awaited: the combat goes on once it is gone.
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
    // the slash, drawn top to bottom along where the panels meet, 60 px past each end
    const sx0 = junction(BAND_Y - 60);
    const sx1 = junction(BAND_Y + BAND_H + 60);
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
    const glitter = sides.flatMap((x, i) =>
      (x.frameStyle ? x.frameStyle.sparkle : x.frame === 'or')
        ? [this.glitter(panels[i]!, i === 0 ? 0 : 1, x.frameStyle?.light ?? null)]
        : [],
    );
    await wait(HOLD);
    glitter.forEach((g) => g.stop());
    // out: the panels slide back, the rest fades
    await tween(PANEL_OUT, (u) => {
      const e = u * u;
      panels.forEach((p, i) => (p.x = away[i]! * e));
      back.alpha = 0.6 * (1 - u);
      slash.alpha = 1 - u;
    });
    this.root.removeChildren().forEach((c) => c.destroy({ children: true }));
  }

  // A gold banner sparkles: glints rise along its edges, a few at a time, until stopped.
  private glitter(panel: Container, side: 0 | 1, light: string | null): { stop: () => void } {
    const ps = new Particles(panel);
    let on = true;
    const burst = () => {
      for (let i = 0; i < particleCount(10); i++) {
        const top = Math.random() < 0.5;
        const along = Math.random() * (top ? PANEL_W : PANEL_W - SLANT);
        ps.add({
          x: side === 0 ? along : W - along,
          y: top ? BAND_Y : BAND_Y + BAND_H,
          vx: (Math.random() - 0.5) * 60,
          vy: -40 - Math.random() * 120,
          life: 0.7 + Math.random() * 0.9,
          size: 6 + Math.random() * 8,
          tint: i % 3 ? (light ? hex(light) : 0xfde68a) : 0xffffff,
          drag: 1,
        });
      }
    };
    detach(
      (async () => {
        while (on && !panel.destroyed) {
          burst();
          await wait(260);
        }
      })(),
    );
    return {
      stop: () => {
        on = false;
        ps.stop();
      },
    };
  }

  // « VS » slams down in the middle: a flash, a ring, sparks, the screen shakes.
  private async slam(): Promise<void> {
    // on the panels' junction, at the band's middle: the screen's middle
    const cx = junction(BAND_Y + BAND_H / 2);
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
