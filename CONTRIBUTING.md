# Contributing to HTML Review Bridge

Thank you for your interest in contributing to **HTML Review Bridge**. This document defines the branching model, pull request workflow, and quality standards used across this repository.

## Branch Strategy (Lightweight Git Flow)

This repository uses a lightweight **Git Flow** model with two permanent branches and short-lived working branches created on demand:

| Branch | Lifetime | Purpose | Merges Into |
| :--- | :--- | :--- | :--- |
| `master` | Permanent | Production-ready released code. Every release tag (`vX.Y.Z`) points here. | — |
| `develop` | Permanent | Default integration branch for upcoming changes and features. | `master` (at release) |
| `feat/<slug>` | Short-lived | New features (branched from `develop`). | `develop` |
| `fix/<slug>` | Short-lived | Bug fixes and UX polish for the next release (branched from `develop`). | `develop` |
| `chore/<slug>`, `docs/<slug>`, `refactor/<slug>` | Short-lived | Tooling, documentation, or internal refactoring (branched from `develop`). | `develop` |
| `release/vX.Y.Z` | On-demand | Optional stabilization and version-bump branch before a release (branched from `develop`). | `master` and `develop` |
| `hotfix/<slug>` | On-demand | Urgent fix for a published release (branched from `master`). | `master` and `develop` |

> Merged PR branches are deleted automatically by GitHub (`delete_branch_on_merge`). Run `git fetch --prune` locally to clear stale remote tracking references.

### Typical Feature / Fix Flow

```bash
git checkout develop
git pull --ff-only origin develop
git checkout -b feat/your-feature-name

# Make changes, run verification, commit, and push
git push -u origin feat/your-feature-name
```

Open a Pull Request targeting **`develop`**. The `CI` workflow (`.github/workflows/ci.yml`) automatically runs build, typecheck, and test verification on every PR to `develop` and `master`.

### Urgent Hotfix Flow

```bash
git checkout master
git pull --ff-only origin master
git checkout -b hotfix/your-urgent-fix

# Fix, verify, bump patch version, open PR -> master
# After merging to master and tagging vX.Y.Z, sync master back into develop:
git checkout develop
git pull --ff-only origin develop
git merge origin/master
git push origin develop
```

### Release Flow

1. Ensure `develop` is green in CI and ready to ship.
2. Bump the version across all workspace packages/manifests and update `CHANGELOG.md` (either on `develop` or a `release/vX.Y.Z` branch).
3. Merge into `master` via Pull Request (and back into `develop` if using `release/vX.Y.Z`).
4. Tag `master` with `vX.Y.Z` and push the tag. Pushing a `v*` tag triggers `.github/workflows/release.yml`, which builds and attaches the macOS `.dmg`, Windows `.exe`, and Chrome Extension `.zip` installers to the GitHub Release.

## Commit Messages

Follow Conventional Commits:

- `feat(scope): short summary`
- `fix(scope): short summary`
- `chore(scope): short summary`
- `docs: short summary`
- `refactor(scope): short summary`

Common scopes: `desktop`, `core`, `mcp`, `extension`, `ci`.

## Local Verification Checklist

Run the full check suite before opening a PR:

```bash
pnpm build
pnpm typecheck
pnpm test
ELECTRON_SKIP_BINARY_DOWNLOAD=1 pnpm install --frozen-lockfile
```

On macOS, you can also package and locally install the desktop app to verify end-to-end behavior:

```bash
node apps/desktop/scripts/package-mac.mjs --install
```

## Code, Copy, and Privacy Guidelines

- **Public repository hygiene:** Never commit personal data, local screenshots, private URLs, or internal project names. Keep all fixtures and tests strictly synthetic.
- **Bilingual UI parity:** The default UI language is English (`en`), with live Korean (`ko`) switching in `apps/desktop/src/renderer/i18n.ts`. Update both locales whenever adding or modifying user-facing copy.
- **Terminology (Korean):** Use `코멘트` (not `주석`) and `상단 메뉴 바` (not `트레이`).
- **Clean typography:** Do not use decorative emojis in UI copy, code comments, documentation, or changelogs.
