/**
 * Demo panelinin verisi: yalnızca tarayıcının belleğinde durur, sunucuya ve veritabanına hiçbir istek gitmez.
 * Sayfa yenilenince baştan başlar. Buradaki bütün kişi, firma, numara ve tutarlar uydurmadır.
 */
import { DEFAULT_MAIL, statementOf, withFee, type Account, type CariData, type CariSettings, type Entry } from "@/lib/office/cari";
import { addMonths, markKey, obligationsOf, type ClientType, type Duties, type Kind, type MarkStatus } from "@/lib/office/rules";
import { EMPTY_SECRETS, receiptKey, type Note, type OfficeClient, type OfficeData, type Person, type Secrets, type VaultSection } from "@/lib/office/types";
import { DEFAULT_SLIPS, digestOf, type SlipData, type SlipKind } from "@/lib/office/slips";
import { paperKey, STEPS, type Deadline, type Papers, type Step } from "@/lib/office/tasks";
import { isoDay } from "@/lib/tax-calendar";

type State = { deadlines: Deadline[]; papers: Papers; slips: SlipData; office: OfficeData; cari: CariData; secrets: Record<string, Secrets>; notes: Note[]; vault: VaultSection[] };

/** late: ödenmemiş ay sayısı (bu ay dahil). */
const SAMPLES: Array<{ name: string; fullName: string; type: ClientType; fee: number; late: number; duties?: Partial<Duties> }> = [
  { name: "Örnek Gıda", fullName: "Örnek Gıda Sanayi Ltd. Şti.", type: "LTD", fee: 8_500, late: 0 },
  { name: "Örnek Lojistik", fullName: "Örnek Lojistik Hizmetleri A.Ş.", type: "AŞ", fee: 14_000, late: 4, duties: { kdv2: true } },
  { name: "Örnek Yazılım", fullName: "Örnek Yazılım Teknoloji Ltd. Şti.", type: "LTD", fee: 9_000, late: 1 },
  { name: "Örnek Tekstil", fullName: "Örnek Tekstil Ürünleri Ltd. Şti.", type: "LTD", fee: 10_500, late: 3, duties: { kdv2: true } },
  { name: "Örnek Mimarlık", fullName: "Örnek Mimarlık Bürosu", type: "ŞAHIS", fee: 5_000, late: 0, duties: { muhtasar: "uc", sgk: false } },
  { name: "Örnek Kafe", fullName: "Örnek Kafe İşletmesi", type: "ŞAHIS", fee: 6_000, late: 5 },
  { name: "Örnek Denizcilik", fullName: "Örnek Denizcilik A.Ş.", type: "AŞ", fee: 18_000, late: 1, duties: { kdv2: true } },
  { name: "Örnek Eczane", fullName: "Örnek Eczanesi", type: "ŞAHIS", fee: 7_500, late: 0 },
  { name: "Örnek İnşaat", fullName: "Örnek İnşaat Taahhüt Ltd. Şti.", type: "LTD", fee: 12_000, late: 2, duties: { kdv2: true } },
  { name: "Örnek Turizm", fullName: "Örnek Turizm Acentesi Ltd. Şti.", type: "LTD", fee: 8_000, late: 0 },
];

const idOf = (group: number, index: number) =>
  `00000000-0000-4000-8${String(group).padStart(3, "0")}-${String(index).padStart(12, "0")}`;

function createState(): State {
  const today = isoDay(new Date());
  const month = today.slice(0, 7);
  const start = addMonths(month, -11);

  const clients = SAMPLES.map((sample, index): OfficeClient => ({
    id: idOf(1, index + 1),
    type: sample.type,
    name: sample.name,
    fullName: sample.fullName,
    endMonth: null,
    duties: [{ from: start, kdv: true, kdv2: false, muhtasar: "aylik", sgk: true, gecici: true, defter: sample.type !== "ŞAHIS", ...sample.duties }],
    bookType: sample.type === "ŞAHIS" ? "isletme" : "bilanco",
    invoiceType: sample.type === "ŞAHIS" ? "earsiv" : "ikisi",
    taxNo: `00000000${String(index + 1).padStart(2, "0")}`,
    tckn: "", tradeNo: "", mersis: "", capital: "",
    address: "Örnek Mah. Deneme Sok. No: 1, İstanbul",
    phone: `0500 000 00 ${String(index + 1).padStart(2, "0")}`,
    email: `mukellef${index + 1}@example.com`,
    fee: sample.fee * 100,
    ledgerFee: null,
    note: "",
  })).sort((a, b) => a.name.localeCompare(b.name, "tr"));

  const marks: OfficeData["marks"] = {};
  clients.forEach((client, index) => {
    for (let back = 11; back >= 0; back -= 1) {
      const value = addMonths(month, -back);
      obligationsOf(client, value, {}, {}).forEach((item, order) => {
        // Geçmiş aylar tamam; bu ay günü gelmemiş olanların bir bölümü bekliyor.
        const done = item.deadline < today || (index * 3 + order) % 5 < 3;
        if (back || done) {
          marks[markKey(client.id, value, item.kind)] = { status: "onay", at: `${back ? item.deadline : today}T09:00:00.000Z` };
        }
      });
    }
  });

  const accounts: Account[] = [];
  const entries: Entry[] = [];
  const receipts: OfficeData["receipts"] = {};
  clients.forEach((client, index) => {
    const fee = client.fee ?? 0;
    const late = SAMPLES.find((sample) => sample.name === client.name)?.late ?? 0;
    accounts.push({ clientId: client.id, startMonth: start, opening: 0, past: {}, ledgers: {}, fees: [{ from: start, amount: fee }], remind: true });
    for (let back = 11; back >= late; back -= 1) {
      const paidMonth = addMonths(month, -back);
      entries.push({ id: idOf(2, index * 100 + back), clientId: client.id, kind: "odeme", date: `${paidMonth}-01`, amount: fee, note: "Havale", target: "" });
      receipts[receiptKey(client.id, paidMonth)] = fee;
    }
  });

  const inDays = (days: number) => new Date(Date.parse(today) + days * 86_400_000).toISOString().slice(0, 10);
  const deadlines = ([["E-imza", 0, 3, "", ""], ["Yapılandırma taksiti", 1, 12, "ay", "Örnek vergi dairesi"], ["İmza sirküleri", 4, 45, "", ""], ["Mali mühür", 6, 160, "", ""], ["Mesleki sorumluluk sigortası", -1, 80, "yil", ""]] as const)
    .map(([title, owner, days, repeat, note], index): Deadline => {
      const due = inDays(days);
      return { id: idOf(5, index + 1), clientId: owner < 0 ? "" : clients[owner].id, title, due, repeat, until: "", day: Number(due.slice(8)), note, done: false };
    });
  const papers: Papers = {};
  clients.forEach((client, index) => STEPS.forEach((step, order) => {
    if (index % 4 > order) {
      papers[paperKey(client.id, month, step)] = `${today}T09:00:00.000Z`;
    }
  }));

  return {
    deadlines, papers,
    slips: { templates: DEFAULT_SLIPS, slips: [], mailReady: true, sender: "ofis@example.com", demo: true },
    office: {
      people: [{ id: idOf(3, 1), name: "Örnek Kişi", taxNo: "", tckn: "", note: "" }],
      receipts, clients, marks, official: {}, calendarOk: false, unknown: [], today,
    },
    cari: {
      accounts, entries, reminders: [],
      settings: {
        ...DEFAULT_MAIL,
        signature: "ÖRNEK MÜŞAVİRLİK\nSerbest Muhasebeci Mali Müşavir\n\nTel: 0500 000 00 00\nE-posta: ofis@example.com",
        logo: false, auto: false, payment: true, paymentInfo: "Örnek Banka, Örnek Müşavirlik\nTR00 0000 0000 0000 0000 0000 00",
      },
      mailReady: true,
      sender: "ofis@example.com",
    },
    secrets: Object.fromEntries(clients.map((client, index) => [client.id, {
      ...EMPTY_SECRETS, gibUser: `ornek${index + 1}`, gibPassword: "ornek-sifre", sgkUser: `ornek${index + 1}`, sgkCode: "00", sgkSystem: "ornek-sifre", sgkWorkplace: "ornek-sifre",
    }])),
    notes: [{ id: idOf(4, 1), title: "Yeni mükellefte istenecek belgeler", body: "Vergi levhası\nİmza sirküleri\nKira sözleşmesi\nSGK işyeri bildirgesi", at: `${today}T08:00:00.000Z` }],
    vault: [{ title: "Ofis", rows: [{ label: "Örnek program", value: "ornek-sifre" }] }],
  };
}

let state: State | null = null;

const closed = (what: string) => new Error(`Demoda ${what}.`);

/** store.ts içindeki isteklerin demo karşılığı; yolları /api/yonetim altındaki uçlarla aynıdır. */
export async function demoRequest(path: string, method: string, input: unknown): Promise<unknown> {
  state ??= createState();
  const { office, cari, secrets } = state;
  const url = new URL(path || "/", "https://demo.invalid");
  // Ekranın elindeki nesneler bellekteki kayıtla ortak olmasın.
  const body = (input instanceof FormData ? {} : structuredClone(input ?? {})) as Record<string, unknown>;
  const id = url.searchParams.get("id") ?? "";
  const clientId = String(body.clientId ?? "");
  const client = office.clients.find((item) => item.id === clientId);
  const account = cari.accounts.find((item) => item.clientId === clientId);
  const year = office.today.slice(0, 4);
  const put = <T extends { id: string }>(list: T[], item: T) => {
    const index = list.findIndex((entry) => entry.id === item.id);
    if (index < 0) {
      list.unshift(item);
    } else {
      list[index] = item;
    }
  };
  /** Yıllık e-Defter ücreti kartta ve bu yılın borcunda aynı durur. */
  const setLedger = (owner: string, amount: number | null) => {
    const target = office.clients.find((item) => item.id === owner);
    const debts = cari.accounts.find((item) => item.clientId === owner)?.ledgers;
    if (target) {
      target.ledgerFee = amount;
    }
    if (debts) {
      delete debts[year];
      if (amount) {
        debts[year] = amount;
      }
    }
  };
  const setFee = (target: Account, amount: number, from: string) => { target.fees = withFee(target.fees, from, amount); };

  const secretOwner = /^\/clients\/([^/]+)\/secrets$/.exec(url.pathname)?.[1];
  if (secretOwner) {
    if (method === "PUT") {
      secrets[secretOwner] = body as Secrets;
    }
    return structuredClone(secrets[secretOwner] ?? EMPTY_SECRETS);
  }

  switch (`${method} ${url.pathname}`) {
    case "GET /session":
      return { office: { id: "demo", name: "Örnek Müşavirlik", admin: false, software: false } };
    case "GET /":
      return structuredClone(office);
    case "GET /slips":
      return structuredClone(state.slips);
    case "PUT /slips":
      state.slips.templates = { ...state.slips.templates, [body.kind as SlipKind]: { subject: String(body.subject), body: String(body.body) } };
      break;
    case "POST /slips": {
      const form = input as FormData;
      for (const file of form.getAll("files") as File[]) {
        const digest = await digestOf(file);
        const slip = { clientId: String(form.get("clientId")), digest, name: file.name, month: String(form.get("month")), status: "gonderildi" as const, at: new Date().toISOString() };
        state.slips.slips = [slip, ...state.slips.slips.filter((item) => item.clientId !== slip.clientId || item.digest !== digest)];
      }
      break;
    }
    case "GET /cari":
      return structuredClone(cari);
    case "GET /secrets":
      return structuredClone(secrets);
    case "GET /notes":
      return structuredClone(state.notes);
    case "GET /deadlines":
      return structuredClone(state.deadlines);
    case "GET /papers":
      return structuredClone(state.papers);
    case "GET /vault":
      return structuredClone(state.vault);
    case "POST /marks": {
      const key = markKey(clientId, String(body.month), body.kind as Kind);
      if (!body.status) {
        delete office.marks[key];
        return { at: null };
      }
      const at = new Date().toISOString();
      office.marks[key] = { status: body.status as MarkStatus, at };
      return { at };
    }
    case "POST /clients": {
      const saved = body as unknown as OfficeClient;
      const target = cari.accounts.find((item) => item.clientId === saved.id);
      const before = office.clients.find((item) => item.id === saved.id);
      if (target && before && before.fee !== saved.fee) {
        setFee(target, saved.fee ?? 0, office.today.slice(0, 7));
      }
      const ledgerFee = saved.ledgerFee ?? before?.ledgerFee ?? null;
      put(office.clients, saved);
      office.clients.sort((a, b) => a.name.localeCompare(b.name, "tr"));
      if (ledgerFee !== (before?.ledgerFee ?? null) || ledgerFee !== saved.ledgerFee) {
        setLedger(saved.id, ledgerFee);
      }
      break;
    }
    case "PUT /clients/ledger":
      for (const [owner, amount] of Object.entries(body.fees as Record<string, number | null>)) {
        setLedger(owner, amount);
      }
      break;
    case "POST /cari":
      for (const owner of body.clientIds as string[]) {
        const target = office.clients.find((item) => item.id === owner);
        if (target?.fee && !cari.accounts.some((item) => item.clientId === owner)) {
          const from = String(body.startMonth);
          cari.accounts.push({ clientId: owner, startMonth: from, opening: 0, past: {}, ledgers: target.ledgerFee ? { [year]: target.ledgerFee } : {}, fees: [{ from, amount: target.fee }], remind: true });
        }
      }
      break;
    case "PUT /cari": {
      if (!client) {
        throw new Error("Mükellef bulunamadı.");
      }
      const target: Account = account ?? { clientId, startMonth: "", opening: 0, past: {}, ledgers: {}, fees: [], remind: true };
      target.startMonth = String(body.startMonth);
      target.opening = Number(body.opening);
      target.remind = body.remind === true;
      setFee(target, Number(body.fee), String(body.feeFrom));
      if (!account) {
        cari.accounts.push(target);
      }
      client.fee = Number(body.fee);
      if (!account || body.ledgerFee !== client.ledgerFee) {
        setLedger(clientId, body.ledgerFee as number | null);
      }
      break;
    }
    case "PUT /cari/cell": {
      const key = String(body.key);
      const amount = body.amount as number | null;
      if (!account) {
        throw new Error("Önce bu mükellefin takibini başlatın.");
      }
      if (key === "acilis") {
        account.opening = amount ?? 0;
      } else if (key === year) {
        setLedger(clientId, amount);
      } else {
        const cells = key.length === 4 ? account.ledgers : account.past;
        delete cells[key];
        if (amount !== null) {
          cells[key] = amount;
        }
      }
      break;
    }
    case "POST /cari/entries":
      put(cari.entries, body as unknown as Entry);
      cari.entries.sort((a, b) => a.date.localeCompare(b.date));
      break;
    case "DELETE /cari/entries":
      cari.entries = cari.entries.filter((item) => item.id !== id);
      break;
    case "PUT /cari/settings":
      cari.settings = { ...(body as unknown as CariSettings), logo: false };
      break;
    case "PUT /cari/remind":
      if (account) {
        account.remind = body.remind === true;
      }
      break;
    case "POST /cari/remind":
      if (client && account) {
        const amount = statementOf(client, account, cari.entries, office.today).lateAmount;
        cari.reminders.unshift({ clientId, day: office.today, amount, status: "gonderildi", auto: false });
      }
      break;
    case "POST /smm": {
      const key = receiptKey(String(body.ownerId), String(body.month));
      delete office.receipts[key];
      if (body.amount !== null) {
        office.receipts[key] = Number(body.amount);
      }
      break;
    }
    case "POST /smm/people":
      put(office.people, body as unknown as Person);
      break;
    case "DELETE /smm/people":
      if (Object.keys(office.receipts).some((key) => key.startsWith(`${id}|`))) {
        throw new Error("Makbuzu olan kişi listeden çıkarılamaz.");
      }
      office.people = office.people.filter((item) => item.id !== id);
      break;
    case "POST /notes": {
      const note = body as unknown as Note;
      const before = state.notes.find((item) => item.id === note.id);
      put(state.notes, { ...note, at: before?.at ?? new Date().toISOString() });
      break;
    }
    case "DELETE /notes":
      state.notes = state.notes.filter((item) => item.id !== id);
      break;
    case "POST /deadlines":
      put(state.deadlines, body as unknown as Deadline);
      break;
    case "DELETE /deadlines":
      state.deadlines = state.deadlines.filter((item) => item.id !== id);
      break;
    case "POST /papers": {
      const key = paperKey(clientId, String(body.month), body.step as Step);
      delete state.papers[key];
      if (body.done) {
        state.papers[key] = new Date().toISOString();
      }
      break;
    }
    case "PUT /vault":
      state.vault = body as unknown as VaultSection[];
      break;
    case "POST /logout":
      state = null;
      break;
    case "POST /ebeyan":
    case "POST /cari/settings":
      throw closed("mail gönderilmez");
    case "POST /password":
      throw closed("şifre değiştirilmez");
    default:
      throw closed("dosya yükleme ve indirme kapalı");
  }
  return { ok: true };
}
