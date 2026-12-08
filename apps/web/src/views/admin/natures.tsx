// Admin · Natures (114-natures.sql, data/natures.ts): the catalogue of natures, each with its icon,
// colour, prey in the cycle of rivalries and rules (the engine's format: packages/engine
// mechanics/nature.ts, NatureDef), and the bulk assignment of natures to the fighters.

import { useQuery } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { PageSkeleton } from '@/components/skeletons';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { NativeSelect } from '@/components/ui/native-select';
import { Textarea } from '@/components/ui/textarea';
import { uploadImage } from '@/data/admin';
import { cardKeys, fetchGameCardsFull } from '@/data/cards';
import { fetchMirror, imageKeys } from '@/data/images';
import {
  DAMAGE_KINDS,
  IMMUNITIES,
  NATURE_MAX,
  type Nature,
  deleteNature,
  fetchNatures,
  natureIcon,
  natureKeys,
  natureLines,
  saveNature,
  setCardNatures,
} from '@/data/natures';
import { AdminError, AdminSection, Choice, Field, NoticeView, useAction } from './kit';

// The rules the form edits field by field; the others stay in the advanced JSON.
const NUMBERS = {
  soins: 'Soins reçus (%)',
  esquive: 'Esquive (points)',
  pisteur: 'Pisteur : esquive de la cible ignorée (points)',
  purification: 'Une purification lui coûte (% de PV max)',
  controle: 'Fils : contrôle en plus sur lui (points)',
  ultime: 'Lenteur : tours de plus avant ses ultimes',
} as const;
const EDITED = new Set(['insensible', 'sensible', ...Object.keys(NUMBERS)]);

const slug = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '');

const EMPTY: Nature = {
  cle: '',
  nom: '',
  icone: null,
  couleur: '#888888',
  proie: null,
  regles: {},
  ordre: 99,
  actif: true,
};

export function NaturesAdmin() {
  const natures = useQuery({ queryKey: natureKeys.all, queryFn: fetchNatures });
  const cards = useQuery({ queryKey: cardKeys.gameCardsFull, queryFn: fetchGameCardsFull });
  const mirror = useQuery({
    queryKey: imageKeys.mirror,
    queryFn: fetchMirror,
    staleTime: Infinity,
  });
  const add = useAction();
  const error = natures.error ?? cards.error;
  if (error) return <AdminError error={error} />;
  if (!natures.data || !cards.data) return <PageSkeleton />;
  const list = natures.data;
  const images = mirror.data ?? new Set<string>();
  const cycle = list
    .filter((n) => n.actif && n.proie)
    .map((n) => `${n.nom} > ${list.find((x) => x.cle === n.proie)?.nom ?? n.proie}`);
  const orphans = list.filter(
    (n) => n.actif && (!n.proie || !list.some((x) => x.actif && x.proie === n.cle)),
  );

  return (
    <div className="flex flex-col gap-6">
      <AdminSection
        title="Le cycle des rivalités"
        description="Chaque nature chasse sa proie : +10 % de dégâts contre elle. Pour insérer une nouvelle nature, choisis sa proie, puis donne-la comme proie à la nature qui chassait l'ancienne."
      >
        <div className="flex flex-wrap gap-1 text-sm">
          {cycle.map((l) => (
            <Badge key={l} variant="outline">
              {l}
            </Badge>
          ))}
        </div>
        {orphans.length > 0 && (
          <p className="text-sm text-muted-foreground">
            Sans proie ou sans prédateur : {orphans.map((n) => n.nom).join(', ')}
          </p>
        )}
      </AdminSection>
      <AdminSection
        title="Ajouter une nature"
        description="Une nouvelle nature apparaît partout toute seule : combat, pastille, encyclopédie, filtre de la collection."
      >
        <NatureForm
          natures={list}
          images={images}
          initial={EMPTY}
          pending={add.pending}
          submit="Ajouter la nature"
          onSubmit={(n) =>
            add.run(async () => {
              const cle = slug(n.nom);
              if (!cle) throw new Error('Donne un nom à la nature.');
              if (list.some((x) => x.cle === cle)) throw new Error('Cette nature existe déjà.');
              await saveNature({ ...n, cle, nom: n.nom.trim() });
              return `« ${n.nom.trim()} » ajoutée.`;
            })
          }
        />
        <NoticeView notice={add.notice} />
      </AdminSection>
      <AdminSection title="Les natures">
        <div className="flex flex-col gap-3">
          {list.map((n) => (
            <NatureRow key={n.cle} nature={n} natures={list} images={images} />
          ))}
        </div>
      </AdminSection>
      <BulkAssign natures={list} cards={cards.data.filter((k) => k.type === 'combattant')} />
    </div>
  );
}

function NatureRow({
  nature,
  natures,
  images,
}: {
  nature: Nature;
  natures: Nature[];
  images: Set<string>;
}) {
  const [open, setOpen] = useState(false);
  const action = useAction();
  const { forces, faiblesses } = natureLines(nature);
  return (
    <Card>
      <CardContent className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <img src={natureIcon(nature, images)} alt="" className="size-10 object-contain" />
          <b>{nature.nom}</b>
          {!nature.actif && <Badge variant="outline">inactive</Badge>}
          <span className="text-sm text-muted-foreground">
            {forces.length} force(s), {faiblesses.length} faiblesse(s)
          </span>
          <Button variant="outline" size="sm" onClick={() => setOpen(!open)}>
            {open ? 'Fermer' : 'Modifier'}
          </Button>
        </div>
        {open && (
          <>
            <NatureForm
              natures={natures}
              images={images}
              initial={nature}
              pending={action.pending}
              submit="Enregistrer"
              onSubmit={(n) =>
                action.run(async () => {
                  await saveNature({ ...n, cle: nature.cle });
                  return 'Enregistré.';
                })
              }
            />
            <Button
              variant="destructive"
              size="sm"
              className="self-start"
              onClick={() =>
                action.run(async () => {
                  await deleteNature(nature.cle);
                  return 'Supprimée.';
                })
              }
            >
              Supprimer la nature
            </Button>
          </>
        )}
        <NoticeView notice={action.notice} />
      </CardContent>
    </Card>
  );
}

function NatureForm({
  natures,
  images,
  initial,
  pending,
  submit,
  onSubmit,
}: {
  natures: Nature[];
  images: Set<string>;
  initial: Nature;
  pending: boolean;
  submit: string;
  onSubmit: (n: Nature) => void;
}) {
  const [d, setD] = useState<Nature>(initial);
  const advancedOf = (r: Record<string, unknown>) =>
    JSON.stringify(Object.fromEntries(Object.entries(r).filter(([k]) => !EDITED.has(k))), null, 1);
  const [advanced, setAdvanced] = useState(advancedOf(initial.regles));
  const [jsonError, setJsonError] = useState('');
  const file = useRef<HTMLInputElement>(null);
  const r = d.regles;
  const insensible = Array.isArray(r['insensible']) ? (r['insensible'] as string[]) : [];
  const sensible = (r['sensible'] ?? {}) as Record<string, unknown>;
  const setRule = (k: string, v: unknown) => {
    const next = { ...d.regles };
    if (v === undefined || v === '' || (Array.isArray(v) && !v.length)) delete next[k];
    else next[k] = v;
    setD({ ...d, regles: next });
  };
  const numberOrUndefined = (s: string) => (s.trim() === '' ? undefined : Number(s));

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-end gap-3">
        <Field label="Nom">
          <Input value={d.nom} onChange={(e) => setD({ ...d, nom: e.target.value })} />
        </Field>
        <Field label="Couleur de la pastille">
          <Input
            type="color"
            className="w-20"
            value={d.couleur ?? '#888888'}
            onChange={(e) => setD({ ...d, couleur: e.target.value })}
          />
        </Field>
        <Field label="Proie (cycle)">
          <NativeSelect
            value={d.proie ?? ''}
            onChange={(e) => setD({ ...d, proie: e.target.value || null })}
          >
            <option value="">— aucune —</option>
            {natures
              .filter((n) => n.cle !== d.cle)
              .map((n) => (
                <option key={n.cle} value={n.cle}>
                  {n.nom}
                </option>
              ))}
          </NativeSelect>
        </Field>
        <Field label="Ordre">
          <Input
            type="number"
            className="w-20"
            value={d.ordre}
            onChange={(e) => setD({ ...d, ordre: Number(e.target.value) || 0 })}
          />
        </Field>
        <Field label="Icône" hint="PNG carré à fond transparent">
          <div className="flex items-center gap-2">
            {d.cle && <img src={natureIcon(d, images)} alt="" className="size-8 object-contain" />}
            <Input ref={file} type="file" accept="image/*" className="w-56" />
          </div>
        </Field>
        <Choice>
          <Checkbox checked={d.actif} onChange={(e) => setD({ ...d, actif: e.target.checked })} />{' '}
          Active
        </Choice>
      </div>
      <Field label="Insensible à (jamais posé sur elle)">
        <div className="flex flex-wrap gap-3">
          {Object.entries(IMMUNITIES).map(([k, label]) => (
            <Choice key={k}>
              <Checkbox
                checked={insensible.includes(k)}
                onChange={(e) =>
                  setRule(
                    'insensible',
                    e.target.checked ? [...insensible, k] : insensible.filter((x) => x !== k),
                  )
                }
              />{' '}
              {label}
            </Choice>
          ))}
        </div>
      </Field>
      <Field
        label="Sensible (+) ou résistant (−), en % de dégâts"
        hint="vide : rien ; les statuts comptent par tic"
      >
        <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
          {Object.entries(DAMAGE_KINDS).map(([k, label]) => (
            <label key={k} className="flex flex-col gap-1 text-xs">
              {label}
              <Input
                type="number"
                value={sensible[k] == null ? '' : String(sensible[k])}
                onChange={(e) => {
                  const next = { ...sensible };
                  const v = numberOrUndefined(e.target.value);
                  if (v === undefined || !v) delete next[k];
                  else next[k] = v;
                  setRule('sensible', Object.keys(next).length ? next : undefined);
                }}
              />
            </label>
          ))}
        </div>
      </Field>
      <div className="grid grid-cols-2 gap-2 md:grid-cols-3">
        {Object.entries(NUMBERS).map(([k, label]) => (
          <label key={k} className="flex flex-col gap-1 text-xs">
            {label}
            <Input
              type="number"
              value={r[k] == null ? '' : String(r[k])}
              onChange={(e) => setRule(k, numberOrUndefined(e.target.value))}
            />
          </label>
        ))}
      </div>
      <Field
        label="Règles avancées (JSON)"
        hint="bonus (souffle, vol_de_vie), tours, niveaux, passifs donnés, rage naturelle"
      >
        <Textarea
          rows={4}
          className="font-mono text-xs"
          value={advanced}
          onChange={(e) => setAdvanced(e.target.value)}
        />
      </Field>
      {jsonError && <p className="text-sm text-destructive">{jsonError}</p>}
      <Button
        className="self-start"
        disabled={pending}
        onClick={() => {
          let extra: Record<string, unknown> = {};
          try {
            extra = advanced.trim() ? (JSON.parse(advanced) as Record<string, unknown>) : {};
          } catch {
            setJsonError('Les règles avancées ne sont pas du JSON valide.');
            return;
          }
          setJsonError('');
          const kept = Object.fromEntries(Object.entries(d.regles).filter(([k]) => EDITED.has(k)));
          const upload = file.current?.files?.[0];
          const go = async () => {
            const icone = upload ? await uploadImage(upload, { maxHeight: 256 }) : d.icone;
            onSubmit({ ...d, icone, regles: { ...kept, ...extra } });
          };
          void go();
        }}
      >
        {submit}
      </Button>
    </div>
  );
}

// ── Bulk assignment ──

type Fighter = { id: number; nom: string; natures: string[]; collections: { nom: string } | null };

function BulkAssign({ natures, cards }: { natures: Nature[]; cards: Fighter[] }) {
  const action = useAction();
  const [search, setSearch] = useState('');
  const [collection, setCollection] = useState('');
  const [only, setOnly] = useState<'' | 'sans'>('');
  const [picked, setPicked] = useState<number[]>([]);
  const [nature, setNature] = useState(natures[0]?.cle ?? '');
  const collections = [...new Set(cards.map((k) => k.collections?.nom ?? 'Basique'))].sort();
  const shown = cards
    .filter((k) => !collection || (k.collections?.nom ?? 'Basique') === collection)
    .filter((k) => !search || k.nom.toLowerCase().includes(search.toLowerCase()))
    .filter((k) => !only || k.natures.length === 0)
    .sort((a, b) => a.nom.localeCompare(b.nom));
  const nameOf = (cle: string) => natures.find((n) => n.cle === cle)?.nom ?? cle;
  const apply = (mode: 'add' | 'remove') =>
    action.run(async () => {
      if (!picked.length) throw new Error('Coche au moins une carte.');
      const chosen = cards.filter((k) => picked.includes(k.id));
      for (const k of chosen) {
        const next =
          mode === 'add'
            ? [...new Set([...k.natures, nature])]
            : k.natures.filter((x) => x !== nature);
        if (next.length > NATURE_MAX) throw new Error(`${k.nom} a déjà ${NATURE_MAX} natures.`);
        await setCardNatures([k.id], next);
      }
      setPicked([]);
      return `${chosen.length} carte(s) mise(s) à jour.`;
    });

  return (
    <AdminSection
      title="Attribuer des natures"
      description={`Coche des combattants, choisis une nature, puis ajoute-la ou retire-la (${NATURE_MAX} natures au plus par carte).`}
    >
      <div className="flex flex-wrap items-end gap-3">
        <Field label="Rechercher">
          <Input value={search} onChange={(e) => setSearch(e.target.value)} />
        </Field>
        <Field label="Collection">
          <NativeSelect value={collection} onChange={(e) => setCollection(e.target.value)}>
            <option value="">Toutes</option>
            {collections.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </NativeSelect>
        </Field>
        <Field label="Afficher">
          <NativeSelect
            value={only}
            onChange={(e) => setOnly(e.target.value === 'sans' ? 'sans' : '')}
          >
            <option value="">Toutes les cartes</option>
            <option value="sans">Sans nature</option>
          </NativeSelect>
        </Field>
        <Field label="Nature">
          <NativeSelect value={nature} onChange={(e) => setNature(e.target.value)}>
            {natures.map((n) => (
              <option key={n.cle} value={n.cle}>
                {n.nom}
              </option>
            ))}
          </NativeSelect>
        </Field>
        <Button disabled={action.pending} onClick={() => apply('add')}>
          Ajouter la nature
        </Button>
        <Button variant="outline" disabled={action.pending} onClick={() => apply('remove')}>
          Retirer la nature
        </Button>
        <Button
          variant="ghost"
          onClick={() => setPicked(picked.length === shown.length ? [] : shown.map((k) => k.id))}
        >
          {picked.length === shown.length && shown.length ? 'Tout décocher' : 'Tout cocher'}
        </Button>
      </div>
      <NoticeView notice={action.notice} />
      <div className="grid grid-cols-1 gap-1 md:grid-cols-2 xl:grid-cols-3">
        {shown.map((k) => (
          <Choice key={k.id}>
            <Checkbox
              checked={picked.includes(k.id)}
              onChange={(e) =>
                setPicked(e.target.checked ? [...picked, k.id] : picked.filter((x) => x !== k.id))
              }
            />{' '}
            {k.nom}
            {k.natures.length > 0 && (
              <span className="text-xs text-muted-foreground">
                {' '}
                · {k.natures.map(nameOf).join(', ')}
              </span>
            )}
          </Choice>
        ))}
      </div>
    </AdminSection>
  );
}
