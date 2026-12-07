-- Calendrier de l'Avent : plusieurs pochettes surprises le même jour (7 décembre 2026).
--
-- pochettes : combien de pochettes le jour donne quand pochette est vrai (1 par défaut, 5 au plus) ;
-- chacune tire son propre lot dans pochette_lots. calendrier_recevoir renvoie la liste des lots
-- (pochettes) et garde le premier sous pochette, pour un site qui ne connaît qu'une pochette.

alter table public.calendrier_cadeaux add column if not exists pochettes integer not null default 1
  check (pochettes between 1 and 5);

CREATE OR REPLACE FUNCTION public.calendrier_recevoir()
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
declare
  v_joueur uuid := auth.uid();
  v_jour date := (now() at time zone 'Europe/Paris')::date;
  c public.calendrier_cadeaux;
  v_booster text;
  v_coffre bigint;
  v_defense integer;
  v_pochettes jsonb := '[]'::jsonb;
  v_lot jsonb;
begin
  if v_joueur is null or not exists (select 1 from public.joueurs where id = v_joueur) then return null; end if;
  select * into c from public.calendrier_cadeaux where jour = v_jour;
  if not found then return null; end if;

  insert into public.calendrier_recus (joueur_id, jour) values (v_joueur, v_jour) on conflict do nothing;
  if not found then return null; end if;

  if c.gold > 0 then
    update public.joueurs set monnaie = coalesce(monnaie, 0) + c.gold where id = v_joueur;
  end if;
  if c.fragments > 0 or c.fragments_epique > 0 or c.fragments_legendaire > 0 or c.fragments_ggez > 0 then
    update public.joueurs set
      fragments = coalesce(fragments, 0) + c.fragments,
      fragments_epique = coalesce(fragments_epique, 0) + c.fragments_epique,
      fragments_legendaire = coalesce(fragments_legendaire, 0) + c.fragments_legendaire,
      fragments_ggez = coalesce(fragments_ggez, 0) + c.fragments_ggez
    where id = v_joueur;
  end if;
  if c.type_id is not null then
    insert into public.stock_boosters (joueur_id, type_id, quantite) values (v_joueur, c.type_id, c.quantite)
    on conflict (joueur_id, type_id) do update set quantite = public.stock_boosters.quantite + excluded.quantite;
    select nom into v_booster from public.types_boosters where id = c.type_id;
  end if;
  if c.coffre_teinte is not null then
    v_coffre := public._inventaire_coffre_creer(v_joueur, c.coffre_teinte,
      'Calendrier de l''Avent – Jour ' || extract(day from v_jour)::int);
    select defense into v_defense from public.inventaire_coffres where id = v_coffre;
  end if;
  if c.pochette then
    for i in 1..greatest(coalesce(c.pochettes, 1), 1) loop
      v_lot := public._pochette_ouvrir(v_joueur);
      if v_lot is not null then v_pochettes := v_pochettes || jsonb_build_array(v_lot); end if;
    end loop;
  end if;
  insert into public.journal (joueur_id, type, detail)
  values (v_joueur, 'calendrier', jsonb_build_object('jour', v_jour, 'gold', c.gold, 'type_id', c.type_id, 'quantite', c.quantite,
    'fragments', c.fragments, 'fragments_epique', c.fragments_epique, 'fragments_legendaire', c.fragments_legendaire, 'fragments_ggez', c.fragments_ggez,
    'coffre', c.coffre_teinte, 'coffre_id', v_coffre, 'defense', v_defense,
    'pochette', v_pochettes -> 0, 'pochettes', v_pochettes));

  return jsonb_build_object(
    'jour', extract(day from v_jour)::int,
    'gold', c.gold,
    'booster', v_booster,
    'quantite', case when c.type_id is null then null else c.quantite end,
    'fragments', c.fragments,
    'fragments_epique', c.fragments_epique,
    'fragments_legendaire', c.fragments_legendaire,
    'fragments_ggez', c.fragments_ggez,
    'coffre', c.coffre_teinte,
    'pochette', v_pochettes -> 0,
    'pochettes', v_pochettes,
    'message', c.message
  );
end $function$;
