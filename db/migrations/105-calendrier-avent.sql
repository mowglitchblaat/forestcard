-- 105-calendrier-avent.sql — Forest Card
-- Le calendrier de l'Avent : du 1er au 25 décembre, un cadeau par jour à chaque joueur qui se connecte au site.
--   - calendrier_cadeaux : le cadeau de chaque jour (gold, et/ou boosters d'un type, et un petit mot facultatif).
--     Un jour sans ligne n'a pas de cadeau. L'admin le remplit (ou Claude, jour par jour).
--   - calendrier_recus : qui a reçu le cadeau de quel jour (une seule fois par joueur et par jour).
--   - calendrier_recevoir() : appelée par le site à la connexion ; donne le cadeau du jour (heure de Paris) s'il
--     existe et n'a pas encore été reçu, et le renvoie pour la fenêtre du site. Sinon : null.
-- Un cadeau manqué (jour sans connexion) est perdu : il faut passer sur le site le jour même.
-- À lancer une fois dans Supabase (SQL Editor), après 104-terrains-reglages.sql ; peut être relancé.

create table if not exists public.calendrier_cadeaux (
  jour date primary key,
  gold integer not null default 0 check (gold >= 0),
  type_id integer references public.types_boosters(id) on delete set null,
  quantite integer not null default 1 check (quantite > 0),
  message text check (message is null or length(message) <= 500)
);
alter table public.calendrier_cadeaux enable row level security;
revoke all on public.calendrier_cadeaux from public, anon, authenticated;
grant select, insert, update, delete on public.calendrier_cadeaux to authenticated;
drop policy if exists calendrier_cadeaux_admin on public.calendrier_cadeaux;
create policy calendrier_cadeaux_admin on public.calendrier_cadeaux for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

create table if not exists public.calendrier_recus (
  joueur_id uuid not null references public.joueurs(id) on delete cascade,
  jour date not null,
  recu_le timestamptz not null default now(),
  primary key (joueur_id, jour)
);
alter table public.calendrier_recus enable row level security;
revoke all on public.calendrier_recus from public, anon, authenticated;

create or replace function public.calendrier_recevoir()
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_joueur uuid := auth.uid();
  v_jour date := (now() at time zone 'Europe/Paris')::date;
  c public.calendrier_cadeaux;
  v_booster text;
begin
  if v_joueur is null or not exists (select 1 from public.joueurs where id = v_joueur) then return null; end if;
  select * into c from public.calendrier_cadeaux where jour = v_jour;
  if not found then return null; end if;

  insert into public.calendrier_recus (joueur_id, jour) values (v_joueur, v_jour) on conflict do nothing;
  if not found then return null; end if;

  if c.gold > 0 then
    update public.joueurs set monnaie = coalesce(monnaie, 0) + c.gold where id = v_joueur;
  end if;
  if c.type_id is not null then
    insert into public.stock_boosters (joueur_id, type_id, quantite) values (v_joueur, c.type_id, c.quantite)
    on conflict (joueur_id, type_id) do update set quantite = public.stock_boosters.quantite + excluded.quantite;
    select nom into v_booster from public.types_boosters where id = c.type_id;
  end if;
  insert into public.journal (joueur_id, type, detail)
  values (v_joueur, 'calendrier', jsonb_build_object('jour', v_jour, 'gold', c.gold, 'type_id', c.type_id, 'quantite', c.quantite));

  return jsonb_build_object(
    'jour', extract(day from v_jour)::int,
    'gold', c.gold,
    'booster', v_booster,
    'quantite', case when c.type_id is null then null else c.quantite end,
    'message', c.message
  );
end $$;
revoke all on function public.calendrier_recevoir() from public, anon;
grant execute on function public.calendrier_recevoir() to authenticated;

-- Jour 1 : 1500 gold
insert into public.calendrier_cadeaux (jour, gold) values ('2026-12-01', 1500)
on conflict (jour) do update set gold = excluded.gold;
