import "./globals.css";
import type { Metadata, Viewport } from "next";
import { Inter, IBM_Plex_Mono } from "next/font/google";

const inter = Inter({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-sans",
});

const ibmPlexMono = IBM_Plex_Mono({
  subsets: ["latin"],
  weight: ["400", "500"],
  variable: "--font-mono",
});

export const metadata: Metadata = {
  title: "ArriveSafe — first USDC, landed",
  description: "MetaMask gave every account a Stellar address that cannot receive USDC yet. ArriveSafe readies the address (sponsored activation + trustline, one signature) and completes the bridged USDC arrival on Stellar mainnet.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#0a6b3f",
};

function BrandMark() {
  return (
    <span className="brand-mark" aria-hidden="true">
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M12 4v11" />
        <path d="m7 10 5 5 5-5" />
        <path d="M5 20h14" />
      </svg>
    </span>
  );
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${inter.variable} ${ibmPlexMono.variable}`}>
      <body>
        <header className="site-header">
          <div className="site-header-in">
            <a className="brand" href="/"><BrandMark />ArriveSafe</a>
            <nav className="site-nav" aria-label="Flows">
              <a href="/#ready">Ready address</a>
              <a href="/#complete">Complete arrival</a>
              <a href="/#params">Burn parameters</a>
              <a className="nav-cta" href="/receipt">Receipt</a>
              <span className="net-status">
                <span className="net-dot" aria-hidden="true" />
                Stellar mainnet
              </span>
            </nav>
          </div>
        </header>
        {children}
        <footer className="site-footer">
          <div className="site-footer-in">
            <span><strong>ArriveSafe</strong> · First USDC, landed on Stellar mainnet</span>
            <span>Evidence for the gap is institutional (Circle and MetaMask documentation, SDF gap list)</span>
          </div>
        </footer>
      </body>
    </html>
  );
}
