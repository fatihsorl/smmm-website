import { createHash } from "node:crypto";
import { getTransporter } from "@/lib/mail";
import { composeMail, isEmail, type MailText } from "@/lib/office/cari";
import { envelope, loadCari } from "@/lib/office/cari-server";
import { officeDb, query, type Office } from "@/lib/office/server";
import { DEFAULT_SLIPS, type Slip, type SlipData, type SlipKind } from "@/lib/office/slips";

const read = (value: { subject?: string; body?: string } | null | undefined) =>
  value?.subject && value.body ? { subject: value.subject, body: value.body } : null;

export async function loadSlips(office: Office): Promise<SlipData> {
  const [rows, [settings], cari] = await Promise.all([
    query`select s.client_id, s.digest, s.name, s.month, s.status, s.at from office_slips s join office_clients c on c.id = s.client_id
      where c.office_id = ${office.id} and s.at > now() - interval '400 days' order by s.at desc, s.name`,
    query`select mail->'slip' as genel, mail->'slip-muhtasar' as muhtasar, mail->'slip-kdv' as kdv, mail->'slip-gecici' as gecici from office_settings where office_id = ${office.id}`,
    loadCari(office),
  ]);
  return {
    templates: {
      genel: read(settings?.genel) ?? DEFAULT_SLIPS.genel,
      muhtasar: read(settings?.muhtasar) ?? DEFAULT_SLIPS.muhtasar,
      kdv: read(settings?.kdv) ?? DEFAULT_SLIPS.kdv,
      gecici: read(settings?.gecici) ?? DEFAULT_SLIPS.gecici,
    },
    slips: rows.map((row): Slip => ({
      clientId: row.client_id, digest: row.digest, name: row.name, month: row.month, status: row.status, at: new Date(row.at).toISOString(),
    })),
    mailReady: cari.mailReady,
    sender: cari.sender,
  };
}

export const saveSlipTemplate = (officeId: string, kind: SlipKind, template: MailText) => query`
  insert into office_settings (office_id, mail) values (${officeId}, ${JSON.stringify({ [kind === "genel" ? "slip" : `slip-${kind}`]: template })}::jsonb)
  on conflict (office_id) do update set mail = office_settings.mail || excluded.mail`;

type SlipMail = MailText & { month: string; files: Array<{ name: string; content: Buffer }>;
  /** Daha önce gitmiş dosya bilerek yeniden gönderiliyor. */
  again: boolean };

/** Tahakkukları mükellefe yollar. Dosyalar yalnızca maile eklenir, hiçbir yere kaydedilmez. Hata metni döner, gönderildiyse null. */
export async function sendSlips(office: Office, clientId: string, mail: SlipMail): Promise<string | null> {
  const [client] = await query`select data->>'email' as email from office_clients where id = ${clientId} and office_id = ${office.id}`;
  if (!client) {
    return "Mükellef bulunamadı.";
  }
  if (!isEmail(client.email ?? "")) {
    return "Mükellefin kartında geçerli bir e-posta yok.";
  }
  const transporter = getTransporter();
  if (!transporter) {
    return "Sitenin e-posta hesabı tanımlı değil.";
  }
  const files = new Map(mail.files.map((file) => [createHash("sha256").update(file.content).digest("hex"), file]));
  const digests = [...files.keys()];
  const sql = await officeDb();
  const settle = (status: Slip["status"], only: string[]) =>
    sql`update office_slips set status = ${status}, at = now() where client_id = ${clientId} and digest = any(${only})`;
  // Gönderimden önce kayıt açılır; düğmeye iki kez basılsa da aynı tahakkuk iki kez gitmez.
  const claimed = await sql`
    insert into office_slips (client_id, digest, name, month, status)
    select ${clientId}::uuid, f.digest, f.name, ${mail.month}, 'gonderiliyor'
    from jsonb_to_recordset(${JSON.stringify([...files].map(([digest, { name }]) => ({ digest, name })))}::jsonb) as f(digest text, name text)
    on conflict (client_id, digest) do update
      set name = excluded.name, month = excluded.month, status = excluded.status, at = now()
      where office_slips.status = 'hata' or ${mail.again}
    returning digest`;
  if (claimed.length < files.size) {
    await settle("hata", claimed.map((row) => row.digest));
    return "Bu tahakkuk bu mükellefe daha önce gönderildi. Sayfayı yenileyip kontrol edin.";
  }
  try {
    const { settings } = await loadCari(office);
    await transporter.sendMail({
      ...envelope(office),
      to: client.email,
      ...composeMail(mail, settings, false),
      attachments: [...files.values()].map(({ name, content }) => ({ filename: name, content })),
    });
  } catch (error) {
    const code = (error as { code?: string }).code ?? "bilinmeyen";
    console.error("[tahakkuk] e-posta gönderilemedi:", code);
    await settle("hata", digests);
    return code === "EENVELOPE"
      ? "Mükellefin e-posta adresi kabul edilmedi, kontrol edin."
      : "E-posta gönderilemedi. Sitenin e-posta şifresi eski olabilir.";
  }
  await settle("gonderildi", digests);
  return null;
}
