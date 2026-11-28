# Family Vault OS — Wealth, Policies & Records Dashboard

A private, password-protected Family Vault dashboard built with **React + TypeScript + Tailwind CSS + Recharts**, backed by a **private Google Sheet + Google Apps Script Web App API**.

> **Zero-Leak Security Architecture:** No personal data, financial figures, account numbers, or real passwords are stored in this repository. All family data lives strictly in your **Restricted (Private) Google Sheet**, and your hard-coded password is verified **server-side** inside Google Apps Script on every read and write request.

---

## Modules Included (Full Add / Edit / Delete Synced to Google Sheets)

1. **Command Center (Overview):** Active Life Cover KPIs, Monthly Premium vs. Provision Bar Chart, Live 10-Year YoY Projection (2025–2034), Insurer Breakdown, Upcoming Maturities & Urgent Alerts.
2. **Life Insurance & Premium Schedule:** Active/Paid-Up/Annuity/Matured policies, Jan–Dec Monthly Matrix with Shortfall/Surplus, Auto-Reconciled YoY Projection, Maturity Inflows Calendar, and LIC Jeevan Dhara table.
3. **Fixed Deposits & Premium Provisions:** FY-grouped earmarked FD/Policy provisions + complete FD Register with live interest/maturity totals.
4. **Banking, PPF, Demat & EPF:** Savings, Current/OD, PPF, Post Office NSS, Trading/Demat accounts, and EPF UANs with Privacy Masking & 1-click Copy.
5. **Mediclaim & Health:** Health insurance policies, Blood Groups, Hospital/CGHS cards, and per-member Daily Medicines.
6. **Identity Documents & Cards:** Passports, Driving Licenses (with live expiry badges), PAN, Aadhaar, Credit/Debit Cards (masked by default), Election/Ration cards & Club memberships.
7. **Lockers & Utilities:** Bank Lockers, Electricity & Piped Gas accounts.
8. **Ready Reference Contacts:** Doctors, Insurance Agents, Stock Brokers, and Tax Consultants.
9. **Wills & Estate Planning:** Structured bequest summaries, legal/drafting audit flags, and expandable full Will text reader/editor.
10. **Alerts & Audit Tracker:** Track expiries, missing nominees, and reconciliation items with 1-click Resolve/Reopen.

---

## 3-Minute Google Sheet Setup

1. Open your **private Google Sheet** (keep Google Drive sharing set to **Restricted**).
2. Click **Extensions → Apps Script**.
3. Delete any placeholder code and paste the full contents of [`apps-script/Code.gs`](./apps-script/Code.gs).
4. At line 20 of `Code.gs`, change `VAULT_PASSWORD` to your chosen hard-coded secret password:
   ```javascript
   const VAULT_PASSWORD = 'YourStrongSecretPassword';
   ```
5. Click **Deploy → New deployment**:
   - Select type: **Web app**
   - Execute as: **Me**
   - Who has access: **Anyone** *(safe: the script rejects every call without your exact `VAULT_PASSWORD`, and your Sheet stays private)*
   - Click **Deploy** and authorize permissions when prompted.
6. Copy the **Web app URL** (ends with `/exec`).
7. Open the live dashboard, paste the Web App URL, and unlock with your `VAULT_PASSWORD`.
8. Go to **Google Sheet Sync** in the sidebar → click **Upload & Seed JSON to Sheet** → select your local `family-vault-seed.json` file to automatically create and populate all 13 formatted tabs in one click!

---

## Local Development

```bash
npm install
npm run dev
```

Build production bundle:

```bash
npm run build
```
