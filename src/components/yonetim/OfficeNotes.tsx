"use client";

import { AnimatePresence } from "framer-motion";
import { useCallback, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { FiArrowLeft, FiBookOpen, FiCopy, FiEdit2, FiPlus, FiSearch, FiTrash2 } from "react-icons/fi";
import { messageOf } from "@/lib/masraf-store";
import { Alert, Button, Card, EmptyState, Modal, PageHeader, Spinner, TextAreaField, TextField } from "@/components/panel/ui";
import { deleteNote, loadNotes, saveNote } from "@/components/yonetim/store";
import { useSubmit } from "@/components/yonetim/use-cari";
import type { Note } from "@/lib/office/types";

const dayOf = (at: string) => new Date(at).toLocaleDateString("tr-TR", { day: "numeric", month: "long", year: "numeric" });
const fold = (value: string) => value.toLocaleLowerCase("tr");

export default function OfficeNotes({ onNotice, onFail }: { onNotice: (message: string) => void; onFail: (cause: unknown) => void }) {
  const [notes, setNotes] = useState<Note[] | null>(null);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  /** Telefonda boşken liste, doluyken not görünür; geniş ekranda ikisi yan yana durur. */
  const [openId, setOpenId] = useState("");
  const [dialog, setDialog] = useState<{ type: "form"; note: Note | null } | { type: "remove"; note: Note } | null>(null);

  const load = useCallback(async () => {
    try {
      setNotes(await loadNotes());
      setError("");
    } catch (cause) {
      onFail(cause);
      setError(messageOf(cause));
    }
  }, [onFail]);
  useEffect(() => void load(), [load]);

  if (!notes) {
    return error ? (
      <Card><EmptyState icon={FiBookOpen} title="Notlar açılamadı" description={error} action={<Button onClick={() => void load()}>Tekrar dene</Button>} /></Card>
    ) : <div className="flex justify-center py-24 text-[#21579f]"><Spinner className="h-8 w-8" /></div>;
  }

  const list = notes.filter((note) => fold(`${note.title} ${note.body}`).includes(fold(query.trim())));
  const shown = list.find((note) => note.id === openId) ?? list[0];
  const reading = Boolean(shown && shown.id === openId);
  const add = () => setDialog({ type: "form", note: null });
  const copy = (note: Note) =>
    navigator.clipboard.writeText([note.title, note.body].filter(Boolean).join("\n\n"))
      .then(() => onNotice("Not kopyalandı"), () => onNotice("Kopyalanamadı, elle seçip kopyalayın"));

  return (
    <>
      <div className={reading ? "hidden lg:block" : ""}>
        <PageHeader title="Notlar" actions={notes.length ? <Button icon={FiPlus} onClick={add}>Not ekle</Button> : undefined} />
      </div>
      {notes.length ? (
        <div className="grid items-start gap-4 lg:grid-cols-[300px_minmax(0,1fr)] xl:grid-cols-[360px_minmax(0,1fr)]">
          <div className={`min-w-0 space-y-3 ${reading ? "hidden lg:block" : ""}`}>
            <label className="relative block">
              <span className="sr-only">Notlarda ara</span>
              <FiSearch className="pointer-events-none absolute left-4 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-slate-400" aria-hidden />
              <input
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Notlarda ara"
                className="h-12 w-full rounded-xl border border-slate-200 bg-white pl-11 pr-4 text-base outline-none placeholder:text-slate-400 focus:border-[#21579f] focus:ring-4 focus:ring-[#21579f]/15"
              />
            </label>
            {list.length ? (
              <ul className="divide-y divide-slate-200 overflow-hidden rounded-lg border border-slate-300 bg-white">
                {list.map((note) => (
                  <li key={note.id}>
                    <button
                      type="button"
                      aria-current={note.id === shown?.id}
                      onClick={() => setOpenId(note.id)}
                      className={`block w-full px-4 py-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#21579f] ${
                        note.id === shown?.id ? "hover:bg-[#21579f]/5 lg:bg-[#21579f]/10" : "hover:bg-[#21579f]/5"
                      }`}
                    >
                      <span className="line-clamp-2 break-words font-medium leading-snug">{note.title}</span>
                      <span className="mt-1 block text-xs text-slate-500">{dayOf(note.at)}</span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : <p className="px-1 text-sm text-slate-600">Bu aramaya uyan not yok.</p>}
          </div>
          {shown ? (
            <article className={`min-w-0 rounded-lg border border-slate-300 bg-white ${reading ? "" : "hidden lg:block"}`}>
              <header className="border-b border-slate-200 px-4 py-4 sm:px-6">
                <button type="button" onClick={() => setOpenId("")} className="mb-3 inline-flex min-h-10 items-center gap-2 text-sm font-medium text-[#21579f] lg:hidden">
                  <FiArrowLeft className="h-4 w-4" aria-hidden />Notlar
                </button>
                <h2 className="break-words text-lg font-semibold leading-snug">{shown.title}</h2>
                <p className="mt-1 text-xs text-slate-500">{dayOf(shown.at)}</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <Button variant="outline" icon={FiCopy} onClick={() => void copy(shown)}>Kopyala</Button>
                  <Button variant="neutral" icon={FiEdit2} onClick={() => setDialog({ type: "form", note: shown })}>Düzenle</Button>
                  <Button variant="neutral" icon={FiTrash2} onClick={() => setDialog({ type: "remove", note: shown })}>Sil</Button>
                </div>
              </header>
              <p className="whitespace-pre-wrap break-words px-4 py-5 text-base leading-relaxed text-slate-800 sm:px-6">{shown.body}</p>
            </article>
          ) : null}
        </div>
      ) : (
        <Card>
          <EmptyState icon={FiBookOpen} title="Henüz not yok" description="Sonradan bakmak istediğiniz bilgileri buraya yazın." action={<Button icon={FiPlus} onClick={add}>Not ekle</Button>} />
        </Card>
      )}
      {createPortal(
        <AnimatePresence>
          {dialog?.type === "form" ? (
            <NoteForm
              key="form"
              note={dialog.note}
              onClose={() => setDialog(null)}
              onFail={onFail}
              onSaved={(saved) => {
                setNotes(dialog.note ? notes.map((note) => (note.id === saved.id ? saved : note)) : [saved, ...notes]);
                if (!dialog.note) {
                  setQuery("");
                }
                setOpenId(saved.id);
                setDialog(null);
              }}
            />
          ) : null}
          {dialog?.type === "remove" ? (
            <RemoveNote
              key="remove"
              note={dialog.note}
              onClose={() => setDialog(null)}
              onFail={onFail}
              onDone={() => {
                setNotes(notes.filter((note) => note.id !== dialog.note.id));
                setOpenId("");
                setDialog(null);
              }}
            />
          ) : null}
        </AnimatePresence>,
        document.body,
      )}
    </>
  );
}

function NoteForm({ note, onClose, onSaved, onFail }: {
  note: Note | null;
  onClose: () => void;
  onSaved: (note: Note) => void;
  onFail: (cause: unknown) => void;
}) {
  const [title, setTitle] = useState(note?.title ?? "");
  const [body, setBody] = useState(note?.body ?? "");
  /** Bağlantı kopup yeniden denenirse aynı not iki kez eklenmesin. */
  const [id] = useState(() => note?.id ?? crypto.randomUUID());
  const { busy, error, run } = useSubmit(onFail);
  return (
    <Modal wide title={note ? "Notu düzenle" : "Not ekle"} onClose={onClose}>
      <form
        className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          const saved = { id, title: title.trim(), body: body.trim(), at: note?.at ?? new Date().toISOString() };
          void run(() => saveNote(saved), () => onSaved(saved));
        }}
      >
        <TextField label="Başlık" placeholder="Notun adı" required maxLength={200} value={title} onChange={(event) => setTitle(event.target.value)} />
        <TextAreaField label="Not" placeholder="Metni yazın ya da yapıştırın" rows={12} maxLength={20000} value={body} onChange={(event) => setBody(event.target.value)} />
        {error ? <Alert tone="err">{error}</Alert> : null}
        <Button type="submit" busy={busy} className="h-12 w-full text-base">{note ? "Değişiklikleri kaydet" : "Notu ekle"}</Button>
      </form>
    </Modal>
  );
}

function RemoveNote({ note, onClose, onDone, onFail }: { note: Note; onClose: () => void; onDone: () => void; onFail: (cause: unknown) => void }) {
  const { busy, error, run } = useSubmit(onFail);
  return (
    <Modal title="Not silinsin mi?" onClose={onClose}>
      <p className="text-sm leading-relaxed text-slate-600">“{note.title}” silinir ve geri getirilemez.</p>
      {error ? <div className="mt-4"><Alert tone="err">{error}</Alert></div> : null}
      <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button variant="neutral" onClick={onClose}>Vazgeç</Button>
        <Button icon={FiTrash2} busy={busy} onClick={() => void run(() => deleteNote(note.id), onDone)}>Sil</Button>
      </div>
    </Modal>
  );
}
