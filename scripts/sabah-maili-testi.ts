/** Sabah mailinin ne zaman ve ne yazarak gittiğini uydurma mükelleflerle dener: npx jiti scripts/sabah-maili-testi.ts */
import assert from "node:assert/strict";
import type { Marks } from "../src/lib/office/rules";
import type { OfficeClient } from "../src/lib/office/types";
import { complete, isMailDay, type Deadline } from "../src/lib/office/tasks";
import { waitingMail } from "../src/lib/office/waiting-mail";

const client = (id: string, name: string, from = "2026-12") =>
  ({ id, name, type: "LTD", endMonth: null, duties: [{ from, kdv: true, kdv2: false, muhtasar: "yok", sgk: false, gecici: false, defter: false }] }) as unknown as OfficeClient;
const at = "2026-12-20T10:00:00Z";
const on = (today: string, marks: Marks = {}, clients = [client("b", "Beta"), client("a", "Ayşe <b>")], official: Record<string, string> = {}) =>
  waitingMail({ clients, marks, official, calendarOk: true, today });

// Aralık KDV'sinin son günü 28 Aralık Pazartesi.
// Aylıklar 24'ünde başlar.
assert.equal(on("2026-12-23"), null);
assert.equal(on("2026-12-24")?.subject, "Son gün 28 Aralık: 2 beyanname verilmemiş görünüyor");
assert.equal(on("2026-12-27")?.subject, "Yarın son gün: 2 beyanname verilmemiş görünüyor");
assert.equal(on("2026-12-28")?.subject, "Bugün son gün: 2 beyanname verilmemiş görünüyor");
assert.equal(on("2026-12-30")?.subject, "Süresi geçen var: 2 beyanname verilmemiş görünüyor");
const mail = on("2026-12-27")!;
assert.match(mail.text, /- Ayşe <b>, KDV 1: 28 Aralık, yarın son gün\n- Beta, KDV 1/);
assert.ok(mail.html.includes("Ayşe &lt;b&gt;") && !mail.html.includes("Ayşe <b>"));
// Onaylanan ve verilmeyecek olan yazılmaz; hepsi bitince mail gitmez.
const done: Marks = { "a|2026-12|kdv": { status: "onay", at } };
assert.match(on("2026-12-27", done)!.subject, /1 beyanname/);
assert.equal(on("2026-12-27", { ...done, "b|2026-12|kdv": { status: "yok", at } }), null);
// Süre uzarsa GİB takvimindeki gün geçerlidir.
assert.equal(on("2026-12-29", {}, undefined, { "kdv|Kasım 2026": "2027-01-04" })?.subject, "Son gün 4 Ocak: 2 beyanname verilmemiş görünüyor");
// Geçici vergi ve e-Defter 24'ünü beklemez; SGK ile yıllık vergiler yazılmaz.
const full = (month: string) => [{ ...client("a", "Ayşe", month), duties: [{ from: month, kdv: true, kdv2: true, muhtasar: "aylik", sgk: true, gecici: true, defter: true }] } as OfficeClient];
const kinds = (today: string) => on(today, {}, full(today.slice(0, 7)))?.text.match(/(?<=Ayşe, )[^:]+/g) ?? [];
assert.deepEqual(kinds("2026-11-11"), []);
assert.deepEqual(kinds("2026-11-12"), ["Geçici vergi"]);
assert.deepEqual(kinds("2026-11-24"), ["Geçici vergi", "KDV 2", "Muhtasar", "KDV 1"]);
assert.deepEqual(kinds("2026-12-09"), ["e-Defter beratı"]);
assert.deepEqual(kinds("2026-04-29"), ["KDV 2", "Muhtasar", "KDV 1"]);
// Geçen aydan kalan, sonraki ay da yazılır.
assert.match(on("2027-01-05", done)!.text, /Beta, KDV 1: 28 Aralık, 8 gün geçti/);
assert.match(waitingMail({ clients: [client("a", "Ayşe")], marks: {}, official: {}, calendarOk: false, today: "2026-12-27" })!.text, /GİB takvimine bu sabah ulaşılamadı/);
// Süreli iş: 30 ve 15 gün kala birer kez, son 5 günden sonra her sabah; aylık olanda yalnızca son 5 gün.
const task = (patch: Partial<Deadline> = {}): Deadline => ({ id: "t", clientId: "a", title: "E-imza", due: "2027-01-31", repeat: "", until: "", day: 31, note: "", done: false, ...patch });
const mailDays = (item: Deadline) => Array.from({ length: 40 }, (_, step) => 35 - step)
  .filter((left) => isMailDay(item, new Date(Date.parse(item.due) - left * 86_400_000).toISOString().slice(0, 10)));
assert.deepEqual(mailDays(task()), [30, 15, 5, 4, 3, 2, 1, 0, -1, -2, -3, -4]);
assert.deepEqual(mailDays(task({ repeat: "ay" })), [5, 4, 3, 2, 1, 0, -1, -2, -3, -4]);
assert.deepEqual(mailDays(task({ done: true })), []);
// Tekrar: ayın 31'i şubatta 28'e düşer, martta 31'e döner; son taksitten sonra biter.
const february = complete(task({ repeat: "ay" }));
assert.deepEqual([february.due, complete(february).due, complete(february).done], ["2027-02-28", "2027-03-31", false]);
assert.equal(complete(task({ repeat: "ay", due: "2026-12-15", day: 15 })).due, "2027-01-15");
assert.equal(complete(task({ repeat: "yil", due: "2028-02-29", day: 29 })).due, "2029-02-28");
assert.equal(complete(task({ repeat: "yil" })).due, "2028-01-31");
assert.deepEqual([complete(task({ repeat: "ay", until: "2027-02-28" })).done, complete(task({ repeat: "ay", until: "2027-02-27" })).done, complete(task()).done], [false, true, true]);
// Yalnızca süreli iş varsa da mail gider; ikisi varsa tek mailde iki tablo olur.
const withTask = (today: string, item: Deadline, marks: Marks = {}) => waitingMail({ clients: [client("a", "Ayşe")], marks, official: {}, calendarOk: true, today }, [item]);
assert.equal(withTask("2026-12-10", task({ due: "2026-12-12" }))?.subject, "E-imza, Ayşe: 2 gün kaldı");
assert.equal(withTask("2026-12-10", task({ due: "2026-12-11", clientId: "" }))?.subject, "E-imza, Ofis: yarın son gün");
assert.equal(withTask("2026-12-10", task()), null);
const both = withTask("2026-12-27", task({ due: "2026-12-26", title: "Vekâlet <x>" }))!;
assert.equal(both.subject, "Yarın son gün: 1 beyanname verilmemiş görünüyor, 1 süreli iş var");
assert.ok(both.text.includes("- Ayşe, Vekâlet <x>: 26 Aralık, 1 gün geçti") && both.html.split("<table").length === 3 && !both.html.includes("<x>"));
assert.equal(mail.html.split("<table").length, 2);
console.log("Sabah maili kuralları doğru.");
