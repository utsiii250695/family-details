import React, { useEffect, useMemo, useState } from 'react';
import {
  Archive,
  RotateCcw,
  Pencil,
  Loader2,
  FolderArchive,
  ArrowUpRight,
} from 'lucide-react';
import { BaseRecord, TABLE_SCHEMAS, TableName, VaultData } from '../../types/vault';
import { formatDate, formatINR, matchesMemberFilter, toNum } from '../../utils/formatters';
import { getArchiveReason, getNotesFieldKey } from '../../utils/archiveUtils';
import { getMemberFieldKeyForTable } from '../../utils/scanMergePreview';
import { SensitiveValue } from '../SensitiveValue';

interface ArchiveViewProps {
  archivedData: VaultData;
  initialSection?: TableName | 'All';
  memberFilter: string;
  searchQuery: string;
  privacyMode: boolean;
  onEdit: (table: TableName, record: BaseRecord) => void;
  onRestore: (table: TableName, record: BaseRecord) => Promise<void>;
  onNavigateToActiveSection?: (table: TableName) => void;
}

const SHORT_SECTION_LABELS: Record<TableName, string> = {
  Fixed_Deposits: 'Fixed Deposits',
  Premium_Provisions: 'Premium Provisions',
  Life_Insurance: 'Life Insurance',
  Mediclaim: 'Health Insurance',
  Documents: 'IDs & Cards',
  Maturity_Inflows: 'Maturity Inflows',
  Medical: 'Medicines & Medical',
  Bank_Accounts: 'Bank Accounts',
  Properties: 'Properties',
  Lockers_Utilities: 'Lockers & Utilities',
  Jeevan_Dhara: 'Jeevan Dhara',
  Contacts: 'Contacts',
  Wills: 'Wills',
  Alerts: 'Alerts',
};

const SECTION_ORDER: TableName[] = [
  'Fixed_Deposits',
  'Premium_Provisions',
  'Mediclaim',
  'Life_Insurance',
  'Maturity_Inflows',
  'Documents',
  'Medical',
  'Bank_Accounts',
  'Properties',
  'Lockers_Utilities',
  'Jeevan_Dhara',
  'Wills',
  'Contacts',
  'Alerts',
];

interface ArchivedEntry {
  table: TableName;
  record: BaseRecord;
  title: string;
  subtitle: string;
  member: string;
  identifier: string;
  date: string;
  amount: number | null;
  reason: string;
  notes: string;
}

function toArchivedEntry(table: TableName, rec: BaseRecord): ArchivedEntry {
  const s = (v: unknown) => String(v ?? '').trim();
  const reason = getArchiveReason(table, rec) || 'Archived';
  const notesKey = getNotesFieldKey(table);
  const notes = notesKey ? s(rec[notesKey]) : '';

  switch (table) {
    case 'Fixed_Deposits':
      return {
        table,
        record: rec,
        title: s(rec.bank) || 'Fixed Deposit',
        subtitle: [s(rec.branch), s(rec.source_group), s(rec.interest_rate) ? `${s(rec.interest_rate)}%` : '']
          .filter(Boolean)
          .join(' · '),
        member: [s(rec.holder), s(rec.joint_holder) ? `Jt: ${s(rec.joint_holder)}` : ''].filter(Boolean).join(' · '),
        identifier: s(rec.account_no),
        date: s(rec.maturity_date || rec.start_date),
        amount: toNum(rec.maturity_amount || rec.principal) || null,
        reason,
        notes,
      };
    case 'Premium_Provisions':
      return {
        table,
        record: rec,
        title: s(rec.bank_or_source) || 'Premium Provision',
        subtitle: [s(rec.fy_group), s(rec.provision_type), s(rec.target_month) ? `Target: ${s(rec.target_month)}` : '']
          .filter(Boolean)
          .join(' · '),
        member: s(rec.holder),
        identifier: '',
        date: s(rec.maturity_date),
        amount: toNum(rec.amount) || null,
        reason,
        notes,
      };
    case 'Mediclaim':
      return {
        table,
        record: rec,
        title: s(rec.insurer_tpa) || 'Health Insurance',
        subtitle: s(rec.policy_category),
        member: s(rec.members_cover),
        identifier: s(rec.policy_no),
        date: s(rec.renewal_date),
        amount: toNum(rec.sum_insured) || null,
        reason,
        notes,
      };
    case 'Life_Insurance':
      return {
        table,
        record: rec,
        title: [s(rec.insurer), s(rec.policy_type)].filter(Boolean).join(' — ') || 'Life Insurance',
        subtitle: s(rec.table_term) ? `Term: ${s(rec.table_term)}` : '',
        member: s(rec.holder),
        identifier: s(rec.policy_no),
        date: s(rec.maturity_date || rec.start_date),
        amount: toNum(rec.sum_assured) || null,
        reason,
        notes,
      };
    case 'Maturity_Inflows':
      return {
        table,
        record: rec,
        title: s(rec.policy_company) || 'Maturity Inflow',
        subtitle: s(rec.inflow_description),
        member: s(rec.holder),
        identifier: '',
        date: s(rec.maturity_date),
        amount: toNum(rec.estimated_amount) || null,
        reason,
        notes,
      };
    case 'Documents':
      return {
        table,
        record: rec,
        title: s(rec.doc_type) || 'Document',
        subtitle: s(rec.extra_details),
        member: s(rec.member),
        identifier: s(rec.number),
        date: s(rec.expiry_date || rec.issue_date),
        amount: null,
        reason,
        notes,
      };
    case 'Medical':
      return {
        table,
        record: rec,
        title: s(rec.name) || s(rec.record_type) || 'Medical Record',
        subtitle: s(rec.record_type),
        member: s(rec.member),
        identifier: s(rec.dosage_or_id),
        date: '',
        amount: null,
        reason,
        notes,
      };
    case 'Bank_Accounts':
      return {
        table,
        record: rec,
        title: s(rec.bank_name) || 'Bank Account',
        subtitle: [s(rec.category), s(rec.branch)].filter(Boolean).join(' · '),
        member: s(rec.holders),
        identifier: s(rec.account_no),
        date: '',
        amount: null,
        reason,
        notes,
      };
    case 'Lockers_Utilities':
      return {
        table,
        record: rec,
        title: [s(rec.item_type), s(rec.provider)].filter(Boolean).join(' — ') || 'Locker / Utility',
        subtitle: s(rec.location_or_property),
        member: s(rec.holders),
        identifier: s(rec.identifier_no),
        date: '',
        amount: null,
        reason,
        notes,
      };
    case 'Properties':
      return {
        table,
        record: rec,
        title: s(rec.property_name) || 'Property',
        subtitle: [s(rec.property_type), s(rec.society_name)].filter(Boolean).join(' · '),
        member: s(rec.owners),
        identifier: s(rec.share_cert_no) ? `SC: ${s(rec.share_cert_no)}` : s(rec.bmc_property_tax_no),
        date: s(rec.purchase_date),
        amount: toNum(rec.estimated_value || rec.purchase_value) || null,
        reason,
        notes,
      };
    case 'Wills':
      return {
        table,
        record: rec,
        title: `Will — ${s(rec.testator) || 'Unnamed'}`,
        subtitle: s(rec.residence),
        member: s(rec.testator),
        identifier: '',
        date: s(rec.will_date),
        amount: null,
        reason,
        notes,
      };
    case 'Jeevan_Dhara':
      return {
        table,
        record: rec,
        title: `Jeevan Dhara Policy`,
        subtitle: s(rec.table_term),
        member: s(rec.first_nominee),
        identifier: s(rec.policy_no),
        date: s(rec.policy_date),
        amount: toNum(rec.annuity || rec.premium) || null,
        reason,
        notes,
      };
    case 'Contacts':
      return {
        table,
        record: rec,
        title: s(rec.name) || 'Contact',
        subtitle: s(rec.category),
        member: '',
        identifier: s(rec.phone || rec.email),
        date: '',
        amount: null,
        reason,
        notes,
      };
    case 'Alerts':
      return {
        table,
        record: rec,
        title: s(rec.title) || 'Alert',
        subtitle: [s(rec.severity), s(rec.category)].filter(Boolean).join(' · '),
        member: '',
        identifier: '',
        date: s(rec.created_date),
        amount: null,
        reason,
        notes,
      };
  }
}

export const ArchiveView: React.FC<ArchiveViewProps> = ({
  archivedData,
  initialSection = 'All',
  memberFilter,
  searchQuery,
  privacyMode,
  onEdit,
  onRestore,
  onNavigateToActiveSection,
}) => {
  const [sectionFilter, setSectionFilter] = useState<TableName | 'All'>(initialSection);
  const [restoringId, setRestoringId] = useState<string | null>(null);

  useEffect(() => {
    setSectionFilter(initialSection);
  }, [initialSection]);

  const q = searchQuery.trim().toLowerCase();
  const money = (v: number | null) =>
    v === null ? '—' : privacyMode ? '₹ •••••' : formatINR(v);

  const allEntries = useMemo<ArchivedEntry[]>(() => {
    const list: ArchivedEntry[] = [];
    for (const table of SECTION_ORDER) {
      const rows = archivedData[table] || [];
      for (const rec of rows) {
        list.push(toArchivedEntry(table, rec));
      }
    }
    return list;
  }, [archivedData]);

  const sectionCounts = useMemo(() => {
    const counts: Partial<Record<TableName, number>> = {};
    for (const table of SECTION_ORDER) {
      const n = (archivedData[table] || []).length;
      if (n > 0) counts[table] = n;
    }
    return counts;
  }, [archivedData]);

  const activeSections = useMemo(
    () => SECTION_ORDER.filter((t) => (sectionCounts[t] || 0) > 0),
    [sectionCounts]
  );

  const filtered = useMemo(() => {
    return allEntries.filter((e) => {
      if (sectionFilter !== 'All' && e.table !== sectionFilter) return false;
      if (memberFilter !== 'All') {
        const mKey = getMemberFieldKeyForTable(e.table);
        const fields = [e.member, mKey ? String(e.record[mKey] ?? '') : ''];
        if (!matchesMemberFilter(fields, memberFilter)) return false;
      }
      if (q) {
        const hay = `${SHORT_SECTION_LABELS[e.table]} ${e.title} ${e.subtitle} ${e.member} ${e.identifier} ${e.date} ${e.reason} ${e.notes}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [allEntries, sectionFilter, memberFilter, q]);

  const handleRestore = async (entry: ArchivedEntry) => {
    setRestoringId(entry.record._id);
    try {
      await onRestore(entry.table, entry.record);
    } finally {
      setRestoringId(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* Subtle Historical Cold-Storage Header */}
      <div className="p-4 rounded-2xl bg-slate-100/90 border border-slate-200 flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-slate-200 text-slate-600 flex items-center justify-center shrink-0">
            <Archive className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-slate-800">
              Archived &amp; Historical Records ({allEntries.length})
            </h2>
            <p className="text-xs text-slate-600 mt-0.5 max-w-2xl">
              Matured FDs, utilized provisions, matured life policies, outdated health insurance policies, expired/cancelled IDs, discontinued medicines, and replaced records are kept here out of your main active tabs. Click <strong>Restore</strong> anytime to return a record to its active tab.
            </p>
          </div>
        </div>
        {sectionFilter !== 'All' && onNavigateToActiveSection && (
          <button
            type="button"
            onClick={() => onNavigateToActiveSection(sectionFilter)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-slate-300 hover:border-indigo-400 text-xs font-semibold text-slate-700 cursor-pointer shrink-0"
          >
            Open Active {SHORT_SECTION_LABELS[sectionFilter]}
            <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {/* Section Filter Pills */}
      {activeSections.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setSectionFilter('All')}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer ${
              sectionFilter === 'All'
                ? 'bg-slate-800 text-white'
                : 'bg-white border border-slate-200 text-slate-600 hover:border-slate-400'
            }`}
          >
            All Archived ({allEntries.length})
          </button>
          {activeSections.map((table) => (
            <button
              key={table}
              type="button"
              onClick={() => setSectionFilter(table)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer ${
                sectionFilter === table
                  ? 'bg-slate-800 text-white'
                  : 'bg-white border border-slate-200 text-slate-600 hover:border-slate-400'
              }`}
            >
              {SHORT_SECTION_LABELS[table]} ({sectionCounts[table]})
            </button>
          ))}
        </div>
      )}

      {/* Archived Records Table */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-12 text-center space-y-2">
            <FolderArchive className="w-9 h-9 text-slate-300 mx-auto" />
            <div className="text-sm font-semibold text-slate-600">
              {allEntries.length === 0
                ? 'No archived records yet'
                : 'No archived records match your current filter'}
            </div>
            <p className="text-xs text-slate-400">
              {allEntries.length === 0
                ? 'Matured FDs, expired policies, replaced PDFs, or manually archived items will appear here.'
                : 'Try switching section filter, member filter, or clearing the search box.'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase text-slate-500">
                  <th className="py-3 px-4">Section</th>
                  <th className="py-3 px-4">Record / Reference</th>
                  <th className="py-3 px-4">Member / Holder</th>
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-4 text-right">Amount</th>
                  <th className="py-3 px-4">Archive Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((entry) => {
                  const busy = restoringId === entry.record._id;
                  return (
                    <tr key={`${entry.table}-${entry.record._id}`} className="hover:bg-slate-50/80">
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span
                          title={TABLE_SCHEMAS[entry.table].title}
                          className="px-2 py-0.5 rounded-lg bg-slate-100 text-slate-700 font-semibold text-[11px]"
                        >
                          {SHORT_SECTION_LABELS[entry.table]}
                        </span>
                      </td>
                      <td className="py-3 px-4 max-w-[260px]">
                        <div className="font-semibold text-slate-800">{entry.title}</div>
                        {entry.identifier && (
                          <div className="mt-0.5">
                            <SensitiveValue value={entry.identifier} privacyMode={privacyMode} />
                          </div>
                        )}
                        {entry.subtitle && (
                          <div className="text-[11px] text-slate-500 mt-0.5">{entry.subtitle}</div>
                        )}
                        {entry.notes && (
                          <div className="text-[10px] text-slate-400 mt-0.5 truncate" title={entry.notes}>
                            {entry.notes}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 text-slate-700 whitespace-nowrap">
                        {entry.member || <span className="text-slate-400">—</span>}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap font-mono text-[11px] text-slate-600">
                        {entry.date ? formatDate(entry.date) : '—'}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap font-mono font-semibold text-slate-700">
                        {money(entry.amount)}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span className="px-2 py-0.5 rounded-full bg-slate-200/80 text-slate-700 text-[10px] font-semibold">
                          {entry.reason}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleRestore(entry)}
                            title="Restore back to active tab"
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-emerald-50 border border-slate-200 hover:border-emerald-300 text-slate-700 hover:text-emerald-700 text-[11px] font-semibold cursor-pointer disabled:opacity-50"
                          >
                            {busy ? (
                              <Loader2 className="w-3 h-3 animate-spin" />
                            ) : (
                              <RotateCcw className="w-3 h-3" />
                            )}
                            Restore
                          </button>
                          <button
                            type="button"
                            onClick={() => onEdit(entry.table, entry.record)}
                            title="Edit record"
                            className="p-1.5 rounded-lg text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
