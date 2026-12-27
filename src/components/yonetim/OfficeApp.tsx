"use client";

import { AnimatePresence } from "framer-motion";
import { useCallback, useEffect, useState } from "react";
import { FiUsers } from "react-icons/fi";
import { createPortal } from "react-dom";
import { messageOf } from "@/lib/masraf-store";
import ClientCard from "@/components/yonetim/ClientCard";
import { ClientForm, ImportForm, SecretsForm } from "@/components/yonetim/ClientForms";
import OfficeCari from "@/components/yonetim/OfficeCari";
import OfficeArchive from "@/components/yonetim/OfficeArchive";
import OfficeClients from "@/components/yonetim/OfficeClients";
import OfficeDeadlines from "@/components/yonetim/OfficeDeadlines";
import OfficeEbeyan from "@/components/yonetim/OfficeEbeyan";
import OfficeMail from "@/components/yonetim/OfficeMail";
import OfficeNotes from "@/components/yonetim/OfficeNotes";
import OfficePapers from "@/components/yonetim/OfficePapers";
import OfficeReceipts from "@/components/yonetim/OfficeReceipts";
import OfficeSettings from "@/components/yonetim/OfficeSettings";
import OfficeSlips from "@/components/yonetim/OfficeSlips";
import OfficeVault from "@/components/yonetim/OfficeVault";
import OfficeBoard, { type CellTarget } from "@/components/yonetim/OfficeBoard";
import { loadOffice, saveMark, SessionExpired } from "@/components/yonetim/store";
import { Alert, Button, Card, EmptyState, Modal, Spinner, Toast } from "@/components/panel/ui";
import { isMonth, isOpen, KIND_LABELS, markKey, monthLabel, type MarkStatus } from "@/lib/office/rules";
import type { OfficeClient, OfficeData } from "@/lib/office/types";

type Dialog =
  | { type: "client"; client: OfficeClient | null }
  | { type: "secrets"; client: OfficeClient }
  | { type: "import" }
  | ({ type: "cell" } & CellTarget);

/** Seçilen ay sayfa yenilenince de kalsın; bu ay seçiliyse saklanmaz ki ay değişince liste de ilerlesin. */
const MONTH_KEY = "yonetim-ay";

export type OfficeView = "board" | "papers" | "deadlines" | "ebeyan" | "slips" | "clients" | "receipts" | "cari" | "mail" | "vault" | "archive" | "upload" | "compare" | "settings" | "notes";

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
  /** Giriş bilgileri kaydedilince karttaki değerler yeniden okunur. */
  const [secretsVersion, setSecretsVersion] = useState(0);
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
      setMonth((value) => {
        const saved = sessionStorage.getItem(MONTH_KEY);
        return value || (isMonth(saved) ? saved : next.today.slice(0, 7));
      });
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

  const today = data?.today;
  useEffect(() => {
    if (month && today) {
      if (month === today.slice(0, 7)) {
        sessionStorage.removeItem(MONTH_KEY);
      } else {
        sessionStorage.setItem(MONTH_KEY, month);
      }
    }
  }, [month, today]);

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
          secretsVersion={secretsVersion}
          onEditSecrets={() => setDialog({ type: "secrets", client })}
          onNotice={setNotice}
          onExpired={onExpired}
        />
      ) : null}
      {/* Kart açıkken liste arkada durur; dönünce arama, seçimler ve yer aynı kalır. */}
      <div hidden={Boolean(client)}>
      {view === "board" ? (
        <OfficeBoard
          data={data}
          month={month}
          onMonth={setMonth}
          onPick={pick}
          onOpenClient={onClient}
          onImport={() => setDialog({ type: "import" })}
          onAdd={() => setDialog({ type: "client", client: null })}
        />
      ) : view === "ebeyan" ? (
        <OfficeEbeyan
          data={data}
          onOpenClient={(id, value) => { setMonth(value); onClient(id); }}
          onApprove={(items) => {
            for (const { clientId: id, month: value, kind } of items) {
              const target = data.clients.find((item) => item.id === id);
              if (target) {
                void mark({ client: target, month: value, kind, obligation: null }, "onay", items.length > 1 ? `${items.length} beyanname onaylandı` : `${target.name}: ${KIND_LABELS[kind]} onaylandı`);
              }
            }
          }}
          onNotice={setNotice}
          onFail={fail}
        />
      ) : view === "papers" ? (
        <OfficePapers data={data} month={month} onMonth={setMonth} onOpenClient={onClient} onFail={fail} />
      ) : view === "deadlines" ? (
        <OfficeDeadlines data={data} onNotice={setNotice} onFail={fail} />
      ) : view === "slips" ? (
        <OfficeSlips data={data} onReload={reload} onNotice={setNotice} onFail={fail} />
      ) : view === "receipts" ? (
        <OfficeReceipts data={data} onData={setData} onReload={reload} onOpenClient={onClient} onNotice={setNotice} onFail={fail} />
      ) : view === "cari" ? (
        <OfficeCari data={data} onReload={reload} onNotice={setNotice} onFail={fail} />
      ) : view === "mail" ? (
        <OfficeMail data={data} onReload={reload} onNotice={setNotice} onFail={fail} />
      ) : view === "vault" ? (
        <OfficeVault clients={data.clients} onNotice={setNotice} onFail={fail} />
      ) : view === "notes" ? (
        <OfficeNotes onNotice={setNotice} onFail={fail} />
      ) : view === "settings" ? (
        <OfficeSettings onNotice={setNotice} onFail={fail} />
      ) : view === "archive" ? (
        <OfficeArchive data={data} onOpenClient={onClient} onExpired={onExpired} />
      ) : view === "clients" ? (
        <OfficeClients
          clients={data.clients}
          onOpen={onClient}
          onAdd={() => setDialog({ type: "client", client: null })}
          onImport={() => setDialog({ type: "import" })}
          onNotice={setNotice}
          onFail={fail}
        />
      ) : null}
      </div>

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
                  setNotice(added ? `${saved.name} eklendi` : "Değişiklikler kaydedildi");
                }}
              />
            ) : null}
            {dialog?.type === "secrets" ? (
              <SecretsForm key="secrets" client={dialog.client} onClose={close} onFail={fail} onSaved={() => { close(); setSecretsVersion((value) => value + 1); setNotice("Giriş bilgileri kaydedildi"); }} />
            ) : null}
            {dialog?.type === "import" ? (
              <ImportForm key="import" onClose={close} onFail={fail} onDone={(added) => { close(); setNotice(`${added} mükellef eklendi`); void reload(); }} />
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
