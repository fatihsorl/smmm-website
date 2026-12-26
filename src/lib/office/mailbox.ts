import { ImapFlow } from "imapflow";
import { simpleParser } from "mailparser";
import type { TebligatMail } from "@/lib/office/tebligat";

const DAYS = 14;
const MAX_MAILS = 50;

/** Son günlerin GİB e-postalarını okur. Kutu salt okunur açılır; hiçbir e-posta silinmez, okundu yapılmaz. */
export async function readTebligatMails(): Promise<TebligatMail[]> {
  const { SMTP_USER: user, SMTP_PASS: pass } = process.env;
  if (!user || !pass) {
    throw new Error("E-posta hesabı tanımlı değil.");
  }
  const client = new ImapFlow({
    host: "imap.secureserver.net",
    port: 993,
    secure: true,
    logger: false,
    auth: { user, pass },
    connectionTimeout: 8_000,
    greetingTimeout: 8_000,
    socketTimeout: 15_000,
  });
  // Dinleyicisi olmayan bağlantı hatası sunucuyu düşürür; hata aşağıdaki çağrıdan zaten döner.
  client.on("error", () => {});
  try {
    await client.connect();
    await client.mailboxOpen("INBOX", { readOnly: true });
    const since = new Date(Date.now() - DAYS * 86_400_000);
    const uids = await client.search(
      { since, or: [{ from: "gib.gov.tr" }, { body: "gib.gov.tr" }] },
      { uid: true },
    );
    // false, arama yapılamadı demektir; "bildirim yok" sanılmamalı.
    if (!uids) {
      throw new Error("E-postalar aranamadı.");
    }
    const mails: TebligatMail[] = [];
    if (uids.length) {
      const query = { source: { maxLength: 300_000 }, internalDate: true };
      for await (const item of client.fetch(uids.slice(-MAX_MAILS), query, { uid: true })) {
        const mail = await simpleParser(item.source ?? "");
        mails.push({
          uid: item.uid,
          from: mail.from?.value[0]?.address ?? "",
          subject: mail.subject ?? "",
          text: mail.text ?? "",
          at: new Date(item.internalDate ?? mail.date ?? Date.now()).toISOString(),
        });
      }
    }
    return mails;
  } finally {
    client.close();
  }
}
