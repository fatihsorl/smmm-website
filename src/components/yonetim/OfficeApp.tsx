"use client";

import { AnimatePresence } from "framer-motion";
import { useCallback, useEffect, useState } from "react";
import { FiChevronRight, FiLock, FiSearch, FiUpload, FiUserPlus, FiUsers } from "react-icons/fi";
import { createPortal } from "react-dom";
import { Avatar } from "@/components/masraf/visuals";
import { formatAmount, messageOf } from "@/lib/masraf-store";
import ClientCard from "@/components/yonetim/ClientCard";
import { ClientForm, ImportForm, PasswordForm, SecretsForm } from "@/components/yonetim/ClientForms";
import OfficeArchive from "@/components/yonetim/OfficeArchive";
import OfficeReceipts from "@/components/yonetim/OfficeReceipts";
import OfficeVault from "@/components/yonetim/OfficeVault";
import OfficeBoard, { type CellTarget } from "@/components/yonetim/OfficeBoard";
import { loadOffice, matches, saveMark, SessionExpired, TYPE_LABELS } from "@/components/yonetim/store";
import { Alert, Button, Card, EmptyState, Modal, PageHeader, Spinner, Toast } from "@/components/panel/ui";
import { isOpen, KIND_LABELS, markKey, monthLabel, type MarkStatus } from "@/lib/office/rules";
import type { OfficeClient, OfficeData } from "@/lib/office/types";

type Dialog =
  | { type: "client"; client: OfficeClient | null }
  | { type: "secrets"; client: OfficeClient }
  | { type: "import" }
  | { type: "password" }
  | ({ type: "cell" } & CellTarget);

export type OfficeView = "board" | "clients" | "receipts" | "vault" | "archive";

export default function OfficeApp({ view, clientId, onClient, onExpired }: {
  view: OfficeView;
  /** Kartı açık olan mükellef. */
  clientId: string | null;
  onClient: (id: string | null) => void;
  onExpired: () => void;
}) {
  const [data, setData] = useState<OfficeData | null>(null);
  const [error, setError] = useState("");
  const [month, setMonth] = useState("");
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [notice, setNotice] = useState("");
  const clearNotice = useCallback(() => setNotice(""), []);

  const fail = useCallback((cause: unknown) => {
    if (cause instanceof SessionExpired) {
      onExpired();
    }
  }, [onExpired]);

  const reload = useCallback(async () => {
    try {
      const next = await loadOffice();
      setData(next);
      setMonth((value) => value || next.today.slice(0, 7));
      setError("");
    } catch (cause) {
      fail(cause);
      setError(messageOf(cause));
    }
  }, [fail]);

  useEffect(() => {
    void reload();
    // Panel günlerce açık kalırsa "bugün" ve son günler eskimesin.
    const refresh = () => document.visibilityState === "visible" && void reload();
    document.addEventListener("visibilitychange", refresh);
    return () => document.removeEventListener("visibilitychange", refresh);
  }, [reload]);

  async function mark(target: CellTarget, status: MarkStatus | null, message: string) {
    const key = markKey(target.client.id, target.month, target.kind);
    const before = data?.marks[key];
    const put = (value: OfficeData["marks"][string] | undefined) =>
      setData((current) => {
        if (!current) {
          return current;
        }
        const marks = { ...current.marks };
        if (value) {
          marks[key] = value;
        } else {
          delete marks[key];
        }
        return { ...current, marks };
      });
    setDialog(null);
    setError("");
    put(status ? { status, at: new Date().toISOString() } : undefined);
    try {
      await saveMark(target.client.id, target.month, target.kind, status);
      setNotice(message);
    } catch (cause) {
      // Kaydedilemeyen işaret ekranda onaylı kalmaz.
      put(before);
      fail(cause);
      setError(`${target.client.name}, ${KIND_LABELS[target.kind]} kaydedilmedi. ${messageOf(cause)}`);
    }
  }

  /** Bekleyen tek dokunuşla onaylanır; geri alma ve elle açma sorar. */
  function pick(target: CellTarget) {
    if (target.obligation?.state === "bekliyor") {
      void mark(target, "onay", `${target.client.name}: ${KIND_LABELS[target.kind]} onaylandı`);
    } else {
      setDialog({ type: "cell", ...target });
    }
  }

  if (!data || !month) {
    return error ? (
      <Card><EmptyState icon={FiUsers} title="Liste açılamadı" description={error} action={<Button onClick={() => void reload()}>Tekrar dene</Button>} /></Card>
    ) : (
      <div className="flex justify-center py-24 text-[#21579f]"><Spinner className="h-8 w-8" /></div>
    );
  }

  const client = data.clients.find((item) => item.id === clientId);
  const close = () => setDialog(null);
  return (
    <>
      {error ? <div className="mb-4"><Alert tone="err">{error}</Alert></div> : null}
      {client ? (
        <ClientCard
          client={client}
          data={data}
          month={month}
          onMonth={setMonth}
          onBack={() => onClient(null)}
          onPick={pick}
          onSkip={(target) => void mark(target, "yok", `${KIND_LABELS[target.kind]} bu ay verilmeyecek olarak işaretlendi`)}
          onEdit={() => setDialog({ type: "client", client })}
          onEditSecrets={() => setDialog({ type: "secrets", client })}
          onNotice={setNotice}
          onExpired={onExpired}
        />
      ) : view === "board" ? (
        <OfficeBoard
          data={data}
          month={month}
          onMonth={setMonth}
          onPick={pick}
          onOpenClient={onClient}
          onImport={() => setDialog({ type: "import" })}
          onAdd={() => setDialog({ type: "client", client: null })}
        />
      ) : view === "receipts" ? (
        <OfficeReceipts data={data} onData={setData} onReload={reload} onOpenClient={onClient} onNotice={setNotice} onFail={fail} />
      ) : view === "vault" ? (
        <OfficeVault clients={data.clients} onNotice={setNotice} onFail={fail} />
      ) : view === "archive" ? (
        <OfficeArchive data={data} onOpenClient={onClient} onExpired={onExpired} />
      ) : (
        <ClientList data={data} onOpen={onClient} onDialog={setDialog} />
      )}

      {/* Sayfa geçiş animasyonu içindeki katmanlara takılmasın diye gövdeye çizilir. */}
      {createPortal(
        <>
          <AnimatePresence>
            {dialog?.type === "client" ? (
              <ClientForm
                key="client"
                client={dialog.client}
                today={data.today}
                onClose={close}
                onFail={fail}
                onSaved={(saved) => {
                  const added = !dialog.client;
                  setData((current) => current && {
                    ...current,
                    clients: [...current.clients.filter((item) => item.id !== saved.id), saved].sort((a, b) => a.name.localeCompare(b.name, "tr")),
                  });
                  close();
                  setNotice(added ? "Mükellef eklendi" : "Değişiklikler kaydedildi");
                  if (added) {
                    onClient(saved.id);
                  }
                }}
              />
            ) : null}
            {dialog?.type === "secrets" ? (
              <SecretsForm key="secrets" client={dialog.client} onClose={close} onFail={fail} onSaved={() => { close(); setNotice("Giriş bilgileri kaydedildi"); }} />
            ) : null}
            {dialog?.type === "import" ? (
              <ImportForm key="import" onClose={close} onFail={fail} onDone={(added) => { close(); setNotice(`${added} mükellef eklendi`); void reload(); }} />
            ) : null}
            {dialog?.type === "password" ? (
              <PasswordForm key="password" onClose={close} onFail={fail} onSaved={() => { close(); setNotice("Şifre değişti"); }} />
            ) : null}
            {dialog?.type === "cell" ? <CellDialog key="cell" target={dialog} onClose={close} onMark={mark} /> : null}
          </AnimatePresence>
          <Toast message={notice} onDone={clearNotice} />
        </>,
        document.body,
      )}
    </>
  );
}

function CellDialog({ target, onClose, onMark }: {
  target: CellTarget;
  onClose: () => void;
  onMark: (target: CellTarget, status: MarkStatus | null, message: string) => Promise<void>;
}) {
  const { client, kind, month, obligation } = target;
  const label = KIND_LABELS[kind];
  // Elle açılmış beyanname geri alınınca kapanmaz, yeniden bekleyen olur.
  const reopen: MarkStatus | null = isOpen(client, kind, month) ? null : "acik";
  const [title, description, action, status, message] = !obligation
    ? ([`${label} açılsın mı?`, `${client.name} için ${label} normalde ${monthLabel(month)} listesinde yok. Yalnızca bu ay için açılır.`, "Bu ay için aç", "acik", `${client.name}: ${label} bu ay için açıldı`] as const)
    : obligation.state === "onay"
      ? ([`${label} onayı geri alınsın mı?`, `${client.name}, ${monthLabel(month)}. Beyanname yeniden bekleyenlere döner.`, "Onayı geri al", reopen, `${client.name}: ${label} yeniden bekliyor`] as const)
      : ([`${label} yeniden açılsın mı?`, `${client.name}, ${monthLabel(month)}. Beyanname bekleyenlere eklenir.`, "Yeniden aç", reopen, `${client.name}: ${label} yeniden bekliyor`] as const);
  return (
    <Modal title={title} onClose={onClose}>
      <p className="text-sm leading-relaxed text-slate-600">{description}</p>
      <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button variant="neutral" onClick={onClose}>Vazgeç</Button>
        <Button onClick={() => void onMark(target, status, message)}>{action}</Button>
      </div>
    </Modal>
  );
}

function ClientList({ data, onOpen, onDialog }: {
  data: OfficeData;
  onOpen: (id: string) => void;
  onDialog: (dialog: Dialog) => void;
}) {
  const [query, setQuery] = useState("");
  const [ended, setEnded] = useState(false);
  const endedCount = data.clients.filter((client) => client.endMonth).length;
  const list = data.clients.filter((client) => matches(client, query) && (ended || !client.endMonth));
  return (
    <>
      <PageHeader
        title="Mükellefler"
        description={`${data.clients.length - endedCount} mükellef takip ediliyor.`}
        actions={
          <>
            <Button icon={FiUserPlus} onClick={() => onDialog({ type: "client", client: null })}>Mükellef ekle</Button>
            <Button variant="outline" icon={FiUpload} onClick={() => onDialog({ type: "import" })}>Excel’den aktar</Button>
            <Button variant="neutral" icon={FiLock} onClick={() => onDialog({ type: "password" })}>Şifremi değiştir</Button>
          </>
        }
      />
      <Card>
        <label className="group relative block p-3">
          <span className="sr-only">Mükellef ara</span>
          <FiSearch className="pointer-events-none absolute left-7 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-slate-400 group-focus-within:text-[#21579f]" aria-hidden />
          <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Mükellef adı veya vergi no ara" className="h-12 w-full rounded-xl bg-slate-50 pl-11 pr-4 text-base outline-none transition focus:bg-white focus:ring-4 focus:ring-[#21579f]/15 sm:text-sm" />
        </label>
        <ul className="divide-y divide-slate-100 border-t border-slate-100">
          {list.map((client) => (
            <li key={client.id}>
              <button type="button" onClick={() => onOpen(client.id)} className="flex w-full items-center gap-4 px-4 py-3 text-left transition hover:bg-[#21579f]/5 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-inset focus-visible:ring-[#21579f]/25 sm:px-5">
                <Avatar name={client.name} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{client.name}</span>
                  <span className="block truncate text-sm text-slate-500">{client.endMonth ? `Takibi ${monthLabel(client.endMonth)} sonunda bitti` : client.fullName || TYPE_LABELS[client.type]}</span>
                </span>
                <span className="hidden w-32 text-sm tabular-nums text-slate-600 md:block">{client.taxNo || client.tckn}</span>
                <span className="hidden w-32 text-right text-sm font-medium tabular-nums sm:block">{client.fee ? formatAmount(client.fee) : ""}</span>
                <FiChevronRight className="h-5 w-5 shrink-0 text-slate-400" aria-hidden />
              </button>
            </li>
          ))}
        </ul>
        {list.length ? null : <EmptyState icon={FiUsers} title={query ? "Mükellef bulunamadı" : "Henüz mükellef yok"} description={query ? "Farklı bir ad ya da vergi no yazın." : "Excel’den aktarın ya da elle ekleyin."} />}
        {endedCount ? (
          <button type="button" onClick={() => setEnded((value) => !value)} className="min-h-12 w-full border-t border-slate-100 text-sm font-medium text-[#21579f] hover:bg-slate-50">
            {ended ? "Takibi bitenleri gizle" : `Takibi biten ${endedCount} mükellefi göster`}
          </button>
        ) : null}
      </Card>
    </>
  );
}

