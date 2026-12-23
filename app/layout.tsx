import "./globals.css";
import type { Metadata } from "next";
export const metadata: Metadata = {
  title: "ArriveSafe — first USDC, landed",
  description: "MetaMask gave every account a Stellar address that cannot receive USDC yet. ArriveSafe readies the address (sponsored activation + trustline, one signature) and completes the bridged USDC arrival on Stellar mainnet.",
};
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
