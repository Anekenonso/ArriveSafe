import { test } from "node:test";
import assert from "node:assert";
import { findLandedMint, findSponsoredActivation, stellarAmount } from "../.test-build/landed.js";

// Real mainnet proof, 26 Dec 2026. Burn 0xc981fe60…d701 (4 USDC Base ->
// Stellar), mint f99eb309…609f relayed by the sponsor, activation
// e2d202fe…ce7f. Operation parameters below are copied from Horizon.
const RECIPIENT = "GCEJF2WOV5QI3JKX5JG2SMSATBJ4CD6BA4TBR3B7CJFHR4KT65VCUATG";
const ISSUER = "GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN";
const FORWARDER_RAW =
  "0x72bd20ff2f8281801bb05b7c29179026933256fabafeb13e94efd8ddbcfcf291";
const MESSAGE =
  "0x00000001000000060000001bbc9b047c95900ee3512d8b859a384229e35ebeefaa41d59ef330d9942cf421bf00000000000000000000000028b5a0e9c621a5badaa536219b3a228c8168cf5d09a3773ffd1ff361f8315d629adf17d3e4730fd00a6900715431ed4b142aded272bd20ff2f8281801bb05b7c29179026933256fabafeb13e94efd8ddbcfcf291000007d0000007d000000001000000000000000000000000833589fcd6edb6e08f4c7c32d4f71b54bda0291372bd20ff2f8281801bb05b7c29179026933256fabafeb13e94efd8ddbcfcf29100000000000000000000000000000000000000000000000000000000003d09000000000000000000000000005970b9d6b7dc2101dea686f09779968ed94cef8500000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000384743454a4632574f56355149334a4b58354a4732534d534154424a34434436424134544252334237434a464852344b543635564355415447";

const mintOp = {
  type: "invoke_host_function",
  transaction_hash: "f99eb309e99221bec7f658b7b15b776e1c77c1785421ff362dd06eeb3ed5609f",
  transaction_successful: true,
  created_at: "2026-12-26T21:19:51Z",
  source_account: "GBIPPL5JOQMIP5PBPKENSGBKD2BFZ5A7OQ3Z3UHE36LPVXNR5VWLNFAD",
  parameters: [
    { value: "AAAAEgAAAAFyvSD/L4KBgBuwW3wpF5AmkzJW+rr+sT6U79jdvPzykQ==", type: "Address" },
    { value: "AAAADwAAABBtaW50X2FuZF9mb3J3YXJk", type: "Sym" },
    {
      value:
        "AAAADQAAAdAAAAABAAAABgAAABu8mwR8lZAO41Eti4WaOEIp416+76pB1Z7zMNmULPQhvwAAAAAAAAAAAAAAACi1oOnGIaW62qU2IZs6IoyBaM9dCaN3P/0f82H4MV1imt8X0+RzD9AKaQBxVDHtSxQq3tJyvSD/L4KBgBuwW3wpF5AmkzJW+rr+sT6U79jdvPzykQAAB9AAAAfQAAAAAQAAAAAAAAAAAAAAAIM1ifzW7bbgj0x8MtT3G1S9oCkTcr0g/y+CgYAbsFt8KReQJpMyVvq6/rE+lO/Y3bz88pEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD0JAAAAAAAAAAAAAAAAAFlwuda33CEB3qaG8Jd5lo7ZTO+FAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADhHQ0VKRjJXT1Y1UUkzSktYNUpHMlNNU0FUQko0Q0Q2QkE0VEJSM0I3Q0pGSFI0S1Q2NVZDVUFURw==",
      type: "Bytes",
    },
  ],
  asset_balance_changes: [
    {
      asset_type: "credit_alphanum4",
      asset_code: "USDC",
      asset_issuer: ISSUER,
      type: "transfer",
      from: "CBZL2IH7F6BIDAA3WBNXYKIXSATJGMSW7K5P5MJ6STX5RXN47TZJDF5T",
      to: RECIPIENT,
      amount: "4.0000000",
    },
  ],
};

const opts = {
  messageHex: MESSAGE,
  recipient: RECIPIENT,
  amountUsdc: "4",
  forwarderRawHex: FORWARDER_RAW,
  usdcIssuer: ISSUER,
};

test("real mint operation is detected as landed for its exact burn", () => {
  const hit = findLandedMint([mintOp], opts);
  assert.equal(hit.hash, "f99eb309e99221bec7f658b7b15b776e1c77c1785421ff362dd06eeb3ed5609f");
  assert.equal(hit.amountUsdc, "4");
});

test("a different burn message does not match the landed mint", () => {
  const other = MESSAGE.replace("bc9b047c", "00000000");
  assert.equal(findLandedMint([mintOp], { ...opts, messageHex: other }), null);
});

test("no mint operation means not landed — simulation failure alone never counts", () => {
  assert.equal(findLandedMint([], opts), null);
  assert.equal(
    findLandedMint([{ type: "payment", transaction_hash: "aa", transaction_successful: true }], opts),
    null
  );
});

test("failed or wrong-amount mints are not landed", () => {
  assert.equal(
    findLandedMint([{ ...mintOp, transaction_successful: false }], opts),
    null
  );
  assert.equal(findLandedMint([mintOp], { ...opts, amountUsdc: "5" }), null);
  assert.equal(
    findLandedMint([mintOp], { ...opts, recipient: "GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN" }),
    null
  );
});

test("sponsored activation is found from its operation set", () => {
  const tx = "e2d202fee0896a1d5dc93d2f9fafa053d8c024362acbdd09ac864f77c5eece7f";
  const ops = [
    { type: "begin_sponsoring_future_reserves", transaction_hash: tx, transaction_successful: true, created_at: "2026-12-26T20:16:45Z" },
    { type: "create_account", transaction_hash: tx, transaction_successful: true, created_at: "2026-12-26T20:16:45Z" },
    {
      type: "change_trust",
      transaction_hash: tx,
      transaction_successful: true,
      created_at: "2026-12-26T20:16:45Z",
      asset_code: "USDC",
      asset_issuer: ISSUER,
      trustor: RECIPIENT,
    },
    { type: "end_sponsoring_future_reserves", transaction_hash: tx, transaction_successful: true, created_at: "2026-12-26T20:16:45Z" },
  ];
  assert.equal(findSponsoredActivation(ops, RECIPIENT, ISSUER).hash, tx);
  assert.equal(findSponsoredActivation(ops.slice(2), RECIPIENT, ISSUER), null);
});

test("stellarAmount formats 7-decimal classic amounts", () => {
  assert.equal(stellarAmount("4"), "4.0000000");
  assert.equal(stellarAmount("1.234567"), "1.2345670");
});
