/**
 * Yönetim paneli: tabloları kurar, Soral Danışmanlık hesabının (kullanıcı adı soral) şifresini oluşturur ya da sıfırlar.
 *   node --env-file=.env.development.local scripts/ofis-hesap.mjs <şifre dosyası>
 * Dosya adı verilmezse yalnızca eksik tablolar kurulur, şifreye dokunulmaz.
 * Diğer ofisler panelin Ofisler bölümünden açılır.
 * Şifre rastgele üretilir ve yalnızca verilen dosyaya yazılır.
 */
import { randomBytes, randomInt, randomUUID, scryptSync } from "node:crypto";
import { writeFileSync } from "node:fs";
import { neon } from "@neondatabase/serverless";
import { createJiti } from "jiti";

const [file] = process.argv.slice(2);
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
  sql`create table if not exists office_people (
    id uuid primary key,
    data jsonb not null
  )`,
  sql`create table if not exists office_receipts (
    owner_id uuid not null,
    month text not null,
    amount bigint not null check (amount > 0),
    primary key (owner_id, month)
  )`,
  sql`create table if not exists office_accounts (
    client_id uuid primary key references office_clients on delete cascade,
    start_month text not null,
    opening bigint not null default 0 check (opening >= 0),
    fees jsonb not null,
    remind boolean not null default true
  )`,
  sql`alter table office_accounts add column if not exists past jsonb not null default '{}'`,
  sql`alter table office_accounts add column if not exists ledgers jsonb not null default '{}'`,
  sql`create table if not exists office_entries (
    id uuid primary key,
    client_id uuid not null references office_accounts on delete cascade,
    kind text not null check (kind in ('odeme', 'borc')),
    date date not null,
    amount bigint not null check (amount > 0),
    note text not null default ''
  )`,
  sql`alter table office_entries add column if not exists target text not null default ''`,
  sql`create table if not exists office_reminders (
    client_id uuid not null references office_clients on delete cascade,
    day date not null,
    amount bigint not null,
    status text not null check (status in ('gonderiliyor', 'gonderildi', 'hata')),
    auto boolean not null,
    primary key (client_id, day)
  )`,
  sql`create table if not exists office_cari_settings (
    id int primary key default 1 check (id = 1),
    auto boolean not null default false,
    payment_info text not null default ''
  )`,
  sql`alter table office_cari_settings add column if not exists mail jsonb not null default '{}'`,
  sql`create table if not exists office_vault (
    id int primary key check (id = 1),
    sealed text not null
  )`,
  sql`create table if not exists office_notes (
    id uuid primary key,
    title text not null,
    body text not null,
    created_at timestamptz not null default now()
  )`,
]);
const { FIRST_OFFICE, FIRST_USERNAME, migrateOffices } = await createJiti(import.meta.url).import("../src/lib/office/schema.ts");
await migrateOffices(sql);
if (!file) {
  console.log("Tablolar hazır.");
  process.exit(0);
}

const alphabet = "abcdefghjkmnpqrstuvwxyz23456789";
const password = Array.from({ length: 3 }, () =>
  Array.from({ length: 4 }, () => alphabet[randomInt(alphabet.length)]).join(""),
).join("-");
const salt = randomBytes(16);
const hash = `${salt.toString("hex")}:${scryptSync(password, salt, 64).toString("hex")}`;
const [user] = await sql`
  insert into office_users (id, office_id, username, password_hash)
  values (${randomUUID()}, ${FIRST_OFFICE}, ${FIRST_USERNAME}, ${hash})
  on conflict (username) do update set password_hash = excluded.password_hash
  returning id`;
await sql`delete from office_sessions where user_id = ${user.id}`;
writeFileSync(file, `Adres: https://yonetim.soraldanismanlik.com/giris\r\nKullanıcı adı: ${FIRST_USERNAME}\r\nŞifre: ${password}\r\n`);
console.log("Hesap hazır.");
