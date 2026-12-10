// The Knell (its bell, its death) and the ashes, modern: the card goes in a dissolve computed on its
// own face (shaders.ts, DISSOLVE) with its matter flying off in particles, instead of hundreds of
// pieces redrawn every frame. Same story, colours and timings as the legacy's.

import { Container, Graphics, Sprite } from 'pixi.js';
import { makeMesh } from '../engine/shader.ts';
import { glowTexture } from '../engine/textures.ts';
import { easing } from '../engine/time.ts';
import { lit } from '../kit/draw.ts';
import { cl, ez, R, type Box } from '../original/fx.ts';
import { DISSOLVE, SCYTHE } from './shaders.ts';
import { faceTexture, stream, type FxStage } from './stage.ts';
import { bellTexture } from './textures.ts';

const KNELL = [0xa78bfa, 0x7c3aed, 0xddd6fe];

// The bell, hung at (0, 0), `h` high, its clapper loose: `swing` turns it.
function bell(h: number): { box: Container; swing: (a: number) => void } {
  const box = new Container();
  const body = new Sprite({ texture: bellTexture(), anchor: { x: 0.5, y: 0.06 } });
  body.scale.set(h / 320);
  const clapper = new Container();
  const s = h / 320;
  clapper.addChild(
    new Graphics()
      .moveTo(0, 40 * s)
      .lineTo(0, 250 * s)
      .stroke({ color: 0x3b2d5c, width: 7 * s })
      .circle(0, 268 * s, 22 * s)
      .fill(0x8b74d0)
      .circle(-6 * s, 261 * s, 8 * s)
      .fill(0xede9fe),
  );
  const halo = lit(box, glowTexture(), 0, h * 0.5, h * 1.9, 0x7c3aed);
  halo.alpha = 0.4;
  box.addChild(clapper, body);
  return {
    box,
    swing(a) {
      box.rotation = a;
      clapper.rotation = -a * 1.9;
    },
  };
}

// A toll at (x, y): waves of sound going out flat, a light, a fall of violet dust.
function toll(st: FxStage, x: number, y: number, w: number): void {
  for (let i = 0; i < 3; i++)
    st.ring(x, y, w * (1.5 + i * 0.75), KNELL[i]!, 750 + i * 230, 0.5, 0.95 - i * 0.2);
  st.flash(x, y, w * 0.9, 0x8b5cf6, 420, 0.8);
  st.throw('ember', {
    x,
    y,
    count: 16,
    speed: w * 1.1,
    size: w * 0.035,
    tint: KNELL,
    life: 1.3,
    drag: 1.4,
    gravity: w * 0.35,
    jitter: w * 0.3,
  });
}

/** The knell is laid: a spectral bell swings over the card, and tolls. */
export function knellBell(st: FxStage, k: Box): void {
  const x = k.cx,
    h = k.w * 0.42,
    y = k.y - h * 0.62;
  let n = 0;
  st.play(1.8, (box) => {
    const b = bell(h);
    b.box.position.set(x, y);
    box.addChild(b.box);
    return (t) => {
      const on = ez(cl(t / 0.25)) * (1 - cl((t - 1.4) / 0.4));
      b.box.alpha = on;
      b.box.scale.set(0.7 + 0.3 * ez(cl(t / 0.3)));
      b.swing(Math.sin(t * 9.2) * 0.42 * (1 - cl((t - 0.3) / 1.4)));
      // it strikes at each end of its swing
      if (n < 3 && t > 0.17 + n * 0.342) {
        n++;
        toll(st, x, y + h * 0.8, k.w * 0.62);
      }
    };
  });
}

// How far the front of a dissolve at `v` (uQ) is across the card, 0..1 (shaders.ts, DISSOLVE).
const front = (v: number): number => cl((v * 1.12 - 0.21) / 0.66);

// The card's face, dissolved over a part of an effect.
function dissolve(
  face: HTMLCanvasElement,
  k: Box,
  dir: readonly [number, number],
  edge: readonly [number, number, number],
  tone: readonly [number, number, number],
) {
  const tex = faceTexture(face);
  const m = makeMesh(
    'fx-dissolve',
    DISSOLVE,
    {
      uDir: dir,
      uQ: 0,
      uGrey: 0,
      uChar: 0,
      uTone: tone,
      uEdge: edge,
      uSeed: R(0, 40),
      uTime: 0,
      uAlpha: 1,
    },
    { blend: 'normal', textures: { uFace: tex } },
  );
  m.mesh.scale.set(k.w, k.h);
  m.mesh.position.set(k.cx, k.cy);
  return { ...m, free: () => tex.destroy(true) };
}

/**
 * The knell has tolled: the world darkens, the great bell tolls three times, a spectral scythe reaps
 * the card, which greys and blows away in dust. `reaped`: the blade goes through (the card is hidden
 * from then on). `t`oll: at each one.
 */
export function knellDeath(
  st: FxStage,
  k: Box,
  screen: { w: number; h: number },
  face: HTMLCanvasElement,
  on: { toll: () => void; reaped: () => void },
): void {
  const d = dissolve(face, k, [1, -0.25], [0.55, 0.32, 1], [0.85, 0.8, 1]);
  const dust = stream(230);
  let tolls = 0,
    cut = false;
  st.moment(4.6, (box) => {
    const dark = new Graphics().rect(0, 0, screen.w, screen.h).fill(0x06020e);
    const pool = lit(box, glowTexture(), k.cx, k.cy, k.h * 2.6, 0x4c1d95);
    box.addChildAt(dark, 0);
    const bh = k.w * 0.72,
      bx = k.cx,
      by = k.y - bh * 0.5;
    d.mesh.visible = false;
    box.addChild(d.mesh);
    const b = bell(bh);
    b.box.position.set(bx, by);
    box.addChild(b.box);
    // the blade: its circle centred up to the right, its arc through the card's middle
    const cx0 = k.x + k.w * 1.35,
      cy0 = k.y - k.h * 0.05,
      r = Math.hypot(k.cx - cx0, k.cy - cy0),
      ac = Math.atan2(k.cy - cy0, k.cx - cx0);
    const s = makeMesh('fx-scythe', SCYTHE, { uTime: 0, uAlpha: 0 }, { blend: 'normal' });
    s.mesh.scale.set(r / 0.4);
    s.mesh.position.set(cx0, cy0);
    box.addChild(s.mesh);
    return (t) => {
      const dk = cl(t / 0.5) * (1 - cl((t - 3.8) / 0.8));
      dark.alpha = 0.66 * dk;
      pool.alpha = 0.5 * dk;
      const bo = cl(t / 0.25) * (1 - cl((t - 1.5) / 0.6));
      b.box.alpha = bo;
      b.swing(Math.sin(t * 8) * 0.36 * (1 - cl((t - 1.1) / 0.8)));
      if (tolls < 3 && t > 0.2 + tolls * 0.39) {
        tolls++;
        toll(st, bx, by + bh * 0.8, k.w);
        on.toll();
      }
      // the scythe swings from the top to the bottom
      const q = easing('in-out-quad')(cl((t - 0.75) / 0.55));
      s.set('uTime', t);
      s.set('uAlpha', cl((t - 0.65) / 0.15) * (1 - cl((t - 1.45) / 0.35)));
      s.mesh.rotation = ac + 0.95 - 2.1 * q;
      if (!cut && t >= 1.1) {
        cut = true;
        d.mesh.visible = true;
        on.reaped();
        st.flash(k.cx, k.cy, k.h * 1.1, 0xe9d5ff, 260);
        st.ring(k.cx, k.cy, k.h * 1.5, 0xa78bfa, 700);
        for (let i = 0; i < 6; i++)
          st.throw('spark', {
            x: k.x + (k.w * (i + 0.5)) / 6,
            y: k.cy + (2.5 - i) * k.h * 0.03,
            count: 8,
            speed: k.w * 3,
            size: k.w * 0.02,
            tint: [0xffffff, 0xc4b5fd],
            angle: 2.4,
            spread: 1.2,
            life: 0.6,
            stretch: 5,
          });
      }
      if (cut) {
        const v = cl((t - 1.15) / 2.1);
        d.set('uTime', t);
        d.set('uGrey', cl((t - 1.1) / 0.3));
        d.set('uQ', v <= 0 ? 0.0005 : v);
        if (v > 0.02 && v < 0.98) {
          const n = dust(t);
          for (let i = 0; i < n; i++) {
            // from the front, carried off to the right and up
            const x = k.x + k.w * cl(front(v) + R(-0.1, 0.1)),
              y = k.y + k.h * Math.random(),
              hot = Math.random() < 0.28;
            st.let(hot ? 'ember' : 'shard', {
              x,
              y,
              vx: k.w * R(0.5, 1.9),
              vy: -k.h * R(0.05, 0.5),
              life: R(0.7, 1.7),
              size: k.w * (hot ? 0.03 : R(0.012, 0.028)),
              tint: hot
                ? KNELL[(Math.random() * 3) | 0]!
                : [0x8d87a0, 0x5d5773, 0xbab4cc][(Math.random() * 3) | 0]!,
              drag: 0.7,
              gravity: -k.h * 0.12,
            });
          }
        }
        d.mesh.visible = v < 1;
      }
    };
  })
    .finally(d.free)
    .catch(() => {});
}

/**
 * Burnt to ashes: the card browns, chars, embers run through it, and a front of fire climbs from its
 * foot; it leaves in flakes and sparks. The card is hidden by the caller. Resolves at its end.
 */
export function ashes(st: FxStage, k: Box, face: HTMLCanvasElement): Promise<void> {
  const d = dissolve(face, k, [0.08, -1], [1, 0.42, 0.08], [1.15, 0.78, 0.5]);
  const flakes = stream(210),
    fire = stream(120);
  return st
    .moment(3.2, (box) => {
      const glow = lit(box, glowTexture(), k.cx, k.y + k.h, k.w * 1.6, 0xff5a14, k.h * 0.5);
      box.addChild(d.mesh);
      const line = lit(box, glowTexture(), k.cx, k.y + k.h, k.w * 1.25, 0xff8a2a, k.h * 0.16);
      return (t) => {
        const v = cl((t - 0.75) / 1.45),
          y = k.y + k.h * (1 - front(v));
        d.set('uTime', t);
        d.set('uGrey', cl(t / 0.6) * 0.9);
        d.set('uChar', cl((t - 0.35) / 0.6));
        d.set('uQ', v <= 0 ? 0 : v);
        d.mesh.visible = v < 1;
        const burn = cl((t - 0.5) / 0.3) * (1 - cl((t - 2.0) / 0.35));
        glow.position.y = line.position.y = y;
        glow.alpha = 0.55 * burn * (0.85 + 0.15 * Math.sin(t * 23));
        line.alpha = 0.75 * burn;
        if (burn <= 0) return;
        for (let i = flakes(t); i > 0; i--)
          st.let('shard', {
            x: k.x + k.w * Math.random(),
            y: y + k.h * R(-0.03, 0.05),
            vx: k.w * R(-0.15, 0.6),
            vy: -k.h * R(0.2, 0.75),
            life: R(0.9, 1.9),
            size: k.w * R(0.012, 0.034),
            tint: [0x2b2522, 0x57504a, 0x8f867c, 0x171311][(Math.random() * 4) | 0]!,
            drag: 0.8,
            gravity: -k.h * 0.05,
          });
        for (let i = fire(t); i > 0; i--)
          st.let('ember', {
            x: k.x + k.w * Math.random(),
            y: y + k.h * R(-0.02, 0.04),
            vx: k.w * R(-0.3, 0.5),
            vy: -k.h * R(0.25, 1),
            life: R(0.5, 1.4),
            size: k.w * R(0.014, 0.04),
            tint: [0xff6a1a, 0xffa63d, 0xffe08a][(Math.random() * 3) | 0]!,
            drag: 0.6,
            gravity: -k.h * 0.2,
          });
        if (Math.random() < 0.25)
          st.throw('puff', {
            x: k.cx,
            y: y - k.h * 0.05,
            count: 1,
            speed: k.w * 0.3,
            size: k.w * 0.28,
            tint: 0x1c1715,
            angle: -Math.PI / 2,
            spread: 1,
            life: 1.6,
            gravity: -k.h * 0.25,
            jitter: k.w * 0.8,
          });
      };
    })
    .finally(d.free);
}
