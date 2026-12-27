import type { NeonQueryFunction } from "@neondatabase/serverless";

/** Paneli ilk kullanan ve diğer ofisleri açan ofis: Soral Danışmanlık. */
export const FIRST_OFFICE = "00000000-0000-4000-8000-000000000001";
const FIRST_USER = "00000000-0000-4000-8000-000000000002";
export const FIRST_USERNAME = "soral";

/** Tabloları yeni sürüme getirir; yapılmış adımı tekrarlamaz. */
export async function migrateOffices(sql: NeonQueryFunction<false, false>) {
  await splitOffices(sql);
  await addTasks(sql);
  const [{ done }] = await sql`select to_regclass('office_slips') is not null as done`;
  if (!done) {
    await sql.transaction([
      sql`select pg_advisory_xact_lock(726354)`,
      // Gönderilen tahakkukların kaydı; PDF'in kendisi saklanmaz.
      sql`create table if not exists office_slips (
        client_id uuid not null references office_clients on delete cascade,
        digest text not null,
        name text not null,
        month text not null,
        status text not null,
        at timestamptz not null default now(),
        primary key (client_id, digest)
      )`,
    ]);
  }
  const [{ work }] = await sql`select to_regclass('office_payments') is not null as work`;
  if (!work) {
    await sql.transaction([
      sql`select pg_advisory_xact_lock(726354)`,
      // Yazılım işi yapan ofis: danışan, iş ve ödeme ekranları yalnızca burada açılır.
      sql`alter table offices add column if not exists software boolean not null default false`,
      sql`update offices set software = true where name = 'Soral Danışmanlık Yazılım'`,
      sql`create table if not exists office_customers (
        id uuid primary key,
        office_id uuid not null references offices on delete cascade,
        data jsonb not null
      )`,
      sql`create index if not exists office_customers_office on office_customers (office_id)`,
      sql`create table if not exists office_jobs (
        id uuid primary key,
        customer_id uuid not null references office_customers on delete cascade,
        data jsonb not null
      )`,
      sql`create table if not exists office_payments (
        id uuid primary key,
        customer_id uuid not null references office_customers on delete cascade,
        date date not null,
        amount bigint not null check (amount > 0),
        note text not null default ''
      )`,
    ]);
  }
}

/** Süreli işler ve aylık evrak takibi. */
async function addTasks(sql: NeonQueryFunction<false, false>) {
  const [{ done }] = await sql`select to_regclass('office_papers') is not null as done`;
  if (done) {
    return;
  }
  await sql.transaction([
    sql`select pg_advisory_xact_lock(726354)`,
    // client_id boşsa ofisin kendi işidir.
    sql`create table if not exists office_deadlines (
      id uuid primary key,
      office_id uuid not null references offices on delete cascade,
      client_id uuid references office_clients on delete cascade,
      data jsonb not null
    )`,
    sql`create index if not exists office_deadlines_office on office_deadlines (office_id)`,
    sql`create table if not exists office_papers (
      client_id uuid not null references office_clients on delete cascade,
      month text not null,
      step text not null,
      at timestamptz not null default now(),
      primary key (client_id, month, step)
    )`,
  ]);
}

/**
 * Tek ofislik tabloları çok ofisli yapıya geçirir. Tek işlemde çalışır: ya hepsi olur ya hiçbiri.
 * Hiçbir kaydı silmez; eski kayıtlar ilk ofise bağlanır, eski tek satırlık tablolar yedek olarak kalır.
 */
async function splitOffices(sql: NeonQueryFunction<false, false>) {
  const [{ done }] = await sql`select to_regclass('office_usage') is not null as done`;
  if (done) {
    return;
  }
  await sql.transaction([
    // Aynı anda açılan iki sunucu birbirini beklesin.
    sql`select pg_advisory_xact_lock(726354)`,
    sql`create table if not exists offices (
      id uuid primary key,
      name text not null,
      email text not null,
      active boolean not null default true,
      receipt_limit int check (receipt_limit >= 0),
      created_at timestamptz not null default now()
    )`,
    sql`insert into offices (id, name, email) values (${FIRST_OFFICE}, 'Soral Danışmanlık', 'info@soraldanismanlik.com')
        on conflict do nothing`,
    sql`create table if not exists office_users (
      id uuid primary key,
      office_id uuid not null references offices on delete cascade,
      username text not null unique,
      password_hash text not null
    )`,
    sql`insert into office_users (id, office_id, username, password_hash)
        select ${FIRST_USER}::uuid, ${FIRST_OFFICE}::uuid, ${FIRST_USERNAME}::text, password_hash from office_owner
        on conflict do nothing`,
    sql`alter table office_sessions add column if not exists user_id uuid references office_users on delete cascade`,
    sql`update office_sessions set user_id = (select id from office_users where id = ${FIRST_USER}) where user_id is null`,
    sql`delete from office_sessions where user_id is null`,
    sql`alter table office_sessions alter column user_id set not null`,

    sql`alter table office_clients add column if not exists office_id uuid references offices on delete cascade`,
    sql`update office_clients set office_id = ${FIRST_OFFICE} where office_id is null`,
    sql`alter table office_clients alter column office_id set not null`,
    sql`create index if not exists office_clients_office on office_clients (office_id)`,

    sql`alter table office_people add column if not exists office_id uuid references offices on delete cascade`,
    sql`update office_people set office_id = ${FIRST_OFFICE} where office_id is null`,
    sql`alter table office_people alter column office_id set not null`,
    sql`create index if not exists office_people_office on office_people (office_id)`,

    sql`alter table office_notes add column if not exists office_id uuid references offices on delete cascade`,
    sql`update office_notes set office_id = ${FIRST_OFFICE} where office_id is null`,
    sql`alter table office_notes alter column office_id set not null`,

    sql`create table if not exists office_settings (
      office_id uuid primary key references offices on delete cascade,
      auto boolean not null default false,
      payment_info text not null default '',
      mail jsonb not null default '{}'
    )`,
    sql`insert into office_settings (office_id, auto, payment_info, mail)
        select ${FIRST_OFFICE}::uuid, auto, payment_info, mail from office_cari_settings on conflict do nothing`,
    sql`create table if not exists office_vaults (
      office_id uuid primary key references offices on delete cascade,
      sealed text not null
    )`,
    sql`insert into office_vaults (office_id, sealed)
        select ${FIRST_OFFICE}::uuid, sealed from office_vault on conflict do nothing`,
    sql`create table if not exists office_usage (
      office_id uuid not null references offices on delete cascade,
      month text not null,
      files int not null,
      primary key (office_id, month)
    )`,
  ]);
}
