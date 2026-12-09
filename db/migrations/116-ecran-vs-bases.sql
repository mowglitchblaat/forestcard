-- Écran VS : des bases pour tous, le reste à débloquer (décembre 2026, après 115-ecran-vs.sql).
--
-- 115 débloquait les paliers Bronze, Argent, Or de chaque collection au nombre de victoires depuis le
-- début du jeu : trop généreux (des joueurs en avaient 25 d'un coup). Désormais :
--   - bandeaux : un bandeau de base par collection, donné à tous (pour_tous) ; les paliers sont
--     retirés. Le déblocage par victoires (victoires) reste possible pour de futurs bandeaux ;
--   - cadres : séparés des bandeaux. Le joueur choisit son bandeau et son cadre. Le cadre Basique est
--     à tous ; Bronze, Argent, Or existent mais ne se débloquent pas encore (l'admin peut les offrir) :
--     ils serviront de récompenses (succès).
-- cadres_vs : les cadres (cle : 'basique', 'bronze', 'argent', 'or' ; l'overlay dessine ces clés).
-- joueurs_cadres : les cadres reçus. joueurs.cadre_vs : le cadre choisi (null : Basique).

alter table public.bandeaux_vs add column if not exists pour_tous boolean not null default false;

create table if not exists public.cadres_vs (
  cle text primary key,
  nom text not null,
  pour_tous boolean not null default false,
  ordre int not null default 0,
  actif boolean not null default true
);
alter table public.cadres_vs enable row level security;
drop policy if exists cadres_vs_lecture on public.cadres_vs;
create policy cadres_vs_lecture on public.cadres_vs for select to anon, authenticated using (true);
drop policy if exists cadres_vs_admin on public.cadres_vs;
create policy cadres_vs_admin on public.cadres_vs for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
grant select on public.cadres_vs to anon, authenticated, service_role;
grant insert, update, delete on public.cadres_vs to authenticated;

insert into public.cadres_vs (cle, nom, pour_tous, ordre) values
  ('basique', 'Basique', true, 0),
  ('bronze', 'Bronze', false, 1),
  ('argent', 'Argent', false, 2),
  ('or', 'Or', false, 3)
on conflict (cle) do nothing;

create table if not exists public.joueurs_cadres (
  joueur_id uuid not null references public.joueurs (id) on delete cascade,
  cadre text not null references public.cadres_vs (cle) on delete cascade,
  recu_le timestamptz not null default now(),
  primary key (joueur_id, cadre)
);
alter table public.joueurs_cadres enable row level security;
drop policy if exists joueurs_cadres_lecture on public.joueurs_cadres;
create policy joueurs_cadres_lecture on public.joueurs_cadres for select to authenticated
  using (joueur_id = auth.uid() or public.is_admin());
drop policy if exists joueurs_cadres_admin on public.joueurs_cadres;
create policy joueurs_cadres_admin on public.joueurs_cadres for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
grant select, insert, delete on public.joueurs_cadres to authenticated;
grant select on public.joueurs_cadres to service_role;

alter table public.joueurs add column if not exists cadre_vs text
  references public.cadres_vs (cle) on delete set null;

-- Les paliers de 115 (le cadre venait du bandeau) : retirés.
update public.joueurs set bandeau_vs = null
  where bandeau_vs in (select id from public.bandeaux_vs where victoires is not null and not exists (
    select 1 from public.joueurs_bandeaux x where x.bandeau_id = bandeaux_vs.id));
delete from public.bandeaux_vs b
  where b.victoires is not null and b.nom ~ ' — (Bronze|Argent|Or)$'
    and not exists (select 1 from public.joueurs_bandeaux x where x.bandeau_id = b.id);

-- Les bandeaux qu'un joueur voit, avec sa progression (sans cadre : il est choisi à part). Un bandeau
-- lié à une collection pas encore sortie reste caché ; un bandeau offert ne se voit que reçu.
drop function if exists public._bandeaux_de(uuid);
create function public._bandeaux_de(p_joueur uuid)
 returns table (id int, nom text, image text, couleur text, collection text, palier int,
   progres int, debloque boolean, offert boolean, par_defaut boolean, pour_tous boolean, ordre int)
 language sql stable security definer set search_path to 'public'
as $$
  with v as (select * from public._victoires_collections(p_joueur)),
  sorties as (select distinct coalesce(collection_id, 0) as col from public.cartes where actif),
  recus as (select bandeau_id from public.joueurs_bandeaux where joueur_id = p_joueur)
  select b.id, b.nom, b.image, b.couleur,
    case when b.basique then 'Basique' else co.nom end,
    b.victoires,
    case when b.victoires is null then null
      else least(b.victoires, coalesce((select v.victoires from v
        where v.collection = case when b.basique then 0 else b.collection_id end), 0)) end,
    b.par_defaut or b.pour_tous or b.id in (select bandeau_id from recus)
      or (b.victoires is not null and coalesce((select v.victoires from v
        where v.collection = case when b.basique then 0 else b.collection_id end), 0) >= b.victoires),
    b.id in (select bandeau_id from recus),
    b.par_defaut, b.pour_tous, b.ordre
  from public.bandeaux_vs b
  left join public.collections co on co.id = b.collection_id
  where b.actif
    and (b.par_defaut or b.id in (select bandeau_id from recus)
      or ((b.pour_tous or b.victoires is not null) and (
        (b.collection_id is null and not b.basique)
        or (case when b.basique then 0 else b.collection_id end) in (select col from sorties))))
$$;
revoke execute on function public._bandeaux_de(uuid) from anon, authenticated;

create or replace function public.mes_bandeaux()
 returns jsonb
 language sql stable security definer set search_path to 'public'
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', b.id, 'nom', b.nom, 'image', b.image, 'couleur', b.couleur,
      'collection', b.collection,
      'palier', b.palier, 'progres', b.progres, 'debloque', b.debloque, 'offert', b.offert,
      'par_defaut', b.par_defaut, 'pour_tous', b.pour_tous, 'actif', (j.bandeau_vs = b.id))
    order by b.par_defaut desc, b.collection nulls first, b.palier nulls first, b.ordre, b.nom), '[]'::jsonb)
  from public._bandeaux_de(auth.uid()) b
  join public.joueurs j on j.id = auth.uid()
$$;

-- Les cadres d'un joueur : tous, débloqués ou non (les verrouillés annoncent les récompenses).
create or replace function public._cadre_de(p_joueur uuid)
 returns text
 language sql stable security definer set search_path to 'public'
as $$
  select c.cle from public.joueurs j join public.cadres_vs c on c.cle = j.cadre_vs
  where j.id = p_joueur and c.actif and (c.pour_tous or exists (
    select 1 from public.joueurs_cadres x where x.joueur_id = p_joueur and x.cadre = c.cle))
$$;
revoke execute on function public._cadre_de(uuid) from anon, authenticated;

create or replace function public.mes_cadres()
 returns jsonb
 language sql stable security definer set search_path to 'public'
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
      'cle', c.cle, 'nom', c.nom,
      'debloque', c.pour_tous or exists (
        select 1 from public.joueurs_cadres x where x.joueur_id = auth.uid() and x.cadre = c.cle),
      'actif', coalesce(public._cadre_de(auth.uid()), 'basique') = c.cle)
    order by c.ordre, c.cle), '[]'::jsonb)
  from public.cadres_vs c where c.actif
$$;

create or replace function public.choisir_cadre(p_cadre text)
 returns void
 language plpgsql security definer set search_path to 'public'
as $$
begin
  if p_cadre is not null and not exists (
    select 1 from public.cadres_vs c where c.cle = p_cadre and c.actif and (c.pour_tous or exists (
      select 1 from public.joueurs_cadres x where x.joueur_id = auth.uid() and x.cadre = c.cle))
  ) then raise exception 'CADRE_NON_DEBLOQUE'; end if;
  update public.joueurs set cadre_vs = p_cadre where id = auth.uid();
end $$;

-- Pour la fonction edge : le bandeau, le cadre (choisi et débloqué, sinon Basique) et la vitrine.
create or replace function public.bandeaux_vs_de(p_joueurs uuid[])
 returns jsonb
 language sql stable security definer set search_path to 'public'
as $$
  select coalesce(jsonb_object_agg(j.id, coalesce((
    select jsonb_build_object('nom', b.nom, 'image', b.image, 'couleur', b.couleur)
    from public.bandeaux_vs b
    where b.actif and (
      (b.id = j.bandeau_vs and exists (select 1 from public._bandeaux_de(j.id) x where x.id = b.id and x.debloque))
      or (b.par_defaut and not exists (select 1 from public._bandeaux_de(j.id) x
        where x.id = j.bandeau_vs and x.debloque)))
    order by (b.id = j.bandeau_vs) desc, b.ordre limit 1), '{}'::jsonb)
    || jsonb_build_object('cadre', coalesce(public._cadre_de(j.id), 'basique'),
         'trophees', public._vitrine_de(j.id))), '{}'::jsonb)
  from public.joueurs j where j.id = any (p_joueurs)
$$;

grant execute on function public.mes_bandeaux() to authenticated;
grant execute on function public.mes_cadres() to authenticated;
grant execute on function public.choisir_cadre(text) to authenticated;
grant execute on function public.bandeaux_vs_de(uuid[]) to service_role;
revoke execute on function public.bandeaux_vs_de(uuid[]) from anon, authenticated;

alter table public.bandeaux_vs drop column if exists cadre;

-- Un bandeau de base par collection, à tous (les illustrations du lore quand la collection en a une).
insert into public.bandeaux_vs (nom, couleur, image, collection_id, basique, pour_tous, ordre)
select x.nom, x.couleur, x.image, x.id, x.basique, true, 1
from (values
    (null::int, true, 'Forêt Enchantée', '#15803d', 'lore/17a3900a-6a16-4369-b017-635ee9dae4de.webp'),
    (1, false, 'Horreurs & Chasseurs', '#7f1d1d', 'lore/0c85a79f-5c0e-4577-b98d-670397d9df69.webp'),
    (4, false, 'Stream et Animals', '#7c3aed', null),
    (5, false, 'Fondateurs', '#b45309', null),
    (6, false, 'Mythe et Fantastique', '#1d4ed8', null),
    (7, false, 'Nihon Densetsu', '#be185d', null),
    (8, false, 'Mécanique et Technologie', '#0e7490', 'lore/7714fb70-deab-4cee-b71d-30568b374644.webp'),
    (10, false, 'Xénoptéra', '#4d7c0f', 'lore/b906fd01-24e9-4e3a-b634-80c6105b167d.webp'),
    (11, false, 'Bibliothèque de l''Auteur', '#92400e', 'lore/af9f230a-edb6-4b3a-ad24-d67c0972d33f.webp'),
    (14, false, 'Marionnettia', '#9f1239', 'lore/c79b5324-fddb-4b8a-a0fc-91d410219310.webp'),
    (15, false, 'Ferrum', '#c2410c', null)
  ) as x (id, basique, nom, couleur, image)
where not exists (
  select 1 from public.bandeaux_vs b
  where b.pour_tous and b.basique = x.basique and b.collection_id is not distinct from x.id
);
