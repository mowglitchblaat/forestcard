// What the modern effects (modern/) stand on: a layer over the scene, in screen pixels, where an
// effect builds its meshes, sprites and particles, and takes them away at its end.
//
//   moment(s, build)  an effect of s seconds: `build` fills a container and returns what runs each
//                     frame (t in seconds, u 0..1); the container is destroyed at the end;
//   sparks, drops…    the particles, one batch for each matter, shared by every effect;
//   flash, ring       lights that swell and die (kit/draw.ts), on their own;
//   ribbon            a strip of triangles along a moving line (a tongue, a tendril), for a shader.
//
// Cost: nothing at rest. An effect is a few quads with a shader as big as what it draws (never the
// whole screen), and particles in one draw call for each matter.

import { Container, Geometry, Texture } from 'pixi.js';
import { particleCount } from '../config/quality.ts';
import { Particles } from '../engine/particles.ts';
import { detach, tween } from '../engine/time.ts';
import {
  burst,
  dropTexture,
  flare,
  puffTexture,
  ringTexture,
  shardTexture,
  type BurstSpec,
} from '../kit/draw.ts';

export type Frame = (t: number, u: number) => void;
/** A matter thrown: additive light, or a body in normal blending. */
export type Matter = 'spark' | 'drop' | 'puff' | 'shard' | 'ember';

// A spark's light fades off to its edge: it reads as half its width.
const GLOW: Record<Matter, number> = { spark: 2.1, ember: 2.1, drop: 1, puff: 1, shard: 1.2 };

export class FxStage {
  readonly layer: Container;
  private readonly matters = new Map<Matter, Particles>();

  constructor(layer: Container) {
    this.layer = layer;
  }

  get gone(): boolean {
    return this.layer.destroyed;
  }

  /** An effect of `seconds`. Resolves at its end, once what it built is destroyed. */
  async moment(
    seconds: number,
    build: (box: Container) => Frame,
    parent: Container = this.layer,
  ): Promise<void> {
    if (parent.destroyed) return;
    const box = new Container();
    parent.addChild(box);
    try {
      const frame = build(box);
      frame(0, 0);
      await tween(seconds * 1000, (u) => frame(u * seconds, u), 'linear', box);
    } finally {
      if (!box.destroyed) box.destroy({ children: true });
    }
  }

  /** The same, not awaited. */
  play(seconds: number, build: (box: Container) => Frame, parent?: Container): void {
    detach(this.moment(seconds, build, parent));
  }

  /** Throws a burst of a matter, in screen pixels. */
  throw(matter: Matter, b: BurstSpec): void {
    if (this.gone) return;
    burst(this.of(matter), { ...b, size: b.size * GLOW[matter] });
  }

  private of(matter: Matter): Particles {
    let p = this.matters.get(matter);
    if (!p) {
      const tex =
        matter === 'drop'
          ? dropTexture()
          : matter === 'puff'
            ? puffTexture()
            : matter === 'shard'
              ? shardTexture()
              : undefined;
      p = new Particles(this.layer, tex);
      if (matter !== 'spark') p.box.blendMode = matter === 'ember' ? 'add' : 'normal';
      this.matters.set(matter, p);
    }
    return p;
  }

  /** One particle, for an effect that lets them go one by one (its own count: particleCount). */
  let(matter: Matter, spec: Parameters<Particles['add']>[0]): void {
    if (!this.gone) this.of(matter).add({ ...spec, size: spec.size * GLOW[matter] });
  }

  flash(x: number, y: number, w: number, tint: number, ms = 350, alpha = 1): void {
    if (!this.gone) detach(flare(this.layer, { x, y, w, tint, ms, alpha, from: 0.5, to: 1.3 }));
  }

  ring(x: number, y: number, w: number, tint: number, ms = 550, flat = 1, alpha = 0.95): void {
    if (this.gone) return;
    detach(
      flare(this.layer, {
        x,
        y,
        w,
        h: w * flat,
        tint,
        ms,
        alpha,
        texture: ringTexture(),
        from: 0.12,
        to: 1,
      }),
    );
  }
}

/** Lets a steady stream go: how many of `perSecond` fall in this frame (fewer at the eco quality). */
export function stream(perSecond: number): (t: number) => number {
  let last = 0,
    owed = 0;
  const rate = particleCount(perSecond);
  return (t) => {
    owed += Math.max(0, Math.min(0.1, t - last)) * rate;
    last = t;
    const n = Math.floor(owed);
    owed -= n;
    return n;
  };
}

export type RibbonPoint = { x: number; y: number; w: number };
/**
 * A strip along `n + 1` points, `w` wide at each: vUV.x runs along it, vUV.y across. `set` moves it.
 */
export function ribbon(n: number): {
  geometry: Geometry;
  set: (pts: readonly RibbonPoint[]) => void;
} {
  const pos = new Float32Array((n + 1) * 4),
    uv: number[] = [],
    idx: number[] = [];
  for (let i = 0; i <= n; i++) {
    uv.push(i / n, 0, i / n, 1);
    if (i < n) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
  }
  const geometry = new Geometry({ attributes: { aPosition: pos, aUV: uv }, indexBuffer: idx });
  return {
    geometry,
    set(pts) {
      for (let i = 0; i <= n; i++) {
        const p = pts[i]!,
          a = pts[Math.max(0, i - 1)]!,
          b = pts[Math.min(n, i + 1)]!;
        const dx = b.x - a.x,
          dy = b.y - a.y,
          l = Math.hypot(dx, dy) || 1,
          nx = (-dy / l) * p.w * 0.5,
          ny = (dx / l) * p.w * 0.5;
        pos.set([p.x + nx, p.y + ny, p.x - nx, p.y - ny], i * 4);
      }
      geometry.getBuffer('aPosition').update();
    },
  };
}

/**
 * A card's face as a texture of its own (`destroy(true)` it after use). Not through Pixi's cache: two
 * effects on one face (a card cut, then brought back) would share it, and the first to end would
 * destroy it under the other.
 */
export const faceTexture = (face: HTMLCanvasElement): Texture => Texture.from(face, true);
