import { ImageResponse } from "next/og";

// Share card (1200x630): Marshaller + tagline + live URL. See docs/brand.md
export const alt = "ArriveSafe marshaller guiding a coin in to land. First USDC, landed.";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const MARK = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400"><circle cx="200" cy="56" r="33" fill="#ffb020"/><g stroke="#063b2a" stroke-width="7" stroke-linecap="round" fill="none"><line x1="200" y1="30" x2="200" y2="82"/><path d="M214 42c-4-6-24-6-26 4-2 9 8 11 14 13 7 2 14 5 12 13-2 10-24 10-28 2"/></g><g stroke-linecap="round"><line x1="146" y1="214" x2="262" y2="102" stroke="#ff7a1a" stroke-width="32"/><line x1="254" y1="214" x2="138" y2="102" stroke="#ff7a1a" stroke-width="32"/><line x1="146" y1="214" x2="262" y2="102" stroke="#fff6e0" stroke-width="12"/><line x1="254" y1="214" x2="138" y2="102" stroke="#fff6e0" stroke-width="12"/><line x1="166" y1="226" x2="146" y2="214" stroke="#fff6e0" stroke-width="30"/><line x1="234" y1="226" x2="254" y2="214" stroke="#fff6e0" stroke-width="30"/></g><circle cx="200" cy="182" r="32" fill="#fff6e0"/><path d="M164 182a36 36 0 0 1 72 0" fill="none" stroke="#ffb020" stroke-width="13"/><rect x="156" y="172" width="26" height="36" rx="10" fill="#ffb020"/><rect x="218" y="172" width="26" height="36" rx="10" fill="#ffb020"/><polygon points="158,222 242,222 256,302 144,302" fill="#ff7a1a"/><line x1="152" y1="258" x2="248" y2="258" stroke="#8fe3b4" stroke-width="13" stroke-linecap="round"/><g stroke="#122620" stroke-width="34" stroke-linecap="round"><line x1="176" y1="302" x2="150" y2="356"/><line x1="224" y1="302" x2="250" y2="356"/></g><line x1="96" y1="368" x2="304" y2="368" stroke="#8fe3b4" stroke-width="14" stroke-linecap="round"/></svg>`;

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          display: "flex",
          width: "100%",
          height: "100%",
          background: "#063b2a",
          alignItems: "center",
          padding: "64px 72px",
          gap: 56,
          fontFamily: "sans-serif",
        }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={`data:image/svg+xml,${encodeURIComponent(MARK)}`} width={340} height={340} alt="" />
        <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
          <div style={{ display: "flex", fontSize: 76, fontWeight: 800, letterSpacing: -2, color: "#ffffff" }}>
            Arrive<span style={{ color: "#8fe3b4" }}>Safe</span>
          </div>
          <div style={{ display: "flex", fontSize: 40, fontWeight: 700, color: "#8fe3b4" }}>
            First USDC, landed.
          </div>
          <div style={{ display: "flex", fontSize: 27, lineHeight: 1.35, color: "#e7f2ea", maxWidth: 560 }}>
            Your first USDC to Stellar is stuck before it starts. We ready the address and land the money.
          </div>
          <div style={{ display: "flex", fontSize: 26, fontWeight: 700, color: "#ffb020", marginTop: 10 }}>
            arrive-safe.vercel.app
          </div>
        </div>
      </div>
    ),
    { ...size },
  );
}
