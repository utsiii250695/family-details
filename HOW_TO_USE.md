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

### Step-by-Step Workflow
1. Choose a **Destination Section** (or keep **Auto-Detect**).
2. Drop or select a **PDF / JPG** file.
   - Runs **100% locally in your browser** (PDF.js for text PDFs; Tesseract.js OCR for scanned PDFs and photos) — documents never leave your device.
3. **Review extracted fields** side-by-side with the document preview:
   - Edit any highlighted field directly if OCR misread a character.
   - Expand **Raw Extracted Text** to inspect or copy anything else from the document.
   - Switch **Save Into** to re-map the extracted text to a different table without re-scanning.
   - For Aadhaar cards or Death Certificates, use **Use Address / DOB / DOD in Member Profile** to update a member's profile directly.
4. Click **Save Directly to Sheet** for 1-click saving, or **Open in Full Form** / **Open in Member Form** to review all fields first.

### Optional: AI Vision Mode (for Handwritten / Complex Scans)
1. Inside the scanner modal, click **Optional: AI Vision Mode**.
2. Check **Enable Gemini AI Vision** and paste your own Gemini API key.
   - The key is stored **only in your browser's `localStorage`** (never saved to GitHub or Google Sheets).
3. Leave it unchecked to keep extraction 100% private and on-device.

---

## 5. Privacy Masking & Shortcuts

- **Search anywhere:** Press `⌘K` (Mac) or `Ctrl+K` (Windows) to jump to the global search bar.
- **Mask sensitive values:** Click **Visible / Masked** in the top bar to hide account numbers, IDs, and financial figures. Revealing masked values requires re-entering your vault password.
- **Sync manually:** Click the refresh icon in the top bar anytime to pull the latest edits from your Google Sheet.
