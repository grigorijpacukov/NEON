# NEON E2EE two-identity prototype

Isolated browser prototype. It does not import into the production NEON application and does not change Supabase.

## Requirements

- Node.js 22.18+
- OpenE2EE Console Sandbox project and its connection URL
- A modern browser with IndexedDB

## Run

```bash
npm install
npm run dev
```

Open the Vite URL over localhost, paste the Sandbox connection URL and create three test identities.

## Test behavior

- Alice uses the persistent IndexedDB store.
- Bob and Charlie use in-memory stores for this disposable test.
- Alice sends a real encrypted message to Bob through the OpenE2EE Sandbox Relay.
- Bob subscribes and decrypts locally.
- Charlie subscribes to his own mailbox; the page checks whether he receives the event.

The third-party check is a delivery-isolation check only. It is not a direct adversarial decryption test against a copied envelope. Do not describe it as a complete proof that an attacker cannot decrypt.

## Important limits

The Sandbox and in-memory identity helper are development-only. This prototype has no production identity binding to NEON/Supabase, no group-membership removal test, no device recovery, no encrypted attachment integration, no safety-number verification UX, and no independent cryptographic audit. The SDK's own browser docs explicitly warn that same-origin JavaScript can access browser storage and invoke the crypto client.

Do not deploy this prototype as a user-facing NEON feature or display an E2EE security badge based on it.
