export type TableName =
  | 'Contacts'
  | 'Documents'
  | 'Medical'
  | 'Life_Insurance'
  | 'Jeevan_Dhara'
  | 'Mediclaim'
  | 'Bank_Accounts'
  | 'Fixed_Deposits'
  | 'Premium_Provisions'
  | 'Maturity_Inflows'
  | 'Lockers_Utilities'
  | 'Properties'
  | 'Wills'
  | 'Alerts';

export interface BaseRecord {
  _id: string;
  [key: string]: string | number | undefined;
}

export interface ContactRecord extends BaseRecord {
  category: string;
  name: string;
  office_address: string;
  residence_address: string;
  phone: string;
  email: string;
  notes: string;
}

export interface DocumentRecord extends BaseRecord {
  doc_type: string;
  member: string;
  number: string;
  issue_date: string;
  expiry_date: string;
  extra_details: string;
  status: string;
  notes: string;
}

export interface MedicalRecord extends BaseRecord {
  record_type: string;
  member: string;
  name: string;
  dosage_or_id: string;
  status: string;
  notes: string;
}

export interface LifeInsuranceRecord extends BaseRecord {
  sr_no: number | string;
  status: string;
  holder: string;
  nominee: string;
  insurer: string;
  policy_no: string;
  client_id: string;
  policy_type: string;
  sum_assured: number | string;
  extra_cover: string;
  start_date: string;
  maturity_date: string;
  table_term: string;
  premium_amount: number | string;
  premium_years: number | string;
  premium_end_year: number | string;
  payment_frequency: string;
  payment_months: string;
  monthly_jan: number | string;
  monthly_feb: number | string;
  monthly_mar: number | string;
  monthly_apr: number | string;
  monthly_may: number | string;
  monthly_jun: number | string;
  monthly_jul: number | string;
  monthly_aug: number | string;
  monthly_sep: number | string;
  monthly_oct: number | string;
  monthly_nov: number | string;
  monthly_dec: number | string;
  notes: string;
}

export interface JeevanDharaRecord extends BaseRecord {
  policy_no: string;
  policy_date: string;
  table_term: string;
  premium: number | string;
  annuity: number | string;
  give_amount: number | string;
  bonus: number | string;
  new_give: number | string;
  due_date: string;
  first_nominee: string;
  second_nominee: string;
  highlight_note: string;
}

export interface MediclaimRecord extends BaseRecord {
  sr_no: string;
  insurer_tpa: string;
  policy_no: string;
  members_cover: string;
  sum_insured: number | string;
  policy_category: string;
  renewal_date: string;
  premium: number | string;
  contact_info: string;
  status: string;
  notes: string;
}

export interface BankAccountRecord extends BaseRecord {
  category: string;
  bank_name: string;
  branch: string;
  customer_id: string;
  holders: string;
  nominee: string;
  account_no: string;
  notes: string;
}

export interface FixedDepositRecord extends BaseRecord {
  source_group: string;
  bank: string;
  account_no: string;
  holder: string;
  joint_holder: string;
  nominee: string;
  branch: string;
  start_date: string;
  maturity_date: string;
  principal: number | string;
  interest_rate: number | string;
  maturity_amount: number | string;
  interest_earned: number | string;
  annual_interest: number | string;
  status: string;
  notes: string;
}

export interface PremiumProvisionRecord extends BaseRecord {
  fy_group: string;
  provision_type: string;
  bank_or_source: string;
  holder: string;
  target_month: string;
  maturity_date: string;
  amount: number | string;
  status: string;
  notes: string;
}

export interface MaturityInflowRecord extends BaseRecord {
  maturity_date: string;
  holder: string;
  nominee: string;
  policy_company: string;
  inflow_description: string;
  estimated_amount: number | string;
  category: string;
  notes: string;
}

export interface LockerUtilityRecord extends BaseRecord {
  item_type: string;
  provider: string;
  location_or_property: string;
  identifier_no: string;
  holders: string;
  key_or_code: string;
  renewal_month: string;
  nominee: string;
  contents_or_notes: string;
}

export interface PropertyRecord extends BaseRecord {
  property_name: string;
  property_type: string;
  status: string;
  ownership_nature: string;
  owners: string;
  society_nominee: string;
  society_name: string;
  share_cert_no: string;
  distinctive_nos: string;
  address: string;
  area_sqft: string;
  cts_survey_no: string;
  registration_no: string;
  index2_no: string;
  rera_oc_cc: string;
  bmc_property_tax_no: string;
  maintenance_parking: string;
  utility_refs: string;
  purchase_date: string;
  purchase_value: number | string;
  estimated_value: number | string;
  loan_mortgage: string;
  society_contact: string;
  original_docs_held: string;
  notes: string;
}

export interface WillRecord extends BaseRecord {
  testator: string;
  will_date: string;
  age_stated: string;
  residence: string;
  execution_status: string;
  family_listed: string;
  immovable_assets: string;
  movable_assets: string;
  primary_bequest: string;
  fallback_chain: string;
  executors: string;
  flagged_issues: string;
  full_text: string;
}

export interface AlertRecord extends BaseRecord {
  severity: string;
  category: string;
  title: string;
  description: string;
  related_section: string;
  status: string;
  created_date: string;
  resolution_notes: string;
}

export interface VaultData {
  Contacts: ContactRecord[];
  Documents: DocumentRecord[];
  Medical: MedicalRecord[];
  Life_Insurance: LifeInsuranceRecord[];
  Jeevan_Dhara: JeevanDharaRecord[];
  Mediclaim: MediclaimRecord[];
  Bank_Accounts: BankAccountRecord[];
  Fixed_Deposits: FixedDepositRecord[];
  Premium_Provisions: PremiumProvisionRecord[];
  Maturity_Inflows: MaturityInflowRecord[];
  Lockers_Utilities: LockerUtilityRecord[];
  Properties: PropertyRecord[];
  Wills: WillRecord[];
  Alerts: AlertRecord[];
}

export const EMPTY_VAULT_DATA: VaultData = {
  Contacts: [],
  Documents: [],
  Medical: [],
  Life_Insurance: [],
  Jeevan_Dhara: [],
  Mediclaim: [],
  Bank_Accounts: [],
  Fixed_Deposits: [],
  Premium_Provisions: [],
  Maturity_Inflows: [],
  Lockers_Utilities: [],
  Properties: [],
  Wills: [],
  Alerts: [],
};

export type FieldType = 'text' | 'number' | 'date' | 'select' | 'textarea';

export interface FieldSchema {
  key: string;
  label: string;
  type: FieldType;
  required?: boolean;
  options?: string[];
  placeholder?: string;
  fullWidth?: boolean;
}

export const TABLE_SCHEMAS: Record<TableName, { title: string; singular: string; fields: FieldSchema[] }> = {
  Contacts: {
    title: 'Contacts & Ready Reference',
    singular: 'Contact',
    fields: [
      { key: 'category', label: 'Category', type: 'select', required: true, options: ['Family Doctor', 'Specialist Doctor', 'Tax Consultant', 'Insurance Agent', 'Stock Broker', 'Lawyer / CA', 'Emergency', 'Other'] },
      { key: 'name', label: 'Full Name / Firm', type: 'text', required: true },
      { key: 'phone', label: 'Phone / Mobile', type: 'text' },
      { key: 'email', label: 'Email', type: 'text' },
      { key: 'office_address', label: 'Office Address', type: 'textarea', fullWidth: true },
      { key: 'residence_address', label: 'Residence Address', type: 'textarea', fullWidth: true },
      { key: 'notes', label: 'Notes', type: 'textarea', fullWidth: true },
    ],
  },
  Documents: {
    title: 'Identity Documents & Cards',
    singular: 'Document / Card',
    fields: [
      { key: 'doc_type', label: 'Document Type', type: 'select', required: true, options: ['Passport', 'Driving License', 'PAN Card', 'Aadhaar Card', 'Credit Card', 'Debit Card', 'Death Certificate', 'Succession / Probate', 'Club / Professional', 'Ration Card', 'Election Card', 'Other'] },
      { key: 'member', label: 'Family Member', type: 'text', required: true, placeholder: 'e.g., Primary Holder or Family' },
      { key: 'number', label: 'Document / Card Number', type: 'text', required: true },
      { key: 'status', label: 'Status', type: 'select', options: ['Valid', 'Active', 'Expired', 'Renewal Pending', 'Keep for Claims', 'Surrendered / Cancelled', 'Archived', 'Closed'] },
      { key: 'issue_date', label: 'Issue Date', type: 'date' },
      { key: 'expiry_date', label: 'Expiry Date', type: 'date' },
      { key: 'extra_details', label: 'Issuing Office / Card Type / Address', type: 'text', fullWidth: true },
      { key: 'notes', label: 'Notes', type: 'textarea', fullWidth: true },
    ],
  },
  Medical: {
    title: 'Medical Records & Medicines',
    singular: 'Medical Record',
    fields: [
      { key: 'record_type', label: 'Record Type', type: 'select', required: true, options: ['Medicine', 'Medical Card', 'Blood Group', 'Allergy / Condition'] },
      { key: 'member', label: 'Family Member', type: 'text', required: true, placeholder: 'Family member name' },
      { key: 'name', label: 'Medicine / Hospital / Label', type: 'text', required: true },
      { key: 'dosage_or_id', label: 'Dosage Schedule / Card ID / Value', type: 'text', required: true, placeholder: 'e.g., 1-0-1, B+, Hospital ID' },
      { key: 'status', label: 'Status', type: 'select', options: ['Active', 'Discontinued', 'PRN / As Needed', 'Archived'] },
      { key: 'notes', label: 'Notes', type: 'textarea', fullWidth: true },
    ],
  },
  Life_Insurance: {
    title: 'Life Insurance Policies',
    singular: 'Life Insurance Policy',
    fields: [
      { key: 'sr_no', label: 'Sr. No.', type: 'number' },
      { key: 'status', label: 'Status', type: 'select', required: true, options: ['Active', 'Paid-Up', 'Annuity', 'Matured', 'Surrendered', 'Archived'] },
      { key: 'holder', label: 'Policy Holder', type: 'text', required: true, placeholder: 'Policy holder full name' },
      { key: 'nominee', label: 'Nominee', type: 'text' },
      { key: 'insurer', label: 'Insurer', type: 'select', required: true, options: ['LIC', 'HDFC Life', 'ICICI Prudential', 'TATA AIA', 'Pramerica Life', 'Max Life', 'SBI Life', 'Other'] },
      { key: 'policy_no', label: 'Policy Number', type: 'text', required: true },
      { key: 'client_id', label: 'Client ID', type: 'text' },
      { key: 'policy_type', label: 'Plan / Policy Type', type: 'text', required: true },
      { key: 'sum_assured', label: 'Sum Assured (₹)', type: 'number' },
      { key: 'extra_cover', label: 'Riders / Extra Cover', type: 'text' },
      { key: 'start_date', label: 'Start Date', type: 'date' },
      { key: 'maturity_date', label: 'Maturity Date (YYYY-MM-DD or Lifetime)', type: 'text' },
      { key: 'table_term', label: 'Table & Term / PPT', type: 'text' },
      { key: 'premium_amount', label: 'Annual / Base Premium (₹)', type: 'number' },
      { key: 'premium_years', label: 'Premium Paying Term (Yrs)', type: 'number' },
      { key: 'premium_end_year', label: 'Last Premium Year (YYYY)', type: 'number' },
      { key: 'payment_frequency', label: 'Frequency', type: 'select', options: ['Annual', 'Half-Yearly', 'Quarterly', 'Monthly', 'Single Pay', 'Paid-Up'] },
      { key: 'payment_months', label: 'Due Month(s)', type: 'text', placeholder: 'e.g., Mar or Mar, Sep or All' },
      { key: 'monthly_jan', label: 'Jan (₹)', type: 'number' },
      { key: 'monthly_feb', label: 'Feb (₹)', type: 'number' },
      { key: 'monthly_mar', label: 'Mar (₹)', type: 'number' },
      { key: 'monthly_apr', label: 'Apr (₹)', type: 'number' },
      { key: 'monthly_may', label: 'May (₹)', type: 'number' },
      { key: 'monthly_jun', label: 'Jun (₹)', type: 'number' },
      { key: 'monthly_jul', label: 'Jul (₹)', type: 'number' },
      { key: 'monthly_aug', label: 'Aug (₹)', type: 'number' },
      { key: 'monthly_sep', label: 'Sep (₹)', type: 'number' },
      { key: 'monthly_oct', label: 'Oct (₹)', type: 'number' },
      { key: 'monthly_nov', label: 'Nov (₹)', type: 'number' },
      { key: 'monthly_dec', label: 'Dec (₹)', type: 'number' },
      { key: 'notes', label: 'Notes', type: 'textarea', fullWidth: true },
    ],
  },
  Jeevan_Dhara: {
    title: 'LIC Jeevan Dhara Policies',
    singular: 'Jeevan Dhara Policy',
    fields: [
      { key: 'policy_no', label: 'Policy Number', type: 'text', required: true },
      { key: 'policy_date', label: 'Policy Date', type: 'date' },
      { key: 'table_term', label: 'Table & Term', type: 'text' },
      { key: 'premium', label: 'Premium (₹)', type: 'number' },
      { key: 'annuity', label: 'Annuity (₹)', type: 'number' },
      { key: 'give_amount', label: 'GIVE Amount (₹)', type: 'number' },
      { key: 'bonus', label: 'Bonus (₹)', type: 'number' },
      { key: 'new_give', label: 'NEW GIVE (₹)', type: 'number' },
      { key: 'due_date', label: 'Due Date', type: 'date' },
      { key: 'first_nominee', label: '1st Nominee', type: 'text' },
      { key: 'second_nominee', label: '2nd Nominee', type: 'text' },
      { key: 'highlight_note', label: 'Notes / Highlights', type: 'text', fullWidth: true },
    ],
  },
  Mediclaim: {
    title: 'Mediclaim / Health Insurance',
    singular: 'Mediclaim Policy',
    fields: [
      { key: 'sr_no', label: 'Sr. No.', type: 'text' },
      { key: 'insurer_tpa', label: 'Insurer & TPA', type: 'text', required: true },
      { key: 'policy_no', label: 'Policy Number', type: 'text', required: true },
      { key: 'policy_category', label: 'Category', type: 'select', options: ['Base Individual', 'Base / Floater', 'Top-Up', 'Super Top-Up', 'Corporate / Group'] },
      { key: 'members_cover', label: 'Members Covered', type: 'text', required: true },
      { key: 'sum_insured', label: 'Sum Insured (₹)', type: 'number' },
      { key: 'renewal_date', label: 'Renewal / Expiry Date', type: 'date' },
      { key: 'premium', label: 'Annual Premium (₹)', type: 'number' },
      { key: 'status', label: 'Status', type: 'select', options: ['Active', 'Needs Renewal Update', 'Verify Active', 'Lapsed', 'Archived'] },
      { key: 'contact_info', label: 'TPA / Agent Contact', type: 'text', fullWidth: true },
      { key: 'notes', label: 'Notes', type: 'textarea', fullWidth: true },
    ],
  },
  Bank_Accounts: {
    title: 'Bank, PPF, Demat & EPF Accounts',
    singular: 'Bank / Investment Account',
    fields: [
      { key: 'category', label: 'Account Category', type: 'select', required: true, options: ['Savings', 'Current (OD)', 'PPF', 'Demat / Trading', 'Post Office NSS', 'EPF / PF', 'NPS', 'Other'] },
      { key: 'bank_name', label: 'Bank / Institution', type: 'text', required: true },
      { key: 'branch', label: 'Branch', type: 'text' },
      { key: 'account_no', label: 'Account / Trading / UAN Number', type: 'text', required: true },
      { key: 'customer_id', label: 'Customer ID / Client ID', type: 'text' },
      { key: 'holders', label: 'Account Holder(s)', type: 'text', required: true },
      { key: 'nominee', label: 'Nominee(s)', type: 'text' },
      { key: 'notes', label: 'Notes', type: 'textarea', fullWidth: true },
    ],
  },
  Fixed_Deposits: {
    title: 'Fixed Deposits Register',
    singular: 'Fixed Deposit',
    fields: [
      { key: 'source_group', label: 'Register Group', type: 'select', required: true, options: ['Active Portfolio', 'Excel Sheet4', 'Word FD Register'] },
      { key: 'bank', label: 'Bank', type: 'text', required: true },
      { key: 'account_no', label: 'FD / Account Number', type: 'text', required: true },
      { key: 'holder', label: 'Primary Holder', type: 'text', required: true },
      { key: 'joint_holder', label: 'Joint Holder(s)', type: 'text' },
      { key: 'nominee', label: 'Nominee', type: 'text' },
      { key: 'branch', label: 'Branch', type: 'text' },
      { key: 'start_date', label: 'Start Date', type: 'date' },
      { key: 'maturity_date', label: 'Maturity Date', type: 'date' },
      { key: 'principal', label: 'Principal Amount (₹)', type: 'number', required: true },
      { key: 'interest_rate', label: 'Interest Rate (%)', type: 'number' },
      { key: 'maturity_amount', label: 'Maturity Amount (₹)', type: 'number' },
      { key: 'interest_earned', label: 'Total Interest (₹)', type: 'number' },
      { key: 'annual_interest', label: 'Annual Interest (₹)', type: 'number' },
      { key: 'status', label: 'Status', type: 'select', options: ['Active', 'Matured', 'Auto-Renewed', 'Closed', 'Archived'] },
      { key: 'notes', label: 'Notes', type: 'textarea', fullWidth: true },
    ],
  },
  Premium_Provisions: {
    title: 'Premium Funding Provisions',
    singular: 'Premium Provision',
    fields: [
      { key: 'fy_group', label: 'Financial Year', type: 'select', required: true, options: ['FY 2025-26', 'FY 2026-27', 'FY 2027-28', 'FY 2028-29', 'FY 2029-30'] },
      { key: 'provision_type', label: 'Provision Type', type: 'select', required: true, options: ['FD Provision', 'LIC Maturity Inflow', 'Policy Maturity Provision', 'Savings / Liquid Fund'] },
      { key: 'bank_or_source', label: 'Bank / Source', type: 'text', required: true },
      { key: 'holder', label: 'Holder', type: 'text', required: true },
      { key: 'target_month', label: 'Target Premium Month', type: 'select', required: true, options: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] },
      { key: 'maturity_date', label: 'Maturity / Availability Date', type: 'date' },
      { key: 'amount', label: 'Amount (₹)', type: 'number', required: true },
      { key: 'status', label: 'Status', type: 'select', options: ['Active', 'Utilized', 'Received', 'Planned', 'Archived'] },
      { key: 'notes', label: 'Notes', type: 'textarea', fullWidth: true },
    ],
  },
  Maturity_Inflows: {
    title: 'Policy Maturity Inflows Calendar',
    singular: 'Maturity Inflow',
    fields: [
      { key: 'maturity_date', label: 'Maturity Date (YYYY-MM-DD or Ongoing)', type: 'text', required: true },
      { key: 'holder', label: 'Policy Holder', type: 'text', required: true },
      { key: 'nominee', label: 'Nominee', type: 'text' },
      { key: 'policy_company', label: 'Policy / Insurer', type: 'text', required: true },
      { key: 'inflow_description', label: 'Expected Payout Description', type: 'text', required: true },
      { key: 'estimated_amount', label: 'Estimated Amount (₹)', type: 'number' },
      { key: 'category', label: 'Category', type: 'select', options: ['Upcoming', 'Long-Term', 'Matured', 'Annuity', 'Term', 'Archived'] },
      { key: 'notes', label: 'Notes', type: 'textarea', fullWidth: true },
    ],
  },
  Lockers_Utilities: {
    title: 'Bank Lockers & Home Utilities',
    singular: 'Locker / Utility',
    fields: [
      { key: 'item_type', label: 'Type', type: 'select', required: true, options: ['Bank Locker', 'Electricity', 'Piped Gas', 'Property Tax', 'Internet / Broadband', 'Other'] },
      { key: 'provider', label: 'Bank / Utility Provider', type: 'text', required: true },
      { key: 'location_or_property', label: 'Branch / Property', type: 'text', required: true },
      { key: 'identifier_no', label: 'Locker No. / Customer No.', type: 'text', required: true },
      { key: 'holders', label: 'Holder(s)', type: 'text' },
      { key: 'key_or_code', label: 'Key / Meter No. / Code', type: 'text' },
      { key: 'renewal_month', label: 'Renewal / Billing Cycle', type: 'text' },
      { key: 'nominee', label: 'Nominee', type: 'text' },
      { key: 'contents_or_notes', label: 'Contents / Notes', type: 'textarea', fullWidth: true },
    ],
  },
  Properties: {
    title: 'Real Estate & Properties (Mumbai)',
    singular: 'Property',
    fields: [
      { key: 'property_name', label: 'Property / Flat & Building Name', type: 'text', required: true, placeholder: 'e.g., Flat 402, Sea View CHS, Bandra West', fullWidth: true },
      { key: 'property_type', label: 'Property Type', type: 'select', required: true, options: ['Residential Flat (CHS)', 'Commercial Office / Gala', 'Shop / Showroom', 'Bungalow / Plot', 'Under Redevelopment', 'Pagdi / Tenancy', 'Weekend / Agricultural Plot', 'Other'] },
      { key: 'status', label: 'Occupancy / Status', type: 'select', required: true, options: ['Self-Occupied', 'Rented / Leased', 'Vacant', 'Under Redevelopment', 'Under Construction', 'Sold', 'Archived'] },
      { key: 'ownership_nature', label: 'Tenure / Land Nature', type: 'select', options: ['Co-op Housing Society (Conveyed)', 'Deemed Conveyance CHS', 'Collector / Leasehold Land', 'MHADA', 'CIDCO / MMRDA', 'Pagdi / Old Tenancy', 'Freehold / Independent', 'Builder Agreement (Pre-CHS)', 'Other'] },
      { key: 'area_sqft', label: 'Area (RERA Carpet / Built-Up sq.ft.)', type: 'text', placeholder: 'e.g., 980 sq.ft. Carpet / 1,180 Built-Up' },
      { key: 'owners', label: 'Registered Owner(s) & Share %', type: 'text', required: true, placeholder: 'e.g., Mehul (50%), Rachana (50%)' },
      { key: 'society_nominee', label: 'CHS Nominee(s) (Form 14)', type: 'text', placeholder: 'Nominee name(s) registered with Society' },
      { key: 'society_name', label: 'Co-op Housing Society (CHS) Name & Reg. No.', type: 'text', placeholder: 'e.g., Sea View CHS Ltd. (BOM/HSG/12345)', fullWidth: true },
      { key: 'share_cert_no', label: 'Share Certificate Number', type: 'text', placeholder: 'e.g., SC-042' },
      { key: 'distinctive_nos', label: 'Distinctive Share Nos. & Count', type: 'text', placeholder: 'e.g., 5 Shares: 0021 to 0025 (@ ₹50)' },
      { key: 'address', label: 'Full Mumbai Address (Flat, Wing, Floor, Locality, PIN)', type: 'textarea', fullWidth: true, placeholder: 'Flat No., Wing, Floor, Building/CHS, Road, Suburb, Mumbai 400XXX' },
      { key: 'cts_survey_no', label: 'CTS / C.S. No., Village, Taluka & BMC Ward', type: 'text', placeholder: 'e.g., CTS 412/B, Village Bandra, H-West Ward', fullWidth: true },
      { key: 'registration_no', label: 'Agreement Registration No. & SRO', type: 'text', placeholder: 'e.g., BDR-1/4567/2018' },
      { key: 'index2_no', label: 'Index II / Stamp Duty Reference', type: 'text', placeholder: 'Sub-Registrar Office, Stamp Duty Paid, Index II Ref' },
      { key: 'rera_oc_cc', label: 'MahaRERA / OC / CC / Conveyance Status', type: 'text', placeholder: 'e.g., Full OC Received · Conveyance Deed Executed', fullWidth: true },
      { key: 'bmc_property_tax_no', label: 'BMC Property Tax SAC No.', type: 'text', placeholder: '15-digit BMC SAC Number' },
      { key: 'maintenance_parking', label: 'Monthly Maintenance & Parking Slot(s)', type: 'text', placeholder: 'e.g., ₹8,500/mo · Stilt Parking #14' },
      { key: 'utility_refs', label: 'Electricity (BEST/Adani/Tata) & MGL Gas No.', type: 'text', placeholder: 'CA No. & MGL BP No.', fullWidth: true },
      { key: 'purchase_date', label: 'Purchase / Agreement Date', type: 'date' },
      { key: 'purchase_value', label: 'Purchase / Agreement Value (₹)', type: 'number' },
      { key: 'estimated_value', label: 'Estimated Market Value (₹)', type: 'number' },
      { key: 'loan_mortgage', label: 'Home Loan / Mortgage / Title Docs Custody', type: 'text', placeholder: 'e.g., Loan-Free · Originals in HDFC Locker #42' },
      { key: 'society_contact', label: 'Society Office / Secretary / Manager Contact', type: 'text', placeholder: 'Name, Phone & Email', fullWidth: true },
      { key: 'original_docs_held', label: 'Original Documents Held / Custody Checklist', type: 'textarea', fullWidth: true, placeholder: 'Share Certificate, Registered Sale Agreement, Index II, Chain of Agreements, OC, Possession Letter, Nomination Form 14, NOC' },
      { key: 'notes', label: 'Redevelopment / Tenant (Leave & License) / Notes', type: 'textarea', fullWidth: true, placeholder: 'L&L Reg No., Deposit, Expiry, Redevelopment DA/PAAA terms, etc.' },
    ],
  },
  Wills: {
    title: 'Wills & Estate Planning',
    singular: 'Will Record',
    fields: [
      { key: 'testator', label: 'Testator Name', type: 'text', required: true },
      { key: 'will_date', label: 'Will Date', type: 'date' },
      { key: 'age_stated', label: 'Age & Occupation Stated', type: 'text' },
      { key: 'execution_status', label: 'Execution Status', type: 'select', options: ['Unsigned Draft (.doc)', 'Signed (Unregistered)', 'Signed & Registered', 'Needs Revision', 'Archived'] },
      { key: 'residence', label: 'Residence Stated', type: 'text', fullWidth: true },
      { key: 'family_listed', label: 'Family Members Listed', type: 'textarea', fullWidth: true },
      { key: 'immovable_assets', label: 'Immovable Properties Covered', type: 'textarea', fullWidth: true },
      { key: 'movable_assets', label: 'Movable Properties Covered', type: 'textarea', fullWidth: true },
      { key: 'primary_bequest', label: 'Primary Bequest Summary', type: 'textarea', fullWidth: true },
      { key: 'fallback_chain', label: 'Contingency / Fallback Chain', type: 'textarea', fullWidth: true },
      { key: 'executors', label: 'Executors', type: 'textarea', fullWidth: true },
      { key: 'flagged_issues', label: 'Drafting / Legal Issues Flagged', type: 'textarea', fullWidth: true },
      { key: 'full_text', label: 'Full Will Text', type: 'textarea', fullWidth: true },
    ],
  },
  Alerts: {
    title: 'Alerts & Audit Action Items',
    singular: 'Alert / Action Item',
    fields: [
      { key: 'severity', label: 'Severity', type: 'select', required: true, options: ['High', 'Medium', 'Low'] },
      { key: 'category', label: 'Category', type: 'text', required: true },
      { key: 'title', label: 'Title', type: 'text', required: true, fullWidth: true },
      { key: 'description', label: 'Description', type: 'textarea', required: true, fullWidth: true },
      { key: 'related_section', label: 'Related Section', type: 'select', options: ['Documents', 'Life_Insurance', 'Mediclaim', 'Fixed_Deposits', 'Bank_Accounts', 'Properties', 'Wills', 'Contacts', 'Lockers_Utilities'] },
      { key: 'status', label: 'Status', type: 'select', required: true, options: ['Open', 'In Progress', 'Resolved', 'Archived'] },
      { key: 'created_date', label: 'Date Flagged', type: 'date' },
      { key: 'resolution_notes', label: 'Resolution Notes', type: 'textarea', fullWidth: true },
    ],
  },
};
