import React, { useMemo, useState } from 'react';
import {
  Plus,
  Pencil,
  PiggyBank,
  CalendarCheck2,
  AlertCircle,
  Archive,
  ArrowUp,
} from 'lucide-react';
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

type UnifiedItem =
  | {
      kind: 'fd';
      table: 'Fixed_Deposits';
      id: string;
      record: FixedDepositRecord;
      fy: string;
      typeLabel: string;
      bankOrSource: string;
      accountNo: string;
      branch: string;
      holder: string;
      jointHolder: string;
      nominee: string;
      startDate: string;
      maturityDate: string;
      targetMonth: string;
      principal: number;
      rate: number | string;
      amount: number;
      status: string;
      notes: string;
    }
  | {
      kind: 'provision';
      table: 'Premium_Provisions';
      id: string;
      record: PremiumProvisionRecord;
      fy: string;
      typeLabel: string;
      bankOrSource: string;
      accountNo: string;
      branch: string;
      holder: string;
      jointHolder: string;
      nominee: string;
      startDate: string;
      maturityDate: string;
      targetMonth: string;
      principal: number;
      rate: number | string;
      amount: number;
      status: string;
      notes: string;
    };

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
  const [kindFilter, setKindFilter] = useState<'all' | 'fd' | 'provision'>('all');
  const [fyFilter, setFyFilter] = useState<string>('All');

  const q = searchQuery.trim().toLowerCase();
  const money = (v: number | string | undefined, compact = false) =>
    privacyMode ? '₹ •••••' : formatINR(v, compact);

  const totalArchived = archivedFdsCount + archivedProvisionsCount;

  // Merge Fixed Deposits and Premium Provisions into a single chronological list
  const allUnified = useMemo<UnifiedItem[]>(() => {
    const fdItems: UnifiedItem[] = fds.map((f) => ({
      kind: 'fd',
      table: 'Fixed_Deposits',
      id: `fd_${f._id}`,
      record: f,
      fy: deriveIndianFY(f.maturity_date),
      typeLabel: 'Fixed Deposit',
      bankOrSource: String(f.bank ?? ''),
      accountNo: String(f.account_no ?? ''),
      branch: String(f.branch ?? ''),
      holder: String(f.holder ?? ''),
      jointHolder: String(f.joint_holder ?? ''),
      nominee: String(f.nominee ?? ''),
      startDate: String(f.start_date ?? ''),
      maturityDate: String(f.maturity_date ?? ''),
      targetMonth: '',
      principal: toNum(f.principal),
      rate: f.interest_rate ?? '',
      amount: toNum(f.maturity_amount) || toNum(f.principal),
      status: String(f.status ?? 'Active'),
      notes: String(f.notes ?? ''),
    }));

    const provItems: UnifiedItem[] = provisions.map((p) => ({
      kind: 'provision',
      table: 'Premium_Provisions',
      id: `prov_${p._id}`,
      record: p,
      fy: String(p.fy_group ?? '').trim() || deriveIndianFY(p.maturity_date),
      typeLabel: String(p.provision_type ?? 'FD Provision'),
      bankOrSource: String(p.bank_or_source ?? ''),
      accountNo: '',
      branch: '',
      holder: String(p.holder ?? ''),
      jointHolder: '',
      nominee: '',
      startDate: '',
      maturityDate: String(p.maturity_date ?? ''),
      targetMonth: String(p.target_month ?? ''),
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

  // Dynamic Financial Year summary cards (sorted chronologically)
  const fyCards = useMemo(() => {
    const map = new Map<
      string,
      { fy: string; count: number; fdCount: number; provCount: number; totalAmount: number }
    >();
    allUnified.forEach((item) => {
      if (!matchesMemberFilter([item.holder, item.jointHolder, item.nominee, item.bankOrSource], memberFilter)) {
        return;
      }
      const existing = map.get(item.fy) || {
        fy: item.fy,
        count: 0,
        fdCount: 0,
        provCount: 0,
        totalAmount: 0,
      };
      existing.count += 1;
      if (item.kind === 'fd') existing.fdCount += 1;
      else existing.provCount += 1;
      existing.totalAmount += item.amount;
      map.set(item.fy, existing);
    });
    return Array.from(map.values()).sort((a, b) => a.fy.localeCompare(b.fy));
  }, [allUnified, memberFilter]);

  const filteredItems = useMemo(() => {
    return allUnified.filter((item) => {
      if (kindFilter !== 'all' && item.kind !== kindFilter) return false;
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
        const hay = `${item.fy} ${item.typeLabel} ${item.bankOrSource} ${item.accountNo} ${item.branch} ${item.holder} ${item.jointHolder} ${item.nominee} ${item.targetMonth} ${item.maturityDate} ${item.status} ${item.notes}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [allUnified, kindFilter, fyFilter, memberFilter, q]);

  const totals = useMemo(() => {
    return filteredItems.reduce(
      (acc, item) => {
        acc.totalAmount += item.amount;
        if (item.kind === 'fd') {
          acc.fdPrincipal += item.principal;
          acc.fdMaturity += item.amount;
        } else {
          acc.provisionsAmount += item.amount;
        }
        return acc;
      },
      { totalAmount: 0, fdPrincipal: 0, fdMaturity: 0, provisionsAmount: 0 }
    );
  }, [filteredItems]);

  const typeBadgeClass = (item: UnifiedItem) => {
    if (item.kind === 'fd') return 'bg-emerald-100 text-emerald-800';
    if (item.typeLabel === 'LIC Maturity Inflow' || item.typeLabel.includes('Policy')) {
      return 'bg-violet-100 text-violet-700';
    }
    return 'bg-sky-100 text-sky-700';
  };

  return (
    <div className="space-y-5">
      {/* Top Action & Filter Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex flex-wrap gap-1 p-1 bg-slate-200/70 rounded-xl">
          <button
            type="button"
            onClick={() => setKindFilter('all')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
              kindFilter === 'all' ? 'bg-white text-indigo-700 shadow-xs' : 'text-slate-600'
            }`}
          >
            All Active ({allUnified.length})
          </button>
          <button
            type="button"
            onClick={() => setKindFilter('fd')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
              kindFilter === 'fd' ? 'bg-white text-emerald-700 shadow-xs' : 'text-slate-600'
            }`}
          >
            <PiggyBank className="w-3.5 h-3.5" />
            FD Register ({fds.length})
          </button>
          <button
            type="button"
            onClick={() => setKindFilter('provision')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
              kindFilter === 'provision' ? 'bg-white text-sky-700 shadow-xs' : 'text-slate-600'
            }`}
          >
            <CalendarCheck2 className="w-3.5 h-3.5" />
            Premium Provisions ({provisions.length})
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onOpenArchive && totalArchived > 0 && (
            <button
              type="button"
              onClick={() =>
                onOpenArchive(
                  archivedFdsCount > 0 ? 'Fixed_Deposits' : 'Premium_Provisions'
                )
              }
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200/80 border border-slate-200 text-slate-600 text-xs font-semibold cursor-pointer"
              title={`View ${archivedFdsCount} archived FD(s) & ${archivedProvisionsCount} archived provision(s)`}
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
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold shadow-xs cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Add FD
          </button>
          <button
            type="button"
            onClick={() =>
              onAdd('Premium_Provisions', { fy_group: 'FY 2026-27', status: 'Active' })
            }
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white hover:bg-indigo-50 border border-indigo-200 text-indigo-700 text-xs font-semibold cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Add Provision
          </button>
        </div>
      </div>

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
                  {s.count} item{s.count === 1 ? '' : 's'}
                </span>
              </div>
              <div className="text-xl font-bold text-slate-900 mt-1.5">
                {money(s.totalAmount, true)}
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                {[
                  s.fdCount > 0 ? `${s.fdCount} FD${s.fdCount === 1 ? '' : 's'}` : '',
                  s.provCount > 0
                    ? `${s.provCount} Provision${s.provCount === 1 ? '' : 's'}`
                    : '',
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Unified Chronological FDs & Provisions Table */}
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
                {fy === 'All' ? 'All FYs' : fy}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-3 text-xs font-semibold">
            {totals.fdPrincipal > 0 && (
              <span className="text-slate-600">
                FD Principal: {money(totals.fdPrincipal, true)}
              </span>
            )}
            <span className="text-emerald-700 font-bold">
              Combined Maturity / Provisions: {money(totals.totalAmount, true)}
            </span>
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
                <th className="py-3 px-4">Type &amp; FY</th>
                <th className="py-3 px-4">Bank / Source &amp; A/c No.</th>
                <th className="py-3 px-4">Holder / Nominee</th>
                <th className="py-3 px-4 text-right">Principal / Rate</th>
                <th className="py-3 px-4 text-right">Maturity / Amt</th>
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
                      {item.targetMonth && (
                        <div className="text-[10px] font-semibold text-indigo-600">
                          Target: {item.targetMonth}
                        </div>
                      )}
                    </td>

                    <td className="py-3 px-4 whitespace-nowrap">
                      <span
                        className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-semibold ${typeBadgeClass(
                          item
                        )}`}
                      >
                        {item.typeLabel}
                      </span>
                      <div className="text-[10px] text-slate-500 font-medium mt-0.5">
                        {item.fy}
                      </div>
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
                      {item.kind === 'fd' ? (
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

                    <td className="py-3 px-4 max-w-[220px]">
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
                  <td colSpan={8} className="py-10 text-center text-slate-400">
                    No active Fixed Deposits or Premium Provisions match this filter.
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
