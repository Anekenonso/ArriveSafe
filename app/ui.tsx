"use client";
import { useState } from "react";

/* Shared presentation only — no product logic, parameters, or claims here. */

export const stellarTx = (h: string) => `https://stellar.expert/explorer/public/tx/${h}`;
export const stellarAcct = (a: string) => `https://stellar.expert/explorer/public/account/${a}`;
export const baseTx = (h: string) => `https://basescan.org/tx/${h}`;

export function trunc(s: string, head = 10, tail = 8): string {
  return s.length > head + tail + 1 ? `${s.slice(0, head)}…${s.slice(-tail)}` : s;
}

export function CopyButton({ text, label = "Copy" }: { text: string; label?: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      className="copy-btn"
      aria-label={`${label}: ${text}`}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setDone(true);
          setTimeout(() => setDone(false), 1600);
        } catch { /* clipboard unavailable; the value stays visible/selectable */ }
      }}
    >
      {done ? "Copied ✓" : label}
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
        <a href={href} target="_blank" rel="noreferrer">{linkLabel || "Explorer ↗"}</a>
      )}
    </span>
  );
}

export type Tone = "ok" | "warn" | "bad";
const TONE_ICON: Record<Tone, string> = { ok: "✓", warn: "!", bad: "✕" };

export function Verdict({
  tone, chip, title, children, action,
}: {
  tone: Tone; chip: string; title: string;
  children?: React.ReactNode; action?: React.ReactNode;
}) {
  return (
    <div className={`verdict ${tone}`} role="status" aria-live="polite">
      <span className="v-icon" aria-hidden="true">{TONE_ICON[tone]}</span>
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
