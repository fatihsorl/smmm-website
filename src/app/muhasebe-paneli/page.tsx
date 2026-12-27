import type { Metadata } from "next";
import DemoRequestForm from "@/components/tanitim/DemoRequestForm";
import MonthList from "@/components/tanitim/MonthList";

const DESCRIPTION = "Beyanname takibi, cari hesap, ücret hatırlatma ve e-SMM tek panelde. Örnek verili demoyu üye olmadan açın.";

/** Panelin satış sayfası; yonetim.soraldanismanlik.com açılınca bu gelir (src/middleware.ts). */
export const metadata: Metadata = {
  title: "Mali Müşavirler İçin Muhasebe Paneli | Soral Danışmanlık",
  description: DESCRIPTION,
  alternates: { canonical: "/" },
  openGraph: {
    title: "Mali Müşavirler İçin Muhasebe Paneli",
    description: DESCRIPTION,
    url: "/",
    siteName: "Soral Danışmanlık",
    locale: "tr_TR",
    type: "website",
    images: [{ url: "/panel/paylasim.png", width: 1200, height: 630 }],
  },
};

const LATE = ["Eylül", "Ekim", "Kasım"];
const MONTHS = ["Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran", "Temmuz", "Ağustos", ...LATE];

const MORE = [
  "Fiş fotoğrafından GİB Excel’i hazırlar.",
  "Kesilen ve eksik e-SMM’leri gösterir.",
  "İki fatura listesini karşılaştırır.",
  "GİB ve SGK şifrelerini şifreleyerek saklar.",
  "Mükelleflerinizi takip Excel’inizden alır.",
];

export default function PanelPage() {
  return (
    <main>
      <MonthList />

      <section className="bg-[#edf2f8]">
        <div className="mx-auto grid max-w-6xl gap-x-20 gap-y-12 px-5 py-20 sm:px-8 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] lg:items-center lg:py-32">
          <div>
            <h2 className="max-w-[14ch] text-[clamp(2.1rem,4.6vw,3.5rem)] font-bold leading-[1.05] tracking-[-0.03em]">
              Örnek Lojistik üç aydır ödemiyor.
            </h2>
            <p className="mt-5 max-w-md text-lg leading-relaxed text-[#46566b]">
              Kimin kaç ay geciktiğini panel sayar, hatırlatma mesajını da yazar. Siz okuyup WhatsApp’tan ya da mailden gönderirsiniz.
            </p>
            <ul className="mt-9 flex max-w-md flex-wrap gap-x-4 gap-y-2.5 text-lg">
              {MONTHS.map((month) => (
                <li key={month} className={LATE.includes(month) ? "rounded-[3px] bg-[#ffe14d] px-1.5 font-semibold" : "text-[#5c6b7e]"}>
                  {month}<span className="sr-only">{LATE.includes(month) ? " ödenmedi" : " ödendi"}</span>
                </li>
              ))}
            </ul>
          </div>
          <div className="max-w-md rounded-3xl rounded-br-md bg-[#d9f7d0] px-6 py-5 text-[1.0625rem] leading-relaxed lg:justify-self-end">
            <p>Sayın Örnek Lojistik,</p>
            <p className="mt-3">Kayıtlarımıza göre aşağıdaki muhasebe ücretleriniz henüz ödenmemiş görünüyor:</p>
            <ul className="mt-3">
              {LATE.map((month) => <li key={month}>{month}: 14.000 TL</li>)}
            </ul>
            <p className="mt-3 font-semibold">Geciken toplam tutar: 42.000 TL</p>
          </div>
        </div>
      </section>

      <section className="mx-auto grid max-w-6xl gap-x-20 gap-y-8 px-5 py-20 sm:px-8 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] lg:py-32">
        <h2 className="max-w-[12ch] text-[clamp(2.1rem,4.6vw,3.5rem)] font-bold leading-[1.05] tracking-[-0.03em]">Gerisini de panel tutar.</h2>
        <ul className="space-y-4 text-xl leading-snug">
          {MORE.map((item) => <li key={item}>{item}</li>)}
        </ul>
      </section>

      <section id="iste" className="bg-[#2058a0] text-white">
        <div className="mx-auto grid max-w-6xl gap-x-20 gap-y-10 px-5 py-20 sm:px-8 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] lg:py-28">
          <div>
            <h2 className="max-w-[12ch] text-[clamp(2.1rem,4.6vw,3.5rem)] font-bold leading-[1.05] tracking-[-0.03em]">Ofisinize kuralım.</h2>
            <p className="mt-5 max-w-sm text-lg leading-relaxed text-white/85">Numaranızı bırakın, arayıp paneli birlikte gezelim.</p>
          </div>
          <DemoRequestForm />
        </div>
      </section>
    </main>
  );
}
