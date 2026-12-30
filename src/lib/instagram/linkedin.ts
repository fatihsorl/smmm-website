import { turkeyDay, type Carousel } from "./carousel";

/**
 * Instagram'da çıkan kaydırmalı gönderiler LinkedIn şirket sayfasında iki günde
 * bir, kaydırılan PDF olarak paylaşılır (bkz. api/cron/linkedin).
 */
export const LINKEDIN_EVERY_DAYS = 2;
/** Instagram'da bundan önce çıkanlar artık LinkedIn'e alınmaz. */
export const LINKEDIN_MAX_AGE_DAYS = 30;
/** LinkedIn'e iletilemeyen gönderi en fazla bu kadar denenir. */
const MAX_ATTEMPTS = 3;

type Delivery = { text: string; status: string; dueAt: string | null };

const firstLine = (text: string) => text.trim().split("\n")[0].trim();
const live = ({ status }: Delivery) => status !== "error" && status !== "draft";

/** Instagram'a özgü satırı çıkarır. "No.lu" LinkedIn'de internet adresi sanılıp bağlantıya dönüyor. */
export function linkedinText(caption: string) {
  return caption
    .split("\n\n")
    .filter((paragraph) => paragraph.trim() !== "Sonra bakmak için kaydedin.")
    .join("\n\n")
    .replace(/\bNo\.lu\b/g, "Numaralı");
}

/** Son paylaşımın üzerinden iki takvim günü geçti mi? Buffer'dan elle paylaşılanlar da sayılır. */
export function linkedinDue(linkedin: Delivery[], today = turkeyDay()) {
  const days = linkedin.filter(live).flatMap(({ dueAt }) => (dueAt ? [turkeyDay(new Date(dueAt))] : []));
  const last = days.sort().at(-1);
  return !last || Date.parse(today) - Date.parse(last) >= LINKEDIN_EVERY_DAYS * 86_400_000;
}

/** Instagram'da çıkmış, süresi geçmemiş ve LinkedIn'de paylaşılmamış en yeni gönderi. */
export function pickForLinkedin(
  carousels: Carousel[],
  instagram: Delivery[],
  linkedin: Delivery[],
  today = turkeyDay(),
): Carousel | undefined {
  return instagram
    .filter(({ status, dueAt }) => status === "sent" && dueAt)
    .sort((a, b) => Date.parse(b.dueAt!) - Date.parse(a.dueAt!))
    .map(({ text }) => carousels.find(({ caption }) => firstLine(caption) === firstLine(text)))
    .find((item) => {
      if (!item?.approved || (item.until && item.until < today)) return false;
      const title = firstLine(linkedinText(item.caption));
      const earlier = linkedin.filter(({ text, status }) => status !== "draft" && firstLine(text) === title);
      return earlier.length < MAX_ATTEMPTS && !earlier.some(live);
    });
}

/** JPEG'leri her sayfada bir görsel olacak şekilde PDF'e koyar; görseller yeniden sıkıştırılmaz. */
export function jpegsToPdf(jpegs: Buffer[], { width, height }: { width: number; height: number }, title: string) {
  const parts: Buffer[] = [];
  const offsets: number[] = [];
  let size = 0;
  const write = (data: string | Buffer) => {
    const bytes = typeof data === "string" ? Buffer.from(data, "latin1") : data;
    parts.push(bytes);
    size += bytes.length;
  };
  const object = (id: number, body: string, stream?: Buffer) => {
    offsets[id] = size;
    write(`${id} 0 obj\n${body}\n`);
    if (stream) {
      write("stream\n");
      write(stream);
      write("\nendstream\n");
    }
    write("endobj\n");
  };

  // 1: katalog, 2: sayfa listesi, 3: başlık; sonra her sayfa için üç nesne.
  const page = (index: number) => 4 + index * 3;
  const titleHex = Buffer.from(`\uFEFF${title}`, "utf16le").swap16().toString("hex");
  write("%PDF-1.4\n%\xE2\xE3\xCF\xD3\n");
  object(1, "<< /Type /Catalog /Pages 2 0 R >>");
  object(2, `<< /Type /Pages /Count ${jpegs.length} /Kids [${jpegs.map((_, i) => `${page(i)} 0 R`).join(" ")}] >>`);
  object(3, `<< /Title <${titleHex}> >>`);
  jpegs.forEach((jpeg, i) => {
    const id = page(i);
    const draw = Buffer.from(`q ${width} 0 0 ${height} 0 0 cm /Im Do Q`);
    object(id, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${width} ${height}] /Resources << /XObject << /Im ${id + 2} 0 R >> >> /Contents ${id + 1} 0 R >>`);
    object(id + 1, `<< /Length ${draw.length} >>`, draw);
    object(
      id + 2,
      `<< /Type /XObject /Subtype /Image /Width ${width} /Height ${height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>`,
      jpeg,
    );
  });

  const xref = size;
  write(`xref\n0 ${offsets.length}\n0000000000 65535 f \n`);
  for (const offset of offsets.slice(1)) write(`${String(offset).padStart(10, "0")} 00000 n \n`);
  write(`trailer\n<< /Size ${offsets.length} /Root 1 0 R /Info 3 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  return Buffer.concat(parts);
}
