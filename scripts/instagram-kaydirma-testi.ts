/** Kaydırmalı gönderinin ne zaman paylaşılacağını dener, hiçbir yere bağlanmaz: npx jiti scripts/instagram-kaydirma-testi.ts */
import assert from "node:assert/strict";
import { getCarousels, parseCarousel, pickCarousel, shareSlot, slotTaken, type Carousel } from "../src/lib/instagram/carousel";

const make = (slug: string, date: string, extra: Partial<Carousel> = {}): Carousel => ({
  slug, date, approved: true, caption: `${slug} başlığı\n\nMetin`, slides: [{ title: "A" }, { title: "B" }], ...extra,
});
const a = make("a", "2026-12-30");
const b = make("b", "2027-01-04");
const pick = (today: string, sent: { text: string; status: string }[] = [], list = [a, b]) => pickCarousel(list, sent, today)?.slug;

// Günü gelmeden, onaysız ya da süresi geçince paylaşılmaz.
assert.equal(pick("2026-12-29"), undefined);
assert.equal(pick("2026-12-30"), "a");
assert.equal(pick("2026-12-30", [], [{ ...a, approved: false }]), undefined);
assert.equal(pick("2027-01-01", [], [{ ...a, until: "2026-12-31" }]), undefined);
assert.equal(pick("2026-12-31", [], [{ ...a, until: "2026-12-31" }]), "a");
assert.equal(pick("2027-01-13", [], [a]), "a");
assert.equal(pick("2027-01-14", [], [a]), undefined);
// Paylaşılan ya da yolda olan yinelenmez; iletilemeyen en fazla üç kez denenir.
for (const status of ["sent", "sending", "scheduled"]) assert.equal(pick("2027-01-04", [{ text: a.caption, status }]), "b");
const error = { text: a.caption, status: "error" };
assert.equal(pick("2026-12-31", [error, error]), "a");
assert.equal(pick("2026-12-31", [error, error, error]), undefined);
assert.equal(pick("2026-12-31", [error, { ...error, status: "sent" }]), undefined);
// Sabahki çalışma 10.00'a, öğleden sonraki 16.00'ya kurar; aynı saate ikinci gönderi konmaz.
const slot = (time: string) => shareSlot(new Date(`2026-12-30T${time}+03:00`)).toISOString();
assert.equal(slot("00:10:00"), "2026-12-30T07:00:00.000Z");
assert.equal(slot("09:45:00"), "2026-12-30T07:00:00.000Z");
assert.equal(slot("15:59:00"), "2026-12-30T13:00:00.000Z");
const morning = new Date("2026-12-30T07:00:00Z");
const taken = (text: string, status: string, dueAt: string | null, at = morning) => slotTaken([a, b], [{ text, status, dueAt }], at);
assert.equal(taken(a.caption, "scheduled", "2026-12-30T07:00:00.000Z"), true);
assert.equal(taken(a.caption, "sent", "2026-12-30T07:00:03.000Z"), true);
assert.equal(taken(a.caption, "sent", "2026-12-30T07:00:03.000Z", new Date("2026-12-30T13:00:00Z")), false);
assert.equal(taken(a.caption, "sent", "2026-12-29T07:00:03.000Z"), false);
assert.equal(taken(a.caption, "error", "2026-12-30T07:00:00.000Z"), false);
assert.equal(taken("elle paylaşılan", "sent", "2026-12-30T07:00:00.000Z"), false);
// Yalnızca açıkça true yazılan onaylı sayılır.
const json = (extra: object) => JSON.stringify({ date: "2027-01-01", caption: "x", slides: a.slides, ...extra });
assert.equal(parseCarousel("x", json({})).approved, false);
assert.equal(parseCarousel("x", json({ approved: "true" })).approved, false);
assert.throws(() => parseCarousel("x", json({ slides: [{ title: "tek" }] })));
assert.throws(() => parseCarousel("x", json({ date: "1 Ocak" })));
// Depodaki gönderiler okunuyor ve ilk satırları farklı.
const all = getCarousels();
assert.ok(all.length > 0);
assert.equal(new Set(all.map(({ caption }) => caption.split("\n")[0])).size, all.length);
console.log("Kaydırmalı gönderi kuralları tamam:", all.map(({ slug, date, approved }) => `${date} ${slug}${approved ? "" : " (onay bekliyor)"}`).join(", "));
