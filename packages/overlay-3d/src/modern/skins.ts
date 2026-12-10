// The contact of a skin, modern: where the attacker touched it, its matter swells out of the card's
// side (shaders.ts, SKIN), then strikes back, each skin in its own way, and marks the attacker. Same
// seven skins, colours and timings as original/contact.ts drew them.

import { Graphics, Sprite } from 'pixi.js';
import { particleCount } from '../config/quality.ts';
import { destroyWith } from '../engine/dispose.ts';
import { makeMesh } from '../engine/shader.ts';
import { glowTexture } from '../engine/textures.ts';
import { glowLine, jagged, lit, splatTexture } from '../kit/draw.ts';
import { cl, ez, R, type Box } from '../original/fx.ts';
import { SKIN, WISP } from './shaders.ts';
import { ribbon, type FxStage, type Matter, type RibbonPoint } from './stage.ts';
import { dartTexture, skullTexture, type Dart } from './textures.ts';

export type SkinKind =
  | 'brulure'
  | 'saignement'
  | 'gel'
  | 'poison'
  | 'malediction'
  | 'fracture'
  | 'foudre';

type RGB = readonly [number, number, number];
type Look = {
  flare: number;
  light: number;
  dark: RGB;
  mid: RGB;
  hot: RGB;
  sharp: number; // how thin its cracks of light
  flow: number; // how fast they run
  bits: readonly number[]; // the tints of what flies off it
  matter: Matter;
  dart?: Dart; // spikes out of the card, then flying
  drops?: boolean; // gobs of liquid flying
};
const LOOKS: Record<SkinKind, Look> = {
  brulure: {
    flare: 0xfb923c,
    light: 0xfde68a,
    dark: [0.1, 0.03, 0.02],
    mid: [0.38, 0.08, 0.02],
    hot: [1, 0.55, 0.1],
    sharp: 5,
    flow: 1.2,
    bits: [0xff6a1a, 0xffb347, 0xffe9a0],
    matter: 'ember',
    drops: true,
  },
  saignement: {
    flare: 0xef4444,
    light: 0xfecaca,
    dark: [0.11, 0.06, 0.03],
    mid: [0.34, 0.19, 0.1],
    hot: [0.7, 0.08, 0.06],
    sharp: 9,
    flow: 0.15,
    bits: [0xb91c1c, 0x7f1d1d, 0xdc2626],
    matter: 'drop',
    dart: 'thorn',
  },
  gel: {
    flare: 0x7dd3fc,
    light: 0xffffff,
    dark: [0.1, 0.3, 0.5],
    mid: [0.5, 0.78, 0.95],
    hot: [0.85, 0.97, 1],
    sharp: 12,
    flow: 0.05,
    bits: [0xe0f2fe, 0x7dd3fc, 0xffffff],
    matter: 'shard',
    dart: 'ice',
  },
  poison: {
    flare: 0x84cc16,
    light: 0xd9f99d,
    dark: [0.06, 0.14, 0.02],
    mid: [0.22, 0.42, 0.05],
    hot: [0.65, 1, 0.2],
    sharp: 4,
    flow: 0.9,
    bits: [0x84cc16, 0xbef264, 0x4d7c0f],
    matter: 'drop',
    drops: true,
  },
  malediction: {
    flare: 0xa855f7,
    light: 0xe9d5ff,
    dark: [0.04, 0.01, 0.08],
    mid: [0.16, 0.04, 0.28],
    hot: [0.72, 0.35, 1],
    sharp: 7,
    flow: 0.6,
    bits: [0xa855f7, 0x6b21a8, 0xe9d5ff],
    matter: 'ember',
  },
  fracture: {
    flare: 0xd6d3d1,
    light: 0xfafaf9,
    dark: [0.16, 0.15, 0.14],
    mid: [0.44, 0.42, 0.4],
    hot: [0.95, 0.9, 0.8],
    sharp: 16,
    flow: 0,
    bits: [0xa8a29e, 0x78716c, 0xe7e5e4],
    matter: 'shard',
    dart: 'stone',
  },
  foudre: {
    flare: 0x60a5fa,
    light: 0xe0f2fe,
    dark: [0.02, 0.05, 0.2],
    mid: [0.08, 0.2, 0.55],
    hot: [0.6, 0.85, 1],
    sharp: 11,
    flow: 3,
    bits: [0x60a5fa, 0xbfdbfe, 0xffffff],
    matter: 'spark',
  },
};

/** The skin of card H touched by card A. `impact`: when what it throws lands on A. Resolves then. */
export function skinContact(
  st: FxStage,
  H: Box,
  A: Box,
  kind: SkinKind,
  impact: () => void,
): Promise<void> {
  const L = LOOKS[kind],
    S = H.w / 280,
    dir = Math.sign(A.cx - H.cx) || 1;
  const hx = H.cx + dir * H.w * 0.46,
    hy = H.cy - H.h * 0.05,
    tx = A.cx - dir * A.w * 0.1,
    ty = A.cy;
  const T0 = 0.2,
    FLY = 0.34;
  const len = Math.hypot(tx - hx, ty - hy),
    ang = Math.atan2(ty - hy, tx - hx);
  const at = (u: number, lift: number) => ({
    x: hx + (tx - hx) * u,
    y: hy + (ty - hy) * u - Math.sin(Math.PI * u) * len * lift,
  });
  let ok: () => void = () => {};
  const done = new Promise<void>((r) => (ok = r));
  let landed = false,
    flown = false;
  const all = st.moment(1.7, (box) => {
    // 1. its matter swells
    const halo = lit(box, glowTexture(), hx, hy, H.w * 0.7, L.flare, H.h * 0.9);
    const skin = makeMesh(
      'fx-skin',
      SKIN,
      {
        uDir: dir,
        uSwell: 0,
        uTime: 0,
        uSeed: R(0, 30),
        uDark: L.dark,
        uMid: L.mid,
        uHot: L.hot,
        uSharp: L.sharp,
        uFlow: L.flow,
        uAlpha: 1,
      },
      { blend: 'normal' },
    );
    skin.mesh.scale.set(H.w * 0.52, H.h * 0.92);
    skin.mesh.position.set(hx - dir * H.w * 0.06, hy);
    box.addChild(skin.mesh);
    // spikes pushed out of it
    const spikes = L.dart
      ? Array.from({ length: 9 }, (_, i) => {
          const s = new Sprite({ texture: dartTexture(L.dart!), anchor: { x: 0.12, y: 0.5 } });
          s.position.set(hx - dir * 6 * S, hy + (i - 4) * H.h * 0.06 + R(-4, 4) * S);
          s.rotation = (dir < 0 ? Math.PI : 0) + dir * (i - 4) * 0.11;
          s.scale.set(0.001);
          box.addChild(s);
          return { s, k: R(0.55, 1) * (1 - Math.abs(i - 4) * 0.07) * S };
        })
      : [];
    // 2. what flies
    const flying = Array.from(
      { length: kind === 'foudre' || kind === 'malediction' ? 0 : particleCount(14) },
      () => {
        const s = L.dart
          ? new Sprite({ texture: dartTexture(L.dart), anchor: 0.5 })
          : lit(box, glowTexture(), hx, hy, 10, L.bits[0]!);
        box.addChild(s);
        s.visible = false;
        return {
          s,
          d: R(0, 0.3),
          lift: R(-0.02, 0.15),
          off: R(-1, 1) * 60 * S,
          z: R(0.3, 0.62) * S,
          spin: L.dart === 'thorn' ? 0 : R(-9, 9),
        };
      },
    );
    const bolt = kind === 'foudre' ? new Graphics() : null;
    if (bolt) {
      bolt.blendMode = 'add';
      box.addChild(bolt);
    }
    const wisps =
      kind === 'malediction'
        ? Array.from({ length: 3 }, (_, i) => {
            const r = ribbon(26);
            const m = makeMesh(
              'fx-wisp',
              WISP,
              { uTime: 0, uSeed: i * 5.3, uAlpha: 1 },
              { blend: 'normal', geometry: r.geometry },
            );
            destroyWith(m.mesh, r.geometry);
            box.addChild(m.mesh);
            const eyes = [-1, 1].map(() => lit(box, glowTexture(), hx, hy, 14 * S, 0xf5b8ff));
            return { r, m, eyes, lift: [0.1, -0.06, 0.02][i]! };
          })
        : [];
    const skull =
      kind === 'malediction' ? new Sprite({ texture: skullTexture(), anchor: 0.5 }) : null;
    if (skull) {
      skull.visible = false;
      box.addChild(skull);
    }
    const marks = new Graphics();
    marks.visible = false;
    box.addChild(marks);
    if (kind === 'fracture')
      for (let i = 0; i < 8; i++) {
        const a = i * 0.785 + R(-0.2, 0.2),
          r = A.w * R(0.25, 0.48);
        const p = jagged(tx, ty, tx + Math.cos(a) * r, ty + Math.sin(a) * r, 7, 16 * S);
        marks.poly(p, false).stroke({ color: 0x1c1917, width: 5 * S, alpha: 0.85, join: 'round' });
        glowLine(marks, p, 0xf5f0e8, 1.6 * S);
      }
    return (t) => {
      const swell = ez(cl(t / 0.16)),
        out = 1 - cl((t - 0.45) / 0.45);
      skin.set('uTime', t);
      skin.set('uSwell', swell * (0.68 + 0.16 * out));
      skin.set('uAlpha', out);
      halo.alpha = 0.75 * swell * out;
      for (const p of spikes)
        p.s.scale.set(Math.max(0.001, p.k * ez(cl(t / 0.14)) * out), p.k * (0.4 + 0.5 * out));
      const k = cl((t - T0) / FLY);
      if (k > 0 && !flown) {
        flown = true;
        st.throw(L.matter, {
          x: hx,
          y: hy,
          count: 18,
          speed: H.w * 2.2,
          size: 11 * S,
          tint: L.bits,
          angle: ang,
          spread: 1.6,
          life: 0.6,
          gravity: L.matter === 'drop' ? H.h * 1.2 : 0,
          jitter: H.h * 0.2,
          stretch: 2,
        });
      }
      for (const f of flying) {
        const u = cl((k - f.d) / (1 - f.d));
        f.s.visible = u > 0 && u < 1;
        if (!f.s.visible) continue;
        const p = at(u, f.lift),
          q = at(Math.max(0, u - 0.05), f.lift);
        const sp = Math.sin(Math.PI * Math.min(1, u * 1.35)) * f.off;
        f.s.position.set(p.x, p.y + sp);
        if (L.dart) {
          f.s.rotation = Math.atan2(p.y - q.y, p.x - q.x) + t * f.spin;
          f.s.scale.set(f.z * 1.3);
        } else {
          f.s.width = f.s.height = f.z * 110;
        }
        // its trail
        st.let(L.matter === 'shard' ? 'puff' : L.matter, {
          x: f.s.x,
          y: f.s.y,
          vx: R(-30, 30),
          vy: R(-30, 30),
          life: R(0.25, 0.55),
          size: (L.matter === 'shard' ? 26 : 13) * S * R(0.6, 1.2),
          tint: L.bits[(Math.random() * L.bits.length) | 0]!,
          drag: 2,
          gravity: L.matter === 'drop' ? 300 * S : 0,
        });
      }
      if (bolt) {
        bolt.clear();
        const fade = k < 1 ? 1 : 1 - cl((t - T0 - FLY) / 0.4);
        if (k > 0 && fade > 0) {
          const e = at(k, 0);
          for (let i = 0; i < 2; i++)
            glowLine(
              bolt,
              jagged(hx, hy, e.x, e.y, 14, 34 * S),
              i ? 0x60a5fa : 0x93c5fd,
              (i ? 3 : 6) * S,
              fade,
            );
          // a branch leaving it
          const b = at(k * R(0.3, 0.8), 0);
          glowLine(
            bolt,
            jagged(b.x, b.y, b.x + dir * R(30, 90) * S, b.y + R(-90, 90) * S, 6, 14 * S),
            0x60a5fa,
            2 * S,
            fade * 0.8,
          );
        }
      }
      for (const w of wisps) {
        const fade = k < 1 ? 1 : 1 - cl((t - T0 - FLY) / 0.45);
        w.m.set('uAlpha', cl(k * 6) * fade);
        w.m.set('uTime', t);
        const tail = Math.max(0, k - 0.75),
          pts: RibbonPoint[] = [];
        for (let i = 0; i <= 26; i++) {
          const u = tail + ((k - tail) * i) / 26,
            p = at(u, w.lift);
          pts.push({
            x: p.x,
            y: p.y + Math.sin(u * 15 - t * 11 + w.lift * 50) * 20 * S * Math.sin(Math.PI * u),
            w: (20 + 46 * Math.sin((Math.PI * i) / 26)) * S,
          });
        }
        w.r.set(pts);
        const h = pts[26]!;
        w.eyes.forEach((g, i) => {
          g.position.set(h.x - dir * 8 * S, h.y + (i ? 8 : -8) * S);
          g.alpha = k > 0 && k < 1 ? 1 : 0;
        });
      }
      if (!landed && t >= T0 + FLY) {
        landed = true;
        land(st, kind, L, A, tx, ty, S);
        impact();
        ok();
      }
      const h = t - T0 - FLY;
      if (h > 0) {
        marks.visible = kind === 'fracture';
        marks.alpha = 1 - cl((h - 0.25) / 0.6);
        if (skull) {
          skull.visible = true;
          const z =
            (h < 0.12 ? 0.4 + (1.0 * h) / 0.12 : 1.4 - 0.4 * ez(cl((h - 0.12) / 0.25))) * 110 * S;
          skull.width = skull.height = z;
          skull.position.set(tx, ty - h * 44 * S);
          skull.alpha = 1 - cl((h - 0.5) / 0.45);
        }
      }
    };
  });
  void all.then(ok, ok);
  return done;
}

// What a skin leaves on the attacker it hit.
function land(st: FxStage, kind: SkinKind, L: Look, A: Box, x: number, y: number, S: number): void {
  st.flash(x, y, A.w * 1.1, L.flare, 360, 0.9);
  st.flash(x, y, A.w * 0.45, L.light, 180);
  st.ring(x, y, A.w * 1.4, L.flare, 560);
  st.throw(L.matter, {
    x,
    y,
    count: 30,
    speed: A.w * 2,
    size: 12 * S,
    tint: L.bits,
    life: 0.9,
    drag: 2.2,
    gravity: L.matter === 'ember' ? -A.h * 0.5 : L.matter === 'spark' ? 0 : A.h * 1.2,
    stretch: L.matter === 'spark' ? 5 : 1.2,
  });
  switch (kind) {
    case 'gel':
      st.throw('puff', {
        x,
        y,
        count: 12,
        speed: A.w * 0.9,
        size: A.w * 0.22,
        tint: 0xd6f0ff,
        life: 1.1,
        drag: 3,
      });
      st.ring(x, y, A.w * 0.9, 0xffffff, 800);
      return;
    case 'fracture':
      st.throw('puff', {
        x,
        y,
        count: 12,
        speed: A.w * 0.8,
        size: A.w * 0.2,
        tint: 0xa8a29e,
        life: 1,
        drag: 3,
      });
      return;
    case 'brulure':
      st.throw('spark', {
        x,
        y,
        count: 20,
        speed: A.w * 3,
        size: 7 * S,
        tint: L.bits,
        life: 0.6,
        stretch: 4,
      });
      return;
    case 'saignement':
      st.play(1, (box) => {
        const s = new Sprite({ texture: splatTexture(), anchor: 0.5 });
        s.position.set(x, y);
        s.rotation = R(0, 6);
        box.addChild(s);
        return (t) => {
          s.width = s.height = A.w * 0.62 * (0.5 + 0.5 * ez(cl(t / 0.1)));
          s.alpha = 0.9 * (1 - cl((t - 0.35) / 0.65));
        };
      });
      return;
    case 'poison':
      // gobs run down the card
      st.play(1.2, (box) => {
        const runs = Array.from({ length: 7 }, (_, i) => {
          const s = new Sprite({
            texture: glowTexture(),
            anchor: { x: 0.5, y: 0.15 },
            tint: 0x84cc16,
          });
          s.position.set(x + (i - 3) * A.w * 0.075, y + R(-0.08, 0.04) * A.h);
          s.width = R(12, 24) * S;
          box.addChild(s);
          return s;
        });
        return (t) =>
          runs.forEach((s, i) => {
            s.height = A.h * (0.06 + 0.26 * ez(cl(t / 0.9)) * (0.4 + ((i * 37) % 7) / 10));
            s.alpha = 0.85 * (1 - cl((t - 0.6) / 0.6));
          });
      });
      return;
    case 'foudre':
      // arcs crawl over the card
      st.play(0.7, (box) => {
        const g = new Graphics();
        g.blendMode = 'add';
        box.addChild(g);
        let last = -1;
        return (t, u) => {
          const f = Math.floor(t * 22);
          if (f !== last) {
            last = f;
            g.clear();
            for (let i = 0; i < 4; i++) {
              const a = R(0, 6.28),
                x1 = x + Math.cos(a) * A.w * 0.45,
                y1 = y + Math.sin(a) * A.h * 0.4;
              glowLine(g, jagged(x, y, x1, y1, 9, 22 * S), 0x7cb8ff, 3 * S);
            }
          }
          g.alpha = 1 - u;
        };
      });
      return;
  }
}

/** The legacy's burst of dots, as light (a status blown away by the mist, sent back…). */
export const dots = (st: FxStage, x: number, y: number, tint: number, size: number): void =>
  st.throw('ember', {
    x,
    y,
    count: 26,
    speed: size * 2.2,
    size: size * 0.08,
    tint: [tint, 0xffffff],
    life: 0.7,
  });
