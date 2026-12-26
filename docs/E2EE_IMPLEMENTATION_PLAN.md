# NEON E2EE: architecture decision and rollout plan

Status: design phase; E2EE is NOT enabled in production.

## Why this is a separate rollout

The current web client is static HTML/CSS/JavaScript backed by Supabase. Direct messages are stored in `public.messages.body` as plaintext. Group messages are stored in `public.chat_group_messages.body` as plaintext. File objects are uploaded to the private `neon-chat-files` bucket and served through signed URLs. RLS controls access, but does not provide end-to-end encryption.

The current schema also has message features coupled to plaintext: replies, polls, reactions, search, previews, expiring messages and push notification triggers. These must be reviewed before enabling encryption.

## Candidate crypto engine

Do not use the archived `signalapp/libsignal-protocol-javascript` package: Signal marks it unmaintained and recommends its newer TypeScript API.

Do not directly add `@signalapp/libsignal-client` to this browser-only app: Signal's own repository says the published NPM package contains native libraries for Windows, macOS and Debian Linux, not a browser/WASM build, and says use outside Signal is unsupported.

Evaluate `@matrix-org/matrix-sdk-crypto-wasm` (Rust crypto engine exposed to JavaScript/WASM) as the first browser-capable candidate. It is a crypto state machine, not a drop-in Supabase plugin. The app must explicitly implement its transport/state persistence, device lifecycle, key distribution, room membership changes and recovery. Confirm API/license/version compatibility and run an independent security review before adoption. If this integration proves too large, compare a dedicated E2EE service/protocol rather than inventing cryptography.

## Target architecture

- Encrypt/decrypt only on user devices. Supabase stores opaque ciphertext and routing metadata only.
- Each browser installation is a separate cryptographic device with its own identity and session state.
- Publish public device identity and one-time/prekey material only. Private keys and ratchet state never leave the device unencrypted.
- Store private crypto state in IndexedDB using the crypto SDK's supported persistent store. Do not put private keys in localStorage, Supabase, logs, analytics or push payloads.
- A new device must be explicitly verified/enrolled or restored from a user-controlled recovery secret. Account password reset alone must not silently recover message keys.
- Show a clear safety-number/device-key change warning. Do not silently trust replacement identities.
- Direct messages: authenticated per-device sessions with forward secrecy and key rotation from the selected audited protocol.
- Groups: protocol-native group key management and explicit rekey on membership changes. Never emulate group encryption by reusing one static shared key.
- Attachments: encrypt bytes before upload with a fresh random content key; store only ciphertext; send the content key inside the encrypted message envelope. Signed URLs must point only to ciphertext.
- Push notifications: generic text only (e.g. "Новое сообщение NEON"), never plaintext, filenames, sender content or decryption keys.
- Admin/support tools must not expose message plaintext. User-initiated reports may optionally attach selected plaintext only after a clear confirmation.

## Compatibility and migration

- Existing plaintext messages remain legacy/plaintext and must be clearly distinguished in the UI. Do not pretend old messages were retroactively encrypted.
- During the beta, new conversations must explicitly show whether E2EE is active. No silent downgrade: if encryption is unavailable or a recipient device has no valid key, fail closed with a clear explanation.
- Keep legacy chat read-only compatibility until encrypted send/receive, attachments, group membership and multi-device recovery pass tests.
- Disable server-side plaintext search, previews and content-based moderation for encrypted messages; replace with device-side search where feasible.
- Replies, edits, deletes, reactions and polls must reference message IDs and avoid copying plaintext into server metadata.

## Proposed staged implementation

1. Threat model and crypto-engine proof of concept in this branch. Confirm browser support on iOS Safari/PWA, Android Chrome/PWA and desktop browsers.
2. Device registry and key lifecycle schema with strict RLS. Add schema only after the selected SDK's actual key model is known.
3. Two-device 1:1 prototype: register devices, publish public key material, establish session, encrypt/send ciphertext through Supabase, decrypt on recipient, test replay/out-of-order and identity changes.
4. Add device verification, secure recovery and multi-device enrollment.
5. Encrypt attachments client-side and verify storage contains no plaintext.
6. Group E2EE with membership-change rekey and removed-member exclusion.
7. Push/privacy integration, UI indicators, legacy migration UX and support/admin behavior.
8. Independent review, dependency/license review, adversarial tests and limited opt-in beta. Only then consider enabling by default.

## Mandatory acceptance tests

- Database inspection cannot recover message plaintext, attachment plaintext or private keys.
- Sender and intended recipient decrypt; unrelated account, admin account and newly added group member cannot decrypt prior messages.
- Removed group member cannot decrypt messages sent after removal.
- A changed/unverified recipient device triggers a visible warning or blocks sending.
- Device reload preserves state; device loss/reinstall follows explicit recovery rules.
- Tampered ciphertext, replayed envelopes and malformed payloads fail safely.
- Push payloads and logs contain no message content.
- Old plaintext messages are labelled accurately; no false E2EE badge.
- RLS denies reading another user's device records and writing keys for another user.
- Tested on supported iOS/Android/desktop browsers, including installed PWA mode.

## Current implementation state

No production code, database policies, Edge Functions or deployed settings have been changed by this design document. This branch is intentionally isolated from the live app. E2EE must not be advertised as available until the acceptance tests and independent review pass.
