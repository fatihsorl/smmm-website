"use client";

import { useEffect, useState } from "react";
import { Alert } from "@/components/panel/ui";
import { loadTebligat, shortDate } from "@/components/yonetim/store";
import type { TebligatNotice } from "@/lib/office/tebligat";

const DVD = "https://dijital.gib.gov.tr/portal/e-tebligat";

/** Son 14 günde gelen GİB bildirimleri. Bildirim gelmemesi tebligat olmadığını göstermez. */
export default function TebligatAlert({ onFail }: { onFail: (cause: unknown) => void }) {
  const [notices, setNotices] = useState<TebligatNotice[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    loadTebligat().then(
      (result) => active && setNotices(result.notices),
      (cause) => {
        if (active) {
          setFailed(true);
          onFail(cause);
        }
      },
    );
    return () => {
      active = false;
    };
  }, [onFail]);

  if (!failed && !notices?.length) {
    return null;
  }
  const link = (
    <a href={DVD} target="_blank" rel="noopener noreferrer" className="font-semibold underline underline-offset-2">
      Dijital Vergi Dairesi’ni aç
    </a>
  );
  return (
    <div className="mb-4">
      <Alert tone="warn">
        {failed ? (
          <>Tebligat e-postaları okunamadı. Yeni tebligat olup olmadığına kendiniz bakın. {link}</>
        ) : (
          <>
            <p className="font-semibold">Yeni tebligat bildirimi var</p>
            <ul className="my-1 space-y-0.5">
              {notices?.map((item) => (
                <li key={item.id}>
                  {item.client?.name ?? "Mükellef anlaşılamadı, e-postaya bakın"}, {shortDate(item.at)}
                </li>
              ))}
            </ul>
            {link}
          </>
        )}
      </Alert>
    </div>
  );
}
