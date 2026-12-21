[README.md](https://github.com/user-attachments/files/36636969/README.md)[Uploading# SmartCity Connect

AI-powered multilingual civic issue detection, community prioritization, and municipal resolution platform built with React, Vite, Express, Leaflet/OpenStreetMap, Firebase (Auth, Firestore, Storage), and server-side Gemini Interactions API.

## Languages Supported// language options
- English (`en`)
- Hindi (`hi` — हिन्दी)
- Marathi (`mr` — मराठी)
- Spanish (`es` — Español)
- French (`fr` — Français)
- Tamil (`ta` — தமிழ்)

## Setup & Deployment Notes
1. **Firebase Authentication**: Google Sign-In is configured by default. To enable Email/Password login and password reset, enable **Email/Password** in the Firebase Console under *Authentication → Sign-in method*.
2. **Firestore & Storage Rules**: `firestore.rules` has been deployed to your provisioned Firestore database (`ai-studio-72e9df67-0ba0-43b3-b3f3-69870a2e86f9`). Review and deploy `storage.rules` in Firebase Console or via `firebase deploy --only storage` to enable direct Storage photo uploads.
3. **Roles & Super Admin**: The initial verified email (`raykarmamta@gmail.com`) receives Super Admin access after Google Sign-In. From the **Super Admin** panel, you can click **Load Sample City Data** once to populate demonstration cities, municipal departments, and sample complaints, configure Smart Ranking weights, and verify Municipal Officer accounts by UID.
4. **AI Services**: All multimodal image analysis (`/api/ai/analyze-issue`) and operational analytics (`/api/ai/analytics`) run server-side using `process.env.GEMINI_API_KEY` via `@google/genai` (`ai.interactions.create`). Configure `GEMINI_API_KEY` in **Settings → Secrets**.
5. **Production Build & Hosting**: Run `npm run build` to build `dist/`. `firebase.json` is preconfigured for Firebase Hosting, Firestore rules, and Storage rules.
 README.md…]()
