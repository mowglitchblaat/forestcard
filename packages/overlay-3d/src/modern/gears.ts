// The programming, modern: a gear of metal and neon forms over the card and drops into its slot; at
// the activation, circuits light up over the whole card, around two turning gears, the power rising.

import { Graphics, Sprite } from 'pixi.js';
import { glowTexture, sparkTexture } from '../engine/textures.ts';
import { glowLine, lit, streakTexture } from '../kit/draw.ts';
import { cl, ez, R, type Box } from '../original/fx.ts';
import type { FxStage } from './stage.ts';
import { gearTexture } from './textures.ts';

function gear(tint: number): Sprite {
  return new Sprite({ texture: gearTexture(), anchor: 0.5, tint });
}

/** A gear forms on the card and drops into its slot. `box()`: where the card is now. */
export function programGear(st: FxStage, where: () => Box, ultimate: boolean): Promise<void> {
  const col = ultimate ? 0xfb923c : 0x38bdf8,
    pale = ultimate ? 0xffe0b8 : 0xd6f1ff;
  let formed = false,
    dropped = false;
  return st.moment(1.6, (box) => {
    const k0 = where();
    const halo = lit(box, glowTexture(), k0.cx, k0.cy, k0.w, col);
    const ghost = gear(col);
    ghost.blendMode = 'add';
    const g = gear(pale);
    const core = lit(box, glowTexture(), k0.cx, k0.cy, k0.w * 0.2, pale);
    box.addChild(ghost, g, core);
    const trail = Array.from({ length: 5 }, () =>
      lit(box, glowTexture(), k0.cx, k0.cy, k0.w * 0.2, col),
    );
    return (t) => {
      const k = where();
      const ap = cl((t - 0.12) / 0.42),
        v = cl((t - 1) / 0.36),
        fall = v * v;
      const y = k.cy + (k.y + k.h * 0.9 - k.cy) * fall,
        r = k.w * 0.25 * (1 - 0.78 * fall);
      const on = 1 - cl((t - 1.36) / 0.06);
      // it comes together: a wide ghost of light closing on the gear, sparks pulled in
      ghost.position.set(k.cx, y);
      ghost.width = ghost.height = r * 2 * (1 + 1.1 * (1 - ez(ap)));
      ghost.rotation = -t * 3.4;
      ghost.alpha = (0.2 + 0.6 * (1 - ap)) * cl(t / 0.15) * on;
      g.position.set(k.cx, y);
      g.width = g.height = r * 2;
      g.rotation = t * 2.4 + fall * 8;
      g.alpha = ez(ap) * on;
      core.position.set(k.cx, y);
      core.width = core.height = r * (0.9 + 0.2 * Math.sin(t * 20));
      core.alpha = 0.9 * ap * on;
      halo.position.set(k.cx, y);
      halo.width = halo.height = r * 4.4;
      halo.alpha = 0.5 * ap * on;
      trail.forEach((s, i) => {
        s.position.set(k.cx, y - (k.y + k.h * 0.9 - k.cy) * Math.min(fall, 0.09 * (i + 1)));
        s.width = s.height = r * 1.6;
        s.alpha = v > 0 ? 0.35 * (1 - i / 5) * on : 0;
      });
      if (ap < 1) {
        const a = R(0, 6.28),
          d = k.w * R(0.35, 0.6);
        st.let('spark', {
          x: k.cx + Math.cos(a) * d,
          y: k.cy + Math.sin(a) * d,
          vx: -Math.cos(a) * d * 2.4,
          vy: -Math.sin(a) * d * 2.4,
          life: 0.4,
          size: k.w * 0.025,
          tint: col,
          drag: 0,
          stretch: 4,
        });
      }
      if (ap >= 1 && !formed) {
        formed = true;
        st.ring(k.cx, k.cy, k.w * 1.1, col, 480);
        st.flash(k.cx, k.cy, k.w * 0.7, pale, 220);
      }
      if (v >= 1 && !dropped) {
        dropped = true;
        const sy = k.y + k.h * 0.9;
        st.flash(k.cx, sy, k.w * 0.8, col, 320);
        st.ring(k.cx, sy, k.w * 1.1, col, 500, 0.35);
        st.throw('spark', {
          x: k.cx,
          y: sy,
          count: 24,
          speed: k.w * 2.2,
          size: k.w * 0.02,
          tint: [col, pale, 0xffffff],
          angle: -Math.PI / 2,
          spread: 2.6,
          life: 0.6,
          gravity: k.h * 1.2,
          stretch: 4,
        });
      }
    };
  });
}

/** The programs awake: the circuits of the whole card light up. */
export function programActivate(st: FxStage, k: Box): Promise<void> {
  const traces = Array.from({ length: 14 }, (_, i) => {
    let x = k.x + k.w * (0.08 + (0.84 * (i + Math.random())) / 14),
      y = k.y + k.h * 0.94;
    const pts: [number, number][] = [[x, y]];
    for (let j = 0; j < 6; j++) {
      // straight up, then at 45 degrees, like a printed circuit
      if (j % 2 === 0) y -= k.h * R(0.08, 0.2);
      else {
        const d = (Math.random() < 0.5 ? -1 : 1) * k.w * R(0.05, 0.14);
        const x1 = Math.max(k.x + 8, Math.min(k.x + k.w - 8, x + d));
        y -= Math.abs(x1 - x);
        x = x1;
      }
      y = Math.max(k.y + 8, y);
      pts.push([x, y]);
    }
    return { pts, d: Math.random() * 0.25, orange: i % 5 === 4, seen: 0 };
  });
  let power = false;
  return st.moment(2.1, (box) => {
    const halo = lit(box, glowTexture(), k.cx, k.cy, k.w * 1.8, 0x0ea5e9, k.h * 1.4);
    const big = gear(0x7dd3fc),
      small = gear(0xbae6fd);
    for (const s of [big, small]) {
      s.blendMode = 'add';
      box.addChild(s);
    }
    big.position.set(k.cx, k.cy);
    small.position.set(k.cx + k.w * 0.29, k.cy - k.h * 0.2);
    const wires = new Graphics(),
      lights = new Graphics();
    wires.blendMode = lights.blendMode = 'add';
    const heads = traces.map(() => lit(box, sparkTexture(), k.cx, k.cy, k.w * 0.12, 0xe0f2fe));
    const scan = lit(box, streakTexture(), k.cx, k.y + k.h, k.w * 1.35, 0x7dd3fc, k.h * 0.16);
    const frame = new Graphics()
      .roundRect(k.x, k.y, k.w, k.h, k.w * 0.05)
      .stroke({ color: 0x7dd3fc, width: 4 });
    frame.blendMode = 'add';
    box.addChild(wires, lights, frame);
    return (t) => {
      const fade = 1 - cl((t - 1.65) / 0.45);
      const rB = k.w * 0.72 * ez(cl(t / 0.45)),
        rS = k.w * 0.34 * ez(cl((t - 0.12) / 0.45));
      big.width = big.height = rB;
      big.rotation = -t * 1.6;
      big.alpha = 0.42 * fade;
      small.width = small.height = rS;
      small.rotation = t * 3.2;
      small.alpha = 0.6 * fade;
      wires.clear();
      lights.clear();
      traces.forEach((T, i) => {
        const u = cl((t - T.d) / 0.75),
          L = T.pts.length - 1,
          n = u * L,
          i0 = Math.min(L, Math.floor(n)),
          head = heads[i]!;
        head.visible = u > 0 && u < 1;
        if (u <= 0) return;
        const col = T.orange ? 0xfb923c : 0x38bdf8;
        const line: number[] = [];
        for (let q = 0; q <= i0; q++) line.push(...T.pts[q]!);
        if (i0 < L) {
          const f = n - i0,
            a = T.pts[i0]!,
            b = T.pts[i0 + 1]!;
          const hx = a[0] + (b[0] - a[0]) * f,
            hy = a[1] + (b[1] - a[1]) * f;
          line.push(hx, hy);
          head.position.set(hx, hy);
          head.tint = T.orange ? 0xffe0b8 : 0xe0f2fe;
        }
        if (line.length >= 4) glowLine(wires, line, col, k.w * 0.007, fade);
        for (let q = 0; q <= i0; q++) {
          const p = T.pts[q]!;
          if (q === 0 || q === i0)
            lights.circle(p[0], p[1], k.w * 0.014).fill({ color: 0xe0f2fe, alpha: fade });
        }
        if (i0 > T.seen) {
          T.seen = i0;
          const p = T.pts[i0]!;
          st.throw('spark', {
            x: p[0],
            y: p[1],
            count: 3,
            speed: k.w * 0.8,
            size: k.w * 0.014,
            tint: col,
            life: 0.35,
            stretch: 3,
          });
        }
      });
      // the power rising: a line of light climbs the card, then it all comes on
      const s = cl((t - 0.15) / 0.8);
      scan.y = k.y + k.h * (1 - s);
      scan.alpha = Math.sin(Math.PI * s) * 0.9;
      const p = cl((t - 0.9) / 0.5);
      frame.alpha = (t > 0.9 ? 1 - 0.5 * p : 0.3 * s) * fade;
      halo.alpha = (t > 0.9 ? 0.75 - 0.45 * p : 0.25 * s) * fade;
      if (t > 0.9 && !power) {
        power = true;
        st.flash(k.cx, k.cy, k.h * 1.2, 0x7dd3fc, 420, 0.9);
        st.ring(k.cx, k.cy, k.w * 2.2, 0x38bdf8, 720);
        st.throw('spark', {
          x: k.cx,
          y: k.cy,
          count: 44,
          speed: k.w * 3.2,
          size: k.w * 0.018,
          tint: [0x38bdf8, 0xe0f2fe, 0xfb923c],
          life: 0.8,
          stretch: 4,
          jitter: k.w * 0.5,
        });
      }
    };
  });
}
