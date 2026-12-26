# Reprendre le projet sur un autre ordinateur (ou avec un autre compte Claude)

Tout le projet vit dans ce dépôt GitHub : fiches, vérifications, visuels, Reels, sons, robot.
Le robot tourne chez GitHub : il continue de publier même si l'ordinateur d'origine disparaît.

## Ce qu'il faut garder précieusement
- Les identifiants du **compte GitHub anonyme** (propriétaire du dépôt) et sa double authentification.
- Les identifiants du **Gmail dédié** (compte Instagram et application Meta).
- Le jeton Instagram est stocké dans GitHub (Settings → Secrets → `IG_TOKEN`) : il ne se perd pas.

## Repartir de zéro
1. Installer Node 22+ et Git, puis Claude Code.
2. `git clone https://github.com/pause-botanique/pause-botanique.git && cd pause-botanique && npm install`
3. Configurer l'identité anonyme **dans ce dépôt uniquement** :
   `git config user.name "pause-botanique"` et `git config user.email "pause-botanique@users.noreply.github.com"`
4. Navigateur pour les visuels : `npx playwright install chromium` (sous WSL/Linux sans droits sudo : voir LISEZMOI.md, bibliothèques dans `.libs/`).
5. Demander à Claude de lire `REPRISE.md`, `LISEZMOI.md` et `ROBOT.md` avant toute modification.

## Règles du projet (à rappeler à Claude)
- **Anonymat** : le compte ne doit jamais être relié à l'identité réelle ni à un employeur. Aucune donnée personnelle,
  aucun chemin d'ordinateur personnel dans les fichiers publiés. Vérifier avant chaque push que rien de personnel n'apparaît.
- **Vérification obligatoire** : toute fiche nouvelle ou modifiée est relue par un agent « pharmacien / phytothérapeute /
  aromatologue » avec sources officielles (EMA, ANSM, ANSES, Vidal…), corrections appliquées, puis enregistrée avec
  `node outils/enregistrer_verifications.mjs resultats.json AAAA-MM-JJ`. Sans cela, le verrou bloque génération et publication.
- **Autonomie** : le robot doit tourner sans intervention quotidienne (4 passages par jour, rattrapage, jamais de doublon,
  1 fiche + 1 Reel par jour, alerte e-mail seulement si toute la journée échoue). Toute évolution doit garder cette propriété.
- **Ton** : « traditionnellement utilisé pour… », jamais de promesse de guérison ; mention légale en fin de légende.
- Fiches : 5 slides, 40 mots maximum par slide (30 visés), légende de 55 à 95 mots, 5 hashtags, une question.

## Ce qui n'est pas dans ce dépôt
- Les fichiers de travail hors projet (guide PDF payant, maquettes) : à conserver à part, dans un espace privé
  (le dépôt est public : n'y mettre rien qui soit destiné à la vente).
