"use client";
import { Suspense, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { BASE_USDC } from "@/lib/constants";
import {
  erc20Allowance,
  erc20ApproveExact,
  erc20BalanceOf,
  parseAmountUsdc,
  paymentCalldata,
  validPaymentRequest,
} from "@/lib/payment";
import { api, type Json } from "../plain";
import { Busy, HashChip, IconCheck, IconChevronDown, Verdict, baseTx, stellarTx } from "../ui";

type Stage = "ready" | "paying" | "paid" | "onitsway" | "received";
const STAGES: { id: Stage; label: string }[] = [
  { id: "paying", label: "Paying" },
  { id: "paid", label: "Paid" },
  { id: "onitsway", label: "On its way" },
  { id: "received", label: "Received" },
];

interface EthProvider {
  request: (args: { method: string; params?: unknown[] }) => Promise<unknown>;
}
const eth = (): EthProvider => {
  const p = (window as unknown as { ethereum?: EthProvider }).ethereum;
  if (!p) throw new Error("MetaMask was not found in this browser. Open this link in MetaMask or install MetaMask, then try again.");
  return p;
};
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function waitReceipt(p: EthProvider, hash: string): Promise<void> {
  for (let i = 0; i < 60; i++) {
    const r = (await p.request({ method: "eth_getTransactionReceipt", params: [hash] })) as { status?: string } | null;
    if (r) {
      if (r.status === "0x0") throw new Error("That payment did not go through and no money moved. It is safe to try again.");
      return;
    }
    await sleep(3000);
  }
  throw new Error("MetaMask is taking a while to confirm. Check MetaMask activity before trying again — do not pay twice.");
}

function PayInner() {
  const q = useSearchParams();
  const req = {
    name: q.get("name") || "",
    address: q.get("to") || "",
    amount: q.get("amount") || "",
    id: q.get("id") || "",
  };
  const valid = validPaymentRequest(req);
  const [stage, setStage] = useState<Stage>("ready");
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [payHash, setPayHash] = useState("");
  const [mintHash, setMintHash] = useState("");
  const [receiverReady, setReceiverReady] = useState<boolean | null>(null);
  // One-time link state: checking -> unpaid | already-paid | check-failed.
  // Links without an id are old links; they stay payable as before.
  const [linkState, setLinkState] = useState<"checking" | "unpaid" | "already-paid" | "check-failed">(
    req.id ? "checking" : "unpaid"
  );
  const [paidHash, setPaidHash] = useState("");
  const polling = useRef(false);

  async function checkLink(): Promise<"unpaid" | "already-paid" | "check-failed"> {
    if (!req.id) return "unpaid";
    // Same-browser memory first: if this browser paid it, never offer Pay again.
    try {
      const seen = window.localStorage.getItem(`arrivesafe-paid:${req.id}`);
      if (seen) { setPaidHash(seen); return "already-paid"; }
    } catch { /* storage unavailable: chain check below still applies */ }
    try {
      const s = await api(
        `/api/payment-status?id=${encodeURIComponent(req.id)}&to=${encodeURIComponent(req.address)}&amount=${encodeURIComponent(req.amount)}`
      );
      if (s.state === "paid") {
        if (s.burnTxHash) setPaidHash(String(s.burnTxHash));
        return "already-paid";
      }
      return s.state === "unpaid" ? "unpaid" : "check-failed";
    } catch {
      return "check-failed";
    }
  }

  useEffect(() => {
    if (!valid) return;
    void checkLink().then(setLinkState);
    api(`/api/readiness?address=${encodeURIComponent(req.address)}&incoming=${encodeURIComponent(req.amount)}`)
      .then((r) => setReceiverReady(Boolean(r.ready)))
      .catch(() => setReceiverReady(null));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function trackDelivery(hash: string) {
    if (polling.current) return;
    polling.current = true;
    try {
      for (let i = 0; i < 120; i++) {
        let a: Json;
        try {
          a = await api(`/api/arrival?burnTxHash=${encodeURIComponent(hash)}`);
        } catch {
          await sleep(15000);
          continue;
        }
        const landed = a.landed as Json | null;
        if (landed?.hash) {
          setMintHash(String(landed.hash));
          setStage("received");
          setBusy("");
          return;
        }
        const decoded = a.decoded as Json | null;
        if (decoded && !decoded.paramsOk) {
          setError("Something is wrong with this payment link. Do not pay again — contact the receiver and ArriveSafe support with the Details below.");
          setBusy("");
          return;
        }
        if (a.status === "complete" && decoded?.paramsOk) {
          setStage("onitsway");
          setBusy("Almost there — finishing delivery to their wallet…");
          try {
            const done = await api("/api/mint", { method: "POST", body: JSON.stringify({ burnTxHash: hash }) });
            setMintHash(String(done.hash));
            setStage("received");
            setBusy("");
            return;
          } catch {
            // Delivery retry is safe and cannot double-pay; keep polling.
          }
        } else {
          setStage("onitsway");
          setBusy("Paid. Delivery usually takes about 15–20 minutes. You can leave this page open.");
        }
        await sleep(15000);
      }
      setBusy("Delivery is taking longer than usual. Your payment is safe — reopen this link later or check Details.");
    } finally {
      polling.current = false;
    }
  }

  async function pay() {
    setError("");
    const amountSubunits = parseAmountUsdc(req.amount);
    if (!valid || amountSubunits === null) return;
    setStage("paying");
    setBusy("Connecting MetaMask…");
    try {
      // One-time check before anything moves. Unknown fails closed:
      // better to ask for a retry than to risk paying twice.
      const linkCheck = await checkLink();
      setLinkState(linkCheck);
      if (linkCheck === "already-paid") {
        setStage("ready"); setBusy("");
        setError("This payment link has already been paid. Do not pay it again — ask the receiver for a fresh link if they need another payment.");
        return;
      }
      if (linkCheck === "check-failed") {
        setStage("ready"); setBusy("");
        setError("We could not check whether this link was already paid, so nothing moved. Wait a few seconds and try again.");
        return;
      }
      // Receiver must be ready before any money moves.
      const check = await api(`/api/readiness?address=${encodeURIComponent(req.address)}&incoming=${encodeURIComponent(req.amount)}`);
      if (!check.ready) {
        setReceiverReady(false);
        setStage("ready");
        setBusy("");
        setError(`${req.name}'s wallet is not ready yet. Ask them to open ArriveSafe, tap Get paid, and send you a fresh link. No money has moved.`);
        return;
      }
      const p = eth();
      const accounts = (await p.request({ method: "eth_requestAccounts" })) as string[];
      const from = accounts[0];
      if (!from) throw new Error("MetaMask did not share an account. Try again.");
      setBusy("Switching MetaMask to Base…");
      await p.request({ method: "wallet_switchEthereumChain", params: [{ chainId: "0x2105" }] });
      const call = async (to: string, data: string) =>
        (await p.request({ method: "eth_call", params: [{ to, data }, "latest"] })) as string;
      const balance = BigInt(await call(BASE_USDC, erc20BalanceOf(from)));
      if (balance < amountSubunits)
        throw new Error(`You need ${req.amount} USDC on Base for this payment. Add USDC on Base, then try again. No money has moved.`);
      const allowance = BigInt(await call(BASE_USDC, erc20Allowance(from)));
      if (allowance < amountSubunits) {
        setBusy(`Confirm in MetaMask: allow exactly ${req.amount} USDC for this payment.`);
        const approveHash = (await p.request({
          method: "eth_sendTransaction",
          params: [{ from, to: BASE_USDC, data: erc20ApproveExact(amountSubunits) }],
        })) as string;
        await waitReceipt(p, approveHash);
      }
      // Final one-time re-check immediately before the burn is submitted,
      // narrowing the window where two payers could both pass.
      const finalCheck = await checkLink();
      if (finalCheck !== "unpaid") {
        setLinkState(finalCheck);
        setStage("ready"); setBusy("");
        setError(finalCheck === "already-paid"
          ? "This payment link has already been paid. Do not pay it again — ask the receiver for a fresh link if they need another payment."
          : "We could not check whether this link was already paid, so nothing moved. Wait a few seconds and try again.");
        return;
      }
      setBusy(`Confirm in MetaMask: pay ${req.name} ${req.amount} USDC.`);
      const { to, data } = paymentCalldata(req);
      const hash = (await p.request({
        method: "eth_sendTransaction",
        params: [{ from, to, data }],
      })) as string;
      setPayHash(hash);
      try { if (req.id) window.localStorage.setItem(`arrivesafe-paid:${req.id}`, hash); } catch { /* chain check covers other browsers */ }
      await waitReceipt(p, hash);
      setStage("paid");
      setBusy("Paid. Delivery usually takes about 15–20 minutes.");
      void trackDelivery(hash);
    } catch (e) {
      const msg = (e as Error).message || "";
      setStage(payHash ? "paid" : "ready");
      setBusy("");
      setError(/rejected|denied/i.test(msg) ? "You cancelled in MetaMask, so no money moved." : msg);
    }
  }

  if (!valid) {
    return (
      <main>
        <section className="card">
          <h1>This payment link is not complete</h1>
          <p>Ask the receiver to open ArriveSafe, tap <strong>Get paid</strong>, and send you a fresh link. No money has moved.</p>
          <div className="btn-row"><a className="btn-primary btn-link" href="/">Open ArriveSafe</a></div>
        </section>
      </main>
    );
  }

  const stageIdx = STAGES.findIndex((s) => s.id === stage);
  return (
    <main>
      <section className="card">
        <span className="eyebrow">ArriveSafe payment</span>
        <h1>Pay {req.name} {req.amount} USDC</h1>
        <p className="lede">
          Confirm in MetaMask on Base. The USDC lands in {req.name}&apos;s Stellar wallet —
          usually within about 20 minutes. ArriveSafe never holds your money.
        </p>
        {linkState === "already-paid" && stage === "ready" && (
          <Verdict tone="ok" chip="Already paid" title="This link has already been paid">
            <p>
              Someone already paid {req.name} {req.amount} USDC with this link, so it cannot be
              paid again. If {req.name} needs another payment, ask them for a fresh link.
            </p>
            {paidHash && <p><a href={`/receipt?burn=${encodeURIComponent(paidHash)}`}>See the receipt</a></p>}
          </Verdict>
        )}
        {linkState === "check-failed" && stage === "ready" && (
          <Verdict tone="warn" chip="Check failed" title="We could not check this link">
            <p>To protect you from paying twice, payment is paused until the check works. Wait a few seconds, then tap Try the check again.</p>
            <div className="btn-row">
              <button className="secondary" onClick={() => { setLinkState("checking"); void checkLink().then(setLinkState); }}>
                Try the check again
              </button>
            </div>
          </Verdict>
        )}
        {receiverReady === false && stage === "ready" && linkState === "unpaid" && (
          <Verdict tone="warn" chip="Not ready yet" title={`${req.name}'s wallet is not ready yet`}>
            <p>Ask them to tap Get paid on ArriveSafe first, then send a fresh link. Do not pay yet — no money has moved.</p>
          </Verdict>
        )}
        <ol className="pay-status" aria-label="Payment status">
          {STAGES.map((s, i) => {
            const isDone = stage === "received" || i < stageIdx;
            const isOn = !isDone && i === stageIdx;
            return (
              <li key={s.id} className={isDone ? "done" : isOn ? "on" : ""}>
                <span className="pay-node" aria-hidden="true">
                  {isDone ? <IconCheck size={12} /> : i + 1}
                </span>
                <span>{s.label}</span>
              </li>
            );
          })}
        </ol>
        {stage === "ready" && linkState === "checking" && <Busy text="Checking this link has not been paid yet…" />}
        {stage === "ready" && linkState === "unpaid" && (
          <div className="btn-row">
            <button className="primary" onClick={pay}>Pay {req.amount} USDC</button>
          </div>
        )}
        {busy && <Busy text={busy} />}
        {error && <p className="hint warn" role="alert">{error}</p>}
        {stage === "received" && (
          <Verdict tone="ok" chip="Received" title={`${req.name} received ${req.amount} USDC`}>
            <p>Done. The money is in their Stellar wallet.</p>
          </Verdict>
        )}
        {(payHash || mintHash) && (
          <details className="fold">
            <summary><span>Details<span className="sub">Receipts and technical proof</span></span><IconChevronDown size={16} className="fold-chevron" /></summary>
            <div className="fold-body">
              <dl className="kv">
                <div><dt>Receiver wallet</dt><dd><HashChip value={req.address} /></dd></div>
                {payHash && <div><dt>Payment</dt><dd><HashChip value={payHash} href={baseTx(payHash)} linkLabel="View on Basescan" /></dd></div>}
                {mintHash && <div><dt>Delivery</dt><dd><HashChip value={mintHash} href={stellarTx(mintHash)} linkLabel="View on Stellar" /></dd></div>}
              </dl>
              {payHash && <p><a href={`/receipt?burn=${encodeURIComponent(payHash)}`}>Open full receipt</a></p>}
            </div>
          </details>
        )}
      </section>
    </main>
  );
}

export default function PayPage() {
  return (
    <Suspense fallback={<main><section className="card"><p>Loading payment…</p></section></main>}>
      <PayInner />
    </Suspense>
  );
}
