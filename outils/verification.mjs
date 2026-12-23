// Verrou de vérification : chaque fiche doit avoir été vérifiée (avec sources) dans verifications.json,
// et ne pas avoir changé depuis. L'empreinte couvre tout le texte publié.
import { createHash } from "node:crypto";
import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";

export const CHAMPS = ["sujet", "latin", "slide_1_titre", "slide_2_titre", "slide_2_texte", "slide_3_titre", "slide_3_texte",
  "slide_4_titre", "slide_4_texte", "slide_5_titre", "slide_5_texte", "legende_instagram"];

export const empreinte = (p) => createHash("sha256").update(JSON.stringify(CHAMPS.map((k) => p[k] ?? ""))).digest("hex").slice(0, 16);

export const lireVerifications = (racine) => {
  const f = join(racine, "verifications.json");
  return existsSync(f) ? JSON.parse(readFileSync(f, "utf8")) : {};
};

// Renvoie la raison du blocage, ou null si la fiche est vérifiée et inchangée
export function blocage(n, emp, verifs) {
  const v = verifs[n];
  if (!v) return `fiche ${n} jamais vérifiée par l'agent pharmacien (voir LISEZMOI.md, « Vérification »)`;
  if (v.empreinte !== emp) return `fiche ${n} modifiée depuis sa vérification du ${v.date} : à revérifier`;
  if (!v.sources?.length) return `fiche ${n} vérifiée sans source`;
  return null;
}
