// The programmed effects waiting on a card (programmed): one slot per programmed effect, at the bottom
// of the card, a gear for a passive, a lightning bolt for the ultimate; dark while they wait, lit once
// the programming is active (programmingActivated). Ported from the legacy (combat.html: progFx, pgmSlots,
// .pgm i), the gear that flies into its slot left out: a scan line sweeps the card, then the slot pops in.
//   a slot lands: a scan line in the effect's colour sweeps the card from top to bottom over a fading
//                 grid, then the slot pops in;
//   tick:         the slots light up one after the other, with a flash, and stay lit;
//   one goes:     its slot fades (0.4 s).
// Two kinds: the passives (a row of gears) and the ultimates (a row of bolts, just above). Each
// programming module has its own icon and colour instead (MODULE_ICONS).

import { Container, Graphics, Sprite } from 'pixi.js';
import { H } from '@forestcard/layout';
import { glowTexture } from '../engine/textures.ts';
import { detach, easing, tween } from '../engine/time.ts';
import { defineMarkFx, type MarkContext, type MarkView } from './define.ts';

const GEAR =
  'M19.4 13a7.5 7.5 0 0 0 0-2l2.1-1.6-2-3.5-2.5 1a7.6 7.6 0 0 0-1.7-1L15 3h-4l-.4 2.9a7.6 7.6 0 0 0-1.7 1l-2.5-1-2 3.5L6.6 11a7.5 7.5 0 0 0 0 2l-2.1 1.6 2 3.5 2.5-1a7.6 7.6 0 0 0 1.7 1L11 21h4l.4-2.9a7.6 7.6 0 0 0 1.7-1l2.5 1 2-3.5L19.4 13zM13 15.5a3.5 3.5 0 1 1 0-7 3.5 3.5 0 0 1 0 7z';
const BOLT = 'M13.5 2 4 14h6.5L9.5 22 20 9.5h-6.6z';

type Look = { icon: string; colour: number; lit: number; litIcon: number; y: number };

// The programming's modules (engine: mechanics/programming.ts, December 2026): each has its own icon
// (a path in a 24 x 24 box) and colour in its slot, so the stream reads at a glance what is programmed.
type ModuleLook = { icon: string; lit: number; litIcon: number };
export const MODULE_ICONS: Readonly<Record<string, ModuleLook>> = {
  breath: {
    icon: 'M12 2c1 4 6 6.5 6 12a6 6 0 0 1-12 0c0-3.2 2-5 2.6-7.6C9.8 8 10.6 9.6 10.8 11.6 12.4 9.4 12.6 6 12 2z',
    lit: 0xfb923c,
    litIcon: 0xffedd5,
  },
  missiles: {
    icon: 'M12 1.2c2.6 1.9 4 5.3 4 9v5.3H8v-5.3c0-3.7 1.4-7.1 4-9zM8 11.5l-3 3.2v3.8l3-1.8zM16 11.5l3 3.2v3.8l-3-1.8zM9.6 16.8h4.8l-.9 2.4H10.5zM10.3 19.8h3.4L12 23.2z',
    lit: 0xf97316,
    litIcon: 0xfed7aa,
  },
  reflect: {
    icon: 'M3 6.5h12.5l-3-3L14 2l5.5 5.5L14 13l-1.5-1.5 3-3H3zM21 17.5H8.5l3 3L10 22l-5.5-5.5L10 11l1.5 1.5-3 3H21z',
    lit: 0xc4b5fd,
    litIcon: 0xede9fe,
  },
  multiStrike: {
    icon: 'M2.5 2.5L5.5 2.5 16.5 13.5 13.5 16.5 2.5 5.5zM11.5 17.5L17.5 11.5 19 13 13 19zM16.2 18.3L18.3 16.2 22 19.9 19.9 22zM 21.5 2.5 L 18.5 2.5 7.5 13.5 10.5 16.5 21.5 5.5 z M 12.5 17.5 L 6.5 11.5 5 13 11 19 z M 7.8 18.3 L 5.7 16.2 2 19.9 4.1 22 z',
    lit: 0xf87171,
    litIcon: 0xfee2e2,
  },
  stun: {
    icon: 'M12 13.2 12.3 13.11 12.63 13.08 12.97 13.1 13.32 13.18 13.67 13.33 14 13.55 14.3 13.83 14.56 14.17 14.77 14.56 14.92 15 14.99 15.47 14.99 15.97 14.9 16.48 14.72 16.98 14.46 17.46 14.11 17.9 13.68 18.3 13.18 18.62 12.61 18.87 12 19.03 11.35 19.09 10.68 19.05 10.02 18.89 9.37 18.62 8.75 18.25 8.19 17.76 7.71 17.19 7.31 16.52 7.02 15.79 6.85 15 6.8 14.18 6.89 13.34 7.11 12.51 7.47 11.71 7.96 10.96 8.58 10.29 9.31 9.71 10.13 9.25 11.04 8.92 12 8.73 13 8.7 14.01 8.83 15 9.12 15.95 9.57 16.83 10.17 17.61 10.92 18.28 11.8 18.81 12.79 19.18 13.86 19.38 15 19.4 16.17 19.23 17.35 18.88 18.5 18.33 19.6 17.62 20.62 16.73 21.52 15.71 22.28 14.56 22.87 13.31 23.29 12 23.5 12 20.1 12.79 19.96 13.53 19.7 14.2 19.33 14.81 18.86 15.32 18.32 15.73 17.71 16.03 17.06 16.23 16.37 16.31 15.68 16.28 15 16.15 14.34 15.92 13.73 15.6 13.17 15.2 12.67 14.74 12.26 14.23 11.93 13.69 11.69 13.12 11.55 12.56 11.5 12 11.53 11.47 11.66 10.98 11.86 10.54 12.13 10.15 12.46 9.84 12.84 9.59 13.25 9.42 13.69 9.32 14.13 9.3 14.57 9.35 15 9.46 15.4 9.64 15.77 9.86 16.09 10.12 16.37 10.41 16.59 10.73 16.75 11.06 16.85 11.38 16.9 11.7 16.89 12 16.83 12.27 16.73 12.52 16.59 12.72 16.42 12.89 16.22 13.01 16.01 13.09 15.79 13.12 15.57 13.12 15.36 13.08 15.17 13.02 15 12.92 14.85 12.81 14.74 12.69 14.65 12.56 14.59 12.43 14.57 12.31 14.57 12.2 14.6 12.11 14.65 12.04 14.72 12 14.8zM3.6 1.2 4.42 3.47 6.83 3.55 4.93 5.03 5.6 7.35 3.6 6 1.6 7.35 2.27 5.03 0.37 3.55 2.78 3.47zM12 0.1 12.71 2.03 14.76 2.1 13.14 3.37 13.7 5.35 12 4.2 10.3 5.35 10.86 3.37 9.24 2.1 11.29 2.03zM20.4 1.2 21.22 3.47 23.63 3.55 21.73 5.03 22.4 7.35 20.4 6 18.4 7.35 19.07 5.03 17.17 3.55 19.58 3.47z',
    lit: 0xfacc15,
    litIcon: 0xfef9c3,
  },
  repair: {
    icon: 'M21.5 6.5a5.5 5.5 0 0 1-7.3 5.2l-8 8a2.1 2.1 0 0 1-3-3l8-8A5.5 5.5 0 0 1 17.5 1.5l-3.3 3.3.9 3.2 3.2.9z',
    lit: 0x4ade80,
    litIcon: 0xdcfce7,
  },
  skin: {
    icon: 'M1.5 21.5l3.3-10 3.3 10 3.9-16 3.9 16 3.3-10 3.3 10z',
    lit: 0xef4444,
    litIcon: 0xfee2e2,
  },
  atqBoost: {
    icon: 'M10.2 1.5h2.2l1 2.6V14h-4.2V4.1zM6.4 14h10v2.1h-10zM10.4 16.1h2v4.3h-2zM9.7 20.4h3.4v2.2H9.7zM19 2.5l3.8 4.3-1.3 1.2-2.5-2.8-2.5 2.8-1.3-1.2zM19 7.5l3.8 4.3-1.3 1.2-2.5-2.8-2.5 2.8-1.3-1.2z',
    lit: 0xfb7185,
    litIcon: 0xffe4e6,
  },
  hpBoost: {
    icon: 'M10 21.8l-1.3-1.2C4.2 16.5 1.5 14 1.5 10.7 1.5 8 3.6 6 6.2 6c1.5 0 2.9.7 3.8 1.8C10.9 6.7 12.3 6 13.8 6 16.4 6 18.5 8 18.5 10.7c0 3.3-2.7 5.8-7.2 9.9zM19.2 .8h2.1v3h3v2.1h-3v3h-2.1v-3h-3V3.8h3z',
    lit: 0x22c55e,
    litIcon: 0xdcfce7,
  },
  selfDestruct: {
    icon: 'M10.5 22.5a7.5 7.5 0 1 1 0-15 7.5 7.5 0 0 1 0 15zM14.6 7.9l2.3-2.3 1.6 1.6-2.3 2.3zM19 1.5h2v2.5h-2zM21 5h2.5v2H21zM16.5 2.3l1.4-.8 1.2 2-1.4.8z',
    lit: 0xdc2626,
    litIcon: 0xfecaca,
  },
  shield: {
    icon: 'M12 1.5l8.5 3.2V11c0 5.3-3.6 9.9-8.5 11.5C7.1 20.9 3.5 16.3 3.5 11V4.7z',
    lit: 0x38bdf8,
    litIcon: 0xe0f2fe,
  },
  laser: {
    icon: 'M1.5 8.5h6.5v7H1.5zM8 10.5h1.5v3H8zM9.5 11.2h8v1.6h-8zM23.8 12 21.08 12.61 22.57 14.97 20.21 13.48 19.6 16.2 18.99 13.48 16.63 14.97 18.12 12.61 15.4 12 18.12 11.39 16.63 9.03 18.99 10.52 19.6 7.8 20.21 10.52 22.57 9.03 21.08 11.39z',
    lit: 0xf43f5e,
    litIcon: 0xffe4e6,
  },
  aim: {
    icon: 'M10.8 1.5h2.4v7.3h-2.4zM10.8 15.2h2.4v7.3h-2.4zM1.5 10.8h7.3v2.4H1.5zM15.2 10.8h7.3v2.4h-7.3zM10.3 10.3h3.4v3.4h-3.4z',
    lit: 0xfbbf24,
    litIcon: 0xfef3c7,
  },
  jammer: {
    icon: 'M10.8 10h2.4v12h-2.4zM5.6 3.6a9 9 0 0 0 0 12.8l1.7-1.7a6.6 6.6 0 0 1 0-9.4zM18.4 3.6l-1.7 1.7a6.6 6.6 0 0 1 0 9.4l1.7 1.7a9 9 0 0 0 0-12.8zM2.3 20.3L20.3 2.3l1.4 1.4-18 18z',
    lit: 0xa78bfa,
    litIcon: 0xede9fe,
  },
};

// The modules each card is programming, in order, waiting for their slot (combat-fx: queued at the
// « se programme » line, taken by the slot that lands next).
const queued = new WeakMap<object, { p: string[]; u: string[] }>();
export function queueProgramModule(card: object, ultimate: boolean, key: string): void {
  if (!MODULE_ICONS[key]) return;
  const q = queued.get(card) ?? { p: [], u: [] };
  (ultimate ? q.u : q.p).push(key);
  queued.set(card, q);
}
const PASSIVE: Look = { icon: GEAR, colour: 0x38bdf8, lit: 0x38bdf8, litIcon: 0xbae6fd, y: 0.937 };
const ULTIMATE: Look = { icon: BOLT, colour: 0xfb923c, lit: 0xfb923c, litIcon: 0xfed7aa, y: 0.862 };
const D = 0.066, // a slot's diameter, in card heights (combat.html's 3.6vh on a 22vw card)
  GAP = 0.011;
const DARK_ICON = 0x5b7486,
  DARK_RING = 0x3b5568;

type Slot = {
  root: Container;
  ring: Graphics;
  icon: Graphics;
  glow: Sprite;
  leaving: boolean;
  pop: number; // its own scale (popping in, flashing), times the row's fit
  lit: number;
  litIcon: number;
};

function makeSlot(base: Look, r: number, module?: ModuleLook): Slot {
  const look = module ? { ...base, ...module } : base;
  const root = new Container({ label: 'slot' });
  const glow = new Sprite({ texture: glowTexture(), anchor: 0.5, tint: look.lit, alpha: 0 });
  glow.width = glow.height = r * 4;
  glow.blendMode = 'add';
  const disc = new Graphics().circle(0, 0, r).fill({ color: 0x081018, alpha: 0.82 });
  const ring = new Graphics().circle(0, 0, r).stroke({ color: 0xffffff, width: r * 0.14 });
  ring.tint = DARK_RING;
  // the icon fills 68 % of the slot (its path is drawn in a 24 x 24 box)
  const icon = new Graphics().svg(
    `<svg viewBox="0 0 24 24"><path d="${look.icon}" fill="#ffffff"/></svg>`,
  );
  icon.pivot.set(12, 12);
  icon.scale.set((r * 2 * 0.68) / 24);
  icon.tint = DARK_ICON;
  root.addChild(glow, disc, ring, icon);
  return { root, ring, icon, glow, leaving: false, pop: 1, lit: look.lit, litIcon: look.litIcon };
}

function view(look: Look, max: number) {
  return ({ card, layer }: MarkContext): MarkView => {
    const box = card.box;
    const r = (D * H) / 2;
    const slots: Slot[] = [];
    let lit = false;
    // slots still scanning in, not in `slots` yet; the level last asked for
    let landing = 0,
      wanted = 0;
    // the row stays centred on the card; when it would overflow the card, its slots shrink to fit
    let fit = 1;
    const scale = (s: Slot) => s.root.scale.set(s.pop * fit);
    const place = () => {
      const n = slots.filter((s) => !s.leaving).length;
      fit = Math.min(1, (box.w * 0.94) / Math.max(1, n * (D + GAP) * H));
      let i = 0;
      for (const s of slots) {
        if (s.leaving) continue;
        s.root.position.set(
          box.x + box.w / 2 + (i++ - (n - 1) / 2) * (D + GAP) * H * fit,
          look.y * H,
        );
        scale(s);
      }
    };

    // a scan line sweeps the card from top to bottom, over a grid that fades
    function scan(): Promise<void> {
      const g = new Graphics();
      g.blendMode = 'add';
      layer.addChild(g);
      const x0 = box.x,
        w = box.w;
      return tween(
        750,
        (u) => {
          const y = Math.min(1, u / 0.8) * H;
          g.clear();
          // the trail above the line
          for (let k = 0; k < 8; k++) {
            const h = (H * 0.25) / 8;
            g.rect(x0, y - (k + 1) * h, w, h).fill({
              color: look.colour,
              alpha: 0.35 * (1 - k / 8) * (1 - u),
            });
          }
          const fade = 0.25 * (1 - Math.max(0, (u - 0.66) / 0.34));
          for (let gx = 0; gx <= 10; gx++)
            g.moveTo(x0 + (gx * w) / 10, 0).lineTo(x0 + (gx * w) / 10, y);
          for (let gy = 0; gy * (w / 10) < y; gy++)
            g.moveTo(x0, (gy * w) / 10).lineTo(x0 + w, (gy * w) / 10);
          g.stroke({ color: look.colour, width: w * 0.003, alpha: fade });
          g.moveTo(x0, y)
            .lineTo(x0 + w, y)
            .stroke({ color: look.colour, width: w * 0.008, alpha: 0.9 });
        },
        'linear',
        g,
      ).finally(() => g.destroy());
    }

    async function land(): Promise<void> {
      landing++;
      await scan().finally(() => landing--);
      // asked away while it was scanning in
      if (layer.destroyed || slots.filter((s) => !s.leaving).length >= wanted) return;
      const q = queued.get(card);
      const key = (look === ULTIMATE ? q?.u : q?.p)?.shift();
      const s = makeSlot(look, r, key ? MODULE_ICONS[key] : undefined);
      s.pop = 0; // pops in from nothing
      slots.push(s);
      layer.addChild(s.root);
      place();
      if (lit) light(s, false);
      const pop = easing('out-back');
      await tween(500, (u) => ((s.pop = pop(u)), scale(s)), 'linear', s.root);
    }

    function light(s: Slot, flash: boolean) {
      s.ring.tint = s.lit;
      s.icon.tint = s.litIcon;
      s.glow.alpha = 0.45;
      if (!flash) return;
      detach(
        tween(
          900,
          (u) => {
            const p = Math.sin(Math.PI * Math.min(1, u * 1.5));
            s.pop = 1 + 0.3 * p;
            scale(s);
            s.glow.alpha = 0.45 + 0.55 * (1 - u);
          },
          'linear',
          s.root,
        ),
      );
    }

    function leave(s: Slot): Promise<void> {
      s.leaving = true;
      place();
      return tween(400, (u) => void (s.root.alpha = 1 - u), 'linear', s.root).finally(() => {
        slots.splice(slots.indexOf(s), 1);
        s.root.destroy({ children: true });
      });
    }

    return {
      async set(level) {
        const jobs: Promise<void>[] = [];
        wanted = Math.min(level, max);
        const kept = slots.filter((s) => !s.leaving);
        for (let n = kept.length + landing; n < wanted; n++) jobs.push(land());
        for (const s of kept.slice(level)) jobs.push(leave(s));
        if (!level) lit = false;
        await Promise.all(jobs);
      },
      async tick() {
        lit = true;
        for (const s of slots.filter((x) => !x.leaving)) {
          light(s, true);
          await tween(90, () => {}, 'linear', layer);
        }
      },
      destroy() {
        layer.removeChildren().forEach((c) => c.destroy({ children: true }));
      },
    };
  };
}

// no cap on the count (December 2026): a long programming fills the row, its slots shrink to fit
export const programmed = defineMarkFx({ max: 16, create: view(PASSIVE, 16) });
export const programmedUltimate = defineMarkFx({ max: 16, create: view(ULTIMATE, 16) });
