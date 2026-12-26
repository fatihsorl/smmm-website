import ExcelJS from "exceljs";
import { fail } from "@/lib/masraf/server";
import { loadOfficeData } from "@/lib/office/data";
import { addMonths, isMonth, KIND_LABELS, KINDS, monthLabel, obligationsOf } from "@/lib/office/rules";
import { withOwner } from "@/lib/office/server";

const day = (iso: string) => new Date(iso).toLocaleDateString("tr-TR", { timeZone: "Europe/Istanbul" });

/** Bir ayın listesini yedek olarak Excel dosyasına yazar. */
export async function GET(request: Request) {
  return withOwner(request, async () => {
    const month = new URL(request.url).searchParams.get("month");
    if (!isMonth(month)) {
      return fail("Ay geçersiz.", 400);
    }
    const data = await loadOfficeData();
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet(monthLabel(month), { views: [{ state: "frozen", xSplit: 1, ySplit: 2 }] });
    sheet.addRow([`${monthLabel(month)} beyannameleri (${monthLabel(addMonths(month, -1))} dönemi)`]).font = { bold: true, size: 14 };
    const head = sheet.addRow(["Mükellef", ...KINDS.map((kind) => KIND_LABELS[kind])]);
    head.eachCell((cell) => {
      cell.font = { bold: true, color: { argb: "FFFFFFFF" } };
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF0F2A4D" } };
    });
    for (const client of data.clients) {
      const items = new Map(obligationsOf(client, month, data.marks, data.official).map((item) => [item.kind, item]));
      if (items.size) {
        sheet.addRow([client.name, ...KINDS.map((kind) => {
          const item = items.get(kind);
          return !item
            ? "—"
            : item.state === "onay"
              ? `Onaylandı ${item.approvedAt ? day(item.approvedAt) : ""}`.trim()
              : item.state === "yok" ? "Verilmeyecek" : `Bekliyor, son gün ${day(item.deadline)}`;
        })]);
      }
    }
    sheet.columns.forEach((column, index) => { column.width = index ? 24 : 28; });
    return new Response(await workbook.xlsx.writeBuffer(), {
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="beyannameler-${month}.xlsx"`,
        "Cache-Control": "no-store",
      },
    });
  });
}
