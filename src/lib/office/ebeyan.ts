/**
 * e-Beyan'daki Beyannameler sayfasından kopyalanan metni okur ve paneldeki işaretlerle karşılaştırır.
 * Değişiklikten sonra çalıştırın: npx jiti scripts/ebeyan-testi.ts
 */
import {
  addMonths, dutiesAt, KIND_LABELS, KINDS, markKey, monthLabel, obligationsOf,
  type Kind, type Marks,
} from "@/lib/office/rules";
import type { OfficeClient, Person } from "@/lib/office/types";

/** kind boşsa panelde takip edilmeyen bir beyanname türüdür. month, beyannamenin verildiği liste ayıdır. */
export type Filing = { id: string; name: string; taxNo: string; tckn: string; code: string; kind: Kind | null; month: string; approved: boolean };
/** total: sayfanın kendi yazdığı kayıt sayısı; okunamadıysa null. */
export type Pasted = { filings: Filing[]; total: number | null };

const CODE = /^(\d{4})\s*-\s*(\D.*)$/;
const PERIOD = /^(\d{2})\/(\d{2})\/(\d{4})\s*-\s*(\d{2})\/(\d{2})\/(\d{4})$/;
const STATUS = /^(Onaylandı|Taslak|Hatalı|Onay Bekliyor|İptal Edildi)$/;
const TOTAL = /(\d+)\s*öğe arasından/;

function kindOf(code: string, name: string): Kind | null {
  const plain = name.toLocaleUpperCase("tr").replace(/[\s_-]/g, "");
  if (code === "0015" || plain === "KDV1") {
    return "kdv";
  }
  if (plain === "KDV2") {
    return "kdv2";
  }
  return code === "0032" || code === "0033" || /GE[CÇ][Iİ]C[Iİ]/.test(plain) ? "gecici" : null;
}

/** Dönemin son ayından beyannamenin verildiği aya. */
const DELAY: Partial<Record<Kind, number>> = { gecici: 2 };

/** Her kaydı beyanname türünün yazdığı hücreden bulur; hücrelerin satır ya da sekmeyle ayrılması fark etmez. */
export function readPaste(text: string): Pasted {
  const cells = text.split(/[\t\r\n]+/).map((cell) => cell.trim()).filter(Boolean);
  const heads = cells.flatMap((cell, index) => (CODE.test(cell) && /^\d{6,}$/.test(cells[index - 1] ?? "") ? [index] : []));
  const filings: Filing[] = [];
  heads.forEach((head, order) => {
    const [, code, name] = CODE.exec(cells[head])!;
    const before = cells.slice(order ? heads[order - 1] + 1 : 0, head - 1);
    // Önceki kaydın sonundaki hücrelerle karışmasın diye yalnızca hemen önceki birkaç hücreye bakılır.
    const near = before.slice(-4);
    const taxNo = near.findLast((cell) => /^\d{10}$/.test(cell)) ?? "";
    const tckn = near.findLast((cell) => /^\d{11}$/.test(cell)) ?? "";
    const first = near.findIndex((cell) => /^\d{10,11}$/.test(cell));
    const after = cells.slice(head + 1, heads[order + 1] ?? cells.length);
    const period = after.map((cell) => PERIOD.exec(cell)).find(Boolean);
    const status = after.find((cell) => STATUS.test(cell));
    if (first < 0 || !period || !status) {
      return;
    }
    const kind = kindOf(code, name);
    filings.push({
      id: cells[head - 1], name: near[first - 1] ?? "", taxNo, tckn, code: name, kind,
      month: addMonths(`${period[6]}-${period[5]}`, (kind && DELAY[kind]) ?? 1),
      approved: status === "Onaylandı",
    });
  });
  const total = TOTAL.exec(text);
  return { filings, total: total ? Number(total[1]) : null };
}

/** Sayfa sayfa yapıştırılan listeler birleşir; aynı beyanname iki kez sayılmaz, son yapıştırılan geçerlidir. */
export function mergePaste(old: Pasted | null, next: Pasted): Pasted {
  const all = new Map([...(old?.filings ?? []), ...next.filings].map((filing) => [filing.id, filing]));
  return { filings: [...all.values()], total: next.total ?? old?.total ?? null };
}

/**
 * eksik: panelde onaylı, e-Beyan listesinde yok.
 * isaretsiz: e-Beyan'da onaylı, panelde bekliyor. kapali: e-Beyan'da onaylı, panelde o ay verilmeyecek görünüyor.
 */
export type Difference = { type: "eksik" | "isaretsiz" | "kapali"; clientId: string; name: string; kind: Kind; month: string };
export type Item = Omit<Difference, "type">;
export type Comparison = {
  differences: Difference[];
  /** e-Beyan'da olup panelde vergi ya da T.C. numarasıyla bulunamayanlar. */
  strangers: string[];
  /** E-SMM listesinde olup beyannamesi panelde takip edilmeyenler; fark sayılmaz. */
  untracked: string[];
  /** Kartında geçerli numara olmadığı için bakılamayan mükellefler. */
  unnumbered: string[];
  /** Karşılaştırılan tür ve aylar; listede hiç geçmeyenlere bakılmaz. */
  covered: Array<{ kind: Kind; month: string }>;
  /** Aynı ayda panelde beklenen ama listede hiç geçmediği için bakılmayan türler. */
  skipped: Kind[];
  same: number;
  /** İkisinde de verilmemiş görünenler. */
  waiting: Item[];
};

const digits = (value: string) => value.replace(/\D/g, "");

export function compareFilings(filings: Filing[], clients: OfficeClient[], people: Person[], marks: Marks): Comparison {
  const approved = filings.filter((filing) => filing.approved);
  const owners = new Map<string, OfficeClient>();
  const unnumbered = new Map<string, string>();
  const numbersOf = (item: { taxNo: string; tckn: string }) =>
    [digits(item.taxNo), digits(item.tckn)].filter((value) => value.length === 10 || value.length === 11);
  const known = new Set(people.flatMap(numbersOf));
  for (const client of clients) {
    const numbers = numbersOf(client);
    numbers.forEach((value) => owners.set(value, client));
    if (!numbers.length) {
      unnumbered.set(client.id, client.name);
    }
  }
  const strangers = new Set<string>();
  const untracked = new Set<string>();
  const given = new Set<string>();
  const covered = new Map<string, { kind: Kind; month: string }>();
  for (const { kind, month, taxNo, tckn, name } of approved) {
    const client = owners.get(taxNo) ?? owners.get(tckn);
    if (!client) {
      (known.has(taxNo) || known.has(tckn) ? untracked : strangers).add(name || taxNo || tckn);
    }
    if (kind) {
      covered.set(`${month}|${kind}`, { kind, month });
      if (client) {
        given.add(markKey(client.id, month, kind));
      }
    }
  }
  const result: Comparison = {
    differences: [], strangers: [...strangers], untracked: [...untracked], unnumbered: [...unnumbered.values()], skipped: [], same: 0, waiting: [],
    covered: [...covered.values()].sort((a, b) => b.month.localeCompare(a.month) || KINDS.indexOf(a.kind) - KINDS.indexOf(b.kind)),
  };
  const months = new Set(result.covered.map(({ month }) => month));
  const skipped = new Set<Kind>();
  for (const client of clients) {
    for (const month of months) {
      const items = obligationsOf(client, month, marks, {});
      // Takip başlamadan önceki ve bittikten sonraki aylar fark sayılmaz.
      if (!dutiesAt(client, month) && !items.length) {
        continue;
      }
      for (const kind of KINDS) {
        const state = items.find((item) => item.kind === kind)?.state;
        if (!covered.has(`${month}|${kind}`)) {
          if (state && state !== "yok") {
            skipped.add(kind);
          }
          continue;
        }
        const item: Item = { clientId: client.id, name: client.name, kind, month };
        const add = (type: Difference["type"]) => result.differences.push({ type, ...item });
        if (given.has(markKey(client.id, month, kind))) {
          if (state === "onay") {
            result.same += 1;
          } else {
            add(state === "bekliyor" ? "isaretsiz" : "kapali");
          }
        } else if (!unnumbered.has(client.id)) {
          if (state === "onay") {
            add("eksik");
          } else if (state === "bekliyor") {
            result.waiting.push(item);
          }
        }
      }
    }
  }
  result.skipped = KINDS.filter((kind) => skipped.has(kind));
  return result;
}

export const DIFFERENCE_TITLES: Record<Difference["type"], string> = {
  eksik: "Panelde onaylı, e-Beyan’da yok",
  isaretsiz: "e-Beyan’da onaylı, panelde bekliyor",
  kapali: "e-Beyan’da onaylı, panelde bu ay verilmiyor",
};
export const DIFFERENCE_TYPES = Object.keys(DIFFERENCE_TITLES) as Array<Difference["type"]>;

export const WAITING_TITLE = "İkisinde de henüz verilmemiş";

/** Müşavirin kendisine giden özet. */
export function differenceMail({ differences, strangers, waiting }: Comparison) {
  const block = (title: string, items: Item[]) => items.length
    ? [`${title} (${items.length})`, ...items.map((item) => `• ${item.name}, ${KIND_LABELS[item.kind]}, ${monthLabel(item.month)} listesi`), ""]
    : [];
  const blocks = DIFFERENCE_TYPES.flatMap((type) => block(DIFFERENCE_TITLES[type], differences.filter((item) => item.type === type)));
  if (strangers.length) {
    blocks.push(`e-Beyan’da var, panelde bulunamadı (${strangers.length})`, ...strangers.map((name) => `• ${name}`), "");
  }
  blocks.push(...block(WAITING_TITLE, waiting));
  return {
    subject: `e-Beyan karşılaştırması: ${differences.length + strangers.length} fark`,
    body: ["e-Beyan’daki onaylanan beyannameler panelle karşılaştırıldı.", "", ...blocks].join("\n").trim(),
  };
}
