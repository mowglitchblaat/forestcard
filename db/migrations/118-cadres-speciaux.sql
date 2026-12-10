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
-- Les nouveaux cadres sont les récompenses de succès difficiles ; un nouveau compteur, maitres, compte
-- les succès « Maître » d'un joueur.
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

alter table public.succes drop constraint if exists succes_compteur_check;
alter table public.succes add constraint succes_compteur_check check (compteur in ('victoires', 'combats',
  'serie', 'eclair', 'collection', 'ceintures', 'defenses', 'podiums', 'tournois', 'maitres'));

-- maitres : les succès « Maître » débloqués.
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
  ('grand_maitre', 'Grand Maître', 'Deviens Maître de 5 collections.', 'collection', 'maitres', 5, 'grand_maitre',
    'Le Grand Maître', 100)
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

-- Les premiers logos des succès (décembre 2026), servis par le site (assets/cadres/succes/).
update public.succes s set image = 'https://mowglitchblaat.github.io/forestcard/cadres/succes/' || s.cle || '.webp'
where s.image is null and s.cle in ('premieres_armes', 'bagarreur', 'guerrier', 'legende', 'veteran', 'en_feu',
  'invaincu', 'brasier', 'eclair', 'tempete', 'marathon', 'diamant', 'champion');
