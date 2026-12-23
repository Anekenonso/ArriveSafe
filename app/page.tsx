"use client";
import { useState } from "react";
import { burnParameters } from "@/lib/cctp";
import { DEMO_ARRIVAL_USDC, NETWORK_PASSPHRASE } from "@/lib/constants";

type Json = Record<string, unknown> & { error?: string };
async function api(path: string, init?: RequestInit): Promise<Json> {
  const res = await fetch(path, { headers: { "Content-Type": "application/json" }, ...init });
  const data = (await res.json()) as Json;
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data;
}
const stellarTx = (h: string) => `https://stellar.expert/explorer/public/tx/${h}`;
const baseTx = (h: string) => `https://basescan.org/tx/${h}`;

function Verdict({ tone, title, children }: { tone: string; title: string; children?: React.ReactNode }) {
  return (
    <div className={`verdict ${tone}`} role="status">
      <b>{title}</b>
      {children}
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
      setBusyA("Waiting for your one signature in MetaMask. You are accepting sponsored activation + a Circle USDC trustline. ArriveSafe locks 1.5 XLM of reserves; you keep full control; no USDC moves in this step.");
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
  const receiptHref =
    burnHash.trim() || activationHash || mintHash
      ? `/receipt?burn=${encodeURIComponent(burnHash.trim())}&activation=${activationHash}&mint=${mintHash}&address=${encodeURIComponent(address.trim())}`
      : "";

  return (
    <main>
      <section className="hero">
        <span className="pill">Stellar mainnet · Base → Stellar USDC</span>
        <h1>First USDC, landed.</h1>
        <p>
          MetaMask now gives every account a Stellar address. That address cannot receive USDC
          until it is activated and opens a USDC trustline — and Circle does not relay CCTP mints
          to Stellar for you.
        </p>
        <p>
          <strong>ArriveSafe readies the address and completes the arrival.</strong> Sponsored
          activation + trustline, one signature from the recipient, no XLM hunt. Then we submit
          the mint so the bridged USDC actually lands.
        </p>
        <p className="muted small">
          Straight talk: correctly-addressed bridged USDC waiting on an unready address is{" "}
          <strong>delayed, not lost</strong> — the mint simply cannot land yet, and the same
          attestation can be completed later. ArriveSafe does that completion. What nobody can
          fix is a burn with the wrong recipient parameters; section 3 stops you making one.
        </p>
      </section>

      <section className="card" id="ready">
        <h2>1 · Ready my address</h2>
        <p className="muted">Paste a G… Stellar address to check it live on mainnet. No wallet needed to check.</p>
        <label htmlFor="addr">Stellar address (G…)</label>
        <input id="addr" placeholder="G…" value={address} onChange={(e) => setAddress(e.target.value)} autoComplete="off" />
        <button onClick={() => checkAddress()} disabled={Boolean(busyA) || !address.trim()}>Check readiness</button>{" "}
        <button className="secondary" onClick={async () => { try { const a = await connectMetaMask(); await checkAddress(a); } catch (e) { setReadiness({ state: "error", headline: "MetaMask connect failed", detail: (e as Error).message }); } }} disabled={Boolean(busyA)}>
          Connect MetaMask instead
        </button>
        {busyA && <p className="muted" role="status">{busyA}</p>}
        {readiness && (
          <Verdict tone={readiness.ready ? "ok" : readiness.state === "error" ? "bad" : "warn"} title={String(readiness.headline || "")}>
            <p>{String(readiness.detail || "")}</p>
            {readiness.usdcBalance !== undefined && <p className="small">USDC balance: <span className="mono">{String(readiness.usdcBalance)}</span></p>}
          </Verdict>
        )}
        {readiness && !readiness.ready && readiness.state !== "error" && (
          <>
            <button onClick={readyMyAddress} disabled={Boolean(busyA)}>
              Ready it for me — one MetaMask signature, sponsored
            </button>
            <p className="small muted">
              The recipient must sign: nobody can ready someone else&apos;s address silently.
              ArriveSafe locks 1.5 XLM of reserves (1 XLM activation + 0.5 XLM trustline).
              You keep full control of the account.
            </p>
            <button className="secondary" onClick={fallback} disabled={Boolean(busyA)}>
              MetaMask would not sign? Use fallback (sponsor funds 1.6 XLM, then you sign the trustline)
            </button>
          </>
        )}
        {activationHash && (
          <Verdict tone="ok" title="Activation landed on Stellar mainnet.">
            <p className="small"><a href={stellarTx(activationHash)} target="_blank" rel="noreferrer">View transaction</a> · <span className="mono">{activationHash}</span></p>
          </Verdict>
        )}
      </section>

      <section className="card" id="complete">
        <h2>2 · Complete my arrival</h2>
        <p className="muted">
          Already burned USDC on Base toward Stellar? Paste the Base burn transaction hash.
          We fetch Circle&apos;s attestation, decode exactly where it is headed, check the
          recipient, and relay the mint once the address is ready.
        </p>
        <label htmlFor="burn">Base burn transaction hash</label>
        <input id="burn" placeholder="0x…" value={burnHash} onChange={(e) => setBurnHash(e.target.value)} autoComplete="off" />
        <button onClick={checkArrival} disabled={Boolean(busyB) || !burnHash.trim()}>Check this arrival</button>
        {busyB && <p className="muted" role="status">{busyB}</p>}
        {arrival?.error ? <Verdict tone="bad" title="Could not read that arrival"><p>{String(arrival.error)}</p></Verdict> : null}
        {decoded && (
          <>
            <table>
              <tbody>
                <tr><th>Amount</th><td>{String(decoded.amountUsdc)} USDC (Base → Stellar)</td></tr>
                <tr><th>Recipient</th><td className="mono">{String(decoded.forwardRecipient || "—")}</td></tr>
                <tr><th>Attestation</th><td>{String(arrival?.status)}{decoded.expirationBlock === "0" ? " · never expires (Standard)" : ` · expires at block ${String(decoded.expirationBlock)}`}</td></tr>
                <tr><th>Nonce</th><td className="mono">{String(decoded.nonce)}</td></tr>
                <tr><th>Burn</th><td><a href={baseTx(burnHash.trim())} target="_blank" rel="noreferrer">View on Basescan</a></td></tr>
              </tbody>
            </table>
            {decoded.paramsOk ? (
              <Verdict tone="ok" title="Burn parameters are correct.">
                <p>mintRecipient and destinationCaller both name Circle&apos;s CctpForwarder, and the hook carries the recipient above. This arrival can be completed.</p>
              </Verdict>
            ) : (
              <Verdict tone="bad" title="This burn cannot be completed — by anyone.">
                {(decoded.paramProblems as string[]).map((p, i) => <p key={i}>{p}</p>)}
                <p>Wrong-parameter burns are the one permanent-loss case in CCTP. There is no refund, cancel, or rescue. Section 3 exists so the next burn is right.</p>
              </Verdict>
            )}
            {arrivalReadiness && (
              <Verdict tone={arrivalReadiness.ready ? "ok" : "warn"} title={String(arrivalReadiness.headline)}>
                <p>{String(arrivalReadiness.detail)}</p>
                {!arrivalReadiness.ready && <p>Use section 1 with this address — sponsorship is bound to this verified burn — then come back and complete the mint.</p>}
              </Verdict>
            )}
            {simulation && (
              <p className="small muted">
                Mint simulation against current mainnet state:{" "}
                {simulation.ok ? "would succeed now." : `would fail (${String(simulation.error).slice(0, 220)}). Nothing was submitted; the same attestation stays usable after readiness.`}
              </p>
            )}
            {Boolean(decoded.paramsOk) && arrivalReadiness?.ready && !mintHash && (
              <button onClick={completeMint} disabled={Boolean(busyB)}>Complete the mint — land the USDC</button>
            )}
            {arrival?.mintError ? <Verdict tone="bad" title="Mint not submitted"><p>{String(arrival.mintError)}</p></Verdict> : null}
            {mintHash && (
              <Verdict tone="ok" title="USDC landed.">
                <p className="small"><a href={stellarTx(mintHash)} target="_blank" rel="noreferrer">View mint transaction</a> · <span className="mono">{mintHash}</span></p>
              </Verdict>
            )}
          </>
        )}
      </section>

      <section className="card" id="params">
        <h2>3 · Before you burn: exact parameters</h2>
        <p className="muted">
          The only unrescuable mistake is burning with the wrong parameters. Generate the exact{" "}
          <span className="mono">depositForBurnWithHook</span> call for Base → Stellar here and
          check every field before signing. Standard transfer, {DEMO_ARRIVAL_USDC} USDC demo size
          by default.
        </p>
        <label htmlFor="paddr">Recipient Stellar address (G…)</label>
        <input id="paddr" placeholder="G…" value={paramAddress} onChange={(e) => setParamAddress(e.target.value)} autoComplete="off" />
        <label htmlFor="pamt">Amount (USDC)</label>
        <input id="pamt" inputMode="decimal" value={paramAmount} onChange={(e) => setParamAmount(e.target.value)} />
        <button
          onClick={() => {
            const addr = paramAddress.trim();
            if (!addr.startsWith("G") || addr.length !== 56) { setParams("Enter a valid 56-character G… recipient address first."); return; }
            setParams(JSON.stringify(burnParameters(addr, paramAmount || "0"), null, 2));
          }}
        >
          Generate burn parameters
        </button>
        {params && <pre>{params}</pre>}
        <ol className="steps small">
          <li>Ready the recipient first (section 1), or accept the arrival waits until you do.</li>
          <li>Approve USDC to the TokenMessenger, then call depositForBurnWithHook with exactly these arguments. You also need a little ETH on Base for gas.</li>
          <li>Wait roughly 15–19 minutes for Circle&apos;s Standard attestation. It never expires.</li>
          <li>Paste the burn hash in section 2 and complete the mint.</li>
        </ol>
      </section>

      {receiptHref && (
        <section className="card">
          <h2>Receipt</h2>
          <p>One page with the whole chain: burn → attestation → before-state → activation → mint → balance.</p>
          <p><a href={receiptHref}>Open the receipt page</a></p>
        </section>
      )}

      <section className="card">
        <h2>Honest limits</h2>
        <ul>
          <li><strong>Delayed, never lost</strong> — for a correctly-addressed burn. The mint reverts atomically until the recipient is ready; the same attestation completes later. We do not claim to save funds from loss.</li>
          <li><strong>Wrong-parameter burns are unrescuable</strong> — by us or anyone. Prevention (section 3) is the only control.</li>
          <li><strong>The recipient signs once.</strong> Nobody can ready a stranger&apos;s address silently; self-bridge or a cooperative recipient only.</li>
          <li><strong>CCTP burns only.</strong> A MetaMask in-app swap may route through a solver, not CCTP — then there is no attestation to complete. MetaMask here is the address and the signer.</li>
          <li><strong>G… accounts only</strong> in v1. Contract recipients do not need us; muxed is refused, not guessed.</li>
          <li><strong>No custody.</strong> The mint pays forwarder → recipient atomically. ArriveSafe only sponsors reserves and relays.</li>
          <li>Sponsorship is capped: bound to a verified burn where one exists, once per address, daily cap, isolated sponsor float.</li>
        </ul>
        <h2>Who else is nearby</h2>
        <p className="small">
          Xebra and LI.FI bridge via CCTP but refuse unready recipients instead of readying them.
          Veil and Klyro sponsor accounts inside their own wallets. Ferryline is integrator
          infrastructure (pre-alpha). SODAX sponsored activation is gated B2B. Soroswap checks
          readiness and refuses. ArriveSafe&apos;s seam: ready an arbitrary MetaMask G… address
          and complete its CCTP arrival in one consumer flow, with no new wallet to adopt.
        </p>
      </section>

      <footer>
        ArriveSafe · Stellar mainnet only · Built for Stellar Hacks: Full Orbit.
        Evidence for the gap is institutional (Circle and MetaMask documentation, SDF gap list) —
        we claim no user complaints and no victims.
      </footer>
    </main>
  );
}
