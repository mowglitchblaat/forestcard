// A fighter takes a form (mechanics/transformation.ts, journal k 'transformation'): its face changes
// under one of three animations, chosen form by form in the admin (`anim`):
//   - eclat (light burst, the default): the card gathers light, folds edge-on in a white flash, and
//     opens on its new face with a golden ring and sparks;
//   - fondu (dark fade): a dark smoke rises around it, the old face sinks into it, the new one
//     surfaces as the smoke thins, a purple glow;
//   - onde (shockwave): the card trembles and swells, then the new face slams in with rings rushing
//     out across the stage, shards, and the screen shaking.
// A form taken at its death (mort) flashes red first. Going back to its base form plays the same
// animation, softer. In stage pixels, on a layer over the cards.

import { Container } from 'pixi.js';
import { Particles } from '../engine/particles.ts';
import { tween, wait } from '../engine/time.ts';
import { burst, flare, puffTexture, ringTexture, shardTexture } from '../kit/draw.ts';

export type TransformStyle = 'eclat' | 'fondu' | 'onde';
export const transformStyle = (v: unknown): TransformStyle =>
  v === 'fondu' || v === 'onde' ? v : 'eclat';

type Piece = { root: Container };

export class TransformFx {
  readonly layer = new Container({ label: 'transform-fx' });
  private readonly sparks: Particles;
  private readonly shards: Particles;
  private readonly smoke: Particles;

  constructor(parent: Container) {
    parent.addChild(this.layer);
    this.sparks = new Particles(this.layer);
    this.shards = new Particles(this.layer, shardTexture());
    this.smoke = new Particles(this.layer, puffTexture());
  }

  /**
   * The card at (x, y), `h` high, changes face: `swap` is called at the animation's heart (the
   * face is rebuilt then). `shake` moves the stage. Resolves when the new face has settled.
   */
  async play(
    style: TransformStyle,
    card: Piece,
    o: {
      x: number;
      y: number;
      h: number;
      swap: () => void;
      shake: (amp: number, ms: number) => void;
      dying?: boolean;
      back?: boolean;
    },
  ): Promise<void> {
    const { x, y, h } = o;
    const soft = o.back ? 0.6 : 1;
    if (o.dying) {
      // the blow that should have felled it: a red flash first
      void flare(this.layer, { x, y, w: h * 1.3, tint: 0xff2030, from: 0.6, to: 1.2, ms: 420 });
      await wait(260);
    }
    if (style === 'fondu') return this.fade(card, x, y, h, o.swap, soft);
    if (style === 'onde') return this.wave(card, x, y, h, o.swap, o.shake, soft);
    return this.burstOfLight(card, x, y, h, o.swap, soft);
  }

  private async burstOfLight(
    card: Piece,
    x: number,
    y: number,
    h: number,
    swap: () => void,
    soft: number,
  ): Promise<void> {
    const r = card.root;
    const sx = r.scale.x,
      sy = r.scale.y;
    // it gathers light: a glow swells behind it, sparks drawn in
    void flare(this.layer, {
      x,
      y,
      w: h * 1.4,
      tint: 0xfff1b8,
      from: 0.5,
      to: 1.1,
      ms: 700,
      alpha: 0.7 * soft,
    });
    burst(this.sparks, {
      x,
      y,
      count: 40,
      speed: h * 0.6,
      size: 8,
      tint: [0xfff1b8, 0xffffff],
      life: 0.6,
      jitter: h * 1.1,
    });
    await tween(360, (u) => r.scale.set(sx * (1 + 0.05 * u), sy * (1 + 0.05 * u)), 'smooth', r);
    // edge-on in a white flash
    await tween(170, (u) => r.scale.set(sx * 1.05 * (1 - u), sy * 1.05), 'in-3', r);
    void flare(this.layer, { x, y, w: h * 1.6, tint: 0xffffff, from: 0.3, to: 1.3, ms: 520 });
    swap();
    // opens on its new face
    void flare(this.layer, {
      x,
      y,
      w: h * 1.1,
      tint: 0xffd166,
      texture: ringTexture(),
      from: 0.3,
      to: 2.2 * soft,
      ms: 700,
    });
    burst(this.sparks, {
      x,
      y,
      count: Math.round(70 * soft),
      speed: h * 3,
      size: 10,
      tint: [0xffd166, 0xffffff, 0xfff1b8],
      life: 1,
      gravity: h * 0.4,
      jitter: h * 0.3,
    });
    await tween(260, (u) => r.scale.set(sx * 1.05 * u, sy * 1.05), 'out-back', r);
    await tween(
      220,
      (u) => r.scale.set(sx * (1.05 - 0.05 * u), sy * (1.05 - 0.05 * u)),
      'smooth',
      r,
    );
  }

  private async fade(
    card: Piece,
    x: number,
    y: number,
    h: number,
    swap: () => void,
    soft: number,
  ): Promise<void> {
    const r = card.root;
    const a0 = r.alpha;
    const smoke = (n: number) =>
      burst(this.smoke, {
        x,
        y: y + h * 0.2,
        count: n,
        speed: h * 0.5,
        size: 70,
        tint: [0x1a0b2e, 0x2d1450, 0x0b0b12],
        angle: -Math.PI / 2,
        spread: Math.PI * 1.2,
        life: 1.6,
        gravity: -h * 0.25,
        drag: 1.2,
        jitter: h * 0.7,
      });
    // a dark smoke rises; the old face sinks into it
    smoke(Math.round(36 * soft));
    void flare(this.layer, {
      x,
      y,
      w: h * 1.3,
      tint: 0x6d28d9,
      from: 0.6,
      to: 1.1,
      ms: 900,
      alpha: 0.5 * soft,
    });
    await tween(520, (u) => (r.alpha = a0 * (1 - 0.92 * u)), 'in-3', r);
    swap();
    smoke(Math.round(20 * soft));
    // the new one surfaces as it thins
    void flare(this.layer, {
      x,
      y,
      w: h * 1.2,
      tint: 0xa855f7,
      from: 0.4,
      to: 1.4,
      ms: 800,
      alpha: 0.8,
    });
    burst(this.sparks, {
      x,
      y,
      count: Math.round(30 * soft),
      speed: h * 0.9,
      size: 7,
      tint: [0xa855f7, 0xe9d5ff],
      angle: -Math.PI / 2,
      spread: Math.PI,
      life: 1.2,
      gravity: -h * 0.3,
      jitter: h * 0.6,
    });
    await tween(620, (u) => (r.alpha = a0 * (0.08 + 0.92 * u)), 'out-cubic', r);
  }

  private async wave(
    card: Piece,
    x: number,
    y: number,
    h: number,
    swap: () => void,
    shake: (amp: number, ms: number) => void,
    soft: number,
  ): Promise<void> {
    const r = card.root;
    const sx = r.scale.x,
      sy = r.scale.y,
      x0 = r.x;
    // it trembles and swells, light building under it
    void flare(this.layer, {
      x,
      y,
      w: h * 1.2,
      tint: 0x7dd3fc,
      from: 0.4,
      to: 1.2,
      ms: 600,
      alpha: 0.6,
    });
    await tween(
      560,
      (u) => {
        const k = 1 + 0.12 * u;
        r.scale.set(sx * k, sy * k);
        r.x = x0 + Math.sin(u * 60) * 7 * u;
      },
      'in-3',
      r,
    );
    r.x = x0;
    swap();
    // the shockwave
    shake(16 * soft, 420);
    void flare(this.layer, { x, y, w: h * 1.8, tint: 0xffffff, from: 0.2, to: 1, ms: 300 });
    for (const [i, tint] of [0x7dd3fc, 0xffffff, 0x38bdf8].entries())
      void flare(this.layer, {
        x,
        y,
        w: h,
        tint,
        texture: ringTexture(),
        from: 0.2,
        to: (3.6 - i * 0.7) * soft,
        ms: 700 + i * 140,
        alpha: 0.9 - i * 0.2,
      });
    burst(this.shards, {
      x,
      y,
      count: Math.round(40 * soft),
      speed: h * 4,
      size: 14,
      tint: [0xbae6fd, 0xffffff],
      life: 0.9,
      gravity: h * 1.2,
      stretch: 0.02,
      jitter: h * 0.4,
    });
    await tween(
      380,
      (u) => {
        const k = 1.12 - 0.12 * u;
        r.scale.set(sx * k, sy * k);
      },
      'out-back',
      r,
    );
  }
}
