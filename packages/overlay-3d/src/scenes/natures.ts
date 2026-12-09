// The fighters' natures (packages/engine mechanics/nature.ts): their icons laid on each fighter's
// card, never drawn into it, as on the site (apps/web components/nature-badges.tsx): in the frame's
// notch, top centre; on a GGEZ card, whose top holds the word GGEZ, on the drawing, top right. The
// scene reads the players of the lines that start a combat, an overtime or a relay (their fighter's
// natures): each badge shows up in turn, left to right, with its nature's signature (sparks for the
// Machine, a green mist for the Mort-vivant, golden motes for the Céleste…). Then:
//   - `nature_immunite`: the badge lights up and « Insensible » rises from it;
//   - `nature_effet` (the first time natures change a kind of damage, packages/engine natureFelt):
//     the badges at work light up, with « Faiblesse +30 % » (red, shards), « Résistance −10 % »
//     (grey-blue, a ring), « Proie », « Force » or « Bourreau » (amber, on the dealer's badges);
//   - `nature_rivalite` (natureRivalry): a beam from the hunter's badge to its prey's, and
//     « PRÉDATEUR ! », or two crossing beams and « RIVALITÉ ! » when both hunt each other.

import { Container, Graphics, Sprite, Text, type Texture } from 'pixi.js';
import { COMBAT } from '../config/combat.ts';
import { particleCount } from '../config/quality.ts';
import { Particles } from '../engine/particles.ts';
import { glowTexture } from '../engine/textures.ts';
import { detach, every, tween, wait } from '../engine/time.ts';
import type { CombatLine } from '../input/combat-message.ts';

// A texture's key is its address on the site (assets/cadres).
export const natureKey = (cle: string): string => `cadres/nature-${cle}.webp`;

const SIZE = 58; // px, one icon
const CARD_H = COMBAT.place.fighter;
const CARD_W = (CARD_H * 2) / 3;

type Badges = { fighter: string; root: Container; icons: Map<string, Sprite> };

const isGgez = (rarity: string | null): boolean => !!rarity && /ggez/i.test(rarity);

const CASCADE_MS = 160; // between two badges of a fighter

// Each nature's signature: its particles (colours, how many, which way, how fast in px/s, how long in
// s, their size in px, gravity in px/s², drag, stretch along the speed) and, for some, a mark.
type Look = {
  tints: readonly number[];
  count: number;
  flow: 'up' | 'down' | 'burst' | 'ring';
  speed: readonly [number, number];
  life: readonly [number, number];
  size: number;
  gravity: number;
  drag: number;
  stretch: number;
  mark?: 'claws' | 'crosshair';
};
const look = (x: Partial<Look> & Pick<Look, 'tints'>): Look => ({
  count: 26,
  flow: 'burst',
  speed: [60, 160],
  life: [0.6, 1.2],
  size: 12,
  gravity: 0,
  drag: 2,
  stretch: 0,
  ...x,
});
const LOOKS: Record<string, Look> = {
  machine: look({
    tints: [0x7dd3fc, 0xe0f2fe],
    count: 30,
    speed: [250, 520],
    life: [0.2, 0.45],
    size: 7,
    stretch: 6,
    drag: 4,
  }),
  bete: look({ tints: [0xf59e0b, 0xfcd34d], count: 14, speed: [40, 110], mark: 'claws' }),
  mort_vivant: look({
    tints: [0x86efac, 0x4ade80],
    flow: 'up',
    speed: [30, 80],
    life: [1, 1.6],
    size: 13,
    gravity: -40,
    drag: 1,
  }),
  dragon: look({
    tints: [0xfb923c, 0xef4444, 0xfde047],
    flow: 'up',
    speed: [80, 220],
    life: [0.6, 1.2],
    size: 9,
    gravity: -120,
    stretch: 2,
  }),
  insecte: look({
    tints: [0xbef264, 0xfacc15],
    flow: 'ring',
    count: 24,
    speed: [180, 260],
    life: [0.4, 0.8],
    size: 6,
  }),
  senshi: look({
    tints: [0xf9a8d4, 0xfbcfe8],
    flow: 'down',
    speed: [30, 90],
    life: [1, 1.6],
    size: 13,
    gravity: 60,
    drag: 1,
  }),
  golem: look({
    tints: [0xa8a29e, 0xd6d3d1],
    flow: 'down',
    count: 30,
    speed: [40, 140],
    life: [0.6, 1.1],
    size: 10,
    gravity: 400,
  }),
  objet_anime: look({
    tints: [0xc084fc, 0xe9d5ff],
    flow: 'ring',
    speed: [90, 160],
    life: [0.6, 1],
    size: 8,
    stretch: 3,
  }),
  sylvestre: look({
    tints: [0x4ade80, 0xa3e635],
    flow: 'ring',
    count: 18,
    speed: [60, 120],
    life: [0.9, 1.4],
    size: 14,
    drag: 0.8,
  }),
  chasseur: look({ tints: [0xef4444, 0xfca5a5], count: 10, speed: [30, 80], mark: 'crosshair' }),
  arme_vivante: look({
    tints: [0xf1f5f9, 0x94a3b8],
    count: 22,
    speed: [200, 420],
    life: [0.25, 0.5],
    size: 8,
    stretch: 5,
    drag: 4,
  }),
  demon: look({
    tints: [0xdc2626, 0x7c3aed, 0xf97316],
    flow: 'up',
    count: 30,
    speed: [60, 160],
    life: [0.6, 1.1],
    size: 12,
    gravity: -160,
  }),
  celeste: look({
    tints: [0xfde68a, 0xfffbeb],
    flow: 'down',
    count: 22,
    speed: [20, 70],
    life: [1.1, 1.7],
    size: 11,
    gravity: 40,
    drag: 0.8,
  }),
  '': look({ tints: [0xfde68a, 0xffffff], count: 18 }),
};

// A nature at work on a damage (`nature_effet`), by its role: the word, its colours.
const ROLES: Record<string, { word: string; tint: number; text: number }> = {
  weakness: { word: 'Faiblesse', tint: 0xef4444, text: 0xfecaca },
  resistance: { word: 'Résistance', tint: 0x94a3b8, text: 0xe2e8f0 },
  prey: { word: 'Proie', tint: 0xf59e0b, text: 0xfde68a },
  strength: { word: 'Force', tint: 0xf59e0b, text: 0xfde68a },
  executioner: { word: 'Bourreau', tint: 0xb91c1c, text: 0xfecaca },
};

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

  // Its moments: a rivalry is awaited (the combat waits for it), the rest plays on.
  async line(l: CombatLine): Promise<void> {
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
    if (l.k === 'nature_effet' && (l.c === 0 || l.c === 1)) detach(this.felt(l.c, l.raw));
    if (l.k === 'nature_rivalite') await this.rivalry(l.raw);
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
    this.root.addChild(root);
    this.sides[side] = { fighter, root, icons };
    // one badge after the other, each with its nature's signature
    [...icons.entries()].forEach(([k, icon], i) => {
      icon.alpha = 0;
      detach(
        (async () => {
          await wait(i * CASCADE_MS);
          if (icon.destroyed) return;
          const base = icon.scale.x;
          this.signature(k, root.x + icon.x, root.y + icon.y);
          await tween(450, (u) => {
            if (icon.destroyed) return;
            icon.alpha = Math.min(1, u * 2);
            icon.scale.set(base * (1 + 0.45 * Math.sin(Math.PI * u)));
          });
          if (!icon.destroyed) icon.scale.set(base);
        })(),
      );
    });
  }

  // Where a badge is on screen: the nature's own, else the side's first, else the card's top.
  private badgeAt(side: 0 | 1, nature?: string): { x: number; y: number; icon: Sprite | null } {
    const b = this.sides[side];
    const icon = (nature && b?.icons.get(nature)) || (b ? [...b.icons.values()][0] : undefined);
    if (b && icon) return { x: b.root.x + icon.x, y: b.root.y + icon.y, icon };
    const top = COMBAT.place.y - CARD_H / 2;
    return { x: COMBAT.place.fighterX[side]!, y: top + SIZE * 0.42, icon: null };
  }

  // A nature's signature, around its badge: a short burst of its particles, and its mark.
  private signature(nature: string, x: number, y: number): void {
    const look = LOOKS[nature] ?? LOOKS['']!;
    const halo = new Sprite({ texture: glowTexture(), anchor: 0.5, tint: look.tints[0] });
    halo.blendMode = 'add';
    halo.position.set(x, y);
    halo.width = halo.height = SIZE * 4.5;
    halo.alpha = 0;
    this.root.addChildAt(halo, 0);
    detach(tween(800, (u) => (halo.alpha = Math.sin(Math.PI * u))).then(() => halo.destroy()));
    const ps = new Particles(this.root);
    const n = particleCount(Math.round(look.count * 1.6));
    for (let i = 0; i < n; i++) {
      const a =
        look.flow === 'up'
          ? -Math.PI / 2 + (Math.random() - 0.5) * 1.4
          : look.flow === 'down'
            ? Math.PI / 2 + (Math.random() - 0.5) * 1.6
            : Math.random() * Math.PI * 2;
      const sp = look.speed[0] + Math.random() * (look.speed[1] - look.speed[0]);
      const r = look.flow === 'ring' ? SIZE * 0.55 : SIZE * 0.25 * Math.random();
      const at = Math.random() * Math.PI * 2;
      ps.add({
        x: x + Math.cos(at) * r,
        y: y + Math.sin(at) * r,
        vx: look.flow === 'ring' ? -Math.sin(at) * sp : Math.cos(a) * sp,
        vy: look.flow === 'ring' ? Math.cos(at) * sp : Math.sin(a) * sp,
        life: look.life[0] + Math.random() * (look.life[1] - look.life[0]),
        size: look.size * 1.8 * (0.6 + Math.random() * 0.8),
        tint: look.tints[i % look.tints.length]!,
        gravity: look.gravity,
        drag: look.drag,
        stretch: look.stretch,
      });
    }
    detach(wait(1800).then(() => ps.stop()));
    if (look.mark) detach(this.mark(look.mark, x, y, look.tints[0]!));
  }

  // The few signatures that draw a shape: claws (Bête), a crosshair (Chasseur).
  private async mark(
    kind: 'claws' | 'crosshair',
    x: number,
    y: number,
    tint: number,
  ): Promise<void> {
    const g = new Graphics();
    g.blendMode = 'add';
    g.position.set(x, y);
    this.root.addChild(g);
    await tween(
      650,
      (u) => {
        g.clear();
        if (kind === 'claws') {
          const reach = Math.min(1, u * 2.2);
          for (let i = -1; i <= 1; i++) {
            const x0 = i * SIZE * 0.32 - SIZE * 0.35;
            g.moveTo(x0, -SIZE * 0.55).lineTo(
              x0 + SIZE * 0.7 * reach,
              -SIZE * 0.55 + SIZE * 1.1 * reach,
            );
          }
          g.stroke({ width: 6, color: tint, alpha: 1 - u, cap: 'round' });
        } else {
          const r = SIZE * (1.4 - 0.75 * u);
          g.circle(0, 0, r).stroke({ width: 4, color: tint, alpha: 1 - u * 0.8 });
          for (const [dx, dy] of [
            [1, 0],
            [-1, 0],
            [0, 1],
            [0, -1],
          ] as const)
            g.moveTo(dx * r * 0.6, dy * r * 0.6).lineTo(dx * r * 1.25, dy * r * 1.25);
          g.stroke({ width: 4, color: tint, alpha: 1 - u * 0.8, cap: 'round' });
        }
      },
      'out-cubic',
      g,
    );
    g.destroy();
  }

  // A word rising from a point, in a colour.
  private async word(
    text: string,
    x: number,
    y: number,
    fill: number,
    size = 40,
    hold = 1300,
  ): Promise<void> {
    const w = new Text({
      text,
      anchor: 0.5,
      resolution: this.resolution,
      style: {
        fontFamily: ['Lilita One', 'Arial Black', 'sans-serif'],
        fontSize: size,
        fill,
        stroke: { color: 0x000000, width: 6, join: 'round' },
      },
    });
    w.position.set(x, y);
    this.root.addChild(w);
    await tween(hold, (u) => {
      w.alpha = u < 0.75 ? Math.min(1, u * 6) : (1 - u) / 0.25;
      w.scale.set(u < 0.12 ? 0.6 + (u / 0.12) * 0.55 : 1.15 - Math.min(0.15, (u - 0.12) * 0.5));
      w.y = y - 40 * u;
    });
    w.destroy();
  }

  // The first time natures change a kind of damage: the badges at work light up, a word rises.
  private async felt(side: 0 | 1, raw: Record<string, unknown>): Promise<void> {
    const role = typeof raw['r'] === 'string' ? raw['r'] : '';
    const pct = Number(raw['n']) || 0;
    const style = ROLES[role] ?? ROLES['weakness']!;
    const list = Array.isArray(raw['m'])
      ? (raw['m'] as { c?: unknown; n?: unknown }[]).filter((x) => x.c === 0 || x.c === 1)
      : [];
    const spots = list.length
      ? list.map((x) => ({ side: x.c as 0 | 1, ...this.badgeAt(x.c as 0 | 1, String(x.n)) }))
      : [{ side, ...this.badgeAt(side) }];
    const sign = pct > 0 ? `+${pct}` : `−${-pct}`;
    for (const sp of spots) {
      const halo = new Sprite({ texture: glowTexture(), anchor: 0.5, tint: style.tint });
      halo.blendMode = 'add';
      halo.position.set(sp.x, sp.y);
      halo.width = halo.height = SIZE * 4.5;
      this.root.addChild(halo);
      const base = sp.icon?.scale.x ?? 1;
      detach(
        tween(1000, (u) => {
          halo.alpha = Math.sin(Math.PI * u);
          if (sp.icon && !sp.icon.destroyed)
            sp.icon.scale.set(base * (1 + 0.4 * Math.sin(Math.PI * Math.min(1, u * 2))));
        }).then(() => {
          halo.destroy();
          if (sp.icon && !sp.icon.destroyed) sp.icon.scale.set(base);
        }),
      );
      const ps = new Particles(this.root);
      const n = particleCount(role === 'resistance' ? 24 : 36);
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        const v = role === 'resistance' ? 140 : 260 + Math.random() * 220;
        ps.add({
          x: sp.x,
          y: sp.y,
          vx: Math.cos(a) * v,
          vy: Math.sin(a) * v,
          life: 0.5 + Math.random() * 0.4,
          size: role === 'resistance' ? 14 : 10,
          tint: style.tint,
          drag: role === 'resistance' ? 5 : 3,
          gravity: role === 'weakness' ? 500 : 0,
          stretch: role === 'resistance' ? 0 : 3,
        });
      }
      detach(wait(1200).then(() => ps.stop()));
    }
    const at = spots[0]!;
    await this.word(`${style.word} ${sign} %`, at.x, at.y + SIZE * 1.4, style.text, 48);
  }

  // Natures that hunt one another, face to face: the two badges rush to the centre and clash. The
  // hunter's is the bigger and holds; the prey's is thrown back. In a rivalry, both are as big and
  // both are thrown back, in a shower of sparks.
  private async rivalry(raw: Record<string, unknown>): Promise<void> {
    const mutual = Number(raw['f']) === 1;
    const pairs = Array.isArray(raw['m'])
      ? (raw['m'] as { c?: unknown; n?: unknown; v?: unknown; p?: unknown }[]).filter(
          (x) => (x.c === 0 || x.c === 1) && (x.v === 0 || x.v === 1),
        )
      : [];
    const q = pairs[0];
    if (!q) return;
    const hunter = this.badgeAt(q.c as 0 | 1, String(q.n));
    // in a rivalry, the other pair names the second hunter's nature
    const back = mutual ? pairs.find((x) => x.c !== q.c) : undefined;
    const prey = back
      ? this.badgeAt(back.c as 0 | 1, String(back.n))
      : this.badgeAt(q.v as 0 | 1, String(q.p));
    const tint = mutual ? 0xf472b6 : 0xf59e0b;
    const cx = 960;
    const cy = COMBAT.place.y - CARD_H * 0.22;
    const big = SIZE * 2.6;
    const small = mutual ? big : SIZE * 1.7;
    // the copies that fly (the badges stay on the cards)
    const fly = (at: { x: number; y: number; icon: Sprite | null }) => {
      const halo = new Sprite({ texture: glowTexture(), anchor: 0.5, tint });
      halo.blendMode = 'add';
      halo.alpha = 0;
      const icon = at.icon ? new Sprite({ texture: at.icon.texture, anchor: 0.5 }) : null;
      this.root.addChild(halo, ...(icon ? [icon] : []));
      const set = (x: number, y: number, s: number, a: number) => {
        halo.position.set(x, y);
        halo.width = halo.height = s * 2.4;
        halo.alpha = a * 0.8;
        if (icon) {
          icon.position.set(x, y);
          icon.width = icon.height = s;
          icon.alpha = a;
        }
      };
      return { set, destroy: () => (halo.destroy(), icon?.destroy()) };
    };
    const left = hunter.x <= prey.x;
    const gap = (big + small) * 0.42;
    const hx = cx + (left ? -gap / 2 : gap / 2);
    const px = cx + (left ? gap / 2 : -gap / 2);
    const h = fly(hunter);
    const p = fly(prey);
    // the rush: slow, then fast (in-cubic) into each other
    await tween(
      520,
      (u) => {
        const e = u * u * u;
        h.set(
          hunter.x + (hx - hunter.x) * e,
          hunter.y + (cy - hunter.y) * e,
          big * (0.5 + 0.5 * u),
          Math.min(1, u * 3),
        );
        p.set(
          prey.x + (px - prey.x) * e,
          prey.y + (cy - prey.y) * e,
          small * (0.5 + 0.5 * u),
          Math.min(1, u * 3),
        );
      },
      'linear',
      this.root,
    );
    // the clash: a flash, a ring, sparks
    const flash = new Sprite({ texture: glowTexture(), anchor: 0.5, tint: 0xffffff });
    flash.blendMode = 'add';
    flash.position.set(cx, cy);
    const ring = new Graphics();
    ring.blendMode = 'add';
    ring.position.set(cx, cy);
    this.root.addChild(flash, ring);
    const ps = new Particles(this.root);
    const n = particleCount(mutual ? 70 : 48);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = 300 + Math.random() * 600;
      ps.add({
        x: cx,
        y: cy,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v - 120,
        life: 0.4 + Math.random() * 0.5,
        size: 9 + Math.random() * 8,
        tint: i % 3 ? tint : 0xffffff,
        gravity: 700,
        drag: 2,
        stretch: 4,
      });
    }
    detach(wait(1200).then(() => ps.stop()));
    detach(
      tween(450, (u) => {
        flash.width = flash.height = 200 + 700 * u;
        flash.alpha = 1 - u;
        ring.clear();
        ring
          .circle(0, 0, 40 + 320 * u)
          .stroke({ width: 14 * (1 - u) + 2, color: tint, alpha: 1 - u });
      }).then(() => {
        flash.destroy();
        ring.destroy();
      }),
    );
    // the word, and what each badge does after the clash
    const shown = this.word(
      mutual ? 'RIVALITÉ !' : 'PRÉDATEUR !',
      cx,
      cy + big * 1.05,
      mutual ? 0xfbcfe8 : 0xfde68a,
      70,
      1500,
    );
    const dir = left ? 1 : -1;
    await tween(
      900,
      (u) => {
        const shake = (1 - u) * 6 * Math.sin(u * 60);
        if (mutual) {
          // both thrown back, as hard
          h.set(hx - dir * 140 * u, cy + shake, big * (1 + 0.15 * Math.sin(Math.PI * u)), 1 - u);
          p.set(px + dir * 140 * u, cy - shake, small * (1 + 0.15 * Math.sin(Math.PI * u)), 1 - u);
        } else {
          // the hunter holds and swells; the prey is thrown back, spinning less and less
          h.set(
            hx + dir * 30 * u + shake,
            cy,
            big * (1 + 0.25 * Math.sin(Math.PI * Math.min(1, u * 1.6))),
            1 - u * u,
          );
          p.set(px + dir * 260 * u, cy + 60 * u * u, small * (1 - 0.35 * u), 1 - u);
        }
      },
      'out-cubic',
      this.root,
    );
    h.destroy();
    p.destroy();
    await shown;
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
