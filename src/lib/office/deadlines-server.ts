import { query } from "@/lib/office/server";
import type { Deadline } from "@/lib/office/tasks";

export async function loadDeadlines(officeId: string): Promise<Deadline[]> {
  const rows = await query`select id, client_id, data from office_deadlines where office_id = ${officeId}`;
  return rows.map((row) => ({ ...(row.data as Omit<Deadline, "id" | "clientId">), id: row.id, clientId: row.client_id ?? "" }));
}
