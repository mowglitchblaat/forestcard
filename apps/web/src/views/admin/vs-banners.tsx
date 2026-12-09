// Admin · Bandeaux VS (db 115-ecran-vs.sql): the banners players show on the « VS » screen before
// their combats. A banner is the default one (everyone has it), a collection's reward (unlocked by
// winning with its fighters: a number of wins), or a gift (given here, like the card backs). Its
// image is a wide picture without text (the overlay writes the pseudo and belts on it); without
// one, the overlay draws it in its colour.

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
import {
  adminKeys,
  type CollectionRow,
  fetchCollections,
  fetchPlayers,
  type PlayerRow,
} from '@/data/admin';
import { fetchMirror, imageKeys, imageUrl } from '@/data/images';
import {
  addBanner,
  type BannerForm,
  deleteBanner,
  FRAME_NAMES,
  fetchBannersAdmin,
  giveBanner,
  removeBannerImage,
  saveBanner,
  takeBanner,
  type VsBannerRow,
  type VsFrame,
  vsKeys,
} from '@/data/vs-banners';
import { ICONS } from '@/lib/icons';
import { FRAME_CLASS } from '../vs/preview';
import { AdminError, AdminSection, Choice, Field, NoticeView, useAction } from './kit';

const EMPTY: BannerForm = {
  nom: '',
  couleur: '#1e3a2f',
  collection: null,
  victoires: null,
  cadre: null,
  par_defaut: false,
  actif: true,
};

const formOf = (b: VsBannerRow): BannerForm => ({
  nom: b.nom,
  couleur: b.couleur,
  collection: b.basique ? 'basique' : b.collection_id,
  victoires: b.victoires,
  cadre: b.cadre,
  par_defaut: b.par_defaut,
  actif: b.actif,
});

export function VsBannersAdmin() {
  const banners = useQuery({ queryKey: vsKeys.admin, queryFn: fetchBannersAdmin });
  const collections = useQuery({ queryKey: adminKeys.collections, queryFn: fetchCollections });
  const players = useQuery({ queryKey: adminKeys.players, queryFn: fetchPlayers });
  const mirror = useQuery({
    queryKey: imageKeys.mirror,
    queryFn: fetchMirror,
    staleTime: Infinity,
  });
  const add = useAction();
  const action = useAction();

  const error = banners.error ?? collections.error ?? players.error;
  if (error) return <AdminError error={error} />;
  if (!banners.data || !collections.data || !players.data) return <PageSkeleton />;
  const images = mirror.data ?? new Set<string>();

  return (
    <div className="flex flex-col gap-6">
      <AdminSection
        title="Ajouter un bandeau"
        description="L'image : une illustration large (16/9, 1920 × 1080 conseillé) sans texte : l'overlay y écrit le pseudo, le nom du bandeau et les ceintures, en bas du côté du bord. Sans image, il est dessiné dans sa couleur. Le cadre (Bronze, Argent, Or) borde le bandeau dans l'overlay ; l'Or scintille. Une récompense de collection se débloque toute seule au nombre de victoires avec les combattants de cette collection ; elle reste cachée tant que la collection n'a aucune carte active."
      >
        <BannerEditor
          form={EMPTY}
          collections={collections.data.list}
          pending={add.pending}
          label="Ajouter ce bandeau"
          onSave={(f) =>
            add.run(async () => {
              if (!f.nom.trim()) throw new Error('Donne un nom au bandeau.');
              await addBanner(f);
              return `Bandeau « ${f.nom.trim()} » ajouté.`;
            })
          }
        />
        <NoticeView notice={add.notice} />
      </AdminSection>

      <NoticeView notice={action.notice} />
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {banners.data.banners.map((b) => (
          <BannerCard
            key={b.id}
            banner={b}
            image={b.image ? imageUrl(b.image, images) : null}
            collections={collections.data.list}
            players={players.data}
            owners={banners.data.owners
              .filter((o) => o.bandeau_id === b.id)
              .map(
                (o) =>
                  players.data.find((p) => p.id === o.joueur_id) ?? {
                    id: o.joueur_id,
                    pseudo: '?',
                    monnaie: null,
                  },
              )}
            pending={action.pending}
            run={action.run}
          />
        ))}
      </div>
    </div>
  );
}

function BannerEditor({
  form,
  collections,
  pending,
  label,
  onSave,
}: {
  form: BannerForm;
  collections: CollectionRow[];
  pending: boolean;
  label: string;
  onSave: (f: BannerForm) => void;
}) {
  const [f, setF] = useState(form);
  const file = useRef<HTMLInputElement>(null);
  const set = (patch: Partial<BannerForm>) => setF((x) => ({ ...x, ...patch }));
  return (
    <div className="flex flex-wrap items-end gap-3">
      <Field label="Nom">
        <Input value={f.nom} onChange={(e) => set({ nom: e.target.value })} className="w-56" />
      </Field>
      <Field label="Couleur">
        <Input
          type="color"
          value={f.couleur}
          onChange={(e) => set({ couleur: e.target.value })}
          className="w-16 p-1"
        />
      </Field>
      <Field label="Récompense de collection">
        <NativeSelect
          value={f.collection === null ? '' : String(f.collection)}
          onChange={(e) =>
            set({
              collection:
                e.target.value === ''
                  ? null
                  : e.target.value === 'basique'
                    ? 'basique'
                    : Number(e.target.value),
            })
          }
        >
          <option value="">Aucune (offert ou par défaut)</option>
          <option value="basique">Basique (cartes sans collection)</option>
          {collections.map((c) => (
            <option key={c.id} value={c.id}>
              {c.nom}
            </option>
          ))}
        </NativeSelect>
      </Field>
      {f.collection !== null && (
        <Field label="Victoires requises">
          <Input
            type="number"
            min={1}
            value={f.victoires ?? ''}
            onChange={(e) => set({ victoires: e.target.value ? Number(e.target.value) : null })}
            className="w-28"
          />
        </Field>
      )}
      <Field label="Cadre">
        <NativeSelect
          value={f.cadre ?? ''}
          onChange={(e) => set({ cadre: (e.target.value || null) as VsFrame })}
        >
          <option value="">Aucun</option>
          {Object.entries(FRAME_NAMES).map(([k, name]) => (
            <option key={k} value={k}>
              {name}
            </option>
          ))}
        </NativeSelect>
      </Field>
      <Field label="Image (sans texte)">
        <Input ref={file} type="file" accept="image/*" className="w-60" />
      </Field>
      <Choice>
        <Checkbox checked={f.par_defaut} onChange={(e) => set({ par_defaut: e.target.checked })} />{' '}
        Par défaut (tout le monde)
      </Choice>
      <Choice>
        <Checkbox checked={f.actif} onChange={(e) => set({ actif: e.target.checked })} /> Actif
      </Choice>
      <Button
        disabled={pending}
        onClick={() => {
          onSave({ ...f, image: file.current?.files?.[0] ?? null });
          if (file.current) file.current.value = '';
        }}
      >
        <ICONS.save />
        {label}
      </Button>
    </div>
  );
}

function BannerCard({
  banner,
  image,
  collections,
  players,
  owners,
  pending,
  run,
}: {
  banner: VsBannerRow;
  image: string | null;
  collections: CollectionRow[];
  players: PlayerRow[];
  owners: PlayerRow[];
  pending: boolean;
  run: (action: () => Promise<string | void>) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [to, setTo] = useState('');
  const collection = banner.basique
    ? 'Basique'
    : collections.find((c) => c.id === banner.collection_id)?.nom;
  const style = {
    '--banner': banner.couleur,
    '--banner-image': image ? `url("${image}")` : 'none',
  } as React.CSSProperties;
  return (
    <Card>
      <CardContent className="flex flex-col gap-2">
        <div
          className={`aspect-video w-full rounded-lg ${image ? 'vs-banner-image' : 'vs-banner'} ${banner.cadre ? FRAME_CLASS[banner.cadre] : ''} ${banner.actif ? '' : 'opacity-50'}`}
          style={style}
        />
        <b>{banner.nom}</b>
        <div className="flex flex-wrap gap-1">
          {banner.par_defaut && <Badge variant="warning">★ Par défaut</Badge>}
          {banner.cadre && <Badge variant="outline">Cadre {FRAME_NAMES[banner.cadre]}</Badge>}
          {collection && banner.victoires !== null && (
            <Badge variant="outline">
              {collection} · {banner.victoires} victoires
            </Badge>
          )}
          {!banner.actif && <Badge variant="outline">Inactif</Badge>}
          {!image && <Badge variant="outline">Sans image</Badge>}
        </div>
        {editing ? (
          <BannerEditor
            form={formOf(banner)}
            collections={collections}
            pending={pending}
            label="Enregistrer"
            onSave={(f) =>
              run(async () => {
                await saveBanner(banner.id, f);
                setEditing(false);
                return `Bandeau « ${f.nom} » enregistré.`;
              })
            }
          />
        ) : (
          <Button size="sm" variant="outline" onClick={() => setEditing(true)}>
            <ICONS.edit />
            Modifier
          </Button>
        )}
        {image && (
          <Button
            size="sm"
            variant="ghost"
            disabled={pending}
            onClick={() => run(() => removeBannerImage(banner.id))}
          >
            <ICONS.remove />
            Retirer l'image
          </Button>
        )}
        <div className="flex gap-2">
          <NativeSelect value={to} onChange={(e) => setTo(e.target.value)}>
            <option value="">🎁 Tous les joueurs</option>
            {players.map((p) => (
              <option key={p.id} value={p.id}>
                {p.pseudo ?? p.id}
              </option>
            ))}
          </NativeSelect>
          <Button
            size="sm"
            disabled={pending}
            onClick={() =>
              run(async () => {
                const n = await giveBanner(banner.id, to ? [to] : players.map((p) => p.id));
                return n
                  ? `${n} joueur(s) ont reçu « ${banner.nom} ».`
                  : 'Rien à faire : le ou les joueurs ont déjà ce bandeau.';
              })
            }
          >
            <ICONS.gifts />
            Offrir
          </Button>
        </div>
        {owners.length > 0 && (
          <div className="flex flex-wrap gap-1">
            {owners.map((o) => (
              <Badge key={o.id} variant="outline">
                {o.pseudo}
                <Button
                  size="icon-xs"
                  variant="ghost"
                  aria-label={`Retirer ce bandeau à ${o.pseudo ?? '?'}`}
                  disabled={pending}
                  onClick={() => run(() => takeBanner(banner.id, o.id))}
                >
                  <ICONS.remove />
                </Button>
              </Badge>
            ))}
          </div>
        )}
        <HoldButton
          size="sm"
          variant="destructive-ghost"
          disabled={pending}
          onConfirm={() =>
            run(async () => {
              await deleteBanner(banner.id);
              return `Bandeau « ${banner.nom} » supprimé : ceux qui l'utilisaient reviennent au bandeau par défaut.`;
            })
          }
        >
          <ICONS.delete />
          Supprimer
        </HoldButton>
      </CardContent>
    </Card>
  );
}
