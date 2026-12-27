/** Sabah giden "beyanname verilmedi" mailinin kurallarını dener: npx jiti scripts/verilmeyen-testi.ts */
import assert from "node:assert/strict";
import { missingFilings, missingMail } from "../src/lib/office/missing";
import { markKey, type Kind, type Marks } from "../src/lib/office/rules";
import type { OfficeClient } from "../src/lib/office/types";

const client = (id: string, type: "LTD" | "ŞAHIS" = "LTD", from = "2026-01") => ({
  id, name: id, type, endMonth: null, duties: [{ from, kdv: true, kdv2: true, muhtasar: "aylik", sgk: true, gecici: true, defter: true }],
}) as unknown as OfficeClient;
const done = (id: string, month: string, ...kinds: Kind[]) =>
  Object.fromEntries(kinds.map((kind) => [markKey(id, month, kind), { status: "onay", at: "" }])) as Marks;
const list = (today: string, marks: Marks = {}, clients = [client("A", "LTD", today.slice(0, 7))]) =>
  missingFilings(clients, marks, {}, today).map((group) => `${group.kind} ${group.deadline} ${group.names.join("+")}`);

assert.deepEqual(list("2026-11-13"), [], "geçici vergi 3 günden önce yazılmaz");
assert.deepEqual(list("2026-11-14"), ["gecici 2026-11-17 A"]);
assert.deepEqual(list("2026-11-23"), ["gecici 2026-11-17 A"], "verilmeyen, son günü geçse de kalır; aylıklar 24'ünü bekler");
assert.deepEqual(list("2026-11-24"), ["gecici 2026-11-17 A", "kdv2 2026-11-25 A", "muhtasar 2026-11-26 A", "kdv 2026-11-30 A"], "24'ünde başlar, SGK yazılmaz");
assert.deepEqual(list("2026-11-24", done("A", "2026-11", "gecici", "kdv2", "muhtasar", "kdv")), [], "hepsi verilince susar");
assert.deepEqual(list("2026-11-24", { ...done("A", "2026-11", "gecici", "muhtasar", "kdv"), [markKey("A", "2026-11", "kdv2")]: { status: "yok", at: "" } }), [], "bu ay verilmeyecek denilen yazılmaz");
assert.deepEqual(list("2026-12-10"), [], "e-Defter 14'ünden 3 gün önce");
assert.deepEqual(list("2026-12-11"), ["defter 2026-12-14 A"]);
assert.deepEqual(list("2026-12-08", {}, [client("A", "LTD", "2026-12"), client("B", "ŞAHIS", "2026-12")]), ["defter 2026-12-10 B"], "şahısta son gün ayrıdır");
assert.deepEqual(list("2026-12-01", done("A", "2026-11", "kdv2", "muhtasar", "gecici"), [client("A", "LTD", "2026-11")]), ["kdv 2026-11-30 A"], "ay dönünce verilmeyen unutulmaz");
assert.deepEqual(list("2026-02-28").at(-1), "kdv 2026-03-02 A", "hafta sonuna gelen son gün ay başına kayar");

assert.equal(missingMail([], "2026-11-24"), null);
const mail = missingMail(missingFilings([client("B", "LTD", "2026-11"), client("A", "LTD", "2026-11")], {}, {}, "2026-11-24"), "2026-11-24");
assert.equal(mail?.subject, "8 beyanname verilmedi, son gün yarın");
assert.match(mail?.body ?? "", /^Geçici vergi \(2\), son günü geçti: 17 Kasım Salı\n• A\n• B\n\nKDV 2 \(2\), son gün yarın\n/);
console.log("Verilmeyen beyanname kuralları doğru.");
