"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  GIDER_KAYIT_ALT_TURLERI,
  GIDER_KAYIT_TURLERI,
  KDV_ORANLARI,
} from "@/data/okc-lookups";
import type { InvoiceRow } from "@/lib/invoice-types";
import {
  completeRows,
  isMissingTaxId,
  isValidTaxId,
  loadSellers,
  mayBeCutTckn,
  rememberSellers,
} from "@/lib/tax-id";
import { compressImage, isPdfFile } from "@/lib/upload-files";
import { AnimatePresence, motion } from "framer-motion";
import { FiCheckSquare, FiLock, FiRepeat, FiUpload, FiUsers } from "react-icons/fi";
import InvoiceCompareView from "@/components/admin/InvoiceCompareView";
import OfficeApp from "@/components/admin/office/OfficeApp";
import { LoginScreen, PanelLoading, PanelShell } from "@/components/panel/PanelShell";
import { Alert, Button, PageHeader, PasswordField, Spinner, StatTile } from "@/components/panel/ui";

type SessionState = {
  authenticated: boolean;
  /** Müşavirin kendi şifresiyle girildi; beyanname takibi yalnızca o zaman görünür. */
  owner: boolean;
  configured: boolean;
  visionReady: boolean;
};

type AdminView = "board" | "clients" | "upload" | "compare";

const OFFICE_ITEMS = [
  { key: "board" as const, label: "Beyannameler", icon: FiCheckSquare },
  { key: "clients" as const, label: "Mükellefler", icon: FiUsers },
];

const NAV_ITEMS = [
  { key: "upload" as const, label: "Fatura Yükle", icon: FiUpload },
  { key: "compare" as const, label: "Excel Karşılaştır", icon: FiRepeat },
];

type LocalFile = {
  id: string;
  file: File;
  previewUrl: string;
};

const money = new Intl.NumberFormat("tr-TR", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

async function readApiJson<T>(response: Response): Promise<T> {
  const text = await response.text();
  try {
    return JSON.parse(text) as T;
  } catch {
    if (response.status === 413) {
      throw new Error("Dosya çok büyük. Daha az sayfalı PDF yükleyin.");
    }
    if (response.status === 504 || response.status === 524 || response.status >= 500) {
      throw new Error(
        "Sunucu süresi doldu. PDF sayfa sayfa okunacak şekilde güncellendi; tekrar deneyin.",
      );
    }
    throw new Error("Sunucu beklenmeyen yanıt verdi. Biraz sonra tekrar deneyin.");
  }
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

type ExtractPayload = {
  rows?: InvoiceRow[];
  errors?: Array<{ filename: string; message: string }>;
  message?: string;
};

async function postExtract(files: File[]) {
  let lastError = new Error("Okuma isteği başarısız.");
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const formData = new FormData();
      for (const file of files) {
        formData.append("files", file);
      }
      const response = await fetch("/api/admin/extract", {
        method: "POST",
        body: formData,
      });
      const data = await readApiJson<ExtractPayload>(response);
      if (!response.ok) {
        throw new Error(data.message ?? "Okuma başarısız.");
      }
      if (data.errors?.length && !(data.rows?.length)) {
        throw new Error(data.errors[0].message);
      }
      return data;
    } catch (error) {
      lastError =
        error instanceof Error ? error : new Error("Bağlantı koptu. Tekrar deneniyor.");
      await sleep(900 * (attempt + 1));
    }
  }
  throw lastError;
}

function syncAmounts(row: InvoiceRow): InvoiceRow {
  if (row.tutarKdvHaric === null || row.kdvOrani === null) {
    return row;
  }
  const kdvTutari = Math.round(row.tutarKdvHaric * row.kdvOrani) / 100;
  const kdvDahilToplam =
    Math.round((row.tutarKdvHaric + kdvTutari) * 100) / 100;
  return {
    ...row,
    kdvTutari,
    kdvDahilToplam,
    gercekDeger: String(kdvDahilToplam),
    kdvTevkifati: String(kdvTutari),
    kdvSizIslem: row.kdvOrani === 0 ? "Var" : "Yoktur",
  };
}

function rowWarnings(row: InvoiceRow) {
  const warnings: string[] = [];
  const officeKnown = /^\d{6}$/.test(row.vergiDairesi.trim());
  warnings.push(
    ...row.notes
      .split(" · ")
      .filter((note) => note && !(officeKnown && note.startsWith("Vergi dairesi kodu"))),
  );
  if (!row.fisNo.trim()) {
    warnings.push("Fiş no boş");
  }
  if (isMissingTaxId(row.tcknVkn)) {
    warnings.push("VKN / TCKN okunamadı, elle girin");
  } else if (!isValidTaxId(row.tcknVkn.trim())) {
    warnings.push("VKN / TCKN hatalı görünüyor (kontrol hanesi tutmuyor)");
  } else if (mayBeCutTckn(row)) {
    warnings.push("Numara 10 haneli okundu, TCKN'nin son rakamı eksik olabilir");
  }
  if (!officeKnown && !row.notes.includes("Vergi dairesi kodu")) {
    warnings.push("Vergi dairesi kodu eksik/hatalı");
  }
  if (row.tutarKdvHaric === null) {
    warnings.push("Matrah boş");
  }
  if (
    row.tutarKdvHaric !== null &&
    row.kdvOrani !== null &&
    row.kdvDahilToplam !== null
  ) {
    const expected =
      Math.round(row.tutarKdvHaric * (1 + row.kdvOrani / 100) * 100) / 100;
    // Çok kalemli fişlerde birkaç kuruş yuvarlama farkı normaldir.
    if (Math.abs(expected - row.kdvDahilToplam) > 0.25) {
      warnings.push("KDV tutarı matrahla uyuşmuyor");
    }
  }
  if (row.confidence > 0 && row.confidence < 0.55) {
    warnings.push("Düşük okuma güveni");
  }
  return [...new Set(warnings)];
}

const DAY_MS = 86_400_000;

/** Tarihi gelecekte olan ya da diğer fişlerden çok uzakta kalan satırlar. */
function suspiciousDates(rows: InvoiceRow[]) {
  const times = rows
    .map((row) => Date.parse(row.belgeTarihi))
    .filter(Number.isFinite)
    .sort((a, b) => a - b);
  const median = times[Math.floor(times.length / 2)];
  const result = new Map<string, string>();
  for (const row of rows) {
    const time = Date.parse(row.belgeTarihi);
    if (time > Date.now()) {
      result.set(row.id, "Tarih gelecekte görünüyor");
    } else if (times.length >= 5 && Math.abs(time - median) > 90 * DAY_MS) {
      result.set(row.id, "Tarih diğer fişlerden çok uzak");
    }
  }
  return result;
}

function scrollToInvoiceRow(id: string) {
  document.getElementById(`invoice-row-${id}`)?.scrollIntoView({
    behavior: "smooth",
    block: "center",
  });
}

export default function AdminApp() {
  const inputRef = useRef<HTMLInputElement>(null);
  const [session, setSession] = useState<SessionState | null>(null);
  const [password, setPassword] = useState("");
  const [authError, setAuthError] = useState("");
  const [authBusy, setAuthBusy] = useState(false);
  const [files, setFiles] = useState<LocalFile[]>([]);
  const [rows, setRows] = useState<InvoiceRow[]>([]);
  const [extracting, setExtracting] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [status, setStatus] = useState("");
  const [statusTone, setStatusTone] = useState<"info" | "ok" | "err">("info");
  const [dragOver, setDragOver] = useState(false);
  const [failedFiles, setFailedFiles] = useState<File[]>([]);
  const [scanProgress, setScanProgress] = useState({ current: 0, total: 0 });
  const [activeView, setActiveView] = useState<AdminView>("upload");
  const [clientId, setClientId] = useState<string | null>(null);

  const refreshSession = useCallback(async () => {
    const response = await fetch("/api/admin/session", { cache: "no-store" });
    const data = (await response.json()) as SessionState;
    setSession(data);
    // Beyanname ekranı yalnızca müşavirin oturumunda açılır ve orada ilk ekrandır.
    setActiveView(data.owner ? "board" : "upload");
    setClientId(null);
  }, []);

  useEffect(() => {
    void refreshSession();
  }, [refreshSession]);

  useEffect(() => {
    return () => {
      files.forEach((item) => URL.revokeObjectURL(item.previewUrl));
    };
  }, [files]);

  const totals = useMemo(() => {
    return rows.reduce(
      (acc, row) => {
        acc.net += row.tutarKdvHaric ?? 0;
        acc.vat += row.kdvTutari ?? 0;
        acc.gross += row.kdvDahilToplam ?? 0;
        return acc;
      },
      { net: 0, vat: 0, gross: 0 },
    );
  }, [rows]);

  const warningsById = useMemo(() => {
    const dates = suspiciousDates(rows);
    return new Map(
      rows.map((row) => {
        const dateWarning = dates.get(row.id);
        return [row.id, [...rowWarnings(row), ...(dateWarning ? [dateWarning] : [])]];
      }),
    );
  }, [rows]);

  const warningRows = useMemo(
    () =>
      rows
        .map((row, index) => ({ row, index, warnings: warningsById.get(row.id) ?? [] }))
        .filter((item) => item.warnings.length > 0),
    [rows, warningsById],
  );

  async function handleLogin() {
    setAuthBusy(true);
    setAuthError("");
    try {
      const response = await fetch("/api/admin/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      const data = (await response.json()) as { message?: string };
      if (!response.ok) {
        setAuthError(data.message ?? "Giriş başarısız.");
        return;
      }
      setPassword("");
      await refreshSession();
    } catch {
      setAuthError("Bağlantı hatası.");
    } finally {
      setAuthBusy(false);
    }
  }

  async function handleLogout() {
    await fetch("/api/admin/logout", { method: "POST" });
    setFiles([]);
    setRows([]);
    setStatus("");
    await refreshSession();
  }

  function addFiles(list: FileList | File[]) {
    const incoming = Array.from(list).filter(
      (file) =>
        isPdfFile(file) ||
        file.type.startsWith("image/") ||
        /\.(jpe?g|png|webp|heic|heif)$/i.test(file.name),
    );
    setFiles((current) => {
      const next = [...current];
      for (const file of incoming) {
        if (
          next.some(
            (item) =>
              item.file.name === file.name && item.file.size === file.size,
          )
        ) {
          continue;
        }
        next.push({
          id: `${file.name}-${file.size}-${file.lastModified}`,
          file,
          previewUrl: URL.createObjectURL(file),
        });
      }
      return next.slice(0, 20);
    });
  }

  function removeFile(id: string) {
    setFiles((current) => {
      const target = current.find((item) => item.id === id);
      if (target) {
        URL.revokeObjectURL(target.previewUrl);
      }
      return current.filter((item) => item.id !== id);
    });
  }

  async function readOnePage(file: File, pageNo: number, total: number) {
    let lastError = "Okuma başarısız.";
    for (let attempt = 1; attempt <= 5; attempt += 1) {
      setScanProgress({ current: pageNo, total });
      setStatus(
        attempt === 1
          ? `${pageNo} / ${total} sayfa taranıyor...`
          : `${pageNo} / ${total} sayfa tekrar taranıyor (${attempt}/5)...`,
      );
      try {
        const data = await postExtract([file]);
        if (data.rows?.length) {
          return { rows: data.rows, error: "" };
        }
        lastError = data.errors?.[0]?.message || data.message || "Boş yanıt.";
      } catch (error) {
        lastError =
          error instanceof Error && error.message
            ? error.message
            : "Bağlantı hatası.";
      }
      await sleep(1200 * attempt);
    }
    return { rows: [] as InvoiceRow[], error: lastError };
  }

  async function runExtract(source: File[], append: boolean) {
    const collected: InvoiceRow[] = append ? [...rows] : [];
    let queue = [...source];
    let lastFailMessage = "";

    for (let pass = 1; pass <= 2 && queue.length > 0; pass += 1) {
      const nextQueue: File[] = [];
      for (let index = 0; index < queue.length; index += 1) {
        const file = queue[index];
        const pageNo = index + 1;
        const result = await readOnePage(file, pageNo, queue.length);
        if (result.rows.length) {
          collected.push(...result.rows);
          setRows([...collected]);
        } else {
          nextQueue.push(file);
          lastFailMessage = result.error;
        }
      }
      queue = nextQueue;
    }

    const completed = completeRows(collected, loadSellers());
    setRows(completed.rows);
    const filledText = completed.filled
      ? ` ${completed.filled} eksik/hatalı bilgi aynı firmanın diğer fişlerinden tamamlandı.`
      : "";

    setFailedFiles(queue);
    if (queue.length) {
      setStatusTone("err");
      setStatus(
        `${collected.length} satır okundu. ${queue.length} sayfa hâlâ eksik. ${lastFailMessage}${filledText}`,
      );
    } else {
      setStatusTone("ok");
      setStatus(`${collected.length} satır hazır.${filledText} İndirmeden önce kontrol edin.`);
    }
  }

  async function handleExtract() {
    if (files.length === 0) {
      setStatusTone("err");
      setStatus("Önce fiş, fatura görseli veya PDF ekleyin.");
      return;
    }

    setExtracting(true);
    setScanProgress({ current: 0, total: 0 });
    setStatusTone("info");
    setStatus("Resimler taranıyor...");
    setFailedFiles([]);
    try {
      const { prepareUploadFiles } = await import("@/lib/pdf-pages");
      const prepared = await prepareUploadFiles(files.map((item) => item.file));
      if (prepared.length === 0) {
        setStatusTone("err");
        setStatus("PDF sayfaları okunamadı. Dosyayı görsel olarak yüklemeyi deneyin.");
        return;
      }

      const compressed: File[] = [];
      for (const file of prepared) {
        compressed.push(await compressImage(file));
      }
      setScanProgress({ current: 0, total: compressed.length });
      await runExtract(compressed, false);
    } catch (error) {
      setStatusTone("err");
      setStatus(
        error instanceof Error && error.message
          ? error.message
          : "Okuma sırasında bağlantı hatası oluştu.",
      );
    } finally {
      setExtracting(false);
    }
  }

  async function handleRetryFailed() {
    if (failedFiles.length === 0) {
      return;
    }
    setExtracting(true);
    setScanProgress({ current: 0, total: failedFiles.length });
    setStatusTone("info");
    setStatus("Resimler taranıyor...");
    try {
      await runExtract(failedFiles, true);
    } catch (error) {
      setStatusTone("err");
      setStatus(
        error instanceof Error && error.message
          ? error.message
          : "Tekrar deneme başarısız.",
      );
    } finally {
      setExtracting(false);
    }
  }

  async function handleExport() {
    if (rows.length === 0) {
      setStatusTone("err");
      setStatus("İndirilecek satır yok.");
      return;
    }

    setExporting(true);
    setStatusTone("info");
    setStatus("Excel hazırlanıyor...");
    try {
      const response = await fetch("/api/admin/export", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rows }),
      });

      if (!response.ok) {
        const data = (await response.json()) as { message?: string };
        setStatusTone("err");
        setStatus(data.message ?? "Excel oluşturulamadı.");
        return;
      }

      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      const stamp = new Date().toISOString().slice(0, 10);
      link.href = url;
      link.download = `OKC_Gider_${stamp}.xlsx`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      setStatusTone("ok");
      rememberSellers(rows);
      setStatus("Excel indirildi.");
    } catch {
      setStatusTone("err");
      setStatus("Excel indirme hatası.");
    } finally {
      setExporting(false);
    }
  }

  function updateRow(id: string, patch: Partial<InvoiceRow>) {
    setRows((current) =>
      current.map((row) =>
        row.id === id ? syncAmounts({ ...row, ...patch }) : row,
      ),
    );
  }

  function removeRow(id: string) {
    setRows((current) => current.filter((row) => row.id !== id));
  }

  const fieldClass =
    "w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-sm outline-none transition focus:border-[#21579f] focus:ring-2 focus:ring-[#21579f]/20";

  if (!session) {
    return <PanelLoading />;
  }

  if (!session.authenticated) {
    return (
      <LoginScreen
        subtitle="Müşavir paneli"
        eyebrow="Mali müşavir paneli"
        title="Beyannameler ve fişler tek panelde"
        description="Hangi ay hangi beyanname verilecek görün, fişleri Excel’e aktarın."
        formDescription="Devam etmek için panel şifrenizi yazın."
        error={session.configured ? authError : "Sunucuda ADMIN_PASSWORD tanımlı değil."}
        busy={authBusy}
        disabled={!session.configured}
        onSubmit={() => void handleLogin()}
      >
        <PasswordField
          label="Şifre"
          icon={FiLock}
          placeholder="Şifrenizi yazın"
          autoComplete="current-password"
          required
          value={password}
          onChange={(event) => setPassword(event.target.value)}
        />
      </LoginScreen>
    );
  }

  return (
    <PanelShell
      subtitle={session.owner ? "Müşavir paneli" : "ÖKC fiş paneli"}
      items={session.owner ? [...OFFICE_ITEMS, ...NAV_ITEMS] : NAV_ITEMS}
      active={activeView}
      pageKey={activeView === "clients" ? "board" : activeView}
      onSelect={(view) => {
        setClientId(null);
        setActiveView(view);
      }}
      onLogout={() => void handleLogout()}
    >
      <AnimatePresence>
      {(extracting || exporting) && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0f2a4d]/55 backdrop-blur-sm"
        >
          <motion.div
            initial={{ scale: 0.9, y: 24 }}
            animate={{ scale: 1, y: 0 }}
            exit={{ scale: 0.95 }}
            transition={{ type: "spring", stiffness: 380, damping: 30 }}
            className="mx-4 w-full max-w-sm rounded-3xl bg-white p-8 text-center shadow-2xl">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[#21579f]/10 text-[#21579f]">
              <Spinner className="h-7 w-7" />
            </div>
            <h2 className="mt-4 text-lg font-semibold">
              {extracting ? "Resimler taranıyor" : "Excel hazırlanıyor"}
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-500">
              {extracting
                ? scanProgress.total > 0
                  ? `${scanProgress.current} / ${scanProgress.total} sayfa`
                  : "Sayfalar hazırlanıyor..."
                : "GİB şablonu dolduruluyor."}
            </p>
            <div className="mt-5 h-1.5 overflow-hidden rounded-full bg-slate-100">
              <div
                className="h-full rounded-full bg-[#21579f] transition-all duration-500"
                style={{
                  width: extracting
                    ? `${Math.max(
                        6,
                        scanProgress.total
                          ? Math.round(
                              (scanProgress.current / scanProgress.total) * 100,
                            )
                          : 8,
                      )}%`
                    : "50%",
                }}
              />
            </div>
          </motion.div>
        </motion.div>
      )}
      </AnimatePresence>

        {session.owner && (activeView === "board" || activeView === "clients") ? (
          <OfficeApp
            view={activeView}
            clientId={clientId}
            onClient={(id) => {
              setClientId(id);
              window.scrollTo({ top: 0 });
            }}
            onExpired={refreshSession}
          />
        ) : null}
        {activeView === "compare" ? <InvoiceCompareView /> : null}
        {activeView === "upload" ? (
          <>
        <PageHeader title="ÖKC / fatura aktarımı" description="Fotoğrafları yükleyin, GİB Excel’ini indirin." />

        {!session.visionReady ? (
          <p className="mb-4 rounded-2xl bg-amber-50 px-4 py-3 text-sm text-amber-900">
            Görüntü okuma için GEMINI_API_KEY tanımlayın.
          </p>
        ) : null}

        <section
          onDragOver={(event) => {
            event.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={(event) => {
            event.preventDefault();
            setDragOver(false);
            addFiles(event.dataTransfer.files);
          }}
          className={`rounded-3xl border-2 border-dashed bg-white p-6 shadow-sm transition ${
            dragOver ? "border-[#21579f] bg-sky-50" : "border-slate-200"
          }`}
        >
          <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
            <div>
              <h2 className="text-lg font-medium">Fiş / fatura dosyaları</h2>
              <p className="mt-1 text-sm text-slate-500">
                JPG, PNG, WEBP veya PDF. PDF içinde birden fazla fatura olabilir.
                En fazla 20 dosya.
              </p>
            </div>
            <Button onClick={() => inputRef.current?.click()}>Dosya seç</Button>
            <input
              ref={inputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/heic,image/heif,application/pdf,.pdf"
              multiple
              hidden
              onChange={(event) => {
                if (event.target.files) {
                  addFiles(event.target.files);
                }
                event.target.value = "";
              }}
            />
          </div>

          {files.length > 0 ? (
            <ul className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6">
              {files.map((item) => (
                <li
                  key={item.id}
                  className="group relative overflow-hidden rounded-2xl border border-slate-200 bg-slate-50"
                >
                  {isPdfFile(item.file) ? (
                    <div className="flex h-28 w-full flex-col items-center justify-center bg-[#0f2a4d] text-white">
                      <span className="rounded bg-white/15 px-2 py-0.5 text-[10px] font-semibold tracking-wider">
                        PDF
                      </span>
                    </div>
                  ) : (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={item.previewUrl}
                      alt={item.file.name}
                      className="h-28 w-full object-cover"
                    />
                  )}
                  <button
                    type="button"
                    onClick={() => removeFile(item.id)}
                    className="absolute right-2 top-2 rounded-full bg-black/70 px-2 py-0.5 text-xs text-white opacity-100 sm:opacity-0 sm:group-hover:opacity-100"
                  >
                    Sil
                  </button>
                  <p className="truncate px-2 py-1.5 text-xs text-slate-600">
                    {item.file.name}
                  </p>
                </li>
              ))}
            </ul>
          ) : (
            <div className="mt-6 rounded-2xl bg-slate-50 px-4 py-10 text-center text-sm text-slate-500">
              Fotoğraf veya PDF sürükleyin, ya da dosya seçin.
            </div>
          )}

          <div className="mt-5 flex flex-wrap gap-3">
            <Button onClick={() => void handleExtract()} busy={extracting} disabled={files.length === 0}>
              {extracting ? "Okunuyor" : "Faturaları oku"}
            </Button>
            {failedFiles.length > 0 ? (
              <button
                type="button"
                onClick={() => void handleRetryFailed()}
                disabled={extracting}
                className="inline-flex items-center gap-2 rounded-xl bg-amber-500 px-5 py-2.5 font-medium text-white hover:bg-amber-600 disabled:opacity-50"
              >
                Eksik {failedFiles.length} sayfayı tekrar dene
              </button>
            ) : null}
            <Button variant="outline" onClick={() => void handleExport()} busy={exporting} disabled={rows.length === 0}>
              {exporting ? "Hazırlanıyor" : "Excel indir"}
            </Button>
          </div>
        </section>

        {status ? (
          <div className="mt-4">
            <Alert tone={statusTone}>{status}</Alert>
          </div>
        ) : null}

        {rows.length > 0 ? (
          <>
            <div className="mt-6 grid gap-3 sm:grid-cols-4">
              {[
                ["Satır", String(rows.length)],
                ["Matrah", money.format(totals.net)],
                ["KDV", money.format(totals.vat)],
                ["Genel toplam", money.format(totals.gross)],
              ].map(([label, value]) => (
                <StatTile key={label} label={label} value={value} />
              ))}
            </div>

            {warningRows.length > 0 ? (
              <div className="mt-4 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3">
                <p className="text-sm font-medium text-amber-900">
                  {warningRows.length} satırda uyarı — tıklayınca o satıra iner
                </p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {warningRows.map((item) => (
                    <button
                      key={item.row.id}
                      type="button"
                      onClick={() => scrollToInvoiceRow(item.row.id)}
                      className="rounded-lg bg-white px-2.5 py-1 text-xs font-medium text-[#21579f] shadow-sm ring-1 ring-amber-200 hover:bg-amber-100"
                      title={item.warnings.join(" · ")}
                    >
                      {item.index + 1}. {item.row.soyadiUnvan || item.row.fisNo || "Satır"}
                      <span className="mt-0.5 block font-normal text-amber-800">
                        {item.warnings[0]}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            ) : null}

            <section className="mt-4 overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[1400px] table-auto text-left text-sm">
                  <thead className="bg-[#0f2a4d] text-white">
                    <tr>
                      <th className="whitespace-nowrap px-2 py-3 font-medium">Uyarı</th>
                      <th className="whitespace-nowrap px-3 py-3 font-medium">Tarih</th>
                      <th className="whitespace-nowrap px-3 py-3 font-medium">Fiş No</th>
                      <th className="whitespace-nowrap px-3 py-3 font-medium">VKN / TCKN</th>
                      <th className="whitespace-nowrap px-3 py-3 font-medium">Unvan</th>
                      <th className="whitespace-nowrap px-3 py-3 font-medium">Vergi D.</th>
                      <th className="whitespace-nowrap px-3 py-3 font-medium">KDV %</th>
                      <th className="whitespace-nowrap px-3 py-3 font-medium">Matrah</th>
                      <th className="whitespace-nowrap px-3 py-3 font-medium">KDV Dahil</th>
                      <th className="whitespace-nowrap px-3 py-3 font-medium">Gider alt türü</th>
                      <th className="whitespace-nowrap px-3 py-3 font-medium">Açıklama</th>
                      <th className="whitespace-nowrap px-3 py-3 font-medium"></th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((row) => {
                      const warnings = warningsById.get(row.id) ?? [];
                      return (
                      <tr
                        key={row.id}
                        id={`invoice-row-${row.id}`}
                        className={`scroll-mt-28 border-t border-slate-100 align-top even:bg-slate-50/60 ${
                          warnings.length ? "bg-amber-50/70 even:bg-amber-50/80" : ""
                        }`}
                      >
                        <td className="min-w-[12rem] px-2 py-2">
                          {warnings.length ? (
                            <div>
                              <span className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-amber-500 text-xs font-bold text-white">
                                !
                              </span>
                              <p className="mt-1 max-w-[11rem] text-xs leading-snug text-amber-800">
                                {warnings.join(" · ")}
                              </p>
                            </div>
                          ) : (
                            <span className="inline-block h-7 w-7" />
                          )}
                          {row.info ? (
                            <p className="mt-1 max-w-[11rem] text-xs leading-snug text-slate-500">
                              {row.info}
                            </p>
                          ) : null}
                        </td>
                        <td className="px-3 py-2">
                          <input
                            type="date"
                            value={row.belgeTarihi}
                            onChange={(event) =>
                              updateRow(row.id, {
                                belgeTarihi: event.target.value,
                                deftereKayitTarihi: event.target.value,
                              })
                            }
                            className={`${fieldClass} w-36`}
                          />
                        </td>
                        <td className="px-3 py-2">
                          <input
                            value={row.fisNo}
                            onChange={(event) =>
                              updateRow(row.id, { fisNo: event.target.value })
                            }
                            className={`${fieldClass} w-28`}
                          />
                        </td>
                        <td className="px-3 py-2">
                          <input
                            value={row.tcknVkn}
                            onChange={(event) =>
                              updateRow(row.id, { tcknVkn: event.target.value })
                            }
                            className={`${fieldClass} w-32`}
                          />
                        </td>
                        <td className="px-3 py-2">
                          <input
                            value={row.soyadiUnvan}
                            onChange={(event) =>
                              updateRow(row.id, {
                                soyadiUnvan: event.target.value,
                              })
                            }
                            className={`${fieldClass} min-w-52`}
                          />
                        </td>
                        <td className="px-3 py-2">
                          <input
                            value={row.vergiDairesi}
                            onChange={(event) =>
                              updateRow(row.id, {
                                vergiDairesi: event.target.value,
                              })
                            }
                            placeholder="Kod"
                            className={`${fieldClass} w-24`}
                          />
                        </td>
                        <td className="min-w-[5.5rem] px-3 py-2">
                          <select
                            value={row.kdvOrani ?? ""}
                            onChange={(event) =>
                              updateRow(row.id, {
                                kdvOrani:
                                  event.target.value === ""
                                    ? null
                                    : Number(event.target.value),
                              })
                            }
                            className="min-w-[5.25rem] w-[5.25rem] rounded-lg border border-slate-200 bg-white px-2 py-1.5 pr-7 text-sm outline-none transition focus:border-[#21579f] focus:ring-2 focus:ring-[#21579f]/20"
                          >
                            <option value="">—</option>
                            {KDV_ORANLARI.map((rate) => (
                              <option key={rate} value={rate}>
                                {rate}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="px-3 py-2">
                          <input
                            type="number"
                            step="0.01"
                            value={row.tutarKdvHaric ?? ""}
                            onChange={(event) =>
                              updateRow(row.id, {
                                tutarKdvHaric:
                                  event.target.value === ""
                                    ? null
                                    : Number(event.target.value),
                              })
                            }
                            className={`${fieldClass} w-28`}
                          />
                        </td>
                        <td className="px-3 py-2 pt-3 font-medium text-slate-700">
                          {row.kdvDahilToplam === null
                            ? "—"
                            : money.format(row.kdvDahilToplam)}
                        </td>
                        <td className="px-3 py-2">
                          <select
                            value={row.giderKayitAltTuru}
                            onChange={(event) => {
                              const alt = GIDER_KAYIT_ALT_TURLERI.find(
                                (item) => item.kod === event.target.value,
                              );
                              updateRow(row.id, {
                                giderKayitAltTuru: event.target.value,
                                giderKayitTuru: alt?.ust ?? row.giderKayitTuru,
                              });
                            }}
                            className={`${fieldClass} max-w-56 whitespace-nowrap`}
                          >
                            {GIDER_KAYIT_ALT_TURLERI.filter(
                              (item) =>
                                item.ust === row.giderKayitTuru ||
                                item.kod === row.giderKayitAltTuru,
                            ).map((item) => (
                              <option key={item.kod} value={item.kod}>
                                {item.kod} — {item.ad}
                              </option>
                            ))}
                          </select>
                          <p className="mt-1 text-xs text-slate-500">
                            {
                              GIDER_KAYIT_TURLERI.find(
                                (item) => item.kod === row.giderKayitTuru,
                              )?.ad
                            }
                          </p>
                        </td>
                        <td className="px-3 py-2">
                          <input
                            value={row.aciklama}
                            onChange={(event) =>
                              updateRow(row.id, {
                                aciklama: event.target.value,
                              })
                            }
                            className={`${fieldClass} w-44`}
                          />
                        </td>
                        <td className="px-3 py-2">
                          <button
                            type="button"
                            onClick={() => removeRow(row.id)}
                            className="rounded-lg px-2 py-1 text-sm text-red-600 hover:bg-red-50"
                          >
                            Sil
                          </button>
                        </td>
                      </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          </>
        ) : null}
          </>
        ) : null}
    </PanelShell>
  );
}
