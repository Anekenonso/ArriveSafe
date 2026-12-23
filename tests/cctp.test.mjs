import { test } from "node:test";
import assert from "node:assert";
import { buildHookData, parseHookData, decodeCctpMessage, burnParameters, forwarderBytes32Hex, formatUsdc6 } from "../.test-build/cctp.js";

const G = "GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN"; // any valid G for encoding tests

test("hook data round-trips the recipient strkey", () => {
  const hook = buildHookData(G);
  assert.equal(hook.length, 32 + 56);
  assert.ok(hook.subarray(0, 24).every((b) => b === 0));
  assert.equal(hook.readUInt32BE(24), 0);
  assert.equal(hook.readUInt32BE(28), 56);
  assert.equal(parseHookData(hook).forwardRecipient, G);
});

test("burn parameters name the forwarder twice, never the G address", () => {
  const p = burnParameters(G, "4");
  assert.equal(p.call.args.amount, "4000000");
  assert.equal(p.call.args.destinationDomain, 27);
  assert.equal(p.call.args.mintRecipient, forwarderBytes32Hex());
  assert.equal(p.call.args.destinationCaller, forwarderBytes32Hex());
  assert.equal(p.call.args.maxFee, "0");
  assert.equal(p.call.args.minFinalityThreshold, 2000);
  assert.ok(!p.call.args.mintRecipient.includes(G));
});

test("decodes a synthetic Base->Stellar burn message and passes params", () => {
  const fwd = Buffer.from(forwarderBytes32Hex().slice(2), "hex");
  const header = Buffer.alloc(148);
  header.writeUInt32BE(1, 0); header.writeUInt32BE(6, 4); header.writeUInt32BE(27, 8);
  Buffer.alloc(32, 7).copy(header, 12); // nonce
  fwd.copy(header, 108); // destinationCaller
  header.writeUInt32BE(2000, 140); header.writeUInt32BE(2000, 144);
  const body = Buffer.alloc(228);
  body.writeUInt32BE(1, 0);
  fwd.copy(body, 36); // mintRecipient
  // amount 4_000_000 as u256 at 68
  const amt = Buffer.alloc(32); amt.writeBigUInt64BE(4_000_000n, 24); amt.copy(body, 68);
  const msg = Buffer.concat([header, body, buildHookData(G)]);
  const d = decodeCctpMessage("0x" + msg.toString("hex"));
  assert.equal(d.sourceDomain, 6);
  assert.equal(d.destinationDomain, 27);
  assert.equal(d.amountUsdc, "4");
  assert.equal(d.forwardRecipient, G);
  assert.equal(d.paramsOk, true);
});

test("wrong mintRecipient is flagged unrescuable", () => {
  const header = Buffer.alloc(148);
  header.writeUInt32BE(6, 4); header.writeUInt32BE(27, 8);
  const body = Buffer.alloc(228);
  const msg = Buffer.concat([header, body, buildHookData(G)]);
  const d = decodeCctpMessage(msg.toString("hex"));
  assert.equal(d.paramsOk, false);
  assert.ok(d.paramProblems.join(" ").includes("permanently stuck"));
});

test("formatUsdc6", () => {
  assert.equal(formatUsdc6("4000000"), "4");
  assert.equal(formatUsdc6("1234567"), "1.234567");
  assert.equal(formatUsdc6("1"), "0.000001");
});
