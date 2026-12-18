---
name: "Fog Mode — Creamy Winter Paper"
description: "Editorial light-mode design system for a North India winter fog train delay and connection risk predictor."
source: "Stitch Project: Fog Mode Rail UI (projects/15111074936383814812)"
---

# Fog Mode — Design System (`DESIGN.md`)

## 1. Overview

Fog Mode pairs the precision of a modern printed Indian Railways timetable with the calm legibility of an atmospheric winter weather instrument. Designed for travellers checking tight rail connections across the Delhi–UP–Bihar–Punjab corridor during dense morning fog, the interface uses a warm frosted-cream paper canvas (`#F4F1EA`), translucent vellum-ivory glass panels, and crisp 1.5px stroke Phosphor icons—avoiding dark mode, harsh pure white, and generic neon AI accents.

---

## 2. Color Palette & CSS Custom Properties

| Token | Hex / Value | Role |
| :--- | :--- | :--- |
| `--canvas-deep` | `#F4F1EA` | Primary warm frosted-cream paper canvas |
| `--canvas-elevated` | `#E9E6DE` | Elevated surface / input / subtle depth shift |
| `--glass-surface` | `#FCFAF5` | Vellum-ivory glass card base (`rgba(252, 250, 245, 0.78)`) |
| `--glass-border` | `#DCD7CC` | Crisp 1px warm stone hairline border |
| `--surface-container-lowest` | `#FCFAF5` | Lowest container tint |
| `--surface-container-low` | `#F4F1EA` | Low container tint |
| `--surface-container` | `#EFECE4` | Standard container tint |
| `--surface-container-high` | `#E9E6DE` | High container tint |
| `--surface-container-highest` | `#E1DDD3` | Highest container tint |
| `--on-surface` / `--on-background` | `#1C2228` | Deep charcoal-slate primary ink |
| `--on-surface-variant` | `#5B646D` | Secondary muted slate ink |
| `--outline` | `#6E7780` | Subtle outline / helper text |
| `--primary` | `#264653` | Deep Nordic slate-teal for primary CTAs, active chips, and corridor indicators |
| `--on-primary` | `#FAF8F3` | Text/icon on primary fill |
| `--primary-container` | `#E2ECEE` | Soft teal-mist container (e.g. Best Alternate callout) |
| `--on-primary-container` | `#1B343E` | Text on primary container |

### Semantic Verdict Triad

| Verdict State | CSS Class | Accent (`--verdict-color`) | Container (`--verdict-bg`) | On-Container (`--verdict-ink`) |
| :--- | :--- | :--- | :--- | :--- |
| **Safe** | `.state-safe` | `#2D6A4F` (Deep Pine-Sage) | `#E6F1EC` (Soft Frost-Sage) | `#1B4332` |
| **Tight** | `.state-tight` | `#C87D20` (Muted Warm Ochre) | `#FAF0DF` (Soft Parchment-Amber) | `#7A480B` |
| **Missed** | `.state-missed` | `#B33A3A` (Muted Rust-Brick) | `#F7E7E7` (Soft Blush-Clay) | `#6E1E1E` |

---

## 3. Typography

Three-voice editorial pairing (loaded via Google Fonts):
- **Display / Headlines:** `Wix Madefor Display` (600, 700)
- **Body / Labels:** `Radio Canada Big` (400, 500, 600)
- **Tabular Telemetry / Monospace:** `Spline Sans Mono` (500, 600) — used for train numbers, dates, visibility meters, delay ranges, and buffer deltas with `font-variant-numeric: tabular-nums`.

| Token | Family | Size | Weight | Line Height | Letter Spacing |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `--type-display-lg` | Wix Madefor Display | `48px` | `700` | `52px` | `-1px` |
| `--type-display-lg-mobile` | Wix Madefor Display | `32px` | `700` | `36px` | `-0.75px` |
| `--type-headline-lg` | Wix Madefor Display | `36px` | `700` | `42px` | `-0.75px` |
| `--type-headline-lg-mobile` | Wix Madefor Display | `28px` | `700` | `32px` | `-0.5px` |
| `--type-headline-md` | Wix Madefor Display | `24px` | `700` | `30px` | `-0.5px` |
| `--type-headline-sm` | Wix Madefor Display | `18px` | `600` | `24px` | `-0.25px` |
| `--type-body-lg` | Radio Canada Big | `16px` | `400` | `24px` | `0px` |
| `--type-body-md` | Radio Canada Big | `14px` | `400` | `20px` | `0px` |
| `--type-body-sm` | Radio Canada Big | `12px` | `400` | `18px` | `0.1px` |
| `--type-label-lg` | Radio Canada Big | `14px` | `600` | `20px` | `0.1px` |
| `--type-label-md` | Radio Canada Big | `12px` | `500` | `16px` | `0.2px` |
| `--type-label-sm` | Radio Canada Big | `12px` | `600` | `14px` | `0.6px` |
| `--type-mono-lg` | Spline Sans Mono | `22px` | `600` | `28px` | `-0.5px` |
| `--type-mono-md` | Spline Sans Mono | `14px` | `500` | `20px` | `0px` |
| `--type-mono-sm` | Spline Sans Mono | `12px` | `500` | `16px` | `0.2px` |

**Icons:** Phosphor Icons (`@phosphor-icons/web@2.1.1` regular 1.5px stroke) — no generic filled icons.

---

## 4. Layout, Spacing & Shapes

### Spacing (`8px` base grid, `4px` micro-steps)
- `--gutter-xs`: `4px`
- `--gutter-sm`: `8px`
- `--gutter-md`: `16px`
- `--gutter-lg`: `24px`
- `--gutter-xl`: `32px`
- `--section`: `40px`
- `--page-margin`: `20px`

### Border Radii
- `--radius-sm`: `6px` (fog density bars)
- `--radius-default`: `8px` (quick-select chips, primary/secondary buttons, step numbers)
- `--radius-md`: `12px` (inputs, verdict icon box)
- `--radius-lg`: `16px` (primary vellum glass consoles and bento cards)
- `--radius-xl`: `20px`
- `--radius-full`: `9999px` (corridor/confidence pills, mobile pinned summary pill, progress tracks)

### Responsive Architecture
- **Desktop (`min-width: 769px`, bounded at `1360px` max-width):** Asymmetric 12-column command-deck grid (`5` cols / ~`38%` left input console, `7` cols / ~`62%` right telemetry bento) with both input and verdict visible side by side, plus the 3-step "How it works" architectural rail below.
- **Mobile (`max-width: 768px`):** Zero-scroll single-column flow:
  - **Input View (default):** Compact header + vellum input console fits above the fold.
  - **Result View (`.show-result`):** Toggled immediately on "Check my connection" click with `window.scrollTo({ top: 0 })`. Hides input console and displays a pinned top summary pill (`train · date · buffer`) with an "Edit" button, the hero verdict card + depletion gauge, metric tiles, visibility signal strip, Best Alternate callout, and a collapsible `<details>` "How it works" accordion.

---

## 5. Elevation, Atmosphere & Motion

- **Frosted Vellum Glass (`.vellum-panel`):** `background: rgba(252, 250, 245, 0.78)`, `backdrop-filter: blur(18px)`, `border: 1px solid #DCD7CC`, `box-shadow: 0 10px 28px -12px rgba(28, 34, 40, 0.08), inset 0 1px 0 rgba(255, 255, 255, 0.85)`.
- **Frost Hairline (`.frost-hairline`):** Layered `135deg` ivory-mist highlight with `0 12px 30px -14px rgba(28, 34, 40, 0.1), inset 0 0 0 1px rgba(255, 255, 255, 0.65)`.
- **Drifting Fog Atmosphere:** Warm `#F4F1EA` base with radial morning-light gradients and GPU-composited `@keyframes` (`transform: translate3d(...)`) drifting mist bands behind the glass layers.
- **Motion Tokens:**
  - `--motion-state-change`: `120ms ease-out`
  - `--motion-surface-enter`: `260ms cubic-bezier(0.2, 0, 0, 1)`
  - `--motion-surface-exit`: `160ms cubic-bezier(0.3, 0, 1, 1)`
