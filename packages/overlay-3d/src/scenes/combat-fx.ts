// What the combat scene plays for the journal lines of the mechanics (scenes/combat.ts plays the deal,
// the turns, the blows, the numbers, the statuses of the bench; this, everything else): which status,
// which mark, which move, on which card. Kept apart so that the scene stays readable; the scene calls
// `mechanicsOf` for every line, after the numbers are synced and before its own handling.
//
// Most of it is detached (the line's pace, config/combat.ts, gives it time); the great moments (a card
// broken, brought back, an ultimate) are awaited, so that the next line waits for them.
// The journal's fields are read from the line (packages/journal/src/project.ts says what each carries).

import type { Application } from 'pixi.js';
import type { Card } from '../card/card.ts';
import type { Particles } from '../engine/particles.ts';
import { detach, wait } from '../engine/time.ts';
import type { CombatLine } from '../input/combat-message.ts';
import type { CardMarks } from '../marks/host.ts';
import { CardMoves } from '../moves/host.ts';
import type { MoveKind } from '../moves/registry.ts';
import type { CardStatuses } from '../status/host.ts';
import { isTerrain, type CombatTerrain } from './terrain.ts';
import { queueProgramModule } from '../marks/programmed.ts';
import type { LegacyEffects } from '../original/effects.ts';

// The programming's modules (engine: mechanics/programming.ts), as a programmed card announces them.
const PROGRAM_MODULES: Readonly<Record<string, { name: string; icon: string; color: string }>> = {
  breath: { name: 'Souffle de feu', icon: '🔥', color: '#fb923c' },
  missiles: { name: 'Missiles', icon: '🚀', color: '#f97316' },
  reflect: { name: 'Renvoi de dégâts', icon: '🪞', color: '#c4b5fd' },
  multiStrike: { name: 'Multi-attaque', icon: '⚔️', color: '#fca5a5' },
  stun: { name: 'Étourdissement', icon: '💫', color: '#fde047' },
  repair: { name: 'Réparation', icon: '🔧', color: '#86efac' },
  skin: { name: 'Peau à pics', icon: '🦔', color: '#f87171' },
  atqBoost: { name: "Boost d'ATQ", icon: '⬆️', color: '#fb7185' },
  hpBoost: { name: 'Boost de PV', icon: '❤️', color: '#4ade80' },
  selfDestruct: { name: 'Autodestruction', icon: '💣', color: '#ef4444' },
  shield: { name: 'Bouclier', icon: '🛡️', color: '#7dd3fc' },
  laser: { name: 'Laser', icon: '🔴', color: '#f43f5e' },
  aim: { name: 'Visée', icon: '🎯', color: '#fbbf24' },
  jammer: { name: 'Brouilleur', icon: '📡', color: '#a78bfa' },
};
// what each card has programmed and not activated yet, announced at its activation
const programmedQueue = new WeakMap<object, { txt: string; color: string }[]>();

export type FxFighter = { card: Card; statuses: CardStatuses; marks: CardMarks; moves: CardMoves };
export type FxSide = { fighter: FxFighter; magic: Card | null; trap: Card | null };

export type MechanicsContext = {
  app: Application;
  sides: () => readonly FxSide[];
  terrain: CombatTerrain;
  sparks: Particles; // the scene's particles, for the terrain's bursts
  // where a fighter stands on the stage, and its height there
  at: (side: 0 | 1) => { x: number; y: number; h: number };
  // the author's effects, kept as the legacy drew them (original/effects.ts): the fracture's bone, the
  // execution's blades and cut, the swallow, the parasitic link's tendril, the mist
  legacy: LegacyEffects;
};

const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const sideOf = (v: unknown): 0 | 1 | null => (v === 0 || v === 1 ? v : null);
const other = (c: 0 | 1): 0 | 1 => (c === 0 ? 1 : 0);

// The skins (packages/engine mechanics/skin.ts), in the order of the skin shader's levels
// (status/shaders-contact.ts): 1 lava … 7 electric.
const SKINS = ['brulure', 'saignement', 'gel', 'poison', 'malediction', 'fracture', 'foudre'];
const skinIndex = (k: unknown): number => SKINS.indexOf(String(k)) + 1 || 1;
/** The level of the skin a fighter's passive gives (0: none); several passives: the first skin. */
export function skinLevel(passif: Record<string, unknown> | null | undefined): number {
  if (!passif) return 0;
  const list = Array.isArray(passif['briques'])
    ? (passif['briques'] as Record<string, unknown>[])
    : [passif];
  const skin = list.find((p) => p && p['type'] === 'peau');
  return skin ? skinIndex(skin['pstatut']) : 0;
}

// a stat line's kind that raises, or lowers, what the card is worth
const STAT_UP = new Set(['defense', 'esq', 'fureur', 'bonus']);
const STAT_DOWN = new Set(['calcine']);

export function mechanicsOf(ctx: MechanicsContext) {
  // the moves of a magic or a trap (the fighters have theirs)
  const handMoves = new WeakMap<Card, CardMoves>();
  const movesOn = (card: Card, side: 0 | 1) => {
    let m = handMoves.get(card);
    if (!m) handMoves.set(card, (m = new CardMoves(card, ctx.app, { away: side === 0 ? -1 : 1 })));
    return m;
  };
  const fighter = (c: 0 | 1 | null) => (c === null ? null : (ctx.sides()[c]?.fighter ?? null));
  const move = (c: 0 | 1 | null, kind: MoveKind) => {
    const f = fighter(c);
    if (f) detach(f.moves.play(kind));
  };
  const awaitMove = async (c: 0 | 1 | null, kind: MoveKind) => {
    const f = fighter(c);
    if (f) await f.moves.play(kind);
  };
  const handMove = (c: 0 | 1 | null, slot: 'magic' | 'trap', kind: MoveKind) => {
    if (c === null) return;
    const card = ctx.sides()[c]?.[slot];
    if (card && card.faceUp) detach(movesOn(card, c).play(kind));
  };

  /** Plays what line `l` does to the cards, for the mechanics. Resolves when it may go on. */
  return async function play(l: CombatLine): Promise<void> {
    const c = l.c,
      k = l.k ?? '',
      f = fighter(c),
      raw = l.raw;
    // the legacy's link and mist find the fighters by their side
    const both = ctx.sides();
    ctx.legacy.setFighters(both[0]?.fighter.card ?? null, both[1]?.fighter.card ?? null);
    switch (l.t) {
      case 'ultime':
        if (k === 'contre_ultime') {
          move(sideOf(raw['cible']), 'cancelled');
          return move(c, 'block');
        }
        // the legacy's red aura (original/effects.ts)
        if (f) return ctx.legacy.ultimate(f.card);
        return;
      case 'bloque':
        return move(c, 'block');
      case 'piege':
        if (k === 'bloque') move(c, 'block');
        return;
      case 'protege':
        return awaitMove(c, 'deathAvoid');
      case 'missile':
        return move(c, 'missile');
      case 'souffle': {
        // the legacy's breath: its element's colours (original/effects.ts)
        const from = sideOf(raw['from']) ?? (c === null ? null : other(c));
        if (c !== null && from !== null)
          ctx.legacy.breath(from, c, typeof raw['el'] === 'string' ? raw['el'] : 'brulure');
        return;
      }
      case 'detonation':
        return move(c, 'detonate');
      case 'essouffle': {
        // winded (engine: mechanics/winded.ts): a pip of its breath gauge empties
        if (!f) return;
        const lvl = Number(raw['lvl']) || 0;
        if (lvl >= 3) ctx.legacy.say(f.card, 'ESSOUFFLÉ !', '#ef4444', true);
        return f.marks.set('winded', lvl);
      }
      case 'reprise':
        if (!f) return;
        return f.marks.set('winded', Number(raw['lvl']) || 0);
      case 'autodestruction': {
        // a machine's self-destruct: it blows up, the blast crosses onto the opponent
        const to = sideOf(raw['to']) ?? (c === null ? null : other(c));
        if (f) {
          f.statuses.clear();
          detach(f.marks.clear());
        }
        if (c !== null && to !== null) return ctx.legacy.selfDestruct(c, to);
        return;
      }
      case 'reanim_mort':
        f?.statuses.clear();
        if (f) detach(f.marks.clear());
        // an executed card already lies in two halves: it does not break a second time
        if (f && ctx.legacy.isCut(f.card)) return;
        return awaitMove(c, 'shatter');
      case 'reanim':
        if (f && ctx.legacy.isCut(f.card)) return ctx.legacy.reformCut(f.card);
        return awaitMove(c, 'reform');
      case 'terrain': {
        const t = raw['terrain'];
        if (isTerrain(t)) detach(ctx.terrain.set(t));
        return;
      }
      case 'vol':
        switch (k) {
          case 'piege_detruit': {
            // cut by an execution: the red blade goes through it, it falls in two halves (legacy)
            const trap = c === null ? null : ctx.sides()[c]?.trap;
            if (trap && raw['tranche']) return ctx.legacy.sliceTrap(trap);
            return handMove(c, 'trap', 'shatter');
          }
          case 'magie_annulee':
            return handMove(c, 'magic', 'cancelled');
          case 'vol_carte':
          case 'vol_ultime':
          case 'copie_ultime': {
            const from = sideOf(raw['from']) ?? (c === null ? null : other(c));
            return move(from, 'steal');
          }
        }
        return;
      case 'stat':
        if (k === 'echange')
          return move(c ?? sideOf((raw['cs'] as unknown[] | undefined)?.[0]), 'swap');
        if (STAT_UP.has(k)) return move(c, 'buff');
        if (STAT_DOWN.has(k)) return move(c, 'debuff');
        return;
      case 'soin':
        return move(c, 'heal');
      case 'degats':
        switch (k) {
          case 'laser':
            // the beam already hit it (statut laser)
            return;
          case 'fauche':
            return move(c, 'reap');
          case 'orage':
            return move(c, 'lightning');
          case 'execution':
            return move(c, 'execute');
          case 'detonation':
            return move(c, 'detonate');
          case 'souffle':
            // the breath line already hit it
            return;
          case 'choc':
            return move(c, 'iceBurst');
          case 'lames':
            if (f) detach(f.marks.tick('blades'));
            return;
          case 'renvoi': {
            // the blow came back: the mirror is on the card that sent it back
            const from = sideOf(raw['from']) ?? (c === null ? null : other(c));
            return move(from, 'mirror');
          }
          case 'epines':
          case 'replique':
            if (c !== null) move(other(c), 'thorns');
            return;
          case 'mache': {
            // the swallower chews (legacy: teeth, CRUNCH !, the belly's points); "(bite/bites)" in the text
            const by = sideOf(raw['by']);
            const eater = by === null ? null : fighter(by);
            const m = /\((\d+)\/(\d+)\)/.exec(l.txt);
            const bites = m ? Number(m[2]) : 1,
              bite = m ? Number(m[1]) : bites;
            if (eater) await ctx.legacy.chew(eater.card, bite, bites, null, null);
            return;
          }
          case 'fracture':
            // the bone tenses, trembles, breaks (legacy)
            if (f) detach(ctx.legacy.fracture(f.card));
            return;
        }
        return;
    }
    if (l.t !== 'statut' && l.t !== 'finstatut') return;
    const on = l.t === 'statut';
    if (!f) {
      // a terrain acting on a card may still name no fighter
      return;
    }
    if (!on) {
      switch (k) {
        case 'peau':
          return f.statuses.set('skin', false);
        case 'brume':
          return ctx.legacy.mistEnd(c!);
        case 'enracinement':
          return f.statuses.set('roots', false);
        case 'courant':
        case 'surcharge':
        case 'foudre':
          return f.statuses.set('volt', false);
        case 'lien': {
          const nb = num(raw['nb']) ?? 0;
          return ctx.legacy.link(c!, null, nb > 0, nb);
        }
        case 'glas':
          return ctx.legacy.say(f.card, 'Le Glas se tait', '#e9d5ff');
        case 'marque':
          // a mark taken away: the blades above what is left go
          return ctx.legacy.marksDown(f.card, l.n ?? 0);
        case 'cible':
          return detach(f.marks.set('target', 0));
        case 'garde':
          return detach(f.marks.set('guard', 0));
      }
      return;
    }
    switch (k) {
      // killed by a detonation, a card that would have come back burns to ashes (legacy cendresFx);
      // the knell takes it with no ashes (legacy: « Pas de retour… »)
      case 'anti_rea':
        f.statuses.clear();
        detach(f.marks.clear());
        return ctx.legacy.ashes(f.card);
      case 'glas_rea':
        return ctx.legacy.say(f.card, 'Pas de retour…', '#a78bfa');
      // the Knell (legacy): its bell when laid, its retreat, and the death when the shadow reaches the
      // HP (the scythe, the card in dust); the shadow on the life bar: scenes/combat.ts
      case 'glas':
        ctx.legacy.knellBell(f.card);
        return ctx.legacy.say(f.card, '🔔 Le Glas sonne', '#c4b5fd', (num(raw['v']) ?? 0) >= 10);
      case 'glas_recul':
        return ctx.legacy.say(f.card, `Le Glas recule (${l.n ?? 0} 💀)`, '#e9d5ff');
      case 'glas_mort':
        f.statuses.clear();
        detach(f.marks.clear());
        return ctx.legacy.knellDeath(f.card);
      // the charm (original/contact.ts): a ribbon of hearts from the other side, a heart locks around
      // the card; then the scene lays its status (the rose glass)
      case 'charme':
        if (c !== null && !raw['st']) await ctx.legacy.charm(other(c), c);
        return;
      case 'charme_rate':
        return ctx.legacy.say(f.card, 'Résiste au charme !', '#f9a8d4');
      case 'charme_coup': {
        const to = sideOf(raw['cible']) ?? other(c!);
        detach(f.statuses.tick('charm'));
        return detach(ctx.legacy.charmHeld(c!, to, num(raw['p']) ?? 0));
      }
      // the skins: worn (its look on the card), touched (it flares and strikes back at the attacker;
      // the status it lays follows as its own line)
      case 'peau':
        f.statuses.set('skin', true, { level: skinIndex(raw['s']) });
        return detach(f.statuses.tick('skin'));
      case 'peau_contact': {
        if (!f.statuses.has('skin')) f.statuses.set('skin', true, { level: skinIndex(raw['s']) });
        detach(f.statuses.tick('skin'));
        const to = sideOf(raw['to']) ?? other(c!);
        return ctx.legacy.skinContact(c!, to, raw['s']);
      }
      // the laser (laser, atk_laser): the shooter's beam (original/effects.ts); the damage line comes
      // at the impact
      case 'laser': {
        const to = sideOf(raw['cible']);
        if (c !== null && to !== null) await ctx.legacy.laser(c, to, num(raw['p']) ?? 100);
        return;
      }
      // the transcendence: announced, then its moment (a pillar of light, the card rises, a halo)
      case 'transc_prep':
        return ctx.legacy.say(f.card, '✦ Transcendance', '#fde68a');
      case 'transc':
        return ctx.legacy.transcend(f.card, num(raw['niv']) ?? l.n ?? 1);
      // programming (the mechanical collection): a gear forms and drops into a new slot at the bottom of
      // the card; at the activation, circuits light up and the slots come on (legacy: progFx, activFx)
      case 'prog': {
        const q = raw['quoi'];
        if (q !== 'p' && q !== 'u') {
          ctx.legacy.say(f.card, 'Rien à programmer', '#94a3b8');
          return;
        }
        const kind = q === 'u' ? 'programmedUltimate' : 'programmed';
        detach(ctx.legacy.programGear(f.card, q === 'u'));
        // the module drawn, by its name, icon and color (December 2026); else what the journal names
        const mod = PROGRAM_MODULES[String(raw['m'])];
        const lib = typeof raw['lib'] === 'string' && raw['lib'] ? raw['lib'] : null;
        const said = {
          txt: mod
            ? `${mod.icon} ${lib ?? mod.name}`
            : (lib ?? (q === 'u' ? 'Ultime programmé' : 'Passif programmé')),
          color: mod?.color ?? (q === 'u' ? '#fdba74' : '#7dd3fc'),
        };
        ctx.legacy.say(f.card, said.txt, said.color, true);
        if (mod) queueProgramModule(f.card, q === 'u', String(raw['m']));
        const queue = programmedQueue.get(f) ?? [];
        queue.push(said);
        programmedQueue.set(f, queue);
        await wait(1100);
        detach(f.marks.set(kind, f.marks.level(kind) + 1));
        return;
      }
      case 'prog_act': {
        detach(ctx.legacy.programActivate(f.card));
        ctx.legacy.say(f.card, 'ACTIVATION !', '#38bdf8', true);
        await wait(550);
        detach(f.marks.tick('programmed'));
        detach(f.marks.tick('programmedUltimate'));
        // what comes on, one after another (at most 4 names, then the count of the rest)
        const queue = programmedQueue.get(f) ?? [];
        programmedQueue.delete(f);
        const shown = queue.slice(0, 4);
        for (const s of shown) {
          await wait(420);
          ctx.legacy.say(f.card, s.txt, s.color);
        }
        if (queue.length > shown.length) {
          await wait(420);
          ctx.legacy.say(f.card, `+${queue.length - shown.length} autres`, '#94a3b8');
        }
        await wait(shown.length ? 700 : 1350);
        return;
      }
      case 'prog_ult_pret':
        return detach(f.marks.tick('programmedUltimate'));
      // the terrains acting on a card
      case 'essaim':
      case 'foret':
      case 'cathedrale':
      case 'lune':
      case 'grimoire':
      case 'theatre':
      case 'fournaise': {
        if (c !== null) {
          const p = ctx.at(c);
          ctx.terrain.act(ctx.sparks, p.x, p.y, p.h);
        }
        if (k === 'foret') move(c, 'heal');
        if (k === 'cathedrale') detach(f.marks.tick('programmed'));
        return;
      }
      case 'orage':
      case 'foudre_coup':
        return move(sideOf(raw['cible']) ?? c, 'lightning');
      // the bolt bounces from the fighter to its magic or trap (even face down): charged, or, struck
      // again, destroyed (it breaks)
      case 'foudre_rebond': {
        if (c === null) return;
        const card = ctx.sides()[c]?.[raw['s'] === 'piege' ? 'trap' : 'magic'];
        if (!card) return;
        const r = typeof raw['r'] === 'string' ? raw['r'] : '';
        await ctx.legacy.bounce(c, card, r, typeof raw['s'] === 'string' ? raw['s'] : 'magie');
        if (r === 'destroyed') detach(movesOn(card, c).play('shatter'));
        else if (r === 'charged') card.shake(8, 300);
        return;
      }
      case 'foudre':
        f.statuses.set('volt', true, { level: num(raw['n']) ?? 1 });
        return;
      // the threads and the control
      case 'fils':
        return detach(f.marks.set('threads', num(raw['n']) ?? 1));
      case 'fils_cout':
        detach(f.statuses.tick('puppet'));
        return detach(f.marks.tick('threads'));
      // the parasitic link (legacy: a tendril of flesh between the two cards)
      case 'lien':
        return ctx.legacy.link(c!, sideOf(raw['to']), true, num(raw['nb']) ?? 1);
      case 'lien_soin':
        return detach(ctx.legacy.linkHeal(c!));
      // the execution (legacy: a blade for each mark, then the red slash that cuts the card in two)
      case 'marque':
        return detach(ctx.legacy.markBlade(f.card, l.n ?? 1));
      case 'execution':
        return ctx.legacy.execute(f.card);
      case 'fracture':
        detach(ctx.legacy.fracture(f.card));
        return;
      // the shield
      case 'bouclier':
        if (!f.marks.level('shield')) detach(f.marks.set('shield', 1));
        return;
      case 'couche':
        return detach(f.marks.set('shield', Math.max(1, num(raw['n']) ?? 1)));
      case 'bouclier_encaisse': {
        const left = num(raw['v']);
        if (left !== null && left <= 0) return detach(f.marks.set('shield', 0, 'drop'));
        return detach(f.marks.tick('shield'));
      }
      // the aim
      case 'cible':
        return detach(f.marks.set('target', Math.max(1, num(raw['n']) ?? 1)));
      case 'visee':
        if (!f.marks.level('target')) detach(f.marks.set('target', 1));
        return detach(f.marks.tick('target'));
      case 'cible_rate':
        return detach(f.marks.set('target', 0, 'drop'));
      case 'headshot':
        return move(sideOf(raw['cible']) ?? (c === null ? null : other(c)), 'headshot');
      case 'critique':
        return move(sideOf(raw['cible']) ?? (c === null ? null : other(c)), 'critical');
      // the guard
      case 'garde':
        return detach(f.marks.set('guard', 1));
      // the forge
      case 'forge':
        detach(f.marks.set('forge', num(raw['n']) ?? f.marks.level('forge') + 1));
        return move(c, 'forgeStrike');
      case 'forge_vide':
        return move(c, 'forgeStrike');
      case 'forge_creation':
        return move(c, 'forgeCreate');
      case 'arme_feu':
        return detach(f.marks.tick('forge'));
      // blades and charges
      case 'lames':
        return detach(f.marks.set('blades', num(raw['n']) ?? 1));
      case 'charge':
        return detach(f.marks.set('charges', num(raw['n']) ?? 1));
      case 'jauge_pleine':
        return detach(f.marks.tick('charges'));
      case 'volt':
        f.statuses.set('volt', true, { level: num(raw['n']) ?? 1 });
        if (raw['plein'] === 1) detach(f.statuses.tick('volt'));
        return;
      case 'courant':
        f.statuses.set('volt', true, { level: Math.max(1, num(raw['s']) ?? 1) });
        return;
      case 'surcharge':
        f.statuses.set('volt', true, { level: 4 });
        return;
      case 'decharge':
        detach(f.statuses.tick('volt'));
        detach(f.marks.tick('charges'));
        return;
      // mist, roots, mutation, molt
      // the mist (legacy: fog turning around the card; level 2, the turned wind)
      case 'brume':
        return ctx.legacy.mist(c!, num(raw['n']) ?? 1);
      case 'brume_bloque':
        return ctx.legacy.mistBlocks(c!, raw['s']);
      case 'brume_renvoi': {
        const to = sideOf(raw['to']) ?? other(c!);
        return detach(ctx.legacy.mistReturns(c!, to, raw['s']));
      }
      case 'enracinement':
        f.statuses.set('roots', true);
        return detach(f.statuses.tick('roots'));
      case 'mutation': {
        const was = f.statuses.has('mutation');
        f.statuses.set('mutation', true, { level: num(raw['niv']) ?? 1 });
        if (was) detach(f.statuses.tick('mutation'));
        return;
      }
      case 'mue_debut':
        f.statuses.set('molt', true);
        return;
      case 'mue':
        detach(f.statuses.tick('molt'));
        // the molt sheds the statuses and the marks; the links go with it
        detach(f.marks.set('links', 0, 'drop'));
        setTimeout(() => f.statuses.set('molt', false), 900);
        return;
      // the swallow (legacy: fork and knife, the tongue, the belly, the teeth, the spit)
      case 'av_marque':
        f.marks.set('swallow', l.n ?? 1);
        ctx.legacy.say(f.card, l.n === 2 ? '🔪 Couteau' : '🍴 Fourchette', '#e2e8f0');
        return;
      case 'av_rate':
        detach(f.marks.set('swallow', 0, 'drop'));
        ctx.legacy.say(f.card, 'Trop gros à avaler !', '#fca5a5');
        return;
      case 'aval_prep':
        return ctx.legacy.say(f.card, '🍴 Prêt à avaler', '#f9a8d4');
      case 'avale': {
        const v = fighter(sideOf(raw['cible']));
        if (!v) return;
        detach(v.marks.set('swallow', 0));
        return ctx.legacy.swallow(f.card, v.card);
      }
      case 'av_transfert': {
        const from = fighter(sideOf(raw['from']));
        if (from)
          await ctx.legacy.passStatuses(
            f.card,
            from.card,
            Array.isArray(raw['ks']) ? (raw['ks'] as string[]) : [],
          );
        return;
      }
      case 'recrache': {
        const v = fighter(sideOf(raw['cible']));
        if (v) return ctx.legacy.spit(f.card, v.card);
        return;
      }
      case 'digere_debut':
        return ctx.legacy.say(f.card, '😴 Digestion…', '#c4b5fd');
      case 'digere':
        return ctx.legacy.say(f.card, '😴 Digère', '#c4b5fd');
      // the dodge return (engine: mechanics/dodge-return.ts): stored, given back, then it sleeps
      case 'bambou_reserve':
        ctx.legacy.bambooStore(f.card);
        return ctx.legacy.say(f.card, `🎋 Réserve : ${l.n ?? 0}`, '#86efac');
      case 'bambou': {
        const to = sideOf(raw['to']) ?? other(c!);
        ctx.legacy.say(f.card, 'RETOUR DE BAMBOU !', '#bef264');
        return ctx.legacy.bamboo(c!, to, l.n ?? 0);
      }
      case 'dodo':
        ctx.legacy.say(f.card, 'Gros coup de barre…', '#c7d2fe');
        return ctx.legacy.snore(f.card);
      case 'dodo_tour':
        ctx.legacy.say(f.card, '💤 Il dort', '#c7d2fe');
        return ctx.legacy.snore(f.card);
      // ice and fire
      case 'glaciation':
        return detach(f.statuses.tick('frost'));
      case 'eclat_glace':
        return move(c, 'iceBurst');
      case 'degel':
      case 'feu_eteint':
      case 'vaporisation':
        return move(c, 'steam');
      // life
      case 'regen':
      case 'sangsue_soin':
        return move(c, 'heal');
      case 'sangsue':
        return move(c, 'drain');
      case 'purif':
        return move(c, 'purify');
      case 'riposte':
        return move(c, 'thorns');
      case 'protection_brisee':
        return move(c, 'wardBreak');
      case 'magie_annulee':
        return handMove(c, 'magic', 'cancelled');
      case 'magie_miroir':
        return handMove(c, 'magic', 'mirror');
      case 'piege_rearme':
      case 'piege_amorce':
        return handMove(c, 'trap', 'buff');
      case 'ultime_desespoir':
        if (f) detach(ctx.legacy.ultimate(f.card));
        return;
    }
  };
}
