# Paisa.Log

**Simple. Private. All-in-one personal finance, unlocked only by you.**

Paisa.Log helps you track daily expenses, reconcile your net worth, split bills with groups, and plan investments — all in one place. Your financial records are encrypted on your device using your personal PIN before they are saved to the cloud, so only you can read them.

[![Version](https://img.shields.io/badge/version-1.1-blueviolet)](https://github.com/akship/paisa-log)
[![Live App](https://img.shields.io/badge/app-live-brightgreen)](https://paisa-log.web.app)
[![Tech Stack](https://img.shields.io/badge/tech-Next.js%20|%20Firebase%20|%20Tailwind-blue)](https://github.com/akship/paisa-log)

---

## What You Can Do

- **Overview**: See your credits, expenses, net worth, and recent transactions at a glance, with quick search, category filters, and a toggle between all-time and since-last-snapshot activity.
- **Analytics**: View spending breakdowns by category and track net worth growth over time from your saved snapshots.
- **Consolidated Ledger**: Edit your live portfolio blocks, fixed inflows/outflows, and accounts in one place, reconcile expected vs. actual balance, and log point-in-time snapshots.
- **Portfolio**: Track liquid accounts, investments, receivables (grants), and credit card bills with live net worth totals.
- **Shared Groups**: Split expenses with friends or family and settle balances using minimum-transfer calculations.
- **Wealth & Loan Calculators**: Model SIPs (with optional existing corpus), Lump Sum, Goal Planning, EMI & Loan Prepayments, SWP withdrawals, and CAGR returns.
- **Zero-Knowledge Privacy**: Sensitive amounts, notes, and categories are encrypted in your browser with AES-GCM using a key derived from your PIN (PBKDF2). Neither the PIN nor the unencrypted data is stored on the server.

---

## Tech Stack

- **Web**: Next.js (App Router), React, TypeScript, Tailwind CSS
- **Backend & Hosting**: Firebase (Auth, Firestore, Hosting)
- **Security**: Web Crypto API (`PBKDF2` + `AES-GCM`)
- **Charts & UI**: Recharts, Lucide Icons, React Hot Toast

---

## Running Locally

1. **Clone the repository**
   ```bash
   git clone https://github.com/akship/paisa-log.git
   cd paisa-log
   ```

2. **Install dependencies**
   ```bash
   npm install
   ```

3. **Configure Firebase**
   Create a `.env.local` file in the project root:
   ```env
   NEXT_PUBLIC_FIREBASE_API_KEY=your_key
   NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=your_project.firebaseapp.com
   NEXT_PUBLIC_FIREBASE_PROJECT_ID=paisa-log
   NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET=paisa-log.firebasestorage.app
   NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID=your_id
   NEXT_PUBLIC_FIREBASE_APP_ID=your_app_id
   ```

4. **Start the dev server**
   ```bash
   npm run dev
   ```

---

Live at: [**paisa-log.web.app**](https://paisa-log.web.app)
