import { NextResponse } from "next/server";
import { db } from "@/lib/masraf/server";
import { markKey, officialDates, unknownKeys, type Marks } from "@/lib/office/rules";
import { withOwner } from "@/lib/office/server";
import type { OfficeClient, OfficeData } from "@/lib/office/types";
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

export async function GET(request: Request) {
  return withOwner(request, async () => {
    const sql = db();
    const today = isoDay(new Date());
    const [clients, rows, calendar] = await Promise.all([
      sql`select id, data from office_clients`,
      sql`select client_id, month, kind, status, at from office_marks`,
      readCalendar(Number(today.slice(0, 4))),
    ]);
    const marks: Marks = {};
    for (const row of rows) {
      marks[markKey(row.client_id, row.month, row.kind)] = { status: row.status, at: row.at };
    }
    const data: OfficeData = {
      clients: clients
        .map((row) => ({ ...(row.data as OfficeClient), id: row.id as string }))
        .sort((a, b) => a.name.localeCompare(b.name, "tr")),
      marks,
      ...calendar,
      unknown: unknownKeys(calendar.official, today.slice(0, 7)),
      today,
    };
    return NextResponse.json(data, { headers: { "Cache-Control": "no-store" } });
  });
}
