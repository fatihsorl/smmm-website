import { composeMail, type CariSettings, type MailText } from "@/lib/office/cari";

/** Mailin gideceği hali. Gönderilen HTML'in kendisi çizilir; yazılan metni composeMail zararsız hale getirir. */
export default function MailPreview({ mail, settings, payment }: { mail: MailText; settings: CariSettings; payment: boolean }) {
  return (
    <section>
      <h3 className="mb-2 text-sm font-medium text-slate-700">Mail böyle görünecek</h3>
      <div className="overflow-hidden break-words rounded-xl border border-slate-200 bg-white p-4" dangerouslySetInnerHTML={{ __html: composeMail(mail, settings, payment).html }} />
    </section>
  );
}
