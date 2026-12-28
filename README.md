# New Eden Market 2.0 — comparateur de marchés EVE Online

Version française, statique et compatible GitHub Pages. Le mode complet interroge les ordres publics ESI par type d'objet dans toutes les régions de Tranquility, puis regroupe les ordres NPC par station. Le mode rapide conserve le comparatif des cinq hubs majeurs.

## Installation GitHub Pages

1. Décompresser l'archive.
2. Copier `index.html`, `styles.css`, `app.js` et `README.md` à la racine du dépôt GitHub.
3. Dans **Settings → Pages**, conserver le déploiement depuis la branche `main` et le dossier `/ (root)`.
4. Après le commit, attendre la publication GitHub Pages.

## Fonctionnement

- **Tous les marchés NPC détectés** : récupère la liste des régions via ESI, interroge les ordres d'un objet dans chaque région, puis agrège les ordres par station NPC.
- **5 grands hubs** : mode rapide limité à Jita, Amarr, Dodixie, Rens et Hek.
- Recherche des objets par nom via l'API TypeID Fuzzwork.
- Affiche le meilleur ordre de vente (prix auquel acheter immédiatement), le meilleur ordre d'achat (prix auquel vendre immédiatement), les volumes restants et le nombre d'ordres.
- Calcule l'écart brut entre le meilleur achat et la meilleure vente repérés dans l'ensemble du périmètre. Ce chiffre est indicatif : il ne tient pas compte des taxes, du courtage, du transport, du risque ni de la profondeur disponible au meilleur prix.
- Cache en mémoire du navigateur : 4 minutes. Les données ESI sont elles-mêmes mises en cache par CCP.
- Le scan complet est plus lent et génère plusieurs requêtes par objet (une par région, plus la résolution des stations). Comparer peu d'objets à la fois est recommandé.

## Limites ESI importantes

- Le scan complet agrège les stations NPC visibles dans les marchés régionaux. Il ne prétend pas découvrir les structures Upwell privées ou toutes les structures publiques.
- Les ordres de vente des structures joueurs ne sont pas inclus dans le flux public des ordres régionaux. Pour lire le marché d'une structure, ESI demande un accès OAuth avec le scope `esi-markets.structure_markets.v1` et un personnage ayant accès à cette structure. Il n'existe pas de liste publique universelle de tous les marchés de structures.
- Les ordres d'achat de structures peuvent apparaître dans les données régionales dans certains cas (ordres à portée régionale), mais cette version les ignore volontairement afin de ne pas présenter une structure comme une station NPC.
- Le résultat affiche les stations NPC ayant des ordres actifs pour l'objet choisi ; ce n'est pas une liste statique de tous les lieux de marché du jeu.
- Les APIs externes doivent être accessibles depuis le navigateur. Les erreurs ESI temporaires (429/5xx) font l'objet de quelques nouvelles tentatives.

## Sources

- ESI : https://esi.evetech.net/ui/
- Documentation des marchés de structures : https://docs.esi.evetech.net/docs/scenarios/structure_markets.html
- Fuzzwork TypeID : https://www.fuzzwork.co.uk/api/

Projet communautaire indépendant, non affilié à CCP Games. EVE Online et tous les éléments associés sont des marques de CCP hf.


## Distances depuis ton système en jeu

Dans le bloc « Ton emplacement en jeu », saisis le nom de ton système solaire actuel (par exemple Perimeter ou Jita), puis clique sur « Définir ». Le site résout le système via ESI, mémorise ce choix dans le navigateur et calcule le nombre de sauts vers chaque station trouvée avec l'itinéraire le plus court. Les distances sont des sauts de portes stellaires, pas des années-lumière ni une distance géographique réelle. Le choix reste local au navigateur et peut être modifié à tout moment.


## Catalogue minage étendu

Le mode minage recherche aussi les variantes de minerais d'astéroïdes par grade (II/III/IV lorsque disponibles), les minerais lunaires (formes standard, enrichies et jackpot) et leurs versions compressées. Les noms qui ne correspondent pas à un type existant sur Tranquility sont ignorés automatiquement. Le rendement ISK/m³ est calculé avec le volume EVE du type sélectionné : pour un minerai compressé, il représente la valeur par volume de transport, et non une augmentation du rendement d'extraction. Le scan complet peut prendre plusieurs minutes en raison du nombre de types et de régions interrogés.
