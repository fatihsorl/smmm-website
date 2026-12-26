"use client";

import { useState } from "react";
import { FiLock } from "react-icons/fi";
import { Alert, Button, Card, PageHeader, PasswordField } from "@/components/panel/ui";
import MailSettings from "@/components/yonetim/MailSettings";
import { changePassword } from "@/components/yonetim/store";
import { useSubmit } from "@/components/yonetim/use-cari";
import type { OfficeData } from "@/lib/office/types";

export default function OfficeSettings({ data, onNotice, onFail }: { data: OfficeData; onNotice: (message: string) => void; onFail: (cause: unknown) => void }) {
  return (
    <>
      <PageHeader title="Ayarlar" />
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <MailSettings data={data} onNotice={onNotice} onFail={onFail} />
        <PasswordCard onNotice={onNotice} onFail={onFail} />
      </div>
    </>
  );
}

function PasswordCard({ onNotice, onFail }: { onNotice: (message: string) => void; onFail: (cause: unknown) => void }) {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const { busy, error, run } = useSubmit(onFail);
  return (
    <Card className="p-5">
      <h2 className="text-lg font-semibold">Şifremi değiştir</h2>
      <p className="mt-1 text-sm text-slate-600">Bu panele girerken yazdığınız şifre.</p>
      <form
        className="mt-5 space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          void run(() => changePassword(current, next), () => {
            setCurrent("");
            setNext("");
            onNotice("Şifre değişti");
          });
        }}
      >
        <PasswordField label="Şu anki şifre" icon={FiLock} placeholder="Şu anki şifreniz" autoComplete="current-password" required value={current} onChange={(event) => setCurrent(event.target.value)} />
        <PasswordField label="Yeni şifre" icon={FiLock} placeholder="En az 10 karakter" hint="Diğer cihazlardaki oturumlar kapanır" autoComplete="new-password" required minLength={10} value={next} onChange={(event) => setNext(event.target.value)} />
        {error ? <Alert tone="err">{error}</Alert> : null}
        <Button type="submit" busy={busy} className="w-full">Şifreyi değiştir</Button>
      </form>
    </Card>
  );
}
