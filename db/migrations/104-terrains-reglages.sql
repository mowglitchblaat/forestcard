-- 104-terrains-reglages.sql — Forest Card
-- Les réglages des terrains (reglages_jeu, terrain_*), lisibles par tous : Encyclopédie > Terrains
-- affiche les chiffres de chaque terrain (chances, dégâts, bonus) et sa chance d'être tiré.
-- À lancer une fois dans Supabase (SQL Editor) ; peut être relancé.

create or replace function public.terrains_reglages()
returns table (cle text, valeur text)
language sql stable security definer set search_path = public as $$
  select r.cle, r.valeur::text from public.reglages_jeu r where r.cle like 'terrain\_%';
$$;
grant execute on function public.terrains_reglages() to anon, authenticated;
