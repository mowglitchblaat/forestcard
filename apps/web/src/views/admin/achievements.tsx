// Admin · Succès (db 117-succes.sql): the achievements' list is fixed (written in the migrations);
// here each one gets its logo, a square picture on a transparent background. Without one, the site
// shows its counter's icon.

import { useQuery } from '@tanstack/react-query';
import { useRef } from 'react';
import { PageSkeleton } from '@/components/skeletons';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import {
  type AchievementRow,
  achievementAdminKeys,
  COUNTER_ICONS,
  fetchAchievementsAdmin,
  setAchievementImage,
} from '@/data/achievements';
import { fetchMirror, imageKeys, imageUrl } from '@/data/images';
import { ICONS } from '@/lib/icons';
import { AdminError, AdminSection, NoticeView, useAction } from './kit';

export function AchievementsAdmin() {
  const list = useQuery({ queryKey: achievementAdminKeys.all, queryFn: fetchAchievementsAdmin });
  const mirror = useQuery({
    queryKey: imageKeys.mirror,
    queryFn: fetchMirror,
    staleTime: Infinity,
  });
  const action = useAction();
  if (list.error) return <AdminError error={list.error} />;
  if (!list.data) return <PageSkeleton />;
  const images = mirror.data ?? new Set<string>();
  return (
    <AdminSection
      title="Logos des succès"
      description="La liste des succès est fixe ; ici, chacun reçoit son logo : une image carrée sur fond transparent (512 × 512 conseillé). Sans logo, le site montre l'icône de son type."
    >
      <NoticeView notice={action.notice} />
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {list.data.map((a) => (
          <LogoCard
            key={a.cle}
            achievement={a}
            image={a.image ? imageUrl(a.image, images) : null}
            pending={action.pending}
            run={action.run}
          />
        ))}
      </div>
    </AdminSection>
  );
}

function LogoCard({
  achievement: a,
  image,
  pending,
  run,
}: {
  achievement: AchievementRow;
  image: string | null;
  pending: boolean;
  run: (action: () => Promise<string | void>) => void;
}) {
  const file = useRef<HTMLInputElement>(null);
  const Icon = ICONS[COUNTER_ICONS[a.compteur] ?? 'achievements'];
  return (
    <Card>
      <CardContent className="flex flex-col gap-2">
        <div className="flex items-center gap-3">
          <span className="flex size-16 shrink-0 items-center justify-center rounded-full border-2 bg-muted">
            {image ? (
              <img src={image} alt="" className="size-14 object-contain" />
            ) : (
              <Icon className="size-8" />
            )}
          </span>
          <div className="flex flex-col">
            <b>{a.nom}</b>
            <span className="text-sm text-muted-foreground">{a.description}</span>
          </div>
        </div>
        <Input ref={file} type="file" accept="image/*" />
        <div className="flex gap-2">
          <Button
            size="sm"
            disabled={pending}
            onClick={() =>
              run(async () => {
                const f = file.current?.files?.[0];
                if (!f) throw new Error("Choisis d'abord une image.");
                await setAchievementImage(a.cle, f);
                if (file.current) file.current.value = '';
                return `Logo de « ${a.nom} » enregistré.`;
              })
            }
          >
            <ICONS.save />
            Logo
          </Button>
          {image && (
            <Button
              size="sm"
              variant="ghost"
              disabled={pending}
              onClick={() => run(() => setAchievementImage(a.cle, null))}
            >
              <ICONS.remove />
              Retirer
            </Button>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
