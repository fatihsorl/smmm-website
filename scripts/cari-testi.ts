/** Cari hesap kurallarını elle hesaplanmış örneklerle karşılaştırır: npx jiti scripts/cari-testi.ts */
import assert from "node:assert/strict";
import { whatsappLink, composeMail, DEFAULT_MAIL, isDue, reminderMail, settingsProblem, signatureLines, statementOf, withFee, type Account, type Entry, type Reminder } from "../src/lib/office/cari";

const client = { name: "DENEME", fullName: "Deneme Ltd. Şti.", email: "a@example.test", endMonth: null as string | null };
const account: Account = { clientId: "x", startMonth: "2026-09", opening: 0, past: {}, ledgers: {}, fees: [{ from: "2026-09", amount: 100_000 }], remind: true };
let next = 0;
const entry = (kind: Entry["kind"], date: string, amount: number, target = ""): Entry => ({ id: String(next++), clientId: "x", kind, date, amount, note: "", target });
const run = (entries: Entry[] = [], change: Partial<Account> = {}, today = "2026-12-26", end: string | null = null) =>
  statementOf({ ...client, endMonth: end }, { ...account, ...change }, entries, today);

let s = run();
assert.deepEqual([s.balance, s.lateAmount, s.lateMonths], [400_000, 300_000, 3], "bu ay borçta var, gecikmede yok");
assert.deepEqual(s.unpaid, ["Eylül 2026", "Ekim 2026", "Kasım 2026"]);

s = run([entry("odeme", "2026-12-05", 250_000)]);
assert.deepEqual([s.balance, s.lateAmount, s.lateMonths], [150_000, 50_000, 0.5], "ödeme en eski borçtan düşer");
assert.deepEqual(s.unpaid, ["Kasım 2026"]);
s = run([entry("odeme", "2026-12-05", 100_000)]);
assert.equal(s.lateMonths, 2);
s = run([entry("odeme", "2026-12-05", 500_000)]);
assert.deepEqual([s.balance, s.lateAmount], [-100_000, 0], "fazla ödeme alacak kalır");

s = run([], { startMonth: "2026-12", opening: 200_000 });
assert.deepEqual([s.balance, s.lateAmount, s.lateMonths], [300_000, 200_000, 2], "devreden borç gecikmiştir");
s = run([], { startMonth: "2027-01" });
assert.deepEqual([s.balance, s.lines.length], [0, 0], "ileri tarihli takip bugün borç yazmaz");
s = run([], {}, "2026-12-26", "2026-10");
assert.equal(s.balance, 200_000, "takibi biten mükellefe yeni borç yazılmaz");

s = run([entry("borc", "2026-10-15", 30_000), entry("odeme", "2026-12-01", 210_000)]);
assert.deepEqual([s.balance, s.lateAmount, s.lateMonths], [220_000, 120_000, 1], "ek borç sırasıyla kapanır");

const old = { startMonth: "2026-12", past: { "2026-03": 100_000, "2025-11": 100_000, "2026-07": 50_000 } };
s = run([], old);
assert.deepEqual([s.balance, s.lateAmount, s.lateMonths], [350_000, 250_000, 2.5], "eski aylar gecikmiş borçtur, kalan yarım ay yarım sayılır");
assert.deepEqual(s.unpaid, ["Kasım 2025", "Mart 2026", "Temmuz 2026"], "eski aylar tarih sırasıyla yazılır");
s = run([entry("odeme", "2026-12-05", 150_000)], old);
assert.deepEqual([s.unpaid, s.lateAmount], [["Mart 2026", "Temmuz 2026"], 100_000], "ödeme önce en eski aydan düşer");
assert.equal(run([], { past: { "2026-10": 100_000, "2026-08": 100_000 } }).balance, 500_000, "takip edilen ay iki kez yazılmaz");

s = run([], { startMonth: "2026-12", ledgers: { "2025": 300_000, "2026": 300_000 } });
assert.deepEqual([s.balance, s.lateAmount, s.lateMonths], [700_000, 600_000, 0], "yıllık e-Defter ücreti borçtur, aylık gecikme sayılmaz");
assert.deepEqual(s.unpaid, ["2025 e-Defter ücreti", "2026 e-Defter ücreti"]);
const ledger = { startMonth: "2026-12", ledgers: { "2026": 300_000 } };
s = run([entry("odeme", "2026-12-05", 300_000, "2026")], ledger);
assert.deepEqual([s.balance, s.unpaid, s.cells["2026"].rest, s.cells["2026-12"].rest], [100_000, [], 0, 100_000], "e-Defter ödemesi e-Defter'i kapatır, ay borçlu kalır");
s = run([entry("odeme", "2026-12-05", 100_000)], ledger);
assert.deepEqual([s.balance, s.cells["2026"].rest, s.cells["2026-12"].rest], [300_000, 300_000, 0], "aylık ödeme önce ayı kapatır");
s = run([entry("odeme", "2026-12-05", 350_000, "2026")], ledger);
assert.deepEqual([s.balance, s.cells["2026-12"].rest], [50_000, 50_000], "e-Defter ödemesinin fazlası aydan düşer");

s = run([], { past: { "2026-10": 0, "2026-11": 40_000, "2027-03": 90_000 } });
assert.deepEqual([s.balance, s.unpaid], [240_000, ["Eylül 2026", "Kasım 2026"]], "takip edilen ay elle silinir ya da değişir, gelecek ay yazılmaz");
s = run([entry("odeme", "2026-12-05", 250_000)], { ...old, opening: 200_000 });
assert.deepEqual([s.cells.acilis.rest, s.cells["2025-11"], s.cells["2026-03"].rest], [0, { amount: 100_000, rest: 50_000 }, 100_000], "ödeme önce açılış bakiyesinden düşer");
assert.deepEqual([s.lines[0].label, s.lines.at(-1)?.balance], ["Açılış bakiyesi", s.balance]);

const raised = withFee(account.fees, "2026-11", 150_000);
assert.deepEqual(raised, [{ from: "2026-09", amount: 100_000 }, { from: "2026-11", amount: 150_000 }]);
assert.equal(run([], { fees: raised }).balance, 500_000, "zam eski ayları değiştirmez");
assert.equal(withFee(raised, "2026-12", 150_000), raised, "aynı ücret yeni kayıt açmaz");
assert.equal(run([], { startMonth: "2026-12" }, "2027-02-01").balance, 300_000, "yıl geçişi");

s = run([entry("odeme", "2026-12-05", 70_000)]);
assert.equal(s.lines.at(-1)?.balance, s.balance, "ekstrenin son bakiyesi ana bakiyeyle aynı");

const sent = (day: string, status: Reminder["status"] = "gonderildi"): Reminder => ({ clientId: "x", day, amount: 1, status, auto: true });
const due = (reminders: Reminder[], email = client.email, remind = true) => isDue({ ...client, email }, { ...account, remind }, run(), reminders, "2026-12-26");
assert.equal(due([]), true);
assert.equal(due([sent("2026-11-27")]), false, "30 gün dolmadan tekrar gitmez");
assert.equal(due([sent("2026-11-26")]), true);
assert.equal(due([sent("2026-12-25", "hata")]), true, "gidemeyen yeniden denenir");
assert.equal(due([{ ...sent("2026-12-25"), clientId: "y" }]), true);
assert.equal(due([], ""), false);
assert.equal(due([], "a@example.test, b@example.test"), false);
assert.equal(due([], client.email, false), false);
const one = run([entry("odeme", "2026-12-05", 100_001)]);
assert.equal(isDue(client, account, one, [], "2026-12-26"), false, "iki aydan azsa gitmez");
const settings = { ...DEFAULT_MAIL, auto: false, paymentInfo: "TR00 ÖRNEK", payment: true, logo: true };
assert.match(reminderMail(client, run(), settings).body, /^Sayın Deneme Ltd\. Şti\.,[^]*- Eylül 2026: 1\.000,00 TL\n[^]*Geciken toplam tutar: 3\.000,00 TL/);
assert.match(reminderMail(client, run([], { opening: 5_000 }), settings).body, /- Önceki dönemden kalan borç: 50,00 TL\n- Eylül 2026/);
s = run([entry("odeme", "2026-12-05", 150_000)], { opening: 5_000, ledgers: { "2026": 300_000 } });
assert.deepEqual(s.debts.map((debt) => debt.amount), [300_000, 55_000, 100_000], "yarım ödenen ayın kalanı yazılır");
assert.equal(s.debts.reduce((total, debt) => total + debt.amount, 0), s.lateAmount, "satırların toplamı geciken tutardır");
assert.equal(reminderMail({ name: "A {tutar} $& B", fullName: "" }, run(), { subject: "{ UNVAN }", body: "x" }).subject, "A {tutar} $& B", "addaki işaretler metni bozmaz");
assert.equal(settingsProblem(settings), "");
assert.match(settingsProblem({ subject: "a", body: "Borç {tutr}" }), /\{tutr\} tanınmıyor/);
assert.match(settingsProblem({ subject: " ", body: "a" }), /boş kalamaz/);
const mail = composeMail({ subject: "s", body: "Bir <b>\nİki" }, settings, true);
assert.ok(mail.text.startsWith("Bir <b>\nİki\n\nÖdeme bilgisi:\nTR00 ÖRNEK\n\nSaygılarımızla,\n\nSORAL DANIŞMANLIK"), "sıra: metin, ödeme, imza");
assert.ok(mail.html.includes("Bir &lt;b&gt;<br>İki") && mail.html.includes("<img"));
assert.deepEqual(signatureLines("AD\n\nCad. No: 3\nTel: 1"), [
  { label: "", text: "AD", gap: false }, { label: "", text: "Cad. No: 3", gap: true }, { label: "Tel:", text: "1", gap: false },
], "imza satırları");
const table = composeMail({ subject: "s", body: "Merhaba\n\n- Ekim <1>: 5.000,00 TL\n- Ek: iş: 40 TL\n\nToplam: 5.040,00 TL\n\nSon söz: 3 gün" }, settings, false).html;
assert.equal(table.split("<tr>").length - 1, 1 + 2 + 1 + 1, "başlık, iki borç, toplam ve imza satırı");
assert.ok(table.includes(">Ekim &lt;1&gt;</td>") && table.includes(">Ek: iş</td>") && table.includes(">Toplam</td>") && table.includes(">Son söz: 3 gün</p>"));
assert.ok(!composeMail({ subject: "s", body: "- madde\nTutar: 5 TL" }, { ...settings, signature: "" }, false).html.includes("<table"), "borç satırı yoksa tablo olmaz");
const plain = composeMail({ subject: "s", body: "a" }, { ...settings, signature: "" }, false);
assert.ok(plain.text === "a" && !plain.html.includes("TR00") && !plain.html.includes("<img"), "ödeme ve imza kapatılabilir");
const link = (phone: string, payment = true) => whatsappLink(phone, { subject: "s", body: "Borç & tutar" }, settings, payment);
assert.equal(link("0500 000 00 01", false), `https://wa.me/905000000001?text=${encodeURIComponent("Borç & tutar\n\nSORAL DANIŞMANLIK")}`, "başta 0 olan numara");
assert.ok(link("+90 500 000 00 01").startsWith("https://wa.me/905000000001?") && link("5000000001").includes(encodeURIComponent("TR00 ÖRNEK")), "numara yazımları ve ödeme bilgisi");
assert.ok(!link("") && !link("000 00 01") && !link("0500 000 00 01 / 0500 000 00 02"), "eksik ya da iki numarada bağlantı olmaz");
assert.ok(decodeURIComponent(whatsappLink("5000000001", reminderMail(client, run(), settings), settings, false)).includes("dekontu buradan iletebilirsiniz"), "WhatsApp metni e-postadan söz etmez");
console.log("Cari hesap kuralları doğru.");
