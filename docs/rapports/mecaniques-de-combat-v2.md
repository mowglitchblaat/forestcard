# Mécaniques de combat V2 : document de réflexion de l'auteur

Transcription du PDF « Forestcard — Laboratoire de combat » (V2, 6 pages), fourni par l'auteur le 1er décembre 2026 et rangé ici le 7 décembre 2026 pour ne plus le perdre. L'original est dans `sources/Forestcard_Mecaniques_de_combat_V2.pdf`.

C'est un cahier de réflexion : règles et valeurs à valider, pas une spécification.

## État au 7 décembre 2026

| Mécanique | État | Rapport |
|---|---|---|
| 01 Invocation | Faite et en ligne (au-delà du document : ATQ/PV, provocatrice, protectrice qui prend tout, passif répété) | `invocation-v1.md` |
| 02 Dimensions | **À faire** | ce document |
| 03 Anatomie destructible | **À faire** | ce document |
| 04 Équipement | Fait et en ligne (Arsenal) | glossaire, `equipement` |
| 05 Transformation | Faite et en ligne | `transformation.md` |

## 01 Invocation

Des entités secondaires sans quatrième carte dans le deck.

- **Principe.** Un passif, une magie, un piège ou un ultime crée une entité temporaire. Chaque camp conserve son combattant, sa magie et son piège. Les invocations ont leur propre identité, leurs PV et leur durée.
- **Variantes.** Offensive : 8 dégâts directs par tour, pendant 3 tours. Protectrice : absorbe 25 dégâts de frappe, transmet le surplus. Soutien : soigne 5 PV par tour pendant 3 tours. Cumulative : larves à 3 dégâts chacune, maximum 3. Dernière volonté : une créature prend la relève à la mort définitive (V2).
- **Règles proposées.** Première action au tour suivant la création. Plafond stable par camp (1 par défaut, 3 pour un essaim, maximum 5). Les attaques autonomes ne déclenchent pas les passifs de frappe du maître. Une invocation disparaît à son expiration ou au départ définitif du propriétaire.
- **Interactions à trancher.** Étourdissement du maître, avalage, vol ou annulation de magie, ciblage direct des créatures, résurrection et relais. La protection ne bloque pas les poisons, exécutions ou coûts en PV dans la V1.
- **État du développement (au moment du PDF).** Un prototype JavaScript autonome et un guide existaient dans `Forestcard_Invocations.zip`. Restaient le raccordement au moteur, les animations, le ciblage direct et le remplacement définitif.

## 02 Dimensions

Deux plans d'existence, des règles de contact différentes.

- **Principe.** Chaque combattant possède un plan actif : matériel ou spirituel. Certains effets permettent de changer de plan pendant une durée définie. Le décor et l'apparence de la carte peuvent évoluer en conséquence.
- **Règles proposées.** Même plan : combat normal. Plans différents : les frappes physiques infligent par exemple 50 % de leurs dégâts, tandis que les attaques explicitement spirituelles ou transdimensionnelles restent efficaces. Les soins personnels et les durées continuent normalement.
- **Exemple : Spectre de Morthem.** Après avoir perdu 40 % de ses PV maximums, le spectre bascule dans le plan spirituel pour 2 de ses tours. Sa magie spectrale peut toucher les deux plans. Un piège d'ancrage force son retour au plan matériel.
- **Contre-jeu et limites.** Ancrage, bannissement, arme spectrale, changement de plan adverse. Éviter une immunité permanente : durée maximale, délai de réactivation et dégâts résiduels. Définir les interactions des invocations, pièges, poisons et ultimes avec chaque plan.
- **Intégration envisagée.** État du plan par camp, compteur de durée, attribut de portée des effets, modificateur de frappe et événements de transition. Ne pas déplacer les étapes existantes du moteur. Afficher un halo ou un changement de décor dans les overlays.

## 03 Anatomie destructible

Briser une partie du corps pour neutraliser un pouvoir.

- **Principe.** Un combattant peut posséder plusieurs parties distinctes : ailes, bras, carapace, têtes ou noyau. Chaque partie a une intégrité et un bénéfice associé, perdu lorsqu'elle est détruite.
- **Exemple : Golem antique.** Bras : 30 intégrité, confère +6 ATQ. Carapace : 40 intégrité, confère 20 % de réduction. Noyau : 25 intégrité, permet un soin de 5 PV tous les 2 tours. Une frappe de rupture retire de l'intégrité à une partie ciblée automatiquement.
- **Règles proposées.** Les frappes normales continuent de toucher les PV du combattant. Seuls les effets de rupture ciblent les parties en V1. La sélection suit une priorité définie sur la carte, sans tirage supplémentaire pour les combats ordinaires. À zéro intégrité, la partie perd son bonus une seule fois.
- **Variantes et contre-jeu.** Réparation de modules Nécralyth, mue Xénoptera, tête d'hydre qui repousse, armure sacrifiée pour protéger le noyau. Une réparation restaure l'intégrité dans la limite du maximum ; décider si elle réactive le pouvoir.
- **Intégration envisagée.** État des parties, registre de leurs capacités, événements de rupture et réparation. Ne pas confondre intégrité et PV du combattant. Prévoir des vignettes ou une illustration alternative, et tester les interactions avec les passifs copiés et les changements de forme.

## 04 Équipement

Des objets générés pendant le combat, indépendants du deck.

- **Principe.** Un combattant fabrique, invoque ou récupère une arme, une armure ou un artefact. Les équipements apparaissent automatiquement à côté de la carte et modifient les capacités du porteur.
- **Exemple : Armurier maudit.** Au début du combat, forge une épée (+8 ATQ). Après 2 de ses tours, forge un bouclier (25 points d'absorption). Une magie de désarmement retire l'épée ; un piège de corrosion détruit progressivement le bouclier.
- **Règles proposées.** Deux emplacements en V1 : arme et protection. Une création sur un emplacement occupé est refusée par défaut, sauf effet explicitement prévu pour remplacer. Les bonus sont retirés exactement une fois lorsque l'objet disparaît. La durabilité peut être consommée par utilisation ou par dégâts absorbés selon le modèle. (Décision finale de l'auteur : un nouvel objet remplace l'ancien.)
- **Variantes et contre-jeu.** Vol d'arme, réparation, amélioration, désarmement temporaire, artefact antique rechargeable. Distinguer une arme volée d'une arme copiée. Limiter les boucles de fabrication et les empilements de bonus.
- **Intégration envisagée.** Un état d'équipement par camp avec identifiant, emplacement, durabilité et effets. Réutiliser les mécanismes de statistiques, protection et événements du moteur existant. Aucun quatrième emplacement de deck ; les objets sont générés en combat.

## 05 Transformation

Une mécanique universelle, aux déclencheurs propres à chaque carte.

- **Principe.** Le combattant change de forme automatiquement en combat, sans ajouter de carte au deck. La forme peut modifier son illustration, ses statistiques et ses capacités. Les statuts ne sont qu'un déclencheur possible, jamais une condition obligatoire.
- **Trois variantes.** Simple : forme initiale → forme finale, selon une condition. Progressive : larve → cocon → adulte, en plusieurs étapes. À embranchements : une forme initiale peut devenir offensive, défensive ou spéciale selon les conditions remplies.
- **Déclencheurs possibles.** Seuil de PV, nombre de tours, mort, dégâts infligés ou reçus, statut, fusion avec une invocation, magie associée, activation d'un piège, hasard ou caractéristiques adverses. Chaque carte définit ses propres conditions.
- **Exemples et synergies.** Horreur : un guerrier devient une bête sous un seuil de PV. Xénoptera : une chrysalide évolue après plusieurs tours. Nécralyth : une machine adapte son mode à sa magie ou à son piège. Ces exemples ne fixent aucune règle générale.
- **Interactions à trancher.** Conservation ou recalcul des PV, statuts, passifs, invocations et équipements ; priorité si plusieurs conditions sont remplies ; transformation à la mort et résurrection ; réversibilité, limites et prévention des boucles. Ne pas réarmer automatiquement magie et piège sans règle explicite.
- **Intégration envisagée.** Identifiants des formes, transitions configurables dans l'admin, événements de changement de forme et mise à jour des overlays. Préserver le 1v1 automatique et tester les synergies. Mutation, fusion, possession et métamorphose sont des déclinaisons de Transformation.

## 06 Arbitrages et intégration

Une base commune, cinq mécaniques indépendantes.

- **Socle partagé.** Conserver le 1v1 automatique et le trio combattant / magie / piège. Les nouveaux objets sont des états de combat, non des cartes supplémentaires à piocher. Prévoir des identifiants stables, des durées explicites, des plafonds et des événements typés pour les overlays.
- **Priorités suggérées.** Invocation V1 (offensif, protection et soutien) ; Équipement (deux emplacements et retrait de bonus) ; Dimension (deux plans et règles de portée) ; Anatomie (parties ciblées, rupture et réparation) ; Transformation (formes et déclencheurs configurables). Les interactions croisées et remplacements sont une seconde étape.
- **Checklist avant développement.** Valider le ciblage automatique, les durées en tours du propriétaire, la priorité des protections, les conditions de disparition, la visibilité des états et le contre-jeu de chaque mécanique. Définir les paramètres modifiables depuis l'admin et les règles de transition entre formes.
- **Validation.** Suivre `AGENTS.md` et `docs/guides/ajouter-un-effet.md` : types, modules de mécanique, ordre des étapes, événements, journal, descriptions, éditeur, overlays et tests. Comparer les combats existants à seed identique ; simuler les nouvelles cartes avant équilibrage.
