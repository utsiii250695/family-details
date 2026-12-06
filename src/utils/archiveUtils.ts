import {
  BaseRecord,
  EMPTY_VAULT_DATA,
  TableName,
  VaultData,
} from '../types/vault';

const ARCHIVE_TAG_RE = /\[Archived[^\]]*\]/i;
const KEEP_ACTIVE_TAG_RE = /\[Restored(?:\s+Active)?\]/i;
const PREV_STATUS_RE = /\[Archived[^\]|]*\|\s*Prev:\s*([^\]]+)\]/i;

const STATUS_ARCHIVE_VALUES: Partial<Record<TableName, Set<string>>> = {
  Fixed_Deposits: new Set(['matured', 'closed', 'archived']),
  Premium_Provisions: new Set(['utilized', 'received', 'closed', 'archived']),
  Life_Insurance: new Set(['matured', 'surrendered', 'lapsed', 'closed', 'archived']),
  Mediclaim: new Set(['lapsed', 'expired', 'closed', 'archived', 'replaced']),
  Documents: new Set(['expired', 'surrendered / cancelled', 'archived', 'closed']),
  Medical: new Set(['discontinued', 'archived', 'closed']),
  Properties: new Set(['sold', 'archived', 'closed']),
  Alerts: new Set(['archived']),
};

function todayISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function daysSinceISO(dateStr?: string | number): number | null {
  const s = String(dateStr ?? '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return null;
  const [y, m, d] = s.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.floor((today.getTime() - dt.getTime()) / (1000 * 60 * 60 * 24));
}

export function getNotesFieldKey(table: TableName): string | null {
  switch (table) {
    case 'Lockers_Utilities':
      return 'contents_or_notes';
    case 'Jeevan_Dhara':
      return 'highlight_note';
    case 'Wills':
      return 'flagged_issues';
    case 'Alerts':
      return 'resolution_notes';
    default:
      return 'notes';
  }
}

export function getArchiveReason(table: TableName, record: BaseRecord): string | null {
  const notesKey = getNotesFieldKey(table);
  const notesStr = notesKey ? String(record[notesKey] ?? '') : '';

  // 1. Explicit [Archived ...] tag in notes/contents always archives the record
  if (ARCHIVE_TAG_RE.test(notesStr)) {
    const m = notesStr.match(/\[Archived\s*([^\]|]*)/i);
    const detail = m?.[1]?.trim();
    return detail ? `Archived (${detail})` : 'Archived';
  }

  const keepActivePinned = KEEP_ACTIVE_TAG_RE.test(notesStr);

  // 2. Table-specific status/category rules
  if (table === 'Maturity_Inflows') {
    const cat = String(record.category ?? '').trim();
    const low = cat.toLowerCase();
    if (low === 'matured' || low === 'received' || low === 'archived' || low === 'closed') {
      return cat || 'Archived';
    }
    return null;
  }

  if (table === 'Wills') {
    const exec = String(record.execution_status ?? '').trim();
    const low = exec.toLowerCase();
    if (low === 'archived' || low === 'superseded' || low === 'revoked') {
      return exec || 'Archived';
    }
    return null;
  }

  const statusSet = STATUS_ARCHIVE_VALUES[table];
  if (statusSet) {
    const st = String(record.status ?? '').trim();
    if (st && statusSet.has(st.toLowerCase())) {
      return st;
    }
  }

  // 3. Health Insurance (Mediclaim): auto-archive stale policies > 365 days past renewal
  //    (recently expired policies <= 365 days remain visible with renewal warning)
  if (table === 'Mediclaim' && !keepActivePinned) {
    const overdueDays = daysSinceISO(record.renewal_date);
    if (overdueDays !== null && overdueDays > 365) {
      const yr = String(record.renewal_date ?? '').slice(0, 4);
      return yr ? `Past Renewal (${yr})` : 'Past Renewal';
    }
  }

  return null;
}

export function isRecordArchived(table: TableName, record: BaseRecord): boolean {
  return getArchiveReason(table, record) !== null;
}

/**
 * Splits a VaultData snapshot into activeData (shown in main tabs & KPIs)
 * and archivedData (shown in the Archive Data view).
 * Note: Contacts with category === 'Family Member' are never archived here
 * (deceased members are managed separately via the Living-Only / Deceased toggle).
 */
export function partitionVaultByArchive(data: VaultData): {
  activeData: VaultData;
  archivedData: VaultData;
  archivedCounts: Record<TableName, number>;
  totalArchived: number;
} {
  const activeData: VaultData = { ...EMPTY_VAULT_DATA };
  const archivedData: VaultData = { ...EMPTY_VAULT_DATA };
  const archivedCounts = {} as Record<TableName, number>;
  let totalArchived = 0;

  (Object.keys(EMPTY_VAULT_DATA) as TableName[]).forEach((table) => {
    const activeRows: BaseRecord[] = [];
    const archivedRows: BaseRecord[] = [];
    for (const row of data[table] || []) {
      // Never archive Family Member profile entries via record-archive logic
      if (table === 'Contacts' && row.category === 'Family Member') {
        activeRows.push(row);
        continue;
      }
      if (isRecordArchived(table, row)) {
        archivedRows.push(row);
      } else {
        activeRows.push(row);
      }
    }
    (activeData as unknown as Record<string, BaseRecord[]>)[table] = activeRows;
    (archivedData as unknown as Record<string, BaseRecord[]>)[table] = archivedRows;
    archivedCounts[table] = archivedRows.length;
    totalArchived += archivedRows.length;
  });

  return { activeData, archivedData, archivedCounts, totalArchived };
}

/**
 * Produces an updated record payload marked as Archived without breaking the
 * existing 13-tab Google Sheet schema.
 */
export function buildArchivedRecordPayload(
  table: TableName,
  record: BaseRecord,
  reasonNote?: string
): Record<string, unknown> {
  const copy: Record<string, unknown> = { ...record };
  const stamp = todayISO();
  const notesKey = getNotesFieldKey(table);
  const existingNotes = notesKey
    ? String(copy[notesKey] ?? '')
        .replace(KEEP_ACTIVE_TAG_RE, '')
        .replace(ARCHIVE_TAG_RE, '')
        .trim()
    : '';

  const reasonSuffix = reasonNote ? ` - ${reasonNote}` : '';

  if (table === 'Maturity_Inflows') {
    const prev = String(copy.category ?? '').trim();
    copy.category = 'Archived';
    if (notesKey) {
      const tag = `[Archived ${stamp}${reasonSuffix}${prev && prev !== 'Archived' ? ` | Prev: ${prev}` : ''}]`;
      copy[notesKey] = existingNotes ? `${existingNotes} ${tag}` : tag;
    }
    return copy;
  }

  if (table === 'Wills') {
    const prev = String(copy.execution_status ?? '').trim();
    copy.execution_status = 'Archived';
    if (notesKey) {
      const tag = `[Archived ${stamp}${reasonSuffix}${prev && prev !== 'Archived' ? ` | Prev: ${prev}` : ''}]`;
      copy[notesKey] = existingNotes ? `${existingNotes} ${tag}` : tag;
    }
    return copy;
  }

  if (STATUS_ARCHIVE_VALUES[table]) {
    const prev = String(copy.status ?? '').trim();
    copy.status = 'Archived';
    if (notesKey) {
      const tag = `[Archived ${stamp}${reasonSuffix}${prev && prev !== 'Archived' ? ` | Prev: ${prev}` : ''}]`;
      copy[notesKey] = existingNotes ? `${existingNotes} ${tag}` : tag;
    }
    return copy;
  }

  // Tables without a status column (Bank_Accounts, Contacts, Lockers_Utilities, Jeevan_Dhara)
  if (notesKey) {
    const tag = `[Archived ${stamp}${reasonSuffix}]`;
    copy[notesKey] = existingNotes ? `${existingNotes} ${tag}` : tag;
  }
  return copy;
}

/**
 * Produces an updated record payload restored from Archive back into its main active tab.
 */
export function buildRestoredRecordPayload(
  table: TableName,
  record: BaseRecord
): Record<string, unknown> {
  const copy: Record<string, unknown> = { ...record };
  const notesKey = getNotesFieldKey(table);
  const rawNotes = notesKey ? String(copy[notesKey] ?? '') : '';

  const prevMatch = rawNotes.match(PREV_STATUS_RE);
  const prevStatus = prevMatch?.[1]?.trim() || '';
  const cleanedNotes = rawNotes
    .replace(ARCHIVE_TAG_RE, '')
    .replace(KEEP_ACTIVE_TAG_RE, '')
    .replace(/\s{2,}/g, ' ')
    .trim();

  if (table === 'Maturity_Inflows') {
    const safePrev =
      prevStatus && !['matured', 'received', 'archived', 'closed'].includes(prevStatus.toLowerCase())
        ? prevStatus
        : 'Upcoming';
    copy.category = safePrev;
    if (notesKey) copy[notesKey] = cleanedNotes;
    return copy;
  }

  if (table === 'Wills') {
    const safePrev =
      prevStatus && !['archived', 'superseded', 'revoked'].includes(prevStatus.toLowerCase())
        ? prevStatus
        : 'Signed & Registered';
    copy.execution_status = safePrev;
    if (notesKey) copy[notesKey] = cleanedNotes;
    return copy;
  }

  const archiveSet = STATUS_ARCHIVE_VALUES[table];
  if (archiveSet) {
    const defaultActive =
      table === 'Documents' ? 'Valid' : table === 'Alerts' ? 'Open' : 'Active';
    const safePrev =
      prevStatus && !archiveSet.has(prevStatus.toLowerCase()) ? prevStatus : defaultActive;
    copy.status = safePrev;

    // For Mediclaim policies whose renewal_date is > 1 year in the past, pin [Restored Active]
    // so they immediately return to the Health tab until the user updates the renewal date.
    if (table === 'Mediclaim') {
      const overdue = daysSinceISO(copy.renewal_date as string);
      if (overdue !== null && overdue > 365) {
        if (notesKey) {
          copy[notesKey] = cleanedNotes ? `${cleanedNotes} [Restored Active]` : '[Restored Active]';
        }
        return copy;
      }
    }

    if (notesKey) copy[notesKey] = cleanedNotes;
    return copy;
  }

  if (notesKey) copy[notesKey] = cleanedNotes;
  return copy;
}
