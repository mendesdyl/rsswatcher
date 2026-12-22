# RSS Watcher

Self-hosted app that watches RSS/Atom feeds and pushes matching items to ntfy. Express + TypeScript server, React + Mantine client, one Docker image. Fork of `ablomer/rsswatcher`.

- `CONTEXT.md` defines the domain terms (Feed, Item, Check, Seen, Baseline, Access Mode...). Use them in code, UI and docs.
- `README.md` is the user documentation, including every environment variable. Update it with any behaviour or variable change.
- `CHANGELOG.md`: add user-visible changes under `[Unreleased]`.

## Commands

```bash
npm run dev      # server with Vite middleware on :3000
npm test         # Vitest, single run; add a path to run one file
npm run lint
npm run build    # type-checks and builds server and client into dist/
```

CI runs lint, build and test; run all three before finishing. `RSS_WATCHER_DATA_DIR` defaults to `/app/data`, so set it to a scratch folder when running outside Docker.

## Layout

- `server/src/server.ts`: `createApp()` builds the app without listening (use it in tests); `Server` adds the UI and lifecycle.
- `server/src/auth/`: Access Modes. `config.ts` validates env, `oidc.ts` has routes and middleware, `provider.ts` wraps `openid-client`, `session.ts` seals cookies, `basicAuth.ts` is separate.
- `server/src/feedMonitor.ts`: scheduling and Checks. `feedLogic.ts`: pure matching logic.
- `client/src/App.tsx`: shell, data fetching, account menu. Tabs are in `components/`.
- `shared/types.ts`: types used by both sides.
- Client component tests go in `__tests__/` folders, which the client type-check excludes; elsewhere they break `npm run build`.
- Server imports need `.js` extensions (ESM).

## Auth rules

- Exactly one Access Mode. Bad or partial auth config must stop startup, never fall back to open.
- Auth is installed before every route except `/healthz`. Register new routes after it.
- OIDC sessions are stateless sealed cookies: `rsw_session` (identity), `rsw_txn` (login in progress), `rsw_idt` (ID token, only for logout). They can't be revoked server-side; rotating `RSS_WATCHER_SESSION_SECRET` signs everyone out.
- Sessions have a fixed length (`RSS_WATCHER_SESSION_HOURS`, default 4) and are not extended by activity. The UI polls every 5 seconds, so sliding expiry would never end.
- Browsers silently drop cookies over 4096 bytes. An ID token that is too big is not stored, and logout must work without it.
- Authentik 2026.5+ rejects `post_logout_redirect_uri` without `id_token_hint`: send both or neither.
- Sign out must always clear the local session, even if the provider is down. It is POST only.
- Never log tokens, secrets or claims.

## UI gotchas

- Mantine `Notifications` keeps six fixed containers mounted, even with no toasts. They must keep `pointer-events: none`, and only the top ones may get a `top` offset. Otherwise they invisibly cover the page and take clicks.
- jsdom has no layout, so tests can't see one element covering another. Click through overlay, z-index and positioning changes in a real browser.

## Releases

The maintainer tags releases: bump `package.json` and the changelog, then push a `v*` tag. Pre-release tags (`v*-*`) build no image.
