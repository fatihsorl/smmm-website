import { VERGI_DAIRELERI } from "@/data/vergi-daireleri";

const SUFFIX_PATTERN =
  /(?<!\p{L})(VERGİ DAİRESİ BAŞKANLIĞI|VERGİ DAİRESİ MÜDÜRLÜĞÜ|VERGİ DAİRESİ MÜD|MALMÜDÜRLÜĞÜ|VERGİ DAİRESİ|V\.?\s?D\.?M?)(?!\p{L})/gu;

function normalize(value: string) {
  return value
    .toLocaleUpperCase("tr-TR")
    .replace(/[^A-ZÇĞİÖŞÜ0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function shortForm(value: string) {
  const upper = value.toLocaleUpperCase("tr-TR").replace(SUFFIX_PATTERN, " ");
  return normalize(upper);
}

const ASCII_FOLD_MAP: Record<string, string> = {
  Ç: "C",
  Ğ: "G",
  İ: "I",
  I: "I",
  Ö: "O",
  Ş: "S",
  Ü: "U",
};

function foldAscii(value: string) {
  return value.replace(/[ÇĞİÖŞÜ]/g, (ch) => ASCII_FOLD_MAP[ch] ?? ch);
}

type Entry = { kod: string; ad: string; full: string; short: string; ascii: string };

let index: Entry[] | null = null;

function buildIndex(): Entry[] {
  if (!index) {
    index = VERGI_DAIRELERI.map((item) => {
      const short = shortForm(item.ad);
      return {
        kod: item.kod,
        ad: item.ad,
        full: normalize(item.ad),
        short,
        ascii: foldAscii(short),
      };
    });
  }
  return index;
}

function editDistance(a: string, b: string) {
  let previous = Array.from({ length: b.length + 1 }, (_, index) => index);
  for (let i = 1; i <= a.length; i += 1) {
    const current = [i];
    for (let j = 1; j <= b.length; j += 1) {
      current[j] = Math.min(
        previous[j] + 1,
        current[j - 1] + 1,
        previous[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
    }
    previous = current;
  }
  return previous[b.length];
}

/** "SARIGAZl", "ALEMDAG" gibi bir iki harfi yanlış okunan adlar; tek yakın aday yoksa null. */
function closestEntry(entries: Entry[], inputAscii: string) {
  if (inputAscii.length < 5) {
    return null;
  }
  const limit = inputAscii.length >= 8 ? 2 : 1;
  const close = entries
    .map((entry) => ({ entry, distance: editDistance(entry.ascii, inputAscii) }))
    .filter((item) => item.distance <= limit)
    .sort((a, b) => a.distance - b.distance);
  return close.length === 1 || (close.length > 1 && close[0].distance < close[1].distance)
    ? close[0].entry
    : null;
}

const CODE_PATTERN = /^\d{6}$/;

export type VergiDairesiMatch = {
  kod: string | null;
  matchedAd: string | null;
};

/**
 * OCR'dan gelen serbest metin (vergi dairesi adı ya da kodu) için resmi kod bulur.
 * Tam eşleşme yoksa kısaltılmış/parçalı eşleşmeye düşer; hiçbiri tutmazsa null döner.
 */
export function resolveVergiDairesiKodu(raw: string): VergiDairesiMatch {
  // Fişlerde "B.MÜKELLEFLER V.D.", "A.KURUMLARI V.D." diye kısaltılıyor.
  const trimmed = raw
    .trim()
    .replace(/^B[. ]+(?=M[ÜU]KELLEF)/i, "BÜYÜK ")
    .replace(/^A[. ]+KURUMLARI?(?!\p{L})/iu, "ANADOLU KURUMLAR")
    .replace(/^B[. ]+KURUMLARI?(?!\p{L})/iu, "BOĞAZİÇİ KURUMLAR")
    .replace(/^M[. ]+KURUMLARI?(?!\p{L})/iu, "MARMARA KURUMLAR");
  if (!trimmed) {
    return { kod: null, matchedAd: null };
  }

  if (CODE_PATTERN.test(trimmed)) {
    return { kod: trimmed, matchedAd: null };
  }

  const entries = buildIndex();
  const inputFull = normalize(trimmed);
  const inputShort = shortForm(trimmed);
  const inputAscii = foldAscii(inputShort);

  if (!inputShort) {
    return { kod: null, matchedAd: null };
  }

  const exactFull = entries.find((entry) => entry.full === inputFull);
  if (exactFull) {
    return { kod: exactFull.kod, matchedAd: exactFull.ad };
  }

  // Aynı ad birden fazla ilde olabilir (ör. Gölbaşı); o zaman tahmin edilmez.
  for (const exact of [
    entries.filter((entry) => entry.short === inputShort),
    entries.filter((entry) => entry.ascii === inputAscii),
  ]) {
    if (exact.length === 1) {
      return { kod: exact[0].kod, matchedAd: exact[0].ad };
    }
    if (exact.length > 1) {
      return { kod: null, matchedAd: null };
    }
  }

  const partial = entries
    .filter((entry) => entry.short.includes(inputShort) || inputShort.includes(entry.short))
    .sort((a, b) => Math.abs(a.short.length - inputShort.length) - Math.abs(b.short.length - inputShort.length));

  if (partial.length === 1) {
    return { kod: partial[0].kod, matchedAd: partial[0].ad };
  }

  const partialAscii = entries
    .filter((entry) => entry.ascii.includes(inputAscii) || inputAscii.includes(entry.ascii))
    .sort((a, b) => Math.abs(a.ascii.length - inputAscii.length) - Math.abs(b.ascii.length - inputAscii.length));

  if (partialAscii.length === 1) {
    return { kod: partialAscii[0].kod, matchedAd: partialAscii[0].ad };
  }

  if (partialAscii.length === 0) {
    const closest = closestEntry(entries, inputAscii);
    if (closest) {
      return { kod: closest.kod, matchedAd: closest.ad };
    }
  }

  return { kod: null, matchedAd: null };
}
