-- Écran VS personnalisable (décembre 2026, overlay : packages/overlay-3d/src/scenes/versus.ts).
--
-- Au début d'un combat, l'overlay montre un écran « VS » : un bandeau par joueur, avec son pseudo,
-- les ceintures qu'il détient (leur image) et le bandeau qu'il a choisi. Les cartes n'y sont pas
-- (pas de spoil avant leur retournement).
--
-- bandeaux_vs : les bandeaux, créés dans l'admin (nom, image sans texte, couleur de repli).
--   - par_defaut : tout le monde l'a ;
--   - collection_id / basique + victoires : une récompense, débloquée par le nombre de victoires
--     avec les combattants de cette collection (stats_cartes) ; basique : les cartes sans collection ;
--   - sinon : offert par le streamer (joueurs_bandeaux), comme les dos de cartes.
--   Un bandeau d'une collection qui n'a encore aucune carte active n'est jamais montré aux joueurs
--   (les collections pas encore sorties restent une surprise).
--   - cadre : le liseré du palier d'une récompense ('bronze', 'argent', 'or' ; null : aucun) ;
--     l'or brille (étincelles dans l'overlay).
-- joueurs.bandeau_vs : le bandeau choisi (null : le bandeau par défaut).
-- joueurs.vitrine_vs : les trophées de tournoi montrés sur le bandeau (3 au plus, ids de
--   `trophees`) ; null : les meilleurs (podiums d'abord, puis les écharpes, les plus récents).

create table if not exists public.bandeaux_vs (
  id serial primary key,
  nom text not null,
  image text,
  couleur text not null default '#64748b',
  collection_id int references public.collections (id) on delete cascade,
  basique boolean not null default false,
  victoires int check (victoires is null or victoires > 0),
  cadre text check (cadre in ('bronze', 'argent', 'or')),
  par_defaut boolean not null default false,
  ordre int not null default 0,
  actif boolean not null default true,
  cree_le timestamptz not null default now()
);
alter table public.bandeaux_vs enable row level security;
drop policy if exists bandeaux_vs_lecture on public.bandeaux_vs;
create policy bandeaux_vs_lecture on public.bandeaux_vs for select to anon, authenticated using (true);
drop policy if exists bandeaux_vs_admin on public.bandeaux_vs;
create policy bandeaux_vs_admin on public.bandeaux_vs for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
grant select on public.bandeaux_vs to anon, authenticated, service_role;
grant insert, update, delete on public.bandeaux_vs to authenticated;
grant usage, select on sequence public.bandeaux_vs_id_seq to authenticated;

create table if not exists public.joueurs_bandeaux (
  joueur_id uuid not null references public.joueurs (id) on delete cascade,
  bandeau_id int not null references public.bandeaux_vs (id) on delete cascade,
  recu_le timestamptz not null default now(),
  primary key (joueur_id, bandeau_id)
);
alter table public.joueurs_bandeaux enable row level security;
drop policy if exists joueurs_bandeaux_lecture on public.joueurs_bandeaux;
create policy joueurs_bandeaux_lecture on public.joueurs_bandeaux for select to authenticated
  using (joueur_id = auth.uid() or public.is_admin());
drop policy if exists joueurs_bandeaux_admin on public.joueurs_bandeaux;
create policy joueurs_bandeaux_admin on public.joueurs_bandeaux for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
grant select, insert, delete on public.joueurs_bandeaux to authenticated;
grant select on public.joueurs_bandeaux to service_role;

alter table public.bandeaux_vs add column if not exists cadre text
  check (cadre in ('bronze', 'argent', 'or'));
alter table public.joueurs add column if not exists bandeau_vs int
  references public.bandeaux_vs (id) on delete set null;
alter table public.joueurs add column if not exists vitrine_vs bigint[];

-- Les victoires d'un joueur par collection (0 : Basique, les cartes sans collection).
create or replace function public._victoires_collections(p_joueur uuid)
 returns table (collection int, victoires int)
 language sql stable security definer set search_path to 'public'
as $$
  select coalesce(c.collection_id, 0), coalesce(sum(s.victoires), 0)::int
  from public.stats_cartes s join public.cartes c on c.id = s.carte_id
  where s.joueur_id = p_joueur
  group by 1
$$;

-- Les bandeaux qu'un joueur voit (débloqués ou à débloquer), avec sa progression.
create or replace function public._bandeaux_de(p_joueur uuid)
 returns table (id int, nom text, image text, couleur text, cadre text, collection text, palier int,
   progres int, debloque boolean, offert boolean, par_defaut boolean, ordre int)
 language sql stable security definer set search_path to 'public'
as $$
  with v as (select * from public._victoires_collections(p_joueur)),
  sorties as (select distinct coalesce(collection_id, 0) as col from public.cartes where actif)
  select b.id, b.nom, b.image, b.couleur, b.cadre,
    case when b.basique then 'Basique' else co.nom end,
    b.victoires,
    case when b.victoires is null then null
      else least(b.victoires, coalesce((select v.victoires from v
        where v.collection = case when b.basique then 0 else b.collection_id end), 0)) end,
    b.par_defaut
      or exists (select 1 from public.joueurs_bandeaux x where x.joueur_id = p_joueur and x.bandeau_id = b.id)
      or (b.victoires is not null and coalesce((select v.victoires from v
        where v.collection = case when b.basique then 0 else b.collection_id end), 0) >= b.victoires),
    exists (select 1 from public.joueurs_bandeaux x where x.joueur_id = p_joueur and x.bandeau_id = b.id),
    b.par_defaut, b.ordre
  from public.bandeaux_vs b
  left join public.collections co on co.id = b.collection_id
  where b.actif
    -- une récompense de collection pas encore sortie reste cachée ; un bandeau offert ne se voit
    -- que s'il a été reçu
    and (b.par_defaut
      or (b.victoires is not null and (case when b.basique then 0 else b.collection_id end) in (select col from sorties))
      or exists (select 1 from public.joueurs_bandeaux x where x.joueur_id = p_joueur and x.bandeau_id = b.id))
$$;

create or replace function public.mes_bandeaux()
 returns jsonb
 language sql stable security definer set search_path to 'public'
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', b.id, 'nom', b.nom, 'image', b.image, 'couleur', b.couleur, 'cadre', b.cadre,
      'collection', b.collection,
      'palier', b.palier, 'progres', b.progres, 'debloque', b.debloque, 'offert', b.offert,
      'par_defaut', b.par_defaut, 'actif', (j.bandeau_vs = b.id))
    order by b.par_defaut desc, b.collection nulls first, b.palier nulls first, b.ordre, b.nom), '[]'::jsonb)
  from public._bandeaux_de(auth.uid()) b
  join public.joueurs j on j.id = auth.uid()
$$;

create or replace function public.choisir_bandeau(p_bandeau int)
 returns void
 language plpgsql security definer set search_path to 'public'
as $$
begin
  if p_bandeau is not null and not exists (
    select 1 from public._bandeaux_de(auth.uid()) b where b.id = p_bandeau and b.debloque
  ) then raise exception 'BANDEAU_NON_DEBLOQUE'; end if;
  update public.joueurs set bandeau_vs = p_bandeau where id = auth.uid();
end $$;

-- Les trophées montrés sur le bandeau d'un joueur : ceux qu'il a choisis (dans son ordre), sinon ses
-- meilleurs ; 3 au plus. Un trophée d'un tournoi dont la fin est encore cachée n'y est pas (pas de
-- spoil, comme trophees_joueur).
create or replace function public._vitrine_de(p_joueur uuid)
 returns jsonb
 language sql stable security definer set search_path to 'public'
as $$
  with mes as (
    select tr.*, array_position(j.vitrine_vs, tr.id) as rang
    from public.trophees tr join public.joueurs j on j.id = tr.joueur_id
    where tr.joueur_id = p_joueur
      and (tr.tournoi_id is null or not public.tournoi_fin_cachee(tr.tournoi_id))
      and (j.vitrine_vs is null or tr.id = any (j.vitrine_vs))
  ), trois as (
    select * from mes order by rang nulls last, place = 0, place, attribue_le desc limit 3
  )
  select coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'image', t.image, 'place', t.place, 'nom', t.nom)
    order by t.rang nulls last, t.place = 0, t.place, t.attribue_le desc), '[]'::jsonb)
  from trois t
$$;

create or replace function public.choisir_vitrine(p_trophees bigint[])
 returns void
 language plpgsql security definer set search_path to 'public'
as $$
begin
  if p_trophees is not null and (cardinality(p_trophees) > 3 or exists (
    select 1 from unnest(p_trophees) x (id)
    where not exists (select 1 from public.trophees tr where tr.id = x.id and tr.joueur_id = auth.uid())
  )) then raise exception 'VITRINE_INVALIDE'; end if;
  update public.joueurs set vitrine_vs = nullif(p_trophees, '{}') where id = auth.uid();
end $$;

-- Pour la fonction edge (rôle service) : le bandeau de chaque joueur d'un combat (le sien s'il est
-- encore débloqué, sinon le bandeau par défaut) et les trophées de sa vitrine.
create or replace function public.bandeaux_vs_de(p_joueurs uuid[])
 returns jsonb
 language sql stable security definer set search_path to 'public'
as $$
  select coalesce(jsonb_object_agg(j.id, coalesce((
    select jsonb_build_object('nom', b.nom, 'image', b.image, 'couleur', b.couleur, 'cadre', b.cadre)
    from public.bandeaux_vs b
    where b.actif and (
      (b.id = j.bandeau_vs and exists (select 1 from public._bandeaux_de(j.id) x where x.id = b.id and x.debloque))
      or (b.par_defaut and not exists (select 1 from public._bandeaux_de(j.id) x
        where x.id = j.bandeau_vs and x.debloque)))
    order by (b.id = j.bandeau_vs) desc, b.ordre limit 1), '{}'::jsonb)
    || jsonb_build_object('trophees', public._vitrine_de(j.id))), '{}'::jsonb)
  from public.joueurs j where j.id = any (p_joueurs)
$$;

grant execute on function public.mes_bandeaux() to authenticated;
grant execute on function public.choisir_bandeau(int) to authenticated;
grant execute on function public.choisir_vitrine(bigint[]) to authenticated;
grant execute on function public.bandeaux_vs_de(uuid[]) to service_role;
revoke execute on function public._victoires_collections(uuid) from anon, authenticated;
revoke execute on function public._bandeaux_de(uuid) from anon, authenticated;
revoke execute on function public._vitrine_de(uuid) from anon, authenticated;
revoke execute on function public.bandeaux_vs_de(uuid[]) from anon, authenticated;

-- Les premiers bandeaux : un par défaut, et trois paliers par collection (25, 100, 300 victoires :
-- cadres bronze, argent, or). Les images : les illustrations du lore (chapitres, `lore/` du stockage)
-- pour les collections qui en ont une ; les autres sont dessinées dans leur couleur en attendant la
-- leur (Admin > Bandeaux VS).
insert into public.bandeaux_vs (nom, couleur, image, par_defaut, ordre)
select 'Forêt Card', '#1e3a2f', 'lore/17a3900a-6a16-4369-b017-635ee9dae4de.webp', true, 0
where not exists (select 1 from public.bandeaux_vs where par_defaut);

insert into public.bandeaux_vs (nom, couleur, image, collection_id, basique, victoires, cadre, ordre)
select x.nom || ' — ' || t.rang, x.couleur, x.image, x.id, x.basique, t.seuil, t.cadre, t.ordre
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
cross join (values ('Bronze', 25, 'bronze', 1), ('Argent', 100, 'argent', 2), ('Or', 300, 'or', 3))
  as t (rang, seuil, cadre, ordre)
where not exists (
  select 1 from public.bandeaux_vs b
  where b.victoires = t.seuil and b.basique = x.basique and b.collection_id is not distinct from x.id
);
