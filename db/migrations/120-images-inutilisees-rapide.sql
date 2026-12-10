-- 120-images-inutilisees-rapide.sql — Forest Card
-- Admin > Réglages, « Images inutilisées » : même résultat que 65-images-inutilisees-generique.sql, en 1,4 s au lieu
-- de dépasser les 8 s permises (« canceling statement due to statement timeout »). Chaque image était cherchée dans
-- chaque texte de la base ; les textes sont maintenant lus une seule fois, pour en relever les identifiants cités.
-- Un peu plus prudent qu'avant : un identifiant cité n'importe où garde l'image, même sous un autre chemin.
-- Remplace la fonction en place (droits conservés). Appliqué le 10 décembre 2026 ; peut être relancé.

create or replace function public.admin_images_inutilisees()
returns table(chemin text, octets bigint, bucket text)
language plpgsql volatile security definer set search_path = public, storage as $$
declare r record; refs text := ''; exts text[];
begin
  if not public.is_admin() then raise exception 'Réservé à l''admin'; end if;
  -- les extensions des images stockées : un texte qui cite une image contient forcément son extension
  select array_agg(distinct '%' || coalesce(substring(o.name from '\.[A-Za-z0-9]+$'), o.name) || '%') into exts
  from storage.objects o where o.bucket_id in ('cartes', 'propositions');
  if exts is null then return; end if;
  -- toutes les valeurs de texte, de JSON et de tableau de la base, en une seule requête
  for r in select c.table_name, c.column_name from information_schema.columns c
           join information_schema.tables t on t.table_schema = c.table_schema and t.table_name = c.table_name
           where c.table_schema = 'public' and t.table_type = 'BASE TABLE'
             and c.data_type in ('text', 'character varying', 'jsonb', 'json', 'ARRAY') loop
    refs := refs || case when refs = '' then '' else ' union all ' end
         || format('select %I::text as v from public.%I where %I::text like any ($1)', r.column_name, r.table_name, r.column_name);
  end loop;
  return query execute format($q$
    with refs as materialized (%s),
    -- les identifiants cités quelque part, relevés en une seule lecture des textes
    cites as materialized (
      select distinct m[1] as id
      from refs, regexp_matches(refs.v, '([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})', 'g') m),
    o as materialized (
      select ob.name, ob.bucket_id, coalesce((ob.metadata->>'size')::bigint, 0) as taille,
             substring(ob.name from '([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\.[^/]+$') as id
      from storage.objects ob
      where ob.bucket_id in ('cartes', 'propositions')
        and ob.created_at < now() - interval '1 hour')
    select o.name::text, o.taille, o.bucket_id::text
    from o
    where case when o.id is not null
               then not exists (select 1 from cites where cites.id = o.id)
               else not exists (select 1 from refs where position(o.name in refs.v) > 0) end
    order by 2 desc
  $q$, case when refs = '' then 'select null::text as v where $1 is null' else refs end) using exts;
end $$;
