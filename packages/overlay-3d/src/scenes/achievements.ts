// « Succès débloqué ! » after a combat (db 117-succes.sql): for each achievement the combat unlocked,
// a plate of dark glass edged in gold drops in the middle of the stream, under a burst of light:
// the player's pseudo, the achievement's name, what it asked, and its reward. One after the other,
// both players' in turn. Positions are on the 1920 x 1080 stream.

import { Container, Graphics, Sprite, Text, type Texture } from 'pixi.js';
import { particleCount } from '../config/quality.ts';
import { Particles } from '../engine/particles.ts';
import { glowTexture } from '../engine/textures.ts';
import { detach, tween, wait } from '../engine/time.ts';

const W = 1920;
const CY = 470; // the plate's middle
const PLATE_W = 1000;
const PLATE_H = 350;
const IN = 420;
const HOLD = 2600;
const OUT = 360;
const GOLD = 0xfacc15;

export type AchievementShown = {
  pseudo: string;
  name: string;
  description: string;
  reward: string; // '' : none
  logo: Texture | null; // its logo, over the plate's top edge
};

export class CombatAchievements {
  private readonly root = new Container({ label: 'achievements' });
  private readonly resolution: number;

  constructor(o: { parent: Container; resolution: number }) {
    this.resolution = o.resolution;
    o.parent.addChild(this.root);
  }

  private text(text: string, size: number, fill: number, stroke = 6): Text {
    return new Text({
      text,
      resolution: this.resolution,
      style: {
        fontFamily: ['Lilita One', 'Arial Black', 'sans-serif'],
        fontSize: size,
        fill,
        align: 'center',
        wordWrap: true,
        wordWrapWidth: PLATE_W - 80,
        stroke: { color: 0x000000, width: stroke, join: 'round' },
        dropShadow: { color: 0x000000, alpha: 0.6, blur: 6, distance: 4, angle: Math.PI / 2 },
      },
    });
  }

  // Every achievement in turn, awaited.
  async show(list: readonly AchievementShown[]): Promise<void> {
    this.root.parent?.addChild(this.root); // above everything
    for (const a of list) await this.one(a);
  }

  private async one(a: AchievementShown): Promise<void> {
    const c = new Container();
    c.position.set(W / 2, CY);
    this.root.addChild(c);
    // the burst behind it
    const halo = new Sprite({ texture: glowTexture(), anchor: 0.5, tint: GOLD });
    halo.blendMode = 'add';
    const rays = new Graphics();
    rays.blendMode = 'add';
    for (let i = 0; i < 16; i++) {
      const t = (i / 16) * Math.PI * 2;
      const t2 = t + Math.PI / 40;
      rays.poly([
        0,
        0,
        Math.cos(t) * 900,
        Math.sin(t) * 900,
        Math.cos(t2) * 900,
        Math.sin(t2) * 900,
      ]);
    }
    rays.fill({ color: 0xfde68a, alpha: 0.12 });
    // the plate: dark glass, a gold edge and a thin bright thread inside it
    const plate = new Graphics()
      .roundRect(-PLATE_W / 2, -PLATE_H / 2, PLATE_W, PLATE_H, 28)
      .fill({ color: 0x0b1020, alpha: 0.88 })
      .roundRect(-PLATE_W / 2, -PLATE_H / 2, PLATE_W, PLATE_H, 28)
      .stroke({ width: 8, color: 0xd4a017 })
      .roundRect(-PLATE_W / 2 + 12, -PLATE_H / 2 + 12, PLATE_W - 24, PLATE_H - 24, 20)
      .stroke({ width: 2, color: 0xfff1a8, alpha: 0.8 });
    const head = this.text('★ SUCCÈS DÉBLOQUÉ ★', 34, GOLD, 6);
    head.anchor.set(0.5);
    head.y = -PLATE_H / 2 + 46;
    const who = this.text(a.pseudo, 40, 0xffffff, 6);
    who.anchor.set(0.5);
    who.y = -50;
    const name = this.text(a.name, 72, 0xfde047, 10);
    name.anchor.set(0.5);
    name.y = 14;
    const lines = [a.description, a.reward ? `Récompense : ${a.reward}` : '']
      .filter(Boolean)
      .join('\n');
    const what = this.text(lines, 28, 0xe2e8f0, 5);
    what.anchor.set(0.5, 0);
    what.y = 66;
    c.addChild(rays, halo, plate, head, who, name, what);
    if (a.logo) {
      // the logo, on a gold medallion over the plate's top edge
      const r = 90;
      const medal = new Graphics()
        .circle(0, 0, r)
        .fill({ color: 0x0b1020 })
        .circle(0, 0, r)
        .stroke({ width: 8, color: 0xd4a017 });
      medal.y = -PLATE_H / 2 - 30;
      const logo = new Sprite({ texture: a.logo, anchor: 0.5 });
      logo.scale.set((2 * r - 24) / Math.max(a.logo.width, a.logo.height));
      logo.y = medal.y;
      c.addChild(medal, logo);
      head.y += 40;
    }

    // in: it drops and settles, the burst flares
    const ps = new Particles(this.root);
    await tween(IN, (u) => {
      const e = 1 - (1 - u) * (1 - u) * (1 - u);
      c.alpha = u;
      c.scale.set(1.4 - 0.4 * e);
      halo.width = halo.height = 400 + 1100 * u;
      halo.alpha = 0.9 * (1 - u * 0.6);
    });
    const n = particleCount(70);
    for (let i = 0; i < n; i++) {
      const t = Math.random() * Math.PI * 2;
      const v = 350 + Math.random() * 800;
      ps.add({
        x: W / 2,
        y: CY,
        vx: Math.cos(t) * v,
        vy: Math.sin(t) * v - 200,
        life: 0.7 + Math.random() * 0.8,
        size: 8 + Math.random() * 10,
        tint: i % 3 ? 0xfde68a : 0xffffff,
        gravity: 700,
        drag: 1.6,
        stretch: 3,
      });
    }
    // the rays turn slowly while it stays
    await tween(HOLD, (u) => {
      rays.rotation = u * 0.5;
      halo.alpha = 0.35 + 0.15 * Math.sin(u * Math.PI * 6);
    });
    detach(wait(1200).then(() => ps.stop()));
    await tween(OUT, (u) => {
      c.alpha = 1 - u;
      c.y = CY - 60 * u * u;
    });
    c.destroy({ children: true });
  }

  destroy(): void {
    this.root.destroy({ children: true });
  }
}
