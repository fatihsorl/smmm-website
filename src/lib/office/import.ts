import ExcelJS from "exceljs";
import { parseAmount } from "@/lib/masraf-store";
import { isOpen, KIND_LABELS, KINDS, MONTHS, type ClientType, type Duties, type Kind } from "@/lib/office/rules";
import { defaultBook, EMPTY_SECRETS, type OfficeClient, type Secrets, type VaultSection } from "@/lib/office/types";
import { isValidTaxId } from "@/lib/tax-id";

export type ImportedClient = {
  client: Omit<OfficeClient, "id">;
  secrets: Secrets;
  approved: Kind[];
  warnings: string[];
};

function text(cell: ExcelJS.Cell): string {
  let value: unknown = cell.value;
  if (value && typeof value === "object" && !(value instanceof Date)) {
    const rich = value as { result?: unknown; richText?: Array<{ text: string }>; text?: unknown };
    value = rich.richText ? rich.richText.map((part) => part.text).join("") : (rich.result ?? rich.text ?? "");
  }
  if (value === null || value === undefined || typeof value === "object") {
    return "";
  }
  return String(value).replace(/\s+/g, " ").trim();
}

const fold = (value: string) => value.toLocaleUpperCase("tr").replace(/[\s._-]+/g, "");

/** Başlığı içeren ilk satırı bulur; sütun yeri değişse de başlığından okunur. */
function headerOf(sheet: ExcelJS.Worksheet, required: string[]) {
  for (let row = 1; row <= 12; row += 1) {
    const columns = new Map<string, number>();
    for (let column = 1; column <= 45; column += 1) {
      const key = fold(text(sheet.getCell(row, column)));
      if (key && !columns.has(key)) {
        columns.set(key, column);
      }
    }
    if (required.every((key) => columns.has(key))) {
      return { row, columns };
    }
  }
  return null;
}

const TRACK_COLUMNS: Partial<Record<Kind, string>> = {
  kdv: "KDV1", kdv2: "KDV2", muhtasar: "MUHTASAR", sgk: "SGK", gecici: "GEÇİCİ", defter: "EDEFTER",
};

type Track = { month: string; cells: Map<string, Partial<Record<Kind, string>>> };

function readTrack(sheet: ExcelJS.Worksheet | undefined): Track | null {
  const header = sheet && headerOf(sheet, ["MÜKELLEF", "KDV1", "KDV2"]);
  if (!sheet || !header) {
    return null;
  }
  // Yıl ve ay seçimi başlığın hemen üstündeki satırda durur.
  let year = "";
  let month = -1;
  for (let column = 1; column <= 20; column += 1) {
    const value = text(sheet.getCell(header.row - 1, column));
    year ||= /^20\d\d$/.test(value) ? value : "";
    month = month < 0 ? MONTHS.findIndex((name) => fold(name) === fold(value)) : month;
  }
  if (!year || month < 0) {
    return null;
  }
  const cells: Track["cells"] = new Map();
  for (let row = header.row + 1; row <= header.row + 300; row += 1) {
    const name = fold(text(sheet.getCell(row, header.columns.get("MÜKELLEF") ?? 1)));
    if (name && !cells.has(name)) {
      const values: Partial<Record<Kind, string>> = {};
      for (const kind of KINDS) {
        const column = header.columns.get(TRACK_COLUMNS[kind] ?? "");
        if (column) {
          values[kind] = text(sheet.getCell(row, column));
        }
      }
      cells.set(name, values);
    }
  }
  return { month: `${year}-${String(month + 1).padStart(2, "0")}`, cells };
}

/** Aylık takip Excel'ini okur. Dosya tanınmazsa anlaşılır bir hata fırlatır. */
export async function readWorkbook(file: ArrayBuffer, currentMonth: string) {
  const workbook = new ExcelJS.Workbook();
  try {
    await workbook.xlsx.load(file);
  } catch {
    throw new ImportError("Dosya açılamadı. Excel (.xlsx) dosyası seçin.");
  }
  let list: ExcelJS.Worksheet | undefined;
  let header: ReturnType<typeof headerOf> = null;
  for (const sheet of workbook.worksheets) {
    header = headerOf(sheet, ["UNVAN", "TAMUNVAN", "VERGİNO", "NEVİ", "MUHTASAR"]);
    if (header) {
      list = sheet;
      break;
    }
  }
  if (!list || !header) {
    throw new ImportError("Bu dosyada “Mükellef Ana Liste” sayfası bulunamadı. Aylık takip Excel’ini seçin.");
  }
  const track = readTrack(workbook.worksheets.find((sheet) => /^AYLI?K TAKİP$/i.test(sheet.name.trim())));
  const month = track?.month ?? currentMonth;
  const { columns, row: headerRow } = header;
  const clients: ImportedClient[] = [];

  for (let row = headerRow + 1; row <= headerRow + 300; row += 1) {
    const get = (key: string) => {
      const column = columns.get(key);
      return column ? text(list.getCell(row, column)) : "";
    };
    const name = get("UNVAN");
    if (!name) {
      continue;
    }
    const warnings: string[] = [];
    const kindText = fold(get("NEVİ"));
    const type: ClientType = kindText.startsWith("ŞAHIS") ? "ŞAHIS" : kindText.startsWith("A") ? "AŞ" : "LTD";
    if (!["ŞAHIS", "AŞ", "LTD"].includes(kindText)) {
      warnings.push("Şirket türü okunamadı, Limited yazıldı");
    }
    // Hatalı numara atılmaz; olduğu gibi alınır ve kullanıcıya gösterilir.
    // Excel sayı sandığı numaranın başındaki sıfırı atar; kontrol hanesi tutuyorsa geri konur.
    const rawTaxNo = get("VERGİNO").replace(/\D/g, "").slice(0, 20);
    const padded = rawTaxNo && rawTaxNo.length < 10 ? rawTaxNo.padStart(10, "0") : rawTaxNo;
    const taxNo = isValidTaxId(padded) ? padded : rawTaxNo;
    const tckn = get("TCK").replace(/\D/g, "").slice(0, 20);
    if (taxNo && !(taxNo.length === 10 && isValidTaxId(taxNo))) {
      warnings.push(taxNo.length === 10 ? "Vergi numarası hatalı görünüyor" : `Vergi numarası ${taxNo.length} haneli, 10 olmalı`);
    }
    if (tckn && !(tckn.length === 11 && isValidTaxId(tckn))) {
      warnings.push(tckn.length === 11 ? "TC kimlik numarası hatalı görünüyor" : `TC kimlik numarası ${tckn.length} haneli, 11 olmalı`);
    }
    const cells = track?.cells.get(fold(name));
    const excluded = (kind: Kind) => /^[—–-]$/.test(cells?.[kind] ?? "");
    const muhtasar = fold(get("MUHTASAR"));
    if (!["AYLIK", "ÜÇAYLIK"].includes(muhtasar)) {
      warnings.push("Muhtasar dönemi okunamadı, aylık yazıldı");
    }
    const duties: Duties = {
      from: month,
      kdv: !excluded("kdv"),
      kdv2: Boolean(cells) && !excluded("kdv2"),
      muhtasar: muhtasar === "ÜÇAYLIK" ? "uc" : "aylik",
      sgk: fold(get("SGKAYLIK")) === "AYLIK",
      gecici: true,
      defter: fold(get("EDEFTER")) === "EDEFTER",
    };
    if (!cells) {
      warnings.push("Aylık takip sayfasında bulunamadı; KDV 2 kapalı geldi");
    }
    const taxpayer = { type, duties: [duties], endMonth: null };
    const approved: Kind[] = [];
    for (const kind of KINDS) {
      const open = isOpen(taxpayer, kind, month);
      const ticked = /[✓✔]/.test(cells?.[kind] ?? "");
      if (open && ticked) {
        approved.push(kind);
      } else if (open && excluded(kind)) {
        // Emin olunmayan beyanname kapatılmaz; açık gelir ve kullanıcıya sorulur.
        warnings.push(`${KIND_LABELS[kind]} aylık takipte “—” ama ana listede var; açık bırakıldı`);
      } else if (!open && ticked) {
        warnings.push(`${KIND_LABELS[kind]} işaretli ama bu ay açılmıyor`);
      }
    }
    // Hücrede kullanıcı adından sonra e-Bildirge girişindeki ikinci kutunun kodu yazar ("… 2" ya da "…-2").
    const [sgkUser = "", sgkCode = ""] = get("KULLANICIADI").split(/[\s-]+/);
    clients.push({
      client: {
        type,
        name: name.slice(0, 80),
        fullName: get("TAMUNVAN").slice(0, 300),
        bookType: defaultBook(type),
        invoiceType: "",
        taxNo,
        tckn,
        tradeNo: get("TİCARETSİCİLİNO").slice(0, 40) || get("TİCARETSİCİLNO").slice(0, 40),
        mersis: get("MERSİS").slice(0, 40),
        capital: get("SERMAYE").slice(0, 40),
        address: get("ADRES").slice(0, 500),
        phone: "",
        email: "",
        fee: parseAmount(get("ÜCRET")),
        ledgerFee: null,
        note: [get("NOT1"), get("NOT2")].filter(Boolean).join("\n"),
        endMonth: null,
        duties: [duties],
      },
      secrets: {
        ...EMPTY_SECRETS,
        gibUser: get("KULLKODU"),
        gibPassword: get("ŞİFRE"),
        sgkUser,
        sgkCode,
        sgkSystem: get("SİSTEMŞİFRE"),
        sgkWorkplace: get("İŞYERİŞİFRE"),
      },
      approved,
      warnings,
    });
  }
  if (!clients.length) {
    throw new ImportError("Ana listede mükellef bulunamadı.");
  }
  return { month, clients };
}

export type ReceiptRow = { name: string; taxNo: string; tckn: string; note: string; amounts: Array<{ month: string; amount: number }> };

/** "SMM" sayfasındaki serbest makbuz listesini okur; boş aylar makbuz kesilmemiş demektir. */
export async function readReceiptSheet(file: ArrayBuffer): Promise<ReceiptRow[]> {
  const workbook = new ExcelJS.Workbook();
  try {
    await workbook.xlsx.load(file);
  } catch {
    throw new ImportError("Dosya açılamadı. Excel (.xlsx) dosyası seçin.");
  }
  const sheet = workbook.getWorksheet("SMM");
  const header = sheet && headerOf(sheet, ["UNVAN", "OCAK", "ARALIK", "TC", "VKN"]);
  const feeColumn = (header?.columns.get("UNVAN") ?? 0) + 1;
  const year = sheet && header ? /20\d\d/.exec(text(sheet.getCell(header.row, feeColumn)))?.[0] : undefined;
  if (!sheet || !header || !year) {
    throw new ImportError("Bu dosyada “SMM” makbuz sayfası bulunamadı.");
  }
  const result: ReceiptRow[] = [];
  for (let row = header.row + 1; row <= header.row + 300; row += 1) {
    const at = (key: string) => text(sheet.getCell(row, header.columns.get(key) ?? 1));
    const name = at("UNVAN").slice(0, 80);
    if (!name || name.includes("@")) {
      continue;
    }
    // TC ve VKN sütunları bazı satırlarda yer değiştirmiş; hane sayısına göre ayrılır.
    const ids = [at("TC"), at("VKN")].map((value) => value.replace(/\D/g, ""));
    const fee = text(sheet.getCell(row, feeColumn));
    result.push({
      name,
      tckn: ids.find((value) => value.length === 11) ?? "",
      taxNo: ids.find((value) => value.length === 10) ?? "",
      note: fee && !/^\d+$/.test(fee) ? fee : "",
      amounts: MONTHS.flatMap((label, index) => {
        const raw = at(fold(label));
        const amount = Math.round(Number(raw) * 100);
        return raw && amount > 0 ? [{ month: `${year}-${String(index + 1).padStart(2, "0")}`, amount }] : [];
      }),
    });
  }
  return result;
}

/** "ŞİFRELER" sayfasının soldaki tablosunu okur; ilk boş satırda durur, altındaki notlar alınmaz. */
export async function readVaultSheet(file: ArrayBuffer): Promise<VaultSection[]> {
  const workbook = new ExcelJS.Workbook();
  try {
    await workbook.xlsx.load(file);
  } catch {
    throw new ImportError("Dosya açılamadı. Excel (.xlsx) dosyası seçin.");
  }
  const sheet = workbook.worksheets.find((item) => fold(item.name) === "ŞİFRELER");
  const sections: VaultSection[] = [];
  let started = false;
  for (let row = 1; sheet && row <= 300; row += 1) {
    const cell = sheet.getCell(row, 2);
    const label = text(cell);
    const value = cell.isMerged ? "" : text(sheet.getCell(row, 3));
    if (!label && !value) {
      if (started) {
        break;
      }
      continue;
    }
    started = true;
    if (cell.isMerged) {
      sections.push({ title: label, rows: [] });
      continue;
    }
    let section = sections.at(-1);
    // Numarayla giden listeden sonra gelen adlı satırlar o başlığa ait değildir.
    if (!section || (/^\d+$/.test(section.rows[0]?.label ?? "") && !/^\d*$/.test(label))) {
      section = { title: "Diğer girişler", rows: [] };
      sections.push(section);
    }
    section.rows.push({ label: label || `${section.rows.at(-1)?.label ?? ""} (devamı)`, value });
  }
  if (!sections.some((section) => section.rows.length)) {
    throw new ImportError("Bu dosyada “ŞİFRELER” sayfası bulunamadı.");
  }
  return sections;
}

export class ImportError extends Error {}
