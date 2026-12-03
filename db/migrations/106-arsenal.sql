-- 106-arsenal.sql — Forest Card
-- L'Arsenal : la liste des équipements du jeu (armes et protections), chacun créé une fois dans l'admin avec
-- son nom, son image, son emplacement, sa valeur et sa durabilité. L'effet « Équipement » d'une carte choisit
-- un objet de l'Arsenal (`objet` : son id) ; la forge de création pioche dans les objets actifs. Le site
-- montre l'Arsenal aux joueurs (page Équipements), avec les cartes qui donnent chaque objet.
-- Moteur : packages/engine/src/mechanics/equipment.ts. À lancer une fois après 105-calendrier-avent.sql ;
-- peut être relancé.
create table if not exists public.equipements (
  id bigint generated always as identity primary key,
  nom text not null,
  image text,   -- chemin dans le stockage `cartes`
  emplacement text not null default 'arme' check (emplacement in ('arme', 'protection')),
  val integer not null default 0 check (val >= 0),   -- arme : ATQ en plus par coup ; protection : dégâts encaissés
  durabilite integer not null default 0 check (durabilite >= 0),   -- arme : attaques avant usure (0 : jamais)
  description text,
  actif boolean not null default true,   -- inactif : caché aux joueurs, jamais forgé
  cree_le timestamptz not null default now()
);

alter table public.equipements enable row level security;
drop policy if exists equipements_lecture on public.equipements;
create policy equipements_lecture on public.equipements for select to anon, authenticated using (true);
drop policy if exists equipements_admin on public.equipements;
create policy equipements_admin on public.equipements for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
