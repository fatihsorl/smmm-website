import type { Metadata } from "next";
import Link from "next/link";
import DemoRequestForm from "@/components/tanitim/DemoRequestForm";
import Marker from "@/components/tanitim/Marker";
import MonthList from "@/components/tanitim/MonthList";

const DESCRIPTION = "Beyanname takibi, cari hesap, ücret hatırlatma ve e-SMM tek panelde. Örnek verili demoyu üye olmadan açın.";

/** Panelin satış sayfası; yonetim.soraldanismanlik.com açılınca bu gelir (src/middleware.ts). */
export const metadata: Metadata = {
  title: "Mali Müşavirler İçin Ofis Takip Programı | Soral Danışmanlık",
  description: DESCRIPTION,
  alternates: { canonical: "/" },
  openGraph: {
    title: "Mali Müşavirler İçin Ofis Takip Programı",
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

/** Ofiste sorulan soru ve panelin cevabı. */
const PROBLEMS = [
  ["Hangi beyanname kaldı?", "Her mükellefin o ay vereceği beyannameler son günüyle listelenir."],
  ["Kim ödemedi, kaç ay gecikti?", "Geciken ayları ve tutarı panel hesaplar, hatırlatma mesajını yazar."],
  ["Makbuzu kestik mi?", "Kesilen ve eksik e-SMM’ler yıl tablosunda görünür."],
  ["Bu fişleri kim girecek?", "Fotoğrafını yüklersiniz, GİB Excel’i hazırlanır."],
  ["GİB şifresi neredeydi?", "Mükellefin kartında, şifrelenmiş olarak durur."],
];

export default function PanelPage() {
  return (
    <main>
      <section className="mx-auto grid max-w-6xl gap-x-20 gap-y-10 px-5 pb-20 pt-6 sm:px-8 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] lg:items-center lg:pb-28 lg:pt-14">
        <div>
          <h1 className="max-w-[13ch] text-[clamp(2.35rem,5.6vw,4.4rem)] font-bold leading-[1.02] tracking-[-0.035em]">
            Mali müşavirler için ofis takip programı
          </h1>
          <p className="mt-5 max-w-md text-lg leading-relaxed text-[#46566b]">
            Beyannameleri, mükellef ücretlerini ve <span className="whitespace-nowrap">e-SMM’leri</span> tek yerden takip edersiniz.
          </p>
          <div className="mt-7 flex flex-wrap items-center gap-x-7 gap-y-4">
            <Link href="/demo" prefetch={false} className="rounded-full bg-[#2058a0] px-7 py-4 font-semibold text-white transition-colors hover:bg-[#17427a]">
              Demoyu açın
            </Link>
            <a href="#iste" className="font-semibold text-[#2058a0] underline underline-offset-[6px]">Ofisim için isteyin</a>
          </div>
        </div>
        <div>
          <h2 className="font-semibold text-[#46566b]">Ofiste her gün sorulanları panel cevaplar</h2>
          <dl className="mt-5 space-y-5">
            {PROBLEMS.map(([question, answer], index) => (
              <div key={question}>
                <dt className="-ml-1.5 text-xl font-bold tracking-tight sm:text-2xl"><Marker delay={0.2 + index * 0.12}>{question}</Marker></dt>
                <dd className="mt-1 leading-relaxed text-[#46566b]">{answer}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      <MonthList />

      <section>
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

      <section id="iste" className="bg-[#2058a0] text-white">
        <div className="mx-auto grid max-w-6xl gap-x-20 gap-y-10 px-5 py-20 sm:px-8 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] lg:py-28">
          <div>
            <h2 className="max-w-[12ch] text-[clamp(2.1rem,4.6vw,3.5rem)] font-bold leading-[1.05] tracking-[-0.03em]">Ofisinize kuralım.</h2>
            <p className="mt-5 max-w-sm text-lg leading-relaxed text-white/85">Numaranızı bırakın, sizi arayalım. Takip Excel’inizi yükleyince mükellefleriniz panele gelir.</p>
          </div>
          <DemoRequestForm />
        </div>
      </section>
    </main>
  );
}
