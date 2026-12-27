/** Yazılım işi yapan ofisin danışan, iş ve ödeme takibi. Tutarlar kuruştur. */
export type Customer = { id: string; name: string; contact: string; phone: string; email: string; note: string };

export const JOB_STATUSES = ["teklif", "devam", "bekliyor", "bitti", "iptal"] as const;
export type JobStatus = (typeof JOB_STATUSES)[number];
export const JOB_LABELS: Record<JobStatus, string> = {
  teklif: "Teklif verildi", devam: "Devam ediyor", bekliyor: "Danışandan bekleniyor", bitti: "Bitti", iptal: "İptal",
};
/** price: anlaşılan tutar. due: teslim günü, yoksa boş. */
export type Job = { id: string; customerId: string; title: string; status: JobStatus; price: number | null; due: string; note: string };
export type Payment = { id: string; customerId: string; date: string; amount: number; note: string };
export type WorkData = { customers: Customer[]; jobs: Job[]; payments: Payment[] };
export type WorkType = "customer" | "job" | "payment";

export const isRunning = (job: Job) => job.status === "devam" || job.status === "bekliyor";

/** Danışanın kalan borcu. Teklif ve iptal edilen iş borç sayılmaz; eksi çıkarsa fazla ödemiştir. */
export function balanceOf(customerId: string, { jobs, payments }: Pick<WorkData, "jobs" | "payments">) {
  const debt = jobs.filter((job) => job.customerId === customerId && (isRunning(job) || job.status === "bitti")).reduce((sum, job) => sum + (job.price ?? 0), 0);
  return debt - payments.filter((payment) => payment.customerId === customerId).reduce((sum, payment) => sum + payment.amount, 0);
}

/** Teslim günü yakın olan üstte, günü olmayan altta. */
export const byDue = (a: Job, b: Job) => (a.due || "9999").localeCompare(b.due || "9999") || a.title.localeCompare(b.title, "tr");

export function isDay(value: unknown): value is string {
  return typeof value === "string" && /^20\d\d-\d\d-\d\d$/.test(value) && new Date(`${value}T00:00:00Z`).toJSON()?.slice(0, 10) === value;
}
