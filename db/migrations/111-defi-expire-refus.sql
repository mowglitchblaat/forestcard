-- Un défi sans réponse compte comme un refus (décembre 2026). Avant (33-championnat.sql), un défi
-- laissé sans réponse 24 h expirait sans rien coûter au champion : il suffisait d'ignorer les défis
-- pour garder sa ceinture. Désormais, quand un défi pour le champion expire et que le défié est
-- toujours le champion de cette ceinture, son compteur de refus monte d'un, comme un !refuser ; au
-- 3e (réglage titre_refus_max), la ceinture devient vacante (raison 'refus'). Le défi garde le statut
-- 'expire' (l'historique distingue toujours un refus d'un défi ignoré).
-- Reprend titre_maj de 42-primes-verrou.sql : rien n'expire tant que les compteurs sont arrêtés
-- (pause ou primes verrouillées).

create or replace function public.titre_maj()
returns void language plpgsql security definer set search_path = public as $$
declare c public.ceintures; d public.defis_titre; mx int;
begin
  perform public.titre_primes();   -- les primes se paient même pendant la pause
  if public.titre_arrete() then return; end if;
  mx := public.reglage_num('titre_refus_max', 3)::int;
  for d in select * from public.defis_titre where statut = 'attente' and expire_le < now()
    order by expire_le for update loop
    update public.defis_titre set statut = 'expire', fini_le = now() where id = d.id;
    -- ignoré par le champion : un refus
    if d.pour_champion then
      update public.ceintures set refus = refus + 1
        where division = d.division and champion = d.adversaire returning * into c;
      if found and c.refus >= mx then perform public.titre_vacante(d.division, 'refus'); end if;
    end if;
  end loop;
  for c in select * from public.ceintures where champion is not null
    and coalesce(dernier_titre, depuis) < now() - make_interval(days => public.reglage_num('titre_inactivite_jours', 7)::int) loop
    perform public.titre_vacante(c.division, 'inactivite');
  end loop;
end $$;
revoke all on function public.titre_maj() from public, anon, authenticated;
