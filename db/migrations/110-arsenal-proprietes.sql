-- Les propriétés d'un équipement (décembre 2026) : les passifs qu'il donne à son porteur (statuts à
-- ses coups, peau, renvoi, esquive…), un passif ou une liste { briques: [...] } comme le passif
-- d'une carte (packages/engine/src/mechanics/equipment.ts).
alter table public.equipements add column if not exists proprietes jsonb;
