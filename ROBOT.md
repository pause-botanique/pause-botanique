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

### 4. Obtenir le jeton Instagram (application Meta, « unified login »)
1. Va sur **developers.facebook.com** → *Commencer*. La connexion se fait avec ton compte Facebook :
   c'est seulement ton espace développeur, rien n'est visible publiquement.
2. *Mes apps* → **Créer une app** → cas d'usage **Gérer les messages et le contenu sur Instagram**. L'app doit être
   rattachée à un **portefeuille d'entreprise** (Business portfolio), sinon l'onglet de l'étape 3 n'apparaît pas.
   Aucune Page Facebook n'est nécessaire.
3. Dans l'app : **Cas d'usage** → **Personnaliser** → **API setup with unified login**.
4. **Créer une configuration** :
   - Permissions : il faut au minimum **instagram_basic** et **instagram_content_publish**. Avec *Modifier les autorisations*,
     tu peux retirer celles dont le robot n'a pas besoin (messages, commentaires, publicités).
   - Si une **URL de redirection** est demandée, mets `https://github.com/pause-botanique/pause-botanique`.
   - Regarde l'**aperçu** de la configuration : il indique la durée de validité du jeton.
   - Valide avec *Utiliser cette configuration* → *Enregistrer*.
5. **Générer des jetons d'accès** → **Ajouter un compte** → invite `pause.botanique` comme **Testeur Instagram**.
   Accepte l'invitation sur instagram.com (ordinateur) : *Paramètres* → *Autorisations du site web* → *Apps et sites web*
   → *Invitations de testeur* → **Accepter**.
6. De retour dans l'app : **Générer un jeton** à côté du compte, connecte-toi avec @pause.botanique, puis **copie le jeton**.
   Il commence en général par `EAA…` et **ne s'affiche qu'une seule fois**.
7. Laisse l'app en **mode développement** : pour ton propre compte, l'accès standard suffit et aucune validation Meta n'est nécessaire.

*Ancienne méthode*, si ton app propose « API setup with Instagram login » : le jeton commence par `IG…` et dure 60 jours.
Le robot reconnaît les deux types de jeton tout seul.

### 5. Donner le jeton au robot
Sur GitHub, dans ton dépôt : *Settings* → *Secrets and variables* → *Actions* → **New repository secret**.
- Name : `IG_TOKEN`
- Secret : colle le jeton Instagram → *Add secret*.

Le jeton reste chiffré chez GitHub. Il n'apparaît jamais dans le dépôt ni dans les journaux.

### 6. Lancer un essai
Onglet **Actions** → active les workflows si GitHub le demande → **Publier le post du jour** → *Run workflow*
(laisse la case **Essai** cochée) → *Run workflow*.
Ouvre l'exécution : tu dois lire `✓ Essai réussi : tout est prêt, rien n'a été publié.`

Si le message est « aucun compte Instagram rattaché à ce jeton » : récupère l'**identifiant du compte Instagram**
(affiché à côté du compte dans *Générer des jetons d'accès*) et ajoute-le dans GitHub → *Settings* →
*Secrets and variables* → *Actions* → onglet **Variables** → *New repository variable* : Name `IG_ID`, Value l'identifiant.

C'est terminé : le jour du lancement (23/12), le robot publie le post « Bienvenue » puis les fiches 1 à 10, espacés de 10 minutes. Ensuite, une fiche part chaque jour vers 18 h 30.
GitHub lance parfois les tâches planifiées avec un retard de 5 à 30 minutes.

---

## Ensuite
- **Suivi** : onglet *Actions* sur GitHub (une coche verte par jour), ou directement sur Instagram.
  En cas d'échec, GitHub t'envoie un e-mail.
- **Ne programme pas les mêmes posts à la main dans Instagram**, sinon ils risquent de partir deux fois.
- **Jeton** : sa durée dépend de la configuration (indiquée dans l'aperçu, souvent « n'expire jamais » en unified login ;
  60 jours avec l'ancienne méthode). S'il expire, le robot l'indique dans l'onglet Actions : refais l'étape 4.6
  (*Générer un jeton*) puis mets à jour le secret `IG_TOKEN`.
- **Heure d'été / d'hiver** : rien à faire, les deux horaires sont planifiés et le robot vérifie l'heure de Paris.
- **Passages de rattrapage** : 4 passages pour le carrousel (dès 18 h 30) et 4 pour le Reel (dès 12 h 30). Un passage ne fait
  que ce qui reste à faire (jamais de doublon ; par jour au maximum : 1 fiche et 1 Reel ; les fiches vitrines partent toutes le jour prévu). Un échec en journée est réessayé
  au passage suivant ; seul l'échec du dernier passage (vers 22 h 30 ou 16 h 30) envoie un e-mail d'alerte GitHub.
- **Modifier un post avant sa date** : modifie `contenus.json`, relance `node generer_visuels.mjs`, puis
  `git add -A && git commit -m "Correction" && git push`.
- **Jour manqué** (panne, jeton expiré) : le robot publie le post en retard le lendemain, puis continue dans l'ordre.
  Tout le calendrier se décale d'autant.
- **Mettre le robot en pause** : *Actions* → *Publier le post du jour* → *…* → *Disable workflow*.
