# Changelog

All notable changes to **HTML Review Bridge** are documented in this file.

## [v1.0.0] - 2026-12-05

Initial public release of **HTML Review Bridge** — a local-first macOS & Windows menu-bar utility (plus optional Chrome/Edge DOM Booster) for leaving visual HTML review comments directly in your browser and handing them off to AI coding agents.

### Highlights

- **Ambient Browser Review (Zero Default App Switch):** Runs quietly in the macOS menu bar / Windows system tray. Press a customizable global shortcut (`⌘+Shift+A` / `Ctrl+Shift+A`) in any browser to freeze the active display, drag an area, and leave contextual feedback without ever touching your source HTML.
- **2-Tier Hybrid Capture & Offline Local OCR:**
  - **Screen Overlay Mode (Default):** Works everywhere—local `.html` files, `localhost`, web pages, PDFs, and decks—saving Retina/DPI-adjusted context crops plus fast offline OCR (pre-compiled Apple Vision on macOS, `Windows.Media.Ocr` on Windows).
  - **Optional Chrome/Edge DOM Booster (MV3):** Isolated World + Closed Shadow DOM inspector capturing stable selectors, W3C `TextQuoteSelector` context, section/slide headers, scroll-tracking pins, and conservative re-anchoring (flags ambiguous targets as `Reconfirm` instead of silently mis-attaching).
- **Compact Draggable Floating HUD:** Icon-only draggable pill bar with instant hover tooltips, collapsible comment drawer, capture-free quick text notes, single-item copy with screenshot path or clipboard image, and minimize-to-menu-bar.
- **Direct AI Agent Integrations:**
  - **One-Click Orca Handoff:** Automatically discovers live Orca chats and connected writable terminals (`term_*`) and dispatches timestamped review bundles (`review.md`, `review.json`, `images/*.png`).
  - **One-Click Claude Code Handoff:** Sends bundles directly to an existing `--resume` session or an explicit new conversation.
  - **Built-in Local `stdio` MCP Server:** Exposes `list_review_sessions`, `get_review_comments`, `get_comment_capture` (PNG image blocks), and `resolve_comment` with zero open network ports and live HUD sync.
- **Safe Export & Auto-Cleanup:** Strips absolute paths by default, writes timestamped bundles inside a user-configurable export root folder, auto-resolves delivered comments, and optionally cleans up managed export folders once resolved.
- **English Default + Live Korean Language Switcher:** Ships in English by default with instant live switching to Korean (`English` / `한국어`) in Settings across the HUD, menu bar, and exported Markdown.
