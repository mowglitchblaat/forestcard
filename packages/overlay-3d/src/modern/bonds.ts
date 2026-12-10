// The parasitic link's tendrils and the mist, modern: drawings that last, made of meshes their owner
// (original/effects.ts) moves every frame, and takes away.

import { Container, type Sprite } from 'pixi.js';
import { qualityLevel } from '../config/quality.ts';
import { destroyWith } from '../engine/dispose.ts';
import { makeMesh, type ShaderHandle } from '../engine/shader.ts';
import { glowTexture } from '../engine/textures.ts';
import { lit } from '../kit/draw.ts';
import { cl, R, type Box } from '../original/fx.ts';
import { MIST, TENDRIL } from './shaders.ts';
import { ribbon, stream, type FxStage, type RibbonPoint } from './stage.ts';

type Pt = { x: number; y: number };
const N = 40;

type Strand = {
  set: (pts: readonly RibbonPoint[]) => void;
  h: ShaderHandle<{ uTime: number; uLong: number; uSeed: number; uHeal: number; uAlpha: number }>;
  holder: Container;
  ends: [Sprite, Sprite];
  age: number;
};

/** The tendrils between two cards: `draw` each frame, `clear` when the link goes. */
export class Tendrils {
  private strands: Strand[] = [];
  private heal = 0;
  private readonly drip = stream(5);
  private readonly st: FxStage;

  constructor(st: FxStage) {
    this.st = st;
  }

  /** A heal runs along them: they glow green for a moment. */
  healing(): void {
    this.heal = 1;
  }

  /** `at(s, j)`: the point at s (0..1) of strand j; `unit`: the screen's height / 100. */
  draw(
    n: number,
    t: number,
    dt: number,
    unit: number,
    at: (s: number, j: number) => Pt | null,
  ): void {
    if (this.st.gone) return;
    while (this.strands.length > n) this.strands.pop()!.holder.destroy({ children: true });
    while (this.strands.length < n) this.grow();
    this.heal = Math.max(0, this.heal - dt * 0.8);
    this.strands.forEach((s, j) => {
      s.age += dt;
      // it grows out from its bearer to the other card
      const out = cl(s.age / 0.55),
        e = 1 - Math.pow(1 - out, 3);
      const pts: RibbonPoint[] = [];
      let long = 0;
      for (let i = 0; i <= N; i++) {
        const q = (i / N) * e,
          p = at(q, j);
        if (!p) {
          s.holder.visible = false;
          return;
        }
        pts.push({
          x: p.x,
          y: p.y,
          w: unit * (3.6 + 1.6 * Math.pow(Math.abs(2 * (i / N) - 1), 3)),
        });
        if (i) long += Math.hypot(p.x - pts[i - 1]!.x, p.y - pts[i - 1]!.y);
      }
      s.holder.visible = true;
      s.set(pts);
      s.h.set('uTime', t);
      s.h.set('uLong', Math.max(1, long / (unit * 3.4)));
      s.h.set('uHeal', Math.min(1, this.heal));
      s.h.set('uAlpha', cl(s.age / 0.15));
      const beat = 1 + 0.18 * Math.sin(t * 4 + j);
      s.ends.forEach((g, i) => {
        const p = pts[i ? N : 0]!;
        g.position.set(p.x, p.y);
        g.width = g.height = unit * 8 * beat;
        g.tint = this.heal > 0.3 ? 0x4ade80 : 0xc33558;
      });
    });
    if (this.strands.length)
      for (let i = this.drip(t); i > 0; i--) {
        const p = at(R(0.2, 0.8), (Math.random() * n) | 0);
        if (p)
          this.st.let('drop', {
            x: p.x,
            y: p.y + unit,
            vx: 0,
            vy: unit * 2,
            life: 0.8,
            size: unit * R(0.4, 0.8),
            tint: 0xb91c3c,
            gravity: unit * 60,
            drag: 0.3,
            stretch: 1.5,
          });
      }
  }

  private grow(): void {
    const holder = new Container({ label: 'lien' });
    const r = ribbon(N);
    const m = makeMesh(
      'fx-tendril',
      TENDRIL,
      { uTime: 0, uLong: 10, uSeed: this.strands.length * 1.7, uHeal: 0, uAlpha: 0 },
      { blend: 'normal', geometry: r.geometry },
    );
    destroyWith(m.mesh, r.geometry);
    const a = lit(holder, glowTexture(), 0, 0, 10, 0xc33558),
      b = lit(holder, glowTexture(), 0, 0, 10, 0xc33558);
    a.alpha = b.alpha = 0.55;
    holder.addChild(m.mesh);
    this.st.layer.addChildAt(holder, 0);
    this.strands.push({ set: r.set, h: m, holder, ends: [a, b], age: 0 });
  }

  /** The link breaks: its tendrils burst along their way. */
  clear(at?: (s: number, j: number) => Pt | null, unit = 10): void {
    this.strands.forEach((s, j) => {
      if (at && !this.st.gone)
        for (let i = 1; i < 10; i++) {
          const p = at(i / 10, j);
          if (p)
            this.st.throw('drop', {
              x: p.x,
              y: p.y,
              count: 4,
              speed: unit * 22,
              size: unit * 0.8,
              tint: [0x8c1a36, 0xc33558],
              life: 0.6,
              gravity: unit * 60,
            });
        }
      if (!s.holder.destroyed) s.holder.destroy({ children: true });
    });
    this.strands = [];
    this.heal = 0;
  }
}

const GROW = 1.75;

/** The mist around a card: `draw` each frame at its level (0: it blows away), until it returns false. */
export class Mist {
  private m: ReturnType<typeof Mist.make> | null = null;
  private on = 0;
  private wind = 0;
  private spin = 0;
  private readonly st: FxStage;

  constructor(st: FxStage) {
    this.st = st;
  }

  private static make() {
    return makeMesh(
      'fx-mist',
      MIST,
      { uTime: 0, uSpin: 1, uGrow: GROW, uAlpha: 0, uWind: 0 },
      { blend: 'normal' },
    );
  }

  draw(level: number, b: Box | null, dt: number): boolean {
    if (this.st.gone) return false;
    if (!this.m) {
      if (!level) return false;
      this.m = Mist.make();
      this.st.layer.addChildAt(this.m.mesh, 0);
      this.spin = R(0, 20);
    }
    const ease = (v: number, to: number, k: number) => v + (to - v) * Math.min(1, dt * k);
    this.on = ease(this.on, level && b ? 1 : 0, level ? 2.5 : 3.5);
    this.wind = ease(this.wind, level > 1 ? 1 : 0, 3);
    // the angle is summed up here: a change of speed must not make the fog jump
    this.spin += dt * (0.35 + 1.25 * this.wind);
    const { mesh } = this.m;
    if (b) {
      // gone, it widens as it fades
      const wide = GROW * (level ? 1 : 1 + 0.35 * (1 - this.on));
      mesh.scale.set(b.w * wide, b.h * (wide * 0.86));
      mesh.position.set(b.cx, b.cy);
    }
    this.m.set('uTime', this.spin);
    this.m.set('uAlpha', this.on * (qualityLevel() === 'eco' ? 0.9 : 1));
    this.m.set('uWind', this.wind);
    if (!level && this.on < 0.02) {
      this.clear();
      return false;
    }
    return true;
  }

  clear(): void {
    if (this.m && !this.m.mesh.destroyed) this.m.mesh.destroy();
    this.m = null;
    this.on = this.wind = 0;
  }
}
