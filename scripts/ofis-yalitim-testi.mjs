/**
 * Bir ofis diğerinin verisini okuyabiliyor ya da değiştirebiliyor mu? /api/yonetim uçlarına yeni bir uç eklenince buraya da ekleyin.
 * Yalnızca deneme veritabanıyla çalışan yerel sunucuda çalışır, çünkü ofis açar ve kayıt yazar:
 *   node scripts/ofis-yalitim-testi.mjs http://localhost:3000 <soral şifresi>
 */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import ExcelJS from "exceljs";

const [base, password] = process.argv.slice(2);
if (!["localhost", "127.0.0.1"].includes(new URL(base).hostname)) {
  throw new Error("Bu test yalnızca yerel sunucuda çalışır.");
}

async function signIn(username, secret) {
  const response = await fetch(`${base}/api/yonetim/login`, {
    method: "POST", headers: { "Content-Type": "application/json", "x-forwarded-for": randomUUID() }, body: JSON.stringify({ username, password: secret }),
  });
  assert.equal(response.status, 200, `${username} girişi: ${await response.clone().text()}`);
  const cookie = response.headers.get("set-cookie").split(";")[0];
  return async (method, path, body) => {
    const answer = await fetch(`${base}/api/yonetim${path}`, {
      method,
      headers: { cookie, ...(body && !(body instanceof FormData) ? { "Content-Type": "application/json" } : {}) },
      body: body && !(body instanceof FormData) ? JSON.stringify(body) : body,
    });
    const text = await answer.text();
    return { status: answer.status, text, json: () => JSON.parse(text) };
  };
}
const READS = ["", "/cari", "/secrets", "/notes", "/vault", "/slips", "/deadlines", "/papers"];
/** Ofisin bütün verisi, tek metin. */
async function snapshot(call) {
  const parts = await Promise.all(READS.map(async (path) => {
    const answer = await call("GET", path);
    assert.equal(answer.status, 200, path);
    return answer.text;
  }));
  return parts.join("\n");
}

const soral = await signIn("soral", password);
const stamp = Date.now().toString(36);
const open = async (name) => {
  const answer = await soral("POST", "/offices", { name, email: `${name}@example.com`, username: name, receiptLimit: 2 });
  assert.equal(answer.status, 200, answer.text);
  return signIn(name, answer.json().password);
};
const a = await open(`a-${stamp}`);
const b = await open(`b-${stamp}`);

const month = new Date().toISOString().slice(0, 7);
const ids = { client: randomUUID(), person: randomUUID(), entry: randomUUID(), note: randomUUID(), deadline: randomUUID() };
const client = (id, name) => ({
  id, name, type: "LTD", fullName: name, bookType: "bilanco", invoiceType: "ikisi", taxNo: "", tckn: "", tradeNo: "", mersis: "", capital: "",
  address: "", phone: "", email: "x@example.com", fee: 5000, ledgerFee: 700, note: "", endMonth: null,
  duties: [{ from: "2026-01", kdv: true, kdv2: false, muhtasar: "aylik", sgk: true, gecici: true, defter: true }],
});
const slip = (clientId, word) => {
  const form = new FormData();
  Object.entries({ clientId, month, subject: word, body: word }).forEach(([key, value]) => form.append(key, value));
  form.append("files", new File([`%PDF-1.4 ${word}`], `${word}.pdf`));
  return form;
};
const settings = (word) => ({ auto: false, payment: true, paymentInfo: word, subject: word, body: word, signature: word });
const account = (clientId, opening) => ({ clientId, startMonth: "2026-01", opening, fee: 5000, feeFrom: "2026-01", remind: true, ledgerFee: 700 });
/** Bir ofisin her türden kaydını yazan istekler; başka ofisin kimlikleriyle de denenir. */
const writes = (id, word, amount) => [
  ["POST", "/clients", client(id.client, word)],
  ["PUT", `/clients/${id.client}/secrets`, { gibUser: word }],
  ["PUT", "/clients/ledger", { fees: { [id.client]: amount } }],
  ["POST", "/marks", { clientId: id.client, month, kind: "kdv", status: amount === 700 ? "onay" : "yok" }],
  ["PUT", "/cari", account(id.client, amount)],
  ["POST", "/cari/entries", { id: id.entry, clientId: id.client, kind: "borc", date: "2026-02-01", amount, note: word, target: "" }],
  ["PUT", "/cari/cell", { clientId: id.client, key: "2026-03", amount }],
  ["PUT", "/cari/cell", { clientId: id.client, key: "acilis", amount }],
  ["PUT", "/cari/cell", { clientId: id.client, key: "2025", amount }],
  ["PUT", "/cari/cell", { clientId: id.client, key: String(new Date().getFullYear()), amount }],
  ["PUT", "/cari/remind", { clientId: id.client, remind: amount === 700 }],
  ["POST", "/smm/people", { id: id.person, name: word }],
  ["POST", "/smm", { ownerId: id.client, month, amount }],
  ["POST", "/smm", { ownerId: id.person, month, amount }],
  ["POST", "/notes", { id: id.note, title: word, body: word }],
  ["POST", "/deadlines", { id: id.deadline, clientId: id.client, title: word, due: "2027-01-31", repeat: "ay", until: "", day: 31, note: word, done: false }],
  ["POST", "/deadlines", { id: id.deadline, clientId: "", title: word, due: "2027-01-31", repeat: "", until: "", day: 31, note: word, done: false }],
  ["POST", "/papers", { clientId: id.client, month, step: "geldi", done: true }],
];
for (const [method, path, body] of [...writes(ids, "GIZLI-A", 700), ["PUT", "/cari/settings", settings("GIZLI-A")], ...["genel", "muhtasar", "kdv", "gecici"].map((kind) => ["PUT", "/slips", { kind, subject: "GIZLI-A", body: "GIZLI-A" }]), ["PUT", "/vault", [{ title: "GIZLI-A", rows: [{ label: "x", value: "GIZLI-A" }] }]]]) {
  const answer = await a(method, path, body);
  assert.equal(answer.status, 200, `A ${method} ${path}: ${answer.text}`);
}
const before = { a: await snapshot(a), soral: await snapshot(soral) };
assert.equal(before.a.split("GIZLI-A").length > 12, true, "A'nın kayıtları yazıldı");

// Okuma: B ve Soral, A'nın hiçbir verisini görmez; A da onlarınkini.
const leaks = (text) => /GIZLI-A/.test(text) || Object.values(ids).some((id) => text.includes(id));
assert.equal(leaks(await snapshot(b)), false, "B, A'nın verisini görüyor");
assert.equal(leaks(before.soral), false, "Soral, A'nın verisini görüyor");
assert.equal(leaks((await soral("GET", "/offices")).text), false, "Ofisler listesi mükellef gösteriyor");
const empty = (await b("GET", "")).json();
assert.deepEqual([empty.clients, empty.people, empty.marks, empty.receipts], [[], [], {}, {}], "yeni ofis boş açılır");
assert.deepEqual((await b("GET", "/cari")).json().accounts, []);
assert.equal(/Bağlarbaşı|533 031/.test((await b("GET", "/cari")).text), false, "yeni ofisin imzasında Soral bilgisi olmaz");
assert.equal((await b("GET", `/clients/${ids.client}/secrets`)).status, 404);
const sheet = await b("GET", `/export?month=${month}`);
assert.equal(sheet.status, 200);

// Yazma ve silme: B, A'nın kimliklerini bilse de hiçbir şeyi değiştiremez.
for (const [method, path, body] of [
  ...writes(ids, "SALDIRI", 999),
  ["POST", "/cari", { clientIds: [ids.client], startMonth: month }],
  ["POST", "/cari/remind", { clientId: ids.client, subject: "SALDIRI", body: "SALDIRI", payment: false }],
  ["POST", "/marks", { clientId: ids.client, month, kind: "kdv", status: null }],
  ["POST", "/smm", { ownerId: ids.client, month, amount: null }],
  ["POST", "/smm", { ownerId: ids.person, month, amount: null }],
  ["DELETE", `/cari/entries?id=${ids.entry}`],
  ["DELETE", `/notes?id=${ids.note}`],
  ["DELETE", `/deadlines?id=${ids.deadline}`],
  ["POST", "/papers", { clientId: ids.client, month, step: "geldi", done: false }],
  ["DELETE", `/smm/people?id=${ids.person}`],
  ["PUT", "/cari/settings", settings("SALDIRI")],
  ["PUT", "/slips", { kind: "kdv", subject: "SALDIRI", body: "SALDIRI" }],
  ["POST", "/slips", slip(ids.client, "SALDIRI")],
  ["PUT", "/vault", [{ title: "SALDIRI", rows: [] }]],
  ["POST", "/password", { current: "yanlis-sifre", next: "yeni-sifre-123" }],
]) {
  const answer = await b(method, path, body);
  assert.notEqual(answer.status, 500, `B ${method} ${path} sunucu hatası verdi`);
  assert.equal(await snapshot(a), before.a, `B, A'yı değiştirdi: ${method} ${path}`);
}
assert.equal(await snapshot(soral), before.soral, "Soral'ın verisi değişti");

// Excel aktarma: aynı adlı mükellef diğer ofiste kayıtlı olsa da eşleşmez, kayıt aktaranın ofisine yazılır.
const book = async (name, rows) => {
  const workbook = new ExcelJS.Workbook();
  workbook.addWorksheet(name).addRows(rows);
  const form = new FormData();
  form.append("file", new File([await workbook.xlsx.writeBuffer()], "liste.xlsx"));
  form.append("commit", "1");
  return form;
};
const list = await b("POST", "/import", await book("Liste", [["UNVAN", "TAM UNVAN", "VERGİ NO", "NEVİ", "MUHTASAR"], ["GIZLI-A", "GIZLI-A Ltd", "", "LTD", "AYLIK"]]));
assert.equal(list.json().added, 1, list.text);
const months = ["OCAK", "ŞUBAT", "MART", "NİSAN", "MAYIS", "HAZİRAN", "TEMMUZ", "AĞUSTOS", "EYLÜL", "EKİM", "KASIM", "ARALIK"];
const smm = await b("POST", "/smm/import", await book("SMM", [["UNVAN", "2026", "TC", "VKN", ...months], ["GIZLI-A", "", "", "", 10], ["YENI KISI", "", "", "", 20]]));
assert.deepEqual([smm.json().people, smm.json().receipts], [1, 2], smm.text);
assert.equal(await snapshot(a), before.a, "Excel aktarma A'yı değiştirdi");
const imported = (await b("GET", "")).json();
assert.deepEqual([imported.clients.length, imported.people.length, Object.keys(imported.receipts).length], [1, 1, 2], "aktarılanlar B'ye yazılır");

// Yönetim yalnızca Soral'da.
for (const [method, path, body] of [["GET", "/offices"], ["POST", "/offices", { name: "x", email: "x@example.com", username: `c-${stamp}`, receiptLimit: 1 }], ["PUT", "/offices", {}], ["POST", "/offices/password", {}], ["DELETE", "/offices", { id: randomUUID(), name: "x" }]]) {
  assert.equal((await b(method, path, body)).status, 403, `${method} ${path}`);
}

// Kapatılan ofisin açık oturumu da düşer, verisi durur; şifre yenilenince eski oturum kapanır.
const row = (await soral("GET", "/offices")).json().find((item) => item.username === `a-${stamp}`);
const change = (active, software = false) => soral("PUT", "/offices", { id: row.id, name: row.name, email: row.email, receiptLimit: 2, active, software });
assert.equal((await change(false)).status, 200);
assert.equal((await a("GET", "")).status, 401, "kapalı ofis girebiliyor");
await change(true);
assert.equal(await snapshot(a), before.a, "kapatıp açınca veri değişti");
const fresh = await soral("POST", "/offices/password", { id: row.id });
assert.equal((await a("GET", "")).status, 401, "şifre yenilenince eski oturum açık kaldı");
assert.equal(await snapshot(await signIn(`a-${stamp}`, fresh.json().password)), before.a);
assert.equal((await b("GET", "")).status, 200, "diğer ofisin oturumu etkilendi");
assert.equal((await soral("POST", "/offices", { name: "x", email: "x@example.com", username: `a-${stamp}`, receiptLimit: 1 })).status, 409);

// Yazılım işi ekranları: kapalı ofiste çalışmaz, açık iki ofis birbirinin danışanını göremez ve değiştiremez.
const again = await signIn(`a-${stamp}`, (await soral("POST", "/offices/password", { id: row.id })).json().password);
assert.equal((await again("GET", "/work")).status, 403, "kapalıyken açıldı");
const other = (await soral("GET", "/offices")).json().find((item) => item.username === `b-${stamp}`);
assert.equal((await change(true, true)).status, 200);
assert.equal((await soral("PUT", "/offices", { ...other, software: true })).status, 200);
const work = { customer: randomUUID(), job: randomUUID(), payment: randomUUID() };
const workWrites = (word, amount, customerId = work.customer) => [
  { type: "customer", id: work.customer, name: word },
  { type: "job", id: work.job, customerId, title: word, status: "devam", price: amount, due: "2027-01-31", note: word },
  { type: "payment", id: work.payment, customerId, date: "2026-12-01", amount, note: word },
];
for (const body of workWrites("GIZLI-A", 700)) {
  assert.equal((await again("POST", "/work", body)).status, 200, body.type);
}
const mine = (await again("GET", "/work")).text;
assert.equal(mine.split("GIZLI-A").length, 5);
const own = randomUUID();
assert.equal((await b("POST", "/work", { type: "customer", id: own, name: "B danışanı" })).status, 200);
for (const body of [...workWrites("SALDIRI", 999), ...workWrites("SALDIRI", 999, own).slice(1)]) {
  assert.equal((await b("POST", "/work", body)).status, 404, `B yazabildi: ${body.type}`);
}
for (const type of ["customer", "job", "payment"]) {
  await b("DELETE", `/work?type=${type}&id=${work[type]}`);
}
assert.equal((await again("GET", "/work")).text, mine, "B, A'nın danışanını değiştirdi");
assert.equal((await b("GET", "/work")).text.includes("GIZLI-A"), false);
for (const bad of [{ price: -1 }, { price: 1.5 }, { due: "2027-02-31" }, { status: "x" }, { title: "" }]) {
  assert.equal((await again("POST", "/work", { ...workWrites("x", 1)[1], ...bad })).status, 400, JSON.stringify(bad));
}
await again("DELETE", `/work?type=job&id=${work.job}`);
assert.deepEqual([(await again("GET", "/work")).json().jobs.length, (await again("GET", "/work")).json().payments.length], [0, 1]);

// Silme: ad uymazsa silinmez, Soral silinemez; silinen ofis girişten ve listeden düşer, diğerlerine dokunulmaz.
const keep = { b: await snapshot(b), soral: await snapshot(soral) };
assert.equal((await soral("DELETE", "/offices", { id: row.id, name: "yanlış" })).status, 409);
assert.equal(await snapshot(again), before.a, "yanlış adla veri silindi");
assert.equal((await soral("DELETE", "/offices", { id: "00000000-0000-4000-8000-000000000001", name: "Soral Danışmanlık" })).status, 400);
assert.equal((await soral("DELETE", "/offices", { id: row.id, name: row.name })).status, 200);
assert.equal((await again("GET", "")).status, 401, "silinen ofis girebiliyor");
assert.equal((await soral("GET", "/offices")).json().some((item) => item.id === row.id), false);
assert.deepEqual({ b: await snapshot(b), soral: await snapshot(soral) }, keep, "silme diğer ofisleri etkiledi");
console.log("Ofisler birbirinden ayrı.");
