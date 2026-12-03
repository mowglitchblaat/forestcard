// The championship's belts in a combat (combat.html: beltsDebut, beltsMaj, ceintureMilieu, titreBan,
// ceintureFin). Each side shows the belts its player holds over its fighter: the first one big across
// the bottom of the card, the next two smaller, slanted over its top corners. They belong to the side,
// not to the card: a relay's new fighter wears them too.
//
// A belt is drawn as metal, not as a flat picture: a soft shadow under it, a halo of its division's
// colour, a light that sweeps across it every few seconds (a filter: the bright metal catches more of
// it, the « libre » belt shimmers like a hologram), and its gems flare now and then. At the deal they
// clamp on, one after the other.
//
// A title fight opens with its banner at the top of the screen: a dark glass band drawn from its
// centre, rays of the belt's colour behind « CEINTURE … », the belt on both sides, who defends it; a
// vacant belt floats between the two cards, rays behind it. The combat waits for this opening. At the
// end, the banner says who leaves with it: a defended belt flares on its champion; a belt that changes
// hands flies from the loser (or from the middle) to the winner, leaving a trail, and lands with a
// ring of light and a burst of sparks.

import { Container, Graphics, Sprite, Text, type Texture } from 'pixi.js';
import { H, W } from '@forestcard/layout';
import { COMBAT } from '../config/combat.ts';
import { destroyWith } from '../engine/dispose.ts';
import { Particles } from '../engine/particles.ts';
import { makeFilter, makeMesh } from '../engine/shader.ts';
import { glowTexture, hot, rgb, sparkTexture } from '../engine/textures.ts';
import { detach, every, tween, wait } from '../engine/time.ts';
import type { TitleFight } from '../input/combat-message.ts';

const ORDER = ['libre', 'epique', 'rare'];
const NAMES: Record<string, string> = { rare: 'Rare', epique: 'Épique', libre: 'Libre' };
// each division's light; « libre » is gold and shimmers
const TINT: Record<string, number> = { rare: 0x60a5fa, epique: 0xc084fc, libre: 0xfcd34d };
const HOLO: Record<string, number> = { libre: 1 };
const tintOf = (d: string): number => TINT[d] ?? 0xfde68a;
export const beltKey = (d: string): string => `cadres/ceinture-${d}.webp`;

// where the gems sit on the belt's picture (fractions of its width and height): the top stone, the
// crown, the two medallions, the bottom stone
const GEMS: readonly (readonly [number, number])[] = [
  [0.5, 0.07],
  [0.5, 0.42],
  [0.236, 0.47],
  [0.762, 0.47],
  [0.5, 0.8],
];

// The light on the metal: a diagonal band (uSweep: its place, -1 = gone) brighter on the bright
// metal, a slow breath (uGlow), and for the holographic belt a rainbow drifting over its highlights.
// The texture is premultiplied: the added light is weighted by its alpha.
const SHINE = `
void main(void) {
  vec4 c = texture(uTexture, vTextureCoord);
  if (c.a <= 0.0) { finalColor = c; return; }
  vec3 rgbc = c.rgb / c.a;
  float lum = dot(rgbc, vec3(0.299, 0.587, 0.114));
  float x = vLocal.x - vLocal.y * 0.35 - uSweep;
  float band = exp(-x * x * 160.0) + 0.3 * exp(-(x + 0.08) * (x + 0.08) * 600.0);
  vec3 light = vec3(1.0, 0.96, 0.88) * band * (0.25 + 1.1 * lum * lum);
  float holo = uHolo * smoothstep(0.45, 0.95, lum) * (0.55 + 0.45 * sin(vLocal.x * 9.0 - uTime * 1.4 + vLocal.y * 5.0));
  light += hue(fract(vLocal.x * 1.4 + vLocal.y * 0.7 - uTime * 0.1)) * holo * 0.2;
  finalColor = vec4(c.rgb * uGlow + light * c.a, c.a);
}`;

// Rays turning slowly around a hot core, in the belt's colour (added light).
const RAYS = `
void main(void) {
  vec2 p = vUV * 2.0 - 1.0;
  float r = length(p), a = atan(p.y, p.x);
  float rays = pow(0.5 + 0.5 * sin(a * 12.0 + uTime * 0.5), 6.0)
             + 0.6 * pow(0.5 + 0.5 * sin(a * 7.0 - uTime * 0.35), 8.0);
  float fall = smoothstep(1.0, 0.1, r);
  float core = exp(-r * r * 9.0);
  finalColor = vec4(uTint * (rays * fall * 0.5 + core * 0.55) * uPower, 0.0);
}`;

// The banner's band: dark glass fading at its ends, a thin gold line above and below; uReveal opens
// it from its centre. Normal blend: premultiplied colour.
const BAND = `
void main(void) {
  vec2 p = vUV;
  float open = step(abs(p.x - 0.5) * 2.0, uReveal);
  float edge = smoothstep(0.0, 0.16, p.x) * smoothstep(1.0, 0.84, p.x);
  float mid = 1.0 - abs(p.y * 2.0 - 1.0);
  float a = 0.74 * edge;
  vec3 base = mix(vec3(0.02, 0.02, 0.05), uTint * 0.22, mid * mid);
  float line = exp(-pow((p.y - 0.05) * 80.0, 2.0)) + exp(-pow((p.y - 0.95) * 80.0, 2.0));
  float glint = 0.65 + 0.35 * sin(p.x * 14.0 - uTime * 2.0);
  float la = clamp(line * edge * glint, 0.0, 1.0);
  vec3 col = base * a * (1.0 - la) + vec3(1.0, 0.84, 0.45) * la;
  finalColor = vec4(col, (a * (1.0 - la) + la)) * open;
}`;

// A slow random wait before a belt's next sweep (seconds)
const nextSweep = (): number => 3.5 + Math.random() * 3;

// One belt: its picture, lit.
class BeltView {
  readonly root = new Container({ label: 'belt' });
  readonly division: string;
  private readonly halo: Sprite;
  private readonly shine: ReturnType<typeof makeShine>;
  private readonly tex: Texture;
  private readonly phase = Math.random() * 6;
  private sweepU = -1;
  private sweepAt = 0.6 + Math.random() * 2;
  private flareAt = 1 + Math.random() * 3;
  private t = 0;

  constructor(tex: Texture, division: string) {
    this.tex = tex;
    this.division = division;
    const tint = tintOf(division);
    const shadow = new Sprite({ texture: glowTexture(), anchor: 0.5 });
    shadow.tint = 0x000000;
    shadow.alpha = 0.6;
    shadow.width = tex.width * 1.02;
    shadow.height = tex.height * 1.5;
    shadow.y = tex.height * 0.14;
    this.halo = new Sprite({ texture: glowTexture(), anchor: 0.5 });
    this.halo.tint = tint;
    this.halo.blendMode = 'add';
    this.halo.alpha = 0.3;
    this.halo.width = tex.width * 1.2;
    this.halo.height = tex.height * 2.8;
    const art = new Sprite({ texture: tex, anchor: 0.5 });
    this.shine = makeShine(division);
    art.filters = [this.shine.filter];
    destroyWith(art, this.shine.filter);
    this.root.addChild(this.halo, shadow, art);
  }

  get width(): number {
    return this.tex.width;
  }

  // every frame: the breath, the sweeps, the flares
  tick(dt: number): void {
    this.t += dt;
    const t = this.t;
    this.shine.u.uTime = t;
    this.shine.u.uGlow = 1 + 0.05 * Math.sin(t * 2.2 + this.phase);
    this.halo.alpha = 0.24 + 0.1 * Math.sin(t * 2.2 + this.phase);
    if (this.sweepU >= 0) {
      this.sweepU += dt / 0.95;
      this.shine.u.uSweep = -0.45 + this.sweepU * 1.9;
      if (this.sweepU >= 1) {
        this.sweepU = -1;
        this.shine.u.uSweep = -1;
        this.sweepAt = t + nextSweep();
      }
    } else if (t >= this.sweepAt) this.sweepU = 0;
    if (t >= this.flareAt) {
      this.flareAt = t + 1.6 + Math.random() * 2.4;
      this.flare(Math.floor(Math.random() * GEMS.length), 0.7);
    }
  }

  sweep(): void {
    this.sweepU = 0;
  }

  // a gem catches the light: a four-pointed star that opens and closes
  flare(gem: number, size = 1): void {
    const [gx, gy] = GEMS[gem] ?? GEMS[1]!;
    const star = new Container();
    star.position.set((gx - 0.5) * this.tex.width, (gy - 0.5) * this.tex.height);
    const len = this.tex.height * 1.1 * size;
    for (const r of [0, Math.PI / 2]) {
      const s = new Sprite({ texture: sparkTexture(), anchor: 0.5 });
      s.blendMode = 'add';
      s.width = len;
      s.height = len * 0.09;
      s.rotation = r;
      star.addChild(s);
    }
    const core = new Sprite({ texture: glowTexture(), anchor: 0.5 });
    core.blendMode = 'add';
    core.tint = hot(tintOf(this.division), 0.5);
    core.width = core.height = len * 0.35;
    star.addChild(core);
    star.scale.set(0);
    this.root.addChild(star);
    detach(
      tween(
        560,
        (u) => {
          const k = Math.sin(Math.PI * u);
          star.scale.set(k);
          star.rotation = u * 0.6;
        },
        'linear',
        star,
      ),
      () => star.destroy({ children: true }),
    );
  }

  // every gem at once, a little apart, and a sweep
  burst(): void {
    this.sweep();
    GEMS.forEach((_, k) =>
      detach(wait(k * 70).then(() => !this.root.destroyed && this.flare(k))),
    );
  }
}

const makeShine = (division: string) =>
  makeFilter('belt-shine', SHINE, {
    uSweep: -1,
    uGlow: 1,
    uHolo: HOLO[division] ?? 0,
    uTime: 0,
  });

const makeRays = (division: string, w: number, h: number) => {
  const m = makeMesh('belt-rays', RAYS, { uTint: rgb(tintOf(division)), uPower: 0, uTime: 0 });
  m.mesh.scale.set(w, h);
  return m;
};

type BeltsOptions = {
  parent: Container;
  textures: Readonly<Record<string, Texture>>;
  title: TitleFight | null;
  belts: readonly [readonly string[], readonly string[]];
  resolution: number;
};

type Slot = { x: number; y: number; rotation: number; width: number };

type Banner = {
  root: Container;
  line: Text;
  rays: ReturnType<typeof makeRays>;
  band: ReturnType<typeof makeBand>;
};

const makeBand = (division: string, w: number, h: number) => {
  const m = makeMesh(
    'belt-band',
    BAND,
    { uTint: rgb(tintOf(division)), uReveal: 0, uTime: 0 },
    { blend: 'normal' },
  );
  m.mesh.scale.set(w, h);
  return m;
};

export class CombatBelts {
  private readonly root = new Container({ label: 'belts' });
  private readonly sides: [Container, Container];
  private held: [string[], string[]];
  private title: TitleFight | null;
  private readonly textures: Readonly<Record<string, Texture>>;
  private readonly views = new Set<BeltView>();
  private middle: { view: BeltView; rays: ReturnType<typeof makeRays>; y: number } | null = null;
  private banner: Banner | null = null;
  private shown = false;
  private readonly resolution: number;

  constructor(o: BeltsOptions) {
    this.textures = o.textures;
    this.title = o.title ? { ...o.title } : null;
    this.resolution = o.resolution;
    // the order of combat.html: libre, épique, rare; the belt at stake first on its champion
    this.held = [0, 1].map((i) => {
      let list = [...(o.belts[i] ?? [])].sort((a, b) => ORDER.indexOf(a) - ORDER.indexOf(b));
      if (this.title) {
        list = list.filter((d) => d !== this.title!.division);
        if (this.title.side === i) list.unshift(this.title.division);
      }
      return list;
    }) as [string[], string[]];
    this.sides = [new Container(), new Container()];
    this.root.addChild(...this.sides);
    o.parent.addChild(this.root);
    // one loop for every belt, the vacant one's float and rays, the banner's light
    every(this.root, (dt, t) => {
      for (const v of this.views) {
        if (v.root.destroyed) this.views.delete(v);
        else v.tick(dt);
      }
      if (this.middle) {
        this.middle.view.root.y = this.middle.y + 7 * Math.sin(t * 1.6);
        this.middle.rays.u.uTime = t;
      }
      if (this.banner && !this.banner.root.destroyed) {
        this.banner.rays.u.uTime = t;
        this.banner.band.u.uTime = t;
      }
    });
  }

  private view(d: string): BeltView | null {
    const tex = this.textures[beltKey(d)];
    if (!tex) return null;
    const v = new BeltView(tex, d);
    this.views.add(v);
    return v;
  }

  // where the k-th belt of side i sits, over its fighter's place
  private slot(i: 0 | 1, k: number): Slot {
    const P = COMBAT.place,
      h = P.fighter,
      w = (P.fighter * W) / H,
      x0 = P.fighterX[i]! - w / 2,
      y0 = P.y - h / 2;
    if (k === 0) return { x: x0 + w / 2, y: y0 + h * 0.86, rotation: 0, width: w * 1.28 };
    return {
      x: x0 + w * (k === 1 ? 0.13 : 0.87),
      y: y0 + h * 0.13,
      rotation: ((k === 1 ? -45 : 45) * Math.PI) / 180,
      width: w * 0.62,
    };
  }

  private place(v: BeltView, s: Slot): void {
    v.root.scale.set(s.width / v.width);
    v.root.position.set(s.x, s.y);
    v.root.rotation = s.rotation;
  }

  // the belts of side i; enter: they clamp on one after the other; pop: that belt flares
  private draw(i: 0 | 1, how: { enter?: boolean; pop?: string | null; skip?: string } = {}): void {
    const side = this.sides[i];
    side.removeChildren().forEach((c) => c.destroy({ children: true }));
    this.held[i].slice(0, 3).forEach((d, k) => {
      if (d === how.skip) return;
      const v = this.view(d);
      if (!v) return;
      const s = this.slot(i, k);
      this.place(v, s);
      side.addChild(v.root);
      if (how.enter) {
        const s0 = v.root.scale.x;
        v.root.alpha = 0;
        detach(
          wait(k * 160)
            .then(() =>
              tween(
                420,
                (u) => {
                  v.root.alpha = Math.min(1, u * 2);
                  v.root.scale.set(s0 * (1.45 - 0.45 * u));
                },
                'out-back',
                v.root,
              ),
            )
            .then(() => !v.root.destroyed && v.burst()),
        );
      }
      if (d === how.pop) {
        const s0 = v.root.scale.x;
        v.burst();
        detach(
          tween(
            900,
            (u) => v.root.scale.set(s0 * (1 + 0.22 * Math.sin(Math.PI * u))),
            'out-cubic',
            v.root,
          ),
        );
      }
    });
  }

  // a vacant belt: between the two cards, over them, floating in its rays
  private showMiddle(): void {
    if (!this.title || this.middle) return;
    const v = this.view(this.title.division);
    if (!v) return;
    const P = COMBAT.place;
    v.root.scale.set(500 / v.width);
    const x = (P.fighterX[0] + P.fighterX[1]) / 2,
      y = P.y - P.fighter / 2 + 40;
    const rays = makeRays(this.title.division, 560, 360);
    rays.mesh.position.set(x, y);
    v.root.position.set(x, y);
    v.root.alpha = 0;
    this.root.addChild(rays.mesh, v.root);
    this.middle = { view: v, rays, y };
    detach(
      tween(
        700,
        (u) => {
          v.root.alpha = u;
          rays.u.uPower = 0.55 * u;
        },
        'smooth',
        v.root,
      ),
      () => !v.root.destroyed && v.burst(),
    );
  }

  // a landing: a ring of light, a flash, sparks
  private impact(x: number, y: number, d: string, power = 1): void {
    const tint = tintOf(d);
    const ring = new Graphics().circle(0, 0, 60).stroke({ width: 10, color: 0xffffff });
    ring.tint = hot(tint, 0.4);
    ring.blendMode = 'add';
    ring.position.set(x, y);
    const flash = new Sprite({ texture: glowTexture(), anchor: 0.5 });
    flash.tint = hot(tint, 0.6);
    flash.blendMode = 'add';
    flash.position.set(x, y);
    flash.width = flash.height = 420 * power;
    this.root.addChild(ring, flash);
    detach(
      tween(
        650,
        (u) => {
          ring.scale.set(0.3 + 4.2 * u * power);
          ring.alpha = 1 - u;
          flash.alpha = 1 - u;
        },
        'out-cubic',
        ring,
      ),
      () => {
        ring.destroy();
        flash.destroy();
      },
    );
    const ps = new Particles(this.root);
    const n = Math.round(70 * power);
    for (let k = 0; k < n; k++) {
      const a = Math.random() * Math.PI * 2,
        sp = 300 + Math.random() * 650 * power;
      ps.add({
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 120,
        life: 0.5 + Math.random() * 0.7,
        size: 10 + Math.random() * 18,
        tint: hot(tint, 0.2 + Math.random() * 0.5),
        drag: 2.6,
        gravity: 700,
        stretch: 2.4,
      });
    }
    detach(wait(1400), () => ps.stop());
  }

  // the belt goes from one place to another, on an arc, leaving a trail; resolves when it lands
  private async fly(d: string, from: Slot, to: Slot): Promise<void> {
    const v = this.view(d);
    if (!v) return;
    this.place(v, from);
    this.root.addChild(v.root);
    const trail = new Particles(this.root);
    const tint = tintOf(d),
      cx = (from.x + to.x) / 2,
      cy = Math.min(from.y, to.y) - 280;
    let last = 0;
    await tween(
      1000,
      (u) => {
        const a = (1 - u) * (1 - u),
          b = 2 * u * (1 - u),
          c = u * u;
        const x = a * from.x + b * cx + c * to.x,
          y = a * from.y + b * cy + c * to.y;
        const w = from.width + (to.width - from.width) * u;
        v.root.position.set(x, y);
        v.root.scale.set((w / v.width) * (1 + 0.35 * Math.sin(Math.PI * u)));
        v.root.rotation =
          from.rotation + (to.rotation - from.rotation) * u + 0.3 * Math.sin(Math.PI * 2 * u);
        for (; last < u * 60; last++)
          trail.add({
            x: x + (Math.random() - 0.5) * w * 0.6,
            y: y + (Math.random() - 0.5) * 40,
            vx: (Math.random() - 0.5) * 80,
            vy: 40 + Math.random() * 60,
            life: 0.45 + Math.random() * 0.4,
            size: 12 + Math.random() * 16,
            tint: hot(tint, 0.2 + Math.random() * 0.5),
            drag: 1.5,
          });
      },
      'in-out-quad',
      v.root,
    );
    v.root.destroy({ children: true });
    detach(wait(1000), () => trail.stop());
  }

  /**
   * At the deal: the belts clamp on, and a title fight opens with its banner (pseudos: the players,
   * side 0 and 1). Resolves when the opening is over (at once without a title fight).
   */
  show(pseudos: readonly string[]): Promise<void> {
    this.shown = true;
    this.draw(0, { enter: true });
    this.draw(1, { enter: true });
    if (!this.title) return Promise.resolve();
    if (this.title.side === null) this.showMiddle();
    return this.openBanner(pseudos);
  }

  private async openBanner(pseudos: readonly string[]): Promise<void> {
    const t = this.title!,
      tint = tintOf(t.division),
      champion = t.side === null ? null : pseudos[t.side];
    const root = new Container({ label: 'title-banner' });
    const style = (size: number, fill: number, italic = false, glow = 0) => ({
      fontFamily: ['Lilita One', 'Arial Black', 'sans-serif'],
      fontSize: size,
      fill,
      fontStyle: italic ? ('italic' as const) : ('normal' as const),
      letterSpacing: size > 40 ? 3 : 2,
      stroke: { color: 0x000000, width: 5, join: 'round' as const },
      align: 'center' as const,
      ...(glow
        ? { dropShadow: { color: tint, blur: glow, distance: 0, alpha: 0.95, angle: 0 } }
        : {}),
    });
    const small = new Text({
      text: '🏆 COMBAT POUR LE TITRE 🏆',
      anchor: 0.5,
      resolution: this.resolution,
      style: style(26, 0xfde68a),
    });
    const big = new Text({
      text: `CEINTURE ${(NAMES[t.division] ?? t.division).toUpperCase()}`,
      anchor: 0.5,
      resolution: this.resolution,
      style: style(52, 0xffffff, false, 16),
    });
    const line = new Text({
      text: champion
        ? `${champion} défend sa ceinture`
        : 'Ceinture vacante : le vainqueur la prend',
      anchor: 0.5,
      resolution: this.resolution,
      style: style(28, 0xe5e7eb, true),
    });
    small.y = -48;
    line.y = 46;
    const half = Math.max(big.width, line.width, small.width) / 2;
    const band = makeBand(t.division, (half + 260) * 2, 150);
    band.mesh.y = -2;
    const rays = makeRays(t.division, (half + 120) * 2, 260);
    root.addChild(band.mesh, rays.mesh, small, big, line);
    const flank: BeltView[] = [];
    for (const dir of [-1, 1]) {
      const v = this.view(t.division);
      if (!v) continue;
      v.root.scale.set(190 / v.width);
      v.root.x = dir * (half + 130);
      v.root.alpha = 0;
      root.addChild(v.root);
      flank.push(v);
    }
    root.position.set(960, 92);
    this.root.parent?.addChild(root);
    this.banner = { root, line, rays, band };
    small.alpha = big.alpha = line.alpha = 0;
    // the band opens from its centre, the rays flare
    detach(
      tween(
        900,
        (u) => {
          band.u.uReveal = Math.min(1, u * 1.6);
          rays.u.uPower = u < 0.4 ? (u / 0.4) * 1.4 : 1.4 - ((u - 0.4) / 0.6) * 0.95;
        },
        'out-cubic',
        root,
      ),
    );
    await wait(150);
    detach(
      tween(
        350,
        (u) => {
          small.alpha = u;
          small.y = -60 + 12 * u;
        },
        'out-cubic',
        small,
      ),
    );
    await wait(120);
    detach(
      tween(
        480,
        (u) => {
          big.alpha = Math.min(1, u * 2);
          big.scale.set(1.7 - 0.7 * u);
        },
        'out-back',
        big,
      ),
    );
    await wait(260);
    flank.forEach((v, k) => {
      const x1 = v.root.x,
        s1 = v.root.scale.x;
      detach(
        tween(
          420,
          (u) => {
            v.root.alpha = u;
            v.root.x = x1 + (k === 0 ? -1 : 1) * 160 * (1 - u);
            v.root.scale.set(s1 * (1.3 - 0.3 * u));
          },
          'out-back',
          v.root,
        ).then(() => !v.root.destroyed && v.burst()),
      );
    });
    await wait(200);
    detach(tween(350, (u) => void (line.alpha = u), 'smooth', line));
    await wait(500);
  }

  // the banner's last line changes, with a pop
  private say(text: string, gold = false): void {
    const line = this.banner?.line;
    if (!line || line.destroyed) return;
    line.text = text;
    if (gold) line.style.fill = 0xfde68a;
    detach(tween(500, (u) => void line.scale.set(1.4 - 0.4 * u), 'out-back', line));
    const rays = this.banner!.rays;
    detach(
      tween(1200, (u) => void (rays.u.uPower = 0.45 + 1.1 * Math.sin(Math.PI * u)), 'linear', line),
    );
  }

  /** At the end: who leaves with the belt (winner: the side, null: a draw). */
  end(winner: 0 | 1 | null, pseudos: readonly string[]): void {
    const t = this.title;
    if (!t) return;
    const name = (i: 0 | 1) => pseudos[i] ?? '?';
    if (winner === null) {
      this.say(
        t.side !== null
          ? `Match nul : ${name(t.side)} garde sa ceinture`
          : 'Match nul : la ceinture reste vacante',
      );
      return;
    }
    if (t.side === winner) {
      this.say(`${name(winner)} conserve sa ceinture !`, true);
      this.draw(winner, { pop: t.division });
      const s = this.slot(winner, 0);
      this.impact(s.x, s.y, t.division, 0.6);
      return;
    }
    // the belt changes hands: it leaves the loser (or the middle) and flies to the winner
    const loser = t.side;
    const from: Slot | null = this.middle
      ? {
          x: this.middle.view.root.x,
          y: this.middle.view.root.y,
          rotation: 0,
          width: this.middle.view.root.scale.x * this.middle.view.width,
        }
      : loser !== null
        ? this.slot(loser, Math.max(0, this.held[loser].indexOf(t.division)))
        : null;
    if (this.middle) {
      const { view, rays } = this.middle;
      this.middle = null;
      view.root.destroy({ children: true });
      detach(
        tween(500, (u) => void (rays.u.uPower = 0.55 * (1 - u)), 'smooth', rays.mesh),
        () => rays.mesh.destroy(),
      );
    }
    this.held = this.held.map((list) => list.filter((d) => d !== t.division)) as [
      string[],
      string[],
    ];
    this.held[winner].unshift(t.division);
    t.side = winner;
    if (loser !== null) this.draw(loser);
    this.say(`👑 NOUVEAU CHAMPION : ${name(winner)} !`, true);
    if (!from || !this.shown) {
      this.draw(winner, { pop: t.division });
      return;
    }
    // the winner's belts make room, the title's waits for its flight
    this.draw(winner, { skip: t.division });
    const to = this.slot(winner, 0);
    detach(
      this.fly(t.division, from, to).then(() => {
        if (this.root.destroyed) return;
        this.draw(winner, { pop: t.division });
        this.impact(to.x, to.y, t.division, 1);
      }),
    );
  }

  /** The cards go back: everything fades. */
  leave(): Promise<void> {
    const banner = this.banner?.root;
    return tween(300, (u) => {
      this.root.alpha = 1 - u;
      if (banner && !banner.destroyed) banner.alpha = 1 - u;
    });
  }

  destroy(): void {
    this.banner?.root.destroy({ children: true });
    this.root.destroy({ children: true });
  }
}
