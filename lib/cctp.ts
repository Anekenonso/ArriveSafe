import { StrKey } from "@stellar/stellar-sdk";
import { hookTrailingPayload, requestIdFromTrailing } from "./onetime";
import {
  BASE_DOMAIN,
  BASE_TOKEN_MESSENGER_V2,
  BASE_USDC,
  CCTP_FORWARDER,
  STANDARD_FINALITY_THRESHOLD,
  STANDARD_MAX_FEE,
  STELLAR_DOMAIN,
} from "./constants";

// Message layout per Circle technical guide:
// header: version u32@0, sourceDomain u32@4, destinationDomain u32@8,
// nonce bytes32@12, sender bytes32@44, recipient bytes32@76,
// destinationCaller bytes32@108, minFinalityThreshold u32@140,
// finalityThresholdExecuted u32@144, messageBody @148.
// Burn body: version u32@0, burnToken bytes32@4, mintRecipient bytes32@36,
// amount u256@68, messageSender bytes32@100, maxFee u256@132,
// feeExecuted u256@164, expirationBlock u256@196, hookData @228.
// Hook (Stellar forwarder): 24 zero magic bytes, u32 version 0,
// u32 length L, forwardRecipient strkey UTF-8, then optional trailing
// integrator payload (Circle reserves it; ArriveSafe puts the one-time
// payment request id there — see lib/onetime.ts).

export function forwarderRawBytes32(): Buffer {
  return StrKey.decodeContract(CCTP_FORWARDER);
}
export function forwarderBytes32Hex(): string {
  return "0x" + forwarderRawBytes32().toString("hex");
}

export function buildHookData(recipientG: string, trailingPayload = ""): Buffer {
  const strkey = Buffer.from(recipientG, "utf8");
  const trailing = Buffer.from(trailingPayload, "utf8");
  const buf = Buffer.alloc(32 + strkey.length + trailing.length);
  // bytes 0-23 magic: all zero (Buffer.alloc already zeroed)
  buf.writeUInt32BE(0, 24); // version
  buf.writeUInt32BE(strkey.length, 28); // L
  strkey.copy(buf, 32);
  trailing.copy(buf, 32 + strkey.length);
  return buf;
}

export function parseHookData(hook: Buffer): {
  forwardRecipient: string | null;
  trailingPayload: string;
  error?: string;
} {
  if (hook.length < 32) return { forwardRecipient: null, trailingPayload: "", error: "Hook data too short — no forwardRecipient." };
  for (let i = 0; i < 24; i++) {
    if (hook[i] !== 0) return { forwardRecipient: null, trailingPayload: "", error: "Hook magic bytes are not the Circle-reserved zeroes." };
  }
  const version = hook.readUInt32BE(24);
  if (version !== 0) return { forwardRecipient: null, trailingPayload: "", error: `Hook version ${version} is not 0.` };
  const len = hook.readUInt32BE(28);
  if (32 + len > hook.length) return { forwardRecipient: null, trailingPayload: "", error: "Hook length runs past the message." };
  return {
    forwardRecipient: hook.subarray(32, 32 + len).toString("utf8"),
    trailingPayload: hook.subarray(32 + len).toString("utf8"),
  };
}

export interface DecodedBurn {
  version: number;
  sourceDomain: number;
  destinationDomain: number;
  nonce: string; // 0x hex bytes32
  sender: string;
  recipient: string;
  destinationCaller: string;
  minFinalityThreshold: number;
  finalityThresholdExecuted: number;
  burnToken: string;
  mintRecipient: string;
  amountSubunits: string; // 6-decimal subunits, as decimal string
  amountUsdc: string;
  messageSender: string;
  maxFee: string;
  feeExecuted: string;
  expirationBlock: string;
  forwardRecipient: string | null;
  requestId: string | null;
  hookError?: string;
  // Parameter verdict
  paramsOk: boolean;
  paramProblems: string[];
}

const hex = (b: Buffer) => "0x" + b.toString("hex");
const u256 = (b: Buffer) => BigInt("0x" + (b.toString("hex") || "0")).toString();

export function formatUsdc6(subunits: string): string {
  const v = BigInt(subunits);
  const whole = v / 1_000_000n;
  const frac = (v % 1_000_000n).toString().padStart(6, "0").replace(/0+$/, "");
  return frac ? `${whole}.${frac}` : `${whole}`;
}

export function decodeCctpMessage(messageHex: string): DecodedBurn {
  const clean = messageHex.startsWith("0x") ? messageHex.slice(2) : messageHex;
  const m = Buffer.from(clean, "hex");
  if (m.length < 148 + 228) throw new Error("CCTP message too short to decode.");
  const body = m.subarray(148);
  const hook = body.subarray(228);
  const { forwardRecipient, trailingPayload, error: hookError } = parseHookData(hook);
  const fwd = forwarderBytes32Hex().toLowerCase();
  const mintRecipient = hex(body.subarray(36, 68));
  const destinationCaller = hex(m.subarray(108, 140));
  const destinationDomain = m.readUInt32BE(8);

  const problems: string[] = [];
  if (destinationDomain !== STELLAR_DOMAIN)
    problems.push(`Destination domain is ${destinationDomain}, not Stellar (${STELLAR_DOMAIN}). ArriveSafe only completes arrivals to Stellar.`);
  if (mintRecipient.toLowerCase() !== fwd)
    problems.push("mintRecipient is not the CctpForwarder contract. Circle's docs are blunt: funds burned this way are permanently stuck and cannot be recovered — by anyone, including us.");
  if (destinationCaller.toLowerCase() !== fwd)
    problems.push("destinationCaller is not the CctpForwarder contract, so the forwarder cannot complete this transfer. Per Circle, this cannot be recovered after the burn.");
  if (!forwardRecipient) problems.push(hookError || "No forwardRecipient in hook data, so there is no Stellar address to land the USDC in.");
  else if (!forwardRecipient.startsWith("G"))
    problems.push(`forwardRecipient is a ${forwardRecipient[0]}… address. ArriveSafe v1 lands USDC in classic G… accounts only. Contract (C…) recipients do not need a trustline; muxed (M…) is out of scope for v1.`);

  const amountSubunits = u256(body.subarray(68, 100));
  return {
    version: m.readUInt32BE(0),
    sourceDomain: m.readUInt32BE(4),
    destinationDomain,
    nonce: hex(m.subarray(12, 44)),
    sender: hex(m.subarray(44, 76)),
    recipient: hex(m.subarray(76, 108)),
    destinationCaller,
    minFinalityThreshold: m.readUInt32BE(140),
    finalityThresholdExecuted: m.readUInt32BE(144),
    burnToken: hex(body.subarray(4, 36)),
    mintRecipient,
    amountSubunits,
    amountUsdc: formatUsdc6(amountSubunits),
    messageSender: hex(body.subarray(100, 132)),
    maxFee: u256(body.subarray(132, 164)),
    feeExecuted: u256(body.subarray(164, 196)),
    expirationBlock: u256(body.subarray(196, 228)),
    forwardRecipient,
    requestId: requestIdFromTrailing(trailingPayload),
    hookError,
    paramsOk: problems.length === 0,
    paramProblems: problems,
  };
}

// ---- Burn-parameter guard (surface C) ----
// Exact depositForBurnWithHook parameters for Base -> Stellar, Standard.
// Signature per Circle TokenMessengerV2 interface:
// depositForBurnWithHook(uint256 amount, uint32 destinationDomain,
//   bytes32 mintRecipient, address burnToken, bytes32 destinationCaller,
//   uint256 maxFee, uint32 minFinalityThreshold, bytes hookData)
export function burnParameters(recipientG: string, amountUsdc: string, requestId?: string) {
  const [whole, frac = ""] = amountUsdc.split(".");
  const subunits = BigInt(whole || "0") * 1_000_000n + BigInt((frac + "000000").slice(0, 6) || "0");
  return {
    approve: { token: BASE_USDC, spender: BASE_TOKEN_MESSENGER_V2, amount: subunits.toString() },
    call: {
      contract: BASE_TOKEN_MESSENGER_V2,
      function:
        "depositForBurnWithHook(uint256,uint32,bytes32,address,bytes32,uint256,uint32,bytes)",
      args: {
        amount: subunits.toString(),
        destinationDomain: STELLAR_DOMAIN,
        mintRecipient: forwarderBytes32Hex(),
        burnToken: BASE_USDC,
        destinationCaller: forwarderBytes32Hex(),
        maxFee: STANDARD_MAX_FEE,
        minFinalityThreshold: STANDARD_FINALITY_THRESHOLD,
        hookData:
          "0x" +
          buildHookData(recipientG, requestId ? hookTrailingPayload(requestId) : "").toString("hex"),
      },
    },
    notes: [
      `Source is Base (CCTP domain ${BASE_DOMAIN}); destination is Stellar (domain ${STELLAR_DOMAIN}).`,
      "mintRecipient and destinationCaller are the raw 32-byte id of Circle's CctpForwarder contract — not your G… address, not the ASCII strkey. Getting either wrong makes the burn permanently unrecoverable.",
      "Your G… address travels inside hookData as forwardRecipient.",
      "Standard transfer: maxFee 0, minFinalityThreshold 2000. Attestation takes roughly 15–19 minutes from Base and never expires.",
      "Check the recipient address is ready (activated + USDC trustline) before you burn. If it is not ready, the USDC is delayed, not lost — ArriveSafe can ready the address and complete the mint afterwards.",
    ],
  };
}
