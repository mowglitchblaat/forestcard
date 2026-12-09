-- Succès (décembre 2026) : des objectifs qui débloquent des cosmétiques de l'écran VS.
--
-- Comptés à partir du lancement (cette migration) : tout le monde part de zéro.
--   - succes : la liste, fixe (écrite ici ; une nouvelle idée passe par une migration). Un succès
--     lit un compteur (compteur) et se débloque à un seuil. Sa récompense : un cadre (cadre), un
--     bandeau spécial (bandeau) et/ou un titre (titre, montré sous le pseudo sur l'écran VS).
--   - succes_compteurs : les compteurs de chaque joueur, tenus à chaque combat par la fonction edge
--     (succes_combat) : l'historique des combats est purgé, il ne peut pas servir à compter.
--       victoires, combats, serie (victoires d'affilée en cours ; un nul ou une défaite la remet à
--       zéro), serie_max, eclair (victoires en 3 tours ou moins, combats simples), coll:<id>
--       (victoires avec au moins un combattant de la collection ; coll:0 : cartes sans collection).
--     Les compteurs du championnat et des tournois se lisent dans regnes et trophees, depuis le
--     lancement (reglages_jeu.succes_lancement) : ceintures (règnes commencés), defenses (leurs
--     défenses), podiums (trophées 1re à 3e place), tournois (trophées de 1re place). Un trophée
--     d'un tournoi dont la fin est encore cachée ne compte qu'au combat suivant (pas de spoil).
--   - joueurs_succes : les succès débloqués. Débloquer donne la récompense : le cadre (joueurs_
--     cadres), le bandeau (joueurs_bandeaux) ; le titre se choisit (joueurs.titre_vs).
-- succes.image : le logo du succès (téléversé dans Admin > Succès ; sans image, le site et l'overlay
-- montrent l'icône de son compteur).
-- succes_combat (rôle service, appelée par l'edge après chaque combat) renvoie, pour chaque côté, les
-- succès débloqués par ce combat : l'overlay les annonce après le combat.

insert into public.reglages_jeu (cle, valeur)
select 'succes_lancement', now()::text
where not exists (select 1 from public.reglages_jeu where cle = 'succes_lancement');

create table if not exists public.succes (
  cle text primary key,
  nom text not null,
  description text not null,
  categorie text not null check (categorie in ('combat', 'championnat', 'collection')),
  compteur text not null check (compteur in ('victoires', 'combats', 'serie', 'eclair', 'collection',
    'ceintures', 'defenses', 'podiums', 'tournois')),
  seuil int not null check (seuil > 0),
  collection_id int references public.collections (id) on delete cascade,
  basique boolean not null default false,
  cadre text references public.cadres_vs (cle) on delete set null,
  bandeau int references public.bandeaux_vs (id) on delete set null,
  titre text,
  image text,
  ordre int not null default 0,
  actif boolean not null default true
);
alter table public.succes enable row level security;
drop policy if exists succes_lecture on public.succes;
create policy succes_lecture on public.succes for select to anon, authenticated using (true);
drop policy if exists succes_admin on public.succes;
create policy succes_admin on public.succes for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
grant select on public.succes to anon, authenticated, service_role;
grant insert, update, delete on public.succes to authenticated;

create table if not exists public.succes_compteurs (
  joueur_id uuid not null references public.joueurs (id) on delete cascade,
  compteur text not null,
  valeur int not null default 0,
  primary key (joueur_id, compteur)
);
alter table public.succes_compteurs enable row level security;
drop policy if exists succes_compteurs_lecture on public.succes_compteurs;
create policy succes_compteurs_lecture on public.succes_compteurs for select to authenticated
  using (joueur_id = auth.uid() or public.is_admin());
grant select on public.succes_compteurs to authenticated;

create table if not exists public.joueurs_succes (
  joueur_id uuid not null references public.joueurs (id) on delete cascade,
  succes text not null references public.succes (cle) on delete cascade,
  debloque_le timestamptz not null default now(),
  primary key (joueur_id, succes)
);
alter table public.joueurs_succes enable row level security;
drop policy if exists joueurs_succes_lecture on public.joueurs_succes;
create policy joueurs_succes_lecture on public.joueurs_succes for select to authenticated
  using (joueur_id = auth.uid() or public.is_admin());
grant select on public.joueurs_succes to authenticated;

alter table public.succes add column if not exists image text;
alter table public.joueurs add column if not exists titre_vs text
  references public.succes (cle) on delete set null;

-- Le lancement des succès : ce qui compte dans regnes et trophees.
create or replace function public._succes_lancement()
 returns timestamptz
 language sql stable security definer set search_path to 'public'
as $$
  select coalesce((select valeur::timestamptz from public.reglages_jeu where cle = 'succes_lancement'), now())
$$;

-- Où en est un joueur pour un succès (sans plafond).
create or replace function public._succes_valeur(p_joueur uuid, p_compteur text, p_collection int,
  p_basique boolean)
 returns int
 language sql stable security definer set search_path to 'public'
as $$
  select case p_compteur
    when 'collection' then coalesce((select valeur from public.succes_compteurs
      where joueur_id = p_joueur and compteur = 'coll:' || case when p_basique then 0 else p_collection end), 0)
    when 'serie' then coalesce((select valeur from public.succes_compteurs
      where joueur_id = p_joueur and compteur = 'serie_max'), 0)
    when 'ceintures' then (select count(*)::int from public.regnes
      where joueur_id = p_joueur and debut >= public._succes_lancement())
    when 'defenses' then (select coalesce(sum(defenses), 0)::int from public.regnes
      where joueur_id = p_joueur and debut >= public._succes_lancement())
    when 'podiums' then (select count(*)::int from public.trophees tr
      where tr.joueur_id = p_joueur and tr.place between 1 and 3 and tr.attribue_le >= public._succes_lancement()
        and (tr.tournoi_id is null or not public.tournoi_fin_cachee(tr.tournoi_id)))
    when 'tournois' then (select count(*)::int from public.trophees tr
      where tr.joueur_id = p_joueur and tr.place = 1 and tr.attribue_le >= public._succes_lancement()
        and (tr.tournoi_id is null or not public.tournoi_fin_cachee(tr.tournoi_id)))
    else coalesce((select valeur from public.succes_compteurs
      where joueur_id = p_joueur and compteur = p_compteur), 0)
  end
$$;

-- La récompense d'un succès, en mots (site, overlay).
create or replace function public._succes_recompense(s public.succes)
 returns text
 language sql stable security definer set search_path to 'public'
as $$
  select nullif(concat_ws(' · ',
    (select 'Cadre ' || c.nom from public.cadres_vs c where c.cle = s.cadre),
    (select 'Bandeau « ' || b.nom || ' »' from public.bandeaux_vs b where b.id = s.bandeau),
    case when s.titre is not null then 'Titre « ' || s.titre || ' »' end), '')
$$;

-- Débloque ce qu'un joueur a atteint (et donne les récompenses) ; renvoie les succès débloqués.
create or replace function public._succes_verifier(p_joueur uuid)
 returns jsonb
 language plpgsql security definer set search_path to 'public'
as $$
declare
  out jsonb := '[]'::jsonb;
  s public.succes;
begin
  for s in
    select * from public.succes x
    where x.actif
      and not exists (select 1 from public.joueurs_succes j where j.joueur_id = p_joueur and j.succes = x.cle)
      and public._succes_valeur(p_joueur, x.compteur, x.collection_id, x.basique) >= x.seuil
    order by x.ordre, x.cle
  loop
    insert into public.joueurs_succes (joueur_id, succes) values (p_joueur, s.cle) on conflict do nothing;
    if s.cadre is not null then
      insert into public.joueurs_cadres (joueur_id, cadre) values (p_joueur, s.cadre) on conflict do nothing;
    end if;
    if s.bandeau is not null then
      insert into public.joueurs_bandeaux (joueur_id, bandeau_id) values (p_joueur, s.bandeau) on conflict do nothing;
    end if;
    out := out || jsonb_build_object('cle', s.cle, 'nom', s.nom, 'description', s.description,
      'compteur', s.compteur, 'image', s.image, 'recompense', public._succes_recompense(s));
  end loop;
  return out;
end $$;

-- Après un combat (fonction edge) : les compteurs des deux joueurs, puis leurs nouveaux succès.
-- p_gagnant : 0, 1 ou null (nul) ; p_cartes : les cartes jouées par côté ([[ids], [ids]]).
create or replace function public.succes_combat(p_joueurs uuid[], p_gagnant int, p_tours int,
  p_mode text, p_cartes jsonb)
 returns jsonb
 language plpgsql security definer set search_path to 'public'
as $$
declare
  res jsonb := '[]'::jsonb;
  i int;
  j uuid;
  gagne boolean;
  col int;
  bump constant text := 'insert into public.succes_compteurs (joueur_id, compteur, valeur) values ($1, $2, 1)
    on conflict (joueur_id, compteur) do update set valeur = public.succes_compteurs.valeur + 1';
begin
  for i in 0..1 loop
    j := p_joueurs[i + 1];
    if j is null or not exists (select 1 from public.joueurs where id = j) then
      res := res || jsonb_build_array('[]'::jsonb);
      continue;
    end if;
    gagne := p_gagnant is not null and p_gagnant = i;
    execute bump using j, 'combats';
    if gagne then
      execute bump using j, 'victoires';
      execute bump using j, 'serie';
      insert into public.succes_compteurs (joueur_id, compteur, valeur)
      select j, 'serie_max', valeur from public.succes_compteurs where joueur_id = j and compteur = 'serie'
      on conflict (joueur_id, compteur) do update
        set valeur = greatest(public.succes_compteurs.valeur, excluded.valeur);
      if p_tours is not null and p_tours <= 3 and p_mode in ('payant', 'quotidien') then
        execute bump using j, 'eclair';
      end if;
      for col in
        select distinct coalesce(c.collection_id, 0) from public.cartes c
        where c.type = 'combattant' and c.id in (
          select (x #>> '{}')::bigint from jsonb_array_elements(coalesce(p_cartes -> i, '[]'::jsonb)) x
          where jsonb_typeof(x) = 'number')
      loop
        execute bump using j, 'coll:' || col;
      end loop;
    else
      update public.succes_compteurs set valeur = 0 where joueur_id = j and compteur = 'serie';
    end if;
    res := res || jsonb_build_array(public._succes_verifier(j));
  end loop;
  return res;
end $$;

-- Les succès d'un joueur (site) : tous, avec sa progression et leur récompense.
create or replace function public.mes_succes()
 returns jsonb
 language sql stable security definer set search_path to 'public'
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
      'cle', s.cle, 'nom', s.nom, 'description', s.description, 'categorie', s.categorie,
      'compteur', s.compteur, 'image', s.image,
      'collection', case when s.basique then 'Basique' else co.nom end,
      'seuil', s.seuil,
      'progres', least(s.seuil, public._succes_valeur(auth.uid(), s.compteur, s.collection_id, s.basique)),
      'debloque_le', js.debloque_le, 'recompense', public._succes_recompense(s), 'titre', s.titre,
      'titre_actif', (j.titre_vs = s.cle))
    order by s.categorie = 'collection', s.categorie, s.ordre, s.cle), '[]'::jsonb)
  from public.succes s
  left join public.collections co on co.id = s.collection_id
  left join public.joueurs_succes js on js.succes = s.cle and js.joueur_id = auth.uid()
  join public.joueurs j on j.id = auth.uid()
  where s.actif
    -- un succès d'une collection pas encore sortie reste caché
    and (s.categorie <> 'collection' or (case when s.basique then 0 else s.collection_id end) in
      (select distinct coalesce(collection_id, 0) from public.cartes where actif))
$$;

create or replace function public.choisir_titre(p_succes text)
 returns void
 language plpgsql security definer set search_path to 'public'
as $$
begin
  if p_succes is not null and not exists (
    select 1 from public.joueurs_succes js join public.succes s on s.cle = js.succes
    where js.joueur_id = auth.uid() and js.succes = p_succes and s.titre is not null
  ) then raise exception 'TITRE_NON_DEBLOQUE'; end if;
  update public.joueurs set titre_vs = p_succes where id = auth.uid();
end $$;

-- L'écran VS (fonction edge) : en plus du bandeau, du cadre et de la vitrine, le titre choisi.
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
         'trophees', public._vitrine_de(j.id),
         'titre', (select s.titre from public.succes s
           join public.joueurs_succes js on js.succes = s.cle and js.joueur_id = j.id
           where s.cle = j.titre_vs and s.actif))), '{}'::jsonb)
  from public.joueurs j where j.id = any (p_joueurs)
$$;

grant execute on function public.mes_succes() to authenticated;
grant execute on function public.choisir_titre(text) to authenticated;
grant execute on function public.succes_combat(uuid[], int, int, text, jsonb) to service_role;
grant execute on function public.bandeaux_vs_de(uuid[]) to service_role;
revoke execute on function public.succes_combat(uuid[], int, int, text, jsonb) from anon, authenticated;
revoke execute on function public.bandeaux_vs_de(uuid[]) from anon, authenticated;
revoke execute on function public._succes_lancement() from anon, authenticated;
revoke execute on function public._succes_valeur(uuid, text, int, boolean) from anon, authenticated;
revoke execute on function public._succes_recompense(public.succes) from anon, authenticated;
revoke execute on function public._succes_verifier(uuid) from anon, authenticated;

-- Les bandeaux spéciaux des maîtres de collection (sans image : l'admin les ajoute ; d'ici là,
-- dessinés dans leur couleur). Ni pour tous, ni par victoires : seul le succès les donne.
insert into public.bandeaux_vs (nom, couleur, collection_id, basique, ordre)
select x.nom || ' — Maître', x.couleur, x.id, x.basique, 5
from (values
    (null::int, true, 'Forêt Enchantée', '#15803d'),
    (1, false, 'Horreurs & Chasseurs', '#7f1d1d'),
    (4, false, 'Stream et Animals', '#7c3aed'),
    (5, false, 'Fondateurs', '#b45309'),
    (6, false, 'Mythe et Fantastique', '#1d4ed8'),
    (7, false, 'Nihon Densetsu', '#be185d'),
    (8, false, 'Mécanique et Technologie', '#0e7490'),
    (10, false, 'Xénoptéra', '#4d7c0f'),
    (11, false, 'Bibliothèque de l''Auteur', '#92400e'),
    (14, false, 'Marionnettia', '#9f1239'),
    (15, false, 'Ferrum', '#c2410c')
  ) as x (id, basique, nom, couleur)
where not exists (select 1 from public.bandeaux_vs b where b.nom = x.nom || ' — Maître');

-- La liste.
insert into public.succes (cle, nom, description, categorie, compteur, seuil, cadre, titre, ordre) values
  ('premieres_armes', 'Premières armes', 'Gagne 10 combats.', 'combat', 'victoires', 10, null, null, 1),
  ('bagarreur', 'Bagarreur', 'Gagne 25 combats.', 'combat', 'victoires', 25, 'bronze', null, 2),
  ('guerrier', 'Guerrier', 'Gagne 100 combats.', 'combat', 'victoires', 100, 'argent', null, 3),
  ('legende', 'Légende', 'Gagne 300 combats.', 'combat', 'victoires', 300, 'or', null, 4),
  ('veteran', 'Vétéran', 'Joue 200 combats.', 'combat', 'combats', 200, null, 'Le Vétéran', 5),
  ('en_feu', 'En feu', 'Gagne 5 combats d''affilée.', 'combat', 'serie', 5, null, 'En feu', 6),
  ('invaincu', 'Invaincu', 'Gagne 10 combats d''affilée.', 'combat', 'serie', 10, null, 'L''Invaincu', 7),
  ('eclair', 'Éclair', 'Gagne un combat en 3 tours ou moins.', 'combat', 'eclair', 1, null, 'L''Éclair', 8),
  ('champion', 'Champion', 'Conquiers une ceinture.', 'championnat', 'ceintures', 1, null, 'Le Champion', 1),
  ('rempart', 'Rempart', 'Défends tes ceintures 5 fois.', 'championnat', 'defenses', 5, null, 'Le Rempart', 2),
  ('medaille', 'Médaillé', 'Monte sur le podium d''un tournoi.', 'championnat', 'podiums', 1, null, 'Le Médaillé', 3),
  ('conquerant', 'Conquérant', 'Gagne un tournoi.', 'championnat', 'tournois', 1, null, 'Le Conquérant', 4)
on conflict (cle) do nothing;

insert into public.succes (cle, nom, description, categorie, compteur, seuil, collection_id, basique, bandeau, ordre)
select 'maitre_' || coalesce(b.collection_id, 0), 'Maître : ' || replace(b.nom, ' — Maître', ''),
  'Gagne 50 combats avec des combattants ' || case when b.basique then 'sans collection (Forêt Enchantée)'
    else 'de ' || replace(b.nom, ' — Maître', '') end || '.',
  'collection', 'collection', 50, b.collection_id, b.basique, b.id, coalesce(b.collection_id, 0)
from public.bandeaux_vs b
where b.nom like '% — Maître'
on conflict (cle) do nothing;
