// Winded (engine: mechanics/winded.ts): the breath gauge of a card that dodges. Three pips down the
// left edge of the card, shown from its first dodge on; a full pip is breath it still has.
//   a dodge (level up): the lowest full pip empties in a puff of air;
//   at bout de souffle (3): the three rings turn red and the gauge pants;
//   a recovery (level down): a pip fills again with a blue spark.

import { Container, Graphics, Sprite } from 'pixi.js';
import { H } from '@forestcard/layout';
import { glowTexture } from '../engine/textures.ts';
import { detach, tween } from '../engine/time.ts';
import { defineMarkFx, type MarkContext, type MarkView } from './define.ts';

const MAX = 3;
const R = 0.018, // a pip's radius, in card heights
  STEP = 0.05;
const BLUE = 0x60a5fa,
  RED = 0xef4444;

type Pip = { root: Container; ring: Graphics; fill: Graphics; glow: Sprite };

function makePip(r: number): Pip {
  const root = new Container({ label: 'pip' });
  const glow = new Sprite({ texture: glowTexture(), anchor: 0.5, tint: BLUE, alpha: 0.35 });
  glow.width = glow.height = r * 4;
  glow.blendMode = 'add';
  const disc = new Graphics().circle(0, 0, r).fill({ color: 0x081018, alpha: 0.8 });
  const fill = new Graphics().circle(0, 0, r * 0.68).fill({ color: 0xffffff });
  fill.tint = BLUE;
  const ring = new Graphics().circle(0, 0, r).stroke({ color: 0xffffff, width: r * 0.22 });
  ring.tint = BLUE;
  root.addChild(glow, disc, fill, ring);
  return { root, ring, fill, glow };
}

function view({ card, layer }: MarkContext): MarkView {
  const box = card.box;
  const r = R * H;
  const gauge = new Container({ label: 'winded' });
  gauge.alpha = 0;
  layer.addChild(gauge);
  // top pip first: the breath drains from the bottom up
  const pips = Array.from({ length: MAX }, (_, i) => {
    const p = makePip(r);
    p.root.position.set(box.x + H * 0.045, H * 0.36 + i * STEP * H);
    gauge.addChild(p.root);
    return p;
  });
  let level = 0,
    shown = false,
    panting: Promise<void> | null = null;

  // pip i holds breath while i < MAX - level (the bottom ones empty first)
  const full = (i: number) => i < MAX - level;
  const paint = () => {
    const red = level >= MAX;
    for (const [i, p] of pips.entries()) {
      p.fill.alpha = full(i) ? 1 : 0;
      p.ring.tint = red ? RED : BLUE;
      p.glow.tint = red ? RED : BLUE;
      p.glow.alpha = red ? 0.55 : full(i) ? 0.35 : 0.1;
    }
  };

  function puff(p: Pip): Promise<void> {
    const g = new Graphics();
    g.blendMode = 'add';
    layer.addChild(g);
    const { x, y } = p.root.position;
    const motes = Array.from({ length: 7 }, (_, k) => ({
      a: (k / 7) * Math.PI * 2 + Math.random() * 0.5,
      s: 0.6 + Math.random() * 0.8,
    }));
    return tween(
      520,
      (u) => {
        g.clear();
        for (const m of motes)
          g.circle(
            x + Math.cos(m.a) * r * 3 * u * m.s,
            y + Math.sin(m.a) * r * 3 * u * m.s - r * 2 * u,
            r * 0.35 * (1 - u),
          ).fill({
            color: 0xe0f2fe,
            alpha: 0.85 * (1 - u),
          });
        p.root.scale.set(1 + 0.35 * Math.sin(Math.PI * u));
      },
      'linear',
      g,
    ).finally(() => {
      p.root.scale.set(1);
      g.destroy();
    });
  }

  function spark(p: Pip): Promise<void> {
    return tween(
      420,
      (u) => {
        p.glow.alpha = 0.35 + 0.8 * (1 - u);
        p.root.scale.set(1 + 0.4 * (1 - u) * Math.sin(Math.PI * Math.min(1, u * 2)));
      },
      'linear',
      p.root,
    ).finally(() => p.root.scale.set(1));
  }

  // out of breath: the gauge pants (breathes in and out) while it stays at the bottom
  function pant(): Promise<void> {
    return tween(
      1800,
      (u) => {
        const b = 1 + 0.12 * Math.sin(u * Math.PI * 6);
        if (level >= MAX) for (const p of pips) p.root.scale.set(b);
      },
      'linear',
      gauge,
    ).finally(() => {
      for (const p of pips) p.root.scale.set(1);
      panting = null;
    });
  }

  return {
    async set(next) {
      next = Math.max(0, Math.min(MAX, next));
      if (!shown) {
        shown = true;
        detach(tween(250, (u) => void (gauge.alpha = u), 'linear', gauge));
      }
      const before = level;
      level = next;
      paint();
      if (next > before) {
        // the pips that just emptied (bottom up)
        const jobs: Promise<void>[] = [];
        for (let i = MAX - before - 1; i >= MAX - next; i--) jobs.push(puff(pips[i]!));
        if (next >= MAX && !panting) detach((panting = pant()));
        await Promise.all(jobs);
      } else if (next < before) {
        const jobs: Promise<void>[] = [];
        for (let i = MAX - before; i < MAX - next; i++) jobs.push(spark(pips[i]!));
        await Promise.all(jobs);
      }
    },
    destroy() {
      layer.removeChildren().forEach((c) => c.destroy({ children: true }));
    },
  };
}

export const winded = defineMarkFx({ max: MAX, create: view });
