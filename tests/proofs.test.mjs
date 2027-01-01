import { test } from "node:test";
import assert from "node:assert";
import { completedPayments, mintReceipt } from "../.test-build/proofs.js";
const RECIPIENT = "GCEJF2WOV5QI3JKX5JG2SMSATBJ4CD6BA4TBR3B7CJFHR4KT65VCUATG";
const ISSUER = "GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN";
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
test("real relayed mint becomes a completed payment, private fields only", () => {
  const [p] = completedPayments([mintOp]);
  assert.equal(p.hash, mintOp.transaction_hash);
  assert.equal(p.walletShort, "GCEJF2…VCUATG");
  assert.equal(p.receivedAt, "2026-12-26T21:19:51Z");
  assert.equal(p.wallet, RECIPIENT);
  assert.deepEqual(Object.keys(p).sort(), ["hash","receivedAt","wallet","walletShort"]);
});
test("failed, duplicate and non-mint operations never appear", () => {
  assert.equal(completedPayments([{...mintOp, transaction_successful:false}]).length, 0);
  assert.equal(completedPayments([mintOp, mintOp]).length, 1);
  assert.equal(completedPayments([{type:"payment",transaction_hash:"aa",transaction_successful:true}]).length, 0);
});

test("mintReceipt verifies real mint, rejects other hash", () => {
  assert.equal(mintReceipt([mintOp], mintOp.transaction_hash).wallet, RECIPIENT);
  assert.equal(mintReceipt([mintOp], "0".repeat(64)), null);
});
