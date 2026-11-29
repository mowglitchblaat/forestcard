// The WebGL overlays for OBS, next to the legacy pages: combat-3d.html (combats, next to combat.html)
// and booster-3d.html (booster openings, next to overlay.html). The page's mode: <body data-mode>.
//
//   in OBS        it listens to Streamer.bot (ws://127.0.0.1:8080, General.Custom), like the legacy
//                 pages, and plays each combat (or opening) it receives, one after the other;
//   ?test         a panel to play combats computed here by the engine, or openings, with the cards of
//                 the snapshot (docs/legacy/cartes-*.json): to try the overlay without a live. Like
//                 combat.html?test, each side's fighter, magic and trap can be chosen (empty: at
//                 random), and the last combat replayed;
//   ?qualite=eco  the eco quality (packages/overlay-3d, config/quality.ts): lighter on the GPU;
//   ?site         in a frame of the site (« Jouer », the lore's boss): it plays what the site sends
//                 ({ fc: 'combat' | 'booster', res }), then tells it (« combat-fini », « booster-fini »),
//                 like combat.html?site and overlay.html?site. Nothing to Streamer.bot.
//
// After a combat, combat-3d.html does what combat.html did: it announces the result (Streamer.bot action
// « Combat - Résultat », ?action= for another name), marks the combat as shown (combat_affiche) and, in a
// tournament, starts the next match (« Tournoi - Suivant », ?suite=). ?annonce=non: it does none of
// that (combat.html still running next to it).

import { Application, Container } from 'pixi.js';
import { CATEGORY_STYLES } from '@forestcard/describe';
import type { Card as EngineCard } from '@forestcard/engine';
import { simuler, simulerRelais } from '@forestcard/journal';
import { FONTS, TIERS, type CategoryStyles } from '@forestcard/layout';
import {
  TextureStore,
  capFrameRate,
  combatTextures,
  createStage,
  decodeImagesAsElements,
  lookupBoosterImage,
  playBooster,
  playCombat,
  qualityFromUrl,
  qualityLevel,
  readBoosterMessage,
  readCombatMessage,
  setErrorReporter,
  setQuality,
  texturesOf,
  toBoosterEvent,
  type BoosterMessage,
  type CombatMessage,
  type TextureKeys,
} from '@forestcard/overlay-3d';
import snapshot from '../../../docs/legacy/cartes-2026-10-19.json';

const params = new URLSearchParams(location.search);
const TEST = params.has('test');
const SITE = params.has('site');
const MODE = document.body.dataset['mode'] === 'booster' ? 'booster' : 'combat';
// before anything is built: the shaders are compiled with it
setQuality(qualityFromUrl(location.search));

// ---- after a combat: what combat.html did (announce, combat_affiche, tournament) -------------------
const ANNOUNCE = MODE === 'combat' && !TEST && !SITE && params.get('annonce') !== 'non';
const ACTION_END = params.get('action') ?? 'Combat - Résultat';
const ACTION_NEXT = params.get('suite') ?? 'Tournoi - Suivant';
type Extras = { annonce: string | null; seed: unknown; tournoi: Record<string, unknown> | null };
// the combat as sent, unwrapped like combat.html (as text, in a list, in { data })
function extrasOf(raw: unknown): Extras | null {
  let d: unknown = raw;
  for (let i = 0; i < 4; i++) {
    if (typeof d === 'string')
      try {
        d = JSON.parse(d) as unknown;
      } catch {
        return null;
      }
    if (Array.isArray(d)) d = d[0];
    if (typeof d !== 'object' || d === null) return null;
    const o = d as Record<string, unknown>;
    if (Array.isArray(o['journal'])) {
      const fin = (o['journal'] as unknown[]).at(-1) as Record<string, unknown> | undefined;
      const annonce =
        typeof o['annonce'] === 'string' && o['annonce']
          ? o['annonce']
          : fin && fin['t'] === 'fin' && typeof fin['txt'] === 'string'
            ? fin['txt']
            : null;
      const t = o['tournoi'];
      return {
        annonce,
        seed: o['seed'],
        tournoi: typeof t === 'object' && t !== null ? (t as Record<string, unknown>) : null,
      };
    }
    if (o['data'] === undefined) return null;
    d = o['data'];
  }
  return null;
}
// an action's name compared without spaces, dashes, accents or case (combat.html, nomAction)
const actionName = (n: unknown) =>
  String(n ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[\s\-\u2010-\u2015_]+/g, ' ')
    .trim();

// ---- images: the GitHub mirror when the image is there (copied each night), else Supabase ----------
const SUPABASE = 'https://bjsvqikjnvaomyoifiml.supabase.co';
// the database's public key, like overlay.html: a booster's image is read by its name
const PUBLIC_KEY = 'sb_publishable_-3cPqDCyE-zhb3z5r6dPhg_DJFKGAI6';
const STORAGE = SUPABASE + '/storage/v1/object/public/cartes/';
const MIRROR = 'https://mowglitchblaat.github.io/forestcard/img/';
let mirrored = new Set<string>();
async function loadMirror(): Promise<void> {
  try {
    const r = await Promise.race([
      fetch(MIRROR + 'liste.json', { cache: 'no-cache' }),
      new Promise<null>((ok) => setTimeout(() => ok(null), 2500)),
    ]);
    if (r && r.ok) {
      const list: unknown = await r.json();
      if (Array.isArray(list))
        mirrored = new Set(list.filter((x): x is string => typeof x === 'string'));
    }
  } catch {
    // no mirror list: Supabase serves every image
  }
}
const imageUrl = (path: string) =>
  /^https?:/.test(path) ? path : mirrored.has(path) ? MIRROR + encodeURI(path) : STORAGE + path;
// a texture's key is its address: the frames and plaques are the site's own (cadres/…)
const keys: TextureKeys = { imageKey: imageUrl, drawingKey: imageUrl };
const store = new TextureStore((key) => key);

// the composer's frames and plaques, for every type and tier: kept for the page's life
function frameUrls(): Record<string, string> {
  const out: Record<string, string> = {};
  for (const type of ['combattant', 'magie', 'piege'])
    for (const tier of TIERS)
      // no GGEZ magic or trap (config/rarities.ts, allowsType): no frame for them
      if (type === 'combattant' || tier !== 'ggez')
        out[`cadres/${type}-${tier}.png`] = `cadres/${type}-${tier}.png`;
  for (const tier of TIERS)
    if (tier !== 'commun') out[`cadres/ecriteau-${tier}.png`] = `cadres/ecriteau-${tier}.png`;
  return out;
}

async function loadFonts(): Promise<void> {
  const wanted = FONTS.filter((f) => f !== 'Arial Black').map((f) =>
    document.fonts.load(`80px "${f}"`),
  );
  await Promise.race([Promise.allSettled(wanted), new Promise((ok) => setTimeout(ok, 4000))]);
}

// ?test: the live cards, read with the site's session in this browser (like combat.html?test: the
// cards are only readable once signed in); null when nobody is signed in here.
const SESSION_KEY = 'sb-bjsvqikjnvaomyoifiml-auth-token';
async function liveCards(): Promise<typeof snapshot | null> {
  try {
    let s = JSON.parse(localStorage.getItem(SESSION_KEY) ?? 'null') as {
      access_token?: string;
      refresh_token?: string;
      expires_at?: number;
    } | null;
    if (!s?.access_token) return null;
    // an expired session is refreshed, and kept for the site as supabase-js would
    if (s.expires_at && s.expires_at * 1000 < Date.now() + 30_000 && s.refresh_token) {
      const r = await fetch(SUPABASE + '/auth/v1/token?grant_type=refresh_token', {
        method: 'POST',
        headers: { apikey: PUBLIC_KEY, 'Content-Type': 'application/json' },
        body: JSON.stringify({ refresh_token: s.refresh_token }),
      });
      if (!r.ok) return null;
      s = (await r.json()) as typeof s;
      localStorage.setItem(SESSION_KEY, JSON.stringify(s));
    }
    const r = await fetch(
      SUPABASE +
        '/rest/v1/cartes?select=id,nom,type,atq,pv,actif,passif,ultime,effet,raretes(nom,couleur),variantes_carte(nom,image_path)&type=in.(combattant,magie,piege)&actif=eq.true&order=nom',
      { headers: { apikey: PUBLIC_KEY, Authorization: `Bearer ${s?.access_token ?? ''}` } },
    );
    if (!r.ok) return null;
    const list = (await r.json()) as typeof snapshot;
    return Array.isArray(list) && list.length > 0 ? list : null;
  } catch {
    return null;
  }
}

// a booster's image: the message's, else read by the booster's name (overlay.html, boosterImg)
const boosterImages = new Map<string, string | null>();
async function boosterImage(m: BoosterMessage): Promise<string | null> {
  if (m.image_path) return imageUrl(m.image_path);
  if (!boosterImages.has(m.booster)) {
    const rest = SUPABASE + '/rest/v1';
    boosterImages.set(m.booster, await lookupBoosterImage(m.booster, { rest, key: PUBLIC_KEY }));
  }
  const path = boosterImages.get(m.booster);
  return path ? imageUrl(path) : null;
}

async function main(): Promise<void> {
  if (TEST) document.body.classList.add('test');
  const status = document.getElementById('status');
  const say = (t: string) => {
    if (status) status.textContent = t;
  };
  setErrorReporter((err) => {
    console.error('[overlay-3d]', err);
    if (TEST) say('Erreur : ' + String(err instanceof Error ? err.message : err));
  });
  decodeImagesAsElements();
  const app = new Application();
  await app.init({
    resizeTo: window,
    backgroundAlpha: 0,
    antialias: true,
    autoDensity: true,
    resolution: Math.min(2, window.devicePixelRatio || 1),
  });
  document.body.appendChild(app.canvas);
  capFrameRate(app);
  const stage = createStage(app);
  const layer = new Container({ label: MODE });
  stage.root.addChild(layer);
  await Promise.all([loadFonts(), loadMirror()]);
  // a missing frame is reported and left out: the card falls back on the next one (packages/layout)
  await store.keep(frameUrls()).catch((err: unknown) => console.warn('frames', err));
  const deps = { textures: store.textures, styles: CATEGORY_STYLES as CategoryStyles };

  // Streamer.bot's socket and its actions (read at connection), for the announce
  let socket: WebSocket | null = null;
  let actions: { id: string; name: string }[] = [];
  const doAction = (name: string, id: string, args: Record<string, string>) => {
    if (!socket || socket.readyState !== WebSocket.OPEN) {
      console.warn('[annonce] WebSocket fermé :', name, 'non lancée');
      return;
    }
    const a = actions.find((x) => actionName(x.name) === actionName(name));
    socket.send(
      JSON.stringify({
        request: 'DoAction',
        id,
        action: a ? { id: a.id, name: a.name } : { name },
        args,
      }),
    );
  };
  function afterCombat(x: Extras): void {
    if (x.seed !== null && x.seed !== undefined)
      void fetch(SUPABASE + '/rest/v1/rpc/combat_affiche', {
        method: 'POST',
        headers: { apikey: PUBLIC_KEY, 'Content-Type': 'application/json' },
        body: JSON.stringify({ p_seed: String(x.seed) }),
      }).catch(() => {});
    if (!ANNOUNCE) return;
    if (x.annonce) doAction(ACTION_END, 'fin-combat', { message: x.annonce });
    const t = x.tournoi;
    if (t && t['suite'])
      setTimeout(
        () => doAction(ACTION_NEXT, 'tournoi-suite', { tournoi: String(t['id']) }),
        Math.max(0, (Number(t['pause']) || 0) * 1000),
      );
  }

  // the numbers' style of each version image (chiffres_cartes, like combat.html), read in 2.5 s at most
  async function numberStyles(ids: number[]): Promise<ReadonlyMap<string, string>> {
    const out = new Map<string, string>();
    const abort = new AbortController();
    const timer = setTimeout(() => abort.abort(), 2500);
    try {
      const r = await fetch(SUPABASE + '/rest/v1/rpc/chiffres_cartes', {
        method: 'POST',
        headers: { apikey: PUBLIC_KEY, 'Content-Type': 'application/json' },
        body: JSON.stringify({ p_ids: ids }),
        signal: abort.signal,
      });
      const rows: unknown = r.ok ? await r.json() : [];
      for (const v of Array.isArray(rows) ? rows : []) {
        if (typeof v !== 'object' || v === null) continue;
        const { image_path: a, image_combat: b, style } = v as Record<string, unknown>;
        if (typeof style !== 'string') continue;
        if (typeof a === 'string') out.set(a, style);
        if (typeof b === 'string') out.set(b, style);
      }
    } catch {
      // no styles: the plain numbers over a combat image
    } finally {
      clearTimeout(timer);
    }
    return out;
  }

  async function show(m: CombatMessage | BoosterMessage): Promise<void> {
    await loadMirror();
    if ('journal' in m) {
      const release = await store.hold(combatTextures(m, keys));
      // images known at a reveal only, held until the combat ends
      const later: (() => void)[] = [];
      const load = async (key: string) => void later.push(await store.hold([key]));
      try {
        await playCombat({ app, stage, layer, deps, keys, load, numberStyles }, m);
      } finally {
        for (const r of later) r();
        release();
        const x = extras.get(m);
        // on the site too: the combat is marked as shown, so the history shows it at once
        if (x && (ANNOUNCE || (SITE && !TEST))) afterCombat(x);
      }
      return;
    }
    // an image that does not load: the generic pack
    let image = await boosterImage(m);
    const release = await store.hold(texturesOf(m, keys));
    let releaseImage = () => {};
    if (image)
      releaseImage = await store.hold([image]).catch(() => {
        image = null;
        return () => {};
      });
    try {
      // the faces keep moving during a flip in full quality only (one more render per card)
      const live = () => qualityLevel() === 'full';
      await playBooster(
        { app, stage, layer, deps, live },
        toBoosterEvent(m, { ...keys, boosterImage: image }),
      );
    } finally {
      releaseImage();
      release();
    }
  }

  // what a combat message carried besides its journal
  const extras = new WeakMap<CombatMessage, Extras>();

  // one after the other
  const queue: (CombatMessage | BoosterMessage)[] = [];
  let playing = false;
  async function play(m: CombatMessage | BoosterMessage): Promise<void> {
    queue.push(m);
    if (playing) return;
    playing = true;
    try {
      while (queue.length) await show(queue.shift()!);
    } finally {
      playing = false;
    }
  }

  // In a frame of the site: what it sends, then « …-fini » once played.
  if (SITE)
    addEventListener('message', (e: MessageEvent<unknown>) => {
      if (e.origin !== location.origin) return;
      const d = e.data as { fc?: unknown; res?: unknown } | null;
      const kind = d?.fc === 'combat' || d?.fc === 'booster' ? d.fc : null;
      if (!kind) return;
      const m = kind === 'combat' ? readCombatMessage(d?.res) : readBoosterMessage(d?.res);
      const done = () => {
        try {
          parent.postMessage({ fc: `${kind}-fini` }, location.origin);
        } catch {
          // no parent: nothing to tell
        }
      };
      if (!m) return done();
      if (kind === 'combat') {
        const x = extrasOf(d?.res);
        if (x) extras.set(m as Parameters<typeof extras.set>[0], x);
      }
      void play(m).then(async () => {
        while (playing) await new Promise((ok) => setTimeout(ok, 200));
        done();
      });
    });

  // ready to listen: the site sends its booster or combat only then (on a first, uncached load, the
  // setup took longer than the frame's « load », and the first message was lost)
  if (SITE)
    try {
      parent.postMessage({ fc: 'pret' }, location.origin);
    } catch {
      // no parent
    }

  // Streamer.bot, like the legacy pages: General.Custom events carry the combat or the opening
  if (!params.has('local') && !SITE) {
    const connect = () => {
      const ws = new WebSocket('ws://127.0.0.1:8080/');
      socket = ws;
      ws.onopen = () => {
        ws.send(
          JSON.stringify({
            request: 'Subscribe',
            id: `sub-${MODE}-3d`,
            events: { General: ['Custom'] },
          }),
        );
        if (ANNOUNCE) ws.send(JSON.stringify({ request: 'GetActions', id: 'actions-combat-3d' }));
      };
      ws.onmessage = (e) => {
        if (ANNOUNCE) {
          try {
            const r = JSON.parse(String(e.data)) as { id?: unknown; actions?: unknown };
            if (r.id === 'actions-combat-3d' && Array.isArray(r.actions)) {
              actions = r.actions as typeof actions;
              return;
            }
          } catch {
            // not JSON: read below
          }
        }
        if (MODE === 'booster') {
          const b = readBoosterMessage(e.data);
          if (b) void play(b);
          return;
        }
        const m = readCombatMessage(e.data);
        if (!m) return;
        const x = extrasOf(e.data);
        if (x) extras.set(m, x);
        void play(m);
      };
      ws.onclose = () => setTimeout(connect, 3000);
      ws.onerror = () => ws.close();
    };
    connect();
  }

  if (TEST) {
    // the live cards when signed in to the site in this browser, else the snapshot (old images)
    const live = await liveCards();
    const note = live
      ? ''
      : 'Cartes de démonstration, sans leurs images : connecte-toi au site dans ce navigateur, puis recharge.';
    say(note);
    const cards = (live ?? snapshot).map(
      (c): EngineCard & { rarete: string; couleur: string | null } => {
        const v = c.variantes_carte.find((x) => x.nom === 'Standard') ?? c.variantes_carte[0];
        return {
          id: c.id,
          type: c.type,
          nom: c.nom,
          atq: c.atq ?? undefined,
          pv: c.pv ?? undefined,
          passif: c.passif as EngineCard['passif'],
          ultime: c.ultime as EngineCard['ultime'],
          effet: c.effet as EngineCard['effet'],
          image: v?.image_path ?? null,
          rar: c.raretes ?? null,
          rarete: c.raretes?.nom ?? '—',
          couleur: c.raretes?.couleur ?? null,
        };
      },
    );
    // the cards to choose from, one list per type
    const TYPES = ['combattant', 'magie', 'piege'] as const;
    for (const t of TYPES) {
      const list = document.getElementById(`l-${t}`);
      for (const c of cards
        .filter((x) => x.type === t)
        .sort((a, b) => a.nom.localeCompare(b.nom))) {
        const o = document.createElement('option');
        o.value = c.nom;
        o.label = c.rarete;
        list?.append(o);
      }
    }
    // the chosen card of a side and type (?carte=<nom>: Joueur A's fighter), or null: at random
    const chosen = (side: 'a' | 'b', type: string) => {
      const typed = (document.getElementById(`p${side}-${type}`) as HTMLInputElement | null)?.value;
      const name = typed || (side === 'a' && type === 'combattant' ? params.get('carte') : null);
      return cards.find((c) => c.type === type && c.nom === name) ?? null;
    };
    const pick = (side: 'a' | 'b', type: string, first: boolean) => {
      const c = first ? chosen(side, type) : null;
      if (c) return c;
      const list = cards.filter((x) => x.type === type);
      return list[Math.floor(Math.random() * list.length)]!;
    };
    // a deck: n fighters, n magics, n traps (a relay draws a new trio for each fighter); the chosen
    // cards first
    const player = (side: 'a' | 'b', n = 1) => ({
      pseudo: side === 'a' ? 'Joueur A' : 'Joueur B',
      deck: TYPES.flatMap((t) => Array.from({ length: n }, (_, i) => pick(side, t, i === 0))),
    });
    let last: {
      relay: boolean;
      a: ReturnType<typeof player>;
      b: ReturnType<typeof player>;
      seed: number;
      // a title fight (combat.html: « Match de ceinture »): the belt, its champion's side, the belts held
      titre?: { division: string; cote: 0 | 1 | null };
      ceintures?: [string[], string[]];
    } | null = null;
    const run = (g: NonNullable<typeof last>) => {
      last = g;
      const r = g.relay
        ? simulerRelais(g.a, g.b, { seed: g.seed })
        : simuler(g.a, g.b, { seed: g.seed });
      const m = readCombatMessage({
        journal: r.journal,
        gagnant: r.gagnant,
        titre: g.titre,
        ceintures: g.ceintures,
      });
      if (m) {
        say(queue.length || playing ? 'Combat ajouté à la file' : note);
        void play(m);
      } else say('Combat illisible');
    };
    const fight = (relay: boolean) =>
      run({
        relay,
        a: player('a', relay ? 3 : 1),
        b: player('b', relay ? 3 : 1),
        seed: Math.floor(Math.random() * 1e9),
      });
    // an opening of n random cards of the snapshot (?cartes=n, 5 by default), with their rarities
    const open = () => {
      const n = Math.max(1, Math.min(10, Number(params.get('cartes')) || 5));
      const m = readBoosterMessage({
        pseudo: 'Test',
        booster: params.get('booster') ?? 'Booster de test',
        cartes: Array.from({ length: n }, () => {
          const c = cards[Math.floor(Math.random() * cards.length)]!;
          return { carte: c.nom, rarete: c.rarete, couleur: c.couleur, image: c.image };
        }),
      });
      if (m) {
        say(queue.length || playing ? 'Ouverture ajoutée à la file' : '');
        void play(m);
      } else say('Ouverture illisible');
    };
    document.getElementById('fight')?.addEventListener('click', () => fight(false));
    document.getElementById('relay')?.addEventListener('click', () => fight(true));
    // a title fight: a relay for a belt at random, defended by the Bot or vacant
    document.getElementById('belt')?.addEventListener('click', () => {
      const division = ['rare', 'epique', 'libre'][Math.floor(Math.random() * 3)]!;
      const defended = Math.random() < 0.7;
      run({
        relay: true,
        a: player('a', 3),
        b: player('b', 3),
        seed: Math.floor(Math.random() * 1e9),
        titre: { division, cote: defended ? 1 : null },
        ceintures: [[], defended ? [division, ...(Math.random() < 0.5 ? ['rare'] : [])] : []],
      });
    });
    document
      .getElementById('again')
      ?.addEventListener('click', () => (last ? run(last) : fight(false)));
    document.getElementById('open')?.addEventListener('click', open);
    if (MODE === 'booster') open();
    else fight(false);
  }
}

void main();
