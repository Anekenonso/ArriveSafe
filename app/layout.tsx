import "./globals.css";
import type { Metadata, Viewport } from "next";
export const metadata: Metadata = {
  title: "ArriveSafe — first USDC, landed",
  description: "MetaMask gave every account a Stellar address that cannot receive USDC yet. ArriveSafe readies the address (sponsored activation + trustline, one signature) and completes the bridged USDC arrival on Stellar mainnet.",
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#074d2d" };

function BrandMark() {
  return (
    <span className="brand-mark" aria-hidden="true">
      <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
        <path d="M12 3v11" /><path d="m6.5 9.5 5.5 5.5 5.5-5.5" /><path d="M4 20h16" />
      </svg>
    </span>
  );
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <header className="site-header">
          <div className="site-header-in">
            <a className="brand" href="/"><BrandMark />ArriveSafe</a>
            <nav className="site-nav" aria-label="Flows">
              <a href="/#ready">Ready address</a>
              <a href="/#complete">Complete arrival</a>
              <a href="/#params">Burn parameters</a>
              <a className="nav-cta" href="/receipt">Receipt</a>
              <span className="net-pill">Stellar mainnet</span>
            </nav>
          </div>
        </header>
        {children}
        <footer className="site-footer">
          <div className="site-footer-in">
            <span><strong>ArriveSafe</strong> · First USDC, landed. Stellar mainnet only · Built for Stellar Hacks: Full Orbit.</span>
            <span>Evidence for the gap is institutional (Circle and MetaMask documentation, SDF gap list) — we claim no user complaints and no victims.</span>
          </div>
        </footer>
      </body>
    </html>
  );
}
