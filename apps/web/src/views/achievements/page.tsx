// Succès (db 117-succes.sql): every achievement, by category, with the player's progress and its
// reward (a frame, a special banner, a title). Counted from their launch: everyone started at zero.
// The titles unlocked are chosen here, and show under the pseudo on the « VS » screen; the frames
// and banners are chosen on the Écran VS page.

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { PageSkeleton } from '@/components/skeletons';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import {
  type Achievement,
  achievementKeys,
  CATEGORY_NAMES,
  COUNTER_ICONS,
  chooseTitle,
  fetchAchievements,
} from '@/data/achievements';
import { fetchMirror, imageKeys, imageUrl } from '@/data/images';
import { ICONS } from '@/lib/icons';
import { useSession } from '@/lib/session';

export function AchievementsPage() {
  const session = useSession();
  const client = useQueryClient();
  const list = useQuery({
    queryKey: achievementKeys.mine,
    queryFn: fetchAchievements,
    enabled: !!session,
  });
  const title = useMutation({
    mutationFn: chooseTitle,
    onSuccess: () => client.invalidateQueries({ queryKey: achievementKeys.mine }),
  });

  if (session === null)
    return <p className="text-muted-foreground">Connecte-toi pour voir tes succès.</p>;
  if (list.error)
    return <p role="alert">Succès indisponibles pour le moment : {list.error.message}</p>;
  if (!list.data) return <PageSkeleton />;

  const all = list.data;
  const done = all.filter((a) => a.debloque_le).length;
  const titles = all.filter((a) => a.titre && a.debloque_le);
  const current = all.find((a) => a.titre_actif);
  const groups = (['combat', 'championnat', 'collection'] as const)
    .map((k) => [k, all.filter((a) => a.categorie === k)] as const)
    .filter(([, l]) => l.length > 0);

  return (
    <div className="flex flex-col gap-8">
      <section className="flex flex-col gap-3">
        <p className="text-muted-foreground">
          Les succès débloquent des cosmétiques pour ton{' '}
          <Link to="/ecranvs" className="underline">
            écran VS
          </Link>{' '}
          : des cadres, des bandeaux spéciaux et des titres. Ils comptent depuis leur lancement :
          tout le monde est parti de zéro. Quand tu en débloques un, il est annoncé sur le stream à
          la fin du combat.
        </p>
        <div className="flex flex-col gap-1">
          <b>
            {done} / {all.length} succès débloqués
          </b>
          <Progress value={all.length ? (100 * done) / all.length : 0} />
        </div>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">Mon titre</h2>
        <p className="text-sm text-muted-foreground">
          Il s'affiche sous ton pseudo sur l'écran VS, à la place du nom de ton bandeau.
        </p>
        {titles.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Pas encore de titre : débloque un succès qui en donne un.
          </p>
        ) : (
          <div className="flex flex-wrap gap-2">
            <Button
              variant={current ? 'outline' : 'default'}
              disabled={title.isPending}
              onClick={() => title.mutate(null)}
            >
              Aucun titre
            </Button>
            {titles.map((a) => (
              <Button
                key={a.cle}
                variant={a.titre_actif ? 'default' : 'outline'}
                disabled={title.isPending}
                onClick={() => title.mutate(a.cle)}
              >
                {a.titre_actif && <ICONS.done />}
                {a.titre}
              </Button>
            ))}
          </div>
        )}
        {title.error && (
          <p role="alert" className="text-sm text-destructive">
            {title.error.message}
          </p>
        )}
      </section>

      {groups.map(([k, l]) => (
        <section key={k} className="flex flex-col gap-3">
          <h2 className="text-lg font-semibold">
            {CATEGORY_NAMES[k]} ({l.filter((a) => a.debloque_le).length} / {l.length})
          </h2>
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {l.map((a) => (
              <AchievementCard key={a.cle} achievement={a} />
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

function AchievementCard({ achievement: a }: { achievement: Achievement }) {
  const unlocked = !!a.debloque_le;
  return (
    <Card>
      <CardContent className="flex flex-col gap-2">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-3">
            <AchievementLogo achievement={a} unlocked={unlocked} />
            <b className="leading-tight">{a.nom}</b>
          </div>
          {unlocked && (
            <Badge variant="success">
              <ICONS.done /> {new Date(a.debloque_le!).toLocaleDateString('fr-FR')}
            </Badge>
          )}
        </div>
        <p className="text-sm text-muted-foreground">{a.description}</p>
        {!unlocked && a.seuil > 1 && (
          <span className="flex flex-col gap-1">
            <Progress value={(100 * a.progres) / a.seuil} />
            <span className="text-xs text-muted-foreground">
              {a.progres} / {a.seuil}
            </span>
          </span>
        )}
        {a.recompense && (
          <Badge variant={unlocked ? 'warning' : 'outline'} className="self-start">
            <ICONS.gifts /> {a.recompense}
          </Badge>
        )}
      </CardContent>
    </Card>
  );
}

// Its logo: its image, else its counter's icon, in a round badge; dimmed while locked.
function AchievementLogo({
  achievement: a,
  unlocked,
}: {
  achievement: Achievement;
  unlocked: boolean;
}) {
  const mirror = useQuery({
    queryKey: imageKeys.mirror,
    queryFn: fetchMirror,
    staleTime: Infinity,
  });
  const src = a.image ? imageUrl(a.image, mirror.data ?? new Set<string>()) : null;
  const Icon = ICONS[COUNTER_ICONS[a.compteur] ?? 'achievements'];
  return (
    <span
      className={`flex size-14 shrink-0 items-center justify-center rounded-full border-2 bg-muted ${unlocked ? 'border-primary' : 'opacity-50 grayscale'}`}
    >
      {src ? (
        <img src={src} alt="" className="size-12 object-contain" />
      ) : (
        <Icon className="size-7" />
      )}
    </span>
  );
}
