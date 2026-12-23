# Robot de publication automatique

Chaque jour vers 18 h 30, GitHub lance `robot/publier.mjs`. Le robot publie le carrousel du jour sur
@pause.botanique via l'API officielle d'Instagram, puis note dans `robot/publies.json` ce qui est parti.
Il tourne même si ton PC est éteint. Il n'a pas besoin de Page Facebook et c'est gratuit.

**Sécurités intégrées**
- Un seul post par jour au maximum.
- Il ne republie jamais une légende déjà présente sur le compte.
- Il vérifie que les 5 images sont accessibles avant de lancer quoi que ce soit.
- Si quelque chose échoue, rien n'est publié et il réessaie le lendemain.

---

## Installation (environ 45 min, une seule fois)

### 1. Vérifier le compte Instagram
Le compte doit être **professionnel** (Créateur ou Entreprise). Un compte personnel ne peut pas publier via l'API.

### 2. Créer le compte GitHub et le dépôt
1. Va sur **github.com** → *Sign up*, avec ta nouvelle adresse Gmail.
2. En haut à droite : **+** → *New repository*.
   - Nom : `pause-botanique`
   - **Public**, obligatoire : Instagram télécharge les images depuis le dépôt, elles doivent donc être accessibles.
     Le dépôt ne contient que les textes et visuels, qui seront de toute façon publics sur Instagram. Aucun mot de passe ni jeton n'y figure.
   - Ne coche **rien** d'autre (pas de README) → *Create repository*.
3. Crée un jeton pour envoyer le projet : photo de profil → *Settings* → *Developer settings* →
   *Personal access tokens* → *Tokens (classic)* → *Generate new token (classic)*.
   - Coche **`repo`** et **`workflow`**, choisis une expiration de 30 jours → *Generate*. Copie le jeton (`ghp_…`).

### 3. Envoyer le projet sur GitHub
Dans le terminal (remplace `TON-PSEUDO` par ton identifiant GitHub) :
```bash
cd pause-botanique   # le dossier du projet
git add -A && git commit -m "Pause Botanique : 30 carrousels et robot de publication"
git remote add origin https://github.com/TON-PSEUDO/pause-botanique.git
git push -u origin main
```
Au moment du push, Username = ton identifiant GitHub, Password = le jeton `ghp_…` (pas ton mot de passe).

### 4. Obtenir le jeton Instagram (application Meta)
1. Va sur **developers.facebook.com** → *Commencer*. La connexion se fait avec ton compte Facebook :
   c'est seulement ton espace développeur, rien n'est visible publiquement.
2. *Mes apps* → **Créer une app** → cas d'usage *Autre* ou *Gérer les messages et contenus sur Instagram* → type **Entreprise** (Business).
   Nom : `Robot Pause Botanique`.
3. Dans l'app, ajoute le produit **Instagram** → *Configuration de l'API avec la connexion professionnelle Instagram*
   (en anglais : *API setup with Instagram business login*).
4. Dans *Générer des jetons d'accès*, clique sur **Ajouter un compte**, connecte-toi avec @pause.botanique et accepte,
   puis clique sur **Générer un jeton** à côté du compte. Copie le jeton : une longue suite de caractères, valable **60 jours**.
   - Si Meta demande d'abord d'inviter le compte comme **testeur** : *Rôles de l'app* → *Testeurs Instagram* → ajoute
     `pause.botanique`. Ensuite, dans Instagram : Paramètres → *Apps et sites web* → *Invitations de testeur* → Accepter.
   - Laisse l'app en **mode développement** : pour publier sur ton propre compte, pas besoin de validation par Meta.

### 5. Donner le jeton au robot
Sur GitHub, dans ton dépôt : *Settings* → *Secrets and variables* → *Actions* → **New repository secret**.
- Name : `IG_TOKEN`
- Secret : colle le jeton Instagram → *Add secret*.

Le jeton reste chiffré chez GitHub. Il n'apparaît jamais dans le dépôt ni dans les journaux.

### 6. Lancer un essai
Onglet **Actions** → active les workflows si GitHub le demande → **Publier le post du jour** → *Run workflow*
(laisse la case **Essai** cochée) → *Run workflow*.
Ouvre l'exécution : tu dois lire `✓ Essai réussi : tout est prêt, rien n'a été publié.`

C'est terminé : à partir du **lundi 28 décembre**, un post part chaque jour vers 18 h 30.
GitHub lance parfois les tâches planifiées avec un retard de 5 à 30 minutes.

---

## Ensuite
- **Suivi** : onglet *Actions* sur GitHub (une coche verte par jour), ou directement sur Instagram.
  En cas d'échec, GitHub t'envoie un e-mail.
- **Ne programme pas les mêmes posts à la main dans Instagram**, sinon ils risquent de partir deux fois.
- **Jeton** : il expire 60 jours après sa création, donc vers fin février si tu le crées maintenant. C'est après le dernier post (26/01).
  Pour d'autres posts plus tard : refais l'étape 4 (*Générer un jeton*) puis mets à jour le secret `IG_TOKEN`.
- **Heure d'été** (à partir du 28 mars) : dans `.github/workflows/publier.yml`, remplace `30 17` par `30 16`.
- **Modifier un post avant sa date** : modifie `contenus.json`, relance `node generer_visuels.mjs`, puis
  `git add -A && git commit -m "Correction" && git push`.
- **Jour manqué** (panne, jeton expiré) : le robot publie le post en retard le lendemain, puis continue dans l'ordre.
  Tout le calendrier se décale d'autant.
- **Mettre le robot en pause** : *Actions* → *Publier le post du jour* → *…* → *Disable workflow*.
