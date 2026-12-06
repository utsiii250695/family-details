import React, { useMemo, useState } from 'react';
import { Plus, Pencil, AlertCircle, Archive } from 'lucide-react';
import { BankAccountRecord, BaseRecord, TableName } from '../../types/vault';
import { matchesMemberFilter } from '../../utils/formatters';
import { SensitiveValue } from '../SensitiveValue';

interface BankingViewProps {
  accounts: BankAccountRecord[];
  archivedCount?: number;
  memberFilter: string;
  searchQuery: string;
  privacyMode: boolean;
  onAdd: (table: TableName, defaults?: Record<string, string | number>) => void;
  onEdit: (table: TableName, record: BaseRecord) => void;
  onOpenArchive?: (table: TableName) => void;
}

const CATEGORIES = ['All', 'Savings', 'Current (OD)', 'PPF', 'Demat / Trading', 'Post Office NSS', 'EPF / PF'];

export const BankingView: React.FC<BankingViewProps> = ({
  accounts,
  archivedCount = 0,
  memberFilter,
  searchQuery,
  privacyMode,
  onAdd,
  onEdit,
  onOpenArchive,
}) => {
  const [catFilter, setCatFilter] = useState('All');
  const q = searchQuery.trim().toLowerCase();

  const filtered = useMemo(() => {
    return accounts.filter((a) => {
      if (catFilter !== 'All' && a.category !== catFilter) return false;
      if (!matchesMemberFilter([a.holders, a.nominee], memberFilter)) return false;
      if (q) {
        const hay = `${a.category} ${a.bank_name} ${a.branch} ${a.customer_id} ${a.holders} ${a.nominee} ${a.account_no} ${a.notes}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [accounts, catFilter, memberFilter, q]);

  const missingNomineeCount = useMemo(
    () => filtered.filter((a) => !String(a.nominee || '').trim()).length,
    [filtered]
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {CATEGORIES.map((c) => {
            const cnt = c === 'All' ? accounts.length : accounts.filter((a) => a.category === c).length;
            return (
              <button
                key={c}
                onClick={() => setCatFilter(c)}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                  catFilter === c
                    ? 'bg-indigo-600 text-white shadow-xs'
                    : 'bg-white border border-slate-200 text-slate-600 hover:border-indigo-300'
                }`}
              >
                {c} ({cnt})
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {archivedCount > 0 && onOpenArchive && (
            <button
              type="button"
              onClick={() => onOpenArchive('Bank_Accounts')}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200/80 border border-slate-200 text-slate-600 text-xs font-semibold cursor-pointer"
            >
              <Archive className="w-3.5 h-3.5 text-slate-500" />
              Archive ({archivedCount})
            </button>
          )}
          <button
            onClick={() =>
              onAdd('Bank_Accounts', { category: catFilter === 'All' ? 'Savings' : catFilter })
            }
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold shadow-xs cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Add Account
          </button>
        </div>
      </div>

      {missingNomineeCount > 0 && (
        <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 flex items-center gap-2 text-xs text-amber-800">
          <AlertCircle className="w-4 h-4 shrink-0 text-amber-600" />
          <span>
            <strong>{missingNomineeCount}</strong> of the displayed accounts have no nominee recorded. Click the edit button on any row to add nominee details.
          </span>
        </div>
      )}

      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase text-slate-500">
                <th className="py-3 px-4">Category</th>
                <th className="py-3 px-4">Bank / Institution</th>
                <th className="py-3 px-4">Account / UAN / Trading No.</th>
                <th className="py-3 px-4">Customer ID</th>
                <th className="py-3 px-4">Holder(s)</th>
                <th className="py-3 px-4">Nominee</th>
                <th className="py-3 px-3 text-right">Edit</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((a) => (
                <tr key={a._id} className="hover:bg-indigo-50/30">
                  <td className="py-3 px-4">
                    <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-700 whitespace-nowrap">
                      {a.category}
                    </span>
                  </td>
                  <td className="py-3 px-4">
                    <div className="font-semibold text-slate-900">{a.bank_name}</div>
                    <div className="text-[11px] text-slate-500">{a.branch || '—'}</div>
                  </td>
                  <td className="py-3 px-4">
                    <SensitiveValue value={a.account_no} privacyMode={privacyMode} />
                  </td>
                  <td className="py-3 px-4">
                    <SensitiveValue value={a.customer_id} privacyMode={privacyMode} />
                  </td>
                  <td className="py-3 px-4 font-medium text-slate-800">{a.holders}</td>
                  <td className="py-3 px-4">
                    {a.nominee ? (
                      <span className="text-emerald-700 font-medium">{a.nominee}</span>
                    ) : (
                      <span className="text-amber-600 text-[11px] italic">Not recorded</span>
                    )}
                  </td>
                  <td className="py-3 px-3 text-right">
                    <button
                      onClick={() => onEdit('Bank_Accounts', a)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
