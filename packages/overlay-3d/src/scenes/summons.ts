// The summoned creatures (packages/engine mechanics/summon.ts): small cards laid on the terrain, in
// front of their owner, in the free band between the fighters and the banner. The scene reads the
// journal's lines (k: invocation, invocation_action, invocation_absorbe, invocation_bloquee,
// invocation_fin, invocation_sacrifice) and draws nothing else.
//
// A creature with a drawing (`nom`, assets/cadres/creature-<nom>.webp) shows it; else its kind shows a pictogram: a sword (offensive), a
// shield (protector), a heart (support), a larva. The numbers sit on the card: its power and its
// turns left, or the protector's absorption left.

import { Container, Graphics, Sprite, Text, type Texture } from 'pixi.js';
import { COMBAT } from '../config/combat.ts';
import { detach, tween, wait } from '../engine/time.ts';
import type { CombatLine } from '../input/combat-message.ts';
import { MiniFx } from './mini-fx.ts';

// A creature's drawing (assets/cadres), by the name the admin gives it (`nom`).
export const creatureKey = (name: string): string => `cadres/creature-${name}.webp`;

type Kind = 'offensive' | 'protector' | 'support' | 'larva' | 'taunt';

const LOOK: Record<Kind, { fill: number; edge: number; icon: string }> = {
  offensive: { fill: 0x7f1d1d, edge: 0xf87171, icon: '⚔️' },
  protector: { fill: 0x1e3a8a, edge: 0x93c5fd, icon: '🛡️' },
  support: { fill: 0x14532d, edge: 0x86efac, icon: '💚' },
  larva: { fill: 0x3f6212, edge: 0xbef264, icon: '🐛' },
  taunt: { fill: 0x78350f, edge: 0xfbbf24, icon: '🗿' },
};

// The band of the stage they stand in: under each fighter's life bar (its name, bar and HP), over
// the banner.
const CARD = { w: 84, h: 120, gap: 10 };
// The band's width under each fighter: it stops short of the screen's middle (fighters at 660 and
// 1260 on 1920).
const BAND_WIDTH = 520;
const SHRUNK = 0.88; // past 5 creatures on a side
const bandY = (): number => {
  const P = COMBAT.place,
    L = COMBAT.lifeBar;
  // the life bar's block ends under its HP (scenes/life-bar.ts)
  const lifeEnd = P.y + P.fighter / 2 + L.gap + L.nameSize * 1.3 + L.height + L.hpSize * 1.3;
  return lifeEnd + 8 + CARD.h / 2;
};

type Mini = {
  uid: number;
  kind: Kind;
  root: Container;
  label: Text;
  power: number;
  turns: number;
  atq: number; // creatures with PV (December 2026)
  hp: number; // 0 with hpMax 0: a creature without PV
  hpMax: number;
};

const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
const kindOf = (v: unknown): Kind =>
  v === 'protector' || v === 'support' || v === 'larva' || v === 'taunt' ? v : 'offensive';

export class CombatSummons {
  private readonly root = new Container({ label: 'summons' });
  private readonly minis: [Mini[], Mini[]] = [[], []];
  private fighters: [string, string] = ['', ''];
  private readonly size: [number, number] = [1, 1]; // the scale of a side's cards
  private readonly resolution: number;
  private readonly textures: Readonly<Record<string, Texture>>;

  constructor(o: {
    parent: Container;
    resolution: number;
    textures: Readonly<Record<string, Texture>>;
  }) {
    this.resolution = o.resolution;
    this.textures = o.textures;
    o.parent.addChild(this.root);
    this.fx = new MiniFx(o.parent); // over the creatures
  }
  private readonly fx: MiniFx;

  // A journal line: what it changes among the creatures.
  async line(l: CombatLine): Promise<void> {
    // a new fighter on a side (relay, overtime): its owner left, its creatures with it
    if (l.players)
      l.players.forEach((p, i) => {
        if (i > 1) return;
        if (this.fighters[i] && this.fighters[i] !== p.fighter.name) this.clear(i as 0 | 1);
        this.fighters[i] = p.fighter.name;
      });
    if (!l.k?.startsWith('invocation') || (l.c !== 0 && l.c !== 1)) return;
    const side = l.c;
    const uid = num(l.raw['id']);
    const mini = this.minis[side].find((m) => m.uid === uid) ?? null;
    switch (l.k) {
      case 'invocation':
        return this.add(
          side,
          uid,
          kindOf(l.raw['s']),
          num(l.raw['n']),
          num(l.raw['tours']),
          typeof l.raw['nom'] === 'string' ? l.raw['nom'] : '',
          num(l.raw['catq']),
          num(l.raw['cpv']),
        );
      case 'invocation_action':
        if (mini) await this.act(side, mini, num(l.raw['n']));
        return;
      case 'invocation_blessee':
        if (mini) {
          this.fx.hurt(mini.root.x, mini.root.y, CARD.h);
          await this.absorb(mini, num(l.raw['reste']));
        }
        return;
      case 'invocation_absorbe':
        if (mini) {
          this.fx.shield(mini.root.x, mini.root.y, LOOK[mini.kind].edge, CARD.h);
          await this.absorb(mini, num(l.raw['reste']));
        }
        return;
      case 'invocation_foudre': // a lightning bounce: a bolt from above
        if (mini) {
          this.fx.bolt(mini.root.x, mini.root.y, CARD.h);
          await this.shiver(mini);
        }
        return;
      case 'invocation_statut': // a status takes hold (its ticks show as lost PV)
        if (mini) {
          this.fx.status(mini.root.x, mini.root.y, String(l.raw['s']), CARD.h);
          await this.shiver(mini);
        }
        return;
      case 'invocation_bloquee': // frozen or stunned: it skips its act
        if (mini) {
          this.fx.status(
            mini.root.x,
            mini.root.y,
            l.raw['r'] === 'stun' ? 'etourdir' : 'gel',
            CARD.h,
          );
          await this.shiver(mini);
        }
        return;
      case 'invocation_fin':
      case 'invocation_sacrifice':
        if (mini) {
          const r = String(l.raw['r'] ?? '');
          const violent =
            l.k === 'invocation_sacrifice' || ['killed', 'burned', 'breath', 'cut'].includes(r);
          this.fx.end(mini.root.x, mini.root.y, LOOK[mini.kind].edge, CARD.h, violent);
          await this.remove(side, mini);
        }
        return;
    }
  }

  private text(m: Pick<Mini, 'kind' | 'power' | 'turns' | 'atq' | 'hp' | 'hpMax'>): string {
    if (m.hpMax > 0) {
      const lead = m.kind === 'support' ? `+${m.power}` : m.atq > 0 ? `${m.atq}⚔` : '';
      return lead ? `${lead} ${m.hp}♥` : `${m.hp}♥`;
    }
    return m.kind === 'protector' ? `${m.power}` : `${m.power} · ${m.turns}t`;
  }

  private async add(
    side: 0 | 1,
    uid: number,
    kind: Kind,
    power: number,
    turns: number,
    name: string,
    atq = 0,
    hp = 0,
  ) {
    const look = LOOK[kind];
    const root = new Container();
    const face = new Graphics()
      .roundRect(-CARD.w / 2, -CARD.h / 2, CARD.w, CARD.h, 10)
      .fill(look.fill)
      .stroke({ color: look.edge, width: 3 });
    const icon = new Text({
      text: look.icon,
      anchor: 0.5,
      resolution: this.resolution,
      style: { fontSize: 40 },
    });
    icon.y = -14;
    const label = new Text({
      text: this.text({ kind, power, turns, atq, hp, hpMax: hp }),
      anchor: 0.5,
      resolution: this.resolution,
      style: {
        fontFamily: ['Lilita One', 'Arial Black', 'sans-serif'],
        fontSize: 22,
        fill: 0xffffff,
        stroke: { color: 0x000000, width: 4, join: 'round' },
      },
    });
    label.y = CARD.h / 2 - 22;
    root.addChild(face);
    // its drawing, when the author gave one: it fills the card, under its edge and its numbers
    const tex = name ? this.textures[creatureKey(name)] : undefined;
    if (tex) {
      const art = new Sprite({ texture: tex, anchor: 0.5 });
      art.scale.set(Math.max((CARD.w - 6) / tex.width, (CARD.h - 6) / tex.height));
      const mask = new Graphics()
        .roundRect(-CARD.w / 2 + 3, -CARD.h / 2 + 3, CARD.w - 6, CARD.h - 6, 8)
        .fill(0xffffff);
      art.mask = mask;
      const edge = new Graphics()
        .roundRect(-CARD.w / 2, -CARD.h / 2, CARD.w, CARD.h, 10)
        .stroke({ color: look.edge, width: 3 });
      root.addChild(art, mask, edge, label);
    } else root.addChild(icon, label);
    const mini: Mini = { uid, kind, root, label, power, turns, atq, hp, hpMax: hp };
    this.minis[side].push(mini);
    this.root.addChild(root);
    this.layout(side, mini);
    this.fx.appear(root.x, root.y, look.edge, CARD.h * this.size[side]);
    // it rises from the ground
    root.alpha = 0;
    const y = root.y,
      size = this.size[side];
    await tween(
      380,
      (u) => {
        root.alpha = u;
        root.y = y + 40 * (1 - u);
        root.scale.set(size * (0.6 + 0.4 * u));
      },
      'out-back',
    );
  }

  // Side by side, centred under the owner, in the band's width (up to 5 without touching); past
  // 5, they shrink a little and overlap like a hand of cards (8 at most: 1 offensive, 1 protector,
  // 1 support, 5 larvae).
  private layout(side: 0 | 1, fresh: Mini | null = null): void {
    const list = this.minis[side];
    const size = list.length > 5 ? SHRUNK : 1;
    const w = CARD.w * size;
    const step = Math.min(w + CARD.gap, (BAND_WIDTH - w) / Math.max(1, list.length - 1));
    const x0 = COMBAT.place.fighterX[side]! - ((list.length - 1) * step) / 2;
    this.size[side] = size;
    list.forEach((m, i) => {
      const x = x0 + i * step;
      if (m === fresh) m.root.position.set(x, bandY());
      else {
        const from = m.root.x,
          s0 = m.root.scale.x;
        detach(
          tween(
            220,
            (u) => {
              m.root.x = from + (x - from) * u;
              m.root.scale.set(s0 + (size - s0) * u);
            },
            'out-cubic',
          ),
        );
      }
    });
  }

  // it leaps at the other side, a streak of light to its target, an impact there; then back. A
  // support's glow breathes and its light flows to its owner.
  private async act(side: 0 | 1, m: Mini, dealt: number): Promise<void> {
    if (m.kind !== 'protector' && m.hpMax <= 0 && m.turns > 0) m.turns--;
    m.label.text = this.text(m);
    const dir = side === 0 ? 1 : -1;
    const x = m.root.x,
      y = m.root.y;
    const P = COMBAT.place;
    if (m.kind === 'support') {
      const s0 = this.size[side];
      this.fx.heal(x, y, P.fighterX[side]!, P.y, CARD.w);
      await tween(300, (u) => m.root.scale.set(s0 * (1 + 0.25 * Math.sin(Math.PI * u))));
      return;
    }
    // its target: the other fighter (a taunt in front of it takes it: the hurt line follows)
    const tx = P.fighterX[side === 0 ? 1 : 0]!,
      ty = P.y + P.fighter * 0.15;
    this.fx.trail(x, y - CARD.h * 0.2, tx, ty, LOOK[m.kind].edge);
    await tween(
      160,
      (u) => {
        m.root.x = x + dir * 90 * u;
        m.root.y = y - 12 * Math.sin(Math.PI * u); // low: the HP are just above
      },
      'out-cubic',
    );
    if (dealt > 0) this.fx.impact(tx, ty, LOOK[m.kind].edge, dir as -1 | 1);
    await tween(200, (u) => (m.root.x = x + dir * 90 * (1 - u)), 'smooth');
  }

  // it takes the blow: a jolt, and its number drops
  private async absorb(m: Mini, left: number): Promise<void> {
    if (m.hpMax > 0) m.hp = left;
    else m.power = left;
    m.label.text = this.text(m);
    await this.shiver(m);
  }

  private async shiver(m: Mini): Promise<void> {
    const x = m.root.x;
    await tween(240, (u) => (m.root.x = x + 6 * Math.sin(u * Math.PI * 6) * (1 - u)));
  }

  // it fades into the ground
  private async remove(side: 0 | 1, m: Mini): Promise<void> {
    this.minis[side] = this.minis[side].filter((y) => y !== m);
    const y = m.root.y;
    await tween(320, (u) => {
      m.root.alpha = 1 - u;
      m.root.y = y + 30 * u;
    });
    m.root.destroy({ children: true });
    this.layout(side);
    await wait(60);
  }

  clear(side: 0 | 1): void {
    for (const m of this.minis[side]) m.root.destroy({ children: true });
    this.minis[side] = [];
  }
}
