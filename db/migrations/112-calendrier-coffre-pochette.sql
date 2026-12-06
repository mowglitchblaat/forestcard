-- Calendrier de l'Avent : un mini-coffre (5 décembre 2026) et la pochette surprise (6 décembre 2026).
--
-- coffre_teinte : le jour donne un mini-coffre de l'Inventaire (bleu, violet, or), défense tirée
-- comme les autres (coffres_butin_reglages).
-- pochette : le jour donne une pochette surprise ; chaque joueur tire un lot dans pochette_lots
-- (au poids), et le site l'ouvre avec son animation, la lueur du lot (eclat) : commun, rare,
-- epique, legendaire.

alter table public.calendrier_cadeaux add column if not exists coffre_teinte text;
alter table public.calendrier_cadeaux add column if not exists pochette boolean not null default false;

create table if not exists public.pochette_lots (
  id serial primary key,
  objet text not null check (objet in ('gold', 'foreuse', 'perce_abime', 'fragments', 'booster', 'coffre_bleu', 'coffre_violet')),
  min integer not null default 1,
  max integer not null default 1,
  poids numeric not null,
  eclat text not null check (eclat in ('commun', 'rare', 'epique', 'legendaire'))
);
alter table public.pochette_lots enable row level security;

insert into public.pochette_lots (objet, min, max, poids, eclat)
select * from (values
  ('gold', 1000, 2000, 35::numeric, 'commun'),
  ('foreuse', 3, 3, 20, 'rare'),
  ('fragments', 150, 150, 15, 'rare'),
  ('booster', 1, 1, 15, 'epique'),
  ('coffre_bleu', 1, 1, 10, 'epique'),
  ('perce_abime', 1, 1, 2.5, 'legendaire'),
  ('coffre_violet', 1, 1, 2.5, 'legendaire')
) v
where not exists (select 1 from public.pochette_lots);

-- A lot drawn for a player, and given at once. Returns what the site shows.
create or replace function public._pochette_ouvrir(p_joueur uuid)
returns jsonb language plpgsql security definer set search_path to 'public'
as $function$
declare
  l public.pochette_lots;
  total numeric;
  r numeric;
  n integer;
  v_type integer;
  v_nom text;
begin
  select sum(poids) into total from public.pochette_lots where poids > 0;
  if coalesce(total, 0) <= 0 then return null; end if;
  r := random() * total;
  for l in select * from public.pochette_lots where poids > 0 order by id loop
    r := r - l.poids;
    exit when r < 0;
  end loop;
  n := least(l.min, l.max) + floor(random() * (abs(l.max - l.min) + 1))::integer;

  if l.objet = 'gold' then
    update public.joueurs set monnaie = coalesce(monnaie, 0) + n where id = p_joueur;
    v_nom := n || ' gold';
  elsif l.objet = 'fragments' then
    update public.joueurs set fragments = coalesce(fragments, 0) + n where id = p_joueur;
    v_nom := n || ' fragments';
  elsif l.objet in ('foreuse', 'perce_abime') then
    insert into public.inventaire (joueur_id, objet, quantite) values (p_joueur, l.objet, n)
    on conflict (joueur_id, objet) do update set quantite = public.inventaire.quantite + excluded.quantite;
    v_nom := n || case when l.objet = 'foreuse' then ' foreuse' else ' Perce-Abîme' end
             || case when n > 1 and l.objet = 'foreuse' then 's' else '' end;
  elsif l.objet = 'booster' then
    select id, nom into v_type, v_nom from public.types_boosters
    where actif and quotidien order by random() limit 1;
    if v_type is null then
      update public.joueurs set monnaie = coalesce(monnaie, 0) + 1500 where id = p_joueur;
      v_nom := '1500 gold';
    else
      insert into public.stock_boosters (joueur_id, type_id, quantite) values (p_joueur, v_type, n)
      on conflict (joueur_id, type_id) do update set quantite = public.stock_boosters.quantite + excluded.quantite;
      v_nom := case when n > 1 then n || '× ' else '' end || v_nom;
    end if;
  else
    for i in 1..n loop
      perform public._inventaire_coffre_creer(p_joueur, case when l.objet = 'coffre_bleu' then 'bleu' else 'violet' end,
        'Pochette surprise');
    end loop;
    v_nom := case when n > 1 then n || ' coffres ' else 'Un coffre ' end
             || case when l.objet = 'coffre_bleu' then 'bleu' else 'violet' end;
  end if;

  return jsonb_build_object('objet', l.objet, 'n', n, 'nom', v_nom, 'eclat', l.eclat);
end $function$;
revoke all on function public._pochette_ouvrir(uuid) from public, anon, authenticated;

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
  v_pochette jsonb;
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
    v_pochette := public._pochette_ouvrir(v_joueur);
  end if;
  insert into public.journal (joueur_id, type, detail)
  values (v_joueur, 'calendrier', jsonb_build_object('jour', v_jour, 'gold', c.gold, 'type_id', c.type_id, 'quantite', c.quantite,
    'fragments', c.fragments, 'fragments_epique', c.fragments_epique, 'fragments_legendaire', c.fragments_legendaire, 'fragments_ggez', c.fragments_ggez,
    'coffre', c.coffre_teinte, 'coffre_id', v_coffre, 'defense', v_defense, 'pochette', v_pochette));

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
    'pochette', v_pochette,
    'message', c.message
  );
end $function$;
