import { PiCalendarPlus } from "react-icons/pi";
import Link from "next/link";
import { formatPostDate, getAllPosts } from "@/lib/blog";
import {
  TAX_CALENDAR_URL,
  getUpcomingDeadlines,
  isoDay,
  type Deadline,
} from "@/lib/tax-calendar";

const DAY_MS = 86_400_000;

const dayPart = (date: string, options: Intl.DateTimeFormatOptions) =>
  new Date(`${date}T12:00:00Z`).toLocaleDateString("tr-TR", {
    ...options,
    timeZone: "UTC",
  });

function remaining(date: string) {
  const days = Math.round(
    (Date.parse(date) - Date.parse(isoDay(new Date()))) / DAY_MS,
  );
  if (days <= 0) return "Bugün son gün";
  return days === 1 ? "Yarın son gün" : `${days} gün kaldı`;
}

/** Ziyaretçinin kendi Google Takvim'ine tüm gün etkinliği ekleyen adres. */
function calendarLink(date: string, items: Deadline[]) {
  const compact = (value: string) => value.replaceAll("-", "");
  const nextDay = new Date(Date.parse(date) + DAY_MS)
    .toISOString()
    .slice(0, 10);
  const params = new URLSearchParams({
    action: "TEMPLATE",
    text: `Son gün: ${items.map((item) => item.title).join(", ")}`,
    dates: `${compact(date)}/${compact(nextDay)}`,
    details: items.map((item) => `${item.title}: ${item.detail}`).join("\n"),
  });
  return `https://calendar.google.com/calendar/render?${params}`;
}

/** Beyanname ve ödeme son günleri. Takvim alınamazsa bölüm hiç görünmez. */
export async function TaxDates() {
  const deadlines = await getUpcomingDeadlines(8);
  const byDate = new Map<string, Deadline[]>();
  for (const item of deadlines) {
    byDate.set(item.date, [...(byDate.get(item.date) ?? []), item]);
  }
  const days = [...byDate].slice(0, 3);
  if (!days.length) return null;

  return (
    <section id="vergi-tarihleri" className="bg-soft py-10 lg:py-14">
      <div className="home-container">
        <h2 className="home-title">Beyanname ve ödemelerde son günler</h2>
        <p className="mt-2 text-slate-700">
          İşletmenizin kaçırmaması gereken en yakın tarihler.
        </p>
        <ul className="mt-6 grid gap-3 lg:grid-cols-3 lg:gap-4">
          {days.map(([date, items]) => (
            <li key={date} className="flex gap-4 rounded-lg bg-white p-4">
              <time
                dateTime={date}
                className="w-14 shrink-0 self-start overflow-hidden rounded-md border border-slate-300 text-center"
              >
                <span className="block bg-[#c8321f] py-0.5 text-xs font-bold text-white">
                  {dayPart(date, { month: "long" })}
                </span>
                <span className="block py-1 text-2xl font-bold leading-none text-ink">
                  {dayPart(date, { day: "numeric" })}
                </span>
              </time>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-3 text-sm">
                  <p className="font-bold text-[#b02a19]">{remaining(date)}</p>
                  <a
                    href={calendarLink(date, items)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="-my-2 flex items-center gap-1 py-2 font-semibold text-deep underline-offset-4 hover:underline"
                  >
                    <PiCalendarPlus
                      aria-hidden
                      className="h-[1.1rem] w-[1.1rem]"
                    />
                    Takvime ekle
                  </a>
                </div>
                <ul className="mt-1 space-y-1.5">
                  {items.map((item) => (
                    <li key={`${item.title}-${item.detail}`}>
                      <h3 className="font-bold leading-snug text-ink">
                        {item.title}
                      </h3>
                      <p className="text-sm leading-snug text-slate-600">
                        {item.detail}
                      </p>
                    </li>
                  ))}
                </ul>
              </div>
            </li>
          ))}
        </ul>
        <a
          href={TAX_CALENDAR_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-3 inline-block text-sm text-slate-600 underline underline-offset-4 hover:text-slate-950"
        >
          Kaynak: Gelir İdaresi Başkanlığı vergi takvimi
        </a>
      </div>
    </section>
  );
}

/** Blogdan son üç yazı. Blog gibi yalnızca Türkçe. */
export function LatestPosts() {
  const posts = getAllPosts().slice(0, 3);
  if (!posts.length) return null;

  return (
    <section id="son-yazilar" className="home-section home-fade-through">
      <div className="home-container">
        <div className="flex items-baseline justify-between gap-6">
          <h2 className="home-title">Son yazılar</h2>
          <Link
            href="/tr/blog"
            className="shrink-0 font-bold text-primary underline underline-offset-4"
          >
            Tüm yazılar
          </Link>
        </div>
        <ul className="mt-10 grid gap-10 md:grid-cols-3">
          {posts.map((post) => (
            <li key={post.slug}>
              <Link href={`/tr/blog/${post.slug}`} className="group block">
                <time
                  dateTime={post.date}
                  className="text-[0.95rem] text-slate-600"
                >
                  {formatPostDate(post.date)}
                </time>
                <h3 className="mt-2 text-xl font-bold leading-snug text-ink underline-offset-4 group-hover:underline">
                  {post.title}
                </h3>
                <p className="mt-2 line-clamp-2 leading-relaxed text-slate-600">
                  {post.description}
                </p>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
