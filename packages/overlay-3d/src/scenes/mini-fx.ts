// The light of the small pieces around the fighters: the summoned creatures (scenes/summons.ts) and the
// equipment badges (scenes/equipment.ts). The same kit as the moves (kit/draw.ts): added-light flares,
// rings going out, particle bursts, glowing lines; in stage pixels, on a layer over the pieces.
// Everything is detached and ends on its own: a piece's own tween (its leap, its shudder) is the
// scene's, these only light it.

import { Container, Graphics } from 'pixi.js';
import { Particles } from '../engine/particles.ts';
import { glowTexture } from '../engine/textures.ts';
import { detach, tween } from '../engine/time.ts';
import {
  burst,
  flare,
  glowLine,
  jagged,
  puffTexture,
  ringTexture,
  shardTexture,
} from '../kit/draw.ts';

// The colours of what a creature suffers (scenes/summons.ts, invocation_statut).
export const STATUS_TINT: Readonly<Record<string, number>> = {
  brulure: 0xff7a1a,
  poison: 0x7cff4f,
  saignement: 0xe0142a,
  gel: 0x8fe7ff,
  malediction: 0xa855f7,
  fatigue: 0x9ca3af,
  fracture: 0xf5f5f4,
  glas: 0x6d28d9,
  charme: 0xff6fb5,
  etourdir: 0xfde047,
};

export class MiniFx {
  readonly layer = new Container({ label: 'mini-fx' });
  private readonly sparks: Particles;
  private readonly shards: Particles;

  constructor(parent: Container) {
    parent.addChild(this.layer);
    this.sparks = new Particles(this.layer);
    this.shards = new Particles(this.layer, shardTexture());
  }

  // A piece comes in: a glow swells under it, a ring goes out, sparks rise.
  appear(x: number, y: number, tint: number, size: number): void {
    void flare(this.layer, { x, y, w: size * 2.2, tint, from: 0.2, to: 1.4, ms: 600, alpha: 0.9 });
    void flare(this.layer, {
      x,
      y,
      w: size * 1.6,
      tint,
      texture: ringTexture(),
      from: 0.3,
      to: 1.8,
      ms: 520,
    });
    burst(this.sparks, {
      x,
      y: y + size * 0.4,
      count: 26,
      speed: size * 3,
      size: 10,
      tint: [tint, 0xffffff],
      angle: -Math.PI / 2,
      spread: Math.PI * 0.8,
      life: 0.9,
      gravity: -size * 0.6,
      jitter: size * 0.8,
    });
  }

  // A blow lands at (x, y): a white-hot flash, a ring, sparks thrown back from the attacker's side.
  impact(x: number, y: number, tint: number, from: -1 | 1, size = 120): void {
    void flare(this.layer, { x, y, w: size, tint: 0xffffff, from: 0.3, to: 1.1, ms: 260 });
    void flare(this.layer, { x, y, w: size * 1.3, tint, from: 0.4, to: 1.6, ms: 420, alpha: 0.85 });
    void flare(this.layer, {
      x,
      y,
      w: size,
      tint,
      texture: ringTexture(),
      from: 0.2,
      to: 1.7,
      ms: 380,
    });
    burst(this.sparks, {
      x,
      y,
      count: 30,
      speed: size * 9,
      size: 9,
      tint: [tint, 0xffffff],
      angle: from === 1 ? 0 : Math.PI,
      spread: Math.PI * 0.9,
      life: 0.55,
      stretch: 0.03,
    });
  }

  // A streak of light from a to b (a creature's leap, a stolen badge's flight), fading.
  trail(ax: number, ay: number, bx: number, by: number, tint: number, width = 14): void {
    const g = new Graphics();
    g.blendMode = 'add';
    this.layer.addChild(g);
    const p = tween(
      320,
      (u) => {
        g.clear();
        const head = Math.min(1, u * 1.6);
        const tail = Math.max(0, u * 1.6 - 0.6);
        glowLine(
          g,
          [
            ax + (bx - ax) * tail,
            ay + (by - ay) * tail,
            ax + (bx - ax) * head,
            ay + (by - ay) * head,
          ],
          tint,
          width,
          1 - u * 0.6,
        );
      },
      'out-cubic',
      g,
    );
    detach(p, () => g.destroy());
  }

  // A heal: a green glow breathes, motes rise toward the owner.
  heal(x: number, y: number, tx: number, ty: number, size: number): void {
    void flare(this.layer, { x, y, w: size * 1.8, tint: 0x4ade80, from: 0.5, to: 1.3, ms: 700 });
    const n = 10;
    for (let i = 0; i < n; i++) {
      const s = new Graphics().circle(0, 0, 5 + Math.random() * 4).fill(0x86efac);
      s.blendMode = 'add';
      s.position.set(x + (Math.random() - 0.5) * size, y);
      this.layer.addChild(s);
      const sx = s.x,
        sy = s.y,
        delay = Math.random() * 0.35;
      const p = tween(
        900,
        (u) => {
          const v = Math.max(0, (u - delay) / (1 - delay));
          s.position.set(sx + (tx - sx) * v * v, sy + (ty - sy) * v - Math.sin(Math.PI * v) * 60);
          s.alpha = Math.sin(Math.PI * Math.min(1, v * 1.2));
        },
        'linear',
        s,
      );
      detach(p, () => s.destroy());
    }
  }

  // A piece is hurt: a red flash over it, a few shards.
  hurt(x: number, y: number, size: number): void {
    void flare(this.layer, { x, y, w: size * 1.4, tint: 0xff2d3a, from: 0.6, to: 1.1, ms: 300 });
    burst(this.shards, {
      x,
      y,
      count: 8,
      speed: size * 4,
      size: 14,
      tint: [0xff6b6b, 0xffffff],
      life: 0.5,
      gravity: size * 5,
    });
  }

  // A guard takes a blow: a shield of light flares on it, a ring of its colour.
  shield(x: number, y: number, tint: number, size: number): void {
    void flare(this.layer, {
      x,
      y,
      w: size * 1.5,
      tint,
      texture: ringTexture(),
      from: 0.7,
      to: 1.25,
      ms: 360,
    });
    void flare(this.layer, { x, y, w: size * 1.3, tint, from: 0.8, to: 1.1, ms: 300, alpha: 0.7 });
    burst(this.sparks, {
      x,
      y,
      count: 14,
      speed: size * 5,
      size: 8,
      tint: [tint, 0xffffff],
      life: 0.4,
    });
  }

  // A status takes hold: an aura of its colour, motes of it.
  status(x: number, y: number, kind: string, size: number): void {
    const tint = STATUS_TINT[kind] ?? 0xffffff;
    void flare(this.layer, { x, y, w: size * 1.7, tint, from: 0.5, to: 1.2, ms: 650, alpha: 0.85 });
    burst(this.sparks, {
      x,
      y,
      count: 16,
      speed: size * 1.6,
      size: 11,
      tint,
      angle: kind === 'gel' ? Math.PI / 2 : -Math.PI / 2,
      spread: Math.PI,
      life: 0.9,
      gravity: kind === 'gel' ? size * 0.8 : -size * 0.8,
      jitter: size * 0.7,
    });
    if (kind === 'gel' || kind === 'etourdir')
      void flare(this.layer, {
        x,
        y,
        w: size * 1.2,
        tint,
        texture: puffTexture(),
        from: 0.8,
        to: 1.3,
        ms: 800,
        alpha: 0.6,
      });
  }

  // A lightning bounce: a bolt from far above, white-blue, flickers twice.
  bolt(x: number, y: number, size: number): void {
    const g = new Graphics();
    g.blendMode = 'add';
    this.layer.addChild(g);
    const top = y - 700;
    const p = tween(
      420,
      (u) => {
        g.clear();
        if (u < 0.75 && Math.floor(u * 8) % 3 !== 2)
          glowLine(g, jagged(x + (Math.random() - 0.5) * 80, top, x, y, 12, 36), 0x9ad8ff, 9);
      },
      'linear',
      g,
    );
    detach(p, () => g.destroy());
    void flare(this.layer, { x, y, w: size * 1.8, tint: 0xbfe6ff, from: 0.3, to: 1.3, ms: 420 });
    burst(this.sparks, {
      x,
      y,
      count: 22,
      speed: size * 7,
      size: 8,
      tint: [0x9ad8ff, 0xffffff],
      life: 0.5,
    });
  }

  // A piece goes: its kind of end. killed/broken: it bursts in shards and light; spent/expired: it
  // fades into rising motes.
  end(x: number, y: number, tint: number, size: number, violent: boolean): void {
    if (violent) {
      void flare(this.layer, { x, y, w: size * 1.6, tint: 0xffffff, from: 0.3, to: 1.2, ms: 300 });
      void flare(this.layer, {
        x,
        y,
        w: size * 1.4,
        tint,
        texture: ringTexture(),
        from: 0.3,
        to: 2,
        ms: 500,
      });
      burst(this.shards, {
        x,
        y,
        count: 18,
        speed: size * 7,
        size: 18,
        tint: [tint, 0xffffff],
        life: 0.7,
        gravity: size * 6,
      });
    } else {
      void flare(this.layer, {
        x,
        y,
        w: size * 1.5,
        tint,
        from: 0.8,
        to: 1.4,
        ms: 600,
        alpha: 0.6,
      });
      burst(this.sparks, {
        x,
        y,
        count: 20,
        speed: size * 1.4,
        size: 9,
        tint,
        angle: -Math.PI / 2,
        spread: Math.PI * 0.7,
        life: 1.1,
        gravity: -size * 1.2,
        jitter: size,
      });
    }
  }

  // A forge: the anvil's sparks, a warm glow, a ring.
  forge(x: number, y: number, size: number): void {
    void flare(this.layer, { x, y, w: size * 1.6, tint: 0xffa63d, from: 0.4, to: 1.3, ms: 500 });
    void flare(this.layer, {
      x,
      y,
      w: size * 1.2,
      tint: 0xffd27a,
      texture: ringTexture(),
      from: 0.4,
      to: 1.8,
      ms: 450,
    });
    burst(this.sparks, {
      x,
      y,
      count: 34,
      speed: size * 8,
      size: 8,
      tint: [0xffb347, 0xffe08a, 0xffffff],
      angle: -Math.PI / 2,
      spread: Math.PI * 1.2,
      life: 0.8,
      gravity: size * 9,
      stretch: 0.02,
    });
  }

  // A glow at (x, y) only (a living weapon taking an item into its card).
  glow(x: number, y: number, tint: number, size: number): void {
    void flare(this.layer, {
      x,
      y,
      w: size,
      tint,
      texture: glowTexture(),
      from: 0.4,
      to: 1.5,
      ms: 600,
    });
  }
}
