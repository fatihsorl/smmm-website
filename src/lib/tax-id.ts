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
  return name.replace(LEGAL_WORDS, " ").replace(/ /g, "");
}

/**
 * VKN'si okunamayan satırları, aynı firmanın VKN'si okunan satırlarından tamamlar.
 * Aynı ad altında farklı VKN'ler varsa (ör. bayiler) tahmin yapmaz, uyarı yazar.
 */
export function fillMissingTaxIds(rows: InvoiceRow[]) {
  const known = new Map<string, Set<string>>();
  for (const row of rows) {
    const key = sellerKey(row);
    if (key && isValidTaxId(row.tcknVkn)) {
      known.set(key, (known.get(key) ?? new Set()).add(row.tcknVkn));
    }
  }

  let filled = 0;
  const result = rows.map((row) => {
    if (!isMissingTaxId(row.tcknVkn)) {
      return row;
    }
    const candidates = [...(known.get(sellerKey(row)) ?? [])];
    if (candidates.length === 0) {
      return row;
    }
    const seller = row.soyadiUnvan || row.adiUnvanDevami;
    const note =
      candidates.length === 1
        ? `VKN okunamadı, diğer ${seller} fişinden alındı - kontrol edin`
        : `${seller} için farklı VKN'ler var (${candidates.join(", ")}), doğrusunu elle girin`;
    const notes = row.notes.includes(note)
      ? row.notes
      : [row.notes, note].filter(Boolean).join(" · ");
    if (candidates.length > 1) {
      return { ...row, notes };
    }
    filled += 1;
    return { ...row, tcknVkn: candidates[0], notes };
  });
  return { rows: result, filled };
}
