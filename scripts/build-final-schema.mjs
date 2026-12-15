/**
 * Gabungkan semua migrasi berurutan menjadi supabase/final_schema.sql.
 * Jalankan: node scripts/build-final-schema.mjs
 */
import { readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const migrationsDir = path.join(root, "supabase", "migrations");

const files = (await readdir(migrationsDir))
  .filter((name) => /^\d{3}_.*\.sql$/.test(name))
  .sort();

if (files.length === 0) {
  console.error("FAIL: tidak ada file migrasi di supabase/migrations.");
  process.exit(1);
}

const first = files[0].slice(0, 3);
const last = files.at(-1).slice(0, 3);

const sections = [];
for (const file of files) {
  const content = await readFile(path.join(migrationsDir, file), "utf8");
  sections.push(
    [
      "-- ############################################################################",
      `-- # ${file}`,
      "-- ############################################################################",
      "",
      content.replace(/\r\n/g, "\n").trimEnd(),
      "",
    ].join("\n"),
  );
}

const header = [
  "-- =============================================================================",
  `-- Nexora Data — Skema lengkap (gabungan migrasi ${first}–${last})`,
  "-- Untuk deploy project Supabase baru: jalankan file ini sekali di SQL Editor.",
  "-- Urutan asli migrasi dipertahankan per bagian.",
  "-- =============================================================================",
  "",
  "",
].join("\n");

await writeFile(
  path.join(root, "supabase", "final_schema.sql"),
  `${header}${sections.join("\n")}`,
  "utf8",
);

console.log(`OK: ${files.length} migrasi (${first}–${last}) ditulis ulang.`);
