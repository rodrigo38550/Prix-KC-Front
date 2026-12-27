# Prix KC

Prix KC est une extension Chrome qui suit les prix des boutiques Karmine Corp et Fulllife. Elle vous montre si un article est à un bon prix, et vous prévient quand il passe sous le montant que vous avez choisi.

- **Sur chaque fiche produit** : le prix actuel, le plus bas relevé et l'évolution du prix.
- **Des alertes** : une notification dès que le prix atteint votre seuil.
- **Vos articles suivis** : tous réunis dans la fenêtre de l'extension.

## Installer l'extension

Il vous faut un ordinateur avec Google Chrome.

### 1. Téléchargez l'extension

1. [Téléchargez Prix KC](https://github.com/rodrigo38550/Prix-KC-Front/archive/refs/heads/main.zip) (fichier ZIP).
2. Décompressez le fichier : clic droit, puis **Extraire tout** sur Windows, ou double-clic sur Mac.
3. Rangez le dossier obtenu à un endroit où il pourra rester, par exemple dans vos Documents. Si vous le déplacez ou le supprimez, l'extension cessera de fonctionner.

### 2. Ajoutez-la à Chrome

1. Copiez `chrome://extensions` dans la barre d'adresse de Chrome et appuyez sur Entrée.
2. Activez le **Mode développeur**, en haut à droite.
3. Cliquez sur **Charger l'extension non empaquetée**.
4. Choisissez le dossier `Prix-KC-Front-main`. S'il contient un autre dossier du même nom, choisissez celui de l'intérieur.
5. Pour garder l'icône visible, cliquez sur la pièce de puzzle en haut de Chrome, puis sur l'épingle à côté de **Prix KC**.

### 3. Créez votre compte

1. Cliquez sur l'icône **Prix KC**.
2. Choisissez **Créer un compte**.
3. Entrez votre adresse email et un mot de passe d'au moins 8 caractères.
4. Cliquez sur **Créer mon compte**. Vous êtes connecté tout de suite.

Notez bien votre mot de passe : il n'est pas encore possible de le réinitialiser.

Vous pouvez aussi consulter les prix sans compte. Il est seulement nécessaire pour suivre des articles et recevoir des alertes.

## Utiliser l'extension

### Créer une alerte

1. Ouvrez un article sur [karminecorp.fr](https://www.karminecorp.fr) ou [full.life](https://full.life).
2. Dans l'encadré **Prix KC**, sous le bouton d'achat, entrez le prix qui vous intéresse ou choisissez **−10 %** ou **−20 %**.
3. Cliquez sur **Créer l'alerte**.

Quand le prix atteint votre seuil, Chrome affiche une notification. Cliquez dessus pour ouvrir l'article. Chrome doit être ouvert pour que vous la receviez.

### Voir l'évolution d'un prix

Cliquez sur **Voir l'historique** dans l'encadré, ou sur l'icône de graphique à côté d'un article suivi. Passez la souris sur la courbe pour voir le prix à chaque date.

Les prix ne sont pas relevés en continu : la date du dernier relevé est toujours indiquée.

### Gérer vos articles

Cliquez sur l'icône **Prix KC** pour retrouver vos articles suivis. Cliquez sur une alerte pour la modifier ou la retirer, et sur la corbeille pour ne plus suivre un article.

Le nombre affiché sur l'icône correspond aux alertes atteintes.

## Mettre à jour l'extension

1. Téléchargez à nouveau le fichier ZIP et décompressez-le.
2. Remplacez les fichiers de votre dossier actuel par les nouveaux.
3. Dans `chrome://extensions`, cliquez sur la flèche **Actualiser** de Prix KC.

Votre compte et vos alertes sont conservés.

## Un problème ?

| Ce que vous voyez | Ce qu'il faut faire |
|---|---|
| Chrome ne trouve pas le fichier manifeste | Choisissez le dossier qui contient le fichier `manifest.json`. |
| L'encadré Prix KC n'apparaît pas sur un article | Rechargez la page. |
| Un `!` sur l'icône | Votre session a expiré : cliquez sur l'icône et reconnectez-vous. |
| « Serveur injoignable » | Vérifiez votre connexion internet, puis réessayez. |
| Aucune notification | Vérifiez que votre ordinateur autorise les notifications de Chrome. |

## Vos données

Votre adresse email, votre mot de passe (chiffré) et vos articles suivis sont enregistrés sur le serveur de Prix KC pour faire fonctionner votre compte. L'encadré ne s'affiche que sur les fiches produit de Karmine Corp et Fulllife.
