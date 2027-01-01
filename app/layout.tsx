import "./globals.css";
import type { Metadata, Viewport } from "next";
import { Archivo, Inter, IBM_Plex_Mono } from "next/font/google";

const inter = Inter({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-sans",
});

const archivo = Archivo({
  subsets: ["latin"],
  weight: ["800"],
  variable: "--font-wordmark",
});

const ibmPlexMono = IBM_Plex_Mono({
  subsets: ["latin"],
  weight: ["400", "500"],
  variable: "--font-mono",
});

export const metadata: Metadata = {
  metadataBase: new URL("https://arrive-safe.vercel.app"),
  title: "ArriveSafe — get paid in USDC on Stellar",
  description: "Get paid in USDC on Stellar even if your MetaMask wallet is brand new. ArriveSafe makes your wallet ready for free; the sender just opens your link and taps Pay.",
  icons: {
    icon: [{ url: "/brand/favicon.svg", type: "image/svg+xml" }],
  },
  openGraph: {
    title: "ArriveSafe — first USDC, landed",
    description: "Get paid in USDC on Stellar, even with a brand-new wallet. Share a link; they tap Pay.",
    url: "https://arrive-safe.vercel.app",
    siteName: "ArriveSafe",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "ArriveSafe — first USDC, landed",
    description: "Get paid in USDC on Stellar, even with a brand-new wallet. Share a link; they tap Pay.",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#0a6b3f",
};

function BrandMark() {
  // The Marshaller (approved 26 Dec 2026) — see docs/brand.md
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img className="brand-mark" src="/brand/logo.svg" alt="" width={32} height={32} aria-hidden="true" />
  );
}

function Wordmark() {
  return (
    <span className="wordmark">
      Arrive<span className="wordmark-safe">Safe</span>
    </span>
  );
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${archivo.variable} ${inter.variable} ${ibmPlexMono.variable}`}>
      <body>
        <header className="site-header">
          <div className="site-header-in">
            <a className="brand" href="/" aria-label="ArriveSafe home"><BrandMark /><Wordmark /></a>
            <nav className="site-nav" aria-label="Flows">
              <a href="/#get-paid">Get paid</a>
              <a href="/#how">How it works</a>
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
            <span className="footer-brand"><BrandMark /><span><Wordmark /> · First USDC, landed.</span></span>
            <nav className="footer-links" aria-label="Proof and source">
              <a href="/receipt?burn=0xc981fe60edd11ad3644fd988c563d37cbc907538921bfd9bdc265abfc805d701">Mainnet proof receipt</a>
              <a href="https://github.com/Anekenonso/ArriveSafe" target="_blank" rel="noreferrer">GitHub</a>
            </nav>
            <span>Evidence for the gap is institutional (Circle and MetaMask documentation, SDF gap list)</span>
          </div>
        </footer>
      </body>
    </html>
  );
}
