-- Natures (décembre 2026, docs/rapports/natures.md ; moteur : mechanics/nature.ts).
--
-- cartes.natures : les natures d'un combattant (leurs clés, 3 au plus), transmises au moteur par
-- _deck_combat. natures : le catalogue créé dans l'admin (nom, icône, couleur de la pastille, proie
-- dans le cycle des rivalités, règles au format du moteur : insensible, sensible, bonus, soins…).
-- La fonction edge le passe au moteur (regles.natures) ; une nature absente du catalogue garde
-- ses règles par défaut (NATURE_DEFAULTS).

alter table public.cartes add column if not exists natures text[] not null default '{}';
alter table public.cartes drop constraint if exists cartes_natures_max;
alter table public.cartes add constraint cartes_natures_max check (cardinality(natures) <= 3);

create table if not exists public.natures (
  cle text primary key,
  nom text not null,
  icone text,
  couleur text,
  proie text,
  regles jsonb not null default '{}'::jsonb,
  ordre int not null default 0,
  actif boolean not null default true
);
alter table public.natures enable row level security;
drop policy if exists natures_lecture on public.natures;
create policy natures_lecture on public.natures for select to anon, authenticated using (true);
drop policy if exists natures_admin on public.natures;
create policy natures_admin on public.natures for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
grant select on public.natures to anon, authenticated, service_role;
grant insert, update, delete on public.natures to authenticated;

insert into public.natures (cle, nom, couleur, proie, regles, ordre) values
  ('machine', 'Machine', '#9ca3af', 'demon', '{"insensible":["saignement","poison","evite_mort"],"sensible":{"explosion":30}}'::jsonb, 1),
  ('bete', 'Bête', '#f59e0b', 'insecte', '{"insensible":["charme"],"sensible":{"poison":20},"controle":15,"rage":{"seuil":30,"ragev":20,"u":"pct","ragetours":2}}'::jsonb, 2),
  ('mort_vivant', 'Mort-vivant', '#8b5cf6', 'senshi', '{"insensible":["malediction","execution","glas"],"soins":-30,"purification":5}'::jsonb, 3),
  ('arme_vivante', 'Arme vivante', '#dc2626', 'chasseur', '{}'::jsonb, 4),
  ('demon', 'Démon', '#b91c1c', 'celeste', '{"insensible":["brulure"],"sensible":{"foudre":20},"bonus":{"vol_de_vie":20},"purification":5}'::jsonb, 5),
  ('celeste', 'Céleste', '#facc15', 'mort_vivant', '{"insensible":["glas"],"sensible":{"poison":20,"saignement":20},"soins":15}'::jsonb, 6),
  ('dragon', 'Dragon', '#ef4444', 'bete', '{"insensible":["brulure"],"sensible":{"critique":30},"bonus":{"souffle":25},"niveaux":{"gel":1}}'::jsonb, 7),
  ('insecte', 'Insecte', '#84cc16', 'sylvestre', '{"insensible":["poison"],"sensible":{"brulure":30},"niveaux":{"gel":1},"passifs":[{"type":"poison","chance":15,"niveau":1,"tours":3}]}'::jsonb, 8),
  ('senshi', 'Senshi', '#db2777', 'objet_anime', '{"insensible":["charme"],"sensible":{"poison":30,"contre":20},"esquive":10}'::jsonb, 9),
  ('golem', 'Golem', '#a16207', 'machine', '{"insensible":["fatigue"],"sensible":{"attaque":-10,"fracture":30},"ultime":1}'::jsonb, 10),
  ('objet_anime', 'Objet animé', '#14b8a6', 'arme_vivante', '{"insensible":["charme"],"sensible":{"saignement":-50,"tranchant":25,"foudre":20}}'::jsonb, 11),
  ('sylvestre', 'Esprit sylvestre', '#22c55e', 'golem', '{"soins":20,"sensible":{"brulure":30}}'::jsonb, 12),
  ('chasseur', 'Chasseur', '#3b82f6', 'dragon', '{"sensible":{"saignement":30,"piege":-20},"pisteur":10,"tours":{"malediction":1}}'::jsonb, 13)

on conflict (cle) do nothing;

create or replace function public._deck_combat(p_joueur uuid)
 returns jsonb
 language sql
 stable security definer
 set search_path to 'public'
as $function$
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', c.id, 'type', c.type, 'nom', c.nom, 'atq', c.atq, 'pv', c.pv,
      'passif', c.passif, 'ultime', c.ultime, 'effet', c.effet, 'collection_id', c.collection_id,
      'formes', c.formes, 'natures', c.natures,
      'image', v.image_path, 'imageCombat', v.image_combat) order by c.id), '[]'::jsonb)
  from public.deck d
  join public.cartes c on c.id = d.carte_id and c.actif
  left join lateral (
    select vc.image_path, vc.image_combat
    from public.variantes_carte vc
    join public.collection_joueur cj on cj.variante_id = vc.id and cj.joueur_id = p_joueur and cj.quantite > 0
    where vc.carte_id = c.id
    order by vc.poids asc, vc.id
    limit 1) v on true
  where d.joueur_id = p_joueur;
$function$;
