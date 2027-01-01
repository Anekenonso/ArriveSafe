"use client";
import { GetPaid } from "./plain";
import { ProofList } from "./proofs";
import { IconArrowRight, IconChevronDown } from "./ui";

export default function Home() {
  return (
    <main>
      <section className="hero">
        <div>
          <span className="eyebrow">USDC · Base → Stellar · MetaMask</span>
          <h1>Get paid in USDC on Stellar, even if your wallet is brand new</h1>
          <p className="lede">
            A new MetaMask Stellar wallet cannot receive USDC yet.{" "}
            <strong>ArriveSafe fixes that for free</strong> — then the person paying you
            just opens your link and taps Pay.
          </p>
          <div className="hero-ctas">
            <a className="btn-primary btn-link" href="#get-paid">Get paid</a>
            <a className="btn-link secondary" href="#how">How it works</a>
          </div>
          <p className="meta-line">Free for the receiver · You stay in control · Real payments already completed</p>
        </div>
        <div className="journey" id="how" aria-label="How a payment works">
          <div className="journey-head">
            <span className="t">One payment, start to finish</span>
            <span className="route-tag">Base → Stellar</span>
          </div>
          <ol>
            <li><span className="j-dot">1</span><span className="j-body"><b>You tap Get paid</b><span>Connect MetaMask, we make your wallet ready — free</span></span><span className="j-state pending">You</span></li>
            <li><span className="j-dot">2</span><span className="j-body"><b>Share your link</b><span>It shows your name and the amount</span></span><span className="j-state pending">You</span></li>
            <li><span className="j-dot">3</span><span className="j-body"><b>They tap Pay</b><span>They confirm in MetaMask on Base</span></span><span className="j-state pending">Sender</span></li>
            <li><span className="j-dot">4</span><span className="j-body"><b>Received</b><span>USDC lands in your Stellar wallet, usually in about 15–20 minutes</span></span><span className="j-state">Done</span></li>
          </ol>
          <p className="journey-foot">You do not need to buy anything first, and ArriveSafe never holds your money.</p>
        </div>
      </section>

      <section className="card" id="get-paid">
        <div className="card-head">
          <span className="step-num">1</span>
          <div>
            <span className="kicker">Start here</span>
            <h2>Get paid</h2>
            <p>Add your name and amount, connect MetaMask, and share the link we make for you.</p>
          </div>
        </div>
        <GetPaid />
      </section>

      <aside className="role-callout" id="pay">
        <span className="kicker">For the person paying you</span>
        <h2>Open their link and tap Pay</h2>
        <p>
          You will see who you are paying and how much. Confirm in MetaMask on Base —
          you need that amount of USDC plus a little ETH for Base&apos;s network fee.
          ArriveSafe charges no fee and the full USDC amount arrives; the receiver pays nothing.
          We handle the rest and show you Paid, then Received.
        </p>
      </aside>

      <section className="proof-card" id="proof">
        <h2>Proof it works</h2>
        <p>Real people have completed real payments through ArriveSafe. Recent completed payments appear here on their own — check any of them yourself.</p>
        <ProofList limit={3} />
        <p className="proof-all"><a href="/receipt">See more receipts <IconArrowRight size={14} /></a></p>
      </section>

      <details className="fold">
        <summary>
          <span>Details<span className="sub">How it works underneath, and honest limits</span></span>
          <IconChevronDown size={16} className="fold-chevron" />
        </summary>
        <div className="fold-body">
          <ul>
            <li><strong>Why a new wallet cannot receive:</strong> a fresh Stellar address must be activated and open a USDC trustline first. ArriveSafe sponsors both reserves; the receiver confirms once in MetaMask and keeps full control.</li>
            <li><strong>How the money moves:</strong> the sender pays through Circle CCTP from Base. Circle does not finish delivery to Stellar, so ArriveSafe completes the mint to the receiver. ArriveSafe never holds the USDC.</li>
            <li><strong>Timing and fees:</strong> delivery usually takes about 15–20 minutes while Circle confirms the payment. The sender pays Base&apos;s network fee in ETH; ArriveSafe covers wallet setup and Stellar delivery and charges no fee, so the full USDC amount arrives and the receiver pays nothing. If it takes longer, the payment is delayed, not lost.</li>
            <li><strong>Base only for now,</strong> 1–10,000 USDC per payment link. The sender confirms the exact amount in MetaMask; approval is for that amount only, never unlimited.</li>
            <li><strong>MetaMask may warn about this site</strong> because the domain is new. Only continue if the address bar says arrive-safe.vercel.app.</li>
          </ul>
        </div>
      </details>
    </main>
  );
}
