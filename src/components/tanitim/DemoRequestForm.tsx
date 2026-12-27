"use client";

import { type FormEvent, useState } from "react";

const FIELD =
  "mt-2 w-full rounded-xl border-2 border-transparent bg-white px-4 py-3.5 text-base font-normal text-[#14202e] outline-none focus:border-[#14202e]";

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
    <form onSubmit={submit} className="grid gap-5 font-semibold">
      <label>
        Ad soyad
        <input name="name" required autoComplete="name" className={FIELD} />
      </label>
      <label>
        Telefon
        <input name="phone" type="tel" required autoComplete="tel" className={FIELD} />
      </label>
      <label>
        E-posta
        <input name="email" type="email" required autoComplete="email" className={FIELD} />
      </label>
      <label>
        Kaç mükellefiniz var?
        <select name="count" className={FIELD}>
          {COUNTS.map((count) => <option key={count}>{count}</option>)}
        </select>
      </label>
      <button
        type="submit"
        disabled={status.kind === "sending"}
        className="mt-2 rounded-full bg-[#ffe14d] px-7 py-4 font-bold text-[#14202e] transition-colors hover:bg-white disabled:opacity-60"
      >
        {status.kind === "sending" ? "Gönderiliyor" : "Beni arayın"}
      </button>
      <p role="status">
        {status.kind === "done" ? "İsteğiniz bize ulaştı, sizi arayacağız." : status.kind === "error" ? status.text : ""}
      </p>
    </form>
  );
}
