# EcomVaultt — AI Commerce OS

EcomVaultt is a high-performance Commerce Operating System built for multi-warehouse African e-commerce businesses managing cash-on-delivery (COD) logistics, omnichannel WhatsApp customer conversations, inventory intake approvals, and sales representative tracking.

---

## 🏗 Technology Stack

- **Frontend & App Shell:** Next.js 15 (App Router, TypeScript, React 19)
- **Styling & Design System:** Vercel × Linear × Apple minimalist dark & light aesthetic, custom CSS design system
- **Backend, Auth & Database:** [Firebase](https://firebase.google.com/) (Cloud Firestore with real-time `onSnapshot` sync, Firebase Authentication, and Firebase Admin SDK)
- **Omnichannel Layer:** WhatsApp Cloud API, Instagram Direct, Facebook Messenger, TikTok
- **Commerce Features:** Multi-warehouse stock tracking, rider COD cash holding & remittance, sales rep leaderboards, AI Sales Coach

---

## 🔥 Firebase Setup (Cloud Firestore + Auth)

1. Create a project in the [Firebase Console](https://console.firebase.google.com/).
2. Enable **Authentication → Email/Password**.
3. Enable **Cloud Firestore** in production mode.
4. Deploy the security rules and composite indexes included in this repo:
   - `firestore.rules`
   - `firestore.indexes.json`
   - `firebase.json`
   ```bash
   firebase deploy --only firestore:rules,firestore:indexes
   ```

---

## ⚙️ Environment Variables

Copy `.env.example` to `.env.local` and fill in your Firebase Web SDK and Service Account credentials:

```bash
# Client-side Firebase Web SDK
NEXT_PUBLIC_FIREBASE_API_KEY=...
NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=...
NEXT_PUBLIC_FIREBASE_PROJECT_ID=...
NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET=...
NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID=...
NEXT_PUBLIC_FIREBASE_APP_ID=...

# Server-side Firebase Admin SDK (used by /api/auth/session, /api/admin/staff, /api/webhooks/whatsapp, and seeding)
FIREBASE_PROJECT_ID=...
FIREBASE_CLIENT_EMAIL=...
FIREBASE_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\n...\n-----END PRIVATE KEY-----\n"

# WhatsApp Cloud API Webhook Verify Token
WHATSAPP_VERIFY_TOKEN=ecomvaultt_cb_secret_token_live
```

---

## 🌱 Seeding Initial Data & Super Admin

Once `.env.local` has your Firebase Admin credentials, seed the initial Super Admin (`admin@ecomvaultt.africa` / `AdminPassword2026!`) and starter CRM collections:

```bash
pnpm seed:firebase
```

---

## 🚀 Running the App Locally

```bash
pnpm install
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000) to view the application.
