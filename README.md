# KCorp & Fulllife Price Tracker

Extension Chrome qui suit l'évolution des prix des produits Karmine Corp et Fulllife. Elle affiche un historique directement sur les pages produit et permet de gérer les alertes depuis le popup de l'extension.

## Fonctionnalités

- Sous le bouton d'achat des pages produit : prix actuel, comparaison avec le plus bas relevé et mini-graphe.
- Consultation de l'historique complet dans une page dédiée.
- Périodes d'analyse : 7, 30 ou 90 derniers jours calendaires, ou historique complet.
- Indicateurs de prix minimum, maximum, actuel et variation.
- Prix, date et heure de chaque relevé au survol du graphique ou avec les flèches du clavier, et tableau des changements de prix.
- Mise en évidence des périodes de promotion.
- Ancienneté du dernier relevé affichée, et signalée à partir de 3 jours.
- Création de compte, connexion et déconnexion. Une session expirée est signalée par un `!` sur l'icône.
- Ajout, modification et retrait d'un prix cible depuis le widget, le popup ou la page historique ; les trois restent synchronisés.
- Recherche et tri dans le popup à partir de 6 articles suivis.
- **Alertes** : vérification toutes les heures, notification Chrome quand un prix cible est atteint (puis à chaque nouvelle baisse) et badge sur l'icône avec le nombre d'alertes atteintes.
- Suivi possible d'un produit tout juste sorti, même s'il n'a pas encore été relevé par le robot.
- Suppression des produits suivis depuis le popup, avec annulation possible, ou depuis le widget.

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
2. Saisir un prix cible dans le widget, sous le bouton d'achat, ou choisir un raccourci (−10 %, −20 %, plus bas relevé).
3. Cliquer sur **Créer l'alerte**.
4. Sans session ouverte, la fenêtre de connexion s'affiche ; l'alerte est créée dès la connexion.

### Consulter le graphique complet

1. Cliquer sur **Voir l'historique** dans le widget, ou sur l'icône de graphique d'un article dans le popup.
2. Utiliser les boutons `7 j`, `30 j`, `90 j` ou `Tout` pour changer la période.
3. Survoler le graphique pour afficher le prix et l'horodatage d'un relevé.

La vue détaillée s'ouvre dans un nouvel onglet afin de disposer de suffisamment d'espace pour le graphique.

## Configuration

L'URL de l'API est définie une seule fois, dans `config.js` :

```js
const API_URL = 'https://prix-kc.reisrodrigo.com';
```

Pour utiliser une API locale, remplacer cette valeur (par exemple par `http://localhost:3000`) et ajouter `http://localhost:3000/*` dans `host_permissions` du manifest.

L'API doit notamment fournir les routes suivantes :

- `POST /api/auth/register`
- `POST /api/auth/login`
- `GET /api/favorites`
- `POST /api/favorites` (création ou modification du prix cible)
- `DELETE /api/favorites/:productId`
- `GET /api/products/:id/history`

## Structure

```text
Prix-KC-Front/
├── manifest.json          # Configuration Manifest V3
├── config.js              # URL de l'API et appels réseau
├── shared/
│   ├── utils.js           # Formats, session, favoris (commun à toutes les vues)
│   └── chart.js           # Courbe de prix (widget et page historique)
├── background.js          # Service worker : vérification des alertes, notifications, badge
├── content/
│   ├── content.js         # Widget injecté sur les pages produit
│   └── styles.js          # Styles du widget, isolés de ceux de la boutique (shadow DOM)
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

- `storage` : conserve localement le token de session, l'adresse email, la dernière liste d'articles suivis et les alertes déjà notifiées.
- `alarms` : planifie la vérification horaire des prix cibles.
- `notifications` : affiche une notification quand un prix cible est atteint.
- Accès à `prix-kc.reisrodrigo.com` : communication avec l'API.
- Accès aux domaines Karmine Corp et Fulllife : injection du widget de suivi sur les pages produit.

## Compatibilité

L'extension cible Google Chrome et les navigateurs Chromium compatibles avec Manifest V3. Elle nécessite une connexion réseau vers l'API pour charger les favoris et l'historique des prix.
