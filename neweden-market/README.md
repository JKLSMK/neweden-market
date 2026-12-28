# New Eden Market — comparateur EVE Online

Site statique en français, prêt pour **GitHub Pages**. Il compare les meilleurs ordres d'achat et de vente des minerais, gaz, minéraux et matériaux lunaires dans les cinq grands hubs NPC : Jita, Amarr, Dodixie, Rens et Hek.

## Mise en ligne sur GitHub Pages

1. Crée un dépôt GitHub public, par exemple `neweden-market`.
2. Décompresse ce dossier et ajoute `index.html`, `styles.css`, `app.js` et `README.md` à la racine du dépôt.
3. Dans GitHub : **Settings → Pages → Build and deployment → Deploy from a branch**.
4. Sélectionne `main` et `/ (root)`, puis **Save**.
5. GitHub publiera le site à l'adresse `https://TON-PSEUDO.github.io/neweden-market/`.

## Données et fonctionnement

- Marché : API publique EVE Swagger Interface (ESI), serveur Tranquility.
- Résolution des noms d'objets : API TypeID de Fuzzwork.
- Hubs et stations NPC : Jita, Amarr, Dodixie, Rens et Hek.
- Cache navigateur : 4 minutes ; l'ESI applique son propre cache, généralement jusqu'à 5 minutes pour les ordres de marché.
- « Acheter immédiatement » = meilleur ordre de vente disponible dans la station.
- « Vendre immédiatement » = meilleur ordre d'achat disponible dans la station.
- Le volume indiqué est le volume restant total de tous les ordres à cette station ; il ne garantit pas qu'un seul ordre au meilleur prix puisse absorber tout le volume.

## Limites importantes

- Les ordres des structures joueurs ne sont pas inclus dans cette version publique. Leur lecture via l'ESI nécessite une authentification et des autorisations adaptées.
- Les hubs suivis sont les stations NPC principales, pas toutes les stations des régions.
- Les prix sont en ISK et n'intègrent ni taxes, ni frais de courtage, ni coût/risque de transport.
- Les APIs externes doivent être accessibles depuis le navigateur. Si un fournisseur modifie son API ou ses règles CORS, la recherche d'objets ou les prix peuvent temporairement échouer.

## Sources

- ESI : https://esi.evetech.net/ui/
- CCP EVE Online : https://www.eveonline.com/
- Fuzzwork TypeID : https://www.fuzzwork.co.uk/api/

Projet communautaire indépendant, non affilié à CCP Games.
