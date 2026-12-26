"use client";

import { AnimatePresence } from "framer-motion";
import { useCallback, useEffect, useState } from "react";
import { FiCreditCard, FiList, FiLock, FiPlus, FiSettings, FiUser, FiUserPlus, FiUsers } from "react-icons/fi";
import ClientDetail from "@/components/masraf/ClientDetail";
import { ClientForm, EntryForm, PasswordCard } from "@/components/masraf/forms";
import { ClientList, EntryList, SearchBox } from "@/components/masraf/lists";
import { entryDetail, entryTitle } from "@/components/masraf/statement";
import { LoginScreen, PanelLoading, PanelShell } from "@/components/panel/PanelShell";
import {
  Alert,
  AnimatedNumber,
  BalanceCard,
  Button,
  Card,
  EmptyState,
  Modal,
  PageHeader,
  PasswordField,
  StatTile,
  TextField,
  Toast,
} from "@/components/panel/ui";
import {
  api,
  deleteClient,
  deleteEntry,
  formatAmount,
  loadAll,
  messageOf,
  postJson,
  saveClient,
  saveEntry,
  SessionExpired,
  totalsOf,
  type Client,
  type Entry,
} from "@/lib/masraf-store";

const SUBTITLE = "Masraf takip paneli";

const NAV_ITEMS = [
  { key: "clients" as const, label: "Müvekkiller", icon: FiUsers },
  { key: "entries" as const, label: "Hareketler", icon: FiList },
  { key: "account" as const, label: "Hesabım", icon: FiSettings },
];

type View = (typeof NAV_ITEMS)[number]["key"];

type Dialog =
  | { kind: "client" }
  | { kind: "entry"; type: Entry["type"] }
  | { kind: "deleteEntry"; entry: Entry }
  | { kind: "deleteClient"; client: Client; count: number };

const matches = (query: string, ...values: string[]) =>
  values.join(" ").toLocaleLowerCase("tr").includes(query.trim().toLocaleLowerCase("tr"));

function Login({ notice, onDone }: { notice: string; onDone: () => void }) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState(notice);
  const [busy, setBusy] = useState(false);

  async function submit() {
    setBusy(true);
    setError("");
    try {
      await postJson("/login", { username, password });
      onDone();
    } catch (cause) {
      setError(messageOf(cause));
      setBusy(false);
    }
  }

  return (
    <LoginScreen
      subtitle={SUBTITLE}
      eyebrow="Avukat paneli"
      title="Müvekkil masraflarınız tek yerde"
      description="Fişi yükleyin, müvekkile yazın, alacağınızı her an görün."
      formDescription="Masraflarınıza ulaşmak için kullanıcı adınızı ve şifrenizi yazın."
      footer="Şifrenizi unuttuysanız Soral Danışmanlık ile iletişime geçin."
      error={error}
      busy={busy}
      onSubmit={() => void submit()}
    >
      <TextField
        label="Kullanıcı adı"
        icon={FiUser}
        placeholder="Kullanıcı adınızı yazın"
        autoComplete="username"
        autoCapitalize="none"
        spellCheck={false}
        required
        value={username}
        onChange={(event) => setUsername(event.target.value)}
      />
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

export default function MasrafApp() {
  const [authenticated, setAuthenticated] = useState<boolean | null>(null);
  const [userName, setUserName] = useState("");
  const [clients, setClients] = useState<Client[]>([]);
  const [entries, setEntries] = useState<Entry[]>([]);
  const [view, setView] = useState<View>("clients");
  const [selectedId, setSelectedId] = useState("");
  const [query, setQuery] = useState("");
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");
  const clearToast = useCallback(() => setToast(""), []);

  /** İşlemi yapar, listeyi tazeler; başarısızsa pencereyi açık bırakır. */
  const run = useCallback(async (action?: () => Promise<unknown>, doneMessage = "") => {
    setBusy(true);
    setError("");
    try {
      await action?.();
      const data = await loadAll();
      setUserName(data.name);
      setClients(data.clients);
      setEntries(data.entries);
      setAuthenticated(true);
      setDialog(null);
      setToast(doneMessage);
      return true;
    } catch (cause) {
      if (cause instanceof SessionExpired) {
        setAuthenticated(false);
        setDialog(null);
        setError(action ? cause.message : "");
      } else {
        setError(messageOf(cause));
      }
      return false;
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    void run();
  }, [run]);

  async function logout() {
    try {
      await api("/logout", { method: "POST" });
    } catch (cause) {
      if (!(cause instanceof SessionExpired)) {
        setError(messageOf(cause));
        return;
      }
    }
    // Ekrandaki müvekkil bilgileri de bellekten gitsin.
    window.location.reload();
  }

  function navigate(next: View, clientId = "") {
    setView(next);
    setSelectedId(clientId);
    setQuery("");
    setError("");
    window.scrollTo(0, 0);
  }

  function openDialog(next: Dialog | null) {
    setError("");
    setDialog(next);
  }

  if (authenticated === null) {
    return error ? (
      <div className="mx-auto max-w-md space-y-4 px-4 py-20">
        <Alert tone="err">{error}</Alert>
        <Button busy={busy} onClick={() => void run()}>Tekrar dene</Button>
      </div>
    ) : (
      <PanelLoading />
    );
  }

  if (!authenticated) {
    return <Login notice={error} onDone={() => void run()} />;
  }

  const selected = view === "clients" ? clients.find((client) => client.id === selectedId) : undefined;
  const nameOf = (entry: Entry) => clients.find((client) => client.id === entry.clientId)?.name ?? "";
  const rows = clients
    .map((client) => ({
      client,
      ...totalsOf(entries.filter((entry) => entry.clientId === client.id)),
    }))
    .sort((a, b) => b.due - a.due);
  const totals = totalsOf(entries);
  const totalDue = rows.reduce((sum, row) => sum + Math.max(0, row.due), 0);
  const visibleRows = rows.filter(({ client }) => matches(query, client.name, client.caseNo, client.phone));
  const visibleEntries = entries.filter((entry) =>
    matches(query, nameOf(entry), entryTitle(entry), entryDetail(entry)),
  );
  const askDeleteEntry = (entry: Entry) => openDialog({ kind: "deleteEntry", entry });
  const noMatch = <p className="px-4 py-10 text-center text-sm text-slate-500">Aramanıza uyan kayıt yok.</p>;
  const entryActions = (
    <>
      <Button icon={FiPlus} onClick={() => openDialog({ kind: "entry", type: "masraf" })}>Masraf ekle</Button>
      <Button variant="outline" icon={FiCreditCard} onClick={() => openDialog({ kind: "entry", type: "odeme" })}>
        Ödeme aldım
      </Button>
    </>
  );
  const formProps = { busy, error, onCancel: () => openDialog(null) };

  return (
    <>
    <PanelShell
      subtitle={SUBTITLE}
      items={NAV_ITEMS}
      active={view}
      pageKey={`${view}-${selected?.id ?? ""}`}
      onSelect={(key) => navigate(key)}
      onLogout={() => void logout()}
    >
      {error && !dialog ? (
        <div className="mb-4 print:hidden"><Alert tone="err">{error}</Alert></div>
      ) : null}

      {selected ? (
        <ClientDetail
          key={selected.id}
          client={selected}
          entries={entries.filter((entry) => entry.clientId === selected.id)}
          onBack={() => navigate("clients")}
          onAdd={(type) => openDialog({ kind: "entry", type })}
          onDeleteEntry={askDeleteEntry}
          onDeleteClient={() =>
            openDialog({
              kind: "deleteClient",
              client: selected,
              count: entries.filter((entry) => entry.clientId === selected.id).length,
            })
          }
        />
      ) : null}

      {view === "clients" && !selected ? (
        <>
          <PageHeader
            title="Müvekkiller"
            description="Kime ne harcadığınızı ve alacağınızı görün."
            actions={
              clients.length > 0 ? (
                <>
                  <Button icon={FiPlus} onClick={() => openDialog({ kind: "entry", type: "masraf" })}>Masraf ekle</Button>
                  <Button variant="outline" icon={FiUserPlus} onClick={() => openDialog({ kind: "client" })}>
                    Müvekkil ekle
                  </Button>
                </>
              ) : null
            }
          />
          {clients.length > 0 ? (
            <div className="mb-4 grid gap-3 lg:grid-cols-[1fr_14rem]">
              <BalanceCard
                label="Toplam alacağınız"
                value={<AnimatedNumber value={totalDue} format={formatAmount} />}
                ratio={totals.spent ? (totals.spent - totalDue) / totals.spent : 0}
                caption={totalDue > 0 ? `${rows.filter((row) => row.due > 0).length} müvekkilden alacağınız var` : "Bekleyen alacağınız yok"}
              />
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-1">
                <StatTile label="Toplam masraf" value={<AnimatedNumber value={totals.spent} format={formatAmount} />} />
                <StatTile label="Alınan" value={<AnimatedNumber value={totals.paid} format={formatAmount} />} />
              </div>
            </div>
          ) : null}
          <Card className="overflow-hidden">
            {clients.length > 0 ? (
              <>
                <SearchBox value={query} placeholder="Müvekkil veya dosya no ara" onChange={setQuery} />
                {visibleRows.length > 0 ? (
                  <ClientList rows={visibleRows} onSelect={(id) => navigate("clients", id)} />
                ) : noMatch}
              </>
            ) : (
              <EmptyState
                icon={FiUsers}
                title="İlk müvekkilinizi ekleyin"
                description="Sonra masraf fişlerini yükleyip bu müvekkile yazabilirsiniz."
                action={<Button icon={FiUserPlus} onClick={() => openDialog({ kind: "client" })}>Müvekkil ekle</Button>}
              />
            )}
          </Card>
        </>
      ) : null}

      {view === "entries" ? (
        <>
          <PageHeader
            title="Hareketler"
            description="Tüm masraflar ve alınan ödemeler, yeniden eskiye."
            actions={clients.length > 0 ? entryActions : null}
          />
          <Card className="overflow-hidden">
            {entries.length > 0 ? (
              <>
                <SearchBox value={query} placeholder="Müvekkil, satıcı, fiş no veya not ara" onChange={setQuery} />
                {visibleEntries.length > 0 ? (
                  <EntryList entries={visibleEntries} clientName={nameOf} onDelete={askDeleteEntry} />
                ) : noMatch}
              </>
            ) : (
              <EmptyState
                icon={FiList}
                title="Henüz hareket yok"
                description={clients.length > 0 ? "Eklediğiniz masraf ve ödemeler burada listelenir." : "Önce Müvekkiller sayfasından bir müvekkil ekleyin."}
              />
            )}
          </Card>
        </>
      ) : null}

      {view === "account" ? (
        <>
          <PageHeader title="Hesabım" description={userName} />
          <PasswordCard />
        </>
      ) : null}

    </PanelShell>

    <AnimatePresence>
      {dialog?.kind === "client" ? (
        <Modal key="client" title="Yeni müvekkil" onClose={() => openDialog(null)}>
          <ClientForm
            {...formProps}
            onSave={(client) =>
              void run(() => saveClient(client), "Müvekkil eklendi").then((done) => done && navigate("clients", client.id))
            }
          />
        </Modal>
      ) : null}

      {dialog?.kind === "entry" ? (
        <Modal
          key="entry"
          title={dialog.type === "masraf" ? "Masraf ekle" : "Ödeme aldım"}
          description={dialog.type === "odeme" ? "Müvekkilden alınan avans veya ödeme alacağınızdan düşülür." : undefined}
          onClose={() => openDialog(null)}
        >
          <EntryForm
            {...formProps}
            type={dialog.type}
            clients={clients}
            clientId={selected?.id ?? ""}
            onSave={(entry, receipt) =>
              void run(() => saveEntry(entry, receipt), entry.type === "masraf" ? "Masraf kaydedildi" : "Ödeme kaydedildi").then(
                (done) => done && view === "clients" && navigate("clients", entry.clientId),
              )
            }
          />
        </Modal>
      ) : null}

      {dialog?.kind === "deleteEntry" || dialog?.kind === "deleteClient" ? (
        <Modal
          key="delete"
          title={dialog.kind === "deleteEntry" ? "Kayıt silinsin mi?" : "Müvekkil silinsin mi?"}
          onClose={() => openDialog(null)}
        >
          <p className="text-sm leading-relaxed text-slate-600">
            {dialog.kind === "deleteEntry"
              ? `${nameOf(dialog.entry)} için ${formatAmount(dialog.entry.amount)} tutarındaki kayıt${dialog.entry.receiptName ? " fişiyle birlikte" : ""} silinecek.`
              : `${dialog.client.name}${dialog.count ? `, ${dialog.count} hareketi ve fişleriyle birlikte` : ""} silinecek.`}{" "}
            Bu işlem geri alınamaz.
          </p>
          {error ? <div className="mt-4"><Alert tone="err">{error}</Alert></div> : null}
          <div className="mt-6 flex gap-3">
            <Button variant="neutral" className="flex-1" onClick={() => openDialog(null)}>Vazgeç</Button>
            <Button
              variant="danger"
              className="flex-1"
              busy={busy}
              onClick={() =>
                void run(() =>
                  dialog.kind === "deleteEntry" ? deleteEntry(dialog.entry.id) : deleteClient(dialog.client.id),
                  dialog.kind === "deleteEntry" ? "Kayıt silindi" : "Müvekkil silindi",
                )
              }
            >
              Sil
            </Button>
          </div>
        </Modal>
      ) : null}
    </AnimatePresence>
    <Toast message={toast} onDone={clearToast} />
    </>
  );
}
