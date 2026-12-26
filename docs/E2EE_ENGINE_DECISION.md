# E2EE engine decision for NEON

Date: 2026-12-22
Status: architecture decision; no production crypto integration approved.

## Product constraints

NEON is currently a static browser/PWA client using Supabase for auth, realtime messages, storage and push. The product needs browser support first, low/no recurring infrastructure cost, direct chats, groups, multiple devices, encrypted attachments, and an honest security claim. The current message and attachment paths are plaintext; see [E2EE_CODE_AUDIT.md](./E2EE_CODE_AUDIT.md).

## Candidate review

### A. Matrix Rust Crypto WASM

**Strengths**
- Rust-backed, browser-capable WASM implementation of the Matrix Olm/Megolm state machine.
- Provides persistent IndexedDB-backed crypto storage through `OlmMachine.initialize`.
- Exposes device identity, key query/claim, to-device requests, group-key sharing, room encryption/decryption, sync-event processing and verification APIs.
- The API explicitly returns outgoing protocol requests; the client must send them to a Matrix-compatible server and pass responses back using `markRequestAsSent`.

**Blocker**
- It is not a generic encryption wrapper for Supabase. A correct adapter would need a substantial Matrix Client-Server API implementation: device registration, key upload/query/claim, to-device delivery, sync, event delivery, membership/device tracking, transaction handling, verification and key lifecycle.
- Implementing only the handful of endpoints needed for a demo would create a fragile private protocol and leave security-critical lifecycle gaps.
- A proper Matrix homeserver is a more coherent deployment, but it changes NEON's backend and hosting requirements.

**Decision:** retain as a viable option only if NEON is prepared to adopt Matrix-compatible server infrastructure. Do not wire it directly to the existing plaintext Supabase schema.

### B. OpenE2EE Signal Protocol SDK

**Strengths**
- Pure TypeScript with browser runtime support and an IndexedDB storage adapter.
- The SDK documents device identity, PQXDH, Double Ratchet, multi-device sessions, group messaging, safety numbers and encrypted attachments.
- It exposes an application-supplied transport/relay boundary, which is architecturally closer to NEON's Supabase setup.
- Package metadata declares MIT OR Apache-2.0.

**Risks and blockers**
- The current published line inspected is 15.2.x; this is a very new dependency and should not be treated as battle-tested merely because it has a large feature list.
- Its own assurance statement explicitly says it has **not** been audited by an independent security firm. Some engineering tests and fixtures are private, so external reviewers cannot reproduce all claimed checks.
- Its protocol profile is deliberately **not wire-compatible** with Signal Messenger or libsignal. Safety numbers do not interoperate.
- Its own security model documents JavaScript limitations: no hard constant-time guarantee, no guaranteed memory zeroization, and same-origin IndexedDB keys are accessible to same-origin JavaScript. XSS or compromised dependencies can observe plaintext and keys.
- It must undergo code/protocol review, adapter review, dependency pinning, and an independent audit before a production security claim.

**Decision:** strongest candidate for an isolated two-device browser prototype against a custom Supabase relay, but **not approved for production** until an independent audit and NEON-specific review are completed. Do not silently add it to the live app.

### C. Official Signal libsignal

- Signal's own README says the NPM package contains native libraries for Windows, macOS and Debian Linux; it is not a browser/WASM build.
- Signal also says use outside Signal is unsupported and APIs may change without notice.
- Therefore it is not a direct fit for NEON's browser-first PWA.

**Decision:** reject for the current browser-only deployment.

## Decision

There is no candidate that simultaneously gives NEON a mature, independently audited, browser-first crypto engine and a drop-in adapter for the existing Supabase backend.

Do not ship cryptography based on an unreviewed new SDK just to meet a deadline. The production app remains unchanged and must not show an E2EE badge.

Recommended path:
1. Keep the Matrix WASM lab isolated as a known mature protocol-engine reference.
2. Build an isolated OpenE2EE two-identity browser prototype to evaluate actual browser bundling, persistent storage, Supabase relay integration, direct-message round trip, group membership removal, identity change and replay/tamper rejection.
3. Before any production adoption, obtain an independent cryptographic review of the chosen library and NEON's adapter, plus a clear legal/license review.
4. Only then design Supabase tables/RLS/Edge Functions and migrate direct chats; groups and attachments follow after direct-chat acceptance tests.
5. Keep existing chats clearly labelled as legacy plaintext. Never claim retroactive encryption.

## Mandatory prototype gates

- Two independently authenticated browser devices establish sessions; no shared hard-coded secret.
- Only intended recipient devices decrypt.
- A third unrelated account cannot decrypt.
- A removed group member cannot decrypt later messages.
- Identity-key changes block or warn before sending; no silent trust-on-first-use for verified contacts.
- Replay, tampered, malformed and out-of-order envelopes are safely rejected or handled according to the reviewed protocol.
- Reload and browser restart preserve the correct local state.
- Supabase rows, Storage objects, logs and push payloads contain no message plaintext, attachment plaintext or private keys.
- iOS installed PWA and Android Chrome are tested on actual devices.
- The exact npm version, integrity hash, dependency tree and license are pinned and reviewed.
- Independent security review is complete before enabling real users.

## Current implementation state

- `e2ee-lab.html`: isolated Matrix WASM + IndexedDB persistence smoke-test page. It does not exchange keys or encrypt NEON messages.
- `docs/E2EE_IMPLEMENTATION_PLAN.md` and `docs/E2EE_CODE_AUDIT.md`: design and plaintext-path audit.
- This document: engine comparison and production gate.
- No production code, Supabase schema, RLS, Edge Function, or live deployment has been changed for E2EE.
