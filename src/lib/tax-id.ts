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
function sellerTokens(row: Pick<InvoiceRow, "soyadiUnvan" | "adiUnvanDevami">) {
  const name = `${row.soyadiUnvan} ${row.adiUnvanDevami}`
    .toLocaleUpperCase("tr-TR")
    .replace(/İ/g, "I")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^A-Z0-9]+/g, " ")
    .trim();
  const alias = BRAND_ALIASES.find(([pattern]) => pattern.test(name));
  if (alias) {
    return [alias[1]];
  }
  // Model aynı kişiyi "Ali Yılmaz" / "Yılmaz Ali" diye farklı sırada yazabiliyor.
  return name.replace(LEGAL_WORDS, " ").split(" ").filter(Boolean).sort();
}

export function sellerKey(row: Pick<InvoiceRow, "soyadiUnvan" | "adiUnvanDevami">) {
  return sellerTokens(row).join("");
}

// Pek çok firmanın adında geçen, iki firmayı aynı saymaya yetmeyen kelimeler.
const COMMON_WORDS = new Set(["GIDA", "INSAAT", "INS", "UNLU", "MAM", "PAZARLAMA", "PAZ", "TEKSTIL", "YAPI", "URUNLERI", "ISLETMELERI", "RESTORAN", "AVM"]);

function shareName(a: InvoiceRow, b: InvoiceRow) {
  const other = new Set(sellerTokens(b));
  return sellerTokens(a).some(
    (token) => token.length > 2 && !COMMON_WORDS.has(token) && other.has(token),
  );
}

/** Aynı firmadan geldiği bilinen, önceki aktarımlarda onaylanmış bilgiler. */
export type KnownSeller = { key: string; taxId: string; vergiDairesi: string };

function addTo(row: InvoiceRow, field: "notes" | "info", text: string): InvoiceRow {
  return row[field].includes(text)
    ? row
    : { ...row, [field]: [row[field], text].filter(Boolean).join(" · ") };
}

function digitDistance(a: string, b: string) {
  if (a.length !== b.length) {
    return Infinity;
  }
  return [...a].filter((digit, index) => digit !== b[index]).length;
}

/** Tek rakamı yanlış, eksik ya da fazla okunmuş numara mı? */
function oneDigitOff(a: string, b: string) {
  if (a.length === b.length) {
    return digitDistance(a, b) === 1;
  }
  const [short, long] = a.length < b.length ? [a, b] : [b, a];
  return (
    long.length - short.length === 1 &&
    [...long].some((_, index) => long.slice(0, index) + long.slice(index + 1) === short)
  );
}

/** Aynı VKN'li satırlarda unvanı en sık okunan yazımla birleştirir. */
function unifyNames(rows: InvoiceRow[]) {
  const names = new Map<string, Map<string, { count: number; row: InvoiceRow }>>();
  for (const row of rows) {
    if (isValidTaxId(row.tcknVkn) && row.soyadiUnvan) {
      const byName = names.get(row.tcknVkn) ?? new Map();
      const name = `${row.soyadiUnvan}|${row.adiUnvanDevami}`;
      byName.set(name, { count: (byName.get(name)?.count ?? 0) + 1, row });
      names.set(row.tcknVkn, byName);
    }
  }
  return rows.map((row) => {
    const best = [...(names.get(row.tcknVkn)?.values() ?? [])].sort((a, b) => b.count - a.count)[0];
    return best && best.count > 1 && shareName(row, best.row)
      ? { ...row, soyadiUnvan: best.row.soyadiUnvan, adiUnvanDevami: best.row.adiUnvanDevami }
      : row;
  });
}

/**
 * Satırları birbirine ve önceki aktarımlara bakarak tamamlar:
 * - VKN okunamadıysa aynı firmanın okunan VKN'sini yazar.
 * - VKN'nin kontrol hanesi tutmuyorsa ve aynı firmanın doğrusu 1-2 rakam farklıysa düzeltir.
 * - Numara, bilinen bir numaradan yalnızca tek rakam farklıysa onu yazar.
 * - Komşu fişin numarası karışmışsa düzeltir, emin olamazsa uyarır.
 * - Vergi dairesi boşsa aynı VKN'nin vergi dairesini yazar.
 * Aynı ad altında farklı VKN'ler varsa (ör. bayiler) tahmin yapmaz, uyarı yazar.
 */
export function completeRows(rows: InvoiceRow[], remembered: KnownSeller[] = []) {
  const taxIds = new Map<string, Set<string>>();
  const learn = (map: Map<string, Set<string>>, key: string, value: string) => {
    if (key && value) {
      map.set(key, (map.get(key) ?? new Set()).add(value));
    }
  };
  for (const seller of [...sellersFromRows(rows), ...remembered]) {
    learn(taxIds, seller.key, seller.taxId);
  }

  // Yan yana fişlerde model bazen komşu fişin numarasını yazıyor: numara başka firmada
  // daha çok, bu firmada ise başka bir numara daha çok geçiyorsa karışmış demektir.
  const uses = new Map<string, number>();
  for (const seller of sellersFromRows(rows)) {
    const id = `${seller.key}|${seller.taxId}`;
    uses.set(id, (uses.get(id) ?? 0) + 1);
  }
  const swappedFrom = (row: InvoiceRow) => {
    const key = sellerKey(row);
    const own = uses.get(`${key}|${row.tcknVkn}`) ?? 0;
    const usedMoreElsewhere = [...uses].some(
      ([id, count]) => id.endsWith(`|${row.tcknVkn}`) && !id.startsWith(`${key}|`) && count > own,
    );
    const better = [...(taxIds.get(key) ?? [])].filter(
      (id) => id !== row.tcknVkn && (uses.get(`${key}|${id}`) ?? 0) >= own,
    );
    return own > 0 && usedMoreElsewhere && better.length === 1 ? better[0] : null;
  };

  let filled = 0;
  const result = rows.map((original) => {
    let row = original;
    const seller = row.soyadiUnvan || row.adiUnvanDevami;

    if (!isMissingTaxId(row.tcknVkn) && (!isValidTaxId(row.tcknVkn) || mayBeCutTckn(row))) {
      const near = [...taxIds.values()].flatMap((ids) => [...ids]).filter(
        (id, index, list) => list.indexOf(id) === index && oneDigitOff(id, row.tcknVkn),
      );
      if (near.length === 1) {
        row = addTo(
          { ...row, tcknVkn: near[0] },
          "info",
          `VKN ${row.tcknVkn} yanlış okunmuş, bilinen ${near[0]} numarasıyla düzeltildi`,
        );
        filled += 1;
      }
    }

    if (!isValidTaxId(row.tcknVkn)) {
      const missing = isMissingTaxId(row.tcknVkn);
      const candidates = [...(taxIds.get(sellerKey(row)) ?? [])].filter(
        (id) => missing || digitDistance(id, row.tcknVkn) <= 2,
      );
      if (candidates.length === 1) {
        const note = missing
          ? `VKN okunamadı, diğer ${seller} fişinden alındı`
          : `VKN ${row.tcknVkn} yanlış okunmuş, diğer ${seller} fişinden düzeltildi`;
        row = addTo({ ...row, tcknVkn: candidates[0] }, "info", note);
        filled += 1;
      } else if (candidates.length > 1) {
        row = addTo(
          row,
          "notes",
          `${seller} için farklı VKN'ler var (${candidates.join(", ")}), doğrusunu elle girin`,
        );
      }
    }

    const swapped = swappedFrom(row);
    if (swapped) {
      row = addTo(
        { ...row, tcknVkn: swapped },
        "info",
        `VKN komşu fişle karışmış (${row.tcknVkn}), diğer ${seller} fişinden düzeltildi`,
      );
      filled += 1;
    }

    return row;
  });

  // Vergi daireleri numaralar düzeldikten sonra öğrenilir; karışan numara yanlış daire taşımasın.
  const offices = new Map<string, Set<string>>();
  for (const seller of [...sellersFromRows(result), ...remembered]) {
    learn(offices, seller.taxId, seller.vergiDairesi);
  }
  const checked = result.map((original) => {
    let row = original;
    const known = [...(offices.get(row.tcknVkn) ?? [])];
    if (!row.vergiDairesi.trim() && isValidTaxId(row.tcknVkn) && known.length === 1) {
      row = { ...row, vergiDairesi: known[0] };
      filled += 1;
    }
    const same = result.filter((other) => other !== original && other.tcknVkn === row.tcknVkn);
    const mixed =
      isValidTaxId(row.tcknVkn) &&
      sellerKey(row) &&
      same.length > 0 &&
      !same.some((other) => shareName(row, other));
    return mixed
      ? addTo(row, "notes", `Aynı VKN başka firmada da var (${same[0].soyadiUnvan}), kontrol edin`)
      : row;
  });
  return { rows: unifyNames(checked), filled };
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
