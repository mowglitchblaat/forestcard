-- Cadres spéciaux (décembre 2026, après 117-succes.sql).
--
-- Un cadre a désormais son style (cadres_vs) : couleur (la bande de métal), lumiere (le filet clair
-- dessus), scintille (des étincelles montent le long des bords), et une image facultative : une bande
-- horizontale ornée, sur fond transparent (2048 × 128 conseillé), posée en haut et en bas du bandeau
-- à la place de la bande de couleur. L'admin la téléverse (Admin > Bandeaux VS, Cadres).
-- image_centree : l'image n'est pas une bande qui se répète mais une pièce centrale (des dragons,
-- une couronne) : posée au milieu du bord ; image_barre, une tranche de sa barre (rails, cœur), est
-- répétée de chaque côté pour la prolonger jusqu'au bout du bord (sans elle, une barre de la couleur
-- du cadre).
-- Les premières images (décembre 2026) sont servies par le site (assets/cadres/vs/), d'où leur
-- adresse complète ; celles téléversées ensuite vont dans le stockage.
-- Les nouveaux cadres sont les récompenses de succès difficiles.
-- Collection (remplace les « Maître » de 117, 50 victoires avec une collection) : ce qui compte,
-- c'est ce qu'on possède, chaque version d'une carte active (Standard, FULLEP, FULLEG, éditions)
-- comptant à part. Compteurs :
--   cartes : les versions différentes possédées (paliers 40, 100, 150) ;
--   complete : les versions d'une collection possédées ; débloqué quand on les a toutes ;
--   completes : les collections complètes ;
--   tout : toutes les versions possédées ; débloqué quand on les a toutes.
-- Pour complete et tout, le seuil suit le jeu (le nombre de versions actives) : il bouge quand des
-- cartes arrivent. Ces succès sont donc « révocables » (succes.revocable) : quand on ne les remplit
-- plus, ils sont retirés, avec leur récompense, jusqu'à ce qu'on les remplisse de nouveau.
-- La vérification se fait après chaque combat (edge) et à l'ouverture de l'onglet Succès
-- (verifier_mes_succes), puisque la collection change aussi hors des combats.
-- bandeaux_vs_de envoie en plus « cadre_style » (couleur, lumiere, scintille, image) à l'overlay.

alter table public.cadres_vs add column if not exists couleur text;
alter table public.cadres_vs add column if not exists lumiere text;
alter table public.cadres_vs add column if not exists scintille boolean not null default false;
alter table public.cadres_vs add column if not exists image text;
alter table public.cadres_vs add column if not exists image_centree boolean not null default false;
alter table public.cadres_vs add column if not exists image_barre text;

update public.cadres_vs set couleur = '#b06a2c', lumiere = '#f2b27a' where cle = 'bronze' and couleur is null;
update public.cadres_vs set couleur = '#aeb8c6', lumiere = '#ffffff' where cle = 'argent' and couleur is null;
update public.cadres_vs set couleur = '#e0a612', lumiere = '#fff1a8', scintille = true where cle = 'or' and couleur is null;

insert into public.cadres_vs (cle, nom, couleur, lumiere, scintille, ordre) values
  ('tempete', 'Tempête', '#0ea5e9', '#e0f2fe', false, 10),
  ('brasier', 'Brasier', '#ea580c', '#fde047', true, 11),
  ('marathon', 'Marathonien', '#64748b', '#f1f5f9', false, 12),
  ('royal', 'Royal', '#7c3aed', '#e9d5ff', true, 13),
  ('grand_maitre', 'Grand Maître', '#059669', '#d1fae5', true, 14),
  ('legendaire', 'Légendaire', '#dc2626', '#fde68a', true, 15),
  ('diamant', 'Diamant', '#22d3ee', '#ffffff', true, 16)
on conflict (cle) do nothing;

update public.cadres_vs c set image = 'https://mowglitchblaat.github.io/forestcard/cadres/vs/' || c.cle || '.webp',
  image_centree = c.cle in ('royal', 'legendaire', 'grand_maitre'),
  image_barre = case when c.cle in ('royal', 'legendaire', 'grand_maitre')
    then 'https://mowglitchblaat.github.io/forestcard/cadres/vs/' || c.cle || '-barre.webp' end
where c.image is null and c.cle in ('bronze', 'argent', 'or', 'tempete', 'brasier', 'marathon', 'royal',
  'legendaire', 'grand_maitre');

-- ── Collection : ce qu'on possède ──

alter table public.succes add column if not exists revocable boolean not null default false;
alter table public.succes drop constraint if exists succes_compteur_check;
alter table public.succes add constraint succes_compteur_check check (compteur in ('victoires', 'combats',
  'serie', 'eclair', 'collection', 'ceintures', 'defenses', 'podiums', 'tournois', 'maitres', 'cartes',
  'complete', 'completes', 'tout'));

-- Les cadres du joueur (site) : avec leur style.
create or replace function public.mes_cadres()
 returns jsonb
 language sql stable security definer set search_path to 'public'
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
      'cle', c.cle, 'nom', c.nom, 'couleur', c.couleur, 'lumiere', c.lumiere,
      'scintille', c.scintille, 'image', c.image, 'centree', c.image_centree,
      'barre', c.image_barre,
      'debloque', c.pour_tous or exists (
        select 1 from public.joueurs_cadres x where x.joueur_id = auth.uid() and x.cadre = c.cle),
      'actif', coalesce(public._cadre_de(auth.uid()), 'basique') = c.cle,
      'succes', (select s.nom from public.succes s where s.cadre = c.cle and s.actif limit 1))
    order by c.ordre, c.cle), '[]'::jsonb)
  from public.cadres_vs c where c.actif
$$;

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
         'cadre_style', (select jsonb_build_object('couleur', c.couleur, 'lumiere', c.lumiere,
             'scintille', c.scintille, 'image', c.image, 'centree', c.image_centree,
             'barre', c.image_barre)
           from public.cadres_vs c where c.cle = public._cadre_de(j.id) and c.couleur is not null),
         'trophees', public._vitrine_de(j.id),
         'titre', (select s.titre from public.succes s
           join public.joueurs_succes js on js.succes = s.cle and js.joueur_id = j.id
           where s.cle = j.titre_vs and s.actif))), '{}'::jsonb)
  from public.joueurs j where j.id = any (p_joueurs)
$$;
grant execute on function public.bandeaux_vs_de(uuid[]) to service_role;
revoke execute on function public.bandeaux_vs_de(uuid[]) from anon, authenticated;

-- Les succès difficiles, un cadre exclusif chacun.
insert into public.succes (cle, nom, description, categorie, compteur, seuil, cadre, titre, ordre) values
  ('tempete', 'Tempête', 'Gagne 10 combats en 3 tours ou moins.', 'combat', 'eclair', 10, 'tempete', null, 9),
  ('brasier', 'Brasier', 'Gagne 20 combats d''affilée.', 'combat', 'serie', 20, 'brasier', 'L''Inarrêtable', 10),
  ('marathon', 'Marathonien', 'Joue 1 000 combats.', 'combat', 'combats', 1000, 'marathon', null, 11),
  ('diamant', 'Diamant', 'Gagne 1 000 combats.', 'combat', 'victoires', 1000, 'diamant', 'L''Immortel', 12),
  ('royal', 'Royal', 'Défends tes ceintures 25 fois.', 'championnat', 'defenses', 25, 'royal', 'Le Souverain', 5),
  ('legendaire', 'Légendaire', 'Gagne 3 tournois.', 'championnat', 'tournois', 3, 'legendaire', 'Le Légendaire', 6),
  ('grand_maitre', 'Grand Maître', 'Complète 5 collections (retiré si tu n''en as plus 5 complètes).',
    'collection', 'completes', 5, 'grand_maitre', 'Le Grand Maître', 100)
on conflict (cle) do nothing;

-- Le profil d'un joueur (site, visible par tous) : son bandeau VS en bannière, avec son cadre, sa
-- vitrine et son titre (ce que l'écran VS montre avant ses combats).
create or replace function public.profil_vs(p_joueur uuid)
 returns jsonb
 language sql stable security definer set search_path to 'public'
as $$
  select public.bandeaux_vs_de(array[p_joueur]) -> p_joueur::text
$$;
grant execute on function public.profil_vs(uuid) to anon, authenticated;



-- Les versions (variantes) des cartes actives, avec leur collection (0 : sans collection).
create or replace function public._versions_actives()
 returns table (variante_id bigint, collection int)
 language sql stable security definer set search_path to 'public'
as $$
  select v.id::bigint, coalesce(c.collection_id, 0) from public.variantes_carte v
  join public.cartes c on c.id = v.carte_id where c.actif
$$;

-- Ce qu'un joueur possède de chaque collection : versions possédées, versions en tout.
create or replace function public._collections_de(p_joueur uuid)
 returns table (collection int, possede int, total int)
 language sql stable security definer set search_path to 'public'
as $$
  select va.collection,
    count(*) filter (where exists (select 1 from public.collection_joueur cj
      where cj.joueur_id = p_joueur and cj.variante_id = va.variante_id and cj.quantite > 0))::int,
    count(*)::int
  from public._versions_actives() va group by va.collection
$$;

-- Le seuil d'un succès : fixe, sauf pour complete et tout (le nombre de versions actives).
create or replace function public._succes_seuil(p_compteur text, p_seuil int, p_collection int, p_basique boolean)
 returns int
 language sql stable security definer set search_path to 'public'
as $$
  select case p_compteur
    when 'complete' then coalesce((select count(*)::int from public._versions_actives() va
      where va.collection = case when p_basique then 0 else p_collection end), 0)
    when 'tout' then (select count(*)::int from public._versions_actives())
    else p_seuil end
$$;

create or replace function public._succes_valeur(p_joueur uuid, p_compteur text, p_collection int,
  p_basique boolean)
 returns int
 language sql stable security definer set search_path to 'public'
as $$
  select case p_compteur
    when 'cartes' then (select coalesce(sum(possede), 0)::int from public._collections_de(p_joueur))
    when 'tout' then (select coalesce(sum(possede), 0)::int from public._collections_de(p_joueur))
    when 'complete' then coalesce((select possede from public._collections_de(p_joueur)
      where collection = case when p_basique then 0 else p_collection end), 0)
    when 'completes' then (select count(*)::int from public._collections_de(p_joueur)
      where total > 0 and possede = total)
    when 'collection' then coalesce((select valeur from public.succes_compteurs
      where joueur_id = p_joueur and compteur = 'coll:' || case when p_basique then 0 else p_collection end), 0)
    when 'serie' then coalesce((select valeur from public.succes_compteurs
      where joueur_id = p_joueur and compteur = 'serie_max'), 0)
    when 'maitres' then (select count(*)::int from public.joueurs_succes
      where joueur_id = p_joueur and succes like 'maitre\_%')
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

-- Débloque ce qu'un joueur a atteint (et donne les récompenses), retire les succès révocables qu'il
-- ne remplit plus (et leurs récompenses, et son titre s'il venait de là) ; renvoie les succès
-- débloqués. Un seuil de 0 (une collection sans carte active) ne débloque rien.
create or replace function public._succes_verifier(p_joueur uuid)
 returns jsonb
 language plpgsql security definer set search_path to 'public'
as $$
declare
  out jsonb := '[]'::jsonb;
  s public.succes;
begin
  for s in
    select x.* from public.succes x
    join public.joueurs_succes js on js.succes = x.cle and js.joueur_id = p_joueur
    where x.revocable and (not x.actif
      or public._succes_seuil(x.compteur, x.seuil, x.collection_id, x.basique) = 0
      or public._succes_valeur(p_joueur, x.compteur, x.collection_id, x.basique)
        < public._succes_seuil(x.compteur, x.seuil, x.collection_id, x.basique))
  loop
    delete from public.joueurs_succes where joueur_id = p_joueur and succes = s.cle;
    if s.cadre is not null then
      delete from public.joueurs_cadres where joueur_id = p_joueur and cadre = s.cadre;
    end if;
    if s.bandeau is not null then
      delete from public.joueurs_bandeaux where joueur_id = p_joueur and bandeau_id = s.bandeau;
    end if;
    update public.joueurs set titre_vs = null where id = p_joueur and titre_vs = s.cle;
  end loop;
  for s in
    select * from public.succes x
    where x.actif
      and not exists (select 1 from public.joueurs_succes j where j.joueur_id = p_joueur and j.succes = x.cle)
      and public._succes_seuil(x.compteur, x.seuil, x.collection_id, x.basique) > 0
      and public._succes_valeur(p_joueur, x.compteur, x.collection_id, x.basique)
        >= public._succes_seuil(x.compteur, x.seuil, x.collection_id, x.basique)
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

-- L'onglet Succès : la collection change hors des combats, on la vérifie à l'ouverture.
create or replace function public.verifier_mes_succes()
 returns jsonb
 language sql volatile security definer set search_path to 'public'
as $$ select public._succes_verifier(auth.uid()) $$;

create or replace function public.mes_succes()
 returns jsonb
 language sql stable security definer set search_path to 'public'
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
      'cle', s.cle, 'nom', s.nom, 'description', s.description, 'categorie', s.categorie,
      'compteur', s.compteur, 'image', s.image, 'revocable', s.revocable,
      'collection', case when s.basique then 'Basique' else co.nom end,
      'seuil', public._succes_seuil(s.compteur, s.seuil, s.collection_id, s.basique),
      'progres', least(public._succes_seuil(s.compteur, s.seuil, s.collection_id, s.basique),
        public._succes_valeur(auth.uid(), s.compteur, s.collection_id, s.basique)),
      'debloque_le', js.debloque_le, 'recompense', public._succes_recompense(s), 'titre', s.titre,
      'titre_actif', (j.titre_vs = s.cle))
    order by s.categorie = 'collection', s.categorie, s.ordre, s.cle), '[]'::jsonb)
  from public.succes s
  left join public.collections co on co.id = s.collection_id
  left join public.joueurs_succes js on js.succes = s.cle and js.joueur_id = auth.uid()
  join public.joueurs j on j.id = auth.uid()
  where s.actif
    -- un succès d'une collection sans carte active reste caché
    and (s.collection_id is null and not s.basique
      or public._succes_seuil('complete', 0, s.collection_id, s.basique) > 0)
$$;

grant execute on function public.verifier_mes_succes() to authenticated;
revoke execute on function public._versions_actives() from anon, authenticated;
revoke execute on function public._collections_de(uuid) from anon, authenticated;
revoke execute on function public._succes_seuil(text, int, int, boolean) from anon, authenticated;

-- Les « Maître » (victoires avec une collection) laissent la place à « Collection complète » : leurs
-- bandeaux spéciaux deviennent ceux des collections complètes.
delete from public.succes where cle like 'maitre\_%';
update public.bandeaux_vs set nom = replace(nom, ' — Maître', ' — Complète') where nom like '% — Maître';

insert into public.succes (cle, nom, description, categorie, compteur, seuil, collection_id, basique, bandeau,
  revocable, ordre)
select 'complete_' || coalesce(b.collection_id, 0), 'Collection complète : ' || replace(b.nom, ' — Complète', ''),
  'Possède toutes les cartes ' || case when b.basique then 'sans collection (Forêt Enchantée)'
    else 'de ' || replace(b.nom, ' — Complète', '') end
    || ', versions FULL et éditions comprises. Retiré si de nouvelles cartes arrivent, jusqu''à ce que tu les aies.',
  'collection', 'complete', 1, b.collection_id, b.basique, b.id, true, 20 + coalesce(b.collection_id, 0)
from public.bandeaux_vs b
where b.nom like '% — Complète'
on conflict (cle) do nothing;

insert into public.succes (cle, nom, description, categorie, compteur, seuil, titre, revocable, ordre) values
  ('collectionneur', 'Collectionneur', 'Possède 40 cartes différentes (chaque version compte).', 'collection',
    'cartes', 40, null, false, 1),
  ('archiviste', 'Archiviste', 'Possède 100 cartes différentes (chaque version compte).', 'collection',
    'cartes', 100, 'L''Archiviste', false, 2),
  ('conservateur', 'Conservateur', 'Possède 150 cartes différentes (chaque version compte).', 'collection',
    'cartes', 150, 'Le Conservateur', false, 3),
  ('collection_ultime', 'Collection ultime',
    'Possède toutes les cartes du jeu, versions FULL et éditions comprises. Retiré si de nouvelles cartes arrivent, jusqu''à ce que tu les aies.',
    'collection', 'tout', 1, 'Le Collectionneur', true, 4)
on conflict (cle) do nothing;

-- Grand Maître : compléter 5 collections (révocable, comme elles).
update public.succes set revocable = true where cle = 'grand_maitre';

-- Les premiers logos des succès (décembre 2026), servis par le site (assets/cadres/succes/).
update public.succes s set image = 'https://mowglitchblaat.github.io/forestcard/cadres/succes/' || s.cle || '.webp'
where s.image is null and s.cle in ('premieres_armes', 'bagarreur', 'guerrier', 'legende', 'veteran', 'en_feu',
  'invaincu', 'brasier', 'eclair', 'tempete', 'marathon', 'diamant', 'champion', 'rempart', 'royal', 'medaille',
  'conquerant', 'legendaire', 'collectionneur', 'archiviste', 'conservateur', 'collection_ultime',
  'complete_0', 'complete_1', 'complete_4', 'complete_5', 'complete_6', 'complete_7', 'complete_8', 'complete_10',
  'complete_11', 'complete_14', 'complete_15', 'grand_maitre');
