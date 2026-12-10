// The swallow, modern: a wet tongue (a ribbon with its own flesh), the stomach's window with its
// juices, teeth of enamel, drops of drool. Same story as the legacy's (original/effects.ts).

import { Container, Graphics, Sprite, type Texture } from 'pixi.js';
import { destroyWith } from '../engine/dispose.ts';
import { makeMesh } from '../engine/shader.ts';
import { glowTexture } from '../engine/textures.ts';
import { lit } from '../kit/draw.ts';
import { cl, R, type Box } from '../original/fx.ts';
import { BELLY, TONGUE } from './shaders.ts';
import { ribbon, stream, type FxStage, type RibbonPoint } from './stage.ts';

type Pt = { x: number; y: number };
const FLESH = [0xff8fb0, 0xf0567f, 0xffd0de];
const N = 36;

/**
 * The tongue, from `O`, its tip at `tip(u)` (u 0..1 over `dur` seconds): it goes out until `tA`, sticks
 * to the card until `tB`, pulls it back until `tC`.
 */
export function tongue(
  st: FxStage,
  o: {
    O: Pt;
    T: Pt;
    card: Box;
    width: number;
    dur: number;
    tA: number;
    tB: number;
    tC: number;
    tip: (u: number) => Pt;
  },
): void {
  const { O, T, width: W, tA, tB, tC } = o;
  const drool = stream(46);
  let stuck = false;
  st.play(o.dur * tC, (box) => {
    const maw = lit(box, glowTexture(), O.x, O.y, W * 4.4, 0x24000c, W * 4.4, 'normal');
    const r = ribbon(N);
    const m = makeMesh(
      'fx-tongue',
      TONGUE,
      { uTime: 0, uLong: 10 },
      { blend: 'normal', geometry: r.geometry },
    );
    destroyWith(m.mesh, r.geometry);
    const shade = new Graphics();
    box.addChild(shade, m.mesh);
    return (t) => {
      const u = t / o.dur;
      maw.alpha = 0.95 * cl(t / 0.12);
      const P = o.tip(u),
        dx = P.x - O.x,
        dy = P.y - O.y,
        dd = Math.hypot(dx, dy) || 1,
        nx = -dy / dd,
        ny = dx / dd;
      const ext = u < tA,
        amp = W * (ext ? 0.42 * (1 - u / tA) + 0.06 : u < tB ? 0.05 : 0.16),
        sag = dd * (ext ? 0.03 : 0.05),
        th = W * (ext ? 0.8 + (0.2 * u) / tA : u < tB ? 1.05 : 1),
        flat = u >= tA && u < tB ? 1.5 : 1;
      const pts: RibbonPoint[] = [];
      for (let i = 0; i <= N; i++) {
        const q = i / N,
          env = Math.sin(Math.PI * q),
          wave = Math.sin(q * Math.PI * 3.2 - t * 34) * amp * env;
        // thick at its root, thinner, then the bulb of its tip
        const bulb = Math.exp(-Math.pow((1 - q) * dd - W * 0.6, 2) / (W * W * 0.55));
        pts.push({
          x: O.x + dx * q + nx * wave,
          y: O.y + dy * q + ny * wave + sag * env,
          w: th * (1.15 - 0.45 * q + 0.75 * flat * bulb),
        });
      }
      r.set(pts);
      m.set('uTime', t);
      m.set('uLong', Math.max(0.6, dd / W));
      // its shadow on what is under it
      shade.clear();
      shade.moveTo(pts[0]!.x, pts[0]!.y + W * 0.32);
      for (const p of pts) shade.lineTo(p.x, p.y + W * 0.32);
      shade.stroke({ color: 0x000000, alpha: 0.35, width: W * 0.8, cap: 'round', join: 'round' });
      if (u >= tA && !stuck) {
        stuck = true;
        st.flash(T.x, T.y, o.card.w * 0.9, 0xff78aa, 320, 0.75);
        st.ring(T.x, T.y, o.card.w * 0.8, 0xffb3cc, 380);
        st.throw('drop', {
          x: T.x,
          y: T.y,
          count: 26,
          speed: W * 13,
          size: W * 0.26,
          tint: FLESH,
          life: 0.7,
          gravity: W * 26,
          drag: 2,
          stretch: 1.6,
        });
      }
      for (let i = drool(t); i > 0; i--) {
        const p = pts[(Math.random() * N) | 0]!;
        st.let('drop', {
          x: p.x,
          y: p.y + p.w * 0.4,
          vx: R(-20, 20),
          vy: 30,
          life: R(0.4, 0.8),
          size: W * R(0.1, 0.22),
          tint: FLESH[(Math.random() * 3) | 0]!,
          gravity: W * 24,
          drag: 0.4,
          stretch: 2,
        });
      }
    };
  });
}

/** Gulped: a splash of saliva out of the mouth. */
export function gulp(st: FxStage, O: Pt, w: number): void {
  st.flash(O.x, O.y, w * 0.9, 0xff78aa, 300, 0.7);
  st.ring(O.x, O.y, w * 0.8, 0xffc2d4, 420, 0.8);
  st.throw('drop', {
    x: O.x,
    y: O.y,
    count: 34,
    speed: w * 3.2,
    size: w * 0.045,
    tint: FLESH,
    angle: -Math.PI / 2,
    spread: 3.4,
    life: 0.9,
    gravity: w * 6,
    drag: 1.4,
    stretch: 1.4,
  });
}

/** The stomach's window, `d` wide, around (0, 0) of its parent: the swallowed card in its juices. */
export function bellyMesh(face: Texture, d: number) {
  const b = makeMesh(
    'fx-belly',
    BELLY,
    { uTime: 0, uAsp: face.height / Math.max(1, face.width), uBite: 0 },
    { blend: 'normal', textures: { uFace: face } },
  );
  b.mesh.scale.set(d * 1.35);
  return b;
}

/** A bite: light, crumbs of card, saliva. */
export function crunch(st: FxStage, k: Box): void {
  st.flash(k.cx, k.cy, k.w * 1.2, 0xfff3d0, 200, 0.9);
  st.ring(k.cx, k.cy, k.w * 1.5, 0xfde68a, 460);
  st.throw('shard', {
    x: k.cx,
    y: k.cy,
    count: 34,
    speed: k.w * 2.6,
    size: k.w * 0.034,
    tint: [0xfde68a, 0xf59e0b, 0xb45309, 0xfca5a5],
    life: 1,
    gravity: k.h * 1.4,
    drag: 1.6,
    jitter: k.w * 0.4,
  });
  st.throw('spark', {
    x: k.cx,
    y: k.cy,
    count: 20,
    speed: k.w * 3,
    size: k.w * 0.02,
    tint: [0xffffff, 0xfde68a],
    life: 0.45,
    stretch: 4,
    jitter: k.w * 0.4,
  });
  st.throw('drop', {
    x: k.cx,
    y: k.cy,
    count: 16,
    speed: k.w * 1.8,
    size: k.w * 0.04,
    tint: FLESH,
    life: 0.8,
    gravity: k.h * 1.4,
    drag: 1.4,
    stretch: 1.4,
    jitter: k.w * 0.4,
  });
}

/** Spat out from `O` onto the card `k`: a jet of green drool, strings of it on the card. */
export function spat(st: FxStage, O: Pt, k: Box): void {
  const SLIME = [0xbbf7d0, 0x86efac, 0x4ade80];
  const a = Math.atan2(k.cy - k.h * 0.35 - O.y, k.cx - O.x);
  st.flash(O.x, O.y, k.w * 0.8, 0x86efac, 300, 0.7);
  st.throw('drop', {
    x: O.x,
    y: O.y,
    count: 44,
    speed: Math.hypot(k.cx - O.x, k.cy - O.y) * 2.4,
    size: k.w * 0.05,
    tint: SLIME,
    angle: a,
    spread: 0.9,
    life: 1,
    gravity: k.h * 1.5,
    drag: 1.3,
    stretch: 1.3,
  });
  const at = stream(40);
  st.play(1.4, (box) => {
    const strings = Array.from({ length: 6 }, () => {
      const s = new Sprite({ texture: glowTexture(), anchor: { x: 0.5, y: 0.1 }, tint: 0x9ff5b8 });
      s.position.set(k.x + k.w * R(0.15, 0.85), k.y + k.h * R(0.1, 0.6));
      s.width = k.w * R(0.03, 0.06);
      s.blendMode = 'screen';
      box.addChild(s);
      return s;
    });
    return (t) => {
      const on = cl((t - 0.5) / 0.2) * (1 - cl((t - 1) / 0.4));
      strings.forEach((s, i) => {
        s.alpha = 0.8 * on;
        s.height = k.h * (0.06 + 0.22 * cl((t - 0.5) / 0.8) * (0.5 + (i % 3) * 0.25));
      });
      for (let i = t > 0.5 ? at(t) : 0; i > 0; i--)
        st.let('drop', {
          x: k.x + k.w * Math.random(),
          y: k.y + k.h * R(0.2, 1),
          vx: 0,
          vy: 20,
          life: 0.6,
          size: k.w * R(0.015, 0.03),
          tint: SLIME[(Math.random() * 3) | 0]!,
          gravity: k.h * 1.2,
          drag: 0.3,
          stretch: 2,
        });
    };
  });
}

/** Statuses passing from the swallowed card to its swallower: comets of their colours. */
export function transfer(st: FxStage, from: Box, to: Box, colours: readonly number[]): void {
  const C = colours.flatMap((c) =>
    Array.from({ length: 5 }, () => ({ c, d: R(0, 0.4), o: R(-1, 1), hit: false })),
  );
  st.play(1.35, (box) => {
    const heads = C.map((c) => lit(box, glowTexture(), from.cx, from.cy, to.w * 0.16, c.c));
    return (t) => {
      C.forEach((c, i) => {
        const q = cl((t - c.d) / 0.8),
          e = q * q * (3 - 2 * q),
          h = heads[i]!;
        h.visible = q > 0 && q < 1;
        const x = from.cx + (to.cx - from.cx) * e + c.o * from.w * 0.2 * (1 - e),
          y = from.cy + (to.cy - from.cy) * e - Math.sin(Math.PI * e) * to.h * 0.3;
        h.position.set(x, y);
        if (h.visible)
          st.let('ember', {
            x,
            y,
            vx: R(-20, 20),
            vy: R(-20, 20),
            life: 0.45,
            size: to.w * 0.05,
            tint: c.c,
            drag: 2,
          });
        if (q >= 1 && !c.hit) {
          c.hit = true;
          st.throw('ember', {
            x,
            y,
            count: 6,
            speed: to.w,
            size: to.w * 0.03,
            tint: c.c,
            life: 0.4,
          });
        }
      });
    };
  });
}

/** A container whose mask is the card's face: what the teeth stay inside of. */
export function inCard(x: number, w: number, h: number): { box: Container; clip: Graphics } {
  const box = new Container({ label: 'dents' });
  const clip = new Graphics().roundRect(x, 0, w, h, w * 0.04).fill(0xffffff);
  box.mask = clip;
  box.addChild(clip);
  return { box, clip };
}
