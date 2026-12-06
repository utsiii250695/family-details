import React, { useMemo, useState } from 'react';
import { Plus, Pencil, AlertCircle, Archive, ArrowUp } from 'lucide-react';
import {
  BaseRecord,
  FixedDepositRecord,
  PremiumProvisionRecord,
  TableName,
} from '../../types/vault';
import {
  formatDate,
  formatINR,
  matchesMemberFilter,
  toNum,
} from '../../utils/formatters';
import { SensitiveValue } from '../SensitiveValue';

interface FixedDepositsViewProps {
  fds: FixedDepositRecord[];
  provisions: PremiumProvisionRecord[];
  archivedFdsCount?: number;
  archivedProvisionsCount?: number;
  memberFilter: string;
  searchQuery: string;
  privacyMode: boolean;
  onAdd: (table: TableName, defaults?: Record<string, string | number>) => void;
  onEdit: (table: TableName, record: BaseRecord) => void;
  onOpenArchive?: (table: TableName) => void;
}

interface UnifiedFDItem {
  table: 'Fixed_Deposits' | 'Premium_Provisions';
  id: string;
  record: BaseRecord;
  fy: string;
  bankOrSource: string;
  accountNo: string;
  branch: string;
  holder: string;
  jointHolder: string;
  nominee: string;
  startDate: string;
  maturityDate: string;
  principal: number;
  rate: number | string;
  amount: number;
  status: string;
  notes: string;
}

/** Derives Indian Financial Year (Apr–Mar), e.g. 2027-02-28 -> "FY 2026-27", 2027-04-14 -> "FY 2027-28" */
function deriveIndianFY(dateStr?: string): string {
  const s = String(dateStr ?? '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return 'Other';
  const y = Number(s.slice(0, 4));
  const m = Number(s.slice(5, 7));
  const startY = m >= 4 ? y : y - 1;
  return `FY ${startY}-${String((startY + 1) % 100).padStart(2, '0')}`;
}

function maturitySortKey(dateStr?: string): string {
  const s = String(dateStr ?? '').trim();
  return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : '9999-12-31';
}

export const FixedDepositsView: React.FC<FixedDepositsViewProps> = ({
  fds,
  provisions,
  archivedFdsCount = 0,
  archivedProvisionsCount = 0,
  memberFilter,
  searchQuery,
  privacyMode,
  onAdd,
  onEdit,
  onOpenArchive,
}) => {
  const [fyFilter, setFyFilter] = useState<string>('All');

  const q = searchQuery.trim().toLowerCase();
  const money = (v: number | string | undefined, compact = false) =>
    privacyMode ? '₹ •••••' : formatINR(v, compact);

  const totalArchived = archivedFdsCount + archivedProvisionsCount;

  // Unified flat list of all active FDs & maturity provisions, sorted ascending by maturity date
  const allItems = useMemo<UnifiedFDItem[]>(() => {
    const fdItems: UnifiedFDItem[] = fds.map((f) => ({
      table: 'Fixed_Deposits',
      id: `fd_${f._id}`,
      record: f,
      fy: deriveIndianFY(f.maturity_date),
      bankOrSource: String(f.bank ?? ''),
      accountNo: String(f.account_no ?? ''),
      branch: String(f.branch ?? ''),
      holder: String(f.holder ?? ''),
      jointHolder: String(f.joint_holder ?? ''),
      nominee: String(f.nominee ?? ''),
      startDate: String(f.start_date ?? ''),
      maturityDate: String(f.maturity_date ?? ''),
      principal: toNum(f.principal),
      rate: f.interest_rate ?? '',
      amount: toNum(f.maturity_amount) || toNum(f.principal),
      status: String(f.status ?? 'Active'),
      notes: String(f.notes ?? ''),
    }));

    const provItems: UnifiedFDItem[] = provisions.map((p) => ({
      table: 'Premium_Provisions',
      id: `prov_${p._id}`,
      record: p,
      fy: String(p.fy_group ?? '').trim() || deriveIndianFY(p.maturity_date),
      bankOrSource: String(p.bank_or_source ?? ''),
      accountNo: '',
      branch: '',
      holder: String(p.holder ?? ''),
      jointHolder: '',
      nominee: '',
      startDate: '',
      maturityDate: String(p.maturity_date ?? ''),
      principal: 0,
      rate: '',
      amount: toNum(p.amount),
      status: String(p.status ?? 'Active'),
      notes: String(p.notes ?? ''),
    }));

    return [...fdItems, ...provItems].sort((a, b) => {
      const cmpDate = maturitySortKey(a.maturityDate).localeCompare(
        maturitySortKey(b.maturityDate)
      );
      if (cmpDate !== 0) return cmpDate;
      const cmpBank = a.bankOrSource.localeCompare(b.bankOrSource);
      if (cmpBank !== 0) return cmpBank;
      return b.amount - a.amount;
    });
  }, [fds, provisions]);

  // Dynamic FY summary cards across all items
  const fyCards = useMemo(() => {
    const map = new Map<string, { fy: string; count: number; totalAmount: number }>();
    allItems.forEach((item) => {
      if (
        !matchesMemberFilter(
          [item.holder, item.jointHolder, item.nominee, item.bankOrSource],
          memberFilter
        )
      ) {
        return;
      }
      const existing = map.get(item.fy) || { fy: item.fy, count: 0, totalAmount: 0 };
      existing.count += 1;
      existing.totalAmount += item.amount;
      map.set(item.fy, existing);
    });
    return Array.from(map.values()).sort((a, b) => a.fy.localeCompare(b.fy));
  }, [allItems, memberFilter]);

  const filteredItems = useMemo(() => {
    return allItems.filter((item) => {
      if (fyFilter !== 'All' && item.fy !== fyFilter) return false;
      if (
        !matchesMemberFilter(
          [item.holder, item.jointHolder, item.nominee, item.bankOrSource],
          memberFilter
        )
      ) {
        return false;
      }
      if (q) {
        const hay = `${item.fy} ${item.bankOrSource} ${item.accountNo} ${item.branch} ${item.holder} ${item.jointHolder} ${item.nominee} ${item.maturityDate} ${item.status} ${item.notes}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [allItems, fyFilter, memberFilter, q]);

  const totalAmount = useMemo(
    () => filteredItems.reduce((sum, item) => sum + item.amount, 0),
    [filteredItems]
  );

  return (
    <div className="space-y-5">
      {/* FY Summary Cards */}
      {fyCards.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
          {fyCards.map((s) => (
            <div
              key={s.fy}
              onClick={() => setFyFilter(fyFilter === s.fy ? 'All' : s.fy)}
              className={`p-4 rounded-2xl border transition-all cursor-pointer ${
                fyFilter === s.fy
                  ? 'bg-indigo-50 border-indigo-400 shadow-xs'
                  : 'bg-white border-slate-200/80 hover:border-indigo-300'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-indigo-700">{s.fy}</span>
                <span className="text-[11px] text-slate-500">
                  {s.count} {s.count === 1 ? 'deposit' : 'deposits'}
                </span>
              </div>
              <div className="text-xl font-bold text-slate-900 mt-1.5">
                {money(s.totalAmount, true)}
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">Maturing in {s.fy}</div>
            </div>
          ))}
        </div>
      )}

      {/* Unified Fixed Deposits Table */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
        <div className="p-4 border-b border-slate-200 bg-slate-50/70 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {['All', ...fyCards.map((c) => c.fy)].map((fy) => (
              <button
                key={fy}
                type="button"
                onClick={() => setFyFilter(fy)}
                className={`px-3 py-1 rounded-full text-xs font-semibold cursor-pointer ${
                  fyFilter === fy
                    ? 'bg-slate-900 text-white'
                    : 'bg-white border border-slate-300 text-slate-600'
                }`}
              >
                {fy === 'All' ? `All (${allItems.length})` : fy}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <span className="text-xs font-bold text-emerald-700">
              Total Maturity: {money(totalAmount, true)}
            </span>
            {onOpenArchive && totalArchived > 0 && (
              <button
                type="button"
                onClick={() =>
                  onOpenArchive(
                    archivedFdsCount > 0 ? 'Fixed_Deposits' : 'Premium_Provisions'
                  )
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200/80 border border-slate-200 text-slate-600 text-xs font-semibold cursor-pointer"
                title="View matured, closed, or archived deposits"
              >
                <Archive className="w-3.5 h-3.5 text-slate-500" />
                Archive ({totalArchived})
              </button>
            )}
            <button
              type="button"
              onClick={() =>
                onAdd('Fixed_Deposits', { source_group: 'Active Portfolio', status: 'Active' })
              }
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold shadow-xs cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Add Fixed Deposit
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase text-slate-500">
                <th className="py-3 px-4 whitespace-nowrap">
                  <span className="inline-flex items-center gap-1 text-indigo-700">
                    Maturity Date
                    <ArrowUp className="w-3 h-3" />
                  </span>
                </th>
                <th className="py-3 px-4">Bank / Institution &amp; A/c No.</th>
                <th className="py-3 px-4">Holder / Nominee</th>
                <th className="py-3 px-4 text-right">Principal / Rate</th>
                <th className="py-3 px-4 text-right">Maturity Amt</th>
                <th className="py-3 px-4">Status / Notes</th>
                <th className="py-3 px-3 text-right">Edit</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredItems.map((item) => {
                const hasAudit = item.notes.toUpperCase().includes('AUDIT');
                return (
                  <tr
                    key={item.id}
                    className={`hover:bg-indigo-50/30 ${hasAudit ? 'bg-amber-50/50' : ''}`}
                  >
                    <td className="py-3 px-4 whitespace-nowrap">
                      <div className="font-mono font-bold text-slate-900">
                        {formatDate(item.maturityDate)}
                      </div>
                      {item.startDate && (
                        <div className="text-[10px] text-slate-400">
                          From {formatDate(item.startDate)}
                        </div>
                      )}
                      <div className="text-[10px] text-slate-500 font-medium">{item.fy}</div>
                    </td>

                    <td className="py-3 px-4">
                      <div className="font-semibold text-slate-900">{item.bankOrSource}</div>
                      {item.accountNo && (
                        <SensitiveValue value={item.accountNo} privacyMode={privacyMode} />
                      )}
                      {item.branch && (
                        <div className="text-[10px] text-slate-400">{item.branch}</div>
                      )}
                    </td>

                    <td className="py-3 px-4">
                      <div className="font-medium text-slate-800">{item.holder || '—'}</div>
                      {item.jointHolder && (
                        <div className="text-[11px] text-slate-500">Jt: {item.jointHolder}</div>
                      )}
                      {item.nominee && (
                        <div className="text-[10px] text-slate-400">Nom: {item.nominee}</div>
                      )}
                    </td>

                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      {item.principal > 0 ? (
                        <>
                          <div className="font-mono font-semibold text-slate-800">
                            {money(item.principal)}
                          </div>
                          {item.rate ? (
                            <div className="text-[10px] font-mono font-semibold text-indigo-700">
                              @ {item.rate}%
                            </div>
                          ) : null}
                        </>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>

                    <td className="py-3 px-4 text-right font-mono font-bold text-emerald-700 whitespace-nowrap">
                      {money(item.amount)}
                    </td>

                    <td className="py-3 px-4 max-w-[230px]">
                      <span
                        className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                          item.status === 'Active'
                            ? 'bg-emerald-100 text-emerald-700'
                            : 'bg-slate-200 text-slate-600'
                        }`}
                      >
                        {item.status}
                      </span>
                      {item.notes && (
                        <div
                          className={`text-[11px] mt-1 flex items-start gap-1 ${
                            hasAudit ? 'text-amber-800 font-medium' : 'text-slate-500'
                          }`}
                        >
                          {hasAudit && (
                            <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-amber-600" />
                          )}
                          <span>{item.notes}</span>
                        </div>
                      )}
                    </td>

                    <td className="py-3 px-3 text-right">
                      <button
                        type="button"
                        onClick={() => onEdit(item.table, item.record)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                );
              })}

              {filteredItems.length === 0 && (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-slate-400">
                    No active Fixed Deposits match this filter.
                    {totalArchived > 0 && onOpenArchive && (
                      <>
                        {' '}
                        <button
                          type="button"
                          onClick={() =>
                            onOpenArchive(
                              archivedFdsCount > 0 ? 'Fixed_Deposits' : 'Premium_Provisions'
                            )
                          }
                          className="text-slate-600 underline hover:text-indigo-600 font-semibold cursor-pointer"
                        >
                          View {totalArchived} archived record{totalArchived === 1 ? '' : 's'}
                        </button>
                      </>
                    )}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
