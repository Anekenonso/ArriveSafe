// Every address/parameter below was verified against Circle primary docs on
// 23 Dec 2026. Sources:
// - CCTP on Stellar: https://developers.circle.com/cctp/references/stellar
// - Stellar contracts: https://developers.circle.com/cctp/references/stellar-contracts
// - EVM contract addresses: https://developers.circle.com/cctp/references/contract-addresses
// - USDC contract addresses: https://developers.circle.com/stablecoins/usdc-contract-addresses
// - Technical guide (message layout, Iris host): https://developers.circle.com/cctp/references/technical-guide
// Mainnet only. There is no testnet configuration anywhere in this app.

export const NETWORK_PASSPHRASE = "Public Global Stellar Network ; September 2015";
export const HORIZON_URL = process.env.HORIZON_URL || "https://horizon.stellar.org";
export const SOROBAN_RPC_URL =
  process.env.SOROBAN_RPC_URL || "https://mainnet.sorobanrpc.com";
export const IRIS_URL = "https://iris-api.circle.com";

export const BASE_DOMAIN = 6;
export const STELLAR_DOMAIN = 27;

// Circle USDC issuer on Stellar mainnet.
export const USDC_ISSUER = "GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN";
export const USDC_CODE = "USDC";

// CctpForwarder on Stellar mainnet (domain 27). Both mintRecipient and
// destinationCaller on the source burn must be this contract's raw 32-byte id.
export const CCTP_FORWARDER = "CBZL2IH7F6BIDAA3WBNXYKIXSATJGMSW7K5P5MJ6STX5RXN47TZJDF5T";
export const MESSAGE_TRANSMITTER = "CACMENFFJPJMSDAJQLX4R7K3SFZIW2LJSE3R2UMLGSWHFHS353FVXAZV";

// Base mainnet.
export const BASE_TOKEN_MESSENGER_V2 = "0x28b5a0e9C621a5BadaA536219b3a228C8168cf5d";
export const BASE_USDC = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913";

// Standard transfer: finalized threshold, zero protocol fee, attestation never
// expires (expirationBlock = 0). Base finality is roughly 15-19 minutes.
export const STANDARD_FINALITY_THRESHOLD = 2000;
export const STANDARD_MAX_FEE = "0";

// Demo arrival the flow is sized for (Austin holds ~4 USDC; do not assume more).
export const DEMO_ARRIVAL_USDC = "4";
