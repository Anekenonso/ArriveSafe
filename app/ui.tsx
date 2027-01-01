"use client";
import { useState } from "react";

/* Shared presentation and inline 16px Lucide-style icons (stroke 1.5). */

export const stellarTx = (h: string) => `https://stellar.expert/explorer/public/tx/${h}`;
export const stellarAcct = (a: string) => `https://stellar.expert/explorer/public/account/${a}`;
export const baseTx = (h: string) => `https://basescan.org/tx/${h}`;

export function trunc(s: string, head = 10, tail = 8): string {
  return s.length > head + tail + 1 ? `${s.slice(0, head)}…${s.slice(-tail)}` : s;
}

type IconProps = { size?: number; className?: string };

const iconBase = (size: number, className?: string) => ({
  width: size,
  height: size,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.5,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  "aria-hidden": true as const,
  className,
});

export function IconCheck({ size = 16, className }: IconProps) {
  return <svg {...iconBase(size, className)}><path d="M20 6 9 17l-5-5" /></svg>;
}

export function IconAlert({ size = 16, className }: IconProps) {
  return (
    <svg {...iconBase(size, className)}>
      <path d="M12 9v4" />
      <path d="M12 17h.01" />
    </svg>
  );
}

export function IconX({ size = 16, className }: IconProps) {
  return (
    <svg {...iconBase(size, className)}>
      <path d="M18 6 6 18" />
      <path d="m6 6 12 12" />
    </svg>
  );
}

export function IconExternal({ size = 14, className }: IconProps) {
  return (
    <svg {...iconBase(size, className)}>
      <path d="M15 3h6v6" />
      <path d="M10 14 21 3" />
      <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
    </svg>
  );
}

export function IconCopy({ size = 14, className }: IconProps) {
  return (
    <svg {...iconBase(size, className)}>
      <rect width="14" height="14" x="8" y="8" rx="2" ry="2" />
      <path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2" />
    </svg>
  );
}

export function IconArrowRight({ size = 16, className }: IconProps) {
  return (
    <svg {...iconBase(size, className)}>
      <path d="M5 12h14" />
      <path d="m12 5 7 7-7 7" />
    </svg>
  );
}

export function IconArrowLeft({ size = 16, className }: IconProps) {
  return (
    <svg {...iconBase(size, className)}>
      <path d="m12 19-7-7 7-7" />
      <path d="M19 12H5" />
    </svg>
  );
}

export function IconInfo({ size = 16, className }: IconProps) {
  return (
    <svg {...iconBase(size, className)}>
      <circle cx="12" cy="12" r="10" />
      <path d="M12 16v-4" />
      <path d="M12 8h.01" />
    </svg>
  );
}

export function IconChevronDown({ size = 16, className }: IconProps) {
  return (
    <svg {...iconBase(size, className)}>
      <path d="m6 9 6 6 6-6" />
    </svg>
  );
}

export function IconReceipt({ size = 20, className }: IconProps) {
  return (
    <svg {...iconBase(size, className)}>
      <path d="M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1 2-1 2 1V2l-2 1-2-1-2 1-2-1-2 1-2-1-2 1Z" />
      <path d="M8 7h8" />
      <path d="M8 11h8" />
      <path d="M8 15h5" />
    </svg>
  );
}

export function CopyButton({ text, label = "Copy" }: { text: string; label?: string }) {
  const [done, setDone] = useState(false);
  const [failed, setFailed] = useState(false);
  return (
    <button
      type="button"
      className="copy-btn"
      aria-label={`${label}: ${text}`}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setFailed(false);
          setDone(true);
          setTimeout(() => setDone(false), 1600);
        } catch {
          setDone(false);
          setFailed(true);
          setTimeout(() => setFailed(false), 3000);
        }
      }}
    >
      {done ? <IconCheck size={14} /> : <IconCopy size={14} />}
      <span aria-live="polite">{done ? "Copied" : failed ? "Copy failed — long-press the text to copy" : label}</span>
    </button>
  );
}

/** Truncated hash/address with copy + optional explorer link. Full value in title. */
export function HashChip({ value, href, linkLabel }: { value: string; href?: string; linkLabel?: string }) {
  return (
    <span className="hash">
      <code title={value}>{trunc(value)}</code>
      <CopyButton text={value} />
      {href && (
        <a href={href} target="_blank" rel="noreferrer">
          <span>{linkLabel || "Explorer"}</span>
          <IconExternal size={14} />
        </a>
      )}
    </span>
  );
}

export type Tone = "ok" | "warn" | "bad";

function ToneGlyph({ tone }: { tone: Tone }) {
  if (tone === "ok") return <IconCheck size={14} />;
  if (tone === "warn") return <IconAlert size={14} />;
  return <IconX size={14} />;
}

export function Verdict({
  tone, chip, title, children, action,
}: {
  tone: Tone; chip: string; title: string;
  children?: React.ReactNode; action?: React.ReactNode;
}) {
  return (
    <div className={`verdict ${tone}`} role="status" aria-live="polite">
      <span className="v-icon" aria-hidden="true"><ToneGlyph tone={tone} /></span>
      <div className="v-body">
        <span className="v-chip">{chip}</span>
        <h3>{title}</h3>
        {children}
        {action && <div className="v-action">{action}</div>}
      </div>
    </div>
  );
}

export function Busy({ text }: { text: string }) {
  return (
    <p className="busy" role="status" aria-live="polite">
      <span className="spinner dark" aria-hidden="true" />
      <span>{text}</span>
    </p>
  );
}

export function PasteButton({ onPaste, label = "Paste" }: { onPaste: (v: string) => void; label?: string }) {
  const [failed, setFailed] = useState(false);
  return (
    <button
      type="button"
      className="paste"
      onClick={async () => {
        try {
          const v = await navigator.clipboard.readText();
          if (v.trim()) { onPaste(v.trim()); setFailed(false); }
          else setFailed(true);
        } catch { setFailed(true); }
      }}
    >
      {failed ? "Paste manually" : label}
    </button>
  );
}

/** Readiness state → scannable chip + tone. Display mapping only. */
export function readinessChip(state: string, ready: boolean): { tone: Tone; chip: string } {
  if (ready) return { tone: "ok", chip: "Ready to receive" };
  switch (state) {
    case "not_activated": return { tone: "warn", chip: "Not activated" };
    case "no_trustline": return { tone: "warn", chip: "No USDC trustline" };
    case "wrong_issuer_only": return { tone: "warn", chip: "Wrong issuer" };
    case "unauthorized": return { tone: "warn", chip: "Trustline not authorized" };
    case "limit_too_low": return { tone: "warn", chip: "Trustline limit too low" };
    case "invalid_address": return { tone: "bad", chip: "Invalid address" };
    case "unsupported_type": return { tone: "bad", chip: "Not supported in v1" };
    case "error": return { tone: "bad", chip: "Check failed" };
    default: return { tone: "warn", chip: "Not ready" };
  }
}
