import { randomUUID } from "node:crypto";
import {
  DEFAULT_ALIS_TURU,
  DEFAULT_GIDER_ALT_TURU,
  DEFAULT_GIDER_KAYIT_TURU,
  KDV_ORANLARI,
} from "@/data/okc-lookups";
import type { InvoiceRow } from "@/lib/invoice-types";
import { isMissingTaxId, isValidTaxId, mayBeCutTckn, UNKNOWN_TAX_ID } from "@/lib/tax-id";
import { resolveVergiDairesiKodu } from "@/lib/vergi-dairesi";

const EXTRACT_PROMPT = `Sen Türkiye'de mali müşavirler için fatura / ÖKC (yazar kasa) fişi okuyan bir asistanısın.
Görüntüdeki veya PDF'teki belgeden GİB İşletme Defteri "ÖKC Fişi Gider" Excel satırlarını çıkar.

Kurallar:
- Sadece gördüğün bilgileri yaz. Uydurma.
- Bir fotoğrafta veya PDF'te birden fazla fiş / fatura varsa HER BELGE için ayrı satır üret. Hiçbirini atlama.
- PDF ise TÜM sayfaları oku. Sayfa atlama. Her sayfadaki her belge ayrı satır olsun.
- Sayfadaki fişleri tek tek say. Kaç ayrı fiş / fatura görüyorsan o kadar satır üret. Küçük, soluk, kesik veya köşedeki fişleri de yaz.
- Aynı satıcı / benzer tutar olsa bile fiziksel olarak ayrı fiş ise ayrı satır üret. Birleştirme.
- Tarihleri YYYY-MM-DD formatında ver.
- Tutarları nokta ondalıklı sayı olarak ver (ör. 1250.50). Binlik ayırıcı kullanma.
- Satıcının VKN'si (10 hane) veya TCKN'si (11 hane) neredeyse her fişin başlığında, vergi dairesi adının yanında ya da hemen altındadır: "ALEMDAĞ VD:332 154 8497", "ÜMRANİYE V.D 27680337196", "SARIGAZİ VERGİ DAİRESİ MÜD. 4960549479".
- Önce bu satırı vergiSatiri alanına gördüğün gibi harfi harfine yaz, sonra içindeki numarayı boşluksuz ve noktasız olarak tcknVkn alanına yaz. Her fiş için bu satırı ayrı ayrı ara. Rakamlar soluk olsa bile en olası okumayı yaz ve notes alanında belirt. 0 veya 1 ile doldurma.
- İşyeri no, terminal no, telefon, MERSİS, sicil no ve "Müşteri VKN/TCKN" satıcının vergi numarası DEĞİLDİR.
- Şirket unvanlarını ikiye böl: adiUnvanDevami alanına sondaki ticari unvan ekini ("A.Ş.", "LTD. ŞTİ.", "ANONİM ŞİRKETİ", "LİMİTED ŞİRKETİ") VE onunla birlikte gelen genel iş kolu kelimelerini ("TİCARET", "SANAYİ", "PAZARLAMA", "İNŞAAT", "GIDA", "TEKSTİL" vb.) yaz. soyadiUnvan alanına markanın kendine özgü/asıl adını yaz.
  Örnek: "MİGROS TİCARET A.Ş." -> soyadiUnvan: "MİGROS", adiUnvanDevami: "TİCARET A.Ş.".
  Örnek: "BİM BİRLEŞİK MAĞAZALAR A.Ş." -> soyadiUnvan: "BİM BİRLEŞİK MAĞAZALAR", adiUnvanDevami: "A.Ş." ("BİRLEŞİK MAĞAZALAR" markanın kendi adının parçasıdır, genel iş kolu kelimesi değildir, bu yüzden ayrılmaz).
  Şahıs isimlerinde SOYADINI (genelde son kelime) soyadiUnvan alanına, ADINI (genelde ilk kelime/kelimeler) adiUnvanDevami alanına yaz.
  Örnek: "Asım Başaran" -> soyadiUnvan: "Başaran", adiUnvanDevami: "Asım".
  Örnek: "Ali Veli Yılmaz" -> soyadiUnvan: "Yılmaz", adiUnvanDevami: "Ali Veli".
  Fişte hem tabela adı hem şahıs adı varsa (ör. "KARDELEN DONDURMA / MEHMET ÇÖL") unvan alanlarına yalnızca şahsın adını, aciklama alanına tabela adını yaz: soyadiUnvan: "ÇÖL", adiUnvanDevami: "MEHMET".
- Bir belgede birden fazla KDV oranı varsa HER ORAN için ayrı satır üret (aynı fiş no / tarih / VKN).
- Fişin altında "KDV Oranı / KDV Dahil Tutar / KDV" ya da "KDV / MATRAH / KDV TUTAR" tablosu varsa tutarları kalemleri toplayarak değil, doğrudan o tablodan al.
- belgeToplami alanına fişte yazan genel toplamı (TOPLAM / TOP / ödenecek tutar) yaz; aynı fişin tüm satırlarında aynı olsun. Satırların kdvDahilToplam toplamı buna eşit olmalı; değilse tutarları yeniden oku.
- kdvOrani yalnızca 0, 1, 10 veya 20 olabilir.
- tutarKdvHaric KDV hariç matrahtır. Belgede sadece KDV dahil toplam varsa: matrah = toplam / (1 + kdvOrani/100).
- vergiDairesiKodu alanına belgede yazan vergi dairesi adını AYNEN yaz (ör. "Kadıköy Vergi Dairesi", "Üsküdar V.D."). Kod numarası uydurma, biz adını koddan eşleştireceğiz.
- ÖKC / perakende satış fişi için aciklama: "ÖKC Fişi" + kısa satıcı adı.
- e-Arşiv / e-Fatura için aciklama: "Fatura" + fatura no veya satıcı.
- notes alanına yalnızca gerçekten okuyamadığın veya emin olmadığın bir şey varsa yaz; açıklama ya da özet yazma, yoksa boş bırak.
- odemeTuru, stopaj, tevkifat, sabit kıymet, finansal kiralama normal fişlerde boş bırak.

Yalnızca JSON döndür:
{
  "documentType": "okc_fisi" | "e_arsiv" | "e_fatura" | "unknown",
  "rows": [
    {
      "belgeTarihi": "YYYY-MM-DD",
      "fisNo": "",
      "vergiSatiri": "",
      "tcknVkn": "",
      "soyadiUnvan": "",
      "adiUnvanDevami": "",
      "vergiDairesiKodu": "",
      "adres": "",
      "kdvOrani": 20,
      "tutarKdvHaric": 0,
      "kdvTutari": 0,
      "kdvDahilToplam": 0,
      "belgeToplami": 0,
      "plakaNo": "",
      "aciklama": "",
      "confidence": 0.0,
      "notes": ""
    }
  ]
}`;

type ModelRow = {
  belgeTarihi?: string;
  fisNo?: string;
  vergiSatiri?: string;
  tcknVkn?: string;
  soyadiUnvan?: string;
  adiUnvanDevami?: string;
  vergiDairesiKodu?: string;
  adres?: string;
  kdvOrani?: number | string;
  tutarKdvHaric?: number | string;
  kdvTutari?: number | string;
  kdvDahilToplam?: number | string;
  belgeToplami?: number | string;
  plakaNo?: string;
  aciklama?: string;
  confidence?: number;
  notes?: string;
};

type ModelResponse = {
  documentType?: string;
  rows?: ModelRow[];
};

export type UploadedInvoice = {
  filename: string;
  mimeType: string;
  bytes: Buffer;
};

function todayIso() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function parseNumber(value: number | string | undefined): number | null {
  if (value === undefined || value === null || value === "") {
    return null;
  }
  if (typeof value === "number" && Number.isFinite(value)) {
    return Math.round(value * 100) / 100;
  }
  const normalized = String(value)
    .replace(/\s/g, "")
    .replace(/₺/g, "")
    .replace("TL", "")
    .replace("TRY", "");
  const compact = normalized.includes(",")
    ? normalized.replace(/\./g, "").replace(",", ".")
    : normalized;
  const parsed = Number(compact);
  return Number.isFinite(parsed) ? Math.round(parsed * 100) / 100 : null;
}

function normalizeDate(value: string | undefined) {
  if (!value) {
    return "";
  }
  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(value.trim());
  if (iso) {
    return `${iso[1]}-${iso[2]}-${iso[3]}`;
  }
  const tr = /^(\d{1,2})[./](\d{1,2})[./](\d{2,4})$/.exec(value.trim());
  if (tr) {
    const day = tr[1].padStart(2, "0");
    const month = tr[2].padStart(2, "0");
    const year = tr[3].length === 2 ? `20${tr[3]}` : tr[3];
    return `${year}-${month}-${day}`;
  }
  return "";
}

function taxIdFromLine(line: string) {
  const groups = line.match(/\d(?:[ .]?\d)*/g) ?? [];
  return groups.map((group) => group.replace(/\D/g, "")).find(isValidTaxId);
}

function normalizeTaxId(value: string | undefined, line = "") {
  const digits = (value ?? "").replace(/\D/g, "");
  if (!isValidTaxId(digits)) {
    const fromLine = taxIdFromLine(line);
    if (fromLine) {
      return fromLine;
    }
  }
  if ((digits.length === 10 || digits.length === 11) && !isMissingTaxId(digits)) {
    return digits;
  }
  return UNKNOWN_TAX_ID;
}

function normalizeVatRate(value: number | string | undefined): number | null {
  const parsed = parseNumber(value);
  if (parsed === null) {
    return null;
  }
  const rate = parsed <= 1 && parsed > 0 && parsed !== 1 ? Math.round(parsed * 100) : parsed;
  return (KDV_ORANLARI as readonly number[]).includes(rate) ? rate : null;
}

function round2(value: number) {
  return Math.round(value * 100) / 100;
}

function toInvoiceRows(sourceFile: string, payload: ModelResponse): InvoiceRow[] {
  const sourceRows = payload.rows?.length ? payload.rows : [{}];
  const today = todayIso();
  const receiptOf = (row: ModelRow) =>
    [row.fisNo, row.belgeTarihi, row.belgeToplami].map((part) => String(part ?? "")).join("|");
  const receiptSums = new Map<string, number>();
  for (const row of sourceRows) {
    const key = receiptOf(row);
    receiptSums.set(key, (receiptSums.get(key) ?? 0) + (parseNumber(row.kdvDahilToplam) ?? 0));
  }

  return sourceRows.map((row) => {
    const kdvOrani = normalizeVatRate(row.kdvOrani);
    let tutarKdvHaric = parseNumber(row.tutarKdvHaric);
    let kdvDahilToplam = parseNumber(row.kdvDahilToplam);
    let kdvTutari = parseNumber(row.kdvTutari);

    if (tutarKdvHaric === null && kdvDahilToplam !== null && kdvOrani !== null) {
      tutarKdvHaric = round2(kdvDahilToplam / (1 + kdvOrani / 100));
    }
    if (kdvTutari === null && tutarKdvHaric !== null && kdvOrani !== null) {
      kdvTutari = round2(tutarKdvHaric * (kdvOrani / 100));
    }
    if (kdvDahilToplam === null && tutarKdvHaric !== null && kdvTutari !== null) {
      kdvDahilToplam = round2(tutarKdvHaric + kdvTutari);
    }

    const belgeTarihi = normalizeDate(row.belgeTarihi) || today;

    const vergiDairesiRaw = (row.vergiDairesiKodu ?? "").toString().trim();
    const vergiDairesiMatch = resolveVergiDairesiKodu(vergiDairesiRaw);
    const notes: string[] = [];
    if ((row.notes ?? "").toString().trim()) {
      notes.push((row.notes ?? "").toString().trim());
    }
    const receiptTotal = parseNumber(row.belgeToplami);
    const rowsTotal = receiptSums.get(receiptOf(row)) ?? 0;
    if (receiptTotal && rowsTotal && Math.abs(receiptTotal - rowsTotal) > 0.05) {
      notes.push(
        `Tutar tutmuyor: satırlar ${rowsTotal.toFixed(2)}, fiş toplamı ${receiptTotal.toFixed(2)} - kontrol edin`,
      );
    }
    if (vergiDairesiRaw && !vergiDairesiMatch.kod) {
      notes.push(`Vergi dairesi kodu bulunamadı: "${vergiDairesiRaw}" - lütfen kodu elle girin.`);
    }

    return {
      id: randomUUID(),
      sourceFile,
      deftereKayitTarihi: belgeTarihi,
      belgeTarihi,
      fisNo: (row.fisNo ?? "").toString().trim(),
      tcknVkn: normalizeTaxId(String(row.tcknVkn ?? ""), String(row.vergiSatiri ?? "")),
      soyadiUnvan: (row.soyadiUnvan ?? "").toString().trim(),
      adiUnvanDevami: (row.adiUnvanDevami ?? "").toString().trim(),
      vergiDairesi: vergiDairesiMatch.kod ?? "",
      adres: (row.adres ?? "").toString().trim(),
      alisTuru: DEFAULT_ALIS_TURU,
      giderKayitTuru: DEFAULT_GIDER_KAYIT_TURU,
      giderKayitAltTuru: DEFAULT_GIDER_ALT_TURU,
      kdvSizIslem: "Yoktur",
      kdvOrani,
      faaliyetKodu: "",
      tutarKdvHaric,
      kdvTutari,
      kdvDahilToplam,
      gercekDeger: kdvDahilToplam === null ? "" : String(kdvDahilToplam),
      donemsellikIlkesi: "Yoktur",
      stopaj: "",
      stopajTutari: null,
      kdvTevkifati: kdvTutari === null ? "" : String(kdvTutari),
      sorumluKdv: "",
      kdvTevkifatMatrah: null,
      sabitKiymetKodu: "",
      sabitKiymetAdi: "",
      plakaNo: (row.plakaNo ?? "").toString().trim().toUpperCase(),
      finansalKiralama: "",
      odemeTuru: "",
      aciklama: (row.aciklama ?? "").toString().trim() || "ÖKC Fişi",
      confidence: typeof row.confidence === "number" ? row.confidence : 0.5,
      notes: notes.join(" · "),
    };
  });
}

function parseJsonPayload(text: string): ModelResponse {
  const trimmed = text.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/);
  const raw = (fenced ? fenced[1] : trimmed).trim();
  try {
    return JSON.parse(raw) as ModelResponse;
  } catch {
    const start = raw.indexOf("{");
    const end = raw.lastIndexOf("}");
    if (start >= 0 && end > start) {
      return JSON.parse(raw.slice(start, end + 1)) as ModelResponse;
    }
    throw new Error("Model geçersiz JSON döndü.");
  }
}

function candidateText(raw: string) {
  const data = JSON.parse(raw) as {
    candidates?: Array<{
      finishReason?: string;
      content?: { parts?: Array<{ text?: string }> };
    }>;
  };
  const candidate = data.candidates?.[0];
  const text =
    candidate?.content?.parts?.map((part) => part.text ?? "").join("").trim() ??
    "";
  return { text, finishReason: candidate?.finishReason ?? "" };
}

function geminiErrorMessage(status: number, body: string) {
  try {
    const parsed = JSON.parse(body) as { error?: { message?: string } };
    if (parsed.error?.message) {
      return parsed.error.message;
    }
  } catch {
    // keep fallback
  }
  return body.slice(0, 180) || `HTTP ${status}`;
}

async function sleep(ms: number) {
  await new Promise((resolve) => setTimeout(resolve, ms));
}

const RECHECK_DEADLINE_MS = 30000;

/** VKN'si eksik ya da kontrol hanesi tutmayan fişler için aynı görüntüye yalnızca VKN'yi sorar. */
async function recheckTaxIds(
  file: UploadedInvoice,
  rows: InvoiceRow[],
  model: string,
  key: string,
): Promise<InvoiceRow[]> {
  const suspects = rows.filter(
    (row) => !isValidTaxId(row.tcknVkn) || mayBeCutTckn(row),
  );
  if (suspects.length === 0) {
    return rows;
  }

  const list = suspects.map((row, index) => ({
    sira: index,
    satici: `${row.soyadiUnvan} ${row.adiUnvanDevami} ${row.aciklama}`.trim(),
    fisNo: row.fisNo,
    tarih: row.belgeTarihi,
    toplam: row.kdvDahilToplam,
  }));
  const prompt = `Görüntüdeki şu fişlerin SATICI vergi numarasını oku: ${JSON.stringify(list)}
Numara fişin başlığında, vergi dairesi adının ("... VD", "... V.D.", "VERGİ DAİRESİ") yanında veya altındadır; VKN 10, TCKN 11 hanedir, boşluklu yazılmış olabilir.
Her fiş için vergi dairesi satırını harfi harfine yaz, sonra numarayı rakam rakam dikkatle ver. İşyeri no, terminal no, telefon ve müşteri numarasını yazma.
Yalnızca JSON döndür: {"rows":[{"sira":0,"vergiSatiri":"","tcknVkn":""}]}`;

  try {
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${key}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [
            {
              parts: [
                { text: prompt },
                {
                  inlineData: {
                    mimeType: file.mimeType,
                    data: file.bytes.toString("base64"),
                  },
                },
              ],
            },
          ],
          generationConfig: { responseMimeType: "application/json" },
        }),
        signal: AbortSignal.timeout(20000),
      },
    );
    if (!response.ok) {
      return rows;
    }
    const { text } = candidateText(await response.text());
    const answers = (parseJsonPayload(text).rows ?? []) as Array<ModelRow & { sira?: number }>;
    const found = new Map<string, string>();
    for (const answer of answers) {
      const row = suspects[Number(answer.sira)];
      const taxId = normalizeTaxId(
        String(answer.tcknVkn ?? ""),
        String(answer.vergiSatiri ?? ""),
      );
      if (row && isValidTaxId(taxId)) {
        found.set(row.id, taxId);
      }
    }
    return rows.map((row) =>
      found.has(row.id) ? { ...row, tcknVkn: found.get(row.id) as string } : row,
    );
  } catch {
    return rows;
  }
}

async function extractWithGemini(file: UploadedInvoice): Promise<InvoiceRow[]> {
  const key = process.env.GEMINI_API_KEY;
  if (!key) {
    throw new Error("GEMINI_API_KEY tanımlı değil.");
  }

  const envModel = process.env.GEMINI_MODEL?.trim();
  const staleModel = envModel && /1\.5|2\.0|2\.5/.test(envModel);
  const models = [
    staleModel ? undefined : envModel,
    "gemini-3.5-flash-lite",
    "gemini-3.5-flash",
    "gemini-3.6-flash",
  ].filter(
    (model, index, list): model is string =>
      Boolean(model) && list.indexOf(model) === index,
  );

  // İlk model yoğunluktan sık 503 döndüğü için bir kez daha denenir.
  const attempts = [models[0], ...models].map((model) => ({
    model,
    generationConfig: { responseMimeType: "application/json" },
  }));
  const startedAt = Date.now();

  let lastError = "Gemini yanıt vermedi.";
  let timedOut = false;

  for (const attempt of attempts.slice(0, 4)) {
    let response: Response;
    try {
      response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${attempt.model}:generateContent?key=${key}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: [
              {
                parts: [
                  { text: EXTRACT_PROMPT },
                  {
                    inlineData: {
                      mimeType: file.mimeType,
                      data: file.bytes.toString("base64"),
                    },
                  },
                ],
              },
            ],
            generationConfig: attempt.generationConfig,
          }),
          signal: AbortSignal.timeout(28000),
        },
      );
    } catch {
      lastError = `Gemini (${attempt.model}) zaman aşımı veya bağlantı hatası.`;
      if (timedOut) {
        break;
      }
      timedOut = true;
      await sleep(700);
      continue;
    }

    const raw = await response.text();

    if (response.status === 503 || response.status === 429) {
      lastError = `Gemini (${attempt.model}): ${geminiErrorMessage(response.status, raw)}`;
      await sleep(600);
      continue;
    }

    if (!response.ok) {
      lastError = `Gemini (${attempt.model}): ${geminiErrorMessage(response.status, raw)}`;
      continue;
    }

    try {
      const { text, finishReason } = candidateText(raw);
      if (!text) {
        lastError = `Gemini (${attempt.model}) boş yanıt${finishReason ? ` (${finishReason})` : ""}.`;
        continue;
      }
      const rows = toInvoiceRows(file.filename, parseJsonPayload(text));
      return Date.now() - startedAt < RECHECK_DEADLINE_MS
        ? await recheckTaxIds(file, rows, attempt.model, key)
        : rows;
    } catch (error) {
      lastError =
        error instanceof Error
          ? `Gemini (${attempt.model}): ${error.message}`
          : `Gemini (${attempt.model}) yanıtı işlenemedi.`;
    }
  }

  throw new Error(lastError);
}

async function extractWithOpenAI(file: UploadedInvoice): Promise<InvoiceRow[]> {
  const key = process.env.OPENAI_API_KEY;
  if (!key) {
    throw new Error("OPENAI_API_KEY tanımlı değil.");
  }

  const response = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: process.env.OPENAI_VISION_MODEL || "gpt-4o",
      temperature: 0.1,
      response_format: { type: "json_object" },
      messages: [
        {
          role: "user",
          content: [
            { type: "text", text: EXTRACT_PROMPT },
            {
              type: "image_url",
              image_url: {
                url: `data:${file.mimeType};base64,${file.bytes.toString("base64")}`,
              },
            },
          ],
        },
      ],
    }),
  });

  if (!response.ok) {
    throw new Error(`OpenAI: ${response.status}`);
  }

  const data = (await response.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const text = data.choices?.[0]?.message?.content ?? "";
  if (!text) {
    throw new Error("OpenAI boş yanıt döndü.");
  }

  return toInvoiceRows(file.filename, parseJsonPayload(text));
}

export async function extractInvoiceRows(file: UploadedInvoice): Promise<InvoiceRow[]> {
  const isPdf = file.mimeType === "application/pdf";
  if (process.env.GEMINI_API_KEY) {
    return extractWithGemini(file);
  }
  if (process.env.OPENAI_API_KEY) {
    if (isPdf) {
      throw new Error("PDF okuma için GEMINI_API_KEY gerekir.");
    }
    return extractWithOpenAI(file);
  }
  throw new Error("Görüntü okuma için GEMINI_API_KEY veya OPENAI_API_KEY tanımlayın.");
}

export async function extractInvoiceBatch(files: UploadedInvoice[]) {
  const results: InvoiceRow[] = [];
  const errors: Array<{ filename: string; message: string }> = [];
  let index = 0;
  const concurrency = 1;

  async function worker() {
    while (index < files.length) {
      const current = files[index++];
      try {
        const rows = await extractInvoiceRows(current);
        results.push(...rows);
      } catch (error) {
        errors.push({
          filename: current.filename,
          message: error instanceof Error ? error.message : "Okuma başarısız.",
        });
      }
    }
  }

  await Promise.all(Array.from({ length: concurrency }, () => worker()));
  return { rows: results, errors };
}
