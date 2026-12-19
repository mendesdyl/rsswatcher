# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project uses [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Planned
- Tests and CI: Vitest, lint/build/test workflow on pull requests
- Bug fixes: dedupe items by guid with link fallback, trailing slash on ntfy server address, config validation
- ntfy JSON publishing so UTF-8 titles are preserved
- ntfy Credentials: bearer token or basic auth for protected ntfy servers
- `*` keyword matches every item; feed baseline on first fetch
- Access modes: opt-in basic auth, `/healthz`, CORS removal, non-root container
- Release workflow: multi-arch images on GHCR and GitHub Releases on version tags
- Opt-in OIDC access mode
