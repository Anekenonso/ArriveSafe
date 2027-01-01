import { test } from "node:test";
import assert from "node:assert/strict";
import { receiptAction } from "../.test-build/completion.js";

test("attested but not landed: receipt finishes delivery", () => {
  assert.equal(
    receiptAction({ status: "complete", paramsOk: true, landed: false }),
    "finish"
  );
});

test("already landed: received, never re-trigger", () => {
  assert.equal(
    receiptAction({ status: "complete", paramsOk: true, landed: true }),
    "received"
  );
});

test("attestation still pending: wait, do not submit", () => {
  assert.equal(
    receiptAction({ status: "pending_confirmations", paramsOk: true, landed: false }),
    "wait"
  );
});

test("wrong-parameter burn: blocked, never attempted", () => {
  assert.equal(
    receiptAction({ status: "complete", paramsOk: false, landed: false }),
    "blocked"
  );
});
