// The dodge return, « Retour de bambou » (engine: mechanics/dodge-return.ts): the leaves a dodge leaves
// behind, the great bamboo that comes down on the opponent, and the sleep it costs.

import { Container, Sprite, Text, type Texture } from 'pixi.js';
import { glowTexture } from '../engine/textures.ts';
import { canvasTexture, lit } from '../kit/draw.ts';
import { cl, ez, R, type Box } from '../original/fx.ts';
import { stream, type FxStage } from './stage.ts';

const LEAF = [0x4ade80, 0x86efac, 0x16a34a, 0xd9f99d];

// A bamboo pole lying flat, its knots and its light. 1000 x 110.
const poleTexture = (): Texture =>
  canvasTexture('fx-bamboo', 1000, 110, (g) => {
    const body = g.createLinearGradient(0, 10, 0, 100);
    body.addColorStop(0, '#3f7d1f');
    body.addColorStop(0.3, '#c5ec7a');
    body.addColorStop(0.55, '#7fbf3a');
    body.addColorStop(1, '#234d12');
    g.fillStyle = body;
    for (let i = 0; i < 6; i++) {
      const x = 14 + i * 163;
      g.beginPath();
      g.roundRect(x, 18, 158, 74, 12);
      g.fill();
      g.beginPath();
      g.roundRect(x - 6, 10, 16, 90, 8);
      g.fill();
    }
    g.fillStyle = 'rgba(255,255,255,.35)';
    g.fillRect(24, 32, 950, 7);
  });

const leaves = (st: FxStage, x: number, y: number, w: number, count: number, speed: number) =>
  st.throw('shard', {
    x,
    y,
    count,
    speed: w * speed,
    size: w * 0.05,
    tint: LEAF,
    life: 1.2,
    drag: 1.6,
    gravity: w * 0.8,
    jitter: w * 0.3,
  });

/** A dodge goes to the store: leaves whirl off the card, a green light sinks into it. */
export function bambooStore(st: FxStage, k: Box): void {
  st.flash(k.cx, k.cy, k.w * 1.1, 0x4ade80, 420, 0.6);
  leaves(st, k.cx, k.cy, k.w, 14, 1.1);
}

/**
 * The store given back: the blows dodged gather over card A as green lights, a giant bamboo forms
 * there, swings and comes down on card B. `power` (0..1) sizes it. Resolves when it hits.
 */
export function bambooStrike(
  st: FxStage,
  A: Box,
  B: Box,
  power: number,
  hit: () => void,
): Promise<void> {
  const dir = Math.sign(B.cx - A.cx) || 1;
  const GATHER = 0.75,
    HIT = 1.15,
    END = 1.9;
  const len = Math.hypot(B.cx - A.cx, B.cy - A.cy) + B.w * 0.75;
  const thick = A.w * (0.2 + 0.14 * power);
  const flow = stream(70);
  let struck = false;
  let landed: () => void = () => {};
  const impact = new Promise<void>((r) => (landed = r));
  const all = st.moment(END, (box) => {
    const halo = lit(box, glowTexture(), A.cx, A.cy, A.w * 1.8, 0x4ade80);
    // it turns around its foot, on card A
    const arm = new Container();
    arm.position.set(A.cx, A.cy);
    const pole = new Sprite({ texture: poleTexture(), anchor: { x: 0, y: 0.5 } });
    pole.width = len;
    pole.height = thick;
    arm.addChild(pole);
    box.addChild(arm);
    // from straight up, a little back, down to the opponent
    const down = Math.atan2(B.cy - A.cy, B.cx - A.cx),
      up = -Math.PI / 2 - dir * 0.3,
      turn = Math.atan2(Math.sin(down - up), Math.cos(down - up));
    return (t) => {
      const g = cl(t / GATHER);
      halo.alpha = t < HIT ? 0.75 * g : 0.75 * (1 - cl((t - HIT) / 0.4));
      if (t < GATHER)
        for (let i = flow(t); i > 0; i--) {
          const a = R(0, 6.283),
            d = A.w * R(0.7, 1.2);
          st.let('ember', {
            x: A.cx + Math.cos(a) * d,
            y: A.cy + Math.sin(a) * d,
            vx: -Math.cos(a) * d * 2,
            vy: -Math.sin(a) * d * 2,
            life: 0.45,
            size: A.w * R(0.02, 0.045),
            tint: LEAF[(Math.random() * LEAF.length) | 0]!,
          });
        }
      const s = cl((t - GATHER) / (HIT - GATHER));
      arm.rotation = up + turn * s * s * s;
      arm.scale.set(ez(cl((t - 0.15) / (GATHER - 0.15))));
      arm.alpha = 1 - cl((t - HIT - 0.3) / 0.4);
      if (!struck && t >= HIT) {
        struck = true;
        st.flash(B.cx, B.cy, B.w * (1.6 + power), 0xecfccb, 380);
        for (let i = 0; i < 2; i++)
          st.ring(B.cx, B.cy, B.w * (1.7 + i * 0.9), LEAF[i]!, 520 + i * 180);
        leaves(st, B.cx, B.cy, B.w, Math.round(24 + 26 * power), 2.6);
        st.throw('puff', {
          x: B.cx,
          y: B.cy + B.h * 0.3,
          count: 8,
          speed: B.w * 0.7,
          size: B.w * 0.35,
          tint: 0xd9e8c4,
          life: 1,
          drag: 2.5,
        });
        hit();
        landed();
      }
    };
  });
  void all.then(landed, landed);
  return impact;
}

/** Asleep: three Z drift up from the card's head. */
export function snore(st: FxStage, k: Box): Promise<void> {
  return st.moment(1.6, (box) => {
    const zs = [0, 1, 2].map((i) => {
      const z = new Text({
        text: 'Z',
        anchor: 0.5,
        resolution: 2,
        style: {
          fontFamily: ['Rubik', 'system-ui', 'sans-serif'],
          fontWeight: '900',
          fontSize: k.w * (0.13 + 0.05 * i),
          fill: 0xe0e7ff,
          stroke: { color: 0x312e81, width: k.w * 0.022, join: 'round' },
        },
      });
      box.addChild(z);
      return z;
    });
    return (t) =>
      zs.forEach((z, i) => {
        const q = cl((t - i * 0.25) / 1.05);
        z.position.set(
          k.cx + k.w * (0.14 + 0.13 * i) + Math.sin(q * 6 + i) * k.w * 0.03,
          k.y + k.h * (0.26 - 0.09 * i) - q * k.h * 0.2,
        );
        z.rotation = Math.sin(q * 5 + i) * 0.2;
        z.alpha = Math.sin(Math.PI * q);
      });
  });
}
