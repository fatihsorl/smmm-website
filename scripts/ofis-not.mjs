/**
 * /yonetim Notlar bölümüne not ekler.
 *   node --env-file=.env.development.local scripts/ofis-not.mjs <metin dosyası>
 * Dosyanın ilk satırı başlık, kalanı nottur. Aynı başlıkta not varsa eklemez.
 */
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { neon } from "@neondatabase/serverless";

const [title, ...lines] = readFileSync(process.argv[2], "utf8").replace(/\r\n/g, "\n").trim().split("\n");
const sql = neon(process.env.MASRAF_DATABASE_URL);
const added = await sql`
  insert into office_notes (id, title, body)
  select ${randomUUID()}::uuid, ${title.trim()}::text, ${lines.join("\n").trim()}::text
  where not exists (select 1 from office_notes where title = ${title.trim()})
  returning id`;
console.log(added.length ? "Not eklendi." : "Bu başlıkta bir not zaten var, eklenmedi.");
