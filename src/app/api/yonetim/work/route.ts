import { NextResponse } from "next/server";
import { cleanText, fail, isUuid } from "@/lib/masraf/server";
import { query, withOwner, type Office } from "@/lib/office/server";
import { isDay, JOB_STATUSES, type Customer, type Job, type Payment, type WorkData } from "@/lib/office/work";

/** Danışan, iş ve ödeme ekranları yalnızca bu bölümü açık olan ofiste çalışır. */
const withWork = (request: Request, handler: (office: Office) => Promise<Response>) =>
  withOwner(request, async (office) => (office.software ? handler(office) : fail("Bu bölüm ofisinizde açık değil.", 403)));

const isAmount = (value: unknown): value is number => Number.isSafeInteger(value) && Number(value) > 0 && Number(value) < 1e12;

export async function GET(request: Request) {
  return withWork(request, async (office) => {
    const [customers, jobs, payments] = await Promise.all([
      query`select id, data from office_customers where office_id = ${office.id}`,
      query`select j.id, j.customer_id, j.data from office_jobs j join office_customers c on c.id = j.customer_id where c.office_id = ${office.id}`,
      query`select p.id, p.customer_id, p.date::text as date, p.amount, p.note from office_payments p join office_customers c on c.id = p.customer_id
        where c.office_id = ${office.id} order by p.date desc, p.id`,
    ]);
    const data: WorkData = {
      customers: customers.map((row): Customer => ({ ...row.data, id: row.id })),
      jobs: jobs.map((row): Job => ({ ...row.data, id: row.id, customerId: row.customer_id })),
      payments: payments.map((row): Payment => ({ id: row.id, customerId: row.customer_id, date: row.date, amount: Number(row.amount), note: row.note })),
    };
    return NextResponse.json(data, { headers: { "Cache-Control": "no-store" } });
  });
}

/** Ekler ya da değiştirir. İş ve ödeme yalnızca bu ofisin danışanına yazılır. */
export async function POST(request: Request) {
  return withWork(request, async (office) => {
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    if (!body || !isUuid(body.id)) {
      return fail("Bilgiler eksik.", 400);
    }
    let saved: unknown[];
    if (body.type === "customer") {
      const data = {
        name: cleanText(body.name, 120), contact: cleanText(body.contact, 120), phone: cleanText(body.phone, 40), email: cleanText(body.email, 120), note: cleanText(body.note, 4000),
      };
      if (!data.name) {
        return fail("Danışanın adını yazın.", 400);
      }
      saved = await query`
        insert into office_customers (id, office_id, data) values (${body.id}, ${office.id}, ${JSON.stringify(data)}::jsonb)
        on conflict (id) do update set data = excluded.data where office_customers.office_id = excluded.office_id
        returning 1`;
    } else if (!isUuid(body.customerId)) {
      return fail("Danışanı seçin.", 400);
    } else if (body.type === "job") {
      const status = JOB_STATUSES.find((item) => item === body.status);
      const data = { title: cleanText(body.title, 200), status, price: body.price, due: body.due, note: cleanText(body.note, 4000) };
      if (!data.title || !status || (data.price !== null && !isAmount(data.price)) || (data.due !== "" && !isDay(data.due))) {
        return fail("İşin adını, tutarını ve teslim gününü kontrol edin.", 400);
      }
      saved = await query`
        insert into office_jobs (id, customer_id, data)
        select ${body.id}::uuid, id, ${JSON.stringify(data)}::jsonb from office_customers where id = ${body.customerId} and office_id = ${office.id}
        on conflict (id) do update set customer_id = excluded.customer_id, data = excluded.data
          where exists (select 1 from office_customers c where c.id = office_jobs.customer_id and c.office_id = ${office.id})
        returning 1`;
    } else if (body.type === "payment") {
      if (!isAmount(body.amount) || !isDay(body.date)) {
        return fail("Ödemenin tutarını ve gününü yazın.", 400);
      }
      saved = await query`
        insert into office_payments (id, customer_id, date, amount, note)
        select ${body.id}::uuid, id, ${body.date}::date, ${body.amount}::bigint, ${cleanText(body.note, 300)}::text from office_customers where id = ${body.customerId} and office_id = ${office.id}
        on conflict (id) do update set customer_id = excluded.customer_id, date = excluded.date, amount = excluded.amount, note = excluded.note
          where exists (select 1 from office_customers c where c.id = office_payments.customer_id and c.office_id = ${office.id})
        returning 1`;
    } else {
      return fail("Bilgiler eksik.", 400);
    }
    return saved.length ? NextResponse.json({ ok: true }) : fail("Kayıt bulunamadı. Sayfayı yenileyin.", 404);
  });
}

/** Danışan silinince işleri ve ödemeleri de silinir. */
export async function DELETE(request: Request) {
  return withWork(request, async (office) => {
    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id");
    const type = searchParams.get("type");
    if (!isUuid(id) || !["customer", "job", "payment"].includes(type ?? "")) {
      return fail("Kayıt bulunamadı.", 400);
    }
    if (type === "customer") {
      await query`delete from office_customers where id = ${id} and office_id = ${office.id}`;
    } else if (type === "job") {
      await query`delete from office_jobs j using office_customers c where j.id = ${id} and c.id = j.customer_id and c.office_id = ${office.id}`;
    } else {
      await query`delete from office_payments p using office_customers c where p.id = ${id} and c.id = p.customer_id and c.office_id = ${office.id}`;
    }
    return NextResponse.json({ ok: true });
  });
}
