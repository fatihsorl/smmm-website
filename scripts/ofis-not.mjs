/**
 * Soral Danışmanlık ofisinin Notlar bölümüne not ekler.
 *   node --env-file=.env.development.local scripts/ofis-not.mjs <metin dosyası>
 * Dosyanın ilk satırı başlık, kalanı nottur. Aynı başlıkta not varsa eklemez.
 */
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { neon } from "@neondatabase/serverless";

/** src/lib/office/schema.ts içindeki FIRST_OFFICE. */
const OFFICE = "00000000-0000-4000-8000-000000000001";
const [title, ...lines] = readFileSync(process.argv[2], "utf8").replace(/\r\n/g, "\n").trim().split("\n");
const sql = neon(process.env.MASRAF_DATABASE_URL);
const added = await sql`
  insert into office_notes (id, office_id, title, body)
  select ${randomUUID()}::uuid, ${OFFICE}::uuid, ${title.trim()}::text, ${lines.join("\n").trim()}::text
  where not exists (select 1 from office_notes where office_id = ${OFFICE} and title = ${title.trim()})
  returning id`;
console.log(added.length ? "Not eklendi." : "Bu başlıkta bir not zaten var, eklenmedi.");
