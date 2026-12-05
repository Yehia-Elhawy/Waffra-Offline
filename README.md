# Wafra (وفرة) — Full Offline Edition

A **100% standalone, offline-runnable** version of the **Wafra** surplus-food marketplace and charity redistribution platform.

It requires **no internet connection**, **no Supabase account**, and **no `npm install`** — only [Node.js](https://nodejs.org/) (v18+ LTS).

---

## Quick Start

### Option A — Download ZIP (Easiest)
1. Click the green **`<> Code`** button above and choose **`Download ZIP`**.
2. Extract the ZIP folder anywhere on your laptop.
3. **Windows:** Double-click **`START-WAFRA-OFFLINE.bat`**.
   **macOS / Linux:** Open Terminal in the folder and run `node server.cjs` (or `chmod +x start-wafra-offline.sh && ./start-wafra-offline.sh`).
4. Your browser opens **`http://localhost:3000`** automatically!

### Option B — Clone with Git
```bash
git clone https://github.com/Yehia-Elhawy/Waffra-Offline.git
cd Waffra-Offline
node server.cjs
```
Then open **`http://localhost:3000`** in your browser.

> **Custom port:** To run on another port (e.g. `4000`), run `PORT=4000 node server.cjs` (PowerShell: `$env:PORT=4000; node server.cjs`).

---

## Pre-Seeded Demo Accounts

Password for **all** demo accounts: **`Wafra123!`**

| Role | Email | What You Can Test |
| :--- | :--- | :--- |
| **Platform Admin** | `admin@wafra.local` | Approve pending Visa/card payments, verify partners & charities, add new charities, review Pro applications, run subscription jobs |
| **Pro Partner** | `pro@wafra.local` | Active Pro business with seeded surplus meals, incoming orders, and charity surplus donations |
| **Trial Partner** | `partner@wafra.local` | Starter-tier partner (manage menu, subscribe, or apply for Pro) |
| **Charity** | `charity@wafra.local` | Claim open surplus donations from the pool and update delivery status |
| **Customer** | `customer@wafra.local` | Browse meals, add to cart, place card/cash orders, and track delivery live |

*(You can also register brand-new customer or business partner accounts live while offline.)*

---

## Resetting Demo Data

All changes (orders, new users, donations, uploaded images) are saved locally in `data/wafra-db.json` and `data/uploads/`.

- **Windows:** Double-click **`RESET-DEMO-DATA.bat`** to wipe local changes and restore fresh seed data.
- **macOS / Linux:** Delete the `data/` folder (`rm -rf data`) and restart `node server.cjs`.

---

## What's Included
- **`server.cjs`** — Zero-dependency Node.js HTTP server emulating Wafra's auth, database queries, all 25 PostgreSQL RPCs, server-side price/order triggers, and local file uploads.
- **`seed-data.cjs`** — Pre-seeded Egyptian partners, surplus meals, verified charities, sample orders, pending card payment, and donations.
- **`assets/js/supabase-client.js`** — Drop-in offline client shim communicating exclusively with `http://localhost:3000`.
- **All 26 Wafra pages & local assets** — Zero external CDN, Google Fonts, or cloud API requests.
