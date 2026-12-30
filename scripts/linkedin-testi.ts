/** LinkedIn paylaşım kurallarını dener, hiçbir yere bağlanmaz: npx jiti scripts/linkedin-testi.ts */
import assert from "node:assert/strict";
import { getCarousels, type Carousel } from "../src/lib/instagram/carousel";
import { linkedinDue, linkedinText, pickForLinkedin } from "../src/lib/instagram/linkedin";

const make = (slug: string, extra: Partial<Carousel> = {}): Carousel => ({
  slug, date: "2027-01-01", approved: true, caption: `${slug} başlığı\n\nMetin`, slides: [{ title: "A" }, { title: "B" }], ...extra,
});
const a = make("a");
const b = make("b");
const on = (item: Carousel, day: string, status = "sent") => ({ text: item.caption, status, dueAt: `${day}T07:00:00.000Z` });
const pick = (instagram: ReturnType<typeof on>[], linkedin: ReturnType<typeof on>[] = [], list = [a, b]) =>
  pickForLinkedin(list, instagram, linkedin, "2027-01-03")?.slug;

// Yalnızca Instagram'da gerçekten çıkanlar, en yenisi önce.
assert.equal(pick([]), undefined);
assert.equal(pick([on(a, "2027-01-01", "scheduled")]), undefined);
assert.equal(pick([on(a, "2027-01-01"), on(b, "2027-01-02")]), "b");
// LinkedIn'de çıkan yinelenmez; iletilemeyen en fazla üç kez denenir; taslak sayılmaz.
assert.equal(pick([on(a, "2027-01-01"), on(b, "2027-01-02")], [on(b, "2027-01-02")]), "a");
const error = on(b, "2027-01-02", "error");
assert.equal(pick([on(b, "2027-01-02")], [error, error]), "b");
assert.equal(pick([on(b, "2027-01-02")], [error, error, error]), undefined);
assert.equal(pick([on(b, "2027-01-02")], [on(b, "2027-01-02", "draft")]), "b");
// Süresi geçen ve onaysız olan alınmaz.
assert.equal(pick([on(b, "2027-01-02")], [], [{ ...b, until: "2027-01-02" }]), undefined);
assert.equal(pick([on(b, "2027-01-02")], [], [{ ...b, approved: false }]), undefined);
// İki takvim günü dolmadan paylaşılmaz; hata ve taslak arayı başlatmaz.
assert.equal(linkedinDue([], "2027-01-01"), true);
assert.equal(linkedinDue([on(a, "2026-12-30")], "2026-12-31"), false);
assert.equal(linkedinDue([on(a, "2026-12-30")], "2027-01-01"), true);
assert.equal(linkedinDue([on(a, "2026-12-30"), on(b, "2027-01-01", "error")], "2027-01-01"), true);
// Depodaki metinler: Instagram satırı ve bağlantıya dönen "No.lu" kalmaz, sınır aşılmaz.
const texts = getCarousels().map(({ caption }) => linkedinText(caption));
for (const text of texts) {
  assert.doesNotMatch(text, /kaydedin\.|No\.lu/);
  assert.ok(text.length < 3000);
}
assert.equal(new Set(texts.map((text) => text.split("\n")[0])).size, texts.length);
console.log("LinkedIn kuralları tamam:", texts.length, "gönderi");
