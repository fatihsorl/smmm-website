/** e-Beyan listesinin okunmasını ve karşılaştırmayı uydurma kayıtlarla dener: npx jiti scripts/ebeyan-testi.ts */
import assert from "node:assert/strict";
import { compareFilings, differenceMail, mergePaste, readPaste } from "../src/lib/office/ebeyan";
import type { OfficeClient, Person } from "../src/lib/office/types";

type Row = [name: string, tckn: string, taxNo: string, branch: string, id: string, code: string, start: string, end: string, status?: string];
const cells = ([name, tckn, taxNo, branch, id, code, start, end, status = "Onaylandı"]: Row) =>
  [name, tckn, taxNo, branch, id, code, "034000 - Örnek Vergi Dairesi", "Aylık", `${start} - ${end}`, status, "10000001", "26/12/2026", "20:46:14"].filter(Boolean);
const page = (rows: Row[], glue: string, total = rows.length) =>
  ["Beyannameler", "Görüntüle", "İşlemler", ...rows.map((row) => cells(row).join(glue)), "Görüntülenen Satır Sayısı:", "100", `${total} öğe arasından 1–${rows.length}`].join("\n\n");
const NOV: [string, string] = ["01/11/2026", "30/11/2026"];
const rows: Row[] = [
  ["AYŞE ÖRNEK", "10000000001", "1000000001", "", "900000001", "0015 - KDV1", ...NOV],
  ["BETA LTD", "", "1000000002", "0 - Merkez", "900000002", "0015 - KDV1", ...NOV],
  ["BETA LTD", "", "1000000002", "", "1900000003", "4017 - KDV2", ...NOV],
  ["GAMA AŞ", "", "1000000003", "", "900000004", "0015 - KDV1", ...NOV],
  ["YABANCI LTD", "", "1000000099", "", "900000005", "0015 - KDV1", ...NOV],
  ["DELTA LTD", "", "1000000004", "", "900000006", "0015 - KDV1", ...NOV, "İptal Edildi"],
  ["GAMA AŞ", "", "1000000003", "", "900000007", "0033 - KGECICI", "01/07/2026", "30/09/2026"],
  ["GAMA AŞ", "", "1000000003", "", "900000008", "4117 - KDV4", ...NOV],
];
for (const glue of ["\n", "\t", "\r\n\r\n"]) {
  const { filings, total } = readPaste(page(rows, glue));
  assert.equal(total, 8);
  assert.deepEqual(filings.map((item) => [item.name, item.tckn, item.taxNo, item.id, item.kind, item.month, item.approved]), [
    ["AYŞE ÖRNEK", "10000000001", "1000000001", "900000001", "kdv", "2026-12", true],
    ["BETA LTD", "", "1000000002", "900000002", "kdv", "2026-12", true],
    ["BETA LTD", "", "1000000002", "1900000003", "kdv2", "2026-12", true],
    ["GAMA AŞ", "", "1000000003", "900000004", "kdv", "2026-12", true],
    ["YABANCI LTD", "", "1000000099", "900000005", "kdv", "2026-12", true],
    ["DELTA LTD", "", "1000000004", "900000006", "kdv", "2026-12", false],
    ["GAMA AŞ", "", "1000000003", "900000007", "gecici", "2026-11", true],
    ["GAMA AŞ", "", "1000000003", "900000008", null, "2026-12", true],
  ]);
}
assert.equal(readPaste("rastgele bir metin\n0015 - KDV1").filings.length, 0);
const half = readPaste(page(rows.slice(0, 5), "\n", 8));
assert.equal(mergePaste(half, readPaste(page(rows.slice(3), "\n", 8))).filings.length, 8);

const client = (id: string, name: string, taxNo: string, tckn = "", from = "2026-12") =>
  ({ id, name, taxNo, tckn, type: "LTD", endMonth: null, duties: [{ from, kdv: true, kdv2: false, muhtasar: "aylik", sgk: true, gecici: true, defter: false }] }) as unknown as OfficeClient;
const clients = [
  client("a", "Ayşe", "", "10000000001"), client("b", "Beta", "100 000 0002"), client("c", "Gama", "1000000003"),
  client("d", "Delta", "1000000004"), client("e", "Epsilon", "1000000005"), client("f", "Numarasız", ""),
  client("g", "Yeni", "1000000007", "", "2027-01"),
];
const at = "2026-12-20T10:00:00Z";
const result = compareFilings(readPaste(page(rows, "\n")).filings, clients, [], {
  "a|2026-12|kdv": { status: "onay", at }, "c|2026-12|kdv": { status: "yok", at },
  "d|2026-12|kdv": { status: "onay", at }, "f|2026-12|kdv": { status: "onay", at }, "e|2026-12|muhtasar": { status: "onay", at },
});
assert.deepEqual(result.differences.map((item) => [item.clientId, item.type, item.kind, item.month]), [
  ["b", "isaretsiz", "kdv", "2026-12"], ["b", "kapali", "kdv2", "2026-12"], ["c", "kapali", "kdv", "2026-12"], ["d", "eksik", "kdv", "2026-12"],
]);
assert.deepEqual([result.strangers, result.unnumbered, result.same, result.waiting.map((item) => item.name), result.skipped], [["YABANCI LTD"], ["Numarasız"], 1, ["Epsilon"], ["muhtasar", "sgk"]]);
const known = compareFilings(readPaste(page(rows, "\n")).filings, clients, [{ id: "p", name: "Yabancı", taxNo: "1000000099", tckn: "", note: "" } as Person], {});
assert.deepEqual([known.strangers, known.untracked], [[], ["YABANCI LTD"]]);
const mail = differenceMail(result);
assert.equal(mail.subject, "e-Beyan karşılaştırması: 5 fark");
assert.match(mail.body, /Panelde onaylı, e-Beyan’da yok \(1\)\n• Delta, KDV 1, Aralık 2026 listesi/);
console.log("e-Beyan karşılaştırma kuralları doğru.");
