-- L'Arsenal (106-arsenal.sql) a été créé sans droits sur la table : le site (anon, authenticated)
-- et la fonction edge (service_role) recevaient « permission denied » (403), et la page Admin >
-- Arsenal restait en chargement. Les règles de lecture (RLS) existaient déjà ; il manquait les droits.
grant select on public.equipements to anon, authenticated, service_role;
grant insert, update, delete on public.equipements to authenticated;
