# KCorp & Fulllife Price Tracker

Extension Chrome qui suit l'évolution des prix des produits Karmine Corp et Fulllife. Elle affiche un historique directement sur les pages produit et permet de gérer les alertes depuis le popup de l'extension.

## Fonctionnalités

- Affichage du prix actuel et d'un mini-graphe sur les pages produit.
- Consultation de l'historique complet dans une page dédiée.
- Périodes d'analyse : 7 derniers jours calendaires, 30 derniers jours calendaires ou historique complet. Tous les relevés de la période sont affichés.
- Indicateurs de prix minimum, maximum, actuel et variation.
- Dates et heures précises au survol des points du graphique.
- Détection des relevés effectués pendant une période de promotion.
- Création de compte, connexion et déconnexion.
- Ajout d'un prix cible pour recevoir une alerte.
- Suppression des produits suivis depuis le popup.

## Installation locale

1. Démarrer l'API du projet `Prix-KC-Back`.
2. Ouvrir `chrome://extensions` dans Chrome.
3. Activer le **Mode développeur**.
4. Cliquer sur **Charger l'extension non empaquetée**.
5. Sélectionner le dossier `Prix-KC-Front`.
6. Ouvrir une page produit Karmine Corp ou Fulllife, puis cliquer sur l'icône de l'extension.

Après une modification des fichiers de l'extension, utiliser le bouton **Actualiser** sur sa carte dans `chrome://extensions`.

## Utilisation

### Suivre un produit

1. Ouvrir un produit sur `karminecorp.fr` ou `full.life`.
2. Saisir un prix cible dans le widget injecté sur la page.
3. Cliquer sur **Suivre le prix**.
4. Se connecter au préalable depuis le popup si nécessaire.

### Consulter le graphique complet

1. Ouvrir le popup de l'extension.
2. Se connecter.
3. Dans la liste des articles suivis, cliquer sur le bouton `↗` du produit.
4. Utiliser les boutons `7J`, `30J` ou `Tout` pour changer la période.
5. Survoler un point pour afficher le prix et l'horodatage du relevé.

La vue détaillée s'ouvre dans un nouvel onglet afin de disposer de suffisamment d'espace pour le graphique.

## Configuration

L'URL de l'API est définie dans les scripts de l'extension :

```js
const API_URL = 'https://prix-kc.reisrodrigo.com';
```

Elle apparaît actuellement dans `content/content.js`, `popup/popup.js` et `popup/graph.js`. Pour utiliser une API locale, remplacer cette valeur dans ces trois fichiers, par exemple par `http://localhost:3000`.

L'API doit notamment fournir les routes suivantes :

- `POST /api/auth/register`
- `POST /api/auth/login`
- `GET /api/favorites`
- `POST /api/favorites`
- `DELETE /api/favorites/by-id/:favoriteId`
- `GET /api/products/:id/history`

## Structure

```text
Prix-KC-Front/
├── manifest.json          # Configuration Manifest V3
├── content/
│   ├── content.js         # Widget injecté sur les pages produit
│   └── content.css
├── popup/
│   ├── popup.html         # Popup de connexion et liste des favoris
│   ├── popup.js
│   ├── popup.css
│   ├── graph.html         # Vue détaillée de l'historique
│   ├── graph.js
│   └── graph.css
└── icons/                 # Icônes de l'extension
```

## Permissions

- `storage` : conserve localement le token de session et l'adresse email.
- Accès à `prix-kc.reisrodrigo.com` : communication avec l'API.
- Accès aux domaines Karmine Corp et Fulllife : injection du widget de suivi sur les pages produit.

## Compatibilité

L'extension cible Google Chrome et les navigateurs Chromium compatibles avec Manifest V3. Elle nécessite une connexion réseau vers l'API pour charger les favoris et l'historique des prix.
