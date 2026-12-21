# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project uses [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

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

[Unreleased]: https://github.com/mendesdyl/rsswatcher/compare/v0.1.0...HEAD
[0.1.0]: https://github.com/mendesdyl/rsswatcher/releases/tag/v0.1.0
