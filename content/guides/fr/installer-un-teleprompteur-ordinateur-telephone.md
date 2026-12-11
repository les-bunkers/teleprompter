---
title: "Installer un téléprompteur en ligne gratuit, pas à pas"
description: "Installe un téléprompteur en ligne gratuit sur ton ordinateur, avec ton téléphone comme télécommande. Mode miroir, OBS, plusieurs écrans, raccourcis."
h1: "Installer un téléprompteur avec ton ordinateur et ton téléphone"
lead: "Ce guide t'amène du premier clic jusqu'à l'enregistrement: ton texte sur un écran près de la caméra, ton téléphone comme télécommande. Il couvre aussi le mode miroir, OBS et vMix."
slug: installer-un-teleprompteur-ordinateur-telephone
alt: teleprompter-setup-laptop-phone
updated: 2026-12-11
faq:
  - q: "Est-ce que le téléprompteur en ligne est vraiment gratuit?"
    a: "Oui. Il n'y a pas de compte à créer et pas de publicité. Le code est ouvert et publié sur GitHub."
  - q: "Comment utiliser mon téléphone comme télécommande de téléprompteur?"
    a: "Ouvre une salle, puis scanne avec ton téléphone le code QR affiché sur le téléprompteur vide. Tu peux aussi ouvrir l'adresse de ta salle sur ton téléphone en ajoutant /remote après le nom de la salle."
  - q: "Est-ce que le téléprompteur suit ma voix?"
    a: "Seulement dans les studios Les Bunkers, pour l'instant. Ailleurs, le suivi vocal est grisé, parce que la reconnaissance vocale se paie à l'heure. Le texte défile alors à la vitesse que tu choisis, avec ton téléphone ou le clavier."
  - q: "Est-ce que mon texte reste privé?"
    a: "Ta salle est un lien public: toute personne qui a l'adresse peut y entrer. La salle est effacée une heure après le dernier changement, une fois que plus personne n'y est connecté."
---

## Ce qu'il te faut

Il te faut un écran avec un navigateur web, placé près de ta caméra: un ordinateur portable, une tablette ou un moniteur branché à un ordinateur. Ton téléphone sert de télécommande. Tu n'as pas de compte à créer ni de logiciel à installer.

J'ai créé ce téléprompteur pour mes studios Les Bunkers, puis j'ai rendu la version en ligne gratuite. En français, l'application s'appelle Télésouffleur.

## Étape 1: ouvre une salle

Va sur [teleprompter.bunkers.studio/new?lang=fr](/new?lang=fr). Le téléprompteur crée une salle avec un identifiant au hasard et t'y amène. L'adresse que tu vois maintenant dans ton navigateur est celle de ta salle. Tous les appareils qui ouvrent cette adresse voient le même texte et le même défilement.

## Étape 2: connecte ton téléphone

Tant que le téléprompteur est vide, il affiche un code QR. Scanne-le avec l'appareil photo de ton téléphone: la télécommande s'ouvre dans ton navigateur.

Elle te permet de lancer et d'arrêter le défilement, de changer la vitesse, de reculer ou d'avancer d'un pas, de modifier le texte et d'ouvrir les réglages. Garde le téléphone dans ta main ou sur la table, hors du cadre.

Si ton texte est déjà chargé, clique sur Téléphone dans la barre au bas du prompteur pour revoir le code QR.

## Étape 3: ajoute ton texte

Colle ton texte depuis Google Docs, Word ou n'importe quel éditeur. Le gras, l'italique, les titres et les listes restent en place. Tu peux aussi charger un fichier .txt, .docx ou .rtf, ou modifier le texte depuis ton téléphone. Un texte d'exemple est offert si tu veux tester l'installation avant d'avoir ton script.

Pour préparer un texte qui se lit bien, le guide pour [écrire un texte pour téléprompteur](/fr/guides/ecrire-un-texte-pour-teleprompteur) donne la méthode complète.

## Étape 4: place l'écran près de l'objectif

Plus le texte est proche de l'objectif, moins ton regard s'en éloigne à l'image.

- Avec un ordinateur portable et sa caméra intégrée, réduis la fenêtre du navigateur et monte-la tout en haut de l'écran, juste sous la caméra.
- Avec une caméra externe, place une tablette ou un moniteur directement sous l'objectif.
- Avec une vitre de prompteur, l'écran se couche sous la vitre et le texte se reflète devant l'objectif. Lis la section sur le mode miroir plus bas.

Recule autant que ton installation le permet, puis ajuste la taille du texte. Le guide [Comment lire un téléprompteur naturellement](/fr/guides/lire-un-teleprompteur-naturellement) explique comment la distance change ce que la caméra voit de ton regard.

## Étape 5: règle la lecture

Dans les réglages, tu choisis la taille du texte (de 12 à 200 px), les marges de gauche et de droite (de 0 à 45%), l'interligne, l'espacement des paragraphes, l'alignement, la police et le contraste du texte. La vitesse va de 5 à 500 pixels par seconde.

Règle d'abord l'apparence, puis la vitesse: un texte plus gros demande une vitesse plus élevée pour le même rythme de lecture. Le guide sur les [mots par minute au téléprompteur](/fr/guides/teleprompteur-mots-par-minute) explique ce lien et t'aide à estimer la durée de ton texte.

## Plusieurs écrans, une seule salle

Ouvre la même adresse sur autant d'écrans que tu veux, par exemple le moniteur sous la caméra et l'ordinateur de la personne qui t'aide. Le texte, les réglages, la lecture et la position du défilement restent synchronisés en direct.

Le texte se met en page à partir d'une largeur de référence de 1920 pixels. Un grand moniteur et un petit portable affichent donc les mêmes lignes, coupées aux mêmes endroits.

## Le mode miroir pour une vitre de prompteur

Une vitre semi-réfléchissante reflète l'écran placé dessous, et le reflet inverse le texte. Sur l'écran qui est sous la vitre, active « Inverser le texte » dans les réglages, ou ajoute `?mirror=1` à la fin de l'adresse de ta salle. Si l'adresse contient déjà un `?`, ajoute plutôt `&mirror=1`.

Les paramètres d'adresse s'appliquent seulement à l'écran qui les utilise. Ton téléphone et tes autres écrans continuent d'afficher le texte à l'endroit.

## Le téléprompteur dans OBS ou vMix

Si ton écran de prompteur est alimenté par OBS ou vMix, ajoute l'adresse de ta salle comme source navigateur, avec `?hud=0` à la fin. Ce paramètre cache les contrôles et donne une image propre, avec seulement le texte. `?hud=1` les garde affichés en tout temps.

Tu contrôles ensuite le défilement avec ton téléphone ou depuis un autre écran ouvert sur la même salle.

## Texte trop petit ou trop gros sur un écran

Sur un écran haute densité, l'affichage peut sembler trop petit ou trop gros. Ajoute `?scale=` à l'adresse avec une valeur de `0.5` à `3`, par exemple `?scale=1.5` pour agrandir ou `?scale=0.75` pour réduire. Comme la taille du texte est partagée par toute la salle, ce paramètre te permet d'ajuster un seul écran sans toucher aux autres.

## Les raccourcis clavier

Sur l'ordinateur qui affiche le téléprompteur, le clavier et la souris suffisent pour contrôler la lecture.

| Touche | Action |
|---|---|
| Espace | Lecture ou pause |
| Flèches Haut et Bas | Changer la vitesse |
| Flèches Gauche et Droite | Reculer ou avancer d'un pas |
| Échap | Retour au début |
| + et − | Agrandir ou réduire le texte |
| F | Plein écran |
| Molette de la souris | Faire défiler le texte |

La longueur du pas des flèches Gauche et Droite se règle dans les réglages.

## Ta salle est un lien public

L'adresse de ta salle n'est pas secrète: toute personne qui a le lien peut y entrer et voir ton texte. Évite d'y coller un texte confidentiel, et garde toujours ton script original dans ton propre document.

La salle est effacée une heure après le dernier changement, une fois que plus personne n'y est connecté. Pour ton prochain tournage, ouvre une nouvelle salle et colle ton texte.

Le téléprompteur est gratuit, sans compte et sans publicité, et son code est ouvert sur [GitHub](https://github.com/les-bunkers/teleprompter). Le texte défile à la vitesse que tu règles: le suivi vocal est réservé aux studios Les Bunkers pour l'instant.

[Ouvre une salle](/new?lang=fr), scanne le code QR avec ton téléphone et fais une première lecture avec ton vrai texte.
