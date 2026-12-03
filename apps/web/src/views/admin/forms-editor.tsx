// The card editor's « 🦋 Transformations » block (mechanics/transformation.ts): a fighter's forms,
// each with its image, its conditions, from where and for how long it is taken, what changes (ATQ,
// PV, passives, ultimate) and the effects played as it takes over. The list's order is the
// priority: when two forms could be taken at once, the first one wins.

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { NativeSelect } from '@/components/ui/native-select';
import { uploadImage } from '@/data/admin';
import { publicImage } from '@/data/admin-cards';
import { ICONS } from '@/lib/icons';
import {
  bricksOf,
  type Catalog,
  clean,
  cleanMulti,
  EffectPicker,
  type Fx,
  MultiPicker,
} from './effect-picker';
import { Choice, Field, SubPanel } from './kit';

type Condition = { type: string; val?: number | string; statut?: string };
export type FormDraft = {
  nom: string;
  image: string | null;
  anim: string;
  conditions: Condition[];
  logique: 'et' | 'ou';
  depuis: number[];
  duree: string;
  retour: boolean;
  atq: string;
  pv: string;
  pv_mode: string;
  pv_soin: string;
  passif: unknown;
  ultime: Fx | null;
  utilisations: string;
  delai_tours: string;
  effets: unknown;
  recent: boolean;
};

// The conditions, with what their value means (empty: no value).
const CONDITIONS: [string, string, string][] = [
  ['pv_sous', 'PV sous un seuil', '% de ses PV max'],
  ['statut', 'Statut subi', ''],
  ['tours', 'Tours joués', 'tours'],
  ['ultime', 'Ultime lancé', 'fois'],
  ['creature_morte', 'Créature morte', 'créatures'],
  ['allie_mort', 'Allié du deck tombé', 'alliés'],
  ['coups_recus', 'Coups encaissés', 'coups'],
  ['coups_donnes', 'Coups donnés', 'coups'],
  ['esquives', 'Esquives', 'esquives'],
  ['critiques', 'Coups critiques', 'critiques'],
  ['mort', 'À sa mort (au lieu de tomber)', ''],
];
const STATUSES: [string, string][] = [
  ['brulure', '🔥 Brûlure'],
  ['poison', '☠️ Poison'],
  ['saignement', '🩸 Saignement'],
  ['gel', '❄️ Gel'],
  ['malediction', '🌑 Malédiction'],
  ['fatigue', '💤 Fatigue'],
  ['etourdi', '💫 Étourdi'],
  ['charme', '💗 Charme'],
  ['foudre', '⚡ Marque de foudre'],
];
const ANIMS: [string, string][] = [
  ['eclat', '✨ Éclat de lumière'],
  ['fondu', '🌫️ Fondu sombre'],
  ['onde', '💥 Onde de choc'],
];
const PV_MODES: [string, string][] = [
  ['proportion', 'Même proportion de PV'],
  ['complet', 'PV pleins'],
  ['soin', 'Même proportion + soin de X %'],
];

const str = (v: unknown): string => (v === null || v === undefined ? '' : String(v as number));

export const emptyForm = (): FormDraft => ({
  nom: '',
  image: null,
  anim: 'eclat',
  conditions: [{ type: 'pv_sous', val: 30 }],
  logique: 'ou',
  depuis: [],
  duree: '',
  retour: false,
  atq: '',
  pv: '',
  pv_mode: 'proportion',
  pv_soin: '',
  passif: null,
  ultime: null,
  utilisations: '1',
  delai_tours: '0',
  effets: null,
  recent: false,
});

// The forms as stored, read into the editor.
export function formsFromCard(stored: unknown): FormDraft[] {
  if (!Array.isArray(stored)) return [];
  return stored.map((raw) => {
    const f = (raw ?? {}) as Record<string, unknown>;
    const ult = (f.ultime ?? null) as Fx | null;
    const conditions = Array.isArray(f.conditions)
      ? (f.conditions as Condition[])
      : f.condition
        ? [f.condition as Condition]
        : [];
    return {
      nom: str(f.nom),
      image: typeof f.image === 'string' && f.image ? f.image : null,
      anim: typeof f.anim === 'string' ? f.anim : 'eclat',
      conditions,
      logique: f.logique === 'et' ? 'et' : 'ou',
      depuis: Array.isArray(f.depuis) ? (f.depuis as unknown[]).map(Number) : [],
      duree: str(f.duree),
      retour: !!f.retour,
      atq: str(f.atq),
      pv: str(f.pv),
      pv_mode: typeof f.pv_mode === 'string' ? f.pv_mode : 'proportion',
      pv_soin: str(f.pv_soin),
      passif: f.passif ?? null,
      ultime: ult,
      utilisations: ult ? str(ult.utilisations ?? 1) : '1',
      delai_tours: ult ? str(ult.delai_tours ?? 0) : '0',
      effets: Array.isArray(f.effets)
        ? f.effets.length > 1
          ? { briques: f.effets }
          : (f.effets[0] ?? null)
        : null,
      recent: !!f.recent,
    };
  });
}

type Lists = { passives: Catalog; ultimates: Catalog; magics: Catalog };

// The forms as written: empty fields dropped, the effects cleaned like the card's own.
export function formsToSave(lists: Lists, forms: FormDraft[]): unknown[] | null {
  if (!forms.length) return null;
  const n = (v: string): number | null => (v.trim() === '' ? null : Number(v));
  return forms.map((f) => {
    const ultime = clean(lists.ultimates, f.ultime);
    if (ultime) {
      ultime.utilisations = n(f.utilisations) ?? 1;
      ultime.delai_tours = n(f.delai_tours) ?? 0;
    }
    const passif = cleanMulti(lists.passives, f.passif);
    const effets = bricksOf(cleanMulti(lists.magics, f.effets));
    const out: Record<string, unknown> = {
      nom: f.nom.trim(),
      image: f.image,
      anim: f.anim,
      conditions: f.conditions
        .filter((k) => k.type)
        .map((k) => ({
          type: k.type,
          ...(k.type === 'statut' ? { statut: k.statut || 'brulure' } : {}),
          ...(k.val !== undefined && k.val !== '' && k.type !== 'statut' && k.type !== 'mort'
            ? { val: Number(k.val) }
            : {}),
        })),
      logique: f.logique,
      depuis: f.depuis,
      duree: n(f.duree),
      retour: f.retour,
      atq: n(f.atq),
      pv: n(f.pv),
      pv_mode: f.pv_mode,
      pv_soin: f.pv_mode === 'soin' ? n(f.pv_soin) : null,
      passif,
      ultime,
      effets: effets.length ? effets : null,
      ...(f.recent ? { recent: true } : {}),
    };
    return out;
  });
}

export function FormsEditor({
  lists,
  value,
  onChange,
}: {
  lists: Lists;
  value: FormDraft[];
  onChange: (forms: FormDraft[]) => void;
}) {
  const set = (i: number, change: Partial<FormDraft>) =>
    onChange(value.map((f, j) => (j === i ? { ...f, ...change } : f)));
  const move = (i: number, d: -1 | 1) => {
    const j = i + d;
    if (j < 0 || j >= value.length) return;
    const next = [...value];
    [next[i], next[j]] = [next[j]!, next[i]!];
    onChange(next);
  };
  const recent = value.some((f) => f.recent);
  return (
    <div className="flex flex-col gap-4">
      {value.length > 1 && (
        <Choice>
          <Checkbox
            checked={recent}
            onChange={(e) => onChange(value.map((f) => ({ ...f, recent: e.target.checked })))}
          />{' '}
          Le statut le plus récent l'emporte (cartes élémentaires) : brûlée, elle prend sa forme de
          feu ; gelée ensuite, sa forme de glace même si elle brûle encore ; la glace fondue, elle
          revient à sa forme de feu. Sans cette case, l'ordre de la liste décide.
        </Choice>
      )}
      {value.map((f, i) => (
        <FormBlock
          key={i}
          index={i}
          count={value.length}
          form={f}
          lists={lists}
          onChange={(change) => set(i, change)}
          onMove={(d) => move(i, d)}
          onRemove={() => onChange(value.filter((_, j) => j !== i))}
        />
      ))}
      <Button
        variant="outline"
        className="self-start"
        onClick={() => onChange([...value, emptyForm()])}
      >
        <ICONS.add /> Ajouter une forme
      </Button>
    </div>
  );
}

function FormBlock({
  index,
  count,
  form: f,
  lists,
  onChange,
  onMove,
  onRemove,
}: {
  index: number;
  count: number;
  form: FormDraft;
  lists: Lists;
  onChange: (change: Partial<FormDraft>) => void;
  onMove: (d: -1 | 1) => void;
  onRemove: () => void;
}) {
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');
  const upload = async (file: File | undefined) => {
    if (!file) return;
    setUploading(true);
    setError('');
    try {
      onChange({
        image: await uploadImage(file, { maxHeight: 2070, quality: 0.92, prefix: 'formes/' }),
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setUploading(false);
    }
  };
  const setCondition = (k: number, change: Partial<Condition>) =>
    onChange({ conditions: f.conditions.map((c, j) => (j === k ? { ...c, ...change } : c)) });
  // from where: its base form (0) and the other forms (1…)
  const sources = [0, ...Array.from({ length: count }, (_, j) => j + 1)].filter(
    (d) => d !== index + 1,
  );
  return (
    <section className="flex flex-col gap-3 rounded-lg border p-4">
      <div className="flex flex-wrap items-center gap-2">
        <b className="mr-auto">
          Forme {index + 1}
          {f.nom ? ` : ${f.nom}` : ''}
        </b>
        <Button variant="ghost" size="sm" disabled={index === 0} onClick={() => onMove(-1)}>
          <ICONS.up />
        </Button>
        <Button variant="ghost" size="sm" disabled={index === count - 1} onClick={() => onMove(1)}>
          <ICONS.down />
        </Button>
        <Button variant="ghost" size="sm" onClick={onRemove}>
          <ICONS.delete /> Retirer
        </Button>
      </div>

      <div className="flex flex-wrap items-start gap-4">
        <div className="flex flex-col items-center gap-2">
          {f.image ? (
            <img src={publicImage(f.image)} alt="" className="h-40 rounded-md object-contain" />
          ) : (
            <div className="flex h-40 w-28 items-center justify-center rounded-md border border-dashed text-center text-xs text-muted-foreground">
              Pas d'image
            </div>
          )}
          <Input
            type="file"
            accept="image/*"
            className="w-56"
            disabled={uploading}
            onChange={(e) => void upload(e.target.files?.[0])}
          />
          {uploading && <span className="text-xs text-muted-foreground">Envoi…</span>}
          {error && <span className="text-xs text-destructive">{error}</span>}
        </div>
        <div className="grid flex-1 grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="Nom de la forme" hint="vide : le nom de la carte">
            <Input value={f.nom} onChange={(e) => onChange({ nom: e.target.value })} />
          </Field>
          <Field label="Animation">
            <NativeSelect value={f.anim} onChange={(e) => onChange({ anim: e.target.value })}>
              {ANIMS.map(([k, l]) => (
                <option key={k} value={k}>
                  {l}
                </option>
              ))}
            </NativeSelect>
          </Field>
          <p className="text-xs text-muted-foreground sm:col-span-2">
            L'image : la carte entière de la forme, sans les chiffres (comme l'image pour le combat)
            ; l'animation écrit l'ATQ et les PV par-dessus.
          </p>
        </div>
      </div>

      <SubPanel title="Quand se transforme-t-elle ? (dès que c'est vrai, même pendant le tour adverse)">
        {f.conditions.map((k, j) => {
          const meta = CONDITIONS.find((c) => c[0] === k.type);
          return (
            <div key={j} className="flex flex-wrap items-end gap-2">
              <Field label={j === 0 ? 'Condition' : f.logique === 'et' ? 'ET' : 'OU'}>
                <NativeSelect
                  value={k.type}
                  onChange={(e) => setCondition(j, { type: e.target.value })}
                >
                  {CONDITIONS.map(([key, label]) => (
                    <option key={key} value={key}>
                      {label}
                    </option>
                  ))}
                </NativeSelect>
              </Field>
              {k.type === 'statut' ? (
                <Field label="Statut">
                  <NativeSelect
                    value={k.statut ?? 'brulure'}
                    onChange={(e) => setCondition(j, { statut: e.target.value })}
                  >
                    {STATUSES.map(([key, label]) => (
                      <option key={key} value={key}>
                        {label}
                      </option>
                    ))}
                  </NativeSelect>
                </Field>
              ) : (
                meta?.[2] && (
                  <Field label={meta[2]} hint={meta[0] === 'pv_sous' ? undefined : 'vide : 1'}>
                    <Input
                      type="number"
                      min={0}
                      className="w-24"
                      value={str(k.val)}
                      onChange={(e) => setCondition(j, { val: e.target.value })}
                    />
                  </Field>
                )
              )}
              <Button
                variant="ghost"
                size="sm"
                onClick={() => onChange({ conditions: f.conditions.filter((_, x) => x !== j) })}
              >
                <ICONS.remove />
              </Button>
            </div>
          );
        })}
        <div className="flex flex-wrap items-end gap-3">
          <Button
            variant="outline"
            size="sm"
            onClick={() =>
              onChange({ conditions: [...f.conditions, { type: 'pv_sous', val: 30 }] })
            }
          >
            <ICONS.add /> Condition
          </Button>
          {f.conditions.length > 1 && (
            <Field label="Plusieurs conditions">
              <NativeSelect
                value={f.logique}
                onChange={(e) => onChange({ logique: e.target.value === 'et' ? 'et' : 'ou' })}
              >
                <option value="ou">OU : l'une suffit</option>
                <option value="et">ET : il les faut toutes</option>
              </NativeSelect>
            </Field>
          )}
        </div>
        <span className="text-xs text-muted-foreground">
          Sans condition : seulement par l'effet « 🦋 Transformation » (ultime, magie, piège). Les
          comptes (tours, coups, ultimes, créatures…) repartent de zéro à chaque changement de
          forme.
        </span>
      </SubPanel>

      <SubPanel title="Depuis quelle forme ? (aucune case : depuis n'importe laquelle)">
        <div className="flex flex-wrap gap-3">
          {sources.map((d) => (
            <Choice key={d}>
              <Checkbox
                checked={f.depuis.includes(d)}
                onChange={(e) =>
                  onChange({
                    depuis: e.target.checked
                      ? [...f.depuis, d].sort((a, b) => a - b)
                      : f.depuis.filter((x) => x !== d),
                  })
                }
              />{' '}
              {d === 0 ? 'Forme de base' : `Forme ${d}`}
            </Choice>
          ))}
        </div>
      </SubPanel>

      <SubPanel title="Combien de temps ?">
        <div className="flex flex-wrap items-end gap-4">
          <Field label="Durée (ses tours)" hint="vide : pour de bon">
            <Input
              type="number"
              min={0}
              className="w-24"
              value={f.duree}
              onChange={(e) => onChange({ duree: e.target.value })}
            />
          </Field>
          <Choice>
            <Checkbox checked={f.retour} onChange={(e) => onChange({ retour: e.target.checked })} />{' '}
            Revient à sa forme de base quand ses conditions ne tiennent plus
          </Choice>
        </div>
      </SubPanel>

      <SubPanel title="Ce qui change (vide : inchangé)">
        <div className="flex flex-wrap items-end gap-3">
          <Field label="ATQ" hint="ses bonus et malus du combat restent">
            <Input
              type="number"
              className="w-24"
              value={f.atq}
              onChange={(e) => onChange({ atq: e.target.value })}
            />
          </Field>
          <Field label="PV max">
            <Input
              type="number"
              className="w-24"
              value={f.pv}
              onChange={(e) => onChange({ pv: e.target.value })}
            />
          </Field>
          <Field label="Ses PV en se transformant">
            <NativeSelect value={f.pv_mode} onChange={(e) => onChange({ pv_mode: e.target.value })}>
              {PV_MODES.map(([k, l]) => (
                <option key={k} value={k}>
                  {l}
                </option>
              ))}
            </NativeSelect>
          </Field>
          {f.pv_mode === 'soin' && (
            <Field label="Soin (% des PV max)">
              <Input
                type="number"
                min={0}
                className="w-24"
                value={f.pv_soin}
                onChange={(e) => onChange({ pv_soin: e.target.value })}
              />
            </Field>
          )}
        </div>
        <span className="text-xs text-muted-foreground">
          À sa mort, la forme prend ses PV pleins, sauf réglage autre.
        </span>
      </SubPanel>

      <SubPanel title="Ses passifs (remplacent ceux de la carte ; aucun : elle garde les siens)">
        <MultiPicker
          catalog={lists.passives}
          value={f.passif}
          onChange={(v) => onChange({ passif: v })}
          addLabel="+ Ajouter un passif"
          removeLabel="✕ Retirer ce passif"
        />
      </SubPanel>

      <SubPanel title="Son ultime (remplace celui de la carte, la jauge est gardée ; aucun : elle garde le sien)">
        <EffectPicker
          catalog={lists.ultimates}
          value={f.ultime}
          onChange={(v) => onChange({ ultime: v })}
        />
        {f.ultime && (
          <div className="flex flex-wrap items-end gap-3">
            <Field label="Utilisations">
              <Input
                type="number"
                min={0}
                className="w-24"
                value={f.utilisations}
                onChange={(e) => onChange({ utilisations: e.target.value })}
              />
            </Field>
            <Field label="Délai entre deux (tours)">
              <Input
                type="number"
                min={0}
                className="w-24"
                value={f.delai_tours}
                onChange={(e) => onChange({ delai_tours: e.target.value })}
              />
            </Field>
          </div>
        )}
      </SubPanel>

      <SubPanel title="En se transformant, elle lance… (comme une magie : invocation, équipement, terrain, soin, dégâts…)">
        <MultiPicker
          catalog={lists.magics}
          value={f.effets}
          onChange={(v) => onChange({ effets: v })}
        />
      </SubPanel>
    </section>
  );
}
