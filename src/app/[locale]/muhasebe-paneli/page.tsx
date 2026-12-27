import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import DemoRequestForm from "@/components/tanitim/DemoRequestForm";
import { absoluteUrl, buildPageMetadata } from "@/lib/seo";

const PATH = "/muhasebe-paneli";

export function generateMetadata(): Metadata {
  return buildPageMetadata({
    locale: "tr",
    path: PATH,
    title: "Mali Müşavirler İçin Muhasebe Paneli | Soral Danışmanlık",
    description:
      "Beyanname takibi, cari hesap, ücret hatırlatma ve e-SMM tek panelde. Örnek verili demoyu üye olmadan açın.",
    availableLocales: ["tr"],
    image: { url: absoluteUrl("/panel/beyannameler.webp"), width: 2880, height: 1800 },
  });
}

const SCREENS = [
  {
    name: "cari",
    alt: "Cari hesap tablosu: mükellefler ve aylık ücretler",
    title: "Kim ödedi, kim gecikti",
    text: "Aylık ücretler tabloya kendiliğinden yazılır. Ödemeyi girersiniz, kalan borcu mükellef mükellef görürsünüz.",
  },
  {
    name: "hatirlatma",
    alt: "Geciken ayları ve tutarı içeren hazır hatırlatma metni",
    title: "Hatırlatmayı panel yazar",
    text: "Geciken ayları ve tutarı içeren metin hazır gelir. İster mail olarak gönderin, ister WhatsApp’tan yazın.",
  },
];

const MORE = [
  ["E-SMM takibi", "Hangi aya makbuz kestiniz, hangisi eksik, yıl tablosunda durur."],
  ["Fişten Excel’e", "Fiş ve fatura fotoğraflarını yükleyin, GİB Excel’ini indirin."],
  ["Excel karşılaştırma", "İki fatura listesini yükleyin, aradaki farklar bulunsun."],
  ["Giriş bilgileri", "GİB ve SGK bilgileri şifrelenmiş olarak mükellef kartında."],
  ["Geçmiş aylar", "Ay bitince listesi silinmez, istediğiniz aya dönüp bakarsınız."],
  ["Excel’den aktarma", "Takip Excel’inizi yükleyin, mükellefler birlikte gelsin."],
];

/** Demodan alınan ekran görüntüsü; telefonda okunabilsin diye telefondaki hali gösterilir. Görünmeyen indirilmez. */
function Screen({ name, alt, sizes, className }: { name: string; alt: string; sizes: string; className: string }) {
  return (
    <>
      <Image src={`/panel/${name}.webp`} alt={alt} width={2880} height={1800} sizes={sizes} className={`hidden h-auto w-full sm:block ${className}`} />
      <Image src={`/panel/${name}-telefon.webp`} alt={alt} width={780} height={1240} sizes="100vw" className={`mx-auto h-auto w-full max-w-sm sm:hidden ${className}`} />
    </>
  );
}

export default async function PanelPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (locale !== "tr") {
    redirect(`/tr${PATH}`);
  }

  return (
    <div className="bg-white text-ink">
      <section className="bg-[#0f2a4d] pt-28 text-white md:pt-36">
        <div className="home-container">
          <div className="max-w-3xl">
            <h1 className="text-[2rem] font-bold leading-[1.1] tracking-tight sm:text-5xl">
              Hangi beyanname kaldı, kimin ücreti gecikti?
            </h1>
            <p className="mt-5 max-w-2xl text-lg leading-relaxed text-white/80">
              Mali müşavirler için muhasebe paneli. Kendi ofisimiz için geliştirdik: beyanname takibi, cari hesap ve
              hatırlatmalar tek yerde.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="/demo" prefetch={false} className="rounded-md bg-white px-6 py-3.5 font-bold text-[#0f2a4d] transition-colors hover:bg-sky-100">
                Demoyu açın
              </Link>
              <a href="#demo-iste" className="rounded-md border border-white/40 px-6 py-3.5 font-bold transition-colors hover:bg-white/10">
                Ofisim için isteyin
              </a>
            </div>
            <p className="mt-4 text-sm text-white/70">Üyelik gerekmez. Demodaki mükellefler ve tutarlar örnektir.</p>
          </div>
          <Screen
            name="beyannameler"
            alt="Aylık beyanname listesi: mükellefler ve onaylanan beyannameler"
            sizes="(min-width: 1560px) 1560px, 100vw"
            className="mt-12 rounded-t-lg"
          />
        </div>
      </section>

      <section className="home-section">
        <div className="home-container space-y-16 lg:space-y-24">
          {SCREENS.map((screen) => (
            <div key={screen.name} className="grid items-center gap-8 lg:grid-cols-[minmax(0,4fr)_minmax(0,8fr)] lg:gap-14">
              <div>
                <h2 className="home-title">{screen.title}</h2>
                <p className="mt-4 text-lg leading-relaxed text-slate-700">{screen.text}</p>
              </div>
              <Screen name={screen.name} alt={screen.alt} sizes="(min-width: 1024px) 960px, 100vw" className="rounded-lg border border-slate-200" />
            </div>
          ))}
        </div>
      </section>

      <section className="home-section bg-soft">
        <div className="home-container">
          <h2 className="home-title">Panelde başka neler var</h2>
          <dl className="mt-9 grid gap-x-12 sm:grid-cols-2 lg:grid-cols-3">
            {MORE.map(([title, text]) => (
              <div key={title} className="border-t border-slate-300 py-6">
                <dt className="text-lg font-bold">{title}</dt>
                <dd className="mt-2 leading-relaxed text-slate-700">{text}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      <section id="demo-iste" className="home-section">
        <div className="home-container grid gap-10 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-14">
          <div>
            <h2 className="home-title">Ofisiniz için konuşalım</h2>
            <p className="mt-4 max-w-md text-lg leading-relaxed text-slate-700">
              Bilgilerinizi bırakın, paneli birlikte gezelim ve ofisinizin ihtiyacını dinleyelim.
            </p>
          </div>
          <DemoRequestForm />
        </div>
      </section>
    </div>
  );
}
