---
description: Repository architecture, mandatory Git Flow branching rules, release checklist, and quality guardrails for AI coding agents working on HTML Review Bridge.
---

# AGENTS.md — HTML Review Bridge

This repository (`roydude/html-review-bridge`) is a **public** open-source monorepo. Every coding agent (Antigravity, Codex, Claude Code, etc.) working in this repository must follow the guidelines below.

## Workspace Layout

- `packages/core` (`@html-review-bridge/core`) — Shared types, review bundle serialization, and Markdown/JSON exporters.
- `packages/mcp` (`@html-review-bridge/mcp`) — Local `stdio` MCP server exposing review sessions, comments, captures, and status updates.
- `apps/desktop` (`@html-review-bridge/desktop`) — Electron desktop app (menu bar / system tray, Floating HUD & right-edge side-dock, screen capture overlay, HTML review window, OCR/window-info native helpers, Orca handoff).
- `apps/extension` (`@html-review-bridge/extension`) — Optional Chrome/Edge MV3 DOM Booster extension.

## Mandatory Git Flow Branching Rules

This repo follows a **lightweight Git Flow** strategy:

1. **Permanent branches:**
   - `master` — Released production code only. Never commit or merge unverified/in-progress feature work directly to `master`.
   - `develop` — Ongoing integration branch. All regular feature, bug-fix, refactor, chore, and docs PRs branch from `develop` and target `develop`.
2. **Normal work (`feat/*`, `fix/*`, `chore/*`, `docs/*`, `refactor/*`):**
   - Start from an up-to-date `develop`:
     ```bash
     git fetch --prune
     git checkout develop
     git pull --ff-only origin develop
     git checkout -b feat/<short-slug>   # or fix/, chore/, docs/, refactor/
     ```
   - Open a PR with `--base develop` (NOT `master`).
   - GitHub automatically deletes merged PR branches (`delete_branch_on_merge: true`). After merge, sync local `develop` and run `git fetch --prune`.
3. **Releases (`develop` -> `master`, optional `release/vX.Y.Z`):**
   - Only create a `release/vX.Y.Z` branch when release stabilization is needed; otherwise bump versions/changelog on a branch merged into `develop`, then open a release PR from `develop` -> `master`.
   - After merging to `master`, sync local `master`, create an annotated tag `vX.Y.Z` on `master`, push the tag, and publish the GitHub Release.
   - If a `release/vX.Y.Z` branch was used, merge `master` back into `develop` so version bumps and changelog updates stay aligned.
4. **Urgent production hotfixes (`hotfix/*`):**
   - Create `hotfix/<short-slug>` only when an urgent fix must ship directly from the released `master` state without pulling in pending `develop` changes.
   - Branch from `master`, open a PR targeting `master`, tag the patch release `vX.Y.Z`, and **immediately merge `master` back into `develop`** so the fix is not lost.

## Required Verification Before Every PR

Run all checks and confirm exit code `0` before pushing or opening a PR:

```bash
pnpm build
pnpm typecheck
pnpm test
ELECTRON_SKIP_BINARY_DOWNLOAD=1 pnpm install --frozen-lockfile
```

### Local macOS App Reinstall (when modifying `apps/desktop`)

```bash
(pkill -f "HTML Review Bridge.app" || true) && sleep 0.5 && node apps/desktop/scripts/package-mac.mjs --install && open -a "$HOME/Applications/HTML Review Bridge.app"
```

## Version Bump Checklist (Releases & Patch Hotfixes)

When bumping version `X.Y.Z`, update **all 9 files** plus `CHANGELOG.md`, then verify zero stale version strings remain:

1. `package.json`
2. `packages/core/package.json`
3. `packages/mcp/package.json`
4. `packages/mcp/src/server.ts`
5. `apps/desktop/package.json`
6. `apps/desktop/scripts/package-mac.mjs` (`version` and `CFBundleShortVersionString`)
7. `apps/desktop/src/main/native-bridge.ts` (`pong` payload `version`)
8. `apps/extension/package.json`
9. `apps/extension/manifest.json`
10. `CHANGELOG.md`

## Repository Invariants & Guardrails

- **Public repo privacy:** `blog/` and `screenshot/` are gitignored for local artifacts—never force-add them or delete user files inside them. Keep all test fixtures (`fixtures/`, `test/`) 100% synthetic (e.g., `acme-web`, `acme-chat`).
- **i18n parity:** Default language is English (`en`) with live Korean (`ko`) switching in `apps/desktop/src/renderer/i18n.ts`. Add both `en` and `ko` entries for any new UI text.
- **Korean UI terminology:** Always use `코멘트` (never `주석`) and `상단 메뉴 바` (never `트레이`).
- **No decorative emojis:** Never add decorative emojis to UI text, code, docs, PR descriptions, or `CHANGELOG.md`.
- **Release CI symlink preservation:** In `.github/workflows/release.yml`, keep `--config.side-effects-cache=false` and do **not** enable `cache: pnpm` on `build-macos` or `build-windows`, or cached pnpm side effects will break `Electron.app` framework symlinks during macOS `codesign`.
