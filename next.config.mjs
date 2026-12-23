/** @type {import('next').NextConfig} */
const nextConfig = {
  webpack: (config) => {
    // @metamask/connect-stellar's index also exports a Stellar Wallets Kit
    // module we do not use; stub its peer so the bundle stays lean. We use
    // MetaMaskStellarAdapter (SEP-43) directly.
    config.resolve.alias["@creit.tech/stellar-wallets-kit"] = false;
    return config;
  },
};
export default nextConfig;
