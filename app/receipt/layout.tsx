import type { Metadata } from "next";
export const metadata: Metadata = {
  title: "Receipts — ArriveSafe",
  description: "Latest completed ArriveSafe payments, read automatically from the chain. Open any receipt or check your own payment — no wallet needed.",
};
export default function ReceiptLayout({ children }: { children: React.ReactNode }) { return children; }
