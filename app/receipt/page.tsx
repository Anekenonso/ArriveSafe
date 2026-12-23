"use client";
import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";

type Json = Record<string, unknown>;
const stellarTx = (h: string) => `https://stellar.expert/explorer/public/tx/${h}`;
const stellarAcct = (a: string) => `https://stellar.expert/explorer/public/account/${a}`;
const baseTx = (h: string) => `https://basescan.org/tx/${h}`;

function Receipt() {
  const q = useSearchParams();
  const burn = q.get("burn") || "";
  const activation = q.get("activation") || "";
  const mint = q.get("mint") || "";
  const address = q.get("address") || "";
  const [arrival, setArrival] = useState<Json | null>(null);
  const [readiness, setReadiness] = useState<Json | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    (async () => {
      try {
        if (burn) {
          const r = await fetch(`/api/arrival?burnTxHash=${encodeURIComponent(burn)}`);
          const d = await r.json();
          if (!r.ok) throw new Error(d.error || "Arrival lookup failed");
          setArrival(d);
          if (d.readiness) setReadiness(d.readiness);
        } else if (address) {
          const r = await fetch(`/api/readiness?address=${encodeURIComponent(address)}`);
          setReadiness(await r.json());
        }
      } catch (e) { setError((e as Error).message); }
    })();
  }, [burn, address]);

  const decoded = (arrival?.decoded || null) as Json | null;
  const recipient = String(decoded?.forwardRecipient || address || "");
  const simulation = (arrival?.simulation || null) as Json | null;

  const rows: { step: string; body: React.ReactNode }[] = [];
  if (burn) rows.push({ step: "1 · Burn on Base", body: <><a href={baseTx(burn)} target="_blank" rel="noreferrer">Basescan</a> · <span className="mono">{burn}</span>{decoded ? <> · {String(decoded.amountUsdc)} USDC, Base (domain 6) → Stellar (domain 27)</> : null}</> });
  if (arrival) rows.push({ step: "2 · Circle attestation (Iris)", body: <>Status: {String(arrival.status)}{decoded ? <> · nonce <span className="mono">{String(decoded.nonce)}</span> · expirationBlock {String(decoded.expirationBlock)}{decoded.expirationBlock === "0" ? " (Standard — never expires)" : ""}</> : null}</> });
  if (simulation) rows.push({ step: "3 · Before-state simulation", body: simulation.ok ? "mint_and_forward simulation succeeds against current mainnet state." : <>mint_and_forward simulation fails against current state ({String(simulation.error).slice(0, 240)}). Nothing submitted; same attestation completes after readiness. Delayed, not lost.</> });
  if (activation) rows.push({ step: "4 · Sponsored activation + trustline", body: <><a href={stellarTx(activation)} target="_blank" rel="noreferrer">Stellar explorer</a> · <span className="mono">{activation}</span></> });
  if (mint) rows.push({ step: "5 · mint_and_forward (same nonce)", body: <><a href={stellarTx(mint)} target="_blank" rel="noreferrer">Stellar explorer</a> · <span className="mono">{mint}</span></> });
  if (recipient) rows.push({ step: "6 · Recipient now", body: <><a href={stellarAcct(recipient)} target="_blank" rel="noreferrer">Account on explorer</a> · <span className="mono">{recipient}</span>{readiness ? <> · {String(readiness.headline)}{readiness.usdcBalance !== undefined ? <> USDC balance: {String(readiness.usdcBalance)}.</> : null}</> : null}</> });

  return (
    <main>
      <section className="hero">
        <span className="pill">Receipt · Stellar mainnet</span>
        <h1>Arrival receipt</h1>
        <p className="muted">Every step links to a public explorer. Judges: this page plus the homepage checker is the whole verification path — no wallet, no funds, no setup.</p>
      </section>
      <section className="card">
        {error && <div className="verdict bad"><b>Lookup failed</b><p>{error}</p></div>}
        {rows.length === 0 && !error && <p>No receipt parameters yet. Run a check or an arrival on the <a href="/">homepage</a>, then open the receipt link it gives you. A completed run fills burn, activation, and mint hashes here.</p>}
        <table><tbody>
          {rows.map((r) => <tr key={r.step}><th style={{ whiteSpace: "nowrap" }}>{r.step}</th><td>{r.body}</td></tr>)}
        </tbody></table>
        <p className="small muted">Honest note: there is no “refusal hash.” A mint attempted too early reverts safely by protocol design; manufacturing a failed transaction would prove nothing about ArriveSafe. The counterfactual is step 3 (simulation against the unready state) against step 5 (same nonce, landed).</p>
        <p><a href="/">← Back to ArriveSafe</a></p>
      </section>
    </main>
  );
}
export default function Page() {
  return <Suspense fallback={<main><p>Loading receipt…</p></main>}><Receipt /></Suspense>;
}
