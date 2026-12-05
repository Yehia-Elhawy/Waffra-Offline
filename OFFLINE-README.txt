====================================================================
  WAFRA (وفرة) — FULL OFFLINE EDITION
====================================================================

This folder is a 100% standalone, offline-capable copy of Wafra.
It requires NO internet connection, NO Supabase cloud access, and
NO npm packages — only Node.js (already installed on your laptop).

--------------------------------------------------------------------
1. HOW TO RUN
--------------------------------------------------------------------
  Double-click:  START-WAFRA-OFFLINE.bat

  - A local server starts at:  http://localhost:3000
  - Your browser opens automatically to the Wafra homepage.
  - Keep the black terminal window open while using the app.
  - Close the window (or press Ctrl+C) when finished.

  (Optional) To run on a different port, open PowerShell here and run:
    $env:PORT=4000; node server.cjs

--------------------------------------------------------------------
2. PRE-SEEDED DEMO ACCOUNTS (Password for ALL: Wafra123!)
--------------------------------------------------------------------
  Role             Email                      What to show
  ---------------  -------------------------  ----------------------
  Platform Admin   admin@wafra.local          Approve card payments,
                                              verify partners/charities,
                                              add new charities, review
                                              Pro applications, run jobs
  Pro Partner      pro@wafra.local            Active Pro partner with
                                              menu items, orders &
                                              surplus donations
  Trial Partner    partner@wafra.local        Trial partner on Starter
                                              tier (can subscribe/apply)
  Charity          charity@wafra.local        Claim open surplus pool
                                              donations & track delivery
  Customer         customer@wafra.local       Browse meals, cart, card/
                                              cash checkout, live track

  You can also register brand-new customer or partner accounts live!

--------------------------------------------------------------------
3. WHERE DATA IS STORED & HOW TO RESET
--------------------------------------------------------------------
  - Database file:  data\wafra-db.json   (auto-created on first run)
  - Uploaded files: data\uploads\        (logos, meal photos, proofs)
  - To restore clean demo data before a presentation:
      Double-click RESET-DEMO-DATA.bat

--------------------------------------------------------------------
4. NOTES
--------------------------------------------------------------------
  - Zero external CDN requests (Supabase JS & Google Fonts removed).
  - Completely separate from your online Git/Vercel repo (e:\Waffra\Waffra).
====================================================================
