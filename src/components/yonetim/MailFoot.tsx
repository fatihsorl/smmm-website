import Image from "next/image";
import type { CariSettings } from "@/lib/office/cari";

/** Mailin metinden sonra gelen kısmı: ödeme bilgisi ve logolu imza. Gönderilen mailde de aynı sırayla durur. */
export default function MailFoot({ settings, payment }: { settings: CariSettings; payment: boolean }) {
  const { paymentInfo, signature } = settings;
  return (
    <div className="space-y-4 text-sm leading-relaxed">
      {payment && paymentInfo.trim() ? (
        <p className="whitespace-pre-line break-words"><strong className="font-semibold">Ödeme bilgisi</strong>{"\n"}{paymentInfo.trim()}</p>
      ) : null}
      {signature.trim() ? (
        <div className="flex items-start gap-4 border-t border-slate-300 pt-4">
          <Image src="/favicon/yonetim-192.png" alt="" width={56} height={56} className="h-14 w-14 shrink-0" />
          <p className="min-w-0 whitespace-pre-line break-words">{signature.trim()}</p>
        </div>
      ) : null}
    </div>
  );
}
