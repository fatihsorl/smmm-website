/**
 * Masraf takibi: tabloları kurar, hesap açar ya da şifresini sıfırlar.
 *   node --env-file=.env.development.local scripts/masraf-hesap.mjs <kullanıcı> "<ad>" <şifre dosyası>
 * Şifre rastgele üretilir ve yalnızca verilen dosyaya yazılır.
 */
import { randomBytes, randomInt, randomUUID, scryptSync } from "node:crypto";
import { writeFileSync } from "node:fs";
import { neon } from "@neondatabase/serverless";

const [username, name, file] = process.argv.slice(2);
if (!username || !name || !file) {
  throw new Error('Kullanım: masraf-hesap.mjs <kullanıcı> "<ad>" <şifre dosyası>');
}
const sql = neon(process.env.MASRAF_DATABASE_URL);

await sql.transaction([
  sql`create table if not exists users (
    id uuid primary key,
    username text not null unique,
    name text not null,
    password_hash text not null,
    failed_count int not null default 0,
    locked_until timestamptz
  )`,
  sql`create table if not exists sessions (
    token_hash text primary key,
    user_id uuid not null references users on delete cascade,
    expires_at timestamptz not null
  )`,
  sql`create table if not exists clients (
    id uuid primary key,
    user_id uuid not null references users on delete cascade,
    name text not null,
    phone text not null,
    case_no text not null,
    unique (id, user_id)
  )`,
  sql`create table if not exists entries (
    id uuid primary key,
    user_id uuid not null,
    client_id uuid not null,
    type text not null check (type in ('masraf', 'odeme')),
    date date not null,
    amount bigint not null check (amount > 0),
    category text not null,
    seller text not null,
    receipt_no text not null,
    note text not null,
    receipt bytea,
    receipt_name text,
    receipt_type text,
    created_at timestamptz not null default now(),
    foreign key (client_id, user_id) references clients (id, user_id) on delete cascade
  )`,
  sql`create index if not exists entries_user on entries (user_id, client_id)`,
]);

const alphabet = "abcdefghjkmnpqrstuvwxyz23456789";
const password = Array.from({ length: 3 }, () =>
  Array.from({ length: 4 }, () => alphabet[randomInt(alphabet.length)]).join(""),
).join("-");
const salt = randomBytes(16);
const hash = `${salt.toString("hex")}:${scryptSync(password, salt, 64).toString("hex")}`;

const [user] = await sql`
  insert into users (id, username, name, password_hash)
  values (${randomUUID()}, ${username.toLowerCase()}, ${name}, ${hash})
  on conflict (username) do update
    set name = excluded.name, password_hash = excluded.password_hash,
        failed_count = 0, locked_until = null
  returning id`;
await sql`delete from sessions where user_id = ${user.id}`;
writeFileSync(
  file,
  `Adres: https://soraldanismanlik.com/masraf\r\nKullanıcı adı: ${username.toLowerCase()}\r\nŞifre: ${password}\r\n`,
);
console.log(`Hesap hazır: ${username.toLowerCase()}`);
