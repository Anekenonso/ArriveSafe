import { test } from "node:test";
import assert from "node:assert";
import { friendlyError } from "../.test-build/errors.js";

test("Horizon 400 JSON never reaches the user; expired envelope reads plainly", () => {
  const e = new Error("Request failed with status code 400");
  e.response = {
    data: {
      type: "https://stellar.org/horizon-errors/transaction_failed",
      title: "Transaction Failed",
      extras: {
        envelope_xdr: "AAAAAgAAAAB" + "A".repeat(200),
        result_codes: { transaction: "tx_too_late", operations: [] },
      },
    },
  };
  const msg = friendlyError(e);
  assert.ok(msg.includes("expired"));
  assert.ok(!msg.includes("AAAA"));
  assert.ok(!msg.includes("{"));
});

test("operation codes map to readiness guidance", () => {
  const e = new Error("failed");
  e.response = { data: { extras: { result_codes: { transaction: "tx_failed", operations: ["op_no_trust"] } } } };
  assert.ok(friendlyError(e).includes("delayed, not lost"));
});

test("raw contract errors and JSON dumps fall back to plain language", () => {
  assert.ok(!friendlyError(new Error("Error(Contract, #6908)")).includes("6908"));
  assert.ok(!friendlyError(new Error('{"extras":{"envelope_xdr":"AAAA"}}')).includes("{"));
});

test("already-plain messages pass through unchanged", () => {
  const plain = "This address has already been sponsored once.";
  assert.equal(friendlyError(new Error(plain)), plain);
});
