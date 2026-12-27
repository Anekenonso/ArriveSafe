"use client";
import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  Busy,
  HashChip,
  IconArrowLeft,
  IconCheck,
  IconInfo,
  IconReceipt,
  Verdict,
  baseTx,
  readinessChip,
  stellarAcct,
  stellarTx,
} from "../ui";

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
  const [loading, setLoading] = useState(Boolean(burn || address));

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
      finally { setLoading(false); }
    })();
  }, [burn, address]);

  const decoded = (arrival?.decoded || null) as Json | null;
  const recipient = String(decoded?.forwardRecipient || address || "");
  const simulation = (arrival?.simulation || null) as Json | null;
  // Mint and activation are looked up on-chain from the burn hash alone
  // (exact message-byte match); URL params remain as an explicit override.
  const landedMint = (arrival?.landed || null) as Json | null;
  const foundActivation = (arrival?.activation || null) as Json | null;
  const mintHash = mint || String(landedMint?.hash || "");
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
        {landedMint?.createdAt ? ` on ${new Date(String(landedMint.createdAt)).toUTCString()}` : ""}.
        Matched on-chain by the burn&apos;s exact message bytes, not by timing or guesswork.
      </p>
    </>,
  });
  else if (burn && decoded && arrival?.landedLookup === "not_found") steps.push({
    title: "mint_and_forward (same nonce)", state: "wait", stateLabel: "Not landed yet",
    body: <p>
      No mint carrying this burn&apos;s message was found in the recipient&apos;s recent Stellar
      history. If the recipient is ready, complete it from the homepage — the attestation does
      not expire.
    </p>,
  });
  else if (burn && decoded && arrival?.landedLookup === "unknown") steps.push({
    title: "mint_and_forward (same nonce)", state: "info", stateLabel: "Lookup unavailable",
    body: <p>The mint lookup could not run just now, so this page makes no claim either way. Refresh in a moment.</p>,
  });
  if (recipient) steps.push({
    title: "Recipient now",
    state: readiness?.ready || landed ? "done" : "info",
    stateLabel: landed ? "Landed" : recipientView ? recipientView.chip : "Account",
    body: <>
      <p><HashChip value={recipient} href={stellarAcct(recipient)} linkLabel="Account on explorer" /></p>
      {landed
        ? <p>Landed. The USDC is in this address.
            {readiness?.usdcBalance !== undefined ? <> <span className="balance-pill">USDC balance {String(readiness.usdcBalance)}</span></> : null}
          </p>
        : readiness ? <p>{String(readiness.headline)}
            {readiness.usdcBalance !== undefined ? <> <span className="balance-pill">USDC balance {String(readiness.usdcBalance)}</span></> : null}
          </p> : null}
    </>,
  });
  return (
    <main>
      <section className="hero" style={{ paddingBottom: 0, gridTemplateColumns: "1fr" }}>
        <div>
          <span className="eyebrow">Receipt · Stellar mainnet</span>
          <h1>{landed ? "Landed. Here is the proof" : "Arrival receipt"}</h1>
          <p className="lede">
            Every step links to a public explorer so anyone can verify the burn, readiness, and
            mint directly — no wallet or setup required.
          </p>
          <p className="meta-line">
            {steps.length} proof step{steps.length === 1 ? "" : "s"} · Explorer-linked · No wallet needed
          </p>
        </div>
      </section>

      <section className="card">
        {loading && <Busy text="Reading mainnet state for this receipt…" />}
        {error && (
          <Verdict tone="bad" chip="Lookup failed" title="Could not read this receipt">
            <p>{error}</p>
          </Verdict>
        )}
        {steps.length === 0 && !error && !loading && (
          <div className="empty-state">
            <div className="empty-icon" aria-hidden="true"><IconReceipt size={20} /></div>
            <h2>No receipt yet</h2>
            <p className="muted">
              Run a check or an arrival on the homepage, then open the receipt link it gives you.
              A completed run fills burn, activation, and mint hashes here.
            </p>
            <div className="btn-row" style={{ justifyContent: "center" }}>
              <a className="btn-primary btn-link" href="/#ready">Check an address</a>
              <a className="btn-link secondary" href="/#complete">Complete an arrival</a>
            </div>
          </div>
        )}
        {steps.length > 0 && (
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
        )}
        <p className="sim-note">
          <span className="note-icon" aria-hidden="true"><IconInfo size={16} /></span>
          <span>
            There is no “refusal hash.” A mint attempted too early reverts safely by protocol
            design; manufacturing a failed transaction would prove nothing about ArriveSafe. The
            counterfactual is the before-state simulation against the mint on the same nonce,
            landed.
          </span>
        </p>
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
