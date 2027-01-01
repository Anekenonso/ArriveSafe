<p align="center"><img src="public/brand/logo.svg" alt="ArriveSafe marshaller logo" width="96" height="96" /></p>

<h1 align="center">ArriveSafe</h1>

<p align="center"><strong>Get paid in USDC on Stellar — even with a brand-new wallet.</strong></p>

A new MetaMask Stellar wallet cannot receive USDC yet, and Circle does not finish delivery to Stellar. ArriveSafe makes the receiver wallet ready for free, gives them a payment link, and completes delivery when the sender pays from Base. No XLM hunt, no technical steps, no custody.

**Live app:** https://arrive-safe.vercel.app/

**Receipts:** https://arrive-safe.vercel.app/receipt — recent completed
payments appear there automatically from the chain; nothing is added by hand.

**Demo (40 seconds, landing proof):** [ArriveSafe: First USDC landed — https://youtu.be/KjKhsBMGkh0](https://youtu.be/KjKhsBMGkh0)
The live app above is the current plain **Get paid → Pay → Received** journey.

<p align="center"><a href="https://youtu.be/KjKhsBMGkh0"><img src="https://img.youtube.com/vi/KjKhsBMGkh0/maxresdefault.jpg" alt="Watch the ArriveSafe demo" width="640" /></a></p>

## The product, as users see it

![ArriveSafe homepage — Get paid in USDC on Stellar, even if your wallet is brand new, with the four-step plain journey](docs/screenshots/home.svg)

![Proof it works — completed payments appear automatically, each with its own receipt and public proof](docs/screenshots/proof.svg)

<p align="center"><img src="docs/screenshots/receipt.svg" alt="A received payment receipt — public proof under Details, no wallet needed to check" width="320" /></p>

## Start here — plain journey

**Receiver:** open the live app, tap **Get paid**, add name + amount, connect
MetaMask. If the Stellar wallet is brand new, ArriveSafe makes it ready to
receive for free (one confirmation, receiver stays in control), then gives a
shareable **one-time** payment link.

**Sender:** open the link, see who they are paying and how much, tap **Pay**,
confirm in MetaMask on Base (USDC + a little ETH for network fee). Status
shows **Paying → Paid → On its way → Received**; delivery completes
automatically, usually in about 15–20 minutes — and if the sender closes
the page, opening the payment's receipt finishes delivery on its own, so a
payment never sits waiting on a closed tab. Technical proof lives under
**Details** and on the receipt page — never on the main screens. Once a link
has been paid it cannot be paid again: reopening it shows **Already paid**
with its receipt. The **Receipt** page lists recent completed payments
automatically from the chain — nothing is added by hand.

Judges without a wallet: open the live app, then **Receipt** in the
navigation (or **Proof receipts** in the footer). The homepage shows the
latest few completed payments; the receipts page shows the latest 20 completed payments, read automatically from the chain.
Every payment links to public proof you can check yourself.

<details>
<summary><strong>Details — technical proof and how it works underneath</strong></summary>

## The first receipt, step by step

Proven on Stellar mainnet, 26 Dec 2026, with a recipient person whose
MetaMask Stellar address had never existed on-ledger. The recipient was
readied **before** any money burned — sponsored activation at 20:16 UTC,
Base burn at 20:54 UTC — so the arrival never waited on an unready address.
Every hash below is public; click through and check us.

Recipient before: `GCEJF2WOV5QI3JKX5JG2SMSATBJ4CD6BA4TBR3B7CJFHR4KT65VCUATG`
— Horizon 404, not activated, no trustline, 0 XLM, 0 USDC.
Recipient after: USDC balance credited in full, XLM balance 0. They received
money on an address that could not receive anything that evening, without
ever holding XLM.

| Step, in the order it happened | Proof |
| --- | --- |
| Sponsored activation + trustline, 20:16 UTC — recipient readied first | [`e2d202fe…ce7f`](https://stellar.expert/explorer/public/tx/e2d202fee0896a1d5dc93d2f9fafa053d8c024362acbdd09ac864f77c5eece7f) — CAP-33 sandwich, one recipient MetaMask signature, sponsor `GBIPPL5J…NFAD` locks 1.5 XLM of reserves |
| Approve (exact amount, Base) | [`0x3b4b32aa…598b5f9`](https://basescan.org/tx/0x3b4b32aac704ad0fda44e71f079c0b4898ee897d342eb5ebe2fc6b053598b5f9) |
| Base payment, Standard, 20:54 UTC | [`0xc981fe60…5d701`](https://basescan.org/tx/0xc981fe60edd11ad3644fd988c563d37cbc907538921bfd9bdc265abfc805d701) |
| Iris attestation | Complete ~18 min after burn; nonce `0xbc9b047c…421bf`, expirationBlock 0 (never expires), parameters verified correct before signing |
| `mint_and_forward`, same nonce, 21:19 UTC | [`f99eb309…609f`](https://stellar.expert/explorer/public/tx/f99eb309e99221bec7f658b7b15b776e1c77c1785421ff362dd06eeb3ed5609f) — relayed by ArriveSafe's sponsor, the completion Circle does not do for Stellar |
| Recipient USDC balance after | Credited in full ([account](https://stellar.expert/explorer/public/account/GCEJF2WOV5QI3JKX5JG2SMSATBJ4CD6BA4TBR3B7CJFHR4KT65VCUATG)) |
| Full chain, one page | [Receipt](https://arrive-safe.vercel.app/receipt?burn=0xc981fe60edd11ad3644fd988c563d37cbc907538921bfd9bdc265abfc805d701) — burn → attestation → simulation → activation → mint → balance, each explorer-linked |

Already-landed detection is part of the proof, not a nicety: open that
payment's receipt link and ArriveSafe finds the mint transaction by
matching the burn's exact CCTP message bytes on-chain, then says plainly
that this USDC already arrived. Simulation failure alone never counts as
landed — a genuinely failing mint fails simulation too.

There is deliberately no "refusal hash": a mint attempted too early reverts
safely by protocol design, and manufacturing a failed transaction would prove
nothing about ArriveSafe. The counterfactual is simulation-against-unready
versus same-nonce-landed; after landing, the same simulation fails because
the nonce is consumed, and the receipt labels it exactly that way.

## How it works

Plain version: a fresh MetaMask Stellar address is a name with no account
behind it. USDC bridged to it cannot land until someone activates the account
(1 XLM reserve) and opens a USDC trustline (0.5 XLM reserve). ArriveSafe's
sponsor locks those 1.5 XLM of reserves in a CAP-33 sponsored transaction;
the recipient co-signs once in MetaMask (SEP-43 via
`@metamask/connect-stellar`, mainnet-only) and keeps full control. If MetaMask
will not sign the sandwich, the fallback funds 1.6 XLM and the recipient signs
a plain trustline. Then ArriveSafe relays `mint_and_forward(message,
attestation)` on Circle's `CctpForwarder` — simulation first, server-side
re-verification of the burn, idempotent by nonce.

Mechanism, for the technical reader:

- **Readiness diagnosis** distinguishes not-activated / no trustline /
  wrong-issuer trustline / limit too low / unauthorized / ready, read live
  from Horizon mainnet. Only Circle's issuer
  (`GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN`) counts as ready.
- **Arrival decoding** parses the raw CCTP message bytes (Iris returns Stellar
  address fields as `null`): domains, nonce, `mintRecipient`,
  `destinationCaller`, amount (6-decimal subunits), `expirationBlock`, and the
  forwarder hook's `forwardRecipient` strkey. Parameters are verified before
  anything is sponsored or relayed.
- **Burn-parameter guard** emits exact `depositForBurnWithHook` arguments:
  Base domain 6 → Stellar domain 27, `mintRecipient` = `destinationCaller` =
  raw 32-byte id of `CctpForwarder`
  (`CBZL2IH7F6BIDAA3WBNXYKIXSATJGMSW7K5P5MJ6STX5RXN47TZJDF5T`), hook =
  24 zero magic bytes ‖ u32 version 0 ‖ u32 length ‖ recipient strkey,
  Standard transfer (`maxFee 0`, `minFinalityThreshold 2000`, attestation
  never expires). Every address was verified against Circle primary docs on
  23 Dec 2026; sources are cited in `lib/constants.ts`.
- **Anti-drain:** sponsorship bound to a verified pending burn naming the
  recipient where the flow has one, minimum arrival size, once per address
  and per burn nonce, daily cap, and an isolated low-balance sponsor account
  whose float is the hard loss ceiling. Cap state is in-memory per server
  instance in v1 — a speed bump, stated plainly; a persistent store is
  roadmap. The signed envelope is re-verified operation-by-operation
  server-side before submission, so a tampered envelope cannot spend sponsor
  funds on anything else.
- **One-time links, no database.** Each link carries a unique request id,
  which travels on-chain in the hook's trailing integrator payload (bytes
  Circle reserves after the `forwardRecipient` strkey). Before Pay is
  offered — and again immediately before the burn is submitted — the server
  scans Base `DepositForBurn` logs since the link was created for that exact
  id + recipient + amount. Found ⇒ **Already paid**, Pay disabled. If the
  check cannot run, payment pauses rather than risking a double payment.
- **No custody, ever.** The mint pays forwarder → recipient atomically.
  ArriveSafe sponsors reserves and relays; it never holds user USDC.

Removal test: without CCTP-on-Stellar's forwarder and CAP-33 sponsored
reserves, this product does not exist. MetaMask is the address and the signer,
not a second hero primitive.

</details>

## Who it is for, and the money line

Anyone who wants to be paid in USDC on Stellar — family, freelancers,
vendors — including people whose MetaMask Stellar wallet is brand new, and
the people paying them from Base. Real people have requested and paid
through the plain journey (1 Jan 2027), including a receiver new to crypto;
completed payments appear on the receipts page on their own once they land.
Sponsorship costs ~1.5 XLM locked per activation. V1 is free
and capped, with no revenue yet; the revenue line is a
small completion fee deducted from the arrival or integrator-paid sponsorship (bridges already charge for relaying;
readiness is the part nobody sells). We do not pretend free-forever.

## Honest limits

- **Delayed, never lost** — for a correctly-addressed burn. `mint_and_forward`
  is atomic: unready recipient ⇒ whole invocation reverts, nonce unconsumed,
  same attestation completable later (Standard attestations never expire).
  ArriveSafe claims completion, not loss prevention. Any copy implying
  otherwise is a bug; report it.
- **Wrong-parameter burns are unrescuable** — by ArriveSafe or anyone. Wrong
  `mintRecipient`/`destinationCaller` means permanently stuck, no refund,
  cancel, or replace in CCTP V2 (Circle's own wording). Prevention at burn
  construction is the only control, which is why the Pay page builds the payment for the sender.
- **The recipient signs once.** Nobody can ready a stranger's address
  silently. Self-bridge or cooperative recipient only.
- **One-time race, stated plainly.** The check blocks any second payer who
  opens the link after the first payment confirms on Base. Two payers
  confirming in the same few seconds can both pass the check — only a
  database lock could close that window, and v1 has no database. Old links
  made before one-time ids existed stay payable as before.
- **CCTP burns only.** A MetaMask in-app swap may route through a solver
  (Squid: Axelar/CCTP/intents), not CCTP — then there is no attestation to
  complete. ArriveSafe does not claim to rescue "MetaMask bridges" generally.
- **`G…` accounts only** in v1. Contract (`C…`) recipients need no trustline;
  muxed (`M…`) is refused with an explanation, not guessed.
- **Evidence is institutional, not victim-based.** We hunted for named users
  who lost or stuck funds in this flow (Stellar community, X, Discord
  snippets, Reddit, GitHub, support forums) and found zero. The gap is
  documented by Circle (no Forwarding Service to Stellar; wrong parameters
  unrecoverable), MetaMask (trustline warning on cross-chain sends), and SDF's
  30 Jul 2026 gap list (limited trustline-before-mint tooling, no inbound
  forwarding). We pitch a documented gap at a distribution moment — MetaMask
  made Stellar a default network on 29 Oct 2026 — not user complaints.
- **MetaMask sandwich signing is proven, with one honest scar.** On 26 Dec
  2026 MetaMask rendered the 4-operation CAP-33 sandwich readably for a
  nonexistent account on Stellar Mainnet and the recipient signed it — that
  was the top technical risk, and it landed (activation hash above). The
  scar: MetaMask flagged the new `arrive-safe.vercel.app` domain as
  "Malicious — flagged as unsafe" on connect. That is a new-domain
  reputation flag, not a finding about the app, but it is real adoption
  friction a user must click through. A custom domain with history is the
  fix and sits on the roadmap; until then we name it instead of hiding it.
  The fallback path stays for wallets that will not sign the sandwich.

## Rivals, named by us

| Who | Already does | Does not do |
| --- | --- | --- |
| sendstables | Near-exact flow for the sender's own wallet | Another person's address must already be activated and trust USDC |
| Xebra | Readiness check + CCTP relay to Stellar | Blocks unready accounts instead of readying them |
| LOBSTR / Beans / SODAX | Sponsored activation/trustline inside their own flows | No arbitrary-recipient CCTP completion found |
| LI.FI / Varial | Cross-chain deposits in progress | Not shipped for this flow when checked (17 Dec 2026) |
| Circle Forwarding | Finishes CCTP delivery on some chains | Still does not deliver into Stellar; `CctpForwarder` required |

The seam (checked 1 Jan 2027): no exact live competitor found for a separate
fresh `G…` recipient — readiness check, sponsored activation/trustline with
the recipient signing, then inbound CCTP mint completion, no XLM needed by
the receiver. Components exist elsewhere; the finished loop for the address
users already have does not.

## Run it

```bash
npm install
npm test          # hook encoding, message decoding, parameter guard
npm run build
npm start
```

Read-only surfaces (readiness check, arrival decode, parameter guard) work
with no configuration. Sponsorship and mint relay need one server-side env
var — set it in Vercel project settings, never in the repo:

| Env var | Required | Meaning |
| --- | --- | --- |
| `SPONSOR_SECRET_KEY` | For sponsor/relay | Secret key of a dedicated low-balance Stellar account. Its float is the loss ceiling; fund only what you can afford locked (~1.5 XLM per activation + fees). |
| `SPONSOR_PUBLIC_KEY` | No | Read-only deployments only: lets mint simulation run without the secret. Simulation submits nothing. |
| `SPONSOR_DAILY_CAP` | No (default 20) | Max sponsored activations per day per instance. The sponsor float binds first in practice: at ~1.5 XLM locked per activation. |
| `SPONSOR_MIN_ARRIVAL_USDC` | No (default 1) | Minimum burn size that can claim burn-bound sponsorship. |
| `HORIZON_URL` | No | Mainnet Horizon override. |
| `SOROBAN_RPC_URL` | No | Mainnet Soroban RPC override. |

Mainnet only, by design and by constraint: `@metamask/connect-stellar` is
PUBNET-only, and there is no testnet configuration anywhere in this codebase.

### Repository structure

```
app/page.tsx            homepage: Get paid + plain journey + latest proof
app/pay/page.tsx        sender Pay page: Paying → Paid → On its way → Received
app/plain.tsx           receiver Get paid flow (explicit connect + address check)
app/proofs.tsx          automatic completed-payments list (no hardcoding)
app/receipt/page.tsx    recent receipts + per-payment explorer-linked proof
app/api/proofs          recent completed payments, read from the chain
app/api/payment-status  one-time link already-paid check
app/api/readiness       live Horizon diagnosis
app/api/arrival         Iris fetch + decode + readiness + simulation
app/api/sponsor/*       CAP-33 build/submit + fallback create/trustline
app/api/mint            server-verified mint_and_forward relay
lib/constants.ts        verified addresses, with primary-doc sources
lib/cctp.ts             message/hook decoding, burn-parameter generation
lib/readiness.ts        diagnosis state machine
lib/landed.ts           already-landed mint/activation matching by message bytes
lib/proofs.ts           completed-payment extraction from relayer history
lib/onetime.ts          one-time payment-link request ids
lib/errors.ts           plain-language error mapping (no raw JSON/XDR to users)
lib/server.ts           sponsor caps, envelope verification, relay
tests/                  encoding/decoding, landed-detection, error-mapping tests
docs/screenshots/       current plain-journey and receipt screenshots (above)
docs/brand.md           logo, colour and typography rules
```

## Verify yourself

- Circle, CCTP on Stellar: https://developers.circle.com/cctp/references/stellar
- Circle, Stellar contracts: https://developers.circle.com/cctp/references/stellar-contracts
- Circle, EVM contract addresses: https://developers.circle.com/cctp/references/contract-addresses
- Circle, USDC addresses: https://developers.circle.com/stablecoins/usdc-contract-addresses
- Circle, technical guide (message layout, Iris): https://developers.circle.com/cctp/references/technical-guide
- Stellar sponsored reserves (CAP-33): https://developers.stellar.org/docs/build/guides/transactions/sponsored-reserves

## Roadmap

- Custom domain with history, so MetaMask stops flagging the connect screen
  as a new-domain risk (observed 26 Dec 2026; see Honest limits)
- Persistent cap/claim store (replace in-memory anti-drain state)
- Completion fee / integrator-paid sponsorship
- More CCTP source domains beyond Base; muxed recipient support once
  forwarder parsing is verified end-to-end
- Re-attestation helper for expired Fast burns
- SEP-61 alignment as the draft matures
- Readiness widget integrators can embed at bridge checkout

## Licence

MIT — see [LICENSE](LICENSE).
