/**
 * Beyanname takibi: tabloları kurar, müşavirin panel şifresini oluşturur ya da sıfırlar.
 *   node --env-file=.env.development.local scripts/ofis-hesap.mjs <şifre dosyası>
 * Şifre rastgele üretilir ve yalnızca verilen dosyaya yazılır.
 */
import { randomBytes, randomInt, scryptSync } from "node:crypto";
import { writeFileSync } from "node:fs";
import { neon } from "@neondatabase/serverless";

const [file] = process.argv.slice(2);
if (!file) {
  throw new Error("Kullanım: ofis-hesap.mjs <şifre dosyası>");
}
const sql = neon(process.env.MASRAF_DATABASE_URL);

await sql.transaction([
  sql`create table if not exists office_owner (
    id int primary key default 1 check (id = 1),
    password_hash text not null
  )`,
  sql`create table if not exists office_sessions (
    token_hash text primary key,
    expires_at timestamptz not null
  )`,
  sql`create table if not exists office_attempts (
    ip_hash text primary key,
    count int not null,
    reset_at timestamptz not null
  )`,
  sql`create table if not exists office_clients (
    id uuid primary key,
    data jsonb not null,
    secrets text,
    created_at timestamptz not null default now()
  )`,
  sql`create table if not exists office_marks (
    client_id uuid not null references office_clients on delete cascade,
    month text not null,
    kind text not null,
    status text not null check (status in ('onay', 'yok', 'acik')),
    at timestamptz not null default now(),
    primary key (client_id, month, kind)
  )`,
]);

const alphabet = "abcdefghjkmnpqrstuvwxyz23456789";
const password = Array.from({ length: 3 }, () =>
  Array.from({ length: 4 }, () => alphabet[randomInt(alphabet.length)]).join(""),
).join("-");
const salt = randomBytes(16);
const hash = `${salt.toString("hex")}:${scryptSync(password, salt, 64).toString("hex")}`;
await sql.transaction([
  sql`insert into office_owner (password_hash) values (${hash})
      on conflict (id) do update set password_hash = excluded.password_hash`,
  sql`delete from office_sessions`,
]);
writeFileSync(file, `Adres: https://soraldanismanlik.com/yonetim\r\nŞifre: ${password}\r\n`);
console.log("Hesap hazır.");
