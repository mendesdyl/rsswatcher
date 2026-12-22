# RSS Watcher

A modern web application for monitoring RSS feeds and receiving notifications when new posts match your keywords. Built with React, Express, and TypeScript.

## Features

- 🔍 Monitor multiple RSS feeds simultaneously
- 🔑 Define custom keywords for each feed
- 🔔 Real-time notifications via [ntfy.sh](https://ntfy.sh)
  - Customize notifications per feed
  - Set custom ntfy topic per feed
  - Use post content or custom titles and descriptions
  - Set notification priority
  - Include post links and matched keywords
- ⏰ Configurable check intervals
- 🗂️ History of notifications and feed checks, filterable by feed
- 🌗 Responsive web interface with automatic dark mode

## Getting Started

### Prerequisites

- Node.js (v14 or higher)
- npm or yarn

### Installation

1. Clone the repository:
```bash
git clone https://github.com/ablomer/rsswatcher.git
cd rsswatcher
```

2. Install dependencies:
```bash
npm install
# or
yarn install
```

### Development

Run the development server:

```bash
npm run dev
# or
yarn dev
```

### Production

Build and start the production server:

```bash
npm run build
npm start
# or
yarn build
yarn start
```

Once the server is running, visit `http://localhost:3000` in your browser to access the web interface.

## Configuration

All configuration is managed through the web interface:

### Feed Management
- Add, edit, or remove RSS feeds through the "Feeds" tab
- Give each feed an optional name. Without one, the feed's own title is used, then its URL. Names show on the Status and History tabs
- Set keywords for each feed to monitor (an empty list never notifies; the single keyword `*` matches every item)
  - The first successful fetch of a newly added feed only marks existing items as seen (baseline); it sends no notifications
- Configure notification settings for each feed:
  - Set ntfy topic for notifications
  - Choose between post title or custom title
  - Choose between post description or custom description
  - Set notification priority (urgent, high, default, low, min)
  - Option to append post link to description
  - Option to include matched keywords as tags
  - Option to add "Open" action with post link
- View feed status and history

### History
- **Notifications** lists items sent to ntfy, and any that ntfy did not accept (these are not retried)
- **Activity** adds every feed check. Consecutive checks of a feed with the same result (for example "no new items", or the same error) share one line, with a count on the left; hover it to see how many times and over what period
- **Everything** also lists items that matched no keywords and items marked seen on a feed's first check (Baseline)
- Hover a feed's name to see its URL; click it to show only that feed
- Check results are stored in `check-log.json` in the data directory (last 500 lines)

### Settings
- Configure ntfy.sh notification settings in the "Settings" tab
  - ntfy credentials (bearer token, or username and password) are stored write-only in `secrets.json` and never returned by the API. They can instead be set with `RSS_WATCHER_NTFY_TOKEN`, or `RSS_WATCHER_NTFY_USERNAME` and `RSS_WATCHER_NTFY_PASSWORD` (each also accepts a `_FILE` variant); environment values win and make the UI field read-only
  - Configure ntfy server address (defaults to https://ntfy.sh)
  - Adjust feed check interval
  - Send a test notification to the Default Topic

### Environment Variables

The application uses the following environment variables:

- `RSS_WATCHER_DATA_DIR`: Path to the directory where application data (configuration and history) is stored
  - Default: `/app/data`
  - Example: `/home/user/rsswatcher/data`
- `RSS_WATCHER_PORT`: Port number for the server to listen on
  - Default: `3000`
  - Example: `8080`

These set a value in the Settings tab. When one is set, it wins over the saved value, the field is disabled in the UI, and saving never writes it to `config.json`:

- `RSS_WATCHER_NTFY_SERVER_ADDRESS`: ntfy server address, e.g. `https://ntfy.example.com`
- `RSS_WATCHER_DEFAULT_TOPIC`: Default Topic
- `RSS_WATCHER_CHECK_INTERVAL_MINUTES`: check interval in whole minutes (at least 1)
- `RSS_WATCHER_NTFY_TOKEN`, or `RSS_WATCHER_NTFY_USERNAME` and `RSS_WATCHER_NTFY_PASSWORD`: ntfy Credentials (each also accepts a `_FILE` variant)

## Docker Support

Build the Docker image:

```bash
docker build -t rsswatcher .
```

Run the container:

```bash
# Create a directory for persistent data
mkdir -p data

# Run the container with mounted data directory
docker run -p 3000:3000 \
  -v $(pwd)/data:/app/data \
  rsswatcher
```
This will persist all application data (configuration and history) across container restarts.

## Security / Access Mode

By default RSS Watcher runs in **open mode**: anyone who can reach the port can read and change your configuration. Only use open mode on a network you trust. **Basic auth is the recommended minimum** for anything else; OIDC is for users with an identity provider. Exactly one Access Mode is active at a time.

### Basic auth

Enable basic auth with these environment variables (each also accepts a `_FILE` variant that reads the value from a file, e.g. a Docker secret):

| Variable | Description |
| --- | --- |
| `RSS_WATCHER_BASIC_AUTH_USER` | Username |
| `RSS_WATCHER_BASIC_AUTH_PASSWORD_HASH` | bcrypt hash of the password (recommended) |
| `RSS_WATCHER_BASIC_AUTH_PASSWORD` | Plaintext password (works, but logs a startup warning) |

Set the user plus exactly one of the password or hash. The app refuses to start on partial or ambiguous configuration. Generate a hash with e.g. `npx bcryptjs-cli` or `htpasswd -nbBC 12 "" 'password' | cut -d: -f2`. Basic auth covers the UI and all `/api` routes; repeated failures from one IP (10 in 15 minutes) are rate limited with HTTP 429. Use HTTPS (for example `tailscale serve` or a reverse proxy) so credentials are not sent in clear text.

### OIDC (e.g. Authentik)

To require sign-in through an OpenID Connect provider instead of basic auth, set:

| Variable | Description |
| --- | --- |
| `RSS_WATCHER_OIDC_ISSUER_URL` | Issuer URL, e.g. `https://auth.example.com/application/o/rsswatcher/` |
| `RSS_WATCHER_OIDC_CLIENT_ID` / `RSS_WATCHER_OIDC_CLIENT_SECRET` | Client credentials (`_FILE` variant supported for the secret) |
| `RSS_WATCHER_OIDC_PUBLIC_URL` | Public URL of this app, e.g. `https://rss.example.com` |
| `RSS_WATCHER_SESSION_SECRET` | At least 32 random characters (`_FILE` supported); encrypts session cookies |
| `RSS_WATCHER_SESSION_HOURS` | How long a sign-in lasts, in hours. Default `4`, at most `720`; fractions such as `0.5` work |
| `RSS_WATCHER_OIDC_SCOPES` | Default `openid profile email` |
| `RSS_WATCHER_OIDC_GROUPS_CLAIM` | Default `groups` |
| `RSS_WATCHER_OIDC_ALLOWED_GROUPS` | Comma-separated groups allowed in |
| `RSS_WATCHER_OIDC_ALLOWED_EMAILS` | Comma-separated emails allowed in (case-insensitive, must not be marked unverified) |
| `RSS_WATCHER_OIDC_ALLOW_ANY` | `true` to allow every user the provider authenticates |
| `RSS_WATCHER_TRUST_PROXY` | Express `trust proxy` setting (e.g. `1`) when behind a reverse proxy |

At least one allowlist (groups or emails) is required unless `RSS_WATCHER_OIDC_ALLOW_ANY=true`. The app refuses to start if OIDC is partially configured, the session secret is missing or short, or basic auth (`RSS_WATCHER_BASIC_AUTH_USER`) is also set.

In Authentik, create an OAuth2/OpenID provider with the redirect URI `<PUBLIC_URL>/auth/callback`. The `groups` claim is included when the `profile` scope is selected in the provider's scope mappings. Sessions are encrypted cookies (no server-side store) that last 4 hours from sign-in, however active you are; change this with `RSS_WATCHER_SESSION_HOURS`. Use HTTPS for the public URL so cookies are marked `Secure`. Only one Access Mode can be active: configuring both basic auth and OIDC is an error.

**Signing out** clears this app's session, then sends the browser to the provider's end-session endpoint. To be returned to RSS Watcher afterwards, also register `<PUBLIC_URL>/auth/logged-out` as a post-logout redirect URI in Authentik (2026.5 and later). If other post-logout URIs are registered but not this one, Authentik shows an error page, though you are still signed out of RSS Watcher.

Signing out of RSS Watcher, or its session expiring, does not necessarily end your Authentik session. While that is still active, signing in again may not ask for a password. To change that, adjust the provider's invalidation flow or the session duration in Authentik.

### Other notes

- `GET /healthz` is unauthenticated and returns `{"ok":true}`; the Docker image uses it for its `HEALTHCHECK`.
- CORS is disabled (the UI is served same-origin). To allow another origin, set `RSS_WATCHER_CORS_ORIGINS` to a comma-separated list of exact origins. `*` is rejected.
- For HTTPS on a tailnet use `tailscale serve`, and consider publishing the Docker port on the Tailscale IP only (`-p 100.x.y.z:3000:3000`).
- The container runs as the non-root `node` user (uid 1000). A bind-mounted data directory must be writable by uid 1000, e.g. `chown -R 1000:1000 ./data`.

## Releasing

Releases are cut from version tags. The `Release` workflow builds multi-arch images (amd64 and arm64), pushes them to GHCR, and creates a GitHub Release.

1. Bump the version and create the tag (for example `1.2.3`):
   ```bash
   npm version 1.2.3
   ```
   This updates `package.json` and creates the tag `v1.2.3`.
2. Push the commit and tags:
   ```bash
   git push --follow-tags
   ```
3. The image is published to `ghcr.io/<owner>/rsswatcher` with the tags `1.2.3`, `1.2`, and `latest`. If the repository secrets `DOCKERHUB_USERNAME` and `DOCKERHUB_TOKEN` are set, the same tags are also published to `<DOCKERHUB_USERNAME>/rsswatcher` on Docker Hub.

Pre-release tags such as `v1.2.3-rc.1` (anything with a hyphen after the version) do not trigger the `Release` workflow, so no image or GitHub Release is made. Build a release candidate from source instead:

```bash
git fetch --tags && git checkout v1.2.3-rc.1
docker build -t rsswatcher:1.2.3-rc.1 .
```

## Contributing

Contributions are welcome! Please feel free to submit a Pull Request.

## License

This project is licensed under the MIT License (see the [LICENSE](LICENSE) file for details).
