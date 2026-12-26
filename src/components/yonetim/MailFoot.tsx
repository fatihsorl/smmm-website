import Image from "next/image";
import { CLOSING, signatureLines, type CariSettings } from "@/lib/office/cari";

/** Mailin metinden sonra gelen kısmı: ödeme bilgisi ve logolu imza. Gönderilen maildeki düzenin (composeMail) aynısıdır. */
export default function MailFoot({ settings, payment }: { settings: CariSettings; payment: boolean }) {
  const paymentInfo = payment ? settings.paymentInfo.trim() : "";
  const lines = signatureLines(settings.signature);
  return (
    <div className="space-y-4 text-sm leading-relaxed">
      {paymentInfo ? (
        <p className="whitespace-pre-line break-words"><strong className="font-semibold">Ödeme bilgisi</strong>{"\n"}{paymentInfo}</p>
      ) : null}
      {lines.length ? (
        <>
          <p>{CLOSING}</p>
          <div className="flex items-stretch gap-3 font-[Arial,Helvetica,sans-serif] text-[#112955] sm:gap-5">
            <Image src="/logo.png" alt="" width={80} height={80} className="h-14 w-14 shrink-0 self-center sm:h-20 sm:w-20" />
            <div className="min-w-0 break-words border-l-2 border-[#112955] pl-3 text-sm leading-[1.4] sm:pl-4">
              {lines.map((line, index) => (
                <p key={index} className={`${index ? "" : "text-[17px] font-bold"} ${line.gap ? "mt-2" : ""}`}>
                  {line.label ? <><strong>{line.label}</strong> <span className="text-[#21579f]">{line.text}</span></> : line.text}
                </p>
              ))}
            </div>
          </div>
        </>
      ) : null}
    </div>
  );
}
