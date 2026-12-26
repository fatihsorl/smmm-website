import type { InvoiceRow } from "@/lib/invoice-types";
import { api } from "@/lib/masraf-store";

/** Fişten okunan satırları tek masrafa indirger (her KDV oranı ayrı satır geliyor). */
function summarize(rows: InvoiceRow[]) {
  const receipts = new Set(rows.map((row) => `${row.fisNo}|${row.belgeTarihi}|${row.tcknVkn}`));
  const total = rows.reduce((sum, row) => sum + Math.round((row.kdvDahilToplam ?? 0) * 100), 0);
  const warnings = rows
    .flatMap((row) => row.notes.split(" · "))
    .filter((note) => note && !note.startsWith("Vergi dairesi"));
  if (receipts.size > 1) {
    warnings.unshift(`Dosyada ${receipts.size} ayrı fiş görünüyor, toplamları yazıldı`);
  }
  return {
    total,
    date: rows[0].belgeTarihi,
    seller: `${rows[0].soyadiUnvan} ${rows[0].adiUnvanDevami}`.trim(),
    receiptNo: receipts.size > 1 ? "" : rows[0].fisNo,
    warnings: [...new Set(warnings)],
  };
}

export async function readReceipt(file: File) {
  const body = new FormData();
  body.append("file", file);
  const { rows } = await api<{ rows: InvoiceRow[] }>("/extract", { method: "POST", body });
  if (!rows.length) {
    throw new Error("Fiş okunamadı.");
  }
  return summarize(rows);
}
