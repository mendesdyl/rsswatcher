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
- 📱 Responsive web interface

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
- Set keywords for each feed to monitor
- Configure notification settings for each feed:
  - Set ntfy topic for notifications
  - Choose between post title or custom title
  - Choose between post description or custom description
  - Set notification priority (urgent, high, default, low, min)
  - Option to append post link to description
  - Option to include matched keywords as tags
  - Option to add "Open" action with post link
- View feed status and history

### Settings
- Configure ntfy.sh notification settings in the "Settings" tab
  - Configure ntfy server address (defaults to https://ntfy.sh)
  - Adjust feed check interval

### Environment Variables

The application uses the following environment variables:

- `RSS_WATCHER_DATA_DIR`: Path to the directory where application data (configuration and history) is stored
  - Default: `/app/data`
  - Example: `/home/user/rsswatcher/data`
- `RSS_WATCHER_PORT`: Port number for the server to listen on
  - Default: `3000`
  - Example: `8080`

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

## Contributing

Contributions are welcome! Please feel free to submit a Pull Request.

## License

This project is licensed under the MIT License (see the [LICENSE](LICENSE) file for details).

## OIDC (e.g. Authentik)

By default the UI and API are open (fine on a trusted network). To require sign-in through an OpenID Connect provider, set:

| Variable | Description |
| --- | --- |
| `RSS_WATCHER_OIDC_ISSUER_URL` | Issuer URL, e.g. `https://auth.example.com/application/o/rsswatcher/` |
| `RSS_WATCHER_OIDC_CLIENT_ID` / `RSS_WATCHER_OIDC_CLIENT_SECRET` | Client credentials (`_FILE` variant supported for the secret) |
| `RSS_WATCHER_OIDC_PUBLIC_URL` | Public URL of this app, e.g. `https://rss.example.com` |
| `RSS_WATCHER_SESSION_SECRET` | At least 32 random characters (`_FILE` supported); encrypts session cookies |
| `RSS_WATCHER_OIDC_SCOPES` | Default `openid profile email` |
| `RSS_WATCHER_OIDC_GROUPS_CLAIM` | Default `groups` |
| `RSS_WATCHER_OIDC_ALLOWED_GROUPS` | Comma-separated groups allowed in |
| `RSS_WATCHER_OIDC_ALLOWED_EMAILS` | Comma-separated emails allowed in (case-insensitive, must not be marked unverified) |
| `RSS_WATCHER_OIDC_ALLOW_ANY` | `true` to allow every user the provider authenticates |
| `RSS_WATCHER_TRUST_PROXY` | Express `trust proxy` setting (e.g. `1`) when behind a reverse proxy |

At least one allowlist (groups or emails) is required unless `RSS_WATCHER_OIDC_ALLOW_ANY=true`. The app refuses to start if OIDC is partially configured, the session secret is missing or short, or basic auth (`RSS_WATCHER_BASIC_AUTH_USER`) is also set.

In Authentik, create an OAuth2/OpenID provider with the redirect URI `<PUBLIC_URL>/auth/callback`. The `groups` claim is included when the `profile` scope is selected in the provider's scope mappings. Sessions are encrypted cookies (no server-side store) that last 12 hours; logout is a POST to `/auth/logout`. Use HTTPS for the public URL so cookies are marked `Secure`.
