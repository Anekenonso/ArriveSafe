"use client";
import { useState } from "react";
import { NETWORK_PASSPHRASE } from "@/lib/constants";
import { cleanName, parseAmountUsdc, paymentLink } from "@/lib/payment";
import { newRequestId } from "@/lib/onetime";
import { Busy, CopyButton, Verdict } from "./ui";

export type Json = Record<string, unknown> & { error?: string };

export async function api(path: string, init?: RequestInit): Promise<Json> {
  const res = await fetch(path, { headers: { "Content-Type": "application/json" }, ...init });
  const data = (await res.json()) as Json;
  if (!res.ok) throw new Error(String(data.error || "That did not go through and nothing moved. It is safe to try again."));
  return data;
}

export async function connectStellar(): Promise<string> {
  const { MetaMaskStellarAdapter } = await import("@metamask/connect-stellar");
  const adapter = new MetaMaskStellarAdapter();
  const { address, error } = await adapter.requestAccess();
  if (error || !address)
    throw new Error("MetaMask did not share a Stellar wallet. Open MetaMask, make sure Stellar is turned on, then try again.");
  return address;
}

/* Make a fresh wallet able to receive USDC. Free for the receiver:
   ArriveSafe covers the setup cost, receiver confirms once in MetaMask
   and stays in full control. Reuses the proven sponsored-setup engine. */
export async function makeWalletReady(address: string, onStatus: (s: string) => void): Promise<void> {
  const check = await api(`/api/readiness?address=${encodeURIComponent(address)}`);
  if (check.ready) return;
  onStatus("One confirmation in MetaMask makes your wallet ready to receive. It is free, and you stay in control.");
  const built = await api("/api/sponsor/build", { method: "POST", body: JSON.stringify({ address }) });
  const { MetaMaskStellarAdapter } = await import("@metamask/connect-stellar");
  const adapter = new MetaMaskStellarAdapter();
  const { signedTxXdr, error } = await adapter.signTransaction(String(built.xdr), {
    networkPassphrase: NETWORK_PASSPHRASE,
    address,
  });
  if (error || !signedTxXdr) throw new Error("MetaMask did not confirm, so nothing changed. You can try again.");
  onStatus("Setting up your wallet…");
  await api("/api/sponsor/submit", {
    method: "POST",
    body: JSON.stringify({ signedXdr: signedTxXdr, address, nonce: built.nonce }),
  });
  const after = await api(`/api/readiness?address=${encodeURIComponent(address)}`);
  if (!after.ready) throw new Error("Your wallet is nearly ready. Wait a few seconds and tap Get paid again.");
}

export function GetPaid() {
  const [name, setName] = useState("");
  const [amount, setAmount] = useState("");
  const [busy, setBusy] = useState("");
  const [link, setLink] = useState("");
  const [error, setError] = useState("");
  const [address, setAddress] = useState("");
  const nameOk = Boolean(cleanName(name));
  const amountOk = parseAmountUsdc(amount) !== null;
  const formOk = nameOk && amountOk;

  async function connect() {
    setError(""); setLink("");
    setBusy("Opening MetaMask…");
    try { setAddress(await connectStellar()); }
    catch (e) { setError((e as Error).message); }
    finally { setBusy(""); }
  }

  async function start() {
    setError(""); setLink("");
    if (!address) return setError("Connect MetaMask first, so we know which wallet receives the money.");
    if (!cleanName(name)) return setError("Add your name so the sender knows who they are paying.");
    if (parseAmountUsdc(amount) === null) return setError("Enter an amount between 1 and 10,000 USDC.");
    setBusy("Checking your wallet…");
    try {
      await makeWalletReady(address, setBusy);
      // Fresh one-time id every time a link is made: once paid, this
      // exact link cannot be paid again (see lib/onetime.ts).
      setLink(paymentLink(window.location.origin, { name, address, amount, id: newRequestId() }));
    } catch (e) { setError((e as Error).message); }
    finally { setBusy(""); }
  }

  return (
    <div>
      <label htmlFor="gp-name">Your name</label>
      <input id="gp-name" placeholder="e.g. Ada" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" aria-invalid={name.length > 0 && !nameOk} aria-describedby="gp-name-hint" />
      <p className="hint" id="gp-name-hint">The name the sender will see on your payment link.</p>
      <label htmlFor="gp-amount">Amount (USDC)</label>
      <input id="gp-amount" placeholder="e.g. 25" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} aria-invalid={amount.length > 0 && !amountOk} aria-describedby="gp-amount-hint" />
      <p className={amount.length > 0 && !amountOk ? "hint warn" : "hint"} id="gp-amount-hint">Between 1 and 10,000 USDC. Delivery usually takes about 15–20 minutes.</p>
      {!address ? (
        <div className="btn-row">
          <button className="primary" onClick={connect} disabled={Boolean(busy) || !formOk}>
            {busy ? <><span className="spinner" aria-hidden="true" />Working…</> : "1. Connect MetaMask"}
          </button>
        </div>
      ) : (
        <>
          <p className="hint">Connected wallet — money will land here. Check this is your Stellar address:</p>
          <p className="pay-link mono">{address}</p>
          <div className="btn-row">
            <button className="primary" onClick={start} disabled={Boolean(busy) || !formOk}>
              {busy ? <><span className="spinner" aria-hidden="true" />Working…</> : "2. Make my payment link"}
            </button>
            <button className="secondary" onClick={() => { setAddress(""); setLink(""); }} disabled={Boolean(busy)}>Use a different wallet</button>
          </div>
        </>
      )}
      {!formOk && !busy && <p className="hint">Add your name and an amount between 1 and 10,000 USDC to continue.</p>}
      {busy && <Busy text={busy} />}
      {error && <p className="hint warn" role="alert">{error}</p>}
      {link && (
        <Verdict tone="ok" chip="Ready" title="Your wallet is ready"
          action={<div className="btn-row"><CopyButton text={link} label="Copy payment link" /></div>}>
          <p>Send this link to the person paying you:</p>
          <p className="pay-link mono">{link}</p>
          <p className="small">They pay from MetaMask. The USDC lands in the wallet above — you do not need to buy anything first. This link can be paid once; make a new link for the next payment.</p>
        </Verdict>
      )}
    </div>
  );
}
