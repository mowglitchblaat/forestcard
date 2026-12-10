-- Le cadre Diamant reçoit son image (décembre 2026, après 118-cadres-speciaux.sql) : une pièce centrale,
-- prolongée de chaque côté par sa barre (servies par le site, assets/cadres/vs/).
update public.cadres_vs
set image = 'https://mowglitchblaat.github.io/forestcard/cadres/vs/diamant.webp',
  image_centree = true,
  image_barre = 'https://mowglitchblaat.github.io/forestcard/cadres/vs/diamant-barre.webp'
where cle = 'diamant' and image is null;
