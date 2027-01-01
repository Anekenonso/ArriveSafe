"use client";
import { useEffect, useState } from "react";
import { IconArrowRight } from "./ui";

interface Payment { hash: string; receivedAt: string | null; walletShort: string }

/* Recent completed payments, read from the chain by /api/proofs.
   Nothing is hardcoded: a payment appears here once it has landed.
   Plain and private: date + shortened wallet only, no amounts or names. */
export function ProofList({ limit }: { limit?: number } = {}) {
  const [state, setState] = useState<"loading" | "ready" | "unavailable">("loading");
  const [payments, setPayments] = useState<Payment[]>([]);
  useEffect(() => {
    fetch("/api/proofs")
      .then(async (r) => {
        const data = await r.json().catch(() => null);
        if (!r.ok || !Array.isArray(data?.payments)) throw new Error("unavailable");
        setPayments(data.payments);
        setState("ready");
      })
      .catch(() => setState("unavailable"));
  }, []);
  if (state === "loading")
    return <p className="proof-note"><span className="spinner dark" aria-hidden="true" /> Checking recent payments…</p>;
  if (state === "unavailable" || payments.length === 0)
    return <p className="proof-note">Recent payments could not be loaded just now. Refresh in a moment — completed payments appear here on their own.</p>;
  return (
    <ul className="proof-list">
      {(limit ? payments.slice(0, limit) : payments).map((p) => (
        <li key={p.hash}>
          <span className="proof-state">Received</span>
          <span className="proof-meta">
            {p.receivedAt
              ? new Date(p.receivedAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })
              : "Recently"}
            {" · wallet "}{p.walletShort}
          </span>
          <a href={`https://stellar.expert/explorer/public/tx/${p.hash}`} target="_blank" rel="noreferrer">
            View proof <IconArrowRight size={14} />
          </a>
        </li>
      ))}
    </ul>
  );
}
