import { ContactRecord, VaultData } from '../types/vault';
import { matchesPrimaryPerson } from './formatters';

export type MemberLifeStatus = 'Living' | 'Deceased';

export interface ParsedMemberMeta {
  relationship: string;
  dob: string;
  lifeStatus: MemberLifeStatus;
  dateOfDeath: string;
  /** Alias for dateOfDeath kept for compatibility */
  dateOfPassing: string;
  residentialAddress: string;
}

export interface ParsedMemberOffice {
  shortName: string;
  officeAddress: string;
}

/**
 * Parses the Contacts.office_address column for category === 'Family Member'.
 * Backward compatible:
 *   - Legacy: "Priya"
 *   - New:    "Priya | Office: 402, BKC Tower, Mumbai 400051"
 */
export function parseMemberOffice(officeField?: string, fallbackFullName?: string): ParsedMemberOffice {
  const raw = String(officeField || '').trim();
  const fallbackShort = String(fallbackFullName || '').trim().split(/\s+/)[0] || '';
  if (!raw) {
    return { shortName: fallbackShort, officeAddress: '' };
  }

  const officeSep = /\s*\|\s*Office:\s*/i.exec(raw);
  if (officeSep && officeSep.index !== undefined) {
    const left = raw.slice(0, officeSep.index).replace(/^Short:\s*/i, '').trim();
    const officeAddress = raw.slice(officeSep.index + officeSep[0].length).trim();
    return {
      shortName: left || fallbackShort,
      officeAddress,
    };
  }

  if (/^Office:\s*/i.test(raw)) {
    return {
      shortName: fallbackShort,
      officeAddress: raw.replace(/^Office:\s*/i, '').trim(),
    };
  }

  return {
    shortName: raw.replace(/^Short:\s*/i, '').trim() || fallbackShort,
    officeAddress: '',
  };
}

/**
 * Serializes shortName + optional officeAddress into Contacts.office_address
 * while keeping legacy rows clean when no office address is present.
 */
export function serializeMemberOffice(shortName: string, officeAddress = ''): string {
  const cleanShort = String(shortName ?? '').trim();
  const cleanOffice = String(officeAddress ?? '').trim();
  if (!cleanOffice) return cleanShort;
  return `${cleanShort} | Office: ${cleanOffice}`;
}

/**
 * Parses the Contacts.residence_address column for category === 'Family Member'.
 * Backward compatible:
 *   - Legacy: "Rel: Spouse | DOB: 1993-04-21"
 *   - Legacy Deceased: "Rel: Father | DOB: 1945-01-01 | Status: Deceased | DOD: 2024-05-10"
 *   - New with address: "... | Addr: 12B, Sea View, Mumbai 400018"
 */
export function parseMemberMeta(residenceField?: string): ParsedMemberMeta {
  const raw = String(residenceField || '').trim();
  if (!raw) {
    return {
      relationship: '',
      dob: '',
      lifeStatus: 'Living',
      dateOfDeath: '',
      dateOfPassing: '',
      residentialAddress: '',
    };
  }

  // Extract trailing residential address first so punctuation / pipes / newlines inside it are preserved.
  const addrMatch = /(?:^|\|\s*)(?:Addr|Res|Residential):\s*/i.exec(raw);
  let metaPortion = raw;
  let residentialAddress = '';
  if (addrMatch && addrMatch.index !== undefined) {
    metaPortion = raw.slice(0, addrMatch.index).trim();
    residentialAddress = raw.slice(addrMatch.index + addrMatch[0].length).trim();
  }

  const parts = metaPortion ? metaPortion.split('|').map((s) => s.trim()).filter(Boolean) : [];
  let relationship = '';
  let dob = '';
  let lifeStatus: MemberLifeStatus = 'Living';
  let dateOfDeath = '';

  parts.forEach((p) => {
    const low = p.toLowerCase();
    if (low.startsWith('dob:')) {
      dob = p.slice(4).trim();
    } else if (low.startsWith('rel:')) {
      relationship = p.slice(4).trim();
    } else if (low.startsWith('status:')) {
      const val = p.slice(7).trim().toLowerCase();
      lifeStatus = val === 'deceased' ? 'Deceased' : 'Living';
    } else if (low.startsWith('dod:')) {
      dateOfDeath = p.slice(4).trim();
    } else if (low.startsWith('date of death:')) {
      dateOfDeath = p.slice(14).trim();
    } else if (!relationship) {
      relationship = p;
    }
  });

  // If a Date of Death is recorded, member is always treated as Deceased.
  if (dateOfDeath) {
    lifeStatus = 'Deceased';
  }

  return {
    relationship,
    dob,
    lifeStatus,
    dateOfDeath,
    dateOfPassing: dateOfDeath,
    residentialAddress,
  };
}

export function serializeMemberMeta(
  relationship: string,
  dob: string,
  lifeStatus: MemberLifeStatus = 'Living',
  dateOfDeath = '',
  residentialAddress = ''
): string {
  const parts: string[] = [];
  const cleanRel = String(relationship ?? '').trim();
  const cleanDob = String(dob ?? '').trim();
  if (cleanRel) parts.push(`Rel: ${cleanRel}`);
  if (cleanDob) parts.push(`DOB: ${cleanDob}`);
  const cleanDod = String(dateOfDeath ?? '').trim();
  const effectiveStatus: MemberLifeStatus = cleanDod ? 'Deceased' : lifeStatus;
  if (effectiveStatus === 'Deceased') {
    parts.push('Status: Deceased');
    if (cleanDod) parts.push(`DOD: ${cleanDod}`);
  }
  const cleanAddr = String(residentialAddress ?? '').trim();
  if (cleanAddr) {
    parts.push(`Addr: ${cleanAddr}`);
  }
  return parts.join(' | ');
}

/**
 * Extracts the set of lowercase short names for all members marked Deceased
 * (either via Status: Deceased or via a recorded Date of Death).
 */
export function getDeceasedMemberShortNames(contacts: ContactRecord[]): Set<string> {
  const set = new Set<string>();
  contacts
    .filter((c) => c.category === 'Family Member')
    .forEach((c) => {
      const meta = parseMemberMeta(c.residence_address);
      if (meta.lifeStatus === 'Deceased') {
        const { shortName } = parseMemberOffice(c.office_address, c.name);
        if (shortName) set.add(shortName.trim().toLowerCase());
      }
    });
  return set;
}

const HONORIFIC_RE = /^(?:mr|mrs|ms|miss|shri|smt|late|dr|prof)\.?\s+/i;

function stripHonorific(name: string): string {
  let cleaned = String(name ?? '').trim();
  while (HONORIFIC_RE.test(cleaned)) {
    cleaned = cleaned.replace(HONORIFIC_RE, '').trim();
  }
  return cleaned;
}

/**
 * Checks whether a single person name matches any deceased member's short name
 * using FIRST-name matching (matchesPrimaryPerson) so Indian patronymic middle names
 * (father/husband name) never falsely hide a living family member's records.
 */
export function isSinglePersonDeceased(
  personName: string | number | undefined,
  deceasedShortNames: Set<string>
): boolean {
  if (deceasedShortNames.size === 0) return false;
  const clean = stripHonorific(String(personName ?? ''));
  if (!clean) return false;
  const low = clean.toLowerCase();
  if (low === 'family' || low === 'all' || low.includes('huf')) return false;
  for (const deceasedShort of deceasedShortNames) {
    if (matchesPrimaryPerson(clean, deceasedShort)) {
      return true;
    }
  }
  return false;
}

/**
 * Returns true ONLY when ALL listed holder/member person tokens in the given fields
 * belong to deceased members.
 * - Family / All / HUF records -> false (always kept visible)
 * - Joint accounts / FDs / Mediclaim with at least one living holder -> false (kept visible)
 * - Solely deceased holder(s) -> true (hidden in default "Living Only" view)
 */
export function isRecordSolelyDeceased(
  personFields: (string | number | undefined)[],
  deceasedShortNames: Set<string>
): boolean {
  if (deceasedShortNames.size === 0) return false;

  const tokens: string[] = [];
  for (const field of personFields) {
    const raw = String(field ?? '').trim();
    if (!raw) continue;
    const rawLow = raw.toLowerCase();
    if (rawLow === 'family' || rawLow === 'all' || rawLow.includes('huf') || rawLow.includes('family')) {
      return false;
    }
    const split = raw
      .split(/\s*(?:,|&|\/|\+|\band\b)\s*/i)
      .map((t) => stripHonorific(t))
      .filter((t) => t.length > 0 && !/^(?:sole|self|joint|primary|secondary|none|nil|n\/a|-|—)$/i.test(t));
    tokens.push(...split);
  }

  if (tokens.length === 0) return false;

  for (const token of tokens) {
    const low = token.toLowerCase();
    if (low === 'family' || low === 'all' || low.includes('huf')) {
      return false;
    }
    if (!isSinglePersonDeceased(token, deceasedShortNames)) {
      // Found at least one living person associated with this record
      return false;
    }
  }

  return true;
}

/**
 * Filters a full VaultData snapshot down to living persons' (& Family/HUF/joint-with-living)
 * records when Living-Only mode is active.
 * Note: Non-Family Contacts and Alerts are preserved; full unfiltered data should always
 * be used for backups/sync and Deceased Estate Dossiers.
 */
export function filterVaultDataForLiving(
  data: VaultData,
  deceasedShortNames: Set<string>
): VaultData {
  if (deceasedShortNames.size === 0) return data;

  return {
    ...data,
    Contacts: data.Contacts.filter((c) => {
      if (c.category !== 'Family Member') return true;
      const meta = parseMemberMeta(c.residence_address);
      return meta.lifeStatus !== 'Deceased';
    }),
    Documents: data.Documents.filter(
      (d) => !isRecordSolelyDeceased([d.member], deceasedShortNames)
    ),
    Medical: data.Medical.filter(
      (m) => !isRecordSolelyDeceased([m.member], deceasedShortNames)
    ),
    Life_Insurance: data.Life_Insurance.filter(
      (p) => !isRecordSolelyDeceased([p.holder], deceasedShortNames)
    ),
    Mediclaim: data.Mediclaim.filter(
      (m) => !isRecordSolelyDeceased([m.members_cover], deceasedShortNames)
    ),
    Bank_Accounts: data.Bank_Accounts.filter(
      (b) => !isRecordSolelyDeceased([b.holders], deceasedShortNames)
    ),
    Fixed_Deposits: data.Fixed_Deposits.filter(
      (f) => !isRecordSolelyDeceased([f.holder, f.joint_holder], deceasedShortNames)
    ),
    Premium_Provisions: data.Premium_Provisions.filter(
      (p) => !isRecordSolelyDeceased([p.holder], deceasedShortNames)
    ),
    Maturity_Inflows: data.Maturity_Inflows.filter(
      (m) => !isRecordSolelyDeceased([m.holder], deceasedShortNames)
    ),
    Lockers_Utilities: data.Lockers_Utilities.filter(
      (l) => !isRecordSolelyDeceased([l.holders], deceasedShortNames)
    ),
    Properties: data.Properties.filter(
      (p) => !isRecordSolelyDeceased([p.owners], deceasedShortNames)
    ),
    Wills: data.Wills.filter(
      (w) => !isRecordSolelyDeceased([w.testator], deceasedShortNames)
    ),
  };
}
