# Transformation : brouillon (branche `transformation`, rien en ligne)

État au 3 décembre 2026, nuit. Le moteur sait déjà transformer une carte (`packages/engine/src/mechanics/transformation.ts`, 3 tests). Rien n'est encore branché dans l'admin, la collection ni l'overlay : ça dépend des réponses ci-dessous.

## Ce que fait déjà le moteur (choix par défaut, à confirmer)

- Une carte combattant peut avoir une liste de formes (`formes`). Chaque forme : nom, image, condition, `retour` (revient à la forme d'origine quand la condition n'est plus remplie), et ce qui change : ATQ, PV max (les PV gardent la même proportion), passifs (remplacés), ultime (remplacé, compteurs remis à zéro). Une case vide = inchangé.
- Conditions : **PV sous X %**, **porte un statut** (brûlure, poison, saignement, gel, malédiction, fatigue, étourdi, charme), **après N tours**.
- Vérifié **au début de chaque tour** de la carte, avant tout le reste. La première forme (dans l'ordre de la carte) dont la condition est remplie l'emporte ; une forme suivante peut prendre le relais (enchaînement).
- Statuts, créatures et équipement restent après une transformation. Les gains et pertes d'ATQ du combat sont conservés.
- Journal : « Transformation ! [nom] entre en scène (ATQ, PV) », ou « reprend sa forme d'origine ».

## Questions pour l'auteur

1. **Où ranger les formes ?** Je propose une nouvelle colonne `formes` dans la table des cartes (une liste, comme les passifs). C'est un ajout pur, rien d'existant ne bouge. D'accord ?
2. **Les images des formes** : une illustration composée comme une vraie carte (dessin seul, cadre, écriteau et chiffres générés par l'admin, comme aujourd'hui), ou une image complète déjà prête ? Je conseille la composée : la forme ressemble à une vraie carte, avec ses nouveaux chiffres et ses nouveaux passifs écrits dessus.
3. **Conditions** : en plus de PV sous X %, statut et après N tours, lesquelles veux-tu ? Propositions :
   - **à la mort** : au lieu de mourir, elle se transforme (avec X % de PV) ;
   - **après avoir utilisé son ultime** ;
   - **après avoir tué un adversaire** (en relais) ;
   - **sur un terrain précis** (Orage, Essaim…) ;
   - **avec X créatures en jeu** ;
   - **une chance de X % à chaque tour** ;
   - **déclenchée par un effet** (une magie, un piège ou un ultime « se transforme ») ;
   - **la condition du piège** (réutiliser toute la liste des conditions de piège).
4. **Moment de la vérification** : au début de son tour suffit-il ? Ou faut-il qu'une forme « PV sous X % » se déclenche **tout de suite**, au moment où le coup la fait passer sous le seuil (même pendant le tour adverse) ?
5. **Les PV à la transformation** : garder la même proportion (ce que fait le brouillon), **soigner complètement**, ou un réglage par forme (« soigne X % ») ?
6. **Combien de fois ?** Une transformation peut-elle se refaire après un retour (forme de feu → normale → feu…), ou une seule fois par combat et par forme ?
7. **Embranchements** : forme 1 → forme 2 → forme 3 (progression), et/ou des formes au choix selon la condition (feu OU glace) ? Le brouillon permet les deux (ordre de la liste) ; faut-il pouvoir dire « la forme 3 n'est possible que depuis la forme 2 » ?
8. **Ce qui peut changer, au-delà de ATQ/PV/passifs/ultime** : équipement donné à la transformation ? créature invoquée ? terrain invoqué ? magie ou piège remplacés ? effet immédiat (dégâts de zone, soin, purification) au moment de la transformation ?
9. **Interactions** :
   - une marionnette (fils), un passif copié ou un ultime volé : la transformation les garde ou les annule ?
   - l'exécution, « évite la mort » et la réanimation face à une transformation « à la mort » : laquelle passe en premier ?
   - la mue et la mutation insecte : une carte transformée peut-elle encore muer ?
10. **Collection** : les formes sont-elles des cartes à collectionner à part (comme les versions alternatives), ou seulement montrées dans la fiche de la carte de base ? Je propose : montrées dans la fiche (une galerie « Formes » avec leur condition), pas à collectionner.
11. **Animation** : une transformation spectaculaire (la carte se fissure de lumière, éclate et se reforme avec la nouvelle illustration, onde de choc), et une couleur ou un style par forme ?

## Réponses de l'auteur (3 décembre 2026, nuit)

1-2. Les images des formes sont ajoutées directement avec la carte (dans l'admin) et visibles dans la collection.
3. La liste des conditions : à regarder ensemble.
4. Les moments de vérification : à décider ensemble.
5. Les PV à la transformation : les 3 possibles (même proportion, soin complet, soin de X %), réglable par forme.
6. Il y aura des transformations temporaires (une durée en tours).
7. Embranchements : oui (« la forme 3 seulement depuis la forme 2 »).
8. Autres changements à la transformation (équipement, créature, terrain, magie ou piège, effet immédiat) : oui, tous.
9. Interactions : à lister précisément ensemble.
10. Collection : les formes dans la galerie des cartes (fiche de la carte).
11. Animations : en faire quelques-unes, peut-être n'en garder qu'une.

## Réponses de l'auteur (3 décembre 2026, midi)

- **Conditions** : toutes. En plus des PV sous un seuil, du statut subi et du nombre de tours : l'ultime lancé (ou l'ultime qui *est* la transformation), une créature ou un allié mort, un nombre de coups reçus ou donnés (coups encaissés, esquives, critiques), un effet « transformation » posé par une magie, un piège ou un passif.
- **Plusieurs conditions par forme**, combinées en ET ou en OU au choix.
- **Moment** : dès que la condition est vraie, même pendant le tour adverse (juste après le coup qui la fait passer sous le seuil).
- **Priorité** : la première forme de la liste (ordre de l'admin) dont la condition est vraie.
- **Temporaire** : au choix par forme, une durée en tours ou une condition de retour.
- **Statuts, bonus et malus** : gardés (la transformation ne purge rien, sauf un effet de purge de la forme).
- **Embranchements** : sans limite, chaque forme liste ses formes suivantes (A → B → C).
- **Contre** : l'adversaire ne peut ni empêcher ni annuler une transformation, pour l'instant.
- **Tour** : la transformation est gratuite, elle ne coûte pas le tour.
- **Ultime** : la jauge est gardée, le nouvel ultime a ses propres utilisations.
- **Au changement** : une liste d'effets libres, comme une magie (invocation, équipement, terrain, soin, dégâts…).
- **À la mort** : la transformation passe avant « évite la mort » et la réanimation.
- **Exécution** : l'exécution gagne contre une forme déclenchée sous le même seuil.
- **Fils, ultime volé, passif copié** : tout reste après la transformation.
- **Mue et mutation** : possibles si la forme a le passif.
- **Animations à proposer** : éclat de lumière, fondu sombre, onde de choc.

## Fait (3 décembre 2026)

Moteur complet (toutes les réponses ci-dessus, tests de règles), base (`cartes.formes`, `_deck_combat`), admin (bloc « 🦋 Transformations » : image envoyée dans `formes/`, conditions ET/OU, depuis, durée, retour, stats, PV, passifs, ultime, effets, animation), fiche de la carte (galerie « Transformations »), overlay 3D (trois animations : éclat de lumière, fondu sombre, onde de choc ; la face de la carte change, les chiffres sont écrits en direct), effet `transformation` dans l'éditeur.

Ajouté ensuite (cartes élémentaires, demandé par l'auteur) : la marque de foudre comme statut, et la règle « le statut le plus récent l'emporte » (`recent`, une case pour toutes les formes de la carte).

## À regarder ensemble

- choisir l'animation (ou en garder plusieurs, réglables par forme comme aujourd'hui) ;
- un passif « à l'entrée en jeu » d'une forme (invocation, terrain) ne joue pas : ses effets d'arrivée passent par « En se transformant, elle lance… ».
