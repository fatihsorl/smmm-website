"use client";

import { useCallback, useEffect, useState } from "react";
import { FiCopy, FiEdit2, FiEye, FiEyeOff, FiKey, FiPlus, FiTrash2, FiUpload } from "react-icons/fi";
import { messageOf } from "@/lib/masraf-store";
import { Alert, Button, buttonClass, Card, EmptyState, PageHeader, Spinner } from "@/components/panel/ui";
import { loadVault, saveVault, sendVaultSheet } from "@/components/yonetim/store";
import type { OfficeClient, VaultSection } from "@/lib/office/types";

/** Şifreler ekranda açık unutulmasın. */
const HIDE_AFTER_MS = 60_000;
const INPUT = "h-9 w-full min-w-0 bg-transparent px-3 text-base outline-none focus:bg-[#21579f]/5 focus:ring-2 focus:ring-inset focus:ring-[#21579f] sm:text-sm";

export default function OfficeVault({ clients, onNotice, onFail }: {
  clients: OfficeClient[];
  onNotice: (message: string) => void;
  onFail: (cause: unknown) => void;
}) {
  const [sections, setSections] = useState<VaultSection[] | null>(null);
  const [shown, setShown] = useState(false);
  const [draft, setDraft] = useState<VaultSection[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const run = useCallback(async (action: () => Promise<void>) => {
    setBusy(true);
    setError("");
    try {
      await action();
    } catch (cause) {
      onFail(cause);
      setError(messageOf(cause));
    } finally {
      setBusy(false);
    }
  }, [onFail]);

  const load = useCallback(async (show: boolean) => {
    const next = await loadVault(show);
    setSections(next);
    setShown(show);
    return next;
  }, []);

  useEffect(() => {
    void run(async () => { await load(false); });
  }, [run, load]);

  const hide = useCallback(() => {
    setShown(false);
    setSections((current) => current?.map((section) => ({ ...section, rows: section.rows.map((row) => ({ ...row, value: "" })) })) ?? null);
  }, []);

  useEffect(() => {
    if (!shown || draft) {
      return;
    }
    const timer = setTimeout(hide, HIDE_AFTER_MS);
    return () => clearTimeout(timer);
  }, [shown, draft, hide]);

  const copy = (label: string, value: string) =>
    navigator.clipboard.writeText(value).then(() => onNotice(`${label} kopyalandı`), () => onNotice("Kopyalanamadı, elle seçip kopyalayın"));

  /** Etiket bir mükellefin numarasıysa adı da yazılır (EDM gibi listelerde). */
  const ownerOf = (label: string) =>
    /^\d{10,11}$/.test(label) ? clients.find((client) => client.taxNo === label || client.tckn === label)?.name : undefined;

  const change = (index: number, section: VaultSection | null) =>
    setDraft((current) => current && (section ? current.map((item, i) => (i === index ? section : item)) : current.filter((_, i) => i !== index)));

  if (!sections) {
    return error ? <Alert tone="err">{error}</Alert> : <div className="flex justify-center py-24 text-[#21579f]"><Spinner className="h-8 w-8" /></div>;
  }

  if (draft) {
    return (
      <form
        autoComplete="off"
        onSubmit={(event) => {
          event.preventDefault();
          void run(async () => {
            await saveVault(draft);
            setDraft(null);
            await load(true);
            onNotice("Şifreler kaydedildi");
          });
        }}
      >
        <PageHeader
          title="Şifreleri düzenle"
          actions={
            <>
              <Button type="submit" busy={busy}>Kaydet</Button>
              <Button variant="neutral" disabled={busy} onClick={() => { setDraft(null); setError(""); }}>Vazgeç</Button>
            </>
          }
        />
        {error ? <div className="mb-4"><Alert tone="err">{error}</Alert></div> : null}
        <div className="max-w-4xl space-y-4">
          {draft.map((section, index) => (
            <div key={index} className="overflow-hidden rounded-lg border border-slate-300 bg-white">
              <div className="flex items-center bg-slate-100">
                <input aria-label="Başlık" placeholder="Başlık" maxLength={80} value={section.title} onChange={(event) => change(index, { ...section, title: event.target.value })} className={`${INPUT} font-semibold`} />
                <button type="button" aria-label={`${section.title || "Bölüm"} başlığını ve satırlarını sil`} onClick={() => change(index, null)} className="flex h-9 w-10 shrink-0 items-center justify-center text-slate-500 hover:bg-red-50 hover:text-red-700"><FiTrash2 className="h-4 w-4" aria-hidden /></button>
              </div>
              {section.rows.map((row, rowIndex) => {
                const update = (patch: Partial<typeof row> | null) =>
                  change(index, { ...section, rows: patch ? section.rows.map((item, i) => (i === rowIndex ? { ...item, ...patch } : item)) : section.rows.filter((_, i) => i !== rowIndex) });
                return (
                  <div key={rowIndex} className="flex border-t border-slate-200">
                    <div className="grid min-w-0 flex-1 grid-cols-2 divide-x divide-slate-200">
                      <input aria-label="Ad" placeholder="Ad" maxLength={120} value={row.label} onChange={(event) => update({ label: event.target.value })} className={INPUT} />
                      <input aria-label={`${row.label || "Yeni satır"} şifresi`} placeholder="Şifre ya da bilgi" maxLength={300} autoComplete="off" value={row.value} onChange={(event) => update({ value: event.target.value })} className={INPUT} />
                    </div>
                    <button type="button" aria-label={`${row.label || "Yeni"} satırını sil`} onClick={() => update(null)} className="flex h-9 w-10 shrink-0 items-center justify-center text-slate-400 hover:bg-red-50 hover:text-red-700"><FiTrash2 className="h-4 w-4" aria-hidden /></button>
                  </div>
                );
              })}
              <button type="button" onClick={() => change(index, { ...section, rows: [...section.rows, { label: "", value: "" }] })} className="flex h-9 w-full items-center gap-2 border-t border-slate-200 px-3 text-sm font-medium text-[#21579f] hover:bg-[#21579f]/5"><FiPlus className="h-4 w-4" aria-hidden />Satır ekle</button>
            </div>
          ))}
          <Button variant="outline" icon={FiPlus} onClick={() => setDraft([...draft, { title: "", rows: [{ label: "", value: "" }] }])}>Başlık ekle</Button>
        </div>
      </form>
    );
  }

  return (
    <>
      <PageHeader
        title="Şifreler"
        description="Şifrelenmiş saklanır. Göster’e bastıktan bir dakika sonra kendiliğinden gizlenir."
        actions={sections.length ? (
          <>
            <Button icon={shown ? FiEyeOff : FiEye} busy={busy} onClick={() => (shown ? hide() : void run(async () => { await load(true); }))}>{shown ? "Gizle" : "Göster"}</Button>
            <Button variant="outline" icon={FiEdit2} disabled={busy} onClick={() => void run(async () => setDraft(await load(true)))}>Düzenle</Button>
          </>
        ) : undefined}
      />
      {error ? <div className="mb-4"><Alert tone="err">{error}</Alert></div> : null}
      {sections.length ? (
        <div className="max-w-4xl overflow-hidden rounded-lg border border-slate-300 bg-white">
          <table className="w-full table-fixed border-collapse text-sm">
            {sections.map((section, index) => (
              <tbody key={index}>
                <tr><th scope="rowgroup" colSpan={2} className="border-y border-slate-300 bg-slate-100 px-3 py-1.5 text-center font-semibold first:border-t-0">{section.title}</th></tr>
                {section.rows.map((row, rowIndex) => (
                  <tr key={rowIndex} className="hover:bg-[#21579f]/[0.05]">
                    <th scope="row" className="border-b border-r border-slate-200 px-3 py-1.5 text-left font-normal">
                      <span className="block break-words">{row.label}</span>
                      {ownerOf(row.label) ? <span className="block text-xs text-slate-500">{ownerOf(row.label)}</span> : null}
                    </th>
                    <td className="border-b border-slate-200 p-0">
                      {shown && row.value ? (
                        <button type="button" title={`${row.label} kopyala`} onClick={() => void copy(row.label, row.value)} className="group flex min-h-9 w-full items-center justify-between gap-2 px-3 py-1.5 text-left font-medium hover:bg-[#21579f]/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#21579f]">
                          <span className="min-w-0 break-all">{row.value}</span>
                          <FiCopy className="h-4 w-4 shrink-0 text-slate-400 group-hover:text-[#21579f]" aria-hidden />
                        </button>
                      ) : <span className="flex min-h-9 items-center px-3 tracking-widest text-slate-400" aria-label={shown ? "Boş" : "Gizli"}>{shown ? "" : "••••••••"}</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            ))}
          </table>
        </div>
      ) : (
        <Card>
          <EmptyState
            icon={FiKey}
            title="Henüz şifre yok"
            description="Excel’inizi seçin, yalnızca ŞİFRELER sayfasındaki tablo alınır. Elle de yazabilirsiniz."
            action={
              <div className="flex flex-wrap justify-center gap-2">
                <label className={`${buttonClass("primary")} cursor-pointer focus-within:ring-4 focus-within:ring-[#21579f]/25`}>
                  {busy ? <Spinner /> : <FiUpload className="h-4 w-4" aria-hidden />}
                  Excel’den aktar
                  <input
                    type="file"
                    accept=".xlsx"
                    disabled={busy}
                    className="sr-only"
                    onChange={(event) => {
                      const file = event.target.files?.[0];
                      event.target.value = "";
                      if (file) {
                        void run(async () => {
                          const { added } = await sendVaultSheet(file);
                          await load(false);
                          onNotice(`${added} kayıt eklendi`);
                        });
                      }
                    }}
                  />
                </label>
                <Button variant="outline" icon={FiPlus} onClick={() => setDraft([{ title: "", rows: [{ label: "", value: "" }] }])}>Elle ekle</Button>
              </div>
            }
          />
        </Card>
      )}
    </>
  );
}
