# Natures : cahier de conception

Décisions prises avec l'auteur le 8 décembre 2026. Ce n'est pas encore codé : ce document sert de point de départ au chantier. Les points marqués **[à trancher]** restent ouverts.

## Règles communes (validées le 8 décembre 2026)

- Un effet qui ne peut pas toucher une carte (magie « évite la mort » sur une Machine…) est **perdu** ; la pastille s'illumine avec « Insensible ».
- Une carte qui gagne une immunité en cours de combat (transformation) perd **tout de suite** le statut concerné.
- Un échange ou un partage de statuts ne donne jamais à une carte un statut auquel elle est insensible ; copier un passif ne copie pas la nature.
- Deux natures qui se contredisent s'additionnent (sensible au feu +30 % et résistante au feu −20 % : +10 %).
- Les créatures invoquées peuvent avoir une nature (réglée sur la créature).

## Le principe

Une **nature** est l'identité d'un combattant : Machine, Bête, Mort-vivant… C'est un petit lot de règles qui s'applique tout seul en combat, sans occuper de place de passif.

- Les natures sont **créées par l'auteur dans l'admin** (onglet Natures, comme l'Arsenal) : nom, icône, couleur, règles choisies dans des menus. Une nouvelle nature ne demande pas de code.
- Une carte a **au plus 3 natures** (la place de trois pastilles dans l'encoche), réglable dans l'admin.
- Une collection mélange les natures (Horreurs & Chasseurs en contient beaucoup) : la nature se règle **carte par carte**, jamais par collection.
- La transformation peut changer de nature ; les créatures invoquées peuvent en avoir une ; une marionnette (fils) garde la sienne.

### Les règles possibles (menus de l'admin)

| Règle | Effet |
|---|---|
| Insensible à un statut | le statut n'est jamais posé (saignement, poison, gel, brûlure, charme, malédiction…) |
| Ne peut pas recevoir un effet | l'effet est sans action sur elle, quelle qu'en soit la source : passif, magie, piège, ultime (évite la mort, exécution, Glas…) |
| Sensible à | +X % de dégâts (explosions, feu…) ou +X points de chance (contrôle par les fils…) |
| Résistant à | −X % de dégâts |
| Règle spéciale | comportement fixé dans le code, quand un menu ne suffit pas (forge de l'arme vivante, purification qui blesse, rage naturelle) |

## Les natures décidées

### 🤖 Machine
- Insensible au **saignement** et au **poison**.
- **Ne peut pas bénéficier d'« évite la mort »**, quelle qu'en soit la source.
- La **réanimation** et la **Reconstruction** restent possibles : une machine, ça se répare.
- **Sensible aux explosions** : +30 % de dégâts de la détonation, des missiles et des coups détonants de l'attaque de base (liste complète).

### 🐺 Bête
- **Ne peut pas être charmée.**
- **Sensible au poison** : +20 % par tic (les appâts empoisonnés).
- **Sensible aux fils** : +15 points de chance de prise de contrôle quand on lui pose des fils.
- **Rage naturelle** : la première fois que ses PV passent sous 30 %, elle entre en rage I pendant 2 tours, suivie de sa fatigue comme toute rage (seuil et durée réglables). Déjà en rage à ce moment-là : la rage naturelle prolonge la rage en cours au lieu de s'y ajouter.

### 💀 Mort-vivant
- **Ne peut pas être maudit.**
- **Toute purification lui inflige 5 % de ses PV max**, qu'elle vienne de l'adversaire ou de lui-même (c'est pour cela qu'« évite la mort » ne purifie plus). 5 % et non plus : la Transcendance purifie à chaque coup.
- **Ne peut pas être exécuté ni recevoir le Glas.** Les marques d'exécution ne sont pas posées du tout.
- **Chair morte** : soins reçus −30 % (régénération et vol de vie compris).

### ⚙️ Arme vivante
Le passif `arme_vivante` devient une nature :
- ses insensibilités (saignement, poison, gel, marque de foudre) deviennent des règles ordinaires de la nature ;
- ses règles de forge (forge double à 50 %, 6 forges au lieu de 3, forgée par la brûlure, pas d'équipement mais 50 % de leur puissance absorbée) restent une **règle spéciale** ;
- les cartes actuelles passent automatiquement du passif à la nature, et les combats doivent rester identiques à seed égale ;
- ses faiblesses (ajoutées le 8 décembre au soir : elle n'en avait aucune) : **fracture +30 %** (la lame se brise) et **coups critiques reçus +20 %** (le coup sur le point faible).

## Changement de règle lié

**« Évite la mort » ne purifie plus**, pour toutes les cartes (sinon un mort-vivant se blesserait en se sauvant). À annoncer dans les patch notes.

## Natures proposées (revues le 8 décembre 2026 ; Démon et Céleste ajoutés le soir)

Règle d'équilibre : autant d'avantages que de défauts, environ 2 pour 2. Le saignement ne doit pas devenir inutile (seules Machine et Arme vivante y sont insensibles), ni la brûlure trop forte (seuls Insecte et Esprit sylvestre y sont sensibles).

| Nature | Forces | Faiblesses |
|---|---|---|
| 🐉 Dragon | insensible à la brûlure ; souffles +25 % | gel : un niveau de plus à la pose ; critiques et Headshot +30 % |
| 🐛 Insecte | insensible au poison ; 15 % de chances d'empoisonner à l'attaque | brûlure +30 % par tic ; gel : un niveau de plus à la pose |
| 🥷 Senshi, « guerrier » (ninjas et samouraïs réunis) | +10 points d'esquive (plafond d'esquive inchangé) ; ne peut pas être charmé | poison +30 % par tic ; orgueil : contres et blocage avec riposte +20 % contre lui |
| 🪨 Golem | insensible à la fatigue ; −10 % de dégâts de l'attaque de base | fracture +30 % ; lenteur : son ultime se recharge 1 tour plus tard (pas d'esquive en moins : il n'en a pas de base, ça annulerait les cartes et terrains d'esquive) |
| 🎭 Objet animé (marionnettes, poupées, statues, armures hantées…) | ne peut pas être charmé ; saignement −50 % par tic (pas une immunité) | coups tranchants +25 % (Cisaillement, Fauche, Tranchant) ; foudre +20 % (surcharge) |
| 🌿 Esprit sylvestre | soins reçus +20 % (sa DA a déjà beaucoup de régénération) | brûlure +30 % par tic |
| 😈 Démon | insensible à la brûlure ; vol de vie : se soigne de 10 % des dégâts de ses attaques (remplace le « vol de vie +20 % » du début, qui ne faisait rien aux démons sans vol de vie) | toute purification lui coûte 5 % de ses PV max ; foudre +20 % |
| 👼 Céleste | insensible au Glas ; soins reçus +15 % | poison +20 % par tic ; saignement +20 % par tic |
| 🏹 Chasseur (tout personnage qui traque les monstres, pas seulement la collection) | pisteur : ignore 10 points d'esquive de sa cible ; préparé : pièges adverses −20 % | humain : saignement +30 % par tic ; proie des ténèbres : la malédiction dure 1 tour de plus sur lui |

Pas de **Spectre** : les Dimensions auront leur propre DA, en miroir et en reflet. Les **humains** restent sans nature : neutres, sans force ni faiblesse, hors du cycle.

## Le cycle des rivalités

Chaque nature a **une proie** (+10 % de dégâts contre elle, réglable) et **un prédateur**. Le bonus s'additionne aux sensibilités et aux bourreaux, dans le même plafond ; une carte à plusieurs natures cumule leurs proies. À l'écran, une petite flèche entre les deux pastilles montre la rivalité.

1. Dragon > Bête (le prédateur suprême)
2. Bête > Insecte (elle les dévore)
3. Insecte > Esprit sylvestre (il ronge le bois)
4. Esprit sylvestre > Golem (les racines fendent la pierre)
5. Golem > Machine (il écrase les engrenages)
6. Machine > Démon (une machine n'a pas d'âme à corrompre)
7. Démon > Céleste (la corruption des anges)
8. Céleste > Mort-vivant (la lumière purifie les morts)
9. Mort-vivant > Senshi (le guerrier vivant s'épuise face à ce qui ne meurt pas)
10. Senshi > Objet animé (la lame tranche ce qui l'anime)
11. Objet animé > Arme vivante (l'armure hantée s'empare de l'arme)
12. Arme vivante > Chasseur (l'arme maudite se retourne contre celui qui la manie)
13. Chasseur > Dragon (le tueur de dragons)

Sur le site, l'encyclopédie (Natures) montre ce cycle en roue animée : une flèche va de chaque chasseur à sa proie ; survoler une nature éclaire ce qu'elle chasse (vert), qui la chasse (rouge), et liste ses bourreaux et les cartes qui lui résistent.

Ajouter une nature : dans l'admin, « Insérer dans le cycle après… » refait les deux liens (un seul lien existant change) ; une vue montre la roue entière et signale une nature sans proie ou sans prédateur. Une nature peut aussi rester hors du cycle.

## Bourreaux et résistances

Deux effets génériques, en passif, ultime, magie, piège et équipement (Arsenal) :
- **Bourreau de [nature]** : +X % de dégâts contre cette nature ;
- **Résistance à [nature]** : −X % de dégâts reçus des cartes de cette nature.

Une carte peut aussi porter un bonus propre à son rôle (exemples : le bourreau d'Insectes monte la brûlure d'un niveau, celui des Ninjas ignore l'esquive, celui des Morts-vivants renforce ses purifications).

Répartition, pour l'équilibre :
- les bourreaux et résistances sont **généralisés à toutes les collections**, pas réservés aux Chasseurs (qui en ont seulement un peu plus) ;
- chaque nature a des bourreaux dans **au moins 3 collections différentes** ;
- ils se placent carte par carte, selon le lore.

Dans l'encyclopédie, chaque nature affiche ses règles, **qui la chasse** et **qui lui résiste**.

### Valeurs et cumul (décidé le 8 décembre 2026)

- **Une valeur par type** : chaque « sensible à » et chaque « résistant à » a sa propre valeur selon ce qui frappe (brûlure, saignement, poison, explosions, foudre…). Admin > Réglages > Natures donne une **valeur par défaut par type**, qu'une nature peut remplacer sur sa propre ligne.
- Pour un statut, la sensibilité (ou la résistance) agit en **+X % (ou −X %) aux dégâts de chaque tic**, pour tous les statuts : ni niveau en plus, ni durée en plus.
- **Cumul** : sensibilité, bourreau et résistance **s'additionnent** (règle déjà en place pour les % qui viennent de plusieurs sources). Exemple : Machine sensible aux explosions (+30 %), frappée par un bourreau de Machines (+25 %) qui lui résiste aussi (−20 %) : +35 %.
- **Plafond** du total : +100 % ; **plancher** : −75 % (une résistance n'est jamais une immunité). Les deux sont réglables dans l'admin.

## La pastille

- Dessinée **par le code par-dessus la carte**, jamais dans l'image : rien à refaire si la nature change, et elle suit la transformation.
- Un médaillon rond : anneau de la couleur de la nature, icône au centre (PNG carré à fond transparent d'environ 128 px, ou emoji en attendant), réglés dans l'admin.
- **Place** : dans l'encoche du cadre, en haut au centre, pour toutes les raretés. **GGEZ** : sur le dessin, en haut à droite, à l'écart du cadre et du mot GGEZ (essai validé : centre de la pastille à environ 85 % de la largeur et 12 % de la hauteur de la carte). Avec plusieurs natures, les pastilles se placent côte à côte (3 au plus).
- Site : un clic montre le nom de la nature et ses règles ; filtre par nature dans la collection.
- Combat : quand la nature bloque quelque chose, la pastille s'illumine avec « Insensible ». À vérifier : les ceintures ne doivent pas la recouvrir.

## Saisie des natures sur les cartes

- Pré-remplissage : Claude propose une nature pour chacun des combattants (nom, collection, texte), l'auteur corrige le tableau en une fois, puis tout est appliqué dans la base.
- Admin : attribution en masse (filtrer, cocher plusieurs cartes, « Ajouter la nature… » / « Retirer la nature… ») et filtre « Sans nature ».
- L'arme vivante passe en nature automatiquement.

## Découpage prévu

1. **Moteur** : natures et règles (le contrôle des insensibilités de l'arme vivante, déjà centralisé, devient le contrôle de la nature) ; passage de l'arme vivante en nature ; « évite la mort » sans purification ; tests de règles ; combats identiques à seed égale ; glossaire.
2. **Admin et site** : onglet Natures, choix sur la carte, pastille, filtre, page de l'encyclopédie, migration SQL.
3. **Overlay et contre-jeu** : pastille en combat, bourreaux et résistances.
