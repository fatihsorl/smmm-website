export type InvoiceRow = {
  id: string;
  sourceFile: string;
  deftereKayitTarihi: string;
  belgeTarihi: string;
  fisNo: string;
  tcknVkn: string;
  soyadiUnvan: string;
  adiUnvanDevami: string;
  vergiDairesi: string;
  adres: string;
  alisTuru: string;
  giderKayitTuru: string;
  giderKayitAltTuru: string;
  kdvSizIslem: string;
  kdvOrani: number | null;
  faaliyetKodu: string;
  tutarKdvHaric: number | null;
  kdvTutari: number | null;
  kdvDahilToplam: number | null;
  gercekDeger: string;
  donemsellikIlkesi: string;
  stopaj: string;
  stopajTutari: number | null;
  kdvTevkifati: string;
  sorumluKdv: string;
  kdvTevkifatMatrah: number | null;
  sabitKiymetKodu: string;
  sabitKiymetAdi: string;
  plakaNo: string;
  finansalKiralama: string;
  odemeTuru: string;
  aciklama: string;
  confidence: number;
  /** Kontrol gerektiren uyarılar. */
  notes: string;
  /** Bilgi amaçlı notlar; uyarı sayılmaz. */
  info: string;
};

/**
 * Aktarılan sistem uzun belge numaralarını (ör. T112026046610259) kabul etmiyor;
 * bunların yalnızca son 4 rakamı yazılır. Normal fiş numaraları aynen kalır.
 */
export function shortReceiptNo(value: string) {
  const text = value.trim();
  const digits = text.replace(/\D/g, "");
  const isLong = text.length > 5 || /\p{L}/u.test(text);
  return isLong && digits ? digits.slice(-4) : text;
}

export type ExtractedDocument = {
  documentType: "okc_fisi" | "e_arsiv" | "e_fatura" | "unknown";
  rows: InvoiceRow[];
};
