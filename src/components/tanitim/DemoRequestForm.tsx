"use client";

import { type FormEvent, useState } from "react";
import { WHATSAPP_URL } from "@/data/contact";

const FIELD =
  "mt-2 w-full rounded-md border border-slate-300 bg-white px-4 py-3 text-base text-ink outline-none transition-colors focus:border-deep focus:ring-1 focus:ring-deep";

const COUNTS = ["1-25", "26-50", "51-100", "100'den fazla"];

type Status = { kind: "idle" | "sending" | "done" } | { kind: "error"; text: string };

export default function DemoRequestForm() {
  const [status, setStatus] = useState<Status>({ kind: "idle" });

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const text = (key: string) => String(data.get(key) ?? "").trim();
    setStatus({ kind: "sending" });
    try {
      const response = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: text("name"),
          email: text("email"),
          phone: text("phone"),
          company: text("company"),
          message: `Muhasebe paneli için demo istiyor.\nMükellef sayısı: ${text("count")}`,
        }),
      });
      if (response.status === 400) {
        setStatus({ kind: "error", text: "Adınızı ve e-posta adresinizi kontrol edin." });
        return;
      }
      if (!response.ok) {
        throw new Error();
      }
      form.reset();
      setStatus({ kind: "done" });
    } catch {
      setStatus({ kind: "error", text: "İsteğiniz gönderilemedi. Tekrar deneyin ya da WhatsApp'tan yazın." });
    }
  }

  return (
    <form onSubmit={submit} className="grid gap-5 sm:grid-cols-2">
      <label className="block font-semibold text-ink">
        Ad soyad
        <input name="name" required autoComplete="name" className={FIELD} />
      </label>
      <label className="block font-semibold text-ink">
        Ofis adı
        <input name="company" autoComplete="organization" className={FIELD} />
      </label>
      <label className="block font-semibold text-ink">
        E-posta
        <input name="email" type="email" required autoComplete="email" className={FIELD} />
      </label>
      <label className="block font-semibold text-ink">
        Telefon
        <input name="phone" type="tel" required autoComplete="tel" className={FIELD} />
      </label>
      <label className="block font-semibold text-ink sm:col-span-2">
        Kaç mükellefiniz var?
        <select name="count" className={FIELD}>
          {COUNTS.map((count) => <option key={count}>{count}</option>)}
        </select>
      </label>
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3 sm:col-span-2">
        <button
          type="submit"
          disabled={status.kind === "sending"}
          className="rounded-md bg-deep px-6 py-3.5 font-bold text-white transition-colors hover:bg-[#173e72] disabled:opacity-60"
        >
          {status.kind === "sending" ? "Gönderiliyor" : "Demo isteyin"}
        </button>
        <a href={WHATSAPP_URL} target="_blank" rel="noreferrer" className="font-bold text-deep underline underline-offset-4">
          WhatsApp’tan yazın
        </a>
      </div>
      <p role="status" className={`font-medium sm:col-span-2 ${status.kind === "error" ? "text-red-700" : "text-emerald-700"}`}>
        {status.kind === "done" ? "İsteğiniz bize ulaştı, sizi arayacağız." : status.kind === "error" ? status.text : ""}
      </p>
    </form>
  );
}
