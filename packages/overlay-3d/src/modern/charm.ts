// The charm, modern: hearts of glass on a ribbon of rose light, a neon heart that locks around its
// target, beating; and a charmed blow, held back. Same story as original/contact.ts drew it.

import { Sprite, Text } from 'pixi.js';
import { particleCount } from '../config/quality.ts';
import { makeMesh } from '../engine/shader.ts';
import { glowTexture, sparkTexture } from '../engine/textures.ts';
import { lit } from '../kit/draw.ts';
import { cl, ez, R, type Box } from '../original/fx.ts';
import { HEART } from './shaders.ts';
import { type FxStage } from './stage.ts';
import { heartTexture } from './textures.ts';

const ROSE = [0xf472b6, 0xff9ecb, 0xffffff];
const heart = (w: number): Sprite => {
  const s = new Sprite({ texture: heartTexture(), anchor: 0.5 });
  s.width = s.height = w;
  return s;
};

// Hearts bursting from (x, y), drifting up.
function hearts(st: FxStage, x: number, y: number, n: number, speed: number, size: number): void {
  const list = Array.from({ length: particleCount(n) }, () => ({
    a: R(0, 6.28),
    v: R(0.35, 1) * speed,
    s: R(0.6, 1.3) * size,
    d: R(0, 0.12),
    w: R(0, 6),
  }));
  st.play(1.4, (box) => {
    const all = list.map((h) => {
      const s = heart(h.s);
      box.addChild(s);
      return s;
    });
    return (t) =>
      list.forEach((h, i) => {
        const q = t - h.d,
          e = ez(cl(q / 0.7)),
          s = all[i]!;
        s.visible = q > 0 && q < 1.25;
        s.position.set(
          x + Math.cos(h.a) * h.v * e + Math.sin(q * 5 + h.w) * h.s * 0.3,
          y + Math.sin(h.a) * h.v * e * 0.75 - q * q * speed * 0.35,
        );
        s.rotation = Math.sin(q * 4 + h.w) * 0.35;
        s.width = s.height =
          h.s * (q < 0.15 ? 0.3 + (0.9 * q) / 0.15 : 1.2 - 0.2 * cl((q - 0.15) / 0.2));
        s.alpha = 1 - cl((q - 0.6) / 0.6);
      });
  });
}

/** Thrown from card A on card B. Resolves when the heart locks (its end comes later). */
export function charmCast(st: FxStage, A: Box, B: Box, locked: () => void): Promise<void> {
  const S = A.w / 280,
    dir = Math.sign(B.cx - A.cx) || 1;
  const x0 = A.cx + dir * A.w * 0.35,
    y0 = A.cy - A.h * 0.12;
  const FLY = 0.75,
    LOCK = FLY + 0.32;
  const H = Array.from({ length: 24 }, (_, i) => ({
    d: i * 0.02 + R(0, 0.05),
    ph: R(0, 6.28),
    s: R(26, 46) * S,
    w: R(14, 40) * S,
  }));
  let ok: () => void = () => {};
  const done = new Promise<void>((r) => (ok = r));
  let hit = false;
  const all = st.moment(2.4, (box) => {
    const breath = lit(box, glowTexture(), x0, y0, A.w * 0.8, 0xf472b6);
    const ribbonLight = Array.from({ length: 18 }, () =>
      lit(box, sparkTexture(), x0, y0, 60 * S, 0xff5ca8),
    );
    const spr = H.map((h) => {
      const s = heart(h.s);
      box.addChild(s);
      return s;
    });
    const lock = makeMesh(
      'fx-heart',
      HEART,
      { uTime: 0, uGlow: 0, uAlpha: 0 },
      { blend: 'normal' },
    );
    lock.mesh.position.set(B.cx, B.cy + B.h * 0.02);
    box.addChild(lock.mesh);
    const way = (e: number) => ({
      x: x0 + (B.cx - x0) * e,
      y:
        y0 +
        (B.cy - y0) * e -
        Math.sin(Math.PI * e) * A.h * 0.18 +
        Math.sin(e * 10) * 16 * S * Math.sin(Math.PI * e),
    });
    return (t) => {
      const g = Math.sin(Math.PI * cl(t / (FLY + 0.25)));
      breath.alpha = 0.8 * g;
      breath.width = breath.height = A.w * (0.5 + 0.4 * g);
      // the ribbon: a comet's tail of light behind the first heart
      const head = ez(cl(t / FLY)),
        tail = ez(cl((t - 0.45) / FLY));
      ribbonLight.forEach((l, i) => {
        const p = way(tail + (head - tail) * ((i + 1) / ribbonLight.length));
        l.position.set(p.x, p.y);
        l.alpha =
          head > tail + 0.01
            ? (0.25 + (0.5 * i) / ribbonLight.length) * (1 - cl((t - FLY) / 0.4))
            : 0;
        l.width = l.height = (50 + 60 * (i / ribbonLight.length)) * S;
      });
      H.forEach((h, i) => {
        const k = cl((t - h.d) / FLY),
          e = ez(k),
          s = spr[i]!;
        s.visible = k > 0 && k < 1;
        if (!s.visible) return;
        const p = way(e);
        s.position.set(p.x, p.y + Math.sin(e * 9 + h.ph) * h.w * Math.sin(Math.PI * e));
        s.width = s.height = h.s * (0.45 + 0.75 * Math.sin(Math.PI * k));
        s.rotation = Math.sin(t * 8 + h.ph) * 0.4;
        if (Math.random() < 0.35)
          st.let('ember', {
            x: s.x,
            y: s.y,
            vx: R(-30, 30),
            vy: R(-30, 30),
            life: 0.6,
            size: R(5, 12) * S,
            tint: ROSE[(Math.random() * 3) | 0]!,
            drag: 2,
          });
      });
      // the lock
      const k = cl((t - FLY + 0.12) / 0.42),
        close = 1 - Math.pow(1 - k, 3);
      const beat = t > LOCK ? Math.pow(Math.max(0, Math.sin((t - LOCK) * 11)), 4) : 0;
      const w = B.w * (2.9 - 1.25 * close) * (1 + 0.06 * beat);
      lock.mesh.scale.set(w, w);
      lock.set('uTime', t);
      lock.set('uGlow', beat + (t > LOCK ? Math.max(0, 1 - (t - LOCK) * 4) : 0));
      lock.set('uAlpha', k * (1 - cl((t - 1.85) / 0.5)));
      if (!hit && t >= LOCK) {
        hit = true;
        st.flash(B.cx, B.cy, B.w * 1.5, 0xff9ecb, 380, 0.9);
        st.ring(B.cx, B.cy, B.w * 2, 0xffc2de, 620);
        st.throw('spark', {
          x: B.cx,
          y: B.cy,
          count: 30,
          speed: B.w * 2.6,
          size: 7 * S,
          tint: ROSE,
          life: 0.6,
          stretch: 3,
        });
        hearts(st, B.cx, B.cy, 20, B.w * 0.8, 30 * S);
        locked();
        ok();
      }
    };
  });
  void all.then(ok, ok);
  return done;
}

/** A charmed blow of A on B, `pct` % of it kept: hearts flutter over A, a soft rose puff on B. */
export function charmHeld(st: FxStage, A: Box, B: Box, pct: number): Promise<void> {
  const S = A.w / 280,
    I = cl(pct / 65);
  const top = A.y + A.h * 0.16;
  let hit = false;
  hearts(st, A.cx, top, 9, A.w * 0.34, 26 * S);
  return st.moment(1.5, (box) => {
    // dazed: small hearts turning over its head, the far ones behind
    const ORBIT = 5;
    const ring = Array.from({ length: ORBIT }, () => {
      const s = heart(22 * S);
      box.addChild(s);
      return s;
    });
    const label = new Text({
      text: `♥ ${pct} %`,
      anchor: 0.5,
      resolution: 2,
      style: {
        fontFamily: ['Rubik', 'system-ui', 'sans-serif'],
        fontWeight: '900',
        fontSize: 32 * S,
        fill: 0xffd6ea,
        stroke: { color: 0x500724, width: 6 * S, join: 'round' },
        dropShadow: { color: 0xec4899, alpha: 0.9, blur: 8 * S, distance: 0 },
      },
    });
    box.addChild(label);
    return (t) => {
      const on = cl(t / 0.2) * (1 - cl((t - 1.1) / 0.4));
      ring.forEach((s, i) => {
        const a = t * 5 + (i / ORBIT) * 6.283,
          near = 0.5 + 0.5 * Math.sin(a);
        s.position.set(A.cx + Math.cos(a) * A.w * 0.3, top + Math.sin(a) * A.w * 0.07);
        s.width = s.height = (15 + 13 * near) * S;
        s.alpha = on * (0.45 + 0.55 * near);
      });
      if (!hit && t > 0.18) {
        hit = true;
        st.flash(B.cx, B.cy, B.w * (0.5 + 0.7 * I), 0xf9a8d4, 520, 0.35 + 0.5 * I);
        st.ring(B.cx, B.cy, B.w * (0.5 + 0.8 * I), 0xfbcfe8, 560, 1, 0.5 + 0.4 * I);
        st.throw('puff', {
          x: B.cx,
          y: B.cy,
          count: 5 + Math.round(10 * I),
          speed: B.w * (0.4 + 0.6 * I),
          size: B.w * 0.24,
          tint: 0xffb8dc,
          life: 0.9,
          drag: 3,
        });
        st.throw('ember', {
          x: B.cx,
          y: B.cy,
          count: 8 + Math.round(16 * I),
          speed: B.w,
          size: 8 * S,
          tint: ROSE,
          life: 0.8,
        });
      }
      const q = cl((t - 0.15) / 1.2);
      label.alpha = Math.sin(Math.PI * q);
      label.position.set(A.cx, A.y - 14 * S - q * 34 * S);
      label.scale.set(0.7 + 0.3 * ez(cl(q * 4)));
    };
  });
}
