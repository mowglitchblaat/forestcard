// The fracture's bone and the execution's blades and cut (original/effects.ts calls them), modern:
// shaded by shaders, with light, dust and sparks. Same shapes, colours and timings as the legacy's.

import { Container, Graphics } from 'pixi.js';
import { glowTexture } from '../engine/textures.ts';
import { easing } from '../engine/time.ts';
import { glowLine, jagged, lit } from '../kit/draw.ts';
import { cl, ez, R, type Box } from '../original/fx.ts';
import { makeMesh } from '../engine/shader.ts';
import { BLADE, BONE, CUT, SLASH } from './shaders.ts';
import { faceTexture, type FxStage } from './stage.ts';

const IVORY = [0xfff6dd, 0xe9dcb8, 0xc9b488];
const BLOOD_FIRE = [0xff3b3b, 0xff7a4a, 0xffd0a0];

/** A bone tenses over the card, light leaking from its crack, then snaps in two. `snap`: at the break. */
export function fracture(st: FxStage, k: Box, snap: () => void): Promise<void> {
  const T0 = 0.6,
    w = k.w * 0.86,
    h = w / 2.4;
  let broken = false;
  return st.moment(1.75, (box) => {
    const shadow = lit(
      box,
      glowTexture(),
      k.cx,
      k.cy + h * 0.16,
      w * 1.15,
      0x000000,
      h * 1.5,
      'normal',
    );
    const light = lit(box, glowTexture(), k.cx, k.cy, w * 0.8, 0xffc27a);
    const half = (side: number) => {
      const b = makeMesh(
        'fx-bone',
        BONE,
        { uSide: side, uCrack: 0, uHeat: 0, uAlpha: 1 },
        { blend: 'normal' },
      );
      b.mesh.scale.set(w, h);
      b.mesh.position.set(k.cx, k.cy);
      box.addChild(b.mesh);
      return b;
    };
    const whole = half(0),
      left = half(-1),
      right = half(1);
    left.mesh.visible = right.mesh.visible = false;
    const cracks = new Graphics();
    box.addChild(cracks);
    return (t) => {
      const al = cl(t / 0.12) * (1 - cl((t - 1.25) / 0.45));
      shadow.alpha = 0.55 * al;
      if (t < T0) {
        const u = t / T0,
          j = u * u * k.w * 0.014;
        const s = 1.25 - 0.25 * ez(cl(t / 0.18));
        whole.mesh.scale.set(w * s * (1 + 0.04 * u), h * s * (1 - 0.06 * u));
        whole.mesh.position.set(k.cx + Math.sin(t * 60) * j, k.cy + Math.cos(t * 47) * j);
        whole.mesh.rotation = Math.sin(t * 38) * 0.025 * u;
        whole.set('uCrack', u * u);
        whole.set('uAlpha', al);
        light.alpha = 0.5 * u * u * al;
        light.width = w * (0.4 + 0.5 * u);
        light.height = h * (0.6 + 0.8 * u);
        return;
      }
      const e = ez(cl((t - T0) / 0.55)),
        q = cl((t - T0) / 0.9);
      if (!broken) {
        broken = true;
        whole.mesh.visible = false;
        left.mesh.visible = right.mesh.visible = true;
        snap();
        st.flash(k.cx, k.cy, k.w * 1.3, 0xfff2d8, 260);
        st.ring(k.cx, k.cy, k.w * 1.5, 0xffe9c4, 480);
        st.throw('shard', {
          x: k.cx,
          y: k.cy,
          count: 26,
          speed: k.w * 2.4,
          size: k.w * 0.034,
          tint: IVORY,
          life: 0.9,
          gravity: k.h * 1.5,
          drag: 2,
          stretch: 1,
        });
        st.throw('puff', {
          x: k.cx,
          y: k.cy,
          count: 12,
          speed: k.w * 0.9,
          size: k.w * 0.2,
          tint: 0xd8c9a6,
          life: 0.9,
          drag: 3.5,
        });
        st.throw('spark', {
          x: k.cx,
          y: k.cy,
          count: 22,
          speed: k.w * 3.6,
          size: k.w * 0.022,
          tint: [0xffffff, 0xffd89a],
          life: 0.5,
          stretch: 4,
        });
        // the shock runs over the card in cracks of light
        for (let i = 0; i < 6; i++) {
          const a = i * 1.05 + R(-0.25, 0.25),
            r = k.w * R(0.28, 0.5);
          glowLine(
            cracks,
            jagged(k.cx, k.cy, k.cx + Math.cos(a) * r, k.cy + Math.sin(a) * r, 7, k.w * 0.03),
            0xffe6b8,
            k.w * 0.006,
          );
        }
      }
      cracks.alpha = (1 - cl((t - T0) / 0.4)) * 0.9;
      light.alpha = 0.8 * (1 - cl((t - T0) / 0.3));
      for (const [b, sd] of [
        [left, -1],
        [right, 1],
      ] as const) {
        b.mesh.position.set(
          k.cx + sd * e * k.w * 0.11,
          k.cy - Math.sin(Math.PI * cl(q * 1.6)) * k.h * 0.02 + q * q * k.h * 0.14,
        );
        b.mesh.rotation = sd * e * 0.6;
        b.set('uHeat', 1 - cl((t - T0) / 0.6));
        b.set('uAlpha', al);
      }
    };
  });
}

/** A blade's mesh (its point at (0, 0), up from there), in the units of its parent. */
export function bladeMesh(w: number, h: number, big: boolean) {
  const b = makeMesh(
    'fx-blade',
    BLADE,
    { uTime: Math.random() * 3, uPulse: 0.5, uBig: big ? 1 : 0, uAspect: w / h },
    { blend: 'normal' },
  );
  b.mesh.scale.set(w, h);
  b.mesh.position.set(0, -h / 2);
  return b;
}

/** A blade planted at (x, y): a burst of sparks and dust; the sword cracks the card. */
export function planted(st: FxStage, k: Box, x: number, y: number, big: boolean): void {
  st.flash(x, y, k.w * (big ? 1.1 : 0.5), 0xff4a3c, big ? 420 : 280);
  st.flash(x, y, k.w * (big ? 0.5 : 0.22), 0xffffff, 160);
  st.ring(x, y, k.w * (big ? 1.5 : 0.6), 0xff5a4a, big ? 620 : 400, 0.7);
  st.throw('spark', {
    x,
    y,
    count: big ? 46 : 20,
    speed: k.w * (big ? 3.8 : 2.4),
    size: k.w * 0.02,
    tint: BLOOD_FIRE,
    angle: -Math.PI / 2,
    spread: 2.6,
    life: 0.75,
    gravity: k.h * 1.4,
    drag: 1.8,
    stretch: 4,
  });
  st.throw('puff', {
    x,
    y,
    count: big ? 12 : 5,
    speed: k.w * 0.7,
    size: k.w * (big ? 0.18 : 0.1),
    tint: 0x3a2226,
    life: 0.9,
    drag: 3,
  });
  if (!big) return;
  st.play(1.1, (box) => {
    const dark = new Graphics(),
      hot = new Graphics();
    hot.blendMode = 'add';
    box.addChild(dark, hot);
    const lines = Array.from({ length: 7 }, (_, i) => {
      const a = i * 0.9 + 0.3 + R(-0.2, 0.2),
        r = k.w * R(0.24, 0.42);
      return jagged(x, y, x + Math.cos(a) * r, y + Math.sin(a) * r * 0.9, 8, k.w * 0.035);
    });
    for (const p of lines) {
      dark
        .poly(p, false)
        .stroke({ color: 0x140004, width: k.w * 0.014, alpha: 0.9, join: 'round' });
      glowLine(hot, p, 0xff3030, k.w * 0.006);
    }
    return (t, u) => {
      dark.alpha = 1 - u;
      hot.alpha = 1 - cl(t / 0.6);
    };
  });
}

type Cut = { a: readonly [number, number]; b: readonly [number, number] };

/** The slash along the cut (fractions of the card), `size`: its thickness over the card's width. */
export function slash(st: FxStage, k: Box, cut: Cut, size = 1, seconds = 0.95): void {
  const x0 = k.x + cut.a[0] * k.w,
    y0 = k.y + cut.a[1] * k.h,
    x1 = k.x + cut.b[0] * k.w,
    y1 = k.y + cut.b[1] * k.h,
    a = Math.atan2(y1 - y0, x1 - x0),
    len = Math.hypot(x1 - x0, y1 - y0);
  const cx = (x0 + x1) / 2,
    cy = (y0 + y1) / 2;
  let hit = false;
  st.play(seconds, (box) => {
    const veil = lit(box, glowTexture(), cx, cy, k.h * 1.7 * size, 0xa00010, k.h * 1.7 * size);
    const s = makeMesh('fx-slash', SLASH, { uTime: 0, uProg: 0, uFade: 1 }, { blend: 'normal' });
    s.mesh.scale.set(len * 1.45, k.w * 0.75 * size);
    s.mesh.rotation = a;
    s.mesh.position.set(cx, cy);
    const tip = lit(box, glowTexture(), x0, y0, k.w * 0.4, 0xffe0dc);
    box.addChildAt(s.mesh, 1);
    return (t) => {
      const u = cl(t / 0.14),
        e = easing('in-out-quad')(u);
      s.set('uTime', t);
      s.set('uProg', e * 1.1);
      s.set('uFade', 1 - cl((t - 0.2) / (seconds - 0.2)));
      veil.alpha = 0.6 * u * (1 - cl((t - 0.15) / (seconds - 0.2)));
      tip.position.set(x0 + (x1 - x0) * e, y0 + (y1 - y0) * e);
      tip.alpha = t < 0.16 ? 1 : 1 - cl((t - 0.16) / 0.15);
      if (u >= 1 && !hit) {
        hit = true;
        st.flash(cx, cy, k.w * 1.5 * size, 0xffffff, 170, 0.9);
        st.ring(cx, cy, k.w * 2.1 * size, 0xff4040, 600);
        for (let i = 0; i < 7; i++) {
          const q = (i + 0.5) / 7;
          st.throw('spark', {
            x: x0 + (x1 - x0) * q,
            y: y0 + (y1 - y0) * q,
            count: 9 * size,
            speed: k.w * 3.4,
            size: k.w * 0.02,
            tint: BLOOD_FIRE,
            angle: a + (i % 2 ? 0.5 : -0.5),
            spread: 1.3,
            life: 0.65,
            drag: 1.6,
            gravity: k.h * 0.7,
            stretch: 5,
          });
        }
      }
    };
  });
}

export type Halves = {
  face: HTMLCanvasElement;
  edge: readonly [number, number, number]; // the cut's edge
  // at t: how far fallen (0: whole, 1: down), their opacity, the edge's heat, how charred
  at: (t: number) => { q: number; al: number; heat: number; char: number };
  embers?: number; // the colour of what leaves the edge
};

/** A card cut in two along `cut`: its halves, following `o.at` for `seconds`. */
export function halves(st: FxStage, k: Box, cut: Cut, o: Halves, seconds: number): Promise<void> {
  const asp = k.h / k.w;
  const A = [cut.a[0], cut.a[1] * asp] as const,
    B = [cut.b[0], cut.b[1] * asp] as const;
  const L = Math.hypot(B[0] - A[0], B[1] - A[1]),
    d = [(B[0] - A[0]) / L, (B[1] - A[1]) / L] as const,
    n = [-d[1], d[0]] as const;
  const tex = faceTexture(o.face);
  return st
    .moment(seconds, (box) => {
      const make = (side: number) => {
        const m = makeMesh(
          'fx-cut',
          CUT,
          {
            uSide: side,
            uAsp: asp,
            uLine: [A[0], A[1], B[0], B[1]],
            uEdge: o.edge,
            uHeat: 0,
            uChar: 0,
            uAlpha: 1,
            uTime: 0,
          },
          { blend: 'normal', textures: { uFace: tex } },
        );
        m.mesh.scale.set(k.w, k.h);
        // the half behind casts the other's shadow: the top one last, in front
        box.addChild(m.mesh);
        return m;
      };
      const parts = [
        [make(1), 1],
        [make(-1), -1],
      ] as const;
      return (t) => {
        const s = o.at(t);
        const gap = k.w * 0.05 * ez(cl(s.q / 0.2)),
          fall = s.q * s.q;
        for (const [m, sd] of parts) {
          const top = sd < 0;
          m.mesh.position.set(
            k.cx + sd * n[0] * gap + (top ? d[0] * k.w * 0.3 * fall : -k.w * 0.06 * s.q),
            k.cy + sd * n[1] * gap + (top ? d[1] * k.w * 0.3 * fall : 0) + k.h * 0.35 * fall,
          );
          m.mesh.rotation = (top ? 0.38 : -0.22) * fall;
          m.set('uAlpha', s.al);
          m.set('uHeat', s.heat);
          m.set('uChar', s.char);
          m.set('uTime', t);
        }
        if (o.embers !== undefined && s.heat > 0.15 && Math.random() < 0.8) {
          const q = R(0.1, 0.9);
          st.throw('ember', {
            x: k.x + (A[0] + (B[0] - A[0]) * q) * k.w,
            y: k.y + (A[1] + (B[1] - A[1]) * q) * k.w + k.h * 0.35 * fall,
            count: 2,
            speed: k.w * 0.5,
            size: k.w * 0.03,
            tint: [o.embers, 0xffd0a0],
            angle: -Math.PI / 2,
            spread: 2,
            life: 1,
            gravity: -k.h * 0.12,
          });
        }
      };
    })
    .finally(() => tex.destroy(true));
}

/** The sword's way down: a streak of red light behind it (in the blade's own units). */
export function bladeTrail(holder: Container, w: number, h: number) {
  const s = lit(holder, glowTexture(), 0, -h * 0.75, w * 1.1, 0xff3040, h * 2.1);
  return s;
}
