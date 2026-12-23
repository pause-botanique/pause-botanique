// Enregistre dans verifications.json le résultat de la vérification par l'agent pharmacien / phytothérapeute / aromatologue.
// Usage : node outils/enregistrer_verifications.mjs resultats.json AAAA-MM-JJ
// resultats.json : [{ n, verdict, corrections: [...], sources: [{affirmation, organisme, url}] }, ...]
// À lancer APRÈS avoir appliqué les corrections dans contenus.json : l'empreinte enregistrée est celle du texte corrigé.
import { readFileSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { empreinte, lireVerifications } from "./verification.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const [fichier, date] = process.argv.slice(2);
if (!fichier || !/^\d{4}-\d\d-\d\d$/.test(date || "")) { console.error("Usage : node outils/enregistrer_verifications.mjs resultats.json AAAA-MM-JJ"); process.exit(1); }
const contenus = JSON.parse(readFileSync(join(ROOT, "contenus.json"), "utf8"));
const decalage = contenus[0]?.type === "bienvenue" ? 0 : 1;
const verifs = lireVerifications(ROOT);
let ok = 0;
for (const r of JSON.parse(readFileSync(fichier, "utf8"))) {
  const p = contenus[r.n - decalage];
  if (!p) { console.error(`fiche ${r.n} introuvable`); continue; }
  if (!r.sources?.length) { console.error(`fiche ${r.n} : aucune source, non enregistrée`); continue; }
  verifs[r.n] = {
    sujet: p.sujet, date, empreinte: empreinte(p),
    verificateur: "agent pharmacien / phytothérapeute / aromatologue",
    corrections_appliquees: (r.corrections || []).map((c) => `${c.champ} (${c.gravite}) : ${c.probleme}`),
    sources: r.sources,
  };
  ok++;
}
writeFileSync(join(ROOT, "verifications.json"), JSON.stringify(verifs, null, 1) + "\n");
console.log(`${ok} vérification(s) enregistrée(s) dans verifications.json.`);
