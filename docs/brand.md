# ArriveSafe brand

**The Marshaller** (approved 26 Dec 2026). Aircraft ground crew, ear defenders,
hi-vis vest, signal wands crossed above the head, amber coin descending into
the cross, mint parking line at the feet.

Story: a fresh Stellar address cannot receive USDC. The marshaller is the
readiness — wands up, stand clear, this spot is prepared — and the money is
guided in to park. Cannot receive → readied → landed.

Tagline: **First USDC, landed.**

## Assets

| File | Use |
| --- | --- |
| `public/brand/logo.svg` | Primary mark (vector source) |
| `public/brand/favicon.svg` | Browser favicon |
| `app/icon.svg` | Next.js icon convention (same mark) |
| `app/apple-icon.tsx` | Apple touch icon, generated 180×180 |
| `app/opengraph-image.tsx` | Share card, generated 1200×630 |

Raster icons and the share card are generated from code at build time, so the
repo stays text-only and the mark has one vector source of truth. The GitHub
repo social preview (1280×640) is uploaded manually in repo Settings from the
same share-card artwork.

## Colour tokens

| Token | Value | Role |
| --- | --- | --- |
| Deep green | `#063b2a` | Mark tile, share-card ground |
| Accent green | `#0a6b3f` | UI accent, "Safe" in wordmark on light |
| Mint | `#8fe3b4` | Parking line, "Safe" on dark, tagline on dark |
| Hi-vis orange | `#ff7a1a` | Vest + wands (accent only, never body text) |
| Amber | `#ffb020` | Coin, ear defenders |
| Cream | `#fff6e0` | Figure, wand cores |
| Ink | `#171717` | "Arrive" in wordmark on light, body text |

## Typography

- Wordmark: **Archivo ExtraBold** (800), tight tracking — "Arrive" in ink
  (white on dark), "Safe" in accent green (mint on dark). Inter ExtraBold is
  the approved fallback.
- UI/body: Inter. Mono (hashes, addresses): IBM Plex Mono.

## Rules

- Clear space around the mark: at least the height of the coin.
- Minimum size 16px; below that use the mark alone, never the lockup.
- Do not recolour the figure, stretch, rotate, or place on orange/amber.
- The mark never implies a completed arrival by itself; proof claims stay in
  copy and hashes, not in the logo.
