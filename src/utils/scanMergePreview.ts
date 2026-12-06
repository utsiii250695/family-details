import {
  BaseRecord,
  ContactRecord,
  TABLE_SCHEMAS,
  TableName,
} from '../types/vault';
import { matchesPrimaryPerson } from './formatters';
import { parseMemberMeta, parseMemberOffice } from './memberMeta';

export type TableSaveMode =
  | 'append_rows'
  | 'merge_record'
  | 'replace_record'
  | 'replace_table';

export type MemberSaveMode =
  | 'append_new_member'
  | 'merge_member'
  | 'replace_member';

export type FieldChangeStatus =
  | 'added'
  | 'appended'
  | 'replaced'
  | 'cleared'
  | 'kept'
  | 'unchanged';

export interface FieldDiffRow {
  key: string;
  label: string;
  before: string;
  after: string;
  status: FieldChangeStatus;
}

export interface RecordMatchCandidate {
  record: BaseRecord;
  score: number;
  reason: string;
}

export const MEMBER_PROFILE_FIELDS: {
  key: string;
  label: string;
  type: 'text' | 'date' | 'textarea' | 'select';
  required?: boolean;
  options?: string[];
}[] = [
  { key: 'fullName', label: 'Full Name', type: 'text', required: true },
  { key: 'shortName', label: 'Short Name', type: 'text' },
  { key: 'relationship', label: 'Relationship', type: 'text' },
  { key: 'dob', label: 'Date of Birth', type: 'date' },
  { key: 'dateOfDeath', label: 'Date of Death', type: 'date' },
  { key: 'lifeStatus', label: 'Member Status', type: 'select', options: ['Living', 'Deceased'] },
  { key: 'bloodGroup', label: 'Blood Group', type: 'text' },
  { key: 'phone', label: 'Mobile Number', type: 'text' },
  { key: 'email', label: 'Email Address', type: 'text' },
  { key: 'residentialAddress', label: 'Residential Address', type: 'textarea' },
  { key: 'officeAddress', label: 'Office Address', type: 'textarea' },
  { key: 'notes', label: 'Notes', type: 'textarea' },
  { key: 'pan', label: 'PAN Number', type: 'text' },
  { key: 'aadhaar', label: 'Aadhaar Number', type: 'text' },
  { key: 'passportNo', label: 'Passport Number', type: 'text' },
  { key: 'dlNo', label: 'Driving License No.', type: 'text' },
];

const APPENDABLE_TEXT_KEYS = new Set([
  'notes',
  'extra_details',
  'contents_or_notes',
  'flagged_issues',
  'resolution_notes',
  'highlight_note',
]);

function normToken(v: unknown): string {
  return String(v ?? '').trim().toLowerCase();
}

function normId(v: unknown): string {
  return String(v ?? '').replace(/[^a-z0-9]/gi, '').toLowerCase();
}

function asStr(v: unknown): string {
  return v === null || v === undefined ? '' : String(v).trim();
}

export function formatRecordSummary(table: TableName, rec: Record<string, unknown>): string {
  const parts: string[] = [];
  const push = (v: unknown) => {
    const s = asStr(v);
    if (s) parts.push(s);
  };

  switch (table) {
    case 'Documents':
      push(rec.doc_type);
      push(rec.member);
      push(rec.number);
      break;
    case 'Life_Insurance':
      push(rec.insurer);
      push(rec.policy_no);
      push(rec.holder);
      push(rec.policy_type);
      break;
    case 'Jeevan_Dhara':
      push(rec.policy_no);
      push(rec.policy_date);
      push(rec.first_nominee);
      break;
    case 'Mediclaim':
      push(rec.insurer_tpa);
      push(rec.policy_no);
      push(rec.members_cover);
      break;
    case 'Fixed_Deposits':
      push(rec.bank);
      push(rec.account_no);
      push(rec.holder);
      if (asStr(rec.principal)) push(`₹${asStr(rec.principal)}`);
      break;
    case 'Bank_Accounts':
      push(rec.bank_name);
      push(rec.category);
      push(rec.account_no);
      push(rec.holders);
      break;
    case 'Medical':
      push(rec.record_type);
      push(rec.member);
      push(rec.name);
      push(rec.dosage_or_id);
      break;
    case 'Lockers_Utilities':
      push(rec.item_type);
      push(rec.provider);
      push(rec.identifier_no);
      push(rec.location_or_property);
      break;
    case 'Properties':
      push(rec.property_name);
      push(rec.share_cert_no ? `SC: ${asStr(rec.share_cert_no)}` : '');
      push(rec.owners);
      break;
    case 'Contacts':
      push(rec.category);
      push(rec.name);
      push(rec.phone);
      break;
    case 'Wills':
      push(rec.testator);
      push(rec.will_date);
      push(rec.execution_status);
      break;
    case 'Premium_Provisions':
      push(rec.fy_group);
      push(rec.bank_or_source);
      push(rec.holder);
      push(rec.target_month);
      break;
    case 'Maturity_Inflows':
      push(rec.maturity_date);
      push(rec.policy_company);
      push(rec.holder);
      break;
    case 'Alerts':
      push(rec.severity);
      push(rec.category);
      push(rec.title);
      break;
  }

  return parts.length > 0 ? parts.join(' · ') : `Record ${asStr(rec._id) || '(untitled)'}`;
}

export function getPreviewColumnsForTable(table: TableName): { key: string; label: string }[] {
  const preferred: Record<TableName, string[]> = {
    Documents: ['doc_type', 'member', 'number', 'expiry_date', 'status'],
    Life_Insurance: ['insurer', 'policy_no', 'holder', 'sum_assured', 'premium_amount', 'status'],
    Jeevan_Dhara: ['policy_no', 'policy_date', 'premium', 'annuity', 'first_nominee'],
    Mediclaim: ['insurer_tpa', 'policy_no', 'members_cover', 'sum_insured', 'renewal_date'],
    Fixed_Deposits: ['bank', 'account_no', 'holder', 'principal', 'maturity_date', 'maturity_amount'],
    Bank_Accounts: ['category', 'bank_name', 'account_no', 'holders', 'nominee'],
    Medical: ['record_type', 'member', 'name', 'dosage_or_id', 'status'],
    Lockers_Utilities: ['item_type', 'provider', 'identifier_no', 'holders', 'location_or_property'],
    Properties: ['property_name', 'property_type', 'owners', 'share_cert_no', 'bmc_property_tax_no', 'status'],
    Contacts: ['category', 'name', 'phone', 'email'],
    Wills: ['testator', 'will_date', 'execution_status', 'executors'],
    Premium_Provisions: ['fy_group', 'bank_or_source', 'holder', 'target_month', 'amount'],
    Maturity_Inflows: ['maturity_date', 'policy_company', 'holder', 'estimated_amount'],
    Alerts: ['severity', 'category', 'title', 'status'],
  };
  const schema = TABLE_SCHEMAS[table];
  const keys = preferred[table] || schema.fields.slice(0, 5).map((f) => f.key);
  return keys
    .map((k) => schema.fields.find((f) => f.key === k))
    .filter((f): f is NonNullable<typeof f> => Boolean(f))
    .map((f) => ({ key: f.key, label: f.label }));
}

export function getMemberFieldKeyForTable(table: TableName): string | null {
  switch (table) {
    case 'Documents':
    case 'Medical':
      return 'member';
    case 'Life_Insurance':
    case 'Fixed_Deposits':
    case 'Premium_Provisions':
    case 'Maturity_Inflows':
      return 'holder';
    case 'Bank_Accounts':
    case 'Lockers_Utilities':
      return 'holders';
    case 'Properties':
      return 'owners';
    case 'Mediclaim':
      return 'members_cover';
    case 'Wills':
      return 'testator';
    default:
      return null;
  }
}

export function recordBelongsToMember(
  table: TableName,
  record: BaseRecord,
  memberShortName: string
): boolean {
  const key = getMemberFieldKeyForTable(table);
  if (!key || !memberShortName.trim()) return false;
  return matchesPrimaryPerson(String(record[key] ?? ''), memberShortName.trim());
}

export function detectCommonMemberName(
  table: TableName,
  records: Record<string, string>[]
): string {
  const key = getMemberFieldKeyForTable(table);
  if (!key || records.length === 0) return '';
  const names = records
    .map((r) => asStr(r[key]))
    .filter(Boolean)
    .map((n) => n.split(/\s+/)[0] || n);
  if (names.length === 0) return '';
  const firstLow = names[0].toLowerCase();
  if (names.every((n) => n.toLowerCase() === firstLow)) {
    return names[0];
  }
  return '';
}

export function findMatchingRecords(
  table: TableName,
  incoming: Record<string, string>,
  existingRows: BaseRecord[]
): RecordMatchCandidate[] {
  const results: RecordMatchCandidate[] = [];

  for (const row of existingRows) {
    let score = 0;
    let reason = '';

    // 1. Exact identifier match
    const idKeys: Record<TableName, string[]> = {
      Documents: ['number'],
      Life_Insurance: ['policy_no'],
      Jeevan_Dhara: ['policy_no'],
      Mediclaim: ['policy_no'],
      Fixed_Deposits: ['account_no'],
      Bank_Accounts: ['account_no'],
      Lockers_Utilities: ['identifier_no'],
      Properties: ['share_cert_no', 'bmc_property_tax_no', 'registration_no'],
      Contacts: ['phone', 'email'],
      Medical: ['dosage_or_id'],
      Wills: [],
      Premium_Provisions: [],
      Maturity_Inflows: [],
      Alerts: [],
    };

    for (const k of idKeys[table]) {
      const a = normId(incoming[k]);
      const b = normId(row[k]);
      if (a.length >= 4 && b.length >= 4 && a === b) {
        score = Math.max(score, 100);
        reason = `Matched by ${k.replace(/_/g, ' ')}`;
      }
    }

    // 2. Semantic secondary match
    if (score < 100) {
      if (table === 'Documents') {
        const sameType = normToken(incoming.doc_type) && normToken(incoming.doc_type) === normToken(row.doc_type);
        const samePerson =
          asStr(incoming.member) &&
          asStr(row.member) &&
          (normToken(incoming.member) === normToken(row.member) ||
            matchesPrimaryPerson(asStr(row.member), asStr(incoming.member)) ||
            matchesPrimaryPerson(asStr(incoming.member), asStr(row.member)));
        if (sameType && samePerson) {
          score = 85;
          reason = `Matched ${asStr(row.doc_type)} for ${asStr(row.member)}`;
        }
      } else if (table === 'Medical') {
        const samePerson =
          asStr(incoming.member) &&
          asStr(row.member) &&
          matchesPrimaryPerson(asStr(row.member), asStr(incoming.member));
        const sameName = normToken(incoming.name) && normToken(incoming.name) === normToken(row.name);
        const sameBlood =
          normToken(incoming.record_type) === 'blood group' &&
          normToken(row.record_type) === 'blood group';
        if (samePerson && (sameName || sameBlood)) {
          score = 85;
          reason = `Matched ${asStr(row.name || row.record_type)} for ${asStr(row.member)}`;
        }
      } else if (table === 'Contacts') {
        if (normToken(incoming.name) && normToken(incoming.name) === normToken(row.name)) {
          score = 85;
          reason = `Matched contact name`;
        }
      } else if (table === 'Wills') {
        if (
          asStr(incoming.testator) &&
          asStr(row.testator) &&
          matchesPrimaryPerson(asStr(row.testator), asStr(incoming.testator))
        ) {
          score = 85;
          reason = `Matched testator ${asStr(row.testator)}`;
        }
      } else if (table === 'Life_Insurance') {
        const sameInsurer = normToken(incoming.insurer) && normToken(incoming.insurer) === normToken(row.insurer);
        const sameHolder =
          asStr(incoming.holder) &&
          asStr(row.holder) &&
          matchesPrimaryPerson(asStr(row.holder), asStr(incoming.holder));
        if (sameInsurer && sameHolder) {
          score = 60;
          reason = `Same insurer & holder`;
        }
      } else if (table === 'Fixed_Deposits') {
        const sameBank = normToken(incoming.bank) && normToken(incoming.bank) === normToken(row.bank);
        const sameHolder =
          asStr(incoming.holder) &&
          asStr(row.holder) &&
          matchesPrimaryPerson(asStr(row.holder), asStr(incoming.holder));
        if (sameBank && sameHolder) {
          score = 55;
          reason = `Same bank & holder`;
        }
      } else if (table === 'Mediclaim') {
        const sameInsurer =
          normToken(incoming.insurer_tpa) &&
          normToken(row.insurer_tpa) &&
          (normToken(row.insurer_tpa).includes(normToken(incoming.insurer_tpa)) ||
            normToken(incoming.insurer_tpa).includes(normToken(row.insurer_tpa)));
        if (sameInsurer) {
          score = 60;
          reason = `Same insurer / TPA`;
        }
      } else if (table === 'Lockers_Utilities') {
        const sameType = normToken(incoming.item_type) === normToken(row.item_type);
        const sameProv = normToken(incoming.provider) && normToken(incoming.provider) === normToken(row.provider);
        if (sameType && sameProv) {
          score = 70;
          reason = `Same type & provider`;
        }
      } else if (table === 'Properties') {
        if (normToken(incoming.property_name) && normToken(incoming.property_name) === normToken(row.property_name)) {
          score = 85;
          reason = `Matched property name`;
        } else if (normToken(incoming.society_name) && normToken(incoming.society_name) === normToken(row.society_name)) {
          score = 65;
          reason = `Same society name`;
        }
      }
    }

    if (score > 0) {
      results.push({ record: row, score, reason });
    }
  }

  return results.sort((a, b) => b.score - a.score);
}

export function findMatchingMemberContact(
  incoming: Record<string, string>,
  contacts: ContactRecord[]
): ContactRecord | null {
  const familyContacts = contacts.filter((c) => c.category === 'Family Member');
  const fullLow = normToken(incoming.fullName);
  const shortLow = normToken(incoming.shortName || (incoming.fullName ? incoming.fullName.trim().split(/\s+/)[0] : ''));
  if (!fullLow && !shortLow) return null;

  return (
    familyContacts.find((c) => {
      const { shortName } = parseMemberOffice(c.office_address, c.name);
      return (
        (fullLow && normToken(c.name) === fullLow) ||
        (shortLow && normToken(shortName) === shortLow)
      );
    }) || null
  );
}

export function extractExistingMemberValues(
  contact: ContactRecord | null,
  bloodGroup = ''
): Record<string, string> {
  if (!contact) {
    return {
      fullName: '',
      shortName: '',
      relationship: '',
      dob: '',
      dateOfDeath: '',
      lifeStatus: 'Living',
      bloodGroup: bloodGroup || '',
      phone: '',
      email: '',
      residentialAddress: '',
      officeAddress: '',
      notes: '',
      pan: '',
      aadhaar: '',
      passportNo: '',
      dlNo: '',
    };
  }
  const meta = parseMemberMeta(contact.residence_address);
  const office = parseMemberOffice(contact.office_address, contact.name);
  return {
    fullName: asStr(contact.name),
    shortName: asStr(office.shortName),
    relationship: asStr(meta.relationship),
    dob: asStr(meta.dob),
    dateOfDeath: asStr(meta.dateOfDeath),
    lifeStatus: meta.lifeStatus,
    bloodGroup: asStr(bloodGroup),
    phone: asStr(contact.phone),
    email: asStr(contact.email),
    residentialAddress: asStr(meta.residentialAddress),
    officeAddress: asStr(office.officeAddress),
    notes: asStr(contact.notes),
    pan: '',
    aadhaar: '',
    passportNo: '',
    dlNo: '',
  };
}

export function normalizeTablePayload(
  table: TableName,
  values: Record<string, string>
): Record<string, unknown> {
  const schema = TABLE_SCHEMAS[table];
  const payload: Record<string, unknown> = {};
  schema.fields.forEach((f) => {
    const raw = asStr(values[f.key]);
    if (f.type === 'number') {
      payload[f.key] = raw === '' ? '' : Number.isNaN(Number(raw)) ? raw : Number(raw);
    } else {
      payload[f.key] = raw;
    }
  });
  return payload;
}

export function computeTableRecordDiff(
  table: TableName,
  existingRecord: Record<string, unknown>,
  incomingValues: Record<string, string>,
  strategy: 'merge' | 'replace'
): {
  diffs: FieldDiffRow[];
  finalStringValues: Record<string, string>;
  finalPayload: Record<string, unknown>;
  addedCount: number;
  replacedCount: number;
  clearedCount: number;
  appendedCount: number;
} {
  const schema = TABLE_SCHEMAS[table];
  const diffs: FieldDiffRow[] = [];
  const finalStringValues: Record<string, string> = {};
  let addedCount = 0;
  let replacedCount = 0;
  let clearedCount = 0;
  let appendedCount = 0;

  for (const field of schema.fields) {
    const before = asStr(existingRecord[field.key]);
    const incoming = asStr(incomingValues[field.key]);
    let after = before;
    let status: FieldChangeStatus = 'unchanged';

    if (strategy === 'merge') {
      if (!before && incoming) {
        after = incoming;
        status = 'added';
        addedCount++;
      } else if (before && incoming && before !== incoming) {
        if (APPENDABLE_TEXT_KEYS.has(field.key)) {
          if (!before.toLowerCase().includes(incoming.toLowerCase())) {
            after = `${before} | ${incoming}`;
            status = 'appended';
            appendedCount++;
          } else {
            after = before;
            status = 'unchanged';
          }
        } else {
          // Preserve existing non-empty structured field in Append/Merge mode
          after = before;
          status = 'kept';
        }
      } else {
        after = before;
        status = 'unchanged';
      }
    } else {
      // Full Replace strategy: overwrite record fields with incoming values
      after = incoming;
      if (!before && after) {
        status = 'added';
        addedCount++;
      } else if (before && !after) {
        status = 'cleared';
        clearedCount++;
      } else if (before && after && before !== after) {
        status = 'replaced';
        replacedCount++;
      } else {
        status = 'unchanged';
      }
    }

    finalStringValues[field.key] = after;

    // Include field in diff if non-empty before or after, or changed
    if (before || after || status !== 'unchanged') {
      diffs.push({
        key: field.key,
        label: field.label,
        before,
        after,
        status,
      });
    }
  }

  return {
    diffs,
    finalStringValues,
    finalPayload: normalizeTablePayload(table, finalStringValues),
    addedCount,
    replacedCount,
    clearedCount,
    appendedCount,
  };
}

export function computeMemberDiff(
  existingValues: Record<string, string>,
  incomingValues: Record<string, string>,
  strategy: 'merge' | 'replace'
): {
  diffs: FieldDiffRow[];
  finalValues: Record<string, string>;
  addedCount: number;
  replacedCount: number;
  clearedCount: number;
  appendedCount: number;
} {
  const diffs: FieldDiffRow[] = [];
  const finalValues: Record<string, string> = {};
  let addedCount = 0;
  let replacedCount = 0;
  let clearedCount = 0;
  let appendedCount = 0;

  for (const field of MEMBER_PROFILE_FIELDS) {
    const before = asStr(existingValues[field.key]);
    const incoming = asStr(incomingValues[field.key]);
    let after = before;
    let status: FieldChangeStatus = 'unchanged';

    if (strategy === 'merge') {
      if (!before && incoming) {
        after = incoming;
        status = 'added';
        addedCount++;
      } else if (before && incoming && before !== incoming) {
        if (field.key === 'notes') {
          if (!before.toLowerCase().includes(incoming.toLowerCase())) {
            after = `${before} | ${incoming}`;
            status = 'appended';
            appendedCount++;
          }
        } else if (field.key === 'lifeStatus' && incoming === 'Deceased' && asStr(incomingValues.dateOfDeath)) {
          after = 'Deceased';
          status = 'replaced';
          replacedCount++;
        } else {
          after = before;
          status = 'kept';
        }
      }
    } else {
      // Full replace: keep fullName / shortName fallback if incoming left them blank so member stays valid
      if ((field.key === 'fullName' || field.key === 'shortName') && !incoming && before) {
        after = before;
        status = 'kept';
      } else {
        after = incoming;
        if (!before && after) {
          status = 'added';
          addedCount++;
        } else if (before && !after) {
          status = 'cleared';
          clearedCount++;
        } else if (before && after && before !== after) {
          status = 'replaced';
          replacedCount++;
        }
      }
    }

    finalValues[field.key] = after;
    if (before || after || status !== 'unchanged') {
      diffs.push({
        key: field.key,
        label: field.label,
        before,
        after,
        status,
      });
    }
  }

  // Ensure lifeStatus stays consistent with dateOfDeath
  if (finalValues.dateOfDeath) {
    finalValues.lifeStatus = 'Deceased';
  } else if (!finalValues.lifeStatus) {
    finalValues.lifeStatus = 'Living';
  }

  return {
    diffs,
    finalValues,
    addedCount,
    replacedCount,
    clearedCount,
    appendedCount,
  };
}
