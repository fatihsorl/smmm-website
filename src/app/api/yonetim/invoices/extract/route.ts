import { NextResponse } from "next/server";
import { query, withOwner, type Office } from "@/lib/office/server";
import { extractInvoiceBatch, type UploadedInvoice } from "@/lib/invoice-extract";
import { isoDay } from "@/lib/tax-calendar";

export const runtime = "nodejs";
export const maxDuration = 60;

const ALLOWED_TYPES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
  "image/heic",
  "image/heif",
  "application/pdf",
]);

const MAX_FILES = 20;
const MAX_FILE_BYTES = 12 * 1024 * 1024;

function mimeFromName(filename: string, fallback: string) {
  const ext = filename.split(".").pop()?.toLowerCase();
  if (ext === "jpg" || ext === "jpeg") return "image/jpeg";
  if (ext === "png") return "image/png";
  if (ext === "webp") return "image/webp";
  if (ext === "heic") return "image/heic";
  if (ext === "heif") return "image/heif";
  if (ext === "pdf") return "application/pdf";
  return fallback;
}

export const POST = (request: Request) => withOwner(request, (office) => handle(request, office));

/** Fiş okuma ücretli olduğu için ofisin aylık sınırından düşer; sınır aşılacaksa hiç okunmaz. */
async function takeFiles({ id, receiptLimit }: Office, count: number) {
  const month = isoDay(new Date()).slice(0, 7);
  const limit = receiptLimit ?? 2_000_000_000;
  const rows = await query`
    insert into office_usage (office_id, month, files)
    select ${id}::uuid, ${month}, ${count}::int where ${count}::int <= ${limit}::int
    on conflict (office_id, month) do update set files = office_usage.files + excluded.files
      where office_usage.files + excluded.files <= ${limit}::int
    returning 1`;
  return rows.length > 0;
}

async function handle(request: Request, office: Office) {
  const formData = await request.formData();
  const files = formData.getAll("files");
  if (files.length === 0) {
    return NextResponse.json({ message: "Fatura görseli veya PDF yükleyin." }, { status: 400 });
  }
  if (files.length > MAX_FILES) {
    return NextResponse.json(
      { message: `En fazla ${MAX_FILES} görsel yükleyebilirsiniz.` },
      { status: 400 },
    );
  }

  const uploaded: UploadedInvoice[] = [];

  for (const entry of files) {
    if (!(entry instanceof File)) {
      continue;
    }
    const mimeType = mimeFromName(entry.name, entry.type);
    if (!ALLOWED_TYPES.has(mimeType)) {
      return NextResponse.json(
        { message: `${entry.name} desteklenmiyor. JPG, PNG, WEBP, HEIC veya PDF kullanın.` },
        { status: 400 },
      );
    }
    if (entry.size > MAX_FILE_BYTES) {
      return NextResponse.json(
        { message: `${entry.name} çok büyük. Dosyayı 12 MB altında tutun.` },
        { status: 400 },
      );
    }
    uploaded.push({
      filename: entry.name,
      mimeType: mimeType === "image/jpg" ? "image/jpeg" : mimeType,
      bytes: Buffer.from(await entry.arrayBuffer()),
    });
  }

  if (uploaded.length === 0) {
    return NextResponse.json({ message: "Geçerli dosya bulunamadı." }, { status: 400 });
  }

  if (!(await takeFiles(office, uploaded.length))) {
    return NextResponse.json(
      { message: `Bu ayki ${office.receiptLimit} fişlik sınırınız doldu. Artırmak için Soral Danışmanlık'a yazın.` },
      { status: 429 },
    );
  }

  try {
    const result = await extractInvoiceBatch(uploaded);
    return NextResponse.json(result);
  } catch (error) {
    console.error("Invoice extract error:", error);
    return NextResponse.json(
      { message: error instanceof Error ? error.message : "Faturalar okunamadı." },
      { status: 500 },
    );
  }
}
