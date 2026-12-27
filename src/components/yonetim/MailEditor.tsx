import PlaceEditor from "@/components/yonetim/PlaceEditor";
import { composeMail, type CariSettings, type MailText } from "@/lib/office/cari";

/** Mail, görüneceği yerin üstünde değiştirilir; ayrı bir yazma kutusu ve {…} yoktur. Yeni metin için key değiştirin. */
export default function MailEditor({ initial, values, tables, settings, payment = false, onChange }: {
  initial: MailText;
  values: Record<string, string>;
  /** Tablo olarak çizilecek yerlerin HTML'i. */
  tables?: Record<string, string>;
  settings: CariSettings;
  payment?: boolean;
  onChange: (patch: Partial<MailText>) => void;
}) {
  return (
    <div className="overflow-hidden rounded-xl border border-slate-300 bg-white focus-within:border-[#21579f]">
      <div className="flex gap-2 border-b border-slate-200 px-4 py-3 text-[15px]">
        <span className="shrink-0 text-slate-600">Konu:</span>
        <PlaceEditor label="Konu" initial={initial.subject} values={values} onChange={(subject) => onChange({ subject })} className="min-w-0 flex-1 font-semibold" />
      </div>
      <div className="p-4 font-[Arial,Helvetica,sans-serif] text-[15px] leading-[1.6] text-slate-800">
        <PlaceEditor multiline label="Mail metni" initial={initial.body} values={values} tables={tables} onChange={(body) => onChange({ body })} className="mb-5 min-h-24" />
        {/* Metin boş verilince yalnızca ödeme bilgisi, kapanış ve imza çizilir. */}
        <div className="break-words" dangerouslySetInnerHTML={{ __html: composeMail({ subject: "", body: "" }, settings, payment).html }} />
      </div>
    </div>
  );
}
