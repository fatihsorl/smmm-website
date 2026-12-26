"use client";

import { useState } from "react";
import { FiArrowLeft, FiCreditCard, FiFileText, FiPlus, FiPrinter, FiShare2, FiTrash2 } from "react-icons/fi";
import { FaWhatsapp } from "react-icons/fa";
import { EntryList } from "@/components/masraf/lists";
import { Statement, statementText, whatsappUrl } from "@/components/masraf/statement";
import { Avatar } from "@/components/masraf/visuals";
import { Alert, AnimatedNumber, BalanceCard, Button, buttonClass, Card, EmptyState } from "@/components/panel/ui";
import {
  fetchReceipt,
  formatAmount,
  messageOf,
  totalsOf,
  type Client,
  type Entry,
} from "@/lib/masraf-store";

export default function ClientDetail({
  client,
  entries,
  onBack,
  onAdd,
  onDeleteEntry,
  onDeleteClient,
}: {
  client: Client;
  entries: Entry[];
  onBack: () => void;
  onAdd: (type: Entry["type"]) => void;
  onDeleteEntry: (entry: Entry) => void;
  onDeleteClient: () => void;
}) {
  const { spent, paid, due } = totalsOf(entries);
  const withReceipt = entries.filter((entry) => entry.receiptName);
  const [receipts, setReceipts] = useState<Map<string, File>>(new Map());
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const files = withReceipt.flatMap((entry) => receipts.get(entry.id) ?? []);
  const ready = withReceipt.every((entry) => receipts.has(entry.id));
  const canShareReceipts =
    files.length > 0 &&
    ready &&
    typeof navigator.canShare === "function" &&
    navigator.canShare({ files });

  // Paylaşma penceresi yalnızca dokunuş anında açılabildiği için fişler önceden indirilir.
  async function prepare() {
    setLoading(true);
    setError("");
    try {
      const loaded = new Map<string, File>();
      for (const entry of withReceipt) {
        loaded.set(entry.id, receipts.get(entry.id) ?? (await fetchReceipt(entry)));
      }
      setReceipts(loaded);
    } catch (cause) {
      setError(messageOf(cause));
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      <div className="print:hidden">
        <button
          type="button"
          onClick={onBack}
          className="mb-3 inline-flex min-h-10 items-center gap-2 text-sm font-medium text-slate-600 transition hover:text-[#21579f]"
        >
          <FiArrowLeft className="h-4 w-4" aria-hidden />
          Müvekkiller
        </button>
        <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 items-center gap-4">
            <Avatar name={client.name} large />
            <div className="min-w-0">
              <h1 className="break-words text-xl font-semibold tracking-tight sm:text-2xl">{client.name}</h1>
              <p className="mt-0.5 text-sm text-slate-500">
                {[client.caseNo && `Dosya no ${client.caseNo}`, client.phone].filter(Boolean).join(" · ")}
              </p>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:flex sm:shrink-0">
            <Button icon={FiPlus} onClick={() => onAdd("masraf")}>Masraf ekle</Button>
            <Button variant="outline" icon={FiCreditCard} onClick={() => onAdd("odeme")}>Ödeme aldım</Button>
          </div>
        </div>

        <BalanceCard
          label={due < 0 ? "Kalan avans" : "Alacağınız"}
          value={<AnimatedNumber value={Math.abs(due)} format={formatAmount} />}
          ratio={spent ? paid / spent : due < 0 ? 1 : 0}
          caption={`Masraf ${formatAmount(spent)} · Alınan ${formatAmount(paid)}`}
        />

        {entries.length > 0 ? (
          <Card className="mt-4 flex flex-col gap-4 p-4 sm:p-5 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <h2 className="font-medium">Müvekkile gönder</h2>
              <p className="mt-0.5 text-sm text-slate-500">Masraf dökümünü yazılı ya da fişlerle birlikte iletin.</p>
            </div>
            <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
              <a
                href={whatsappUrl(client, statementText(client, entries))}
                target="_blank"
                rel="noreferrer"
                className={buttonClass("neutral")}
              >
                <FaWhatsapp className="h-[18px] w-[18px] text-emerald-600" aria-hidden />
                WhatsApp’ta döküm
              </a>
              {canShareReceipts ? (
                // Kullanıcı paylaşımı kapatınca da hata döner; yapılacak bir şey yok.
                <Button variant="neutral" icon={FiShare2} onClick={() => void navigator.share({ files }).catch(() => {})}>
                  Fişleri paylaş
                </Button>
              ) : null}
              {ready ? (
                <Button variant="neutral" icon={FiPrinter} onClick={() => window.print()}>PDF al / yazdır</Button>
              ) : (
                <Button variant="neutral" icon={FiFileText} busy={loading} onClick={() => void prepare()}>
                  {loading ? "Fişler hazırlanıyor" : "Fişli PDF hazırla"}
                </Button>
              )}
            </div>
          </Card>
        ) : null}
        {error ? <div className="mt-4"><Alert tone="err">{error}</Alert></div> : null}

        <Card className="mt-4 overflow-hidden">
          {entries.length > 0 ? (
            <EntryList entries={entries} onDelete={onDeleteEntry} />
          ) : (
            <EmptyState
              icon={FiFileText}
              title="Henüz masraf yok"
              description="Fişin fotoğrafını yükleyin, tutar ve tarih kendiliğinden dolsun."
              action={<Button icon={FiPlus} onClick={() => onAdd("masraf")}>İlk masrafı ekle</Button>}
            />
          )}
        </Card>
        <button
          type="button"
          onClick={onDeleteClient}
          className="mt-4 inline-flex min-h-10 items-center gap-2 text-sm font-medium text-red-600 transition hover:text-red-700"
        >
          <FiTrash2 className="h-4 w-4" aria-hidden />
          Müvekkili sil
        </button>
      </div>
      <Statement client={client} entries={entries} receipts={receipts} />
    </>
  );
}
