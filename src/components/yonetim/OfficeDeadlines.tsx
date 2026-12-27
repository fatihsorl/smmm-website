"use client";

import { AnimatePresence } from "framer-motion";
import { useCallback, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { FiCheck, FiClock, FiPlus, FiRotateCcw, FiTrash2 } from "react-icons/fi";
import { messageOf } from "@/lib/masraf-store";
import TableScroll from "@/components/panel/TableScroll";
import { Alert, Button, Card, EmptyState, Modal, PageHeader, SelectField, Spinner, TextAreaField, TextField } from "@/components/panel/ui";
import { daysLeft, deleteDeadline, loadDeadlines, saveDeadline } from "@/components/yonetim/store";
import { useSubmit } from "@/components/yonetim/use-cari";
import { byDeadline, complete, daysUntil, REPEATS, type Deadline, type Repeat } from "@/lib/office/tasks";
import type { OfficeData } from "@/lib/office/types";

const TITLES = ["E-imza", "Mali mühür", "Vekâletname", "İmza sirküleri", "Yapılandırma taksiti", "Kira sözleşmesi"];
const OFFICE = "Ofisin kendi işi";
const HEAD = "border-r border-white/15 px-3 py-2 text-left text-sm font-medium last:border-r-0";
const CELL = "border-b border-r border-slate-200 px-3 py-1.5 last:border-r-0";
const dateText = (iso: string) => new Date(iso).toLocaleDateString("tr-TR", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

export default function OfficeDeadlines({ data, onNotice, onFail }: {
  data: OfficeData;
  onNotice: (message: string) => void;
  onFail: (cause: unknown) => void;
}) {
  const [items, setItems] = useState<Deadline[] | null>(null);
  const [error, setError] = useState("");
  const [dialog, setDialog] = useState<{ item: Deadline | null } | null>(null);
  /** Son işaretlenen işin önceki hali; yanlış dokunuş geri alınabilsin. */
  const [undo, setUndo] = useState<Deadline | null>(null);
  const { today } = data;

  const load = useCallback(async () => {
    try {
      setItems(await loadDeadlines());
      setError("");
    } catch (cause) {
      onFail(cause);
      setError(messageOf(cause));
    }
  }, [onFail]);
  useEffect(() => void load(), [load]);

  if (!items) {
    return error ? (
      <Card><EmptyState icon={FiClock} title="Süreli işler açılamadı" description={error} action={<Button onClick={() => void load()}>Tekrar dene</Button>} /></Card>
    ) : <div className="flex justify-center py-24 text-[#21579f]"><Spinner className="h-8 w-8" /></div>;
  }

  const put = (item: Deadline) => setItems((list) => [...(list ?? []).filter((entry) => entry.id !== item.id), item]);
  const nameOf = (item: Deadline) => data.clients.find((client) => client.id === item.clientId)?.name ?? OFFICE;

  async function change(before: Deadline, next: Deadline, message: string, back: Deadline | null) {
    setError("");
    put(next);
    setUndo(back);
    try {
      await saveDeadline(next);
      onNotice(message);
    } catch (cause) {
      // Kaydedilemeyen işaret ekranda kalmaz.
      put(before);
      setUndo(null);
      onFail(cause);
      setError(`${before.title} kaydedilmedi. ${messageOf(cause)}`);
    }
  }
  function tick(item: Deadline) {
    if (item.done) {
      void change(item, { ...item, done: false }, `${item.title} yeniden bekliyor`, null);
      return;
    }
    const next = complete(item);
    void change(item, next, next.done ? `${item.title} tamamlandı` : `${item.title} yapıldı, sıradaki ${dateText(next.due)}`, item);
  }

  const add = () => setDialog({ item: null });
  const current = undo ? items.find((item) => item.id === undo.id) : undefined;
  return (
    <>
      <PageHeader
        title="Süreli işler"
        description="Yapılan işin kutusuna dokunun. Düzenlemek için işin adına dokunun."
        actions={items.length ? <Button icon={FiPlus} onClick={add}>İş ekle</Button> : undefined}
      />
      {error ? <div className="mb-4"><Alert tone="err">{error}</Alert></div> : null}
      {undo && current ? (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2 text-sm text-emerald-900">
          <p>{undo.title}, {nameOf(undo)}: {current.done ? "tamamlandı" : `yapıldı, sıradaki ${dateText(current.due)}`}</p>
          <button type="button" onClick={() => void change(current, undo, `${undo.title} geri alındı`, null)} className="inline-flex min-h-10 items-center gap-2 font-semibold underline underline-offset-4">
            <FiRotateCcw className="h-4 w-4" aria-hidden />Geri al
          </button>
        </div>
      ) : null}
      {items.length ? (
        <section className="rounded-lg border border-slate-300 bg-white">
          <TableScroll className="overflow-x-auto lg:overflow-visible">
            <table className="w-full min-w-[820px] table-fixed border-separate border-spacing-0 text-sm">
              <thead className="sticky top-0 z-10 bg-[#0f2a4d] text-white">
                <tr>
                  <th scope="col" className={`${HEAD} w-16 rounded-tl-[7px] !px-0 !text-center`}>Yapıldı</th>
                  <th scope="col" className={HEAD}>İş</th>
                  <th scope="col" className={`${HEAD} w-[20%]`}>Mükellef</th>
                  <th scope="col" className={`${HEAD} w-[16%]`}>Son gün</th>
                  <th scope="col" className={`${HEAD} w-[13%]`}>Kalan</th>
                  <th scope="col" className={`${HEAD} w-[9%]`}>Tekrar</th>
                  <th scope="col" className={`${HEAD} w-[19%] rounded-tr-[7px]`}>Not</th>
                </tr>
              </thead>
              <tbody>
                {[...items].sort(byDeadline).map((item) => {
                  const days = daysUntil(today, item.due);
                  const tone = item.done ? "text-slate-500" : days < 0 ? "bg-red-100 text-red-800" : days <= 15 ? "bg-amber-100 text-amber-900" : "";
                  return (
                    <tr key={item.id} className={`hover:bg-[#21579f]/[0.05] ${item.done ? "text-slate-500" : ""}`}>
                      <td className="border-b border-r border-slate-200 p-0">
                        <button
                          type="button"
                          aria-pressed={item.done}
                          aria-label={`${item.title}, ${nameOf(item)}: ${item.done ? "tamamlandı. Yeniden bekleyen yap" : "yapıldı olarak işaretle"}`}
                          onClick={() => tick(item)}
                          className={`flex min-h-9 w-full items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#21579f] ${item.done ? "bg-emerald-100 text-emerald-800 hover:bg-emerald-200" : "text-slate-500 hover:bg-[#21579f]/10"}`}
                        >
                          {item.done ? <FiCheck className="h-[18px] w-[18px]" strokeWidth={3} aria-hidden /> : <span className="h-4 w-4 rounded-[3px] border-[1.5px] border-current" aria-hidden />}
                        </button>
                      </td>
                      <th scope="row" className="border-b border-r border-slate-200 p-0 text-left font-normal">
                        <button type="button" onClick={() => setDialog({ item })} className="flex min-h-9 w-full items-center px-3 py-1.5 text-left font-medium hover:text-[#21579f] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#21579f]">
                          <span className="min-w-0 break-words">{item.title}</span>
                        </button>
                      </th>
                      <td className={`${CELL} break-words`}>{nameOf(item)}</td>
                      <td className={`${CELL} tabular-nums`}>{dateText(item.due)}</td>
                      <td className={`${CELL} ${tone}`}>{item.done ? "tamamlandı" : daysLeft(today, item.due)}</td>
                      <td className={CELL}>{item.repeat ? REPEATS[item.repeat] : ""}</td>
                      <td className={CELL}><span className="line-clamp-2 break-words" title={item.note}>{item.note}</span></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </TableScroll>
        </section>
      ) : (
        <Card>
          <EmptyState icon={FiClock} title="Henüz süreli iş yok" description="E-imza, mali mühür, vekâletname, imza sirküleri ya da taksit gibi günü olan işleri ekleyin." action={<Button icon={FiPlus} onClick={add}>İş ekle</Button>} />
        </Card>
      )}
      {createPortal(
        <AnimatePresence>
          {dialog ? (
            <DeadlineForm
              key="form"
              item={dialog.item}
              data={data}
              onClose={() => setDialog(null)}
              onFail={onFail}
              onSaved={(saved) => { put(saved); setUndo(null); setDialog(null); onNotice(dialog.item ? "Değişiklikler kaydedildi" : `${saved.title} eklendi`); }}
              onRemoved={(id) => { setItems(items.filter((item) => item.id !== id)); setUndo(null); setDialog(null); onNotice("İş silindi"); }}
            />
          ) : null}
        </AnimatePresence>,
        document.body,
      )}
    </>
  );
}

function DeadlineForm({ item, data, onClose, onSaved, onRemoved, onFail }: {
  item: Deadline | null;
  data: OfficeData;
  onClose: () => void;
  onSaved: (item: Deadline) => void;
  onRemoved: (id: string) => void;
  onFail: (cause: unknown) => void;
}) {
  /** Bağlantı kopup yeniden denenirse aynı iş iki kez eklenmesin. */
  const [form, setForm] = useState<Deadline>(() => item ?? { id: crypto.randomUUID(), clientId: "", title: "", due: "", repeat: "", until: "", day: 1, note: "", done: false });
  const [asking, setAsking] = useState(false);
  const { busy, error, run } = useSubmit(onFail);
  const set = (patch: Partial<Deadline>) => setForm({ ...form, ...patch });
  const clients = data.clients.filter((client) => !client.endMonth || client.id === form.clientId);
  function submit() {
    // Yalnızca gün değişince yenilenir; 31'inden 28'ine düşmüş taksit düzenlenince 28'de kalmasın.
    const day = form.due === item?.due ? form.day : Number(form.due.slice(8));
    const saved = { ...form, title: form.title.trim(), note: form.note.trim(), until: form.repeat ? form.until : "", day };
    void run(() => saveDeadline(saved), () => onSaved(saved));
  }
  return (
    <Modal title={item ? "İşi düzenle" : "Süreli iş ekle"} onClose={onClose}>
      <form className="space-y-4" onSubmit={(event) => { event.preventDefault(); submit(); }}>
        <TextField label="İş" placeholder="E-imza" required maxLength={200} list="sureli-isler" autoComplete="off" value={form.title} onChange={(event) => set({ title: event.target.value })} />
        <datalist id="sureli-isler">{TITLES.map((title) => <option key={title} value={title} />)}</datalist>
        <SelectField label="Mükellef" value={form.clientId} onChange={(event) => set({ clientId: event.target.value })}>
          <option value="">{OFFICE}</option>
          {clients.map((client) => <option key={client.id} value={client.id}>{client.name}</option>)}
        </SelectField>
        <TextField label={form.repeat ? "Sıradaki gün" : "Son gün"} required type="date" min="2000-01-01" max="2099-12-31" value={form.due} onChange={(event) => set({ due: event.target.value })} />
        <SelectField label="Tekrar" value={form.repeat} onChange={(event) => set({ repeat: event.target.value as Repeat })}>
          {Object.entries(REPEATS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </SelectField>
        {form.repeat ? (
          <TextField label={form.repeat === "ay" ? "Son taksit günü" : "Biteceği gün"} optional hint="Boş bırakırsanız siz silene kadar tekrarlar" type="date" min={form.due || "2000-01-01"} max="2099-12-31" value={form.until} onChange={(event) => set({ until: event.target.value })} />
        ) : null}
        <TextAreaField label="Not" optional rows={3} maxLength={2000} value={form.note} onChange={(event) => set({ note: event.target.value })} />
        {error ? <Alert tone="err">{error}</Alert> : null}
        <Button type="submit" busy={busy} className="h-12 w-full text-base">{item ? "Değişiklikleri kaydet" : "İşi ekle"}</Button>
        {!item ? null : asking ? (
          <div className="space-y-3 rounded-xl border border-red-200 p-4">
            <p className="text-sm text-slate-700">İş silinir ve geri getirilemez.</p>
            <div className="flex gap-2">
              <Button variant="neutral" className="flex-1" onClick={() => setAsking(false)}>Vazgeç</Button>
              <Button variant="danger" icon={FiTrash2} busy={busy} className="flex-1" onClick={() => void run(() => deleteDeadline(item.id), () => onRemoved(item.id))}>Sil</Button>
            </div>
          </div>
        ) : <Button variant="neutral" icon={FiTrash2} className="w-full" onClick={() => setAsking(true)}>Sil</Button>}
      </form>
    </Modal>
  );
}
