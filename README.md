# LoveLink

A mobile-first, responsive stranger-chat and friendship platform. The repository is being built in phases from the approved 98-feature roadmap.

## Current phase

**Phase 1 — Foundation and authentication (in progress)**

Phase 1 progress tracker: 5 foundation capabilities implemented; 4 page shells present (Discover, Account, Setup, Profile). The profile setup now writes nickname, bio and matching preferences to Supabase after sign-in. CI type declarations were added after the first build exposed missing React types. This phase is not marked complete until CI passes and the Supabase SQL has been run in the target project.
- React + TypeScript + Vite
- Responsive desktop, tablet and mobile layouts
- Light and dark themes
- Initial page shells: Discover, Setup, Chat preview, Friends, Profile, Safety, Rewards
- Accessible controls and reduced-motion support
- Supabase email/password sign-up, sign-in, sign-out and session restoration
- Supabase-backed profile setup (nickname, bio, talk preference, Safe Mode and theme)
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
