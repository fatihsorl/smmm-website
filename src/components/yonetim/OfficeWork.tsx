"use client";

import { AnimatePresence } from "framer-motion";
import { useCallback, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { FiArrowLeft, FiCode, FiCreditCard, FiEdit2, FiPlus, FiSearch, FiTrash2, FiUsers } from "react-icons/fi";
import { formatAmount, formatDate, messageOf, parseAmount, todayIso } from "@/lib/masraf-store";
import { Alert, Button, Card, EmptyState, Modal, PageHeader, SelectField, Spinner, StatTile, TextAreaField, TextField, Toast } from "@/components/panel/ui";
import { deleteWork, loadWork, saveWork, SessionExpired } from "@/components/yonetim/store";
import { useSubmit, type FormProps } from "@/components/yonetim/use-cari";
import { balanceOf, byDue, isRunning, JOB_LABELS, JOB_STATUSES, type Customer, type Job, type JobStatus, type Payment, type WorkData } from "@/lib/office/work";

export type WorkView = "jobs" | "customers" | "payments";
type Dialog = { type: "customer"; item: Customer | null } | { type: "job"; item: Job | null; customerId: string } | { type: "payment"; item: Payment | null; customerId: string };

const fold = (value: string) => value.toLocaleLowerCase("tr");
const TABS: Array<{ label: string; has: (job: Job) => boolean }> = [
  { label: "Sürenler", has: isRunning },
  { label: "Teklifler", has: (job) => job.status === "teklif" },
  { label: "Bitenler", has: (job) => job.status === "bitti" || job.status === "iptal" },
];

/** Yazılım işlerinin takibi: işler, danışanlar ve ödemeler. Mükellef ve muhasebe verisiyle bağı yoktur. */
export default function OfficeWork({ view, customerId, onOpen, onExpired }: {
  view: WorkView;
  /** Kartı açık olan danışan. */
  customerId: string | null;
  onOpen: (customerId: string | null) => void;
  onExpired: () => void;
}) {
  const [data, setData] = useState<WorkData | null>(null);
  const [error, setError] = useState("");
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [notice, setNotice] = useState("");
  const [query, setQuery] = useState("");
  const [tab, setTab] = useState(0);
  const clearNotice = useCallback(() => setNotice(""), []);
  const fail = useCallback((cause: unknown) => {
    if (cause instanceof SessionExpired) {
      onExpired();
    }
  }, [onExpired]);
  const load = useCallback(async () => {
    try {
      setData(await loadWork());
      setError("");
    } catch (cause) {
      fail(cause);
      setError(messageOf(cause));
    }
  }, [fail]);
  useEffect(() => void load(), [load]);

  if (!data) {
    return error ? (
      <Card><EmptyState icon={FiCode} title="Liste açılamadı" description={error} action={<Button onClick={() => void load()}>Tekrar dene</Button>} /></Card>
    ) : <div className="flex justify-center py-24 text-[#21579f]"><Spinner className="h-8 w-8" /></div>;
  }

  const today = todayIso();
  const customers = [...data.customers].sort((a, b) => a.name.localeCompare(b.name, "tr"));
  const nameOf = (id: string) => customers.find((item) => item.id === id)?.name ?? "";
  const shown = view === "customers" ? customers.find((item) => item.id === customerId) : undefined;
  const addCustomer = <Button icon={FiPlus} onClick={() => setDialog({ type: "customer", item: null })}>Danışan ekle</Button>;
  const addJob = (id = "") => <Button icon={FiPlus} onClick={() => setDialog({ type: "job", item: null, customerId: id })}>İş ekle</Button>;
  const addPayment = (id = "") => <Button variant={id ? "outline" : "primary"} icon={FiPlus} onClick={() => setDialog({ type: "payment", item: null, customerId: id })}>Ödeme ekle</Button>;

  async function setStatus(job: Job, status: JobStatus) {
    try {
      await saveWork("job", { ...job, status });
      setNotice(`${job.title}: ${JOB_LABELS[status]}`);
      await load();
    } catch (cause) {
      fail(cause);
      setError(`${job.title} kaydedilemedi. ${messageOf(cause)}`);
    }
  }

  const jobList = (jobs: Job[], withName: boolean) => (
    <ul className="divide-y divide-slate-200">
      {[...jobs].sort(byDue).map((job) => {
        const late = isRunning(job) && job.due && job.due < today;
        return (
          <li key={job.id} className="flex flex-wrap items-center gap-x-5 gap-y-2 px-4 py-3 sm:px-5">
            <button type="button" onClick={() => setDialog({ type: "job", item: job, customerId: job.customerId })} className="min-w-0 flex-1 basis-56 rounded text-left hover:text-[#21579f] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#21579f]">
              <span className="block break-words font-semibold">{job.title}</span>
              <span className="block break-words text-sm text-slate-600">
                {withName ? nameOf(job.customerId) : ""}{withName && job.due ? ", " : ""}
                {job.due ? <span className={late ? "font-medium text-red-700" : ""}>{late ? "teslim günü geçti" : "teslim"} {formatDate(job.due)}</span> : null}
              </span>
            </button>
            <span className="text-sm tabular-nums text-slate-700">{job.price ? formatAmount(job.price) : "Tutar yazılmadı"}</span>
            <select aria-label={`${job.title} durumu`} value={job.status} onChange={(event) => void setStatus(job, event.target.value as JobStatus)} className="h-10 rounded-lg border border-slate-300 bg-white px-2 text-sm">
              {JOB_STATUSES.map((status) => <option key={status} value={status}>{JOB_LABELS[status]}</option>)}
            </select>
          </li>
        );
      })}
    </ul>
  );
  const paymentList = (payments: Payment[], withName: boolean) => (
    <ul className="divide-y divide-slate-200">
      {payments.map((payment) => (
        <li key={payment.id}>
          <button type="button" onClick={() => setDialog({ type: "payment", item: payment, customerId: payment.customerId })} className="flex w-full items-center justify-between gap-4 px-4 py-3 text-left hover:bg-[#21579f]/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#21579f] sm:px-5">
            <span className="min-w-0">
              <span className="block break-words font-medium">{withName ? nameOf(payment.customerId) : formatDate(payment.date)}</span>
              <span className="block break-words text-sm text-slate-600">{[withName ? formatDate(payment.date) : "", payment.note].filter(Boolean).join(", ")}</span>
            </span>
            <span className="shrink-0 font-semibold tabular-nums text-emerald-700">{formatAmount(payment.amount)}</span>
          </button>
        </li>
      ))}
    </ul>
  );
  const balance = (id: string) => {
    const value = balanceOf(id, data);
    return value > 0 ? <span className="text-red-700">{formatAmount(value)} alacak</span> : value < 0 ? <span className="text-emerald-700">{formatAmount(-value)} fazla ödedi</span> : <span className="text-slate-600">Borcu yok</span>;
  };

  let page: React.ReactNode;
  if (!customers.length) {
    page = (
      <>
        <PageHeader title={view === "jobs" ? "İşler" : view === "customers" ? "Danışanlar" : "Ödemeler"} />
        <Card><EmptyState icon={FiUsers} title="Önce bir danışan ekleyin" description="İş yaptığınız kişi ya da firmayı ekleyin. İşleri ve ödemeleri onun altına yazarsınız." action={addCustomer} /></Card>
      </>
    );
  } else if (shown) {
    const jobs = data.jobs.filter((job) => job.customerId === shown.id);
    const payments = data.payments.filter((payment) => payment.customerId === shown.id);
    page = (
      <>
        <button type="button" onClick={() => onOpen(null)} className="mb-3 inline-flex min-h-10 items-center gap-2 text-sm font-medium text-[#21579f]"><FiArrowLeft className="h-4 w-4" aria-hidden />Danışanlar</button>
        <PageHeader title={shown.name} description={shown.contact || undefined} actions={<Button variant="neutral" icon={FiEdit2} onClick={() => setDialog({ type: "customer", item: shown })}>Düzenle</Button>} />
        <Card className="mb-4 p-4 sm:p-5">
          <p className="text-lg font-semibold tabular-nums">{balance(shown.id)}</p>
          <p className="mt-1 flex flex-wrap gap-x-5 gap-y-1 text-sm">
            {shown.phone ? <a href={`tel:${shown.phone.replace(/[^\d+]/g, "")}`} className="text-[#21579f] hover:underline">{shown.phone}</a> : null}
            {shown.email ? <a href={`mailto:${shown.email}`} className="break-all text-[#21579f] hover:underline">{shown.email}</a> : null}
          </p>
          {shown.note ? <p className="mt-3 whitespace-pre-wrap break-words text-sm text-slate-700">{shown.note}</p> : null}
        </Card>
        <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
          <Card className="overflow-hidden">
            <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-4 py-3 sm:px-5"><h2 className="font-semibold">İşler</h2>{addJob(shown.id)}</div>
            {jobs.length ? jobList(jobs, false) : <p className="px-4 py-6 text-sm text-slate-600 sm:px-5">Bu danışana yazılmış iş yok.</p>}
          </Card>
          <Card className="overflow-hidden">
            <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-4 py-3 sm:px-5"><h2 className="font-semibold">Ödemeler</h2>{addPayment(shown.id)}</div>
            {payments.length ? paymentList(payments, false) : <p className="px-4 py-6 text-sm text-slate-600 sm:px-5">Bu danışandan gelen ödeme yok.</p>}
          </Card>
        </div>
      </>
    );
  } else if (view === "customers") {
    const list = customers.filter((item) => fold(`${item.name} ${item.contact} ${item.phone} ${item.email}`).includes(fold(query.trim())));
    page = (
      <>
        <PageHeader title="Danışanlar" description={`${customers.length} danışan`} actions={addCustomer} />
        <label className="relative mb-3 block">
          <span className="sr-only">Danışan ara</span>
          <FiSearch className="pointer-events-none absolute left-4 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-slate-400" aria-hidden />
          <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Danışan ara" className="h-12 w-full rounded-xl border border-slate-200 bg-white pl-11 pr-4 text-base outline-none placeholder:text-slate-400 focus:border-[#21579f] focus:ring-4 focus:ring-[#21579f]/15" />
        </label>
        {list.length ? (
          <Card className="overflow-hidden">
            <ul className="divide-y divide-slate-200">
              {list.map((item) => {
                const running = data.jobs.filter((job) => job.customerId === item.id && isRunning(job)).length;
                return (
                  <li key={item.id}>
                    <button type="button" onClick={() => onOpen(item.id)} className="flex w-full flex-wrap items-center justify-between gap-x-6 gap-y-1 px-4 py-4 text-left hover:bg-[#21579f]/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#21579f] sm:px-5">
                      <span className="min-w-0">
                        <span className="block break-words font-semibold">{item.name}</span>
                        <span className="block break-words text-sm text-slate-600">{[item.contact, item.phone].filter(Boolean).join(", ")}</span>
                      </span>
                      <span className="text-sm tabular-nums sm:text-right">
                        <span className="block font-medium">{balance(item.id)}</span>
                        <span className="block text-slate-600">{running ? `${running} iş sürüyor` : "Süren iş yok"}</span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </Card>
        ) : <p className="px-1 text-sm text-slate-600">Bu aramaya uyan danışan yok.</p>}
      </>
    );
  } else if (view === "jobs") {
    const jobs = data.jobs.filter(TABS[tab].has);
    page = (
      <>
        <PageHeader title="İşler" actions={addJob()} />
        <div className="mb-3 flex w-fit max-w-full gap-1 overflow-x-auto rounded-xl border border-slate-300 bg-white p-1">
          {TABS.map(({ label, has }, index) => (
            <button key={label} type="button" aria-pressed={tab === index} onClick={() => setTab(index)} className={`min-h-10 shrink-0 rounded-lg px-3 text-sm font-medium ${tab === index ? "bg-[#21579f] text-white" : "text-slate-700 hover:bg-slate-100"}`}>
              {label} ({data.jobs.filter(has).length})
            </button>
          ))}
        </div>
        <Card className="overflow-hidden">
          {jobs.length ? jobList(jobs, true) : <EmptyState icon={FiCode} title={data.jobs.length ? "Burada iş yok" : "Henüz iş eklenmedi"} description="Eklediğiniz işler teslim gününe göre sıralanır." action={addJob()} />}
        </Card>
      </>
    );
  } else {
    const debtors = customers.filter((item) => balanceOf(item.id, data) > 0);
    const received = (start: string) => data.payments.filter((payment) => payment.date.startsWith(start)).reduce((sum, payment) => sum + payment.amount, 0);
    page = (
      <>
        <PageHeader title="Ödemeler" actions={addPayment()} />
        <div className="mb-4 grid gap-3 sm:grid-cols-3">
          <StatTile label="Toplam alacak" value={formatAmount(debtors.reduce((sum, item) => sum + balanceOf(item.id, data), 0))} />
          <StatTile label="Bu ay gelen" value={formatAmount(received(today.slice(0, 7)))} />
          <StatTile label="Bu yıl gelen" value={formatAmount(received(today.slice(0, 4)))} />
        </div>
        <div className="grid items-start gap-4 lg:grid-cols-2">
          <Card className="overflow-hidden">
            <h2 className="border-b border-slate-200 px-4 py-4 font-semibold sm:px-5">Alacaklar</h2>
            {debtors.length ? (
              <ul className="divide-y divide-slate-200">
                {debtors.map((item) => (
                  <li key={item.id} className="flex items-center justify-between gap-4 px-4 py-3 sm:px-5">
                    <span className="min-w-0 break-words font-medium">{item.name}<span className="block text-sm font-normal tabular-nums">{balance(item.id)}</span></span>
                    <Button variant="outline" className="shrink-0" onClick={() => setDialog({ type: "payment", item: null, customerId: item.id })}>Ödeme ekle</Button>
                  </li>
                ))}
              </ul>
            ) : <p className="px-4 py-6 text-sm text-slate-600 sm:px-5">Borcu olan danışan yok.</p>}
          </Card>
          <Card className="overflow-hidden">
            <h2 className="border-b border-slate-200 px-4 py-4 font-semibold sm:px-5">Gelen ödemeler</h2>
            {data.payments.length ? paymentList(data.payments, true) : <EmptyState icon={FiCreditCard} title="Henüz ödeme yok" />}
          </Card>
        </div>
      </>
    );
  }

  const form = {
    onClose: () => setDialog(null), onFail: fail,
    onDone: (message: string) => { setDialog(null); setNotice(message); void load(); },
  };
  return (
    <>
      {error ? <div className="mb-4"><Alert tone="err">{error}</Alert></div> : null}
      {page}
      {createPortal(
        <>
          <AnimatePresence>
            {dialog?.type === "customer" ? (
              <CustomerForm key="customer" item={dialog.item} {...form} onRemoved={() => { onOpen(null); form.onDone("Danışan silindi"); }} />
            ) : dialog?.type === "job" ? (
              <JobForm key="job" item={dialog.item} customerId={dialog.customerId} customers={customers} {...form} />
            ) : dialog?.type === "payment" ? (
              <PaymentForm key="payment" item={dialog.item} customerId={dialog.customerId} customers={customers} today={today} {...form} />
            ) : null}
          </AnimatePresence>
          <Toast message={notice} onDone={clearNotice} />
        </>,
        document.body,
      )}
    </>
  );
}

type WorkForm = FormProps & { onDone: (message: string) => void };

/** Kaydet düğmesi ve varsa iki adımlı silme. */
function FormEnd({ busy, error, label, warning, onRemove }: { busy: boolean; error: string; label: string; warning: string; onRemove?: () => void }) {
  const [asking, setAsking] = useState(false);
  return (
    <>
      {error ? <Alert tone="err">{error}</Alert> : null}
      <Button type="submit" busy={busy} className="w-full">{label}</Button>
      {!onRemove ? null : asking ? (
        <div className="space-y-3 rounded-xl border border-red-200 p-4">
          <p className="text-sm text-slate-700">{warning}</p>
          <div className="flex gap-2">
            <Button variant="neutral" className="flex-1" onClick={() => setAsking(false)}>Vazgeç</Button>
            <Button variant="danger" icon={FiTrash2} busy={busy} className="flex-1" onClick={onRemove}>Sil</Button>
          </div>
        </div>
      ) : <Button variant="neutral" icon={FiTrash2} className="w-full" onClick={() => setAsking(true)}>Sil</Button>}
    </>
  );
}

function CustomerForm({ item, onClose, onFail, onDone, onRemoved }: WorkForm & { item: Customer | null; onRemoved: () => void }) {
  /** Bağlantı kopup yeniden denenirse aynı kayıt iki kez eklenmesin. */
  const [form, setForm] = useState<Customer>(() => item ?? { id: crypto.randomUUID(), name: "", contact: "", phone: "", email: "", note: "" });
  const { busy, error, run } = useSubmit(onFail);
  const field = (key: keyof Customer) => ({ value: form[key], onChange: (event: { target: { value: string } }) => setForm({ ...form, [key]: event.target.value }) });
  return (
    <Modal title={item ? "Danışanı düzenle" : "Danışan ekle"} onClose={onClose}>
      <form className="space-y-4" onSubmit={(event) => { event.preventDefault(); void run(() => saveWork("customer", form), () => onDone(item ? "Değişiklikler kaydedildi" : `${form.name.trim()} eklendi`)); }}>
        <TextField label="Kişi ya da firma adı" required maxLength={120} {...field("name")} />
        <TextField label="Görüştüğünüz kişi" optional maxLength={120} {...field("contact")} />
        <TextField label="Telefon" optional type="tel" maxLength={40} {...field("phone")} />
        <TextField label="E-posta" optional type="email" maxLength={120} {...field("email")} />
        <TextAreaField label="Not" optional maxLength={4000} {...field("note")} />
        <FormEnd busy={busy} error={error} label={item ? "Kaydet" : "Danışanı ekle"} warning="Danışanla birlikte bütün işleri ve ödemeleri de silinir, geri getirilemez." onRemove={item ? () => void run(() => deleteWork("customer", item.id), onRemoved) : undefined} />
      </form>
    </Modal>
  );
}

function CustomerField({ value, customers, onChange }: { value: string; customers: Customer[]; onChange: (value: string) => void }) {
  return (
    <SelectField label="Danışan" required value={value} onChange={(event) => onChange(event.target.value)}>
      <option value="">Danışan seçin</option>
      {customers.map((customer) => <option key={customer.id} value={customer.id}>{customer.name}</option>)}
    </SelectField>
  );
}
const amountText = (amount: number | null | undefined) => (amount ? formatAmount(amount).replace(" TL", "") : "");

function JobForm({ item, customerId, customers, onClose, onFail, onDone }: WorkForm & { item: Job | null; customerId: string; customers: Customer[] }) {
  const [form, setForm] = useState<Job>(() => item ?? { id: crypto.randomUUID(), customerId, title: "", status: "devam", price: null, due: "", note: "" });
  const [price, setPrice] = useState(amountText(item?.price));
  const { busy, error, setError, run } = useSubmit(onFail);
  const set = (patch: Partial<Job>) => setForm({ ...form, ...patch });
  function submit() {
    const amount = parseAmount(price);
    if (price.trim() && amount === null) {
      setError("Tutarı sayı olarak yazın, örneğin 15.000");
      return;
    }
    void run(() => saveWork("job", { ...form, price: amount }), () => onDone(item ? "Değişiklikler kaydedildi" : "İş eklendi"));
  }
  return (
    <Modal title={item ? "İşi düzenle" : "İş ekle"} onClose={onClose}>
      <form className="space-y-4" onSubmit={(event) => { event.preventDefault(); submit(); }}>
        <TextField label="Yapılacak iş" placeholder="Kurumsal web sitesi" required maxLength={200} value={form.title} onChange={(event) => set({ title: event.target.value })} />
        <CustomerField value={form.customerId} customers={customers} onChange={(value) => set({ customerId: value })} />
        <SelectField label="Durum" value={form.status} onChange={(event) => set({ status: event.target.value as JobStatus })}>
          {JOB_STATUSES.map((status) => <option key={status} value={status}>{JOB_LABELS[status]}</option>)}
        </SelectField>
        <TextField label="Anlaşılan tutar" optional hint="Teklif ve iptal edilen iş alacağa yazılmaz" inputMode="decimal" placeholder="15.000" suffix="TL" value={price} onChange={(event) => setPrice(event.target.value)} />
        <TextField label="Teslim günü" optional type="date" min="2000-01-01" max="2099-12-31" value={form.due} onChange={(event) => set({ due: event.target.value })} />
        <TextAreaField label="Not" optional maxLength={4000} value={form.note} onChange={(event) => set({ note: event.target.value })} />
        <FormEnd busy={busy} error={error} label={item ? "Kaydet" : "İşi ekle"} warning="İş silinir ve geri getirilemez. Gelen ödemeler silinmez." onRemove={item ? () => void run(() => deleteWork("job", item.id), () => onDone("İş silindi")) : undefined} />
      </form>
    </Modal>
  );
}

function PaymentForm({ item, customerId, customers, today, onClose, onFail, onDone }: WorkForm & { item: Payment | null; customerId: string; customers: Customer[]; today: string }) {
  const [form, setForm] = useState<Payment>(() => item ?? { id: crypto.randomUUID(), customerId, date: today, amount: 0, note: "" });
  const [text, setText] = useState(amountText(item?.amount));
  const { busy, error, setError, run } = useSubmit(onFail);
  const set = (patch: Partial<Payment>) => setForm({ ...form, ...patch });
  function submit() {
    const amount = parseAmount(text);
    if (amount === null) {
      setError("Tutarı sayı olarak yazın, örneğin 15.000");
      return;
    }
    void run(() => saveWork("payment", { ...form, amount }), () => onDone(item ? "Değişiklikler kaydedildi" : "Ödeme eklendi"));
  }
  return (
    <Modal title={item ? "Ödemeyi düzenle" : "Ödeme ekle"} onClose={onClose}>
      <form className="space-y-4" onSubmit={(event) => { event.preventDefault(); submit(); }}>
        <CustomerField value={form.customerId} customers={customers} onChange={(value) => set({ customerId: value })} />
        <TextField label="Gelen tutar" required inputMode="decimal" placeholder="15.000" suffix="TL" value={text} onChange={(event) => setText(event.target.value)} />
        <TextField label="Geldiği gün" required type="date" min="2000-01-01" max="2099-12-31" value={form.date} onChange={(event) => set({ date: event.target.value })} />
        <TextField label="Not" optional placeholder="Kapora" maxLength={300} value={form.note} onChange={(event) => set({ note: event.target.value })} />
        <FormEnd busy={busy} error={error} label={item ? "Kaydet" : "Ödemeyi ekle"} warning="Ödeme silinir ve danışanın borcu yeniden artar." onRemove={item ? () => void run(() => deleteWork("payment", item.id), () => onDone("Ödeme silindi")) : undefined} />
      </form>
    </Modal>
  );
}
