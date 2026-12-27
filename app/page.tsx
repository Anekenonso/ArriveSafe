"use client";
import { useEffect, useRef, useState } from "react";
import { burnParameters } from "@/lib/cctp";
import { DEMO_ARRIVAL_USDC, NETWORK_PASSPHRASE } from "@/lib/constants";
import {
  Busy,
  CopyButton,
  HashChip,
  IconAlert,
  IconArrowRight,
  IconCheck,
  IconChevronDown,
  IconInfo,
  PasteButton,
  Verdict,
  baseTx,
  readinessChip,
  stellarTx,
} from "./ui";

type Json = Record<string, unknown> & { error?: string };
/* Second line of defence: never render a raw JSON/XDR dump to a user, even
   if a server path regresses. Server already returns plain language. */
function plainClientError(message: string): string {
  if (
    message.length > 400 ||
    /[{}[\]]/.test(message) ||
    /AAAA[A-Za-z0-9+/=]{40,}/.test(message) ||
    /Contract, #\d+/.test(message)
  )
    return "That did not go through and nothing moved. It is safe to try again.";
  return message;
}
async function api(path: string, init?: RequestInit): Promise<Json> {
  const res = await fetch(path, { headers: { "Content-Type": "application/json" }, ...init });
  const data = (await res.json()) as Json;
  if (!res.ok)
    throw new Error(plainClientError(data.error || "That did not go through and nothing moved. It is safe to try again."));
  return data;
}

/* Inline shape hints only — the server stays the authority on validity. */
const looksLikeG = (v: string) => /^G[A-Z2-7]{55}$/.test(v.trim());
const looksLikeBurn = (v: string) => /^0x[0-9a-fA-F]{64}$/.test(v.trim());

function Journey() {
  const rows = [
    { cls: "done", state: "Done", stateCls: "", title: "Burn on Base", sub: "USDC leaves Base via Circle CCTP" },
    { cls: "done", state: "Attested", stateCls: "", title: "Circle attestation", sub: "Standard route, never expires" },
    { cls: "wait", state: "Waiting", stateCls: "wait", title: "Address cannot receive", sub: "Not activated, no USDC trustline, no XLM" },
    { cls: "", state: "Next", stateCls: "pending", title: "USDC lands on Stellar", sub: "ArriveSafe sponsors readiness, relays the mint" },
  ];
  return (
    <div className="journey" aria-label="How an arrival gets stuck, and how ArriveSafe lands it">
      <div className="journey-head">
        <span className="t">One arrival, end to end</span>
        <span className="route-tag">Base → Stellar</span>
      </div>
      <ol>
        {rows.map((r, i) => (
          <li key={r.title}>
            <span className={`j-dot ${r.cls}`} aria-hidden="true">
              {r.cls === "done" ? <IconCheck size={12} /> : r.cls === "wait" ? <IconAlert size={12} /> : i + 1}
            </span>
            <span className="j-body">
              <b>{r.title}</b>
              <span>{r.sub}</span>
            </span>
            <span className={`j-state ${r.stateCls}`}>{r.state}</span>
          </li>
        ))}
      </ol>
      <p className="journey-foot">
        A correctly-addressed arrival waiting on an unready address is{" "}
        <strong>delayed, not lost</strong>. ArriveSafe readies the address and completes the mint.
      </p>
    </div>
  );
}

export default function Home() {
  // A: readiness
  const [address, setAddress] = useState("");
  const [readiness, setReadiness] = useState<Json | null>(null);
  const [busyA, setBusyA] = useState("");
  const [activationHash, setActivationHash] = useState("");
  // B: arrival
  const [burnHash, setBurnHash] = useState("");
  const [arrival, setArrival] = useState<Json | null>(null);
  const [busyB, setBusyB] = useState("");
  const [mintHash, setMintHash] = useState("");
  const [landedDismissed, setLandedDismissed] = useState(false);
  const landedCloseRef = useRef<HTMLButtonElement>(null);
  // C: params
  const [paramAddress, setParamAddress] = useState("");
  const [paramAmount, setParamAmount] = useState(DEMO_ARRIVAL_USDC);
  const [params, setParams] = useState<string>("");

  async function checkAddress(addr = address) {
    setBusyA("Checking Stellar mainnet…");
    try {
      const r = await api(`/api/readiness?address=${encodeURIComponent(addr.trim())}`);
      setReadiness(r);
      return r;
    } catch (e) {
      setReadiness({ state: "error", headline: "Check failed", detail: (e as Error).message });
    } finally { setBusyA(""); }
  }

  async function connectMetaMask(): Promise<string> {
    const { MetaMaskStellarAdapter } = await import("@metamask/connect-stellar");
    const adapter = new MetaMaskStellarAdapter();
    const { address: addr, error } = await adapter.requestAccess();
    if (error || !addr) throw new Error(error?.message || "MetaMask did not return a Stellar address. Open MetaMask, make sure Stellar is enabled, and try again.");
    setAddress(addr);
    return addr;
  }

  async function signWithMetaMask(xdr: string, addr: string): Promise<string> {
    const { MetaMaskStellarAdapter } = await import("@metamask/connect-stellar");
    const adapter = new MetaMaskStellarAdapter();
    const { signedTxXdr, error } = await adapter.signTransaction(xdr, {
      networkPassphrase: NETWORK_PASSPHRASE,
      address: addr,
    });
    if (error || !signedTxXdr) throw new Error(error?.message || "MetaMask did not sign. Nothing was submitted and nothing moved.");
    return signedTxXdr;
  }

  async function readyMyAddress() {
    setBusyA("Connecting MetaMask…");
    try {
      const addr = address.trim().startsWith("G") ? address.trim() : await connectMetaMask();
      const r = await checkAddress(addr);
      if (r?.ready) return;
      setBusyA("Building sponsored activation…");
      const built = await api("/api/sponsor/build", {
        method: "POST",
        body: JSON.stringify({ address: addr, burnTxHash: burnHash.trim() || undefined }),
      });
      setBusyA("Waiting for your one signature in MetaMask. You are accepting sponsored activation and a Circle USDC trustline. ArriveSafe locks 1.5 XLM of reserves; you keep full control; no USDC moves in this step.");
      const signed = await signWithMetaMask(String(built.xdr), addr);
      setBusyA("Submitting to Stellar mainnet…");
      const done = await api("/api/sponsor/submit", {
        method: "POST",
        body: JSON.stringify({ signedXdr: signed, address: addr, nonce: built.nonce }),
      });
      setActivationHash(String(done.hash));
      await checkAddress(addr);
    } catch (e) {
      setReadiness({ state: "error", headline: "That did not go through", detail: (e as Error).message + " If MetaMask could not sign the sponsored transaction, use the fallback below." });
    } finally { setBusyA(""); }
  }

  async function fallback() {
    setBusyA("Fallback: sponsor creates the account with 1.6 XLM…");
    try {
      const addr = address.trim().startsWith("G") ? address.trim() : await connectMetaMask();
      const created = await api("/api/sponsor/fallback", { method: "POST", body: JSON.stringify({ step: "create", address: addr }) });
      setActivationHash(String(created.hash));
      setBusyA("Account created. Now sign the USDC trustline in MetaMask…");
      const built = await api("/api/sponsor/fallback", { method: "POST", body: JSON.stringify({ step: "buildTrust", address: addr }) });
      const signed = await signWithMetaMask(String(built.xdr), addr);
      const done = await api("/api/sponsor/fallback", { method: "POST", body: JSON.stringify({ step: "submitTrust", address: addr, signedXdr: signed }) });
      setActivationHash(String(done.hash));
      await checkAddress(addr);
    } catch (e) {
      setReadiness({ state: "error", headline: "Fallback did not go through", detail: (e as Error).message });
    } finally { setBusyA(""); }
  }

  async function checkArrival() {
    setBusyB("Asking Circle (Iris) about that burn…");
    setMintHash("");
    setLandedDismissed(false);
    try {
      const a = await api(`/api/arrival?burnTxHash=${encodeURIComponent(burnHash.trim())}`);
      setArrival(a);
      const d = a.decoded as Json | null;
      if (d?.forwardRecipient) setAddress(String(d.forwardRecipient));
    } catch (e) {
      setArrival({ error: (e as Error).message });
    } finally { setBusyB(""); }
  }

  async function completeMint() {
    setBusyB("Relaying mint_and_forward on Stellar mainnet…");
    try {
      const done = await api("/api/mint", { method: "POST", body: JSON.stringify({ burnTxHash: burnHash.trim() }) });
      setMintHash(String(done.hash));
      await checkArrival();
    } catch (e) {
      setArrival((prev) => ({ ...(prev || {}), mintError: (e as Error).message }));
    } finally { setBusyB(""); }
  }

  const decoded = (arrival?.decoded || null) as Json | null;
  const arrivalReadiness = (arrival?.readiness || null) as Json | null;
  const simulation = (arrival?.simulation || null) as Json | null;
  const landed = (arrival?.landed || null) as Json | null;
  const showLandedPopup = Boolean(landed) && !landedDismissed;
  useEffect(() => {
    if (showLandedPopup) landedCloseRef.current?.focus();
  }, [showLandedPopup]);
  useEffect(() => {
    if (!showLandedPopup) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setLandedDismissed(true); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [showLandedPopup]);
  const receiptHref =
    burnHash.trim() || activationHash || mintHash
      ? `/receipt?burn=${encodeURIComponent(burnHash.trim())}&activation=${activationHash}&mint=${mintHash}&address=${encodeURIComponent(address.trim())}`
      : "";
  const readinessView = readiness ? readinessChip(String(readiness.state || ""), Boolean(readiness.ready)) : null;
  const arrivalView = arrivalReadiness
    ? readinessChip(String(arrivalReadiness.state || ""), Boolean(arrivalReadiness.ready))
    : null;
  const addrHint = address.trim()
    ? looksLikeG(address)
      ? { cls: "ok", text: "Looks like a Stellar G… address. Check it live — no wallet needed" }
      : { cls: "warn", text: `A Stellar address is 56 characters starting with G — this is ${address.trim().length}. You can still check; mainnet gives the verdict` }
    : null;
  const burnHint = burnHash.trim()
    ? looksLikeBurn(burnHash)
      ? { cls: "ok", text: "Looks like a Base transaction hash" }
      : { cls: "warn", text: "A Base burn hash is 0x plus 64 hex characters. You can still check; Circle gives the verdict" }
    : null;

  return (
    <main>
      <section className="hero">
        <div>
          <span className="eyebrow">Base → Stellar USDC · CCTP</span>
          <h1>Your first USDC to Stellar is stuck before it starts</h1>
          <p className="lede">
            MetaMask gives every account a Stellar address, but it{" "}
            <strong>cannot receive USDC</strong> until it is activated with a trustline, and{" "}
            <strong>Circle does not relay the mint for you.</strong>
          </p>
          <p className="lede">
            <strong>ArriveSafe lands it.</strong> We sponsor the activation and trustline, the
            recipient signs once with no XLM, then we complete the mint.
          </p>
          <div className="hero-ctas">
            <a className="btn-primary btn-link" href="#ready">
              Check my address
            </a>
            <a className="btn-link secondary" href="#complete">
              I already burned on Base
            </a>
          </div>
          <p className="meta-line">
            Mainnet only · No custody · One recipient signature · Sponsored reserves
          </p>
        </div>
        <Journey />
      </section>

      <nav className="steps-strip" aria-label="The three flows">
        <a className="step-link" href="#ready">
          <span className="step-num">1</span>
          <span><b>Ready my address</b><span>Check live, then sponsor activation and trustline</span></span>
        </a>
        <a className="step-link" href="#complete">
          <span className="step-num">2</span>
          <span><b>Complete my arrival</b><span>Paste a Base burn hash and land the mint</span></span>
        </a>
        <a className="step-link" href="#params">
          <span className="step-num">3</span>
          <span><b>Before you burn</b><span>Exact parameters for Base to Stellar</span></span>
        </a>
      </nav>

      <section className="card" id="ready">
        <div className="card-head">
          <span className="step-num">1</span>
          <div>
            <span className="kicker">Start here</span>
            <h2>Ready my address</h2>
            <p>Paste a G… Stellar address to check it live on mainnet. No wallet needed to check. If it cannot receive USDC yet, we sponsor the fix with one MetaMask signature and no XLM.</p>
          </div>
        </div>
        <label htmlFor="addr">Stellar address (G…)</label>
        <div className="field">
          <input id="addr" placeholder="G…" value={address} onChange={(e) => setAddress(e.target.value)}
            autoComplete="off" autoCapitalize="characters" spellCheck={false}
            aria-invalid={address.trim() ? !looksLikeG(address) : undefined} aria-describedby={addrHint ? "addr-hint" : undefined} />
          <PasteButton onPaste={setAddress} />
        </div>
        {addrHint && <p id="addr-hint" className={`hint ${addrHint.cls}`}>{addrHint.text}</p>}
        <div className="btn-row">
          <button className="primary" onClick={() => checkAddress()} disabled={Boolean(busyA) || !address.trim()}>
            {busyA ? <><span className="spinner" aria-hidden="true" />Working…</> : "Check readiness"}
          </button>
          <button className="secondary" onClick={async () => { try { const a = await connectMetaMask(); await checkAddress(a); } catch (e) { setReadiness({ state: "error", headline: "MetaMask connect failed", detail: (e as Error).message }); } }} disabled={Boolean(busyA)}>
            Connect MetaMask instead
          </button>
        </div>
        {busyA && <Busy text={busyA} />}
        {readiness && readinessView && (
          <Verdict
            tone={readinessView.tone}
            chip={readinessView.chip}
            title={String(readiness.headline || "")}
            action={
              !readiness.ready && readiness.state !== "error" ? (
                <>
                  <div className="btn-row">
                    <button className="primary" onClick={readyMyAddress} disabled={Boolean(busyA)}>
                      Ready it for me — one MetaMask signature
                    </button>
                  </div>
                  <p className="small">
                    The recipient must sign: nobody can ready someone else&apos;s address silently.
                    ArriveSafe locks 1.5 XLM of reserves (1 XLM activation + 0.5 XLM trustline).
                    You keep full control of the account.
                  </p>
                  <button className="ghost" onClick={fallback} disabled={Boolean(busyA)}>
                    MetaMask would not sign? Use fallback — sponsor funds 1.6 XLM, then you sign the trustline
                  </button>
                </>
              ) : readiness.ready ? (
                <p className="small" style={{ margin: 0 }}>
                  Next: <a href="#params">generate exact burn parameters</a> or{" "}
                  <a href="#complete">complete an arrival</a> headed here
                </p>
              ) : undefined
            }
          >
            <p>{String(readiness.detail || "")}</p>
            {readiness.usdcBalance !== undefined && (
              <span className="balance-pill">USDC balance {String(readiness.usdcBalance)}</span>
            )}
          </Verdict>
        )}
        {activationHash && (
          <Verdict tone="ok" chip="Landed on mainnet" title="Activation landed on Stellar mainnet">
            <p><HashChip value={activationHash} href={stellarTx(activationHash)} linkLabel="View transaction" /></p>
          </Verdict>
        )}
      </section>

      <section className="card" id="complete">
        <div className="card-head">
          <span className="step-num">2</span>
          <div>
            <span className="kicker">Already burned</span>
            <h2>Complete my arrival</h2>
            <p>Paste the Base burn transaction hash. We fetch Circle&apos;s attestation, decode where it is headed, check the recipient, and relay the mint once the address is ready.</p>
          </div>
        </div>
        <label htmlFor="burn">Base burn transaction hash</label>
        <div className="field">
          <input id="burn" placeholder="0x…" value={burnHash} onChange={(e) => setBurnHash(e.target.value)}
            autoComplete="off" spellCheck={false}
            aria-invalid={burnHash.trim() ? !looksLikeBurn(burnHash) : undefined} aria-describedby={burnHint ? "burn-hint" : undefined} />
          <PasteButton onPaste={setBurnHash} />
        </div>
        {burnHint && <p id="burn-hint" className={`hint ${burnHint.cls}`}>{burnHint.text}</p>}
        <div className="btn-row">
          <button className="primary" onClick={checkArrival} disabled={Boolean(busyB) || !burnHash.trim()}>
            {busyB ? <><span className="spinner" aria-hidden="true" />Working…</> : "Check this arrival"}
          </button>
        </div>
        {busyB && <Busy text={busyB} />}
        {arrival?.error ? (
          <Verdict tone="bad" chip="Could not read it" title="Could not read that arrival">
            <p>{String(arrival.error)}</p>
          </Verdict>
        ) : null}
        {decoded && (
          <>
            <dl className="kv">
              <div><dt>Amount</dt><dd><strong>{String(decoded.amountUsdc)} USDC</strong> · Base → Stellar</dd></div>
              <div><dt>Recipient</dt><dd>{decoded.forwardRecipient ? <HashChip value={String(decoded.forwardRecipient)} /> : "—"}</dd></div>
              <div><dt>Attestation</dt><dd>{String(arrival?.status)}{decoded.expirationBlock === "0" ? " · never expires (Standard)" : ` · expires at block ${String(decoded.expirationBlock)}`}</dd></div>
              <div><dt>Nonce</dt><dd><HashChip value={String(decoded.nonce)} /></dd></div>
              <div><dt>Burn</dt><dd><HashChip value={burnHash.trim()} href={baseTx(burnHash.trim())} linkLabel="Basescan" /></dd></div>
            </dl>
            {landed && (
              <Verdict
                tone="ok"
                chip="Already landed"
                title="Good news — this USDC already arrived on Stellar"
                action={
                  <p className="small" style={{ margin: 0 }}>
                    <a href={`/receipt?burn=${encodeURIComponent(burnHash.trim())}`}>See the full receipt</a>
                    {" "}· Got another arrival? Paste its burn hash above.
                  </p>
                }
              >
                <p>
                  This burn hash has already completed: {String(decoded.amountUsdc)} USDC landed
                  in the recipient address{landed.createdAt ? ` on ${new Date(String(landed.createdAt)).toUTCString()}` : ""}.
                  There is nothing left to complete for this hash, and running it again cannot
                  mint twice — CCTP is idempotent by nonce.
                </p>
                <p><HashChip value={String(landed.hash)} href={stellarTx(String(landed.hash))} linkLabel="View mint transaction" /></p>
              </Verdict>
            )}
            {decoded.paramsOk ? (
              <Verdict tone="ok" chip="Parameters correct" title="Burn parameters are correct">
                <p>mintRecipient and destinationCaller both name Circle&apos;s CctpForwarder, and the hook carries the recipient above. {landed ? "The parameters were right, which is why it landed." : "This arrival can be completed."}</p>
              </Verdict>
            ) : (
              <Verdict tone="bad" chip="Cannot be completed" title="This burn cannot be completed by anyone">
                {(decoded.paramProblems as string[]).map((p, i) => <p key={i}>{p}</p>)}
                <p>Wrong-parameter burns are the one permanent-loss case in CCTP. There is no refund, cancel, or rescue. Section 3 exists so the next burn is right.</p>
              </Verdict>
            )}
            {arrivalReadiness && arrivalView && (
              <Verdict
                tone={landed ? "ok" : arrivalView.tone}
                chip={landed ? "Recipient · Landed" : `Recipient · ${arrivalView.chip}`}
                title={landed ? "Landed. The USDC is in this address." : String(arrivalReadiness.headline)}
                action={!landed && !arrivalReadiness.ready ? (
                  <p className="small" style={{ margin: 0 }}>
                    <a href="#ready">Ready this address in section 1</a> — sponsorship is bound to
                    this verified burn — then come back and complete the mint
                  </p>
                ) : undefined}
              >
                <p>{String(arrivalReadiness.detail)}</p>
              </Verdict>
            )}
            {simulation && (
              <p className="sim-note">
                <span className="note-icon" aria-hidden="true">
                  {simulation.ok ? <IconCheck size={16} /> : <IconInfo size={16} />}
                </span>
                <span>
                  {landed
                    ? "Mint simulation now fails for the right reason: this attestation's nonce was already consumed by the landed mint above. That is the receipt, not a problem."
                    : simulation.ok
                      ? "Mint simulation against current mainnet state: would succeed now."
                      : "Mint simulation against current mainnet state: would fail right now. Nothing was submitted; the same attestation stays usable once the recipient is ready. Delayed, not lost."}
                </span>
              </p>
            )}
            {Boolean(decoded.paramsOk) && arrivalReadiness?.ready && !mintHash && !landed && (
              <div className="btn-row">
                <button className="primary" onClick={completeMint} disabled={Boolean(busyB)}>
                  {busyB ? <><span className="spinner" aria-hidden="true" />Relaying…</> : "Complete the mint — land the USDC"}
                </button>
              </div>
            )}
            {arrival?.mintError ? (
              <Verdict tone="bad" chip="Not submitted" title="Mint not submitted">
                <p>{String(arrival.mintError)}</p>
              </Verdict>
            ) : null}
            {mintHash && (
              <Verdict tone="ok" chip="Landed" title="USDC landed">
                <p><HashChip value={mintHash} href={stellarTx(mintHash)} linkLabel="View mint transaction" /></p>
              </Verdict>
            )}
          </>
        )}
        {showLandedPopup && landed && decoded && (
          <div className="landed-overlay" onClick={() => setLandedDismissed(true)}>
            <div
              className="landed-popup"
              role="dialog"
              aria-modal="true"
              aria-labelledby="landed-title"
              onClick={(e) => e.stopPropagation()}
            >
              <span className="landed-badge" aria-hidden="true"><IconCheck size={22} /></span>
              <h3 id="landed-title">Already landed — nothing to do here</h3>
              <p>
                This burn hash has already completed. The {String(decoded.amountUsdc)} USDC
                arrived on Stellar{landed.createdAt ? ` on ${new Date(String(landed.createdAt)).toUTCString()}` : ""} and
                is sitting in the recipient address. No need to run it again — it cannot mint twice.
              </p>
              <p className="landed-hash">
                <HashChip value={String(landed.hash)} href={stellarTx(String(landed.hash))} linkLabel="View mint transaction" />
              </p>
              <p className="small">
                Got another arrival? Close this and paste its burn hash. Want the proof?{" "}
                <a href={`/receipt?burn=${encodeURIComponent(burnHash.trim())}`}>Open the receipt</a>.
              </p>
              <button
                ref={landedCloseRef}
                className="primary landed-close"
                onClick={() => setLandedDismissed(true)}
              >
                Got it
              </button>
            </div>
          </div>
        )}
      </section>

      <section className="card" id="params">
        <div className="card-head">
          <span className="step-num">3</span>
          <div>
            <span className="kicker">Before you burn</span>
            <h2>Exact burn parameters</h2>
            <p>
              The only unrescuable mistake is burning with the wrong parameters. Generate the exact{" "}
              <span className="mono">depositForBurnWithHook</span> call for Base → Stellar here and
              check every field before signing. Standard transfer, {DEMO_ARRIVAL_USDC} USDC demo
              size by default.
            </p>
          </div>
        </div>
        <label htmlFor="paddr">Recipient Stellar address (G…)</label>
        <div className="field">
          <input id="paddr" placeholder="G…" value={paramAddress} onChange={(e) => setParamAddress(e.target.value)}
            autoComplete="off" autoCapitalize="characters" spellCheck={false}
            aria-invalid={paramAddress.trim() ? !looksLikeG(paramAddress) : undefined} />
          <PasteButton onPaste={setParamAddress} />
        </div>
        {paramAddress.trim() && !looksLikeG(paramAddress) && (
          <p className="hint warn">Needs a valid 56-character G… address before parameters can be generated</p>
        )}
        <label htmlFor="pamt">Amount (USDC)</label>
        <input id="pamt" inputMode="decimal" value={paramAmount} onChange={(e) => setParamAmount(e.target.value)} />
        <div className="btn-row">
          <button
            className="primary"
            onClick={() => {
              const addr = paramAddress.trim();
              if (!addr.startsWith("G") || addr.length !== 56) { setParams("Enter a valid 56-character G… recipient address first"); return; }
              setParams(JSON.stringify(burnParameters(addr, paramAmount || "0"), null, 2));
            }}
          >
            Generate burn parameters
          </button>
          {params.startsWith("{") && <CopyButton text={params} label="Copy JSON" />}
        </div>
        {params && (params.startsWith("{") ? <pre>{params}</pre> : <p className="hint warn" role="alert">{params}</p>)}
        <ol className="mini">
          <li>Ready the recipient first (section 1), or accept the arrival waits until you do.</li>
          <li>Approve USDC to the TokenMessenger, then call depositForBurnWithHook with these exact arguments. You also need a little ETH on Base for gas.</li>
          <li>Wait roughly 15–19 minutes for Circle&apos;s Standard attestation. It never expires.</li>
          <li>Paste the burn hash in section 2 and complete the mint.</li>
        </ol>
      </section>

      {receiptHref && (
        <section className="receipt-cta">
          <div>
            <h2>Your receipt</h2>
            <p>One page with the full chain: burn → attestation → before-state → activation → mint → balance. Every step links to a public explorer.</p>
          </div>
          <a className="btn-primary btn-link" href={receiptHref}>
            <span>Open receipt</span>
            <IconArrowRight size={16} />
          </a>
        </section>
      )}

      <details className="fold">
        <summary>
          <span>Honest limits<span className="sub">Delayed, never lost — and the one mistake nobody can undo</span></span>
          <IconChevronDown size={16} className="fold-chevron" />
        </summary>
        <div className="fold-body">
          <ul>
            <li><strong>Delayed, never lost</strong> — for a correctly-addressed burn. The mint reverts atomically until the recipient is ready; the same attestation completes later. We do not claim to save funds from loss.</li>
            <li><strong>Wrong-parameter burns are unrescuable</strong> — by us or anyone. Prevention (section 3) is the only control.</li>
            <li><strong>The recipient signs once.</strong> Nobody can ready a stranger&apos;s address silently; self-bridge or a cooperative recipient only.</li>
            <li><strong>CCTP burns only.</strong> A MetaMask in-app swap may route through a solver, not CCTP — then there is no attestation to complete. MetaMask here is the address and the signer.</li>
            <li><strong>G… accounts only</strong> in v1. Contract recipients do not need us; muxed is refused, not guessed.</li>
            <li><strong>No custody.</strong> The mint pays forwarder → recipient atomically. ArriveSafe only sponsors reserves and relays.</li>
            <li>Sponsorship is capped: bound to a verified burn where one exists, once per address, daily cap, isolated sponsor float.</li>
            <li><strong>MetaMask may flag this domain on connect.</strong> On 26 Dec 2026 it showed “Malicious — flagged as unsafe” for this new vercel.app address. That is a new-domain reputation flag, not a finding about the app, but you should only continue if the address bar says arrive-safe.vercel.app. A custom domain with history is on the roadmap.</li>
            <li><strong>Already landed is a success state.</strong> Re-running a completed burn hash finds the mint on-chain by its exact message bytes and tells you the USDC already arrived. It cannot mint twice.</li>
          </ul>
        </div>
      </details>

      <details className="fold">
        <summary>
          <span>Who else is nearby<span className="sub">Others refuse unready recipients or ready accounts inside their own wallets</span></span>
          <IconChevronDown size={16} className="fold-chevron" />
        </summary>
        <div className="fold-body">
          <p>
            Xebra and LI.FI bridge via CCTP but refuse unready recipients instead of readying them.
            Veil and Klyro sponsor accounts inside their own wallets. Ferryline is integrator
            infrastructure (pre-alpha). SODAX sponsored activation is gated B2B. Soroswap checks
            readiness and refuses. ArriveSafe&apos;s seam: ready an arbitrary MetaMask G… address
            and complete its CCTP arrival in one consumer flow, with no new wallet to adopt.
          </p>
        </div>
      </details>
    </main>
  );
}
