# LoveLink

LoveLink is a mobile-first, responsive stranger-chat and friendship frontend, implemented in nine phases from the approved 98-feature roadmap.

## Project status

**Phase 9 — Full Testing, Optimization & Cloudflare Launch preparation**

The React + TypeScript + Vite frontend includes account authentication, profile setup, matching preferences, chat UI, friend and badge screens, call controls, a Safety Center, and a wallet/gifts/missions hub.

Important integration boundaries:
- Supabase email/password authentication and the profile fields already wired in the app require the project's Supabase URL, anon key, and the matching database schema.
- Matching, stranger discovery, real-time message delivery, translation, remote voice/video calls, server-side moderation, friend requests, coin transactions, and reward fulfilment are not live until their respective backend services are connected.
- Camera preview and local UI states are browser-side features; they do not establish identity or create server-side enforcement.
- Local preview data is not a real user, message, report, ban, payment, wallet balance, or reward.
- Select and implement an appropriate age-assurance process before opening the service to the public. A self-attested checkbox is not age verification.

## Development

Requirements: Node.js 22 or newer and npm.

```bash
npm install
npm run typecheck
npm run build
npm run preview
```

The GitHub Actions workflow runs `npm run build` on pushes and pull requests to `main`. This command includes TypeScript checking and the Vite production build.

## Cloudflare Pages

Use these settings when connecting the GitHub repository:

| Setting | Value |
| --- | --- |
| Production branch | `main` |
| Build command | `npm run build` |
| Build output directory | `dist` |
| Root directory | `/` |
| Node.js | `22` |

Add these build environment variables in Cloudflare Pages if Supabase authentication/profile features are to be enabled:

- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_ANON_KEY`

Use only the public anon/publishable key in browser builds. Never add a Supabase service-role key or other private credentials to `VITE_*` variables.

The `public/_redirects` file provides the SPA fallback for client-side routes. `public/_headers` applies baseline browser security headers and cache rules.

Deploy after configuring and authenticating Wrangler:

```bash
npm run deploy
```

A successful GitHub Actions build verifies compilation and bundling; it does not itself publish the site or verify production secrets, Supabase policies, domain/DNS, or backend integrations.

## Planned service architecture

- Cloudflare Pages: static frontend delivery
- Cloudflare Workers + Durable Objects: presence, matchmaking, chat and call signalling
- Supabase: authentication and durable profile/friend data
- WebRTC + TURN: peer-to-peer media transport and connectivity fallback
- Server-side abuse controls: rate limits, moderation queue and age assurance

## Safety decisions

- Face liveness checks must not be used to infer gender.
- Identity and matching preferences must be consent-based and editable.
- A checkbox alone is not age verification.
- The app does not record calls, but cannot prevent screenshots or external recording by another participant.
