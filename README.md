<div align="center">
  <img src="./assets/symbol.png" alt="HTML Review Bridge Symbol" width="96" height="96" />
  <h1>HTML Review Bridge</h1>
  <p><strong>Stop explaining UI changes to AI in prose.</strong></p>
  <p>Point, comment, and hand off visual HTML feedback directly to your coding agent.</p>
  <p>
    Review prototypes in your everyday browser, drag or click to leave contextual comments,<br/>
    and send structured Markdown + cropped screenshots straight to Claude Code, Orca, or any MCP agent.
  </p>
  <p>
    <code>macOS &amp; Windows</code> · <code>Local-First</code> · <code>Zero DOM Mutation</code> · <code>Local stdio MCP</code> · <code>English &amp; Korean UI</code>
  </p>
  <p>
    <strong>Language:</strong> English · <a href="./README.ko.md">한국어</a>
  </p>
</div>

<p align="center">
  <img src="./assets/hero-banner.png" alt="HTML Review Bridge Overview" width="100%" />
</p>

## See it in action

<p align="center">
  <img src="./assets/demo.gif" alt="HTML Review Bridge Demo" width="100%" />
</p>

<p align="center">
  Hit <code>⌘+Shift+A</code> (Windows: <code>Ctrl+Shift+A</code>) in any browser to leave comments, then deliver <code>review.md</code>, <code>review.json</code>, and context-cropped PNGs in one click.
  <br />
  <a href="./docs/design-preview.html">Open Interactive Design Preview (HTML)</a> · <a href="./docs/README.md">Architecture &amp; Planning Docs (Korean)</a>
</p>

---

## How it works

1. **Stay in your browser:** HTML Review Bridge runs quietly in your menu bar / system tray. You never need to switch your default HTML app or open a separate viewer—keep using Chrome, Safari, Arc, or Edge.
2. **Capture with one shortcut:** Press your global shortcut (default `⌘+Shift+A` / `Ctrl+Shift+A`) to bring up a transparent capture overlay. Drag a region or click to add a comment, then return immediately to your page. Your original HTML file is never modified.
3. **Review in a compact floating HUD:** Manage open comments from a draggable icon pill and collapsible drawer, add quick capture-free notes, copy a single item with its screenshot path, or switch between **English (default)** and **Korean** in Settings.
4. **Hand off to any AI agent:** Send a full review bundle directly to **Orca** or **Claude Code** in one click, let agents pull comments and screenshots live via the built-in **local `stdio` MCP server**, or copy/export a folder or ZIP bundle for any chat tool.

## Works everywhere (2-Tier Hybrid Capture)

- **Screen Overlay Mode (Default — Zero Extension Required):** Press the global shortcut to capture a frozen transparent snapshot of the active display, drag an area, and save a **DPI-corrected context PNG + offline local OCR text** (Apple Vision on macOS / `Windows.Media.Ocr` on Windows). Works across local `.html` files, `localhost`, live web pages, PDFs, and slide decks.
- **DOM Boost Mode (Optional — Chrome/Edge MV3 Extension):** Load the lightweight Chrome/Edge extension once (and enable *"Allow access to file URLs"* for local `file://` files) to automatically upgrade the same shortcut to DOM precision mode. An isolated Closed Shadow DOM inspector captures exact elements, stable selectors, surrounding text quotes, and scroll-tracking pins—while preserving page scrolling and `Alt`/`Option` temporary passthrough.

## Precision anchoring & privacy-first exports

- **Session & Document Fingerprint:** Links optional local HTML files by relative path + SHA-256 hash so file changes are tracked automatically.
- **Screen + Local OCR (Always available):** Saves selection coordinates, Retina/DPI-adjusted context crops, and offline OCR snippets.
- **4-Tier Element Anchors (DOM Boost Mode):** Records semantic IDs/stable attributes, CSS paths, W3C `TextQuoteSelector` surrounding text, and section/slide context. Canvas/SVG charts fall back cleanly to area comments.
- **Conservative Re-anchoring:** After an edit, ambiguous or heavily mutated targets are flagged as **Reconfirm** instead of silently attaching to the wrong element.
- **Clean, Safe Handoff:** Absolute paths are stripped by default. Timestamped export folders are created under your chosen root folder and can be auto-cleaned once every referenced comment is resolved.

## AI agent integrations

1. **Copy & Export (Works with every AI tool):** Copy a single comment (with its screenshot path or clipboard image), copy the full Markdown summary, or export a self-contained folder / ZIP (`review.md`, `review.json`, `images/*.png`) for Claude Code, Codex, Antigravity, Cursor, or ChatGPT.
2. **Built-in Local MCP Server (`stdio`, Zero Open Ports):** Exposes `list_review_sessions`, `get_review_comments`, `get_comment_capture` (returns PNG image blocks directly), and `resolve_comment`. Copy the ready-to-paste JSON snippet from **Settings → Local MCP Server**. Resolving a comment via MCP syncs back to the floating HUD in real time.
3. **One-Click Orca & Claude Code Delivery:** Pick an active **Orca** chat/terminal agent or a **Claude Code** workspace (`--resume` or explicit new conversation) directly from the drawer's **Send** panel. If delivery fails, the bundle path is automatically copied to your clipboard as a fallback.

## Project structure

```text
html-review-bridge/
├── packages/core/       # Shared types, 4-tier anchoring & conservative re-anchor engine, path sanitizer, EN/KO Markdown & JSON exporter
├── packages/mcp/        # Local stdio-only MCP server (no open network ports; reads comments/PNGs & resolves items)
├── apps/desktop/        # Electron menu-bar app, per-display transparent overlay, offline OCR, Orca/Claude bridge, React HUD (EN/KO)
├── apps/extension/      # Optional Chrome/Edge Manifest V3 DOM Booster (Isolated World + Closed Shadow DOM)
├── fixtures/            # Synthetic sample HTML report & slide deck for local testing
├── docs/                # Product specs, UX & security docs, and interactive HTML design preview
└── assets/              # Brand symbol, hero banner, and demo GIF
```

## Installation & Quick Start

### End-User Install (GitHub Releases)

- Download the installer for your OS from [GitHub Releases](https://github.com/roydude/html-review-bridge/releases) (macOS `.dmg`, Windows `.exe`, and optional Chrome/Edge extension `.zip`).
- Pushing a version tag (e.g., `v0.1.0`) triggers `.github/workflows/release.yml` to build and publish release artifacts automatically.

### Build from Source & Local macOS Install

```bash
# 1. Install dependencies
pnpm install

# 2. Build all workspaces (core + mcp + extension + desktop)
pnpm build

# 3. Run typecheck and unit/integration tests
pnpm typecheck
pnpm test

# 4. Package macOS app and install to ~/Applications
pnpm install:mac
```

### Load the Optional Chrome/Edge DOM Booster

1. Open **Settings → 3. Browser Precision Picker (Chrome · Edge)** inside the app and click **Open Extension Folder** (or run `pnpm build:extension` and locate `apps/extension/dist`).
2. Visit `chrome://extensions` (or `edge://extensions`), enable **Developer mode**, click **Load unpacked**, and select the opened extension folder.
3. To use DOM precision mode on local `file://` HTML files, open the extension details and toggle **Allow access to file URLs**.

## Security & Isolation

- **No open TCP ports:** Extension-to-desktop communication uses OS-verified **Native Messaging**, and MCP runs strictly over local **`stdio`**.
- **Zero DOM mutation:** The browser inspector runs in an Isolated World + Closed Shadow DOM and never alters your source HTML.
- **100% local by default:** Captures, local OCR, and review stores remain in local `userData` with zero telemetry or background uploads.
- **Explicit, previewed exports:** Nothing leaves your machine until you explicitly send or export, with absolute paths excluded by default.

## Language Support

- **Default:** English (`en`) across the desktop UI, menu bar, exported Markdown, and browser extension.
- **Korean (`ko`):** Switch anytime in **Settings → Language** (`English` / `한국어`) with instant live updates.
- Korean documentation is available in [README.ko.md](./README.ko.md) and [docs/README.md](./docs/README.md).
