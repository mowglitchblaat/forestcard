// Admin · Bandeaux VS (db 115-ecran-vs.sql, 116-ecran-vs-bases.sql): the banners players show on
// the « VS » screen before their combats, and the frames around them. A banner is the default one,
// one everyone has (a collection's base), a reward unlocked by winning with a collection's fighters
// (a number of wins), or a gift (given here, like the card backs). A frame is everyone's (Basique)
// or a reward, given here until the achievements unlock them. Its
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
  fetchFramesAdmin,
  type FrameRow,
  frameKeys,
  giveFrame,
  setFrameCentred,
  setFrameImage,
  takeFrame,
  fetchBannersAdmin,
  giveBanner,
  removeBannerImage,
  saveBanner,
  takeBanner,
  type VsBannerRow,
  vsKeys,
} from '@/data/vs-banners';
import { ICONS } from '@/lib/icons';
import { Framed } from '../vs/framed';
import { AdminError, AdminSection, Choice, Field, NoticeView, useAction } from './kit';

const EMPTY: BannerForm = {
  nom: '',
  couleur: '#1e3a2f',
  collection: null,
  victoires: null,
  pour_tous: false,
  par_defaut: false,
  actif: true,
};

const formOf = (b: VsBannerRow): BannerForm => ({
  nom: b.nom,
  couleur: b.couleur,
  collection: b.basique ? 'basique' : b.collection_id,
  victoires: b.victoires,
  pour_tous: b.pour_tous,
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
        description="L'image : une illustration large (16/9, 1920 × 1080 conseillé) sans texte : l'overlay y écrit le pseudo, le nom du bandeau et les ceintures, en bas du côté du bord. Sans image, il est dessiné dans sa couleur. Pour tous : chaque joueur l'a (les bases de collection). Une récompense de collection se débloque toute seule au nombre de victoires avec les combattants de cette collection ; elle reste cachée tant que la collection n'a aucune carte active."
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

      <FramesAdmin players={players.data} />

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
      <Field label="Image (sans texte)">
        <Input ref={file} type="file" accept="image/*" className="w-60" />
      </Field>
      <Choice>
        <Checkbox checked={f.par_defaut} onChange={(e) => set({ par_defaut: e.target.checked })} />{' '}
        Par défaut (tout le monde)
      </Choice>
      <Choice>
        <Checkbox checked={f.pour_tous} onChange={(e) => set({ pour_tous: e.target.checked })} />{' '}
        Pour tous (bandeau de base)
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
          className={`aspect-video w-full rounded-lg ${image ? 'vs-banner-image' : 'vs-banner'} ${banner.actif ? '' : 'opacity-50'}`}
          style={style}
        />
        <b>{banner.nom}</b>
        <div className="flex flex-wrap gap-1">
          {banner.par_defaut && <Badge variant="warning">★ Par défaut</Badge>}
          {banner.pour_tous && <Badge variant="outline">Pour tous</Badge>}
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

// The frames: everyone's (Basique) and the rewards, given here until the achievements unlock them.
function FramesAdmin({ players }: { players: PlayerRow[] }) {
  const frames = useQuery({ queryKey: frameKeys.admin, queryFn: fetchFramesAdmin });
  const mirror = useQuery({
    queryKey: imageKeys.mirror,
    queryFn: fetchMirror,
    staleTime: Infinity,
  });
  const images = mirror.data ?? new Set<string>();
  const action = useAction();
  if (frames.error) return <AdminError error={frames.error} />;
  if (!frames.data) return null;
  return (
    <AdminSection
      title="Cadres"
      description="Le cadre borde le bandeau sur l'écran VS : une bande de sa couleur en haut et en bas, ou son image (une bande horizontale ornée sur fond transparent, 2048 × 128 conseillé, posée en haut et retournée en bas, ou une pièce centrale posée au milieu de chaque bord) ; certains scintillent. Basique est à tous ; les autres se gagnent avec les succès, et tu peux aussi les offrir ici."
    >
      <NoticeView notice={action.notice} />
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {frames.data.frames.map((f) => (
          <FrameCard
            key={f.cle}
            frame={f}
            image={f.image ? imageUrl(f.image, images) : null}
            bar={f.image_barre ? imageUrl(f.image_barre, images) : null}
            players={players}
            owners={frames.data.owners
              .filter((o) => o.cadre === f.cle)
              .map(
                (o) =>
                  players.find((p) => p.id === o.joueur_id) ?? {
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
    </AdminSection>
  );
}

function FrameCard({
  frame,
  image,
  bar,
  players,
  owners,
  pending,
  run,
}: {
  frame: FrameRow;
  image: string | null;
  bar: string | null;
  players: PlayerRow[];
  owners: PlayerRow[];
  pending: boolean;
  run: (action: () => Promise<string | void>) => void;
}) {
  const [to, setTo] = useState('');
  const file = useRef<HTMLInputElement>(null);
  return (
    <Card>
      <CardContent className="flex flex-col gap-2">
        <b>{frame.nom}</b>
        {frame.couleur && (
          <Framed
            className="aspect-video w-full rounded-lg"
            colour="#1e3a2f"
            image={null}
            frame={{
              couleur: frame.couleur,
              lumiere: frame.lumiere,
              scintille: frame.scintille,
              image: frame.image,
              centree: frame.image_centree,
              barre: frame.image_barre,
            }}
            frameImage={image}
            frameBar={bar}
          />
        )}
        {frame.couleur && (
          <div className="flex flex-col gap-1">
            <Input ref={file} type="file" accept="image/*" />
            <div className="flex gap-2">
              <Button
                size="sm"
                disabled={pending}
                onClick={() =>
                  run(async () => {
                    const f = file.current?.files?.[0];
                    if (!f) throw new Error("Choisis d'abord une image (bande horizontale).");
                    await setFrameImage(frame.cle, f);
                    if (file.current) file.current.value = '';
                    return `Image du cadre ${frame.nom} enregistrée.`;
                  })
                }
              >
                <ICONS.save />
                Image
              </Button>
              {frame.image && (
                <Button
                  size="sm"
                  variant="outline"
                  disabled={pending}
                  onClick={() => run(() => setFrameCentred(frame.cle, !frame.image_centree))}
                >
                  {frame.image_centree ? 'Image : pièce centrale' : 'Image : bande répétée'}
                </Button>
              )}
              {frame.image && (
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={pending}
                  onClick={() => run(() => setFrameImage(frame.cle, null))}
                >
                  <ICONS.remove />
                  Retirer l'image
                </Button>
              )}
            </div>
          </div>
        )}
        {frame.pour_tous ? (
          <Badge variant="outline">À tous</Badge>
        ) : (
          <>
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
                    const n = await giveFrame(frame.cle, to ? [to] : players.map((p) => p.id));
                    return n
                      ? `${n} joueur(s) ont reçu le cadre ${frame.nom}.`
                      : 'Rien à faire : le ou les joueurs ont déjà ce cadre.';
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
                      aria-label={`Retirer ce cadre à ${o.pseudo ?? '?'}`}
                      disabled={pending}
                      onClick={() => run(() => takeFrame(frame.cle, o.id))}
                    >
                      <ICONS.remove />
                    </Button>
                  </Badge>
                ))}
              </div>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}
