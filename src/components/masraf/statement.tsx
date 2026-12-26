"use client";

import { useEffect, useState } from "react";
import {
  formatAmount,
  formatDate,
  todayIso,
  totalsOf,
  type Client,
  type Entry,
} from "@/lib/masraf-store";
import { isPdfFile } from "@/lib/upload-files";

function useObjectUrl(file: File | null) {
  const [url, setUrl] = useState("");
  useEffect(() => {
    if (!file) {
      setUrl("");
      return;
    }
    const next = URL.createObjectURL(file);
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [file]);
  return url;
}

export function ReceiptImage({ file, alt, className }: { file: File; alt: string; className: string }) {
  const url = useObjectUrl(file);
  // eslint-disable-next-line @next/next/no-img-element
  return url ? <img src={url} alt={alt} className={className} /> : null;
}

export function entryTitle(entry: Entry) {
  return entry.type === "odeme" ? "Alınan avans / ödeme" : entry.category;
}

export function entryDetail(entry: Entry) {
  return [entry.seller, entry.receiptNo && `Fiş no ${entry.receiptNo}`, entry.note]
    .filter(Boolean)
    .join(" · ");
}

export function statementText(client: Client, entries: Entry[]) {
  const { spent, paid, due } = totalsOf(entries);
  const lines = [...entries].reverse().map((entry) => {
    const sign = entry.type === "odeme" ? "-" : "";
    const detail = entry.note || entry.seller;
    return `${formatDate(entry.date)} ${entryTitle(entry)}${detail ? ` (${detail})` : ""}: ${sign}${formatAmount(entry.amount)}`;
  });
  return [
    `Sayın ${client.name},`,
    `${client.caseNo ? `${client.caseNo} numaralı dosyanız` : "Dosyanız"} için yapılan masrafların dökümü:`,
    "",
    ...lines,
    "",
    `Toplam masraf: ${formatAmount(spent)}`,
    `Alınan: ${formatAmount(paid)}`,
    due < 0 ? `Kalan avans: ${formatAmount(-due)}` : `Ödenecek: ${formatAmount(due)}`,
  ].join("\n");
}

export function whatsappUrl(client: Client, text: string) {
  const digits = client.phone.replace(/\D/g, "").replace(/^0+/, "");
  const phone = digits.length === 10 ? `90${digits}` : digits;
  return `https://wa.me/${phone}?text=${encodeURIComponent(text)}`;
}

/** Yalnızca yazdırırken / PDF alırken görünür. */
export function Statement({
  client,
  entries,
  receipts,
}: {
  client: Client;
  entries: Entry[];
  receipts: Map<string, File>;
}) {
  const { spent, paid, due } = totalsOf(entries);
  const ordered = [...entries].reverse();
  return (
    <div className="hidden text-sm text-black print:block">
      <h1 className="text-xl font-bold">Masraf dökümü</h1>
      <p className="mt-1">
        {client.name}{client.caseNo ? `, dosya no ${client.caseNo}` : ""}
      </p>
      <p>Düzenleme tarihi: {formatDate(todayIso())}</p>
      <table className="mt-4 w-full border-collapse">
        <thead>
          <tr className="border-b border-black text-left">
            <th className="py-1">Tarih</th>
            <th>İşlem</th>
            <th>Açıklama</th>
            <th className="text-right">Tutar</th>
          </tr>
        </thead>
        <tbody>
          {ordered.map((entry) => (
            <tr key={entry.id} className="border-b border-slate-300">
              <td className="py-1 pr-3">{formatDate(entry.date)}</td>
              <td className="pr-3">{entryTitle(entry)}</td>
              <td className="pr-3">{entryDetail(entry)}</td>
              <td className="whitespace-nowrap text-right tabular-nums">
                {entry.type === "odeme" ? "-" : ""}{formatAmount(entry.amount)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="mt-3 text-right tabular-nums">
        <p>Toplam masraf: {formatAmount(spent)}</p>
        <p>Alınan: {formatAmount(paid)}</p>
        <p className="font-bold">
          {due < 0 ? "Kalan avans" : "Ödenecek"}: {formatAmount(Math.abs(due))}
        </p>
      </div>
      {ordered.map((entry) => {
        const file = receipts.get(entry.id);
        if (!file) {
          return null;
        }
        const caption = `${formatDate(entry.date)}, ${entryTitle(entry)}, ${formatAmount(entry.amount)}`;
        return (
          <figure key={entry.id} className="mt-6 break-inside-avoid">
            <figcaption className="mb-2 font-semibold">
              {caption}{isPdfFile(file) ? ` (fiş ayrı PDF: ${file.name})` : ""}
            </figcaption>
            {!isPdfFile(file) && (
              <ReceiptImage file={file} alt={caption} className="max-h-[22cm] max-w-full" />
            )}
          </figure>
        );
      })}
    </div>
  );
}
