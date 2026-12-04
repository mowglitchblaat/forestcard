// Encyclopédie · Terrains (packages/engine/src/mechanics/terrain.ts): the ground a combat is fought
// on, drawn at its start or invoked by a card. Each terrain as a button; the selected one plays in the
// preview panel beside the list (on top on a small screen): a short combat on it, in the stream's own
// overlay (combat-3d.html, data/terrain-demo.ts), its scenery and what it does, again and again.

import { TERRAIN_INFO } from '@forestcard/describe';
import { TERRAIN_DEFAULTS } from '@forestcard/engine';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi } from '@tanstack/react-router';
import { useEffect, useRef } from 'react';
import { terrainDemo } from '@/data/terrain-demo';
import { useMediaQuery } from '@/hooks/use-media-query';
import { supabase } from '@/lib/supabase';

// The terrains' settings (reglages_jeu, terrain_*, 104-terrains-reglages.sql), as « key → value ».
async function fetchSettings(): Promise<Record<string, number>> {
  const { data, error } = await supabase.rpc('terrains_reglages');
  if (error) throw new Error(`terrains_reglages: ${error.message}`);
  const out: Record<string, number> = {};
  for (const r of (data ?? []) as { cle: string; valeur: string }[]) {
    const n = Number(r.valeur);
    if (r.valeur !== '' && Number.isFinite(n)) out[r.cle] = n;
  }
  return out;
}

const ROMAN = ['', 'I', 'II', 'III'];

// A terrain's numbers (mechanics/terrain.ts): its rule for both, its bonus, and its chance to be drawn.
function stats(
  key: string,
  s: Record<string, number>,
): { tous: string; bonus: string; tirage: string } {
  const defaults = (TERRAIN_DEFAULTS as Record<string, Record<string, number>>)[key] ?? {};
  const v = (k: string) => s[`terrain_${key}_${k}`] ?? defaults[k] ?? 0;
  const weights = Object.entries(s).filter(([k]) => k.startsWith('terrain_poids_'));
  const total = weights.reduce((n, [, w]) => n + Math.max(0, w), 0);
  const mine = Math.max(0, s[`terrain_poids_${key}`] ?? 0);
  const tirage =
    s['terrain_actif'] === 0 || !total || !mine
      ? 'jamais tiré au sort (seulement invoqué par une carte)'
      : `${Math.round((mine / total) * 100)} % de chances d'être tiré au début d'un combat`;
  const lines: Record<string, [string, string]> = {
    orage: [
      `à chaque tour, ${v('chance')} % de chances qu'un éclair frappe un combattant : ${v('degats')} dégâts et une marque de foudre`,
      `+${v('bonus')} % d'ATQ à chaque coup, et insensibles aux éclairs`,
    ],
    essaim: [
      `à son tour, ${v('chance')} % de chances d'être piqué : saignement ${ROMAN[v('niveau')] ?? v('niveau')} pendant ${v('tours')} tours`,
      `+${v('bonus')} % d'ATQ à chaque coup, et jamais piqués`,
    ],
    foret: [`à son tour, soin de ${v('pct')} % des PV max`, `soin de ${v('bonus')} % des PV max`],
    cathedrale: [
      `à son tour, ${v('chance')} % de chances de lancer une programmation`,
      `+${v('bonus')} points de chance`,
    ],
    lune: [
      `à son tour, ${v('chance')} % de chances d'être maudit pendant ${v('tours')} tours`,
      `+${v('bonus')} % d'ATQ à chaque coup, et jamais maudits`,
    ],
    sakura: [`+${v('esquive')} points d'esquive`, `+${v('bonus')} points d'esquive`],
    grimoire: [
      `à son tour, ${v('chance')} % de chances de lancer un effet au hasard`,
      `${v('bonus')} % de chances`,
    ],
    theatre: [
      `à son tour, ${v('chance')} % de chances qu'un fil tombe des cintres`,
      `+${v('bonus')} points de chance de contrôle, et jamais de fil`,
    ],
    fournaise: [
      `à son tour, ${v('chance')} % de chances qu'une braise tombe : brûlure ${ROMAN[v('niveau')] ?? v('niveau')} pendant ${v('tours')} tours`,
      `jamais brûlés, et à leur tour, ${v('bonus')} % de chances que la forge améliore une de leurs cartes`,
    ],
  };
  const [tous, bonus] = lines[key] ?? ['', ''];
  return { tous, bonus, tirage };
}

// The stream's overlay in a frame: once it listens (« pret »), a demonstration combat on the terrain;
// once played (« combat-fini »), another. A new frame per terrain (its key).
function TerrainScene({ terrain, camp }: { terrain: string; camp: string }) {
  const frame = useRef<HTMLIFrameElement>(null);
  useEffect(() => {
    let seed = 1;
    const send = () =>
      frame.current?.contentWindow?.postMessage(
        { fc: 'combat', res: terrainDemo(terrain, camp, seed++) },
        location.origin,
      );
    const listen = (e: MessageEvent<unknown>) => {
      const data = e.data as { fc?: unknown } | null;
      if (e.origin !== location.origin || e.source !== frame.current?.contentWindow) return;
      if (data?.fc === 'pret') send();
      else if (data?.fc === 'combat-fini') setTimeout(send, 800);
    };
    addEventListener('message', listen);
    return () => removeEventListener('message', listen);
  }, [terrain, camp]);
  return (
    <div className="overflow-hidden rounded-md bg-muted/40">
      <iframe
        ref={frame}
        src={`combat-3d.html?site&v=${__FX_PREVIEW_VERSION__}`}
        title={`Terrain : ${terrain}`}
        className="pointer-events-none aspect-video w-full border-0"
      />
    </div>
  );
}

// The terrains shown: not those of a collection still secret.
const SHOWN = TERRAIN_INFO.filter((t) => !('secret' in t && t.secret));

const route = getRouteApi('/encyclopedie/terrains');

export function TerrainsPage() {
  const { terrain } = route.useSearch();
  const navigate = route.useNavigate();
  const wide = useMediaQuery('(min-width: 1024px)');
  const panel = useRef<HTMLElement>(null);
  const selected = SHOWN.find((t) => t.key === terrain) ?? TERRAIN_INFO[0];
  const settings = useQuery({ queryKey: ['terrains', 'reglages'], queryFn: fetchSettings });
  const numbers = settings.data ? stats(selected.key, settings.data) : null;

  const pick = (key: string) => {
    void navigate({ search: { terrain: key }, replace: true, resetScroll: false });
    if (!wide) panel.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div className="grid items-start gap-8 lg:layout-main-aside-26">
      <div className="flex min-w-0 flex-col gap-6">
        <p className="text-muted-foreground">
          Un combat peut se jouer sur un terrain : il est tiré au sort au début du combat, ou
          invoqué par une carte (une magie, un ultime, un piège, ou un passif quand la carte entre
          en jeu). Le terrain vaut pour les deux combattants jusqu'à la fin du combat, ou jusqu'à ce
          qu'une autre carte en invoque un autre. Chaque terrain a sa règle, et avantage les cartes
          de sa collection.
        </p>
        <div className="flex flex-col gap-3">
          {SHOWN.map((t) => (
            <button
              key={t.key}
              type="button"
              aria-pressed={t === selected}
              onClick={() => pick(t.key)}
              className={`flex flex-col gap-1 rounded-xl border p-3 text-left transition hover:-translate-y-0.5 ${
                t === selected ? 'ring-2 ring-ring ring-offset-2 ring-offset-background' : ''
              }`}
            >
              <span className="font-semibold">
                {t.emoji} {t.titre} · {t.camp}
              </span>
              <span className="text-sm text-muted-foreground">
                Pour tous : {t.regle}. Avantage : {t.bonus}.
              </span>
            </button>
          ))}
        </div>
      </div>
      <aside
        ref={panel}
        aria-live="polite"
        className="order-first flex scroll-mt-4 flex-col gap-3 rounded-xl border bg-card p-4 text-card-foreground lg:sticky lg:top-4 lg:order-none"
      >
        <h2 className="text-lg font-semibold">
          {selected.emoji} {selected.titre}
        </h2>
        {/* A new frame per terrain: the combat starts once its page is ready. */}
        <TerrainScene key={selected.key} terrain={selected.key} camp={selected.camp} />
        <p className="text-sm">
          <b>Pour tous :</b> {selected.regle}.
        </p>
        <p className="text-sm">
          <b>Avantage ({selected.camp}) :</b> {selected.bonus}.
        </p>
        {numbers && (
          <ul className="flex list-disc flex-col gap-1 pl-5 text-sm text-muted-foreground">
            <li>Pour tous : {numbers.tous}.</li>
            <li>
              {selected.camp.charAt(0).toUpperCase() + selected.camp.slice(1)} : {numbers.bonus}.
            </li>
            <li>Tirage : {numbers.tirage}.</li>
          </ul>
        )}
      </aside>
    </div>
  );
}
