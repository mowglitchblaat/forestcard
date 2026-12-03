-- Transformation (décembre 2026) : les formes d'un combattant (packages/engine/src/mechanics/transformation.ts).
-- Une liste JSON, une entrée par forme : nom, image (chemin dans le stockage `cartes`, sous formes/),
-- conditions, logique, depuis, duree, retour, atq, pv, pv_mode, pv_soin, passif, ultime, effets, anim.
alter table public.cartes add column if not exists formes jsonb;

-- Le deck de combat porte les formes de chaque carte.
create or replace function public._deck_combat(p_joueur uuid)
 returns jsonb
 language sql
 stable security definer
 set search_path to 'public'
as $function$
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', c.id, 'type', c.type, 'nom', c.nom, 'atq', c.atq, 'pv', c.pv,
      'passif', c.passif, 'ultime', c.ultime, 'effet', c.effet, 'collection_id', c.collection_id,
      'formes', c.formes,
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
