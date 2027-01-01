# Google AI Studio Build and Cloud Run deployment

This project is a full-stack React + Node application. Import the repository into Google AI Studio Build Mode only after the GitHub CI workflow is green.

## 1. Import the repository

1. Open Google AI Studio and switch to Build.
2. Use **Add files** and choose **Import from GitHub**.
3. Select `nobigllebowski/Coaching-AI-Voice` and the `main` branch.
4. Let Build Mode inspect the existing project. Do not ask it to regenerate the app from scratch.
5. Keep GitHub as the source of truth and review any changes before syncing them back.

## 2. Configure secrets and runtime

Configure secrets in the AI Studio / Cloud Run environment, not in source files:

- `GEMINI_API_KEY` — Gemini Developer API key.
- `FIREBASE_PROJECT_ID` — Firebase project ID used for server-side ID-token checks.
- `APP_URL` — deployed HTTPS origin, if the hosting environment does not inject it automatically.

Never put `GEMINI_API_KEY` in React code, Vite-prefixed variables, or committed files.

## 3. Firebase — keep the existing project for this working copy

This repository is a working copy of the existing application, not a separate production environment. **Keep the Firebase configuration currently committed in `firebase-applet-config.json` unchanged for now.** It intentionally points to the same Firebase project and Firestore database as the original Coaching-ai application.

This preserves continuity for existing Google sign-in accounts and learning data. Do not create a new Firebase project, replace the client configuration, change the Firestore database ID, or publish different Firestore rules as part of this iteration.

Before deploying this copy, verify that the existing Firebase project's authorized domains include the new hosting domain. Keep the existing Firestore security rules and confirm that user-owned records remain scoped to the authenticated UID and language profile. A second Firebase project should be introduced only as a separately planned migration with an explicit data/identity strategy.

The Firebase client configuration contains public client identifiers; it must not be treated as a server secret. Keep `GEMINI_API_KEY` and any service-account credentials exclusively in the hosting environment's secret manager.

## 4. Validate before publishing

Run:

```bash
npm install
npm test
npm run typecheck
npm run build
```

The GitHub Actions workflow also builds the production Docker image.

After deployment, verify:

- `/api/health` returns a healthy response.
- Google sign-in works on the deployed domain.
- Microphone permission can be granted on desktop and iPhone Safari.
- The user can start a Live session, speak, hear the coach, interrupt the coach, mute/unmute, and end the session.
- Reconnect and session-resumption behavior works after a brief network interruption.
- No Gemini API key or service-account credential appears in browser bundles or Git history.

## 5. Cost and operational safety

Gemini Live sessions and Cloud Run can incur charges. Set API quotas and billing alerts before public launch. The current in-memory per-user WebSocket session limit is process-local; it is not a global distributed quota across multiple Cloud Run instances. Add a shared limiter before relying on it for hard spending limits.
