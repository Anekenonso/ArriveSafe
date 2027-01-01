import { test } from "node:test";
import assert from "node:assert";
import { parseReceiptLookup } from "../.test-build/receipt-lookup.js";
import { mintReceipt } from "../.test-build/proofs.js";
const MINT = "510eb41a85bd2cbf9c6101d3c9645d61fe3b59f58d8ae9ec90098f2be288ddb8";
const BURN = "0x8c24af8d5c0adabd5254c99c9e09f686203fa49397245e20e67a9e2897e31c21";
test("own mint and burn receipt links round-trip", () => {
  assert.deepEqual(parseReceiptLookup(`https://arrive-safe.vercel.app/receipt?mint=${MINT}`), {kind:"mint",hash:MINT});
  assert.deepEqual(parseReceiptLookup(`/receipt?burn=${BURN}`), {kind:"burn",hash:BURN});
  assert.deepEqual(parseReceiptLookup(MINT.toUpperCase()), {kind:"mint",hash:MINT});
  assert.deepEqual(parseReceiptLookup(BURN), {kind:"burn",hash:BURN});
});
test("garbage is rejected plainly", () => {
  for (const v of ["", "not-a-receipt", "https://x.test/receipt?mint=zz", "0x123"]) assert.equal(parseReceiptLookup(v), null);
});
test("mintReceipt only verifies the exact hash", () => {
  assert.equal(mintReceipt([], MINT), null);
});
