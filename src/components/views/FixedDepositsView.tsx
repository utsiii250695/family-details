import React, { useMemo, useState } from 'react';
import { Plus, Pencil, PiggyBank, CalendarCheck2, AlertCircle, Archive } from 'lucide-react';
import { BaseRecord, FixedDepositRecord, PremiumProvisionRecord, TableName } from '../../types/vault';
import { formatDate, formatINR, matchesMemberFilter, toNum } from '../../utils/formatters';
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
  const [subTab, setSubTab] = useState<'provisions' | 'register'>('provisions');
  const [fyFilter, setFyFilter] = useState<string>('All');
  const [sourceFilter, setSourceFilter] = useState<string>('All');
  const [fdStatusFilter, setFdStatusFilter] = useState<string>('All');

  const q = searchQuery.trim().toLowerCase();
  const money = (v: number | string | undefined, compact = false) =>
    privacyMode ? '₹ •••••' : formatINR(v, compact);

  const filteredProvisions = useMemo(() => {
    return provisions
      .filter((p) => {
        if (fyFilter !== 'All' && p.fy_group !== fyFilter) return false;
        if (!matchesMemberFilter([p.holder, p.bank_or_source], memberFilter)) return false;
        if (q) {
          const hay = `${p.fy_group} ${p.provision_type} ${p.bank_or_source} ${p.holder} ${p.target_month} ${p.notes}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => (a.maturity_date || '').localeCompare(b.maturity_date || ''));
  }, [provisions, fyFilter, memberFilter, q]);

  const fySummary = useMemo(() => {
    const groups = ['FY 2025-26', 'FY 2026-27', 'FY 2027-28'];
    return groups.map((fy) => {
      const items = provisions.filter((p) => p.fy_group === fy);
      const fdTotal = items
        .filter((p) => p.provision_type !== 'LIC Maturity Inflow')
        .reduce((s, p) => s + toNum(p.amount), 0);
      const licTotal = items
        .filter((p) => p.provision_type === 'LIC Maturity Inflow')
        .reduce((s, p) => s + toNum(p.amount), 0);
      return { fy, count: items.length, fdTotal, licTotal };
    });
  }, [provisions]);

  const filteredFDs = useMemo(() => {
    return fds
      .filter((f) => {
        if (sourceFilter !== 'All' && f.source_group !== sourceFilter) return false;
        if (fdStatusFilter !== 'All' && f.status !== fdStatusFilter) return false;
        if (!matchesMemberFilter([f.holder, f.joint_holder, f.nominee], memberFilter)) return false;
        if (q) {
          const hay = `${f.bank} ${f.account_no} ${f.holder} ${f.joint_holder} ${f.branch} ${f.notes}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => (b.maturity_date || '').localeCompare(a.maturity_date || ''));
  }, [fds, sourceFilter, fdStatusFilter, memberFilter, q]);

  const fdTotals = useMemo(
    () =>
      filteredFDs.reduce(
        (acc, f) => ({
          principal: acc.principal + toNum(f.principal),
          maturity: acc.maturity + toNum(f.maturity_amount),
          interest: acc.interest + toNum(f.interest_earned),
        }),
        { principal: 0, maturity: 0, interest: 0 }
      ),
    [filteredFDs]
  );

  return (
    <div className="space-y-5">
      {/* Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex gap-1 p-1 bg-slate-200/70 rounded-xl">
          <button
            onClick={() => setSubTab('provisions')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
              subTab === 'provisions' ? 'bg-white text-indigo-700 shadow-xs' : 'text-slate-600'
            }`}
          >
            <CalendarCheck2 className="w-3.5 h-3.5" />
            Premium Provisions ({provisions.length})
          </button>
          <button
            onClick={() => setSubTab('register')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
              subTab === 'register' ? 'bg-white text-indigo-700 shadow-xs' : 'text-slate-600'
            }`}
          >
            <PiggyBank className="w-3.5 h-3.5" />
            FD Register ({fds.length})
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onOpenArchive &&
            ((subTab === 'provisions' && archivedProvisionsCount > 0) ||
              (subTab === 'register' && archivedFdsCount > 0)) && (
              <button
                type="button"
                onClick={() =>
                  onOpenArchive(subTab === 'provisions' ? 'Premium_Provisions' : 'Fixed_Deposits')
                }
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200/80 border border-slate-200 text-slate-600 text-xs font-semibold cursor-pointer"
                title="View matured, utilized, or closed historical records in Archive"
              >
                <Archive className="w-3.5 h-3.5 text-slate-500" />
                Archive ({subTab === 'provisions' ? archivedProvisionsCount : archivedFdsCount})
              </button>
            )}
          <button
            onClick={() =>
              subTab === 'provisions'
                ? onAdd('Premium_Provisions', { fy_group: 'FY 2026-27', status: 'Active' })
                : onAdd('Fixed_Deposits', { source_group: 'Active Portfolio', status: 'Active' })
            }
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold shadow-xs cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            {subTab === 'provisions' ? 'Add Provision' : 'Add Fixed Deposit'}
          </button>
        </div>
      </div>

      {/* PROVISIONS SUB-TAB */}
      {subTab === 'provisions' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {fySummary.map((s) => (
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
                  <span className="text-[11px] text-slate-500">{s.count} entries</span>
                </div>
                <div className="text-xl font-bold text-slate-900 mt-1.5">{money(s.fdTotal, true)}</div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  Earmarked FD / Policy Provisions
                  {s.licTotal > 0 && ` (+ ${money(s.licTotal, true)} LIC inflow)`}
                </div>
              </div>
            ))}
          </div>

          <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
            <div className="p-4 border-b border-slate-200 bg-slate-50/70 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap gap-2">
                {['All', 'FY 2025-26', 'FY 2026-27', 'FY 2027-28'].map((fy) => (
                  <button
                    key={fy}
                    onClick={() => setFyFilter(fy)}
                    className={`px-3 py-1 rounded-full text-xs font-semibold cursor-pointer ${
                      fyFilter === fy ? 'bg-slate-900 text-white' : 'bg-white border border-slate-300 text-slate-600'
                    }`}
                  >
                    {fy}
                  </button>
                ))}
              </div>
              <div className="text-xs font-bold text-emerald-700">
                Shown Total: {money(filteredProvisions.reduce((s, p) => s + toNum(p.amount), 0))}
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase text-slate-500">
                    <th className="py-3 px-4">FY</th>
                    <th className="py-3 px-4">Type</th>
                    <th className="py-3 px-4">Bank / Source</th>
                    <th className="py-3 px-4">Holder</th>
                    <th className="py-3 px-4">Target Month</th>
                    <th className="py-3 px-4">Maturity Date</th>
                    <th className="py-3 px-4 text-right">Amount</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-3 text-right">Edit</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredProvisions.map((p) => (
                    <tr key={p._id} className="hover:bg-indigo-50/30">
                      <td className="py-2.5 px-4 font-semibold text-slate-700 whitespace-nowrap">{p.fy_group}</td>
                      <td className="py-2.5 px-4">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                            p.provision_type === 'LIC Maturity Inflow'
                              ? 'bg-violet-100 text-violet-700'
                              : 'bg-sky-100 text-sky-700'
                          }`}
                        >
                          {p.provision_type}
                        </span>
                      </td>
                      <td className="py-2.5 px-4 font-semibold text-slate-900">{p.bank_or_source}</td>
                      <td className="py-2.5 px-4 text-slate-700">{p.holder}</td>
                      <td className="py-2.5 px-4 font-semibold text-indigo-700">{p.target_month}</td>
                      <td className="py-2.5 px-4 whitespace-nowrap font-mono text-[11px]">
                        {formatDate(p.maturity_date)}
                      </td>
                      <td className="py-2.5 px-4 text-right font-bold text-slate-900 whitespace-nowrap">
                        {money(p.amount)}
                      </td>
                      <td className="py-2.5 px-4">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                            p.status === 'Active'
                              ? 'bg-emerald-100 text-emerald-700'
                              : 'bg-slate-200 text-slate-600'
                          }`}
                        >
                          {p.status}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-right">
                        <button
                          onClick={() => onEdit('Premium_Provisions', p)}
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
      )}

      {/* FD REGISTER SUB-TAB */}
      {subTab === 'register' && (
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
          <div className="p-4 border-b border-slate-200 bg-slate-50/70 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              {['All', 'Active Portfolio', 'Excel Sheet4', 'Word FD Register'].map((src) => (
                <button
                  key={src}
                  onClick={() => setSourceFilter(src)}
                  className={`px-3 py-1 rounded-full text-xs font-semibold cursor-pointer ${
                    sourceFilter === src ? 'bg-slate-900 text-white' : 'bg-white border border-slate-300 text-slate-600'
                  }`}
                >
                  {src}
                </button>
              ))}
              <select
                value={fdStatusFilter}
                onChange={(e) => setFdStatusFilter(e.target.value)}
                className="text-xs px-2.5 py-1 rounded-lg border border-slate-300 bg-white font-medium"
              >
                <option value="All">All Active Statuses</option>
                <option value="Active">Active</option>
                <option value="Auto-Renewed">Auto-Renewed</option>
              </select>
            </div>
            <div className="flex flex-wrap gap-3 text-xs font-semibold">
              <span className="text-slate-700">Principal: {money(fdTotals.principal, true)}</span>
              <span className="text-emerald-700">Maturity: {money(fdTotals.maturity, true)}</span>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase text-slate-500">
                  <th className="py-3 px-4">Bank &amp; Account No.</th>
                  <th className="py-3 px-4">Holder / Joint</th>
                  <th className="py-3 px-4">Start → Maturity</th>
                  <th className="py-3 px-4 text-right">Principal</th>
                  <th className="py-3 px-3 text-right">Rate</th>
                  <th className="py-3 px-4 text-right">Maturity Amt</th>
                  <th className="py-3 px-4">Status / Notes</th>
                  <th className="py-3 px-3 text-right">Edit</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredFDs.map((f) => {
                  const hasAudit = String(f.notes || '').toUpperCase().includes('AUDIT');
                  return (
                    <tr
                      key={f._id}
                      className={`hover:bg-indigo-50/30 ${hasAudit ? 'bg-amber-50/50' : ''}`}
                    >
                      <td className="py-2.5 px-4">
                        <div className="font-semibold text-slate-900">{f.bank}</div>
                        <SensitiveValue value={f.account_no} privacyMode={privacyMode} />
                        {f.branch && <div className="text-[10px] text-slate-400">{f.branch}</div>}
                      </td>
                      <td className="py-2.5 px-4">
                        <div className="font-medium text-slate-800">{f.holder}</div>
                        {f.joint_holder && <div className="text-[11px] text-slate-500">Jt: {f.joint_holder}</div>}
                        {f.nominee && <div className="text-[10px] text-slate-400">Nom: {f.nominee}</div>}
                      </td>
                      <td className="py-2.5 px-4 whitespace-nowrap text-[11px] text-slate-700">
                        <div>{formatDate(f.start_date)}</div>
                        <div className="font-semibold text-slate-900">→ {formatDate(f.maturity_date)}</div>
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono font-semibold text-slate-900 whitespace-nowrap">
                        {money(f.principal)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono text-indigo-700 font-semibold">
                        {f.interest_rate ? `${f.interest_rate}%` : '—'}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono font-bold text-emerald-700 whitespace-nowrap">
                        {money(f.maturity_amount)}
                      </td>
                      <td className="py-2.5 px-4 max-w-[230px]">
                        <span
                          className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                            f.status === 'Active'
                              ? 'bg-emerald-100 text-emerald-700'
                              : 'bg-slate-200 text-slate-600'
                          }`}
                        >
                          {f.status}
                        </span>
                        {f.notes && (
                          <div
                            className={`text-[11px] mt-1 flex items-start gap-1 ${
                              hasAudit ? 'text-amber-800 font-medium' : 'text-slate-500'
                            }`}
                          >
                            {hasAudit && <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-amber-600" />}
                            <span>{f.notes}</span>
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-right">
                        <button
                          onClick={() => onEdit('Fixed_Deposits', f)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
                {filteredFDs.length === 0 && (
                  <tr>
                    <td colSpan={8} className="py-10 text-center text-slate-400">
                      No active Fixed Deposits match this filter.
                      {archivedFdsCount > 0 && onOpenArchive && (
                        <>
                          {' '}
                          <button
                            type="button"
                            onClick={() => onOpenArchive('Fixed_Deposits')}
                            className="text-slate-600 underline hover:text-indigo-600 font-semibold cursor-pointer"
                          >
                            View {archivedFdsCount} archived FD{archivedFdsCount === 1 ? '' : 's'}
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
      )}
    </div>
  );
};
