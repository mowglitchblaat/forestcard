// Encyclopédie · Natures: the cycle of rivalries, drawn as a wheel. Each nature sits on the circle,
// an arrow runs from the hunter to its prey (+10 % of damage against it), sparks flow along the
// arrows. Pointing at a nature (or tapping it) lights up what it hunts and what hunts it, and lists
// the cards that are its bourreaux (more damage against it) or resist it (less damage from it).

import { useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { natureIcon, type Nature } from '@/data/natures';
import { TONES } from '@/lib/tones';

type Holder = { id: number; nom: string; passif?: unknown; ultime?: unknown; effet?: unknown };

const SIZE = 600;
const C = SIZE / 2;
const R = 220; // the wheel's radius
const ICON = 64;
const GAP = ICON / 2 + 10; // the arrows stop short of the icons

// The natures in the order of the cycle (each one followed by its prey), then those outside it.
function wheelOrder(list: Nature[]): Nature[] {
  const out: Nature[] = [];
  const seen = new Set<string>();
  for (const start of list) {
    let n: Nature | undefined = start;
    while (n && !seen.has(n.cle)) {
      seen.add(n.cle);
      out.push(n);
      const prey: string | null = n.proie;
      n = list.find((x) => x.cle === prey);
    }
  }
  return out;
}

const at = (i: number, count: number, r = R) => {
  const a = -Math.PI / 2 + (i * 2 * Math.PI) / count;
  return { x: C + r * Math.cos(a), y: C + r * Math.sin(a), a };
};

// The arrow from a hunter to its prey: along the circle when they are neighbours, else a chord.
function arrowPath(from: number, to: number, count: number): string {
  if (to === (from + 1) % count) {
    const g = GAP / R;
    const a1 = at(from, count).a + g,
      a2 = at(from, count).a + (2 * Math.PI) / count - g;
    const p = (a: number) => `${C + R * Math.cos(a)} ${C + R * Math.sin(a)}`;
    return `M ${p(a1)} A ${R} ${R} 0 0 1 ${p(a2)}`;
  }
  const s = at(from, count),
    e = at(to, count);
  const d = Math.hypot(e.x - s.x, e.y - s.y) || 1;
  const ux = (e.x - s.x) / d,
    uy = (e.y - s.y) / d;
  return `M ${s.x + ux * GAP} ${s.y + uy * GAP} L ${e.x - ux * GAP} ${e.y - uy * GAP}`;
}

// The cards whose passive, ultimate or effect is a bourreau or a resistance against this nature.
function cardsWith(cards: Holder[], type: string, cle: string): Holder[] {
  const has = (v: unknown): boolean => {
    if (Array.isArray(v)) return v.some(has);
    if (!v || typeof v !== 'object') return false;
    const o = v as Record<string, unknown>;
    if (o['type'] === type && o['nature'] === cle) return true;
    return Object.values(o).some((x) => typeof x === 'object' && has(x));
  };
  return cards.filter((k) => has(k.passif) || has(k.ultime) || has(k.effet));
}

export function NatureCycle(props: { natures: Nature[]; cards: Holder[]; images: Set<string> }) {
  const wheel = wheelOrder(props.natures);
  const [picked, setPicked] = useState<string | null>(null);
  const count = wheel.length;
  if (count < 2) return null;
  const index = (cle: string | null) => wheel.findIndex((n) => n.cle === cle);
  const sel = wheel.find((n) => n.cle === picked) ?? null;
  const prey = sel ? (wheel.find((n) => n.cle === sel.proie) ?? null) : null;
  const hunter = sel ? (wheel.find((n) => n.proie === sel.cle) ?? null) : null;
  const bourreaux = sel ? cardsWith(props.cards, 'bourreau', sel.cle) : [];
  const resists = sel ? cardsWith(props.cards, 'resistance_nature', sel.cle) : [];

  const arrows = wheel.flatMap((n, i) => {
    const j = index(n.proie);
    if (j < 0 || j === i) return [];
    const role = !sel
      ? 'idle'
      : n.cle === sel.cle
        ? 'hunts'
        : n.proie === sel.cle
          ? 'hunted'
          : 'dim';
    return [{ key: n.cle, i, d: arrowPath(i, j, count), role }];
  });
  const stroke = (role: string) =>
    role === 'hunts'
      ? TONES.success.colour
      : role === 'hunted'
        ? TONES.danger.colour
        : 'var(--muted-foreground)';
  const marker = (role: string) =>
    role === 'hunts' ? 'url(#nc-hunts)' : role === 'hunted' ? 'url(#nc-hunted)' : 'url(#nc-idle)';

  return (
    <div className="flex flex-col items-center gap-6 lg:flex-row lg:items-start">
      <svg
        viewBox={`0 0 ${SIZE} ${SIZE}`}
        className="w-full max-w-xl shrink-0 select-none"
        role="img"
        aria-label="Le cycle des rivalités entre natures"
        onMouseLeave={() => setPicked(null)}
      >
        <defs>
          {[
            ['nc-idle', 'var(--muted-foreground)'],
            ['nc-hunts', TONES.success.colour],
            ['nc-hunted', TONES.danger.colour],
          ].map(([id, fill]) => (
            <marker
              key={id}
              id={id}
              viewBox="0 0 10 10"
              refX="8"
              refY="5"
              markerWidth="5"
              markerHeight="5"
              orient="auto-start-reverse"
            >
              <path d="M 0 0 L 10 5 L 0 10 z" fill={fill} />
            </marker>
          ))}
        </defs>

        {/* the slow outer ring */}
        <circle
          cx={C}
          cy={C}
          r={R + 58}
          fill="none"
          stroke="var(--border)"
          strokeWidth="2"
          strokeDasharray="4 14"
        >
          <animateTransform
            attributeName="transform"
            type="rotate"
            from={`0 ${C} ${C}`}
            to={`360 ${C} ${C}`}
            dur="90s"
            repeatCount="indefinite"
          />
        </circle>

        {/* the arrows, hunter → prey, with sparks running along them */}
        {arrows.map((a) => (
          <g key={a.key} opacity={a.role === 'dim' ? 0.2 : 1}>
            <path
              id={`nc-arrow-${a.key}`}
              d={a.d}
              fill="none"
              stroke={stroke(a.role)}
              strokeWidth={a.role === 'hunts' || a.role === 'hunted' ? 4 : 2}
              strokeLinecap="round"
              markerEnd={marker(a.role)}
            />
            <circle r={a.role === 'idle' || a.role === 'dim' ? 3 : 5} fill={stroke(a.role)}>
              <animateMotion
                dur={a.role === 'hunts' || a.role === 'hunted' ? '1.2s' : '2.6s'}
                begin={`${(a.i * 0.2).toFixed(1)}s`}
                repeatCount="indefinite"
              >
                <mpath href={`#nc-arrow-${a.key}`} />
              </animateMotion>
              <animate
                attributeName="opacity"
                values="0;1;1;0"
                dur={a.role === 'hunts' || a.role === 'hunted' ? '1.2s' : '2.6s'}
                begin={`${(a.i * 0.2).toFixed(1)}s`}
                repeatCount="indefinite"
              />
            </circle>
          </g>
        ))}

        {/* the natures */}
        {wheel.map((n, i) => {
          const p = at(i, count);
          const lit = !sel || n.cle === sel.cle || n.cle === prey?.cle || n.cle === hunter?.cle;
          const ring =
            sel && n.cle === prey?.cle
              ? TONES.success.colour
              : sel && n.cle === hunter?.cle
                ? TONES.danger.colour
                : sel && n.cle === sel.cle
                  ? 'var(--foreground)'
                  : null;
          return (
            <g key={n.cle} opacity="0">
              {/* they come in one after the other */}
              <animate
                attributeName="opacity"
                from="0"
                to="1"
                dur="0.5s"
                begin={`${(i * 0.06).toFixed(2)}s`}
                fill="freeze"
              />
              <g
                className="cursor-pointer"
                opacity={lit ? 1 : 0.35}
                onMouseEnter={() => setPicked(n.cle)}
                onClick={() => setPicked(picked === n.cle ? null : n.cle)}
              >
                <circle cx={p.x} cy={p.y} r={ICON / 2 + 6} fill="var(--card)" />
                {ring && (
                  <circle
                    cx={p.x}
                    cy={p.y}
                    r={ICON / 2 + 6}
                    fill="none"
                    stroke={ring}
                    strokeWidth="3"
                  >
                    <animate
                      attributeName="r"
                      values={`${ICON / 2 + 4};${ICON / 2 + 10};${ICON / 2 + 4}`}
                      dur="1.6s"
                      repeatCount="indefinite"
                    />
                  </circle>
                )}
                <image
                  href={natureIcon(n, props.images)}
                  x={p.x - ICON / 2}
                  y={p.y - ICON / 2}
                  width={ICON}
                  height={ICON}
                />
                <text
                  x={p.x}
                  y={p.y + ICON / 2 + 22}
                  textAnchor="middle"
                  className="fill-foreground text-sm font-medium"
                >
                  {n.nom}
                </text>
              </g>
            </g>
          );
        })}

        {/* the centre: the nature pointed at, else how to read the wheel */}
        {sel ? (
          <g>
            <image
              href={natureIcon(sel, props.images)}
              x={C - 56}
              y={C - 84}
              width={112}
              height={112}
            />
            <text
              x={C}
              y={C + 52}
              textAnchor="middle"
              className="fill-foreground text-xl font-semibold"
            >
              {sel.nom}
            </text>
          </g>
        ) : (
          <g>
            <text
              x={C}
              y={C - 8}
              textAnchor="middle"
              className="fill-foreground text-lg font-semibold"
            >
              Le cycle des rivalités
            </text>
            <text x={C} y={C + 18} textAnchor="middle" className="fill-muted-foreground text-sm">
              Chaque flèche va du chasseur à sa proie
            </text>
          </g>
        )}
      </svg>

      <div className="flex w-full max-w-md flex-col gap-3 text-sm">
        {sel ? (
          <>
            <b className="text-lg">{sel.nom}</b>
            {prey ? (
              <p className={TONES.success.text}>
                🎯 Chasse {prey.nom} : +10 % de dégâts contre {prey.nom}.
              </p>
            ) : (
              <p className="text-muted-foreground">Ne chasse aucune nature.</p>
            )}
            {hunter ? (
              <p className={TONES.danger.text}>
                ⚠️ Chassé par {hunter.nom} : {hunter.nom} lui fait +10 % de dégâts.
              </p>
            ) : (
              <p className="text-muted-foreground">Aucune nature ne le chasse.</p>
            )}
            <div className="flex flex-col gap-1">
              <span className={`font-medium ${TONES.danger.text}`}>Bourreaux de {sel.nom}</span>
              {bourreaux.length ? (
                <div className="flex flex-wrap gap-1">
                  {bourreaux.map((k) => (
                    <Badge key={k.id} variant="outline">
                      {k.nom}
                    </Badge>
                  ))}
                </div>
              ) : (
                <span className="text-muted-foreground">Aucune carte pour l'instant</span>
              )}
            </div>
            <div className="flex flex-col gap-1">
              <span className={`font-medium ${TONES.defence.text}`}>Résistent à {sel.nom}</span>
              {resists.length ? (
                <div className="flex flex-wrap gap-1">
                  {resists.map((k) => (
                    <Badge key={k.id} variant="outline">
                      {k.nom}
                    </Badge>
                  ))}
                </div>
              ) : (
                <span className="text-muted-foreground">Aucune carte pour l'instant</span>
              )}
            </div>
          </>
        ) : (
          <>
            <b className="text-lg">Chasseur et chassé</b>
            <p>
              Chaque nature <span className={TONES.success.text}>chasse</span> une autre nature :
              elle lui fait <b>+10 % de dégâts</b>. Et chaque nature est{' '}
              <span className={TONES.danger.text}>chassée</span> par une autre, qui lui fait +10 %.
              La boucle se referme : aucune nature ne domine toutes les autres.
            </p>
            <p>
              Ce bonus s'ajoute aux <b>forces</b> et aux <b>faiblesses</b> de chaque nature
              (insensibilités, sensibilités), sans dépasser +100 % ni descendre sous −75 %.
            </p>
            <p>
              Certaines cartes sont aussi des <b>bourreaux</b> d'une nature (plus de dégâts contre
              elle) ou y <b>résistent</b> (moins de dégâts reçus d'elle).
            </p>
            <p className="text-muted-foreground">
              Survole une nature, ou touche-la, pour voir ce qu'elle chasse, qui la chasse et ses
              bourreaux.
            </p>
          </>
        )}
      </div>
    </div>
  );
}
