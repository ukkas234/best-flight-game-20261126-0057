// Program penyerahan ARUNIKA SKIES: menyalin game/ dan screenshots/ ke folder
// hand-in, lalu menulis dossier.json dari folder itu dengan buildDossier.
// Dijalankan sebagai `node main.ts` dengan MAKEFUN_OUTPUT_DIR=out saat lokal,
// atau tanpa variabel itu di grader, yang artinya /output. Hanya memakai
// pustaka standar Node; tidak ada jaringan, tidak ada langkah build.
import { cpSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildDossier as buildGameDossier } from "./vendor/makefun-game.ts";

// Folder repo ini: folder yang memuat main.ts ini.
const repoRoot = fileURLToPath(new URL(".", import.meta.url));

// Folder tujuan: dari lingkungan saat dijalankan lokal, /output saat di grader.
const handInDir = process.env["MAKEFUN_OUTPUT_DIR"] || "/output";

// Batas-batas yang dipakai scorer untuk dossier: teks paling banyak 160 KiB,
// paling banyak 4 tangkapan layar @ 256 KiB, game/ paling banyak 993 entri.
const maxGameEntries = 993;
const dossierLimits = {
  text_max_bytes: 160 * 1024,
  screenshots: { max: 4, max_bytes: 256 * 1024 },
  game_max_files: maxGameEntries,
  game_max_bytes: 48 * 1024 * 1024,
};

// Menyalin satu folder utuh beserta isinya.
function mirrorTree(sourceDir, targetDir) {
  cpSync(sourceDir, targetDir, { recursive: true });
}

// Mulai dari folder tujuan yang bersih supaya tidak ada sisa run sebelumnya.
rmSync(handInDir, { recursive: true, force: true });
mkdirSync(handInDir, { recursive: true });

// Salin game dan tangkapan layar apa adanya, tanpa mengubah satu byte pun.
mirrorTree(join(repoRoot, "game"), join(handInDir, "game"));
mirrorTree(join(repoRoot, "screenshots"), join(handInDir, "screenshots"));

// Susun dossier dari folder tujuan, lalu tulis sebagai dossier.json.
const dossierBytes = buildGameDossier(handInDir, dossierLimits);
writeFileSync(join(handInDir, "dossier.json"), dossierBytes);

console.log(`Hand-in ARUNIKA SKIES ditulis ke ${handInDir}`);
