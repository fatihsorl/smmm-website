import Image from "next/image";
import { OFFICE_LOGO } from "@/lib/panel-icons";
import { PANEL_URL } from "@/lib/site";

const QUESTIONS = [
  ["Hangi beyanname kaldı?", "Her mükellefin o ay vereceği beyannameler listelenir."],
  ["Kim ödemedi, kaç ay gecikti?", "Geciken ayları ve tutarı panel hesaplar."],
  ["Makbuzu kestik mi?", "Kesilen ve eksik e-SMM’ler tek tabloda görünür."],
];

/** Mali müşavirlere sattığımız panelin tanıtımı; panelin kendi sitesine götürür. */
export default function PanelSection() {
  return (
    <section id="ypanel" className="bg-soft pb-10 lg:pb-14">
      <div className="home-container">
        <div className="grid gap-9 rounded-lg bg-white px-5 py-9 text-ink md:grid-cols-2 md:items-center md:gap-12 md:px-10 md:py-12 lg:px-14">
          <div>
            <Image src={OFFICE_LOGO} alt="" width={64} height={64} unoptimized className="-ml-1 h-16 w-16" />
            <h2 className="home-title mt-4">Mali müşavirler için Ypanel</h2>
            <p className="mt-3 max-w-lg leading-relaxed text-slate-700 lg:text-lg lg:leading-relaxed">
              Kendi ofisimiz için geliştirdiğimiz takip programı meslektaşlarımıza da açık. Beyannameler, mükellef
              ücretleri ve <span className="whitespace-nowrap">e-SMM’ler</span> tek yerde.
            </p>
            <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-3">
              <a href={PANEL_URL} className="rounded-md bg-deep px-5 py-3.5 font-bold text-white transition-colors hover:bg-[#173e72]">
                Ypanel’i inceleyin
              </a>
              <a href={`${PANEL_URL}/demo`} className="font-bold text-deep underline underline-offset-4">
                Demoyu deneyin
              </a>
            </div>
          </div>
          <dl className="space-y-5">
            {QUESTIONS.map(([question, answer]) => (
              <div key={question}>
                <dt className="text-lg font-bold tracking-tight lg:text-xl">
                  <span className="-ml-1.5 rounded-[3px] bg-[#ffe14d] px-1.5 py-0.5">{question}</span>
                </dt>
                <dd className="mt-1.5 leading-relaxed text-slate-700">{answer}</dd>
              </div>
            ))}
          </dl>
        </div>
      </div>
    </section>
  );
}
