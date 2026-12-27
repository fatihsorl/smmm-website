/**
 * Verilmemiş beyannameleri ve günü yaklaşan süreli işleri müşavire hatırlatan sabah maili.
 * Değişiklikten sonra çalıştırın: npx jiti scripts/sabah-maili-testi.ts
 */
import { KIND_LABELS, waitingOf, type Kind } from "@/lib/office/rules";
import { byDeadline, daysUntil, isMailDay, type Deadline } from "@/lib/office/tasks";
import type { OfficeData } from "@/lib/office/types";
import { PANEL_URL } from "@/lib/site";

/** Hatırlatılacak beyannameler. SGK muhtasarla birlikte verilir, yıllık vergiler istenmedi. */
const REMINDED: Kind[] = ["kdv", "kdv2", "muhtasar", "gecici", "defter"];
/** Aylık beyannameler ayın 24'ünde başlar. */
const START_DAY = 24;
/** Geçici vergi ve e-Defter'in son günü 24'ünden önce gelir; onlar son güne bu kadar gün kala başlar. */
const DAYS_BEFORE = 5;
const DAY = 86_400_000;

const dateLabel = (iso: string) => new Date(iso).toLocaleDateString("tr-TR", { day: "numeric", month: "long", timeZone: "UTC" });
const leftLabel = (days: number) =>
  days < 0 ? `${-days} gün geçti` : days === 0 ? "bugün son gün" : days === 1 ? "yarın son gün" : `${days} gün kaldı`;
const escape = (text: string) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

type Row = { name: string; kind: string; date: string; days: number };

/** Bugün gönderilecek mail; hatırlatılacak bir şey yoksa null. Süresi geçip hâlâ verilmemiş olanlar da yazılır. */
export function waitingMail({ clients, marks, official, calendarOk, today }: Pick<OfficeData, "clients" | "marks" | "official" | "calendarOk" | "today">, deadlines: Deadline[] = []) {
  const until = new Date(Date.parse(today) + DAYS_BEFORE * DAY).toISOString().slice(0, 10);
  const rows = waitingOf(clients, until.slice(0, 7), marks, official)
    .filter(({ month, item: { kind, deadline } }) =>
      REMINDED.includes(kind) && (kind === "gecici" || kind === "defter" ? deadline <= until : `${month}-${START_DAY}` <= today))
    .sort((a, b) => a.item.deadline.localeCompare(b.item.deadline) || a.client.name.localeCompare(b.client.name, "tr"))
    .map(({ client, item }) => ({
      name: client.name, kind: KIND_LABELS[item.kind], date: dateLabel(item.deadline),
      days: Math.round((Date.parse(item.deadline) - Date.parse(today)) / DAY),
    }));
  const tasks = deadlines.filter((item) => isMailDay(item, today)).sort(byDeadline).map((item): Row => ({
    name: clients.find((client) => client.id === item.clientId)?.name ?? "Ofis", kind: item.title, date: dateLabel(item.due), days: daysUntil(today, item.due),
  }));
  if (!rows.length && !tasks.length) {
    return null;
  }
  const late = rows.filter((row) => row.days < 0).length;
  const next = rows.find((row) => row.days >= 0);
  const title = !rows.length ? "" : next && next.days <= 1 ? (next.days ? "Yarın son gün" : "Bugün son gün") : late ? "Süresi geçen var" : `Son gün ${rows[0].date}`;
  const intro = rows.length && `Panelde onaylanmamış ${rows.length} beyanname var${late ? `, ${late} tanesinin süresi geçti` : ""}.`;
  const taskIntro = tasks.length && `Günü yaklaşan ya da geçen ${tasks.length} süreli iş var.`;
  const outro = rows.length && "Verdiklerinizi panelde onaylandı yapın, hepsi onaylanınca bu mail gelmez.";
  const taskOutro = tasks.length && "Yaptığınız işi Süreli işler menüsünde işaretleyin.";
  const note = calendarOk || !rows.length ? "" : "GİB takvimine bu sabah ulaşılamadı. Son günler yasadaki tarihe göre yazıldı, süre uzatması varsa görünmez.";
  const link = `${PANEL_URL}/giris`;
  const cell = (tag: string, text: string, style: string) => `<${tag} align="left" style="padding:8px 12px;text-align:left;${style}">${escape(text)}</${tag}>`;
  const lines = (list: Row[]) => list.map((row) => `- ${row.name}, ${row.kind}: ${row.date}, ${leftLabel(row.days)}`).join("\n");
  const paragraph = (text: string | 0) => text && `<p style="margin:0 0 16px">${text}</p>`;
  const table = (label: string, list: Row[]) => list.length ? [
    '<table cellpadding="0" cellspacing="0" border="0" width="100%" style="max-width:600px;margin:0 0 16px;border:1px solid #cbd5e1;border-collapse:collapse;font-size:14px;line-height:1.4">',
    `<tr>${["Mükellef", label, "Son gün"].map((head) => cell("th", head, "background:#112955;color:#ffffff")).join("")}</tr>`,
    ...list.map((row) => {
      const line = `border-bottom:1px solid #cbd5e1;${row.days < 0 ? "background:#fef2f2;" : row.days <= 1 ? "background:#fffbeb;" : ""}`;
      return `<tr>${cell("td", row.name, `${line}font-weight:bold`)}${cell("td", row.kind, line)}${cell("td", `${row.date}, ${leftLabel(row.days)}`, `${line}${row.days < 0 ? "color:#b91c1c" : ""}`)}</tr>`;
    }),
    "</table>",
  ].join("") : "";
  return {
    subject: rows.length
      ? `${title}: ${rows.length} beyanname verilmemiş görünüyor${tasks.length ? `, ${tasks.length} süreli iş var` : ""}`
      : tasks.length === 1 ? `${tasks[0].kind}, ${tasks[0].name}: ${leftLabel(tasks[0].days)}` : `${tasks.length} süreli işin günü yaklaşıyor ya da geçti`,
    text: [intro, lines(rows), outro, note, taskIntro, lines(tasks), taskOutro, link].filter(Boolean).join("\n\n"),
    html: [
      '<div style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.6;color:#1e293b">',
      paragraph(intro), table("Beyanname", rows), paragraph(outro), paragraph(note),
      paragraph(taskIntro), table("İş", tasks), paragraph(taskOutro),
      `<p style="margin:0"><a href="${link}" style="color:#21579f;font-weight:bold">Paneli aç</a></p></div>`,
    ].filter(Boolean).join(""),
  };
}
