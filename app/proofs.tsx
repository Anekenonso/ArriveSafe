"use client";
import { useEffect, useState } from "react";
import { IconArrowRight } from "./ui";

interface Payment { hash: string; receivedAt: string | null; walletShort: string; wallet: string }

/* Recent completed payments, read from the chain by /api/proofs.
   Nothing is hardcoded: a payment appears here once it has landed.
   Plain and private: time + wallet only, no amounts or names. */
export function ProofList({ limit = 20 }: { limit?: number } = {}) {
  const [state, setState] = useState<"loading" | "ready" | "unavailable">("loading");
  const [payments, setPayments] = useState<Payment[]>([]);
  const [copied, setCopied] = useState("");
  useEffect(() => {
    fetch(`/api/proofs?limit=${limit}`)
      .then(async (r) => {
        const data = await r.json().catch(() => null);
        if (!r.ok || !Array.isArray(data?.payments)) throw new Error("unavailable");
        setPayments(data.payments);
        setState("ready");
      })
      .catch(() => setState("unavailable"));
  }, [limit]);
  if (state === "loading")
    return <p className="proof-note"><span className="spinner dark" aria-hidden="true" /> Checking recent payments…</p>;
  if (state === "unavailable" || payments.length === 0)
    return <p className="proof-note">Recent payments could not be loaded just now. Refresh in a moment — completed payments appear here on their own.</p>;
  return (
    <ul className="proof-list">
      {payments.map((p) => (
        <li key={p.hash}>
          <span className="proof-state">Received</span>
          <span className="proof-meta">
            {p.receivedAt
              ? new Date(p.receivedAt).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })
              : "Recently"}
            {" · wallet "}{p.walletShort}
          </span>
          <button type="button" className="proof-copy" onClick={async () => {
            try { await navigator.clipboard.writeText(p.wallet); setCopied(p.hash); } catch { setCopied(""); }
          }}>{copied === p.hash ? "Copied" : "Copy wallet"}</button>
          <span className="proof-actions">
            <a href={`/receipt?mint=${p.hash}`}>Open receipt <IconArrowRight size={14} /></a>
            <a href={`https://stellar.expert/explorer/public/tx/${p.hash}`} target="_blank" rel="noreferrer" aria-label="View proof on StellarExpert, opens in a new tab">
              StellarExpert proof ↗
            </a>
          </span>
        </li>
      ))}
    </ul>
  );
}
