import { useCallback, useEffect, useMemo, useState } from "react";
import { messageOf } from "@/lib/masraf-store";
import { loadCari } from "@/components/yonetim/store";
import { statementOf, type Account, type CariData, type Statement } from "@/lib/office/cari";
import type { OfficeClient, OfficeData } from "@/lib/office/types";

export type Row = { client: OfficeClient; account: Account; statement: Statement };
export type FormProps = { onClose: () => void; onFail: (cause: unknown) => void };

/** Cari hesap verisi ve mükellef başına hesap özeti; Cari Hesap ile mail sayfası aynı hesabı kullanır. */
export function useCari(data: OfficeData, onFail: (cause: unknown) => void) {
  const [cari, setCari] = useState<CariData | null>(null);
  const [error, setError] = useState("");
  const load = useCallback(async () => {
    try {
      setCari(await loadCari());
      setError("");
    } catch (cause) {
      onFail(cause);
      setError(messageOf(cause));
    }
  }, [onFail]);
  useEffect(() => void load(), [load]);

  const rows = useMemo<Row[]>(() => {
    const accounts = new Map(cari?.accounts.map((account) => [account.clientId, account]));
    return data.clients
      .flatMap((client) => {
        const account = accounts.get(client.id);
        return account ? [{ client, account, statement: statementOf(client, account, cari?.entries ?? [], data.today) }] : [];
      })
      // Sıra ada göredir; tutar yazınca satır yerinden oynamaz.
      .sort((a, b) => a.client.name.localeCompare(b.client.name, "tr"));
  }, [cari, data.clients, data.today]);
  return { cari, setCari, error, setError, load, rows };
}

/** Pencerelerin ortak kaydetme akışı: bekletir, hatayı pencerede gösterir. */
export function useSubmit(onFail: (cause: unknown) => void) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function run(action: () => Promise<unknown>, onDone: () => void) {
    setBusy(true);
    setError("");
    try {
      await action();
      onDone();
    } catch (cause) {
      onFail(cause);
      setError(messageOf(cause));
    }
    setBusy(false);
  }
  return { busy, error, setError, run };
}
