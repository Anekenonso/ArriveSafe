import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const {
  newRequestId, validRequestId, requestIssuedAtMs, matchBurnLog,
  scanRange, scanChunks, DEPOSIT_FOR_BURN_TOPIC,
} = require("../.test-build/onetime.js");
const { buildHookData, parseHookData } = require("../.test-build/cctp.js");
const { paymentLink, paymentCalldata, validPaymentRequest } = require("../.test-build/payment.js");

const G = "GCEJF2WOV5QI3JKX5JG2SMSATBJ4CD6BA4TBR3B7CJFHR4KT65VCUATG";
const FORWARDER_RAW = "72bd20ff2f8281801bb05b7c29179026933256fabafeb13e94efd8ddbcfcf291";

test("request id: unique, valid, carries creation time", () => {
  const a = newRequestId(1767268800000);
  const b = newRequestId(1767268800000);
  assert.ok(validRequestId(a));
  assert.notEqual(a, b);
  assert.equal(requestIssuedAtMs(a), 1767268800000);
  assert.ok(!validRequestId("nope"));
  assert.equal(requestIssuedAtMs("nope"), null);
});

test("hook carries recipient then request id; parser recovers both", () => {
  const id = newRequestId(1767268800000);
  const hook = buildHookData(G, `|AS1:${id}`);
  const parsed = parseHookData(hook);
  assert.equal(parsed.forwardRecipient, G);
  assert.equal(parsed.trailingPayload, `|AS1:${id}`);
  // Old hooks without trailing payload still parse clean.
  assert.equal(parseHookData(buildHookData(G)).trailingPayload, "");
});

test("link and calldata carry the same one-time id", () => {
  const id = newRequestId(1767268800000);
  const link = paymentLink("https://arrive-safe.vercel.app", { name: "Stephen", address: G, amount: "5", id });
  assert.equal(new URL(link).searchParams.get("id"), id);
  assert.ok(validPaymentRequest({ name: "Stephen", address: G, amount: "5", id }));
  assert.ok(!validPaymentRequest({ name: "Stephen", address: G, amount: "5", id: "bad id!" }));
  const { data } = paymentCalldata({ name: "Stephen", address: G, amount: "5", id });
  assert.ok(data.includes(Buffer.from(G + `|AS1:${id}`, "utf8").toString("hex")));
});

// Real DepositForBurn log data from the 1 Jan 2027 Base payment
// (0xd6aceda1…), with a request id appended to the hook the way new
// payments encode it. Amount word 5 USDC, Stellar domain 27.
function burnLog(id, amountWord = "4c4b40") {
  const hook = buildHookData(G, `|AS1:${id}`);
  const word = (h) => h.padStart(64, "0");
  const data =
    "0x" +
    word(amountWord) +
    FORWARDER_RAW +
    word("1b") +
    "09a3773ffd1ff361f8315d629adf17d3e4730fd00a6900715431ed4b142aded2" +
    FORWARDER_RAW +
    word("0") +
    word("e0") +
    word(hook.length.toString(16)) +
    hook.toString("hex").padEnd(Math.ceil(hook.length / 32) * 64, "0");
  return {
    transactionHash: "0x" + "ab".repeat(32),
    blockNumber: "0x1",
    topics: [DEPOSIT_FOR_BURN_TOPIC],
    data,
  };
}

test("burn log matching: exact id+recipient+amount only", () => {
  const id = newRequestId(1767268800000);
  const want = { id, address: G, amountSubunits: 5000000n, forwarderRawHex: "0x" + FORWARDER_RAW };
  assert.ok(matchBurnLog(burnLog(id), want));
  assert.ok(!matchBurnLog(burnLog(newRequestId(1767268800000)), want)); // other link
  assert.ok(!matchBurnLog(burnLog(id, "5b8d80"), want)); // 6 USDC, not 5
  assert.ok(!matchBurnLog(burnLog(id), { ...want, address: "GBIPPL5JOQMIP5PBPKENSGBKD2BFZ5A7OQ3Z3UHE36LPVXNR5VWLNFAD" }));
  assert.ok(!matchBurnLog({ ...burnLog(id), topics: ["0x" + "00".repeat(32)] }, want));
});

test("scan range: since creation, buffered, capped, chunked at 50k", () => {
  const now = 1767268800000;
  const fresh = scanRange(now - 3600_000, 78000000, now); // 1h old
  assert.equal(fresh.toBlock, 78000000);
  assert.ok(fresh.fromBlock <= 78000000 - 1800);
  assert.equal(fresh.capped, false);
  const ancient = scanRange(now - 365 * 24 * 3600_000, 78000000, now);
  assert.equal(ancient.capped, true);
  assert.ok(scanChunks(ancient.fromBlock, ancient.toBlock).every(([a, b]) => b - a < 50000));
});
