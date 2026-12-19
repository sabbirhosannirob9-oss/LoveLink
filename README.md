# LoveLink

A mobile-first, responsive stranger-chat and friendship platform. The repository is being built in phases from the approved 98-feature roadmap.

## Current phase

**Phase 1 — Foundation and authentication (in progress)**

Phase 1 progress tracker: 9 foundation capabilities implemented; 8 screen shells present (Discover, Account, Setup, Chat, Friends, Profile, Safety and Rewards). Account creation/sign-in, email-confirmation handling, session restoration, sign-out, database-backed profile creation, nickname updates with a 7-day cooldown, bio persistence, preference persistence and preference loading are implemented. The latest code changes are being checked by GitHub Actions. This phase is not marked complete until the current build passes and the Supabase SQL has been run in the target project.
- React + TypeScript + Vite
- Responsive desktop, tablet and mobile layouts
- Light and dark themes
- Initial page shells: Discover, Setup, Chat preview, Friends, Profile, Safety, Rewards
- Accessible controls and reduced-motion support
- Supabase email/password sign-up, sign-in, sign-out and session restoration
- Supabase-backed profile setup and reload (nickname, bio, talk preference, Safe Mode and theme)
- Email-confirmation-aware account creation and secure session handling
- Database bootstrap in `supabase/schema.sql` (must still be run in Supabase SQL Editor)

The current chat is explicitly a local UI preview. It does not connect users or send messages to a server.

## Development

```bash
npm install
npm run dev
npm run typecheck
npm run build
npm run preview
```

## Cloudflare Pages

Build output: `dist`

Build command: `npm run build`

Deploy command (after authenticating Wrangler): `npm run deploy`

Connect this repository to Cloudflare Pages and set the production branch to `main`.

## Planned architecture

- Cloudflare Pages: static frontend delivery
- Cloudflare Workers + Durable Objects: realtime presence, matchmaking and chat signaling
- Supabase: authentication and durable friend/profile data
- WebRTC: peer-to-peer audio/video and media transport
- Cloudflare Turnstile / rate limits: abuse resistance where appropriate

Do not put service-role keys or private credentials in frontend environment variables.

## Safety decisions

- Face liveness checks must not be used to infer gender.
- A self-declared identity or matching preference must be consent-based and editable.
- A checkbox alone is not age verification. An age-assurance process must be selected before public launch.
- "No recording" means the app does not record calls; it cannot prevent screenshots or external recording by a participant.
