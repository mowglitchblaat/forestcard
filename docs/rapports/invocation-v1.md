# Invocation V1 : brouillon (branche `invocation-v1`, rien en ligne)

État au 1er décembre 2026, après-midi : la V1 est **branchée dans le moteur** sur la branche `invocation-v1` (rien sur `main`, rien en ligne). Tests de règles : 221/221, dont 9 pour l'invocation (offensive, protectrice, soutien, gel, brûlure, souffle, passif, plafond, piège). Les combats sans carte à invocation ne changent pas (aucun tirage aléatoire ajouté).

## Règles retenues avec l'auteur

- Une invocation est un **état de combat**, pas une carte : le trio combattant / magie / piège ne change pas.
- **Pas de PV en V1**, pas de ciblage direct : l'offensive et le soutien vivent X tours du maître, la protectrice vit tant qu'il lui reste de l'absorption.
- Quatre sortes : offensive (8 dégâts / tour), protectrice (absorbe 25), soutien (soigne 5 / tour), larve (3 dégâts, cumulables jusqu'à 3). Valeurs par défaut si l'admin laisse `val` vide.
- Agit au tour **suivant** sa création. Plafond 1 par camp (larves 3, réglable avec `max`, 5 au plus). Au-delà : refusée, sauf les larves qui renouvellent l'essaim.
- Ses actions ne déclenchent pas les passifs de frappe du maître.
- Disparaît à expiration, absorption épuisée, ou départ du maître (relais, mort) : l'état vit sur la carte du maître.
- **Contre-jeu par les mécaniques existantes** : gel sur le maître → ses créatures sautent leur action ; brûlure posée sur le maître → les larves brûlent ; souffle → touche d'abord les créatures ; Tranchant I/II/III → coupe 1/2/3 créatures.
- **Sacrifice** (`sacrifice_invocation`) : le maître consomme sa dernière créature pour se soigner (`soin`), renforcer sa prochaine frappe de X % (`puissance`) ou retirer un statut négatif (`purge`, à finir).
- Prévu ensuite : identités par collection (larves Xénoptera boostées par le terrain Essaim, drones Méca programmables, shikigami Nihon, goule Horreurs, pantin Marionnettia, personnage Bibliothèque) ; V2 : invocation chez l'adversaire, familier permanent à niveaux, dernière volonté.

## Décisions de l'auteur (1er décembre 2026)

1. Maître étourdi : **ses créatures agissent quand même** (`SUMMONS_ACT_WHEN_STUNNED = true`). Le contre passe par les attaques de zone.
2. La protectrice **ne bloque pas les ultimes** (attaque de base seulement). Variante à prévoir : une **protectrice « provocatrice »** qui attire tout vers elle, ultimes compris.
3. Attaques de zone : le **souffle** et le **tir de missiles** touchent aussi les créatures (crochet `summonsBreath`, à étendre aux missiles de `mechanics/detonation.ts`). D'autres attaques de zone viendront ensuite.

## Fait

Types et données (`sorte`, `nom`, `nbmax`, `sacrif`), état, registre des effets, étapes dans `moments.ts`, événements typés, lignes du journal, textes (`describe`), éditeur admin (ultime, magie, passif), libellés des cartes (`plaque.ts`), passif « en entrant en jeu », piège, glossaire, tests.

## Reste à faire (guide `ajouter-un-effet.md`)

1. `model/types.ts` : `invocation`, `sacrifice_invocation` dans `EFFECT_TYPES`.
2. `combat/state.ts` : `...summonState()` ; `combat/combat.ts` : `uidSeq` sur `Combat`.
3. `combat/effects.ts` : `...summon` dans le registre.
4. `combat/moments.ts` : `summonsAtStart` après `regensAtStart` ; `summonBoostStrike` après `strikePower` ; `summonGuardStrike` après `shieldStrike` ; `summonsEnd` dans `END_OF_TURN`.
5. Crochets : brûlure et souffle/missiles reliés et testés ; `summonsCut` attend le Tranchant (pas encore dans le moteur).
6. `events.ts` : déplacer `SummonEvent` dans `DomainEvent`, `TRIGGER_FACT` à `null`, retirer le cast `say`.
7. `packages/journal/src/project.ts` : lignes du journal ; `packages/describe` : textes et éditeur admin (`sorte`, `val`, `tours`, `max`, `nom`).
8. Carte synthétique pour l'iso, tests de règles, glossaire.
9. Overlay 3D : premier jet écrit (`packages/overlay-3d/src/scenes/summons.ts`, mini-cartes sous le combattant, pictogramme par sorte, chiffres, apparition, bond, secousse, disparition) ; **pas encore vu à l'écran ni vérifié par le compilateur** (pas d'installation ici) : à regarder dans `combat-3d.html` avec un combat de test.
10. Passif à un seuil de PV (le passif « en entrant en jeu » est fait), puis vérification à seed identique que les combats existants ne bougent pas.

## Affichage (décision de l'auteur, 1er décembre 2026)

Les créatures sont des **mini-cartes posées sur le terrain**, devant leur maître (choix final de l'auteur, après comparaison avec des créatures détourées) : cohérent avec un jeu de cartes, lisible en stream sur tous les terrains, chiffres sur la carte (puissance, tours, absorption), composées comme les cartes avec `packages/layout` en petit format. L'auteur fournit des illustrations normales (pas de détourage). Animations : bond vers l'adversaire, fissure à l'absorption, dissolution à la disparition. Le moteur n'a pas besoin de position : il émet `summoned` (avec `uid`, `kind`, `name`) et l'overlay place la créature du côté de son maître. Point à vérifier : la lisibilité avec le décor du terrain, les ceintures et les statuts. Le nom « Invocation de terrain » existe déjà dans l'éditeur : appeler la nouvelle mécanique « Invocation de créature ».

## ATQ et PV des créatures (2 décembre 2026)

Une créature peut avoir des PV (`cpv`) et une ATQ (`catq`). Avec PV : elle meurt à 0 PV, sa durée devient facultative (vide = jusqu'à sa mort), un souffle ou des missiles la blessent de tout le coup. Sans PV : règles de la V1 inchangées (les cartes déjà créées ne bougent pas). Nouvelle sorte : provocatrice (prend l'attaque de base à la place de son maître, attire les créatures adverses). Nouveaux effets : chasse aux créatures (`blesse_creatures`), exorcisme (`tue_creature`). Décision du 2 décembre : la provocatrice n'attire que l'attaque de base (et les créatures adverses) ; la protectrice protège son maître de tous les coups directs (ultimes, magies, pièges, souffle, missiles ; pas les statuts ni l'exécution). Reste à faire : les statuts sur les créatures, les combats entre créatures hors provocatrice.
