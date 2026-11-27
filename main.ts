// Penyerahan game ARUNIKA SKIES ke make.fun.
//
// Tugas program ini: menyalin game/ dan screenshots/ dari repo ke folder
// penyerahan, lalu menulis dossier.json di folder itu dengan buildDossier
// dari vendor/makefun-game.ts. Folder penyerahan dibaca dari env
// MAKEFUN_OUTPUT_DIR; kalau tidak diset, pakai /output (folder grader).
//
// AWAS: folder penyerahan di grader adalah volume yang di-mount. Program ini
// TIDAK BOLEH menghapus folder itu sendiri — percobaan menghapusnya gagal
// (EBUSY) dan program mati exit 1. Jadi yang dibersihkan hanya ISI folder,
// satu per satu; foldernya sendiri tidak pernah dihapus.

import { cpSync, mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildDossier } from "./vendor/makefun-game.ts";

// Batas-batas dari RULES.txt kompetisi ini (sama dengan gate.json).
const BATAS_TEKS = 160 * 1024;
const MAKS_JUMLAH_GAMBAR = 4;
const MAKS_BYTE_GAMBAR = 256 * 1024;
const MAKS_JUMLAH_FILE_GAME = 993;
const MAKS_BYTE_GAME = 48 * 1024 * 1024;

// Folder repo ini (folder yang memuat main.ts) dan folder penyerahan.
const akarRepo = fileURLToPath(new URL(".", import.meta.url));
const folderSerah = process.env.MAKEFUN_OUTPUT_DIR || "/output";

// Siapkan folder penyerahan. Kalau sudah ada, kosongkan isinya saja —
// foldernya sendiri dibiarkan hidup, karena di grader ia adalah mount.
mkdirSync(folderSerah, { recursive: true });
for (const namaIsi of readdirSync(folderSerah)) {
  rmSync(join(folderSerah, namaIsi), { recursive: true, force: true });
}

// Salin game dan screenshot apa adanya, byte-identik dengan repo.
cpSync(join(akarRepo, "game"), join(folderSerah, "game"), { recursive: true });
cpSync(join(akarRepo, "screenshots"), join(folderSerah, "screenshots"), { recursive: true });

// Susun dossier.json dari isi folder penyerahan, lalu tulis di sana.
const dossierBaru = buildDossier(folderSerah, {
  text_max_bytes: BATAS_TEKS,
  screenshots: { max: MAKS_JUMLAH_GAMBAR, max_bytes: MAKS_BYTE_GAMBAR },
  game_max_files: MAKS_JUMLAH_FILE_GAME,
  game_max_bytes: MAKS_BYTE_GAME,
});
writeFileSync(join(folderSerah, "dossier.json"), dossierBaru);
