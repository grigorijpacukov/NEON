# E2EE integration spike: current code audit

Date: 2026-12-22
Target: NEON web/PWA, Supabase backend
Branch: `feature/e2ee-foundation`

## Scope inspected

- `app.js`: direct message read/write, file upload/download, reply previews, reactions, polls, voice notes, realtime/polling, push setup.
- `groups.js`: group message read/write and direct-message access from the separate groups/folders page.
- Supabase schema metadata for `messages`, `chat_group_messages`, `chat_groups`, `chat_group_members`, and `profiles`.
- Current README: confirms the frontend is plain HTML/CSS/JavaScript and that E2EE is not present.

## Confirmed plaintext paths

### Direct messages
- `messages.body` is selected and rendered as plaintext.
- `#sendForm` inserts `body` directly into `messages`.
- Sticker and poll creation also insert message rows with plaintext bodies.
- Reply rendering reads referenced messages' `body` values.

### Group messages
- `chat_group_messages.body` is selected and rendered as plaintext.
- Group send inserts `body` directly.
- The standalone groups page also reads direct message bodies.

### Attachments and voice
- Files and voice recordings are uploaded to `neon-chat-files` as raw blobs.
- A signed URL is then used to display/download the original object.
- E2EE requires client-side encryption before upload and key material inside the encrypted message envelope.

### Server-side coupling
- Poll question/options and reply previews are stored separately and may reveal content.
- Push triggers currently dispatch on message insert. Push payloads must remain generic and must not contain body text, filenames or keys.
- Admin/support and any future search/moderation features must be designed around the fact that the server cannot decrypt.

## Crypto SDK integration finding

The official `@matrix-org/matrix-sdk-crypto-wasm` project provides a browser-compatible WASM binding around Matrix Rust SDK's `OlmMachine`. Its documented model is a no-network-I/O crypto state machine. A host client must process and send its outgoing protocol requests. The README's minimal initialization example uses an in-memory store and explicitly recommends IndexedDB on web platforms.

This means it is not a plug-in encryption helper for arbitrary Supabase rows. NEON would need a protocol transport adapter, persistent crypto store, Matrix-compatible user/device identity handling, device-key upload/query, one-time key management, to-device delivery, room/session lifecycle, sync processing and recovery. The current NEON schema has none of these. Implementing only AES encryption around `messages.body` would not provide the required authenticated device lifecycle or forward secrecy and is rejected.

Package metadata currently identifies the package as Apache-2.0. Pin and review a specific release and its API/license before adding it to a build.

## Decision

Do not change production tables or message-writing code yet. Do not display an E2EE badge. Do not create a home-grown cryptographic protocol.

Continue with a non-production integration spike:
1. Establish whether the WASM SDK can be integrated into NEON's current no-build static frontend or whether a minimal build pipeline is required.
2. Prove WASM initialization on iOS Safari installed PWA, Android Chrome PWA and desktop Chromium/Safari.
3. Prove durable IndexedDB crypto state and safe device identity lifecycle.
4. Implement a Matrix-protocol transport adapter over Supabase only if the SDK API and protocol license/support model make this maintainable. Otherwise evaluate an audited E2EE system with a supported browser client SDK.
5. Only after a successful two-device key exchange, draft schema changes and message-envelope migration.

## Do not ship until

- Two independently authenticated devices can establish verified sessions.
- Only intended recipient devices decrypt.
- Device replacement/key changes are visible and cannot silently downgrade.
- Group membership changes rotate access correctly.
- Files are encrypted before upload.
- Legacy plaintext is clearly labelled and never falsely marked encrypted.
- Private keys and ratchet state never reach Supabase, logs, analytics or push.
- Recovery, multi-device, replay/tampering, offline/out-of-order and browser persistence tests pass.
- Independent cryptographic/security review is complete.

## Status

This branch contains documentation only. No live Supabase schema, RLS policy, Edge Function, production message flow or deployed app was changed.
