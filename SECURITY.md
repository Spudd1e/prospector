# Security

## Reporting a vulnerability

Please report it privately through GitHub's **Report a vulnerability** option on the repository's Security tab,
not in a public issue.

## Things to know

- Prospector is a local desktop app. The web build (`bun dev`) is for development and testing: by default it
  listens on every network address (`HOST`) with no access token (`API_TOKEN`), so don't expose it or keep notes
  you care about in it. See [docs/architecture.md](docs/architecture.md#access-token).
- The desktop installers are unsigned (see the README).
