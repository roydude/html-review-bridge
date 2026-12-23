<div align="center">
  <img src="./assets/symbol.png" alt="HTML Review Bridge Symbol" width="96" height="96" />
  <h1>HTML Review Bridge</h1>
  <p><strong>Stop explaining UI changes to AI in prose.</strong></p>
  <p>Point, comment, and hand off visual HTML feedback directly to your coding agent.</p>
  <p>
    Review prototypes in your everyday browser, drag or click to leave contextual comments,<br/>
    and send structured Markdown + cropped screenshots straight to Orca or any MCP agent.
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

**It's simple. Install, capture, and send.**
Stop typing out element locations, screen sizes, and context—HTML Review Bridge hands them straight to your AI agent for you.

1. **Install:** Run it quietly in your menu bar—keep using Chrome, Safari, Arc, or Edge as usual.
2. **Capture:** Press `⌘+Shift+A` (`Ctrl+Shift+A`), drag what needs changing, and leave a short note. Location, window dimensions, context crop, and offline OCR are attached automatically.
3. **Send:** Hand off to Orca, local MCP, or Copy/Export in one click—and keep the original crop in your Verify list until you check the fix yourself.

**Reviewing a local HTML file?** Drop it on the floating bar, or choose **Open With -> HTML Review Bridge** in Finder. It opens in a review window where you click an element to comment on it, with no browser extension or Screen Recording permission. The page reloads when your agent edits the file, and numbered pins stay on their elements so you can check each fix in place. Your default browser does not change.

## Installation & Quick Start

### 1. Download Prebuilt Installer (Recommended)

Download the latest binaries from [GitHub Releases (Latest)](https://github.com/roydude/html-review-bridge/releases/latest):

#### macOS (Apple Silicon `.dmg`)

1. Download `HTML-Review-Bridge-vX.Y.Z-mac-arm64.dmg`, open it, and drag **HTML Review Bridge.app** into `/Applications`.
2. **First launch (unsigned open-source build):** Release builds are currently ad-hoc signed rather than notarized with a paid Apple Developer ID. If macOS Gatekeeper warns that the app *"cannot be opened"* or *"is damaged"*, clear the quarantine attribute once in Terminal:
   ```bash
   xattr -cr "/Applications/HTML Review Bridge.app"
   ```
   Then launch **HTML Review Bridge** from `/Applications`.
3. **Grant Screen Recording permission (one-time):** Open **System Settings -> Privacy & Security -> Screen & System Audio Recording**, enable **HTML Review Bridge**, and restart the app.
   - **Updating from a previous version:** macOS binds ad-hoc permissions to each build's signature hash, so the toggle may still look ON while blocking captures after an update. Click **Settings -> 2. Screen Recording Permission -> Reset & Re-grant** (or run `tccutil reset ScreenCapture com.htmlreviewbridge.app`), toggle it ON again, and restart the app.

#### Windows (x64 `.exe`)

1. Download `HTML-Review-Bridge-Setup-X.Y.Z-win-x64.exe` and run the installer.
2. If Windows Defender SmartScreen warns about an unrecognized publisher, click **More info -> Run anyway**.
3. Launch **HTML Review Bridge** from the Start menu; it stays ready in the notification area.

### 2. Optional Chrome / Edge DOM Booster Extension

Screen Overlay mode works out of the box with zero browser setup. To add exact DOM element picking and scroll-tracking pins in Chrome or Edge:

1. Either download and unzip `HTML-Review-Bridge-Chrome-Extension-vX.Y.Z.zip` from [GitHub Releases](https://github.com/roydude/html-review-bridge/releases/latest), **or** open **Settings -> 3. Browser Precision Picker (Chrome · Edge)** inside the desktop app and click **Open Extension Folder**.
2. Visit `chrome://extensions` (or `edge://extensions`), turn on **Developer mode**, click **Load unpacked**, and select the extension folder.
3. To enable DOM precision mode on local `file://` HTML files, open the extension's **Details** and enable **Allow access to file URLs**.

### 3. Build from Source (Developers)

**Prerequisites:** Node.js `22+` and `pnpm` `10+`.

```bash
# 1. Clone and install dependencies
git clone https://github.com/roydude/html-review-bridge.git
cd html-review-bridge
pnpm install

# 2. Build all workspaces (core + mcp + extension + desktop)
pnpm build

# 3. Run typecheck and unit/integration tests
pnpm typecheck
pnpm test

# 4. Package macOS app and install to ~/Applications (or run dev mode via pnpm --filter @html-review-bridge/desktop dev)
pnpm install:mac
```

> **macOS local rebuild tip:** `package-mac.mjs` automatically signs with a `Developer ID Application` certificate, a local Keychain self-signed Code Signing certificate named `HTML Review Bridge Dev`, or `MAC_CODESIGN_IDENTITY` if present—preserving macOS Screen Recording permission across local rebuilds. Otherwise it falls back to ad-hoc signing (`-`).

## Works everywhere (2-Tier Hybrid Capture)

- **Screen Overlay Mode (Default — Zero Extension Required):** Press the global shortcut to capture a frozen transparent snapshot of the active display, drag an area, and save a **DPI-corrected context PNG + offline local OCR text** (Apple Vision on macOS / `Windows.Media.Ocr` on Windows). Works across local `.html` files, `localhost`, live web pages, PDFs, and slide decks.
- **Review Window (Local HTML files):** Opens the file inside the app and picks elements or areas directly, recording the same element anchors as DOM Boost Mode. Switch to **Use Page** (or press the shortcut) to operate tabs, buttons, and links.
- **DOM Boost Mode (Optional — Chrome/Edge MV3 Extension):** Load the lightweight Chrome/Edge extension once (and enable *"Allow access to file URLs"* for local `file://` files) to automatically upgrade the same shortcut to DOM precision mode. An isolated Closed Shadow DOM inspector captures exact elements, stable selectors, surrounding text quotes, and scroll-tracking pins—while preserving page scrolling and `Alt`/`Option` temporary passthrough.

## Precision anchoring & privacy-first exports

- **Session & Document Fingerprint:** Links optional local HTML files by relative path + SHA-256 hash so file changes are tracked automatically.
- **Screen + Local OCR (Always available):** Saves selection coordinates, Retina/DPI-adjusted context crops, and offline OCR snippets.
- **4-Tier Element Anchors (Review Window & DOM Boost Mode):** Records semantic IDs/stable attributes, CSS paths, W3C `TextQuoteSelector` surrounding text, and section/slide context. Canvas/SVG charts fall back cleanly to area comments.
- **Conservative Re-anchoring:** After an edit, ambiguous or heavily mutated targets are flagged as **Reconfirm** instead of silently attaching to the wrong element.
- **Clean, Safe Handoff:** Absolute paths are always stripped. Timestamped export folders are created under your chosen root folder and can be auto-cleaned once every referenced comment is resolved.

## AI agent integrations

1. **Copy & Export (Works with every AI tool):** Copy a single comment (with its screenshot path or clipboard image), copy the full Markdown summary, or export a self-contained folder (`review.md`, `review.json`, `images/*.png`) for Claude Code, Codex, Antigravity, Cursor, or ChatGPT.
2. **Built-in Local MCP Server (`stdio`, Zero Open Ports):** Exposes `list_review_sessions`, `get_review_comments`, `get_comment_capture` (returns PNG image blocks directly), and `resolve_comment`. Copy the ready-to-paste JSON snippet from **Settings → Local MCP Server**. Resolving a comment via MCP syncs back to the floating HUD in real time.
3. **One-Click Orca Delivery:** Pick an active **Orca** chat/terminal agent directly from the drawer's **Send** panel. If delivery fails, the bundle path is automatically copied to your clipboard as a fallback.

## Project structure

```text
html-review-bridge/
├── packages/core/       # Shared types, 4-tier anchoring & conservative re-anchor engine, path sanitizer, EN/KO Markdown & JSON exporter
├── packages/mcp/        # Local stdio-only MCP server (no open network ports; reads comments/PNGs & resolves items)
├── apps/desktop/        # Electron menu-bar app, per-display transparent overlay, HTML review window, offline OCR, Orca bridge, React HUD (EN/KO)
├── apps/extension/      # Optional Chrome/Edge Manifest V3 DOM Booster (Isolated World + Closed Shadow DOM)
├── fixtures/            # Synthetic sample HTML report & slide deck for local testing
├── docs/                # Product specs, UX & security docs, and interactive HTML design preview
└── assets/              # Brand symbol, hero banner, and demo GIF
```

## Security & Isolation

- **No open TCP ports:** Extension-to-desktop communication uses OS-verified **Native Messaging**, and MCP runs strictly over local **`stdio`**.
- **Zero DOM mutation:** The browser inspector runs in an Isolated World + Closed Shadow DOM and never alters your source HTML.
- **100% local by default:** Captures, local OCR, and review stores remain in local `userData` with zero telemetry or background uploads.
- **Explicit, previewed exports:** Nothing leaves your machine until you explicitly send or export, and absolute paths are always excluded.

## Language Support

- **Default:** English (`en`) across the desktop UI, menu bar, exported Markdown, and browser extension.
- **Korean (`ko`):** Switch anytime in **Settings → Language** (`English` / `한국어`) with instant live updates.
- Korean documentation is available in [README.ko.md](./README.ko.md) and [docs/README.md](./docs/README.md).

## Trademarks

The Claude, OpenAI, Antigravity, Cursor, and Grok logos belong to their respective owners. They only identify which agent a review is sent to and do not imply endorsement.
