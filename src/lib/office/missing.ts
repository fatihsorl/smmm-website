import {
  addMonths, KIND_LABELS, KINDS, obligationsOf, type Kind, type Marks,
} from "./rules";
import type { OfficeClient } from "./types";

/** Aylık beyannameler ayın bu gününden sonra hatırlatılır. */
const START_DAY = 24;
/** Son günü 24'ünden önce olanlar, son günden bu kadar gün önce başlar. */
const DAYS_BEFORE = 3;
/** Hatırlatılan beyannameler. SGK muhtasarla birlikte verildiği için ayrıca yazılmaz. */
const REMINDED: Kind[] = ["kdv2", "muhtasar", "kdv", "gecici", "defter"];

const dayLabel = (iso: string) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString("tr-TR", { day: "numeric", month: "long", weekday: "long", timeZone: "UTC" });
function shiftDays(iso: string, count: number) {
  const date = new Date(`${iso}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + count);
  return date.toISOString().slice(0, 10);
}
const startOf = (kind: Kind, month: string, deadline: string) =>
  kind === "gecici" || kind === "defter" ? shiftDays(deadline, -DAYS_BEFORE) : `${month}-${START_DAY}`;

export type MissingGroup = { kind: Kind; deadline: string; names: string[] };

/** Hatırlatma zamanı gelmiş ama panelde onaylanmamış beyannameler. Geçen ay verilmeyen de onaylanana kadar listede kalır. */
export function missingFilings(clients: OfficeClient[], marks: Marks, official: Record<string, string>, today: string): MissingGroup[] {
  const groups = new Map<string, MissingGroup>();
  const current = today.slice(0, 7);
  for (const month of [addMonths(current, -1), current]) {
    for (const client of clients) {
      for (const { kind, state, deadline } of obligationsOf(client, month, marks, official)) {
        if (state !== "bekliyor" || !REMINDED.includes(kind) || startOf(kind, month, deadline) > today) {
          continue;
        }
        const key = `${deadline}|${kind}`;
        const group = groups.get(key) ?? { kind, deadline, names: [] };
        group.names.push(client.name);
        groups.set(key, group);
      }
    }
  }
  for (const group of groups.values()) {
    group.names.sort((a, b) => a.localeCompare(b, "tr"));
  }
  return [...groups.values()].sort((a, b) => a.deadline.localeCompare(b.deadline) || KINDS.indexOf(a.kind) - KINDS.indexOf(b.kind));
}

/** Müşavirin kendisine sabah giden mail; verilmeyen yoksa null. */
export function missingMail(groups: MissingGroup[], today: string) {
  if (!groups.length) {
    return null;
  }
  const count = groups.reduce((sum, group) => sum + group.names.length, 0);
  const next = groups.find((group) => group.deadline >= today);
  const when = (deadline: string) =>
    deadline < today ? `son günü geçti: ${dayLabel(deadline)}` : `son gün ${deadline === today ? "bugün" : deadline === shiftDays(today, 1) ? "yarın" : dayLabel(deadline)}`;
  return {
    subject: `${count} beyanname verilmedi, ${next ? when(next.deadline) : "son günü geçti"}`,
    body: [
      ...groups.flatMap(({ kind, deadline, names }) => [`${KIND_LABELS[kind]} (${names.length}), ${when(deadline)}`, ...names.map((name) => `• ${name}`), ""]),
      "Verdiklerinizi panelde onaylayınca bu listeden çıkar. Hepsi onaylanınca mail gelmez.",
    ].join("\n"),
  };
}
