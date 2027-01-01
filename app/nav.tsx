"use client";
import { usePathname } from "next/navigation";
export function SiteNav() {
  const pathname = usePathname();
  const onReceipt = pathname?.startsWith("/receipt");
  return (
    <nav className="site-nav" aria-label="Flows">
      <a href="/#get-paid">Get paid</a>
      <a href="/#how">How it works</a>
      <a className={`nav-cta${onReceipt ? " nav-active" : ""}`} href="/receipt" aria-current={onReceipt ? "page" : undefined}>Receipt</a>
      <span className="net-status"><span className="net-dot" aria-hidden="true" />Live on Stellar</span>
    </nav>
  );
}
