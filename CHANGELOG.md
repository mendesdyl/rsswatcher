# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project uses [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [1.0.0] - 2026-12-21

### Added
- Redesigned UI: sticky header with tab switcher, feed cards with Name, URL and Keywords on one level row, a floating save bar, toasts, and an Appearance menu
- Dark mode that follows the operating system (or set Light/Dark manually)
- Optional feed name, shown on the Status and History tabs (falls back to the feed's own title, then its URL)
- History records feed Checks. Repeated Checks with the same result share one line with a count; views for Notifications, Activity and Everything; filter by feed and search titles; hover a feed name for its URL, click to filter
- History records whether ntfy accepted each notification (`failed` items are shown)
- `RSS_WATCHER_NTFY_SERVER_ADDRESS`, `RSS_WATCHER_DEFAULT_TOPIC` and `RSS_WATCHER_CHECK_INTERVAL_MINUTES` environment overrides
- Send a test notification from Settings
- `RSS_WATCHER_SESSION_HOURS` sets how long an OIDC sign-in lasts
- A notice with a Sign in button when the OIDC session ends while the page is open
- A tooltip explaining how Keywords match while you type in a feed's Keywords box
- The release workflow also publishes images to Docker Hub when `DOCKERHUB_USERNAME` and `DOCKERHUB_TOKEN` secrets are set

### Changed
- OIDC sessions last 4 hours by default (was 12)
- Settings set by environment variables are disabled in the UI and marked Environment
- The test notification endpoint returns an error when ntfy rejects the message
- The client build now type-checks

### Fixed
- Sign out did nothing: invisible toast containers covered the menu, and much of the page, and took the clicks
- OIDC logout sends `id_token_hint`, which Authentik 2026.5+ requires to return to the app
- Sign out no longer waits up to 30 seconds when the identity provider is unreachable
- Unknown `/auth/*` paths no longer serve the UI shell without signing in

## [0.1.0] - 2026-12-20

First release of this fork, on top of upstream `ablomer/rsswatcher` at 883bd28.

### Added
- Tests and CI: Vitest unit, API and component tests; lint/build/test workflow on pull requests and `main`
- ntfy Credentials: bearer token or username + password for protected ntfy servers, write-only secrets, environment overrides
- `*` keyword matches every item; keyword hints and a warning for feeds with no keywords
- Baseline: the first successful fetch of a new feed marks its items Seen and sends nothing
- Effective Topic shown for each feed
- Access Modes: opt-in basic auth and opt-in OIDC; unauthenticated `/healthz`
- Release workflow: multi-arch images on GHCR and GitHub Releases on `v*` tags

### Changed
- Publish to ntfy as JSON so UTF-8 titles (accents, emoji) survive
- Open CORS removed; opt-in exact origins via `RSS_WATCHER_CORS_ORIGINS`
- Container runs as the non-root `node` user

### Fixed
- Items without a guid are deduped by link instead of re-notifying every check
- A trailing slash on the ntfy server address no longer breaks publishing
- `POST /api/config` validates its body

[Unreleased]: https://github.com/mendesdyl/rsswatcher/compare/v1.0.0...HEAD
[1.0.0]: https://github.com/mendesdyl/rsswatcher/compare/v0.1.0...v1.0.0
[0.1.0]: https://github.com/mendesdyl/rsswatcher/releases/tag/v0.1.0
