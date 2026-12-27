<p align="center"><img src="public/brand/logo.svg" alt="ArriveSafe marshaller logo" width="96" height="96" /></p>

<h1 align="center">ArriveSafe</h1>

<p align="center"><strong>First USDC, landed.</strong></p>

MetaMask gave every account a Stellar address that cannot receive USDC yet.
ArriveSafe readies that address — sponsored activation + Circle USDC trustline,
one signature from the recipient, no XLM hunt — and then completes the bridged
USDC arrival by relaying Circle's CCTP `mint_and_forward` on Stellar mainnet,
because Circle's Forwarding Service does not deliver to Stellar.

**Live app:** https://arrive-safe.vercel.app/
**Mainnet receipt:** https://arrive-safe.vercel.app/receipt?burn=0xc981fe60edd11ad3644fd988c563d37cbc907538921bfd9bdc265abfc805d701
**Demo (40 seconds):** [ArriveSafe: First USDC landed — https://youtu.be/KjKhsBMGkh0](https://youtu.be/KjKhsBMGkh0)

<p align="center"><a href="https://youtu.be/KjKhsBMGkh0"><img src="https://img.youtube.com/vi/KjKhsBMGkh0/maxresdefault.jpg" alt="Watch the ArriveSafe demo" width="640" /></a></p>

## Judges start here (no wallet, no funds, ≤4 clicks)

1. Open the live app. Paste any `G…` address in **1 · Ready my address** — the
   verdict is read live from Stellar mainnet (Horizon).
2. Paste a Base CCTP burn hash in **2 · Complete my arrival** — attestation,
   decoded recipient/amount, parameter verdict, and a mint simulation against
   current mainnet state. Paste the proof burn
   `0xc981fe60edd11ad3644fd988c563d37cbc907538921bfd9bdc265abfc805d701` and
   ArriveSafe recognises it as already landed, with the mint hash — re-running
   a completed arrival is a friendly dead end, not an error.
3. Section **3** generates the exact `depositForBurnWithHook` parameters for
   Base → Stellar so the one unrescuable mistake never gets made.
4. The **receipt page** chains burn → attestation → before-state simulation →
   activation hash → mint hash (same nonce) → recipient balance, each linking
   to a public explorer.

## The receipt

Proven on Stellar mainnet, 26 Dec 2026, with a recipient person whose
MetaMask Stellar address had never existed on-ledger. The recipient was
readied **before** any money burned — sponsored activation at 20:16 UTC,
Base burn at 20:54 UTC — so the arrival never waited on an unready address.
Every hash below is public; click through and check us.

Recipient before: `GCEJF2WOV5QI3JKX5JG2SMSATBJ4CD6BA4TBR3B7CJFHR4KT65VCUATG`
— Horizon 404, not activated, no trustline, 0 XLM, 0 USDC.
Recipient after: USDC balance **4.0000000**, XLM balance 0. They received
money on an address that could not receive anything that evening, without
ever holding XLM.

| Step, in the order it happened | Proof |
| --- | --- |
| Sponsored activation + trustline, 20:16 UTC — recipient readied first | [`e2d202fe…ce7f`](https://stellar.expert/explorer/public/tx/e2d202fee0896a1d5dc93d2f9fafa053d8c024362acbdd09ac864f77c5eece7f) — CAP-33 sandwich, one recipient MetaMask signature, sponsor `GBIPPL5J…NFAD` locks 1.5 XLM of reserves |
| Approve (4 USDC cap, Base) | [`0x3b4b32aa…598b5f9`](https://basescan.org/tx/0x3b4b32aac704ad0fda44e71f079c0b4898ee897d342eb5ebe2fc6b053598b5f9) |
| Base burn, 4 USDC, Standard, 20:54 UTC | [`0xc981fe60…5d701`](https://basescan.org/tx/0xc981fe60edd11ad3644fd988c563d37cbc907538921bfd9bdc265abfc805d701) |
| Iris attestation | Complete ~18 min after burn; nonce `0xbc9b047c…421bf`, expirationBlock 0 (never expires), parameters verified correct before signing |
| `mint_and_forward`, same nonce, 21:19 UTC | [`f99eb309…609f`](https://stellar.expert/explorer/public/tx/f99eb309e99221bec7f658b7b15b776e1c77c1785421ff362dd06eeb3ed5609f) — relayed by ArriveSafe's sponsor, the completion Circle does not do for Stellar |
| Recipient USDC balance after | **4.0000000** ([account](https://stellar.expert/explorer/public/account/GCEJF2WOV5QI3JKX5JG2SMSATBJ4CD6BA4TBR3B7CJFHR4KT65VCUATG)) |
| Full chain, one page | [Receipt](https://arrive-safe.vercel.app/receipt?burn=0xc981fe60edd11ad3644fd988c563d37cbc907538921bfd9bdc265abfc805d701) — burn → attestation → simulation → activation → mint → balance, each explorer-linked |

Already-landed detection is part of the proof, not a nicety: paste the burn
hash above into section 2 and ArriveSafe finds the mint transaction by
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
- **No custody, ever.** The mint pays forwarder → recipient atomically.
  ArriveSafe sponsors reserves and relays; it never holds user USDC.

Removal test: without CCTP-on-Stellar's forwarder and CAP-33 sponsored
reserves, this product does not exist. MetaMask is the address and the signer,
not a second hero primitive.

## Who it is for, and the money line

Anyone whose first Stellar address came from MetaMask and whose first USDC is
bridging in — self-bridge today, cooperative recipient (family, freelancer,
vendor) next. Sponsorship costs ~1.5 XLM locked per activation. V1 is free
and capped, with no named users and no revenue yet; the revenue line is a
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
  construction is the only control, which is why section 3 exists.
- **The recipient signs once.** Nobody can ready a stranger's address
  silently. Self-bridge or cooperative recipient only.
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
| Xebra / LI.FI | CCTP bridging, relay, hard precheck | Refuse unready recipients; never ready them |
| Veil / Klyro | Sponsored accounts, CCTP deposit | Own wallet only; no arbitrary external MetaMask `G…` |
| Ferryline | Preflight + relay SDK, register-by-hash | Pre-alpha, integrator-facing, sponsorship spec'd not shipped, no consumer flow |
| SODAX | Sponsored activation API | Gated B2B, activation only, no CCTP completion |
| Soroswap bridge API | Readiness check | Refuses unready accounts instead of readying them |
| SEP-61 draft | Standardises sponsored trustline onboarding | A draft, not a product — validates the problem |

The seam: nobody readies an arbitrary unactivated/no-trustline MetaMask `G…`
and completes its CCTP mint in one consumer flow, with zero new wallet to
adopt. Components exist elsewhere; the finished loop for the address users
already have does not.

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
| `SPONSOR_DAILY_CAP` | No (default 20) | Max sponsored activations per day per instance. The sponsor float binds first in practice: at ~1.5 XLM locked per activation, the live sponsor (~10.2 XLM on 27 Dec 2026, already sponsoring the proof recipient) has headroom for about 5 more activations. |
| `SPONSOR_MIN_ARRIVAL_USDC` | No (default 1) | Minimum burn size that can claim burn-bound sponsorship. |
| `HORIZON_URL` | No | Mainnet Horizon override. |
| `SOROBAN_RPC_URL` | No | Mainnet Soroban RPC override. |

Mainnet only, by design and by constraint: `@metamask/connect-stellar` is
PUBNET-only, and there is no testnet configuration anywhere in this codebase.

### Repository structure

```
app/page.tsx            homepage: ready / complete / parameters / limits
app/receipt/page.tsx    explorer-linked proof chain
app/api/readiness       live Horizon diagnosis
app/api/arrival         Iris fetch + decode + readiness + simulation
app/api/sponsor/*       CAP-33 build/submit + fallback create/trustline
app/api/mint            server-verified mint_and_forward relay
lib/constants.ts        verified addresses, with primary-doc sources
lib/cctp.ts             message/hook decoding, burn-parameter generation
lib/readiness.ts        diagnosis state machine
lib/landed.ts           already-landed mint/activation matching by message bytes
lib/errors.ts           plain-language error mapping (no raw JSON/XDR to users)
lib/server.ts           sponsor caps, envelope verification, relay
tests/                  encoding/decoding, landed-detection, error-mapping tests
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
