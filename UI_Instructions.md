# NoteTube AI — Lightweight Pixel-Art UI Refactor Guide

## Objective
Restyle the **NoteTube AI** web application into a clean, lightweight **8-bit pixel-art UI** with a **light background**.
Keep all existing functionality intact:
- YouTube URL input, sample loader (`Try sample`), and `Generate Notes` action
- Note format tabs (`Study Notes`, `Executive Brief`, `How-To Guide`, `Quick Highlights`)
- Model selector (`Gemini 4 Hydrogen (Balanced)`, `Gemini 3.8 Flash (Fast)`, `Gemini 3.5 Flash Lite (High Quota)`, `Gemini 4 Argon (Fast)`, `Gemini 4 Neon (Deep • Requires Paid Tier)`)
- Transcript-first extraction, automatic model fallback, recent notes sidebar/list (`RECENT NOTES`, `+ New`), `Saved (N)` counter, and `API Key Ready` indicator
- Generated note view including `TL;DR`, topic tags, `Copy Markdown`, `Download .md`, `Watch on YouTube`, `Overview`, `Key Points & Breakdown` (with timestamps), `Key Takeaways`, and interactive `Action Items` checkboxes

## Performance & Scope Constraints (Free Antigravity Friendly)
- **CSS-only pixel styling:** Do NOT add heavy sprite sheets, large raster images, HTML5 `<canvas>` animations, or extra third-party UI/animation libraries.
- **Zero backend/logic regressions:** Do NOT alter API routes, transcript fetching logic, model fallback order, markdown export, or saved-note storage behavior.
- **High legibility:** Pair pixel display typography with monospace/clean body text so multi-line study notes and technical breakdowns remain easy to read.

---

## Visual Design System

### 1. Color Palette (Light Retro)
- **Primary Page Background:** `#F4F1DE` (warm cream/parchment) with a subtle CSS dot-grid (`radial-gradient(#D5D0B8 1.5px, transparent 1.5px)` at `16px 16px` background-size).
- **Card & Panel Surface:** `#FFFFFF` (crisp white) for main note cards and `#FAF8F0` for secondary/inset containers.
- **Ink / Borders / Primary Text:** `#1D1E2C` (deep charcoal-ink).
- **Primary Accent (CTA & Active States):** `#E63946` (arcade coral-red) with `#FFFFFF` text.
- **Secondary Accents:**
  - `#457B9D` (pixel blue) for model/mode badges and secondary tags
  - `#2A9D8F` (mint green) for completed action items, positive status pills, or progress accents
  - `#E9C46A` (warm pixel gold) for optional highlight/priority badges

### 2. Pixel Borders & Hard Shadows
- Set `border-radius: 0px` globally on cards, buttons, inputs, select dropdowns, badges, checkboxes, and thumbnails.
- Use crisp `2px` or `3px solid #1D1E2C` borders around panels, inputs, and buttons.
- Use hard offset shadows instead of soft blurs:
  - Cards & containers: `box-shadow: 4px 4px 0px #1D1E2C;`
  - Buttons: `box-shadow: 4px 4px 0px #1D1E2C;`
  - Pressed (`:active`) buttons: `transform: translate(3px, 3px); box-shadow: 1px 1px 0px #1D1E2C;`

### 3. Typography
Load Google Fonts in the root HTML/CSS:
- Display / Pixel Headers / Buttons / Badges: `'Silkscreen', monospace` (or `'Press Start 2P', monospace` for short brand/button labels)
- Body Copy / Bullet Lists / Timestamps / Notes: `'Space Mono', monospace`

---

## Component-by-Component Instructions

1. **Top Header & Status Pills**
   - Render `NoteTube AI`, model/version badge, `Saved (N)`, and `API Key Ready` as sharp-cornered pixel boxes (`border: 2px solid #1D1E2C`, `border-radius: 0`).
   - Keep header items aligned cleanly without awkward wrapping on desktop or mobile viewports.

2. **Recent Notes Panel (`RECENT NOTES` & `+ New`)**
   - Style as a pixel card with `#FAF8F0` or `#FFFFFF` surface, `3px solid #1D1E2C` border, and `4px 4px 0px #1D1E2C` shadow.
   - Style `+ New` as a tactile pixel button (`2px` border, hard shadow, press offset on `:active`).
   - Highlight the active/selected recent note with a `#1D1E2C` border or `#E63946` / `#457B9D` accent indicator.

3. **URL Input, Sample Button & Primary CTA (`Generate Notes`)**
   - Style the YouTube URL text input and `Try sample` control with sharp `0px` corners and `2px–3px solid #1D1E2C` borders.
   - Style `Generate Notes` as a bold pixel button in `#E63946` with white `'Silkscreen'` text and physical press feedback (`translate(3px, 3px)` on active click).

4. **Format Tabs & Model Dropdown**
   - Format tabs (`Study Notes`, `Executive Brief`, `How-To Guide`, `Quick Highlights`): render as square pixel tabs (`border-radius: 0`, `2px solid #1D1E2C`). Active tab uses `#E63946` (or `#1D1E2C`) fill with `#FFFFFF` text; inactive tabs use `#FFFFFF` fill with `#1D1E2C` text.
   - Model `<select>`: render with `border-radius: 0`, `2px–3px solid #1D1E2C`, and `#FFFFFF` background so all options remain readable.

5. **Generated Notes Card & Action Controls**
   - Wrap the generated notes area in a crisp `#FFFFFF` pixel card (`3px solid #1D1E2C`, `4px 4px 0px #1D1E2C` shadow).
   - Keep `Copy Markdown`, `Download .md`, and `Watch on YouTube` styled as compact pixel buttons/links with sharp corners.
   - Style timestamps (e.g., `00:51`, `01:56`) and topic tags as crisp bordered pixel badges (`border: 2px solid #1D1E2C`, `border-radius: 0`).

6. **Action Items Checkboxes**
   - Replace default browser checkboxes with `18px x 18px` square pixel checkboxes (`border: 2px solid #1D1E2C`, `border-radius: 0`).
   - When checked, fill with `#2A9D8F` (or `#1D1E2C`) with a crisp checkmark and optionally strike through completed task titles.

---

## Reference CSS Snippet
```css
@import url('[https://fonts.googleapis.com/css2?family=Silkscreen:wght@400;700&family=Space+Mono:ital,wght@0,400;0,700;1,400&display=swap](https://fonts.googleapis.com/css2?family=Silkscreen:wght@400;700&family=Space+Mono:ital,wght@0,400;0,700;1,400&display=swap)');

:root {
  --pixel-bg: #f4f1de;
  --pixel-dot: #d5d0b8;
  --pixel-surface: #ffffff;
  --pixel-surface-alt: #faf8f0;
  --pixel-ink: #1d1e2c;
  --pixel-accent: #e63946;
  --pixel-accent-hover: #d62839;
  --pixel-blue: #457b9d;
  --pixel-mint: #2a9d8f;
  --pixel-shadow: 4px 4px 0px #1d1e2c;
}

* {
  box-sizing: border-box;
  border-radius: 0px;
}

body {
  margin: 0;
  background-color: var(--pixel-bg);
  background-image: radial-gradient(var(--pixel-dot) 1.5px, transparent 1.5px);
  background-size: 16px 16px;
  color: var(--pixel-ink);
  font-family: 'Space Mono', monospace;
}

h1, h2, h3, h4, .pixel-heading, button, select {
  font-family: 'Silkscreen', monospace;
}

.pixel-panel {
  background-color: var(--pixel-surface);
  border: 3px solid var(--pixel-ink);
  box-shadow: var(--pixel-shadow);
}

.pixel-panel-alt {
  background-color: var(--pixel-surface-alt);
  border: 2px solid var(--pixel-ink);
  box-shadow: 3px 3px 0px var(--pixel-ink);
}

.pixel-btn {
  background-color: var(--pixel-accent);
  color: #ffffff;
  border: 2px solid var(--pixel-ink);
  box-shadow: var(--pixel-shadow);
  cursor: pointer;
  transition: transform 0.06s steps(2), box-shadow 0.06s steps(2), background-color 0.1s steps(2);
}

.pixel-btn:hover:not(:disabled) {
  background-color: var(--pixel-accent-hover);
}

.pixel-btn:active:not(:disabled) {
  transform: translate(3px, 3px);
  box-shadow: 1px 1px 0px var(--pixel-ink);
}

.pixel-btn-secondary {
  background-color: var(--pixel-surface);
  color: var(--pixel-ink);
  border: 2px solid var(--pixel-ink);
  box-shadow: 3px 3px 0px var(--pixel-ink);
  cursor: pointer;
  transition: transform 0.06s steps(2), box-shadow 0.06s steps(2), background-color 0.1s steps(2);
}

.pixel-btn-secondary:hover:not(:disabled) {
  background-color: var(--pixel-surface-alt);
}

.pixel-btn-secondary:active:not(:disabled) {
  transform: translate(2px, 2px);
  box-shadow: 1px 1px 0px var(--pixel-ink);
}

.pixel-input,
.pixel-select {
  background-color: var(--pixel-surface);
  color: var(--pixel-ink);
  border: 2px solid var(--pixel-ink);
  box-shadow: inset 2px 2px 0px rgba(29, 30, 44, 0.12);
  font-family: 'Space Mono', monospace;
}

.pixel-badge {
  display: inline-flex;
  align-items: center;
  border: 2px solid var(--pixel-ink);
  background-color: var(--pixel-surface-alt);
  color: var(--pixel-ink);
  font-family: 'Silkscreen', monospace;
  font-size: 0.75rem;
  padding: 2px 6px;
}

