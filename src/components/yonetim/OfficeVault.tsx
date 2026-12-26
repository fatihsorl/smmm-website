"use client";

import { AnimatePresence } from "framer-motion";
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { FiCopy, FiKey, FiPlus, FiTrash2, FiUpload } from "react-icons/fi";
import type { IconType } from "react-icons";
import { messageOf } from "@/lib/masraf-store";
import TableScroll from "@/components/panel/TableScroll";
import { Alert, Button, buttonClass, Card, EmptyState, Modal, PageHeader, Spinner } from "@/components/panel/ui";
import { loadVault, saveVault, sendVaultSheet } from "@/components/yonetim/store";
import type { OfficeClient, VaultSection } from "@/lib/office/types";

type Row = { id: string; label: string; value: string };
/** right: geniş ekranda sağ sütunda durur; satır eklenince bölümler yer değiştirmesin diye açılışta belirlenir. */
type Section = { id: string; title: string; right: boolean; rows: Row[] };
type Removal = { title: string; description: string; next: Section[] };

const MAX_SECTIONS = 50;
const MAX_ROWS = 200;
const INPUT = "h-10 w-full min-w-0 bg-transparent px-3 text-base outline-none placeholder:text-slate-400 hover:bg-[#21579f]/[0.04] focus:bg-[#21579f]/5 focus:ring-2 focus:ring-inset focus:ring-[#21579f] sm:h-9 sm:text-sm";
const ADD = "flex h-9 w-full items-center gap-2 px-3 text-sm font-medium text-[#21579f] transition-colors hover:bg-[#21579f]/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#21579f] disabled:opacity-50";

const newRow = (): Row => ({ id: crypto.randomUUID(), label: "", value: "" });

/** Bölümleri sırasını bozmadan, iki sütun yaklaşık aynı boyda olacak yerden böler. */
function arrange(saved: VaultSection[]): Section[] {
  const size = (list: VaultSection[]) => list.reduce((total, section) => total + section.rows.length + 2.5, 0);
  let split = saved.length;
  for (let index = 1; index < saved.length; index += 1) {
    const height = (at: number) => Math.max(size(saved.slice(0, at)), size(saved.slice(at)));
    if (height(index) < height(split)) {
      split = index;
    }
  }
  return saved.map((section, index) => ({
    id: crypto.randomUUID(),
    title: section.title,
    right: index >= split,
    rows: section.rows.map((row) => ({ ...row, id: crypto.randomUUID() })),
  }));
}

/** Kaydedilecek hali; boş satır ve boş başlık deftere girmez. */
const plain = (sections: Section[]): VaultSection[] =>
  sections
    .map(({ title, rows }) => ({ title, rows: rows.filter((row) => row.label || row.value).map(({ label, value }) => ({ label, value })) }))
    .filter((section) => section.title || section.rows.length);

function RowButton({ icon: Icon, label, danger = false, onClick, disabled }: {
  icon: IconType; label: string; danger?: boolean; onClick: () => void; disabled?: boolean;
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className={`flex w-9 shrink-0 items-center justify-center text-slate-500 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#21579f] disabled:opacity-30 ${
        danger ? "hover:bg-red-50 hover:text-red-700" : "hover:bg-[#21579f]/10 hover:text-[#21579f]"
      }`}
    >
      <Icon className="h-4 w-4" aria-hidden />
    </button>
  );
}

export default function OfficeVault({ clients, onNotice, onFail }: {
  clients: OfficeClient[];
  onNotice: (message: string) => void;
  onFail: (cause: unknown) => void;
}) {
  const [sections, setSections] = useState<Section[] | null>(null);
  const [status, setStatus] = useState<"" | "saving" | "saved" | "failed">("");
  const [importing, setImporting] = useState(false);
  const [error, setError] = useState("");
  const [removal, setRemoval] = useState<Removal | null>(null);
  /** Yeni eklenen satır ya da başlık açılınca imleç oraya gelir. */
  const focusId = useRef("");
  /** Ekrandaki son hal ve sunucudaki son hal; kayıt bunların farkına bakar. */
  const latest = useRef<Section[]>([]);
  const saved = useRef("[]");
  const saving = useRef(false);

  const show = useCallback((next: Section[]) => {
    latest.current = next;
    setSections(next);
  }, []);

  const load = useCallback(async () => {
    try {
      const next = await loadVault();
      const text = JSON.stringify(next);
      const untouched = JSON.stringify(plain(latest.current)) === saved.current;
      // Beklerken bir şey yazıldıysa üstüne gelinmez.
      if (untouched && !saving.current) {
        if (text !== saved.current || !latest.current.length) {
          show(arrange(next));
        }
        saved.current = text;
      }
      setError("");
    } catch (cause) {
      onFail(cause);
      setError(messageOf(cause));
    }
  }, [onFail, show]);

  /** Kayıtlar sırayla gider; kayıt sürerken yazılan da ardından kaydedilir. */
  const save = useCallback(async () => {
    if (saving.current) {
      return;
    }
    saving.current = true;
    try {
      for (let text = JSON.stringify(plain(latest.current)); text !== saved.current; text = JSON.stringify(plain(latest.current))) {
        setStatus("saving");
        await saveVault(JSON.parse(text) as VaultSection[]);
        saved.current = text;
        setStatus("saved");
        setError("");
      }
    } catch (cause) {
      setStatus("failed");
      onFail(cause);
      setError(`Son değişiklik kaydedilemedi. ${messageOf(cause)}`);
    } finally {
      saving.current = false;
    }
  }, [onFail]);

  useEffect(() => {
    void load();
    // Başka cihazda yapılan değişiklik eski haliyle ezilmesin; yarım kalmış satır varsa dokunulmaz.
    const refresh = () => {
      const blank = latest.current.some((section) => !section.title || section.rows.some((row) => !row.label && !row.value));
      if (document.visibilityState === "visible" && !blank && !(document.activeElement instanceof HTMLInputElement)) {
        void load();
      }
    };
    document.addEventListener("visibilitychange", refresh);
    return () => {
      document.removeEventListener("visibilitychange", refresh);
      // Kutudan çıkmadan bölüm değişirse yazılan yine kaydedilir.
      void save();
    };
  }, [load, save]);

  useEffect(() => {
    if (focusId.current) {
      document.getElementById(focusId.current)?.focus();
      focusId.current = "";
    }
  }, [sections]);

  const copy = (label: string, value: string) =>
    navigator.clipboard.writeText(value).then(() => onNotice(`${label || "Bilgi"} kopyalandı`), () => onNotice("Kopyalanamadı, elle seçip kopyalayın"));

  /** Etiket bir mükellefin numarasıysa adı da yazılır (EDM gibi listelerde). */
  const ownerOf = (label: string) =>
    /^\d{10,11}$/.test(label) ? clients.find((client) => client.taxNo === label || client.tckn === label)?.name : undefined;

  if (!sections) {
    return error ? (
      <Card><EmptyState icon={FiKey} title="Şifreler açılamadı" description={error} action={<Button onClick={() => void load()}>Tekrar dene</Button>} /></Card>
    ) : <div className="flex justify-center py-24 text-[#21579f]"><Spinner className="h-8 w-8" /></div>;
  }

  const withSection = (id: string, change: (section: Section) => Section) =>
    sections.map((section) => (section.id === id ? change(section) : section));

  function addSection() {
    const section = { id: crypto.randomUUID(), title: "", right: latest.current.length > 0, rows: [newRow()] };
    focusId.current = section.id;
    show([...latest.current, section]);
  }

  /** after verilmezse satır bölümün sonuna eklenir. */
  function addRow(section: Section, after = section.rows.length - 1) {
    const row = newRow();
    focusId.current = row.id;
    show(withSection(section.id, (item) => ({ ...item, rows: [...item.rows.slice(0, after + 1), row, ...item.rows.slice(after + 1)] })));
  }

  /** Dolu satır geri getirilemez, önce sorulur; boş olan hemen silinir. */
  function remove(next: Section[], filled: boolean, title: string, description: string) {
    if (filled) {
      setRemoval({ title, description, next });
    } else {
      show(next);
      void save();
    }
  }

  const field = {
    autoComplete: "off",
    spellCheck: false,
    onBlur: () => void save(),
    onKeyDown: (event: React.KeyboardEvent<HTMLInputElement>) => {
      if (event.key === "Enter") {
        event.currentTarget.blur();
      }
    },
  };

  const renderSection = (section: Section) => (
    <section key={section.id} aria-label={section.title || "Yeni başlık"} className="overflow-hidden rounded-lg border border-slate-300 bg-white">
      <div className="flex bg-slate-100">
        <input
          {...field}
          id={section.id}
          aria-label="Başlık"
          placeholder="Başlık yazın"
          maxLength={80}
          value={section.title}
          onChange={(event) => show(withSection(section.id, (item) => ({ ...item, title: event.target.value })))}
          className={`${INPUT} font-semibold`}
        />
        <RowButton
          danger
          icon={FiTrash2}
          label={`${section.title || "Yeni"} başlığını sil`}
          onClick={() => {
            const count = section.rows.filter((row) => row.label || row.value).length;
            remove(
              sections.filter((item) => item.id !== section.id),
              Boolean(section.title || count),
              `${section.title || "Bu başlık"} silinsin mi?`,
              count ? `Altındaki ${count} satır da silinir ve geri getirilemez.` : "Altında kayıtlı satır yok.",
            );
          }}
        />
      </div>
      {section.rows.map((row, index) => {
        const update = (patch: Partial<Row>) =>
          show(withSection(section.id, (item) => ({ ...item, rows: item.rows.map((entry) => (entry.id === row.id ? { ...entry, ...patch } : entry)) })));
        const owner = ownerOf(row.label);
        const name = row.label || "Yeni satır";
        return (
          <div key={row.id} className="flex border-t border-slate-200">
            <div className="grid min-w-0 flex-1 grid-cols-2 divide-x divide-slate-200 border-r border-slate-200">
              <div className="min-w-0">
                <input {...field} id={row.id} aria-label="Ad" placeholder="Ad" maxLength={120} title={row.label} value={row.label} onChange={(event) => update({ label: event.target.value })} className={INPUT} />
                {owner ? <span className="block truncate px-3 pb-1.5 text-xs text-slate-500">{owner}</span> : null}
              </div>
              <input {...field} aria-label={`${name}, şifre ya da bilgi`} placeholder="Şifre ya da bilgi" maxLength={300} value={row.value} onChange={(event) => update({ value: event.target.value })} className={`${INPUT} font-medium h-full min-h-9`} />
            </div>
            <RowButton icon={FiCopy} label={`${name}: kopyala`} disabled={!row.value} onClick={() => void copy(row.label, row.value)} />
            <RowButton icon={FiPlus} label={`${name}: altına satır ekle`} disabled={section.rows.length >= MAX_ROWS} onClick={() => addRow(section, index)} />
            <RowButton
              danger
              icon={FiTrash2}
              label={`${name}: satırı sil`}
              onClick={() => remove(
                withSection(section.id, (item) => ({ ...item, rows: item.rows.filter((entry) => entry.id !== row.id) })),
                Boolean(row.label || row.value),
                `${row.label || "Bu satır"} silinsin mi?`,
                "Yazılı bilgi silinir ve geri getirilemez.",
              )}
            />
          </div>
        );
      })}
      <button type="button" disabled={section.rows.length >= MAX_ROWS} onClick={() => addRow(section)} className={`${ADD} border-t border-slate-200`}>
        <FiPlus className="h-4 w-4" aria-hidden />Satır ekle
      </button>
    </section>
  );

  const left = sections.filter((section) => !section.right);
  const right = sections.filter((section) => section.right);
  return (
    <>
      <PageHeader
        title="Şifreler"
        description="Kutuya tıklayıp yazın, kendiliğinden kaydedilir."
        actions={
          <p role="status" className="min-h-5 text-sm text-slate-500">
            {status === "saving" ? "Kaydediliyor" : status === "saved" ? "Kaydedildi" : ""}
          </p>
        }
      />
      {error ? (
        <div className="mb-4 flex flex-wrap items-center gap-3">
          <div className="min-w-0 flex-1"><Alert tone="err">{error}</Alert></div>
          {status === "failed" ? <Button onClick={() => void save()}>Tekrar kaydet</Button> : null}
        </div>
      ) : null}
      {sections.length ? (
        <>
          <TableScroll>
          <div className={`grid min-w-[620px] items-start gap-4 ${right.length ? "xl:grid-cols-2" : ""}`}>
            <div className="min-w-0 space-y-4">{left.map(renderSection)}</div>
            {right.length ? <div className="min-w-0 space-y-4">{right.map(renderSection)}</div> : null}
          </div>
          </TableScroll>
          <button type="button" disabled={sections.length >= MAX_SECTIONS} onClick={addSection} className={`${ADD} mt-4 h-11 justify-center rounded-lg border border-dashed border-[#21579f]/50 bg-white`}>
            <FiPlus className="h-4 w-4" aria-hidden />Başlık ekle
          </button>
        </>
      ) : (
        <Card>
          <EmptyState
            icon={FiKey}
            title="Henüz şifre yok"
            description="Excel’inizi seçin, yalnızca ŞİFRELER sayfasındaki tablo alınır. Elle de yazabilirsiniz."
            action={
              <div className="flex flex-wrap justify-center gap-2">
                <label className={`${buttonClass("primary")} cursor-pointer focus-within:ring-4 focus-within:ring-[#21579f]/25`}>
                  {importing ? <Spinner /> : <FiUpload className="h-4 w-4" aria-hidden />}
                  Excel’den aktar
                  <input
                    type="file"
                    accept=".xlsx"
                    disabled={importing}
                    className="sr-only"
                    onChange={(event) => {
                      const file = event.target.files?.[0];
                      event.target.value = "";
                      if (file) {
                        setImporting(true);
                        sendVaultSheet(file)
                          .then(async ({ added }) => {
                            await load();
                            onNotice(`${added} kayıt eklendi`);
                          })
                          .catch((cause) => {
                            onFail(cause);
                            setError(messageOf(cause));
                          })
                          .finally(() => setImporting(false));
                      }
                    }}
                  />
                </label>
                <Button variant="outline" icon={FiPlus} onClick={addSection}>Başlık ekle</Button>
              </div>
            }
          />
        </Card>
      )}
      {createPortal(
        <AnimatePresence>
          {removal ? (
            <Modal key="removal" title={removal.title} onClose={() => setRemoval(null)}>
              <p className="text-sm leading-relaxed text-slate-600">{removal.description}</p>
              <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                <Button variant="neutral" onClick={() => setRemoval(null)}>Vazgeç</Button>
                <Button
                  icon={FiTrash2}
                  onClick={() => {
                    show(removal.next);
                    setRemoval(null);
                    void save();
                  }}
                >
                  Sil
                </Button>
              </div>
            </Modal>
          ) : null}
        </AnimatePresence>,
        document.body,
      )}
    </>
  );
}
