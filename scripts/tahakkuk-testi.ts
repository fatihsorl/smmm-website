/** Tahakkuktan mükellef bulma kuralları: npx jiti scripts/tahakkuk-testi.ts */
import assert from "node:assert/strict";
import { oldExcelText } from "../src/lib/office/excel-text";
import { composeMail } from "../src/lib/office/cari";
import { clientsInSlip, DEFAULT_SLIPS, dueInSlip, kindInSlip, periodInSlip, workplaceInSlip, SLIP_KINDS, slipDates, slipMail, slipProblem, slipValues } from "../src/lib/office/slips";
const c=(taxNo:string,tckn="")=>({taxNo,tckn}); const L=[c("1234567890"),c("","12345678901"),c("5555555555"),c("","")];
const n=(t:string)=>clientsInSlip(t,L).map(x=>L.indexOf(x));
assert.deepEqual(n("VKN: 1234567890 TL"),[0]);assert.deepEqual(n("1 2 3 4 5 6 7 8 9 0"),[0]);assert.deepEqual(n("12345678901"),[1]);
assert.deepEqual(n("91234567890"),[]);assert.deepEqual(n("1234567890 ve 5555555555"),[0,2]);assert.deepEqual(n(""),[]);assert.deepEqual(n("123456789\n0"),[]);

// Tür, tahakkuktaki vergi kodundan bulunur.
assert.equal(kindInSlip("1048 5035 1046 TDMG 0003 STPJ"), "muhtasar");
assert.equal(kindInSlip("0015 - KDV 1048 - 5035"), "kdv");
assert.equal(kindInSlip("0015 1048 KDV 5035"), "kdv", "kodlar ve adlar ayrı sütunda okunabilir");
assert.equal(kindInSlip("0033 KGV 1047 DVER 1048 5035"), "gecici");
assert.equal(kindInSlip("0032 GGV 1047 DVER 1048 5035"), "gecici");
assert.equal(kindInSlip("Ücret pusulası 1.0015,00 KDV"), "", "tutar kod sayılmaz");
assert.equal(kindInSlip("9015 KDVT"), "");
assert.equal(kindInSlip("0015 KDV 0003 STPJ"), "", "iki tür birden varsa kullanıcı seçer");

// 26.12.2026 Cumartesi, 31.01.2027 Pazar: ilk iş gününe kayar.
assert.deepEqual(slipDates("2026-11", {}), { kdv: "2026-12-28", muhtasar: "2026-12-28", sgk: "2026-12-31", gecici: "2026-11-17" });
assert.equal(slipDates("2026-12", {}).sgk, "2027-02-01");
assert.equal(slipDates("2026-10", {}).gecici, "2026-11-17");
assert.equal(slipDates("2026-12", {}).gecici, "2027-02-17");
assert.equal(slipDates("2026-11", { "muhtasar|Kasım 2026": "2026-12-30" }).muhtasar, "2026-12-30", "süre uzarsa takvimdeki gün");

const duties = [{ from: "2026-01", kdv: true, kdv2: false, muhtasar: "uc" as const, sgk: true, gecici: true, defter: true }];
const firm = { name: "A", fullName: "A Ltd", type: "LTD" as const, duties, endMonth: null };
const mail = (kind: (typeof SLIP_KINDS)[number], month: string, client: Parameters<typeof slipValues>[0] = firm) => slipMail(DEFAULT_SLIPS[kind], slipValues(client, kind, month, slipDates(month, {})));
for (const kind of SLIP_KINDS) {
  assert.equal(slipProblem(DEFAULT_SLIPS[kind]), "");
  const { subject, body } = mail(kind, "2026-11");
  assert.doesNotMatch(subject + body, /[{}]|undefined/);
}
assert.equal(mail("muhtasar", "2026-11").subject, "Kasım 2026 Dönemi SGK ve Muhtasar Ödemeleri hk.");
assert.match(mail("muhtasar", "2026-11").body, /^Sayın A Ltd merhaba,\n\n2026 yılı Kasım dönemine/);
assert.equal(mail("muhtasar", "2026-12").subject, "Ekim-Kasım-Aralık 2026 Dönemi SGK ve Muhtasar Ödemeleri hk.", "üç aylık muhtasar");
assert.equal(mail("gecici", "2026-10").subject, "2026 Yılı 3. Dönem Geçici Vergi Ödemesi hk.");
assert.equal(mail("gecici", "2027-01").subject, "2026 Yılı 4. Dönem Geçici Vergi Ödemesi hk.");
assert.match(mail("kdv", "2026-11", { ...firm, fullName: "" }).body, /^Sayın A merhaba,/);

// Dönem ve vade dosyadan okunur (gerçek düzen, uydurma numaralar).
const gib = "Kabul Tarihi 24/05/2026 04/2026-04/2026 24/05/2026\n0003 33.030,00 0,00 0,00 0,00 26/05/2026 STPJ\n1048 0,00 939,70 0,00 939,70 26/05/2026 5035";
assert.deepEqual(periodInSlip(gib), { from: "2026-04", to: "2026-04" });
assert.equal(dueInSlip(gib), "2026-05-26");
assert.equal(dueInSlip("939,70 26/05/2026 STPJ 1,00 28/05/2026"), "", "farklı vadeler tahmin edilmez");
assert.deepEqual(periodInSlip("10/2026-12/2026"), { from: "2026-10", to: "2026-12" });
const april = { from: "2026-04", to: "2026-04" };
assert.deepEqual(periodInSlip("24.05.2026 14:27\n 2026/04"), april);
assert.deepEqual(periodInSlip("Dönem : 04/2026 23/07/2025 Giriş Tarihi 2026 YILI NİSAN AYINA"), april);
assert.deepEqual(periodInSlip("NİSAN 2026 ÜCRET BORDROSU 24 Mayıs 2026"), april);
assert.equal(periodInSlip("2026/04 2026/05"), null);
assert.equal(periodInSlip("24/05/2026"), null);
const place = "123456789012345678901";
assert.equal(workplaceInSlip(`${place}-23/000`), `${place}23000`);
assert.equal(workplaceInSlip("TR12 1234567890123456789012345"), "");
const staff = [{ taxNo: "1234567890", tckn: "", workplaces: `${place}20000` }, { taxNo: "", tckn: "12345678901", workplaces: "" }];
assert.deepEqual(clientsInSlip(`${place}-23/000 çalışan 12345678901`, staff), [staff[0]], "çalışan başka mükellef olsa da işyeri seçilir");
assert.deepEqual(clientsInSlip(`${place}-23/001`, staff), [], "aracı işyeri ayrıdır");
const wide = new TextEncoder().encode("\u0001"); const utf = Buffer.from("\u0011NİSAN 2026 ÜCRET BORDROSU\u0011", "utf16le");
assert.deepEqual(periodInSlip(oldExcelText(new Uint8Array([...wide, ...utf]).buffer)), april, "eski Excel");
const dates = slipDates("2026-12", {});
assert.equal(slipValues(firm, "muhtasar", "2026-12", dates, "2026-12")["dönem"], "Aralık 2026", "tahakkuk aylıksa aylık yazar");
assert.equal(slipValues({ ...firm, duties: [] }, "muhtasar", "2026-12", dates, "2026-10")["dönem"], "Ekim-Kasım-Aralık 2026");

const settings = { auto: false, payment: false, paymentInfo: "", subject: "", body: "", signature: "", logo: false };
const html = composeMail(mail("muhtasar", "2026-11"), settings, false).html;
assert.match(html, /<strong>Ödeme Takvimi<\/strong><\/p><ul[^>]*><li[^>]*><strong>Muhtasar Beyanname Vergisi:<\/strong> Son ödeme tarihi 28\.12\.2026<\/li><li[^>]*><strong>SGK Prim Ödemesi:<\/strong> Son ödeme tarihi 31\.12\.2026<\/li><\/ul><p/);
assert.equal(html.includes("•"), false);
console.log("Tahakkuk kuralları doğru.");
