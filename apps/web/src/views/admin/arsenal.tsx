// Admin · Arsenal (106-arsenal.sql): the game's equipment, each created once (name, image, slot,
// value, durability), then chosen by the cards' equipment effects (effect-picker.tsx, `objet`) and
// drawn by the creation forge (the active ones).

import { EDITOR_PASSIVES } from '@forestcard/describe';
import { useQuery } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { HoldButton } from '@/components/hold-button';
import { PageSkeleton } from '@/components/skeletons';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { NativeSelect } from '@/components/ui/native-select';
import { Textarea } from '@/components/ui/textarea';
import {
  addArsenalItem,
  type ArsenalDraft,
  type ArsenalItem,
  arsenalKeys,
  deleteArsenalItem,
  type ForgerCard,
  fetchArsenal,
  fetchForgerCards,
  forgerKeys,
  itemText,
  updateArsenalItem,
} from '@/data/arsenal';
import { adminKeys, fetchRarities, type RarityRow } from '@/data/admin';
import { fetchMirror, imageKeys, imageUrl } from '@/data/images';
import { ICONS } from '@/lib/icons';
import { type Catalog, cleanMulti, MultiPicker } from './effect-picker';
import { AdminError, AdminSection, Choice, Field, NoticeView, useAction } from './kit';

// The properties an item may give: any passive of the game (the card editor's list).
const PROPERTIES = EDITOR_PASSIVES as Catalog;

const EMPTY: ArsenalDraft = {
  nom: '',
  emplacement: 'arme',
  val: 4,
  durabilite: 0,
  description: '',
  actif: true,
  forgeurs: [],
  rarete_id: null,
  proprietes: null,
};

const TYPE_LABEL: Record<string, string> = { combattant: '⚔️', magie: '✨', piege: '🪤' };

export function ArsenalAdmin() {
  const items = useQuery({ queryKey: arsenalKeys.all, queryFn: fetchArsenal });
  const forgers = useQuery({ queryKey: forgerKeys.all, queryFn: fetchForgerCards });
  const rarities = useQuery({ queryKey: adminKeys.rarities, queryFn: fetchRarities });
  const mirror = useQuery({
    queryKey: imageKeys.mirror,
    queryFn: fetchMirror,
    staleTime: Infinity,
  });
  const add = useAction();
  const action = useAction();
  const error = items.error ?? forgers.error ?? rarities.error;
  if (error) return <AdminError error={error} />;
  if (!items.data || !forgers.data || !rarities.data) return <PageSkeleton />;
  const lists = { forgers: forgers.data, rarities: rarities.data };
  const images = mirror.data ?? new Set<string>();
  const weapons = items.data.filter((i) => i.emplacement === 'arme');
  const armours = items.data.filter((i) => i.emplacement === 'protection');

  return (
    <div className="flex flex-col gap-6">
      <AdminSection
        title="Ajouter un équipement"
        description="Chaque arme ou protection est créée une fois ici. Dans une carte, l'effet « Équipement » choisit un objet de l'Arsenal : le modifier ici le modifie pour toutes les cartes qui le donnent. La forge de création pioche parmi les objets actifs."
      >
        <ItemForm
          lists={lists}
          initial={EMPTY}
          pending={add.pending}
          submit="Ajouter à l'Arsenal"
          onSubmit={(d, file) =>
            add.run(async () => {
              if (!d.nom.trim()) throw new Error("Donne un nom à l'objet.");
              await addArsenalItem({ ...d, nom: d.nom.trim() }, file);
              return `« ${d.nom.trim()} » ajouté à l'Arsenal.`;
            })
          }
        />
        <NoticeView notice={add.notice} />
      </AdminSection>

      <NoticeView notice={action.notice} />
      {[
        ['🗡️ Armes', weapons],
        ['🛡️ Protections', armours],
      ].map(([title, list]) => (
        <AdminSection
          key={title as string}
          title={`${title as string} (${(list as ArsenalItem[]).length})`}
        >
          {(list as ArsenalItem[]).length === 0 ? (
            <p className="text-sm text-muted-foreground">Aucun objet pour l'instant.</p>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {(list as ArsenalItem[]).map((i) => (
                <ItemTile
                  key={i.id}
                  item={i}
                  lists={lists}
                  image={imageUrl(i.image, images)}
                  pending={action.pending}
                  run={action.run}
                />
              ))}
            </div>
          )}
        </AdminSection>
      ))}
    </div>
  );
}

type Lists = { forgers: ForgerCard[]; rarities: RarityRow[] };

function ItemForm({
  lists,
  initial,
  pending,
  submit,
  onSubmit,
}: {
  lists: Lists;
  initial: ArsenalDraft;
  pending: boolean;
  submit: string;
  onSubmit: (d: ArsenalDraft, file: File | null) => void;
}) {
  const [d, setD] = useState<ArsenalDraft>(initial);
  const file = useRef<HTMLInputElement>(null);
  const set = <K extends keyof ArsenalDraft>(k: K, v: ArsenalDraft[K]) => setD({ ...d, [k]: v });
  const weapon = d.emplacement === 'arme';
  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Field label="Nom">
          <Input value={d.nom} onChange={(e) => set('nom', e.target.value)} />
        </Field>
        <Field label="Emplacement">
          <NativeSelect
            value={d.emplacement}
            onChange={(e) =>
              set('emplacement', e.target.value === 'protection' ? 'protection' : 'arme')
            }
          >
            <option value="arme">🗡️ Arme</option>
            <option value="protection">🛡️ Protection</option>
          </NativeSelect>
        </Field>
        <Field
          label={weapon ? 'ATQ en plus' : 'Dégâts encaissés'}
          hint={
            weapon
              ? 'à chaque coup de son porteur ; 0 = ses propriétés seulement'
              : "au total, avant de céder ; 0 = elle n'encaisse rien, ses propriétés seulement"
          }
        >
          <Input
            type="number"
            min={0}
            value={d.val}
            onChange={(e) => set('val', Math.max(0, Number(e.target.value) || 0))}
          />
        </Field>
        {(weapon || d.val === 0) && (
          <Field
            label="Durabilité"
            hint={
              weapon
                ? "attaques avant de s'user ; 0 = ne s'use jamais"
                : "coups reçus avant de s'user ; 0 = ne s'use jamais"
            }
          >
            <Input
              type="number"
              min={0}
              value={d.durabilite}
              onChange={(e) => set('durabilite', Math.max(0, Number(e.target.value) || 0))}
            />
          </Field>
        )}
      </div>
      <Field
        label="Propriétés"
        hint="les passifs que l'objet donne à son porteur tant qu'il le porte (statuts à ses coups, peau, renvoi, esquive…) ; volé ou brisé, ils partent avec lui ; une arme vivante les absorbe à moitié"
      >
        <MultiPicker
          catalog={PROPERTIES}
          value={d.proprietes}
          onChange={(v) => set('proprietes', v)}
          addLabel="+ Ajouter une propriété"
          removeLabel="✕ Retirer cette propriété"
        />
      </Field>
      <Field label="Rareté" hint="sa couleur ; plus rare, moins souvent forgé">
        <NativeSelect
          value={d.rarete_id == null ? '' : String(d.rarete_id)}
          onChange={(e) => set('rarete_id', e.target.value ? Number(e.target.value) : null)}
          className="w-64"
        >
          <option value="">— Sans rareté —</option>
          {lists.rarities.map((r) => (
            <option key={r.id} value={String(r.id)}>
              {r.nom}
            </option>
          ))}
        </NativeSelect>
      </Field>
      <Field
        label="Peut être forgé par"
        hint="les cartes à forge de création ; aucune cochée : personne ne peut le forger"
      >
        {lists.forgers.length === 0 ? (
          <span className="text-sm text-muted-foreground">
            Aucune carte n'a de forge de création pour l'instant.
          </span>
        ) : (
          <div className="grid grid-cols-1 gap-1 sm:grid-cols-2 lg:grid-cols-3">
            {lists.forgers.map((k) => (
              <Choice key={k.id}>
                <Checkbox
                  checked={d.forgeurs.includes(k.id)}
                  onChange={(e) =>
                    set(
                      'forgeurs',
                      e.target.checked
                        ? [...d.forgeurs, k.id]
                        : d.forgeurs.filter((f) => f !== k.id),
                    )
                  }
                />{' '}
                {TYPE_LABEL[k.type] ?? ''} {k.nom}
              </Choice>
            ))}
          </div>
        )}
      </Field>
      <Field label="Description" hint="facultatif : un peu d'histoire, montrée aux joueurs">
        <Textarea value={d.description} onChange={(e) => set('description', e.target.value)} />
      </Field>
      <div className="flex flex-wrap items-end gap-3">
        <Field label="Image" hint="carrée de préférence">
          <Input ref={file} type="file" accept="image/*" className="w-64" />
        </Field>
        <Choice>
          <Checkbox checked={d.actif} onChange={(e) => set('actif', e.target.checked)} /> Actif
          (visible des joueurs, peut être forgé)
        </Choice>
        <Button
          disabled={pending}
          onClick={() => {
            onSubmit(
              {
                ...d,
                durabilite: weapon || d.val === 0 ? d.durabilite : 0,
                proprietes: cleanMulti(PROPERTIES, d.proprietes),
              },
              file.current?.files?.[0] ?? null,
            );
            if (file.current) file.current.value = '';
            if (initial === EMPTY) setD(EMPTY);
          }}
        >
          <ICONS.save />
          {submit}
        </Button>
      </div>
    </div>
  );
}

function ItemTile({
  item,
  lists,
  image,
  pending,
  run,
}: {
  item: ArsenalItem;
  lists: Lists;
  image: string | null;
  pending: boolean;
  run: (action: () => Promise<string | void>) => void;
}) {
  const [editing, setEditing] = useState(false);
  return (
    <Card>
      <CardContent className="flex flex-col gap-2">
        <div className="flex gap-3">
          {image ? (
            <img src={image} alt="" className="size-20 rounded-lg object-cover" />
          ) : (
            <div className="flex size-20 items-center justify-center rounded-lg bg-muted text-3xl">
              {item.emplacement === 'arme' ? '🗡️' : '🛡️'}
            </div>
          )}
          <div className="flex flex-col gap-1">
            <b>{item.nom}</b>
            {item.raretes && <Badge variant="outline">{item.raretes.nom}</Badge>}
            <span className="text-sm">{itemText(item)}</span>
            <span className="text-xs text-muted-foreground">
              {item.forgeurs.length
                ? `Forgé par : ${lists.forgers
                    .filter((k) => item.forgeurs.includes(k.id))
                    .map((k) => k.nom)
                    .join(', ')}`
                : 'Forgé par personne'}
            </span>
            {!item.actif && <Badge variant="outline">Inactif</Badge>}
          </div>
        </div>
        {item.description && <p className="text-xs text-muted-foreground">{item.description}</p>}
        {editing ? (
          <ItemForm
            lists={lists}
            initial={{
              nom: item.nom,
              emplacement: item.emplacement,
              val: item.val,
              durabilite: item.durabilite,
              description: item.description ?? '',
              actif: item.actif,
              forgeurs: item.forgeurs,
              rarete_id: item.rarete_id,
              proprietes: item.proprietes ?? null,
            }}
            pending={pending}
            submit="Enregistrer"
            onSubmit={(d, file) =>
              run(async () => {
                await updateArsenalItem(item.id, d, file);
                setEditing(false);
                return `« ${d.nom} » mis à jour.`;
              })
            }
          />
        ) : (
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="outline" onClick={() => setEditing(true)}>
              <ICONS.edit />
              Modifier
            </Button>
            <HoldButton
              size="sm"
              variant="destructive-ghost"
              disabled={pending}
              onConfirm={() =>
                run(async () => {
                  await deleteArsenalItem(item.id);
                  return `« ${item.nom} » retiré de l'Arsenal : les cartes qui le donnaient gardent ses dernières valeurs.`;
                })
              }
            >
              <ICONS.delete />
              Supprimer
            </HoldButton>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
