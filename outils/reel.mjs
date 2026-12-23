// Fabrique le Reel (vidéo 9:16) et l'image de story d'une fiche, à partir de ses slides PNG.
// Le fond sonore est une ambiance naturelle réelle (CC0), choisie selon le thème de la fiche.
import { execFileSync } from "node:child_process";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import ffmpeg from "ffmpeg-static";

const FONDU = 0.6;       // durée des fondus entre slides
// Temps d'affichage de chaque slide selon son texte : dans un Reel on ne peut pas faire glisser, il faut avoir le temps de lire.
// Couverture : 3 s. Slides de texte : 2 s + 1 s par tranche de 3 mots (≈ lecture calme), minimum 5 s. Dernière : +1,5 s.
const mots = (s) => (s || "").split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;
export function durees(p) {
  return [1, 2, 3, 4, 5].map((i) => {
    if (i === 1) return 3;
    const d = Math.max(5, 2 + (mots(p[`slide_${i}_titre`]) + mots(p[`slide_${i}_texte`])) / 3);
    return +(i === 5 ? d + 1.5 : d).toFixed(1);
  });
}

// Fond sonore : une vraie ambiance naturelle (enregistrements CC0 de Freesound, voir sons/SOURCES.md),
// choisie selon le thème de la fiche : d'abord des mots-clés du sujet, sinon le motif de la fiche.
const REGLES = [
  [/respir|nez|orl|pectoral|eucalyptus|niaouli|aérer|aération|pin sylvestre/i, "mer"],
  [/lumière du matin|vitamine d/i, "oiseaux"],
  [/sommeil|dormir|coucher|blues/i, "nuit"],
  [/cocooning|soirs d'hiver|bouillon|sapin|cannelle|froids|bain de pieds|cuir chevelu/i, "feu"],
];
const PAR_MOTIF = { tasse: "tasse", vague: "mer", lune: "nuit", goutte: "pluie",
  feuille: "oiseaux", pousse: "oiseaux", fleur: "oiseaux", lavande: "oiseaux" };
export function ambiance(p) {
  for (const [re, son] of REGLES) if (re.test(p.sujet || "")) return son;
  return PAR_MOTIF[p.motif] || "ruisseau";
}

export function fabriquerReel(dossier, p, fond = "0xF7F4EF") {
  const son = join(dirname(fileURLToPath(import.meta.url)), "..", "sons", `${ambiance(p)}.mp3`);
  const t = durees(p);
  const DUREE = +(t.reduce((a, b) => a + b, 0) - FONDU * 4).toFixed(2);
  const entrees = [1, 2, 3, 4, 5].flatMap((i) => ["-loop", "1", "-t", String(t[i - 1]), "-framerate", "30", "-i", join(dossier, i === 1 ? "couverture.png" : `slide_${i}.png`)]);
  // chaque slide (1080×1350) centrée sur un fond 1080×1920 de la couleur de la charte
  const cadres = [0, 1, 2, 3, 4].map((i) =>
    `[${i}:v]scale=1080:1350,pad=1080:1920:0:285:color=${fond},setsar=1,format=yuv420p[v${i}]`).join(";");
  let chaine = "", prec = "v0", debut = 0;
  for (let i = 1; i < 5; i++) {
    const sortie = i === 4 ? "v" : `x${i}`;
    debut += t[i - 1] - FONDU; // le fondu commence quand la slide précédente se termine
    chaine += `;[${prec}][v${i}]xfade=transition=fade:duration=${FONDU}:offset=${debut.toFixed(2)}[${sortie}]`;
    prec = sortie;
  }
  execFileSync(ffmpeg, ["-y", "-loglevel", "error", ...entrees,
    "-i", son,
    "-filter_complex", cadres + chaine + `;[5:a]atrim=0:${DUREE},afade=t=in:d=1.5,afade=t=out:st=${(DUREE - 2.5).toFixed(2)}:d=2.5,volume=2.5,aformat=channel_layouts=stereo[a]`,
    "-map", "[v]", "-map", "[a]", "-c:v", "libx264", "-preset", "medium", "-crf", "23", "-pix_fmt", "yuv420p",
    "-r", "30", "-c:a", "aac", "-b:a", "128k", "-ar", "44100", "-movflags", "+faststart", "-t", String(DUREE),
    join(dossier, "reel.mp4")]);
  return DUREE;
}
