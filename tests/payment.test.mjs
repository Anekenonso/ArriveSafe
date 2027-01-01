import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { parseAmountUsdc, validPaymentRequest, paymentLink, paymentCalldata, erc20ApproveExact } =
  require("../.test-build/payment.js");

const G = "GCEJF2WOV5QI3JKX5JG2SMSATBJ4CD6BA4TBR3B7CJFHR4KT65VCUATG";

test("amounts: plain range, exact subunits", () => {
  assert.equal(parseAmountUsdc("1"), 1000000n);
  assert.equal(parseAmountUsdc("12.5"), 12500000n);
  assert.equal(parseAmountUsdc("0.5"), null);
  assert.equal(parseAmountUsdc("10001"), null);
  assert.equal(parseAmountUsdc("1.1234567"), null);
  assert.equal(parseAmountUsdc("abc"), null);
});

test("payment link round-trips name/address/amount", () => {
  const link = paymentLink("https://arrive-safe.vercel.app/", { name: "Ada Lovelace", address: G, amount: "25" });
  const u = new URL(link);
  assert.equal(u.pathname, "/pay");
  assert.equal(u.searchParams.get("to"), G);
  assert.equal(u.searchParams.get("name"), "Ada Lovelace");
  assert.equal(u.searchParams.get("amount"), "25");
  assert.ok(validPaymentRequest({ name: "Ada", address: G, amount: "25" }));
  assert.ok(!validPaymentRequest({ name: "Ada", address: "not-an-address", amount: "25" }));
});

test("calldata encodes verified parameters, exact approval", () => {
  const { to, data, amountSubunits } = paymentCalldata({ name: "Ada", address: G, amount: "25" });
  assert.equal(to.toLowerCase(), "0x28b5a0e9c621a5badaa536219b3a228c8168cf5d");
  assert.ok(data.startsWith("0x779b432d"));
  assert.equal(amountSubunits, 25000000n);
  // hook carries the recipient strkey as UTF-8
  assert.ok(data.includes(Buffer.from(G, "utf8").toString("hex")));
  const approve = erc20ApproveExact(amountSubunits);
  assert.ok(approve.startsWith("0x095ea7b3"));
  assert.ok(approve.endsWith((25000000n).toString(16).padStart(64, "0")));
});
