import type { InvoiceRow } from "@/lib/invoice-types";

export const UNKNOWN_TAX_ID = "1111111111";

/** Boş, 0000000000 veya 1111111111 gibi gerçek olmayan numaralar. */
export function isMissingTaxId(value: string) {
  const digits = value.replace(/\D/g, "");
  return digits === "" || /^(\d)\1*$/.test(digits);
}

function isValidVkn(value: string) {
  if (!/^\d{10}$/.test(value)) {
    return false;
  }
  const digits = [...value].map(Number);
  let sum = 0;
  for (let i = 0; i < 9; i += 1) {
    const shifted = (digits[i] + 9 - i) % 10;
    if (shifted !== 0) {
      sum += (shifted * 2 ** (9 - i)) % 9 || 9;
    }
  }
  return (10 - (sum % 10)) % 10 === digits[9];
}

function isValidTckn(value: string) {
  if (!/^[1-9]\d{10}$/.test(value)) {
    return false;
  }
  const d = [...value].map(Number);
  const odd = d[0] + d[2] + d[4] + d[6] + d[8];
  const even = d[1] + d[3] + d[5] + d[7];
  const tenth = (((odd * 7 - even) % 10) + 10) % 10;
  return tenth === d[9] && (odd + even + d[9]) % 10 === d[10];
}

/** Kontrol hanesi tutan numara; yanlış okunan numaralar diğer satırlara yayılmasın diye. */
export function isValidTaxId(value: string) {
  return !isMissingTaxId(value) && (isValidVkn(value) || isValidTckn(value));
}

/**
 * Şahıs firmasında 10 haneli numara, son rakamı okunmamış bir TCKN olabilir;
 * böyle bir numara tesadüfen VKN kontrolünden de geçebiliyor.
 */
export function mayBeCutTckn(
  row: Pick<InvoiceRow, "tcknVkn" | "soyadiUnvan" | "adiUnvanDevami">,
) {
  const name = `${row.soyadiUnvan} ${row.adiUnvanDevami}`.toLocaleUpperCase("tr-TR");
  const isCompany = /A\.? ?Ş|LTD|LİMİTED|LIMITED|ŞTİ|STI|ANONİM/.test(name);
  return (
    !isCompany &&
    /^\d{10}$/.test(row.tcknVkn) &&
    [..."0123456789"].some((digit) => isValidTckn(row.tcknVkn + digit))
  );
}

// Fişte marka yerine yalnızca resmi unvan yazabilen zincirler.
const BRAND_ALIASES: Array<[RegExp, string]> = [
  [/\bA ?101\b|\bYENI MAGAZACILIK\b/, "A101"],
  [/\bBIM\b|\bBIRLESIK MAGAZALAR\b/, "BIM"],
];

const LEGAL_WORDS =
  /\b(T ?A ?S|A ?S|ANONIM|LIMITED|LTD|STI|SIRKETI|TICARET|TIC|SANAYI|SAN|VE|MARKET\w*|MAGAZA\w*)\b/g;

/** Aynı firmanın farklı yazımlarını ("MİGROS", "Migros Ticaret A.Ş.") tek anahtara indirir. */
export function sellerKey(row: Pick<InvoiceRow, "soyadiUnvan" | "adiUnvanDevami">) {
  const name = `${row.soyadiUnvan} ${row.adiUnvanDevami}`
    .toLocaleUpperCase("tr-TR")
    .replace(/İ/g, "I")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^A-Z0-9]+/g, " ")
    .trim();
  const alias = BRAND_ALIASES.find(([pattern]) => pattern.test(name));
  if (alias) {
    return alias[1];
  }
  // Model aynı kişiyi "Ali Yılmaz" / "Yılmaz Ali" diye farklı sırada yazabiliyor.
  return name.replace(LEGAL_WORDS, " ").split(" ").filter(Boolean).sort().join("");
}

/** Aynı firmadan geldiği bilinen, önceki aktarımlarda onaylanmış bilgiler. */
export type KnownSeller = { key: string; taxId: string; vergiDairesi: string };

function addNote(row: InvoiceRow, note: string): InvoiceRow {
  return row.notes.includes(note)
    ? row
    : { ...row, notes: [row.notes, note].filter(Boolean).join(" · ") };
}

function digitDistance(a: string, b: string) {
  if (a.length !== b.length) {
    return Infinity;
  }
  return [...a].filter((digit, index) => digit !== b[index]).length;
}

/**
 * Satırları birbirine ve önceki aktarımlara bakarak tamamlar:
 * - VKN okunamadıysa aynı firmanın okunan VKN'sini yazar.
 * - VKN'nin kontrol hanesi tutmuyorsa ve aynı firmanın doğrusu 1-2 rakam farklıysa düzeltir.
 * - Vergi dairesi boşsa aynı VKN'nin vergi dairesini yazar.
 * Aynı ad altında farklı VKN'ler varsa (ör. bayiler) tahmin yapmaz, uyarı yazar.
 */
export function completeRows(rows: InvoiceRow[], remembered: KnownSeller[] = []) {
  const taxIds = new Map<string, Set<string>>();
  const offices = new Map<string, Set<string>>();
  const learn = (map: Map<string, Set<string>>, key: string, value: string) => {
    if (key && value) {
      map.set(key, (map.get(key) ?? new Set()).add(value));
    }
  };
  for (const seller of [...sellersFromRows(rows), ...remembered]) {
    learn(taxIds, seller.key, seller.taxId);
    learn(offices, seller.taxId, seller.vergiDairesi);
  }

  let filled = 0;
  const result = rows.map((original) => {
    let row = original;
    const seller = row.soyadiUnvan || row.adiUnvanDevami;

    if (!isValidTaxId(row.tcknVkn)) {
      const missing = isMissingTaxId(row.tcknVkn);
      const candidates = [...(taxIds.get(sellerKey(row)) ?? [])].filter(
        (id) => missing || digitDistance(id, row.tcknVkn) <= 2,
      );
      if (candidates.length === 1) {
        const note = missing
          ? `VKN okunamadı, diğer ${seller} fişinden alındı - kontrol edin`
          : `VKN ${row.tcknVkn} yanlış okunmuş, diğer ${seller} fişinden düzeltildi - kontrol edin`;
        row = addNote({ ...row, tcknVkn: candidates[0] }, note);
        filled += 1;
      } else if (candidates.length > 1) {
        row = addNote(
          row,
          `${seller} için farklı VKN'ler var (${candidates.join(", ")}), doğrusunu elle girin`,
        );
      }
    }

    if (!row.vergiDairesi.trim() && isValidTaxId(row.tcknVkn)) {
      const known = [...(offices.get(row.tcknVkn) ?? [])];
      if (known.length === 1) {
        row = { ...row, vergiDairesi: known[0] };
        filled += 1;
      }
    }
    return row;
  });
  return { rows: result, filled };
}

/** Kontrol hanesi tutan satırlardan firma bilgisi çıkarır. */
export function sellersFromRows(rows: InvoiceRow[]): KnownSeller[] {
  return rows
    .filter((row) => sellerKey(row) && isValidTaxId(row.tcknVkn) && !mayBeCutTckn(row))
    .map((row) => ({
      key: sellerKey(row),
      taxId: row.tcknVkn,
      vergiDairesi: /^\d{6}$/.test(row.vergiDairesi.trim()) ? row.vergiDairesi.trim() : "",
    }));
}

const STORAGE_KEY = "okc-firmalar";
const MAX_REMEMBERED = 2000;

export function loadSellers(): KnownSeller[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "[]");
    return Array.isArray(parsed) ? (parsed as KnownSeller[]) : [];
  } catch {
    return [];
  }
}

/** Excel'e aktarılan (yani kontrol edilmiş) firmaları bu tarayıcıda saklar. */
export function rememberSellers(rows: InvoiceRow[]) {
  const merged = new Map<string, KnownSeller>();
  for (const seller of [...loadSellers(), ...sellersFromRows(rows)]) {
    const id = `${seller.key}|${seller.taxId}`;
    merged.delete(id);
    merged.set(id, seller);
  }
  try {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify([...merged.values()].slice(-MAX_REMEMBERED)),
    );
  } catch {
    // Saklama kapalıysa panel yine çalışır, yalnızca hatırlamaz.
  }
}
