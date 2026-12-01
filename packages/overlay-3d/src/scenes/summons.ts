// The summoned creatures (packages/engine mechanics/summon.ts): small cards laid on the terrain, in
// front of their owner, in the free band between the fighters and the banner. The scene reads the
// journal's lines (k: invocation, invocation_action, invocation_absorbe, invocation_bloquee,
// invocation_fin, invocation_sacrifice) and draws nothing else.
//
// Until the author gives a creature its drawing, each kind shows a pictogram: a sword (offensive), a
// shield (protector), a heart (support), a larva. The numbers sit on the card: its power and its
// turns left, or the protector's absorption left.

import { Container, Graphics, Text } from 'pixi.js';
import { COMBAT } from '../config/combat.ts';
import { detach, tween, wait } from '../engine/time.ts';
import type { CombatLine } from '../input/combat-message.ts';

type Kind = 'offensive' | 'protector' | 'support' | 'larva';

const LOOK: Record<Kind, { fill: number; edge: number; icon: string }> = {
  offensive: { fill: 0x7f1d1d, edge: 0xf87171, icon: '⚔️' },
  protector: { fill: 0x1e3a8a, edge: 0x93c5fd, icon: '🛡️' },
  support: { fill: 0x14532d, edge: 0x86efac, icon: '💚' },
  larva: { fill: 0x3f6212, edge: 0xbef264, icon: '🐛' },
};

// The band of the stage they stand in: under the fighters, over the banner.
const CARD = { w: 84, h: 120, gap: 10 };
const bandY = (): number => {
  const P = COMBAT.place;
  const top = P.y + P.fighter / 2;
  return (top + COMBAT.banner.y - COMBAT.banner.size) / 2;
};

type Mini = { uid: number; kind: Kind; root: Container; label: Text; power: number; turns: number };

const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
const kindOf = (v: unknown): Kind =>
  v === 'protector' || v === 'support' || v === 'larva' ? v : 'offensive';

export class CombatSummons {
  private readonly root = new Container({ label: 'summons' });
  private readonly minis: [Mini[], Mini[]] = [[], []];
  private fighters: [string, string] = ['', ''];
  private readonly resolution: number;

  constructor(o: { parent: Container; resolution: number }) {
    this.resolution = o.resolution;
    o.parent.addChild(this.root);
  }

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
        return this.add(side, uid, kindOf(l.raw['s']), num(l.raw['n']), num(l.raw['tours']));
      case 'invocation_action':
        if (mini) await this.act(side, mini);
        return;
      case 'invocation_absorbe':
        if (mini) await this.absorb(mini, num(l.raw['reste']));
        return;
      case 'invocation_bloquee':
        if (mini) await this.shiver(mini);
        return;
      case 'invocation_fin':
      case 'invocation_sacrifice':
        if (mini) await this.remove(side, mini);
        return;
    }
  }

  private text(mini: Pick<Mini, 'kind' | 'power' | 'turns'>): string {
    return mini.kind === 'protector' ? `${mini.power}` : `${mini.power} · ${mini.turns}t`;
  }

  private async add(side: 0 | 1, uid: number, kind: Kind, power: number, turns: number) {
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
      text: this.text({ kind, power, turns }),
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
    root.addChild(face, icon, label);
    const mini: Mini = { uid, kind, root, label, power, turns };
    this.minis[side].push(mini);
    this.root.addChild(root);
    this.layout(side, mini);
    // it rises from the ground
    root.alpha = 0;
    const y = root.y;
    await tween(
      380,
      (u) => {
        root.alpha = u;
        root.y = y + 40 * (1 - u);
        root.scale.set(0.6 + 0.4 * u);
      },
      'out-back',
    );
  }

  // Side by side, centred under the owner; past three, they overlap like a hand of cards.
  private layout(side: 0 | 1, fresh: Mini | null = null): void {
    const list = this.minis[side];
    const step =
      list.length > 3
        ? (CARD.w * 3 + CARD.gap * 2 - CARD.w) / (list.length - 1)
        : CARD.w + CARD.gap;
    const x0 = COMBAT.place.fighterX[side]! - ((list.length - 1) * step) / 2;
    list.forEach((m, i) => {
      const x = x0 + i * step;
      if (m === fresh) m.root.position.set(x, bandY());
      else {
        const from = m.root.x;
        detach(tween(220, (u) => (m.root.x = from + (x - from) * u), 'out-cubic'));
      }
    });
  }

  // it leaps at the other side, then back
  private async act(side: 0 | 1, m: Mini): Promise<void> {
    if (m.kind !== 'protector' && m.turns > 0) m.turns--;
    m.label.text = this.text(m);
    const dir = side === 0 ? 1 : -1;
    const x = m.root.x,
      y = m.root.y;
    if (m.kind === 'support') {
      await tween(300, (u) => m.root.scale.set(1 + 0.25 * Math.sin(Math.PI * u)));
      return;
    }
    await tween(
      160,
      (u) => {
        m.root.x = x + dir * 90 * u;
        m.root.y = y - 30 * Math.sin(Math.PI * u);
      },
      'out-cubic',
    );
    await tween(200, (u) => (m.root.x = x + dir * 90 * (1 - u)), 'smooth');
  }

  // it takes the blow: a jolt, and its number drops
  private async absorb(m: Mini, left: number): Promise<void> {
    m.power = left;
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
