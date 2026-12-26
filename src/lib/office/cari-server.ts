import { db } from "@/lib/masraf/server";
import { getTransporter } from "@/lib/mail";
import {
  composeMail, DEFAULT_MAIL, isDue, isEmail, reminderMail, statementOf, withFee,
  type Account, type CariData, type CariSettings, type Entry, type Fee, type MailText, type Reminder,
} from "@/lib/office/cari";
import type { OfficeClient } from "@/lib/office/types";
import { isoDay } from "@/lib/tax-calendar";

export async function loadCari(): Promise<CariData> {
  const sql = db();
  const [accounts, entries, reminders, [settings]] = await Promise.all([
    sql`select client_id, start_month, opening, past, ledgers, fees, remind from office_accounts`,
    sql`select id, client_id, kind, date::text as date, amount, note, target from office_entries order by date, id`,
    sql`select client_id, day::text as day, amount, status, auto from office_reminders order by day desc`,
    sql`select auto, payment_info, mail from office_cari_settings`,
  ]);
  return {
    accounts: accounts.map((row): Account => ({
      clientId: row.client_id, startMonth: row.start_month, opening: Number(row.opening),
      past: row.past as Record<string, number>, ledgers: row.ledgers as Record<string, number>, fees: row.fees as Fee[], remind: row.remind,
    })),
    entries: entries.map((row): Entry => ({
      id: row.id, clientId: row.client_id, kind: row.kind, date: row.date, amount: Number(row.amount), note: row.note, target: row.target,
    })),
    reminders: reminders.map((row): Reminder => ({
      clientId: row.client_id, day: row.day, amount: Number(row.amount), status: row.status, auto: row.auto,
    })),
    settings: {
      ...DEFAULT_MAIL,
      payment: true,
      ...(settings?.mail as Partial<CariSettings> | undefined),
      auto: settings?.auto ?? false,
      paymentInfo: settings?.payment_info ?? "",
    },
    sender: sender() ?? "",
    mailReady: Boolean(getTransporter()),
  };
}

export const saveSettings = ({ auto, paymentInfo, ...mail }: CariSettings) => db()`
  insert into office_cari_settings (id, auto, payment_info, mail) values (1, ${auto}, ${paymentInfo}, ${JSON.stringify(mail)}::jsonb)
  on conflict (id) do update set auto = excluded.auto, payment_info = excluded.payment_info, mail = excluded.mail`;

const sender = () => process.env.SMTP_FROM ?? process.env.SMTP_USER;

/** Ayarların nasıl görüneceğini denemek için örnek maili panelin kendi adresine yollar; mükellefe bir şey gitmez. */
export async function sendTest(settings: CariSettings) {
  const transporter = getTransporter();
  if (!transporter) {
    return "Sitenin e-posta hesabı tanımlı değil.";
  }
  const sample = { unpaid: ["Ekim 2026", "Kasım 2026"], lateAmount: 1_000_000 };
  const mail = composeMail(reminderMail({ name: "Örnek Mükellef Ltd. Şti.", fullName: "" }, sample, settings), settings, settings.payment);
  try {
    await transporter.sendMail({ from: sender(), to: process.env.SMTP_USER, ...mail, subject: `Deneme: ${mail.subject}` });
    return null;
  } catch (error) {
    console.error("[cari] deneme maili gönderilemedi:", (error as { code?: string }).code ?? "bilinmeyen");
    return "Deneme maili gönderilemedi. Sitenin e-posta şifresi eski olabilir.";
  }
}

/** Müşavirin göndermeden önce elle değiştirdiği mail. */
export type ManualMail = MailText & { payment: boolean };

/** Mükellef kartında ücret değişince cari hesaba bu aydan geçerli yeni ücret eklenir. */
export async function followFee(clientId: string, fee: number | null) {
  const sql = db();
  const [row] = await sql`
    select a.fees, c.data->'fee' as fee from office_accounts a join office_clients c on c.id = a.client_id
    where a.client_id = ${clientId}`;
  if (!row || (row.fee ?? null) === fee) {
    return;
  }
  const fees = withFee(row.fees as Fee[], isoDay(new Date()).slice(0, 7), fee ?? 0);
  await sql`update office_accounts set fees = ${JSON.stringify(fees)}::jsonb where client_id = ${clientId}`;
}

/**
 * Yıllık e-Defter ücreti yazılınca ya da değişince bu yılın borcu da ona uyar; elle değiştirilmiş borca dokunmaz.
 * Eski ücreti mükellef kaydından okuduğu için o kayıttan önce çalışır.
 */
export const followLedgerFees = (fees: Record<string, number | null>) => db()`
  update office_accounts a
  set ledgers = jsonb_strip_nulls(a.ledgers || jsonb_build_object(${isoDay(new Date()).slice(0, 4)}::text, f.value))
  from jsonb_each(${JSON.stringify(fees)}::jsonb) f join office_clients c on c.id = f.key::uuid
  where a.client_id = c.id
    and coalesce(c.data->'ledgerFee', 'null') <> f.value
    and coalesce(a.ledgers->${isoDay(new Date()).slice(0, 4)}::text, 'null') = coalesce(c.data->'ledgerFee', 'null')`;

async function readClients() {
  const rows = await db()`select id, data from office_clients`;
  return new Map(rows.map((row) => [row.id as string, { ...(row.data as OfficeClient), id: row.id as string }]));
}

class MailDown extends Error {}

/**
 * Gönderimden önce günün kaydı açılır; aynı anda iki istek gelse de mükellefe tek e-posta gider.
 * Hata metni döner, gönderildiyse null. Sorun mükellefte değil e-posta hesabındaysa MailDown fırlatır.
 */
async function send(client: OfficeClient, data: CariData, today: string, auto: boolean, manual?: ManualMail): Promise<string | null> {
  const account = data.accounts.find((item) => item.clientId === client.id);
  if (!account) {
    return "Bu mükellefin cari hesabı açılmamış.";
  }
  const statement = statementOf(client, account, data.entries, today);
  if (!statement.lateAmount) {
    return "Geciken borç yok, hatırlatma gönderilmedi.";
  }
  if (!isEmail(client.email)) {
    return "Mükellefin kartında geçerli bir e-posta yok.";
  }
  const transporter = getTransporter();
  if (!transporter) {
    throw new MailDown("Sitenin e-posta hesabı tanımlı değil.");
  }
  const sql = db();
  const claimed = await sql`
    insert into office_reminders (client_id, day, amount, status, auto)
    values (${client.id}, ${today}, ${statement.lateAmount}, 'gonderiliyor', ${auto})
    on conflict (client_id, day) do update
      set amount = excluded.amount, status = excluded.status, auto = excluded.auto
      where office_reminders.status = 'hata'
    returning 1`;
  if (!claimed.length) {
    return "Bugün bu mükellefe zaten hatırlatma gönderildi.";
  }
  const settle = (status: "gonderildi" | "hata") =>
    sql`update office_reminders set status = ${status} where client_id = ${client.id} and day = ${today}`;
  try {
    const mail = composeMail(manual ?? reminderMail(client, statement, data.settings), data.settings, manual?.payment ?? data.settings.payment);
    await transporter.sendMail({ from: sender(), to: client.email, ...mail });
  } catch (error) {
    const code = (error as { code?: string }).code ?? "bilinmeyen";
    console.error("[cari] e-posta gönderilemedi:", code);
    await settle("hata");
    if (code === "EENVELOPE") {
      return "Mükellefin e-posta adresi kabul edilmedi, kartından kontrol edin.";
    }
    throw new MailDown("E-posta gönderilemedi. Sitenin e-posta şifresi eski olabilir.");
  }
  await settle("gonderildi");
  return null;
}

/** Müşavirin panelden elle gönderdiği hatırlatma. */
export async function remindNow(clientId: string, manual?: ManualMail) {
  const [clients, data] = await Promise.all([readClients(), loadCari()]);
  const client = clients.get(clientId);
  if (!client) {
    return "Mükellef bulunamadı.";
  }
  try {
    return await send(client, data, isoDay(new Date()), false, manual);
  } catch (error) {
    if (error instanceof MailDown) {
      return error.message;
    }
    throw error;
  }
}

/** Günlük görev; panelde otomatik hatırlatma açılmadıkça hiçbir şey göndermez. */
export async function remindDue() {
  const data = await loadCari();
  if (!data.settings.auto) {
    return { auto: false, sent: 0, failed: 0 };
  }
  const clients = await readClients();
  const today = isoDay(new Date());
  let sent = 0;
  let failed = 0;
  for (const account of data.accounts) {
    const client = clients.get(account.clientId);
    if (!client || !isDue(client, account, statementOf(client, account, data.entries, today), data.reminders, today)) {
      continue;
    }
    try {
      if (await send(client, data, today, true)) {
        failed += 1;
      } else {
        sent += 1;
      }
    } catch (error) {
      if (!(error instanceof MailDown)) {
        throw error;
      }
      // E-posta hesabı çalışmıyorsa herkeste aynı olur; kalanlar bir sonraki iş günü denenir.
      return { auto: true, sent, failed: failed + 1 };
    }
  }
  return { auto: true, sent, failed };
}
