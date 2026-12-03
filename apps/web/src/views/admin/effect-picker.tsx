// The card editor's effect pickers (the legacy page's mk and mkMulti): an effect chosen in a list
// (passives, ultimates, magics, trap conditions: packages/describe's editor tables), then its values,
// one input per field the entry asks for. The value is the JSON stored on the card: { type, …fields },
// and for several effects { briques: [...] }.

import { EDITOR_FIELDS } from '@forestcard/describe';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { NativeSelect } from '@/components/ui/native-select';
import { arsenalKeys, fetchArsenal, itemText } from '@/data/arsenal';
import { ICONS } from '@/lib/icons';
import { GROUPS, groupOf, splitLabel, splitEffect } from './effect-groups';
import { Field } from './kit';

export type Fx = { type: string } & Record<string, unknown>;
// An entry of an editor list: its label, then the fields it asks for.
export type Entry = readonly [string, ...string[]];
export type Catalog = Readonly<Record<string, Entry | undefined>>;

// The words of a choice in a field's list.
const OPTION_LABELS: Record<string, string> = {
  aucun: 'Aucun',
  max: 'PV max de la carte avalée',
  actuels: 'PV actuels de la carte avalée',
  brulure: '🔥 Brûlure',
  gel: '❄️ Gel',
  malediction: '💀 Malédiction',
  poison: '🧪 Poison',
  saignement: '🩸 Saignement',
  fatigue: '💤 Fatigue',
  foudre: '⚡ Foudre (une marque de foudre)',
  aleatoire: '🎲 Aléatoire (un statut au hasard à chaque souffle)',
  pct: '%',
  pts: 'points (unités)',
  aucune: 'Aucune condition : évite la mort une fois',
  pictogramme: 'Aucun dessin (pictogramme)',
  'larve-mille-vies': 'Larve de Mille-Vies',
  zombie: 'Zombie',
  arme: 'Arme',
  protection: 'Protection',
  hasard: 'Au hasard',
  pv_max: 'Ses PV max sont au moins égaux au seuil',
  degats_infliges: 'Il a déjà infligé au moins le seuil en dégâts (total)',
};

type FieldSpec = readonly [label: string, input: 'n' | readonly string[]];
const FIELDS = EDITOR_FIELDS as Readonly<Record<string, FieldSpec | undefined>>;

// The beginning of a long label: the list stays as wide as the screen; the whole text shows under it.
function short(text: string): string {
  if (text.length <= 78) return text;
  const cut = text.slice(0, 76);
  const space = cut.lastIndexOf(' ');
  return `${(space > 50 ? cut.slice(0, space) : cut).replace(/[ ,;:(·—-]+$/, '')}…`;
}

// Accents and case set aside, for the search.
const fold = (t: string): string =>
  t
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

// The list's entries, by group then by name, kept by the search (the chosen one always stays).
function grouped(catalog: Catalog, search: string, chosen: string) {
  const words = fold(search).split(/\s+/).filter(Boolean);
  const byGroup = new Map<string, [string, Entry][]>();
  for (const [key, e] of Object.entries(catalog)) {
    if (!e) continue;
    const hay = fold(`${e[0]} ${key}`);
    if (key !== chosen && !words.every((w) => hay.includes(w))) continue;
    const g = groupOf(key);
    byGroup.set(g, [...(byGroup.get(g) ?? []), [key, e]]);
  }
  return GROUPS.flatMap((g) => {
    const list = byGroup.get(g);
    if (!list) return [];
    list.sort((a, b) => splitEffect(a[1][0]).name.localeCompare(splitEffect(b[1][0]).name, 'fr'));
    return [[g, list] as const];
  });
}

// A new effect of a type: its list fields on their first choice, its numbers empty.
function blank(catalog: Catalog, type: string): Fx {
  const fx: Fx = { type };
  for (const key of catalog[type]?.slice(1) ?? []) {
    const input = FIELDS[key]?.[1];
    fx[key] = input && input !== 'n' ? (input[0] ?? '') : null;
  }
  return fx;
}

export function EffectPicker({
  catalog,
  value,
  onChange,
}: {
  catalog: Catalog;
  value: Fx | null;
  onChange: (next: Fx | null) => void;
}) {
  const entry = value ? catalog[value.type] : undefined;
  // A type the list does not know (an effect removed from the editor): shown as none, as the
  // legacy page did.
  const type = entry ? (value?.type ?? '') : '';
  const [search, setSearch] = useState('');
  const groups = grouped(catalog, search, type);
  const count = groups.reduce((n, [, list]) => n + list.length, 0);
  const about = entry ? splitEffect(entry[0]) : null;
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <Input
          type="search"
          placeholder="Chercher un effet (ex : poison, soin, créature)"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="w-72"
        />
        <NativeSelect
          value={type}
          onChange={(e) => onChange(e.target.value ? blank(catalog, e.target.value) : null)}
          className="min-w-80 flex-1"
        >
          <option value="">{search ? `— ${count} résultat(s) —` : '— Aucun —'}</option>
          {groups.map(([g, list]) => (
            <optgroup key={g} label={g}>
              {list.map(([key, e]) => (
                <option key={key} value={key} title={e[0]}>
                  {short(e[0])}
                </option>
              ))}
            </optgroup>
          ))}
        </NativeSelect>
      </div>
      {entry && about && (
        <div className="rounded-md border bg-muted px-3 py-2 text-sm">
          <span className="font-medium">{about.name}</span>
          <span className="text-muted-foreground"> · {groupOf(type)}</span>
          {about.what && <p className="mt-1 text-xs text-muted-foreground">{about.what}</p>}
        </div>
      )}
      {entry && value && entry.length > 1 && (
        <div className="grid grid-cols-1 items-start gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {entry.slice(1).map((key) => {
            const spec = FIELDS[key];
            const { title, hint } = splitLabel(spec?.[0] ?? key);
            const input = spec?.[1] ?? 'n';
            const current = value[key];
            if (key === 'objet')
              return (
                <Field key={key} label={title} hint={hint || undefined}>
                  <ArsenalSelect value={value} onChange={onChange} />
                </Field>
              );
            return (
              <Field key={key} label={title} hint={hint || undefined}>
                {input === 'n' ? (
                  <Input
                    type="number"
                    step="any"
                    value={typeof current === 'number' ? current : ''}
                    onChange={(e) =>
                      onChange({
                        ...value,
                        [key]: e.target.value === '' ? null : Number(e.target.value),
                      })
                    }
                  />
                ) : (
                  <NativeSelect
                    value={typeof current === 'string' ? current : (input[0] ?? '')}
                    onChange={(e) => onChange({ ...value, [key]: e.target.value })}
                  >
                    {input.map((o) => (
                      <option key={o} value={o}>
                        {OPTION_LABELS[o] ?? o}
                      </option>
                    ))}
                  </NativeSelect>
                )}
              </Field>
            );
          })}
        </div>
      )}
    </div>
  );
}

// Several effects for one card (passives, a magic's or a trap's effects): none, one, or
// { briques: [...] }.
export type Multi = Fx | { briques: Fx[] } | null;

export const bricksOf = (value: unknown): Fx[] => {
  if (!value || typeof value !== 'object') return [];
  const v = value as { briques?: unknown; type?: unknown };
  if (Array.isArray(v.briques))
    return (v.briques as unknown[]).filter(
      (b): b is Fx => !!b && typeof b === 'object' && typeof (b as Fx).type === 'string',
    );
  return typeof v.type === 'string' ? [v as Fx] : [];
};

export const fromBricks = (list: Fx[]): Multi =>
  list.length === 0 ? null : list.length === 1 ? (list[0] ?? null) : { briques: list };

export function MultiPicker({
  catalog,
  value,
  onChange,
  addLabel = '+ Ajouter un effet',
  removeLabel = '✕ Retirer cet effet',
}: {
  catalog: Catalog;
  value: unknown;
  onChange: (next: Multi) => void;
  addLabel?: string;
  removeLabel?: string;
}) {
  // The pickers, an empty one included: kept here, the value only holds the chosen effects. Each
  // has its own id, so removing one keeps the others as they are.
  type Slot = { id: number; fx: Fx | null };
  const [list, setList] = useState<Slot[]>(() => {
    const bricks: (Fx | null)[] = bricksOf(value);
    if (!bricks.length) bricks.push(null);
    return bricks.map((fx, id) => ({ id, fx }));
  });
  const [nextId, setNextId] = useState(list.length);
  const update = (next: Slot[]) => {
    setList(next);
    onChange(fromBricks(next.map((s) => s.fx).filter((b): b is Fx => b !== null)));
  };
  return (
    <div className="flex flex-col gap-3">
      {list.map((slot) => (
        <div key={slot.id} className="flex flex-col gap-2 border-l-2 border-primary/40 pl-3">
          <EffectPicker
            catalog={catalog}
            value={slot.fx}
            onChange={(fx) => update(list.map((s) => (s.id === slot.id ? { ...s, fx } : s)))}
          />
          {list.length > 1 && (
            <div>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => update(list.filter((s) => s.id !== slot.id))}
              >
                {removeLabel}
              </Button>
            </div>
          )}
        </div>
      ))}
      <div>
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => {
            update([...list, { id: nextId, fx: null }]);
            setNextId(nextId + 1);
          }}
        >
          <ICONS.add />
          {addLabel.replace(/^\+ /, '')}
        </Button>
      </div>
    </div>
  );
}

// When an ultimate starts, besides "after N turns" and "when a trap goes off" (udecl, with its X in
// udx): checked at the start of its turn, before its attack.
export const ULTIMATE_TRIGGERS: [string, string][] = [
  ['pv_sous', 'Quand il passe sous X % de ses PV (X = 50 par défaut)'],
  ['adv_pv_sous', "Quand l'adversaire passe sous X % de PV (X = 50 par défaut)"],
  ['coups_recus', "Toutes les X attaques de l'adversaire"],
  ['attaques', "Toutes les X attaques qu'il fait"],
  ['coup_fort', 'Quand il subit au moins X dégâts en un coup'],
  ['statut', 'Quand il reçoit un statut (brûlure, poison, gel, malédiction…)'],
  ['esquive', 'Quand il esquive'],
  ['bloque', 'Quand il bloque une attaque'],
  ['soigne', 'Quand il est soigné'],
  ['son_piege', 'Quand son piège se déclenche'],
  ['piege_adv', 'Quand le piège adverse se déclenche'],
  ['adv_ultime', "Quand l'adversaire lance son ultime"],
  ['adv_soigne', "Quand l'adversaire est soigné"],
  ['adv_statut', "Quand l'adversaire reçoit un statut (brûlure, poison, gel, malédiction…)"],
  ['adv_esquive', "Quand l'adversaire esquive"],
  ['adv_bloque', "Quand l'adversaire bloque une attaque"],
  ['inflige_coup_fort', 'Quand il inflige au moins X dégâts en un coup'],
  ['purifie', 'Quand il est purifié'],
  ['adv_purifie', "Quand l'adversaire est purifié"],
  ['evite_mort', 'Quand il évite la mort'],
  ['adv_evite_mort', "Quand l'adversaire évite la mort"],
  ['reanime', 'Quand il est réanimé'],
  ['adv_reanime', "Quand l'adversaire est réanimé"],
  ['atq_baisse', "Quand son ATQ baisse (malédiction, fatigue, vol d'ATQ…)"],
  ['adv_atq_baisse', "Quand l'ATQ de l'adversaire baisse"],
  ['pvmax_baisse', 'Quand ses PV max baissent (calcination…)'],
  ['tour_n', 'Au tour X du combat'],
  ['statuts', 'Quand il porte X statuts en même temps'],
  ['critique', 'Quand il porte un coup critique (ou un headshot)'],
  ['critique_recu', 'Quand il reçoit un coup critique'],
  ['adv_magie', "Quand la magie de l'adversaire agit"],
  ['entree', 'Dès son entrée en jeu (son premier tour)'],
  ['allie_tombe', "Quand il entre en jeu après la chute d'un allié (relais)"],
  ['fils', 'Quand il porte X fils'],
  ['se_forge', 'Quand une de ses cartes est forgée'],
  ['adv_atq_sup', "Quand l'adversaire a plus d'ATQ que lui"],
  ['serie', 'Après X coups donnés de suite sans être touché'],
  ['intact', 'Après X tours sans subir de dégâts'],
  ['piege_perdu', 'Quand son piège est détruit ou volé'],
  ['adv_magie_fin', "Quand la magie de l'adversaire s'éteint (fin, vol, destruction, annulation)"],
  ['adv_pv_fixe', "Quand l'adversaire passe sous X PV"],
  ['mue', 'Quand il entre en mue'],
  ['rage', 'Quand il entre en rage'],
  ['mutation', 'Quand sa mutation atteint le niveau III'],
  ['contre', "Contre-ultime : répond à l'ultime adverse et l'annule"],
];

// An effect with only its type and the fields its entry asks for (what the legacy page read back
// from its form): extra keys left by another type, or set apart (an ultimate's trigger), dropped.
export function clean(catalog: Catalog, fx: Fx | null): Fx | null {
  if (!fx) return null;
  const entry = catalog[fx.type];
  if (!entry) return null;
  const out: Fx = { type: fx.type };
  for (const key of entry.slice(1)) out[key] = fx[key] ?? null;
  return out;
}

export const cleanMulti = (catalog: Catalog, value: unknown): Multi =>
  fromBricks(
    bricksOf(value)
      .map((b) => clean(catalog, b))
      .filter((b): b is Fx => b !== null),
  );

// The equipment effect's Arsenal item (106-arsenal.sql): choosing one copies its name, image, slot,
// value and durability into the effect (the card's text and the collection read them; the engine
// takes the Arsenal's current values by its id).
function ArsenalSelect({ value, onChange }: { value: Fx; onChange: (value: Fx | null) => void }) {
  const items = useQuery({ queryKey: arsenalKeys.all, queryFn: fetchArsenal });
  const current = value['objet'];
  return (
    <NativeSelect
      value={current == null || current === '' ? '' : String(current)}
      onChange={(e) => {
        const item = items.data?.find((i) => String(i.id) === e.target.value);
        if (!item) {
          const { objet: _objet, img: _img, ...rest } = value;
          onChange(rest as Fx);
          return;
        }
        onChange({
          ...value,
          objet: item.id,
          nom: item.nom,
          img: item.image,
          emplacement: item.emplacement,
          val: item.val,
          durabilite: item.durabilite,
        });
      }}
    >
      <option value="">— Aucun (valeurs ci-dessous) —</option>
      {(items.data ?? []).map((i) => (
        <option key={i.id} value={String(i.id)}>
          {i.emplacement === 'arme' ? '🗡️' : '🛡️'} {i.nom} ({itemText(i)})
        </option>
      ))}
    </NativeSelect>
  );
}
