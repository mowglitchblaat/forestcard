-- 107-arsenal-forgerons-rarete.sql — Forest Card
-- L'Arsenal (106-arsenal.sql) : chaque objet dit quelles cartes à forge de création peuvent le forger
-- (`forgeurs` : leurs id ; vide : personne), combattants, magies et pièges, et a une rareté (`rarete_id`,
-- table des raretés : sa couleur, et son poids, qui le rend plus ou moins souvent forgé).
-- Moteur : packages/engine/src/mechanics/forge.ts. À lancer une fois après 106-arsenal.sql ; peut être relancé.
alter table public.equipements add column if not exists forgeurs bigint[] not null default '{}';
alter table public.equipements add column if not exists rarete_id bigint references public.raretes(id) on delete set null;
