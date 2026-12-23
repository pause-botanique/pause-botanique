# @Pause.Botanique : 30 carrousels prêts à publier

## Contenu du dossier
- `posts/NN-sujet/` : un dossier par post, avec `slide_1.png` à `slide_5.png` (1080×1350) et `legende.txt`.
- `contenus.json` : **la source** des textes. Modifie ce fichier, puis relance le script.
- `contenus.csv` : les mêmes textes avec les colonnes du Google Sheet (Fichier → Importer dans Google Sheets).
- `generer_visuels.mjs` : contrôle les textes et génère le CSV, les légendes et les images.

## Profil et calendrier
- `profil/photo_profil.png` : photo de profil (1080×1080, prévue pour le recadrage rond d'Instagram).
- `profil/bio.txt` : identifiant `@pause.botanique`, nom affiché, catégorie et bio (≤ 150 caractères).
- `calendrier.csv` : date et heure de chaque post (lancement le 23/12/2026 : « Bienvenue » + fiches 1 à 10 ; puis 1 par jour à 18 h 30 jusqu'au 12/01/2027).
  La même date est dans la colonne `Date_Publication` de `contenus.csv` et sur la page d'aperçu.
- Pour changer la date de départ, l'heure ou le rythme : modifie `DEBUT`, `HEURE` et `RYTHME` (en jours) en haut de
  `generer_visuels.mjs`, puis relance le script. Pour 3 posts par semaine, mets environ `RYTHME = 2`.

## Publication automatique
Le robot (`robot/publier.mjs`, lancé chaque jour par GitHub Actions) publie un post par jour à 18 h 30 (et tous les posts en retard, espacés de 10 min, s'il y en a plusieurs).

**Ajouter des fiches** : ajoute-les à la fin de `contenus.json` (mêmes champs, `motif` compris), lance `node generer_visuels.mjs`, puis `git add -A && git commit -m "Nouvelles fiches" && git push`. Elles partiront à la suite, une par jour.
Installation et suivi : voir **ROBOT.md**. Images envoyées à Instagram : `posts/NN-…/slide_N.jpg` (l'API n'accepte que le JPEG).

## Modifier un texte ou ajouter des posts
```bash
cd pause-botanique   # le dossier du projet
node generer_visuels.mjs --check   # contrôles uniquement
node generer_visuels.mjs           # tout régénérer
node generer_visuels.mjs 3 12      # seulement les posts 3 et 12
```
Contrôles automatiques : 25 mots max par slide, pas d'emoji, pas de « guérit/soigne »,
mention grossesse/enfants sur chaque sujet d'huile essentielle, légende de 55 à 95 mots avec une question,
5 hashtags et la mention légale à la fin. Le script signale aussi tout texte qui déborde de l'image.

Taille des textes : `ECHELLE` dans le script (1.5 par défaut ; 1 = tailles exactes du guide Canva, très petites sur téléphone).

## Notes techniques
- Polices Lora et Montserrat (licence OFL) dans `fonts/`, intégrées aux images.
- Chromium (Playwright) a besoin de `libnss3`, `libnspr4` et `libasound2`. Elles ont été extraites sans sudo dans `.libs/`.
  Sur une autre machine : `sudo npx playwright install-deps chromium`.

> Avant de publier, relis les fiches : ce sont des contenus santé. Le ton et les mentions respectent le prompt,
> mais une relecture humaine reste indispensable.
