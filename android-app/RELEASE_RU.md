# NEON Android release signing

The repository does not contain a release keystore. Never commit a keystore or its passwords.

## Required GitHub Actions secrets

Add these repository Actions secrets:

- `ANDROID_KEYSTORE_BASE64`: base64-encoded permanent Java keystore.
- `ANDROID_KEYSTORE_PASSWORD`: keystore password.
- `ANDROID_KEY_ALIAS`: exact key alias.
- `ANDROID_KEY_PASSWORD`: private-key password.

Use the same permanent keystore for every update of package `app.neon.messenger`. Keep an encrypted offline backup. Losing the key can prevent updates to the existing app.

## Run

GitHub → Actions → Build NEON Android → Run workflow → choose `release`.

The workflow builds and verifies a signed APK and AAB. It fails if any signing secret is missing.

## Security and release checks

- Never send keystore files or passwords in chat, issues, or commits.
- Do not generate a new keystore for each build.
- The workflow does not create or upload signing credentials.
- Install and test the signed artifact on a physical Android device before submission.
- Confirm current RuStore package, signature, target SDK, and artifact requirements in the developer console.
