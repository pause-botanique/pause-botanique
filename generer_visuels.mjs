// Génère contenus.csv, les légendes et les 5 visuels PNG de chaque carrousel.
// Usage : node generer_visuels.mjs            (tous les posts)
//         node generer_visuels.mjs 1 19 28    (seulement ces numéros)
//         node generer_visuels.mjs --check    (contrôles uniquement)
//         node generer_visuels.mjs --profil   (seulement la photo de profil)
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { empreinte, lireVerifications, blocage } from "./outils/verification.mjs";
import { fabriquerReel } from "./outils/reel.mjs";

const ROOT = dirname(fileURLToPath(import.meta.url));
const COMPTE = "@Pause.Botanique";
const C = { fond: "#F7F4EF", vert: "#2C4235", terracotta: "#C87D55", encadre: "#EFECE6" };
const TAILLE = { couverture: 52, titre: 38, texte: 26, compte: 18, glisse: 16 };
const ECHELLE = 1.5; // agrandit la charte Canva pour qu'elle reste lisible sur téléphone (1 = tailles exactes du guide)
const MENTION_LEGALE = "Information à but éducatif uniquement, ne remplace pas un avis médical.";
const MENTION_HE = "Déconseillé aux femmes enceintes/allaitantes et aux enfants de moins de 6 ans sans avis médical.";
const INTERDITS = /\b(guérit|guérir|soigne|soigner|remplace un traitement)\b/i;
const EMOJI = /\p{Extended_Pictographic}/u;

// ---------- Calendrier de publication ----------
const DEBUT = "2026-12-23"; // jour de lancement (AAAA-MM-JJ)
const LOT_LANCEMENT = 11;   // nombre de posts publiés le jour du lancement (Bienvenue + fiches 1 à 10), espacés par le robot
const HEURE = "18:30";
const RYTHME = 1;           // jours entre deux posts (1 = tous les jours)

// ---------- Profil Instagram ----------
const IDENTIFIANT = "pause.botanique"; // Instagram impose les minuscules
const NOM_AFFICHE = "Pause Botanique · Naturo-Aroma";
const BIO = [
  "🌿 Fiches pratiques naturo & aromathérapie",
  "💧 Usages, dosages et précautions",
  "📌 Enregistre tes fiches",
  "⚠️ Éducatif, ne remplace pas un avis médical",
].join("\n");

const posts = JSON.parse(readFileSync(join(ROOT, "contenus.json"), "utf8"));
// Numérotation : le post « Bienvenue » (type "bienvenue", en tête de liste) porte le n° 0, les fiches gardent 1, 2, 3…
const DECALAGE = posts[0]?.type === "bienvenue" ? 0 : 1;
posts.forEach((p, i) => { p.n = i + DECALAGE; });
const MOTS_MAX = 40; // mots max par slide (30 visé, 40 si une précision l'exige)
const SLIDES = ["slide_1_titre", "slide_2_titre", "slide_2_texte", "slide_3_titre", "slide_3_texte",
  "slide_4_titre", "slide_4_texte", "slide_5_titre", "slide_5_texte"];

// ---------- Contrôles ----------
const mots = (s) => s.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;
const erreurs = [];
if (!posts.length) erreurs.push("aucun post dans contenus.json");
posts.forEach((p) => {
  const n = p.n;
  for (const k of SLIDES) {
    if (!p[k]) erreurs.push(`#${n} ${k} vide`);
    else {
      if (mots(p[k]) > MOTS_MAX) erreurs.push(`#${n} ${k} : ${mots(p[k])} mots`);
      if (EMOJI.test(p[k])) erreurs.push(`#${n} ${k} : emoji`);
    }
  }
  if (!p.motif) erreurs.push(`#${n} : motif absent`);
  if (p.latin && mots(p.latin) > 8) erreurs.push(`#${n} : nom latin trop long`);
  const tout = SLIDES.map((k) => p[k]).join(" ") + " " + p.legende_instagram;
  if (INTERDITS.test(tout)) erreurs.push(`#${n} : terme médical interdit (${tout.match(INTERDITS)[0]})`);
  if (!p.legende_instagram.trim().endsWith(MENTION_LEGALE)) erreurs.push(`#${n} : mention légale absente`);
  if (!p.legende_instagram.includes("?")) erreurs.push(`#${n} : pas de question dans la légende`);
  const tags = p.legende_instagram.match(/#\w+/gu) || [];
  if (tags.length !== 5) erreurs.push(`#${n} : ${tags.length} hashtags`);
  const corps = p.legende_instagram.split("\n\n")[0];
  if (mots(corps) < 55 || mots(corps) > 95) erreurs.push(`#${n} : légende de ${mots(corps)} mots`);
  // fiche huile essentielle : la mention standard, ou une formulation plus stricte qui cite grossesse, allaitement et un âge
  const precautions = (t) => t.includes(MENTION_HE) || (/enceinte|grossesse/i.test(t) && /allait/i.test(t) && /\d+ ans/.test(t));
  if (/huile essentielle|huiles essentielles/i.test(p.sujet) && !precautions(p.slide_4_texte))
    erreurs.push(`#${n} : mention grossesse/enfants absente`);
});
// Dates : calculées en UTC pour éviter tout décalage de fuseau
const [an, mois, jour] = DEBUT.split("-").map(Number);
const JOURS = ["dim.", "lun.", "mar.", "mer.", "jeu.", "ven.", "sam."];
const MOIS = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];
// Une fiche peut avoir une date imposée (« date_forcee », ex. les fiches vitrines) : elle sort du calendrier régulier
let rang = 0;
posts.forEach((p, i) => {
  const d = p.date_forcee ? new Date(p.date_forcee + "T00:00:00Z")
    : new Date(Date.UTC(an, mois - 1, jour + Math.max(0, rang++ - LOT_LANCEMENT + 1) * RYTHME));
  p.date = d.toISOString().slice(0, 10);
  p.date_lisible = `${JOURS[d.getUTCDay()]} ${d.getUTCDate()} ${MOIS[d.getUTCMonth()]} ${d.getUTCFullYear()} · ${i < LOT_LANCEMENT ? "lancement" : HEURE.replace(":", " h ")}`;
});
if (Number.isNaN(Date.UTC(an, mois - 1, jour)) || !/^\d\d:\d\d$/.test(HEURE)) erreurs.push("DEBUT ou HEURE mal écrit");
const reguliers = posts.filter((p) => !p.date_forcee);
if (posts.some((p) => p.date_forcee && !/^\d{4}-\d\d-\d\d$/.test(p.date_forcee))) erreurs.push("date_forcee mal écrite (AAAA-MM-JJ)");
if (new Set(reguliers.slice(LOT_LANCEMENT - 1).map((p) => p.date)).size !== reguliers.length - LOT_LANCEMENT + 1) erreurs.push("deux posts à la même date après le lancement");
if (BIO.length > 150) erreurs.push(`bio de ${BIO.length} caractères (150 max)`);
if (NOM_AFFICHE.length > 30) erreurs.push(`nom affiché de ${NOM_AFFICHE.length} caractères (30 max)`);
if (!/^[a-z0-9._]{1,30}$/.test(IDENTIFIANT)) erreurs.push("identifiant Instagram invalide");
// Verrou : aucune fiche ne passe sans vérification sourcée par l'agent pharmacien, ni après modification
const VERIFS = lireVerifications(ROOT);
posts.forEach((p) => { p.empreinte = empreinte(p); const b = blocage(p.n, p.empreinte, VERIFS); if (b) erreurs.push(b); });
if (erreurs.length) {
  console.error("Contrôles en échec :\n- " + erreurs.join("\n- "));
  process.exit(1);
}
console.log(`Contrôles OK : ${posts.length} posts conformes, bio de ${BIO.length}/150 caractères, du ${posts[0].date} au ${posts.map((p) => p.date).sort().at(-1)}.`);
if (process.argv.includes("--check")) process.exit(0);

// Légende du Reel : courte, renvoie vers le carrousel ; reprend les hashtags et la mention légale de la fiche
// Référencement : la légende publiée commence par le sujet de la fiche (déjà vérifié), riche en mots-clés recherchés
// (« huile essentielle de… », « sommeil », « tisane »…) ; la recherche Instagram lit surtout ce début de légende.
function legendePubliee(p) {
  if (p.type === "bienvenue") return p.legende_instagram;
  return `${p.sujet}\n\n${p.legende_instagram}`;
}
// Texte alternatif de chaque slide (lu par les lecteurs d'écran et par la recherche Instagram), tiré du texte vérifié
function textesAlternatifs(p) {
  return [1, 2, 3, 4, 5].map((i) => i === 1
    ? `Fiche pratique Pause Botanique, « ${p.slide_1_titre} »${p.latin ? ` (${p.latin})` : ""}. Couverture, à faire glisser pour lire la suite.`
    : `${p.slide_1_titre}, partie ${i - 1} sur 4. ${p[`slide_${i}_titre`]} : ${p[`slide_${i}_texte`]}`);
}
function legendeReel(p) {
  const [corps] = p.legende_instagram.split("\n\n");
  const tags = (p.legende_instagram.match(/#\w+/gu) || []).join(" ");
  const phrase = corps.split(/(?<=[.!?])\s/)[0];
  return `${p.slide_1_titre}\n\n${phrase}\n\nLa fiche complète est en carrousel sur le profil : enregistre-la pour la garder sous la main.\n\n${tags}\n\n${MENTION_LEGALE}`;
}

// ---------- CSV (colonnes du Google Sheet) ----------
const COLONNES = ["Sujet", "Statut", "Slide_1_Titre", "Slide_2_Titre", "Slide_2_Texte", "Slide_3_Titre",
  "Slide_3_Texte", "Slide_4_Titre", "Slide_4_Texte", "Slide_5_Titre", "Slide_5_Texte", "Legende_Instagram", "Date_Publication"];
const cell = (s) => `"${String(s).replace(/"/g, '""')}"`;
const lignes = posts.map((p) => [p.sujet, "Prêt", ...SLIDES.map((k) => p[k]), p.legende_instagram, `${p.date} ${HEURE}`].map(cell).join(","));
writeFileSync(join(ROOT, "contenus.csv"), "\uFEFF" + [COLONNES.join(","), ...lignes].join("\r\n") + "\r\n");

// ---------- Calendrier, bio, données de la page d'aperçu ----------
const slug = (s) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
  .replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").split("-").slice(0, 6).join("-");
const dossierDe = (p) => `${String(p.n).padStart(2, "0")}-${slug(p.sujet)}`;
writeFileSync(join(ROOT, "calendrier.csv"), "\uFEFF" + [["N", "Date", "Heure", "Jour", "Titre", "Dossier"].join(","),
  ...posts.map((p) => [p.n, p.date, HEURE, p.date_lisible.split(" ")[0], p.slide_1_titre, `posts/${dossierDe(p)}`].map(cell).join(","))]
  .join("\r\n") + "\r\n");
mkdirSync(join(ROOT, "profil"), { recursive: true });
writeFileSync(join(ROOT, "profil", "bio.txt"),
  `Identifiant : @${IDENTIFIANT}\nNom affiché : ${NOM_AFFICHE}\nCatégorie : Blog personnel (compte Créateur)\n\nBio (${BIO.length}/150) :\n${BIO}\n`);
mkdirSync(join(ROOT, "apercu"), { recursive: true });
writeFileSync(join(ROOT, "apercu", "posts.json"), JSON.stringify({
  profil: { identifiant: IDENTIFIANT, nom: NOM_AFFICHE, bio: BIO },
  posts: posts.map((p) => ({ n: p.n, dir: dossierDe(p), titre: p.slide_1_titre, sujet: p.sujet,
    motif: p.motif, date: p.date, quand: p.date_lisible, legende: p.legende_instagram, legende_reel: legendeReel(p), legende_publiee: legendePubliee(p), alt: textesAlternatifs(p), empreinte: p.empreinte, ...(p.vitrine ? { vitrine: true } : {}) })),
}));

// ---------- Visuels ----------

// ---------- Motifs au trait (viewBox 100×100), un par thème ----------
const tourne = (d, n) => Array.from({ length: n }, (_, k) => `<path d="${d}" transform="rotate(${(360 / n) * k} 50 50)"/>`).join("");
const MOTIFS = {
  lavande: `<path d="M50 96 C50 72 50 44 50 12"/>` +
    [18, 28, 38, 48, 58].map((y, k) => `<ellipse cx="${k % 2 ? 57 : 43}" cy="${y}" rx="5" ry="8" transform="rotate(${k % 2 ? 30 : -30} ${k % 2 ? 57 : 43} ${y})"/>`).join("") +
    `<path d="M50 84 C40 80 32 72 30 62 C40 66 48 74 50 84"/><path d="M50 78 C60 74 68 66 70 56 C60 60 52 68 50 78"/>`,
  feuille: `<path d="M50 92 C20 70 18 35 50 8 C82 35 80 70 50 92 Z"/><path d="M50 92 L50 22"/>` +
    `<path d="M50 72 L36 60"/><path d="M50 72 L64 60"/><path d="M50 52 L39 42"/><path d="M50 52 L61 42"/>`,
  goutte: `<path d="M50 10 C50 10 22 45 22 63 A28 28 0 0 0 78 63 C78 45 50 10 50 10 Z"/><path d="M37 64 A13 13 0 0 0 48 77"/>`,
  tasse: `<path d="M22 46 H72 V62 A22 22 0 0 1 50 84 H44 A22 22 0 0 1 22 62 Z"/><path d="M72 51 C86 51 86 69 72 69"/>` +
    `<path d="M40 36 C34 29 46 23 40 14"/><path d="M54 36 C48 29 60 23 54 14"/><path d="M14 92 H80"/>`,
  lune: `<path d="M60 14 A36 36 0 1 0 86 62 A28 28 0 1 1 60 14 Z"/><path d="M16 12 V24 M10 18 H22"/><path d="M80 80 V88 M76 84 H84"/>`,
  agrume: `<circle cx="50" cy="50" r="38"/><circle cx="50" cy="50" r="30"/>` + tourne("M50 50 L50 22", 8),
  vague: [32, 50, 68].map((y) => `<path d="M10 ${y} C22 ${y - 12} 34 ${y + 12} 50 ${y} S78 ${y - 12} 90 ${y}"/>`).join(""),
  pousse: `<path d="M18 88 H82"/><path d="M50 88 C50 72 50 62 50 48"/><path d="M50 64 C36 64 24 54 22 38 C38 38 50 48 50 64"/>` +
    `<path d="M50 52 C52 36 64 26 80 24 C80 40 66 52 50 52"/>`,
  epice: tourne("M50 50 C43 40 45 22 50 12 C55 22 57 40 50 50 Z", 8) + `<circle cx="50" cy="50" r="4"/>`,
  fleur: tourne("M50 36 C42 30 42 14 50 8 C58 14 58 30 50 36 Z", 10) + `<circle cx="50" cy="50" r="11"/>`,
  brosse: `<rect x="16" y="38" width="60" height="22" rx="9"/><path d="M68 40 L90 16"/>` +
    [24, 33, 42, 51, 60, 69].map((x) => `<path d="M${x} 60 V72"/>`).join("") + `<path d="M14 86 C30 80 50 92 70 84"/>`,
  flacon: `<rect x="28" y="42" width="44" height="50" rx="9"/><rect x="39" y="30" width="22" height="12" rx="2"/>` +
    `<path d="M44 30 V16 A6 6 0 0 1 56 16 V30"/><path d="M38 64 H62"/><path d="M38 74 H54"/>`,
  bol: `<path d="M12 50 H88 A38 36 0 0 1 12 50 Z"/><path d="M40 86 H60"/><circle cx="34" cy="40" r="6"/><circle cx="50" cy="34" r="6"/><circle cx="66" cy="40" r="6"/>`,
};
const motif = (nom, cls) => { if (!MOTIFS[nom]) throw new Error(`Motif inconnu : ${nom}`); return `<svg class="${cls}" viewBox="0 0 100 100" aria-hidden="true">${MOTIFS[nom]}</svg>`; };
const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
  .replace(/ ([:;?!%])/g, "\u00A0$1").replace(/(\d) (mL|h|°C|litre)/g, "$1\u00A0$2"); // espaces insécables à la française
const px = (v) => `${Math.round(v * ECHELLE)}px`;
const font = (f) => `data:font/ttf;base64,${readFileSync(join(ROOT, "fonts", f)).toString("base64")}`;

const css = `
@font-face { font-family: Lora; src: url(${font("Lora.ttf")}); font-weight: 400 700; }
@font-face { font-family: Montserrat; src: url(${font("Montserrat.ttf")}); font-weight: 100 900; }
* { margin: 0; box-sizing: border-box; }
html, body { width: 1080px; height: 1350px; }
body { background: ${C.fond}; color: ${C.vert}; font-family: Montserrat; position: relative; overflow: hidden; }
.page { position: absolute; inset: 120px 110px 170px; display: flex; flex-direction: column; justify-content: center; }
.num { font-family: Montserrat; font-weight: 600; font-size: ${px(14)}; letter-spacing: .18em; color: ${C.terracotta}; margin-bottom: 36px; }
h1 { font-family: Lora; font-weight: 700; font-size: ${px(TAILLE.couverture)}; line-height: 1.15; text-align: center; text-wrap: balance; }
h2 { font-family: Lora; font-weight: 700; font-size: ${px(TAILLE.titre)}; line-height: 1.2; text-wrap: balance; }
.trait { width: 90px; height: 4px; background: ${C.terracotta}; margin: 40px 0; border-radius: 2px; }
.couv .trait { margin: 48px auto; }
.latin { font-family: Lora; font-style: italic; font-size: ${px(24)}; text-align: center; color: ${C.terracotta}; margin-top: ${px(18)}; }
p { font-weight: 400; font-size: ${px(TAILLE.texte)}; line-height: 1.3; text-wrap: pretty; }
.encadre { background: ${C.encadre}; border: 2px solid ${C.terracotta}; border-radius: 18px; padding: 48px 52px; }
.compte { position: absolute; bottom: 70px; left: 0; right: 0; text-align: center; font-size: ${px(TAILLE.compte)}; font-weight: 500; letter-spacing: .04em; }
.glisse { position: absolute; bottom: 72px; right: 90px; font-size: ${px(TAILLE.glisse)}; font-weight: 600; color: ${C.terracotta}; }
svg { fill: none; stroke: currentColor; stroke-width: 2.4; stroke-linecap: round; stroke-linejoin: round; }
.grand { display: block; width: 210px; height: 210px; margin: 0 auto 44px; color: ${C.terracotta}; }
.coin { position: absolute; top: 80px; right: 84px; width: 140px; height: 140px; color: ${C.vert}; opacity: .18; }
.fond { position: absolute; bottom: -90px; left: -90px; width: 420px; height: 420px; color: ${C.vert}; opacity: .06; stroke-width: 1.6; }
/* couverture inversée (fond vert) : une fiche sur 2 à partir de la n°15, et les fiches vitrines, pour rythmer la grille */
body.inv { background: ${C.vert}; color: ${C.fond}; }
body.inv .fond { color: ${C.fond}; opacity: .07; }
.petit { font-size: ${px(15)}; text-align: center; letter-spacing: .2em; font-weight: 600; color: ${C.terracotta}; }
`;

const inversee = (p) => Boolean(p.vitrine) || (p.n >= 15 && p.n % 2 === 1); // une fiche sur deux, à partir de la n°15 (non encore publiée)
function html(p, i) {
  let corps;
  if (i === 1) {
    corps = `${motif(p.motif, "fond")}<div class="page couv">${motif(p.motif, "grand")}<div class="petit">${esc(p.etiquette || "FICHE PRATIQUE")}</div><div class="trait"></div>
      <h1>${esc(p.slide_1_titre)}</h1>${p.latin ? `<div class="latin">${esc(p.latin)}</div>` : ""}<div class="trait"></div></div>
      <div class="glisse">Glisse →</div>`;
  } else {
    // liste numérotée (« 1. … 2. … ») : une règle par ligne
    const brut = esc(p[`slide_${i}_texte`]);
    const texte = `<p>${/^\d+\. /.test(brut) ? brut.replace(/ (\d+\. )/g, "<br>$1") : brut}</p>`;
    corps = `${motif(p.motif, "coin")}<div class="page"><div class="num">${String(i - 1).padStart(2, "0")} / 04</div>
      <h2>${esc(p[`slide_${i}_titre`])}</h2><div class="trait"></div>
      ${i === 4 ? `<div class="encadre">${texte}</div>` : texte}</div>`;
  }
  return `<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><style>${css}</style></head>
    <body${i === 1 && inversee(p) ? ' class="inv"' : ""}>${corps}<div class="compte">${COMPTE}</div></body></html>`;
}

const choix = process.argv.slice(2).map(Number).filter(Boolean);
const seulProfil = process.argv.includes("--profil") || process.argv.includes("--une");
// Aperçu : node generer_visuels.mjs --apercu fiches.json dossier  → rend des fiches hors calendrier, sans rien toucher à posts/
const iApercu = process.argv.indexOf("--apercu");
const APERCU = iApercu > 0 ? { fiches: JSON.parse(readFileSync(process.argv[iApercu + 1], "utf8")), dossier: process.argv[iApercu + 2] } : null;
// Couvertures des « Stories à la une » (1080×1920 ; Instagram n'en garde que le rond central)
const UNES = [["1-bienvenue", "pousse"], ["2-huiles-essentielles", "flacon"], ["3-tisanes", "tasse"], ["4-assiette", "bol"], ["5-soins", "goutte"], ["6-rituels", "lune"]];
const une = (m) => `<!DOCTYPE html><html><head><meta charset="utf-8"><style>${css}
html, body { width: 1080px; height: 1920px; background: ${C.vert}; }
.rond { position: absolute; left: 190px; top: 610px; width: 700px; height: 700px; border: 10px solid ${C.terracotta}; border-radius: 50%; }
.ico { position: absolute; left: 340px; top: 760px; width: 400px; height: 400px; color: ${C.fond}; stroke-width: 3.4; }
</style></head><body><div class="rond"></div>${motif(m, "ico")}</body></html>`;

// Photo de profil : Instagram l'affiche en rond, tout tient dans le cercle central
const profil = `<!DOCTYPE html><html><head><meta charset="utf-8"><style>${css}
html, body { width: 1080px; height: 1080px; background: ${C.vert}; }
.rond { position: absolute; inset: 64px; border: 8px solid ${C.terracotta}; border-radius: 50%; }
.logo { position: absolute; left: 50%; top: 185px; width: 380px; height: 380px; transform: translateX(-50%); color: ${C.fond}; stroke-width: 3.6; }
.nom { position: absolute; left: 0; right: 0; top: 575px; text-align: center; font: 700 112px/1 Lora; color: ${C.fond}; }
.sous { position: absolute; left: 0; right: 0; top: 717px; text-align: center; font: 800 100px/1 Montserrat; letter-spacing: .03em; padding-left: .03em; color: ${C.terracotta}; }
</style></head><body><div class="rond"></div>${motif("lavande", "logo")}<div class="nom">Pause</div><div class="sous">BOTANIQUE</div></body></html>`;
// Bibliothèques système de Chromium extraites localement (pas besoin de sudo) : voir LISEZMOI.md
const libs = join(ROOT, ".libs/root/usr/lib/x86_64-linux-gnu");
const browser = await chromium.launch({
  env: { ...process.env, LD_LIBRARY_PATH: [libs, process.env.LD_LIBRARY_PATH].filter(Boolean).join(":") },
});
if (process.argv.includes("--une")) {
  const pu = await browser.newPage({ viewport: { width: 1080, height: 1920 } });
  mkdirSync(join(ROOT, "profil", "a-la-une"), { recursive: true });
  for (const [nom, m] of UNES) {
    await pu.setContent(une(m), { waitUntil: "load" });
    await pu.screenshot({ path: join(ROOT, "profil", "a-la-une", `${nom}.png`) });
  }
  await pu.close();
  console.log(`✓ profil/a-la-une/ (${UNES.length} couvertures)`);
} else if (APERCU) {
  // rien ici : les fiches d'aperçu sont rendues dans la boucle ci-dessous
} else if (seulProfil || !choix.length) {
  const pp = await browser.newPage({ viewport: { width: 1080, height: 1080 } });
  await pp.setContent(profil, { waitUntil: "load" });
  await pp.evaluate(() => document.fonts.ready);
  await pp.screenshot({ path: join(ROOT, "profil", "photo_profil.png") });
  await pp.close();
  console.log("✓ profil/photo_profil.png");
}
const page = await browser.newPage({ viewport: { width: 1080, height: 1350 } });
const pageStory = await browser.newPage({ viewport: { width: 1080, height: 1920 } });
const debordements = [];
const aRendre = APERCU ? APERCU.fiches.map((f, k) => ({ n: posts.length + k, ...f })) : posts;
for (const [idx, p] of aRendre.entries()) {
  const n = p.n;
  if (seulProfil || (!APERCU && choix.length && !choix.includes(n))) continue;
  const dossier = APERCU ? join(APERCU.dossier, dossierDe(p)) : join(ROOT, "posts", dossierDe(p));
  mkdirSync(dossier, { recursive: true });
  writeFileSync(join(dossier, "legende.txt"), p.legende_instagram + "\n");
  for (let i = 1; i <= 5; i++) {
    await page.setContent(html(p, i), { waitUntil: "load" });
    await page.evaluate(() => document.fonts.ready);
    const deborde = await page.evaluate(() => {
      const el = document.querySelector(".page");
      return el.scrollHeight > el.clientHeight + 1;
    });
    if (deborde) debordements.push(`#${n} slide ${i}`);
    await page.screenshot({ path: join(dossier, `slide_${i}.png`) });
    // JPEG pour l'API Instagram (elle n'accepte que ce format)
    await page.screenshot({ path: join(dossier, `slide_${i}.jpg`), type: "jpeg", quality: 92 });
  }
  // Story (1080×1920) : la couverture en vitrine, pour annoncer la fiche du jour
  // Couverture sans « Glisse → » (inutile dans une story ou un Reel, où l'on ne fait pas glisser)
  const sansGlisse = html(p, 1).replace("</head>", "<style>.glisse { display: none; }</style></head>");
  if (sansGlisse === html(p, 1)) throw new Error("couverture : balise </head> introuvable");
  await page.setContent(sansGlisse, { waitUntil: "load" });
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: join(dossier, "couverture.png") });
  const couv = "data:image/png;base64," + readFileSync(join(dossier, "couverture.png")).toString("base64");
  await pageStory.setContent(`<!DOCTYPE html><html><head><meta charset="utf-8"><style>${css}
    html, body { width: 1080px; height: 1920px; background: ${C.vert}; }
    .haut, .bas { position: absolute; left: 0; right: 0; text-align: center; font-family: Montserrat; color: ${C.fond}; }
    .haut { top: 150px; font-weight: 600; font-size: 34px; letter-spacing: .3em; color: ${C.terracotta}; }
    .bas { top: 1620px; font-size: 36px; line-height: 1.5; }
    img { position: absolute; left: 90px; top: 300px; width: 900px; border-radius: 24px; box-shadow: 0 30px 80px rgba(0,0,0,.35); }
    </style></head><body><div class="haut">NOUVELLE FICHE</div><img src="${couv}">
    <div class="bas">Retrouve-la en entier sur le profil<br><b>${COMPTE}</b></div></body></html>`, { waitUntil: "load" });
  await pageStory.evaluate(() => document.fonts.ready);
  await pageStory.screenshot({ path: join(dossier, "story.jpg"), type: "jpeg", quality: 90 });
  // Reel (vidéo 9:16 avec fond sonore composé)
  if (!APERCU) fabriquerReel(dossier, p);
  console.log(`✓ ${dossier.replace(ROOT + "/", "")}`);
}
await browser.close();
if (debordements.length) {
  console.error("Texte qui déborde : " + debordements.join(", "));
  process.exit(2);
}
