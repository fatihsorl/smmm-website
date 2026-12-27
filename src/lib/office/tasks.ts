/**
 * Süreli işler (e-imza, vekâletname, taksit) ve aylık evrak takibi.
 * Değişiklikten sonra çalıştırın: npx jiti scripts/sabah-maili-testi.ts
 */
export const REPEATS = { "": "Tek sefer", ay: "Her ay", yil: "Her yıl" } as const;
export type Repeat = keyof typeof REPEATS;

/** clientId boşsa ofisin kendi işidir. */
export type Deadline = {
  id: string;
  clientId: string;
  title: string;
  /** Sıradaki gün. */
  due: string;
  repeat: Repeat;
  /** Tekrarlayan işin biteceği gün, yoksa boş. */
  until: string;
  /** Ayın kaçı olduğu; 31'i şubatta 28'e düşse de martta yeniden 31 olur. */
  day: number;
  note: string;
  done: boolean;
};

const DAY = 86_400_000;
export const daysUntil = (today: string, due: string) => Math.round((Date.parse(due) - Date.parse(today)) / DAY);

/** İş yapılınca: tek seferlik biter, tekrarlayan sıradaki güne geçer; son günü geçtiyse o da biter. */
export function complete(item: Deadline): Deadline {
  if (!item.repeat) {
    return { ...item, done: true };
  }
  const [year, month] = item.due.split("-").map(Number);
  const target = item.repeat === "ay" ? month : month + 11;
  const last = new Date(Date.UTC(year, target + 1, 0)).getUTCDate();
  const due = new Date(Date.UTC(year, target, Math.min(item.day, last))).toISOString().slice(0, 10);
  return item.until && due > item.until ? { ...item, done: true } : { ...item, due };
}

/** Bitenler altta, kalanlar en yakın günden başlar. */
export const byDeadline = (a: Deadline, b: Deadline) =>
  Number(a.done) - Number(b.done) || a.due.localeCompare(b.due) || a.title.localeCompare(b.title, "tr");

/** Sabah mailine yazılır mı: 30 ve 15 gün kala birer kez, son 5 günden sonra her sabah. Aylık işte yalnızca son 5 gün. */
export function isMailDay(item: Deadline, today: string) {
  const days = daysUntil(today, item.due);
  return !item.done && (days <= 5 || (item.repeat !== "ay" && (days === 15 || days === 30)));
}

export const STEPS = ["geldi", "islendi", "kontrol"] as const;
export type Step = (typeof STEPS)[number];
export const STEP_LABELS: Record<Step, string> = { geldi: "Evrak geldi", islendi: "İşlendi", kontrol: "Kontrol edildi" };
/** Anahtar: mükellef, beyannamenin verildiği ay ve adım; değer işaretlendiği an. */
export type Papers = Record<string, string>;
export const paperKey = (clientId: string, month: string, step: Step) => `${clientId}|${month}|${step}`;
