# Changelog

All notable changes to **HTML Review Bridge** are documented in this file.

## [v1.1.5] - 2026-12-23

A clearer response when you drag a file onto the bar.

### Improvements & Fixes

- **Dropping a File on the Bar:** The bar now turns into a small window with a pen instead of showing a message, a blue outline, and button tooltips. Drop an HTML file and the window grows out of the bar as the review window opens. Other file types make it shake and go back.
- **Drops Without Moving the Cursor:** A file released right after the bar changed, without moving the cursor again, could be ignored. It now opens.

## [v1.1.4] - 2026-12-23

A review window for local HTML files, launch at login, faster screen comments with multiple capture areas, and a simpler delivery panel.

### Highlights

- **HTML Review Window:** Open a local HTML file in the app, then click an element or drag an area to comment on it. Numbered pins stay on the commented element, and the page reloads by itself when an agent edits the file. It needs neither the browser extension nor the Screen Recording permission.
- **Ways to Open a File:** Drop an HTML file on the floating bar or menu bar icon, use **Open HTML**, or choose the app from **Open With** in Finder. Your default browser does not change.
- **Verify on the Page:** Comments that were sent show amber pins. Open one to compare the fix and mark it verified.

### Improvements & Fixes

- **Launch at Login:** The app now starts automatically after you restart your computer and sign in, with an On/Off control in Settings. The choice is kept across app updates, and an item turned off in macOS Login Items or Windows Startup Apps stays off.
- **Faster Screen Comments:** Comments are saved and the overlay closes before OCR runs. Recognized text is added to the capture afterwards.
- **Multiple Capture Areas:** One comment can include several numbered areas, shown in the drawer, lightbox, and exported Markdown and JSON.
- **Page Context:** On macOS, captures look up the active browser tab when available and link existing local HTML files. Credentials, query strings, fragments, and absolute home paths are always removed.
- **macOS Screen Recording Registration:** The app registers itself in the Screen Recording list before System Settings opens, so it appears there right after Reset & Re-grant.
- **Orca Target Selector:** Replaced the native select, which could fail to open inside the floating HUD, with a custom dropdown that supports keyboard navigation. Agents now show their logo and a chat or terminal icon.
- **Delivery Without Orca:** The panel starts on **Copy & Save** when no Orca agent is available.
- **More Reliable Re-matching:** The review window and the browser extension share one matching engine, which now handles utility class names and long documents.

### Removed

- **Comment Categories:** The Copy, Layout, Data, and Question buttons, and the `tag` field in `review.json` and MCP responses.
- **Delivery Options:** One-click Claude Code delivery, ZIP export, and the after-delivery choice. Sent comments always move to Verify. Folder export and Copy All remain.
- **Absolute Path Checkbox:** Exports always leave out absolute paths.

## [v1.1.3] - 2026-12-16

Reliability and onboarding release adding macOS Screen Recording permission recovery, a lightweight telemetry-free update checker, and clearer installation docs.

### Improvements & Fixes

- **macOS Screen Recording Permission Recovery:** Detects missing or stale macOS Screen Recording permissions during capture and guides users directly to re-enable access without silent blank captures.
- **Built-in GitHub Releases Update Check:** Adds a lightweight, telemetry-free update check against public GitHub Releases (`checkForAppUpdate`) with direct OS-matched installer links (`.dmg` / `.exe`) in Settings.
- **Clearer macOS Install & Gatekeeper Guide:** Updated English and Korean READMEs with clearer installation steps for unsigned macOS builds.

## [v1.1.2] - 2026-12-15

Hotfix release resolving Orca terminal handoff failures when launched as a standalone desktop app.

### Fixes

- **Orca Terminal Handoff Without `ORCA_TERMINAL_HANDLE`:** Switched terminal agent delivery in `apps/desktop` from `orca orchestration send` (which requires a calling Orca terminal context and failed with `no_active_sender_terminal` when launched outside Orca) to `orca terminal send --terminal <handle> --text <prompt> --enter --json`.
- **Structured Orca CLI Error Mapping:** Parses JSON errors returned on stdout by Orca CLI (`agent_prompt_blocked`, `terminal_handle_stale`, etc.) and presents concise localized English/Korean guidance instead of dumping raw CLI invocation arguments.

## [v1.1.1] - 2026-12-08

Hotfix release improving multi-display responsiveness and side-docked HUD ergonomics.

### Fixes & Polish

- **Automatic Display & Resolution Repositioning:** Listening to `display-metrics-changed`, `display-added`, and `display-removed` events now automatically snaps the right-edge docked HUD flush to the updated display edge and proportionally clamps/repositions the floating HUD inside the new work area when switching monitors or changing resolution.
- **Full-Height Side-Docked Send Panel:** The Send panel inside tall side-docked drawers now stretches vertically as a full-height flex layout—expanding the Markdown preview and Additional Instructions textarea to fill available height and pinning the `Back` / `Send` footer cleanly to the bottom.
- **Orca Terminal Discovery Hint:** Added an info icon tooltip next to the Orca agent selector explaining that only terminals currently running an active agent are listed (`EN` / `KO`).
- **Streamlined Collapsed Dock Tab:** Removed the redundant expand chevron button from the collapsed right-edge dock tab so it mirrors the exact three primary actions of the floating pill (`Capture`, `Comments`, `Minimize`).

## [v1.1.0] - 2026-12-06

Verification-first visual QA workflow and major Floating HUD & composer ergonomics upgrade, directly shaped by Product Hunt community and dogfooding feedback.

### Highlights

- **Verification-First Lifecycle (`Open → Verify → Resolved`):** Delivering or copying comments now moves them into a **Verify (`sent`)** queue by default instead of immediately closing them. Sent comments are excluded from the next batch export (no duplicate handoffs) while staying pinned in the drawer—with their original crop and window dimensions—until you inspect the fix and cross them off yourself. Auto-cleanup waits until human resolution.
- **Original Crop Thumbnails & Lightbox Compare:** Every open/verify card displays its original cropped screenshot (with coral selection overlay) right inside the drawer. Click to expand full-size for side-by-side comparison and cross off directly from the lightbox.
- **Captured Window/Viewport Dimensions Badge:** Captures and displays the frontmost window/viewport width × height (e.g. `1280×840`) via a pre-compiled native CoreGraphics helper on macOS (zero Accessibility permission needed) and DOM viewport geometry, so you can re-check responsive bugs at the exact same window width.
- **Gesture-Driven Right-Edge Side-Dock ↔ Free Floating Mode:** Drag the floating pill flush to the right screen edge to snap-dock; slide the docked handle vertically up/down along the edge or pull it outward to pop back into free-floating mode, with click-through transparent padding so shadows and tooltips never clip. Minimizing (`-`) still tucks cleanly into the top menu bar.
- **Enter-to-Submit & Smooth Motion:** Pressing `Enter` submits comments immediately (`Shift+Enter` for newline, with full Korean IME composition support), configurable in **Settings → Comment Submit Key** (`Enter` vs `⌘/Ctrl+Enter`), paired with smooth spring animations across the drawer, composers, and popovers.
- **Inline Comment Editing & Reference Image Paste/Upload:** Edit any comment's text, tag, or attachments inline (`Pencil`), and paste clipboard images (`⌘V` / `Ctrl+V`) or upload reference photos across all composers.
- **Draggable Capture Popover:** Grab the top handle bar of the screen-capture comment popover to move it out of the way of whatever you're inspecting.
- **Streamlined Toolbar & Official-Icon Delivery Panel:**
  - Far-left `RefreshCw` button starts a fresh session; far-right accented `MessageSquarePlus` button lets you drop capture-free comments immediately.
  - Delivery tabs feature the official Orca & Claude brand icons (plus Copy & Save) with instant hover tooltips, custom-padded agent dropdown remembering the last selected Orca terminal/chat by default, right-aligned tooltips on `After delivery`, and an optional **Additional Instructions** textarea wired into Orca, Claude Code, and `review.md`.
- **MCP `mark_ready_for_verify` Tool:** Agents connected over local `stdio` MCP can flag items ready for human visual verification with a concise `agentNote` shown on the card, plus English-default MCP tool responses.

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
