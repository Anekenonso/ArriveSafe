"use client";
import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  Busy,
  HashChip,
  IconArrowLeft,
  IconCheck,
  IconChevronDown,
  IconInfo,
  IconReceipt,
  Verdict,
  baseTx,
  readinessChip,
  stellarAcct,
  stellarTx,
} from "../ui";
import { ProofList } from "../proofs";
import { receiptAction } from "@/lib/completion";
import { parseReceiptLookup } from "@/lib/receipt-lookup";

type Json = Record<string, unknown>;

type Step = {
  title: string;
  state: "done" | "wait" | "info";
  stateLabel: string;
  body: React.ReactNode;
};

function Receipt() {
  const q = useSearchParams();
  const burn = q.get("burn") || "";
  const activation = q.get("activation") || "";
  const mint = q.get("mint") || "";
  const address = q.get("address") || "";
  const [arrival, setArrival] = useState<Json | null>(null);
  const [readiness, setReadiness] = useState<Json | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(Boolean(burn || address || mint));
  const [mintPayment, setMintPayment] = useState<Json | null>(null);
  // Plain delivery state while this page finishes the payment itself.
  const [finishing, setFinishing] = useState(false);
  const [lookup, setLookup] = useState("");
  const [lookupError, setLookupError] = useState("");

  useEffect(() => {
    let cancelled = false;
    const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
    (async () => {
      try {
        if (mint && !burn) {
          const r = await fetch(`/api/receipt?mint=${encodeURIComponent(mint)}`);
          const d = await r.json();
          if (!r.ok) throw new Error(d.error || "We could not check that receipt just now.");
          if (!cancelled) setMintPayment(d.payment);
          return;
        }
        if (address && !burn) {
          const r = await fetch(`/api/readiness?address=${encodeURIComponent(address)}`);
          if (!cancelled) setReadiness(await r.json());
          return;
        }
        if (!burn) return;
        // Opening the receipt finishes delivery. The payer may have closed
        // the Pay page long ago; this page polls the payment and, the moment
        // it is attested but not yet landed, asks ArriveSafe to complete it.
        // Repeating that ask is safe: it can never pay twice.
        for (let attempt = 0; attempt < 120 && !cancelled; attempt++) {
          const r = await fetch(`/api/arrival?burnTxHash=${encodeURIComponent(burn)}`);
          const d = await r.json();
          if (!r.ok) throw new Error(d.error || "Arrival lookup failed");
          if (cancelled) return;
          setArrival(d);
          if (d.readiness) setReadiness(d.readiness);
          setLoading(false);
          const action = receiptAction({
            status: String(d.status || ""),
            paramsOk: Boolean((d.decoded as Json | null)?.paramsOk),
            landed: Boolean((d.landed as Json | null)?.hash),
          });
          if (action === "received" || action === "blocked") return;
          if (action === "finish") {
            setFinishing(true);
            try {
              const m = await fetch("/api/mint", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ burnTxHash: burn }),
              });
              const md = await m.json();
              if (m.ok && md.hash && !cancelled) {
                // Show Received from the confirmed mint, then let the next
                // poll fill in the full public proof around it.
                setArrival((prev) => prev ? { ...prev, landed: { hash: md.hash }, landedLookup: "found" } : prev);
                setFinishing(false);
                continue;
              }
            } catch { /* finishing is retry-safe; the loop asks again */ }
            if (!cancelled) setFinishing(false);
          }
          await sleep(15000);
        }
      } catch (e) { if (!cancelled) setError((e as Error).message); }
      finally { if (!cancelled) setLoading(false); }
    })();
    return () => { cancelled = true; };
  }, [burn, address, mint]);

  const decoded = (arrival?.decoded || null) as Json | null;
  const recipient = String(decoded?.forwardRecipient || mintPayment?.wallet || address || "");
  const simulation = (arrival?.simulation || null) as Json | null;
  // Mint and activation are looked up on-chain from the burn hash alone
  // (exact message-byte match); URL params remain as an explicit override.
  const landedMint = (arrival?.landed || null) as Json | null;
  const foundActivation = (arrival?.activation || null) as Json | null;
  const mintHash = String(landedMint?.hash || mintPayment?.hash || "");
  const activationHash = activation || String(foundActivation?.hash || "");
  const landed = Boolean(mintHash);
  const recipientView = readiness
    ? readinessChip(String(readiness.state || ""), Boolean(readiness.ready))
    : null;

  const steps: Step[] = [];
  if (burn) steps.push({
    title: "Burn on Base", state: "done", stateLabel: "On Basescan",
    body: <>
      <p><HashChip value={burn} href={baseTx(burn)} linkLabel="Basescan" /></p>
      {decoded ? <p><strong>{String(decoded.amountUsdc)} USDC</strong> · Base (domain 6) → Stellar (domain 27)</p> : null}
    </>,
  });
  if (arrival) steps.push({
    title: "Circle attestation (Iris)",
    state: decoded ? "done" : "wait",
    stateLabel: decoded ? "Attested" : "Waiting",
    body: <>
      <p>Status: <strong>{String(arrival.status)}</strong>
        {decoded ? <> · expirationBlock {String(decoded.expirationBlock)}{decoded.expirationBlock === "0" ? " (Standard, never expires)" : ""}</> : null}
      </p>
      {decoded ? <p>Nonce <HashChip value={String(decoded.nonce)} /></p> : null}
    </>,
  });
  if (simulation) steps.push({
    title: landed ? "Simulation after landing" : "Before-state simulation",
    state: simulation.ok || landed ? "done" : "wait",
    stateLabel: landed
      ? "Nonce consumed"
      : simulation.ok ? "Would succeed" : "Cannot land yet",
    body: landed
      ? <p>
          Simulating mint_and_forward again now fails because this attestation&apos;s nonce was
          already consumed by the landed mint below. Before the recipient was ready, the same
          simulation failed because the account could not receive. Same attestation, two honest
          failures, one landed mint between them.
        </p>
      : simulation.ok
        ? <p>mint_and_forward simulation succeeds against current mainnet state.</p>
        : <p>mint_and_forward simulation fails against current state. Nothing submitted; the same attestation completes after readiness. Delayed, not lost.</p>,
  });
  if (activationHash) steps.push({
    title: "Sponsored activation + trustline", state: "done", stateLabel: "On Stellar",
    body: <>
      <p><HashChip value={activationHash} href={stellarTx(activationHash)} linkLabel="Stellar explorer" /></p>
      <p>ArriveSafe locked 1.5 XLM of reserves; the recipient signed once in MetaMask and held no XLM.</p>
    </>,
  });
  if (mintHash) steps.push({
    title: "mint_and_forward (same nonce)", state: "done", stateLabel: "Landed",
    body: <>
      <p><HashChip value={mintHash} href={stellarTx(mintHash)} linkLabel="Stellar explorer" /></p>
      <p>
        Circle does not relay CCTP mints to Stellar; ArriveSafe relayed this one
        {(landedMint?.createdAt || mintPayment?.receivedAt) ? ` on ${new Date(String(landedMint?.createdAt || mintPayment?.receivedAt)).toUTCString()}` : ""}.
        {burn ? " Matched on-chain by the burn's exact message bytes, not by timing or guesswork." : " Checked on-chain: this delivery credited the receiver wallet below."}
      </p>
    </>,
  });
  else if (burn && decoded && arrival?.landedLookup === "not_found") steps.push({
    title: "mint_and_forward (same nonce)", state: "wait", stateLabel: "Not landed yet",
    body: <p>
      No mint carrying this burn&apos;s message was found in the recipient&apos;s recent Stellar
      history yet. Opening this receipt finishes delivery on its own — keep it open, or
      reopen it any time. The attestation does not expire.
    </p>,
  });
  else if (burn && decoded && arrival?.landedLookup === "unknown") steps.push({
    title: "mint_and_forward (same nonce)", state: "info", stateLabel: "Lookup unavailable",
    body: <p>The mint lookup could not run just now, so this page makes no claim either way. Refresh in a moment.</p>,
  });
  if (recipient) steps.push({
    title: "Receiver wallet",
    state: readiness?.ready || landed ? "done" : "info",
    stateLabel: landed ? "Received" : recipientView ? recipientView.chip : "Account",
    body: <>
      <p><HashChip value={recipient} href={stellarAcct(recipient)} linkLabel="Account on explorer" /></p>
      {landed
        ? <p>Received. The USDC landed in this wallet.
            {Number(readiness?.usdcBalance || 0) > 0 ? <> <span className="balance-pill">Current wallet balance {String(readiness?.usdcBalance)} USDC</span></> : null}
          </p>
        : readiness ? <p>{String(readiness.headline)}
            {Number(readiness.usdcBalance || 0) > 0 ? <> <span className="balance-pill">Current wallet balance {String(readiness.usdcBalance)} USDC</span></> : null}
          </p> : null}
    </>,
  });
  return (
    <main>
      <section className="hero hero-single">
        <div>
          <span className="eyebrow">Receipt</span>
          <h1>{landed ? "Received" : "Payment receipt"}</h1>
          <p className="lede">
            {landed && decoded
              ? `${String(decoded.amountUsdc)} USDC arrived in the receiver's Stellar wallet.`
              : landed && mintPayment
                ? `Received${mintPayment.receivedAt ? ` on ${new Date(String(mintPayment.receivedAt)).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })}` : ""} in wallet ${String(mintPayment.walletShort)}.`
                : "This page shows where a payment has reached. No wallet needed to check it."}
          </p>
          <p className="meta-line">
            {steps.length > 0 ? "Public proof under Details · No wallet needed" : "Latest completed payments · No wallet needed"}
          </p>
        </div>
      </section>

      <section className="card">
        {loading && <Busy text="Checking this payment…" />}
        {error && (
          <Verdict tone="bad" chip="Lookup failed" title="Could not read this receipt">
            <p>{error}</p>
          </Verdict>
        )}
        {steps.length === 0 && !error && !loading && (
          <div>
            <div className="empty-head">
              <div className="empty-icon" aria-hidden="true"><IconReceipt size={18} /></div>
              <h2>Latest completed receipts</h2>
            </div>
            <p className="muted">
              Showing the latest 20 completed payments. They appear here on
              their own once the money lands — nothing is added by hand. Open
              any receipt for its public proof.
            </p>
            <ProofList limit={20} />
            <div className="receipt-lookup">
              <label htmlFor="receipt-lookup">Check your own payment</label>
              <p className="hint">Paste your receipt link, or a payment reference from Base (0x…) or Stellar.</p>
              <div className="field">
                <input id="receipt-lookup" value={lookup} onChange={(e) => setLookup(e.target.value)} placeholder="Receipt link or payment reference" autoComplete="off" />
                <button type="button" className="secondary" onClick={() => {
                  const parsed = parseReceiptLookup(lookup);
                  if (!parsed) {
                    setLookupError("That does not look like a receipt link or payment reference. Check it and try again — nothing has moved.");
                    return;
                  }
                  window.location.href = `/receipt?${parsed.kind}=${parsed.hash}`;
                }}>Check payment</button>
              </div>
              {lookupError && <p className="hint warn" role="alert">{lookupError}</p>}
            </div>
            <div className="btn-row">
              <a className="btn-primary btn-link" href="/#get-paid">Get paid</a>
              <a className="btn-link secondary" href="/#how">How it works</a>
            </div>
          </div>
        )}
        {steps.length > 0 && !loading && (
          <Verdict tone={landed ? "ok" : "warn"} chip={landed ? "Received" : finishing ? "Finishing delivery" : "On its way"}
            title={landed && decoded ? `${String(decoded.amountUsdc)} USDC received` : landed ? "Payment received" : finishing ? "Almost there" : "Payment not received yet"}>
            <p>{landed
              ? "The money is in the receiver's Stellar wallet. Public proof is under Details below."
              : finishing
                ? "ArriveSafe is finishing delivery to the receiver's wallet now. Keep this page open a moment — no wallet or action needed from you."
                : "Delivery usually takes about 15–20 minutes. This page checks on its own and finishes delivery when the payment is ready — keep it open, or reopen it any time. Delayed, not lost."}</p>
          </Verdict>
        )}
        {steps.length > 0 && (
          <details className="fold">
            <summary>
              <span>Details<span className="sub">Public proof, step by step</span></span>
              <IconChevronDown size={16} className="fold-chevron" />
            </summary>
            <div className="fold-body">
          <ol className="timeline">
            {steps.map((s, i) => (
              <li key={s.title}>
                <span className={`t-node ${s.state === "done" ? "" : s.state}`} aria-hidden="true">
                  {s.state === "done" ? <IconCheck size={14} /> : i + 1}
                </span>
                <div className="t-body">
                  <h3>{s.title}<span className={`t-state ${s.state}`}>{s.stateLabel}</span></h3>
                  {s.body}
                </div>
              </li>
            ))}
          </ol>
        <p className="sim-note">
          <span className="note-icon" aria-hidden="true"><IconInfo size={16} /></span>
          <span>
            There is no “refusal hash.” A mint attempted too early reverts safely by protocol
            design; manufacturing a failed transaction would prove nothing about ArriveSafe. The
            counterfactual is the before-state simulation against the mint on the same nonce,
            landed.
          </span>
        </p>
            </div>
          </details>
        )}
        <div className="btn-row">
          <a className="btn-link secondary" href="/">
            <IconArrowLeft size={16} />
            <span>Back to ArriveSafe</span>
          </a>
        </div>
      </section>
    </main>
  );
}

export default function Page() {
  return (
    <Suspense fallback={<main><p className="busy"><span className="spinner dark" aria-hidden="true" />Loading receipt…</p></main>}>
      <Receipt />
    </Suspense>
  );
}
