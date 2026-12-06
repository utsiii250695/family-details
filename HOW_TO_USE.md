# Family Vault Dashboard — How-to-Use Guide

A quick practical reference for using the Family Vault dashboard, including **Residential & Office Addresses**, **Date of Death**, **Living-Only Default View**, and **PDF / JPG Data Fetching**.

---

## 1. Residential Address & Office Address

### Family Members
1. Open **Family Members** from the sidebar (or bottom nav on mobile).
2. Click **Add Family Member** (for a new person) or **Edit** on any existing member card.
3. Fill in:
   - **Residential Address** (Flat / House No., Building, Street, City, State, PIN)
   - **Office Address** (Company / Clinic / Business Name, Floor, Street, City, PIN)
4. Click **Save Profile** (or **Save Member to Sheet**).

**Where addresses appear:**
- Displayed directly on each member's card with a **1-click Copy** button next to each address.
- Displayed in **Deceased Estate Dossiers** as *Last Residential Address* / *Last Office Address* for claim and legal paperwork.
- Fully searchable via the top search bar (`⌘K` / `Ctrl+K`).

### External Contacts (Doctors, Tax Advisors, Agents, Brokers)
- Open **Contacts** → click **Add Contact** or the **Edit** icon on any contact card to store both **Office Address** and **Residence Address**.

---

## 2. Date of Death

1. Open **Family Members** → click **Edit** on the member's card.
2. Select the **Date of Death** using the date picker.
   - Entering a Date of Death **automatically sets Member Status to `Deceased`**.
   - Switching **Member Status** back to `Living` automatically clears the Date of Death.
   - Blood Group remains preserved on the profile.
3. Click **Save Profile**.

**What happens automatically when a member is marked Deceased:**
- A **Date of Death** badge and age at passing (if DOB is recorded) appear on their card.
- An automatic **Relevant Documents & Estate Settlement Dossier** (*View Relevant Docs*) scans all 13 tabs and organizes:
  - Essential IDs to keep ready (Death Certificate, PAN for final ITR, Aadhaar for KYC).
  - Life Insurance policies eligible for death/annuity claims.
  - Bank, PPF, Demat, EPF, FD, and Locker transmission/closure actions.
  - Nominee/beneficiary updates needed on surviving family members' policies, bank accounts, and Wills.
  - Cards and memberships to cancel/archive (while silencing irrelevant Passport/DL renewal alerts).
- Quick-adding a **Death Certificate** from the card or dossier automatically pre-fills the Date of Death.

---

## 3. Default "Living Only" View

By default, every time you open the dashboard it shows **only living family members' details** across:
- **Overview** (KPIs, cover totals, premium charts, upcoming maturities)
- **Family Members** directory and **Member filter pills**
- **Life Insurance**, **FDs & Provisions**, **Banking**, **Mediclaim & Health**, **IDs & Cards**, **Lockers**, and **Wills**

### Smart Preservation Rules
- **Joint accounts / FDs / Mediclaim:** Any joint record that includes at least one living holder stays visible.
- **Family & HUF records:** Shared `Family` / `All` / `HUF` items always stay visible.
- **Indian middle names:** Matching uses first-name logic so a living child or spouse sharing a deceased parent/spouse's name as their middle name is never hidden.
- **Backups:** Exporting a JSON backup from **Google Sheet Sync** always exports **all** records (both living and deceased).

### Switching Between "Living Only" and "Include Deceased"
- Click **Living Only** in the top header bar (or **Include Deceased** in the **Family Members** header) to view deceased members, their historical records, and their Estate Dossiers.
- Click the toggle again at any time to return to **Living Only**.

---

## 4. Fetching Data from PDF / JPG

You can extract data from PDFs and photos directly into the vault without manual typing.

### Where to Open the Scanner
- **Top Bar:** Click **Scan PDF/JPG**
- **Sidebar / Mobile "More" menu:** Click **Fetch from PDF / JPG**
- **IDs & Cards tab:** Click **Fetch from PDF / JPG**
- **Inside Add/Edit Member or Add/Edit Record forms:** Click **Fetch from PDF / JPG** in the modal header to auto-fill that specific form.

### Supported Files & Documents
- **Formats:** `.pdf` (digital and scanned), `.jpg`, `.jpeg`, `.png`, `.webp` (including mobile camera photos).
- **Encrypted PDFs:** Password-protected PDFs (e-Aadhaar, e-PAN, bank/insurance statements) prompt for the PDF password inline before extracting.
- **Auto-Detected Document Types:**
  - Identity Documents: PAN Card, Aadhaar Card (with Residential Address), Passport (including MRZ), Driving License, Death Certificate (with Date of Death), Credit/Debit Cards
  - Financial & Insurance: Life Insurance Policy schedules, Mediclaim / Health policies, Fixed Deposit receipts, Bank / PPF / Demat / EPF statements
  - Family & Utilities: Electricity / Piped Gas bills, Bank Lockers, Medical prescriptions / Blood Group reports, Contacts / Visiting Cards, Wills, and Family Member Profiles

### Step-by-Step Workflow (3 Steps)
1. **Step 1 — Upload & Extract:**
   - Choose **On-Device OCR (Offline)** (free, no password needed) or **Gemini AI Vision (Password Required)** for complex scans, handwriting, and multi-row PDFs (e.g., FD statements, policy schedules, prescriptions).
   - Pick a **Document Type / Destination Section** (or keep **Auto-Detect**) and optionally select **Applies to Family Member** (or leave as Auto-Detect), then drop or select a **PDF / JPG** file.
2. **Step 2 — Edit Extracted Fields & Choose Append vs Replace:**
   - Review or edit extracted fields side-by-side with the document preview (supports editing multiple extracted rows when scanning multi-item PDFs).
   - Switch **Target Section** anytime without re-scanning.
   - Choose how the data should be saved:
     - **Append — Add as New Record(s):** Adds new row(s) while keeping all existing rows untouched.
     - **Append / Merge into Existing Record (or Member Profile):** Fills only blank fields and appends notes on a matched/selected existing record without overwriting existing values.
     - **Replace Existing Record (or Member Profile):** Overwrites all fields of one selected record (e.g., renewed Passport, updated policy, or changed address).
     - **Full Replace Section:** Replaces all existing rows in the target tab (or only the matched family member's rows) with the extracted PDF records.
3. **Step 3 — Preview Changes Before Finalising:**
   - Inspect the **Before → After** diff table (showing added, appended, replaced, and cleared fields) or the exact list of rows being removed and added.
   - Click **Back to Edit** to tweak fields or switch Append/Replace, or click **Confirm & Save** to finalise to Google Sheets.

### Password-Protected Gemini AI Vision (Pre-configured via `.env`)
1. The Gemini API key is pre-configured in `.env` (`GEMINI_API_KEY`, gitignored and never displayed in the UI; for GitHub Pages deployments, add `GEMINI_API_KEY` as a GitHub Actions Repository Secret).
2. Inside the scanner modal, click **Gemini AI Vision** and enter your **Family Vault password** (or a separate `GEMINI_ACCESS_PASSWORD` if configured in `.env`) to unlock AI Vision for the current browser session.
3. Locking the Vault, clicking **Lock Gemini AI**, or refreshing the page immediately clears the unlocked session and requires the password again.

---

## 5. Archive Data (Historical & Replaced Records)

To keep main tabs focused strictly on **active** records, historical items are automatically moved out of the main tabs into **Archive Data** (tucked at the bottom of the Sidebar under **Database** / bottom of **More** on mobile):
- **Fixed Deposits:** `Matured`, `Closed`, and `Archived` FDs (active and `Auto-Renewed` FDs stay in the main tab).
- **Premium Provisions:** `Utilized`, `Received`, and `Archived` provisions.
- **Health Insurance (Mediclaim):** `Lapsed`, `Expired`, `Closed`, `Archived` policies, and historical policies more than 1 year past their renewal date.
- **Life Insurance & Maturity Inflows:** `Matured`, `Surrendered`, `Lapsed`, and `Archived` policies/inflows.
- **IDs & Cards / Medicines:** `Expired`, `Surrendered / Cancelled`, `Discontinued`, and `Archived` items.
- **PDF/JPG Replace:** By default, replacing a record or section via PDF/JPG upload moves the previous version(s) into **Archive Data** instead of deleting them.
- **1-Click Archive & Restore:** Edit any record to **Archive** it manually, or click **Restore** on any entry inside **Archive Data** to bring it straight back to its active tab. Each tab with archived items also displays a subtle `Archive (N)` pill in its header for quick access.

---

## 6. Properties (Mumbai Real Estate & CHS Records)

Open **Properties** under **Wealth & Policies** to track residential flats, commercial offices/galas, shops, bungalows, or redevelopment properties with all Mumbai-specific fields:
- **Co-op Housing Society (CHS):** Society Name & Registration No., **Share Certificate No.**, **Distinctive Share Nos.**, **Form 14 Nominee** (flags missing nominations), Monthly Maintenance & Parking Slot(s), and Society Office contact.
- **Mumbai Land, Tax & Legal Records:** **CTS / C.S. No., Village & BMC Ward**, **BMC Property Tax SAC No.** (15-digit), **Agreement Registration No. & SRO**, **Index II / Stamp Duty Ref**, **MahaRERA / OC / CC / Conveyance status**, Electricity (BEST/Adani/Tata) & MGL Gas references, Valuation & Purchase cost, Loan/Title Deed Custody, Original Documents checklist, and Redevelopment / Leave & License notes.
- **PDF/JPG Scanning:** Click **Scan Property PDF / JPG** to extract details from Share Certificates, Index II, Sale Agreements, or BMC Property Tax bills.
- **Archive Support:** Marking a property as `Sold` or `Archived` moves it cleanly into **Archive Data**.

---

## 7. Privacy Masking & Shortcuts

- **Search anywhere:** Press `⌘K` (Mac) or `Ctrl+K` (Windows) to jump to the global search bar.
- **Mask sensitive values:** Click **Visible / Masked** in the top bar to hide account numbers, IDs, and financial figures. Revealing masked values requires re-entering your vault password.
- **Sync manually:** Click the refresh icon in the top bar anytime to pull the latest edits from your Google Sheet.
