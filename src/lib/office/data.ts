import { markKey, officialDates, unknownKeys, type Marks } from "@/lib/office/rules";
import { defaultBook, readInvoiceType, receiptKey, type OfficeClient, type OfficeData, type Person, type Receipts } from "@/lib/office/types";
import { officeDb } from "@/lib/office/server";
import { fetchTaxCalendar, isoDay } from "@/lib/tax-calendar";

async function readCalendar(year: number) {
  try {
    const parts = await Promise.all(
      [year - 1, year, year + 1].map((item) => fetchTaxCalendar(`${item}-01-01`, `${item}-12-31`, 1000)),
    );
    return { official: officialDates(parts.flat()), calendarOk: true };
  } catch (error) {
    console.error("[ofis-takvim]", error instanceof Error ? error.message : error);
    return { official: {}, calendarOk: false };
  }
}

/** Mükellefler, işaretler ve GİB tarihleri; şifreler hiç okunmaz. */
export async function loadOfficeData(officeId: string): Promise<OfficeData> {
  const sql = await officeDb();
  const clientIds = sql`select id from office_clients where office_id = ${officeId}`;
  const today = isoDay(new Date());
  const [clients, rows, people, receiptRows, calendar] = await Promise.all([
    sql`select id, data from office_clients where office_id = ${officeId}`,
    sql`select client_id, month, kind, status, at from office_marks where client_id in (${clientIds})`,
    sql`select id, data from office_people where office_id = ${officeId}`,
    sql`select owner_id, month, amount from office_receipts
      where owner_id in (${clientIds} union all select id from office_people where office_id = ${officeId})`,
    readCalendar(Number(today.slice(0, 4))),
  ]);
  const marks: Marks = {};
  for (const row of rows) {
    marks[markKey(row.client_id, row.month, row.kind)] = { status: row.status, at: row.at };
  }
  const receipts: Receipts = {};
  for (const row of receiptRows) {
    receipts[receiptKey(row.owner_id, row.month)] = Number(row.amount);
  }
  return {
    people: people.map((row) => ({ ...(row.data as Person), id: row.id as string })),
    receipts,
    clients: clients
      .map((row) => {
        const data = row.data as Omit<OfficeClient, "id">;
        // Eski kayıtlarda bu alanlar yok.
        return { ...data, ledgerFee: data.ledgerFee ?? null, bookType: data.bookType ?? defaultBook(data.type), invoiceType: readInvoiceType(data.invoiceType), id: row.id as string };
      })
      .sort((a, b) => a.name.localeCompare(b.name, "tr")),
    marks,
    ...calendar,
    unknown: unknownKeys(calendar.official, today.slice(0, 7)),
    today,
  };
}
