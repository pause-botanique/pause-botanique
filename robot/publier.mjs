// Robot de publication @pause.botanique : publie le carrousel du jour via l'API officielle d'Instagram
// Deux méthodes Meta acceptées, sans Page Facebook :
//   - « Unified login » (apps récentes) : jeton « system user » (commence par EAA…), API graph.facebook.com ;
//   - « Instagram login » (apps plus anciennes) : jeton de 60 jours (commence par IG…), API graph.instagram.com.
// La méthode est déduite du jeton.
//
// Lancé chaque jour par GitHub Actions (.github/workflows/publier.yml). À la main :
//   IG_TOKEN=... IMAGES_BASE=https://... node robot/publier.mjs           publie le post du jour s'il y en a un
//   IG_TOKEN=... IMAGES_BASE=https://... node robot/publier.mjs --essai   vérifie tout sans rien publier
//   TACHE=reel ... node robot/publier.mjs                                  publie le Reel du jour (fiche déjà parue en carrousel)
// Après chaque carrousel, la couverture est aussi publiée en story.
//
// Variables : IG_TOKEN (jeton du tableau de bord Meta), IMAGES_BASE (adresse publique du dépôt),
//             IG_ID (facultatif : identifiant du compte Instagram, si Meta ne le donne pas automatiquement),
//             IG_API (facultatif, pour les tests), DATE_JOUR (facultatif, AAAA-MM-JJ, pour les tests).
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const ETAT = join(ROOT, "robot", "publies.json");
const TOKEN = (process.env.IG_TOKEN || "").trim();
const MODE = TOKEN.startsWith("IG") ? "instagram" : "unifie";
const API = process.env.IG_API ||
  (MODE === "instagram" ? "https://graph.instagram.com/v27.0" : "https://graph.facebook.com/v27.0");
const BASE = (process.env.IMAGES_BASE || "").replace(/\/$/, "");
const ESSAI = process.argv.includes("--essai");
const PAUSE_MS = Number(process.env.PAUSE_MS || 15000); // attente entre deux vérifications de statut
const ESSAIS_MAX = 20;                                  // 20 × 15 s = 5 min maximum, comme le conseille Meta
const ESPACEMENT_MIN = Number(process.env.ESPACEMENT_MIN ?? 10); // minutes entre deux posts publiés le même jour
const TACHE = process.env.TACHE === "reel" ? "reel" : "carrousel";

// Plusieurs passages planifiés par jour (voir publier.yml) : le robot ne fait que ce qui reste à faire.
//   - avant l'heure (12 h 25 pour le Reel, 18 h 25 pour le carrousel, heure de Paris) il ne fait rien :
//     les deux horaires d'été et d'hiver sont planifiés, le changement d'heure est donc automatique ;
//   - un échec en journée n'est pas une erreur : le passage suivant réessaie. Seul l'échec du dernier passage
//     de la journée (après 16 h pour le Reel, 22 h pour le carrousel) déclenche l'e-mail d'alerte de GitHub.
const PLANIFIE = process.env.PLANIFIE === "1" && !ESSAI;
const [hParis, mParis] = (process.env.HEURE_PARIS || new Intl.DateTimeFormat("fr-FR",
  { timeZone: "Europe/Paris", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date())).split(":").map(Number);
const minutesParis = hParis * 60 + mParis;
const dernierPassage = !PLANIFIE || minutesParis >= (TACHE === "reel" ? 16 * 60 : 22 * 60);
const stop = (msg) => {
  console.error(`✗ ${msg}`);
  if (!dernierPassage) { console.log("→ Nouvel essai automatique au prochain passage de la journée, rien à faire de ton côté."); process.exit(0); }
  process.exit(1);
};
if (PLANIFIE && minutesParis < (TACHE === "reel" ? 12 * 60 + 25 : 18 * 60 + 25)) {
  console.log(`Passage de ${hParis} h ${String(mParis).padStart(2, "0")} (heure de Paris) : trop tôt pour ${TACHE === "reel" ? "le Reel" : "le post"}, rien à faire.`);
  process.exit(0);
}
process.on("unhandledRejection", (e) => stop(e?.message || String(e)));
if (!TOKEN) stop("IG_TOKEN manquant (secret GitHub « IG_TOKEN »).");
if (!BASE.startsWith("http")) stop("IMAGES_BASE manquant ou invalide.");

const { posts } = JSON.parse(readFileSync(join(ROOT, "apercu", "posts.json"), "utf8"));
const etat = existsSync(ETAT) ? JSON.parse(readFileSync(ETAT, "utf8")) : {};
// Verrou : on ne publie jamais une fiche non vérifiée (ou modifiée depuis sa vérification)
const { lireVerifications, blocage } = await import("../outils/verification.mjs");
const VERIFS = lireVerifications(ROOT);
const aujourdhui = process.env.DATE_JOUR ||
  new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris" }).format(new Date()); // AAAA-MM-JJ, heure de Paris

// Limite d'appels atteinte (« Application request limit reached », codes 4, 17, 32, 613) : Instagram demande d'attendre.
// L'appel n'a pas été exécuté, on peut donc le refaire sans risque de doublon : 5, 10, 20 puis 30 min d'attente.
const ATTENTES_LIMITE = [5, 10, 20, 30].map((min) => min * Number(process.env.MINUTE_MS || 60000));
const estLimite = (e) => [4, 17, 32, 613].includes(e.code) || /request limit|rate limit|too many/i.test(e.message || "");
async function ig(chemin, options = {}) {
  for (let k = 0; ; k++) {
    try { return await appel(chemin, options); }
    catch (err) {
      // media_publish : jamais refait à l'aveugle (Instagram publie parfois malgré l'erreur) → voir publierConteneur()
      if (!err.limite || k >= ATTENTES_LIMITE.length || chemin.endsWith("/media_publish")) throw err;
      console.log(`⚠ Limite d'appels Instagram atteinte : nouvel essai dans ${ATTENTES_LIMITE[k] / Number(process.env.MINUTE_MS || 60000)} min.`);
      await attendre(ATTENTES_LIMITE[k]);
    }
  }
}
async function appel(chemin, { method = "GET", params = {} } = {}) {
  const url = new URL(API + chemin);
  const init = { method, headers: { Authorization: `Bearer ${TOKEN}` } };
  if (method === "GET") for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  else init.body = new URLSearchParams(params);
  const r = await fetch(url, init);
  const data = await r.json().catch(() => ({}));
  if (!r.ok || data.error) {
    const e = data.error || {};
    const indice = e.code === 190 ? " → jeton expiré ou invalide : génère-en un nouveau (voir ROBOT.md)." : "";
    throw Object.assign(new Error(`API ${method} ${chemin} : ${e.message || r.status}${indice}`), { limite: estLimite(e) });
  }
  return data;
}
const maintenant = () => process.env.MAINTENANT || new Date().toISOString(); // MAINTENANT : pour les tests
const attendre = (ms) => new Promise((r) => setTimeout(r, ms));
// Publication d'un conteneur. Si Instagram répond « limite d'appels », la publication a parfois eu lieu quand même
// (vu le 26/12) : avant de réessayer, on vérifie sur le compte avec retrouver() pour ne jamais publier en double.
async function publierConteneur(id, retrouver) {
  for (let k = 0; ; k++) {
    try { return (await ig(`/${moi.user_id}/media_publish`, { method: "POST", params: { creation_id: id } })).id; }
    catch (err) {
      if (!err.limite || k >= ATTENTES_LIMITE.length) throw err;
      console.log(`⚠ Limite d'appels Instagram atteinte à la publication : vérification dans ${ATTENTES_LIMITE[k] / Number(process.env.MINUTE_MS || 60000)} min.`);
      await attendre(ATTENTES_LIMITE[k]);
      const trouve = await retrouver().catch(() => null);
      if (trouve) { console.log(`Publié malgré l'erreur (média ${trouve}).`); return trouve; }
      if (trouve === false) throw err; // impossible de vérifier (story) : on ne prend pas le risque d'un doublon
    }
  }
}
const dejaSurLeCompte = (debut) => async () => {
  const r = await ig(`/${moi.user_id}/media`, { params: { fields: "id,caption", limit: "10" } });
  return (r.data || []).find((m) => (m.caption || "").startsWith(debut))?.id || null;
};
// Légende publiée (avec le sujet en tête pour le référencement) ; l'anti-doublon reconnaît aussi l'ancienne forme
const legendeDe = (p) => p.legende_publiee || p.legende;
const dejaLegende = (p, caption = "") => [legendeDe(p), p.legende].some((l) => caption.startsWith(l.slice(0, 80)));
// Slide de carrousel avec texte alternatif ; si Instagram refuse ce champ, on recommence sans (jamais bloquant)
let altAccepte = true;
async function slide(image_url, alt) {
  if (alt && altAccepte) {
    try { return await ig(`/${moi.user_id}/media`, { method: "POST", params: { image_url, is_carousel_item: "true", alt_text: alt.slice(0, 1000) } }); }
    catch (e) { if (e.limite) throw e; altAccepte = false; console.log(`⚠ Texte alternatif refusé par Instagram (${e.message}) : slides publiées sans.`); }
  }
  return ig(`/${moi.user_id}/media`, { method: "POST", params: { image_url, is_carousel_item: "true" } });
}
async function attendrePret(id, nom, max = ESSAIS_MAX) {
  for (let k = 0; k < max; k++) {
    const { status_code } = await ig(`/${id}`, { params: { fields: "status_code" } });
    if (status_code === "FINISHED") return;
    if (status_code === "ERROR" || status_code === "EXPIRED") throw new Error(`${nom} refusé par Instagram (${status_code}).`);
    await attendre(PAUSE_MS);
  }
  throw new Error(`${nom} toujours en préparation après ${Math.round(max * PAUSE_MS / 60000)} minutes.`);
}

// Story : la couverture de la fiche, publiée juste après le carrousel (un échec ici ne bloque pas le carrousel)
async function story(p, publier) {
  const image_url = `${BASE}/posts/${p.dir}/story.jpg`;
  const { id } = await ig(`/${moi.user_id}/media`, { method: "POST", params: { image_url, media_type: "STORIES" } });
  await attendrePret(id, "Story");
  if (!publier) return null;
  return publierConteneur(id, async () => false);
}

// Reel : la vidéo est envoyée directement depuis le dépôt (envoi « resumable »), puis publiée.
// Le serveur d'envoi d'Instagram renvoie parfois une erreur passagère (« Request processing failed ») :
// on réessaie avec un nouveau conteneur, et au dernier essai on laisse Instagram télécharger la vidéo depuis GitHub.
async function envoyerReel(p, video, parUrl) {
  const params = { media_type: "REELS", caption: p.legende_reel, share_to_feed: "false" };
  if (parUrl) params.video_url = `${BASE}/posts/${p.dir}/reel.mp4`; else params.upload_type = "resumable";
  const conteneur = await ig(`/${moi.user_id}/media`, { method: "POST", params });
  if (!parUrl) {
    const uri = conteneur.uri || `https://rupload.facebook.com/ig-api-upload/v27.0/${conteneur.id}`;
    const r = await fetch(uri, { method: "POST", body: video,
      headers: { Authorization: `OAuth ${TOKEN}`, offset: "0", file_size: String(video.length) } });
    const rep = await r.json().catch(() => ({}));
    if (!r.ok || rep.success === false || rep.error) throw new Error(`envoi de la vidéo refusé : ${rep.error?.message || rep.debug_info?.message || r.status}`);
  }
  await attendrePret(conteneur.id, "Reel", 40); // une vidéo peut demander une dizaine de minutes de traitement
  return conteneur.id;
}
async function reel(p, publier) {
  const fichier = join(ROOT, "posts", p.dir, "reel.mp4");
  if (!existsSync(fichier)) throw new Error(`vidéo absente : posts/${p.dir}/reel.mp4`);
  const video = readFileSync(fichier);
  const ESSAIS = [false, false, true]; // envoi direct, envoi direct, puis téléchargement par Instagram depuis GitHub
  let id, derniere;
  for (const [i, parUrl] of ESSAIS.entries()) {
    try { id = await envoyerReel(p, video, parUrl); break; }
    catch (e) {
      derniere = e;
      console.log(`⚠ Reel, essai ${i + 1}/${ESSAIS.length}${parUrl ? " (via GitHub)" : ""} : ${e.message}`);
      if (i < ESSAIS.length - 1) await attendre((i + 1) * 4 * PAUSE_MS); // 1 min, puis 2 min
    }
  }
  if (!id) throw derniere;
  if (!publier) return null;
  return publierConteneur(id, dejaSurLeCompte(p.legende_reel.slice(0, 80)));
}

// 1. Compte Instagram à utiliser
async function compte() {
  if (process.env.IG_ID) {
    const c = await ig(`/${process.env.IG_ID}`, { params: { fields: "username" } });
    return { user_id: process.env.IG_ID, username: c.username };
  }
  if (MODE === "instagram") return ig("/me", { params: { fields: "user_id,username" } });
  // Unified login : /me désigne le « system user » ; les comptes Instagram sont dans assigned_instagram_accounts
  const { data = [] } = await ig("/me/assigned_instagram_accounts", { params: { fields: "id,username" } });
  const c = data.find((x) => x.username === "pause.botanique") || data[0];
  if (!c) stop("aucun compte Instagram rattaché à ce jeton. Vérifie l'étape « Ajouter un compte » dans l'app Meta, ou renseigne la variable IG_ID (voir ROBOT.md).");
  return { user_id: c.id, username: c.username };
}
const moi = await compte();
console.log(`Compte : @${moi.username} (id ${moi.user_id}) · méthode : ${MODE === "instagram" ? "Instagram login" : "unified login"} · aujourd'hui : ${aujourdhui}`);

const sauver = () => writeFileSync(ETAT, JSON.stringify(etat, null, 2) + "\n");
const jourParis = (iso) => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris" }).format(new Date(iso));

// Tâche « reel » (vers 12 h 30) : le Reel de la plus ancienne fiche déjà parue en carrousel et sans Reel
if (TACHE === "reel") {
  if (!ESSAI && Object.values(etat).some((e) => e.reel_jour === aujourdhui)) { console.log("Le Reel du jour est déjà publié."); process.exit(0); }
  const p = posts.find((x) => etat[x.n]?.media && !etat[x.n].reel && x.date <= aujourdhui);
  if (!p) { console.log("Aucun Reel à publier aujourd'hui."); process.exit(0); }
  const bloque = blocage(p.n, p.empreinte, VERIFS);
  if (bloque) stop(`publication refusée : ${bloque}.`);
  console.log(`Reel ${ESSAI ? "(essai) " : ""}: fiche ${p.n} « ${p.titre} »`);
  const recents = await ig(`/${moi.user_id}/media`, { params: { fields: "id,caption,timestamp", limit: "25" } });
  const deja = (recents.data || []).find((m) => (m.caption || "").startsWith(p.legende_reel.slice(0, 80)));
  if (deja) {
    console.log(`Reel déjà publié (média ${deja.id}) : je l'enregistre sans republier.`);
    if (!ESSAI) { etat[p.n].reel = deja.id; sauver(); }
    process.exit(0);
  }
  const id = await reel(p, !ESSAI).catch((e) => stop(`Reel : ${e.message}`));
  if (ESSAI) { console.log("✓ Essai Reel réussi : vidéo envoyée et acceptée par Instagram, rien n'a été publié."); process.exit(0); }
  etat[p.n].reel = id; etat[p.n].reel_jour = aujourdhui; sauver();
  console.log(`✓ Reel de la fiche ${p.n} publié (média ${id}).`);
  process.exit(0);
}

// 2. Posts à publier : ceux dont la date est arrivée et qui ne sont pas encore publiés, du plus ancien au plus récent.
//    D'habitude un seul par jour ; le jour du lancement (ou après une panne), plusieurs, espacés de ESPACEMENT_MIN minutes.
//    Après une panne ou un blocage du compte, le rattrapage est limité à MAX_PAR_JOUR fiche par jour (1 par défaut ; les vitrines à part),
//    les plus anciens d'abord : publier dix posts d'un coup paraîtrait suspect à Instagram.
const MAX_PAR_JOUR = Number(process.env.MAX_PAR_JOUR || 1);
// Story manquée à un passage précédent (post publié aujourd'hui sans story) : on la retente
if (!ESSAI) for (const p of posts) {
  const e = etat[p.n];
  if (!e?.media || e.story || !e.le || jourParis(e.le) !== aujourdhui) continue;
  try { e.story = await story(p, true); sauver(); console.log(`✓ Story de la fiche ${p.n} publiée (rattrapage).`); }
  catch (err) { console.log(`⚠ Story de la fiche ${p.n} toujours impossible : ${err.message}`); }
}
// Posts en attente mais déjà visibles sur le compte (publiés malgré une erreur lors d'un passage précédent) :
// on les enregistre sans les republier, sans qu'ils comptent dans la limite du jour, et on rattrape leur story (< 26 h).
if (!ESSAI) {
  const attente = posts.filter((p) => p.date <= aujourdhui && !etat[p.n]);
  const recents = attente.length ? (await ig(`/${moi.user_id}/media`, { params: { fields: "id,caption,timestamp", limit: "25" } })).data || [] : [];
  for (const p of attente) {
    const deja = recents.find((m) => dejaLegende(p, m.caption));
    if (!deja) continue;
    console.log(`Post ${p.n} déjà sur le compte (média ${deja.id}) : je l'enregistre sans le republier.`);
    etat[p.n] = { media: deja.id, le: deja.timestamp }; sauver();
    if (new Date(maintenant()).getTime() - new Date(deja.timestamp).getTime() < 26 * 3600e3) {
      try { etat[p.n].story = await story(p, true); sauver(); console.log(`✓ Story du post ${p.n} publiée en rattrapage.`); }
      catch (e) { console.log(`⚠ Story du post ${p.n} non publiée : ${e.message}`); }
    }
  }
}
// Limite par jour, tous passages confondus : MAX_PAR_JOUR fiche(s) du calendrier (1 par défaut).
// Les fiches vitrines (date imposée) n'entrent pas dans cette limite : elles partent toutes le jour prévu.
const estVitrine = (n) => Boolean(posts.find((p) => p.n === Number(n))?.vitrine);
const duJour = Object.entries(etat).filter(([, e]) => e.le && jourParis(e.le) === aujourdhui);
const dejaAujourdhui = duJour.length;
const placesFiches = Math.max(0, MAX_PAR_JOUR - duJour.filter(([n]) => !estVitrine(n)).length);
const tousDus = posts.filter((p) => p.date <= aujourdhui && !etat[p.n]).sort((a, b) => a.date.localeCompare(b.date) || a.n - b.n);
const dus = [...tousDus.filter((p) => !p.vitrine).slice(0, placesFiches), ...tousDus.filter((p) => p.vitrine)];
if (dus.length && tousDus.length > dus.length) console.log(`${tousDus.length} posts en attente : ${dus.length} ce soir (${dus.map((p) => p.n).join(", ")}), les autres les jours suivants.`);
const suivant = posts.find((p) => !etat[p.n]);
if (!dus.length) {
  if (tousDus.length) { console.log(`Déjà ${dejaAujourdhui} post(s) publié(s) aujourd'hui : les ${tousDus.length} en attente partiront les jours suivants.`); process.exit(0); }
  console.log(suivant ? `Rien à publier aujourd'hui. Prochain : post ${suivant.n} le ${suivant.quand}.` : `Les ${posts.length} posts sont publiés : ajoute les suivants dans contenus.json (voir LISEZMOI.md).`);
  if (!ESSAI || !suivant) process.exit(0);
}
if (dus.length > 1) console.log(`${dus.length} posts à publier aujourd'hui (${dus.map((p) => p.n).join(", ")}), espacés de ${ESPACEMENT_MIN} min.`);

const liste = ESSAI ? [dus[0] || suivant] : dus;
for (const [k, p] of liste.entries()) {
  if (k > 0) { console.log(`… pause de ${ESPACEMENT_MIN} min avant le suivant`); await attendre(ESPACEMENT_MIN * 60000); }
  const bloque = blocage(p.n, p.empreinte, VERIFS);
  if (bloque) stop(`publication refusée : ${bloque}.`);
  const images = [1, 2, 3, 4, 5].map((i) => `${BASE}/posts/${p.dir}/slide_${i}.jpg`);
  console.log(`${dus.length ? "À publier" : "Prochain (essai)"} : post ${p.n} « ${p.titre} » (${p.quand})`);

  // 3. Les images doivent être publiques : Instagram les télécharge lui-même
  for (const url of images) {
    const r = await fetch(url, { method: "HEAD" });
    const type = r.headers.get("content-type") || "";
    if (!r.ok || !type.includes("jpeg")) stop(`image inaccessible ou pas en JPEG (${r.status} ${type}) : ${url}`);
  }
  console.log("Images : 5/5 accessibles en JPEG.");

  // 4. Sécurité anti-doublon : si la légende est déjà sur le compte, on note le post comme publié sans le republier
  const recents = await ig(`/${moi.user_id}/media`, { params: { fields: "id,caption,timestamp", limit: "25" } });
  const deja = (recents.data || []).find((m) => dejaLegende(p, m.caption));
  if (deja) {
    console.log(`Déjà publié (média ${deja.id}) : je l'enregistre sans republier.`);
    if (!ESSAI) {
      etat[p.n] = { media: deja.id, le: deja.timestamp }; sauver();
      // publié malgré une erreur lors d'un passage précédent : on rattrape sa story s'il date de moins de 26 h
      if (new Date(maintenant()).getTime() - new Date(deja.timestamp).getTime() < 26 * 3600e3) {
        try { etat[p.n].story = await story(p, true); sauver(); console.log(`✓ Story publiée en rattrapage (média ${etat[p.n].story}).`); }
        catch (e) { console.log(`⚠ Story non publiée : ${e.message}`); }
      }
    }
    continue;
  }

  if (ESSAI) {
    const quota = await ig(`/${moi.user_id}/content_publishing_limit`, { params: { fields: "quota_usage,config" } })
      .catch((e) => ({ erreur: e.message }));
    if (quota.erreur) console.log(`⚠ Quota illisible : ${quota.erreur}`);
    else console.log(`Quota : ${quota.data?.[0]?.quota_usage ?? "?"} publication(s) via l'API sur les dernières 24 h.`);
    // Test de la permission de publier : on prépare la slide 1 SANS la publier.
    // Ce brouillon n'apparaît jamais sur le compte et Instagram le supprime seul au bout de 24 h.
    try {
      const { id } = await slide(images[0], p.alt?.[0]);
      console.log(altAccepte && p.alt ? "Texte alternatif : accepté par Instagram." : "Texte alternatif : non pris en charge, publication sans.");
      await attendrePret(id, "Slide de test");
      console.log("Permission de publier : OK (slide de test préparée par Instagram, non publiée).");
      await story(p, false);
      console.log("Story : OK (préparée par Instagram, non publiée).");
      await reel(p, false);
      console.log("Reel : OK (vidéo envoyée et acceptée par Instagram, non publiée).");
    } catch (e) {
      stop(`la permission de publier ne fonctionne pas : ${e.message}\n  → vérifie que la configuration Meta inclut « instagram_content_publish », puis régénère le jeton.`);
    }
    console.log("✓ Essai réussi : tout est prêt, rien n'a été publié.");
    process.exit(0);
  }

  // 5. Publication : 5 conteneurs d'images → 1 conteneur carrousel → publication
  const enfants = [];
  for (const [i, image_url] of images.entries()) {
    const { id } = await slide(image_url, p.alt?.[i]);
    await attendrePret(id, `Slide ${i + 1}`);
    enfants.push(id);
  }
  const carrousel = await ig(`/${moi.user_id}/media`, {
    method: "POST", params: { media_type: "CAROUSEL", children: enfants.join(","), caption: legendeDe(p) },
  });
  await attendrePret(carrousel.id, "Carrousel");
  const media = await publierConteneur(carrousel.id, dejaSurLeCompte(legendeDe(p).slice(0, 80)))
    .catch((e) => stop(`post ${p.n} non publié : ${e.message}${e.limite ? " (limite d'appels Instagram : il repartira au prochain passage)" : ""}`));
  etat[p.n] = { media, le: maintenant() };
  sauver();
  console.log(`✓ Post ${p.n} publié (média ${media}).`);
  try {
    etat[p.n].story = await story(p, true); sauver();
    console.log(`✓ Story publiée (média ${etat[p.n].story}).`);
  } catch (e) { console.log(`⚠ Story non publiée : ${e.message}`); }
}
