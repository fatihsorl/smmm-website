/** Beyanname kurallarını elle yazılmış listeyle ve GİB takvimiyle karşılaştırır: npx jiti scripts/ofis-kural-testi.ts */
import assert from "node:assert/strict";
import {
  addMonths, expectedKeys, isOpen, KINDS, legalDeadline, obligationsOf, officialDates, officialKey,
  unknownKeys, type CalendarItem, type Duties, type Taxpayer,
} from "../src/lib/office/rules";

const base: Duties = { from: "2025-01", kdv: true, kdv2: false, muhtasar: "aylik", sgk: true, gecici: true, defter: true };
const client = (type: Taxpayer["type"], duties: Partial<Duties> = {}): Taxpayer & { id: string } =>
  ({ id: "x", type, duties: [{ ...base, ...duties }], endMonth: null });

// Koddan bağımsız, elle yazılmış beklenen aylar. Sıra: Ocak … Aralık.
const EXPECTED: Array<[string, Taxpayer, Record<string, string>]> = [
  ["Şirket, aylık", client("LTD"), {
    kdv: "111111111111", kdv2: "000000000000", muhtasar: "111111111111", sgk: "111111111111",
    gecici: "010010010010", gelir: "000000000000", kurumlar: "000100000000", defter: "000011001001" }],
  ["Şirket, 3 aylık muhtasar", client("AŞ", { muhtasar: "uc", sgk: false, kdv2: true }), {
    kdv: "111111111111", kdv2: "111111111111", muhtasar: "100100100100", sgk: "000000000000",
    gecici: "010010010010", gelir: "000000000000", kurumlar: "000100000000", defter: "000011001001" }],
  ["Şahıs, e-defter", client("ŞAHIS"), {
    kdv: "111111111111", kdv2: "000000000000", muhtasar: "111111111111", sgk: "111111111111",
    gecici: "010010010010", gelir: "001000000000", kurumlar: "000000000000", defter: "000101001001" }],
  ["Şahıs, işletme defteri", client("ŞAHIS", { muhtasar: "uc", sgk: false, defter: false }), {
    kdv: "111111111111", kdv2: "000000000000", muhtasar: "100100100100", sgk: "000000000000",
    gecici: "010010010010", gelir: "001000000000", kurumlar: "000000000000", defter: "000000000000" }],
  ["Şirket, aylık e-Defter", client("LTD", { defterAylik: true }), {
    kdv: "111111111111", kdv2: "000000000000", muhtasar: "111111111111", sgk: "111111111111",
    gecici: "010010010010", gelir: "000000000000", kurumlar: "000100000000", defter: "111111111111" }],
  ["KDV'den muaf şirket", client("LTD", { kdv: false }), {
    kdv: "000000000000", kdv2: "000000000000", muhtasar: "111111111111", sgk: "111111111111",
    gecici: "010010010010", gelir: "000000000000", kurumlar: "000100000000", defter: "000011001001" }],
];
let checks = 0;
for (const [name, taxpayer, rows] of EXPECTED) {
  for (const year of [2026, 2027, 2028]) {
    for (const kind of KINDS) {
      const actual = Array.from({ length: 12 }, (_, i) =>
        isOpen(taxpayer, kind, `${year}-${String(i + 1).padStart(2, "0")}`) ? "1" : "0").join("");
      assert.equal(actual, rows[kind], `${name} ${year} ${kind}`);
      checks += 12;
    }
  }
}

// Aylık e-Defter: dört ay öncesi; şirkette Aralık dönemi Mayıs'a kalır.
const ledgerDay = (type: Taxpayer["type"], month: string) =>
  obligationsOf(client(type, { defterAylik: true }), month, {}, {}).find((item) => item.kind === "defter")?.deadline;
assert.deepEqual(["2026-12", "2027-01", "2027-04", "2027-05"].map((month) => ledgerDay("LTD", month)), ["2026-12-14", "2027-01-14", "2027-05-14", "2027-05-14"]);
assert.deepEqual(["2026-12", "2027-01", "2027-04", "2027-05"].map((month) => ledgerDay("ŞAHIS", month)), ["2026-12-10", "2027-01-11", "2027-04-12", "2027-05-10"]);
assert.equal(officialKey("defter", "LTD", false, "2026-12", true), "berat|Ağustos 2026|kurum");
assert.equal(legalDeadline("kdv", "LTD", "2026-02"), "2026-03-02");
assert.equal(legalDeadline("kurumlar", "LTD", "2027-04"), "2027-04-30");

// Bilgi değişince eski aylar aynı kalır, kapanan mükellef listeden düşer.
const changed: Taxpayer = { type: "LTD", endMonth: "2027-06", duties: [{ ...base, muhtasar: "uc" }, { ...base, from: "2027-02", muhtasar: "aylik" }] };
assert.equal(isOpen(changed, "muhtasar", "2026-12"), false);
assert.equal(isOpen(changed, "muhtasar", "2027-02"), true);
assert.equal(isOpen(changed, "muhtasar", "2027-07"), false);
// Elle açılan beyanname listede görünür, onaylanınca da kalır.
const extra = obligationsOf(client("LTD"), "2026-12", { "x|2026-12|kdv2": { status: "acik", at: "" } }, {});
assert.deepEqual(extra.filter((o) => o.kind === "kdv2").map((o) => [o.state, o.extra]), [["bekliyor", true]]);
console.log(`Kurallar: ${checks} ay kontrolü tamam`);

async function compareWithCalendar() {
const filter = (value: string, operation: string) => ({
  column: "stopdate", value, joinTable: "subject", operation, formatDate: true, formatBoolean: false });
const response = await fetch("https://gib.gov.tr/api/gibportal/vergiTakvimi/specification/listAll?page=0&size=2000&sortFieldName=stopdate&sortType=ASC", {
  method: "POST", headers: { "content-type": "application/json" }, signal: AbortSignal.timeout(20_000),
  body: JSON.stringify({ globalOperator: "AND", searchRequestListDTOS: [
    filter("2025-12-31T00:00:00", "GREATER_THAN"), filter("2027-12-31T23:59:59", "LESS_THAN")] }),
});
const items = ((await response.json()) as { resultContainer: CalendarItem[] }).resultContainer;
const official = officialDates(items);
assert.deepEqual(unknownKeys(official, "2026-12"), [], "GİB'de olup bizde olmayan beyanname");
const missing: string[] = [];
let matched = 0;
for (let month = "2026-01"; month <= "2026-12"; month = addMonths(month, 1)) {
  for (const key of expectedKeys(month).keys()) {
    if (official[key]) matched += 1;
    else missing.push(`${month} ${key}`);
  }
}
assert.deepEqual(missing, [], "Bizde olup GİB'de olmayan beyanname");
assert.equal(official[officialKey("gecici", "LTD", false, "2026-02")], "2026-02-17");
assert.equal(official[officialKey("defter", "ŞAHIS", false, "2027-04")], "2027-04-12");
assert.equal(official[officialKey("defter", "LTD", false, "2027-05")], "2027-05-14");
assert.equal(official[officialKey("defter", "LTD", false, "2027-01", true)], "2027-01-14");
assert.equal(official[officialKey("defter", "ŞAHIS", false, "2027-03", true)], "2027-03-12");
console.log(`GİB takvimi: 2026'daki ${matched} beyanname tarihinin hepsi eşleşti, fazla ya da eksik yok`);
}

void compareWithCalendar();
